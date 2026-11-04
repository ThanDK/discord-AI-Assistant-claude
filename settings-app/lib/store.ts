// Every file the settings app reads or writes, and the rules that keep them consistent.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { LEAVES, defaults } from './settings/leaves'
import { SCHEMA_VERSION, newerLayout } from './settings/meta'
import { Listen } from './settings/schema'
import { EMAIL_RE } from './settings/schema/remote'
import { badPattern } from './settings/schema/triggers'
import { WORKSPACE_ID } from './settings/schema/workspace'
import { guardPolicy, hookCommands, subagentModels } from './project'
export { EMAIL_RE }

// SETTINGS_ROOT points a test instance at a copy of the data; code and the helper script always
// come from this checkout. SETTINGS_SAFE=1 makes that instance unable to reach Discord, start or
// stop anything, or open a tunnel.
// A release copy (ROADMAP 1.1: production runs from <releases>\<commit>, made by
// `discord-bot.ps1 deploy`) has release.json at its root, naming the data folder it serves.
export const CODE_ROOT = resolve(import.meta.dir, '..', '..')
export const RELEASE = readRelease(CODE_ROOT)
export const ROOT = process.env.SETTINGS_ROOT ?? RELEASE?.dataRoot ?? CODE_ROOT
export const SAFE = process.env.SETTINGS_SAFE === '1'
export const APP_DIR = resolve(import.meta.dir, '..')
export const CONFIG_FILE = join(ROOT, 'bot.config.json')
export const LOCAL_DIR = join(ROOT, '.local')
export const SCRIPT = join(CODE_ROOT, 'discord-bot.ps1')
export const HOOKS_DIR = hooksDir(RELEASE, APP_DIR)
export const LOG_DIR = join(ROOT, 'logs')
export const STATE_DIR = process.env.DISCORD_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'discord')
export const ACCESS_FILE = join(STATE_DIR, 'access.json')
export const APPROVED_DIR = join(STATE_DIR, 'approved')
export const ENV_FILE = join(STATE_DIR, '.env')
export const INBOX_DIR = join(STATE_DIR, 'inbox')
export const STARTUP_SHORTCUT = join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Discord Coordinator.lnk')

export type Release = { commit: string; dataRoot: string }
// The commit a release copy was made from and the data folder it serves (bot.config.json, .local,
// logs, bot). A release.json that is there but wrong throws: a copy that cannot say which data it
// serves must not start, and the deploy then goes back to the copy that ran before.
export function readRelease(codeRoot: string): Release | null {
  const file = join(codeRoot, 'release.json')
  if (!existsSync(file)) return null
  const r = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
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

export class HttpError extends Error {
  // `extra` goes into the JSON answer next to `error` (e.g. the fields that conflicted).
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message) }
}

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// A missing file means "use the defaults". A file that exists but can't be read (locked by
// the plugin or antivirus, half-written, hand-edited into invalid JSON) is an error: callers
// write what they read back, and writing defaults over it would wipe owners and access.
export function readJson<T>(file: string, fallback: T): T {
  for (let attempt = 0; ; attempt++) {
    if (!existsSync(file)) return fallback
    try {
      return JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
    } catch (e) {
      if (attempt >= 2) throw new HttpError(503, `อ่านไฟล์ ${file} ไม่ได้ (${(e as Error).message}) แก้ไฟล์ให้เป็น JSON ที่ถูกต้องแล้วลองใหม่`)
      pause(50 * (attempt + 1))
    }
  }
}

// For files the app can rebuild (sessions, listen windows, tunnel records): a damaged one,
// e.g. after a power cut, must not stop the app from starting.
export function readCache<T>(file: string, fallback: T): T {
  try { return readJson(file, fallback) } catch { return fallback }
}

// Write-then-rename: the channel server re-reads access.json on every message and moves a
// half-written (unparseable) file aside as corrupt. The temp name is unique because the
// plugin writes its own access.json.tmp, and Windows rename fails briefly while another
// process has the target open, so it is retried.
// The temp file is flushed to disk before the rename (R-17): after a power cut the rename may
// have reached the disk while the data had not, leaving an empty or truncated file in place.
export function writeJson(file: string, data: unknown): void { writeFileAtomic(file, JSON.stringify(data, null, 2) + '\n') }
export function writeFileAtomic(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  const fd = openSync(tmp, 'w')
  try {
    writeSync(fd, text)
    fsyncSync(fd)
  } finally { closeSync(fd) }
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(tmp, file)
      return
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (attempt >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '')) {
        try { unlinkSync(tmp) } catch {}
        throw e
      }
      pause(30 * (attempt + 1))
    }
  }
}

