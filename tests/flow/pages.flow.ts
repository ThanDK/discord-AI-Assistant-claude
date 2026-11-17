// What a person does on the pages, done in a real browser, and what the app holds afterwards. The look
// check (tests/look) says a page is not broken to look at; this says its buttons do what they say. Each test
// signs in on a fresh browser and reads the result back from the app itself, not from the page.
// The words on the buttons come from the pages' own word lists, so a renamed button does not need a change here.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { spawn, type ChildProcessByStdio } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { join, resolve } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { DIRECTOR, PROGRESS } from '../../settings-app/web/src/app/core/i18n/director'
import { LOGS } from '../../settings-app/web/src/app/core/i18n/log-pages'
import { OVERVIEW } from '../../settings-app/web/src/app/core/i18n/overview'
import { PEOPLE } from '../../settings-app/web/src/app/core/i18n/people'
import { PERMISSIONS } from '../../settings-app/web/src/app/core/i18n/permissions'
import { GROUP_TEXT, ROLES } from '../../settings-app/web/src/app/core/i18n/roles'
import { ROOMS } from '../../settings-app/web/src/app/core/i18n/rooms'
import { FIELD_TEXT, SHELL } from '../../settings-app/web/src/app/core/i18n/text'
import { TH } from '../../settings-app/web/src/app/core/i18n/th'
import { USAGE } from '../../settings-app/web/src/app/core/i18n/usage'
import { WORKSPACES } from '../../settings-app/web/src/app/core/i18n/workspaces'
import { CLAUDE_MODELS, KEPT_ADVISORS } from '../claude-models-fixture'

const NEW_PERSON = '100000000000000009'

// Each group of tests (a test.describe) has a made-up app of its own, made from tests/web-fixture.ts's files
// before its first test and ended after its last (tests/flow/app.ts). A group starts from the same data whatever
// ran before it, so a test passes alone, again, or in another order. One app used to serve the whole run: a test
// that took the one waiting pairing request, the one gone room or the one risky choice could not pass a second
// time, and each group passed only because no group before it had touched what it used.
// A room kept for one person, which the made-up Discord does not have: the rooms page lists it as gone.
const APP_CONFIG = { roomAccess: { '300000000000000001': { allowFrom: ['100000000000000002'], guild: '900000000000000001' } } }
const READY = 'flow app ready'
let key = ''
const answering = async (base: string): Promise<boolean> => {
  try { await fetch(`${base}/health`); return true } catch { return false }
}
function freshApp(): void {
  // stderr is passed through to the run's own output (stdio 'inherit' below), so the handle has none.
  let app: ChildProcessByStdio<Writable, Readable, null> | null = null
  test.beforeAll(async () => {
    const base = test.info().project.use.baseURL!
    // An app still on the port (another run's, or one that did not end) would be asked in place of this group's.
    if (await answering(base)) throw new Error(`something already answers on ${base}: end it, then run the check again`)
    key = randomBytes(24).toString('hex')
    session = null
    const started = spawn('bun', [join(__dirname, 'app.ts')], {
      cwd: resolve(__dirname, '..', '..'),
      env: { ...process.env, PREVIEW_PORT: new URL(base).port, PREVIEW_KEY: key, PREVIEW_CONFIG: JSON.stringify(APP_CONFIG), FLOW_READY: READY },
      stdio: ['pipe', 'pipe', 'inherit'],
    })
    app = started
    await new Promise<void>((done, fail) => {
      // The app's own lines are read and dropped after this one: a pipe nobody reads would stall it when full.
      let out = ''
      let ready = false
      started.stdout.on('data', (d: Buffer) => {
        if (ready) return
        out += d.toString()
        if (out.includes(READY)) { ready = true; done() }
      })
      started.once('exit', code => fail(new Error(`the made-up app ended before it answered (code ${code})`)))
      started.once('error', fail)
    })
  })
  test.afterAll(async () => {
    const started = app
    app = null
    if (!started) return
    if (started.exitCode === null && started.signalCode === null) {
      const gone = new Promise(done => started.once('exit', done))
      started.stdin.end() // tests/flow/app.ts ends the app, and removes its folder, when its input closes
      await gone
    }
    // The next group's app takes the same port.
    const base = test.info().project.use.baseURL!
    for (let tries = 0; tries < 50 && (await answering(base)); tries++) await new Promise(done => setTimeout(done, 100))
  })
}

// One sign-in with the key serves a group's app: the app takes 20 tries of the key from one address in ten
// minutes, and a sign-in per test used them up at the 21st test. `own` is for a test that ends its session.
let session: Awaited<ReturnType<BrowserContext['cookies']>> | null = null
async function signIn(page: Page, to = 'overview', own = false): Promise<void> {
  const shared = session !== null && !own
  if (shared) await page.context().addCookies(session!)
  await page.goto(shared ? '/app/' : `/app/#k=${key}`)
  await expect(page.locator('.nav-item').first()).toBeAttached()
  if (!own) session ??= await page.context().cookies()
  if (to !== 'overview') await page.locator(`.nav-item[href$="/${to}"]`).dispatchEvent('click')
  await expect(page).toHaveURL(new RegExp(`/app/${to}$`))
  await page.waitForLoadState('networkidle')
}
const api = async <T>(page: Page, path: string): Promise<T> => (await page.request.get(path)).json() as Promise<T>
// What a test that holds /api/status back answers it with when it lets it go: the app's own remote and slash parts,
// with the bot as the test needs it. The real answer waits for the bot's script, as it must (docs/ADR-006), and on a
// slow PC that wait is longer than an expect's own: a test that let the real one through timed out there (measured
// with a script slowed by 6 s). page.request is not routed, so this reads the app as it is.
async function heldStatus(page: Page, bot: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const s = await api<{ remote: unknown; slash: unknown }>(page, '/api/state')
  return { bot, remote: s.remote, slash: s.slash, ...more }
}
type Settings = { values: Record<string, unknown> }
// One setting's node of GET /api/schema, as the page reads it: the choices and their words come from there, made by
// the app from Claude Code's answer, so a test names no choice of its own.
type SchemaNode = { title: string; enum: string[]; 'x-options': Record<string, { label: string; help?: string; means?: string }>; 'x-allowedBy'?: { rows: Record<string, { allowed: string[]; reason: string }> } }
async function schemaNode(page: Page, path: string): Promise<SchemaNode> {
  let node = (await api<{ jsonSchema: { properties: Record<string, unknown> } }>(page, '/api/schema')).jsonSchema as unknown as { properties: Record<string, unknown> }
  for (const k of path.split('.')) node = node.properties[k] as typeof node
  return node as unknown as SchemaNode
}
type State = { users: { id: string; role: string }[]; permissions: { presets: Record<string, { mode: string }> }; notifyFor?: Record<string, Record<string, boolean>>; sessions: unknown[] }
// Every setting as [path, value], and as "path = value" to say exactly which ones a save changed.
const leaves = (v: unknown, at = ''): [string, unknown][] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => leaves(x, at ? `${at}.${k}` : k)) : [[at, v]])
const flat = (v: unknown): string[] => leaves(v).map(([at, x]) => `${at} = ${JSON.stringify(x)}`)
const changed = (a: Settings, b: Settings) => { const before = new Set(flat(a.values)); return flat(b.values).filter(x => !before.has(x)) }
const saveBar = (page: Page) => page.locator('app-save-bar .savebar')
const popup = (page: Page) => page.locator('mat-dialog-container')
// A change made through the app's own routes, to set a test up or tidy after it: not the thing under test.
const send = (page: Page, method: 'PUT' | 'DELETE', path: string, data?: unknown) =>
  page.request.fetch(path, { method, data, headers: { 'x-requested-with': 'settings-app', origin: new URL(page.url()).origin } })
