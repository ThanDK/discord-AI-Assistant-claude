// The app's own sending of a round's last message, when the bot's never came (lib/progress-announce.ts; the
// use audit of 2026-11-14, finding 21, open decision 2, accepted by the owner on 2026-11-15). The app posts
// into a room people read, so what is held here is mostly when it does not: no push it saw, a round finished
// late, the wait not over, an order it cannot find or that is not an order, a room it could not read to its
// end, an old round. And that a message of the bot's own account with the round's heading is "said", while
// the questions of that same round, another round's heading and another person's words are not.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL, ROLES, seed } from './setup'
import { SUMMARY_MAX } from '../../settings-app/lib/progress-report'
import { FRESH_MS, GRACE_MS, MAX_TRIES, NOTE, OLD_MS, ORDER_SLACK_MS, PAGES, announceDue, armedFor, commitSeen, pushSeen, reportSeen, resetAnnounce, saysRound, settledFor, type AnnounceDeps } from '../../settings-app/lib/progress-announce'
import { refusedNotice, type Examined } from '../../settings-app/lib/progress-files'

const HOME = 'C:/x/bot'
const ROOM = '200000000000000001'
const BOT = '900000000000000009'
const OWNER = '100000000000000001'
const T0 = Date.UTC(2026, 10, 15, 8, 0, 0)
// A message id carries the time it was written, as Discord's do: the order was typed a minute before the round was recorded.
const idAt = (t: number) => String(BigInt(t - 1_420_070_400_000) << 22n)
const ORDER = idAt(T0 - 60_000)
const WAIT_MS = 24 * 3_600_000
const KEPT = join(LOCAL, 'progress-announce.json')

type Message = { id: string; content: string; author: { id: string; bot?: boolean }; embeds?: unknown[] }
let round: number
let examined: Examined
let order: { room: string; message: string; recordedAt: string } | null
let first: Message | null
let after: Message[]
let asked: string[]
let sent: { room: string; text: string }[]
let fail: number
let may: boolean
let me: string | null

// The n-th message of the room after the order.
const said = (n: number, content: string, by = BOT, embeds: unknown[] = []): Message => ({ id: String(BigInt(ORDER) + BigInt(n)), content, author: { id: by, bot: by === BOT }, embeds })
const deps = (): AnnounceDeps => ({
  examine: () => examined,
  order: () => order,
  botId: async () => me,
  mayOrder: () => may,
  waitMs: () => WAIT_MS,
  send: async (room, text) => { sent.push({ room, text }) },
  get: async path => {
    asked.push(path)
    if (fail > 0) { fail--; throw new Error('fetch failed') }
    // One message by its id: what the room holds under the id the round named, or Discord's 404.
    const one = /^\/channels\/(\d+)\/messages\/(\d+)$/.exec(path)
    if (one) { if (!first || one[1] !== ROOM) throw new Error('Discord ตอบกลับ 404: Unknown Message'); return first }
    const m = /^\/channels\/(\d+)\/messages\?after=(\d+)&limit=100$/.exec(path)
    if (!m || m[1] !== ROOM) throw new Error(`not asked for here: ${path}`)
    // As Discord answers: the 100 messages right after the id, newest first.
    return after.filter(x => BigInt(x.id) > BigInt(m[2])).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1)).slice(0, 100).reverse()
  },
})
// A round the app just looked at, pushed now, and the wait over.
const armed = () => { reportSeen(HOME, round, T0); pushSeen(HOME, T0 + 30_000, deps()) }
const due = () => announceDue(HOME, T0 + 30_000 + GRACE_MS, deps())

beforeEach(() => {
  seed({})
  mkdirSync(LOCAL, { recursive: true })
  if (existsSync(KEPT)) writeFileSync(KEPT, '{}')
  resetAnnounce()
  round = 2
  examined = { state: 'refused', round: 2, problems: ['a', 'b'] }
  order = { room: ROOM, message: ORDER, recordedAt: new Date(T0).toISOString() }
  first = { id: ORDER, content: '/progress-record', author: { id: OWNER } }
  after = []
  asked = []
  sent = []
  fail = 0
  may = true
  me = BOT
})

