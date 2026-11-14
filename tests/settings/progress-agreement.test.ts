// The files of a round agree with each other (lib/progress-report.ts disagreements; audit of 2026-11-14,
// M4, and ADR-015 decision 4). The same fact is written in several files; a report built from files that
// disagree shows one number in one place and another elsewhere. Each disagreement is named by its field,
// for the bot to put right in the same round, and "done" means the file is in the app's own ledger.
import './setup'
import { describe, expect, test } from 'bun:test'
import { disagreements, readData, type Data } from '../../settings-app/lib/progress-report'
import { Ledger } from '../../settings-app/lib/progress'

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