const patch = (page: Page, changes: { path: string; from: unknown; to: unknown }[], confirm: string[] = []) =>
  page.request.fetch('/api/settings', { method: 'PATCH', data: { changes, confirm }, headers: { 'x-requested-with': 'settings-app', origin: new URL(page.url()).origin } })
// Puts every setting a test saved back to what it was, so the next test of the group starts where this one did.
async function putBack(page: Page, before: Settings): Promise<void> {
  const was = new Map(leaves(before.values))
  const changes = leaves((await api<Settings>(page, '/api/settings')).values)
    .filter(([path, now]) => was.has(path) && JSON.stringify(now) !== JSON.stringify(was.get(path)))
    .map(([path, now]) => ({ path, from: now, to: was.get(path) }))
  if (changes.length) expect((await patch(page, changes, changes.map(c => c.path))).status()).toBe(200)
}
// While `work` runs, the Viewer role unlocks one part of the guard, so giving it to someone adds rights.
// The app's own question about that is titled with these words (lib/roles/service.ts gateRoleGain).
const GAIN_QUESTION = 'ให้ role'
async function whileViewerUnlocks(page: Page, work: () => Promise<void>): Promise<void> {
  const viewer = (await api<{ roles: Record<string, Record<string, unknown>> }>(page, '/api/roles')).roles['viewer']
  expect((await send(page, 'PUT', '/api/roles/viewer', { role: { ...viewer, groups: ['web.private'] }, confirm: ['roles.defs.viewer'] })).status()).toBe(200)
  try { await work() } finally { expect((await send(page, 'PUT', '/api/roles/viewer', { role: viewer })).status()).toBe(200) }
}

// Picks, in the n-th dropdown of the page, a choice other than the one it shows. `risky` picks one the app marks as needing a yes.
async function pickAnother(page: Page, n: number, risky = false): Promise<string> {
  const select = page.locator('main mat-select').nth(n)
  const shown = (await select.innerText()).trim()
  await select.click()
  const option = risky ? page.locator('mat-option').filter({ has: page.locator('.badge.warn') }).first() : page.locator('mat-option:not(.mdc-list-item--selected)').filter({ hasNot: page.locator('.badge.warn') }).first()
  await option.click()
  await expect(select).not.toHaveText(shown)
  return shown
}

test.describe('a setting', () => {
  freshApp()

  test('changed and saved is the one thing that changed, and is still there after a reload', async ({ page }) => {
    await signIn(page, 'bot')
    const before = await api<Settings>(page, '/api/settings')
    try {
      await pickAnother(page, 1)
      await expect(saveBar(page)).toContainText(FIELD_TEXT.saveCount(1))
      await saveBar(page).getByRole('button', { name: FIELD_TEXT.save, exact: true }).click()
      await expect(saveBar(page)).toHaveCount(0)
      const after = await api<Settings>(page, '/api/settings')
      expect(changed(before, after).length).toBe(1)

      const shown = (await page.locator('main mat-select').nth(1).innerText()).trim()
      await page.reload()
      await expect(page.locator('main mat-select').nth(1)).toHaveText(shown)
      expect(changed(after, await api<Settings>(page, '/api/settings'))).toEqual([])
    } finally {
      await putBack(page, before)
    }
  })

  test('changed and cancelled leaves the app and the page as they were', async ({ page }) => {
    await signIn(page, 'bot')
    const before = await api<Settings>(page, '/api/settings')
    const shown = await pickAnother(page, 1)
    await saveBar(page).getByRole('button', { name: FIELD_TEXT.discardAll }).click()
    await expect(saveBar(page)).toHaveCount(0)
    await expect(page.locator('main mat-select').nth(1)).toHaveText(shown)
    expect(changed(before, await api<Settings>(page, '/api/settings'))).toEqual([])
  })

  test('a risky choice is not saved until the person says yes', async ({ page }) => {
    await signIn(page, 'bot')
    const before = await api<Settings>(page, '/api/settings')
    try {
      await pickAnother(page, 2, true)
      await saveBar(page).getByRole('button', { name: FIELD_TEXT.save, exact: true }).click()
      await expect(popup(page)).toBeVisible()
      // "Cancel": nothing is saved, and the change is still waiting on the page.
      await popup(page).getByRole('button', { name: TH.confirm.cancel }).click()
      await expect(popup(page)).toHaveCount(0)
      await expect(saveBar(page)).toBeVisible()
      expect(changed(before, await api<Settings>(page, '/api/settings'))).toEqual([])
      // "Yes": now it is.
      await saveBar(page).getByRole('button', { name: FIELD_TEXT.save, exact: true }).click()
      await popup(page).getByRole('button', { name: TH.confirm.ok }).click()
      await expect(saveBar(page)).toHaveCount(0)
      expect(changed(before, await api<Settings>(page, '/api/settings')).length).toBe(1)
    } finally {
      await putBack(page, before)
    }
  })

  test('leaving the page with a change waiting does not lose it or save it', async ({ page }) => {
    await signIn(page, 'bot')
    const before = await api<Settings>(page, '/api/settings')
    await pickAnother(page, 1)
    await page.locator('.nav-item[href$="/people"]').dispatchEvent('click')
    await expect(page).toHaveURL(/\/app\/people$/)
    await expect(saveBar(page)).toContainText(FIELD_TEXT.saveCount(1)) // the bar follows to every page
    expect(changed(before, await api<Settings>(page, '/api/settings'))).toEqual([])
    await saveBar(page).getByRole('button', { name: FIELD_TEXT.discardAll }).click()
    await expect(saveBar(page)).toHaveCount(0)
  })
})

