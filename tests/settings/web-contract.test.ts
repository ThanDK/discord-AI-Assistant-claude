// The pages check every answer against lib/contract/ and refuse one that doesn't fit, so a contract that
// drifts from the server is a page that shows an error. This holds it to what the real app sends.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { z } from 'zod'
import * as C from '../../settings-app/lib/contract/app'
import { RolesView } from '../../settings-app/lib/contract/roles'
import { PAGE_OF_GROUP, leavesOf } from '../../settings-app/web/src/app/core/settings/schema'
import { startFixture } from '../web-fixture'

const FEATURES = resolve(import.meta.dir, '..', '..', 'settings-app', 'web', 'src', 'app', 'features')
const PORT = 7000 + (process.pid % 900)
const DOOR = 'door.example.ts.net'
const app = startFixture(PORT, 'ignore', { oauthBaseUrl: `https://${DOOR}` })
let cookie = ''

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(app.base + path, {
    method,
    headers: { 'x-requested-with': 'settings-app', 'content-type': 'application/json', origin: app.base, cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

beforeAll(async () => {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${app.base}/health`)).ok) break
    } catch { /* not up yet */ }
    await Bun.sleep(100)
  }
  const r = await call('POST', C.AUTH.key, { key: app.key })
  expect(r.status).toBe(200)
  cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
}, 30_000)
afterAll(() => app.stop())

const fits = async (path: string, schema: z.ZodType, method = 'GET', body?: unknown) => {
  const r = await call(method, path, body)
  expect(`${path} ${r.status}`).toBe(`${path} 200`)
  const parsed = schema.safeParse(await r.json())
  expect(parsed.success ? [] : parsed.error.issues).toEqual([])
}

describe('what the pages read', () => {
  const cases: [string, z.ZodType][] = [
    [C.API.me, C.Me], [C.API.state, C.AppState], [C.API.status, C.StatusAnswer], [C.API.schema, C.SchemaInfo], [C.API.settings, C.SettingsValues],
    [C.AUTH.methods, C.AuthMethods], [C.API.logs('admin', 6), C.AdminRows], [C.API.logs('audit', 6), C.AuditRows], [C.API.devlog(50, 'debug'), C.Devlog],
    [C.API.usage(14), C.Usage], [C.API.funnel, C.Funnel], [C.API.workspaces, C.Workspaces], [C.API.botctl, C.Botctl], [C.API.memory, C.Memory],
    [C.API.claudeMd('coordinator'), C.ClaudeMd], [C.API.preflight('coordinator'), C.Preflight], [C.API.claudeAccount, C.ClaudeAccount], ['/api/roles', RolesView],
  ]
  for (const [path, schema] of cases) test(path, () => fits(path, schema), 30_000)
})

describe('what the pages get back from a change', () => {
  test('saving a setting', () => fits(C.API.settings, C.SettingsValues, 'PATCH', { changes: [{ path: 'listen.defaultMinutes', from: 60, to: 61 }], confirm: [] }), 30_000)
  test('a refused value says which field', async () => {
    const r = await call('PATCH', C.API.settings, { changes: [{ path: 'listen.defaultMinutes', from: 61, to: -5 }], confirm: [] })
    expect(r.status).toBe(400)
    expect(C.Issues.safeParse(await r.json()).success).toBe(true)
  }, 30_000)
  test('saving over someone else names the field', async () => {
    const r = await call('PATCH', C.API.settings, { changes: [{ path: 'listen.defaultMinutes', from: 60, to: 62 }], confirm: [] })
    expect(r.status).toBe(409)
    expect(C.Conflicts.safeParse(await r.json()).success).toBe(true)
  }, 30_000)
  test('the permissions page', () => fits(C.API.permissions, C.PermissionsSaved, 'PUT', { presets: { git: 'ask', gh: 'ask', web: 'ask', edit: 'ask' }, custom: { allow: [], ask: [], deny: [] } }), 30_000)
})

// What a phone reaches through Tailscale Funnel: the pages, and from there only "Login with Discord".
describe('through the public door', () => {
  const door = (method: string, path: string, body?: unknown) => fetch(`http://127.0.0.1:${PORT + 1}${path}`, {
    method,
    headers: { host: DOOR, origin: `https://${DOOR}`, 'x-requested-with': 'settings-app', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  test('the pages load, with the same rules', async () => {
    const r = await door('GET', '/app/')
    expect(r.status).toBe(200)
    expect(await r.text()).toContain('app-root')
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'")
    expect((await door('GET', '/app/icons.svg')).status).toBe(200)
  })
  test('a link inside the pages loads the page, so a reload works', async () => {
    expect(await (await door('GET', '/app/people')).text()).toContain('app-root')
  })
  test('the login page offers no DM link here', async () => {
    expect(C.AuthMethods.parse(await (await door('GET', C.AUTH.methods)).json()).dm).toBe(false)
  })
  test('the key and the DM link do not work from here', async () => {
    expect((await door('POST', C.AUTH.key, { key: app.key })).status).toBe(403)
    expect((await door('POST', C.AUTH.dm, { who: 'x' })).status).toBe(403)
  })
  test('a Discord login that cannot start comes back to the new login page, and says so', async () => {
    const r = await fetch(`http://127.0.0.1:${PORT + 1}${C.AUTH.discordStart}`, { headers: { host: DOOR }, redirect: 'manual' })
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('/app/login?login=failed')
  })
  test('nothing is read without a session', async () => {
    expect((await door('GET', C.API.state)).status).toBe(401)
  })
})

describe('every old address leads to the new pages', () => {
  const to = async (path: string) => (await fetch(app.base + path, { redirect: 'manual' })).headers.get('location')
  test('the root', async () => {
    expect(await to('/')).toBe('/app/')
    expect(await to('/index.html')).toBe('/app/')
  })
  test('a login link keeps its token, and opening it spends nothing', async () => {
    const r = await fetch(`${app.base}/auth/link?t=abc`, { redirect: 'manual' })
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('/app/link?t=abc')
    expect(r.headers.getSetCookie()).toEqual([])
  })
  test('the old pages are gone', async () => {
    for (const path of ['/old', '/app.js', '/app.css', '/favicon.svg', '/js/main.js']) expect([path, (await fetch(app.base + path)).status]).toEqual([path, 404])
  })
  test('the icon of the tab moved with the pages', async () => {
    const r = await fetch(`${app.base}/app/favicon.svg`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toContain('image/svg+xml')
  })
})

describe('every setting has a place', () => {
  test('a group with a field names its page, and that page shows it', async () => {
    const info = C.SchemaInfo.parse(await (await call('GET', C.API.schema)).json())
    const visible = leavesOf(info).filter(l => !l.meta.internal)
    const groups = new Set(visible.map(l => l.group))
    expect(groups.size).toBeGreaterThan(3)
    for (const g of groups) {
      const page = PAGE_OF_GROUP[g]
      expect(`${g}: ${page}`).not.toBe(`${g}: undefined`)
      const folder = join(FEATURES, { workers: 'director', logs: 'log-pages' }[page] ?? page)
      const code = [...new Bun.Glob('**/*.{ts,html}').scanSync(folder)].map(f => readFileSync(join(folder, f), 'utf8')).join('\n')
      const shown = code.includes(`group="${g}"`) || visible.filter(l => l.group === g).every(l => code.includes(`path="${l.path}"`))
      expect(`${g}: ${shown}`).toBe(`${g}: true`)
    }
  }, 30_000)
})

describe('the app serves the pages under its own rules', () => {
  test('nothing inline for the CSP to block', async () => {
    const r = await call('GET', '/app/')
    expect(r.status).toBe(200)
    const csp = r.headers.get('content-security-policy') ?? ''
    expect(csp).toContain("script-src 'self'")
    const page = await r.text()
    expect(page).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i)
    expect(page).not.toMatch(/\son[a-z]+=/i)
  })
})