describe('when the app looks for a round\'s last message', () => {
  test('only for a round whose push it saw, a moment after its own look at that round\'s files', () => {
    pushSeen(HOME, T0, deps())
    expect(armedFor(HOME)).toBe(null)
    // A round finished late: the app's look at its files is older than a round takes from its report to its push.
    reportSeen(HOME, 2, T0)
    pushSeen(HOME, T0 + FRESH_MS + 1, deps())
    expect(armedFor(HOME)).toBe(null)
    // The files are of another round than the one it looked at (the push of a question).
    reportSeen(HOME, 1, T0)
    pushSeen(HOME, T0 + 1000, deps())
    expect(armedFor(HOME)).toBe(null)
    reportSeen(HOME, 2, T0)
    pushSeen(HOME, T0 + FRESH_MS, deps())
    expect(armedFor(HOME)).toEqual({ round: 2, at: T0 + FRESH_MS, tries: 0, state: 'refused' })
    examined = { state: 'no-data' }
    resetAnnounce()
    reportSeen(HOME, 2, T0)
    pushSeen(HOME, T0 + 1000, deps())
    expect(armedFor(HOME)).toBe(null)
  })
  test('not before the wait is over, and a later push of the same round (the page\'s address) starts the wait again', async () => {
    armed()
    expect(await announceDue(HOME, T0 + 30_000 + GRACE_MS - 1, deps())).toBe(null)
    expect(asked).toEqual([])
    pushSeen(HOME, T0 + 5 * 60_000 + FRESH_MS, deps())
    expect(armedFor(HOME)!.at).toBe(T0 + 5 * 60_000 + FRESH_MS)
    expect(await due()).toBe(null)
    expect(asked).toEqual([])
    expect((await announceDue(HOME, T0 + 5 * 60_000 + FRESH_MS + GRACE_MS, deps()))?.by).toBe('app')
  })
})

describe('the bot answered, or the app sends', () => {
  test('a message of the bot\'s own account with the round\'s heading: nothing is sent, and the round is settled once', async () => {
    after = [said(131, 'คุยกันเฉยๆ', OWNER), said(132, '**บันทึกความคืบหน้า รอบที่ 2** · 15 พ.ย. 2026\nอ่าน 3 ห้อง')]
    armed()
    expect(await due()).toEqual({ round: 2, by: 'bot', at: T0 + 30_000 + GRACE_MS })
    expect(sent).toEqual([])
    expect(asked).toEqual([`/channels/${ROOM}/messages/${ORDER}`, `/channels/${ROOM}/messages?after=${ORDER}&limit=100`])
    expect(settledFor(HOME)).toEqual({ round: 2, by: 'bot', at: T0 + 30_000 + GRACE_MS })
    expect(armedFor(HOME)).toBe(null)
    // Settled: a later push of that round arms nothing, and nothing is asked again.
    reportSeen(HOME, 2, T0 + 20 * 60_000)
    pushSeen(HOME, T0 + 20 * 60_000, deps())
    expect(armedFor(HOME)).toBe(null)
    // The next round is a round of its own.
    round = 3
    examined = { state: 'refused', round: 3, problems: [] }
    reportSeen(HOME, 3, T0 + 30 * 60_000)
    pushSeen(HOME, T0 + 30 * 60_000, deps())
    expect(armedFor(HOME)?.round).toBe(3)
  })
  test('the notice of a refused round counts as said too, and so does the heading inside an embed', async () => {
    after = [said(131, refusedNotice(2, 2))]
    armed()
    expect((await due())?.by).toBe('bot')
    resetAnnounce()
    writeFileSync(KEPT, '{}')
    after = [said(131, '', BOT, [{ title: 'บันทึกความคืบหน้า รอบที่ 2' }])]
    armed()
    expect((await due())?.by).toBe('bot')
    expect(sent).toEqual([])
  })
  test('nothing of the bot\'s with that heading: the app sends what the data files come to, into the room of the order, and says it did', async () => {
    after = [
      // The questions of the same round, another round's summary, and a person who quotes the heading.
      said(131, '**ก่อนบันทึกรอบที่ 2 ขอถาม 2 ข้อ**\n**1. เกมมีขั้นอะไรบ้าง**'),
      said(132, '**บันทึกความคืบหน้า รอบที่ 21** · ของรอบอื่น'),
      said(133, 'รอ **บันทึกความคืบหน้า รอบที่ 2** อยู่นะ', OWNER),
    ]
    armed()
    expect(await due()).toEqual({ round: 2, by: 'app', at: T0 + 30_000 + GRACE_MS })
    expect(sent).toEqual([{ room: ROOM, text: `${refusedNotice(2, 2)}\n${NOTE}` }])
    // A room with fewer than a page since the order is read with one request, after the order itself.
    expect(asked).toHaveLength(2)
    expect(sent[0].text.length).toBeLessThan(2000)
    expect(JSON.parse(readFileSync(KEPT, 'utf8')).homes[HOME]).toMatchObject({ round: 2, by: 'app' })
    // Once: the next minute sends nothing more.
    expect(await announceDue(HOME, T0 + 30_000 + GRACE_MS + 60_000, deps())).toBe(null)
    expect(sent).toHaveLength(1)
  })
  test('the heading of a round, as it is looked for', () => {
    expect(saysRound('**บันทึกความคืบหน้า รอบที่ 2** · 15 พ.ย.', 2)).toBe(true)
    expect(saysRound('**บันทึกความคืบหน้า รอบที่ 2: ยังไม่ผ่านการตรวจ**', 2)).toBe(true)
    expect(saysRound('**บันทึกความคืบหน้า รอบที่ 20**', 2)).toBe(false)
    expect(saysRound('**ก่อนบันทึกรอบที่ 2 ขอถาม 4 ข้อ**', 2)).toBe(false)
    expect(saysRound('รอบที่ 2 ค้างจากครั้งก่อน เพิ่งส่งขึ้น GitHub ตอนนี้', 2)).toBe(false)
  })
})

