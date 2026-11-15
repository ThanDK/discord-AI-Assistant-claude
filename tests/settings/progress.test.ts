// /progress-record and /status (settings-app/lib/progress.ts, docs/HANDOFF-progress-record.md): the
// shapes of the files the bot keeps in the memory repository, and what /status says from them. The
// example files are the hand-off's own (section 9), so a shape that drifts from the agreed one fails here.
import './setup'
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempDir } from './temp'
import { withinDiscordLimits } from './setup'
import { progressFiles } from '../../settings-app/lib/memory'
import { DEEP_FILE, MAX_FILE_BYTES, assetsText, deepLink, harmless, parseFile, peopleText, reportHead, stageText, statusCard, viewOf, type Status } from '../../settings-app/lib/progress'
import { COLOR, FOOTER } from '../../settings-app/lib/notices'

const BY = '100000000000000001'
const ROOM = '200000000000000001'
const status = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  v: 1, round: 12, recordedAt: '2026-11-10T14:05:00+07:00',
  read: { from: '2026-11-08T09:00:00+07:00', to: '2026-11-10T14:00:00+07:00', rooms: 3, messages: 142 },
  stage: { id: 'prototype', name: 'ต้นแบบเล่นได้', index: 2, of: 5, criteria: [
    { text: 'ต่อสู้ได้ครบหนึ่งรอบ', done: true, sources: ['repo:game:src/combat.ts'] },
    { text: 'มีด่านเล่นได้ 3 ด่าน', done: false, sources: [] },
  ] },
  assets: [
    { kind: 'monster', label: 'Monster', unit: 'ตัว', done: 14, wip: 2, planned: 4, delta: 3 },
    { kind: 'map', label: 'แผนที่', unit: 'ด่าน', done: 2, wip: 1, planned: 0, delta: 0 },
  ],
  changes: [{ text: 'ระบบต่อสู้เล่นได้ครบหนึ่งรอบแล้ว', who: 'A', effect: 'ผ่านเกณฑ์ข้อแรกของขั้นนี้', sources: [`discord:${ROOM}/300000000000000001`] }],
  people: [{ who: 'A', doing: 'ด่านที่ 3', finished: ['ระบบต่อสู้'], blocked: 'รอตัดสินเรื่องธาตุ', next: 'บอสของด่าน 2' }, { who: 'B', doing: 'ระบบเก็บของ', finished: [], blocked: null, next: null }],
  conflicts: [{ text: 'จำนวนธาตุของ monster', sides: [{ says: '3 ธาตุ', sources: ['notes/docs/design.md'] }, { says: '4 ธาตุ', sources: [`discord:${ROOM}/300000000000000002`] }], effect: 'monster ที่ทำไปแล้ว 14 ตัวอาจต้องแก้ค่า', options: ['คง 3 ธาตุ', 'เพิ่มเป็น 4 และแก้ตารางค่า'] }],
  audit: [{ kind: 'doc-behind-code', text: 'เอกสารระบบต่อสู้ยังเป็นแบบเก่า', sources: ['notes/docs/combat.md'] }],
  risks: [{ text: 'ด่าน 2 ยังไม่มีบอส ขั้นนี้จึงยังปิดไม่ได้', sources: [`discord:${ROOM}/300000000000000003`] }],
  advice: [{ problem: 'เพิ่มธาตุกลางโปรเจกต์', text: 'ตัดสินก่อนทำชุดถัดไป', why: 'แก้ทีหลังแพงกว่า', alternatives: ['ทำต่อแล้วแก้ทีหลัง'], url: 'https://example.com/a' }],
  qa: [{ q: 'ด่าน 2 เสร็จหรือยัง', a: 'ยังไม่เสร็จ เหลือบอส', by: BY }],
  unread: [{ room: 'ห้อง ค', why: 'ปิดอยู่' }],
  unclear: [],
  next: [{ who: 'ทุกคน', text: 'ตัดสินเรื่องจำนวนธาตุ' }],
  log: 'notes/progress/log/2026-11-10-0012.md',
  ...over,
})
const text = (v: unknown) => JSON.stringify(v)
const ok = (over: Record<string, unknown> = {}): Status => {
  const r = parseFile('status', text(status(over)))
  if ('problems' in r) throw new Error(r.problems.join(' · '))
  return r.data
}
const problems = (kind: Parameters<typeof parseFile>[0], v: unknown): string[] => {
  const r = parseFile(kind, typeof v === 'string' ? v : text(v))
  return 'problems' in r ? r.problems : []
}
const without = (o: Record<string, unknown>, key: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key))

