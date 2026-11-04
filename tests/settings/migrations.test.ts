// bot.config.json layout migrations v1 -> v5 on fixtures (docs/ADR-002 §1): every older layout
// reaches v5, running again changes nothing, a newer file is never touched, unknown keys stay,
// and the runner backs the original up first.
import { CONFIG, LOCAL, seed } from './setup'
import { expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inferVersion, migrate, runMigrations, type MigrationCtx } from '../../settings-app/lib/settings/migrations'
import { SCHEMA_VERSION } from '../../settings-app/lib/settings/meta'
import { Root } from '../../settings-app/lib/settings/schema'

const A = '100000000000000001'
const B = '100000000000000002'
const CH1 = '200000000000000001'
const CH2 = '200000000000000002'
const ctx = (over: Partial<MigrationCtx> = {}): MigrationCtx => ({
  roles: {}, access: {}, listening: {}, modeBase: { mode: 'mention', activeDefault: 15, activeMax: 120 }, ...over,
})

test('versions are inferred from what old files lack', () => {
  expect(inferVersion({ ownerId: A })).toBe(1)
  expect(inferVersion({})).toBe(1)
  expect(inferVersion({ owners: [A] })).toBe(2)
  expect(inferVersion({ owners: [A], triggers: {} })).toBe(3)
  expect(inferVersion({ owners: [A], triggers: {}, channelModes: {} })).toBe(4)
  expect(inferVersion({ $schemaVersion: 5 })).toBe(5)
})

test('v1: ownerId and owner roles become owners; ps1 keys get their defaults', () => {
  const r = migrate({ ownerId: A, model: 'opus', clientId: '42' }, ctx({ roles: { [B]: { role: 'owner' }, '300000000000000003': { role: 'dev' } } }))
  expect(r.from).toBe(1)
  expect(r.steps).toEqual([2, 3, 4, 5])
  expect(r.raw.ownerId).toBeUndefined()
  expect(r.raw.owners).toEqual([A, B])
  expect(r.raw.model).toBe('opus') // existing values win over defaults
  expect(r.raw.effort).toBe('medium')
  expect(r.raw.settingsPort).toBe(7878)
  expect(r.raw.clientId).toBe('42')
  expect(r.raw.$schemaVersion).toBe(SCHEMA_VERSION)
})

test('v2: hand-made mentionPatterns become custom triggers (slash/bang are not copied)', () => {
  const r = migrate({ owners: [A] }, ctx({ access: { mentionPatterns: ['^\\s*/\\S', '^deploy\\b', '^\\s*!\\S'] } }))
  expect(r.raw.triggers).toEqual({ slash: false, bang: false, keywords: [], custom: ['^deploy\\b'] })
})

test('v3: channel modes come from requireMention, but not while a listen window is open', () => {
  const r = migrate({ owners: [A], triggers: { slash: false, bang: false, keywords: [], custom: [] } }, ctx({
    access: { groups: { [CH1]: { requireMention: false, allowFrom: [] }, [CH2]: { requireMention: false, allowFrom: [] } } },
    listening: { [CH2]: { until: Date.now() + 60_000 } },
  }))
  expect(r.raw.channelModes[CH1].mode).toBe('listen')
  expect(r.raw.channelModes[CH2].mode).toBe('mention') // false only because of the window
  expect(r.raw.channelModes[CH1].activeDefault).toBe(15)
})

test('v3 with listen.json unreadable: never infer "listen" (cost-safe), and the app still starts', () => {
  const r = migrate({ owners: [A], triggers: {} }, ctx({ access: { groups: { [CH1]: { requireMention: false } } }, listening: null }))
  expect(r.raw.channelModes[CH1].mode).toBe('mention')
  seed({ config: { owners: [A], triggers: {} }, access: { groups: { [CH1]: { requireMention: false, allowFrom: [A] } } }, listen: undefined })
  writeFileSync(join(LOCAL, 'listen.json'), 'garbage after a power cut')
  expect(() => runMigrations()).not.toThrow()
  expect(JSON.parse(readFileSync(CONFIG, 'utf8')).channelModes[CH1].mode).toBe('mention')
})

