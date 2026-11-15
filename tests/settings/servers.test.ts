// The Discord servers the bot works in (lib/servers.ts, docs/ADR-019): chosen from the ones Discord says the bot
// is in, never typed. The bot is public, so anyone can add it to a server of their own: a server nobody chose
// must be able to do nothing. Discord is a fake here.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { ACCESS, CONFIG, seed } from './setup'
import { guildIdsOf, readConfig, roomAccessOf, writeConfig } from '../../settings-app/lib/store'
import { loadRooms, openRoom, openRooms, roomsTick } from '../../settings-app/lib/rooms'
import { MAX_SERVERS, chosenRooms, inviteUrl, roomState, rowsOf, saveServers, serverOfRoom, type ServerRow } from '../../settings-app/lib/servers'
import type { RoomInfo, ServerInfo } from '../../settings-app/lib/discord'

const OWNER = '100000000000000001'
const CLIENT = '100000000000000010'
const HOME = '300000000000000001'
const SECOND = '300000000000000002'
const STRANGER = '300000000000000009'
const ROOM = '200000000000000001'
const NOW = Date.UTC(2026, 10, 15, 12, 0, 0)
const live = async (): Promise<ServerInfo[]> => [{ id: HOME, name: 'IT LEARNING', icon: null }, { id: SECOND, name: 'Studio', icon: null }]
const file = () => JSON.parse(readFileSync(CONFIG, 'utf8'))
const groups = () => JSON.parse(readFileSync(ACCESS, 'utf8')).groups

function fresh(config: Record<string, unknown> = {}) {
  seed({
    config: { $schemaVersion: 6, owners: [OWNER], clientId: CLIENT, guildId: HOME, roomAccess: { [ROOM]: { allowFrom: [] } }, ...config },
    access: { dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} },
  })
  loadRooms()
}
beforeEach(() => fresh())

describe('the file', () => {
  test('a file from before names one server: it is read as the chosen set, and its rooms as that server\'s', () => {
    expect(readConfig().guildIds).toEqual([HOME])
    expect(readConfig().roomAccess[ROOM]).toEqual({ allowFrom: [], guild: HOME })
  })
  // A release from before the list reads only `guildId`. On 2026-11-15 a write dropped that key while such a
  // release was running, and it lost its server: every write keeps the key as a mirror of the first server.
  test('the old key is kept in every write as the first chosen server, so an older release still finds it', async () => {
    expect(readConfig().guildId).toBe(HOME)
    await saveServers([SECOND, HOME], true, live)
    expect(file().guildIds).toEqual([SECOND, HOME])
    expect(file().guildId).toBe(SECOND)
    // Any other write keeps it too.
    writeConfig({ ...readConfig(), sessionName: 'x' })
    expect(file().guildId).toBe(SECOND)
    // No server chosen: the key goes, and the list stays, empty.
    await saveServers([], true, live)
    expect('guildId' in file()).toBe(false)
    expect(file().guildIds).toEqual([])
    // The list wins over a key someone typed by hand.
    fresh({ guildId: SECOND, guildIds: [HOME] })
    expect(readConfig().guildId).toBe(HOME)
  })
  test('the list wins over the old key; ids that are not ids are dropped, and a repeat counts once', () => {
    expect(guildIdsOf({ guildId: HOME, guildIds: [SECOND, SECOND, 'x', 5] })).toEqual([SECOND])
    expect(guildIdsOf({ guildId: 'nope' })).toEqual([])
    expect(guildIdsOf({})).toEqual([])
  })
  test('a room that names no server takes one only when there is exactly one to take', () => {
    expect(roomAccessOf({ [ROOM]: { allowFrom: [] } }, HOME)[ROOM].guild).toBe(HOME)
    expect(roomAccessOf({ [ROOM]: { allowFrom: [] } })[ROOM].guild).toBeUndefined()
    expect(roomAccessOf({ [ROOM]: { allowFrom: [], guild: SECOND } }, HOME)[ROOM].guild).toBe(SECOND)
    fresh({ guildId: undefined, guildIds: [HOME, SECOND] })
    expect(readConfig().roomAccess[ROOM].guild).toBeUndefined()
  })
})