describe('status.json', () => {
  test('the hand-off\'s example is taken as it is', () => expect(ok().round).toBe(12))

  test('every list may be empty, and the first round has no earlier point and no differences', () => {
    const first = ok({ round: 1, read: { from: null, to: '2026-11-10T14:00:00+07:00', rooms: 1, messages: 0 }, stage: null, assets: [{ kind: 'monster', label: 'Monster', unit: 'ตัว', done: 3, wip: 0, planned: 0, delta: null }],
      changes: [], people: [], conflicts: [], audit: [], risks: [], advice: [], qa: [], unread: [], unclear: [], next: [], log: 'notes/progress/log/2026-11-10-0001.md' })
    expect(first.stage).toBeNull()
    expect(first.assets[0].delta).toBeNull()
  })

  test('a list left out is refused, by name: the report writes "ไม่มี" from a list that is there and empty', () => {
    for (const key of ['changes', 'people', 'conflicts', 'audit', 'risks', 'advice', 'qa', 'unread', 'unclear', 'next', 'assets', 'stage', 'read', 'log', 'round', 'recordedAt', 'v']) {
      expect(`${key}: ${problems('status', without(status(), key)).some(p => p.startsWith(`${key}:`))}`).toBe(`${key}: true`)
    }
  })

  test('a field nobody agreed, a wrong kind of value and a number that cannot be: each refused with the field named', () => {
    expect(problems('status', status({ mood: 'good' }))[0]).toContain('mood')
    expect(problems('status', status({ round: '12' }))[0]).toStartWith('round:')
    expect(problems('status', status({ round: 0 }))[0]).toStartWith('round:')
    expect(problems('status', status({ recordedAt: 'yesterday' }))[0]).toStartWith('recordedAt:')
    expect(problems('status', status({ assets: [{ kind: 'monster', label: 'Monster', unit: 'ตัว', done: -1, wip: 0, planned: 0, delta: 0 }] }))[0]).toStartWith('assets.0.done:')
    expect(problems('status', status({ stage: { id: 'x', name: 'x', index: 6, of: 5, criteria: [] } }))[0]).toStartWith('stage.index:')
    expect(problems('status', status({ log: '../../CLAUDE.md' }))[0]).toStartWith('log:')
    expect(problems('status', status({ qa: [{ q: 'x', a: 'y', by: 'A' }] }))[0]).toStartWith('qa.0.by:')
    expect(problems('status', status({ advice: [{ problem: 'x', text: 'x', why: 'x', alternatives: [], url: 'javascript:alert(1)' }] }))[0]).toStartWith('advice.0.url:')
    expect(problems('status', status({ conflicts: [{ text: 'x', sides: [{ says: 'only one', sources: [] }], effect: 'x', options: [] }] }))[0]).toStartWith('conflicts.0.sides:')
  })

  test('a count that went down is a negative difference, not an error', () => {
    expect(ok({ assets: [{ kind: 'monster', label: 'Monster', unit: 'ตัว', done: 13, wip: 0, planned: 0, delta: -1 }] }).assets[0].delta).toBe(-1)
  })

  test('advice: three at most, as the hand-off limits a round', () => {
    const one = { problem: 'x', text: 'x', why: 'x', alternatives: [], url: 'https://example.com/' }
    expect(problems('status', status({ advice: [one, one, one, one] }))[0]).toStartWith('advice:')
  })

  test('not JSON, and many things wrong at once: said shortly, and the file\'s own text is not repeated', () => {
    expect(problems('status', '{ not json')).toEqual(['ไฟล์ไม่ใช่ JSON ที่อ่านได้'])
    const many = problems('status', { secret: 'github_pat_shouldnotshow' })
    expect(many.length).toBe(6)
    expect(many[5]).toStartWith('และอีก ')
    expect(many.join(' ')).not.toContain('github_pat_shouldnotshow')
  })
})

