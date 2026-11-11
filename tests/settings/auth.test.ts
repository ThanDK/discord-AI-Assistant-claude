// The app's front door (lib/auth.ts): the key of this PC, sessions, one-time login links, rate limits and the
// cookie. Until 2026-11-11 only 40% of its lines ran in any unit test; the rest was held by the attack and
// http suites, which need a running staging app and are run by hand (docs/ADR-010).
import { CONFIG, LOCAL, seed } from './setup'
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  LOCAL_USER, allow, checkKey, clearCookie, consumeLink, createSession, endSession, lifetimes, linkMinutes, listSessions,
  lookupSession, mintLink, readCookie, revokeAllExcept, revokeById, revokeUser, rotateKey, sessionCookie,
} from '../../settings-app/lib/auth'

const OWNER = '100000000000000001'
const KEY_FILE = join(LOCAL, 'settings.key')
const SESSIONS_FILE = join(LOCAL, 'sessions.json')
const T0 = Date.UTC(2026, 10, 11, 12, 0, 0)
const HOUR = 3_600_000
const DAY = 24 * HOUR
const config = (security?: object) => ({ $schemaVersion: 6, owners: [OWNER], ...(security ? { security } : {}) })
const keyOnDisk = () => readFileSync(KEY_FILE, 'utf8')
const at = (ms: number) => setSystemTime(new Date(ms))

// The module keeps its state for the whole run (as the app does), so every test starts it from a known
// place: default settings, a new key, no sessions, and a clock of its own.
beforeEach(() => {
  seed({ config: config() })
  at(T0)
  rotateKey()
  revokeAllExcept('')
})
afterEach(() => setSystemTime())

describe('the key of this PC', () => {
  test('only the exact key passes', () => {
    const key = keyOnDisk()
    expect(key).toMatch(/^[0-9a-f]{48}$/)
    expect(checkKey(key)).toBe(true)
    for (const wrong of [null, undefined, '', key.slice(0, -1), key + '0', key.toUpperCase(), ' ' + key, key.replace(/.$/, c => (c === '0' ? '1' : '0'))]) {
      expect([wrong, checkKey(wrong)]).toEqual([wrong, false])
    }
  })
  test('a new key replaces the old one and ends the sessions opened with it, and no others', () => {
    const old = keyOnDisk()
    const local = createSession(LOCAL_USER, 'local', '127.0.0.1', 'ua')
    const discord = createSession(OWNER, 'discord-oauth', '203.0.113.9', 'ua')
    rotateKey()
    expect(keyOnDisk()).not.toBe(old)
    expect(checkKey(old)).toBe(false)
    expect(checkKey(keyOnDisk())).toBe(true)
    expect(lookupSession(local)).toBeNull()
    expect(lookupSession(discord)?.userId).toBe(OWNER)
  })
})

describe('sessions', () => {
  test('a session is found by its token, and by nothing else', () => {
    const token = createSession(OWNER, 'discord-dm', '203.0.113.9', 'Browser/1')
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(lookupSession(token)).toMatchObject({ userId: OWNER, via: 'discord-dm', ip: '203.0.113.9', ua: 'Browser/1', created: T0, expires: T0 + 7 * DAY })
    for (const wrong of [null, '', token.slice(1), token + 'A', 'x'.repeat(43)]) expect(lookupSession(wrong)).toBeNull()
  })
  test('the file holds a hash of the token, never the token', () => {
    const token = createSession(OWNER, 'local', '127.0.0.1', 'ua')
    const file = readFileSync(SESSIONS_FILE, 'utf8')
    expect(file).not.toContain(token)
    expect(Object.keys(JSON.parse(file))[0]).toMatch(/^[0-9a-f]{64}$/)
  })
  test('a very long browser name is cut, not stored whole', () => {
    const token = createSession(OWNER, 'local', '127.0.0.1', 'x'.repeat(5000))
    expect(lookupSession(token)?.ua.length).toBe(200)
  })
  test('signing out ends that session only', () => {
    const a = createSession(OWNER, 'local', '1', 'a')
    const b = createSession(OWNER, 'local', '2', 'b')
    endSession(a)
    endSession(null)
    expect(lookupSession(a)).toBeNull()
    expect(lookupSession(b)).not.toBeNull()
    expect(JSON.parse(readFileSync(SESSIONS_FILE, 'utf8'))).toEqual({ [Object.keys(JSON.parse(readFileSync(SESSIONS_FILE, 'utf8')))[0]]: expect.objectContaining({ ip: '2' }) })
  })
  test('one device, one person, or every other device can be signed out', () => {
    const mine = createSession(OWNER, 'local', '1', 'mine')
    const other = createSession(OWNER, 'discord-oauth', '2', 'other')
    const friend = createSession('100000000000000002', 'discord-dm', '3', 'friend')
    const idOf = (t: string) => lookupSession(t)!.id
    expect(listSessions().map(s => s.ua).sort()).toEqual(['friend', 'mine', 'other'])

    expect(revokeById('no-such-id')).toBe(false)
    expect(revokeById(idOf(other))).toBe(true)
    expect(lookupSession(other)).toBeNull()

    revokeUser('100000000000000002')
    expect(lookupSession(friend)).toBeNull()
    expect(lookupSession(mine)).not.toBeNull()

    const again = createSession(OWNER, 'local', '4', 'again')
    expect(revokeAllExcept(idOf(mine))).toBe(1)
    expect(lookupSession(again)).toBeNull()
    expect(listSessions().map(s => s.ua)).toEqual(['mine'])
  })
})

