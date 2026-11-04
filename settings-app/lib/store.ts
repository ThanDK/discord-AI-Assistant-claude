// Every file the settings app reads or writes, and the rules that keep them consistent.
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'

// SETTINGS_ROOT points a test instance at a copy of the data; code and the helper script always
// come from this checkout. SETTINGS_SAFE=1 makes that instance unable to reach Discord, start or
// stop anything, or open a tunnel.
export const CODE_ROOT = resolve(import.meta.dir, '..', '..')
export const ROOT = process.env.SETTINGS_ROOT ?? CODE_ROOT
export const SAFE = process.env.SETTINGS_SAFE === '1'
export const APP_DIR = resolve(import.meta.dir, '..')
export const CONFIG_FILE = join(ROOT, 'bot.config.json')
export const LOCAL_DIR = join(ROOT, '.local')
export const SCRIPT = join(CODE_ROOT, 'discord-bot.ps1')
export const HOOKS_DIR = join(APP_DIR, 'hooks')
export const LOG_DIR = join(ROOT, 'logs')
export const STATE_DIR = process.env.DISCORD_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'discord')
export const ACCESS_FILE = join(STATE_DIR, 'access.json')
export const APPROVED_DIR = join(STATE_DIR, 'approved')
export const ENV_FILE = join(STATE_DIR, '.env')
export const INBOX_DIR = join(STATE_DIR, 'inbox')
export const STARTUP_SHORTCUT = join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Discord Coordinator.lnk')

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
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
export function writeJson(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n')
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
export const MODE_DEFAULTS: ChannelMode = { mode: 'mention', activeDefault: 15, activeMax: 120 }
// Which DMs owners get. Login links an owner asks for are always sent.
export type Notify = { online: boolean; offline: boolean; url: boolean }
const NOTIFY_DEFAULTS: Notify = { online: true, offline: true, url: true }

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

// Same as bot.config.example.json: the cheaper everyday model, not the most expensive one.
const CONFIG_DEFAULTS = {
  model: 'sonnet',
  effort: 'medium',
  permissionMode: 'manual',
  sessionName: 'discord-coordinator',
  settingsPort: 7878,
  remoteAccess: false,
  autoStartBot: false,
}
const TRIGGER_DEFAULTS: Triggers = { slash: false, bang: false, keywords: [], custom: [] }

export function readConfig(): Config {
  const raw = readJson<any>(CONFIG_FILE, {})
  const owners: string[] = Array.isArray(raw.owners) ? raw.owners : raw.ownerId ? [raw.ownerId] : []
  const { ownerId: _legacy, ...rest } = raw
  return {
    ...CONFIG_DEFAULTS,
    ...rest,
    owners: [...new Set(owners.filter(o => SNOWFLAKE.test(o)))],
    triggers: { ...TRIGGER_DEFAULTS, ...(raw.triggers ?? {}) },
    channelModes: raw.channelModes ?? {},
    notify: { ...NOTIFY_DEFAULTS, ...(raw.notify ?? {}) },
  }
}

export const writeConfig = (c: Config) => writeJson(CONFIG_FILE, c)

// Addresses for Cloudflare's email-PIN gate (`cloudflared --allowed-mail`). Kept to a plain
// pattern because discord-bot.ps1 passes them on an unquoted command line.
// Both sides lowercase before filtering (discord-bot.ps1 does the same), so the list the
// tunnel was started with always compares equal to this one; a mismatch restarts the tunnel.
export const EMAIL_RE = /^(\*|[a-z0-9._%+-]+)@[a-z0-9.-]+\.[a-z]{2,}$/
export const remoteEmails = (c: Config = readConfig()): string[] =>
  (Array.isArray(c.remoteEmails) ? c.remoteEmails : []).map(e => String(e).trim().toLowerCase()).filter(e => EMAIL_RE.test(e))

// One-time move from the single `ownerId` of v1 to an `owners` list; anyone v1 tagged
// with the owner role keeps owner rights.
export function migrateConfig(): void {
  const raw = readJson<any>(CONFIG_FILE, {})
  if (Array.isArray(raw.owners)) return
  const fromRoles = Object.entries(readRoles().users).filter(([, u]) => u.role === 'owner').map(([id]) => id)
  const owners = [...new Set([raw.ownerId, ...fromRoles].filter(id => typeof id === 'string' && SNOWFLAKE.test(id)))]
  delete raw.ownerId
  writeJson(CONFIG_FILE, { ...CONFIG_DEFAULTS, ...raw, owners })
  syncOwners()
}

// ---- Workspace profiles (pre-code: switching arrives with the / commands, HANDOFF §6D) ----
// `workspace` stays the single source of truth for the bot's folder, because the guard and
// discord-bot.ps1 already read it. A profile is a named bundle (folder + model + effort) that a
// later switch applies by stopping the bot, writing those keys, and starting it again.
// A plain relative folder under the repo only: "..", a drive, a leading slash or a hidden
// segment would move the guard's root. The guard and the ps1 repeat this exact rule.
const WORKSPACE_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/
export const validWorkspaceDir = (d: unknown): d is string =>
  typeof d === 'string' && d.length > 0 && d.length <= 100 && d.split('/').every(s => WORKSPACE_SEGMENT.test(s))

// Shape follows docs/research/panel-architecture.md §c: `workspaces.<id>.{label, home, bot}`.
// Only relative homes under the repo are understood here; absolute homes under a
// workspacesRoot come with W1 together with their own validator (shared with the guard).
export type WorkspaceProfile = { label: string; home: string; model?: string; effort?: string; valid: boolean }
export function workspaceProfiles(c: Config = readConfig()) {
  const current = c.workspace ?? 'bot'
  const raw = c.workspaces
  const profiles: Record<string, WorkspaceProfile> = {}
  if (raw && typeof raw === 'object') {
    for (const [id, p] of Object.entries<any>(raw)) {
      if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(id) || !p || typeof p !== 'object') continue
      profiles[id] = { label: String(p.label ?? id).slice(0, 40), home: String(p.home ?? ''), model: p.bot?.model, effort: p.bot?.effort, valid: validWorkspaceDir(p.home) }
    }
  }
  // The folder in use is always listed, so a config without workspaces behaves exactly as before.
  let active = Object.keys(profiles).find(id => profiles[id].home === current)
  if (!active) profiles[active = 'current'] = { label: current, home: current, valid: validWorkspaceDir(current) }
  return { active, profiles, switchable: false }
}