const ME = () => `${process.env.USERDOMAIN}\\${process.env.USERNAME}`

export function restrictToOwner(file: string): void {
  // chmod is a no-op on Windows; an ACL with only the current user is the equivalent.
  spawnSync('icacls.exe', [file, '/inheritance:r', '/grant:r', `${ME()}:(F)`])
}

// Lock a whole folder to the current user. Files written later inherit this ACL, which
// matters because writeJson replaces files by rename: a per-file ACL would be lost on the
// next write, an inherited one is not.
export function restrictDirToOwner(dir: string): void {
  mkdirSync(dir, { recursive: true })
  // Folder only: (OI)(CI) is meaningless on files, and /T would strip their inherited ACEs.
  spawnSync('icacls.exe', [dir, '/inheritance:r', '/grant:r', `${ME()}:(OI)(CI)F`, '/Q'])
  // Existing files drop explicit ACLs and inherit the folder's owner-only one.
  spawnSync('icacls.exe', [join(dir, '*'), '/reset', '/T', '/Q'])
}

export const SNOWFLAKE = /^\d{17,20}$/
export function snowflake(v: unknown, what = 'ID'): string {
  if (typeof v !== 'string' || !SNOWFLAKE.test(v)) throw new HttpError(400, `${what} ไม่ถูกต้อง (ต้องเป็นตัวเลข 17-20 หลัก)`)
  return v
}
export function snowflakes(v: unknown): string[] {
  if (!Array.isArray(v)) throw new HttpError(400, 'ต้องเป็นรายการ ID')
  return [...new Set(v.map(x => snowflake(x)))]
}

// ---------- bot.config.json ----------

// How a message wakes the bot in server channels. @mention and replies to the bot always do
// (the plugin's own rule); these add global triggers through the plugin's mentionPatterns.
export type Triggers = { slash: boolean; bang: boolean; keywords: string[]; custom: string[] }
// Per channel: 'mention' = must wake the bot first; 'activatable' = same, but allowed people can
// type /active to make it hear everything for a while; 'listen' = hears every allowed message.
export type ChannelMode = { mode: 'mention' | 'activatable' | 'listen'; activeDefault: number; activeMax: number }
export const CHANNEL_MODES = ['mention', 'activatable', 'listen'] as const
// A channel without its own times gets the listen defaults from settings (schema/listen.ts).
// Parsed here from the schema itself, because lib/settings/service.ts imports this file.
export function modeDefaults(): ChannelMode {
  const l = Listen.safeParse(readConfig().listen ?? {})
  const { activeDefault, activeMax } = l.success ? l.data : defaults().listen
  return { mode: 'mention', activeDefault, activeMax }
}
// Which DMs owners get. Login links an owner asks for are always sent.
export type Notify = { online: boolean; offline: boolean; url: boolean }

export type Config = {
  workspace: string
  channelPlugin: string
  guildId: string
  clientId: string
  owners: string[]
  model: string
  effort: string
  permissionMode: string
  sessionName: string
  settingsPort: number
  remoteAccess: boolean
  autoStartBot: boolean
  triggers: Triggers
  channelModes: Record<string, ChannelMode>
  notify: Notify
  [k: string]: unknown
}

// The top-level keys discord-bot.ps1 reads, with the schema's defaults (sonnet/medium: the
// cheaper everyday model, not the most expensive one). They are always present in the file.
export const CONFIG_DEFAULTS: Record<string, unknown> = Object.fromEntries(
  LEAVES.filter(l => l.meta.store === 'config' && l.meta.legacy).map(l => [l.meta.at!, l.default]))

