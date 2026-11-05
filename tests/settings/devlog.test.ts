// The app's own log (lib/devlog.ts, ROADMAP 1.1): what it must never write (redaction), which
// levels reach the file, the debug window that closes by itself, the per-day size cap, retention,
// the reader behind the devlog tab, and the trace a previous run leaves. Throwaway logs/ only.
import { ROOT, seed } from './setup'
import { afterAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  MAX_DEBUG_HOURS, captureConsole, configureDevlog, decideDebug, devlog, devlogFileOf, devlogStats, openWindow,
  previousRun, pruneDevlog, pruneDevlogPerSettings, readDevlog, redact, releaseConsole, resetDevlog, restPath, scrub,
} from '../../settings-app/lib/devlog'
import { applyChanges, settings } from '../../settings-app/lib/settings/service'
import { frag } from '../../settings-app/public/js/core/html.js'
import { details, devlogView } from '../../settings-app/public/js/pages/devlog-view.js'

const LOGS = join(ROOT, 'logs')
const NOW = Date.parse('2026-11-04T10:00:00Z')
let clock = NOW
const file = () => join(LOGS, devlogFileOf(new Date(clock)))
const text = () => (existsSync(file()) ? readFileSync(file(), 'utf8') : '')
const lines = () => text().split('\n').filter(Boolean).map(l => JSON.parse(l))

beforeEach(() => {
  seed({ config: { $schemaVersion: 5, owners: ['100000000000000001'] }, access: {} })
  mkdirSync(LOGS, { recursive: true })
  clock = NOW
  resetDevlog()
  configureDevlog({ clock: () => clock, debugUntil: 0, maxBytes: 20 * 1024 * 1024, retentionDays: 14 })
})
afterAll(() => releaseConsole())

