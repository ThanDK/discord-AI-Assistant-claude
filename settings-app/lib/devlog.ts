// The settings app's own log (ROADMAP 1.1), so an outage or a wrong behaviour leaves a trace:
// JSON lines in logs/app-YYYY-MM-DD.jsonl (UTC day, like the audit files; logs/ is owner-only).
//   info, warn, error: always. Start and stop with the reason, crashes, auth outcomes, settings
//     writes, tunnel/Funnel/listen state changes, prunes, failures.
//   debug: only inside the owner's debug window (setting logs.debug, which closes by itself):
//     every HTTP request, Discord REST call and script run.
// Redaction is by design: events carry named fields picked at each boundary, never a raw request,
// header, cookie, body or Discord message; and every value still passes redact() (secret field
// names, token shapes, URL parameters, long opaque strings) before it is written.
// Never throws into the caller. Imports no settings code: server.ts pushes the settings in
// (configureDevlog), so the settings service can log through this module.
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { LOG_DIR } from './store'

export type Level = 'debug' | 'info' | 'warn' | 'error'
export const LEVELS: readonly Level[] = ['debug', 'info', 'warn', 'error']
const RANK: Record<string, number> = { debug: 0, info: 1, warn: 2, error: 3 }
export type Fields = Record<string, unknown>

const MB = 1024 * 1024
const HOUR = 3_600_000
const MAX_STRING = 2000
const MAX_ITEMS = 50
const MAX_DEPTH = 5
const MAX_LINE = 16 * 1024
export const MAX_DEBUG_HOURS = 24

export type DevlogConfig = { debugUntil: number; maxBytes: number; retentionDays: number; clock: () => number }
const DEFAULTS: DevlogConfig = { debugUntil: 0, maxBytes: 20 * MB, retentionDays: 14, clock: () => Date.now() }
let cfg: DevlogConfig = { ...DEFAULTS }
export function configureDevlog(c: Partial<DevlogConfig>): void { cfg = { ...cfg, ...c } }
export const debugOn = (now = cfg.clock()): boolean => now < cfg.debugUntil

// ---------- redaction ----------

// A field whose name has one of these words is never written, whatever its value.
const SECRET_WORDS = new Set([
  'token', 'tokens', 'secret', 'secrets', 'password', 'passwd', 'pwd', 'cookie', 'cookies', 'authorization', 'auth',
  'sid', 'session', 'sessions', 'code', 'state', 'verifier', 'challenge', 'nonce', 'key', 'otp', 'tx', 'bearer',
  'credential', 'credentials', 'signature', 'apikey', 'link', 'content', 'text', 'body',
])
const wordsOf = (k: string) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
const secretName = (k: string) => wordsOf(k).some(w => SECRET_WORDS.has(w))

