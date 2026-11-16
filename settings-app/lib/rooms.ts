// Which rooms the bot works in right now, and who may use them (docs/ADR-004). A room is switched
// with /on and /off (lib/slash.ts); the page keeps who may use it and can close it, never open it.
//
// The plugin re-reads access.json on every message, and this app is the only writer of its groups,
// so a room's state is what this file projects there:
//   closed    no entry: the plugin drops every message (server.ts:283-284) and refuses its tools
//             (server.ts:405-415), so an @mention cannot wake the bot.
//   open      requireMention false: every message from the people allowed reaches the bot.
//   draining  for a short time after closing, allowFrom holds only the application's own id. No
//             person matches (server.ts:287) and bots are dropped earlier (server.ts:806), so nobody
//             can wake the bot, while its tools still work (server.ts:412-413) and a job in progress
//             can still answer. Threads count as their parent room in all three (server.ts:280-282).
//
// The times live in .local/rooms.json, so a restart keeps them. While the app is stopped nothing
// could end an open room, so stopping closes every room and the next start reopens those whose
// time has not run out (audit R-5).
import { join } from 'node:path'
import {
  SNOWFLAKE, discordClientId, readAccess, readConfig, writeAccess, writeConfig, type Access, type GroupPolicy,
  type RoomAccess,
} from './store'
import { LOCAL_DIR } from './infra/paths'
import { readCache, writeJson } from './infra/json-file'
import { postToChannel } from './discord'
import { card } from './notices'
import { adminLog } from './logs'
import { devlog } from './infra/devlog'

export const ROOMS_FILE = join(LOCAL_DIR, 'rooms.json')
export const MAX_MINUTES = 480
// Long enough for a job that was running when the room closed to answer.
export const DRAIN_MS = 10 * 60_000
const TICK_MS = 5_000

export type OpenRoom = { until: number; by: string }
export type RoomsState = { open: Record<string, OpenRoom>; draining: Record<string, number> }

// A damaged or hand-edited file: whatever cannot be read as a room with a time is closed.
export function parseRoomsState(raw: any): RoomsState {
  const st: RoomsState = { open: {}, draining: {} }
  for (const [id, r] of Object.entries<any>(raw?.open ?? {})) {
    if (SNOWFLAKE.test(id) && typeof r?.until === 'number' && Number.isFinite(r.until)) st.open[id] = { until: r.until, by: String(r.by ?? '') }
  }
  for (const [id, until] of Object.entries<any>(raw?.draining ?? {})) {
    if (SNOWFLAKE.test(id) && typeof until === 'number' && Number.isFinite(until)) st.draining[id] = until
  }
  return st
}

// What access.json must say. Pure. An owner can always talk in a room with a list of people: an
// owner who ran /on and then went unheard would have no way to tell why. An empty list means everyone
// in the room, as in the plugin. Without an application id there is nothing to put in a draining
// entry, and an empty list there would let everyone in: such a room closes at once.
// A room of a server that is not chosen (ADR-019 S2) is closed, whatever its time says: taking a server off the
// list stops its rooms at the next projection, and so does a room that names no server.
export const inChosenServer = (r: RoomAccess | undefined, servers: string[]): boolean => !!r?.guild && servers.includes(r.guild)
export function groupsFor(st: RoomsState, rooms: Record<string, RoomAccess>, owners: string[], clientId: string, now: number, servers: string[]): Record<string, GroupPolicy> {
  const out: Record<string, GroupPolicy> = {}
  if (SNOWFLAKE.test(clientId)) {
    for (const [id, until] of Object.entries(st.draining)) if (until > now) out[id] = { requireMention: true, allowFrom: [clientId] }
  }
  for (const [id, r] of Object.entries(st.open)) {
    if (r.until <= now || !Object.hasOwn(rooms, id) || !inChosenServer(rooms[id], servers)) continue
    const list = rooms[id].allowFrom
    out[id] = { requireMention: false, allowFrom: list.length ? [...new Set([...list, ...owners])] : [] }
  }
  return out
}

const sameList = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()
function sameGroups(a: Access['groups'], b: Record<string, GroupPolicy>): boolean {
  const ids = Object.keys(a)
  return ids.length === Object.keys(b).length && ids.every(id => Object.hasOwn(b, id) && a[id]?.requireMention === b[id].requireMention && sameList(a[id]?.allowFrom ?? [], b[id].allowFrom))
}

const readState = () => parseRoomsState(readCache<unknown>(ROOMS_FILE, {}))
let state: RoomsState = readState()
// From suspendRooms() until the process exits: nothing may write a room back into access.json.
let stopping = false
// Reading the file again is what a new start does.
export function loadRooms(): RoomsState {
  stopping = false
  state = readState()
  return state
}
export const openRooms = (): Record<string, OpenRoom> => ({ ...state.open })
export const drainingRooms = (): Record<string, number> => ({ ...state.draining })

// Anything else that wrote groups (the plugin's own /discord:access, a stale write) is put back, and
// mentionPatterns goes: nothing wakes the bot but an open room.
function project(st: RoomsState, now = Date.now()): void {
  if (stopping) return
  const cfg = readConfig()
  const want = groupsFor(st, cfg.roomAccess, cfg.owners, discordClientId(), now, cfg.guildIds)
  const a = readAccess()
  if (sameGroups(a.groups, want) && a.mentionPatterns === undefined) return
  a.groups = want
  delete a.mentionPatterns
  writeAccess(a)
}

