// SETTINGS-5: the audit prune deletes with no undo, so it never runs on a repaired retention
// value (invalid in the file) or a degraded read. Throwaway logs/ folder and config only.
import { CONFIG, ROOT, seed } from './setup'
import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pruneAuditPerSettings } from '../../settings-app/lib/logs'
import { readSettings } from '../../settings-app/lib/settings/service'

const LOGS = join(ROOT, 'logs')
const NOW = new Date('2026-11-04T10:00:00Z')
const OLD = 'audit-2026-04-18.jsonl' // 200 days before NOW
const TODAY = 'audit-2026-11-04.jsonl'
const config = (logs?: unknown) => ({ $schemaVersion: 5, owners: ['100000000000000001'], model: 'sonnet', settingsPort: 7878, ...(logs === undefined ? {} : { logs }) })

let warn: ReturnType<typeof spyOn>
beforeEach(() => {
  seed({ config: config(), access: {} })
  mkdirSync(LOGS, { recursive: true })
  for (const f of [OLD, TODAY]) writeFileSync(join(LOGS, f), '{}\n')
  warn = spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => warn.mockRestore())

const prune = () => pruneAuditPerSettings(readSettings(), NOW)

test('a retention longer than the schema allows deletes nothing and warns', () => {
  writeFileSync(CONFIG, JSON.stringify(config({ auditRetentionDays: 730 })))
  expect(readSettings().values.logs.auditRetentionDays).toBe(90) // the repaired value the old prune used
  const r = prune()
  expect(r.removed).toEqual([])
  expect(r.skipped).toContain('logs.auditRetentionDays')
  expect(readdirSync(LOGS).sort()).toEqual([OLD, TODAY])
  expect(warn).toHaveBeenCalledTimes(1)
  expect(String(warn.mock.calls[0][0])).toContain('nothing deleted')
})

test('a retention of the wrong type deletes nothing', () => {
  writeFileSync(CONFIG, JSON.stringify(config({ auditRetentionDays: '365' })))
  expect(prune().removed).toEqual([])
  expect(existsSync(join(LOGS, OLD))).toBe(true)
})

test('a config that cannot be read deletes nothing', () => {
  writeFileSync(CONFIG, JSON.stringify(config({ auditRetentionDays: 7 })))
  expect(readSettings().degraded).toBe(false)
  writeFileSync(CONFIG, '{ "logs": { "auditRetentionDays": 7 }, }') // a trailing comma typed by hand
  const err = spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect(readSettings().degraded).toBe(true) // the last good read stands in, marked degraded
    expect(prune().removed).toEqual([])
  } finally { err.mockRestore() }
  expect(readdirSync(LOGS).sort()).toEqual([OLD, TODAY])
})

test('a valid retention still prunes', () => {
  writeFileSync(CONFIG, JSON.stringify(config({ auditRetentionDays: 90 })))
  expect(prune()).toEqual({ removed: [OLD], skipped: null })
  expect(readdirSync(LOGS)).toEqual([TODAY])
  expect(warn).not.toHaveBeenCalled()
})