test.describe('people', () => {
  freshApp()

  test('a person is added, shown, and removed after a yes', async ({ page }) => {
    await signIn(page, 'people')
    await page.getByRole('button', { name: PEOPLE.add, exact: true }).click()
    await expect(popup(page)).toBeVisible()
    await popup(page).locator('input.plain-input').first().fill(NEW_PERSON)
    await popup(page).locator('mat-button-toggle').filter({ hasText: PEOPLE.roles['viewer'] }).click()
    await popup(page).getByRole('button', { name: PEOPLE.save, exact: true }).click()
    await expect(popup(page)).toHaveCount(0)
    await expect(page.locator('main .row').filter({ hasText: NEW_PERSON })).toBeVisible()
    expect((await api<State>(page, '/api/state')).users.find(u => u.id === NEW_PERSON)?.role).toBe('viewer')

    await page.locator('main .row').filter({ hasText: NEW_PERSON }).locator('.icon-action.danger').click()
    // Asked first: a "no" keeps the person.
    await popup(page).getByRole('button', { name: SHELL.cancel }).click()
    expect((await api<State>(page, '/api/state')).users.some(u => u.id === NEW_PERSON)).toBe(true)
    await page.locator('main .row').filter({ hasText: NEW_PERSON }).locator('.icon-action.danger').click()
    await popup(page).getByRole('button', { name: PEOPLE.removeOk, exact: true }).click()
    await expect(page.locator('main .row').filter({ hasText: NEW_PERSON })).toHaveCount(0)
    expect((await api<State>(page, '/api/state')).users.some(u => u.id === NEW_PERSON)).toBe(false)
  })

  test('a role that unlocks the guard is given only after the app\'s own question gets a yes', async ({ page }) => {
    await signIn(page, 'people')
    const there = async () => (await api<State>(page, '/api/state')).users.find(u => u.id === NEW_PERSON)?.role
    await whileViewerUnlocks(page, async () => {
      try {
        await page.getByRole('button', { name: PEOPLE.add, exact: true }).click()
        await popup(page).locator('input.plain-input').first().fill(NEW_PERSON)
        await popup(page).locator('mat-button-toggle').filter({ hasText: PEOPLE.roles['viewer'] }).click()
        await popup(page).getByRole('button', { name: PEOPLE.save, exact: true }).click()
        // The question comes up over the pop-up. "No": nobody is added, and what was typed is still there.
        const question = popup(page).filter({ hasText: GAIN_QUESTION })
        await question.getByRole('button', { name: TH.confirm.cancel }).click()
        await expect(question).toHaveCount(0)
        await expect(popup(page)).toHaveCount(1)
        expect(await there()).toBeUndefined()
        await popup(page).getByRole('button', { name: PEOPLE.save, exact: true }).click()
        await question.getByRole('button', { name: TH.confirm.ok }).click()
        await expect(popup(page)).toHaveCount(0)
        expect(await there()).toBe('viewer')
      } finally {
        await send(page, 'DELETE', `/api/users/${NEW_PERSON}`)
      }
    })
  })

  test('an id that is not a Discord id is refused in the pop-up, and nobody is added', async ({ page }) => {
    await signIn(page, 'people')
    const before = (await api<State>(page, '/api/state')).users.length
    await page.getByRole('button', { name: PEOPLE.add, exact: true }).click()
    await popup(page).locator('input.plain-input').first().fill('not-an-id')
    await popup(page).getByRole('button', { name: PEOPLE.save, exact: true }).click()
    await expect(popup(page)).toBeVisible() // it stays open: nothing was saved
    expect((await api<State>(page, '/api/state')).users.length).toBe(before)
  })

  // ADR-020 C2: a list of commands of a person's own wins over the role, so the page shows it and goes back to the role.
  test('a list of commands of a person\'s own is shown, and goes back to the role\'s only after a yes', async ({ page }) => {
    await signIn(page, 'people')
    expect((await send(page, 'PUT', `/api/users/${NEW_PERSON}`, { role: 'viewer', dm: false, commands: ['chat'], topics: [] })).status()).toBe(200)
    const own = async () => (await api<{ users: { id: string; commands?: string[] | null; topics: string[] }[] }>(page, '/api/state')).users.find(u => u.id === NEW_PERSON)
    try {
      await page.reload()
      const row = page.locator('main .row').filter({ hasText: NEW_PERSON })
      // No topics: the list of the person's own is the only thing under the row, so it alone opens it.
      await row.locator('summary').filter({ hasText: PEOPLE.ownCommands }).click()
      await row.getByRole('button', { name: PEOPLE.useRole, exact: true }).click()
      // "No": the list stays.
      await popup(page).getByRole('button', { name: SHELL.cancel }).click()
      await expect(popup(page)).toHaveCount(0)
      expect((await own())?.commands).toEqual(['chat'])
      await row.getByRole('button', { name: PEOPLE.useRole, exact: true }).click()
      await popup(page).getByRole('button', { name: PEOPLE.useRole, exact: true }).click()
      await expect(row.locator('summary').filter({ hasText: PEOPLE.ownCommands })).toHaveCount(0)
      expect(await own()).toMatchObject({ commands: null, topics: [] })
    } finally {
      await send(page, 'DELETE', `/api/users/${NEW_PERSON}`)
    }
  })
})

test.describe('permissions', () => {
  freshApp()

  test('a preset changed and saved is what the app holds', async ({ page }) => {
    await signIn(page, 'permissions')
    type Perms = { presets: Record<string, { mode: string }>; custom: unknown }
    const before = (await api<{ permissions: Perms }>(page, '/api/state')).permissions
    try {
      const group = page.locator('main mat-button-toggle-group').first()
      await group.locator('mat-button-toggle:not(.mat-button-toggle-checked) button').first().click()
      const bar = page.locator('.savebar.sticky')
      await expect(bar).toContainText(PERMISSIONS.unsaved)
      await bar.getByRole('button', { name: PERMISSIONS.save }).click()
      // A wider permission asks first; a narrower one does not.
      const ask = popup(page).getByRole('button', { name: TH.confirm.ok })
      await Promise.race([expect(bar).toHaveCount(0), ask.waitFor()])
      if (await ask.isVisible()) await ask.click()
      await expect(bar).toHaveCount(0)
      const after = (await api<State>(page, '/api/state')).permissions.presets
      expect(Object.keys(after).filter(k => after[k].mode !== before.presets[k].mode).length).toBe(1)
    } finally {
      // Back to the presets it found. Going back may widen one, so the app's own question about that gets a yes.
      const body = { presets: Object.fromEntries(Object.entries(before.presets).map(([k, p]) => [k, p.mode])), custom: before.custom }
      let back = await send(page, 'PUT', '/api/permissions', body)
      if (back.status() === 428) back = await send(page, 'PUT', '/api/permissions', { ...body, confirm: ((await back.json()) as { confirm: { path: string }[] }).confirm.map(c => c.path) })
      expect(back.status()).toBe(200)
    }
  })

  test('a rule that allows any command asks first, and a "no" saves nothing', async ({ page }) => {
    await signIn(page, 'permissions')
    const before = JSON.stringify((await api<State>(page, '/api/state')).permissions)
    const allow = page.locator('main .grid.cols-3 > div').first()
    await allow.locator('input.plain-input').fill('Bash(*)')
    await allow.getByRole('button', { name: PERMISSIONS.add }).click()
    const bar = page.locator('.savebar.sticky')
    await bar.getByRole('button', { name: PERMISSIONS.save }).click()
    await expect(popup(page)).toBeVisible()
    await popup(page).getByRole('button', { name: TH.confirm.cancel }).click()
    await expect(popup(page)).toHaveCount(0)
    await expect(bar).toBeVisible() // still waiting on the page
    expect(JSON.stringify((await api<State>(page, '/api/state')).permissions)).toBe(before)
  })

  // ADR-020 C1: before, the second save wiped out the first one without a word.
  test('another owner saved first: the save is refused, nothing of theirs is lost, and the latest is one press away', async ({ page }) => {
    await signIn(page, 'permissions')
    type Perms = { presets: Record<string, { mode: string }>; custom: Record<'allow' | 'ask' | 'deny', string[]> }
    const before = (await api<{ permissions: Perms }>(page, '/api/state')).permissions
    const presets = Object.fromEntries(Object.entries(before.presets).map(([k, p]) => [k, p.mode]))
    // Rules of "deny" and of a tool that is not a shell: no question on either side.
    const mine = 'Read(./flow-mine/**)', theirs = 'Read(./flow-theirs/**)'
    const deny = page.locator('main .grid.cols-3 > div').nth(2)
    await deny.locator('input.plain-input').fill(mine)
    await deny.getByRole('button', { name: PERMISSIONS.add }).click()
    try {
      expect((await send(page, 'PUT', '/api/permissions', { presets, custom: { ...before.custom, deny: [...before.custom.deny, theirs] } })).status()).toBe(200)
      const bar = page.locator('.savebar.sticky')
      await bar.getByRole('button', { name: PERMISSIONS.save }).click()
      const latest = bar.getByRole('button', { name: PERMISSIONS.reload })
      await expect(latest).toBeVisible()
      let held = (await api<{ permissions: Perms }>(page, '/api/state')).permissions.custom.deny
      expect(held).toContain(theirs)
      expect(held).not.toContain(mine)
      await latest.click()
      await expect(bar).toHaveCount(0)
      await expect(page.locator('main .grid.cols-3 > div').nth(2)).toContainText(theirs)
      held = (await api<{ permissions: Perms }>(page, '/api/state')).permissions.custom.deny
      expect(held).not.toContain(mine)
    } finally {
      expect((await send(page, 'PUT', '/api/permissions', { presets, custom: before.custom })).status()).toBe(200)
    }
  })

  test('cancel puts the page back to what is saved', async ({ page }) => {
    await signIn(page, 'permissions')
    const before = JSON.stringify((await api<State>(page, '/api/state')).permissions.presets)
    await page.locator('main mat-button-toggle-group').first().locator('mat-button-toggle:not(.mat-button-toggle-checked) button').first().click()
    await page.locator('.savebar.sticky').getByRole('button', { name: PERMISSIONS.discard }).click()
    await expect(page.locator('.savebar.sticky')).toHaveCount(0)
    expect(JSON.stringify((await api<State>(page, '/api/state')).permissions.presets)).toBe(before)
  })
})

