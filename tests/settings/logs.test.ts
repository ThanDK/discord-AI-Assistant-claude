// Audit log retention on a throwaway logs/ folder: only daily audit files older than the limit
// go; the admin log and anything else in the folder stay, and 0 keeps everything.
import { ROOT, seed } from './setup'
import { beforeEach, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pruneAuditLogs } from '../../settings-app/lib/logs'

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
