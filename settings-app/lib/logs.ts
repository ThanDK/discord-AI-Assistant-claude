// Admin log (who changed what in this app) and reader for the bot's tool audit log.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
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

export function readAuditLog(limit = 100, tool?: string): any[] {
  // Entries written by the hook test run carry session "test"; hide them.
  const rows = tail('audit-', limit * 3).filter(r => r.session !== 'test')
  return (tool ? rows.filter(r => String(r.tool).toLowerCase().includes(tool.toLowerCase())) : rows).slice(0, limit)
}
