// C1 (ROADMAP 1.5, ADR-002): what the bot used, per day, from its own files. Answers (turns) and
// tokens come from Claude Code's session files of every workspace (lib/transcripts.ts: an internal
// format, checked on this PC), tool calls and blocked calls from the audit log. The money column is
// an estimate of what the same tokens would cost on the Claude API (PRICES): the bot runs on the
// Max subscription, whose quota use this app cannot see. Nothing here returns message text, only
// counts. Files are read incrementally: each one from where the last read stopped.
import { closeSync, fstatSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { workspaceHomePath, workspaceProfiles } from './store'
import { LOG_DIR } from './infra/paths'
import { SESSION_FILE, projectDirOf } from './transcripts'
import { LONG_PROMPT, PRICES, PRICES_READ, WRITE_1H, WRITE_5M, priceOf, type Aliases } from './sources/anthropic-prices/prices'
import { knownModels } from './sources/claude-code/info'
import { nameOf } from './sources/claude-code/models'

// The prices are the app's one table (lib/sources/anthropic-prices/prices.ts, docs/ADR-019 H1): Claude API list
// prices from Anthropic's pricing page. A version the table does not name yet is priced as the model Claude Code's
// alias of its family means today and counted in "estimated"; a model with no such alias is counted, not priced.
export const PRICE_SOURCE = `ราคา Claude API จากหน้า pricing ของ Anthropic ณ ${PRICES_READ}`
export const MAX_DAYS = 90

// One API response of the bot (Claude Code writes one line per content block of a response, each
// repeating its usage, so a response counts once, by its message id).
export type Turn = {
  day: string; model: string; subagent: boolean; session: string
  input: number; output: number; cacheRead: number; write5m: number; write1h: number
}
export function costOf(t: Turn, aliases: Aliases = knownModels()): number | null {
  const p = priceOf(t.model, aliases)?.price
  if (!p) return null
  const prompt = t.input + t.cacheRead + t.write5m + t.write1h
  const long = p.longInput !== undefined && prompt > LONG_PROMPT
  const inP = long ? p.longInput! : p.input
  const outP = long ? p.longOutput! : p.output
  const readP = long ? p.longCacheRead ?? p.cacheRead : p.cacheRead
  return (t.input * inP + t.write5m * inP * WRITE_5M + t.write1h * inP * WRITE_1H + t.cacheRead * readP + t.output * outP) / 1e6
}

// The local calendar day of an ISO time (the owners read days in their own time zone).
export function dayOf(iso: unknown): string | null {
  if (typeof iso !== 'string') return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
// "claude-opus-5-5[1m]" and the like: the model, without a context-size tag.
const modelOf = (v: unknown) => (typeof v === 'string' ? v.replace(/\[.*$/, '').trim() : '')

// ---- incremental reading: complete lines only, split on the newline byte (never inside a UTF-8 character) ----
// The reading yields to the event loop after every chunk, so a first long read never holds up the
// app's other requests, /health above all (audit v0.5.0 CR-3).
type Reader = { offset: number; carry: Buffer; lines: number }
const CHUNK = 4 << 20
const yieldNow = () => new Promise<void>(resolve => setImmediate(resolve))
async function readNew(file: string, r: Reader, onLine: (line: string) => void): Promise<'ok' | 'shrunk' | 'gone'> {
  let fd = -1
  try {
    fd = openSync(file, 'r')
    const size = fstatSync(fd).size
    if (size < r.offset) return 'shrunk'
    while (r.offset < size) {
      const buf = Buffer.alloc(Math.min(CHUNK, size - r.offset))
      const got = readSync(fd, buf, 0, buf.length, r.offset)
      if (got <= 0) break
      r.offset += got
      let data = r.carry.length ? Buffer.concat([r.carry, buf.subarray(0, got)]) : buf.subarray(0, got)
      const end = data.lastIndexOf(0x0a)
      if (end < 0) { r.carry = Buffer.from(data); continue }
      r.carry = Buffer.from(data.subarray(end + 1))
      data = data.subarray(0, end)
      for (const line of data.toString('utf8').split('\n')) {
        if (!line.trim()) continue
        r.lines++
        onLine(line)
      }
      await yieldNow()
    }
    return 'ok'
  } catch {
    return 'gone'
  } finally {
    if (fd >= 0) closeSync(fd)
  }
}

// `answers` counts every line read as an answer, also the ones not counted as a turn (a repeat, or Claude
// Code's own placeholder): it tells a file that was understood from one whose format is unknown.
type SessionFile = Reader & { ids: Set<string>; turns: Turn[]; bad: number; answers: number; workspace: string }
type AuditFile = Reader & { calls: { day: string; tool: string; blocked: boolean }[] }
const sessionFiles = new Map<string, SessionFile>()
const auditFiles = new Map<string, AuditFile>()

function takeTurn(f: SessionFile, line: string): void {
  // Only an answer carries usage; other lines are skipped without parsing them.
  if (!line.includes('"usage"')) return
  let o: any
  try { o = JSON.parse(line) } catch { f.bad++; return }
  const u = o?.message?.usage
  if (o?.type !== 'assistant' || !u || typeof u !== 'object') return
  const id = typeof o.message.id === 'string' ? o.message.id : typeof o.requestId === 'string' ? o.requestId : null
  const day = dayOf(o.timestamp)
  const model = modelOf(o.message.model)
  if (!id || !day) { f.bad++; return }
  f.answers++
  // Claude Code's own placeholder answers (errors, interruptions) are not model calls.
  if (f.ids.has(id) || model === '<synthetic>') return
  f.ids.add(id)
  const write1h = num(u.cache_creation?.ephemeral_1h_input_tokens)
  f.turns.push({
    day, model, subagent: o.isSidechain === true, session: typeof o.sessionId === 'string' ? o.sessionId : '',
    input: num(u.input_tokens), output: num(u.output_tokens), cacheRead: num(u.cache_read_input_tokens),
    write5m: Math.max(0, num(u.cache_creation_input_tokens) - write1h), write1h,
  })
}

function takeCall(f: AuditFile, line: string): void {
  let o: any
  try { o = JSON.parse(line) } catch { return }
  // The hook test run writes session "test" (lib/logs.ts hides it too).
  if (o?.session === 'test') return
  const day = dayOf(o?.ts)
  if (!day || typeof o.tool !== 'string') return
  f.calls.push({ day, tool: o.tool.slice(0, 80), blocked: o.blocked === true })
}

const fresh = (): Reader => ({ offset: 0, carry: Buffer.alloc(0), lines: 0 })

// Every session file of every listed workspace written since `fromMs`, read up to now. A long
// session keeps only the turns a report can still show (from `horizon`, MAX_DAYS back).
async function scanSessions(fromMs: number, horizon: string): Promise<SessionFile[]> {
  const seen = new Set<string>()
  const { profiles } = workspaceProfiles()
  for (const [id, p] of Object.entries(profiles)) {
    if (!p.valid) continue
    const dir = projectDirOf(workspaceHomePath(p.home))
    let names: string[]
    try { names = readdirSync(dir) } catch { continue }
    for (const name of names) {
      if (!SESSION_FILE.test(name)) continue
      const file = join(dir, name)
      try { if (statSync(file).mtimeMs < fromMs) continue } catch { continue }
      seen.add(file)
      let f = sessionFiles.get(file)
      if (!f || f.workspace !== id) sessionFiles.set(file, f = { ...fresh(), ids: new Set(), turns: [], bad: 0, answers: 0, workspace: id })
      if (await readNew(file, f, line => takeTurn(f!, line)) === 'shrunk') {
        sessionFiles.set(file, f = { ...fresh(), ids: new Set(), turns: [], bad: 0, answers: 0, workspace: id })
        await readNew(file, f, line => takeTurn(f!, line))
      }
      if (f.turns.length && f.turns[0].day < horizon) f.turns = f.turns.filter(t => t.day >= horizon)
    }
  }
  for (const file of sessionFiles.keys()) if (!seen.has(file)) sessionFiles.delete(file)
  return [...sessionFiles.values()]
}

// The audit files whose (UTC) date can hold a local day in the window.
const AUDIT_FILE = /^audit-(\d{4}-\d{2}-\d{2})\.jsonl$/
async function scanAudit(fromDay: string): Promise<AuditFile[]> {
  const seen = new Set<string>()
  let names: string[]
  try { names = readdirSync(LOG_DIR) } catch { names = [] }
  const earliest = new Date(Date.parse(`${fromDay}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  for (const name of names) {
    const m = AUDIT_FILE.exec(name)
    if (!m || m[1] < earliest) continue
    const file = join(LOG_DIR, name)
    seen.add(file)
    let f = auditFiles.get(file)
    if (!f) auditFiles.set(file, f = { ...fresh(), calls: [] })
    if (await readNew(file, f, line => takeCall(f!, line)) === 'shrunk') {
      auditFiles.set(file, f = { ...fresh(), calls: [] })
      await readNew(file, f, line => takeCall(f!, line))
    }
  }
  for (const file of auditFiles.keys()) if (!seen.has(file)) auditFiles.delete(file)
  return [...auditFiles.values()]
}

// One scan at a time: the readers above keep their place in each file across awaits. A report
// that comes in meanwhile waits for the running scan, then reads only what was added since. The
// chain goes on after a failed scan; that scan's own caller gets the error.
let scanning: Promise<unknown> = Promise.resolve()
function scanOnce<T>(run: () => Promise<T>): Promise<T> {
  const next = scanning.then(run)
  scanning = next.then(() => undefined, () => undefined)
  return next
}

export type Bucket = {
  turns: number; subagentTurns: number; input: number; output: number; cacheRead: number; cacheWrite: number
  // unpriced: answers of a model with no known price (no money counted). estimated: answers priced as the model
  // Claude Code's alias of their family means today, because the table does not name their version yet.
  usd: number; unpriced: number; estimated: number
}
const emptyBucket = (): Bucket => ({ turns: 0, subagentTurns: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0, unpriced: 0, estimated: 0 })
function add(b: Bucket, t: Turn, aliases: Aliases): void {
  if (t.subagent) b.subagentTurns++
  else b.turns++
  b.input += t.input
  b.output += t.output
  b.cacheRead += t.cacheRead
  b.cacheWrite += t.write5m + t.write1h
  const usd = costOf(t, aliases)
  if (usd === null) b.unpriced++
  else b.usd += usd
  if (priceOf(t.model, aliases)?.estimated) b.estimated++
}

export async function usageReport(daysWanted: unknown, now = new Date()) {
  // No value (the parameter left out) means the default, not 0.
  const n = daysWanted === null || daysWanted === undefined || daysWanted === '' ? NaN : Number(daysWanted)
  const days = Number.isInteger(n) ? Math.min(MAX_DAYS, Math.max(1, n)) : 14
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  const dayList = Array.from({ length: days }, (_, i) => dayOf(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i).toISOString())!)
  const from = dayList[0]
  const to = dayList[dayList.length - 1]
  const inRange = (d: string) => d >= from && d <= to
  const horizon = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (MAX_DAYS - 1)).toISOString())!

  const { files, audit } = await scanOnce(async () => ({ files: await scanSessions(start.getTime(), horizon), audit: await scanAudit(from) }))
  const perDay = new Map(dayList.map(d => [d, { ...emptyBucket(), tools: 0, blocked: 0 }]))
  const totals = emptyBucket()
  const byWorkspace = new Map<string, Bucket>()
  const byModel = new Map<string, Bucket>()
  const sessions = new Set<string>()
  // Claude Code's list, once for the whole report: what each family's alias means today, and each model's name.
  const list = knownModels()
  let lines = 0
  let bad = 0
  let unreadable = 0
  for (const f of files) {
    lines += f.lines
    bad += f.bad
    // A file with real content but no answer read from it: the format may have changed. A session whose
    // only answers were Claude Code's own placeholders (it hit a limit, or lost its sign-in, before the
    // model said anything) was read fine and simply holds nothing to count: on 2026-11-11 one such file
    // made the usage page warn that its numbers might be short when none were.
    if (f.lines >= 20 && f.answers === 0) unreadable++
    for (const t of f.turns) {
      if (!inRange(t.day)) continue
      add(perDay.get(t.day)!, t, list)
      add(totals, t, list)
      add(byWorkspace.get(f.workspace) ?? byWorkspace.set(f.workspace, emptyBucket()).get(f.workspace)!, t, list)
      add(byModel.get(t.model || '?') ?? byModel.set(t.model || '?', emptyBucket()).get(t.model || '?')!, t, list)
      if (!t.subagent && t.session) sessions.add(t.session)
    }
  }
  const tools = new Map<string, number>()
  for (const f of audit) {
    for (const c of f.calls) {
      if (!inRange(c.day)) continue
      const d = perDay.get(c.day)!
      if (c.blocked) { d.blocked++; continue }
      d.tools++
      tools.set(c.tool, (tools.get(c.tool) ?? 0) + 1)
    }
  }
  const { profiles } = workspaceProfiles()
  const round = <B extends Bucket>(b: B) => ({ ...b, usd: Math.round(b.usd * 1e6) / 1e6 })
  return {
    days, from, to, priceSource: PRICE_SOURCE, prices: PRICES,
    totals: { ...round(totals), sessions: sessions.size },
    perDay: dayList.map(day => ({ day, ...round(perDay.get(day)!) })),
    byWorkspace: [...byWorkspace].map(([id, b]) => ({ id, label: profiles[id]?.label ?? id, ...round(b) })).sort((a, b) => b.turns - a.turns),
    // `name`: Claude Code's own name for the id ("Opus 5.5"), or the id itself when its list does not hold it.
    byModel: [...byModel].map(([model, b]) => ({ model, name: nameOf(model, list), priced: priceOf(model, list) !== null, ...round(b) })).sort((a, b) => b.turns - a.turns),
    topTools: [...tools].map(([tool, calls]) => ({ tool, calls })).sort((a, b) => b.calls - a.calls).slice(0, 10),
    parser: { ok: unreadable === 0, files: files.length, lines, turns: files.reduce((s, f) => s + f.turns.length, 0), bad, unreadable },
  }
}

// For tests: forget what was read.
export function resetUsageCache(): void { sessionFiles.clear(); auditFiles.clear() }