describe('every doubt ends in not sending', () => {
  const unknown = async (why: string) => {
    armed()
    const r = await due()
    expect(r).toMatchObject({ round: 2, by: 'unknown' })
    expect(r!.why).toContain(why)
    expect(sent).toEqual([])
    expect(armedFor(HOME)).toBe(null)
  }
  test('the order status.json names is not there, in a room that answers nothing: tried three times, then left', async () => {
    first = null
    armed()
    for (let i = 1; i < MAX_TRIES; i++) expect(await announceDue(HOME, T0 + 30_000 + GRACE_MS + i * 60_000, deps())).toBe(null)
    const r = await announceDue(HOME, T0 + 30_000 + GRACE_MS + MAX_TRIES * 60_000, deps())
    expect(r).toMatchObject({ by: 'unknown' })
    expect(r!.why).toContain('404')
    expect(sent).toEqual([])
  })
  test('the message named is not exactly the order', async () => {
    first = { id: ORDER, content: 'ช่วย /progress-record หน่อย', author: { id: OWNER } }
    await unknown('not a /progress-record message')
    expect(asked).toEqual([`/channels/${ROOM}/messages/${ORDER}`])
  })
  test('the message named is the order of another id, of a bot, or of someone whose role has no such command', async () => {
    first = { id: idAt(T0 - 30_000), content: '/progress-record', author: { id: OWNER } }
    await unknown('not a /progress-record message')
    resetAnnounce(); writeFileSync(KEPT, '{}')
    first = { id: ORDER, content: '/progress-record', author: { id: BOT, bot: true } }
    await unknown('not a /progress-record message')
    resetAnnounce(); writeFileSync(KEPT, '{}')
    first = { id: ORDER, content: '/progress-record', author: { id: OWNER } }
    may = false
    await unknown('who may order a round')
  })
  test('status.json names no order, the files are of another round by then, or the round was recorded long ago', async () => {
    order = null
    await unknown('names no order')
    resetAnnounce(); writeFileSync(KEPT, '{}')
    order = { room: ROOM, message: ORDER, recordedAt: new Date(T0 + 30_000 + GRACE_MS - OLD_MS - 1).toISOString() }
    await unknown('too long ago')
    resetAnnounce(); writeFileSync(KEPT, '{}')
    order = { room: ROOM, message: ORDER, recordedAt: 'no time' }
    await unknown('too long ago')
    resetAnnounce(); writeFileSync(KEPT, '{}')
    order = { room: ROOM, message: ORDER, recordedAt: new Date(T0).toISOString() }
    armed()
    examined = { state: 'refused', round: 3, problems: [] }
    expect(await due()).toMatchObject({ round: 2, by: 'unknown', why: 'the files are of another round now' })
    expect(sent).toEqual([])
  })
  // The review of 2026-11-15: `order` is written by the model. An old `/progress-record` of someone allowed,
  // in whatever room, passed every other check, and the app would have posted there though the bot answered.
  test('the order named is not of this round\'s own time: typed after the round was recorded, or longer before it than a round may wait', async () => {
    const typed = async (t: number) => {
      resetAnnounce(); writeFileSync(KEPT, '{}')
      sent = []
      order = { room: ROOM, message: idAt(t), recordedAt: new Date(T0).toISOString() }
      first = { id: idAt(t), content: '/progress-record', author: { id: OWNER } }
      armed()
      return due()
    }
    expect(await typed(T0 + 121_000)).toMatchObject({ by: 'unknown', why: 'the order named is not of this round\'s own time' })
    expect(await typed(T0 - WAIT_MS - ORDER_SLACK_MS - 1000)).toMatchObject({ by: 'unknown', why: 'the order named is not of this round\'s own time' })
    expect(sent).toEqual([])
    expect(asked).toEqual([])
    // Within it: two minutes between Discord's clock and this PC's, and a round that waited its whole time for an answer.
    expect((await typed(T0 + 120_000))?.by).toBe('app')
    expect((await typed(T0 - WAIT_MS - ORDER_SLACK_MS + 1000))?.by).toBe('app')
  })
  // A built round whose turn died before its reply; the owner orders again, and the next round has begun to
  // write when the wait ends: the files of round 2 no longer agree, and it was not refused.
  test('the files no longer come to what they came to at the push: nothing is sent, in either direction', async () => {
    examined = { state: 'refused', round: 2, problems: ['a'] }
    armed()
    examined = { state: 'agreed', round: 2, data: {} as never }
    expect(await due()).toMatchObject({ by: 'unknown', why: 'the files no longer come to what they came to at the push' })
    expect(sent).toEqual([])
    expect(asked).toEqual([])
    resetAnnounce(); writeFileSync(KEPT, '{}')
    armed()
    examined = { state: 'refused', round: 2, problems: ['a'] }
    expect(await due()).toMatchObject({ by: 'unknown', why: 'the files no longer come to what they came to at the push' })
    expect(sent).toEqual([])
  })
  test('a room with more since the order than is read: every page is asked, the heading on a later page is found, and past the last page nothing is sent', async () => {
    after = Array.from({ length: 130 }, (_, i) => said(200 + i, `ข้อความที่ ${i}`, OWNER))
    after[120] = said(320, '**บันทึกความคืบหน้า รอบที่ 2**')
    armed()
    expect((await due())?.by).toBe('bot')
    expect(asked).toHaveLength(3)
    expect(asked[2]).toBe(`/channels/${ROOM}/messages?after=${after[99].id}&limit=100`)
    resetAnnounce(); writeFileSync(KEPT, '{}')
    asked = []
    after = Array.from({ length: PAGES * 100 }, (_, i) => said(1000 + i, 'x', OWNER))
    await unknown('more messages since the order than were read')
    expect(asked).toHaveLength(1 + PAGES)
  })
  test('Discord not reached: tried again the next minute, and sent for once it answers', async () => {
    fail = 1
    armed()
    expect(await due()).toBe(null)
    expect(armedFor(HOME)!.tries).toBe(1)
    expect((await announceDue(HOME, T0 + 30_000 + GRACE_MS + 60_000, deps()))?.by).toBe('app')
    expect(sent).toHaveLength(1)
  })
  test('the bot\'s own account cannot be asked: nothing is sent', async () => {
    me = null
    armed()
    for (let i = 0; i < MAX_TRIES - 1; i++) expect(await announceDue(HOME, T0 + 30_000 + GRACE_MS + i * 60_000, deps())).toBe(null)
    expect(await announceDue(HOME, T0 + 30_000 + GRACE_MS + MAX_TRIES * 60_000, deps())).toMatchObject({ by: 'unknown' })
    expect(sent).toEqual([])
    expect(asked).toEqual([])
  })
})

