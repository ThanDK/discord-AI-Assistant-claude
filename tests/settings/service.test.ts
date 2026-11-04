// The settings service on a throwaway copy: reads with defaults, repairs bad values, writes only
// what changed (into the right file and key), field-level conflicts, the risk gate, locks.
import { ACCESS, CONFIG, seed } from './setup'
import { beforeEach, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { HttpError, assertConfigWritable, readConfig, writeConfig } from '../../settings-app/lib/store'
import { applyChanges, readSettings, riskGate, settings, type Applied } from '../../settings-app/lib/settings/service'
import { LEAF } from '../../settings-app/lib/settings/leaves'

const A = '100000000000000001'
const CH = '200000000000000001'
const baseConfig = () => ({
  $schemaVersion: 5, owners: [A], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
  settingsPort: 7878, remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42',
  triggers: { slash: false, bang: false, keywords: ['นาย'], custom: [] }, channelModes: { [CH]: { mode: 'mention', activeDefault: 15, activeMax: 120 } },
  notify: { online: true, offline: true, url: true }, workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator',
  unknownFutureKey: { keep: 'me' },
})
const baseAccess = () => ({ dmPolicy: 'allowlist', allowFrom: [A], groups: { [CH]: { requireMention: true, allowFrom: [A] } }, pending: { abc123: { senderId: A } }, textChunkLimit: 1500 })
const LOCAL = { checkFrom: true, gate: true, local: true }
const file = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
const fails = (fn: () => unknown): HttpError => { try { fn() } catch (e) { return e as HttpError } throw new Error('expected an error') }

beforeEach(() => seed({ config: baseConfig(), access: baseAccess() }))

test('reads every file into one document with defaults filled in', () => {
  const s = settings()
  expect(s.bot.model).toBe('sonnet')
  expect(s.access.dmPolicy).toBe('allowlist')
  expect(s.delivery.textChunkLimit).toBe(1500) // from access.json
  expect(s.delivery.replyToMode).toBe('first') // not in the file: default
  expect(s.triggers.keywords).toEqual(['นาย'])
  expect(s.security.sessionTtlDays).toBe(7)
  expect(s.workspace.active).toBe('coordinator')
  expect(readSettings().explicit).toContain('delivery.textChunkLimit')
  expect(readSettings().explicit).not.toContain('delivery.replyToMode')
})

test('a hand-edited bad value falls back to its default and is reported; the rest still loads', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), model: 'gpt-5', listen: { pollSeconds: 1 } }))
  const r = readSettings()
  expect(r.values.bot.model).toBe('sonnet')
  expect(r.values.listen.pollSeconds).toBe(3)
  expect(r.values.triggers.keywords).toEqual(['นาย'])
  expect(r.invalid.map(i => i.path).sort()).toEqual(['bot.model', 'listen.pollSeconds'])
})

test('a broken rule across fields drops only that section\'s values', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), listen: { activeMax: 10 } })) // default start 15 > 10
  const r = readSettings()
  expect(r.values.listen).toEqual({ pollSeconds: 3, activeDefault: 15, activeMax: 120 })
  expect(r.invalid.map(i => i.path)).toContain('listen.activeMax')
})

test('writes only the changed key, in its own file, and keeps everything else', () => {
  const applied = applyChanges([{ path: 'bot.effort', from: 'medium', to: 'high' }, { path: 'delivery.chunkMode', from: 'length', to: 'newline' }], LOCAL)
  expect(applied.map(a => a.path)).toEqual(['bot.effort', 'delivery.chunkMode'])
  const cfg = file(CONFIG)
  expect(cfg.effort).toBe('high')
  expect({ ...cfg, effort: 'medium' }).toEqual(baseConfig()) // nothing else moved, unknown key kept
  const acc = file(ACCESS)
  expect(acc.chunkMode).toBe('newline')
  expect({ ...acc, chunkMode: undefined }).toEqual({ ...baseAccess(), chunkMode: undefined }) // pending and groups untouched
  expect(settings().bot.effort).toBe('high') // the cache saw the write
})

