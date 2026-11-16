// Every page of the app, opened in a real browser at each screen size of playwright.config.ts, and measured
// for what a person would see as broken (lint.ts). Each page also leaves a full-length picture in
// tests/look/shots/<size>/, for a person or an AI to look at: a wide page shrunk into a small browser pane
// hides exactly the kind of fault this is for.
/* eslint-disable no-empty-pattern -- Playwright reads a test's first parameter as the list of what it wants, so "nothing" has to be written {} */
import { expect, test, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DIRECTOR, PROGRESS } from '../../settings-app/web/src/app/core/i18n/director'
import { NAV } from '../../settings-app/web/src/app/core/i18n/text'
import { lookPrint, lookProblems } from './lint'
import { CLAUDE_MODELS, KEPT_ADVISORS } from '../claude-models-fixture'

const SHOTS = join(__dirname, 'shots')
// LOOK_PRINT=<folder>: also write what lookPrint() measures, to compare two builds (compare.ts).
const PRINT = process.env.LOOK_PRINT

// The preview's made-up Discord (tests/web-fixture.ts) gives the rooms page two servers and rooms in every
// state. These are added to them for what a file cannot make: one open with a time limit, one closed and open
// to everyone, one not in the list yet.
const ROOMS = [
  { id: '200000000000000001', name: 'general', category: 'Text', enabled: true, allowFrom: ['100000000000000002'], openUntil: Date.now() + 42 * 60_000, openBy: '100000000000000001' },
  { id: '200000000000000002', name: 'dev-room', category: 'Text', enabled: true, allowFrom: [], openUntil: null },
  { id: '200000000000000003', name: 'random', category: 'Voice', enabled: false, allowFrom: [] },
]

// Each test has a fresh browser of its own, with the stand-ins below, signed in and on the overview: what one test
// does to its page (the stand-in of a running bot, a pop-up left open) never shows in another test's pictures, and
// any test passes alone or in another order. The page used to be one, shared from the first test to the last: run
// in reverse, every picture after the running-bot test showed a bot that runs. The app itself is shared: no test
// here changes what it holds.
let page: Page
// What the test's own page logged as an error: each test fails on its own (afterEach).
let errors: string[] = []
// One sign-in with the key serves every test of a worker, as in tests/flow: the app takes 20 tries of the key
// from one address in ten minutes, and a sign-in per test would use them up.
let session: Awaited<ReturnType<BrowserContext['cookies']>> | null = null

test.beforeAll(async ({}, info) => {
  mkdirSync(join(SHOTS, info.project.name), { recursive: true })
})