describe('the other files', () => {
  const assets = { v: 1, kinds: [{ id: 'monster', label: 'Monster', unit: 'ตัว' }], items: [{ id: 'monster-slime', name: 'Slime', kind: 'monster', state: 'done', source: 'repo:game:assets/slime.png', firstSeen: 9 }] }
  test('assets.json: the example; a kind nobody listed, a state that is not one of three, and an id used twice are refused', () => {
    expect(problems('assets', assets)).toEqual([])
    expect(problems('assets', { ...assets, items: [{ ...assets.items[0], kind: 'boss' }] })[0]).toStartWith('items.0.kind:')
    expect(problems('assets', { ...assets, items: [{ ...assets.items[0], state: 'finished' }] })[0]).toStartWith('items.0.state:')
    expect(problems('assets', { ...assets, items: [assets.items[0], assets.items[0]] })[0]).toStartWith('items.1.id:')
    expect(problems('assets', { ...assets, items: [without(assets.items[0], 'source')] })[0]).toStartWith('items.0.source:')
  })

  test('cursor.json: rooms by Discord id, repos by the commit read', () => {
    const cursor = { v: 1, round: 12, rooms: { [ROOM]: { lastMessage: '300000000000000009', at: '2026-11-10T14:00:00+07:00' } }, repos: { game: { commit: '0a1b2c3d4e5f' } } }
    expect(problems('cursor', cursor)).toEqual([])
    expect(problems('cursor', { ...cursor, rooms: { general: cursor.rooms[ROOM] } }).length).toBeGreaterThan(0)
    expect(problems('cursor', { ...cursor, repos: { game: { commit: 'main' } } })[0]).toStartWith('repos.game.commit:')
    expect(problems('cursor', { ...cursor, rooms: {}, repos: {} })).toEqual([])
  })

  test('history.json: one row a round, with the count of each kind', () => {
    const history = { v: 1, rounds: [{ round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 3, assets: { monster: 11, map: 2 } }, { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: null }, criteriaDone: 0, assets: {} }] }
    expect(problems('history', history)).toEqual([])
    expect(problems('history', { ...history, rounds: [{ ...history.rounds[0], assets: { monster: -1 } }] })[0]).toStartWith('rounds.0.assets.monster:')
  })

  test('stages.json: the list a person agreed, with who and where they said so', () => {
    const stages = { v: 1, agreed: { by: BY, at: '2026-11-10T14:00:00+07:00', source: `discord:${ROOM}/300000000000000004` }, stages: [{ id: 'idea', name: 'วางแนวคิด', criteria: ['มีเอกสารออกแบบ'] }, { id: 'prototype', name: 'ต้นแบบเล่นได้', criteria: ['ต่อสู้ได้ครบหนึ่งรอบ'] }] }
    expect(problems('stages', stages)).toEqual([])
    expect(problems('stages', without(stages, 'agreed'))[0]).toStartWith('agreed:')
    expect(problems('stages', { ...stages, stages: [] })[0]).toStartWith('stages:')
    expect(problems('stages', { ...stages, agreed: { ...stages.agreed, by: 'the bot' } })[0]).toStartWith('agreed.by:')
  })
})