test('v4 (today): only the workspace record is added; top-level keys stay for discord-bot.ps1', () => {
  const v4 = { owners: [A], triggers: { slash: true, bang: false, keywords: ['นาย'], custom: [] }, channelModes: {}, workspace: 'bot', model: 'sonnet', remoteEmails: ['a@b.co'], futureKey: { x: 1 } }
  const r = migrate(v4, ctx())
  expect(r.steps).toEqual([5])
  expect(r.raw.workspaces).toEqual({ coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } })
  expect(r.raw.activeWorkspace).toBe('coordinator')
  for (const [k, v] of Object.entries(v4)) expect(r.raw[k]).toEqual(v) // nothing dropped, unknown keys kept
})

test('v4 with a profile already pointing at the folder in use keeps it', () => {
  const r = migrate({ owners: [A], triggers: {}, channelModes: {}, workspace: 'bot', workspaces: { audit: { label: 'Audit', home: 'bot' } } }, ctx())
  expect(r.raw.activeWorkspace).toBe('audit')
  expect(Object.keys(r.raw.workspaces)).toEqual(['audit'])
})

test('every fixture ends as a valid v5 document for the schema', () => {
  for (const raw of [{ ownerId: A }, { owners: [A] }, { owners: [A], triggers: {} }, { owners: [A], triggers: {}, channelModes: {} }]) {
    const out = migrate(raw, ctx()).raw
    expect(out.$schemaVersion).toBe(5)
    const doc = { workspace: { profiles: out.workspaces, active: out.activeWorkspace } }
    expect(Root.shape.workspace.safeParse(doc.workspace).success).toBe(true)
  }
})

test('idempotent: a v5 file is left exactly as it is', () => {
  const once = migrate({ ownerId: A }, ctx()).raw
  const twice = migrate(once, ctx())
  expect(twice.steps).toEqual([])
  expect(twice.raw).toEqual(once)
})

test('a file from a newer app is refused, untouched', () => {
  const newer = { $schemaVersion: SCHEMA_VERSION + 1, owners: [A], somethingNew: true }
  const r = migrate(newer, ctx())
  expect(r.newer).toBe(true)
  expect(r.steps).toEqual([])
  expect(r.raw).toEqual(newer)
})

test('a newer version written as a string is just as newer: the same rule as the read-only check', () => {
  // Shaped like v4, so a shape guess would migrate it.
  const newer = { $schemaVersion: String(SCHEMA_VERSION + 1), owners: [A], triggers: {}, channelModes: {} }
  expect(inferVersion(newer)).toBe(SCHEMA_VERSION + 1)
  const r = migrate(newer, ctx())
  expect(r).toMatchObject({ newer: true, steps: [] })
  expect(r.raw).toEqual(newer)
})

test('runner: backs up, writes v5, and the second start does nothing', () => {
  seed({ config: { owners: [A], triggers: { slash: false, bang: false, keywords: [], custom: [] }, channelModes: {}, workspace: 'bot', model: 'haiku' }, access: {} })
  const before = readFileSync(CONFIG, 'utf8')
  const first = runMigrations()
  expect(first.from).toBe(4)
  expect(first.steps).toEqual([5])
  expect(first.backup && existsSync(first.backup)).toBe(true)
  expect(readFileSync(first.backup!, 'utf8')).toBe(before)
  expect(first.backup).toContain(join(LOCAL, 'backups'))
  const written = JSON.parse(readFileSync(CONFIG, 'utf8'))
  expect(written.$schemaVersion).toBe(5)
  expect(written.model).toBe('haiku')
  const second = runMigrations()
  expect(second.steps).toEqual([])
  expect(readdirSync(join(LOCAL, 'backups')).length).toBe(1)
})

test('runner: a newer file is neither backed up nor written', () => {
  const newer = { $schemaVersion: SCHEMA_VERSION + 1, owners: [A] }
  seed({ config: newer })
  const r = runMigrations()
  expect(r.newer).toBe(true)
  expect(JSON.parse(readFileSync(CONFIG, 'utf8'))).toEqual(newer)
  expect(existsSync(join(LOCAL, 'backups'))).toBe(false)
})

test('runner: no file yet means a fresh v5 file and no backup', () => {
  seed({})
  const r = runMigrations()
  expect(r.backup).toBeNull()
  const written = JSON.parse(readFileSync(CONFIG, 'utf8'))
  expect(written.$schemaVersion).toBe(5)
  expect(written.owners).toEqual([])
  expect(written.model).toBe('sonnet')
})