const B = '(?<![A-Za-z0-9_-])'
const E = '(?![A-Za-z0-9_-])'
// A Discord bot token: three base64url parts joined by dots.
const DISCORD_TOKEN = new RegExp(`${B}[A-Za-z0-9_-]{20,30}\\.[A-Za-z0-9_-]{5,8}\\.[A-Za-z0-9_-]{20,}${E}`, 'g')
const SCHEME = /\b(Bot|Bearer|Basic)(\s+)[A-Za-z0-9._~+/=-]{16,}/gi
// Parameters that carry a secret in a URL, a fragment or a cookie string (`#k=` = settings.cmd's key).
const PARAM = /((?:^|[?&#;,\s])(?:code|state|t|k|token|access_token|refresh_token|id_token|client_secret|code_verifier|verifier|sid|session|key|oauth_tx|tx|secret|password))=([^&\s;#,"']+)/gi
// Long opaque strings: session ids and tokens (base64url), the key (hex), OAuth codes and secrets.
// Discord ids are digits only and stay; so do words and identifiers without digits under 32 chars.
const OPAQUE = new RegExp(`${B}[A-Za-z0-9_-]{20,}${E}`, 'g')

export function scrub(s: string): string {
  return s
    .replace(DISCORD_TOKEN, '[token]')
    .replace(SCHEME, '$1$2[redacted]')
    .replace(PARAM, '$1=[redacted]')
    .replace(OPAQUE, m => (m.length >= 32 || (/\d/.test(m) && /[A-Za-z]/.test(m)) ? '[redacted]' : m))
}
const cut = (s: string) => (s.length > MAX_STRING ? `${s.slice(0, MAX_STRING)}…[+${s.length - MAX_STRING}]` : s)

// Deep copy fit for the log: secret field names blanked, every string scrubbed and capped,
// arrays and nesting capped, errors as name + message + the first stack frames.
export function redact(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean') return v
  if (typeof v === 'string') return cut(scrub(v))
  if (typeof v === 'bigint') return String(v)
  if (typeof v !== 'object') return undefined
  if (depth >= MAX_DEPTH) return '[…]'
  if (v instanceof Error) {
    const e = v as Error & { status?: number; cause?: unknown }
    const stack = e.stack?.split('\n').slice(1, 13).map(s => s.trim()).filter(Boolean).join('\n')
    return redact({ name: e.name, message: e.message, ...(e.status ? { status: e.status } : {}), ...(stack ? { stack } : {}), ...(e.cause !== undefined ? { cause: e.cause } : {}) }, depth)
  }
  if (v instanceof Date) return v.toISOString()
  if (Array.isArray(v)) {
    const out = v.slice(0, MAX_ITEMS).map(x => redact(x, depth + 1))
    if (v.length > MAX_ITEMS) out.push(`[+${v.length - MAX_ITEMS}]`)
    return out
  }
  const entries = v instanceof Headers || v instanceof Map ? [...(v as Map<string, unknown>).entries()] : Object.entries(v)
  const out: Fields = {}
  for (const [k, x] of entries.slice(0, MAX_ITEMS)) out[k] = secretName(k) ? '[redacted]' : redact(x, depth + 1)
  return out
}

// Discord REST paths as patterns: no ids, no query (the query of a messages poll is a cursor).
// An interaction's token sits in the path of its answers: it can answer for 15 minutes, so it is
// never written either.
export const restPath = (p: string): string => p.split('?')[0].replace(/\/\d{17,20}(?=\/|$)/g, '/:id').replace(/^(\/(?:interactions|webhooks)\/:id)\/[^/]+/, '$1/:token')

// ---------- writing ----------

export const DEVLOG_FILE = /^app-(\d{4}-\d{2}-\d{2})\.jsonl$/
export const devlogFileOf = (d: Date): string => `app-${d.toISOString().slice(0, 10)}.jsonl`
const HEAD = ['actor', 'door', 'ms', 'result'] as const

function build(level: Level, event: string, fields: Fields | undefined, now: number): string {
  const f = (redact(fields ?? {}) ?? {}) as Fields
  const line: Fields = { time: new Date(now).toISOString(), level, event: cut(scrub(String(event))) }
  for (const k of HEAD) if (f[k] !== undefined) line[k] = f[k]
  for (const [k, v] of Object.entries(f)) if (!(k in line)) line[k] = v
  const text = JSON.stringify(line)
  return text.length <= MAX_LINE ? text : JSON.stringify({ time: line.time, level, event: line.event, truncated: text.length, fields: Object.keys(f).slice(0, 20) })
}

// The day file being written and how full it is. Over maxBytes, debug and info lines of that day
// are dropped (one marker says so); warn and error may use a reserve of maxBytes/8 more.
let cur: { file: string; bytes: number; capped: boolean } | null = null
let dropped = 0
let writeErrors = 0
let writing = false
const ORIGINAL_ERROR = console.error.bind(console)

function append(file: string, line: string): void {
  try { appendFileSync(join(LOG_DIR, file), line + '\n') } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    mkdirSync(LOG_DIR, { recursive: true }) // logs/ removed while running: make it again, once
    appendFileSync(join(LOG_DIR, file), line + '\n')
  }
}

function write(level: Level, line: string, now: number): void {
  const file = devlogFileOf(new Date(now))
  if (cur?.file !== file) {
    let bytes = 0
    try { bytes = statSync(join(LOG_DIR, file)).size } catch {}
    cur = { file, bytes, capped: false }
  }
  const reserve = Math.floor(cfg.maxBytes / 8)
  const len = Buffer.byteLength(line) + 1
  if (cur.bytes + len <= (RANK[level] >= RANK.warn ? cfg.maxBytes + reserve : cfg.maxBytes)) {
    append(file, line)
    cur.bytes += len
    return
  }
  dropped++
  if (cur.capped) return
  cur.capped = true
  const marker = JSON.stringify({ time: new Date(now).toISOString(), level: 'warn', event: 'devlog.capped', maxBytes: cfg.maxBytes, note: 'debug and info lines of this day are dropped from here on' })
  const mlen = Buffer.byteLength(marker) + 1
  if (cur.bytes + mlen <= cfg.maxBytes + reserve) { append(file, marker); cur.bytes += mlen }
}

function log(level: Level, event: string, fields?: Fields): void {
  const now = cfg.clock()
  if (level === 'debug' && !debugOn(now)) return
  if (writing) return // a console.error raised while writing a line
  writing = true
  try {
    write(level, build(level, event, fields, now), now)
  } catch (e) {
    // The log must never take the app down; a full disk or a denied write is said a few times.
    if (++writeErrors <= 3) ORIGINAL_ERROR(`devlog: ${(e as Error).message}`)
  } finally {
    writing = false
  }
}

export const devlog = {
  debug: (event: string, fields?: Fields) => log('debug', event, fields),
  info: (event: string, fields?: Fields) => log('info', event, fields),
  warn: (event: string, fields?: Fields) => log('warn', event, fields),
  error: (event: string, fields?: Fields) => log('error', event, fields),
}

export function devlogStats() {
  const now = cfg.clock()
  const file = devlogFileOf(new Date(now))
  let bytes = 0
  if (cur?.file === file) bytes = cur.bytes
  else try { bytes = statSync(join(LOG_DIR, file)).size } catch {}
  return {
    file, bytes, maxBytes: cfg.maxBytes, capped: cur?.file === file && cur.capped, dropped, writeErrors,
    retentionDays: cfg.retentionDays, debugUntil: debugOn(now) ? cfg.debugUntil : 0,
  }
}

// Tests only: forget the day file, the counters and the settings pushed in.
export function resetDevlog(): void {
  cur = null
  dropped = 0
  writeErrors = 0
  cfg = { ...DEFAULTS }
}

// ---------- the debug window ----------

// Opened when the owner turns logs.debug on (server.ts), kept in .local/devlog.json so an app
// restart does not lengthen it. The window, not the setting alone, decides: a setting that is
// on with no live window (it ran out, or the file was edited by hand) is turned back off.
export type DebugWindow = { since: number; until: number }
export function openWindow(hours: number, now: number): DebugWindow {
  const h = Math.min(MAX_DEBUG_HOURS, Math.max(1, Math.floor(Number(hours) || 1)))
  return { since: now, until: now + h * HOUR }
}
export function decideDebug(settingOn: boolean, win: DebugWindow | null, now: number): { on: boolean; until: number; turnOff: boolean } {
  if (!settingOn) return { on: false, until: 0, turnOff: false }
  const valid = !!win && Number.isFinite(win.since) && Number.isFinite(win.until) && win.since <= now + 60_000
  const until = valid ? Math.min(win!.until, win!.since + MAX_DEBUG_HOURS * HOUR) : 0
  return until > now ? { on: true, until, turnOff: false } : { on: false, until: 0, turnOff: true }
}

// ---------- retention ----------

// Deletes the day files older than `days` (a whole number from 1); nothing else in logs/.
export function pruneDevlog(days: number, now = new Date(cfg.clock())): string[] {
  if (!Number.isInteger(days) || days < 1 || !existsSync(LOG_DIR)) return []
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days)).toISOString().slice(0, 10)
  const removed: string[] = []
  for (const f of readdirSync(LOG_DIR)) {
    const day = DEVLOG_FILE.exec(f)?.[1]
    if (!day || day >= cutoff) continue
    try { unlinkSync(join(LOG_DIR, f)); removed.push(f) } catch (e) { console.error(`devlog retention: ${f}: ${(e as Error).message}`) }
  }
  return removed
}