describe('what /status says', () => {
  const NOW = Date.parse('2026-11-11T10:00:00+07:00')
  const REPO = 'ThanDK/memory'
  const shown = (v: Parameters<typeof statusCard>[0]) => statusCard(v, { repo: REPO, now: NOW })
  const field = (m: ReturnType<typeof shown>, name: string) => m.embeds[0].fields?.find(f => f.name === name)?.value

  test('a recorded round: the stage, what there is, who is doing what, when, which round, and the deep version', () => {
    const m = shown({ state: 'ok', status: ok(), pending: false })
    expect(field(m, 'ตอนนี้เกมอยู่ขั้น')).toBe('ต้นแบบเล่นได้ (ขั้น 2 จาก 5)\nผ่านเกณฑ์ของขั้นนี้ 1 จาก 2 ข้อ · ที่ยังขาด: มีด่านเล่นได้ 3 ด่าน')
    expect(field(m, 'ของที่มีแล้ว')).toBe('• Monster: เสร็จ 14 ตัว (+3) · กำลังทำ 2 · วางแผนไว้อีก 4\n• แผนที่: เสร็จ 2 ด่าน (เท่าเดิม) · กำลังทำ 1')
    expect(field(m, 'ใครทำอะไรอยู่')).toBe('• A: ด่านที่ 3 · ติด: รอตัดสินเรื่องธาตุ\n• B: ระบบเก็บของ · ไม่ติดอะไร')
    expect(m.embeds[0].title).toBe('📊 ความคืบหน้าล่าสุด · รอบที่ 12')
    expect(m.embeds[0].description).toBe(`บันทึกเมื่อ <t:${Date.parse('2026-11-10T14:05:00+07:00') / 1000}:f> (<t:${Date.parse('2026-11-10T14:05:00+07:00') / 1000}:R>)`)
    expect(field(m, 'ฉบับลึก')).toBe(`https://github.com/${REPO}/blob/main/${DEEP_FILE}`)
    expect(m.embeds[0].footer.text).toBe(FOOTER.command)
    expect(m.embeds[0].color).toBe(COLOR.info)
    withinDiscordLimits(m)
  })

  test('a question waiting: it says which round waits, on top of the last one recorded', () => {
    expect(shown({ state: 'ok', status: ok(), pending: true }).embeds[0].description).toContain('รอบที่ 13 รอคำตอบอยู่')
    expect(shown({ state: 'never', pending: true }).embeds[0].description).toContain('รอบที่ 1 รอคำตอบอยู่')
  })

  test('nothing recorded, no memory set up, a file that cannot be read: each said plainly, with what to do', () => {
    const never = shown({ state: 'never', pending: false })
    expect(never.embeds[0].title).toContain('ยังไม่เคยบันทึก')
    expect(never.embeds[0].description).toContain('/progress-record')
    expect(field(never, 'ฉบับลึก (มีหลังบันทึกรอบแรก)')).toBe(deepLink(REPO))
    const none = shown({ state: 'no-memory' })
    expect(none.embeds[0].description).toContain('เตรียม repo memory')
    expect(none.embeds[0].color).toBe(COLOR.warn)
    const broken = shown({ state: 'broken', problems: ['round: ต้องเป็นตัวเลข'], pending: false })
    expect(field(broken, 'ที่ผิด')).toBe('• round: ต้องเป็นตัวเลข')
    expect(field(broken, 'ฉบับลึก')).toBe(deepLink(REPO))
    for (const m of [never, none, broken]) withinDiscordLimits(m)
  })

  test('an empty heading says "ไม่มี", the first round says so, and a stage not agreed yet is not invented', () => {
    const m = shown({ state: 'ok', status: ok({ stage: null, assets: [], people: [] }), pending: false })
    expect(field(m, 'ตอนนี้เกมอยู่ขั้น')).toBe('ยังไม่ได้ตกลงรายการขั้นของเกม')
    expect(field(m, 'ของที่มีแล้ว')).toBe('ไม่มี')
    expect(field(m, 'ใครทำอะไรอยู่')).toBe('ไม่มี')
    expect(assetsText(ok({ assets: [{ kind: 'monster', label: 'Monster', unit: 'ตัว', done: 3, wip: 0, planned: 0, delta: null }] }).assets)).toBe('• Monster: เสร็จ 3 ตัว (รอบแรก)')
    expect(assetsText(ok({ assets: [{ kind: 'monster', label: 'Monster', unit: 'ตัว', done: 13, wip: 0, planned: 0, delta: -1 }] }).assets)).toBe('• Monster: เสร็จ 13 ตัว (-1)')
    expect(stageText(ok({ stage: { id: 'x', name: 'ขั้นแรก', index: 1, of: 3, criteria: [{ text: 'a', done: true, sources: [] }] } }).stage)).toBe('ขั้นแรก (ขั้น 1 จาก 3)\nผ่านเกณฑ์ของขั้นนี้ 1 จาก 1 ข้อ · ครบแล้ว')
  })

  test('more than five under a heading: five, and how many more; the longest file allowed still fits Discord', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ who: `คนที่ ${i + 1}`, doing: 'ก'.repeat(400), finished: [], blocked: 'ข'.repeat(400), next: null }))
    const kinds = Array.from({ length: 50 }, (_, i) => ({ kind: `k${i}`, label: 'ช'.repeat(80), unit: 'ห'.repeat(80), done: 999_999, wip: 999_999, planned: 999_999, delta: 999_999 }))
    const criteria = Array.from({ length: 50 }, () => ({ text: 'ค'.repeat(400), done: false, sources: [] }))
    const big = ok({ people: many, assets: kinds, stage: { id: 'x', name: 'น'.repeat(80), index: 1, of: 50, criteria } })
    expect(peopleText(big.people).split('\n').length).toBe(6)
    expect(peopleText(big.people)).toEndWith('และอีก 45 ข้อในฉบับลึก')
    const m = shown({ state: 'ok', status: big, pending: true })
    withinDiscordLimits(m)
    withinDiscordLimits(shown({ state: 'broken', problems: Array.from({ length: 6 }, () => 'x'.repeat(200)), pending: true }))
  })

  // The file is written by the bot from what people typed on Discord.
  test('text from the file cannot ping anyone, open a link or bring its own formatting, and never reaches the line outside the card', () => {
    const evil = '@everyone [คลิก](https://evil.example/x) **bold** `code`\n# heading <@100000000000000001> https://evil.example/y'
    const s = ok({ people: [{ who: evil.slice(0, 80), doing: evil, finished: [], blocked: evil, next: null }], assets: [{ kind: 'monster', label: evil.slice(0, 80), unit: '@here', done: 1, wip: 0, planned: 0, delta: 0 }],
      stage: { id: 'x', name: evil.slice(0, 80), index: 1, of: 1, criteria: [{ text: evil, done: false, sources: [] }] } })
    const m = shown({ state: 'ok', status: s, pending: false })
    const all = [field(m, 'ตอนนี้เกมอยู่ขั้น'), field(m, 'ของที่มีแล้ว'), field(m, 'ใครทำอะไรอยู่')].join('\n')
    expect(all).not.toMatch(/@everyone|@here|<@\d|\]\(|https?:\/\/|\*\*|`/)
    expect(all).toContain(`@${String.fromCharCode(0x200b)}everyone`)
    expect(m.content).toBe('📊 ความคืบหน้าล่าสุด · รอบที่ 12')
    expect(m.allowed_mentions).toEqual({ parse: [] })
    expect(harmless('a\n\nb   c')).toBe('a b c')
    expect(harmless('x'.repeat(500)).length).toBe(160)
    // The only address in the card is the app's own, built from the setting.
    expect(JSON.stringify(m).match(/https?:\/\/[^"\\ ]+/g)).toEqual([deepLink(REPO)])
  })
})

describe('the two files, read from a folder on this PC', () => {
  const dir = tempDir('progress-clone-')
  const file = (name: string) => join(dir, 'notes', 'progress', name)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test('nothing there, both there, a folder where the file should be, a file over the limit', () => {
    expect(progressFiles(dir)).toEqual({ state: 'never', pending: false })
    mkdirSync(join(dir, 'notes', 'progress'), { recursive: true })
    writeFileSync(file('status.json'), text(status()))
    writeFileSync(file('questions.md'), '# รอบที่ 13\n1. ...\n')
    expect(progressFiles(dir)).toMatchObject({ state: 'ok', pending: true, status: { round: 12 } })
    writeFileSync(file('questions.md'), '\n')
    expect(progressFiles(dir)).toMatchObject({ state: 'ok', pending: false })
    rmSync(file('status.json'))
    mkdirSync(file('status.json'))
    expect(progressFiles(dir)).toEqual({ state: 'never', pending: false })
    rmSync(file('status.json'), { recursive: true })
    writeFileSync(file('status.json'), ' '.repeat(MAX_FILE_BYTES + 1))
    expect(progressFiles(dir).state).toBe('broken')
    writeFileSync(file('status.json'), '{"v":2}')
    expect(progressFiles(dir)).toMatchObject({ state: 'broken' })
  })
})

describe('the two files of the clone, as text', () => {
  test('no status file: never recorded; with a questions file that has something in it, a round is waiting', () => {
    expect(viewOf(null, null)).toEqual({ state: 'never', pending: false })
    expect(viewOf(null, '# รอบที่ 1\n1. ...')).toEqual({ state: 'never', pending: true })
    expect(viewOf(null, '  \n')).toEqual({ state: 'never', pending: false })
  })
  test('a status file that is right, wrong, or too big to be one', () => {
    expect(viewOf(text(status()), '')).toMatchObject({ state: 'ok', pending: false })
    expect(viewOf(text(status()), 'x')).toMatchObject({ state: 'ok', pending: true })
    expect(viewOf('{', null)).toEqual({ state: 'broken', problems: ['ไฟล์ไม่ใช่ JSON ที่อ่านได้'], pending: false })
    expect(viewOf('too-big', 'too-big')).toEqual({ state: 'broken', problems: [`ไฟล์ใหญ่เกิน ${MAX_FILE_BYTES / 1024} KB`], pending: true })
  })
})

// The use audit of 2026-11-14, finding 15: /status read status.json by its shape alone, so a round the app
// had refused (its files disagree) showed as a normal card with the refused numbers. The app's report file is
// the one authority for "the app accepted this round".
describe('a round the app refused is shown to nobody', () => {
  const refused = (round: number | string, n = 2) => `round: ${round}\nstate: not built\nproblems:\n${Array.from({ length: n }, (_, i) => `- status.json: ข้อ ${i + 1}`).join('\n')}\n---\nข้อความแจ้งของแอป รอบที่ 12\n`
  const built = (round: number) => `round: ${round}\nstate: built\n---\n**บันทึกความคืบหน้า รอบที่ ${round}**\n- ไม่ใช่ปัญหา\n`
  test('the report says not built for this very round: not checked, with how many points and none of the numbers', () => {
    expect(viewOf(text(status()), '', refused(12, 3))).toEqual({ state: 'unchecked', round: 12, problems: 3, pending: false })
    expect(viewOf(text(status()), 'x', refused(12))).toEqual({ state: 'unchecked', round: 12, problems: 2, pending: true })
  })
  test('a report that is built, of another round, of no round, or not there: the round is shown as before', () => {
    for (const report of [built(12), refused(11), refused('?'), null, '', 'not a report']) expect(viewOf(text(status()), '', report).state).toBe('ok')
    // A list under the line of a built summary is the summary's own, not problems.
    expect(reportHead(built(12))).toEqual({ round: 12, built: true, problems: [] })
    expect(reportHead(refused(12, 2))).toEqual({ round: 12, built: false, problems: ['status.json: ข้อ 1', 'status.json: ข้อ 2'] })
    expect(reportHead(refused('?', 1))).toEqual({ round: null, built: false, problems: ['status.json: ข้อ 1'] })
    expect(reportHead('x')).toBe(null)
  })
  test('a file that is not the shape stays "cannot be read": the two are different things to do', () => {
    expect(viewOf('{', '', refused(12)).state).toBe('broken')
  })
  test('the card: a warning with the round, the count and what to do; no stage, no count of things, no name from the file', () => {
    const m = statusCard({ state: 'unchecked', round: 12, problems: 3, pending: false }, { repo: 'ThanDK/memory', now: Date.parse('2026-11-11T10:00:00+07:00') })
    expect(m.embeds[0].title).toBe('📊 รอบที่ 12 ยังไม่ผ่านการตรวจ')
    expect(m.embeds[0].color).toBe(COLOR.warn)
    expect(m.embeds[0].description).toContain('พบ 3 จุดที่ไฟล์ข้อมูลไม่ตรงกัน จึงยังไม่แสดงตัวเลขของรอบนี้')
    expect(m.embeds[0].description).toContain('หน้า Director')
    expect(m.embeds[0].fields).toEqual([{ name: 'ฉบับลึก (ยังเป็นของรอบก่อนหน้า)', value: deepLink('ThanDK/memory') }])
    expect(JSON.stringify(m)).not.toMatch(/Monster|ต้นแบบเล่นได้|ใครทำอะไรอยู่|ของที่มีแล้ว/)
    withinDiscordLimits(m)
    // A round after it that waits for an answer is still said.
    expect(statusCard({ state: 'unchecked', round: 12, problems: 1, pending: true }, { repo: 'ThanDK/memory', now: 0 }).embeds[0].description).toContain('รอบที่ 13 รอคำตอบอยู่')
  })
  test('read from the folders: the report in the bot\'s folder decides, and one over the size limit is not taken', () => {
    const home = tempDir('progress-home-')
    const clone = join(home, 'repos', 'memory')
    mkdirSync(join(clone, 'notes', 'progress'), { recursive: true })
    mkdirSync(join(home, '.claude'), { recursive: true })
    writeFileSync(join(clone, 'notes', 'progress', 'status.json'), text(status()))
    expect(progressFiles(clone, home).state).toBe('ok')
    writeFileSync(join(home, '.claude', 'progress-report.md'), refused(12))
    expect(progressFiles(clone, home)).toEqual({ state: 'unchecked', round: 12, problems: 2, pending: false })
    // Asked without the bot's folder, as before the report was read: the two files alone.
    expect(progressFiles(clone).state).toBe('ok')
    writeFileSync(join(home, '.claude', 'progress-report.md'), refused(12) + ' '.repeat(MAX_FILE_BYTES))
    expect(progressFiles(clone, home).state).toBe('ok')
    rmSync(home, { recursive: true, force: true })
  })
})

// The dry run of 2026-11-14 with a real model (Fable's audit of its result): what the shapes let through.
describe('what a real round got past the shapes', () => {
  test('who is a name people in the room know, never a bare Discord id (the summary printed "(100000000000000001)")', () => {
    const change = (who: string) => status({ changes: [{ text: 'เพิ่มชนิด asset ใหม่', who, effect: 'เข้าการนับ', sources: ['answer:300000000000000131'] }] })
    expect(problems('status', change('100000000000000001'))[0]).toStartWith('changes.0.who:')
    expect(problems('status', change('A'))).toEqual([])
    expect(problems('status', change('ทีม 2'))).toEqual([])
    expect(problems('status', status({ people: [{ who: '100000000000000002', doing: 'x', finished: [], blocked: null, next: null }] }))[0]).toStartWith('people.0.who:')
    expect(problems('status', status({ next: [{ who: '100000000000000002', text: 'x' }] }))[0]).toStartWith('next.0.who:')
    // Who answered a question stays an id: the app prints the answer, not the id.
    expect(problems('status', status())).toEqual([])
  })
  // The use audit, finding 22: an answer names its message, so the app can hold a room's point before it.
  test('an answer names the message that gave it, as answer:<message id>; a round before this rule has none and is still the shape', () => {
    const qa = (source?: unknown) => status({ qa: [{ q: 'x', a: 'y', by: BY, ...(source === undefined ? {} : { source }) }] })
    expect(problems('status', qa('answer:300000000000000131'))).toEqual([])
    expect(problems('status', qa())).toEqual([])
    for (const bad of ['300000000000000131', 'discord:1/300000000000000131', 'answer:12', 'answer:', 5]) expect(`${bad}: ${problems('status', qa(bad))[0]?.startsWith('qa.0.source:')}`).toBe(`${bad}: true`)
  })
  test('every stage a person agreed has at least one thing it needs: a stage with none can never be measured', () => {
    const stages = { v: 1, agreed: { by: BY, at: '2026-11-10T14:00:00+07:00', source: 'answer:300000000000000111' }, stages: [{ id: 'idea', name: 'วางแนวคิด', criteria: ['มีเอกสารออกแบบ'] }, { id: 'complete', name: 'เล่นได้ครบเกม', criteria: [] }] }
    expect(problems('stages', stages)[0]).toStartWith('stages.1.criteria:')
    expect(problems('stages', { ...stages, stages: [stages.stages[0]] })).toEqual([])
  })
  test('the messages read are counted room by room: ids of rooms, counts that are numbers', () => {
    const read = { from: null, to: '2026-11-10T14:00:00+07:00', rooms: 2, messages: 7 }
    expect(problems('status', status({ read: { ...read, byRoom: { [ROOM]: 4, '200000000000000002': 3 } } }))).toEqual([])
    expect(problems('status', status({ read: { ...read, byRoom: { general: 4 } } })).length).toBeGreaterThan(0)
    expect(problems('status', status({ read: { ...read, byRoom: { [ROOM]: -1 } } }))[0]).toStartWith('read.byRoom.')
    // A file of a round before this rule has no tally and is still the shape.
    expect(problems('status', status({ read }))).toEqual([])
  })
})
