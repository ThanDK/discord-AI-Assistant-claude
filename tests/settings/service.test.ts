// The settings service on a throwaway copy: reads with defaults, repairs bad values, writes only
// what changed (into the right file and key), field-level conflicts, the risk gate, locks.
import { ACCESS, CONFIG, seed } from './setup'
import { beforeEach, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { assertConfigWritable, readConfig, writeConfig } from '../../settings-app/lib/store'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { applyChanges, readSettings, riskGate, settings, type Applied } from '../../settings-app/lib/settings/service'
import { LEAF } from '../../settings-app/lib/settings/leaves'
import { lifetimes } from '../../settings-app/lib/auth'

const A = '100000000000000001'
const CH = '200000000000000001'
const baseConfig = () => ({
  $schemaVersion: 6, owners: [A], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
  settingsPort: 7878, remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42',
  roomAccess: { [CH]: { allowFrom: [A] } },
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
  expect(s.notify.url).toBe(true)
  expect(s.security.sessionTtlDays).toBe(7)
  expect(s.workspace.active).toBe('coordinator')
  expect(readSettings().explicit).toContain('delivery.textChunkLimit')
  expect(readSettings().explicit).not.toContain('delivery.replyToMode')
})

test('a hand-edited bad value falls back to its default and is reported; the rest still loads', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), model: 'gpt 5!', listen: { defaultMinutes: 0 } }))
  const r = readSettings()
  // The default since ADR-022 S3 (the owner's decision 1 of 2026-11-16): Claude Code's own "default".
  expect(r.values.bot.model).toBe('default')
  expect(r.values.listen.defaultMinutes).toBe(60)
  expect(r.values.notify.url).toBe(true)
  expect(r.invalid.map(i => i.path).sort()).toEqual(['bot.model', 'listen.defaultMinutes'])
})

test('a broken rule across fields clamps the one setting it names and keeps the rest of the section', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), security: { sessionTtlDays: 1, loginLinkMinutes: 10 } })) // the default idle 72 h > a 1-day session
  const r = readSettings()
  expect(r.values.security).toMatchObject({ sessionTtlDays: 1, idleTtlHours: 24, loginLinkMinutes: 10 }) // idle = min(idle, session)
  expect(r.invalid.map(i => i.path)).toEqual(['security.idleTtlHours']) // the notice sits on the field the rule names
})

test('a repair never loosens a tighten-only limit: idle is clamped to the session, nothing else moves (SETTINGS-4)', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), security: { sessionTtlDays: 1, rateLimits: { dmPerIp: 1, keyPerIp: 2 } } }))
  const r = readSettings()
  expect(r.values.security.sessionTtlDays).toBe(1)
  expect(r.values.security.idleTtlHours).toBe(24) // the default 72 h exceeds a 1-day session
  expect(r.values.security.rateLimits).toMatchObject({ dmPerIp: 1, keyPerIp: 2, oauthPerIp: 20 })
  expect(r.invalid.map(i => i.path)).toEqual(['security.idleTtlHours'])
  expect(lifetimes()).toEqual({ sessionMs: 86_400_000, idleMs: 24 * 3_600_000 }) // and at use, in lib/auth.ts
  // A value wrong on its own takes the stricter valid value and leaves its neighbours alone.
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), security: { sessionTtlDays: 1, idleTtlHours: 'x', loginLinkMinutes: 60, rateLimits: { dmPerIp: 0, keyPerIp: 2 } } }))
  const s = readSettings().values.security
  expect([s.sessionTtlDays, s.idleTtlHours, s.loginLinkMinutes, s.rateLimits.dmPerIp, s.rateLimits.keyPerIp]).toEqual([1, 1, 15, 1, 2])
})

test('an invalid stored value can be repaired: saving the default or a reset writes the file (SETTINGS-3)', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), model: 'gpt 5!' }))
  expect(readSettings().values.bot.model).toBe('default') // what the page shows
  expect(applyChanges([{ path: 'bot.model', from: 'default', to: 'default' }], LOCAL).map(a => a.path)).toEqual(['bot.model'])
  expect(file(CONFIG).model).toBe('default')
  expect(readSettings().invalid).toEqual([])
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), model: 'gpt 5!' }))
  expect(applyChanges([{ path: 'bot.model', from: 'default', to: null }], LOCAL).length).toBe(1)
  expect(file(CONFIG).model).toBe('default') // a key discord-bot.ps1 reads: the reset writes the default
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), listen: { defaultMinutes: 0 } }))
  expect(applyChanges([{ path: 'listen.defaultMinutes', from: 60, to: null }], LOCAL).length).toBe(1)
  expect(file(CONFIG).listen).toEqual({}) // any other key: the reset removes it
})

test('a save into a section the file still holds wrongly is refused and lists the stored field', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), model: 'gpt 5!' }))
  const before = readFileSync(CONFIG, 'utf8')
  const e = fails(() => applyChanges([{ path: 'bot.effort', from: 'medium', to: 'high' }], LOCAL))
  expect(e.status).toBe(400)
  expect((e.extra!.issues as { path: string }[]).map(i => i.path)).toEqual(['bot.model'])
  expect(e.message).toContain('ค่าในไฟล์ไม่ถูกต้อง')
  expect(readFileSync(CONFIG, 'utf8')).toBe(before)
  // Fixed in the same save: written, and the next read shows exactly what was saved.
  applyChanges([{ path: 'bot.effort', from: 'medium', to: 'high' }, { path: 'bot.model', from: 'default', to: 'sonnet' }], LOCAL)
  expect([file(CONFIG).model, file(CONFIG).effort]).toEqual(['sonnet', 'high'])
  expect(readSettings().values.bot.effort).toBe('high')
  expect(readSettings().invalid).toEqual([])
  // A bad stored value in another section does not block this one.
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), model: 'gpt 5!' }))
  expect(applyChanges([{ path: 'listen.defaultMinutes', from: 60, to: 5 }], LOCAL).length).toBe(1)
  expect(file(CONFIG).model).toBe('gpt 5!')
})

