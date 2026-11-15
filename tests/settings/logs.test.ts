// Audit log retention on a throwaway logs/ folder: only daily audit files older than the limit
// go; the admin log and anything else in the folder stay, and 0 keeps everything.
import { ROOT, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { adminLog, pruneAuditLogs, readAdminLog, readAuditLog } from '../../settings-app/lib/logs'

const LOGS = join(ROOT, 'logs')
const NOW = new Date('2026-11-04T10:00:00Z')
const FILES = [
  'audit-2026-08-05.jsonl', // 91 days before: goes
  'audit-2026-08-06.jsonl', // exactly 90 days before: stays
  'audit-2026-11-04.jsonl', // today
  'admin-2026-01.jsonl', // the admin log: never touched
  'audit-2026-01-01.jsonl.bak', // not the exact shape: never touched
  'audit-notadate.jsonl',
  'notes.txt',
]

beforeEach(() => {
  seed({})
  mkdirSync(LOGS, { recursive: true })
  for (const f of FILES) writeFileSync(join(LOGS, f), '{}\n')
})

test('removes only audit days past the limit', () => {
  expect(pruneAuditLogs(90, NOW)).toEqual(['audit-2026-08-05.jsonl'])
  expect(readdirSync(LOGS).sort()).toEqual(FILES.filter(f => f !== 'audit-2026-08-05.jsonl').sort())
})

test('0 keeps everything; a shorter limit removes more', () => {
  expect(pruneAuditLogs(0, NOW)).toEqual([])
  expect(readdirSync(LOGS).length).toBe(FILES.length)
  expect(pruneAuditLogs(7, NOW).sort()).toEqual(['audit-2026-08-05.jsonl', 'audit-2026-08-06.jsonl'])
  expect(existsSync(join(LOGS, 'admin-2026-01.jsonl'))).toBe(true)
  expect(existsSync(join(LOGS, 'audit-2026-11-04.jsonl'))).toBe(true)
})

// The admin log and the reader of the bot's audit log (added 2026-11-11, docs/ADR-010).
describe('who changed what, and what the bot did', () => {
  const rows = (name: string, list: object[]) => writeFileSync(join(LOGS, name), list.map(r => JSON.stringify(r)).join('\n') + '\n')
  // An empty folder: the files of the retention tests above would be read as log lines here.
  beforeEach(() => {
    rmSync(LOGS, { recursive: true, force: true })
    mkdirSync(LOGS, { recursive: true })
  })

  test('a change is written as one line in this month\'s file, with a long detail cut', () => {
    adminLog('local', 'saved a setting', 'x'.repeat(1000))
    adminLog('100000000000000001', 'signed in')
    const month = new Date().toISOString().slice(0, 7)
    const lines = readFileSync(join(LOGS, `admin-${month}.jsonl`), 'utf8').trim().split('\n').map(l => JSON.parse(l))
    expect(lines.at(-2)).toMatchObject({ actor: 'local', action: 'saved a setting' })
    expect(lines.at(-2).detail.length).toBe(300)
    expect(lines.at(-1)).toMatchObject({ actor: '100000000000000001', action: 'signed in' })
    expect('detail' in lines.at(-1)).toBe(false)
    expect(lines.at(-1).ts).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  test('the newest lines come first, across months, up to the limit, and a broken line is skipped', () => {
    rows('admin-2026-10.jsonl', [{ ts: '2026-10-30', action: 'a' }, { ts: '2026-10-31', action: 'b' }])
    writeFileSync(join(LOGS, 'admin-2026-11.jsonl'), JSON.stringify({ ts: '2026-11-01', action: 'c' }) + '\n{not json\n' + JSON.stringify({ ts: '2026-11-02', action: 'd' }) + '\n')
    expect(readAdminLog(10).map(r => r.action).slice(0, 4)).toEqual(['d', 'c', 'b', 'a'])
    expect(readAdminLog(3).map(r => r.action)).toEqual(['d', 'c', 'b'])
  })

  test('the audit reader hides the hook test run, filters by tool without caring for case, and keeps to the limit', () => {
    rows('audit-2026-11-04.jsonl', [
      { ts: 1, tool: 'Read', session: 's1' }, { ts: 2, tool: 'Bash', session: 'test' }, { ts: 3, tool: 'mcp__plugin_discord_discord__reply', session: 's1' },
      { ts: 4, tool: 'Read', session: 's2' }, { ts: 5, tool: 'Bash', session: 's2' },
    ])
    expect(readAuditLog(10).map(r => r.ts)).toEqual([5, 4, 3, 1])
    expect(readAuditLog(10, 'read').map(r => r.ts)).toEqual([4, 1])
    expect(readAuditLog(10, 'DISCORD').map(r => r.ts)).toEqual([3])
    expect(readAuditLog(2).map(r => r.ts)).toEqual([5, 4])
    expect(readAuditLog(10, 'no-such-tool')).toEqual([])
  })
  // The audit of 2026-11-15, D6: the filter was applied to the newest 600 lines only, so an owner who looked for
  // last week's git push found nothing and read "nothing yet".
  test('a filter looks through the whole log, in a tool\'s name and in what it was given, across days', () => {
    const LOG_DIR = join(ROOT, 'logs')
    const day = (d: string, rows: unknown[]) => writeFileSync(join(LOG_DIR, `audit-${d}.jsonl`), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
    mkdirSync(LOG_DIR, { recursive: true })
    day('2026-11-01', [{ ts: 1, tool: 'Bash', input: 'git push origin main' }])
    day('2026-11-08', Array.from({ length: 900 }, (_, n) => ({ ts: 100 + n, tool: 'Read', input: `docs/file-${n}.md` })))
    expect(readAuditLog(200, 'push').map(r => r.ts)).toEqual([1])
    expect(readAuditLog(200, 'BASH').map(r => r.ts)).toEqual([1])
    expect(readAuditLog(3, 'read').map(r => r.ts)).toEqual([999, 998, 997])
    expect(readAuditLog(5).length).toBe(5)
  })
  test('who changed what can be searched too: by what was done, its detail, or who', () => {
    adminLog('100000000000000001', 'บันทึกห้อง', 'general')
    adminLog('local', 'แก้สิทธิ์เครื่องมือ')
    expect(readAdminLog(10, 'ห้อง').map(r => r.action)).toEqual(['บันทึกห้อง'])
    expect(readAdminLog(10, 'GENERAL').map(r => r.action)).toEqual(['บันทึกห้อง'])
    expect(readAdminLog(10, 'local').map(r => r.action)).toEqual(['แก้สิทธิ์เครื่องมือ'])
    expect(readAdminLog(10, 'no such thing')).toEqual([])
    expect(readAdminLog(10).length).toBe(2)
  })

  test('no logs folder reads as nothing, not as an error', () => {
    rmSync(LOGS, { recursive: true, force: true })
    expect(readAdminLog()).toEqual([])
    expect(readAuditLog()).toEqual([])
  })
})