export function readConfig(): Config {
  const raw = readJson<any>(CONFIG_FILE, {})
  const owners: string[] = Array.isArray(raw.owners) ? raw.owners : raw.ownerId ? [raw.ownerId] : []
  const { ownerId: _legacy, ...rest } = raw
  const d = defaults()
  // Missing keys are added after the file's own, so a write never reorders the owner's file.
  for (const [k, v] of Object.entries(CONFIG_DEFAULTS)) if (!Object.hasOwn(rest, k)) rest[k] = v
  return {
    ...rest,
    owners: [...new Set(owners.filter(o => SNOWFLAKE.test(o)))],
    triggers: { ...d.triggers, ...(raw.triggers ?? {}) },
    channelModes: raw.channelModes ?? {},
    notify: { ...d.notify, ...(raw.notify ?? {}) },
  } as Config
}

// A file written by a newer app version may hold keys this code would drop or misread on the
// way back: it stays as it is until this app is updated (lib/settings/migrations.ts).
export function assertConfigWritable(raw: { $schemaVersion?: unknown }): void {
  if (newerLayout(raw.$schemaVersion)) {
    throw new HttpError(409, `bot.config.json มาจากแอปเวอร์ชันใหม่กว่า (layout v${raw.$schemaVersion} > v${SCHEMA_VERSION}) จึงเปิดแบบอ่านอย่างเดียว อัปเดตแอปก่อนแก้ค่า`)
  }
}
export const writeConfig = (c: Config) => { assertConfigWritable(c); writeJson(CONFIG_FILE, c) }

// Both sides lowercase before filtering (discord-bot.ps1 does the same), so the list the
// tunnel was started with always compares equal to this one; a mismatch restarts the tunnel.
export const remoteEmails = (c: Config = readConfig()): string[] =>
  (Array.isArray(c.remoteEmails) ? c.remoteEmails : []).map(e => String(e).trim().toLowerCase()).filter(e => EMAIL_RE.test(e))

// ---- Workspace profiles (pre-code: switching arrives with the / commands, HANDOFF §6D) ----
// `workspace` stays the single source of truth for the bot's folder, because the guard and
// discord-bot.ps1 already read it. A profile is a named bundle (folder + model + effort) that a
// later switch applies by stopping the bot, writing those keys, and starting it again.
// The bot's folder: exactly "bot" or one plain folder inside it ("bot/<name>"). Any other
// folder of the repo (settings-app, docs, .git...) would become the guard's writable root, and
// "..", a drive or a leading slash would move it out of the repo. The guard and
// Test-WorkspaceDir in discord-bot.ps1 repeat this exact rule; tests/workspace-vectors.json
// holds all three to the same answers.
const WORKSPACE_DIR = /^bot(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)?$/
export const validWorkspaceDir = (d: unknown): d is string =>
  typeof d === 'string' && d.length <= 100 && WORKSPACE_DIR.test(d)

// W1 (ROADMAP 1.3): a workspace's home is the legacy bot folder of this checkout (`bot` or
// `bot/<folder>`) or exactly <WORKSPACES_ROOT>\<id>, a folder the app creates itself (ADR-002 #1:
// %USERPROFILE%\DiscordBotWorkspaces, private by default). Nobody types a path. A test instance
// (safe mode, always on a copy of the data) keeps its workspaces inside that copy.
export const WORKSPACES_ROOT = SAFE ? join(ROOT, 'workspaces') : join(homedir(), 'DiscordBotWorkspaces')
export const samePath = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase()
export function validWorkspaceHome(id: string, home: unknown): boolean {
  if (validWorkspaceDir(home)) return true
  // A full path only: a relative one would depend on the folder the app happens to run in.
  if (typeof home !== 'string' || !/^[A-Za-z]:[\\/]/.test(home) || !WORKSPACE_ID.test(id) || !samePath(home, join(WORKSPACES_ROOT, id))) return false
  // A folder that is there must really be there, not a junction to somewhere else.
  try { return !existsSync(home) || samePath(realpathSync.native(home), home) } catch { return false }
}
// The full path of a home: the legacy ones are relative to the data folder.
export const workspaceHomePath = (home: string) => (validWorkspaceDir(home) ? join(ROOT, home) : home)

