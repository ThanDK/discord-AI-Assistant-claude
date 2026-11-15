// When the app pulls the game repositories and reads the listed rooms for /progress-record
// (lib/progress-hooks.ts, docs/ADR-015 decision 3). Held: a round's pull prepares once; once that round has
// written anything, or while it waits for an answer, nothing is pulled or read again; a recorded round keeps
// its reading; outside rounds the repositories are pulled on the owner's timer; the settings file is written
// again once a pull is done, so it never names the commit from before it (audit D2).
//
// The use audit of 2026-11-14 (findings 3, 4, 9, 23): one sign (the memory was pulled) stood for three things,
// an order, the retry of a push, and an order sent again after a round stopped, and a round was "over" at the
// build although its own steps still commit, push and may pull once more. An order sent again within 45
// minutes of a stopped round read nothing. The rounds below are the ones the steps can really take.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { RETRY_MS, ROUND_MS, progressHooks, resetRounds, type HookDeps } from '../../settings-app/lib/progress-hooks'

const HOME = 'C:/x/bot'
const T0 = Date.UTC(2026, 10, 14, 13, 0, 0)
let calls: string[]
let now: number
let waiting: boolean
let every: number
let pushed: boolean | null
const deps = (): Partial<HookDeps> => ({
  pushed: () => pushed,
  prepare: async (h, why) => { calls.push(`prepare ${why}`) },
  readRooms: async () => { calls.push('rooms') },
  commitRead: (_h, built) => { calls.push(built === false ? 'commit-refused' : 'commit') },
  dropRoomsFile: (_h, older) => { calls.push(older === undefined ? 'drop' : 'drop-old') },
  writeSettings: () => { calls.push('settings') },
  waiting: () => waiting,
  pullMinutes: () => every,
  now: () => now,
})
const settle = () => new Promise(r => setTimeout(r, 0))

beforeEach(() => {
  calls = []
  now = T0
  waiting = false
  every = 15
  pushed = true
  resetRounds()
})

describe('a round', () => {
  test('its pull prepares the game repositories and reads the rooms, then writes the settings file again', async () => {
    progressHooks(deps()).onPull!(HOME)
    await settle()
    expect(calls).toEqual(['prepare round', 'rooms', 'settings'])
  })
  const count = (what: string) => calls.filter(c => c === what).length
  // Was "a second pull while the round runs reads nothing again", which held the fault: the bot's steps pull
  // only at the start of a round and at the retry of a push, so a pull with nothing written since the last
  // one is an order sent again, and it must be read for.
  test('an order sent again after a round that stopped before it wrote anything is read for again', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    now += 3 * 60_000
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(2)
    expect(count('rooms')).toBe(2)
  })
  test('a pull while the round is writing its files, before the report is built, reads nothing again', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    now += 10 * 60_000
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(1)
    expect(count('rooms')).toBe(1)
  })
  test('the pull of a push that is retried, right after the build with the commit not on GitHub yet, is the same round', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    h.onBuilt!(HOME, 1)
    pushed = false
    now += 60_000
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(1)
    // And it opened nothing: the timer pulls again, and the next order is a new round.
    const on15 = Math.floor(now / 60_000 / 15) * 15 * 60_000 + 15 * 60_000
    h.onMinute!(HOME, on15)
    pushed = true
    now = on15 + 60_000
    h.onPull!(HOME)
    await settle()
    expect(count('prepare timer')).toBe(1)
    expect(count('prepare round')).toBe(2)
  })
  test('a round built and never pushed: one pull is its retry, and the order after that is read for', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    h.onBuilt!(HOME, 1)
    pushed = false
    h.onPull!(HOME)
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(2)
  })
  test('a round built and never pushed, and the next order long after: it is read for', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    h.onBuilt!(HOME, 1)
    pushed = false
    now += RETRY_MS + 1
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(2)
  })
  test('a round that gave up on the report and committed what it had is over: the next order is read for', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    h.onCommit!(HOME)
    now += 5 * 60_000
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(2)
  })
  // The use audit of 2026-11-14, finding 15: the files of a refused round are committed all the same (what
  // it read must not be lost), its cursor among them. So the reading that cursor names is kept as read, as
  // for a built round: left waiting, the forum's own point would have moved while its posts kept none.
  test('a refused round that committed keeps the reading its cursor names, and the rooms file goes', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    await settle()
    h.onData!(HOME)
    calls = []
    h.onCommit!(HOME)
    // Kept as of a round the app refused: no other point of its cursor.json is taken (lib/progress-rooms.ts commitRead).
    expect(calls).toEqual(['commit-refused', 'drop'])
  })
  test('the commit of a question, of a round that wrote nothing, and of a built round keep no reading by themselves', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    await settle()
    calls = []
    // A commit while the round has written nothing: not this round's.
    h.onCommit!(HOME)
    expect(calls).toEqual([])
    // The commit of its question: the round waits.
    h.onData!(HOME)
    waiting = true
    h.onCommit!(HOME)
    expect(calls).toEqual([])
    waiting = false
    // The commit of a built round: its reading was kept when the report was built.
    h.onBuilt!(HOME, 1)
    calls = []
    h.onCommit!(HOME)
    expect(calls).toEqual([])
  })
  test('the commit of a question does not end the round: it goes on when the answer comes', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    waiting = true
    h.onCommit!(HOME)
    h.onPull!(HOME)
    waiting = false
    now += 60_000
    h.onPull!(HOME)
    await settle()
    expect(count('prepare round')).toBe(1)
  })
  test('the pull of an answer turn reads nothing again: the round keeps what it read before it asked', async () => {
    waiting = true
    progressHooks(deps()).onPull!(HOME)
    await settle()
    expect(calls).toEqual([])
  })
  test('once its report is built, its reading is kept, the rooms file goes, and the next pull is a new round', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    await settle()
    calls = []
    h.onBuilt!(HOME, 1)
    expect(calls).toEqual(['commit', 'drop'])
    calls = []
    h.onPull!(HOME)
    await settle()
    expect(calls).toEqual(['prepare round', 'rooms', 'settings'])
  })
  test('a round that wrote and then recorded nothing for 45 minutes is taken as stopped', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    h.onData!(HOME)
    now += ROUND_MS + 1
    h.onPull!(HOME)
    await settle()
    expect(calls.filter(c => c === 'prepare round')).toHaveLength(2)
  })
  test('a preparation that fails still writes the settings file again', async () => {
    progressHooks({ ...deps(), prepare: async () => { throw new Error('no') } }).onPull!(HOME)
    await settle()
    await settle()
    expect(calls).toEqual(['rooms', 'settings'])
  })
})

