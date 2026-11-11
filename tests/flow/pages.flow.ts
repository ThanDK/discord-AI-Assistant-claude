// What a person does on the pages, done in a real browser, and what the app holds afterwards. The look
// check (tests/look) says a page is not broken to look at; this says its buttons do what they say. Each test
// signs in on a fresh browser and reads the result back from the app itself, not from the page.
// The words on the buttons come from the pages' own word lists, so a renamed button does not need a change here.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { PROGRESS } from '../../settings-app/web/src/app/core/i18n/director'
import { LOGS } from '../../settings-app/web/src/app/core/i18n/log-pages'
import { PEOPLE } from '../../settings-app/web/src/app/core/i18n/people'
import { PERMISSIONS } from '../../settings-app/web/src/app/core/i18n/permissions'
import { GROUP_TEXT, ROLES } from '../../settings-app/web/src/app/core/i18n/roles'
import { ROOMS } from '../../settings-app/web/src/app/core/i18n/rooms'
import { FIELD_TEXT, SHELL } from '../../settings-app/web/src/app/core/i18n/text'
import { TH } from '../../settings-app/web/src/app/core/i18n/th'
import { WORKSPACES } from '../../settings-app/web/src/app/core/i18n/workspaces'

const NEW_PERSON = '100000000000000009'

// One sign-in with the key serves the whole run: the app takes 20 tries of the key from one address in ten
// minutes, and a sign-in per test used them up at the 21st test. `own` is for a test that ends its session.
let session: Awaited<ReturnType<BrowserContext['cookies']>> | null = null
async function signIn(page: Page, to = 'overview', own = false): Promise<void> {
  const shared = session !== null && !own
  if (shared) await page.context().addCookies(session!)
  await page.goto(shared ? '/app/' : `/app/#k=${process.env.LOOK_KEY}`)
  await expect(page.locator('.nav-item').first()).toBeAttached()
  if (!own) session ??= await page.context().cookies()
  if (to !== 'overview') await page.locator(`.nav-item[href$="/${to}"]`).dispatchEvent('click')
  await expect(page).toHaveURL(new RegExp(`/app/${to}$`))
  await page.waitForLoadState('networkidle')
}
const api = async <T>(page: Page, path: string): Promise<T> => (await page.request.get(path)).json() as Promise<T>
type Settings = { values: Record<string, unknown> }
type State = { users: { id: string; role: string }[]; permissions: { presets: Record<string, { mode: string }> }; notifyFor?: Record<string, Record<string, boolean>>; sessions: unknown[] }
// Every setting as "path = value", to say exactly which ones a save changed.
const flat = (v: unknown, at = ''): string[] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => flat(x, at ? `${at}.${k}` : k)) : [`${at} = ${JSON.stringify(v)}`])
const changed = (a: Settings, b: Settings) => { const before = new Set(flat(a.values)); return flat(b.values).filter(x => !before.has(x)) }
const saveBar = (page: Page) => page.locator('app-save-bar .savebar')
const popup = (page: Page) => page.locator('mat-dialog-container')
// A change made through the app's own routes, to set a test up or tidy after it: not the thing under test.
const send = (page: Page, method: 'PUT' | 'DELETE', path: string, data?: unknown) =>
  page.request.fetch(path, { method, data, headers: { 'x-requested-with': 'settings-app', origin: new URL(page.url()).origin } })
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
  test('changed and saved is the one thing that changed, and is still there after a reload', async ({ page }) => {
    await signIn(page, 'bot')
    const before = await api<Settings>(page, '/api/settings')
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
})

test.describe('permissions', () => {
  test('a preset changed and saved is what the app holds', async ({ page }) => {
    await signIn(page, 'permissions')
    const before = (await api<State>(page, '/api/state')).permissions.presets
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
    expect(Object.keys(after).filter(k => after[k].mode !== before[k].mode).length).toBe(1)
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
})

test('a per-person notice switch is saved the moment it is flipped', async ({ page }) => {
  await signIn(page, 'access')
  const before = JSON.stringify((await api<State>(page, '/api/state')).notifyFor ?? {})
  await page.locator('.notify-table mat-slide-toggle button').first().click()
  await expect.poll(async () => JSON.stringify((await api<State>(page, '/api/state')).notifyFor ?? {})).not.toBe(before)
})

test.describe('a pairing request', () => {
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
  const ROOM = '300000000000000001'
  type Rooms = { channels: { id: string; enabled: boolean; missing: boolean }[] }
  const kept = async (page: Page) => (await api<Rooms>(page, '/api/state')).channels.filter(c => c.enabled).map(c => c.id)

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

// The rooms /progress-record reads every round. The preview has no Discord to list rooms from, so the list the
// page asks for is stood in for here; the save goes to the real app, and the result is read back from it.
test.describe('/progress-record on the director page', () => {
  const FORUM = '200000000000000004'
  const listed = async (page: Page) => ((await api<Settings>(page, '/api/settings')).values as { director: { progress: { channels: string[] } } }).director.progress.channels

  test('a room is listed for every round only after a yes, and the bot\'s settings file follows', async ({ page }) => {
    await page.route('**/api/progress/rooms', async route => {
      if (route.request().method() !== 'GET') return route.continue()
      await route.fulfill({ json: { error: null, rooms: [{ id: FORUM, name: 'share-zone', category: 'Art', kind: 'forum', listed: false, told: false }] } })
    })
    await signIn(page, 'director')
    const card = page.locator('app-progress-rooms-card')
    const save = card.getByRole('button', { name: PROGRESS.roomsSave, exact: true })
    // Nothing ticked yet: there is nothing to save.
    await expect(save).toBeDisabled()
    await card.getByRole('checkbox').first().check()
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
})

test.describe('the logs', () => {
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