// Secrets of every shape this app handles, made the way the app (or Discord) makes them.
const alnum = (n: number) => Array.from(randomBytes(n), b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('')
const S = {
  botToken: `${randomBytes(19).toString('base64url')}.${randomBytes(5).toString('base64url').slice(0, 6)}.${randomBytes(28).toString('base64url')}`,
  settingsKey: randomBytes(24).toString('hex'), // lib/auth.ts writeKey
  sessionToken: randomBytes(32).toString('base64url'), // lib/auth.ts createSession
  linkToken: randomBytes(32).toString('base64url'), // lib/auth.ts mintLink
  txId: randomBytes(32).toString('base64url'), // the oauth_tx cookie
  oauthCode: alnum(30), // Discord authorization codes
  oauthState: randomBytes(32).toString('base64url'),
  verifier: randomBytes(32).toString('base64url'),
  clientSecret: alnum(32),
  accessToken: alnum(30),
}
const MESSAGE = 'ข้อความลับของผู้ใช้ meet at the north gate'

describe('redaction: secrets never reach the file', () => {
  test('by field name, in strings, URLs, headers, cookies, errors and nested values', () => {
    const err = new Error(`fetch https://discord.com/api/v10/users/@me failed: Authorization: Bot ${S.botToken}`)
    devlog.info('t.names', {
      token: S.botToken, settingsKey: S.settingsKey, 'x-settings-key': S.settingsKey, sid: S.sessionToken, sessionId: S.sessionToken,
      code: S.oauthCode, state: S.oauthState, codeVerifier: S.verifier, clientSecret: S.clientSecret, oauth_tx: S.txId,
      cookie: `sid=${S.sessionToken}; oauth_tx=${S.txId}`, authorization: `Bearer ${S.accessToken}`, link: S.linkToken,
      content: MESSAGE, messageText: MESSAGE, password: 'hunter2-hunter2',
    })
    devlog.info('t.values', {
      url: `https://pc.tailnet.ts.net/auth/discord/callback?code=${S.oauthCode}&state=${S.oauthState}`,
      loginLink: `please open /auth/link?t=${S.linkToken} soon`,
      opened: `http://127.0.0.1:7878/#k=${S.settingsKey}`,
      header: `Authorization: Bot ${S.botToken}`, bearer: `Bearer ${S.accessToken}`,
      raw: `the key is ${S.settingsKey} and the session ${S.sessionToken} and secret ${S.clientSecret}`,
      setCookie: `sid=${S.sessionToken}; Path=/; HttpOnly`,
      nested: { deeper: [{ headers: { Authorization: `Bot ${S.botToken}`, Cookie: `sid=${S.sessionToken}` } }, `verifier ${S.verifier}`] },
      error: err,
    })
    devlog.error('t.error', { error: new Error(`token ${S.botToken} code=${S.oauthCode} state=${S.oauthState}`) })
    const out = text()
    for (const [name, secret] of Object.entries(S)) {
      expect({ name, found: out.includes(secret) }).toEqual({ name, found: false })
      expect({ name, found: out.includes(secret.slice(4, 20)) }).toEqual({ name, found: false })
    }
    expect(out).not.toContain('north gate')
    expect(out).not.toContain('hunter2')
    expect(out).toContain('[redacted]')
  })

  test('what is useful stays: ids, route patterns, numbers, Thai text, stack frames', () => {
    devlog.info('http.request', { actor: '300861432600330240', door: 'funnel', ms: 12, result: 200, method: 'GET', route: '/api/users/:id', error: 'บันทึกไม่ได้', where: 'at pruneAuditPerSettings (C:\\x\\logs.ts:52:3)' })
    const [l] = lines()
    expect(l).toMatchObject({ level: 'info', event: 'http.request', actor: '300861432600330240', door: 'funnel', ms: 12, result: 200, route: '/api/users/:id', error: 'บันทึกไม่ได้' })
    expect(l.where).toContain('pruneAuditPerSettings')
  })

  test('redact() and scrub() themselves', () => {
    expect(scrub(`Bot ${S.botToken}`)).not.toContain(S.botToken)
    expect(scrub('channel 1269292306285203537 by 421631328803356672')).toBe('channel 1269292306285203537 by 421631328803356672')
    expect(redact({ a: { secret: 1, list: [{ token: 'x' }] } })).toEqual({ a: { secret: '[redacted]', list: [{ token: '[redacted]' }] } })
    expect(redact('x '.repeat(2500)).length).toBeLessThan(2100)
  })

  test('Discord REST paths are logged as patterns, never with ids or queries', () => {
    expect(restPath('/channels/1269292306285203537/messages?after=1269292306285203537&limit=50')).toBe('/channels/:id/messages')
    expect(restPath('/users/@me')).toBe('/users/@me')
    expect(restPath('/guilds/1269292306285203537/members/300861432600330240')).toBe('/guilds/:id/members/:id')
    // An interaction's token can answer for 15 minutes: it is never written.
    expect(restPath('/interactions/1269292306285203537/aW50ZXJhY3Rpb246dG9rZW4/callback')).toBe('/interactions/:id/:token/callback')
    expect(restPath('/webhooks/1269292306285203537/aW50ZXJhY3Rpb246dG9rZW4/messages/@original')).toBe('/webhooks/:id/:token/messages/@original')
  })

  test('console.error and console.warn are captured, redacted, and still printed', () => {
    const printed: unknown[][] = []
    const spy = spyOn(console, 'error').mockImplementation((...a: unknown[]) => { printed.push(a) })
    captureConsole()
    try {
      console.error('oauth callback:', new Error(`bad ${S.botToken}`))
    } finally {
      releaseConsole()
      spy.mockRestore()
    }
    expect(printed.length).toBe(1)
    const l = lines().find(x => x.event === 'console')
    expect(l?.level).toBe('error')
    expect(JSON.stringify(l)).toContain('oauth callback')
    expect(text()).not.toContain(S.botToken)
  })
})

describe('levels', () => {
  test('debug is off by default; info, warn and error are always written', () => {
    devlog.debug('t.debug')
    devlog.info('t.info')
    devlog.warn('t.warn')
    devlog.error('t.error')
    expect(lines().map(l => l.level)).toEqual(['info', 'warn', 'error'])
  })

  test('every line starts with time, level, event, then the common fields', () => {
    devlog.info('t.order', { extra: 1, result: 'ok', ms: 3, door: 'local', actor: 'local' })
    const keys = Object.keys(lines()[0])
    expect(keys.slice(0, 7)).toEqual(['time', 'level', 'event', 'actor', 'door', 'ms', 'result'])
    expect(lines()[0].time).toBe(new Date(NOW).toISOString())
  })

  test('debug lines are written while the debug window is open', () => {
    configureDevlog({ debugUntil: NOW + 60_000 })
    devlog.debug('t.debug')
    expect(lines().map(l => l.event)).toEqual(['t.debug'])
  })
})

describe('debug window expires by itself', () => {
  test('no debug line once the window has passed, even with no timer running', () => {
    configureDevlog({ debugUntil: NOW + 60_000 })
    devlog.debug('t.before')
    clock = NOW + 60_000
    devlog.debug('t.after')
    expect(lines().map(l => l.event)).toEqual(['t.before'])
    expect(devlogStats().debugUntil).toBe(0)
  })

  test('openWindow: from now for the hours asked, never longer than the maximum', () => {
    expect(openWindow(4, NOW)).toEqual({ since: NOW, until: NOW + 4 * 3_600_000 })
    expect(openWindow(1000, NOW).until).toBe(NOW + MAX_DEBUG_HOURS * 3_600_000)
    expect(openWindow(0, NOW).until).toBe(NOW + 3_600_000)
  })

  test('decideDebug: on only with the setting on and a live window; otherwise the setting is turned off', () => {
    const win = openWindow(2, NOW)
    expect(decideDebug(true, win, NOW + 1000)).toEqual({ on: true, until: win.until, turnOff: false })
    expect(decideDebug(true, win, win.until)).toEqual({ on: false, until: 0, turnOff: true })
    expect(decideDebug(true, null, NOW)).toEqual({ on: false, until: 0, turnOff: true }) // hand-edited file: no window
    expect(decideDebug(false, win, NOW)).toEqual({ on: false, until: 0, turnOff: false })
    // A tampered window that claims more than the maximum is cut to it.
    expect(decideDebug(true, { since: NOW, until: NOW + 999 * 3_600_000 }, NOW + 1000).until).toBe(NOW + MAX_DEBUG_HOURS * 3_600_000)
    expect(decideDebug(true, { since: 'x', until: 'y' } as any, NOW).on).toBe(false)
  })
})

describe('the debug setting (schema logs.debug)', () => {
  const on = (opts: { local: boolean; confirm?: string[] }) => applyChanges([{ path: 'logs.debug', to: true }], { checkFrom: false, gate: true, ...opts })
  const status = (f: () => unknown) => { try { f(); return 200 } catch (e) { return (e as { status?: number }).status } }

  test('turning it on: only from this PC, and only once confirmed', () => {
    expect(status(() => on({ local: false, confirm: ['logs.debug'] }))).toBe(403)
    expect(status(() => on({ local: true }))).toBe(428)
    expect(status(() => on({ local: true, confirm: ['logs.debug'] }))).toBe(200)
    expect(settings().logs.debug).toBe(true)
  })

  test('turning it off: from anywhere, no question', () => {
    on({ local: true, confirm: ['logs.debug'] })
    expect(status(() => applyChanges([{ path: 'logs.debug', to: false }], { checkFrom: false, gate: true, local: false }))).toBe(200)
    expect(settings().logs.debug).toBe(false)
  })

  test('retention and size limits are in the schema with their defaults', () => {
    expect(settings().logs).toMatchObject({ debug: false, debugHours: 4, devlogRetentionDays: 14, devlogMaxMb: 20 })
    expect(status(() => applyChanges([{ path: 'logs.debugHours', to: 48 }], { checkFrom: false, gate: true, local: true }))).toBe(400)
    expect(status(() => applyChanges([{ path: 'logs.devlogRetentionDays', to: 3 }], { checkFrom: false, gate: true, local: true }))).toBe(428)
  })
})

describe('size cap per day', () => {
  test('debug and info stop at the cap with one marker; warn and error get a small reserve; drops are counted', () => {
    configureDevlog({ maxBytes: 4096, debugUntil: NOW + 3_600_000 })
    for (let i = 0; i < 60; i++) devlog.info('t.fill', { i, pad: 'p '.repeat(60) })
    // The info lines alone stay inside the cap; the marker itself uses the reserve.
    const infoBytes = text().split('\n').filter(l => l.includes('"t.fill"')).reduce((n, l) => n + Buffer.byteLength(l) + 1, 0)
    expect(infoBytes).toBeLessThanOrEqual(4096)
    expect(lines().filter(l => l.event === 't.fill').length).toBeLessThan(60)
    devlog.error('t.late-error', { i: 1 })
    expect(lines().some(l => l.event === 't.late-error')).toBe(true)
    for (let i = 0; i < 60; i++) devlog.error('t.flood', { i, pad: 'p '.repeat(60) })
    expect(statSync(file()).size).toBeLessThanOrEqual(4096 + 512)
    expect(lines().filter(l => l.event === 'devlog.capped').length).toBe(1)
    expect(devlogStats().dropped).toBeGreaterThan(60)
    devlog.debug('t.debug-after-cap')
    expect(text()).not.toContain('t.debug-after-cap')
  })

  test('a new day starts a new file with its own budget', () => {
    configureDevlog({ maxBytes: 2048 })
    for (let i = 0; i < 40; i++) devlog.info('t.fill', { pad: 'p '.repeat(50) })
    clock = NOW + 24 * 3_600_000
    devlog.info('t.next-day')
    expect(lines().map(l => l.event)).toEqual(['t.next-day'])
  })

  test('one huge line is cut down, not written whole', () => {
    devlog.info('t.huge', { list: Array.from({ length: 500 }, () => 'v '.repeat(500)) })
    expect(statSync(file()).size).toBeLessThan(20_000)
    expect(lines()[0].event).toBe('t.huge')
  })
})

describe('retention', () => {
  const names = ['app-2026-10-01.jsonl', 'app-2026-10-21.jsonl', 'app-2026-11-04.jsonl', 'app-stderr.log', 'app-stderr.1.log', 'admin-2026-10.jsonl', 'audit-2026-10-01.jsonl']
  const put = () => { for (const n of names) writeFileSync(join(LOGS, n), '{}\n') }

  test('deletes only app-<day>.jsonl older than the retention', () => {
    put()
    expect(pruneDevlog(14, new Date(NOW))).toEqual(['app-2026-10-01.jsonl'])
    expect(readdirSync(LOGS).sort()).toEqual(names.filter(n => n !== 'app-2026-10-01.jsonl').sort())
  })

  test('a value that is not a real retention deletes nothing', () => {
    put()
    for (const d of [0, -1, NaN, 1.5 as number]) expect(pruneDevlog(d, new Date(NOW))).toEqual([])
    const read = (days: number, extra: object = {}) => ({ values: { logs: { devlogRetentionDays: days } }, invalid: [], ...extra })
    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(pruneDevlogPerSettings(read(1, { invalid: [{ path: 'logs.devlogRetentionDays' }] }), new Date(NOW)).removed).toEqual([])
      expect(pruneDevlogPerSettings(read(1, { degraded: true }), new Date(NOW)).removed).toEqual([])
    } finally { warn.mockRestore() }
    expect(readdirSync(LOGS).length).toBe(names.length)
    expect(pruneDevlogPerSettings(read(14), new Date(NOW)).removed).toEqual(['app-2026-10-01.jsonl'])
  })
})

