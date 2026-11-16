// Every file the settings app reads or writes, and the rules that keep them consistent.
import { PERSONAL_KINDS, type NotifyFor, type PersonalKind } from './notices'
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { LEAVES, defaults } from './settings/leaves'
import { SCHEMA_VERSION, newerLayout } from './settings/meta'
import { CLAUDE_CONFIG_DIR } from './settings/schema/bot'
import { EMAIL_RE } from './settings/schema/remote'
import { WORKSPACE_ID } from './settings/schema/workspace'
import { guardPolicy, hookCommands, subagentEfforts, subagentModels } from './project'
import { knownModels } from './claude-models'
import { isAdvisor, type AdvisorId } from './contract/models'
import { addedRisk, compilePeople, settingsNeeds } from './roles/compile'
import { OWNER_ROLES, ROLE_COMMANDS, parseRoleDefs, type RoleDef } from './settings/schema/roles'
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
// Under `bun test` (which sets NODE_ENV to test) the folders must be a test's own, and the instance a safe one:
// tests/settings/setup.ts sets both before any app module loads. On 2026-11-15 a new test file imported the
// app's code before that setup, and its run wrote a made-up worker into the real bot.config.json and rewrote the
// real guard policy while the bot was running. That mistake now stops here, at the import, before anything is
// read or written.
if (process.env.NODE_ENV === 'test' && (!process.env.SETTINGS_ROOT || !SAFE)) {
  throw new Error("a test loaded the app's code before tests/settings/setup: import './setup' first, or the real bot.config.json is read and written")
}
export const APP_DIR = resolve(import.meta.dir, '..')
export const CONFIG_FILE = join(ROOT, 'bot.config.json')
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
      return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    } catch (e) {
      if (attempt >= 2) throw new HttpError(503, `อ่านไฟล์ ${file} ไม่ได้ (${(e as Error).message}) แก้ไฟล์ให้เป็น JSON ที่ถูกต้องแล้วลองใหม่`)
      pause(50 * (attempt + 1))
    }
  }
}

// For files the app can rebuild (sessions, room times, tunnel records): a damaged one,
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

// Which DMs owners get. Login links an owner asks for are always sent.
export type Notify = { online: boolean; offline: boolean; url: boolean }
// Who may use a room (docs/ADR-004). An empty list means everyone in the room, as in the plugin.
// `guild`: the server the room is in (ADR-019 S2). A room whose server is not one of the chosen ones is never
// handed to the plugin (lib/rooms.ts), and one with no server at all counts as such.
export type RoomAccess = { allowFrom: string[]; guild?: string }

export type Config = {
  workspace: string
  channelPlugin: string
  // The Discord servers the bot works in (ADR-019 S1): the only ones whose rooms and commands count. Empty: none.
  guildIds: string[]
  // The first of them, written beside the list and never read by this app: a release from before ADR-019 reads
  // only this key, and a roll-back to one must still find its server (see readConfig).
  guildId?: string
  clientId: string
  owners: string[]
  model: string
  effort: string
  permissionMode: string
  sessionName: string
  settingsPort: number
  remoteAccess: boolean
  autoStartBot: boolean
  roomAccess: Record<string, RoomAccess>
  notify: Notify
  notifyFor: NotifyFor
  [k: string]: unknown
}

// What each owner switched off for themself (lib/notices.ts noticeRecipients). Only a Discord id, a
// known kind and the value false are kept: anything else in the file reads as "not switched off".
export function notifyForOf(raw: unknown): NotifyFor {
  const out: NotifyFor = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!SNOWFLAKE.test(id) || !v || typeof v !== 'object') continue
    const off = PERSONAL_KINDS.filter(k => (v as Record<string, unknown>)[k] === false)
    if (off.length) out[id] = Object.fromEntries(off.map(k => [k, false]))
  }
  return out
}