test.beforeEach(async ({ browser }) => {
  errors = []
  page = await browser.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => {
    // A 401 before signing in is the app asking who this is.
    if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text())
  })
  await page.route('**/api/state', async route => {
    const answer = await route.fetch()
    const state = await answer.json()
    await route.fulfill({ response: answer, json: { ...state, channels: [...state.channels, ...ROOMS], channelError: null } })
  })
  // The Claude account of the bot: the preview would ask this PC's own Claude Code, so a made-up one stands in
  // (the masked form the script gives, and an organization so both lines show).
  await page.route('**/api/claude-account**', route => (route.request().method() !== 'GET' ? route.continue() : route.fulfill({ json: {
    installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscription: true,
    checkedAt: Date.now(), folder: 'shared', account: 'k***h@example.com', org: 'Studio Team',
  } })))
  // ADR-021: the plan, the version, the models and the advisor as Claude Code says them, made up the same way
  // (tests/claude-models-fixture.ts).
  await page.route('**/api/claude-info**', route => route.fulfill({ json: { installed: true, answered: true, plan: 'Claude Ultra', version: '2.1.302', problem: '', checkedAt: Date.now(), models: CLAUDE_MODELS, advisors: KEPT_ADVISORS } }))
  // The director page's cards of /progress-record: the preview has no Discord, no game repository and no
  // round, so each card would be empty. These stand in: a forum and a room listed, one repository ready and
  // one that failed, and a round whose data file was wrong (the longest the state card gets).
  // The longest each row gets: a room that was read, one that could not be told (with the app's reason for it),
  // one that is told and whose last reading failed, and one whose reading was cut.
  await page.route('**/api/progress/rooms', route => route.fulfill({ json: { error: null,
  servers: [{ id: '900000000000000001', name: 'IT LEARNING', error: null }, { id: '900000000000000002', name: 'Art Team ที่ชื่อยาวกว่าปกติสำหรับหน้าจอมือถือ', error: 'Discord ตอบกลับ 503' }],
  rooms: [
    { id: '200000000000000009', name: '200000000000000009', category: '', kind: 'text', guild: '', state: 'unknown', listed: true, told: true, notice: null, reading: null },
    { id: '200000000000000001', name: 'general', category: 'Text', kind: 'text', guild: '900000000000000001', listed: true, told: true, notice: null, reading: { at: Date.now() - 3_600_000, messages: 142, posts: 0, error: null, cut: null } },
    { id: '200000000000000004', name: 'share-zone', category: 'งานศิลป์และเอกสารของทีมทั้งหมด', kind: 'forum', guild: '900000000000000001', listed: true, told: false, reading: null, notice: { at: Date.now(), status: 400, error: 'ฟอรัมนี้บังคับให้ทุกโพสต์มี tag และมีแต่ tag ที่ผู้ดูแลเท่านั้นใช้ได้: เพิ่ม tag ที่ทุกคนใช้ได้ หรือเลิกบังคับ tag แล้วกดบันทึกอีกครั้ง' } },
    { id: '200000000000000005', name: 'art-review', category: 'Text', kind: 'text', guild: '900000000000000001', listed: true, told: true, readable: false, notice: null, reading: { at: Date.now() - 3_600_000, messages: 0, posts: 0, error: 'บอตไม่มีสิทธิ์เห็นห้องนี้หรืออ่านประวัติข้อความ', cut: null } },
    { id: '200000000000000006', name: 'character-design', category: 'งานศิลป์และเอกสารของทีมทั้งหมด', kind: 'forum', guild: '900000000000000001', listed: true, told: true, silent: true, notice: null, reading: { at: Date.now() - 3_600_000, messages: 400, posts: 37, error: null, cut: 'ถึงเพดาน 400 ข้อความของห้อง โพสต์ "ตัวละครหลักและชุดเกราะทั้งหมดของภาคแรก" และโพสต์ที่เก่ากว่ายังไม่ได้อ่าน รอบถัดไปจะอ่านต่อ' } },
    { id: '200000000000000002', name: 'dev-room-with-a-rather-long-name-for-a-phone', category: 'Text', kind: 'text', guild: '900000000000000001', listed: false, told: false, notice: null, reading: null },
  ],
  // ADR-018 D4, D5: one forum read by the posts picked, one by a tag and kept quiet.
  notify: { '200000000000000006': false },
  forums: { '200000000000000004': { mode: 'posts', tags: [], posts: ['600000000000000001'] }, '200000000000000006': { mode: 'tags', tags: ['500000000000000001'], posts: [] } },
  } }))
  // The posts of a forum, at their longest: long names, an archived post, more than the app can list.
  await page.route('**/api/progress/forum/**', route => route.fulfill({ json: { deep: true,
    tags: [{ id: '500000000000000001', name: 'Document' }, { id: '500000000000000002', name: 'รูปภาพ' }, { id: '500000000000000003', name: 'ได้รับคำตอบแล้ว' }],
    posts: [
      { id: '600000000000000001', name: 'ตัวละครหลักและชุดเกราะทั้งหมดของภาคแรก รวมแบบร่างที่ยังไม่ผ่าน', tags: ['500000000000000002'], archived: false, lastAt: Date.now() - 3 * 86_400_000 },
      { id: '600000000000000002', name: 'Card info', tags: ['500000000000000001'], archived: false, lastAt: Date.now() - 3 * 86_400_000 },
      { id: '600000000000000003', name: 'BG', tags: ['500000000000000002'], archived: true, lastAt: Date.now() - 40 * 86_400_000 },
    ],
  } }))
  // The memory card at its longest once the clone is set up: GitHub refused the token, and the two steps that
  // set-up cannot do are still owed (the rules below are missing; the bot runs since before the token).
  await page.route('**/api/memory', route => route.fulfill({ json: {
    repo: 'ThanDK/memory', workspace: 'coordinator', dir: 'C:\\Discord Project\\bot\\repos\\memory', cloned: true, ready: true, token: true, safe: true, tokenAt: Date.now(),
    remote: { state: 'refused', at: Date.now() - 86_400_000, error: 'GitHub ไม่รับ token ของ repo memory (หมดอายุ หรือเข้า repo นี้ไม่ได้) หรือไม่มี repo ชื่อนี้: ดับเบิลคลิก setup-memory-token.cmd บนคอมที่รันบอต ใส่ token ใหม่ แล้วกด "เตรียม repo memory" อีกครั้ง' },
  } }))
  // The longest the readiness card and the repository card get: a repository ready with files left out,
  // one that failed, a room not told, a role that has the command but not the git group, a round waiting.
  await page.route('**/api/game-repos', route => route.fulfill({ json: { workspace: 'coordinator', token: false, safe: true, preparing: false, repos: [
    { repo: 'NEJGameStudio/prototype-game', folder: 'prototype-game', state: 'ready', commit: '0a1b2c3', at: Date.now(), error: null, note: 'repo นี้มีไฟล์คำสั่งของ AI 3 จุด (CLAUDE.md, AGENTS.md, โฟลเดอร์ .claude หรือ .agents): แอปไม่คัดลอกให้บอต' },
    { repo: 'NEJGameStudio/another-rather-long-repository-name', folder: 'another-rather-long-repository-name', state: 'missing', commit: null, at: Date.now(), error: 'GitHub ไม่ให้อ่าน repo นี้: ถ้าเป็น repo ส่วนตัว ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต แล้วใส่ token ที่อ่าน repo นี้ได้' },
  ], prepared: {
    // More left out than are named: two documents first, then assets, and the count of all of them.
    'prototype-game': { at: new Date().toISOString(), commit: '0a1b2c3', state: 'ok', counts: { doc: 9, asset: 15, data: 8 }, left: { doc: 2, data: 0, asset: 61 }, skipped: [
      { path: 'docs/Design reference (very large export).pptx', why: 'ใหญ่เกิน 20 MB', kind: 'doc' },
      { path: 'docs/Broken.docx', why: 'แปลงเป็นข้อความไม่ได้: ไม่ใช่ไฟล์ zip', kind: 'doc' },
      { path: 'assets/source-art/characters/hero-turnaround-all-layers.psd', why: 'เกินเพดานของสำเนา', kind: 'asset' },
    ] },
  } } }))
  // The readiness card at its longest: every line it can show at once (a state no real app is in, and the one
  // that shows whether the card holds).
  await page.route('**/api/progress', route => route.fulfill({ json: {
    state: 'not-built', round: 12, problems: ['status.json: stage.index: ต้องไม่เกินจำนวนขั้นทั้งหมด (of)', 'history.json: ยังไม่มีแถวของรอบที่ 12'],
    worker: 'sonnet', workerName: CLAUDE_MODELS.find(m => m.value === 'sonnet')!.name, today: { rounds: 2, left: 3 }, page: 'https://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp',
    setup: { question: { round: 12, expired: false }, unfinished: { round: 11, committed: false }, rooms: { listed: 4, untold: 1, failing: 1 }, rules: ['Bash(git add:*)', 'Bash(git commit:*)', 'Bash(git push)'], who: { order: ['Admin'], missing: [{ role: 'Owner', groups: ['git.projects'] }] }, advisor: 'off', toolsIgnored: false, commits: { 'prototype-game': '0a1b2c3' } },
  } }))
  if (session) await page.context().addCookies(session)
  await page.goto(session ? '/app/' : `/app/#k=${process.env.LOOK_KEY}`)
  await expect(page.locator('.nav-item').first()).toBeAttached()
  session ??= await page.context().cookies()
  await page.evaluate(() => document.fonts.ready)
})

