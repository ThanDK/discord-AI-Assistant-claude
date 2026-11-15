// Rooms (lib/rooms.ts) and what they project into the plugin's access.json. The expected entries are
// read against the plugin's own rules: no entry drops every message (server.ts:283-284) and refuses
// its tools (server.ts:405-415); a non-empty allowFrom drops everyone else (server.ts:287); bots are
// dropped first (server.ts:806). The gate below repeats those rules.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ACCESS, CONFIG, LOCAL, seed } from './setup'
import {
  DRAIN_MS, ROOM_EXPIRED, canControl, closeRoom, drainingRooms, groupsFor, loadRooms, openRoom, openRooms, parseRoomsState,
  removeFromRooms, removeRoom, roomsTick, saveRoomAccess, suspendRooms, syncRooms,
} from '../../settings-app/lib/rooms'
import { readConfig, roomAccessOf } from '../../settings-app/lib/store'

const OWNER = '100000000000000001'
const DEV = '100000000000000002'
const OTHER = '100000000000000003'
const CLIENT = '100000000000000010'
const ROOM = '200000000000000001'
const ROOM2 = '200000000000000002'
const NOW = 1_800_000_000_000

const access = () => JSON.parse(readFileSync(ACCESS, 'utf8'))
const config = () => JSON.parse(readFileSync(CONFIG, 'utf8'))

// The plugin's gate for a person's message in a room, without the @mention check (a closed room never
// gets that far, an open room does not require it, and a draining room lets no person through first).
function pluginHears(groups: Record<string, any>, room: string, sender: string, mentioned: boolean): boolean {
  const policy = groups[room]
  if (!policy) return false
  const list = policy.allowFrom ?? []
  if (list.length > 0 && !list.includes(sender)) return false
  if ((policy.requireMention ?? true) && !mentioned) return false
  return true
}
// The plugin's outbound check (fetchAllowedChannel): is the bot's reply tool allowed in this room?
const pluginCanReply = (groups: Record<string, any>, room: string) => room in groups

const GUILD = '300000000000000001'
// The file names its one server the old way (guildId) and its rooms name none: each room is read as that server's.
function fresh(rooms: Record<string, { allowFrom: string[]; guild?: string }> = { [ROOM]: { allowFrom: [DEV] } }, clientId = CLIENT) {
  seed({
    config: { $schemaVersion: 6, owners: [OWNER], guildId: GUILD, clientId, roomAccess: rooms },
    access: { dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} },
  })
  loadRooms()
}

beforeEach(() => fresh())

