// The pages check every answer against lib/contract/ and refuse one that doesn't fit, so a contract that
// drifts from the server is a page that shows an error. This holds it to what the real app sends.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { connect } from 'node:net'
import { join, resolve } from 'node:path'
import type { z } from 'zod'
import * as C from '../../settings-app/lib/contract/app'
import { RolesView } from '../../settings-app/lib/contract/roles'
import { PAGE_OF_GROUP, leavesOf } from '../../settings-app/web/src/app/core/settings/schema'
import { testPort } from '../port'
import { startFixture } from '../web-fixture'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const FEATURES = resolve(import.meta.dir, '..', '..', 'settings-app', 'web', 'src', 'app', 'features')
const PORT = testPort(2)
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
    [C.API.claudeMd('coordinator'), C.ClaudeMd], [C.API.preflight('coordinator'), C.Preflight], [C.API.claudeAccount, C.ClaudeAccount], [C.API.claudeInfo, C.ClaudeInfo], ['/api/roles', RolesView],
  ]
  // Some of these wait for discord-bot.ps1, which took over 12 seconds on GitHub's machine (2026-11-10).
  // The limit here is longer than the app's own script limit (60 s), so a slow PC shows the app's answer,
  // a 504 that names the command included, and not a test that ran out of time.
  for (const [path, schema] of cases) test(path, () => fits(path, schema), 90_000)
})