test.afterEach(async () => {
  await page.close()
  expect(errors, 'what the test\x27s page logged as an error').toEqual([])
})

async function settle(): Promise<void> {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

async function check(name: string, info: { project: { name: string } }): Promise<void> {
  await settle()
  const problems = await page.evaluate(lookProblems)
  await page.screenshot({ path: join(SHOTS, info.project.name, `${name}.png`), fullPage: true })
  if (PRINT) {
    mkdirSync(PRINT, { recursive: true })
    writeFileSync(join(PRINT, `${info.project.name}-${name}.txt`), (await page.evaluate(lookPrint)).join('\n') + '\n')
  }
  expect(problems, `${name} at ${info.project.name}`).toEqual([])
}

for (const nav of NAV) {
  test(`page: ${nav.id}`, async ({}, info) => {
    // Through the app's own menu, as a person goes: the link is in the page even while a phone hides the menu.
    await page.locator(`.nav-item[href$="/${nav.id}"]`).dispatchEvent('click')
    await expect(page).toHaveURL(new RegExp(`/app/${nav.id}$`))
    await check(nav.id, info)
    // And again with every part that folds opened.
    const folds = await page.locator('main details:not([open])').count()
    if (folds) {
      await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('main details').forEach(d => (d.open = true)))
      await check(`${nav.id}-open`, info)
    }
  })
}