export const botDir = () => { const w = readConfig().workspace; return join(ROOT, validWorkspaceDir(w) ? w : 'bot') }
export const botSettingsFile = () => join(botDir(), '.claude', 'settings.json')
export const botLocalSettingsFile = () => join(botDir(), '.claude', 'settings.local.json')
export const rolesFile = () => join(botDir(), 'roles.json')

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

export function triggerPatterns(t: Triggers): string[] {
  return [...(t.slash ? [SLASH_PATTERN] : []), ...(t.bang ? [BANG_PATTERN] : []), ...t.keywords.map(escapeRe), ...t.custom]
}

export function applyTriggers(): void {
  const a = readAccess()
  const patterns = triggerPatterns(readConfig().triggers)
  if (patterns.length) a.mentionPatterns = patterns
  else delete a.mentionPatterns
  writeAccess(a)
}

// v2 edited mentionPatterns directly; keep those as custom patterns the first time.
export function migrateTriggers(): void {
  const raw = readJson<any>(CONFIG_FILE, {})
  if (raw.triggers) return
  const existing = readAccess().mentionPatterns ?? []
  raw.triggers = { ...TRIGGER_DEFAULTS, custom: existing.filter(p => p !== SLASH_PATTERN && p !== BANG_PATTERN) }
  writeJson(CONFIG_FILE, raw)
}

// The mode lives in config only. requireMention in access.json is derived from it (and from
// any running listen window) and never read back, or a temporary window would look like
// "listen" and become permanent.
export function channelModeOf(id: string): ChannelMode {
  return { ...MODE_DEFAULTS, ...(readConfig().channelModes[id] ?? {}) }
}

export const wantsRequireMention = (id: string, listening: boolean) => !(channelModeOf(id).mode === 'listen' || listening)

// Groups enabled before channelModes existed (or through the plugin's own /discord:access)
// get an explicit mode once, read from access.json while no listen window can be running.
export function migrateChannelModes(): void {
  const cfg = readConfig()
  const windows = readJson<Record<string, unknown>>(join(LOCAL_DIR, 'listen.json'), {})
  let changed = false
  for (const [id, g] of Object.entries(readAccess().groups)) {
    if (cfg.channelModes[id]) continue
    cfg.channelModes[id] = { ...MODE_DEFAULTS, mode: g.requireMention === false && !windows[id] ? 'listen' : 'mention' }
    changed = true
  }
  if (changed) writeConfig(cfg)
}

// ---------- roles.json (soft per-user rules the bot itself checks) ----------