test.describe('workspaces', () => {
  freshApp()

  test('a workspace is made, listed, and taken off the list after a yes', async ({ page }) => {
    await signIn(page, 'workspaces')
    await page.locator('main details summary').first().click()
    const form = page.locator('main details')
    await form.locator('input.plain-input').nth(0).fill('flow-made')
    await form.locator('input.plain-input').nth(1).fill('Flow Made')
    await form.getByRole('button', { name: WORKSPACES.create, exact: true }).click()
    const row = page.locator('main .row').filter({ hasText: 'Flow Made' })
    await expect(row).toBeVisible()
    expect(JSON.stringify(await api(page, '/api/workspaces'))).toContain('flow-made')

    await row.locator('.icon-action').click()
    await page.locator('.mat-mdc-menu-item').filter({ hasText: WORKSPACES.remove }).click()
    await popup(page).getByRole('button', { name: WORKSPACES.remove, exact: true }).click()
    await expect(row).toHaveCount(0)
    expect(JSON.stringify(await api(page, '/api/workspaces'))).not.toContain('flow-made')
  })
})

test.describe('the frame', () => {
  freshApp()

  test('the colour switch changes the page and is remembered on this browser', async ({ page }) => {
    await signIn(page)
    const html = page.locator('html')
    await page.getByRole('button', { name: SHELL.theme }).click()
    const picked = await html.getAttribute('data-theme')
    expect(['light', 'dark']).toContain(picked)
    await page.reload()
    await expect(html).toHaveAttribute('data-theme', picked!)
    await page.getByRole('button', { name: SHELL.theme }).click()
    await expect(html).not.toHaveAttribute('data-theme', picked!)
  })

  test('signing out ends the session: the pages and the app both ask to sign in again', async ({ page }) => {
    await signIn(page, 'overview', true)
    expect((await page.request.get('/api/me')).status()).toBe(200)
    await page.getByRole('button', { name: SHELL.logout }).click()
    await expect(page.locator('.login-card')).toBeVisible()
    expect((await page.request.get('/api/me')).status()).toBe(401)
    // And "back" does not bring the pages back.
    await page.goto('/app/people')
    await expect(page.locator('.login-card')).toBeVisible()
  })

  test('on a phone the menu opens, takes you to a page, and closes with Escape', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await signIn(page)
    const menu = page.locator('.sidebar')
    await expect(menu).toBeHidden()
    await page.locator('.menu-button').click()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await page.locator('.menu-button').click()
    await menu.locator('.nav-item[href$="/usage"]').click()
    await expect(page).toHaveURL(/\/app\/usage$/)
    await expect(menu).toBeHidden()
  })

  test('a number on the overview is a link to its page', async ({ page }) => {
    await signIn(page)
    const tile = page.locator('main a.tile').first()
    const target = await tile.getAttribute('href')
    await tile.click()
    await expect(page).toHaveURL(new RegExp(`${target}$`))
  })

  // A freshly started app has had no answer from the bot's script yet: its state says checking and nothing of
  // running (server.ts botStateNow), and the status the frame asks for at once waits for the script. Here the test
  // holds that status back until it lets it go, so what the pages show in between is read without a race. The
  // overview is given nothing else to say (no request waiting, no room, DM only for owners, the Claude account
  // fine), so only the bot stands between it and "all good".
  test('while the app is still checking the bot, the frame says so and offers no start, stop or restart', async ({ page }) => {
    // Signed in first, with every answer as the app gives it: the network is never idle while the status is held.
    await signIn(page)
    let held = true
    let release!: () => void
    const released = new Promise<void>(done => { release = done })
    await page.route('**/api/state', async route => {
      if (!held) return route.continue()
      const answer = await route.fetch()
      const s = await answer.json()
      await route.fulfill({ response: answer, json: { ...s, status: { checking: true }, pending: [], channels: [], users: s.users.filter((u: { owner?: boolean }) => u.owner) } })
    })
    const status = await heldStatus(page, { running: false, serverUp: false })
    await page.route('**/api/status', async route => {
      await released
      await route.fulfill({ json: status })
    })
    // The preview would ask this PC's own Claude Code; a fine account stands in, as in the look check.
    await page.route('**/api/claude-account**', route => (route.request().method() !== 'GET' ? route.continue() : route.fulfill({ json: {
      installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', subscription: true, checkedAt: Date.now(), folder: 'shared',
    } })))
    const account = page.waitForResponse(r => r.url().includes('/api/claude-account'))
    await page.goto('/app/')

    // The pill first: a button that is not there yet is also "not there" on a frame that has not drawn.
    const pill = page.locator('.pill.status')
    await expect(pill).toHaveText(SHELL.checking)
    // Neither start nor stop is known to be the right one: none is offered, in the frame or on the overview.
    for (const word of [SHELL.start, SHELL.stop, SHELL.restart, SHELL.restartNow]) await expect(page.getByRole('button', { name: word, exact: true })).toHaveCount(0)
    // The account check has answered and the page has drawn it: "all good" would show now if it did not wait for the bot.
    await (await account).finished()
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const checks = page.locator('app-overview-page .checks').first()
    await expect(checks.getByText(SHELL.loading, { exact: true })).toBeVisible()
    await expect(page.getByText(OVERVIEW.allGood)).toHaveCount(0)

    // The script answers: the preview's bot is off, and the frame says so and offers to start it.
    held = false
    release()
    await expect(pill).toHaveText(SHELL.offline)
    await expect(page.locator('.bot-controls').getByRole('button', { name: SHELL.start, exact: true })).toBeVisible()
  })

  // A page that opened while the app was still checking got no restart owed from the state (nothing is known of
  // the bot then). The status that follows says it (routes/app.ts), and the frame must take it from there: the
  // button that says a saved setting waits for a restart shows without a reload of the page.
  test('a restart the bot owes, said by the status that ends the checking, shows on the frame at once', async ({ page }) => {
    await signIn(page)
    let release!: () => void
    const released = new Promise<void>(done => { release = done })
    await page.route('**/api/state', async route => {
      const answer = await route.fetch()
      await route.fulfill({ response: answer, json: { ...(await answer.json()), status: { checking: true }, needsRestart: false } })
    })
    const status = await heldStatus(page, { running: true, serverUp: true }, { needsRestart: true })
    await page.route('**/api/status', async route => {
      await released
      await route.fulfill({ json: status })
    })
    await page.goto('/app/')
    await expect(page.locator('.pill.status')).toHaveText(SHELL.checking)
    release()
    await expect(page.locator('.bot-controls').getByRole('button', { name: SHELL.restartNow, exact: true })).toBeVisible()
  })
})

// A group of its own, so it has an app of its own: the switch it flips is not put back.
test.describe('a person\'s notices', () => {
  freshApp()

  test('a per-person notice switch is saved the moment it is flipped', async ({ page }) => {
    await signIn(page, 'access')
    const before = JSON.stringify((await api<State>(page, '/api/state')).notifyFor ?? {})
    await page.locator('.notify-table mat-slide-toggle button').first().click()
    await expect.poll(async () => JSON.stringify((await api<State>(page, '/api/state')).notifyFor ?? {})).not.toBe(before)
  })
})

