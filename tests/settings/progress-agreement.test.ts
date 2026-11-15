// The files of a round agree with each other (lib/progress-report.ts disagreements; audit of 2026-11-14,
// M4, and ADR-015 decision 4). The same fact is written in several files; a report built from files that
// disagree shows one number in one place and another elsewhere. Each disagreement is named by its field,
// for the bot to put right in the same round, and "done" means the file is in the app's own ledger.
import './setup'
import { describe, expect, test } from 'bun:test'
import { CLOCK_SLACK_MS, disagreements, readData, readingOf, roomsFileOf, type Data, type HistoryRows } from '../../settings-app/lib/progress-report'
import { Ledger, localIso } from '../../settings-app/lib/progress'

const AT = '2026-11-14T20:00:00+07:00'
const status = (change: (s: any) => void = () => {}) => {
  const s: any = {
    v: 1, round: 2, recordedAt: AT, read: { from: AT, to: AT, rooms: 1, messages: 3, byRoom: { '200000000000000001': 3 } },
    stage: { id: 'idea', name: 'วางแนวคิด', index: 1, of: 2, criteria: [{ text: 'มีเอกสารบอกว่าเกมเล่นยังไง', done: true, sources: ['repo:game-test:docs/GDD.md'] }] },
    assets: [{ kind: 'character', label: 'ตัวละคร', unit: 'ตัว', done: 1, wip: 0, planned: 1, delta: 1 }],
    changes: [], people: [], conflicts: [], audit: [], risks: [], advice: [], qa: [], unread: [], unclear: [], next: [],
    log: 'notes/progress/log/2026-11-14-0002.md',
  }
  change(s)
  return JSON.stringify(s)
}
const ASSETS = JSON.stringify({ v: 1, kinds: [{ id: 'character', label: 'ตัวละคร', unit: 'ตัว' }], items: [
  { id: 'goblin', name: 'Goblin', kind: 'character', state: 'done', source: 'repo:game-test:assets/sprites/characters/Goblin.png', firstSeen: 2 },
  { id: 'artist', name: 'Artist', kind: 'character', state: 'planned', source: 'discord:200000000000000001/300000000000000001', firstSeen: 2 },
] })
const HISTORY = JSON.stringify({ v: 1, rounds: [
  { round: 1, at: '2026-11-11T20:25:00+07:00', stage: { index: 1 }, criteriaDone: 0, assets: {} },
  { round: 2, at: AT, stage: { index: 1 }, criteriaDone: 1, assets: { character: 1 } },
] })
const STAGES = JSON.stringify({ v: 1, agreed: { by: '100000000000000001', at: AT, source: 'answer:300000000000000009' }, stages: [{ id: 'idea', name: 'วางแนวคิด', criteria: ['มีเอกสารบอกว่าเกมเล่นยังไง'] }, { id: 'prototype', name: 'ต้นแบบเล่นได้', criteria: ['เล่นวงหลักได้'] }] })
const LEDGER = Ledger.parse({ v: 1, repos: { 'game-test': { repo: 'ThanDK/game-test', commit: '8f609db', at: AT, files: {
  'assets/sprites/characters/Goblin.png': { sha: 'a'.repeat(40), size: 33, image: { type: 'png', width: 64, height: 32 }, first: { commit: '8f609db', at: AT }, changed: { commit: '8f609db', at: AT } },
} } } })

function data(o: { status?: string; assets?: string | null; history?: string | null; stages?: string | null } = {}): Data {
  const r = readData({ status: o.status ?? status(), assets: o.assets === undefined ? ASSETS : o.assets, history: o.history === undefined ? HISTORY : o.history, stages: o.stages === undefined ? STAGES : o.stages, cursor: null })
  if ('problems' in r) throw new Error(r.problems.join('\n'))
  return r.data
}