// One owner's switches, from the page. on = get it (the entry is dropped), off = kept as false.
export function saveNotifyFor(id: string, body: unknown): NotifyFor {
  snowflake(id, 'User ID')
  const cfg = readConfig()
  if (!cfg.owners.includes(id)) throw new HttpError(404, 'ตั้งการแจ้งเตือนได้เฉพาะ owner')
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'คำขอไม่ถูกต้อง')
  const mine: Partial<Record<PersonalKind, boolean>> = { ...(cfg.notifyFor[id] ?? {}) }
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (!(PERSONAL_KINDS as readonly string[]).includes(k) || typeof v !== 'boolean') throw new HttpError(400, 'ไม่รู้จักการแจ้งเตือนนี้')
    if (v) delete mine[k as PersonalKind]
    else mine[k as PersonalKind] = false
  }
  const next = { ...cfg.notifyFor }
  if (Object.keys(mine).length) next[id] = mine
  else delete next[id]
  writeConfig({ ...cfg, notifyFor: next })
  return next
}

// A hand-edited file: an entry that cannot be read is no room at all. A list that held only bad ids
// is dropped too: read as empty it would open the room to everyone.
// `home`: the server of a room that names none: the one server of a file from before ADR-019.
export function roomAccessOf(raw: unknown, home?: string): Record<string, RoomAccess> {
  const out: Record<string, RoomAccess> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [id, r] of Object.entries<any>(raw)) {
    const list = r?.allowFrom
    if (!SNOWFLAKE.test(id) || !Array.isArray(list)) continue
    const valid = [...new Set(list.filter((x: unknown): x is string => typeof x === 'string' && SNOWFLAKE.test(x)))]
    if (list.length && !valid.length) continue
    const guild = typeof r?.guild === 'string' && SNOWFLAKE.test(r.guild) ? r.guild : home
    out[id] = guild ? { allowFrom: valid, guild } : { allowFrom: valid }
  }
  return out
}

// The chosen servers as the file names them: `guildIds`, or the one `guildId` of a file from before ADR-019.
export function guildIdsOf(raw: any): string[] {
  const list: unknown[] = Array.isArray(raw?.guildIds) ? raw.guildIds : typeof raw?.guildId === 'string' ? [raw.guildId] : []
  return [...new Set(list.filter((x): x is string => typeof x === 'string' && SNOWFLAKE.test(x)))]
}

// The top-level keys discord-bot.ps1 reads, with the schema's defaults (sonnet/medium: the
// cheaper everyday model, not the most expensive one). They are always present in the file.
export const CONFIG_DEFAULTS: Record<string, unknown> = Object.fromEntries(
  LEAVES.filter(l => l.meta.store === 'config' && l.meta.legacy).map(l => [l.meta.at!, l.default]))

export function readConfig(): Config {
  const raw = readJson<any>(CONFIG_FILE, {})
  const owners: string[] = Array.isArray(raw.owners) ? raw.owners : raw.ownerId ? [raw.ownerId] : []
  const { ownerId: _legacy, ...rest } = raw
  const guildIds = guildIdsOf(raw)
  // The old key mirrors the first chosen server in every write. On 2026-11-15 a write dropped it while the
  // deployed app still read it, and that app lost its server until the file was repaired: a release from
  // before ADR-019 must keep working on this file, for a roll-back. With no server chosen the key goes.
  if (guildIds.length) rest.guildId = guildIds[0]
  else delete rest.guildId
  const d = defaults()
  // Missing keys are added after the file's own, so a write never reorders the owner's file.
  for (const [k, v] of Object.entries(CONFIG_DEFAULTS)) if (!Object.hasOwn(rest, k)) rest[k] = v
  return {
    ...rest,
    owners: [...new Set(owners.filter(o => SNOWFLAKE.test(o)))],
    guildIds,
    roomAccess: roomAccessOf(raw.roomAccess, guildIds.length === 1 ? guildIds[0] : undefined),
    notify: { ...d.notify, ...(raw.notify ?? {}) },
    notifyFor: notifyForOf(raw.notifyFor),
  } as Config
}