test.describe('a pairing request', () => {
  freshApp()

  const ASKING = '100000000000000004'
  type Pending = { pending: { code: string; senderId: string }[] } & State

  test('approved only after a yes: the person then has a role, and the request is gone', async ({ page }) => {
    await signIn(page, 'people')
    expect((await api<Pending>(page, '/api/state')).pending.map(p => p.senderId)).toEqual([ASKING])
    await page.getByRole('button', { name: PEOPLE.approve, exact: true }).click()
    await popup(page).getByRole('button', { name: TH.confirm.cancel, exact: true }).click()
    await expect(popup(page)).toHaveCount(0)
    const untouched = await api<Pending>(page, '/api/state')
    expect(untouched.pending.length).toBe(1)
    expect(untouched.users.some(u => u.id === ASKING)).toBe(false)

    // While the role it gives unlocks the guard, the app's own question follows the page's. Its "no"
    // leaves the request waiting too.
    await whileViewerUnlocks(page, async () => {
      await page.getByRole('button', { name: PEOPLE.approve, exact: true }).click()
      await popup(page).getByRole('button', { name: PEOPLE.approve, exact: true }).click()
      const question = popup(page).filter({ hasText: GAIN_QUESTION })
      await question.getByRole('button', { name: TH.confirm.cancel }).click()
      await expect(popup(page)).toHaveCount(0)
      const waiting = await api<Pending>(page, '/api/state')
      expect(waiting.pending.length).toBe(1)
      expect(waiting.users.some(u => u.id === ASKING)).toBe(false)
    })

    await page.getByRole('button', { name: PEOPLE.approve, exact: true }).click()
    await popup(page).getByRole('button', { name: PEOPLE.approve, exact: true }).click()
    await expect(page.getByRole('button', { name: PEOPLE.approve, exact: true })).toHaveCount(0)
    const after = await api<Pending>(page, '/api/state')
    expect(after.pending).toEqual([])
    expect(after.users.find(u => u.id === ASKING)?.role).toBe('viewer')
  })
})

test.describe('rooms', () => {
  freshApp()

  const ROOM = '300000000000000001'
  type Rooms = { channels: { id: string; enabled: boolean; missing: boolean }[] }
  const kept = async (page: Page) => (await api<Rooms>(page, '/api/state')).channels.filter(c => c.enabled).map(c => c.id)

  // docs/ADR-019: the servers come from Discord (the preview's made-up one: tests/web-fixture.ts). A server is
  // chosen, or taken off, only after a yes.
  test('a server is chosen and taken off again only after a yes', async ({ page }) => {
    const HOME = '900000000000000001', ART = '900000000000000002', ELSE = '900000000000000003'
    type Servers = { servers: { id: string; selected: boolean }[] }
    const chosen = async () => (await api<Servers>(page, '/api/state')).servers.filter(x => x.selected).map(x => x.id).sort()
    await signIn(page, 'channels')
    const card = page.locator('app-servers-card')
    const save = card.getByRole('button', { name: ROOMS.serversSave, exact: true })
    const other = card.getByRole('checkbox', { name: /เซิร์ฟเวอร์ของคนอื่น/ })
    await expect(save).toBeDisabled()
    expect(await chosen()).toEqual([HOME, ART])
    await other.check()
    await save.click()
    await popup(page).getByRole('button', { name: TH.confirm.cancel }).click()
    expect(await chosen()).toEqual([HOME, ART])
    await save.click()
    await popup(page).getByRole('button', { name: TH.confirm.ok }).click()
    await expect(save).toBeDisabled()
    expect(await chosen()).toEqual([HOME, ART, ELSE])
    await other.uncheck()
    await save.click()
    await popup(page).getByRole('button', { name: TH.confirm.ok }).click()
    await expect(save).toBeDisabled()
    expect(await chosen()).toEqual([HOME, ART])
  })

  test('a room that is gone from Discord is taken off the list only after a yes', async ({ page }) => {
    await signIn(page, 'channels')
    expect(await kept(page)).toEqual([ROOM])
    const row = page.locator('main .row').filter({ hasText: ROOMS.goneTitle })
    await row.getByRole('button', { name: ROOMS.remove, exact: true }).click()
    await popup(page).getByRole('button', { name: TH.confirm.cancel, exact: true }).click()
    expect(await kept(page)).toEqual([ROOM])
    await row.getByRole('button', { name: ROOMS.remove, exact: true }).click()
    await popup(page).getByRole('button', { name: ROOMS.removeOk, exact: true }).click()
    await expect(row).toHaveCount(0)
    expect(await kept(page)).toEqual([])
  })
})

test.describe('roles', () => {
  freshApp()

  const roles = async (page: Page) => JSON.stringify(await api<unknown>(page, '/api/roles'))

  test('a role is made, kept by the app, and removed after a yes', async ({ page }) => {
    await signIn(page, 'roles')
    expect(await roles(page)).not.toContain('flow-role')
    await page.getByRole('button', { name: ROLES.add }).click()
    await page.locator('#role-id').fill('flow-role')
    await page.locator('#role-label').fill('Flow Role')
    await page.getByRole('button', { name: ROLES.save, exact: true }).click()
    await expect.poll(() => roles(page)).toContain('flow-role')
    // Still there after the page is opened again.
    await page.reload()
    await page.locator('.pick-item').filter({ hasText: 'Flow Role' }).click()
    await page.getByRole('button', { name: ROLES.remove, exact: true }).click()
    await popup(page).getByRole('button', { name: TH.confirm.cancel, exact: true }).click()
    expect(await roles(page)).toContain('flow-role')
    await page.getByRole('button', { name: ROLES.remove, exact: true }).click()
    await popup(page).getByRole('button', { name: ROLES.remove, exact: true }).click()
    await expect.poll(() => roles(page)).not.toContain('flow-role')
  })

  // The creator's decision of 2026-11-11: Owner is a role like the others on this page.
  test('Owner can be given a group, only after a yes, and what everyone may do anyway is behind the "?"', async ({ page }) => {
    await signIn(page, 'roles')
    const owner = async () => (await api<{ roles: Record<string, { label: string; groups: string[] }> }>(page, '/api/roles')).roles['owner']
    const before = await owner()
    expect(before.groups).toEqual([])
    try {
      await page.locator('.pick-item').filter({ hasText: before.label }).click()
      const git = page.locator('.check-row').filter({ hasText: GROUP_TEXT['git.projects'].label }).first().locator('mat-checkbox')
      await git.click()
      await page.getByRole('button', { name: ROLES.save, exact: true }).click()
      await popup(page).getByRole('button', { name: TH.confirm.cancel }).click()
      expect((await owner()).groups).toEqual([])
      await page.getByRole('button', { name: ROLES.save, exact: true }).click()
      await popup(page).getByRole('button', { name: TH.confirm.ok }).click()
      await expect.poll(async () => (await owner()).groups).toEqual(['git.projects'])
      // The line that says what a person may do with nothing unlocked shows only when asked for.
      await expect(page.getByText(ROLES.baseRights)).toHaveCount(0)
      await page.locator('.sub-head').filter({ hasText: ROLES.groups }).locator('app-help button').click()
      await expect(page.getByText(ROLES.baseRights)).toBeVisible()
    } finally {
      expect((await send(page, 'PUT', '/api/roles/owner', { role: before })).status()).toBe(200)
    }
  })

  // The owner, 2026-11-11: show the path so one knows, hide it again on the same button, keep it locked.
  test('the attachment folder shows its path when asked, hides it again, and stays locked', async ({ page }) => {
    await signIn(page, 'roles')
    const inbox = (await api<{ folders: { inbox: string } }>(page, '/api/roles')).folders.inbox
    expect(inbox.length).toBeGreaterThan(5)
    await page.locator('.pick-item').nth(2).click()
    const row = page.locator('.folder-row').first()
    await expect(row).toContainText(ROLES.inbox)
    await expect(row.getByText(inbox, { exact: true })).toHaveCount(0)
    await row.getByRole('button', { name: ROLES.inboxShow, exact: true }).click()
    await expect(row.getByText(inbox, { exact: true })).toBeVisible()
    await row.getByRole('button', { name: ROLES.inboxHide, exact: true }).click()
    await expect(row.getByText(inbox, { exact: true })).toHaveCount(0)
    // Nothing to type in and nothing to take out: the two buttons are the only controls of the row.
    await expect(row.locator('input, select, .icon-action')).toHaveCount(0)
  })

  test('a name the app would refuse cannot be saved from the page', async ({ page }) => {
    await signIn(page, 'roles')
    await page.getByRole('button', { name: ROLES.add }).click()
    await page.locator('#role-id').fill('Not A Valid Id!')
    await page.locator('#role-label').fill('x')
    await expect(page.getByRole('button', { name: ROLES.save, exact: true })).toBeDisabled()
    await expect(page.locator('.field-error')).toBeVisible()
  })
})