describe('choosing servers', () => {
  test('adding a server asks first, names it, and then writes the list', async () => {
    const asked = await saveServers([HOME, SECOND], false, live)
    expect('confirm' in asked && asked.confirm[0].text).toContain('Studio')
    expect(file().guildId).toBe(HOME)
    expect(await saveServers([HOME, SECOND], true, live)).toEqual({ added: [SECOND], removed: [] })
    expect(file().guildIds).toEqual([HOME, SECOND])
    // The rooms keep their server through the write.
    expect(file().roomAccess[ROOM]).toEqual({ allowFrom: [], guild: HOME })
  })
  test('only a server Discord says the bot is in can be added, and nothing is added when Discord cannot be asked', async () => {
    await expect(saveServers([HOME, STRANGER], true, live)).rejects.toMatchObject({ status: 400 })
    await expect(saveServers([HOME, SECOND], true, async () => { throw new Error('timeout') })).rejects.toMatchObject({ status: 502 })
    await expect(saveServers([HOME, 'not-an-id'], true, live)).rejects.toMatchObject({ status: 400 })
    await expect(saveServers('x', true, live)).rejects.toMatchObject({ status: 400 })
    // More servers than the list may hold: refused before anything is asked of Discord.
    const many = Array.from({ length: MAX_SERVERS + 1 }, (_, n) => String(300000000000000100n + BigInt(n)))
    await expect(saveServers(many, true, async () => many.map(id => ({ id, name: id, icon: null })))).rejects.toMatchObject({ status: 400 })
    expect(readConfig().guildIds).toEqual([HOME])
  })
  test('taking a server off needs no answer from Discord, asks first with the rooms it closes, and closes them at once', async () => {
    openRoom(ROOM, 60, OWNER, NOW)
    expect(Object.keys(groups())).toEqual([ROOM])
    const down = async (): Promise<ServerInfo[]> => { throw new Error('down') }
    const asked = await saveServers([], false, down)
    expect('confirm' in asked && asked.confirm[0].text).toContain('1 ห้องปิดทันที')
    expect('confirm' in asked && asked.confirm[0].text).toContain('ไม่เหลือเซิร์ฟเวอร์')
    expect(await saveServers([], true, down)).toEqual({ added: [], removed: [HOME] })
    expect(groups()).toEqual({})
    // The next tick ends its time too, so choosing the server again does not reopen it by itself.
    await roomsTick(NOW + 1000)
    expect(openRooms()).toEqual({})
  })
  test('the same list again changes nothing and asks nothing', async () => {
    expect(await saveServers([HOME], false, async () => { throw new Error('not asked') })).toEqual({ added: [], removed: [] })
  })
})

describe('what the pages are told', () => {
  const row = (id: string, selected: boolean, present: boolean | null): ServerRow => ({ id, name: id, icon: null, selected, present })
  test('the servers Discord lists, which are chosen, and a chosen one the bot is no longer in', () => {
    expect(rowsOf([{ id: HOME, name: 'A', icon: null }, { id: STRANGER, name: 'Someone', icon: null }], [HOME, SECOND])).toEqual([
      { id: HOME, name: 'A', icon: null, selected: true, present: true },
      { id: STRANGER, name: 'Someone', icon: null, selected: false, present: true },
      { id: SECOND, name: SECOND, icon: null, selected: true, present: false },
    ])
    // Discord could not be asked: the chosen ones are still shown, and nothing is said of where the bot is.
    expect(rowsOf(null, [HOME])).toEqual([{ id: HOME, name: HOME, icon: null, selected: true, present: null }])
  })
  test('a listed room Discord does not show: deleted only when its server was read; otherwise why', () => {
    const servers = [row(HOME, true, true), row(SECOND, false, true)]
    expect(roomState(true, HOME, servers, {})).toBe('ok')
    expect(roomState(false, HOME, servers, {})).toBe('gone')
    expect(roomState(false, HOME, servers, { [HOME]: 'timeout' })).toBe('unknown')
    expect(roomState(false, HOME, [row(HOME, true, null)], {})).toBe('unknown')
    expect(roomState(false, HOME, [row(HOME, true, false)], {})).toBe('left')
    expect(roomState(false, SECOND, servers, {})).toBe('unselected')
    expect(roomState(false, undefined, servers, {})).toBe('unselected')
    expect(roomState(false, STRANGER, servers, {})).toBe('unselected')
  })
  test('each chosen server is read on its own: one that fails is named, and the other\'s rooms are all there', async () => {
    fresh({ guildId: undefined, guildIds: [HOME, SECOND] })
    const room = (id: string, guild: string): RoomInfo => ({ id, name: 'r', category: '', kind: 'text', type: 0, guild, readable: null })
    const r = await chosenRooms(false, async g => { if (g === SECOND) throw new Error('Discord ตอบกลับ 503'); return [room(ROOM, g)] })
    expect(r.rooms.map(x => x.id)).toEqual([ROOM])
    expect(r.failed).toEqual({ [SECOND]: 'Discord ตอบกลับ 503' })
  })
  test('a room already listed keeps its server without asking Discord', async () => {
    expect(await serverOfRoom(ROOM)).toBe(HOME)
  })
  test('the invite link is taken only in the shape Discord\'s own link has', async () => {
    expect(await inviteUrl(async () => 'javascript:alert(1)')).toBeNull()
    expect(await inviteUrl(async () => { throw new Error('no client id') })).toBeNull()
    const url = 'https://discord.com/oauth2/authorize?client_id=100000000000000010&scope=bot+applications.commands&permissions=274878016576&integration_type=0'
    expect(await inviteUrl(async () => `${url}\n`)).toBe(url)
  })
})