// A file written by a newer app version may hold keys this code would drop or misread on the
// way back: it stays as it is until this app is updated (lib/settings/migrations.ts).
export function assertConfigWritable(config: object): void {
  const raw = config as { $schemaVersion?: unknown }
  if (newerLayout(raw.$schemaVersion)) {
    throw new HttpError(409, `bot.config.json มาจากแอปเวอร์ชันใหม่กว่า (layout v${raw.$schemaVersion} > v${SCHEMA_VERSION}) จึงเปิดแบบอ่านอย่างเดียว อัปเดตแอปก่อนแก้ค่า`)
  }
}
export const writeConfig = (c: Config) => { assertConfigWritable(c); writeJson(CONFIG_FILE, c) }

// The bot's own Claude Code folder (docs/LOCAL-RUN.md). '' means ~/.claude, as always. A value that
// fails the rule counts as '' here, and discord-bot.ps1 refuses to start the bot on it.
export function botConfigDir(): string {
  const v = (readConfig().bot as { claudeConfigDir?: unknown } | undefined)?.claudeConfigDir
  return typeof v === 'string' && CLAUDE_CONFIG_DIR.test(v) ? v : ''
}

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
// Who may use the bot is one list for the whole bot (docs/ADR-020 E9): the roles.json of this checkout's bot
// folder, whichever workspace is in use. Until 2026-11-15 it was the file of the workspace in use, so a switch
// showed another folder's list, compiled every guard policy from it, and could bring back a person an owner
// had removed. Each workspace still gets a copy of the list (mirrorPeople), because the bot's CLAUDE.md tells
// it to look in its own folder.
export const rolesFile = () => join(ROOT, 'bot', 'roles.json')
const PEOPLE_MARK = join(LOCAL_DIR, 'people-list.json')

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

// ---------- roles.json (soft per-user rules the bot itself checks) ----------

export const COMMANDS: readonly string[] = ROLE_COMMANDS
// The roles themselves are a setting (ADR-005): what each may ask for and which guard rules it unlocks.
export const roleDefs = (): Record<string, RoleDef> => parseRoleDefs((readConfig() as { roles?: { defs?: unknown } }).roles?.defs)
const roleDefaults = (): Record<string, string[]> => Object.fromEntries(Object.entries(roleDefs()).map(([id, d]) => [id, [...d.commands]]))
export type RoleEntry = { role: string; commands: string[] | null; topics: string[] }
export type Roles = { roleDefaults: Record<string, string[]>; users: Record<string, RoleEntry> }

// The move to one list, made once: the file of the workspace in use at that moment is the one taken, because
// it is the list the guard enforces today. Taking the bot folder's own instead could bring back a person who was
// removed while another workspace was in use. The file it replaces is kept under .local/backups.
export function adoptActivePeople(): void {
  if (existsSync(PEOPLE_MARK)) return
  const active = join(botDir(), 'roles.json')
  let from = 'bot'
  if (!samePath(active, rolesFile()) && existsSync(active)) {
    if (existsSync(rolesFile())) {
      mkdirSync(join(LOCAL_DIR, 'backups'), { recursive: true })
      copyFileSync(rolesFile(), join(LOCAL_DIR, 'backups', `roles.${Date.now()}.json`))
    }
    mkdirSync(dirname(rolesFile()), { recursive: true })
    copyFileSync(active, rolesFile())
    from = active
  }
  writeJson(PEOPLE_MARK, { v: 1, at: new Date().toISOString(), from })
}
export function readRoles(): Roles {
  adoptActivePeople()
  const r = readJson<any>(rolesFile(), {})
  return { roleDefaults: roleDefaults(), users: r.users ?? {} }
}
// The copy of the list in every workspace folder but the bot folder's own, which holds the list itself. What
// the guard enforces is its policy, compiled from the list by this app; the copy is what the bot reads to
// answer "your role does not include that". Returns the workspaces whose copy could not be written.
export function mirrorPeople(): string[] {
  const list = { roleDefaults: roleDefaults(), users: readRoles().users }
  const failed: string[] = []
  for (const [id, p] of Object.entries(workspaceProfiles().profiles)) {
    if (!p.valid) continue
    const home = workspaceHomePath(p.home)
    if (samePath(join(home, 'roles.json'), rolesFile()) || !existsSync(home)) continue
    try { writeJson(join(home, 'roles.json'), list) } catch { failed.push(id) }
  }
  return failed
}
// Who holds which role is also what the guard enforces, so its policy follows every write, and so does every
// workspace's copy.
export function writeRoles(r: Roles): void {
  adoptActivePeople()
  writeJson(rolesFile(), { roleDefaults: roleDefaults(), users: r.users })
  mirrorPeople()
  refreshGuardPolicies()
}

