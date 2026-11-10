// The whole road of a request to talk to the bot (settings-app/lib/pairing.ts), run against a made-up
// Discord and a made-up clock, on the files the app really reads and writes. So the cases nobody wants
// to gather people for are known without anyone writing to the real bot: asking, asking again, being
// refused, a fourth person when three wait, a request that runs out, and the plugin writing an older
// copy of its file back.
import { ACCESS, LOCAL, seed } from './setup'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAIR } from '../../settings-app/lib/notices'
import { PAIR_LINE, roomOnlyCard } from '../../settings-app/lib/notices'
import { ROOM_NOTE_MS, keepRequest, knownAsks, noteDenied, pairingIoForTests, setOwnersNotice, strangerWrote, syncPairing } from '../../settings-app/lib/pairing'

const OWNER = '100000000000000001'
const BOT = '100000000000000020'
const who = (n: number) => `10000000000000010${n}`
const chat = (n: number) => `20000000000000010${n}`
const HOUR = 3600_000
const START = 1_800_000_000_000

const config = (requests: boolean, roomAccess: Record<string, { allowFrom: string[] }> = {}) => ({
  $schemaVersion: 6, owners: [OWNER], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
  settingsPort: 7878, remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', roomAccess,
  notify: { online: true, offline: true, url: true }, workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator',
  dmRequests: requests,
})
const access = () => JSON.parse(readFileSync(ACCESS, 'utf8'))
const waiting = () => Object.values<any>(access().pending).map(p => p.senderId).sort()

let now = START
let sent: { channel: string; line: string }[] = []
let told: string[] = []
let cleared: string[] = []
let deleted: string[] = []
let lines: Record<string, { id: string; content: string }[]> = {}
let timers: (() => void)[] = []
let codes = 0
let restore = () => {}

function start(o: { requests?: boolean; dmPolicy?: string; allowFrom?: string[]; people?: string[]; roomAccess?: Record<string, { allowFrom: string[] }> } = {}): void {
  const users = Object.fromEntries((o.people ?? []).map(id => [id, { role: 'viewer', commands: null, topics: [] }]))
  seed({ config: config(o.requests ?? true, o.roomAccess), access: { dmPolicy: o.dmPolicy ?? 'allowlist', allowFrom: o.allowFrom ?? [OWNER], groups: {}, pending: {} }, roles: { users } })
  now = START
  sent = []; told = []; cleared = []; deleted = []; lines = {}; timers = []; codes = 0
  setOwnersNotice(async name => { told.push(name); return 1 })
  restore = pairingIoForTests({
    safe: false,
    now: () => now,
    code: () => (0xa00000 + codes++).toString(16),
    botId: async () => BOT,
    send: async (channel, message) => { sent.push({ channel, line: typeof message === 'string' ? message : message.content }) },
    who: async id => `Someone · ID ${id}`,
    clear: async id => { cleared.push(id) },
    later: work => { timers.push(work) },
    rest: async (path, init) => {
      const m = path.match(/^\/channels\/(\d+)\/messages(?:\/(\d+))?/)
      if (!m) throw new Error(`unexpected call ${path}`)
      if (init?.method === 'DELETE') { deleted.push(m[2]); lines[m[1]] = (lines[m[1]] ?? []).filter(x => x.id !== m[2]); return null }
      return (lines[m[1]] ?? []).map(x => ({ id: x.id, content: x.content, author: { id: BOT }, embeds: [] }))
    },
  })
}
const runTimers = () => { for (const t of timers.splice(0)) t() }
beforeEach(() => start())
afterEach(() => restore())

describe('a person who is not on the list writes to the bot', () => {
  test('gets one card with a code, is put on the waiting list, and the owners are told who it is', async () => {
    await strangerWrote(who(1), chat(1))
    expect(sent).toEqual([{ channel: chat(1), line: `${PAIR.request} · รหัสของคุณ a00000` }])
    expect(access().pending.a00000).toEqual({ senderId: who(1), chatId: chat(1), createdAt: START, expiresAt: START + HOUR, replies: 1 })
    expect(told).toEqual([`Someone · ID ${who(1)}`])
  })
  test('writes again: one more card saying it still waits, and after that nothing, with the owners told once', async () => {
    for (let i = 0; i < 4; i++) await strangerWrote(who(1), chat(1))
    expect(sent.map(s => s.line)).toEqual([`${PAIR.request} · รหัสของคุณ a00000`, `${PAIR.again} · รหัสของคุณ a00000`])
    expect(told.length).toBe(1)
    expect(waiting()).toEqual([who(1)])
  })
  test('the watch that follows the file does not answer the same request a second time', async () => {
    await strangerWrote(who(1), chat(1))
    await syncPairing()
    expect(sent.length).toBe(1)
    expect(told.length).toBe(1)
  })
})