describe('the files of a round agree', () => {
  test('files that agree: nothing to say', () => {
    expect(disagreements(data(), LEDGER)).toEqual([])
  })
  test('a count in status.json that is not what assets.json holds is named by its field', () => {
    const p = disagreements(data({ status: status(s => { s.assets[0].done = 3; s.assets[0].delta = 3 }) }), LEDGER)
    expect(p.some(x => x.startsWith('status.json: assets.0.done (character) เป็น 3 แต่ assets.json มี 1 ชิ้น'))).toBe(true)
  })
  test('a kind that assets.json has and status.json leaves out is named', () => {
    const assets = JSON.parse(ASSETS)
    assets.kinds.push({ id: 'card', label: 'การ์ดในเกม', unit: 'ใบ' })
    assets.items.push({ id: 'card-1', name: 'Card', kind: 'card', state: 'wip', source: 'discord:200000000000000001/300000000000000002', firstSeen: 2 })
    expect(disagreements(data({ assets: JSON.stringify(assets) }), LEDGER)).toEqual(['status.json: assets ไม่มีชนิด card ซึ่ง assets.json มี 1 ชิ้น'])
  })
  test('this round\'s row of history.json says what status.json says', () => {
    const history = JSON.parse(HISTORY)
    history.rounds[1].criteriaDone = 0
    history.rounds[1].assets = { character: 2 }
    history.rounds[1].stage = { index: 2 }
    const p = disagreements(data({ history: JSON.stringify(history) }), LEDGER)
    expect(p).toContain('history.json: แถวของรอบที่ 2 criteriaDone เป็น 0 แต่ status.json ผ่านเกณฑ์ 1 ข้อ')
    expect(p).toContain('history.json: แถวของรอบที่ 2 assets.character เป็น 2 แต่ status.json done เป็น 1')
    expect(p).toContain('history.json: แถวของรอบที่ 2 stage.index เป็น 2 แต่ status.json เป็น 1')
  })
  test('the difference is against the round before, and in the first round there is none', () => {
    expect(disagreements(data({ status: status(s => { s.assets[0].delta = 0 }) }), LEDGER)).toEqual(['status.json: assets.0.delta (character) เป็น 0 แต่ควรเป็น 1 (1 ลบ 0 ของรอบที่ 1)'])
    const first = JSON.stringify({ v: 1, rounds: [{ round: 2, at: AT, stage: { index: 1 }, criteriaDone: 1, assets: { character: 1 } }] })
    expect(disagreements(data({ history: first }), LEDGER)).toEqual(['status.json: assets.0.delta (character) เป็น 1 แต่ควรเป็น null (ยังไม่มีรอบก่อน)'])
  })
  test('the difference is taken from the latest round before, not the first', () => {
    const h = JSON.stringify({ v: 1, rounds: [
      { round: 1, at: '2026-11-10T20:00:00+07:00', stage: { index: 1 }, criteriaDone: 0, assets: { character: 0 } },
      { round: 2, at: '2026-11-12T20:00:00+07:00', stage: { index: 1 }, criteriaDone: 0, assets: { character: 2 } },
      { round: 3, at: AT, stage: { index: 1 }, criteriaDone: 1, assets: { character: 3 } },
    ] })
    const third = (delta: number) => status(s => { s.round = 3; s.assets[0].done = 3; s.assets[0].delta = delta })
    expect(disagreements(data({ history: h, status: third(1), assets: null }), LEDGER)).toEqual([])
    expect(disagreements(data({ history: h, status: third(3), assets: null }), LEDGER)).toEqual(['status.json: assets.0.delta (character) เป็น 3 แต่ควรเป็น 1 (3 ลบ 2 ของรอบที่ 2)'])
  })
  test('the stage is the one stages.json names, of as many stages as it has', () => {
    const p = disagreements(data({ status: status(s => { s.stage.of = 5; s.stage.name = 'ขั้นที่ตั้งเอง' }) }), LEDGER)
    expect(p).toEqual(['status.json: stage.of เป็น 5 แต่ stages.json มี 2 ขั้น', 'status.json: stage.name ไม่ตรงกับขั้นที่ 1 ของ stages.json'])
  })
  test('an asset is done only when its file is in the version the app read: a file nobody pushed is wip or planned', () => {
    const assets = JSON.parse(ASSETS)
    assets.items[0].source = 'repo:game-test:assets/sprites/characters/Golem.png'
    expect(disagreements(data({ assets: JSON.stringify(assets) }), LEDGER)).toEqual(['assets.json: items.0 (goblin) state เป็น done แต่ไฟล์ assets/sprites/characters/Golem.png ไม่มีใน repo game-test รุ่นที่อ่าน: ใช้ wip หรือ planned'])
    assets.items[0].source = 'repo:other-game:assets/a.png'
    expect(disagreements(data({ assets: JSON.stringify(assets) }), LEDGER)).toEqual(['assets.json: items.0 (goblin) อ้าง repo other-game ซึ่งไม่มีในทะเบียน asset'])
  })
  test('an asset not done yet need not be a file of the repository: it may not be pushed yet', () => {
    const assets = JSON.parse(ASSETS)
    assets.items[0].state = 'wip'
    assets.items[0].source = 'repo:game-test:assets/not-pushed.png'
    const s = status(x => { x.assets[0].done = 0; x.assets[0].wip = 1 })
    expect(disagreements(data({ assets: JSON.stringify(assets), status: s, history: null }), LEDGER)).toEqual([])
  })
  test('with no ledger (no game repository yet), the file check is not made', () => {
    const assets = JSON.parse(ASSETS)
    assets.items[0].source = 'repo:game-test:assets/nothing.png'
    expect(disagreements(data({ assets: JSON.stringify(assets) }), null)).toEqual([])
  })
  test('the files that are not there are not compared', () => {
    expect(disagreements(data({ assets: null, history: null, stages: null }), null)).toEqual([])
  })
  test('a history without the row of this round says nothing of the difference: the missing row is named once, elsewhere', () => {
    const old = JSON.stringify({ v: 1, rounds: [{ round: 1, at: AT, stage: { index: 1 }, criteriaDone: 0, assets: { character: 0 } }] })
    expect(disagreements(data({ history: old, status: status(s => { s.assets[0].delta = 7 }) }), LEDGER)).toEqual([])
  })
})