// As pruneAuditPerSettings (lib/logs.ts, audit SETTINGS-5): only on a retention the owner really
// set, never on a repaired value or a degraded read.
export type DevlogRetentionRead = { values: { logs: { devlogRetentionDays: number } }; invalid: readonly { path: string }[]; degraded?: boolean }
export function pruneDevlogPerSettings(r: DevlogRetentionRead, now?: Date): { removed: string[]; skipped: string | null } {
  const skipped = r.degraded ? 'อ่านค่าตั้งไม่ครบ (degraded read)'
    : r.invalid.some(i => !i.path || i.path === 'logs.devlogRetentionDays') ? 'logs.devlogRetentionDays ในไฟล์ไม่ถูกต้อง'
    : null
  if (skipped) {
    console.warn(`devlog retention: skipped, nothing deleted: ${skipped}`)
    return { removed: [], skipped }
  }
  return { removed: pruneDevlog(r.values.logs.devlogRetentionDays, now), skipped: null }
}

// ---------- reading (the devlog tab) ----------

const READ_BUDGET = 64 * MB
const dayFiles = () => (existsSync(LOG_DIR) ? readdirSync(LOG_DIR).filter(f => DEVLOG_FILE.test(f)).sort().reverse() : [])

// Newest first, at least `level`, containing `q` (case-insensitive, over the written line).
export function readDevlog({ limit = 200, level = 'debug', q = '' }: { limit?: number; level?: string; q?: string }): Fields[] {
  const min = RANK[level] ?? 0
  const needle = q.toLowerCase()
  const out: Fields[] = []
  let budget = READ_BUDGET
  for (const f of dayFiles()) {
    let text: string
    try { text = readFileSync(join(LOG_DIR, f), 'utf8') } catch { continue }
    budget -= text.length
    const lines = text.split('\n')
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i]
      if (!line || (needle && !line.toLowerCase().includes(needle))) continue
      let row: Fields
      try { row = JSON.parse(line) } catch { continue }
      if ((RANK[String(row.level)] ?? RANK.info) < min) continue
      out.push(row)
      if (out.length >= limit) return out
    }
    if (budget <= 0) break
  }
  return out
}