// The rooms /progress-record reads every round. The list comes from the app itself, from the preview's made-up
// Discord (tests/web-fixture.ts): the forum of its first server. The save goes to the real app too, and the
// result is read back from it.
test.describe('/progress-record on the director page', () => {
  freshApp()

  const FORUM = '320000000000000004'
  const listed = async (page: Page) => ((await api<Settings>(page, '/api/settings')).values as { director: { progress: { channels: string[] } } }).director.progress.channels

  test('a room is listed for every round only after a yes, and the bot\'s settings file follows', async ({ page }) => {
    await signIn(page, 'director')
    const card = page.locator('app-progress-rooms-card')
    const save = card.getByRole('button', { name: PROGRESS.roomsSave, exact: true })
    // Nothing ticked yet: there is nothing to save.
    await expect(save).toBeDisabled()
    await card.getByRole('checkbox', { name: /share-zone/ }).check()
    await save.click()
    await expect(popup(page)).toBeVisible()
    await popup(page).getByRole('button', { name: TH.confirm.cancel }).click()
    expect(await listed(page)).toEqual([])
    await save.click()
    await popup(page).getByRole('button', { name: TH.confirm.ok }).click()
    // The app's own answer is on the page now: the room is listed, and told (safe mode sends nothing).
    await expect(card.getByText(PROGRESS.told)).toBeVisible()
    expect(await listed(page)).toEqual([FORUM])
    expect((await send(page, 'PUT', '/api/progress/rooms', { channels: [], confirm: ['director.progress.channels'] })).status()).toBe(200)
    expect(await listed(page)).toEqual([])
  })

  // The use audit of 2026-11-14, findings 2, 6 and 34: what the cards say while a round cannot work yet. The
  // preview's memory is not set up, its bot is off and it has no Discord, so each answer is stood in for
  // here: a memory that is set up and that GitHub refused, one rule missing, a bot that runs since before the
  // token was saved, and three listed rooms (one not told, one that could not be read, one read in part).
  test('what stands in a round\'s way is on the page: the memory\'s last steps, what GitHub answered, and why a room could not be told or read', async ({ page }) => {
    const NOW = Date.now()
    const WHY = { github: 'refused-by-github', notice: 'no-right-to-post-here', read: 'no-right-to-read-here', cut: 'cut-at-the-limit' }
    const running = { running: true, since: NOW - 2 * 86_400_000 }
    await page.route('**/api/state', async route => {
      const answer = await route.fetch()
      const s = await answer.json()
      await route.fulfill({ response: answer, json: { ...s, status: { ...s.status, ...running } } })
    })
    // The frame asks for the bot's status as soon as it opens, and takes that answer over the state's.
    await page.route('**/api/status', async route => {
      const answer = await route.fetch()
      const s = await answer.json()
      await route.fulfill({ response: answer, json: { ...s, bot: { ...s.bot, ...running } } })
    })
    await page.route('**/api/memory', route => route.fulfill({ json: { repo: 'ThanDK/memory', workspace: 'coordinator', dir: 'C:\\bot\\repos\\memory', cloned: true, ready: true, token: true, safe: true, tokenAt: NOW, remote: { state: 'refused', at: NOW - 3_600_000, error: WHY.github } } }))
    // The round's worker by Claude Code's name for the alias it ran on (ProgressState.workerName, ADR-022 S3).
    const workerName = CLAUDE_MODELS.find(m => m.value === 'sonnet')!.name
    await page.route('**/api/progress', route => route.fulfill({ json: {
      state: 'no-data', round: null, problems: [], worker: 'sonnet', workerName, today: { rounds: 0, left: 5 }, page: null,
      setup: { question: null, unfinished: null, rooms: { listed: 3, untold: 1, failing: 1 }, rules: ['Bash(git push)'], who: { order: ['Admin'], missing: [] }, advisor: 'off', toolsIgnored: false, commits: {} },
    } }))
    await page.route('**/api/progress/rooms', route => route.fulfill({ json: { error: null, rooms: [
      { id: '200000000000000011', name: 'untold-room', category: 'Text', kind: 'text', listed: true, told: false, reading: null, notice: { at: NOW, status: 403, error: WHY.notice } },
      { id: '200000000000000012', name: 'unread-room', category: 'Text', kind: 'text', listed: true, told: true, notice: null, reading: { at: NOW, messages: 0, posts: 0, error: WHY.read, cut: null } },
      { id: '200000000000000013', name: 'cut-room', category: 'Text', kind: 'text', listed: true, told: true, notice: null, reading: { at: NOW, messages: 400, posts: 0, error: null, cut: WHY.cut } },
    ] } }))
    await signIn(page, 'director')

    // The readiness card: one line for each, in the order of the memory card's steps, then the rooms.
    await expect(page.locator('app-progress-ready-card .notice')).toContainText([
      PROGRESS.ready.memoryRemote('refused'), PROGRESS.ready.rulesMissing(1), PROGRESS.ready.restart, PROGRESS.ready.roomsUntold(1), PROGRESS.ready.roomsFailing(1),
    ])
    await expect(page.locator('app-progress-ready-card .pill')).toHaveText(PROGRESS.readyTodo(3))
    await expect(page.locator('app-progress-state-card [data-worker]')).toHaveText(PROGRESS.worker('sonnet', workerName))
    expect(PROGRESS.worker('sonnet', workerName)).toContain(workerName)
    // The memory card is not "ready" while a step is owed: what GitHub said, then steps 4 and 5 by their numbers.
    const memory = page.locator('app-memory-card')
    await expect(memory.locator('.pill')).toHaveText(DIRECTOR.statusPartly)
    await expect(memory.locator('.notice.warn')).toContainText([WHY.github])
    await expect(memory.locator('ol.steps li')).toContainText([DIRECTOR.stepRules('Bash(git push)'), DIRECTOR.stepRestart])
    expect(await memory.locator('ol.steps li').evaluateAll(els => els.map(e => (e as HTMLLIElement).value))).toEqual([4, 5])
    // The rooms card: the reason under each room's name, with the time of the try where the app keeps one.
    const text = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const withTime = (make: (why: string, when: string) => string, why: string) => new RegExp(`^${text(make(why, '\u0001')).replace('\u0001', '\\S.*')}$`)
    // Only the lines that say what is wrong carry data-reason: under each picked room is also its notice choice (ADR-018 D5).
    await expect(page.locator('app-progress-rooms-card .pick-rows .hint[data-reason]')).toHaveText([
      withTime(PROGRESS.roomNotice, WHY.notice), withTime(PROGRESS.roomReadFailed, WHY.read), PROGRESS.roomReadCut(WHY.cut),
    ])
    // A reading that worked is said beside the name, and one that failed is not said as "read".
    // The room's own box: the one under it says whether the room is told (ADR-018 D5).
    const rows = page.locator('app-progress-rooms-card .pick-rows > div > mat-checkbox')
    await expect(rows.nth(2)).toContainText(PROGRESS.roomRead('', 400).split(' · ')[1])
    await expect(rows.nth(1)).not.toContainText(PROGRESS.roomRead('', 0).split(' · ')[1])
  })

  // While the app is still checking the bot (server.ts botStateNow: its first answer from the script is on its
  // way), whether a restart is owed is not known, so neither card says "ready". Everything else is ready here (a
  // memory set up that GitHub took, no rule missing, no room or repository to fix), and the test holds the status
  // back until it lets it go: then the bot runs since before the memory's token was saved, and the restart is the
  // one thing left.
  test('while the app is still checking the bot, neither card says ready, and a restart it owes shows once the status comes', async ({ page }) => {
    const NOW = Date.now()
    // Signed in first, with every answer as the app gives it: the network is never idle while the status is held.
    await signIn(page, 'director')
    let held = true
    let release!: () => void
    const released = new Promise<void>(done => { release = done })
    await page.route('**/api/state', async route => {
      if (!held) return route.continue()
      const answer = await route.fetch()
      const s = await answer.json()
      await route.fulfill({ response: answer, json: { ...s, status: { checking: true } } })
    })
    const status = await heldStatus(page, { running: true, serverUp: false, since: NOW - 2 * 86_400_000 })
    await page.route('**/api/status', async route => {
      await released
      await route.fulfill({ json: status })
    })
    await page.route('**/api/memory', route => route.fulfill({ json: { repo: 'ThanDK/memory', workspace: 'coordinator', dir: 'C:\\bot\\repos\\memory', cloned: true, ready: true, token: true, safe: true, tokenAt: NOW, remote: { state: 'ok', at: NOW, error: null } } }))
    await page.route('**/api/game-repos', route => route.fulfill({ json: { workspace: 'coordinator', token: true, safe: true, preparing: false, repos: [], prepared: {} } }))
    await page.route('**/api/progress', route => route.fulfill({ json: {
      state: 'no-data', round: null, problems: [], worker: 'sonnet', today: { rounds: 0, left: 5 }, page: null,
      setup: { question: null, unfinished: null, rooms: { listed: 0, untold: 0, failing: 0 }, rules: [], who: { order: ['Admin'], missing: [] }, advisor: 'off', toolsIgnored: false, commits: {} },
    } }))
    await page.goto('/app/director')

    // The loading hint stands where "ready" would: the card has its answers, and waits only for the bot.
    const ready = page.locator('app-progress-ready-card')
    await expect(ready.getByText(SHELL.loading, { exact: true })).toBeVisible()
    await expect(ready.getByText(PROGRESS.readyAll)).toHaveCount(0)
    await expect(ready.locator('.pill')).toHaveCount(0)
    // The memory card has its answer (its set-up button shows), and no pill: "ready" would be too early, "not
    // complete" untrue.
    const memory = page.locator('app-memory-card')
    await expect(memory.getByRole('button', { name: DIRECTOR.setup, exact: true })).toBeVisible()
    await expect(memory.locator('.pill')).toHaveCount(0)

    held = false
    release()
    await expect(page.locator('app-progress-ready-card .notice')).toHaveText([PROGRESS.ready.restart])
    await expect(ready.locator('.pill')).toHaveText(PROGRESS.readyTodo(1))
    await expect(memory.locator('.pill')).toHaveText(DIRECTOR.statusPartly)
    await expect(memory.locator('ol.steps li')).toHaveText([DIRECTOR.stepRestart])
  })
})