// The dry run of 2026-11-14 with a real model (Fable's audit of its result): the summary's head said
// "19 ข้อความ" where 7 were new, and the stage's criteria were the bot's own copy of the agreed list.
describe('what a real round got past the checks', () => {
  const ROOM = '200000000000000001'
  const FORUM = '200000000000000002'
  const CURSOR = JSON.stringify({ v: 1, round: 2, rooms: { [ROOM]: { lastMessage: '300000000000000131', at: AT }, [FORUM]: { lastMessage: '300000000000000203', at: AT } }, repos: {}, roomsRead: 'r-abc' })
  const withCursor = (o: Parameters<typeof data>[0] = {}): Data => {
    const r = readData({ status: o.status ?? status(), assets: ASSETS, history: HISTORY, stages: STAGES, cursor: CURSOR })
    if ('problems' in r) throw new Error(r.problems.join('\n'))
    return r.data
  }
  const read = (messages: number, rooms: number, byRoom?: Record<string, number>) => status(s => { s.read = { from: AT, to: AT, rooms, messages, ...(byRoom ? { byRoom } : {}) } })
  test('the count in the head is the sum of the rooms, and the rooms are the rooms counted', () => {
    expect(disagreements(withCursor({ status: read(7, 2, { [ROOM]: 4, [FORUM]: 3 }) }), LEDGER)).toEqual([])
    expect(disagreements(withCursor({ status: read(19, 2, { [ROOM]: 4, [FORUM]: 3 }) }), LEDGER)).toEqual(['status.json: read.messages เป็น 19 แต่ read.byRoom รวมได้ 7'])
    expect(disagreements(withCursor({ status: read(7, 3, { [ROOM]: 4, [FORUM]: 3 }) }), LEDGER)).toEqual(['status.json: read.rooms เป็น 3 แต่ read.byRoom มี 2 ห้อง'])
  })
  test('a round written now has the tally; a round the app built before the rule is left as it was', () => {
    expect(disagreements(withCursor({ status: read(7, 2) }), LEDGER)).toEqual(['status.json: read.byRoom ยังไม่มี: ใส่จำนวนข้อความของรอบนี้แยกตามห้อง (id ของห้อง: จำนวน) นับเฉพาะข้อความหลังจุดที่ cursor.json ของรอบก่อนจดไว้'])
    expect(disagreements(withCursor({ status: read(7, 2) }), LEDGER, { built: true })).toEqual([])
  })
  test('a room the app read itself is counted as the app counted it', () => {
    const d = withCursor({ status: read(9, 2, { [ROOM]: 4, [FORUM]: 5 }) })
    expect(disagreements(d, LEDGER, { reading: { [FORUM]: 3 } })).toEqual([`status.json: read.byRoom.${FORUM} เป็น 5 แต่ไฟล์ห้องที่แอปอ่านมี 3 ข้อความ`])
    expect(disagreements(withCursor({ status: read(4, 1, { [ROOM]: 4 }) }), LEDGER, { reading: { [FORUM]: 3 } })).toEqual([`status.json: read.byRoom ไม่มีห้อง ${FORUM} ซึ่งไฟล์ห้องที่แอปอ่านมี 3 ข้อความ`])
  })
  test('every room counted has its point in cursor.json', () => {
    expect(disagreements(withCursor({ status: read(5, 2, { [ROOM]: 4, '200000000000000009': 1 }) }), LEDGER)).toEqual(['status.json: read.byRoom มีห้อง 200000000000000009 ซึ่ง cursor.json ไม่มี'])
  })
  test('the criteria of the stage are the ones a person agreed, word for word and in order', () => {
    const p = disagreements(data({ status: status(s => { s.stage.criteria = [{ text: 'มีเอกสาร', done: true, sources: [] }] }) }), LEDGER)
    expect(p).toEqual(['status.json: stage.criteria.0.text ไม่ตรงกับเกณฑ์ที่ตกลงไว้ใน stages.json: "มีเอกสารบอกว่าเกมเล่นยังไง"'])
    const two = disagreements(data({ status: status(s => { s.stage.criteria.push({ text: 'ข้อที่บอตเพิ่มเอง', done: false, sources: [] }) }) }), LEDGER)
    expect(two).toEqual(['status.json: stage.criteria มี 2 ข้อ แต่ขั้นนี้ใน stages.json มี 1 ข้อ'])
  })
})