// Shape follows docs/research/panel-architecture.md §c: `workspaces.<id>.{label, template, home, bot}`.
export type WorkspaceProfile = { label: string; home: string; template?: string; model?: string; effort?: string; valid: boolean }
export function workspaceProfiles(c: Config = readConfig()) {
  const current = c.workspace ?? 'bot'
  const raw = c.workspaces
  const profiles: Record<string, WorkspaceProfile> = {}
  if (raw && typeof raw === 'object') {
    for (const [id, p] of Object.entries<any>(raw)) {
      if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(id) || !p || typeof p !== 'object') continue
      profiles[id] = { label: String(p.label ?? id).slice(0, 40), home: String(p.home ?? ''), template: typeof p.template === 'string' ? p.template : undefined, model: p.bot?.model, effort: p.bot?.effort, valid: validWorkspaceHome(id, p.home) }
    }
  }
  // W2: `activeWorkspace` names the workspace in use when it is on the list with a valid home;
  // otherwise the legacy `workspace` folder decides, exactly as before W2. Get-ActiveHome in
  // discord-bot.ps1 repeats this rule, so the app and the script always mean the same folder.
  // The folder in use is always listed, so a config without workspaces behaves exactly as before.
  const named = typeof c.activeWorkspace === 'string' ? c.activeWorkspace : ''
  let active = Object.hasOwn(profiles, named) && profiles[named].valid ? named : Object.keys(profiles).find(id => profiles[id].home === current)
  if (!active) profiles[active = 'current'] = { label: current, home: current, valid: validWorkspaceDir(current) }
  return { active, profiles, switchable: true }
}

// The folder of the workspace in use (a broken legacy key falls back to bot/, as before W2).
export const botDir = () => {
  const { active, profiles } = workspaceProfiles()
  const p = profiles[active]
  return p.valid ? workspaceHomePath(p.home) : join(ROOT, 'bot')
}
export const botSettingsFile = () => join(botDir(), '.claude', 'settings.json')
export const botLocalSettingsFile = () => join(botDir(), '.claude', 'settings.local.json')
export const rolesFile = () => join(botDir(), 'roles.json')

// W2 (ADR-002 §3): while lib/botctl.ts stops and starts the bot for a switch, the online/offline
// notices stay quiet (hooks/notify.ts, /internal/notify). The file holds an expiry, so a crash
// in the middle of a switch never silences them for good.
export const QUIET_FILE = join(LOCAL_DIR, 'quiet.json')
export function quietActive(now = Date.now()): boolean {
  try { return Number(JSON.parse(readFileSync(QUIET_FILE, 'utf8')).until) > now } catch { return false }
}

// The Discord application id. discord-bot.ps1 records it in .local/discord-app.json (W2: the
// script no longer writes bot.config.json, which the app owns); older configs still carry it.
export function discordClientId(): string {
  const saved = readCache<{ clientId?: unknown }>(join(LOCAL_DIR, 'discord-app.json'), {}).clientId
  if (typeof saved === 'string' && SNOWFLAKE.test(saved)) return saved
  const legacy = readConfig().clientId
  return typeof legacy === 'string' ? legacy : ''
}

// ---------- access.json (owned by the official plugin; only its documented keys are edited) ----------

export type GroupPolicy = { requireMention: boolean; allowFrom: string[] }
export type PendingEntry = { senderId: string; chatId: string; createdAt: number; expiresAt: number; replies?: number }
export type Access = {
  dmPolicy: 'pairing' | 'allowlist' | 'disabled'
  allowFrom: string[]
  groups: Record<string, GroupPolicy>
  pending: Record<string, PendingEntry>
  mentionPatterns?: string[]
  ackReaction?: string
  replyToMode?: 'off' | 'first' | 'all'
  textChunkLimit?: number
  chunkMode?: 'length' | 'newline'
  [k: string]: unknown
}

export function readAccess(): Access {
  const a = readJson<any>(ACCESS_FILE, {})
  return { ...a, dmPolicy: a.dmPolicy ?? 'pairing', allowFrom: a.allowFrom ?? [], groups: a.groups ?? {}, pending: a.pending ?? {} }
}
export const writeAccess = (a: Access) => writeJson(ACCESS_FILE, a)

// ---------- triggers → plugin mentionPatterns ----------

export const SLASH_PATTERN = '^\\s*/\\S'
export const BANG_PATTERN = '^\\s*!\\S'
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Values hand-written into bot.config.json skip the save-time checks, so the same rules are
// applied here: a refused pattern is left out of the plugin's list (fail closed), and so is a
// field of the wrong type (SETTINGS-2: a string where a list belongs stopped the app at start).
export function triggerPatterns(t: Partial<Triggers> | null | undefined): string[] {
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  const keywords = list(t?.keywords).map(k => String(k).trim()).filter(k => k.length >= 2)
  const custom = list(t?.custom).filter((p): p is string => typeof p === 'string' && !badPattern(p))
  return [...(t?.slash === true ? [SLASH_PATTERN] : []), ...(t?.bang === true ? [BANG_PATTERN] : []), ...keywords.map(escapeRe), ...custom]
}