// Owners are config.owners; everything else follows from it: owners can always DM the bot
// (permission prompts are relayed to the DM allowlist) and carry the owner role.
// This is a repair that runs when the app and the bot start, and asks nobody. Owner can hold rights
// since 2026-11-11, so a move that would add rights to the person is not made here: they stay on the
// role they have until someone gives them the other on the Roles page, where it is asked (ADR-005).
export function syncOwners(): void {
  const defs = roleDefs()
  const adds = (from: string | undefined, to: string) => addedRisk(from !== undefined && Object.hasOwn(defs, from) ? defs[from] : null, defs[to]) !== 'low'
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
    if (!OWNER_ROLES.includes(r.users[id]?.role) && !adds(r.users[id]?.role, 'owner')) { r.users[id] = { role: 'owner', commands: null, topics: r.users[id]?.topics ?? [] }; rolesChanged = true }
  }
  for (const [id, u] of Object.entries(r.users)) {
    if (u.role === 'owner' && !owners.includes(id) && !adds('owner', 'dev')) { u.role = 'dev'; rolesChanged = true }
  }
  if (rolesChanged) writeRoles(r)
}

// ---------- bot/.claude/settings.json: permissions, hooks, lockdown ----------

export const DISCORD_TOOLS = ['reply', 'react', 'edit_message', 'fetch_messages', 'download_attachment']
  .map(t => `mcp__plugin_discord_discord__${t}`)
// The second one on down is what a role with files.read could otherwise reach. These hold in every mode,
// come before the guard, and also keep the files out of Grep and Glob, which the guard cannot do
// (measured, ADR-005 "R0"). //** is every drive.
export const ALWAYS_DENY = ['Read(~/.claude/channels/discord/.env)',
  ...['.env', '.env.*', '*.pem', '*.key', '*.pfx', '*.p12', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519', '.git-credentials', '.netrc', '_netrc', '.npmrc', '.pypirc'].map(n => `Read(//**/${n})`),
  'Read(~/.claude.json)', 'Read(~/.claude.json.*)']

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
// Always all on (owner ANKIDUN, 2026-11-05): the DMs are controlled by the notify switches alone.
export const HOOKS: Record<'notify' | 'guard' | 'audit', { event: string; matcher: string; onFailure?: 'block' }> = {
  notify: { event: 'SessionStart', matcher: 'startup' },
  // Every tool, so a tool the guard doesn't model (PowerShell, a new built-in) is refused by
  // its default branch instead of never being checked; known-safe tools exit at once.
  // onFailure: a guard that cannot answer (file missing or broken, bun missing, a crash, a hang)
  // stops the tool. Without it Claude Code runs the tool (docs/research/hook-failure-2026-11-05.md).
  guard: { event: 'PreToolUse', matcher: '*', onFailure: 'block' },
  audit: { event: 'PostToolUse', matcher: '*' },
}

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
  writeJson(guardPolicyFile(id), guardPolicy(home, LOG_DIR, [], subagentModels(readConfig().model, knownModels()), memory, botConfigDir(), compilePeople(roleDefs(), readRoles().users), subagentEfforts(readConfig().effort, (readConfig() as { director?: { progress?: { effort?: unknown } } }).director?.progress?.effort)))
}
// Every workspace's policy, after roles change: the guard reads its own on every call, so this is live.
export function refreshGuardPolicies(): void {
  for (const [id, p] of Object.entries(workspaceProfiles().profiles)) if (p.valid) writeGuardPolicy(id, workspaceHomePath(p.home))
}
// Our hook entries for one workspace's settings.json.
export function hookEntries(id?: string): Record<string, any[]> {
  const hooks: Record<string, any[]> = {}
  for (const [k, h] of Object.entries(HOOKS)) {
    const hook = { type: 'command', command: hookCommand(k as keyof typeof HOOKS, id), ...(h.onFailure ? { onFailure: h.onFailure } : {}) }
    ;(hooks[h.event] ??= []).push({ matcher: h.matcher, hooks: [hook] })
  }
  return hooks
}