export const COMMANDS = ['chat', '/help', '/status', '/progress-record', '/progress-next', '/next', '/conflicts', '/resolve',
  '/docs', '/diff', '/graph', '/skills', '/approve', '/replan', '/pause', '/resume']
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

const hookCommand = (file: string, arg = '') => `bun "${HOOKS_DIR.replace(/\\/g, '/')}/${file}"${arg ? ` ${arg}` : ''}`
export const OUR_HOOK = '/settings-app/hooks/'
export const HOOKS: Record<string, { label: string; event: string; matcher: string; file: string; command: string }> = {
  notify: { label: 'แจ้ง owner ทาง DM เมื่อบอตออนไลน์/ออฟไลน์ พร้อมลิงก์เข้าแอป', event: 'SessionStart', matcher: 'startup', file: 'notify.ts', command: hookCommand('notify.ts', 'online') },
  // Every tool, so a tool the guard doesn't model (PowerShell, a new built-in) is refused by
  // its default branch instead of never being checked; known-safe tools exit at once.
  guard: { label: 'กันบอตออกนอกโฟลเดอร์ของตัวเอง อ่านข้อมูลลับ และแก้ไฟล์ตั้งค่าของตัวเอง (ปิดไม่ได้)', event: 'PreToolUse', matcher: '*', file: 'guard.ts', command: hookCommand('guard.ts') },
  audit: { label: 'บันทึกทุกเครื่องมือที่บอตใช้ (ดูได้ในหน้าบันทึก)', event: 'PostToolUse', matcher: '*', file: 'audit.ts', command: hookCommand('audit.ts') },
}
// Matched by file name, not the full command: the command holds the checkout's absolute path,
// and after the folder moves an exact match would read every hook as off and syncHooks would drop them.
const isOurHook = (cmd: unknown, file: string) => String(cmd ?? '').replace(/\\/g, '/').includes(OUR_HOOK + file)

export const readBotSettings = () => readJson<any>(botSettingsFile(), {})

// Discord senders can steer the bot session, so it never gets the owner's Chrome,
// claude.ai connectors or synced plugins, and its file tools stay inside its own folder
// (plus the attachment inbox). Re-applied on every write so nothing can drop it silently.
const DENIED_SERVERS = ['claude-in-chrome']
function applyLockdown(s: any): any {
  s.disableClaudeAiConnectors = true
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
    guardHook: (s.hooks?.PreToolUse ?? []).some((e: any) => e.matcher === HOOKS.guard.matcher && (e.hooks ?? []).some((x: any) => x.command === HOOKS.guard.command)),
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

export function savePermissions(presets: Record<string, string>, custom: { allow: string[]; ask: string[]; deny: string[] }): void {
  const s = readBotSettings()
  const allow = [...DISCORD_TOOLS, ...custom.allow]
  const ask = [...custom.ask]
  const deny = [...ALWAYS_DENY, ...custom.deny]
  for (const [k, p] of Object.entries(PRESETS)) {
    const mode = presets[k] ?? PRESET_DEFAULTS[k]
    if (!['allow', 'ask', 'deny'].includes(mode)) throw new HttpError(400, `ค่าไม่ถูกต้อง: ${k}`)
    ;(mode === 'allow' ? allow : mode === 'deny' ? deny : ask).push(...p.rules)
  }
  s.permissions = { ...(s.permissions ?? {}), allow, ask, deny }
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
  const s = readBotSettings()
  const hooks: Record<string, any[]> = s.hooks ?? {}
  // Drop only hooks this app owns; anything else (e.g. graphify's) is left alone.
  for (const ev of Object.keys(hooks)) {
    hooks[ev] = hooks[ev]
      .map(e => ({ ...e, hooks: (e.hooks ?? []).filter((x: any) => !String(x.command ?? '').includes(OUR_HOOK)) }))
      .filter(e => e.hooks.length)
    if (!hooks[ev].length) delete hooks[ev]
  }
  for (const [k, h] of Object.entries(HOOKS)) {
    if (!choice[k]) continue
    ;(hooks[h.event] ??= []).push({ matcher: h.matcher, hooks: [{ type: 'command', command: h.command }] })
  }
  if (Object.keys(hooks).length) s.hooks = hooks
  else delete s.hooks
  writeBotSettings(s)
}

// Rewrites our hook entries from the current definitions (keeping which are on), so a matcher
// changed in a new version reaches settings.json without the owner re-saving hooks.
export const syncHooks = () => saveHooks(hookState(readBotSettings()))

export const autostartEnabled = () => existsSync(STARTUP_SHORTCUT)