describe('what a room looks like to the plugin', () => {
  test('closed: no entry, so an @mention cannot wake the bot and its tools are refused', () => {
    const g = groupsFor({ open: {}, draining: {} }, { [ROOM]: { allowFrom: [DEV], guild: GUILD } }, [OWNER], CLIENT, NOW, [GUILD])
    expect(g).toEqual({})
    expect(pluginHears(g, ROOM, OWNER, true)).toBe(false)
    expect(pluginCanReply(g, ROOM)).toBe(false)
  })

  test('open: every message of the people allowed, with no @mention, and an owner is always heard', () => {
    const g = groupsFor({ open: { [ROOM]: { until: NOW + 1000, by: DEV } }, draining: {} }, { [ROOM]: { allowFrom: [DEV], guild: GUILD } }, [OWNER], CLIENT, NOW, [GUILD])
    expect(g[ROOM].requireMention).toBe(false)
    expect(g[ROOM].allowFrom.sort()).toEqual([OWNER, DEV].sort())
    expect(pluginHears(g, ROOM, DEV, false)).toBe(true)
    expect(pluginHears(g, ROOM, OWNER, false)).toBe(true)
    expect(pluginHears(g, ROOM, OTHER, true)).toBe(false)
  })

  test('open to everyone stays an empty list, with no owner added: a list of owners would shut people out', () => {
    const g = groupsFor({ open: { [ROOM]: { until: NOW + 1000, by: OWNER } }, draining: {} }, { [ROOM]: { allowFrom: [], guild: GUILD } }, [OWNER], CLIENT, NOW, [GUILD])
    expect(g[ROOM].allowFrom).toEqual([])
    expect(pluginHears(g, ROOM, OTHER, false)).toBe(true)
  })

  test('draining: nobody can wake the bot, even with an @mention, and its reply still goes out', () => {
    const g = groupsFor({ open: {}, draining: { [ROOM]: NOW + 1000 } }, { [ROOM]: { allowFrom: [DEV], guild: GUILD } }, [OWNER], CLIENT, NOW, [GUILD])
    expect(g[ROOM]).toEqual({ requireMention: true, allowFrom: [CLIENT] })
    for (const person of [OWNER, DEV, OTHER]) expect(pluginHears(g, ROOM, person, true)).toBe(false)
    expect(pluginCanReply(g, ROOM)).toBe(true)
  })

  test('draining with no application id closes at once: an empty list would let everyone in', () => {
    expect(groupsFor({ open: {}, draining: { [ROOM]: NOW + 1000 } }, {}, [OWNER], '', NOW, [GUILD])).toEqual({})
  })

  test('out of time, or no longer on the list: closed', () => {
    const rooms = { [ROOM]: { allowFrom: [DEV], guild: GUILD } }
    expect(groupsFor({ open: { [ROOM]: { until: NOW, by: DEV } }, draining: {} }, rooms, [OWNER], CLIENT, NOW, [GUILD])).toEqual({})
    expect(groupsFor({ open: {}, draining: { [ROOM]: NOW } }, rooms, [OWNER], CLIENT, NOW, [GUILD])).toEqual({})
    expect(groupsFor({ open: { [ROOM2]: { until: NOW + 1000, by: DEV } }, draining: {} }, rooms, [OWNER], CLIENT, NOW, [GUILD])).toEqual({})
  })

  // ADR-019 S2, case 4: the bot is public, so it can be added to a server nobody chose. A room there is closed.
  test('a room of a server that is not chosen, or that names no server, is closed whatever its time says', () => {
    const open = { open: { [ROOM]: { until: NOW + 1000, by: DEV } }, draining: {} }
    const rooms = { [ROOM]: { allowFrom: [DEV], guild: GUILD } }
    expect(Object.keys(groupsFor(open, rooms, [OWNER], CLIENT, NOW, [GUILD]))).toEqual([ROOM])
    expect(groupsFor(open, rooms, [OWNER], CLIENT, NOW, ['300000000000000002'])).toEqual({})
    expect(groupsFor(open, rooms, [OWNER], CLIENT, NOW, [])).toEqual({})
    expect(groupsFor(open, { [ROOM]: { allowFrom: [DEV] } }, [OWNER], CLIENT, NOW, [GUILD])).toEqual({})
  })
})

describe('on and off', () => {
  test('/on writes the room into access.json and its time into the file; /off drains it', () => {
    const until = openRoom(ROOM, 30, DEV, NOW)
    expect(until).toBe(NOW + 30 * 60_000)
    expect(access().groups[ROOM].requireMention).toBe(false)
    expect(JSON.parse(readFileSync(join(LOCAL, 'rooms.json'), 'utf8')).open[ROOM]).toEqual({ until, by: DEV })
    expect(closeRoom(ROOM, 'test', NOW + 1000)).toBe(true)
    expect(access().groups[ROOM]).toEqual({ requireMention: true, allowFrom: [CLIENT] })
    expect(openRooms()[ROOM]).toBeUndefined()
    expect(drainingRooms()[ROOM]).toBe(NOW + 1000 + DRAIN_MS)
  })

  test('closing a room that is not open says so and changes nothing', () => {
    expect(closeRoom(ROOM, 'test', NOW)).toBe(false)
    expect(access().groups).toEqual({})
  })

  test('/on during draining opens it again, for the people allowed', () => {
    openRoom(ROOM, 30, DEV, NOW)
    closeRoom(ROOM, 'test', NOW)
    openRoom(ROOM, 30, DEV, NOW + 1000)
    expect(drainingRooms()[ROOM]).toBeUndefined()
    expect(access().groups[ROOM].requireMention).toBe(false)
  })

  test('a failed write to access.json changes nothing: the caller hears about it', () => {
    writeFileSync(ACCESS, 'not json')
    expect(() => openRoom(ROOM, 30, DEV, NOW)).toThrow()
    expect(openRooms()[ROOM]).toBeUndefined()
    expect(existsSync(join(LOCAL, 'rooms.json'))).toBe(false)
  })
})

