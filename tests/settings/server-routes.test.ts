// Every /api route of the app (server.ts, routes/, lib/roles/routes.ts), asked on the real app in safe mode on made-up data (tests/web-fixture.ts).
// The list of routes is read from those files themselves, so a route added tomorrow is under these rules without
// anyone adding it here: nothing without a session, no change without this app's header and origin, and no
// body, however broken, that makes the app fall over. Then a few changes are followed through to what is read
// back. Until 2026-11-11 the writes were tested only by the PowerShell suites on staging, run by hand
// (docs/ADR-010). web-contract.test.ts holds the shape of what the routes answer.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import * as C from '../../settings-app/lib/contract/app'
import { startFixture } from '../web-fixture'

// Every file that declares routes: server.ts hands the same `api` to each file of routes/ and to the roles
// routes (docs/ADR-011). A new file of routes is found here by its folder, not by a list.
const APP = resolve(import.meta.dir, '..', '..', 'settings-app')
const ROUTE_FILES = ['server.ts', join('lib', 'roles', 'routes.ts'), ...readdirSync(join(APP, 'routes')).filter(f => f.endsWith('.ts')).map(f => join('routes', f))]
const SERVER = ROUTE_FILES.map(f => readFileSync(join(APP, f), 'utf8')).join('\n')
const ROUTES = [...SERVER.matchAll(/^\s*api\('(GET|POST|PUT|PATCH|DELETE)', '([^']+)'/gm)].map(m => ({ method: m[1], path: `/api/${m[2].replace(':id', 'x1')}` }))
const WRITES = ROUTES.filter(r => r.method !== 'GET')
const ROUTE_COUNT = 53
const WRITE_COUNT = 36
const PORT = 8900 + (process.pid % 900)
const app = startFixture(PORT, 'ignore')
const OWNER = '100000000000000001'
const NEW = '100000000000000009'
let cookie = ''

type Opts = { cookie?: string | null; header?: boolean; origin?: string; raw?: string }
async function call(method: string, path: string, body?: unknown, o: Opts = {}): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json', origin: o.origin ?? app.base }
  if (o.header !== false) headers['x-requested-with'] = 'settings-app'
  const c = o.cookie === undefined ? cookie : o.cookie
  if (c) headers.cookie = c
  return fetch(app.base + path, { method, headers, body: o.raw ?? (body === undefined ? undefined : JSON.stringify(body)) })
}
const keyNow = () => readFileSync(join(app.root, '.local', 'settings.key'), 'utf8').trim()
async function signIn(): Promise<string> {
  const r = await call('POST', C.AUTH.key, { key: keyNow() }, { cookie: null })
  expect(r.status).toBe(200)
  return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
}
const state = async () => (await (await call('GET', C.API.state)).json()) as C.AppState

