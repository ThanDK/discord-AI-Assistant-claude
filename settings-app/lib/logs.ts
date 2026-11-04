// Admin log (who changed what in this app) and reader for the bot's tool audit log.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { LOG_DIR } from './store'

export type AdminEntry = { ts: string; actor: string; action: string; detail?: string }

export function adminLog(actor: string, action: string, detail?: string): void {
  mkdirSync(LOG_DIR, { recursive: true })
  const entry: AdminEntry = { ts: new Date().toISOString(), actor, action, ...(detail ? { detail: detail.slice(0, 300) } : {}) }
  appendFileSync(join(LOG_DIR, `admin-${entry.ts.slice(0, 7)}.jsonl`), JSON.stringify(entry) + '\n')
}

function tail(prefix: string, limit: number): any[] {
  if (!existsSync(LOG_DIR)) return []
  const files = readdirSync(LOG_DIR).filter(f => f.startsWith(prefix) && f.endsWith('.jsonl')).sort().reverse()
  const out: any[] = []
  for (const f of files) {
    const lines = readFileSync(join(LOG_DIR, f), 'utf8').split('\n').filter(Boolean).reverse()
    for (const line of lines) {
      try { out.push(JSON.parse(line)) } catch {}
      if (out.length >= limit) return out
    }
  }
  return out
}

export const readAdminLog = (limit = 100): AdminEntry[] => tail('admin-', limit)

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
  const rows = tail('audit-', limit * 3).filter(r => r.session !== 'test')
  return (tool ? rows.filter(r => String(r.tool).toLowerCase().includes(tool.toLowerCase())) : rows).slice(0, limit)
}