test('new sections are created on first change; null puts a setting back to its default', () => {
  applyChanges([{ path: 'listen.pollSeconds', from: 3, to: 10 }], LOCAL)
  expect(file(CONFIG).listen).toEqual({ pollSeconds: 10 })
  applyChanges([{ path: 'listen.pollSeconds', from: 10, to: null }], LOCAL)
  expect(file(CONFIG).listen).toEqual({}) // removed, so a later default change applies
  expect(settings().listen.pollSeconds).toBe(3)
  applyChanges([{ path: 'bot.effort', from: 'medium', to: 'low' }], LOCAL)
  applyChanges([{ path: 'bot.effort', from: 'low', to: null }], LOCAL)
  expect(file(CONFIG).effort).toBe('medium') // a key discord-bot.ps1 reads is written, never removed
})

test('an empty value removes keys the plugin treats as unset', () => {
  applyChanges([{ path: 'delivery.ackReaction', from: '', to: '👀' }], LOCAL)
  expect(file(ACCESS).ackReaction).toBe('👀')
  applyChanges([{ path: 'delivery.ackReaction', from: '👀', to: '' }], LOCAL)
  expect('ackReaction' in file(ACCESS)).toBe(false)
})

test('the same value again writes nothing', () => {
  const before = readFileSync(CONFIG, 'utf8')
  expect(applyChanges([{ path: 'bot.model', from: 'sonnet', to: 'sonnet' }], LOCAL)).toEqual([])
  expect(readFileSync(CONFIG, 'utf8')).toBe(before)
})

test('two owners at once: a field changed meanwhile answers 409 with its current value', () => {
  applyChanges([{ path: 'bot.effort', from: 'medium', to: 'high' }], LOCAL) // owner 1
  const e = fails(() => applyChanges([{ path: 'bot.effort', from: 'medium', to: 'low' }, { path: 'notify.url', from: true, to: false }], LOCAL)) // owner 2, stale page
  expect(e.status).toBe(409)
  expect(e.extra!.conflicts).toEqual([{ path: 'bot.effort', current: 'high' }])
  expect(file(CONFIG).notify.url).toBe(true) // nothing from the rejected request was written
  expect(applyChanges([{ path: 'notify.url', from: true, to: false }], LOCAL).length).toBe(1) // other fields are free
})

test('validation answers 400 in Thai and writes nothing', () => {
  const before = readFileSync(CONFIG, 'utf8')
  const e = fails(() => applyChanges([{ path: 'bot.model', from: 'sonnet', to: 'gpt-5' }], LOCAL))
  expect(e.status).toBe(400)
  expect(e.message).toMatch(/^โมเดล: /)
  expect(fails(() => applyChanges([{ path: 'listen.activeMax', from: 120, to: 10 }], LOCAL)).status).toBe(400) // below the default start
  expect(fails(() => applyChanges([{ path: 'security.sessionTtlDays', from: 7, to: 30 }], LOCAL)).status).toBe(400) // tighten-only
  expect(fails(() => applyChanges([{ path: 'triggers.custom', from: [], to: ['.*'] }], LOCAL)).status).toBe(400)
  expect(readFileSync(CONFIG, 'utf8')).toBe(before)
})