describe('time running out', () => {
  test('an expired room drains, then closes, and tells the room once', async () => {
    const logs: string[] = []
    const realLog = console.log
    console.log = (...a: unknown[]) => { logs.push(a.join(' ')) } // safe mode prints the post instead of sending it
    try {
      openRoom(ROOM, 1, DEV, NOW)
      await roomsTick(NOW + 59_000)
      expect(access().groups[ROOM].requireMention).toBe(false)
      expect(logs.length).toBe(0)
      await roomsTick(NOW + 60_000)
      expect(access().groups[ROOM]).toEqual({ requireMention: true, allowFrom: [CLIENT] })
      expect(logs.filter(l => l.includes(ROOM_EXPIRED)).length).toBe(1)
      await roomsTick(NOW + 61_000)
      expect(logs.filter(l => l.includes(ROOM_EXPIRED)).length).toBe(1)
      await roomsTick(NOW + 60_000 + DRAIN_MS)
      expect(access().groups).toEqual({})
      expect(drainingRooms()).toEqual({})
    } finally {
      console.log = realLog
    }
  })

  test('anything else that wrote to the groups is put back, and mentionPatterns goes', async () => {
    const a = access()
    a.groups[ROOM2] = { requireMention: true, allowFrom: [] }
    a.mentionPatterns = ['claude']
    writeFileSync(ACCESS, JSON.stringify(a))
    await roomsTick(NOW)
    expect(access().groups).toEqual({})
    expect(access().mentionPatterns).toBeUndefined()
  })

  test('a room that left the list while open closes on the next tick', async () => {
    openRoom(ROOM, 30, DEV, NOW)
    const c = config()
    c.roomAccess = {}
    writeFileSync(CONFIG, JSON.stringify(c))
    await roomsTick(NOW + 1000)
    expect(openRooms()).toEqual({})
    expect(access().groups).toEqual({})
  })

  test('keeps working with no way to reach Discord: closing comes first, the post only after', async () => {
    const ch = '200000000000000009'
    fresh({ [ch]: { allowFrom: [DEV] } })
    openRoom(ch, 1, DEV, NOW)
    await roomsTick(NOW + 60_000)
    expect(access().groups[ch]).toEqual({ requireMention: true, allowFrom: [CLIENT] })
  })
})

describe('the app stopping and starting (R-5)', () => {
  test('stopping closes every room and keeps the times; starting reopens only what has time left', async () => {
    fresh({ [ROOM]: { allowFrom: [DEV] }, [ROOM2]: { allowFrom: [DEV] } })
    openRoom(ROOM, 60, DEV, NOW)
    openRoom(ROOM2, 1, DEV, NOW)
    expect(suspendRooms()).toBe(2)
    expect(access().groups).toEqual({})
    const saved = JSON.parse(readFileSync(join(LOCAL, 'rooms.json'), 'utf8'))
    expect(Object.keys(saved.open).sort()).toEqual([ROOM, ROOM2].sort())
    loadRooms()
    await roomsTick(NOW + 2 * 60_000)
    const g = access().groups
    expect(g[ROOM].requireMention).toBe(false)
    expect(g[ROOM2]).toEqual({ requireMention: true, allowFrom: [CLIENT] }) // ran out while stopped
    expect(openRooms()[ROOM2]).toBeUndefined()
  })

  test('a tick between stopping and the exit cannot put a room back: nothing would be left to end it', async () => {
    openRoom(ROOM, 60, DEV, NOW)
    expect(suspendRooms()).toBe(1)
    await roomsTick(NOW + 1000)
    expect(access().groups).toEqual({})
  })

  test('a /on between stopping and the exit opens nothing now, and the next start opens it', async () => {
    suspendRooms()
    const until = openRoom(ROOM, 60, DEV, NOW)
    expect(access().groups).toEqual({})
    expect(JSON.parse(readFileSync(join(LOCAL, 'rooms.json'), 'utf8')).open[ROOM].until).toBe(until)
    loadRooms()
    await roomsTick(NOW + 1000)
    expect(access().groups[ROOM].requireMention).toBe(false)
  })

  test('a room that runs out between stopping and the exit stays closed, and tells the room once', async () => {
    const logs: string[] = []
    const realLog = console.log
    console.log = (...a: unknown[]) => { logs.push(a.join(' ')) } // safe mode prints the post instead of sending it
    try {
      openRoom(ROOM, 1, DEV, NOW)
      suspendRooms()
      await roomsTick(NOW + 60_000)
      expect(access().groups).toEqual({})
      expect(openRooms()[ROOM]).toBeUndefined()
      expect(logs.filter(l => l.includes(ROOM_EXPIRED)).length).toBe(1)
    } finally {
      console.log = realLog
    }
  })

  test('a damaged file: every room closed, and the app carries on', () => {
    expect(parseRoomsState(null)).toEqual({ open: {}, draining: {} })
    expect(parseRoomsState({ open: { [ROOM]: { until: 'soon' }, x: { until: 1 } }, draining: { [ROOM]: 'x' } })).toEqual({ open: {}, draining: {} })
    writeFileSync(join(LOCAL, 'rooms.json'), 'garbage')
    expect(loadRooms()).toEqual({ open: {}, draining: {} })
  })
})

