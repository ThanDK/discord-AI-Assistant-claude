// bot.config.json layout migrations v1 -> v6 on fixtures (docs/ADR-002 §1, ADR-004): every older
// layout reaches v6, running again changes nothing, a newer file is never touched, unknown keys stay,
// and the runner backs the original up first.
import { ACCESS, CONFIG, LOCAL, seed } from './setup'
import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inferVersion, migrate, runMigrations, type MigrationCtx } from '../../settings-app/lib/settings/migrations'
import { SCHEMA_VERSION } from '../../settings-app/lib/settings/meta'
import { Root } from '../../settings-app/lib/settings/schema'
import { loadRooms, syncRooms } from '../../settings-app/lib/rooms'

const A = '100000000000000001'
const B = '100000000000000002'
const CH1 = '200000000000000001'
const CH2 = '200000000000000002'
const ctx = (over: Partial<MigrationCtx> = {}): MigrationCtx => ({
  roles: {}, access: {}, ...over,
})

test('versions are inferred from what old files lack', () => {
  expect(inferVersion({ ownerId: A })).toBe(1)
  expect(inferVersion({})).toBe(1)
  expect(inferVersion({ owners: [A] })).toBe(2)
  expect(inferVersion({ owners: [A], triggers: {} })).toBe(3)
  expect(inferVersion({ owners: [A], triggers: {}, channelModes: {} })).toBe(4)
  expect(inferVersion({ $schemaVersion: 5 })).toBe(5)
  expect(inferVersion({ $schemaVersion: 6 })).toBe(6)
})

test('v1: ownerId and owner roles become owners; ps1 keys get their defaults', () => {
  const r = migrate({ ownerId: A, model: 'opus', clientId: '42' }, ctx({ roles: { [B]: { role: 'owner' }, '300000000000000003': { role: 'dev' } } }))
  expect(r.from).toBe(1)
  expect(r.steps).toEqual([2, 5, 6])
  expect(r.raw.ownerId).toBeUndefined()
  expect(r.raw.owners).toEqual([A, B])
  expect(r.raw.model).toBe('opus') // existing values win over defaults
  // A key the file did not hold takes today's default: '' sends no --effort, Claude Code chooses (the owner's
  // decision 1 of 2026-11-16, ADR-022).
  expect(r.raw.effort).toBe('')
  expect(r.raw.settingsPort).toBe(7878)
  expect(r.raw.clientId).toBe('42')
  expect(r.raw.$schemaVersion).toBe(SCHEMA_VERSION)
})

test('v2 and v3: a file from before the wake-up settings needs only the later steps', () => {
  const r = migrate({ owners: [A] }, ctx())
  expect(r.steps).toEqual([5, 6])
  expect(r.raw.triggers).toBeUndefined()
  expect(r.raw.channelModes).toBeUndefined()
  expect(migrate({ owners: [A], triggers: { keywords: ['นาย'] } }, ctx()).raw.triggers).toBeUndefined()
})

test('an unreadable listen.json does not stop the app from starting, and goes with v6', () => {
  seed({ config: { owners: [A], triggers: {} }, access: { groups: { [CH1]: { requireMention: false, allowFrom: [A] } } } })
  writeFileSync(join(LOCAL, 'listen.json'), 'garbage after a power cut')
  expect(() => runMigrations()).not.toThrow()
  expect(JSON.parse(readFileSync(CONFIG, 'utf8')).roomAccess[CH1]).toEqual({ allowFrom: [A] })
  expect(existsSync(join(LOCAL, 'listen.json'))).toBe(false)
})

test('v4: the workspace record is added; top-level keys stay for discord-bot.ps1', () => {
  const v4 = { owners: [A], triggers: { slash: true, bang: false, keywords: ['นาย'], custom: [] }, channelModes: {}, workspace: 'bot', model: 'sonnet', remoteEmails: ['a@b.co'], futureKey: { x: 1 } }
  const r = migrate(v4, ctx())
  expect(r.steps).toEqual([5, 6])
  expect(r.raw.workspaces).toEqual({ coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } })
  expect(r.raw.activeWorkspace).toBe('coordinator')
  for (const k of ['owners', 'workspace', 'model', 'remoteEmails', 'futureKey']) expect(r.raw[k]).toEqual((v4 as any)[k]) // unknown keys kept
})