export function applyTriggers(): void {
  const a = readAccess()
  const patterns = triggerPatterns(readConfig().triggers)
  if (patterns.length) a.mentionPatterns = patterns
  else delete a.mentionPatterns
  writeAccess(a)
}

// The mode lives in config only. requireMention in access.json is derived from it (and from
// any running listen window) and never read back, or a temporary window would look like
// "listen" and become permanent.
export function channelModeOf(id: string): ChannelMode {
  return { ...modeDefaults(), ...(readConfig().channelModes[id] ?? {}) }
}

export const wantsRequireMention = (id: string, listening: boolean) => !(channelModeOf(id).mode === 'listen' || listening)

// The mode a group without one gets, read from access.json while no listen window can be running:
// requireMention false outside a window means the channel was set to hear everything. With the
// windows unknown (`listening` null) that false may be a window, so the cost-safe 'mention' wins.
export function inferChannelModes(groups: Access['groups'], modes: Record<string, ChannelMode>, listening: Record<string, unknown> | null, base: ChannelMode): Record<string, ChannelMode> {
  const added: Record<string, ChannelMode> = {}
  for (const [id, g] of Object.entries(groups)) {
    if (Object.hasOwn(modes, id)) continue
    added[id] = { ...base, mode: g.requireMention === false && listening && !listening[id] ? 'listen' : 'mention' }
  }
  return added
}

// .local/listen.json is rebuildable: a damaged one (power cut, hand edit) must not stop the app
// from starting. null = could not be read.
export function savedListenWindows(): Record<string, unknown> | null {
  try { return readJson<Record<string, unknown>>(join(LOCAL_DIR, 'listen.json'), {}) } catch { return null }
}

// Groups enabled through the plugin's own /discord:access (after the v4 migration did the same
// for older groups) get an explicit mode at every start.
export function migrateChannelModes(): void {
  const cfg = readConfig()
  const added = inferChannelModes(readAccess().groups, cfg.channelModes, savedListenWindows(), modeDefaults())
  if (!Object.keys(added).length) return
  Object.assign(cfg.channelModes, added)
  writeConfig(cfg)
}

// ---------- roles.json (soft per-user rules the bot itself checks) ----------

export const COMMANDS = ['chat', '/help', '/status', '/progress-record', '/progress-next', '/next', '/conflicts', '/resolve',
  '/docs', '/diff', '/graph', '/skills', '/approve', '/replan', '/pause', '/resume']
// Team commands the bot is told about but that are not built yet (bot/CLAUDE.md: "planned
// commands are not built yet"): the page marks them "ยังไม่เปิดใช้" (audit R-22, D-4).
export const PLANNED_COMMANDS = COMMANDS.filter(c => !['chat', '/help', '/status'].includes(c))
export const ROLE_DEFAULTS: Record<string, string[]> = {
  owner: ['*'],
  dev: ['chat', '/help', '/status', '/progress-record', '/next', '/conflicts', '/docs', '/diff', '/graph', '/skills'],
  viewer: ['chat', '/help', '/status', '/docs'],
}
export type RoleEntry = { role: string; commands: string[] | null; topics: string[] }
export type Roles = { roleDefaults: Record<string, string[]>; users: Record<string, RoleEntry> }

export function readRoles(): Roles {
  const r = readJson<any>(rolesFile(), {})
  return { roleDefaults: ROLE_DEFAULTS, users: r.users ?? {} }
}
export const writeRoles = (r: Roles) => writeJson(rolesFile(), { roleDefaults: ROLE_DEFAULTS, users: r.users })

