// Moving the bot to another PC (docs/ADR-008-new-machine.md). Pure, no file access: what a settings
// bundle may hold, how settings made on one PC are fitted to another, and what the machine check says.
// settings-app/cli/machine.ts does the reading and writing; scripts/machine.ps1 runs it.
import { WORKSPACE_ID } from './settings/schema/workspace'

export const BUNDLE_VERSION = 1
// Where things live on one PC: the checkout, the Windows profile, and the folder the app makes workspaces in.
export type Place = { repo: string; home: string; workspacesRoot: string }
export type Manifest = { v: number; made: string; commit: string; from: Place; files: string[]; skipped: string[] }

const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')
const under = (p: string, dir: string) => (norm(p) + '/').toLowerCase().startsWith((norm(dir) + '/').toLowerCase())
const moved = (p: string, from: string, to: string) => norm(to) + norm(p).slice(norm(from).length)

// A name inside a bot's notes: plain folders and files only. Nothing that starts with a dot, nothing a
// tool loads as instructions or runs (the guard's own rule for a folder the bot may write, hooks/guard.ts
// PLANTED), no drive, no climbing out, no name Windows would read as a device or trim.
const SEGMENT = /^[^\\/:*?"<>|]{1,120}$/
const LOADED = /^(claude(\.local)?\.md|agents\.md|.*\.code-workspace)$/i
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i
const printable = (s: string) => [...s].every(c => c.charCodeAt(0) >= 32)
export const plainPath = (rel: string) => rel.split('/').every(s => SEGMENT.test(s) && printable(s) && !s.startsWith('.') && !/[. ]$/.test(s) && !LOADED.test(s) && !DEVICE.test(s))

export type Entry =
  | { kind: 'config' | 'roles' | 'botSettings' | 'access' }
  | { kind: 'notes'; rel: string }
  | { kind: 'workspace'; id: string; rel: string }

// Every name a bundle may hold. A bundle is data from another PC: a name that is not one of these is
// left in the zip, whatever it is.
export function bundleEntry(name: string): Entry | null {
  if (name === 'bot.config.json') return { kind: 'config' }
  if (name === 'bot/roles.json') return { kind: 'roles' }
  if (name === 'bot/.claude/settings.json') return { kind: 'botSettings' }
  if (name === 'plugin/access.json') return { kind: 'access' }
  const notes = /^bot\/((?:progress|data)\/.+)$/.exec(name)
  if (notes) return plainPath(notes[1]) ? { kind: 'notes', rel: notes[1] } : null
  const ws = /^workspaces\/([^/]+)\/(.+)$/.exec(name)
  if (!ws || !WORKSPACE_ID.test(ws[1])) return null
  if (ws[2] === 'CLAUDE.md' || ws[2] === '.claude/settings.json') return { kind: 'workspace', id: ws[1], rel: ws[2] }
  return /^(progress|data)\//.test(ws[2]) && plainPath(ws[2]) ? { kind: 'workspace', id: ws[1], rel: ws[2] } : null
}

// The plugin's list of who may talk to the bot, without the requests that were waiting: their codes
// last an hour and belong to the PC that gave them out.
export function accessForBundle(access: unknown): unknown {
  return access && typeof access === 'object' && !Array.isArray(access) ? { ...(access as object), pending: {} } : access
}

// The bot's Claude Code settings hold hooks, which are commands Claude Code runs by itself, and the app keeps
// a hook it did not write (lib/store.ts syncHooks leaves other tools' hooks alone). A settings file must
// never be a way to bring one in. So only the owner's permission rules travel: three lists of strings.
// The hooks, the lockdown and the folders are written again by the app when it starts on the new PC.
const rules = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 500).slice(0, 500) : [])
export function settingsForBundle(settings: unknown): { permissions: { allow: string[]; ask: string[]; deny: string[] } } {
  const p = (settings && typeof settings === 'object' ? (settings as { permissions?: Record<string, unknown> }).permissions : null) ?? {}
  return { permissions: { allow: rules(p.allow), ask: rules(p.ask), deny: rules(p.deny) } }
}
// On the new PC: what is there keeps everything but those three lists. A workspace with no settings yet
// starts as the app would make it (lib/workspaces.ts), with the plugin switched on.
export function settingsOnImport(existing: unknown, fromBundle: unknown): Record<string, unknown> {
  const base = existing && typeof existing === 'object' && !Array.isArray(existing)
    ? structuredClone(existing) as Record<string, any>
    : { enabledPlugins: { 'discord@claude-plugins-official': true } } as Record<string, any>
  base.permissions = { ...(base.permissions && typeof base.permissions === 'object' ? base.permissions : {}), ...settingsForBundle(fromBundle).permissions }
  return base
}