test.describe('the logs', () => {
  freshApp()

  type AdminRow = { action: string; actorName: string }

  test('what was changed in the app is on the page, newest first, with who did it', async ({ page }) => {
    await signIn(page, 'logs')
    const rows = await api<AdminRow[]>(page, '/api/logs?kind=admin&limit=100')
    expect(rows.length).toBeGreaterThan(0)
    await page.locator('mat-button-toggle').filter({ hasText: LOGS.tabs[1].label }).click()
    const first = page.locator('main table tbody tr').first()
    await expect(first).toContainText(rows[0].action)
    await expect(first).toContainText(rows[0].actorName)
    await expect(page.locator('main table thead th')).toHaveText([...LOGS.headAdmin])
  })

  test('each tab shows its own table', async ({ page }) => {
    await signIn(page, 'logs')
    await expect(page.locator('main table thead th')).toHaveText([...LOGS.headAudit])
    await page.locator('mat-button-toggle').filter({ hasText: LOGS.tabs[2].label }).click()
    await expect(page.locator('main table thead th')).toHaveText([...LOGS.headDev])
    await page.locator('mat-button-toggle').filter({ hasText: LOGS.tabs[0].label }).click()
    await expect(page.locator('main table thead th')).toHaveText([...LOGS.headAudit])
  })
})