describe('who may use a room', () => {
  const rooms = { [ROOM]: { allowFrom: [DEV], guild: GUILD }, [ROOM2]: { allowFrom: [], guild: GUILD } }
  test('owners always, even in a room not on the list', () => {
    expect(canControl(ROOM, OWNER, rooms, [OWNER], [])).toBe(true)
    expect(canControl('200000000000000099', OWNER, rooms, [OWNER], [])).toBe(true)
  })
  test('the room\'s list, and nobody else', () => {
    expect(canControl(ROOM, DEV, rooms, [OWNER], [])).toBe(true)
    expect(canControl(ROOM, OTHER, rooms, [OWNER], [OTHER])).toBe(false)
  })
  test('a room open to everyone: the DM allowlist only, as canControl always was', () => {
    expect(canControl(ROOM2, OTHER, rooms, [OWNER], [])).toBe(false)
    expect(canControl(ROOM2, OTHER, rooms, [OWNER], [OTHER])).toBe(true)
  })
  test('a room not on the list: nobody but owners', () => {
    expect(canControl('200000000000000099', DEV, rooms, [OWNER], [DEV])).toBe(false)
  })
  test('a name from Object.prototype is no room', () => {
    expect(canControl('constructor', DEV, rooms, [OWNER], [DEV])).toBe(false)
  })
})

describe('the list on the page', () => {
  test('a saved list reaches an open room at once', () => {
    openRoom(ROOM, 30, DEV, NOW + 3600_000)
    saveRoomAccess(ROOM, [OTHER])
    expect(config().roomAccess[ROOM].allowFrom).toEqual([OTHER])
    syncRooms()
    expect(access().groups[ROOM].allowFrom.sort()).toEqual([OWNER, OTHER].sort())
  })

  test('taking a room off the list closes it at once, with no draining', () => {
    openRoom(ROOM, 30, DEV, NOW + 3600_000)
    removeRoom(ROOM)
    expect(config().roomAccess[ROOM]).toBeUndefined()
    expect(access().groups).toEqual({})
    expect(drainingRooms()).toEqual({})
  })

  test('a person who leaves leaves every list; a room left with nobody closes, never opens to everyone', () => {
    fresh({ [ROOM]: { allowFrom: [DEV] }, [ROOM2]: { allowFrom: [DEV, OTHER] } })
    openRoom(ROOM, 30, DEV, NOW + 3600_000)
    expect(removeFromRooms(DEV)).toEqual([ROOM])
    const c = config()
    expect(c.roomAccess[ROOM]).toBeUndefined()
    expect(c.roomAccess[ROOM2].allowFrom).toEqual([OTHER])
    expect(access().groups).toEqual({})
  })

  test('a hand-edited list is read safely: bad entries are no room, and a list of only bad ids never means everyone', () => {
    expect(roomAccessOf({ [ROOM]: { allowFrom: ['nonsense'] } })).toEqual({})
    expect(roomAccessOf({ [ROOM]: { allowFrom: 'x' }, abc: { allowFrom: [] } })).toEqual({})
    expect(roomAccessOf({ [ROOM]: { allowFrom: [DEV, DEV, 'x'] }, [ROOM2]: { allowFrom: [] } })).toEqual({ [ROOM]: { allowFrom: [DEV] }, [ROOM2]: { allowFrom: [] } })
    expect(roomAccessOf(['x'])).toEqual({})
    expect(roomAccessOf(undefined)).toEqual({})
    writeFileSync(CONFIG, JSON.stringify({ owners: [OWNER], roomAccess: { [ROOM]: { allowFrom: ['bad'] } } }))
    expect(readConfig().roomAccess).toEqual({})
  })
})