beforeAll(async () => {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${app.base}/health`)).ok) break } catch { /* not up yet */ }
    await Bun.sleep(100)
  }
  cookie = await signIn()
}, 30_000)
afterAll(() => app.stop())

describe('every route', () => {
  test('the app still declares its routes the way this file reads them', () => {
    expect(ROUTE_FILES.length).toBeGreaterThanOrEqual(6)
    // Counted on 2026-11-11, with the roles routes: a number that falls means routes this file no longer sees.
    expect(ROUTES.length).toBeGreaterThanOrEqual(ROUTE_COUNT)
    expect(WRITES.length).toBeGreaterThanOrEqual(WRITE_COUNT)
    expect(new Set(ROUTES.map(r => `${r.method} ${r.path}`)).size).toBe(ROUTES.length)
  })

  test('answers nothing without a session, known route or not', async () => {
    for (const r of [...ROUTES, { method: 'GET', path: '/api/no-such-route' }, { method: 'POST', path: '/api/no-such-route' }]) {
      for (const c of [null, 'sid=not-a-real-session', 'sid=']) {
        const res = await call(r.method, r.path, r.method === 'GET' || r.method === 'DELETE' ? undefined : {}, { cookie: c })
        expect(`${r.method} ${r.path} ${res.status}`).toBe(`${r.method} ${r.path} 401`)
      }
    }
  }, 60_000)

  test('a change needs this app\'s header and comes from this app\'s own address', async () => {
    for (const r of WRITES) {
      const body = r.method === 'DELETE' ? undefined : {}
      const noHeader = await call(r.method, r.path, body, { header: false })
      expect(`${r.method} ${r.path} ${noHeader.status}`).toBe(`${r.method} ${r.path} 403`)
      for (const origin of ['https://evil.example', `${app.base}.evil.example`, 'null']) {
        const other = await call(r.method, r.path, body, { origin })
        expect(`${r.method} ${r.path} from ${origin} ${other.status}`).toBe(`${r.method} ${r.path} from ${origin} 403`)
      }
    }
    // None of those reached a handler: the people are as the fixture made them.
    expect((await state()).users.map(u => u.id).sort()).toEqual([OWNER, '100000000000000002', '100000000000000003'])
  }, 60_000)

  // What a broken page, a curious person or another program might send. The app may refuse it any way it
  // likes; it may not fall over (a 5xx), and it must still be answering afterwards.
  test('a body that is not what the route expects is refused, never a crash', async () => {
    const junk = ['{', '[]', '"text"', 'null', '{}', '{"__proto__":{"owner":true}}', JSON.stringify({ role: 'x'.repeat(5000), enabled: 'yes', changes: 'none', presets: 7 })]
    const bad: string[] = []
    for (const r of WRITES) {
      for (const raw of r.method === 'DELETE' ? [undefined] : junk) {
        const res = await call(r.method, r.path, undefined, { raw })
        if (res.status >= 500 && res.status !== 502) bad.push(`${r.method} ${r.path} ${raw?.slice(0, 30)} -> ${res.status} ${(await res.text()).slice(0, 80)}`)
        // A route that signs this browser out, or changes the key, is working as meant: sign in again.
        if ((await call('GET', C.API.me)).status === 401) cookie = await signIn()
      }
    }
    expect(bad).toEqual([])
    expect((await fetch(`${app.base}/health`)).ok).toBe(true)
  }, 180_000)
})

describe('a change is what is read back', () => {
  test('a person is added, changed and removed', async () => {
    expect((await call('PUT', C.API.user(NEW), { role: 'dev' })).status).toBe(200)
    expect((await state()).users.find(u => u.id === NEW)).toMatchObject({ role: 'dev', owner: false })
    expect((await call('PUT', C.API.user(NEW), { role: 'viewer' })).status).toBe(200)
    expect((await state()).users.find(u => u.id === NEW)?.role).toBe('viewer')
    expect((await call('PUT', C.API.user(NEW), { role: 'admin-of-everything' })).status).toBe(400)
    expect((await call('PUT', C.API.user('not-an-id'), { role: 'dev' })).status).toBe(400)
    const gone = await call('DELETE', C.API.user(NEW))
    expect(gone.status).toBe(200)
    expect(await gone.json()).toMatchObject({ ok: true, signedOut: false })
    expect((await state()).users.some(u => u.id === NEW)).toBe(false)
  }, 60_000)

  test('the last owner cannot be made anything else', async () => {
    const before = (await state()).owners
    if (before.length === 1) {
      expect((await call('PUT', C.API.user(before[0]), { role: 'dev' })).status).toBe(400)
      expect((await state()).owners).toEqual(before)
    }
  }, 30_000)

  // The people page hands out roles too. One that unlocks the guard asks first, as on the Roles page.
  test('a role that unlocks the guard is not given on the people page without a yes', async () => {
    const viewer = ((await (await call('GET', '/api/roles')).json()) as { roles: Record<string, Record<string, unknown>> }).roles.viewer
    expect((await call('PUT', '/api/roles/viewer', { role: { ...viewer, groups: ['web.private'] }, confirm: ['roles.defs.viewer'] })).status).toBe(200)
    try {
      const asked = await call('PUT', C.API.user(NEW), { role: 'viewer' })
      expect(asked.status).toBe(428)
      expect(((await asked.json()) as { confirm: { path: string }[] }).confirm[0].path).toBe(`roles.people.${NEW}`)
      expect((await state()).users.some(u => u.id === NEW)).toBe(false)
      expect((await call('PUT', C.API.user(NEW), { role: 'viewer', confirm: [`roles.people.${NEW}`] })).status).toBe(200)
      expect((await state()).users.find(u => u.id === NEW)?.role).toBe('viewer')
    } finally {
      await call('DELETE', C.API.user(NEW))
      expect((await call('PUT', '/api/roles/viewer', { role: viewer })).status).toBe(200)
    }
  }, 60_000)

  // The same on the other route that hands out a role. Not checked here or anywhere in these suites:
  // that a request from the internet is refused a role as strong as Admin. This app signs in with the
  // local key, which only this PC may use, so no test request can come "from the internet" with a
  // session (tried 2026-11-11: 401). That rule is checked one layer down, in people.test.ts.
  test('approving a request for a role that unlocks the guard asks first too, and a "no" uses nothing up', async () => {
    const viewer = ((await (await call('GET', '/api/roles')).json()) as { roles: Record<string, Record<string, unknown>> }).roles.viewer
    const asking = ((await state()) as unknown as { pending: { code: string; senderId: string }[] }).pending[0]
    expect(asking).toBeDefined()
    const approve = `/api/pairing/${asking.code}/approve`
    expect((await call('PUT', '/api/roles/viewer', { role: { ...viewer, groups: ['web.private'] }, confirm: ['roles.defs.viewer'] })).status).toBe(200)
    try {
      const asked = await call('POST', approve, { role: 'viewer' })
      expect(asked.status).toBe(428)
      expect(((await asked.json()) as { confirm: { path: string }[] }).confirm[0].path).toBe(`roles.people.${asking.senderId}`)
      expect((await state()).users.some(u => u.id === asking.senderId)).toBe(false)
      expect((await call('POST', approve, { role: 'viewer', confirm: [`roles.people.${asking.senderId}`] })).status).toBe(200)
      expect((await state()).users.find(u => u.id === asking.senderId)?.role).toBe('viewer')
    } finally {
      await call('DELETE', C.API.user(asking.senderId))
      expect((await call('PUT', '/api/roles/viewer', { role: viewer })).status).toBe(200)
    }
  }, 60_000)

  test('each change is in the admin log with who made it, newest first', async () => {
    await call('PUT', C.API.user(NEW), { role: 'dev' })
    await call('DELETE', C.API.user(NEW))
    const rows = (await (await call('GET', C.API.logs('admin', 5))).json()) as { actor: string; action: string; detail?: string }[]
    expect(rows[0].detail).toContain(NEW)
    expect(rows[1].detail).toContain(NEW)
    expect(rows[0].actor).toBe('local')
  }, 30_000)

  test('a test instance refuses to start the bot, and says why', async () => {
    const r = await call('POST', C.API.bot('start'))
    expect(r.status).toBe(409)
    expect(((await r.json()) as { error: string }).error.length).toBeGreaterThan(5)
    expect((await call('POST', '/api/bot/explode')).status).toBe(400)
  }, 30_000)
})

describe('signing in and out', () => {
  test('a wrong key is refused, and enough wrong keys lock the door for a while', async () => {
    // The limit is 20 tries in ten minutes for one address (security.rateLimits.keyPerIp), right ones included.
    const tries: number[] = []
    for (let i = 0; i < 25 && tries.at(-1) !== 429; i++) tries.push((await call('POST', C.AUTH.key, { key: 'f'.repeat(48) }, { cookie: null })).status)
    expect(tries[0]).toBe(401)
    expect(tries.at(-1)).toBe(429)
    expect(tries.length).toBeLessThanOrEqual(21)
    expect(tries.slice(0, -1).every(s => s === 401)).toBe(true)
    // The lock is on trying, for everyone from this address: the right key waits too. The session in hand still works.
    expect((await call('POST', C.AUTH.key, { key: keyNow() }, { cookie: null })).status).toBe(429)
    expect((await call('GET', C.API.me)).status).toBe(200)
  }, 30_000)

  test('signing out ends that session, and only that one', async () => {
    // The door is locked for new key tries (the test above), so the session in hand is the one used.
    const before = (await state()).sessions
    expect(before.some(s => s.current)).toBe(true)
    const r = await call('POST', C.AUTH.logout)
    expect(r.status).toBe(200)
    expect(r.headers.getSetCookie().join(';')).toContain('Max-Age=0')
    expect((await call('GET', C.API.me)).status).toBe(401)
  }, 30_000)
})