export type Note = { code: 'workspace-moved' | 'workspace-elsewhere' | 'folder-moved' | 'config-dir-moved' | 'funnel'; what: string; to?: string }

// Settings made on another PC, fitted to this one. Only what names a place on the old PC changes: a
// workspace the app made, and folders inside the old Windows profile. Everything else is the owner's
// choice and stays as it was.
export function fitConfig(config: Record<string, unknown>, from: Place, to: Place): { config: Record<string, unknown>; notes: Note[] } {
  const out = structuredClone(config) as Record<string, any>
  const notes: Note[] = []
  const full = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z]:[\\/]/.test(v)
  for (const [id, w] of Object.entries((out.workspaces ?? {}) as Record<string, any>)) {
    if (!w || !full(w.home)) continue
    if (under(w.home, from.workspacesRoot)) {
      w.home = `${norm(to.workspacesRoot)}/${id}`.replace(/\//g, '\\')
      notes.push({ code: 'workspace-moved', what: id, to: w.home })
    } else notes.push({ code: 'workspace-elsewhere', what: id, to: w.home })
  }
  if (full(out.bot?.claudeConfigDir) && under(out.bot.claudeConfigDir, from.home)) {
    out.bot.claudeConfigDir = moved(out.bot.claudeConfigDir, from.home, to.home).replace(/\//g, '\\')
    notes.push({ code: 'config-dir-moved', what: 'claudeConfigDir', to: out.bot.claudeConfigDir })
  }
  for (const [id, def] of Object.entries((out.roles?.defs ?? {}) as Record<string, any>)) {
    for (const list of ['read', 'write'] as const) {
      if (!Array.isArray(def?.[list])) continue
      def[list] = def[list].map((p: unknown) => {
        if (!full(p) || !under(p, from.home) || norm(from.home).toLowerCase() === norm(to.home).toLowerCase()) return p
        const next = moved(p, from.home, to.home)
        notes.push({ code: 'folder-moved', what: id, to: next })
        return next
      })
    }
  }
  // The public address belongs to the old PC's Tailscale name. Opening Funnel here sets the new one.
  if (typeof out.oauthBaseUrl === 'string' && out.oauthBaseUrl) notes.push({ code: 'funnel', what: out.oauthBaseUrl })
  return { config: out, notes }
}

// Folders the settings name that this PC must have: each workspace's home and each folder a role opens.
export function namedFolders(config: Record<string, unknown>, repo: string): { what: string; path: string }[] {
  const c = config as Record<string, any>
  const out: { what: string; path: string }[] = []
  for (const [id, w] of Object.entries((c.workspaces ?? {}) as Record<string, any>)) {
    if (typeof w?.home !== 'string') continue
    out.push({ what: `workspace ${id}`, path: /^[A-Za-z]:[\\/]/.test(w.home) ? w.home : `${norm(repo)}/${w.home}` })
  }
  for (const [id, def] of Object.entries((c.roles?.defs ?? {}) as Record<string, any>)) {
    for (const p of [...(Array.isArray(def?.read) ? def.read : []), ...(Array.isArray(def?.write) ? def.write : [])]) if (typeof p === 'string') out.push({ what: `role ${id}`, path: p })
  }
  return out.filter((x, i, all) => all.findIndex(y => y.what === x.what && norm(y.path).toLowerCase() === norm(x.path).toLowerCase()) === i)
}

// ---------- the machine check ----------

export type Tool = { name: string; installed: string | null; min: string | null; needed: boolean }
export type Facts = {
  tools: Tool[]
  packages: { root: boolean; app: boolean; web: boolean }
  claude: { installed: boolean; loggedIn: boolean; subscription: boolean } | null
  plugin: boolean
  // game: the token for the game's private repositories (/progress-record), asked for only when one is listed.
  secrets: { token: boolean; oauth: boolean; memory: boolean; game?: boolean }
  gameRepos?: boolean
  files: { config: boolean; roles: boolean; access: boolean }
  owners: number
  director: boolean
  folders: { what: string; path: string; exists: boolean }[]
  guard: { ok: boolean; problems: string[] } | null
  funnel: { installed: boolean; running: boolean; url: string | null; saved: string | null } | null
  app: boolean
  bot: boolean
}
export type Row = { id: string; state: 'ok' | 'todo' | 'fail' | 'info'; text: string; fix?: string }

const older = (a: string, b: string) => {
  const [x, y] = [a, b].map(v => v.split('.').map(n => Number(n) || 0))
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0)
  return false
}
const INSTALL: Record<string, string> = {
  git: 'winget install --id Git.Git -e', bun: 'winget install --id Oven-sh.Bun -e', node: 'winget install --id OpenJS.NodeJS.LTS -e',
  claude: 'winget install --id Anthropic.ClaudeCode -e', tailscale: 'winget install --id Tailscale.Tailscale -e', cloudflared: 'winget install --id Cloudflare.cloudflared -e',
}
export const installCommand = (tool: string) => INSTALL[tool] ?? null

