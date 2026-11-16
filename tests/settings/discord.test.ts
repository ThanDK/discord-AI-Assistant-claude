// The app's calls to Discord's REST API (lib/discord.ts), against a stand-in for `fetch`: nothing here reaches
// Discord. What is held: a test instance never writes, what each answer of Discord becomes, one retry on a
// rate limit, what is remembered and for how long, and that a login link never gets a preview.
import { CONFIG, STATE, seed } from './setup'
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type * as Discord from '../../settings-app/lib/discord'

// Each test has a copy of lib/discord.ts of its own: bun loads a module again for each new query after its path,
// and the modules it imports stay shared. So a test starts with nothing remembered, and what it remembers reaches
// no other test and no other file. Before, each test moved the clock a day on instead; the last tests then left
// servers, rooms and people dated in the future, and a file run after this one in the same process got them in
// place of its own (ADR-021). Bun counts a copy's lines as lib/discord.ts's, so the coverage gate sees them.
// When the Discord adapter has a way to forget (ADR-022, stage S6), this becomes that call.
let copies = 0
let D: typeof Discord

const ENV = join(STATE, '.env')
const realFetch = globalThis.fetch
type Call = { url: string; method: string; auth: string | null }
let calls: Call[] = []
// Answers by path: a value, or a list of values used one call after another.
let answers: Record<string, unknown> = {}
const json = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status })
// For the tests about how long something is remembered: the clock moves on from where it is now.
const later = (ms: number) => setSystemTime(new Date(Date.now() + ms))

beforeEach(async () => {
  D = await import(`../../settings-app/lib/discord.ts?test=${++copies}`)
  seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], guildId: '300000000000000001' } })
  writeFileSync(ENV, 'OTHER=1\nDISCORD_BOT_TOKEN=made-up-token-for-tests \n')
  calls = []
  answers = {}
  globalThis.fetch = (async (input: unknown, init: RequestInit = {}) => {
    const url = String(input)
    const path = url.replace('https://discord.com/api/v10', '')
    calls.push({ url, method: init.method ?? 'GET', auth: new Headers(init.headers).get('authorization') })
    const a = answers[path]
    const next = Array.isArray(a) ? a.shift() : a
    if (next instanceof Error) throw next
    return next instanceof Response ? next : next === undefined ? json({ message: 'Unknown' }, 404) : json(next)
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
  setSystemTime()
})

describe('one call', () => {
  test('the token is read from the plugin\'s file, and no file means no call', async () => {
    expect(D.botToken()).toBe('made-up-token-for-tests')
    rmSync(ENV)
    expect(D.botToken()).toBeNull()
    await expect(D.discord('/users/@me')).rejects.toMatchObject({ status: 409 })
    writeFileSync(ENV, 'SOMETHING_ELSE=1\n')
    expect(D.botToken()).toBeNull()
    expect(calls).toEqual([])
  })
  test('a read goes to Discord with the bot\'s token, and its answer comes back', async () => {
    answers['/users/1'] = { id: '1', username: 'a' }
    expect(await D.discord('/users/1')).toEqual({ id: '1', username: 'a' })
    expect(calls).toEqual([{ url: 'https://discord.com/api/v10/users/1', method: 'GET', auth: 'Bot made-up-token-for-tests' }])
  })
  test('a test instance never writes to Discord, whatever is asked', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) await expect(D.discord('/channels/1/messages', { method })).rejects.toMatchObject({ status: 409 })
    await D.postToChannel('1', { content: 'x', embeds: [] } as never)
    await D.sendToChannel('1', 'x')
    await D.sendDM('1', 'x')
    expect(calls).toEqual([])
  })
  test('"no content" is null, and a refusal carries Discord\'s own status and words', async () => {
    answers['/a'] = json(null, 204)
    expect(await D.discord('/a')).toBeNull()
    answers['/b'] = json({ message: 'Missing Access' }, 403)
    const e = await D.discord('/b').catch(x => x)
    expect(e).toBeInstanceOf(D.DiscordError)
    expect(e).toMatchObject({ status: 502, discordStatus: 403 })
    expect(e.message).toContain('403')
    expect(e.message).toContain('Missing Access')
    // An answer that is not JSON is still an error, with the status alone.
    answers['/c'] = new Response('<html>', { status: 500 })
    await expect(D.discord('/c')).rejects.toMatchObject({ discordStatus: 500 })
  })
  test('a rate limit is waited out and tried once more, never twice', async () => {
    answers['/d'] = [json({ retry_after: 0.001 }, 429), { ok: 1 }]
    expect(await D.discord('/d')).toEqual({ ok: 1 })
    expect(calls.length).toBe(2)
    answers['/e'] = [json({ retry_after: 0.001 }, 429), json({ retry_after: 0.001, message: 'slow down' }, 429), { ok: 1 }]
    await expect(D.discord('/e')).rejects.toMatchObject({ discordStatus: 429 })
    expect(calls.length).toBe(4)
  })
  test('a call that cannot connect fails as itself', async () => {
    answers['/f'] = new Error('socket hang up')
    await expect(D.discord('/f')).rejects.toThrow('socket hang up')
  })
})