// ADR-018 D4: the posts of a forum open for choosing, at their longest.
test('a forum\x27s posts open for choosing', async ({}, info) => {
  await page.locator('.nav-item[href$="/director"]').dispatchEvent('click')
  await settle()
  await page.getByRole('button', { name: PROGRESS.pickPosts }).first().click()
  await expect(page.locator('app-forum-picker mat-checkbox')).toHaveCount(3)
  // The click scrolled the page under its sticky title: a picture is taken from the top, as a person opens it.
  await page.evaluate(() => window.scrollTo(0, 0))
  await check('director-forum', info)
})

test('the usage page shows its chart, and a day pointed at is read out', async ({}, info) => {
  await page.locator('.nav-item[href$="/usage"]').dispatchEvent('click')
  await settle()
  await expect(page.locator('.chart-col')).toHaveCount(14)
  expect(await page.locator('.chart-bar.has').count()).toBeGreaterThan(8)
  const before = await page.locator('.readout').textContent()
  await page.locator('.chart-col').nth(3).dispatchEvent('pointerenter')
  await expect(page.locator('.readout')).not.toHaveText(before ?? '')
  await expect(page.locator('.chart-col.on')).toHaveCount(1)
  // The longest range still fits: 90 days of bars and their dates.
  await page.locator('mat-button-toggle button').last().click()
  await expect(page.locator('.chart-col')).toHaveCount(90)
  await check('usage-90-days', info)
})

