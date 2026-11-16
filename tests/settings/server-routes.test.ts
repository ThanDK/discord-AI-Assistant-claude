// Every /api route of the app (server.ts, routes/, lib/roles/routes.ts), asked on the real app in safe mode on made-up data (tests/web-fixture.ts).
// The list of routes is read from those files themselves, so a route added tomorrow is under these rules without
// anyone adding it here: nothing without a session, no change without this app's header and origin, and no
// body, however broken, that makes the app fall over. Then a few changes are followed through to what is read
// back. Until 2026-11-11 the writes were tested only by the PowerShell suites on staging, run by hand
// (docs/ADR-010). web-contract.test.ts holds the shape of what the routes answer.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import * as C from '../../settings-app/lib/contract/app'
import { ROUND_RULE_NAMES } from '../../settings-app/lib/contract/round-rules'
import { testPort } from '../port'
import { startFixture } from '../web-fixture'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

// Every file that declares routes: server.ts hands the same `api` to each file of routes/ and to the roles
// routes (docs/ADR-011). A new file of routes is found here by its folder, not by a list.
const APP = resolve(import.meta.dir, '..', '..', 'settings-app')
const ROUTE_FILES = ['server.ts', join('lib', 'roles', 'routes.ts'), ...readdirSync(join(APP, 'routes')).filter(f => f.endsWith('.ts')).map(f => join('routes', f))]
const SERVER = ROUTE_FILES.map(f => readFileSync(join(APP, f), 'utf8')).join('\n')
const ROUTES = [...SERVER.matchAll(/^\s*api\('(GET|POST|PUT|PATCH|DELETE)', '([^']+)'/gm)].map(m => ({ method: m[1], path: `/api/${m[2].replace(':id', 'x1')}` }))
const WRITES = ROUTES.filter(r => r.method !== 'GET')
const ROUTE_COUNT = 53
const WRITE_COUNT = 36
const PORT = testPort(0)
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

describe('/progress-record on the director page', () => {
  const botFile = (rel: string) => JSON.parse(readFileSync(join(app.root, 'bot', ...rel.split('/')), 'utf8'))
  const ROOM = '200000000000000001'
  // As the page saves: each change carries the value it showed, read here just before.
  async function save(changes: { path: string; to: unknown }[], confirm: string[] = []): Promise<Response> {
    const values = ((await (await call('GET', C.API.settings)).json()) as { values: Record<string, any> }).values
    const now = (path: string) => path.split('.').reduce((o: any, k) => o?.[k], values)
    return call('PATCH', C.API.settings, { changes: changes.map(c => ({ ...c, from: now(c.path) })), confirm })
  }

  test('the app wrote the round\'s settings into the bot\'s folder when it started, and switched the advisor off there', () => {
    // A new PC: the bot does the round itself (the default 'inherit', the owner's decision 1 of 2026-11-16).
    expect(botFile('.claude/progress-settings.json')).toMatchObject({ v: 1, subagent: null, waitHours: 24, roundsPerDay: 5, report: true, rooms: 0, repos: [] })
    const s = botFile('.claude/settings.json')
    expect(s.env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL).toBe('1')
    expect(s.advisorModel).toBeUndefined()
    // Nor does the bot take the PC user's own output style.
    expect(s.outputStyle).toBe('default')
  })

  test('the list of rooms is a risky change: asked first, then saved, each new room told, and the bot\'s file follows', async () => {
    const asked = await call('PUT', C.API.progressRooms, { channels: [ROOM] })
    expect(asked.status).toBe(428)
    expect(((await asked.json()) as { confirm: { path: string }[] }).confirm[0].path).toBe('director.progress.channels')
    expect(botFile('.claude/progress-settings.json').rooms).toBe(0)
    const saved = await call('PUT', C.API.progressRooms, { channels: [ROOM], confirm: ['director.progress.channels'] })
    expect(saved.status).toBe(200)
    const body = C.ProgressRooms.parse(await saved.json())
    expect(body.told).toEqual([{ id: ROOM, ok: true, error: null }])
    // Safe mode has no Discord to list rooms from: the listed room is still shown, so it can be unticked.
    expect(body.rooms.find(r => r.id === ROOM)).toMatchObject({ listed: true, told: true })
    expect(botFile('.claude/progress-settings.json').rooms).toBe(1)
    // Saved again with nothing changed, for a room the app could not tell before: it is told now, and the
    // rows of that same answer say so. Read before the telling, the row still said "could not be told".
    const kept = join(app.root, '.local', 'progress-rooms.json')
    const before = JSON.parse(readFileSync(kept, 'utf8'))
    expect(before.rooms[ROOM]).toBeGreaterThan(0)
    writeFileSync(kept, JSON.stringify({ ...before, rooms: {}, notice: { [ROOM]: { at: 1, status: 403, error: 'บอตไม่มีสิทธิ์โพสต์ในห้องนี้' } } }))
    expect(((await (await call('GET', C.API.progressRooms)).json()) as C.ProgressRooms).rooms.find(r => r.id === ROOM)).toMatchObject({ told: false, notice: { status: 403 } })
    const again = C.ProgressRooms.parse(await (await call('PUT', C.API.progressRooms, { channels: [ROOM], confirm: ['director.progress.channels'] })).json())
    expect(again.told).toEqual([{ id: ROOM, ok: true, error: null }])
    expect(again.rooms.find(r => r.id === ROOM)).toMatchObject({ told: true, notice: null })
    expect((await call('PUT', C.API.progressRooms, { channels: ['not-an-id'], confirm: ['director.progress.channels'] })).status).toBe(400)
    expect((await call('PUT', C.API.progressRooms, { channels: [], confirm: ['director.progress.channels'] })).status).toBe(200)
    expect(botFile('.claude/progress-settings.json').rooms).toBe(0)
  }, 30_000)

  // ADR-018 case 14: the page told the owner to type these rules on the permissions page.
  test('the rules a round needs are added in one press, asked first, and a second press adds nothing', async () => {
    const asked = await call('POST', '/api/progress/rules', {})
    expect(asked.status).toBe(428)
    expect((await asked.json()).confirm[0].path).toBe('progress.rules')
    const done = await call('POST', '/api/progress/rules', { confirm: ['progress.rules'] })
    expect(done.status).toBe(200)
    expect((await done.json()).added).toEqual([...ROUND_RULE_NAMES])
    const allow: string[] = botFile('.claude/settings.json').permissions.allow
    for (const rule of ROUND_RULE_NAMES) expect(allow).toContain(rule)
    const again = await call('POST', '/api/progress/rules', {})
    expect(again.status).toBe(200)
    expect((await again.json()).added).toEqual([])
  })

  test('the model of a round and the advisor are saved like any setting, and reach the bot\'s files', async () => {
    const patch = save
    expect((await patch([{ path: 'director.progress.model', to: 'haiku' }, { path: 'director.progress.roundsPerDay', to: 2 }])).status).toBe(200)
    expect(botFile('.claude/progress-settings.json')).toMatchObject({ subagent: { type: 'general-purpose', model: 'haiku' }, roundsPerDay: 2 })
    expect((await patch([{ path: 'director.progress.model', to: 'inherit' }])).status).toBe(200)
    expect(botFile('.claude/progress-settings.json').subagent).toBe(null)
    // With the bot on Sonnet 5.5, Fable 5.1 is dearer: a subagent may not be dearer than the bot (ADR-018 case 5), so
    // it cannot be picked, and the refusal says why (ADR-022 S3; it was saved and capped before).
    const dearer = await patch([{ path: 'director.progress.model', to: 'fable' }], ['director.progress.model'])
    expect(dearer.status).toBe(400)
    expect(((await dearer.json()) as { error: string }).error).toContain('แพงกว่าโมเดลของบอต (Sonnet 5.5)')
    expect((await patch([{ path: 'director.progress.model', to: 'sonnet' }])).status).toBe(200)
    expect(botFile('.claude/progress-settings.json').subagent).toMatchObject({ type: 'general-purpose', model: 'sonnet' })
    expect((await patch([{ path: 'director.progress.model', to: 'best' }], ['director.progress.model'])).status).toBe(400)
    // An advisor uses more of the quota on every message: asked first.
    expect((await patch([{ path: 'bot.advisor', to: 'opus' }])).status).toBe(428)
    expect((await patch([{ path: 'bot.advisor', to: 'opus' }], ['bot.advisor'])).status).toBe(200)
    expect(botFile('.claude/settings.json').advisorModel).toBe('opus')
    expect(botFile('.claude/settings.json').env?.CLAUDE_CODE_DISABLE_ADVISOR_TOOL).toBeUndefined()
    expect((await patch([{ path: 'bot.advisor', to: 'fable' }], ['bot.advisor'])).status).toBe(200)
    expect(botFile('.claude/settings.json').advisorModel).toBe('fable')
    // Claude Code's /advisor does not name Haiku (its hint on 2.1.302: [fable|opus|sonnet|off]).
    expect((await patch([{ path: 'bot.advisor', to: 'haiku' }], ['bot.advisor'])).status).toBe(400)
    expect((await patch([{ path: 'bot.advisor', to: 'off' }])).status).toBe(200)
    expect(botFile('.claude/settings.json').advisorModel).toBeUndefined()
    expect(botFile('.claude/settings.json').env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL).toBe('1')
  }, 30_000)

  test('a game repository is listed through the settings, and preparing one that cannot be reached says why', async () => {
    expect(C.GameRepos.parse(await (await call('GET', C.API.gameRepos)).json()).repos).toEqual([])
    const patch = (to: unknown, confirm: string[] = []) => save([{ path: 'director.gameRepos', to }], confirm)
    expect((await patch(['acme/nowhere'])).status).toBe(428)
    expect((await patch(['acme/nowhere'], ['director.gameRepos'])).status).toBe(200)
    expect(botFile('.claude/progress-settings.json').repos).toEqual([{ folder: 'nowhere', commit: null }])
    // The click starts the work and answers at once (a first clone can outlast a request, audit D7); the card
    // asks again until it is done.
    const started = await call('POST', C.API.gameReposSetup, {})
    expect(started.status).toBe(202)
    expect(C.GameRepos.parse(await started.json()).preparing).toBe(true)
    let r = C.GameRepos.parse(await (await call('GET', C.API.gameRepos)).json())
    for (let i = 0; i < 100 && r.preparing; i++) { await Bun.sleep(100); r = C.GameRepos.parse(await (await call('GET', C.API.gameRepos)).json()) }
    expect(r.preparing).toBe(false)
    expect(r.repos).toHaveLength(1)
    expect(r.repos[0]).toMatchObject({ repo: 'acme/nowhere', folder: 'nowhere', state: 'missing' })
    expect((r.repos[0].error ?? '').length).toBeGreaterThan(0)
    expect((await patch([], ['director.gameRepos'])).status).toBe(200)
  }, 60_000)

  test('with no memory clone there is no round to show', async () => {
    expect(C.ProgressState.parse(await (await call('GET', C.API.progressState)).json())).toMatchObject({ state: 'no-memory' })
  })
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