// access.json first: when that write fails nothing has changed, and the caller hears about it.
function commit(next: RoomsState, now = Date.now()): void {
  project(next, now)
  state = next
  writeJson(ROOMS_FILE, state)
}
const copy = (): RoomsState => ({ open: { ...state.open }, draining: { ...state.draining } })

export function openRoom(id: string, minutes: number, by: string, now = Date.now()): number {
  const next = copy()
  const until = now + minutes * 60_000
  next.open[id] = { until, by }
  delete next.draining[id]
  commit(next, now)
  devlog.info('rooms.state', { actor: by, result: 'open', channel: id, minutes })
  return until
}

// To draining, so a job in progress can still answer. False when the room was not open.
export function closeRoom(id: string, reason: string, now = Date.now()): boolean {
  if (!state.open[id]) return false
  const next = copy()
  delete next.open[id]
  next.draining[id] = now + DRAIN_MS
  commit(next, now)
  devlog.info('rooms.state', { result: 'close', channel: id, reason })
  return true
}

// Back in line after a change of who may use a room.
export const syncRooms = (): void => project(state)

// A room taken off the list: closed at once, with no draining.
function forget(id: string): void {
  const next = copy()
  delete next.open[id]
  delete next.draining[id]
  commit(next)
}

// `guild`: the server of a room added now; a room already listed keeps the one it has.
export function saveRoomAccess(id: string, allowFrom: string[], guild?: string): void {
  const cfg = readConfig()
  const server = cfg.roomAccess[id]?.guild ?? guild
  cfg.roomAccess[id] = server ? { allowFrom, guild: server } : { allowFrom }
  writeConfig(cfg)
  syncRooms()
}

export function removeRoom(id: string): void {
  const cfg = readConfig()
  delete cfg.roomAccess[id]
  writeConfig(cfg)
  forget(id)
}

// A person who leaves leaves every room's list. An empty list means everyone, and removing a person
// must never widen a room, so a room left with nobody comes off the list. Returns those rooms.
export function removeFromRooms(userId: string): string[] {
  const cfg = readConfig()
  const emptied: string[] = []
  for (const [id, r] of Object.entries(cfg.roomAccess)) {
    if (!r.allowFrom.includes(userId)) continue
    r.allowFrom = r.allowFrom.filter(x => x !== userId)
    if (!r.allowFrom.length) { delete cfg.roomAccess[id]; emptied.push(id) }
  }
  writeConfig(cfg)
  for (const id of emptied) forget(id)
  syncRooms()
  return emptied
}

// Who may switch a room and clear it: owners always; otherwise the room's own list, or the DM
// allowlist when the room is open to everyone (so nobody can open such a room by being in it).
export function canControl(roomId: string, userId: string, rooms: Record<string, RoomAccess>, owners: string[], dmAllow: string[]): boolean {
  if (owners.includes(userId)) return true
  if (!Object.hasOwn(rooms, roomId)) return false
  const list = rooms[roomId].allowFrom
  return list.length ? list.includes(userId) : dmAllow.includes(userId)
}

// Before the app stops (POST /internal/shutdown): nothing would be left to end an open room. The
// times stay saved for the next start. The process still runs for a moment after this, and a tick or
// a /on in that moment only changes the saved times (R-5, found again by the QC of 2026-11-05).
export function suspendRooms(): number {
  stopping = true
  const a = readAccess()
  const n = Object.keys(a.groups).length
  a.groups = {}
  writeAccess(a)
  if (n) devlog.info('rooms.state', { result: 'suspend', rooms: n })
  return n
}

export const ROOM_EXPIRED = '⏱️ หมดเวลาแล้ว บอตปิดในห้องนี้ · ผู้ที่มีสิทธิ์สั่ง /on เพื่อเปิดอีกครั้ง'
export const roomExpiredCard = (now: number) =>
  card({ content: ROOM_EXPIRED, title: '⏱️ หมดเวลาแล้ว บอตปิดในห้องนี้', description: 'ผู้ที่มีสิทธิ์สั่ง /on เพื่อเปิดอีกครั้ง', color: 'off', footer: 'room', now })

// Ends what ran out of time and puts access.json back in line. Independent of the gateway: a room
// closes on time when the connection for commands is down, and when Discord is unreachable.
export async function roomsTick(now = Date.now()): Promise<void> {
  const cfg = readConfig()
  const next = copy()
  const expired: string[] = []
  let changed = false
  for (const [id, r] of Object.entries(next.open)) {
    if (r.until <= now) { delete next.open[id]; next.draining[id] = now + DRAIN_MS; expired.push(id); changed = true }
    else if (!Object.hasOwn(cfg.roomAccess, id) || !inChosenServer(cfg.roomAccess[id], cfg.guildIds)) { delete next.open[id]; changed = true }
  }
  for (const [id, until] of Object.entries(next.draining)) {
    if (until <= now) { delete next.draining[id]; changed = true }
  }
  if (changed) commit(next, now)
  else project(state, now)
  // After the commit: a room says it closed once, and only once it has.
  for (const id of expired) {
    adminLog('system', 'ห้องหมดเวลาแล้วปิดเอง', id)
    devlog.info('rooms.state', { result: 'expired', channel: id })
    await postToChannel(id, roomExpiredCard(now)).catch(e => devlog.warn('rooms.notice', { result: 'not posted', error: (e as Error).message }))
  }
}

let started = false
export function startRooms(): void {
  if (started) return
  started = true
  project(state) // reopens what has time left; what ran out is closed and announced by the first tick
  const loop = async () => {
    try { await roomsTick() } catch (e) { console.error(`rooms: ${(e as Error).message}`) }
    setTimeout(loop, TICK_MS)
  }
  void loop()
}