// ADR-021: the bot's choices of model open, at their longest: every model Claude Code lists (14 in the made-up
// answer), each with its line and cost, the effort levels of the model chosen ("Claude Code เลือก" first), the
// advisors Claude Code's /advisor names, and the round's models with the dearer ones offered and not to be picked,
// each saying why (ADR-022 S3). An open list lies over the page by design, which the page rules above would call words
// over words, so here: the list inside the screen, each choice inside the list, and a picture to look at.
const opened = async (select: Locator, count: number, name: string, info: TestInfo) => {
  await select.click()
  await expect(page.locator('mat-option')).toHaveCount(count)
  const width = page.viewportSize()!.width
  const panel = (await page.locator('.option-panel').boundingBox())!
  expect(panel.x).toBeGreaterThanOrEqual(0)
  expect(panel.x + panel.width).toBeLessThanOrEqual(width + 1)
  // Each choice's words wrap inside the list: none is cut off at its right edge.
  const cut = await page.locator('mat-option .mdc-list-item__primary-text').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent?.slice(0, 30)))
  expect(cut, `${name} at ${info.project.name}`).toEqual([])
  await page.screenshot({ path: join(SHOTS, info.project.name, `${name}.png`), fullPage: true })
  await page.keyboard.press('Escape')
  await expect(page.locator('mat-option')).toHaveCount(0)
}

test('the bot\x27s model, effort and advisor open for choosing', async ({}, info) => {
  await page.locator('.nav-item[href$="/bot"]').dispatchEvent('click')
  await settle()
  const select = (n: number) => page.locator('main mat-select').nth(n)
  await opened(select(0), CLAUDE_MODELS.length, 'bot-models-open', info)
  // The preview's bot runs on a model that takes every level: "Claude Code เลือก" and its levels.
  const levels = CLAUDE_MODELS.find(m => m.value === 'sonnet')!.levels
  await opened(select(1), 1 + levels.length, 'bot-efforts-open', info)
  await opened(select(2), 1 + KEPT_ADVISORS.names.length, 'bot-advisors-open', info)
})

test('the round\x27s models open for choosing, the dearer ones saying why they cannot be picked', async ({}, info) => {
  await page.locator('.nav-item[href$="/director"]').dispatchEvent('click')
  await settle()
  const select = page.locator('#director-round mat-select').first()
  await select.click()
  await expect(page.locator('mat-option[aria-disabled="true"] [data-blocked]').first()).toBeVisible()
  const count = await page.locator('mat-option').count()
  await page.keyboard.press('Escape')
  await expect(page.locator('mat-option')).toHaveCount(0)
  await opened(select, count, 'director-round-models-open', info)
})

test('pop-ups: adding a person, and a room', async ({}, info) => {
  await page.locator('.nav-item[href$="/people"]').dispatchEvent('click')
  await settle()
  await page.locator('.card-head button.mdc-button').first().click()
  await expect(page.locator('mat-dialog-container')).toBeVisible()
  await check('dialog-add-person', info)
  await page.keyboard.press('Escape')
  await expect(page.locator('mat-dialog-container')).toHaveCount(0)

  await page.locator('.nav-item[href$="/channels"]').dispatchEvent('click')
  await settle()
  await page.locator('main .row .icon-action').first().click()
  await expect(page.locator('mat-dialog-container')).toBeVisible()
  await check('dialog-room', info)
  await page.keyboard.press('Escape')
  await expect(page.locator('mat-dialog-container')).toHaveCount(0)
})