// The review of 2026-11-15: what no test held.
describe('one message, of a length Discord takes, for a round whose push followed its commit', () => {
  test('two looks at once: the second leaves the round to the first, and one message is sent', async () => {
    let release!: () => void
    const gate = new Promise<void>(r => { release = r })
    armed()
    // The minute's call is not waited for: a slow Discord carries one look over the next minute.
    const slow = announceDue(HOME, T0 + 30_000 + GRACE_MS, { ...deps(), botId: async () => { await gate; return me } })
    expect(await announceDue(HOME, T0 + 30_000 + GRACE_MS + 60_000, deps())).toBe(null)
    expect(sent).toEqual([])
    release()
    expect((await slow)?.by).toBe('app')
    expect(sent).toHaveLength(1)
  })
  test('the longest summary with the app\'s own line under it is one Discord message', () => {
    expect(SUMMARY_MAX + 1 + NOTE.length).toBeLessThanOrEqual(2000)
  })
  test('a commit keeps a fresh look fresh, so the time runs from the commit to the push; a commit long after the look is a round finished late', () => {
    reportSeen(HOME, 2, T0)
    commitSeen(HOME, T0 + FRESH_MS)
    pushSeen(HOME, T0 + 2 * FRESH_MS, deps())
    expect(armedFor(HOME)?.round).toBe(2)
    resetAnnounce()
    reportSeen(HOME, 2, T0)
    commitSeen(HOME, T0 + FRESH_MS + 1)
    pushSeen(HOME, T0 + FRESH_MS + 2, deps())
    expect(armedFor(HOME)).toBe(null)
    // A commit with no look before it makes none.
    resetAnnounce()
    commitSeen(HOME, T0)
    pushSeen(HOME, T0 + 1000, deps())
    expect(armedFor(HOME)).toBe(null)
  })
})