describe('v6: slash commands', () => {
  const v5 = {
    $schemaVersion: 5, owners: [A], workspace: 'bot', model: 'opus', workspaces: { coordinator: { label: 'C', home: 'bot' } }, activeWorkspace: 'coordinator', futureKey: 1,
    triggers: { slash: true, bang: false, keywords: ['นาย'], custom: ['^deploy\\b'] },
    channelModes: { [CH1]: { mode: 'listen', activeDefault: 15, activeMax: 120 }, [CH2]: { mode: 'mention', activeDefault: 15, activeMax: 120 } },
    listen: { pollSeconds: 5, activeDefault: 20, activeMax: 90 },
  }
  const groups = { [CH1]: { requireMention: false, allowFrom: [A, B] }, [CH2]: { requireMention: true, allowFrom: [] } }

  test('who may use a room moves into the config; an empty list keeps meaning everyone', () => {
    const r = migrate(v5, ctx({ access: { groups } }))
    expect(r.steps).toEqual([6])
    expect(r.raw.roomAccess).toEqual({ [CH1]: { allowFrom: [A, B] }, [CH2]: { allowFrom: [] } })
    expect(r.raw.$schemaVersion).toBe(6)
  })

  test('the wake-up settings, the modes and the per-room times go; everything else stays', () => {
    const r = migrate(v5, ctx({ access: { groups } }))
    for (const k of ['triggers', 'channelModes', 'listen']) expect(r.raw[k]).toBeUndefined()
    for (const k of ['owners', 'workspace', 'model', 'workspaces', 'activeWorkspace', 'futureKey']) expect(r.raw[k]).toEqual((v5 as any)[k])
  })

  test('a list that held only bad ids is no room: read as empty it would mean everyone', () => {
    const r = migrate(v5, ctx({ access: { groups: { [CH1]: { requireMention: true, allowFrom: ['bad'] }, nonsense: { allowFrom: [] } } } }))
    expect(r.raw.roomAccess).toEqual({})
  })

  test('no groups at all: an empty list of rooms', () => {
    expect(migrate(v5, ctx()).raw.roomAccess).toEqual({})
  })

  test('the runner backs up both files, and every room starts closed', () => {
    seed({ config: v5, access: { dmPolicy: 'allowlist', allowFrom: [A], groups, pending: {}, mentionPatterns: ['^deploy\\b'] } })
    writeFileSync(join(LOCAL, 'listen.json'), JSON.stringify({ [CH1]: { until: Date.now() + 60_000, by: A } }))
    const before = { config: readFileSync(CONFIG, 'utf8'), access: readFileSync(ACCESS, 'utf8') }
    const r = runMigrations()
    expect(r.steps).toEqual([6])
    const names = readdirSync(join(LOCAL, 'backups'))
    expect(names.length).toBe(2)
    expect(readFileSync(join(LOCAL, 'backups', names.find(n => n.startsWith('bot.config.'))!), 'utf8')).toBe(before.config)
    expect(readFileSync(join(LOCAL, 'backups', names.find(n => n.startsWith('access.'))!), 'utf8')).toBe(before.access)
    expect(existsSync(join(LOCAL, 'listen.json'))).toBe(false)
    expect(JSON.parse(readFileSync(CONFIG, 'utf8')).roomAccess[CH1].allowFrom).toEqual([A, B])
    // The app's first tick at this start: the rooms and mentionPatterns leave access.json.
    loadRooms()
    syncRooms()
    const a = JSON.parse(readFileSync(ACCESS, 'utf8'))
    expect(a.groups).toEqual({})
    expect(a.mentionPatterns).toBeUndefined()
    expect(a.allowFrom).toEqual([A])
    expect(runMigrations().steps).toEqual([])
    expect(readdirSync(join(LOCAL, 'backups')).length).toBe(2)
  })

  test('the runner with no access.json yet: only the config is backed up', () => {
    seed({ config: v5 })
    expect(runMigrations().steps).toEqual([6])
    expect(readdirSync(join(LOCAL, 'backups')).filter(n => n.startsWith('access.'))).toEqual([])
  })
})

test('v4 with a profile already pointing at the folder in use keeps it', () => {
  const r = migrate({ owners: [A], triggers: {}, channelModes: {}, workspace: 'bot', workspaces: { audit: { label: 'Audit', home: 'bot' } } }, ctx())
  expect(r.raw.activeWorkspace).toBe('audit')
  expect(Object.keys(r.raw.workspaces)).toEqual(['audit'])
})

test('every fixture ends as a valid v6 document for the schema', () => {
  for (const raw of [{ ownerId: A }, { owners: [A] }, { owners: [A], triggers: {} }, { owners: [A], triggers: {}, channelModes: {} }]) {
    const out = migrate(raw, ctx()).raw
    expect(out.$schemaVersion).toBe(6)
    expect(out.roomAccess).toEqual({})
    const doc = { workspace: { profiles: out.workspaces, active: out.activeWorkspace } }
    expect(Root.shape.workspace.safeParse(doc.workspace).success).toBe(true)
  }
})

test('idempotent: a v6 file is left exactly as it is', () => {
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

test('runner: backs up, writes v6, and the second start does nothing', () => {
  seed({ config: { owners: [A], triggers: { slash: false, bang: false, keywords: [], custom: [] }, channelModes: {}, workspace: 'bot', model: 'haiku' }, access: {} })
  const before = readFileSync(CONFIG, 'utf8')
  const first = runMigrations()
  expect(first.from).toBe(4)
  expect(first.steps).toEqual([5, 6])
  expect(first.backup && existsSync(first.backup)).toBe(true)
  expect(readFileSync(first.backup!, 'utf8')).toBe(before)
  expect(first.backup).toContain(join(LOCAL, 'backups'))
  const written = JSON.parse(readFileSync(CONFIG, 'utf8'))
  expect(written.$schemaVersion).toBe(6)
  expect(written.model).toBe('haiku')
  const second = runMigrations()
  expect(second.steps).toEqual([])
  expect(readdirSync(join(LOCAL, 'backups')).filter(n => n.startsWith('bot.config.')).length).toBe(1)
})

test('runner: a newer file is neither backed up nor written', () => {
  const newer = { $schemaVersion: SCHEMA_VERSION + 1, owners: [A] }
  seed({ config: newer })
  const r = runMigrations()
  expect(r.newer).toBe(true)
  expect(JSON.parse(readFileSync(CONFIG, 'utf8'))).toEqual(newer)
  expect(existsSync(join(LOCAL, 'backups'))).toBe(false)
})

test('runner: no file yet means a fresh v6 file and no backup', () => {
  seed({})
  const r = runMigrations()
  expect(r.backup).toBeNull()
  const written = JSON.parse(readFileSync(CONFIG, 'utf8'))
  expect(written.$schemaVersion).toBe(6)
  expect(written.owners).toEqual([])
  // A new PC starts on Claude Code's own "default" (the owner's decision 1 of 2026-11-16, ADR-022).
  expect(written.model).toBe('default')
})