// Owners are config.owners; everything else follows from it: owners can always DM the bot
// (permission prompts are relayed to the DM allowlist) and carry the owner role.
export function syncOwners(): void {
  const owners = readConfig().owners
  const a = readAccess()
  let accessChanged = false
  for (const id of owners) {
    if (!a.allowFrom.includes(id)) { a.allowFrom.push(id); accessChanged = true }
  }
  if (accessChanged) writeAccess(a)
  const r = readRoles()
  let rolesChanged = false
  for (const id of owners) {
    if (r.users[id]?.role !== 'owner') { r.users[id] = { role: 'owner', commands: null, topics: r.users[id]?.topics ?? [] }; rolesChanged = true }
  }
  for (const [id, u] of Object.entries(r.users)) {
    if (u.role === 'owner' && !owners.includes(id)) { u.role = 'dev'; rolesChanged = true }
  }
  if (rolesChanged) writeRoles(r)
}

// ---------- bot/.claude/settings.json: permissions, hooks, lockdown ----------

export const DISCORD_TOOLS = ['reply', 'react', 'edit_message', 'fetch_messages', 'download_attachment']
  .map(t => `mcp__plugin_discord_discord__${t}`)
export const ALWAYS_DENY = ['Read(~/.claude/channels/discord/.env)']

export const PRESETS: Record<string, { label: string; rules: string[] }> = {
  git: {
    label: 'git อ่านอย่างเดียว (log, diff, status, show, merge-tree · pull/fetch ได้เฉพาะ repo ใน bot/repos/)',
    rules: ['Bash(git pull:*)', 'Bash(git fetch:*)', 'Bash(git log:*)', 'Bash(git diff:*)', 'Bash(git status:*)', 'Bash(git show:*)', 'Bash(git merge-tree:*)'],
  },
  gh: {
    label: 'GitHub CLI อ่านอย่างเดียว (ดู PR, issue, repo)',
    rules: ['Bash(gh pr list:*)', 'Bash(gh pr view:*)', 'Bash(gh pr diff:*)', 'Bash(gh issue list:*)', 'Bash(gh issue view:*)', 'Bash(gh repo view:*)'],
  },
  web: { label: 'ค้นเว็บและเปิดหน้าเว็บ (WebSearch, WebFetch)', rules: ['WebSearch', 'WebFetch'] },
  edit: { label: 'เขียนไฟล์ใน progress/ และ data/ ของบอต', rules: ['Edit(./progress/**)', 'Edit(./data/**)'] },
}
export const PRESET_DEFAULTS: Record<string, string> = { git: 'allow', gh: 'ask', web: 'ask', edit: 'allow' }

export const OUR_HOOK = '/settings-app/hooks/'
export const HOOKS: Record<'notify' | 'guard' | 'audit', { label: string; event: string; matcher: string; file: string }> = {
  notify: { label: 'แจ้ง owner ทาง DM เมื่อบอตออนไลน์/ออฟไลน์ พร้อมลิงก์เข้าแอป', event: 'SessionStart', matcher: 'startup', file: 'notify.ts' },
  // Every tool, so a tool the guard doesn't model (PowerShell, a new built-in) is refused by
  // its default branch instead of never being checked; known-safe tools exit at once.
  guard: { label: 'กันบอตออกนอกโฟลเดอร์ของตัวเอง อ่านข้อมูลลับ และแก้ไฟล์ตั้งค่าของตัวเอง (ปิดไม่ได้)', event: 'PreToolUse', matcher: '*', file: 'guard.ts' },
  audit: { label: 'บันทึกทุกเครื่องมือที่บอตใช้ (ดูได้ในหน้าบันทึก)', event: 'PostToolUse', matcher: '*', file: 'audit.ts' },
}
// Matched by file name, not the full command: the command holds the checkout's absolute path,
// and after the folder moves an exact match would read every hook as off and syncHooks would drop them.
const isOurHook = (cmd: unknown, file: string) => String(cmd ?? '').replace(/\\/g, '/').includes(OUR_HOOK + file)

