// When the app pulls the game repositories and reads the listed rooms for /progress-record
// (lib/progress-hooks.ts, docs/ADR-015 decision 3). Held: a round's pull prepares once; while that round
// runs or waits for an answer nothing is pulled or read again; a recorded round keeps its reading; outside
// rounds the repositories are pulled on the owner's timer; the settings file is written again once a pull
// is done, so it never names the commit from before it (audit D2).
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { ROUND_MS, progressHooks, resetRounds, type HookDeps } from '../../settings-app/lib/progress-hooks'

const HOME = 'C:/x/bot'
const T0 = Date.UTC(2026, 10, 14, 13, 0, 0)
let calls: string[]
let now: number
let waiting: boolean
let every: number
const deps = (): Partial<HookDeps> => ({
  prepare: async (h, why) => { calls.push(`prepare ${why}`) },
  readRooms: async () => { calls.push('rooms') },
  commitRead: () => { calls.push('commit') },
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
  resetRounds()
})

describe('a round', () => {
  test('its pull prepares the game repositories and reads the rooms, then writes the settings file again', async () => {
    progressHooks(deps()).onPull!(HOME)
    await settle()
    expect(calls).toEqual(['prepare round', 'rooms', 'settings'])
  })
  test('a second pull while the round runs (the push retried, someone\'s own pull) reads nothing again', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
    now += 10 * 60_000
    h.onPull!(HOME)
    await settle()
    expect(calls.filter(c => c === 'prepare round')).toHaveLength(1)
    expect(calls.filter(c => c === 'rooms')).toHaveLength(1)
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
  test('a round that recorded nothing for 45 minutes is taken as stopped', async () => {
    const h = progressHooks(deps())
    h.onPull!(HOME)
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