// The owner's own case (2026-11-10): the page advises "DM off, use a room" for a person who should not hold
// the approve buttons, and then each DM from that person became a new request and a notice to every owner.
describe('someone the owner already put in the app, with DM off, writes to the bot', () => {
  test('holds a role: told that the bot answers in a room, with no code, no place on the waiting list and no notice to the owners', async () => {
    start({ people: [who(1)] })
    await strangerWrote(who(1), chat(1))
    expect(sent).toEqual([{ channel: chat(1), line: PAIR.room }])
    expect(waiting()).toEqual([])
    expect(told).toEqual([])
  })
  test('writes again and again: one card an hour, never more', async () => {
    start({ people: [who(1)] })
    for (let i = 0; i < 5; i++) await strangerWrote(who(1), chat(1))
    expect(sent.length).toBe(1)
    now += HOUR - 1
    await strangerWrote(who(1), chat(1))
    expect(sent.length).toBe(1)
    now += 2
    await strangerWrote(who(1), chat(1))
    expect(sent.map(s => s.line)).toEqual([PAIR.room, PAIR.room])
    expect(told).toEqual([])
  })
  test('is named by a room and holds no role: the same', async () => {
    start({ roomAccess: { '300000000000000001': { allowFrom: [who(2)] } } })
    await strangerWrote(who(2), chat(2))
    expect(sent).toEqual([{ channel: chat(2), line: PAIR.room }])
    expect(waiting()).toEqual([])
  })
  test('a stranger beside them still gets a code, and the owners still hear of the stranger only', async () => {
    start({ people: [who(1)] })
    await strangerWrote(who(1), chat(1))
    await strangerWrote(who(3), chat(3))
    expect(sent.map(s => s.line)).toEqual([PAIR.room, PAIR.request + ' · รหัสของคุณ a00000'])
    expect(waiting()).toEqual([who(3)])
    expect(told).toEqual(['Someone · ID ' + who(3)])
  })
  test('the watch that follows the file keeps what was told, so the hour holds across it', async () => {
    start({ people: [who(1)] })
    await strangerWrote(who(1), chat(1))
    await syncPairing()
    await strangerWrote(who(1), chat(1))
    expect(sent.length).toBe(1)
  })
  test('with DM open the plugin answers them; with the switch off or another DM policy the app says nothing', async () => {
    start({ people: [who(1)], allowFrom: [OWNER, who(1)] })
    await strangerWrote(who(1), chat(1))
    start({ people: [who(1)], requests: false })
    await strangerWrote(who(1), chat(1))
    start({ people: [who(1)], dmPolicy: 'pairing' })
    await strangerWrote(who(1), chat(1))
    expect(sent).toEqual([])
    expect(waiting()).toEqual([])
  })
  test('the rule by itself, and the card is one the clean-up of old notices knows', () => {
    const on = { requests: true, dmPolicy: 'allowlist', allowFrom: [OWNER] }
    expect(knownAsks(on, who(1), true, undefined, START)).toBe('tell')
    expect(knownAsks(on, who(1), true, START - ROOM_NOTE_MS + 1, START)).toBe('quiet')
    expect(knownAsks(on, who(1), true, START - ROOM_NOTE_MS, START)).toBe('tell')
    expect(knownAsks(on, who(1), false, undefined, START)).toBeNull()
    expect(knownAsks(on, OWNER, true, undefined, START)).toBeNull()
    expect(knownAsks({ ...on, requests: false }, who(1), true, undefined, START)).toBeNull()
    expect(knownAsks({ ...on, dmPolicy: 'disabled' }, who(1), true, undefined, START)).toBeNull()
    const card = roomOnlyCard(START)
    expect(card.content).toBe(PAIR.room)
    expect(PAIR_LINE.test(card.content)).toBe(true)
    expect(JSON.stringify(card)).not.toContain('รหัสของคุณ')
  })
})

describe('when the app must stay out', () => {
  test('the switch is off: nothing is written and nothing is sent', async () => {
    start({ requests: false })
    await strangerWrote(who(1), chat(1))
    expect(sent).toEqual([])
    expect(access().pending).toEqual({})
  })
  test('the plugin takes the requests itself, or takes no messages: the app does not add its own', async () => {
    for (const dmPolicy of ['pairing', 'disabled']) {
      start({ dmPolicy })
      await strangerWrote(who(1), chat(1))
      expect(sent).toEqual([])
      expect(access().pending).toEqual({})
    }
  })
  test('someone on the list is the plugin\'s to answer', async () => {
    start({ allowFrom: [OWNER, who(1)] })
    await strangerWrote(who(1), chat(1))
    expect(sent).toEqual([])
  })
})

describe('an owner refuses', () => {
  test('that person gets no new request for a day, and one again after it', async () => {
    await strangerWrote(who(1), chat(1))
    const a = access()
    delete a.pending.a00000
    writeFileSync(ACCESS, JSON.stringify(a))
    noteDenied(who(1))
    sent = []
    await strangerWrote(who(1), chat(1))
    now += 23 * HOUR
    await strangerWrote(who(1), chat(1))
    expect(sent).toEqual([])
    expect(access().pending).toEqual({})
    now += 2 * HOUR
    await strangerWrote(who(1), chat(1))
    expect(sent.map(s => s.line)).toEqual([`${PAIR.request} · รหัสของคุณ a00001`])
  })
  test('the cards in that person\'s DM are cleared once the request is gone', async () => {
    await strangerWrote(who(1), chat(1))
    const a = access()
    delete a.pending.a00000
    writeFileSync(ACCESS, JSON.stringify(a))
    noteDenied(who(1))
    await syncPairing()
    expect(cleared).toEqual([who(1)])
  })
})