export const readBotSettings = () => readJson<any>(botSettingsFile(), {})

// Discord senders can steer the bot session, so it never gets the owner's Chrome,
// claude.ai connectors or synced plugins, and its file tools stay inside its own folder
// (plus the attachment inbox). Re-applied on every write so nothing can drop it silently.
const DENIED_SERVERS = ['claude-in-chrome']
// Instruction files under any repos/ folder, as globs on absolute paths: never loaded by the bot.
// Anchored on the bot folder's own name: a checkout that itself sits under a folder named repos
// (C:\Users\x\source\repos\project) must not have the bot's own CLAUDE.md and .claude excluded.
export const repoInstructions = (home: string): string[] => ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', '.claude/**'].map(f => `**/${basename(home)}/repos/**/${f}`)
// The advisor the settings name, or null for off. Anything else in the file (a hand edit, a name Claude Code's
// advisor does not take) is off. Fable is one of them since 2026-11-15 (ADR-018 D2).
export const advisorOf = (config: any): AdvisorId | null => (isAdvisor(config?.bot?.advisor) ? config.bot.advisor : null)
export function applyLockdown(s: any): any {
  s.disableClaudeAiConnectors = true
  // A project setting overrides the user's own settings file, so a disableAllHooks: true there
  // cannot switch the guard off for this folder (R-35). settings.local.json outranks this file, so
  // ensureLockdown removes the key there; managed policy and --settings are higher still, and the
  // bot's start uses neither.
  s.disableAllHooks = false
  // The advisor (bot.advisor). This file is the only place that decides it for the bot: the bot runs
  // as the PC's own Windows user and so also loads that user's ~/.claude/settings.json, where
  // /advisor saves its choice. On 2026-11-11 that file said fable, and the bot on opus asked a Fable
  // advisor four times in one round. A project file cannot unset a user's key, so "off" is the
  // environment switch that makes Claude Code ignore every advisorModel (docs: env-vars).
  const advisor = advisorOf(readJson<any>(CONFIG_FILE, {}))
  const env: Record<string, string> = { ...(s.env && typeof s.env === 'object' ? s.env : {}) }
  if (advisor) { s.advisorModel = advisor; delete env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL }
  else { delete s.advisorModel; env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL = '1' }
  if (Object.keys(env).length) s.env = env
  else delete s.env
  // The same leak, measured the same day: the PC user's own outputStyle (Explanatory) reached the bot,
  // which then wrote "Insight" boxes nobody on Discord sees, on the bot's model. A project file outranks
  // the user's (docs: output-styles), so the bot gets the default style unless this file already names
  // one: a style chosen for the bot on purpose stays.
  if (s.outputStyle === undefined) s.outputStyle = 'default'
  // What sits under repos/ comes from outside: a game repository the app cloned, and the notes of
  // the memory repository. Claude Code loads a CLAUDE.md, a CLAUDE.local.md, an AGENTS.md and the
  // rules of a .claude folder as instructions the moment the bot reads a file beside them (docs:
  // memory, "files in subdirectories load on demand"), and a game made with Claude Code has them.
  // The guard keeps the bot from writing such files; this keeps it from obeying ones that arrive
  // by a clone (docs: memory, "Exclude specific CLAUDE.md files"). The owner's own entries stay.
  const excludes: string[] = Array.isArray(s.claudeMdExcludes) ? s.claudeMdExcludes.filter((x: unknown) => typeof x === 'string') : []
  for (const pattern of repoInstructions(botDir())) if (!excludes.includes(pattern)) excludes.push(pattern)
  s.claudeMdExcludes = excludes
  const denied: any[] = s.deniedMcpServers ?? []
  for (const name of DENIED_SERVERS) if (!denied.some(d => d.serverName === name)) denied.push({ serverName: name })
  s.deniedMcpServers = denied
  const perms = (s.permissions ??= {})
  // Open only as far as the roles in use need (ADR-005 "R0"): the guard still decides per person.
  const needs = settingsNeeds(compilePeople(roleDefs(), readRoles().users))
  perms.blockReadsOutsideWorkingDirectories = !needs.wholeDiskRead
  // While the read limit above is on, Claude Code does not count this list when it comes from this
  // file (measured on 2.1.302, docs/research/attachment-inbox-2026-11-10.md). What opens the folders is
  // discord-bot.ps1 at the bot's start: it reads the people in the guard's policy file, the same
  // source as here, and hands the inbox and their folders to Claude Code in a --settings file.
  const inbox = INBOX_DIR.replace(/\\/g, '/')
  perms.additionalDirectories = [inbox, ...needs.folders.filter(d => d !== inbox)]
  for (const rule of ALWAYS_DENY) if (!(perms.deny ??= []).includes(rule)) perms.deny.push(rule)
  for (const tool of DISCORD_TOOLS) if (!(perms.allow ??= []).includes(tool)) perms.allow.unshift(tool)
  return s
}
// Settings that only reach the bot when it restarts. The browser can't remember this across reloads
// and devices, so the change time is kept here and compared with the bot's start time (server.ts).
export const RESTART_FILE = join(LOCAL_DIR, 'restart.json')
export const markRestartNeeded = () => writeJson(RESTART_FILE, { changedAt: Date.now() })
// The bot reads this file, and through the launcher the folders its file tools may read, at its start.
// So a write that really changes it asks for a restart, whoever makes it: the role page, the people
// page, the permissions page (audit R-44). On 2026-11-10 an owner became Admin on the role page,
// nothing said a restart was needed, and the bot kept refusing until one happened.
export function writeBotSettings(s: any): void {
  const before = JSON.stringify(readBotSettings())
  const next = applyLockdown(s)
  writeJson(botSettingsFile(), next)
  if (JSON.stringify(next) !== before) markRestartNeeded()
}

export function ensureLockdown(): void {
  mkdirSync(INBOX_DIR, { recursive: true })
  writeGuardPolicy()
  writeBotSettings(readBotSettings())
  // syncClaudeAi* are only honored from settings.local.json, never the project file.
  const local = readJson<any>(botLocalSettingsFile(), {})
  delete local.disableAllHooks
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
    // A role in use may need reads opened (applyLockdown): that is not the lockdown failing.
    readsConfined: s.permissions?.blockReadsOutsideWorkingDirectories === true || settingsNeeds(compilePeople(roleDefs(), readRoles().users)).wholeDiskRead,
    tokenDenied: ALWAYS_DENY.every(r => (s.permissions?.deny ?? []).includes(r)),
    guardHook: (s.hooks?.PreToolUse ?? []).some((e: any) => e.matcher === HOOKS.guard.matcher && (e.hooks ?? []).some((x: any) => x.command === hookCommand('guard') && x.onFailure === HOOKS.guard.onFailure)),
    hooksOn: s.disableAllHooks === false && local.disableAllHooks !== true,  }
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

// Rewrites our hook entries from the current definitions, at every app start and before every bot
// start the app makes (lib/botctl.ts generate): all of them on, so one taken out of the file comes
// back and a matcher changed in a new version reaches settings.json without anyone saving anything.
// A running bot picks the file up within seconds (docs/research/hook-failure-2026-11-05.md).
export function syncHooks(): void {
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
  for (const [event, entries] of Object.entries(hookEntries())) (hooks[event] ??= []).push(...entries)
  s.hooks = hooks
  writeBotSettings(s)
}

export const autostartEnabled = () => existsSync(STARTUP_SHORTCUT)