// The bot running since before the memory's token was saved: the one state in which the readiness card and
// the memory card say "restart the bot" (step 5). The preview's bot is off, so no other picture shows it, nor
// the frame of a page with its two buttons of a running bot. It loads its own page again with a bot that runs.
test('the director page while the bot runs since before the token was saved', async ({}, info) => {
  await page.route('**/api/state', async route => {
    const answer = await route.fetch()
    const s = await answer.json()
    await route.fulfill({ response: answer, json: { ...s, channels: [...s.channels, ...ROOMS], channelError: null, status: { ...s.status, running: true, since: Date.now() - 2 * 86_400_000 } } })
  })
  // The frame asks for the bot's status again as soon as it opens, and takes that answer over the state's.
  await page.route('**/api/status', async route => {
    const answer = await route.fetch()
    const s = await answer.json()
    await route.fulfill({ response: answer, json: { ...s, bot: { ...s.bot, running: true, since: Date.now() - 2 * 86_400_000 } } })
  })
  await page.reload()
  await expect(page.locator('.nav-item').first()).toBeAttached()
  await page.locator('.nav-item[href$="/director"]').dispatchEvent('click')
  await expect(page).toHaveURL(/\/app\/director$/)
  await settle()
  // Steps 4 and 5 of the memory card, each under its own number.
  await expect(page.locator('app-memory-card ol.steps li')).toHaveCount(2)
  // What a picture cannot hold: that the lines are there at all (the use audit, findings 2, 6 and 34). The
  // readiness card has one line for each thing the stand-in data leaves to do, the restart among them; the
  // memory card says what GitHub answered; each room that could not be told or read has its reason under
  // its name, and the room that was read says how much.
  const ready = page.locator('app-progress-ready-card .notice')
  await expect(ready).toHaveCount(10)
  await expect(ready.filter({ hasText: PROGRESS.ready.restart })).toHaveCount(1)
  await expect(ready.filter({ hasText: PROGRESS.ready.rulesMissing(3) })).toHaveCount(1)
  await expect(ready.filter({ hasText: PROGRESS.ready.memoryRemote('refused') })).toHaveCount(1)
  await expect(ready.filter({ hasText: PROGRESS.ready.roomsFailing(1) })).toHaveCount(1)
  await expect(page.locator('app-memory-card .notice.warn')).toHaveCount(1)
  await expect(page.locator('app-memory-card .notice.warn')).toContainText('setup-memory-token.cmd')
  await expect(page.locator('app-memory-card ol.steps li').last()).toHaveText(DIRECTOR.stepRestart)
  // Only the lines that say what is wrong with a room carry data-reason; the notice choice under each picked
  // room is a line of its own (ADR-018 D5). A room the bot cannot read says so before any reading (D7).
  const reasons = page.locator('app-progress-rooms-card .pick-rows .hint[data-reason]')
  await expect(reasons).toHaveCount(5)
  // A listed room no chosen server shows comes last, with why nothing is known of it (docs/ADR-019).
  await expect(reasons.nth(4)).toContainText(PROGRESS.roomStateUnknown)
  await expect(page.locator('app-progress-rooms-card .notice.warn')).toContainText('503')
  await expect(reasons.nth(0)).toContainText('tag ที่ผู้ดูแลเท่านั้นใช้ได้')
  await expect(reasons.nth(1)).toContainText(PROGRESS.roomUnreadable)
  await expect(reasons.nth(2)).toContainText('บอตไม่มีสิทธิ์เห็นห้องนี้หรืออ่านประวัติข้อความ')
  await expect(reasons.nth(3)).toContainText('ถึงเพดาน 400 ข้อความของห้อง')
  await expect(page.locator('app-progress-rooms-card')).toContainText(PROGRESS.silent)
  await expect(page.locator('app-progress-rooms-card mat-checkbox').first()).toContainText('142')
  await check('director-bot-running', info)
})

test('the page before signing in', async ({ browser }, info) => {
  const out = await browser.newPage()
  await out.goto('/app/login')
  await expect(out.locator('.login-card')).toBeVisible()
  await out.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('details').forEach(d => (d.open = true)))
  await out.waitForLoadState('networkidle')
  const problems = await out.evaluate(lookProblems)
  await out.screenshot({ path: join(SHOTS, info.project.name, 'login.png'), fullPage: true })
  await out.close()
  expect(problems, `login at ${info.project.name}`).toEqual([])
})

// Every page one after another in one browser, through the menu as a person goes: an error a page logs only when
// another page came before it shows here. Each test above also fails on what its own page logged (afterEach);
// this used to read what all of them had logged, and so said nothing when it ran first or alone.
test('no page logged an error', async () => {
  for (const nav of NAV) {
    await page.locator(`.nav-item[href$="/${nav.id}"]`).dispatchEvent('click')
    await expect(page).toHaveURL(new RegExp(`/app/${nav.id}$`))
    await settle()
  }
  expect(errors).toEqual([])
})
