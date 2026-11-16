// Admin log (who changed what in this app) and reader for the bot's tool audit log.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { LOG_DIR } from './infra/paths'

export type AdminEntry = { ts: string; actor: string; action: string; detail?: string }

export function adminLog(actor: string, action: string, detail?: string): void {
  mkdirSync(LOG_DIR, { recursive: true })
  const entry: AdminEntry = { ts: new Date().toISOString(), actor, action, ...(detail ? { detail: detail.slice(0, 300) } : {}) }
  appendFileSync(join(LOG_DIR, `admin-${entry.ts.slice(0, 7)}.jsonl`), JSON.stringify(entry) + '\n')
}

// The newest rows first, across every file of that kind, newest file first. With `keep`, only the rows it
// takes count toward the limit, so a filter looks through the whole log and not only its newest lines: before
// 2026-11-15 a filter was applied to the newest 600 lines, and a git push of last week was "not there" (the
// audit, D6). SCAN_LINES bounds one request: a log longer than that is searched as far as that, newest first.
export const SCAN_LINES = 200_000
function tail(prefix: string, limit: number, keep?: (row: any) => boolean): any[] {
  if (!existsSync(LOG_DIR)) return []
  const files = readdirSync(LOG_DIR).filter(f => f.startsWith(prefix) && f.endsWith('.jsonl')).sort().reverse()
  const out: any[] = []
  let scanned = 0
  for (const f of files) {
    const lines = readFileSync(join(LOG_DIR, f), 'utf8').split('\n').filter(Boolean).reverse()
    for (const line of lines) {
      if (++scanned > SCAN_LINES) return out
      let row: any
      try { row = JSON.parse(line) } catch { continue }
      if (keep && !keep(row)) continue
      out.push(row)
      if (out.length >= limit) return out
    }
  }
  return out
}
// Does a row say this text anywhere a person would look for it: case does not matter.
const says = (text: string, ...fields: unknown[]) => { const q = text.toLowerCase(); return fields.some(f => String(f ?? '').toLowerCase().includes(q)) }

export const readAdminLog = (limit = 100, q?: string): AdminEntry[] => tail('admin-', limit, q ? r => says(q, r.action, r.detail, r.actor) : undefined)

// Deletes the daily audit files (hooks/audit.ts, hooks/guard.ts: audit-YYYY-MM-DD.jsonl, UTC)
// whose day is more than `days` before today; 0 keeps everything. Only names of exactly that
// shape are ever touched, so the admin log and anything else in logs/ stay. Returns the names.
const AUDIT_FILE = /^audit-(\d{4}-\d{2}-\d{2})\.jsonl$/
export function pruneAuditLogs(days: number, now = new Date()): string[] {
  if (!(days > 0) || !existsSync(LOG_DIR)) return []
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days)).toISOString().slice(0, 10)
  const removed: string[] = []
  for (const f of readdirSync(LOG_DIR)) {
    const day = AUDIT_FILE.exec(f)?.[1]
    if (!day || day >= cutoff) continue
    try { unlinkSync(join(LOG_DIR, f)); removed.push(f) } catch (e) { console.error(`audit retention: ${f}: ${(e as Error).message}`) }
  }
  return removed
}

// The prune the app runs (at start, daily, after a save). Deleting has no undo, so it runs only
// on a retention the owner really set: never on a repaired value (an invalid one falls back to a
// default the owner did not choose) or on a degraded read (the files could not be read or
// repaired, so defaults or an older read stand in). Then it skips and says why in the app log.
// Takes the read (service.ts readSettings) as an argument so this module stays off the schema.
export type RetentionRead = {
  values: { logs: { auditRetentionDays: number } }
  invalid: readonly { path: string }[]
  degraded?: boolean
}
export function pruneAuditPerSettings(r: RetentionRead, now = new Date()): { removed: string[]; skipped: string | null } {
  const skipped = r.degraded ? 'อ่านค่าตั้งไม่ครบ (degraded read)'
    : r.invalid.some(i => !i.path || i.path === 'logs.auditRetentionDays') ? 'logs.auditRetentionDays ในไฟล์ไม่ถูกต้อง'
    : null
  if (skipped) {
    console.warn(`audit retention: skipped, nothing deleted: ${skipped}`)
    return { removed: [], skipped }
  }
  return { removed: pruneAuditLogs(r.values.logs.auditRetentionDays, now), skipped: null }
}

export function readAuditLog(limit = 100, tool?: string): any[] {
  // Entries written by the hook test run carry session "test"; hide them.
  // The filter takes a tool's name or anything in what it was given ("push" finds the git push).
  return tail('audit-', limit, r => r.session !== 'test' && (!tool || says(tool, r.tool, r.input)))
}