describe('what the app keeps, and who may order', () => {
  test('a kept file that is not the shape settles nothing', () => {
    writeFileSync(KEPT, JSON.stringify({ v: 1, homes: { [HOME]: { round: 'two', by: 'bot', at: 1 }, other: { round: 2, by: 'someone', at: 1 } } }))
    expect(settledFor(HOME)).toBe(null)
    expect(settledFor('other')).toBe(null)
    writeFileSync(KEPT, 'not json')
    expect(settledFor(HOME)).toBe(null)
  })
  test('the order is from someone the bot\'s own roles file gives the command to: their own list, or their role\'s', async () => {
    const roles = { roleDefaults: { admin: ['*'], dev: ['chat', '/progress-record'], viewer: ['chat'] }, users: {
      [OWNER]: { role: 'admin', commands: null, topics: [] },
      '100000000000000002': { role: 'dev', commands: null, topics: [] },
      '100000000000000003': { role: 'viewer', commands: null, topics: [] },
      '100000000000000004': { role: 'viewer', commands: ['/progress-record'], topics: [] },
      '100000000000000005': { role: 'dev', commands: ['chat'], topics: [] },
    } }
    seed({ roles })
    expect(existsSync(ROLES)).toBe(true)
    const by = async (id: string) => {
      resetAnnounce(); writeFileSync(KEPT, '{}')
      sent = []
      first = { id: ORDER, content: '/progress-record', author: { id } }
      reportSeen(HOME, round, T0)
      const { mayOrder: _own, ...rest } = deps()
      pushSeen(HOME, T0 + 30_000, rest)
      return (await announceDue(HOME, T0 + 30_000 + GRACE_MS, rest))?.by
    }
    expect(await by(OWNER)).toBe('app')
    expect(await by('100000000000000002')).toBe('app')
    expect(await by('100000000000000004')).toBe('app')
    expect(await by('100000000000000003')).toBe('unknown')
    expect(await by('100000000000000005')).toBe('unknown')
    expect(await by('100000000000000099')).toBe('unknown')
  })
})