// The use audit of 2026-11-14 (docs/review/progress-record-2026-11-14/USE-AUDIT.md): what a round could still
// write that no check named. Each rule is handed what the app knows (its clock, the version the pull brought,
// its own rooms file), so it runs here with no file and no git.
describe('the time of a round is the app\'s clock (finding 17)', () => {
  const NOW = Date.parse(AT) + 60_000
  const HINT = 'ใช้ค่า now ของ .claude/progress-settings.json ตามที่เขียนไว้'
  test('this round\'s row carries the time status.json carries, to the letter', () => {
    const history = JSON.parse(HISTORY)
    history.rounds[1].at = '2026-11-14T20:05:00+07:00'
    expect(disagreements(data({ history: JSON.stringify(history) }), LEDGER, { now: NOW })).toEqual([`history.json: แถวของรอบที่ 2 at เป็น 2026-11-14T20:05:00+07:00 แต่ status.json recordedAt เป็น ${AT}: ทั้งสองต้องเป็นค่าเดียวกัน ${HINT}`])
  })
  // Seen in the kept run: two rounds five minutes apart with one made-up minute.
  test('a round is later than the round before: the same minute twice is refused', () => {
    const history = JSON.parse(HISTORY)
    history.rounds[0].at = AT
    expect(disagreements(data({ history: JSON.stringify(history) }), LEDGER, { now: NOW })).toEqual([`history.json: แถวของรอบที่ 2 at (${AT}) ไม่หลังแถวของรอบที่ 1 (${AT}): ${HINT}`])
    history.rounds[0].at = '2026-11-15T09:00:00+07:00'
    expect(disagreements(data({ history: JSON.stringify(history) }), LEDGER, { now: NOW })).toHaveLength(1)
  })
  test('a time ahead of the app\'s clock is refused, and the line says what the clock is; the bot\'s copy of `now` is taken', () => {
    // Two minutes are let through: the time is the app's own, written into a file a moment before.
    expect(CLOCK_SLACK_MS).toBe(120_000)
    const ahead = Date.parse(AT) - 121_000
    expect(disagreements(data(), LEDGER, { now: ahead })).toEqual([`status.json: recordedAt (${AT}) ล้ำหน้านาฬิกาของแอป ซึ่งตอนนี้คือ ${localIso(ahead)}: ${HINT}`])
    expect(disagreements(data(), LEDGER, { now: Date.parse(AT) - 120_000 })).toEqual([])
    expect(disagreements(data(), LEDGER, { now: Date.parse(AT) })).toEqual([])
  })
  test('a round the app built before these rules is not undone by them', () => {
    const history = JSON.parse(HISTORY)
    history.rounds[0].at = AT
    history.rounds[1].at = '2026-11-14T20:05:00+07:00'
    expect(disagreements(data({ history: JSON.stringify(history) }), LEDGER, { now: Date.parse(AT) - 3_600_000, built: true })).toEqual([])
  })
  test('the time the settings file gives is this PC\'s own, to the second, with its offset', () => {
    const t = Date.UTC(2026, 10, 14, 13, 0, 5)
    expect(localIso(t)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:05[+-]\d{2}:\d{2}$/)
    expect(Date.parse(localIso(t))).toBe(t)
    const off = -new Date(t).getTimezoneOffset()
    expect(localIso(t).slice(-6)).toBe(`${off < 0 ? '-' : '+'}${String(Math.floor(Math.abs(off) / 60)).padStart(2, '0')}:${String(Math.abs(off) % 60).padStart(2, '0')}`)
  })
})