test('an internal setting the file holds wrongly has no field to fix it in, so it holds up no other save', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), bot: { resumeMaxAgeHours: 9999 } }))
  expect(readSettings().invalid.map(i => i.path)).toEqual(['bot.resumeMaxAgeHours'])
  expect(applyChanges([{ path: 'bot.effort', from: 'medium', to: 'high' }], LOCAL).map(a => a.path)).toEqual(['bot.effort'])
  expect(file(CONFIG).effort).toBe('high')
  // Left as it was, still repaired on every read and still reported.
  expect(file(CONFIG).bot.resumeMaxAgeHours).toBe(9999)
  expect(readSettings().values.bot.resumeMaxAgeHours).toBe(24)
  expect(readSettings().invalid.map(i => i.path)).toEqual(['bot.resumeMaxAgeHours'])
  // Set on purpose through the API, the same value is refused as before; a good one fixes it.
  expect(fails(() => applyChanges([{ path: 'bot.resumeMaxAgeHours', from: 24, to: 9999 }], LOCAL)).status).toBe(400)
  applyChanges([{ path: 'bot.resumeMaxAgeHours', from: 24, to: 12 }], LOCAL)
  expect(readSettings().invalid).toEqual([])
})

test('the debug switch still saves when another setting of its section is wrong in the file', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), logs: { devlogMaxMb: 9999 } }))
  expect(applyChanges([{ path: 'logs.debug', from: false, to: true }], { ...LOCAL, confirm: ['logs.debug'] }).length).toBe(1)
  expect(file(CONFIG).logs).toEqual({ devlogMaxMb: 9999, debug: true })
})

test('a rule across internal settings: a wrong stored pair holds up nothing, a save that breaks it is refused', () => {
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), security: { sessionTtlDays: 1, loginLinkMinutes: 10 } })) // the default idle 72 h > a 1-day session
  expect(applyChanges([{ path: 'security.loginLinkMinutes', from: 10, to: 5 }], LOCAL).length).toBe(1)
  expect(readSettings().invalid.map(i => i.path)).toEqual(['security.idleTtlHours'])
  writeFileSync(CONFIG, JSON.stringify(baseConfig()))
  const e = fails(() => applyChanges([{ path: 'security.sessionTtlDays', from: 7, to: 1 }], LOCAL))
  expect(e.status).toBe(400)
  expect((e.extra!.issues as { path: string }[]).map(i => i.path)).toEqual(['security.idleTtlHours'])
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
  applyChanges([{ path: 'listen.defaultMinutes', from: 60, to: 10 }], LOCAL)
  expect(file(CONFIG).listen).toEqual({ defaultMinutes: 10 })
  applyChanges([{ path: 'listen.defaultMinutes', from: 10, to: null }], LOCAL)
  expect(file(CONFIG).listen).toEqual({}) // removed, so a later default change applies
  expect(settings().listen.defaultMinutes).toBe(60)
  applyChanges([{ path: 'bot.effort', from: 'medium', to: 'low' }], LOCAL)
  applyChanges([{ path: 'bot.effort', from: 'low', to: null }], LOCAL)
  expect(file(CONFIG).effort).toBe('') // a key discord-bot.ps1 reads is written, never removed: '' sends no effort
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
  expect(fails(() => applyChanges([{ path: 'security.sessionTtlDays', from: 7, to: 1 }], LOCAL)).status).toBe(400) // below the default idle time
  expect(fails(() => applyChanges([{ path: 'security.sessionTtlDays', from: 7, to: 30 }], LOCAL)).status).toBe(400) // tighten-only
  expect(fails(() => applyChanges([{ path: 'listen.defaultMinutes', from: 60, to: 481 }], LOCAL)).status).toBe(400)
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

test('risk gate: resuming the last session is confirmed first; going back to fresh is not', () => {
  const e = fails(() => applyChanges([{ path: 'bot.resumePolicy', from: 'fresh', to: 'auto' }], LOCAL))
  expect(e.status).toBe(428)
  expect((e.extra!.confirm as { path: string; text: string }[])[0]).toMatchObject({ path: 'bot.resumePolicy', text: expect.stringMatching(/[฀-๿]/) })
  applyChanges([{ path: 'bot.resumePolicy', from: 'fresh', to: 'auto' }], { ...LOCAL, confirm: ['bot.resumePolicy'] })
  expect(file(CONFIG).bot.resumePolicy).toBe('auto')
  expect(applyChanges([{ path: 'bot.resumePolicy', from: 'auto', to: 'fresh' }], LOCAL).length).toBe(1)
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
  writeFileSync(CONFIG, JSON.stringify({ ...baseConfig(), $schemaVersion: 7 }))
  expect(readSettings().readOnly).toBe(true)
  expect(fails(() => applyChanges([{ path: 'notify.url', from: true, to: false }], LOCAL)).status).toBe(409)
  expect(fails(() => assertConfigWritable({ $schemaVersion: 7 })).status).toBe(409)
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