// S3: the guard learns which workspace it guards from a policy file the app writes (one per
// workspace, named in that workspace's hook command), not from bot.config.json next to its code.
// Without an id: the workspace in use.
export const guardPolicyFile = (id = workspaceProfiles().active) => join(LOCAL_DIR, 'workspaces', id, 'guard.json')
// ROADMAP 2.2: the workspace's clone of the memory repository as lib/memory.ts set it up (the
// repository, its remote and the hash of the .git/config it wrote).
export const memoryRecordFile = (id = workspaceProfiles().active) => join(LOCAL_DIR, 'workspaces', id, 'memory.json')
export const hookCommand = (key: keyof typeof HOOKS, id?: string) => hookCommands(HOOKS_DIR, guardPolicyFile(id))[key]
// Written before any settings.json that names it: a guard pointed at a missing policy blocks
// every tool (fail closed), so the order only matters for the bot's first call after a change.
// The memory clone's config hash goes in only from the app's own record of setting it up.
export function writeGuardPolicy(id?: string, home: string = botDir()): void {
  mkdirSync(LOG_DIR, { recursive: true })
  const rec = readJson<{ config?: unknown } | null>(memoryRecordFile(id), null)
  const memory = typeof rec?.config === 'string' && /^[0-9a-f]{64}$/.test(rec.config) ? { config: rec.config } : undefined
  writeJson(guardPolicyFile(id), guardPolicy(home, LOG_DIR, [], subagentModels(readConfig().model), memory))
}
// Our hook entries for one workspace's settings.json (the guard always; the others as chosen).
export function hookEntries(choice: Record<string, boolean>, id?: string): Record<string, any[]> {
  const hooks: Record<string, any[]> = {}
  for (const [k, h] of Object.entries(HOOKS)) {
    if (!choice[k] && k !== 'guard') continue
    ;(hooks[h.event] ??= []).push({ matcher: h.matcher, hooks: [{ type: 'command', command: hookCommand(k as keyof typeof HOOKS, id) }] })
  }
  return hooks
}

export const readBotSettings = () => readJson<any>(botSettingsFile(), {})

// Discord senders can steer the bot session, so it never gets the owner's Chrome,
// claude.ai connectors or synced plugins, and its file tools stay inside its own folder
// (plus the attachment inbox). Re-applied on every write so nothing can drop it silently.
const DENIED_SERVERS = ['claude-in-chrome']
export function applyLockdown(s: any): any {
  s.disableClaudeAiConnectors = true
  // A project setting overrides the user's own settings file, so a disableAllHooks: true there
  // cannot switch the guard off for this folder (R-35; managed policy is the only higher level).
  s.disableAllHooks = false
  const denied: any[] = s.deniedMcpServers ?? []
  for (const name of DENIED_SERVERS) if (!denied.some(d => d.serverName === name)) denied.push({ serverName: name })
  s.deniedMcpServers = denied
  const perms = (s.permissions ??= {})
  perms.blockReadsOutsideWorkingDirectories = true
  const inbox = INBOX_DIR.replace(/\\/g, '/')
  const dirs: string[] = perms.additionalDirectories ?? []
  if (!dirs.includes(inbox)) dirs.push(inbox)
  perms.additionalDirectories = dirs
  for (const rule of ALWAYS_DENY) if (!(perms.deny ??= []).includes(rule)) perms.deny.push(rule)
  for (const tool of DISCORD_TOOLS) if (!(perms.allow ??= []).includes(tool)) perms.allow.unshift(tool)
  return s
}
export const writeBotSettings = (s: any) => writeJson(botSettingsFile(), applyLockdown(s))

export function ensureLockdown(): void {
  mkdirSync(INBOX_DIR, { recursive: true })
  writeGuardPolicy()
  writeBotSettings(readBotSettings())
  // syncClaudeAi* are only honored from settings.local.json, never the project file.
  const local = readJson<any>(botLocalSettingsFile(), {})
  writeJson(botLocalSettingsFile(), { ...local, syncClaudeAiPlugins: false, syncClaudeAiSkills: false })
}

export function lockdownState() {
  const s = readBotSettings()
  const local = readJson<any>(botLocalSettingsFile(), {})
  return {
    chromeBlocked: (s.deniedMcpServers ?? []).some((d: any) => d.serverName === 'claude-in-chrome'),
    connectorsBlocked: s.disableClaudeAiConnectors === true,
    syncedPluginsBlocked: local.syncClaudeAiPlugins === false,
    syncedSkillsBlocked: local.syncClaudeAiSkills === false,
    readsConfined: s.permissions?.blockReadsOutsideWorkingDirectories === true,
    tokenDenied: ALWAYS_DENY.every(r => (s.permissions?.deny ?? []).includes(r)),
    guardHook: (s.hooks?.PreToolUse ?? []).some((e: any) => e.matcher === HOOKS.guard.matcher && (e.hooks ?? []).some((x: any) => x.command === hookCommand('guard'))),
    hooksOn: s.disableAllHooks === false,
  }
}