describe('three people wait', () => {
  test('a fourth gets no answer and no place, and the owners hear of three', async () => {
    for (const n of [1, 2, 3, 4]) await strangerWrote(who(n), chat(n))
    expect(sent.map(s => s.channel)).toEqual([chat(1), chat(2), chat(3)])
    expect(waiting()).toEqual([who(1), who(2), who(3)])
    expect(told.length).toBe(3)
  })
  test('a place frees when one of them is approved, and the approved one is not cleared', async () => {
    for (const n of [1, 2, 3]) await strangerWrote(who(n), chat(n))
    const a = access()
    delete a.pending.a00000
    a.allowFrom.push(who(1))
    writeFileSync(ACCESS, JSON.stringify(a))
    await syncPairing()
    expect(cleared).toEqual([])
    await strangerWrote(who(4), chat(4))
    expect(waiting()).toEqual([who(2), who(3), who(4)])
  })
})

describe('a request nobody answers', () => {
  test('is dropped after its hour, its cards are cleared, and the person may ask anew', async () => {
    await strangerWrote(who(1), chat(1))
    now += HOUR + 1000
    await syncPairing()
    expect(access().pending).toEqual({})
    expect(cleared).toEqual([who(1)])
    sent = []
    await strangerWrote(who(1), chat(1))
    expect(sent.map(s => s.line)).toEqual([`${PAIR.request} · รหัสของคุณ a00001`])
  })
  test('before its hour it stays', async () => {
    await strangerWrote(who(1), chat(1))
    now += HOUR - 1000
    await syncPairing()
    expect(waiting()).toEqual([who(1)])
    expect(cleared).toEqual([])
  })
})

describe('the owners are not flooded', () => {
  test('eight people over a day are announced, the ninth is not, though each still gets a card', async () => {
    for (let n = 0; n < 9; n++) {
      // Each one is approved at once, so a place is always free, and they come three hours apart.
      await strangerWrote(`1000000000000002${String(n).padStart(2, '0')}`, `2000000000000002${String(n).padStart(2, '0')}`)
      const a = access()
      a.pending = {}
      writeFileSync(ACCESS, JSON.stringify(a))
      now += 2.9 * HOUR
    }
    expect(sent.length).toBe(9)
    expect(told.length).toBe(8)
  })
})

describe('the plugin writes an older copy of its file back', () => {
  test('a request that vanished that way is put back, and one an owner refused is not', async () => {
    await strangerWrote(who(1), chat(1))
    const kept = access().pending.a00000
    const a = access()
    a.pending = {}
    writeFileSync(ACCESS, JSON.stringify(a))
    runTimers()
    expect(access().pending.a00000).toEqual(kept)

    await strangerWrote(who(2), chat(2))
    const b = access()
    delete b.pending.a00001
    writeFileSync(ACCESS, JSON.stringify(b))
    noteDenied(who(2))
    runTimers()
    expect(Object.keys(access().pending)).toEqual(['a00000'])
  })
  test('one that was approved meanwhile is not put back either', async () => {
    await strangerWrote(who(1), chat(1))
    const entry = access().pending.a00000
    const a = access()
    a.pending = {}
    a.allowFrom.push(who(1))
    writeFileSync(ACCESS, JSON.stringify(a))
    keepRequest('a00000', entry)
    expect(access().pending).toEqual({})
  })
})

describe('the plugin took the request (DM policy "pairing")', () => {
  test('the app answers with its card, takes the plugin\'s English line down, and tells the owners', async () => {
    start({ dmPolicy: 'pairing' })
    const a = access()
    a.pending = { b0b0b0: { senderId: who(1), chatId: chat(1), createdAt: START, expiresAt: START + HOUR, replies: 1 } }
    writeFileSync(ACCESS, JSON.stringify(a))
    lines[chat(1)] = [{ id: '300000000000000001', content: 'Pairing required — run in Claude Code:\n\n/discord:access pair b0b0b0' }, { id: '300000000000000002', content: 'คำตอบของ AI' }]
    await syncPairing()
    expect(sent).toEqual([{ channel: chat(1), line: `${PAIR.request} · รหัสของคุณ b0b0b0` }])
    expect(told.length).toBe(1)
    // The two looks are seconds apart on the real bot: here one after the other.
    for (const look of timers.splice(0)) { look(); await Bun.sleep(15) }
    expect(deleted).toEqual(['300000000000000001'])
    expect(lines[chat(1)].map(x => x.content)).toEqual(['คำตอบของ AI'])
  })
})

test('what the app remembers is kept in its own folder, not the plugin\'s', async () => {
  await strangerWrote(who(1), chat(1))
  const state = JSON.parse(readFileSync(join(LOCAL, 'pairing-handled.json'), 'utf8'))
  expect(Object.keys(state.handled)).toEqual(['a00000'])
  expect(Object.keys(access())).not.toContain('handled')
})
