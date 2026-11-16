// Where the app's code and data are: every folder and file the app names, worked out once when it loads.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'

// SETTINGS_ROOT points a test instance at a copy of the data; code and the helper script always
// come from this checkout. SETTINGS_SAFE=1 makes that instance unable to reach Discord, start or
// stop anything, or open a tunnel.
// A release copy (ROADMAP 1.1: production runs from <releases>\<commit>, made by
// `discord-bot.ps1 deploy`) has release.json at its root, naming the data folder it serves.
export const CODE_ROOT = resolve(import.meta.dir, '..', '..', '..')
export const RELEASE = readRelease(CODE_ROOT)
export const ROOT = process.env.SETTINGS_ROOT ?? RELEASE?.dataRoot ?? CODE_ROOT
export const SAFE = process.env.SETTINGS_SAFE === '1'
// Under `bun test` (which sets NODE_ENV to test) the folders must be a test's own, and the instance a safe one:
// tests/settings/setup.ts sets both before any app module loads. On 2026-11-15 a new test file imported the
// app's code before that setup, and its run wrote a made-up worker into the real bot.config.json and rewrote the
// real guard policy while the bot was running. That mistake now stops here, at the import, before anything is
// read or written.
if (process.env.NODE_ENV === 'test' && (!process.env.SETTINGS_ROOT || !SAFE)) {
  throw new Error("a test loaded the app's code before tests/settings/setup: import './setup' first, or the real bot.config.json is read and written")
}
export const APP_DIR = resolve(import.meta.dir, '..', '..')
export const LOCAL_DIR = join(ROOT, '.local')
export const SCRIPT = join(CODE_ROOT, 'discord-bot.ps1')
export const HOOKS_DIR = hooksDir(RELEASE, APP_DIR)
export const LOG_DIR = join(ROOT, 'logs')
export const STATE_DIR = stateDirFor({ safe: SAFE, root: ROOT, own: process.env.DISCORD_STATE_DIR, home: homedir() })
export const ACCESS_FILE = join(STATE_DIR, 'access.json')
export const APPROVED_DIR = join(STATE_DIR, 'approved')
export const ENV_FILE = join(STATE_DIR, '.env')
export const INBOX_DIR = join(STATE_DIR, 'inbox')
export const STARTUP_SHORTCUT = join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Discord Coordinator.lnk')

// Safe mode never falls back to the plugin's real folder: it holds the production token, and
// lib/discord.ts lets a safe-mode read through when it finds a token.
export function stateDirFor(o: { safe: boolean; root: string; own?: string; home: string }): string {
  return o.own || (o.safe ? join(o.root, '.local', 'safe-state') : join(o.home, '.claude', 'channels', 'discord'))
}

export type Release = { commit: string; dataRoot: string }
// The commit a release copy was made from and the data folder it serves (bot.config.json, .local,
// logs, bot). A release.json that is there but wrong throws: a copy that cannot say which data it
// serves must not start, and the deploy then goes back to the copy that ran before.
export function readRelease(codeRoot: string): Release | null {
  const file = join(codeRoot, 'release.json')
  if (!existsSync(file)) return null
  const r = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  if (typeof r?.commit !== 'string' || !/^[0-9a-f]{40}$/.test(r.commit) || typeof r.dataRoot !== 'string'
    || !/^[A-Za-z]:[\\/]/.test(r.dataRoot) || !existsSync(r.dataRoot)) {
    throw new Error(`${file}: needs commit (40 hex digits) and dataRoot (an existing folder, full path)`)
  }
  return { commit: r.commit, dataRoot: resolve(r.dataRoot) }
}

// The bot's hooks keep running from the data folder's checkout when the app runs from a release
// copy: guard.ts and audit.ts find bot.config.json, bot/ and logs/ next to their own folder, and a
// new hook path would only reach the bot at its next restart (moving them is S3, ROADMAP 1.2).
export function hooksDir(release: Release | null, appDir: string): string {
  return release ? join(release.dataRoot, 'settings-app', 'hooks') : join(appDir, 'hooks')
}