export function presetState(perms: any): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, p] of Object.entries(PRESETS)) {
    if (p.rules.every(r => (perms.allow ?? []).includes(r))) out[k] = 'allow'
    else if (p.rules.every(r => (perms.deny ?? []).includes(r))) out[k] = 'deny'
    else out[k] = 'ask'
  }
  return out
}

const MANAGED_RULES = new Set([...Object.values(PRESETS).flatMap(p => p.rules), ...DISCORD_TOOLS, ...ALWAYS_DENY])
export function customRules(perms: any) {
  const pick = (list?: string[]) => (list ?? []).filter(r => !MANAGED_RULES.has(r))
  return { allow: pick(perms.allow), ask: pick(perms.ask), deny: pick(perms.deny) }
}

const RULE = /^[A-Za-z][\w-]*(\(.{1,300}\))?$/
export function validateRules(list: unknown, label: string): string[] {
  if (!Array.isArray(list)) throw new HttpError(400, `${label} ต้องเป็นรายการ`)
  const out = [...new Set(list.map(r => String(r).trim()).filter(Boolean))]
  for (const r of out) {
    if (!RULE.test(r) || /[\r\n]/.test(r)) throw new HttpError(400, `กฎไม่ถูกรูปแบบ: ${r} (ตัวอย่าง: Bash(npm test:*) หรือ WebFetch)`)
    if (MANAGED_RULES.has(r)) throw new HttpError(400, `${r} ถูกจัดการโดยชุดสำเร็จรูปอยู่แล้ว`)
  }
  return out
}

// The allow/ask/deny lists for presets plus custom rules (a missing preset = its default).
export function permissionsFor(presets: Record<string, string>, custom: { allow: string[]; ask: string[]; deny: string[] }) {
  const allow = [...DISCORD_TOOLS, ...custom.allow]
  const ask = [...custom.ask]
  const deny = [...ALWAYS_DENY, ...custom.deny]
  for (const [k, p] of Object.entries(PRESETS)) {
    const mode = presets[k] ?? PRESET_DEFAULTS[k]
    if (!['allow', 'ask', 'deny'].includes(mode)) throw new HttpError(400, `ค่าไม่ถูกต้อง: ${k}`)
    ;(mode === 'allow' ? allow : mode === 'deny' ? deny : ask).push(...p.rules)
  }
  return { allow, ask, deny }
}

export function savePermissions(presets: Record<string, string>, custom: { allow: string[]; ask: string[]; deny: string[] }): void {
  const s = readBotSettings()
  s.permissions = { ...(s.permissions ?? {}), ...permissionsFor(presets, custom) }
  writeBotSettings(s)
}

export function hookState(settings: any): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const [k, h] of Object.entries(HOOKS)) {
    out[k] = (settings.hooks?.[h.event] ?? []).some((e: any) => (e.hooks ?? []).some((x: any) => isOurHook(x.command, h.file)))
  }
  return out
}

export function saveHooks(choice: Record<string, boolean>): void {
  // The guard is the only limit that holds when the model is fooled or someone clicks Allow.
  choice = { ...choice, guard: true }
  writeGuardPolicy()
  const s = readBotSettings()
  const hooks: Record<string, any[]> = s.hooks ?? {}
  // Drop only hooks this app owns; anything else (e.g. graphify's) is left alone.
  for (const ev of Object.keys(hooks)) {
    hooks[ev] = hooks[ev]
      .map(e => ({ ...e, hooks: (e.hooks ?? []).filter((x: any) => !String(x.command ?? '').includes(OUR_HOOK)) }))
      .filter(e => e.hooks.length)
    if (!hooks[ev].length) delete hooks[ev]
  }
  for (const [event, entries] of Object.entries(hookEntries(choice))) (hooks[event] ??= []).push(...entries)
  if (Object.keys(hooks).length) s.hooks = hooks
  else delete s.hooks
  writeBotSettings(s)
}

// Rewrites our hook entries from the current definitions (keeping which are on), so a matcher
// changed in a new version reaches settings.json without the owner re-saving hooks.
export const syncHooks = () => saveHooks(hookState(readBotSettings()))

export const autostartEnabled = () => existsSync(STARTUP_SHORTCUT)
