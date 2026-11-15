// Three pages on a phone, 375 px wide (ADR-020 E8). What a person needs first stays on the screen: the director
// page's cards one press away, the cost beside the date in the usage page's daily table, and the end of a
// workspace's path, which tells two workspaces under one folder apart. Read from the pages' own files, as
// role-draft.test.ts reads the role page; the look check (bun run look) is what sees them drawn.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { USAGE } from '../../settings-app/web/src/app/core/i18n/usage'

const page = (path: string) => readFileSync(join(import.meta.dir, '../../settings-app/web/src/app/features', path), 'utf8')

describe('the director page', () => {
  const ts = page('director/director-page.ts')
  test('opens with a list of its cards, each named by the card\'s own title', () => {
    const nav = ts.indexOf('<nav class="jump-list"')
    expect(nav).toBeGreaterThan(-1)
    expect(nav).toBeLessThan(ts.indexOf('<app-progress-ready-card'))
    for (const label of ['DIRECTOR.memoryTitle', 'PROGRESS.reposTitle', 'PROGRESS.groupTitle', 'PROGRESS.roomsTitle', 'PROGRESS.stateTitle']) expect(ts).toContain(`label: ${label} }`)
  })
  test('every card in the list is on the page under that id, and a press scrolls to it', () => {
    const ids = [...ts.matchAll(/\{ id: '([\w-]+)', label:/g)].map(m => m[1])
    expect(ids).toEqual(['director-memory', 'director-repos', 'director-round', 'director-rooms', 'director-state'])
    for (const id of ids) expect(ts).toContain(` id="${id}"`)
    expect(ts).toContain('(click)="jump(j.id)"')
    expect(ts).toContain('card.scrollIntoView(')
    // Not a link: under /app/ a bare #fragment leaves the page.
    expect(ts).not.toMatch(/href="#/)
  })
})

describe('the usage page\'s daily table', () => {
  test('the cost is the second column, in the heading and in every row, so it stays beside the date', () => {
    expect(USAGE.dailyHead.slice(0, 2)).toEqual(['วันที่', 'ค่าประมาณ'])
    const row = page('usage/usage-page.html').match(/@for \(d of newestFirst\(\); track d\.day\) \{\s*<tr>(.*?)<\/tr>/s)?.[1] ?? ''
    const cells = [...row.matchAll(/<td>\{\{ (.*?) \}\}<\/td>/g)].map(m => m[1])
    expect(cells.length).toBe(USAGE.dailyHead.length)
    expect(cells.slice(0, 2)).toEqual(['dayLabel(d.day)', 'usd(d.usd)'])
  })
  test('the table is one of numbers, whose first column the shared style keeps in view while it scrolls', () => {
    expect(page('usage/usage-page.html')).toMatch(/<summary><b>\{\{ t\.daily \}\}<\/b><\/summary>[\s\S]*?<table class="table nums">/)
    const shared = readFileSync(join(import.meta.dir, '../../settings-app/web/src/styles/_pieces.scss'), 'utf8')
    expect(shared).toContain('table.nums th:first-child, table.nums td:first-child { position: sticky; left: 0;')
  })
})

describe('the workspaces page', () => {
  test('a workspace\'s path is shown whole, not cut at its end', () => {
    const html = page('workspaces/workspaces-page.html')
    expect(html).toContain('<div class="sub mono">{{ x.line }}</div>')
    expect(html).not.toMatch(/one-line[^>]*>\{\{ x\.line \}\}/)
  })
})