// The app's own sending of a round's last message (lib/progress-announce.ts) is told of the app's look at a
// round, of a push, and is asked once a minute; a failure of it never reaches the timer.
describe('the round\'s last message', () => {
  test('a look at a round, a push and the minute are passed on, and an error of the minute is kept in', async () => {
    const said: string[] = []
    const h = progressHooks({ ...deps(), reportSeen: (_h, r, at) => { said.push(`look ${r} ${at - T0}`) }, commitSeen: (_h, at) => { said.push(`commit ${at - T0}`) }, pushSeen: (_h, at) => { said.push(`push ${at - T0}`) }, announceDue: async (_h, at) => { said.push(`minute ${at - T0}`); throw new Error('Discord is away') } })
    h.onReport!(HOME, 7, T0 + 1000)
    now = T0 + 1500
    h.onCommit!(HOME)
    h.onPushed!(HOME, T0 + 2000)
    h.onMinute!(HOME, T0 + 60_000)
    await settle()
    expect(said).toEqual(['look 7 1000', 'commit 1500', 'push 2000', 'minute 60000'])
    // The rest of the minute still ran.
    expect(calls).toContain('drop-old')
  })
})

describe('outside rounds', () => {
  test('the repositories are pulled on the owner\'s timer, on the minute that divides by it', async () => {
    const h = progressHooks(deps())
    const minute = (n: number) => Math.floor(T0 / 60_000 / 15) * 15 * 60_000 + n * 60_000
    h.onMinute!(HOME, minute(1))
    h.onMinute!(HOME, minute(15))
    await settle()
    expect(calls.filter(c => c === 'prepare timer')).toHaveLength(1)
    expect(calls.filter(c => c === 'drop-old')).toHaveLength(2)
  })
  test('not while a round runs, not while it waits for an answer, and not at all when the timer is 0', async () => {
    const h = progressHooks(deps())
    const on15 = Math.floor(T0 / 60_000 / 15) * 15 * 60_000
    now = on15
    h.onPull!(HOME)
    await settle()
    calls = []
    h.onMinute!(HOME, on15 + 15 * 60_000)
    resetRounds()
    waiting = true
    h.onMinute!(HOME, on15 + 30 * 60_000)
    waiting = false
    every = 0
    h.onMinute!(HOME, on15 + 45 * 60_000)
    await settle()
    expect(calls.filter(c => c.startsWith('prepare'))).toEqual([])
  })
})