describe('people', () => {
  test('a person\'s shown name, handle and picture', async () => {
    answers['/users/100000000000000011'] = { id: '100000000000000011', username: 'handle', global_name: 'Shown Name', avatar: 'abc' }
    expect(await D.userInfo('100000000000000011')).toEqual({ id: '100000000000000011', name: 'Shown Name', username: 'handle', avatar: 'https://cdn.discordapp.com/avatars/100000000000000011/abc.png?size=96' })
    // No name of their own: the handle. No picture: one of Discord's six defaults, picked from the id.
    answers['/users/100000000000000012'] = { id: '100000000000000012', username: 'plain', global_name: null, avatar: null }
    const plain = await D.userInfo('100000000000000012')
    expect(plain?.name).toBe('plain')
    expect(plain?.avatar).toMatch(/^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/[0-5]\.png$/)
  })
  test('a person found is remembered; one not found is asked for again after 30 seconds', async () => {
    answers['/users/100000000000000013'] = { id: '100000000000000013', username: 'kept' }
    await D.userInfo('100000000000000013')
    await D.userInfo('100000000000000013')
    expect(calls.length).toBe(1)

    answers['/users/100000000000000014'] = [json({ message: 'timeout' }, 500), { id: '100000000000000014', username: 'late' }]
    expect(await D.userInfo('100000000000000014')).toBeNull()
    expect(await D.userInfo('100000000000000014')).toBeNull() // inside 30 seconds: not asked again
    expect(calls.length).toBe(2)
    later(31_000)
    expect((await D.userInfo('100000000000000014'))?.username).toBe('late')
  })
  test('many people at once: each asked once, and a miss does not fail the rest', async () => {
    answers['/users/100000000000000015'] = { id: '100000000000000015', username: 'one' }
    const out = await D.usersInfo(['100000000000000015', '100000000000000015', '100000000000000016'])
    expect(Object.keys(out).sort()).toEqual(['100000000000000015', '100000000000000016'])
    expect(out['100000000000000015']?.username).toBe('one')
    expect(out['100000000000000016']).toBeNull()
    expect(calls.length).toBe(2)
  })
})