describe('when a session ends by itself', () => {
  test('unused for the idle time: gone, also from the file', () => {
    const token = createSession(OWNER, 'local', '1', 'ua')
    at(T0 + 72 * HOUR - 1000)
    expect(lookupSession(token)).not.toBeNull() // and this use starts the idle time again
    at(T0 + 72 * HOUR - 1000 + 72 * HOUR + 1)
    expect(lookupSession(token)).toBeNull()
    expect(JSON.parse(readFileSync(SESSIONS_FILE, 'utf8'))).toEqual({})
  })
  test('used every day, it still ends after the session lifetime', () => {
    const token = createSession(OWNER, 'local', '1', 'ua')
    for (let day = 1; day <= 6; day++) {
      at(T0 + day * DAY)
      expect(lookupSession(token)).not.toBeNull()
    }
    at(T0 + 7 * DAY + 1)
    expect(lookupSession(token)).toBeNull()
  })
  test('a shorter lifetime set later also ends sessions made before it', () => {
    const token = createSession(OWNER, 'local', '1', 'ua')
    at(T0 + 30 * HOUR)
    expect(lookupSession(token)).not.toBeNull()
    writeFileSync(CONFIG, JSON.stringify(config({ sessionTtlDays: 1, idleTtlHours: 24 })))
    expect(lifetimes()).toEqual({ sessionMs: DAY, idleMs: DAY })
    expect(lookupSession(token)).toBeNull()
  })
  test('the idle time is never longer than the session, whatever the file says', () => {
    writeFileSync(CONFIG, JSON.stringify(config({ sessionTtlDays: 2 })))
    expect(lifetimes()).toEqual({ sessionMs: 2 * DAY, idleMs: 2 * DAY })
  })
  test('expired sessions are not listed, and are dropped when the next one is made', () => {
    createSession(OWNER, 'local', '1', 'old')
    at(T0 + 8 * DAY)
    expect(listSessions()).toEqual([])
    createSession(OWNER, 'local', '2', 'new')
    expect(Object.values(JSON.parse(readFileSync(SESSIONS_FILE, 'utf8'))).map((s: any) => s.ua)).toEqual(['new'])
  })
  test('"last used" reaches the file at most every five minutes, not on every request', () => {
    const token = createSession(OWNER, 'local', '1', 'ua')
    const seenInFile = () => (Object.values(JSON.parse(readFileSync(SESSIONS_FILE, 'utf8')))[0] as { lastSeen: number }).lastSeen
    at(T0 + 60_000)
    lookupSession(token)
    expect(seenInFile()).toBe(T0)
    at(T0 + 5 * 60_000 + 1)
    lookupSession(token)
    expect(seenInFile()).toBe(T0 + 5 * 60_000 + 1)
  })
})