// Each test starts from what the app holds when it runs and puts back what it saved. They used to take the value
// one before them had saved (60, then 61): run alone or in another order, two of them failed.
describe('what the pages get back from a change', () => {
  const minutes = async () => (C.SettingsValues.parse(await (await call('GET', C.API.settings)).json()).values as { listen: { defaultMinutes: number } }).listen.defaultMinutes
  const change = (from: number, to: number) => ({ changes: [{ path: 'listen.defaultMinutes', from, to }], confirm: [] })
  test('saving a setting', async () => {
    const now = await minutes()
    try {
      await fits(C.API.settings, C.SettingsValues, 'PATCH', change(now, now + 1))
    } finally {
      const held = await minutes()
      if (held !== now) expect((await call('PATCH', C.API.settings, change(held, now))).status).toBe(200)
    }
  }, 30_000)
  test('a refused value says which field', async () => {
    const r = await call('PATCH', C.API.settings, change(await minutes(), -5))
    expect(r.status).toBe(400)
    expect(C.Issues.safeParse(await r.json()).success).toBe(true)
  }, 30_000)
  test('saving over someone else names the field', async () => {
    // What the page read, then someone else's save of the same field before the page saves.
    const read = await minutes()
    expect((await call('PATCH', C.API.settings, change(read, read + 1))).status).toBe(200)
    try {
      const r = await call('PATCH', C.API.settings, change(read, read + 2))
      expect(r.status).toBe(409)
      expect(C.Conflicts.safeParse(await r.json()).success).toBe(true)
    } finally {
      const held = await minutes()
      if (held !== read) expect((await call('PATCH', C.API.settings, change(held, read))).status).toBe(200)
    }
  }, 30_000)
  test('the permissions page', async () => {
    type Perms = { presets: Record<string, { mode: string }>; custom: Record<'allow' | 'ask' | 'deny', string[]> }
    const before = ((await (await call('GET', C.API.state)).json()) as { permissions: Perms }).permissions
    try {
      await fits(C.API.permissions, C.PermissionsSaved, 'PUT', { presets: { git: 'ask', gh: 'ask', web: 'ask', edit: 'ask' }, custom: { allow: [], ask: [], deny: [] } })
    } finally {
      const back = await call('PUT', C.API.permissions, { presets: Object.fromEntries(Object.entries(before.presets).map(([k, p]) => [k, p.mode])), custom: before.custom })
      expect(back.status).toBe(200)
    }
  }, 30_000)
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
    expect((await door('GET', '/app/favicon.svg')).status).toBe(200)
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

// Funnel moves about 110 to 360 KB/s and each request costs about 0.25 s (docs/ADR-006), so what a browser
// downloads and what it may keep decide how long the owner waits. The size limit is what the fix reached
// plus a little: over it, find what grew instead of moving it.
describe('what the pages cost to load', () => {
  const DIST = resolve(FEATURES, '..', '..', '..', 'dist', 'browser')
  const as = (path: string, encoding: string, base = app.base, extra: Record<string, string> = {}) =>
    fetch(base + path, { headers: { 'accept-encoding': encoding, ...extra }, decompress: false } as RequestInit)
  const first = async () => [...(await (await fetch(`${app.base}/app/`)).text()).matchAll(/(?:src|href)="([^"#]+\.(?:js|css))"/g)].map(m => m[1])
  const built = () => [...new Bun.Glob('**/*').scanSync(DIST)].map(f => f.replace(/\\/g, '/'))
  const chunk = () => built().find(f => /^chunk-.*\.js$/.test(f))!
  const mainFile = () => built().find(f => /^main-.*\.js$/.test(f))!
  const YEAR = 'public, max-age=31536000, immutable'

  test('everything the login page needs stays under 200 KB compressed', async () => {
    const files = await first()
    expect(files.length).toBeGreaterThan(1)
    let total = 0
    for (const f of files) total += (await (await as(`/app/${f}`, 'gzip')).arrayBuffer()).byteLength
    expect(total).toBeLessThan(200 * 1024)
  })
  // Asked of the server itself. A new kind of built file is expected to be named by its content; if it is not,
  // this fails until someone decides which rule it gets (docs/ADR-006).
  test('every built file gets the rule its name earns', async () => {
    const files = built()
    expect(files.length).toBeGreaterThan(5)
    for (const f of files) {
      const expected = f === 'index.html' ? 'no-store' : /^main-[A-Za-z0-9_-]{8}\.js$|^favicon\.svg$/.test(f) ? 'no-cache' : YEAR
      expect([f, (await as(`/app/${f}`, 'gzip')).headers.get('cache-control')]).toEqual([f, expected])
    }
  })
  // The app's own typeface (docs/ADR-007). It is not in the 200 KB above on purpose: a page never waits
  // for it (font-display: swap), and a browser fetches it once. This holds what it may cost that once.
  test('the typeface comes from the build, as a font, kept a year, and stays small', async () => {
    const fonts = built().filter(f => /^media\/noto-sans-thai-(thai|latin)-wght-normal-[A-Za-z0-9_-]{8}\.woff2$/.test(f))
    expect(fonts.length).toBe(2)
    let total = 0
    for (const f of fonts) {
      const r = await as(`/app/${f}`, 'gzip')
      expect([f, r.status, r.headers.get('content-type'), r.headers.get('cache-control'), r.headers.get('content-encoding')]).toEqual([f, 200, 'font/woff2', YEAR, null])
      total += (await r.arrayBuffer()).byteLength
    }
    expect(total).toBeLessThan(64 * 1024)
    const css = built().find(f => /^styles-.*\.css$/.test(f))!
    expect(await (await fetch(`${app.base}/app/${css}`)).text()).toContain('font-display:swap')
  })
  test('the icons come from the build, with a hash in their name', async () => {
    const icons = built().find(f => /^media\/icons-[A-Za-z0-9_-]{8}\.svg$/.test(f))
    expect(icons).toBeDefined()
    expect(readdirSync(resolve(DIST, '..', '..', 'public'))).not.toContain('icons.svg')
    const r = await as(`/app/${icons}`, 'gzip')
    expect(r.headers.get('content-type')).toBe('image/svg+xml')
    expect(r.headers.get('cache-control')).toBe(YEAR)
  })
  test('a file named by its content is compressed and kept for a year, under the same rules as any other', async () => {
    const f = chunk()
    const r = await as(`/app/${f}`, 'gzip')
    expect(r.status).toBe(200)
    expect(r.headers.get('content-encoding')).toBe('gzip')
    expect(r.headers.get('cache-control')).toBe(YEAR)
    expect(r.headers.get('vary')).toContain('Accept-Encoding')
    expect(r.headers.get('content-type')).toContain('javascript')
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'")
    const body = new Uint8Array(await r.arrayBuffer())
    expect(Buffer.from(Bun.gunzipSync(body)).equals(readFileSync(join(DIST, f)))).toBe(true)
  })
  test('main is kept but checked each time, because its name does not follow its content', async () => {
    const f = mainFile()
    const r = await as(`/app/${f}`, 'gzip')
    expect(r.headers.get('cache-control')).toBe('no-cache')
    const tag = r.headers.get('etag')!
    expect(tag).toMatch(/^(W\/)?"[0-9a-f]{32}"$/)
    const strong = tag.replace(/^W\//, '')
    for (const asked of [strong, `W/${strong}`, `"other", ${strong}`]) {
      const again = await as(`/app/${f}`, 'gzip', app.base, { 'if-none-match': asked })
      expect([asked, again.status, (await again.arrayBuffer()).byteLength]).toEqual([asked, 304, 0])
      expect(again.headers.get('cache-control')).toBe('no-cache')
      expect(again.headers.get('etag')).toBe(tag)
      expect(again.headers.get('vary')).toContain('Accept-Encoding')
      expect(again.headers.get('content-security-policy')).toContain("script-src 'self'")
    }
    expect((await as(`/app/${f}`, 'gzip', app.base, { 'if-none-match': '"other"' })).status).toBe(200)
  })
  test('a browser that does not ask for compression gets the plain file', async () => {
    const f = chunk()
    const r = await as(`/app/${f}`, 'identity')
    expect(r.headers.get('content-encoding')).toBeNull()
    expect(Buffer.from(await r.arrayBuffer()).equals(readFileSync(join(DIST, f)))).toBe(true)
  })
  test('the page itself is never kept, so a deploy shows at once and a login link\'s token is not stored', async () => {
    for (const path of ['/app/', '/app/overview', '/app/index.html', '/app/link?t=abc']) {
      expect([path, (await as(path, 'gzip')).headers.get('cache-control')]).toEqual([path, 'no-store'])
    }
    const link = await fetch(`${app.base}/auth/link?t=abc`, { redirect: 'manual' })
    expect([link.status, link.headers.get('cache-control')]).toEqual([302, 'no-store'])
  })
  test('anything that is not a page file is never kept', async () => {
    for (const path of ['/health', '/nope', '/app/main-AAAAAAAA.js', '/app/chunk-AAAAAAAA.js']) {
      expect([path, (await as(path, 'gzip')).headers.get('cache-control')]).toEqual([path, 'no-store'])
    }
  })
  test('an answer with data is neither compressed nor kept', async () => {
    const r = await as(C.API.state, 'gzip', app.base, { cookie })
    expect(r.status).toBe(200)
    expect(r.headers.get('content-encoding')).toBeNull()
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
  test('the schema, the same for everyone, is compressed and kept but checked', async () => {
    const r = await as(C.API.schema, 'gzip', app.base, { cookie })
    expect(r.status).toBe(200)
    expect(r.headers.get('content-encoding')).toBe('gzip')
    expect(r.headers.get('cache-control')).toBe('private, no-cache')
    const again = await as(C.API.schema, 'gzip', app.base, { cookie, 'if-none-match': r.headers.get('etag')! })
    expect(again.status).toBe(304)
    expect((await again.arrayBuffer()).byteLength).toBe(0)
    expect((await as(C.API.schema, 'gzip')).status).toBe(401)
  })
  test('the public door works the same way, and a wrong host is still refused', async () => {
    const f = chunk()
    const open = `http://127.0.0.1:${PORT + 1}`
    const r = await as(`/app/${f}`, 'gzip', open, { host: DOOR })
    expect(r.status).toBe(200)
    expect(r.headers.get('content-encoding')).toBe('gzip')
    expect(r.headers.get('cache-control')).toBe(YEAR)
    const bad = await as(`/app/${f}`, 'gzip', open, { host: 'evil.example' })
    expect(bad.status).toBe(421)
    expect(bad.headers.get('cache-control')).toBe('no-store')
  })
  // A Host that does not parse as a URL once crashed the cache rule into a 500 with log lines anyone could add.
  test('a Host that cannot be parsed is refused like any wrong host', async () => {
    for (const host of ['[', '%', 'a%b']) {
      const head = await new Promise<string>((done, fail) => {
        const s = connect(PORT, '127.0.0.1', () => s.write(`GET /app/ HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`))
        let got = ''
        s.on('data', d => { got += d.toString('latin1') })
        s.on('end', () => done(got.split('\r\n\r\n')[0]))
        s.on('error', fail)
      })
      expect([host, head.split('\r\n')[0]]).toEqual([host, 'HTTP/1.1 421 Misdirected Request'])
      expect(head.toLowerCase()).toContain('cache-control: no-store')
    }
  })
  test('Zod brings none of its other languages', () => {
    const js = built().filter(f => f.endsWith('.js')).map(f => readFileSync(join(DIST, f), 'utf8')).join('')
    expect(js).not.toMatch(/Ungültige Eingabe|Entrada inválida/)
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