describe('rooms and the bot itself', () => {
  // ADR-019 S3: one lister for the rooms page and the director page. Two listers once disagreed: a forum could be
  // read by a round and could not be opened with /on.
  test('every room that holds messages: text, announcement, forum, media, and the chat of a voice or stage room, in the server\'s order, with its server', async () => {
    const G = '300000000000000001'
    answers[`/guilds/${G}/channels`] = json([
      { id: 'c2', type: 4, name: 'Second', position: 2 }, { id: 'c1', type: 4, name: 'Art', position: 1 },
      { id: 'f1', type: 15, name: 'share-zone', parent_id: 'c1', position: 2 }, { id: 'm1', type: 16, name: 'gallery', parent_id: 'c1', position: 3 },
      { id: 'r1', type: 0, name: 'general', position: 0 }, { id: 'n1', type: 5, name: 'news', parent_id: 'c1', position: 1 },
      { id: 'v1', type: 2, name: 'voice', parent_id: 'c2', position: 0 }, { id: 's1', type: 13, name: 'stage', parent_id: 'c2', position: 1 },
      { id: 't1', type: 11, name: 'a-thread', parent_id: 'r1' }, { id: 'd1', type: 14, name: 'directory', position: 9 },
    ])
    const row = (id: string, name: string, category: string, kind: 'text' | 'forum' | 'voice', type: number) => ({ id, name, category, kind, type, guild: G, readable: null })
    expect(await D.serverRooms(G)).toEqual([
      row('r1', 'general', '', 'text', 0),
      row('n1', 'news', 'Art', 'text', 5), row('f1', 'share-zone', 'Art', 'forum', 15), row('m1', 'gallery', 'Art', 'forum', 16),
      row('v1', 'voice', 'Second', 'voice', 2), row('s1', 'stage', 'Second', 'voice', 13),
    ])
  })
  test('a server\'s rooms are remembered for a short while, each server on its own, and asked again when told to', async () => {
    const rooms = () => json([{ id: 'r1', type: 0, name: 'general', position: 0 }])
    answers['/guilds/300000000000000001/channels'] = [rooms(), rooms()]
    answers['/guilds/300000000000000002/channels'] = json([])
    const asked = () => calls.filter(c => c.url.endsWith('/channels')).length
    await D.serverRooms('300000000000000001')
    await D.serverRooms('300000000000000001')
    expect(asked()).toBe(1)
    expect(await D.serverRooms('300000000000000002')).toEqual([]) // another server is asked for
    expect(asked()).toBe(2)
    expect((await D.serverRooms('300000000000000001')).length).toBe(1) // and does not replace the first
    expect(asked()).toBe(2)
    await D.serverRooms('300000000000000001', true)
    expect(asked()).toBe(3)
  })
  // ADR-019 S1: the servers come from Discord, never from a typed id.
  test('the servers the bot is in, as Discord lists them, a page of 200 at a time', async () => {
    answers['/users/@me/guilds?limit=200'] = json([{ id: '300000000000000001', name: 'IT LEARNING', icon: 'abc' }, { id: '300000000000000002', name: 'Studio', icon: null }])
    expect(await D.botServers(true)).toEqual([
      { id: '300000000000000001', name: 'IT LEARNING', icon: 'https://cdn.discordapp.com/icons/300000000000000001/abc.png?size=64' },
      { id: '300000000000000002', name: 'Studio', icon: null },
    ])
  })
  // ADR-018 D7: a room the bot cannot read came back as "0 messages" with no word of why.
  test('each room says whether the bot may read it, from the server\'s roles, the bot\'s own roles and the room\'s overwrites', async () => {
    const BOT = '900000000000000001'
    const GUILD = '300000000000000001'
    const READ = String((1n << 10n) | (1n << 16n))
    answers['/users/@me'] = { id: BOT, username: 'bot', avatar: null }
    answers[`/guilds/${GUILD}/members/${BOT}`] = { roles: ['400000000000000001'] }
    answers[`/guilds/${GUILD}/roles`] = json([{ id: GUILD, permissions: READ }, { id: '400000000000000001', permissions: '0' }])
    answers[`/guilds/${GUILD}/channels`] = json([
      { id: 'open', type: 0, name: 'general', position: 0, permission_overwrites: [] },
      { id: 'staff', type: 0, name: 'staff-only', position: 1, permission_overwrites: [{ id: GUILD, type: 0, allow: '0', deny: String(1n << 10n) }] },
      { id: 'mine', type: 15, name: 'bot-forum', position: 2, permission_overwrites: [{ id: GUILD, type: 0, allow: '0', deny: String(1n << 10n) }, { id: '400000000000000001', type: 0, allow: READ, deny: '0' }] },
    ])
    expect((await D.serverRooms(GUILD, true)).map(r => [r.name, r.readable])).toEqual([['general', true], ['staff-only', false], ['bot-forum', true]])
  })
  test('the bot shows the name and picture people in the server see, else its own', async () => {
    answers['/users/@me'] = { id: '900000000000000001', username: 'bot', global_name: 'Global Bot', avatar: 'g1' }
    answers['/guilds/300000000000000001/members/900000000000000001'] = { nick: 'Server Nick', avatar: 's1' }
    expect(await D.botUser()).toEqual({ id: '900000000000000001', name: 'Server Nick', username: 'bot', avatar: 'https://cdn.discordapp.com/guilds/300000000000000001/users/900000000000000001/avatars/s1.png?size=96' })
  })
  test('not in the server: its own profile. No server set: the server is not asked', async () => {
    answers['/users/@me'] = { id: '900000000000000001', username: 'bot', global_name: 'Global Bot', avatar: 'g1' }
    expect(await D.botUser()).toMatchObject({ name: 'Global Bot', avatar: 'https://cdn.discordapp.com/avatars/900000000000000001/g1.png?size=96' })
    expect(calls.length).toBe(2)

    later(86_400_000)
    writeFileSync(CONFIG, JSON.stringify({ $schemaVersion: 6, owners: ['100000000000000001'] }))
    calls = []
    await D.botUser()
    expect(calls.map(c => c.url.replace('https://discord.com/api/v10', ''))).toEqual(['/users/@me'])
  })
  test('when Discord cannot be reached, the last name and picture stay', async () => {
    answers['/users/@me'] = { id: '900000000000000001', username: 'bot', global_name: 'Kept', avatar: null }
    await D.botUser()
    later(86_400_000)
    answers['/users/@me'] = json({ message: 'down' }, 503)
    expect((await D.botUser())?.name).toBe('Kept')
  })
})

test('plain text to a DM never gets a link preview and never pings; a card goes as it is', () => {
  // A preview would open a one-time login link before its owner does.
  expect(D.dmBody('https://example.test/login/abc')).toEqual({ content: 'https://example.test/login/abc', flags: 4, allowed_mentions: { parse: [] } })
  const card = { content: 'x', embeds: [{ title: 't', footer: { text: 'f' } }] }
  expect(D.dmBody(card as never)).toBe(card as never)
})
