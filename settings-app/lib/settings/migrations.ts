// bot.config.json layout versions (docs/ADR-002 §1). Each step is a pure function of the raw file
// plus what it needs from the other files, so the fixtures in tests/settings run it without disk.
// runMigrations() backs the file up first and never touches a file from a newer app.
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  ACCESS_FILE, BANG_PATTERN, CONFIG_DEFAULTS, CONFIG_FILE, LOCAL_DIR, SLASH_PATTERN, SNOWFLAKE,
  inferChannelModes, modeDefaults, readJson, roomAccessOf, rolesFile, savedListenWindows, writeJson, type ChannelMode,
} from '../store'
import { SCHEMA_VERSION, newerLayout } from './meta'
import { defaults } from './leaves'
import { WORKSPACE_ID } from './schema/workspace'

export type MigrationCtx = {
  roles: Record<string, { role?: string }> // bot/roles.json users
  access: { mentionPatterns?: string[]; groups?: Record<string, { requireMention?: boolean; allowFrom?: string[] }> }
  listening: Record<string, unknown> | null // .local/listen.json: channels inside a listen window (null = unreadable)
  modeBase: ChannelMode
}
type Raw = Record<string, any>

// Files written before "$schemaVersion" existed are recognised by what they lack. A newer app's
// file is told by the same rule the readers and writers use, so it is never migrated (audit
// v0.5.0 contracts-6).
export function inferVersion(raw: Raw): number {
  if (newerLayout(raw.$schemaVersion)) return Number(raw.$schemaVersion)
  if (Number.isInteger(raw.$schemaVersion)) return raw.$schemaVersion
  if (!Array.isArray(raw.owners)) return 1
  if (!raw.triggers) return 2
  if (!raw.channelModes) return 3
  return 4
}

export const MIGRATIONS: { to: number; up: (raw: Raw, ctx: MigrationCtx) => Raw }[] = [
  // v1 had a single `ownerId`; anyone v1 gave the owner role keeps owner rights. The keys
  // discord-bot.ps1 reads are written out with their defaults.
  {
    to: 2,
    up: (raw, ctx) => {
      const fromRoles = Object.entries(ctx.roles).filter(([, u]) => u?.role === 'owner').map(([id]) => id)
      const owners = [...new Set([raw.ownerId, ...fromRoles].filter(id => typeof id === 'string' && SNOWFLAKE.test(id)))]
      const { ownerId: _gone, ...rest } = raw
      return { ...CONFIG_DEFAULTS, ...rest, owners }
    },
  },
  // v2 edited the plugin's mentionPatterns directly; they become custom patterns.
  {
    to: 3,
    up: (raw, ctx) => ({
      ...raw,
      triggers: { ...defaults().triggers, custom: (ctx.access.mentionPatterns ?? []).filter(p => p !== SLASH_PATTERN && p !== BANG_PATTERN) },
    }),
  },
  // v3 kept a channel's mode only as requireMention in access.json.
  {
    to: 4,
    up: (raw, ctx) => {
      const modes = raw.channelModes && typeof raw.channelModes === 'object' ? raw.channelModes : {}
      return { ...raw, channelModes: { ...modes, ...inferChannelModes(ctx.access.groups ?? {}, modes, ctx.listening, ctx.modeBase) } }
    },
  },
  // v5 records the folder the bot uses today as a workspace profile. The top-level keys stay as
  // they are: discord-bot.ps1 and the guard read them until W2 moves the start to launch.json.
  {
    to: 5,
    up: raw => {
      const workspaces: Raw = raw.workspaces && typeof raw.workspaces === 'object' && !Array.isArray(raw.workspaces) ? { ...raw.workspaces } : {}
      const home = typeof raw.workspace === 'string' && raw.workspace ? raw.workspace : 'bot'
      let active = Object.keys(workspaces).find(id => WORKSPACE_ID.test(id) && workspaces[id]?.home === home)
      if (!active) {
        active = Object.hasOwn(workspaces, 'coordinator') ? 'current' : 'coordinator'
        workspaces[active] = { label: 'Coordinator', template: 'coordinator', home }
      }
      return { ...raw, workspaces, activeWorkspace: active }
    },
  },
  // v6 (docs/ADR-004): slash commands switch a room, so a closed room has no entry in access.json at
  // all and who may use it moves here. Every room starts closed. Nothing wakes the bot but /on, so
  // the wake-up settings and the per-room modes and times go.
  {
    to: 6,
    up: (raw, ctx) => {
      const { triggers: _triggers, channelModes: _modes, listen: _listen, ...rest } = raw
      return { ...rest, roomAccess: { ...roomAccessOf(raw.roomAccess), ...roomAccessOf(ctx.access.groups) } }
    },
  },
]

export type MigrationResult = { raw: Raw; from: number; steps: number[]; newer: boolean }

export function migrate(raw: Raw, ctx: MigrationCtx): MigrationResult {
  const from = inferVersion(raw)
  if (from > SCHEMA_VERSION) return { raw, from, steps: [], newer: true }
  let cur = structuredClone(raw)
  const steps: number[] = []
  for (const step of MIGRATIONS) {
    if (step.to <= from) continue
    cur = step.up(cur, ctx)
    steps.push(step.to)
  }
  if (steps.length) cur.$schemaVersion = SCHEMA_VERSION
  return { raw: cur, from, steps, newer: false }
}

// At app start, before anything reads the config. Returns what happened, for the log.
export function runMigrations(): { from: number; steps: number[]; newer: boolean; backup: string | null } {
  const existed = existsSync(CONFIG_FILE)
  const raw = readJson<Raw>(CONFIG_FILE, {})
  // Up to date: the other files are only needed by the steps, so they are not even read.
  if (inferVersion(raw) === SCHEMA_VERSION) return { from: SCHEMA_VERSION, steps: [], newer: false, backup: null }
  const ctx: MigrationCtx = {
    roles: readJson<any>(rolesFile(), {}).users ?? {},
    access: readJson<any>(ACCESS_FILE, {}),
    listening: savedListenWindows(),
    modeBase: modeDefaults(),
  }
  const r = migrate(raw, ctx)
  if (r.newer) console.error(`bot.config.json is layout v${r.from}, newer than this app (v${SCHEMA_VERSION}): read-only until the app is updated`)
  let backup: string | null = null
  if (r.steps.length) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const dir = join(LOCAL_DIR, 'backups')
    if (existed) {
      mkdirSync(dir, { recursive: true })
      backup = join(dir, `bot.config.${stamp}.v${r.from}.json`)
      copyFileSync(CONFIG_FILE, backup)
    }
    // v6: lib/rooms.ts empties the groups in access.json at this start, after the lists moved here.
    if (r.steps.includes(6) && existsSync(ACCESS_FILE)) {
      mkdirSync(dir, { recursive: true })
      copyFileSync(ACCESS_FILE, join(dir, `access.${stamp}.v${r.from}.json`))
    }
    writeJson(CONFIG_FILE, r.raw)
    // v6: every room starts closed, so a listen window saved by the old code never comes back.
    if (r.steps.includes(6)) rmSync(join(LOCAL_DIR, 'listen.json'), { force: true })
    console.log(`bot.config.json migrated v${r.from} -> v${SCHEMA_VERSION}${backup ? ` (backup ${backup})` : ''}`)
  }
  return { from: r.from, steps: r.steps, newer: r.newer, backup }
}
