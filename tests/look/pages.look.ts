// Every page of the app, opened in a real browser at each screen size of playwright.config.ts, and measured
// for what a person would see as broken (lint.ts). Each page also leaves a full-length picture in
// tests/look/shots/<size>/, for a person or an AI to look at: a wide page shrunk into a small browser pane
// hides exactly the kind of fault this is for.
/* eslint-disable no-empty-pattern -- Playwright reads a test's first parameter as the list of what it wants, so "nothing" has to be written {} */
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NAV } from '../../settings-app/web/src/app/core/i18n/text'
import { lookPrint, lookProblems } from './lint'

const SHOTS = join(__dirname, 'shots')
// LOOK_PRINT=<folder>: also write what lookPrint() measures, to compare two builds (compare.ts).
const PRINT = process.env.LOOK_PRINT

// The preview has no Discord behind it, so it knows no rooms. These stand in for them: one open with a time
// limit, one closed and open to everyone, one not in the list yet.
const ROOMS = [
  { id: '200000000000000001', name: 'general', category: 'Text', enabled: true, allowFrom: ['100000000000000002'], openUntil: Date.now() + 42 * 60_000, openBy: '100000000000000001' },
  { id: '200000000000000002', name: 'dev-room', category: 'Text', enabled: true, allowFrom: [], openUntil: null },
  { id: '200000000000000003', name: 'random', category: 'Voice', enabled: false, allowFrom: [] },
]

let page: Page
const errors: string[] = []

test.beforeAll(async ({ browser }, info) => {
  mkdirSync(join(SHOTS, info.project.name), { recursive: true })
  page = await browser.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => {
    // A 401 before signing in is the app asking who this is.
    if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text())
  })
  await page.route('**/api/state', async route => {
    const answer = await route.fetch()
    await route.fulfill({ response: answer, json: { ...(await answer.json()), channels: ROOMS, channelError: null } })
  })
  // The director page's cards of /progress-record: the preview has no Discord, no game repository and no
  // round, so each card would be empty. These stand in: a forum and a room listed, one repository ready and
  // one that failed, and a round whose data file was wrong (the longest the state card gets).
  await page.route('**/api/progress/rooms', route => route.fulfill({ json: { error: null, rooms: [
    { id: '200000000000000001', name: 'general', category: 'Text', kind: 'text', listed: true, told: true },
    { id: '200000000000000004', name: 'share-zone', category: 'งานศิลป์และเอกสารของทีมทั้งหมด', kind: 'forum', listed: true, told: false },
    { id: '200000000000000002', name: 'dev-room-with-a-rather-long-name-for-a-phone', category: 'Text', kind: 'text', listed: false, told: false },
  ] } }))
  // The longest the readiness card and the repository card get: a repository ready with files left out,
  // one that failed, a room not told, a role that has the command but not the git group, a round waiting.
  await page.route('**/api/game-repos', route => route.fulfill({ json: { workspace: 'coordinator', token: false, safe: true, preparing: false, repos: [
    { repo: 'NEJGameStudio/prototype-game', folder: 'prototype-game', state: 'ready', commit: '0a1b2c3', at: Date.now(), error: null, note: 'repo นี้มีไฟล์คำสั่งของ AI 3 จุด (CLAUDE.md, AGENTS.md, โฟลเดอร์ .claude หรือ .agents): แอปไม่คัดลอกให้บอต' },
    { repo: 'NEJGameStudio/another-rather-long-repository-name', folder: 'another-rather-long-repository-name', state: 'missing', commit: null, at: Date.now(), error: 'GitHub ไม่ให้อ่าน repo นี้: ถ้าเป็น repo ส่วนตัว ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต แล้วใส่ token ที่อ่าน repo นี้ได้' },
  ], prepared: {
    'prototype-game': { at: new Date().toISOString(), commit: '0a1b2c3', state: 'ok', counts: { doc: 9, asset: 15, data: 8 }, skipped: [
      { path: 'docs/Design reference (very large export).pptx', why: 'ใหญ่เกิน 20 MB' },
      { path: 'docs/Broken.docx', why: 'แปลงเป็นข้อความไม่ได้: ไม่ใช่ไฟล์ zip' },
    ] },
  } } }))
  await page.route('**/api/progress', route => route.fulfill({ json: {
    state: 'not-built', round: 12, problems: ['status.json: stage.index: ต้องไม่เกินจำนวนขั้นทั้งหมด (of)', 'history.json: ยังไม่มีแถวของรอบที่ 12'],
    worker: 'sonnet', today: { rounds: 2, left: 3 }, page: 'https://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp',
    setup: { question: { round: 12, expired: false }, rooms: { listed: 2, untold: 1 }, who: { order: ['Admin'], missing: [{ role: 'Owner', groups: ['git.projects'] }] }, advisor: 'off', toolsIgnored: false, commits: { 'prototype-game': '0a1b2c3' } },
  } }))
  await page.goto(`/app/#k=${process.env.LOOK_KEY}`)
  await expect(page.locator('.nav-item').first()).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
})

test.afterAll(async () => {
  await page.close()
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

test('no page logged an error', () => {
  expect(errors).toEqual([])
})