describe('one-time login links', () => {
  test('a link signs in the person it was made for, once', () => {
    const link = mintLink(OWNER)
    expect(link).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(consumeLink(link)).toBe(OWNER)
    expect(consumeLink(link)).toBeNull()
  })
  test('a wrong, empty or missing link signs in nobody, and does not spend a real one', () => {
    const link = mintLink(OWNER)
    for (const wrong of [null, '', link.slice(1), link + 'A']) expect(consumeLink(wrong)).toBeNull()
    expect(consumeLink(link)).toBe(OWNER)
  })
  test('a link is good for the minutes in the settings and not a moment longer', () => {
    expect(linkMinutes()).toBe(15)
    const inTime = mintLink(OWNER)
    const late = mintLink(OWNER)
    at(T0 + 15 * 60_000 - 1)
    expect(consumeLink(inTime)).toBe(OWNER)
    at(T0 + 15 * 60_000 + 1)
    expect(consumeLink(late)).toBeNull()
    // Asking for a new one clears the old ones out; the new one works.
    expect(consumeLink(mintLink(OWNER))).toBe(OWNER)
  })
  test('a shorter time in the settings applies to the next link', () => {
    writeFileSync(CONFIG, JSON.stringify(config({ loginLinkMinutes: 5 })))
    const link = mintLink(OWNER)
    at(T0 + 5 * 60_000 + 1)
    expect(consumeLink(link)).toBeNull()
  })
})

describe('rate limits', () => {
  test('so many tries in a window, then no more until it has passed', () => {
    const bucket = `test-a-${Math.random()}`
    expect([allow(bucket, 3, 60_000), allow(bucket, 3, 60_000), allow(bucket, 3, 60_000)]).toEqual([true, true, true])
    expect(allow(bucket, 3, 60_000)).toBe(false)
    at(T0 + 59_000)
    expect(allow(bucket, 3, 60_000)).toBe(false) // a refused try does not count as one and does not extend the wait
    at(T0 + 60_001)
    expect(allow(bucket, 3, 60_000)).toBe(true)
  })
  test('each address has its own count', () => {
    const a = `test-b-${Math.random()}`, b = `test-c-${Math.random()}`
    expect(allow(a, 1, 60_000)).toBe(true)
    expect(allow(a, 1, 60_000)).toBe(false)
    expect(allow(b, 1, 60_000)).toBe(true)
  })
  test('counts nobody has touched for an hour are forgotten, and a fresh count starts', () => {
    const bucket = `test-d-${Math.random()}`
    expect(allow(bucket, 1, 10 * 60_000)).toBe(true)
    at(T0 + HOUR + 61_000)
    expect(allow(`test-e-${Math.random()}`, 1, 1000)).toBe(true) // any call past a minute sweeps the old ones
    expect(allow(bucket, 1, 10 * 60_000)).toBe(true)
  })
})

describe('the cookie', () => {
  test('HttpOnly and Lax always, Secure over https, for as long as a session lasts', () => {
    expect(sessionCookie('tok', false)).toBe(`sid=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86_400}`)
    expect(sessionCookie('tok', true)).toBe(`sid=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86_400}; Secure`)
    expect(sessionCookie('tok', true, 12.9)).toContain('Max-Age=12;')
    writeFileSync(CONFIG, JSON.stringify(config({ sessionTtlDays: 1, idleTtlHours: 24 })))
    expect(sessionCookie('tok', false)).toContain('Max-Age=86400')
  })
  test('signing out sends a cookie that is already over', () => {
    expect(clearCookie(false)).toBe('sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
    expect(clearCookie(true)).toBe('sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure')
  })
  test('the session is read out of a cookie header, and a broken header reads as none', () => {
    expect(readCookie('a=1; sid=abc; b=2', 'sid')).toBe('abc')
    expect(readCookie('a=1', 'sid')).toBeNull()
    expect(readCookie(null, 'sid')).toBeNull()
    expect(readCookie('', 'sid')).toBeNull()
    expect(() => readCookie('sid=%E0%A4%A; x=%', 'sid')).not.toThrow()
  })
})

test('the key and the sessions file exist only as files of this app\'s own folder', () => {
  createSession(OWNER, 'local', '1', 'ua')
  expect(existsSync(KEY_FILE)).toBe(true)
  expect(existsSync(SESSIONS_FILE)).toBe(true)
})