describe('reader behind the devlog tab', () => {
  test('newest first, filtered by level and text, limited', () => {
    configureDevlog({ debugUntil: NOW + 3_600_000 })
    devlog.debug('a.debug')
    devlog.info('b.info', { route: '/api/settings' })
    devlog.warn('c.warn')
    devlog.error('d.error', { route: '/api/settings' })
    expect(readDevlog({}).map(r => r.event)).toEqual(['d.error', 'c.warn', 'b.info', 'a.debug'])
    expect(readDevlog({ level: 'warn' }).map(r => r.event)).toEqual(['d.error', 'c.warn'])
    expect(readDevlog({ q: 'API/SETTINGS' }).map(r => r.event)).toEqual(['d.error', 'b.info'])
    expect(readDevlog({ limit: 1 }).map(r => r.event)).toEqual(['d.error'])
  })
})

describe('the devlog tab', () => {
  const evil = '<img src=x onerror=alert(1)>'
  const page = (rows: object[], debug = { on: false, hours: 4 }) => frag(devlogView({ debug, file: { file: 'app-2026-11-04.jsonl', bytes: 1024, maxBytes: 20 * 1024 * 1024 }, rows }))

  test('every value is escaped, in every column', () => {
    const out = page([{ time: new Date(NOW).toISOString(), level: 'warn', event: evil, result: evil, actor: evil, door: evil, ms: 3, route: evil, nested: { x: evil } }])
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  test('the debug state is shown, and the extra fields as key=value', () => {
    expect(page([], { on: true, until: NOW + 3_600_000, hours: 4 } as any)).toContain('โหมด debug เปิดอยู่')
    expect(page([])).toContain('โหมด debug ปิดอยู่')
    expect(details({ time: 't', level: 'info', event: 'e', route: '/api/x', paths: ['a.b'] })).toBe('route=/api/x · paths=["a.b"]')
  })
})

describe('the trace of the previous run', () => {
  const day = () => join(LOGS, devlogFileOf(new Date(NOW)))
  const line = (o: object) => JSON.stringify({ time: new Date(NOW - 60_000).toISOString(), level: 'info', ...o })

  test('no log at all', () => expect(previousRun().last).toBe('none'))

  test('a start with no stop after it = killed outright (taskkill /F, power cut)', () => {
    writeFileSync(day(), [line({ event: 'app.start', pid: 11 }), line({ event: 'http.request' })].join('\n') + '\n')
    expect(previousRun()).toMatchObject({ last: 'no-stop-event', pid: 11 })
  })

  test('a stop records its reason', () => {
    writeFileSync(day(), [line({ event: 'app.start', pid: 11 }), line({ event: 'app.stop', pid: 11, reason: 'shutdown request' })].join('\n') + '\n')
    expect(previousRun()).toMatchObject({ last: 'stopped', reason: 'shutdown request' })
  })

  test('settings-stop killing the process is seen as such', () => {
    writeFileSync(day(), [line({ event: 'app.start', pid: 11 }), line({ event: 'app.killed', source: 'discord-bot.ps1 settings-stop', pids: [11], caller: 'claude.exe (pid 5)' })].join('\n') + '\n')
    expect(previousRun()).toMatchObject({ last: 'killed', pid: 11 })
    expect(previousRun().reason).toContain('claude.exe')
  })

  test('a kill of another app process (a staging copy) after a clean stop does not count', () => {
    writeFileSync(day(), [line({ event: 'app.start', pid: 11 }), line({ event: 'app.stop', pid: 11, reason: 'shutdown request' }), line({ event: 'app.killed', pids: [99] })].join('\n') + '\n')
    expect(previousRun()).toMatchObject({ last: 'stopped', reason: 'shutdown request' })
  })

  test('the stderr the previous run left is read back (tail only, redacted)', () => {
    // Started long before the stderr file was last written: that output is this run's.
    writeFileSync(day(), JSON.stringify({ time: '2020-01-01T00:00:00.000Z', level: 'info', event: 'app.start', pid: 11 }) + '\n')
    writeFileSync(join(LOGS, 'app-stderr.1.log'), Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n') + `\nerror: token ${S.botToken}\n`)
    const p = previousRun()
    expect(p.stderr?.length).toBeLessThanOrEqual(20)
    expect(p.stderr?.at(-1)).toContain('error: token')
    expect(JSON.stringify(p)).not.toContain(S.botToken)
  })

  test('a stderr file older than the previous start belongs to an older run and is left out', () => {
    writeFileSync(day(), JSON.stringify({ time: new Date(Date.now() + 3_600_000).toISOString(), level: 'info', event: 'app.start', pid: 11 }) + '\n')
    writeFileSync(join(LOGS, 'app-stderr.1.log'), 'old crash\n')
    expect(previousRun().stderr).toBeUndefined()
  })
})