describe('the rows of earlier rounds stay as the pull brought them (finding 20)', () => {
  const rows = (): HistoryRows => JSON.parse(HISTORY).rounds
  const three = JSON.stringify({ v: 1, rounds: [
    { round: 1, at: '2026-11-10T20:00:00+07:00', stage: { index: 1 }, criteriaDone: 0, assets: { character: 0 } },
    { round: 2, at: '2026-11-12T20:00:00+07:00', stage: { index: 1 }, criteriaDone: 0, assets: { character: 2 } },
    { round: 3, at: AT, stage: { index: 1 }, criteriaDone: 1, assets: { character: 3 } },
  ] })
  const third = (delta = 1) => status(s => { s.round = 3; s.assets[0].done = 3; s.assets[0].delta = delta })
  const pulled3 = (): HistoryRows => JSON.parse(three).rounds.slice(0, 2)
  const with3 = (change: (h: any) => void, delta = 1) => { const h = JSON.parse(three); change(h); return data({ history: JSON.stringify(h), status: third(delta), assets: null }) }
  test('rows that are the pulled ones: nothing to say, and with no pulled version nothing is compared', () => {
    expect(disagreements(data(), LEDGER, { pulled: rows().slice(0, 1) })).toEqual([])
    // The pulled version may hold this round's own row too (a pull after its push): only earlier rounds are held.
    expect(disagreements(data(), LEDGER, { pulled: rows() })).toEqual([])
    expect(disagreements(with3(() => {}), LEDGER, { pulled: pulled3() })).toEqual([])
    expect(disagreements(with3(h => { h.rounds[0].criteriaDone = 4 }), LEDGER, { pulled: null })).toEqual([])
  })
  // The scenario of the finding: the app says the difference should be 1, and the model edits round 2 to make its 2 pass.
  test('an old row rewritten to make a difference pass is named, with where to put it right', () => {
    expect(disagreements(with3(h => { h.rounds[1].assets.character = 1 }, 2), LEDGER, { pulled: pulled3() })).toEqual(['history.json: แถวของรอบที่ 2 assets.character เป็น 1 แต่รุ่นที่ดึงมาเป็น 2: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
  })
  test('every field of an old row is held: its time, its stage, its criteria, a kind added or taken away', () => {
    const named = (change: (h: any) => void) => disagreements(with3(change), LEDGER, { pulled: pulled3() })
    expect(named(h => { h.rounds[0].at = '2026-11-10T21:00:00+07:00' })).toEqual(['history.json: แถวของรอบที่ 1 at เป็น 2026-11-10T21:00:00+07:00 แต่รุ่นที่ดึงมาเป็น 2026-11-10T20:00:00+07:00: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
    expect(named(h => { h.rounds[0].stage.index = 2 })).toEqual(['history.json: แถวของรอบที่ 1 stage.index เป็น 2 แต่รุ่นที่ดึงมาเป็น 1: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
    expect(named(h => { h.rounds[0].criteriaDone = 4 })).toEqual(['history.json: แถวของรอบที่ 1 criteriaDone เป็น 4 แต่รุ่นที่ดึงมาเป็น 0: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
    expect(named(h => { h.rounds[0].assets.map = 1 })).toEqual(['history.json: แถวของรอบที่ 1 assets.map เป็น 1 แต่รุ่นที่ดึงมาเป็น ไม่มี: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
    expect(named(h => { h.rounds[0].assets = {} })).toEqual(['history.json: แถวของรอบที่ 1 assets.character เป็น ไม่มี แต่รุ่นที่ดึงมาเป็น 0: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
  })
  // Dropping round 2 would also shrink the count of today's rounds, and move the difference onto round 1.
  test('an old row that is dropped, one that is added, and rows in another order are each named', () => {
    const all = JSON.parse(three).rounds
    const dropped = disagreements(data({ history: JSON.stringify({ v: 1, rounds: [all[0], all[2]] }), status: third(3), assets: null }), LEDGER, { pulled: pulled3() })
    expect(dropped).toEqual(['history.json: แถวของรอบที่ 2 หายไป แต่รุ่นที่ดึงมามี: ใส่กลับตามเดิม อย่าลบหรือแก้แถวของรอบก่อน'])
    // Round 1 is not in the pulled version, which goes up to round 2: a row slipped in under the pulled ones.
    expect(disagreements(with3(() => {}), LEDGER, { pulled: [pulled3()[1]] })).toEqual(['history.json: แถวของรอบที่ 1 ไม่มีในรุ่นที่ดึงมา: อย่าเพิ่มแถวของรอบก่อน'])
    expect(disagreements(with3(h => { h.rounds = [h.rounds[1], h.rounds[0], h.rounds[2]] }), LEDGER, { pulled: pulled3() })).toEqual(['history.json: ลำดับแถวของรอบก่อนไม่ตรงกับรุ่นที่ดึงมา: เรียงตามเดิม'])
  })
  test('a round recorded on this PC and not on GitHub yet has no pulled row, and is taken as it stands', () => {
    expect(disagreements(with3(() => {}), LEDGER, { pulled: [pulled3()[0]] })).toEqual([])
  })
  test('a round number twice is refused', () => {
    expect(disagreements(with3(h => { h.rounds.splice(1, 0, { ...h.rounds[0] }) }), LEDGER, { pulled: null })).toEqual(['history.json: มีแถวของรอบที่ 1 มากกว่าหนึ่งแถว'])
  })
  test('a built round is still held to the pulled rows: the past is not rewritten after the report either', () => {
    expect(disagreements(with3(h => { h.rounds[0].criteriaDone = 4 }), LEDGER, { pulled: pulled3(), built: true })).toHaveLength(1)
  })
})

describe('an answer is not chat that was read (finding 22)', () => {
  const ROOM = '200000000000000001'
  const FORUM = '200000000000000002'
  const cursor = (rooms: Record<string, string>, extra: Record<string, unknown> = {}) => JSON.stringify({ v: 1, round: 2, rooms: Object.fromEntries(Object.entries(rooms).map(([k, v]) => [k, { lastMessage: v, at: AT }])), repos: {}, ...extra })
  const asked = (source?: string) => status(s => { s.qa = [{ q: 'ถ้ำเสร็จหรือยัง', a: 'ยัง', by: '100000000000000001', ...(source ? { source } : {}) }] })
  const of = (o: { status?: string; cursor: string }): Data => {
    const r = readData({ status: o.status ?? status(), assets: ASSETS, history: HISTORY, stages: STAGES, cursor: o.cursor })
    if ('problems' in r) throw new Error(r.problems.join('\n'))
    return r.data
  }
  const REFUSED = 'เป็นข้อความคำตอบหรือหลังจากนั้น: ใส่ข้อความสุดท้ายที่อ่านได้ก่อนถามคำถาม คำตอบไม่นับเป็นแชตที่อ่าน'
  // The kept run: the reading ended at …130 and the cursor was written at …131, the answer.
  test('a point on the answer, or after it, is refused; the last message read before the question is taken', () => {
    const at = (last: string) => disagreements(of({ status: asked('answer:300000000000000131'), cursor: cursor({ [ROOM]: last }) }), LEDGER)
    expect(at('300000000000000131')).toEqual([`cursor.json: rooms.${ROOM}.lastMessage (300000000000000131) ${REFUSED}`])
    expect(at('300000000000000140')).toHaveLength(1)
    expect(at('300000000000000130')).toEqual([])
  })
  test('with several answers the first one bounds every room', () => {
    const s = status(x => { x.qa = [{ q: 'a', a: 'b', by: '100000000000000001', source: 'answer:300000000000000150' }, { q: 'c', a: 'd', by: '100000000000000001', source: 'answer:300000000000000140' }] })
    const p = disagreements(of({ status: s, cursor: cursor({ [ROOM]: '300000000000000139', [FORUM]: '300000000000000145' }) }), LEDGER)
    expect(p).toEqual([`cursor.json: rooms.${FORUM}.lastMessage (300000000000000145) ${REFUSED}`])
  })
  test('an answer names its message: one that does not is named, and a round built before the rule is left', () => {
    const d = of({ status: asked(), cursor: cursor({ [ROOM]: '300000000000000130' }) })
    expect(disagreements(d, LEDGER)).toEqual(['status.json: qa.0.source ยังไม่มี: ใส่ "answer:<id ของข้อความที่ตอบ>"'])
    expect(disagreements(d, LEDGER, { built: true })).toEqual([])
    expect(disagreements(of({ status: asked('answer:300000000000000131'), cursor: cursor({ [ROOM]: '300000000000000131' }) }), LEDGER, { built: true })).toEqual([])
  })
  // A round closed with no answer has no answer id: the time its questions were written bounds it. A message's
  // id holds the time Discord made it.
  test('a round that closes with no answer: a point written after its questions is refused', () => {
    const id = (t: number) => String(BigInt(t - 1_420_070_400_000) << 22n)
    const T = Date.parse('2026-11-14T19:00:00+07:00')
    const d = (last: string) => of({ cursor: cursor({ [ROOM]: last }) })
    const late = id(T + 600_000)
    expect(disagreements(d(late), LEDGER, { asked: T })).toEqual([`cursor.json: rooms.${ROOM}.lastMessage (${late}) ถูกเขียนหลังจากที่รอบนี้ถามคำถาม: ใส่ข้อความสุดท้ายที่อ่านได้ก่อนถามคำถาม`])
    expect(disagreements(d(id(T - 60_000)), LEDGER, { asked: T })).toEqual([])
    // The message's time is Discord's and the questions' is this PC's: two minutes between the clocks are let
    // through, so a PC that runs a little behind does not have the round's own order refused.
    expect(disagreements(d(id(T + 120_000)), LEDGER, { asked: T })).toEqual([])
    expect(disagreements(d(id(T + 121_000)), LEDGER, { asked: T })).toHaveLength(1)
    expect(disagreements(d(late), LEDGER, { asked: null })).toEqual([])
    expect(disagreements(d(late), LEDGER, { asked: T, built: true })).toEqual([])
  })
  test('a room the app read keeps the point the app\'s own file gave it', () => {
    const d = of({ cursor: cursor({ [ROOM]: '300000000000000130', [FORUM]: '300000000000000210' }, { roomsRead: 'r-abc' }) })
    expect(disagreements(d, LEDGER, { last: { [FORUM]: '300000000000000203' } })).toEqual([`cursor.json: rooms.${FORUM}.lastMessage เป็น 300000000000000210 แต่บรรทัด last ของห้องนี้ในไฟล์ห้องที่แอปอ่านคือ 300000000000000203`])
    expect(disagreements(d, LEDGER, { last: { [FORUM]: '300000000000000210' } })).toEqual([])
    expect(disagreements(d, LEDGER, { last: { '200000000000000009': '300000000000000203' } })).toEqual(['cursor.json: rooms.200000000000000009.lastMessage เป็น ไม่มี แต่บรรทัด last ของห้องนี้ในไฟล์ห้องที่แอปอ่านคือ 300000000000000203'])
  })
  // Only the app's file can give a forum's point: moved there without naming the reading, the app would keep
  // none of the posts' own points (finding 28).
  test('a forum whose point came from the app\'s file names that reading', () => {
    const d = of({ cursor: cursor({ [ROOM]: '300000000000000130', [FORUM]: '300000000000000203' }) })
    expect(disagreements(d, LEDGER, { unnamed: { readId: 'r-abc', forums: { [FORUM]: '300000000000000203' } } })).toEqual([`cursor.json: roomsRead ยังไม่มีหรือไม่ตรง: rooms.${FORUM}.lastMessage มาจากไฟล์ห้องที่แอปอ่าน ให้ใส่ "roomsRead": "r-abc"`])
    expect(disagreements(d, LEDGER, { unnamed: { readId: 'r-abc', forums: { [FORUM]: '300000000000000250' } } })).toEqual([])
  })
})

describe('the rooms file, as the checks read it', () => {
  const FILE = [
    '# rooms the settings app read for this round', '', 'readAt: 2026-11-14T13:00:00+00:00', 'readId: r-abc', 'rooms: 3 · messages: 4', '',
    '## room 200000000000000001 · general · talk · text', 'after: 300000000000000100', 'last: 300000000000000131 · 2026-11-14T12:00:00+00:00',
    '- discord:200000000000000001/300000000000000130 · t · 1 · A: หนึ่ง', '  (ต่อ) last: 300000000000000999 x', '- discord:200000000000000001/300000000000000131 · t · 1 · A: last: 300000000000000998 y', '',
    '## room 200000000000000002 · share-zone · forum', 'after: start', 'last: 300000000000000203 · 2026-11-14T12:30:00+00:00', 'cut: x',
    '### post 400000000000000001 · ตัวละคร', '- discord:400000000000000001/300000000000000202 · t · 1 · B: สอง', '- discord:400000000000000001/300000000000000203 · t · 1 · B: สาม', '',
    '## room 200000000000000003 · quiet · text', 'after: 300000000000000050', 'last: nothing new', '',
  ].join('\n')
  test('each room with its kind, the id on its `last:` line and its message lines; the rest of a long message is not a message', () => {
    expect(roomsFileOf(FILE)).toEqual({ readId: 'r-abc', rooms: [
      { id: '200000000000000001', kind: 'text', last: '300000000000000131', messages: 2 },
      { id: '200000000000000002', kind: 'forum', last: '300000000000000203', messages: 2 },
      { id: '200000000000000003', kind: 'text', last: null, messages: 0 },
    ] })
    expect(roomsFileOf(null)).toBe(null)
  })
  test('the reading the cursor names gives counts and points; another one gives only the forums it could have moved', () => {
    expect(readingOf(FILE, 'r-abc')).toEqual({ reading: { '200000000000000001': 2, '200000000000000002': 2, '200000000000000003': 0 }, last: { '200000000000000001': '300000000000000131', '200000000000000002': '300000000000000203' }, unnamed: null })
    expect(readingOf(FILE, 'r-other')).toEqual({ reading: null, last: null, unnamed: { readId: 'r-abc', forums: { '200000000000000002': '300000000000000203' } } })
    expect(readingOf(FILE, undefined).unnamed?.readId).toBe('r-abc')
    expect(readingOf(null, 'r-abc')).toEqual({ reading: null, last: null, unnamed: null })
    expect(readingOf(FILE.replace('readId: r-abc\n', ''), 'r-abc')).toEqual({ reading: null, last: null, unnamed: null })
  })
})