// The last `bytes` of a file as text (a partial first line is dropped).
function tail(file: string, bytes: number): string {
  let fd: number | null = null
  try {
    fd = openSync(file, 'r')
    const size = fstatSync(fd).size
    const start = Math.max(0, size - bytes)
    const buf = Buffer.alloc(size - start)
    readSync(fd, buf, 0, buf.length, start)
    const text = buf.toString('utf8')
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text
  } catch { return '' } finally { if (fd !== null) closeSync(fd) }
}

// ---------- the previous run ----------

// How the run before this one ended, read from the log before this run writes to it:
//   no-stop-event = it was killed outright (taskkill /F, a crash Bun could not report, power cut);
//   killed = discord-bot.ps1 settings-stop killed it (it writes app.killed);
//   stopped = it stopped itself, with the reason (shutdown request, crash, signal).
// Plus the tail of the stderr it left (discord-bot.ps1 rotates logs/app-stderr.log to .1 at each
// start), if that file was written after the previous run started.
// An app.killed line counts only when it names the previous run's pid (before R-19 was fixed,
// settings-stop killed every app process, staging copies too).
export type PreviousRun = { last: 'none' | 'no-stop-event' | 'killed' | 'stopped'; at?: string; pid?: number; reason?: string; stderr?: string[] }
export function previousRun(): PreviousRun {
  let start: Fields | null = null
  const after: Fields[] = [] // stop / killed lines newer than that start, newest first
  for (const f of dayFiles().slice(0, 3)) {
    const lines = tail(join(LOG_DIR, f), 512 * 1024).split('\n')
    for (let i = lines.length - 1; i >= 0 && !start; i--) {
      if (!lines[i].includes('"app.')) continue
      let r: Fields
      try { r = JSON.parse(lines[i]) } catch { continue }
      if (r.event === 'app.start') start = r
      else if (r.event === 'app.stop' || r.event === 'app.killed') after.push(r)
    }
    if (start) break
  }
  if (!start) return { last: 'none' }
  const pid = Number(start.pid)
  const end = after.find(e => (e.event === 'app.stop' ? Number(e.pid) === pid : Array.isArray(e.pids) && e.pids.map(Number).includes(pid)))
  const out: PreviousRun = !end ? { last: 'no-stop-event', at: String(start.time), pid }
    : end.event === 'app.killed' ? { last: 'killed', at: String(end.time), pid, reason: `${end.source ?? ''} · ${end.caller ?? ''}` }
    : { last: 'stopped', at: String(end.time), pid, reason: String(end.reason ?? '') }
  try {
    const err = join(LOG_DIR, 'app-stderr.1.log')
    const since = start ? Date.parse(String(start.time)) : 0
    if (existsSync(err) && statSync(err).mtimeMs >= since) {
      const lines = tail(err, 4096).split(/\r?\n/).filter(l => l.trim()).slice(-20).map(l => cut(scrub(l)).slice(0, 300))
      if (lines.length) out.stderr = lines
    }
  } catch {}
  return out
}