test('unknown, locked, missing or repeated paths are refused', () => {
  expect(fails(() => applyChanges([{ path: 'bot.nope', from: 1, to: 2 }], LOCAL)).status).toBe(400)
  expect(fails(() => applyChanges([{ path: '__proto__.polluted', from: 1, to: 2 }], LOCAL)).status).toBe(400)
  expect(fails(() => applyChanges([{ path: 'system.settingsPort', from: 7878, to: 8000 }], LOCAL)).status).toBe(403)
  expect(fails(() => applyChanges([{ path: 'workspace.active', from: 'coordinator', to: 'x' }], LOCAL)).status).toBe(403)
  expect(fails(() => applyChanges([{ path: 'bot.model', from: 'sonnet', to: undefined }], LOCAL)).status).toBe(400)
  expect(fails(() => applyChanges([{ path: 'bot.model', from: 'sonnet', to: 'haiku' }, { path: 'bot.model', from: 'sonnet', to: 'opus' }], LOCAL)).status).toBe(400)
  expect(({} as any).polluted).toBeUndefined()
})

test('risk gate: expensive or exposing values need confirmation (428), then save', () => {
  const e = fails(() => applyChanges([{ path: 'bot.model', from: 'sonnet', to: 'fable' }, { path: 'access.dmPolicy', from: 'allowlist', to: 'pairing' }], LOCAL))
  expect(e.status).toBe(428)
  const confirm = e.extra!.confirm as { path: string; text: string }[]
  expect(confirm.map(c => c.path)).toEqual(['bot.model', 'access.dmPolicy'])
  for (const c of confirm) expect(c.text).toMatch(/[฀-๿]/)
  expect(file(CONFIG).model).toBe('sonnet')
  applyChanges([{ path: 'bot.model', from: 'sonnet', to: 'fable' }, { path: 'access.dmPolicy', from: 'allowlist', to: 'pairing' }], { ...LOCAL, confirm: ['bot.model', 'access.dmPolicy'] })
  expect(file(CONFIG).model).toBe('fable')
  expect(file(ACCESS).dmPolicy).toBe('pairing')
  // Cheaper values need no confirmation.
  expect(applyChanges([{ path: 'bot.model', from: 'fable', to: 'haiku' }], LOCAL).length).toBe(1)
})

test('risk gate off (the old endpoints confirm in the page) still saves', () => {
  expect(applyChanges([{ path: 'bot.model', to: 'opus' }], { checkFrom: false, gate: false, local: false }).length).toBe(1)
})

test('critical settings only from this PC, gate or not', () => {
  const leaf = { ...LEAF.get('bot.model')!, meta: { ...LEAF.get('bot.model')!.meta, risk: 'critical' as const } }
  const applied: Applied[] = [{ path: 'bot.model', from: 'sonnet', to: 'haiku', leaf }]
  expect(fails(() => riskGate(applied, { gate: false, local: false })).status).toBe(403)
  expect(fails(() => riskGate(applied, { gate: true, local: true })).status).toBe(428)
  expect(() => riskGate(applied, { gate: true, local: true, confirm: ['bot.model'] })).not.toThrow()
})

test('a config file from a newer app is read-only for every writer', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), $schemaVersion: 6 }))
  expect(readSettings().readOnly).toBe(true)
  expect(fails(() => applyChanges([{ path: 'notify.url', from: true, to: false }], LOCAL)).status).toBe(409)
  expect(fails(() => assertConfigWritable({ $schemaVersion: 6 })).status).toBe(409)
  expect(file(CONFIG).notify.url).toBe(true)
})

test('the old config writer keeps the file\'s key order and only appends missing keys', () => {
  writeFileSync(CONFIG, JSON.stringify({ settingsPort: 7878, owners: [A], model: 'haiku', zeta: 1, $schemaVersion: 5 }))
  writeConfig(readConfig())
  const keys = Object.keys(file(CONFIG))
  expect(keys.slice(0, 5)).toEqual(['settingsPort', 'owners', 'model', 'zeta', '$schemaVersion'])
  expect(keys).toContain('effort') // a key discord-bot.ps1 needs, added at the end
})

test('remote emails are normalised before they are stored', () => {
  applyChanges([{ path: 'remote.emails', from: [], to: [' Owner@Example.COM '] }], { ...LOCAL, confirm: ['remote.emails'] })
  expect(file(CONFIG).remoteEmails).toEqual(['owner@example.com'])
})