// What is ready on this PC and what is left to do, in the order to do it. `fail` stops the bot or the
// app from running; `todo` is a step only the owner can take; `info` is worth knowing and blocks nothing.
export function machineRows(f: Facts): Row[] {
  const rows: Row[] = []
  for (const t of f.tools) {
    if (!t.installed) rows.push({ id: `tool.${t.name}`, state: t.needed ? 'fail' : 'info', text: t.needed ? `ยังไม่มี ${t.name}` : `ไม่มี ${t.name} (ไม่บังคับ)`, fix: installCommand(t.name) ?? undefined })
    else if (t.min && older(t.installed, t.min)) rows.push({ id: `tool.${t.name}`, state: 'fail', text: `${t.name} ${t.installed} เก่ากว่าที่ต้องใช้ (${t.min})`, fix: installCommand(t.name)?.replace('install', 'upgrade') })
    else rows.push({ id: `tool.${t.name}`, state: 'ok', text: `${t.name} ${t.installed}` })
  }
  const missing = [f.packages.root ? '' : 'โฟลเดอร์หลัก', f.packages.app ? '' : 'แอปตั้งค่า', f.packages.web ? '' : 'หน้าเว็บ'].filter(Boolean)
  rows.push(missing.length
    ? { id: 'packages', state: 'fail', text: `ยังไม่ได้ติดตั้งชุดโค้ดที่แอปใช้: ${missing.join(', ')}`, fix: 'setup-new-pc.cmd' }
    : { id: 'packages', state: 'ok', text: 'ชุดโค้ดที่แอปใช้ติดตั้งครบตามไฟล์ล็อกรุ่น' })

  if (!f.claude?.installed) rows.push({ id: 'claude.login', state: 'todo', text: 'ยังตรวจบัญชี Claude ไม่ได้ เพราะยังไม่มี Claude Code', fix: installCommand('claude')! })
  else if (!f.claude.loggedIn) rows.push({ id: 'claude.login', state: 'todo', text: 'ยังไม่ได้ล็อกอินบัญชี Claude บนเครื่องนี้', fix: 'claude auth login' })
  else if (!f.claude.subscription) rows.push({ id: 'claude.login', state: 'fail', text: 'บัญชี Claude ที่ล็อกอินไม่ใช่แบบ subscription บอตจะคิดเงินตามการใช้', fix: 'claude auth login' })
  else rows.push({ id: 'claude.login', state: 'ok', text: 'ล็อกอินบัญชี Claude แล้ว (subscription)' })
  rows.push(f.plugin
    ? { id: 'plugin', state: 'ok', text: 'ติดตั้ง plugin Discord แล้ว' }
    : { id: 'plugin', state: 'todo', text: 'ยังไม่ได้ติดตั้ง plugin Discord', fix: 'claude plugin install discord@claude-plugins-official' })

  rows.push(f.files.config && f.owners > 0
    ? { id: 'settings', state: 'ok', text: `มีค่าตั้งของบอตแล้ว (owner ${f.owners} คน)` }
    : { id: 'settings', state: 'todo', text: f.files.config ? 'ค่าตั้งยังเป็นค่าเริ่มต้น ยังไม่มี owner' : 'ยังไม่มีค่าตั้งของบอต', fix: 'setup-new-pc.cmd (วางไฟล์ค่าตั้งจากเครื่องเก่า) หรือ settings.cmd (ตั้งใหม่)' })
  if (!f.files.access) rows.push({ id: 'people', state: 'todo', text: 'ยังไม่มีรายชื่อคนที่คุยกับบอตได้', fix: 'วางไฟล์ค่าตั้งจากเครื่องเก่า หรือเพิ่มที่หน้า ผู้ใช้' })

  rows.push(f.secrets.token
    ? { id: 'secret.token', state: 'ok', text: 'มี token ของบอตแล้ว' }
    : { id: 'secret.token', state: 'todo', text: 'ยังไม่ได้ใส่ token ของบอต', fix: 'setup-token.cmd' })
  rows.push(f.secrets.oauth
    ? { id: 'secret.oauth', state: 'ok', text: 'มีรหัส Login with Discord แล้ว' }
    : { id: 'secret.oauth', state: 'todo', text: 'ยังไม่ได้ใส่รหัส Login with Discord (ใช้ตอนเข้าแอปจากนอกบ้าน)', fix: 'setup-discord-login.cmd' })
  if (f.director) rows.push(f.secrets.memory
    ? { id: 'secret.memory', state: 'ok', text: 'มี token ของ repo memory แล้ว' }
    : { id: 'secret.memory', state: 'todo', text: 'ยังไม่ได้ใส่ token ของ repo memory (director ใช้)', fix: 'setup-memory-token.cmd' })
  if (f.gameRepos) rows.push(f.secrets.game
    ? { id: 'secret.game', state: 'ok', text: 'มี token ของ repo เกมแล้ว' }
    : { id: 'secret.game', state: 'todo', text: 'ยังไม่ได้ใส่ token ของ repo เกม (ต้องใช้เมื่อ repo เป็นส่วนตัว)', fix: 'setup-game-token.cmd' })

  for (const d of f.folders.filter(x => !x.exists)) rows.push({ id: `folder.${d.what}`, state: d.what.startsWith('workspace') ? 'fail' : 'todo', text: `ไม่พบโฟลเดอร์ของ ${d.what}: ${d.path}`, fix: d.what.startsWith('workspace') ? 'ก๊อปโฟลเดอร์นั้นมาจากเครื่องเก่า หรือสลับ workspace ที่หน้า Workspace' : 'สร้างโฟลเดอร์นั้น หรือแก้ path ที่หน้า Roles' })
  if (f.folders.length && f.folders.every(x => x.exists)) rows.push({ id: 'folders', state: 'ok', text: `โฟลเดอร์ที่ค่าตั้งอ้างถึงมีครบ (${f.folders.length})` })

  if (f.guard) rows.push(f.guard.ok
    ? { id: 'guard', state: 'ok', text: 'การ์ดพร้อม บอตเริ่มได้' }
    : { id: 'guard', state: 'fail', text: `การ์ดยังไม่พร้อม บอตจะไม่เริ่ม: ${f.guard.problems.slice(0, 2).join(' · ')}`, fix: 'เปิดแอปตั้งค่าหนึ่งครั้ง (settings.cmd) แอปจะใส่ค่าล็อกและการ์ดให้เอง' })

  if (f.funnel) {
    if (!f.funnel.installed) rows.push({ id: 'funnel', state: 'info', text: 'ไม่มี Tailscale: เข้าแอปจากนอกบ้านด้วยที่อยู่ถาวรไม่ได้', fix: installCommand('tailscale')! })
    else if (f.funnel.url && f.funnel.saved && f.funnel.url !== f.funnel.saved) rows.push({ id: 'funnel', state: 'todo', text: `ที่อยู่ Tailscale ของเครื่องนี้ (${f.funnel.url}) ไม่ตรงกับที่บันทึกไว้จากเครื่องเก่า`, fix: 'หน้า การเข้าถึง → เปิด Funnel แล้วเพิ่ม Redirect ใหม่ใน Discord Developer Portal → OAuth2' })
    else if (!f.funnel.running) rows.push({ id: 'funnel', state: 'info', text: 'Tailscale ยังไม่ได้เปิด Funnel', fix: 'หน้า การเข้าถึง → เปิด Funnel' })
    else rows.push({ id: 'funnel', state: 'ok', text: `Funnel เปิดอยู่ที่ ${f.funnel.url}` })
  }
  rows.push({ id: 'app', state: f.app ? 'ok' : 'info', text: f.app ? 'แอปตั้งค่าทำงานอยู่' : 'แอปตั้งค่ายังไม่ได้เปิด', fix: f.app ? undefined : 'settings.cmd' })
  rows.push({ id: 'bot', state: f.bot ? 'ok' : 'info', text: f.bot ? 'บอตทำงานอยู่' : 'บอตยังไม่ได้เปิด', fix: f.bot ? undefined : 'start-bot.cmd (ปิดบอตที่เครื่องเก่าก่อน: token เดียวสองเครื่องจะตอบซ้ำสองรอบ)' })
  return rows
}

export const NOTE_TEXT: Record<Note['code'], (n: Note) => string> = {
  'workspace-moved': n => `workspace ${n.what}: ชี้ไปที่ ${n.to} ของเครื่องนี้แล้ว`,
  'workspace-elsewhere': n => `workspace ${n.what} อยู่ที่ ${n.to} ซึ่งแอปไม่ได้สร้างเอง: ตรวจว่าเครื่องนี้มีโฟลเดอร์นั้น`,
  'folder-moved': n => `role ${n.what}: โฟลเดอร์ในโปรไฟล์ Windows ชี้ไปที่ ${n.to} แล้ว`,
  'config-dir-moved': n => `โฟลเดอร์ config ของ Claude ชี้ไปที่ ${n.to} แล้ว`,
  funnel: n => `ที่อยู่สาธารณะ ${n.what} เป็นของเครื่องเก่า: เปิด Funnel ที่หน้า การเข้าถึง แล้วลงทะเบียน Redirect ใหม่`,
}