// ---------- process hooks (server.ts installs them first thing) ----------

let stopReason: string | null = null
const startedAt = Date.now()
export const setStopReason = (reason: string): void => { stopReason ??= reason }

// A crash is written before the process ends. The exit itself is unchanged: Bun 1.4.4 ends the
// process (exit 1) on an uncaught exception and on an unhandled rejection, and so does this.
export function installProcessHooks(): void {
  process.on('uncaughtException', e => { setStopReason('crash: uncaught exception'); log('error', 'app.crash', { kind: 'uncaught exception', error: e }); process.exit(1) })
  process.on('unhandledRejection', e => { setStopReason('crash: unhandled rejection'); log('error', 'app.crash', { kind: 'unhandled rejection', error: e }); process.exit(1) })
  process.on('exit', exit => log('info', 'app.stop', { pid: process.pid, reason: stopReason ?? 'exit', exit, uptimeSec: Math.round((Date.now() - startedAt) / 1000) }))
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP'] as const) {
    try { process.on(sig, () => { setStopReason(`signal ${sig}`); process.exit(0) }) } catch {}
  }
}

// console.error / console.warn anywhere in the app also land here (redacted); they still print.
let saved: { error: typeof console.error; warn: typeof console.warn } | null = null
const asText = (a: unknown) => (typeof a === 'string' ? a : a instanceof Error ? `${a.name}: ${a.message}` : (() => { try { return JSON.stringify(a) } catch { return String(a) } })())
export function captureConsole(): void {
  if (saved) return
  saved = { error: console.error, warn: console.warn }
  const wrap = (level: 'error' | 'warn', orig: (...a: unknown[]) => void) => (...args: unknown[]) => {
    orig.apply(console, args)
    const error = args.find(a => a instanceof Error)
    log(level, 'console', { line: args.map(asText).join(' '), ...(error ? { error } : {}) })
  }
  console.error = wrap('error', saved.error)
  console.warn = wrap('warn', saved.warn)
}
export function releaseConsole(): void {
  if (!saved) return
  console.error = saved.error
  console.warn = saved.warn
  saved = null
}