// ADR-021: the bot's model and effort are what Claude Code lists (the made-up preview has its answer of 2026-11-16,
// tests/claude-models-fixture.ts): every model in its order with its own names, each model's own effort levels, and
// a stored value that is no longer offered said as such. Each test puts the settings back through the app's route.
test.describe('the bot\'s model, from Claude Code\'s list', () => {
  freshApp()

  test('the dropdown lists every model Claude Code lists, in its order, with its names', async ({ page }) => {
    await signIn(page, 'bot')
    await page.locator('main mat-select').nth(0).click()
    const names = await page.locator('mat-option b').allInnerTexts()
    expect(names.slice(0, 6)).toEqual(['Default (recommended)', 'Opus 5.5', 'Fable 5.2', 'Sonnet 5.5', 'Haiku 5.5', 'Fable 5.1'])
    expect(names).toContain('Haiku 4.5')
    expect(names.length).toBe(14)
    // One line a choice, the app's own from Claude Code's (its line and the cost next to Sonnet, decision 4 of
    // 2026-11-16), and no badge of a number: the only badge left asks first.
    const model = await schemaNode(page, 'bot.model')
    const lines = await page.locator('mat-option').evaluateAll(els => els.map(e => [...e.querySelectorAll('.hint')].map(h => h.textContent?.trim())))
    expect(lines).toEqual(model.enum.map(id => [model['x-options'][id].help]))
    expect([...new Set(await page.locator('mat-option .badge').allInnerTexts())]).toEqual([FIELD_TEXT.needsConfirm])
    await page.keyboard.press('Escape')
  })

  test('the overview\'s badges name the model as Claude Code does and the level as its field does', async ({ page }) => {
    await signIn(page)
    const bot = (await api<Settings>(page, '/api/settings')).values.bot as { model: string; effort: string }
    const effort = await schemaNode(page, 'bot.effort')
    await expect(page.locator('.hero [data-model]')).toHaveText(CLAUDE_MODELS.find(m => m.value === bot.model)!.name)
    await expect(page.locator('.hero [data-effort]')).toHaveText(OVERVIEW.effort(effort['x-options'][bot.effort].label))
  })

  test('the advisor offers what Claude Code\'s /advisor names, by Claude Code\'s names, after "off"', async ({ page }) => {
    await signIn(page, 'bot')
    const advisor = await schemaNode(page, 'bot.advisor')
    await page.locator('main mat-select').nth(2).click()
    const names = KEPT_ADVISORS.names.map(n => CLAUDE_MODELS.find(m => m.value === n)!.name)
    expect(await page.locator('mat-option b').allInnerTexts()).toEqual([advisor['x-options'].off.label, ...names])
    await page.keyboard.press('Escape')
    // Claude Code lists them: no note under the field.
    await expect(page.locator('main [data-note]')).toHaveCount(0)
  })

  test('a round model dearer than the bot\'s is offered, cannot be picked, and says why; another model brings the round\'s own level', async ({ page }) => {
    await signIn(page, 'director')
    const before = await api<Settings>(page, '/api/settings')
    const bot = before.values.bot as { model: string }
    const round = await schemaNode(page, 'director.progress.model')
    const effortTitle = (await schemaNode(page, 'director.progress.effort')).title
    const row = round['x-allowedBy']!.rows[bot.model]
    const dear = round.enum.filter(id => !row.allowed.includes(id))
    expect(dear.length).toBeGreaterThan(0)
    const effortField = page.locator('#director-round app-setting-field').filter({ hasText: effortTitle })
    await expect(effortField).toHaveCount(0)
    await page.locator('#director-round mat-select').first().click()
    const options = page.locator('mat-option')
    await expect(options).toHaveCount(round.enum.length)
    for (const [i, id] of round.enum.entries()) {
      const blocked = dear.includes(id)
      await expect(options.nth(i)).toHaveAttribute('aria-disabled', String(blocked))
      if (blocked) await expect(options.nth(i).locator('[data-blocked]')).toHaveText(row.reason)
      else await expect(options.nth(i).locator('[data-blocked]')).toHaveCount(0)
    }
    // The bot's own model: Claude Code gives the subagent the bot's level, so no level of the round's own shows. Another
    // allowed model: it shows. Nothing is saved until asked.
    const botMeans = CLAUDE_MODELS.find(m => m.value === bot.model)!.resolved
    const same = round.enum.find(id => round['x-options'][id].means === botMeans)!
    const other = round.enum.find(id => row.allowed.includes(id) && round['x-options'][id].means && round['x-options'][id].means !== botMeans)!
    await options.nth(round.enum.indexOf(same)).click()
    await expect(page.locator('#director-round mat-select').first()).toHaveText(round['x-options'][same].label)
    await expect(effortField).toHaveCount(0)
    await page.locator('#director-round mat-select').first().click()
    await options.nth(round.enum.indexOf(other)).click()
    await expect(effortField).toHaveCount(1)
    await saveBar(page).getByRole('button', { name: FIELD_TEXT.discardAll }).click()
    await expect(saveBar(page)).toHaveCount(0)
    await expect(effortField).toHaveCount(0)
    expect(changed(before, await api<Settings>(page, '/api/settings'))).toEqual([])
  })

  // The PC that runs the bot today (read from its page, 2026-11-16) holds a round model dearer than its bot's. Its
  // settings are stood in for the page here, the preview's file is not changed: the stored value shows as chosen,
  // says why it cannot be picked again, keeps the round's own level, and asks for no save (ADR-022 S3).
  test('the real PC: a stored round model dearer than the bot\'s shows as chosen, says why, and asks for no save', async ({ page }) => {
    const REAL = { bot: { model: 'opus', effort: 'medium', advisor: 'fable' }, round: { model: 'fable', effort: 'medium' } }
    await page.route('**/api/settings', async route => {
      if (route.request().method() !== 'GET') return route.fallback()
      const answer = await route.fetch()
      const s = await answer.json()
      const v = s.values
      await route.fulfill({ response: answer, json: { ...s, values: { ...v, bot: { ...v.bot, ...REAL.bot }, director: { ...v.director, progress: { ...v.director.progress, ...REAL.round } } } } })
    })
    await signIn(page, 'director')
    const round = await schemaNode(page, 'director.progress.model')
    const row = round['x-allowedBy']!.rows[REAL.bot.model]
    expect(row.allowed).not.toContain(REAL.round.model)
    const select = page.locator('#director-round mat-select').first()
    await expect(select).toHaveText(CLAUDE_MODELS.find(m => m.value === REAL.round.model)!.name)
    await expect(page.locator('#director-round [data-blocked]')).toHaveText([row.reason])
    const effortTitle = (await schemaNode(page, 'director.progress.effort')).title
    await expect(page.locator('#director-round app-setting-field').filter({ hasText: effortTitle })).toHaveCount(1)
    await expect(saveBar(page)).toHaveCount(0)
    await select.click()
    const chosen = page.locator('mat-option').nth(round.enum.indexOf(REAL.round.model))
    await expect(chosen).toHaveAttribute('aria-disabled', 'true')
    await expect(chosen).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Escape')
    await expect(page.locator('mat-option')).toHaveCount(0)
    await expect(saveBar(page)).toHaveCount(0)
  })

  // The usage page names each model as Claude Code does, the id behind it on hover; an id the list does not name
  // stays as it is. The preview's made-up answers ran on one model (tests/web-fixture.ts).
  test('the usage table names each model as Claude Code does, with its id on hover', async ({ page }) => {
    await signIn(page, 'usage')
    const id = 'claude-sonnet-5-5'
    const name = CLAUDE_MODELS.find(m => m.resolved === id && !m.value.startsWith('claude-') && m.value !== 'default')!.name
    const cell = page.locator('main section.card').filter({ has: page.getByRole('heading', { name: USAGE.byModel }) }).locator('tbody tr td').first()
    await expect(cell).toHaveText(name)
    await expect(cell).toHaveAttribute('title', id)
  })

  // The persona preview, connected to nothing, left the Bot page (ADR-022 S3): its words are in
  // docs/research/bot-persona.md. The page holds the bot's settings and its Claude account.
  test('the Bot page holds its settings and its account, and no preview of a persona', async ({ page }) => {
    await signIn(page, 'bot')
    await expect(page.locator('main app-settings-group')).toHaveCount(1)
    await expect(page.locator('main app-account-card')).toHaveCount(1)
    await expect(page.locator('main details')).toHaveCount(0)
    await expect(page.locator('main textarea, main input[disabled]')).toHaveCount(0)
  })

  test('a model that takes no effort level: the effort field says so, and the save keeps the model', async ({ page }) => {
    await signIn(page, 'bot')
    const before = await api<Settings>(page, '/api/settings')
    const bot = before.values.bot as { model: string; effort: string }
    try {
      await page.locator('main mat-select').nth(0).click()
      await page.locator('mat-option').filter({ hasText: 'Haiku 4.5' }).click()
      await expect(page.locator('main')).toContainText(FIELD_TEXT.noLevels)
      await saveBar(page).getByRole('button', { name: FIELD_TEXT.save, exact: true }).click()
      await expect(saveBar(page)).toHaveCount(0)
      expect(changed(before, await api<Settings>(page, '/api/settings'))).toEqual(['bot.model = "claude-haiku-4-5-20251001"'])
    } finally {
      const now = (await api<Settings>(page, '/api/settings')).values.bot as { model: string }
      if (now.model !== bot.model) expect((await patch(page, [{ path: 'bot.model', from: now.model, to: bot.model }], ['bot.model'])).status()).toBe(200)
    }
  })

  test('a model without the stored effort level: the level is marked, and the save is refused until another is chosen', async ({ page }) => {
    await signIn(page, 'bot')
    const start = (await api<Settings>(page, '/api/settings')).values.bot as { model: string; effort: string }
    expect((await patch(page, [{ path: 'bot.effort', from: start.effort, to: 'xhigh' }], ['bot.effort'])).status()).toBe(200)
    try {
      await page.reload()
      await page.waitForLoadState('networkidle')
      await page.locator('main mat-select').nth(0).click()
      await page.locator('mat-option').filter({ hasText: 'Opus 4.6' }).click()
      // Opus 4.6 takes low, medium, high and max: the stored "xhigh" is shown as no longer offered.
      await page.locator('main mat-select').nth(1).click()
      await expect(page.locator('mat-option').filter({ hasText: 'สูงมาก' }).locator('.badge.warn')).toContainText(FIELD_TEXT.notOfferedBadge)
      // "Claude Code เลือก" first: the app sends no level and Claude Code chooses (decision 1 of 2026-11-16).
      expect(await page.locator('mat-option b').allInnerTexts()).toEqual(['Claude Code เลือก', 'ต่ำ', 'กลาง', 'สูง', 'สูงสุด', 'สูงมาก'])
      await page.keyboard.press('Escape')
      const held = await api<Settings>(page, '/api/settings')
      await saveBar(page).getByRole('button', { name: FIELD_TEXT.save, exact: true }).click()
      if (await popup(page).count()) await popup(page).getByRole('button', { name: TH.confirm.ok }).click()
      await expect(page.locator('main')).toContainText('Opus 4.6 ไม่มีระดับความคิด "สูงมาก"')
      expect(changed(held, await api<Settings>(page, '/api/settings'))).toEqual([])
    } finally {
      const now = (await api<Settings>(page, '/api/settings')).values.bot as { model: string; effort: string }
      expect((await patch(page, [{ path: 'bot.model', from: now.model, to: start.model }, { path: 'bot.effort', from: now.effort, to: start.effort }], ['bot.model', 'bot.effort'])).status()).toBe(200)
    }
  })
})
