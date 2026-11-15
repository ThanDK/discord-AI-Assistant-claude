// Two routes asked on the real app in safe mode on made-up data (tests/web-fixture.ts), as server-routes.test.ts
// asks the others: the rules of the permissions page (ADR-020 C9 and C1) and the "change account" button
// (ADR-019 A2). The rules themselves are tested one layer down (requests.test.ts, account.test.ts); this holds
// that the routes hand them what they need. A request from the internet cannot be made here (this app signs
// in with the local key, which only this PC may use), so the "PC only" refusals are tested in requests.test.ts.
import './setup'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as C from '../../settings-app/lib/contract/app'
import { ROUND_RULE_NAMES } from '../../settings-app/lib/contract/round-rules'
import { testPort } from '../port'
import { startFixture } from '../web-fixture'
import { heavy } from '../pool'

// The app and the script it asks for the bot's state are programs: one of the PC's places is held meanwhile.
heavy()

const PORT = testPort(3)
const app = startFixture(PORT, 'ignore')
let cookie = ''

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json', origin: app.base, 'x-requested-with': 'settings-app' }
  if (cookie) headers.cookie = cookie
  return fetch(app.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
}
type Perms = { presets: Record<string, { mode: string }>; custom: { allow: string[]; ask: string[]; deny: string[] } }
const perms = async () => ((await (await call('GET', C.API.state)).json()) as { permissions: Perms }).permissions
const modes = (p: Perms) => Object.fromEntries(Object.entries(p.presets).map(([k, v]) => [k, v.mode]))
// As the page saves: the whole lists, and what it loaded as `from`.
async function put(custom: Partial<Perms['custom']>, extra: Record<string, unknown> = {}): Promise<Response> {
  const p = await perms()
  return call('PUT', C.API.permissions, { presets: modes(p), custom: { allow: [], ask: [], deny: [], ...custom }, ...extra })
}
type Asked = { error: string; confirm?: { path: string; title: string; text: string }[] }

beforeAll(async () => {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${app.base}/health`)).ok) break } catch { /* not up yet */ }
    await Bun.sleep(100)
  }
  const key = readFileSync(join(app.root, '.local', 'settings.key'), 'utf8').trim()
  const r = await fetch(app.base + C.AUTH.key, { method: 'POST', headers: { 'content-type': 'application/json', origin: app.base, 'x-requested-with': 'settings-app' }, body: JSON.stringify({ key }) })
  expect(r.status).toBe(200)
  cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
}, 30_000)
afterAll(() => app.stop())

describe('PUT /api/permissions (ADR-020 C9, C1)', () => {
  test('the made-up app starts with no rules of its own', async () => {
    expect((await perms()).custom).toEqual({ allow: [], ask: [], deny: [] })
  })

  test('a broad rule on this PC: asked first, the question says it is for every role, then saved; removed with no question', async () => {
    const asked = await put({ allow: ['Bash(npm:*)'] })
    expect(asked.status).toBe(428)
    const q = ((await asked.json()) as Asked).confirm!
    expect(q.map(c => c.path)).toEqual(['permissions'])
    expect(q[0].title).toContain('Bash(npm:*)')
    expect(q[0].text).toContain('ทุก role')
    expect((await perms()).custom.allow).toEqual([])
    expect((await put({ allow: ['Bash(npm:*)'] }, { confirm: ['permissions'] })).status).toBe(200)
    expect((await perms()).custom.allow).toEqual(['Bash(npm:*)'])
    // Saved again as it is: no question.
    expect((await put({ allow: ['Bash(npm:*)'] })).status).toBe(200)
    expect((await put({})).status).toBe(200)
    expect((await perms()).custom.allow).toEqual([])
  })

  test('a plain shell rule is asked about too; moved to "deny" it is not', async () => {
    expect((await put({ ask: ['Bash(npm test:*)'] })).status).toBe(428)
    expect((await put({ ask: ['Bash(npm test:*)'] }, { confirm: ['permissions'] })).status).toBe(200)
    expect((await put({ deny: ['Bash(npm test:*)'] })).status).toBe(200)
    expect((await perms()).custom).toEqual({ allow: [], ask: [], deny: ['Bash(npm test:*)'] })
    expect((await put({})).status).toBe(200)
  })

  test('a page loaded before another owner saved is refused with 409, and the other\'s rule stays', async () => {
    const loaded = await perms()
    const from = { presets: modes(loaded), custom: loaded.custom }
    expect((await put({ deny: ['Read(./first/**)'] }, { from })).status).toBe(200)
    const late = await put({ deny: ['Read(./second/**)'] }, { from })
    expect(late.status).toBe(409)
    expect(((await late.json()) as Asked).error).toContain('โหลดค่าล่าสุด')
    expect((await perms()).custom.deny).toEqual(['Read(./first/**)'])
    // A page older than the check sends no `from`: still saved.
    expect((await put({})).status).toBe(200)
    expect((await perms()).custom.deny).toEqual([])
  })
})

describe('POST /api/progress/rules through the same gate', () => {
  test('its own yes is enough for its narrow shell rules, and the presets the owner set are kept', async () => {
    const p = await perms()
    // Not the default, so a save that put the presets back to their defaults would show.
    const set = { ...modes(p), gh: 'deny' }
    expect((await call('PUT', C.API.permissions, { presets: set, custom: p.custom })).status).toBe(200)
    expect(modes(await perms()).gh).toBe('deny')
    const asked = await call('POST', '/api/progress/rules', {})
    expect(asked.status).toBe(428)
    expect(((await asked.json()) as Asked).confirm!.map(c => c.path)).toEqual(['progress.rules'])
    const done = await call('POST', '/api/progress/rules', { confirm: ['progress.rules'] })
    expect(done.status).toBe(200)
    const after = await perms()
    for (const rule of ROUND_RULE_NAMES) expect(after.custom.allow).toContain(rule)
    expect(modes(after)).toEqual(set)
  })
})

describe('POST /api/claude-account/switch (ADR-019 A2)', () => {
  // Safe mode opens no window. The bot's state is asked for real (discord-bot.ps1 state only reads), so a
  // bot running on this PC makes it a 409: both are right. A 5xx is never right.
  test('from this PC in safe mode: ok with nothing opened, or 409 while a bot runs; and the admin log says which', async () => {
    const r = await call('POST', C.API.claudeAccountSwitch)
    expect([200, 409]).toContain(r.status)
    const body = (await r.json()) as Record<string, unknown>
    const rows = (await (await call('GET', C.API.logs('admin', 5))).json()) as { action: string; detail?: string }[]
    const logged = rows.filter(x => x.action === 'เปลี่ยนบัญชี Claude ของบอต')
    if (r.status === 200) {
      expect(body).toEqual({ ok: true, opened: false })
      expect(logged.length).toBe(1)
      expect(logged[0].detail).toContain('โหมดทดสอบ')
    } else {
      expect(String(body.error)).toContain('ปิดบอตก่อน')
      expect(logged).toEqual([])
    }
  }, 30_000)
})
