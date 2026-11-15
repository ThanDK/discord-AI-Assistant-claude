// The slash commands (lib/slash.ts): who may do what, from the interaction's payload, and what each
// command does to the room and to Discord. Discord is a fake here: every REST call is recorded.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ACCESS, LOCAL, ROOT, seed, withinDiscordLimits } from './setup'
import { closeRoom, drainingRooms, loadRooms, openRoom, openRooms, roomExpiredCard } from '../../settings-app/lib/rooms'
import { CLEAR_LOOK, COMMANDS, clearMessages, clearSummary, decide, helpCard, offCard, registerCommands, removeCommands, runInteraction, slashStatus, startSlash, type SlashDeps, type View } from '../../settings-app/lib/slash'
import { DiscordError } from '../../settings-app/lib/discord'
import { COLOR, FOOTER } from '../../settings-app/lib/notices'

const OWNER = '100000000000000001'
const DEV = '100000000000000002'
const OTHER = '100000000000000003'
const CLIENT = '100000000000000010'
const GUILD = '300000000000000001'
const ROOM = '200000000000000001'
const OPEN_ROOM = '200000000000000002'
const THREAD = '200000000000000003'
const DM = '200000000000000004'

const view = (over: Partial<View> = {}): View => ({
  owners: [OWNER], guildIds: [GUILD], rooms: { [ROOM]: { allowFrom: [DEV] }, [OPEN_ROOM]: { allowFrom: [] } }, dmAllow: [OWNER], dmPolicy: 'allowlist', open: {}, defaultMinutes: 60, ...over,
})
const command = (name: string, user = OWNER, over: any = {}, options?: unknown[]) => ({
  id: '500000000000000001', application_id: CLIENT, token: 'interaction-token', type: 2, guild_id: GUILD, member: { user: { id: user } },
  channel: { id: ROOM, type: 0 }, channel_id: ROOM, data: { name, ...(options ? { options } : {}) }, ...over,
})
const dmCommand = (name: string, user = OWNER, options?: unknown[]) => ({
  id: '500000000000000001', application_id: CLIENT, token: 'interaction-token', type: 2, user: { id: user }, channel: { id: DM, type: 1 }, channel_id: DM, data: { name, ...(options ? { options } : {}) },
})

describe('what a command means', () => {
  test('not ours: buttons belong to the plugin and get no answer from this app', () => {
    expect(decide({ type: 3, data: { custom_id: 'perm:allow:abcde' } }, view())).toBeNull()
    expect(decide({ type: 1 }, view())).toBeNull()
    expect(decide({ type: 2, data: { name: 'something-else' } }, view())).toBeNull()
    expect(decide(null, view())).toBeNull()
  })

  test('/on: owner and the room\'s people; 60 minutes by default; 1-480 otherwise', () => {
    expect(decide(command('on'), view())).toMatchObject({ kind: 'on', room: ROOM, minutes: 60, user: OWNER })
    expect(decide(command('on', DEV), view())).toMatchObject({ kind: 'on', user: DEV })
    expect(decide(command('on', OWNER, {}, [{ name: 'minutes', value: 480 }]), view())).toMatchObject({ kind: 'on', minutes: 480 })
    expect(decide(command('on', OWNER, {}, [{ name: 'minutes', value: 1 }]), view())).toMatchObject({ kind: 'on', minutes: 1 })
    for (const value of [0, 481, 1.5, '30', -1]) expect(decide(command('on', OWNER, {}, [{ name: 'minutes', value }]), view())!.kind).toBe('refuse')
  })

  test('someone else gets a refusal only they see', () => {
    const d = decide(command('on', OTHER), view())!
    expect(d.kind).toBe('refuse')
    expect(decide(command('off', OTHER), view({ open: { [ROOM]: {} } }))!.kind).toBe('refuse')
    expect(decide(command('clear', OTHER), view())!.kind).toBe('refuse')
  })

  test('a room open to everyone: owner and the DM allowlist, not whoever is in the room', () => {
    const inRoom = { channel: { id: OPEN_ROOM, type: 0 }, channel_id: OPEN_ROOM }
    expect(decide(command('on', OTHER, inRoom), view())!.kind).toBe('refuse')
    expect(decide(command('on', OTHER, inRoom), view({ dmAllow: [OTHER] }))!.kind).toBe('on')
    expect(decide(command('on', OWNER, inRoom), view())!.kind).toBe('on')
  })

  test('who is asking comes from the payload: a message cannot say otherwise, and no id means no', () => {
    expect(decide(command('on', 'not-an-id'), view())!.kind).toBe('refuse')
    expect(decide({ ...command('on'), member: undefined }, view())!.kind).toBe('refuse')
  })

  test('another server, or none set up: refused even for an owner of this one', () => {
    expect(decide(command('on', OWNER, { guild_id: '300000000000000002' }), view())!.kind).toBe('refuse')
    expect(decide(command('on'), view({ guildIds: [] }))!.kind).toBe('refuse')
  })
  // ADR-019 S1: the bot is public, so it can sit in servers nobody chose. Every chosen server counts, and only those.
  test('a second chosen server counts like the first, and a server nobody chose is refused', () => {
    const two = view({ guildIds: [GUILD, '300000000000000002'] })
    expect(decide(command('help', OWNER, { guild_id: '300000000000000002' }), two)!.kind).toBe('help')
    expect(decide(command('on', OWNER, { guild_id: '300000000000000002' }), two)!.kind).toBe('on')
    expect(decide(command('help', OWNER, { guild_id: '300000000000000003' }), two)!.kind).toBe('refuse')
  })

  test('the emergency switch stops every command', () => {
    for (const name of ['on', 'off', 'clear', 'help']) {
      const d = decide(command(name), view({ dmPolicy: 'disabled', open: { [ROOM]: {} } }))!
      expect(d.kind).toBe('refuse')
      expect((d as any).text).toContain('ปิดรับข้อความ')
    }
    expect(decide(dmCommand('clear'), view({ dmPolicy: 'disabled' }))!.kind).toBe('refuse')
  })

  test('an owner in a room not on the list is told where to add it, and nothing opens', () => {
    const inNew = { channel: { id: '200000000000000099', type: 0 }, channel_id: '200000000000000099' }
    const d = decide(command('on', OWNER, inNew), view())!
    expect(d.kind).toBe('refuse')
    expect((d as any).text).toContain('หน้าห้อง')
  })

  test('a thread counts as its parent room, and a thread with no parent is refused', () => {
    const inThread = { channel: { id: THREAD, type: 11, parent_id: ROOM }, channel_id: THREAD }
    expect(decide(command('on', DEV, inThread), view())).toMatchObject({ kind: 'on', room: ROOM })
    expect(decide(command('on', OTHER, inThread), view())!.kind).toBe('refuse')
    expect(decide(command('off', DEV, inThread), view({ open: { [ROOM]: {} } }))).toMatchObject({ kind: 'off', room: ROOM })
    expect(decide(command('on', OWNER, { channel: { id: THREAD, type: 12 }, channel_id: THREAD }), view())!.kind).toBe('refuse')
    // /clear in a thread clears that thread; the right to do it comes from the parent room.
    expect(decide(command('clear', DEV, inThread), view())).toMatchObject({ kind: 'clear', channel: THREAD })
  })

  test('/off on a closed room says so, for the one who asked', () => {
    expect(decide(command('off', DEV), view())!.kind).toBe('refuse')
    expect(decide(command('off', DEV), view({ open: { [ROOM]: {} } }))!.kind).toBe('off')
  })

  test('/clear all: owners only; the room\'s people get the plain /clear', () => {
    const all = [{ name: 'all', value: true }]
    expect(decide(command('clear', OWNER, {}, all), view())).toMatchObject({ kind: 'clear', all: true })
    expect(decide(command('clear', DEV, {}, all), view())!.kind).toBe('refuse')
    expect(decide(command('clear', DEV), view())).toMatchObject({ kind: 'clear', all: false, channel: ROOM })
    expect(decide(command('clear', OWNER, {}, [{ name: 'all', value: false }]), view())).toMatchObject({ kind: 'clear', all: false })
    // An owner clears anywhere in the server, listed or not.
    expect(decide(command('clear', OWNER, { channel: { id: '200000000000000099', type: 0 }, channel_id: '200000000000000099' }), view())!.kind).toBe('clear')
  })

  test('in a DM: only /clear, only the bot\'s own, only owners and the DM allowlist', () => {
    expect(decide(dmCommand('clear'), view())).toMatchObject({ kind: 'clear', dm: true, all: false, channel: DM })
    expect(decide(dmCommand('clear', OWNER, [{ name: 'all', value: true }]), view())).toMatchObject({ kind: 'clear', dm: true, all: false, askedAll: true })
    expect(decide(dmCommand('clear', OTHER), view())!.kind).toBe('refuse')
    expect(decide(dmCommand('clear', OTHER), view({ dmAllow: [OTHER] }))!.kind).toBe('clear')
    expect(decide(dmCommand('on'), view())!.kind).toBe('refuse')
    expect(decide(dmCommand('off'), view())!.kind).toBe('refuse')
    // No guild and not a DM with the bot: nothing it could safely act on.
    expect(decide({ ...dmCommand('clear'), channel: { id: DM, type: 3 } }, view())!.kind).toBe('refuse')
  })
})

describe('/help', () => {
  const NOW = 1_800_000_000_000
  const inRoom = (id: string) => ({ channel: { id, type: 0 }, channel_id: id })
  const inThread = { channel: { id: THREAD, type: 11, parent_id: ROOM }, channel_id: THREAD }
  const fields = (m: ReturnType<typeof helpCard>) => Object.fromEntries((m.embeds[0].fields ?? []).map(f => [f.name, f.value]))
  const canUse = (m: ReturnType<typeof helpCard>) => fields(m)['คุณใช้คำสั่งไหนได้บ้างตอนนี้'].split('\n')
  const help = (i: any, v: View) => {
    const d = decide(i, v) as any
    return helpCard(i, d.room, v, NOW)
  }

  test('anyone may ask: in a room, in a thread, in a DM, on a room not on the list', () => {
    expect(decide(command('help', OTHER), view())).toMatchObject({ kind: 'help', user: OTHER, room: ROOM })
    expect(decide(command('help', OTHER, inThread), view())).toMatchObject({ kind: 'help', room: ROOM })
    expect(decide(dmCommand('help', OTHER), view())).toMatchObject({ kind: 'help', user: OTHER, room: null })
    expect(decide(command('help', OTHER, inRoom('200000000000000099')), view())).toMatchObject({ kind: 'help', room: '200000000000000099' })
  })

  test('another server is refused, and who asks still comes from the payload', () => {
    expect(decide(command('help', OWNER, { guild_id: '300000000000000002' }), view())!.kind).toBe('refuse')
    expect(decide(command('help'), view({ guildIds: [] }))!.kind).toBe('refuse')
    expect(decide(command('help', 'not-an-id'), view())!.kind).toBe('refuse')
  })

  test('a thread whose room cannot be read still gets an answer, with no room in it', () => {
    const lost = { channel: { id: THREAD, type: 12 }, channel_id: THREAD }
    expect(decide(command('help', OWNER, lost), view())).toMatchObject({ kind: 'help', room: null })
    expect(fields(help(command('help', OWNER, lost), view()))['ห้องนี้']).toBeUndefined()
  })

  test('it lists exactly what is registered, with what each does, how and who', () => {
    const m = help(command('help'), view())
    const listed = (m.embeds[0].fields ?? []).map(f => f.name).filter(n => n.startsWith('/'))
    // And /progress-record, which is typed as a message: it is in no menu, and people looked for it there (ADR-018).
    expect(listed).toEqual([...COMMANDS.map(c => `/${c.name}`), '/progress-record'])
    expect(fields(m)['/progress-record']).toContain('ไม่อยู่ในเมนูคำสั่ง')
    for (const c of COMMANDS) {
      const value = fields(m)[`/${c.name}`]
      expect(value).toContain(c.description)
      expect(value).toContain('วิธีใช้:')
      expect(value).toContain('ใครใช้ได้:')
      expect(m.content).toContain(`/${c.name}`)
    }
  })

  test('the default time is the one in the settings, not a number written here', () => {
    expect(fields(help(command('help'), view({ defaultMinutes: 25 })))['/on']).toContain('25 นาที')
    expect(fields(help(command('help'), view({ defaultMinutes: 25 })))['/on']).not.toContain('{minutes}')
  })

  test('the rights it shows are the rules themselves: owner, the room\'s person, someone else', () => {
    const open = view({ open: { [ROOM]: { until: NOW + 600_000 } } })
    expect(canUse(help(command('help', OWNER), open))).toEqual(['✅ /on', '✅ /off', '✅ /clear', '✅ /clear all', '✅ /status', '✅ /help'])
    const dev = canUse(help(command('help', DEV), open))
    expect(dev.slice(0, 3)).toEqual(['✅ /on', '✅ /off', '✅ /clear'])
    expect(dev[3]).toBe('⛔ /clear all: /clear all ใช้ได้เฉพาะ owner')
    expect(dev[4]).toBe('✅ /status')
    const other = canUse(help(command('help', OTHER), open))
    for (const line of other.slice(0, 5)) expect(line).toStartWith('⛔')
    expect(other[0]).toContain('ไม่มีสิทธิ์')
    expect(other[4]).toStartWith('⛔ /status')
    expect(other[5]).toBe('✅ /help')
  })

  test('/off on a closed room, and a room not on the list, say why', () => {
    expect(canUse(help(command('help', DEV), view()))[1]).toBe('⛔ /off: ห้องนี้ปิดอยู่แล้ว')
    expect(canUse(help(command('help', OWNER, inRoom('200000000000000099')), view()))[0]).toContain('ยังไม่อยู่ในรายการ')
  })

  test('in a DM: /on and /off are for rooms, and /clear all does not apply', () => {
    const lines = canUse(help(dmCommand('help'), view()))
    expect(lines[0]).toContain('เฉพาะในห้องของเซิร์ฟเวอร์')
    expect(lines[1]).toContain('เฉพาะในห้องของเซิร์ฟเวอร์')
    expect(lines[2]).toBe('✅ /clear')
    expect(lines[3]).toBe('⛔ /clear all: ใน DM ลบได้เฉพาะข้อความของบอต')
    expect(canUse(help(dmCommand('help', OTHER), view()))[2]).toContain('ไม่มีสิทธิ์')
    expect(fields(help(dmCommand('help'), view()))['ห้องนี้']).toBeUndefined()
  })

  test('the room\'s state and the time left: open, closed, not on the list, and a thread\'s parent', () => {
    const until = NOW + 600_000
    const unix = Math.floor(until / 1000)
    const open = view({ open: { [ROOM]: { until } } })
    expect(fields(help(command('help', OTHER), open))['ห้องนี้']).toBe(`🟢 เปิดอยู่ · ปิดเอง <t:${unix}:t> (<t:${unix}:R>)`)
    expect(fields(help(command('help', OTHER, inThread), open))['ห้องนี้']).toContain('เปิดอยู่')
    expect(fields(help(command('help', OTHER), view()))['ห้องนี้']).toContain('ปิดอยู่')
    expect(fields(help(command('help', OTHER, inRoom('200000000000000099')), view()))['ห้องนี้']).toContain('ยังไม่อยู่ในรายการ')
  })

  test('it says an @mention no longer wakes the bot', () => {
    expect(help(command('help'), view()).embeds[0].description).toContain('@mention ปลุกบอตไม่ได้แล้ว')
  })

  test('no address, login link, id or other inside detail: it goes to anyone', () => {
    const open = view({ open: { [ROOM]: { until: NOW + 600_000 } } })
    for (const i of [command('help', OTHER), command('help', OWNER), dmCommand('help', OTHER)]) {
      const all = JSON.stringify(help(i, open))
      expect(all).not.toMatch(/https?:|\/auth\/|127\.0\.0\.1|localhost|trycloudflare|ts\.net|settings\.key|\.local|\.env/)
      expect(all).not.toMatch(/\d{17,20}/)
      expect(all).not.toContain('@here')
    }
  })

  test('the card keeps to the one format and Discord\'s limits', () => {
    const m = help(command('help'), view({ open: { [ROOM]: { until: NOW + 600_000 } } }))
    expect(m.embeds[0].footer.text).toBe(FOOTER.help)
    expect(m.embeds[0].color).toBe(COLOR.info)
    expect(m.embeds[0].timestamp).toBe(new Date(NOW).toISOString())
    expect(m.content).not.toMatch(/https?:/)
    expect(m.allowed_mentions).toEqual({ parse: [] })
    withinDiscordLimits(m)
  })
})

describe('the command list', () => {
  test('global, with /clear also in the bot\'s DM, and the minutes Discord itself enforces', () => {
    const by = Object.fromEntries(COMMANDS.map(c => [c.name, c]))
    expect(Object.keys(by).sort()).toEqual(['clear', 'help', 'off', 'on', 'status'])
    expect(by.status.contexts).toEqual([0])
    expect(by.status.options).toBeUndefined()
    expect(by.on.contexts).toEqual([0])
    expect(by.off.contexts).toEqual([0])
    expect(by.clear.contexts).toEqual([0, 1])
    expect(by.help.contexts).toEqual([0, 1])
    expect(by.help.options).toBeUndefined()
    expect(by.on.options![0]).toMatchObject({ name: 'minutes', type: 4, required: false, min_value: 1, max_value: 480 })
    expect(by.clear.options![0]).toMatchObject({ name: 'all', type: 5, required: false })
    for (const c of COMMANDS) {
      expect(c.description.length).toBeLessThanOrEqual(100)
      expect(c.integration_types).toEqual([0])
    }
  })

  test('registered with one PUT, and again only when the list or the application changes', async () => {
    seed({})
    const calls: { path: string; init?: RequestInit }[] = []
    const rest = async (path: string, init?: RequestInit) => { calls.push({ path, init }); return [] }
    expect(await registerCommands(rest, CLIENT)).toBe(true)
    expect(calls.length).toBe(1)
    expect(calls[0].path).toBe(`/applications/${CLIENT}/commands`)
    expect(calls[0].init?.method).toBe('PUT')
    const sent = JSON.parse(String(calls[0].init?.body))
    expect(sent.map((c: any) => c.name).sort()).toEqual(['clear', 'help', 'off', 'on', 'status'])
    // What only /help uses stays here: Discord gets the fields it knows.
    for (const c of sent) { expect(c.how).toBeUndefined(); expect(c.who).toBeUndefined() }
    expect(await registerCommands(rest, CLIENT)).toBe(true)
    expect(calls.length).toBe(1)
    expect(await registerCommands(rest, '100000000000000011')).toBe(true)
    expect(calls.length).toBe(2)
  })

  test('no application id: skipped, nothing sent', async () => {
    seed({})
    const calls: string[] = []
    expect(await registerCommands(async p => { calls.push(p) }, '')).toBe(false)
    expect(calls).toEqual([])
    expect(existsSync(join(LOCAL, 'slash-commands.json'))).toBe(false)
  })

  test('slash-remove: an empty list replaces the commands, read back, and a later start registers again', async () => {
    seed({})
    const calls: { path: string; method: string; body?: unknown }[] = []
    let listed: unknown[] = [{ id: '1' }]
    const rest = async (path: string, init?: RequestInit) => {
      calls.push({ path, method: init?.method ?? 'GET', body: init?.body })
      if (init?.method === 'PUT') listed = JSON.parse(String(init.body))
      return listed
    }
    expect(await registerCommands(rest, CLIENT)).toBe(true)
    expect(existsSync(join(LOCAL, 'slash-commands.json'))).toBe(true)
    calls.length = 0

    expect(await removeCommands(rest, CLIENT)).toBe(0)
    expect(calls.map(c => [c.method, c.path])).toEqual([['PUT', `/applications/${CLIENT}/commands`], ['GET', `/applications/${CLIENT}/commands`]])
    expect(calls[0].body).toBe('[]')
    expect(existsSync(join(LOCAL, 'slash-commands.json'))).toBe(false)

    calls.length = 0
    expect(await registerCommands(rest, CLIENT)).toBe(true)
    expect(calls.map(c => c.method)).toEqual(['PUT'])
    expect((listed as unknown[]).length).toBe(COMMANDS.length)
  })

  test('slash-remove: says so when Discord still lists commands', async () => {
    seed({})
    expect(await removeCommands(async (_p, init) => (init?.method === 'PUT' ? [] : [{ id: '1' }, { id: '2' }]), CLIENT)).toBe(2)
  })
})

// A message as GET /channels/:id/messages gives it.
const NOW = 1_800_000_000_000
const idAt = (ms: number) => String((BigInt(ms) - 1420070400000n) << 22n)
const DAY = 24 * 3600_000
let seq = 0
const msg = (author: string, o: { ageDays?: number; pinned?: boolean } = {}) => ({ id: String(BigInt(idAt(NOW - (o.ageDays ?? 0) * DAY)) + BigInt(seq++)), author: { id: author }, pinned: !!o.pinned, content: 'never read' })
const BOT = '100000000000000020'
const MANAGE = String(1n << 13n)

function fakeRest(messages: any[], fail: (path: string, init?: RequestInit) => Error | null = () => null) {
  const calls: { path: string; method: string; body: any }[] = []
  const rest = async (path: string, init?: RequestInit) => {
    calls.push({ path, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null })
    const err = fail(path, init)
    if (err) throw err
    return (init?.method ?? 'GET') === 'GET' ? messages : null
  }
  return { rest, calls, deleted: () => calls.filter(c => c.method === 'DELETE').map(c => c.path.split('/').pop()!), bulk: () => calls.filter(c => c.path.endsWith('/bulk-delete')).flatMap(c => c.body.messages) }
}
const clear = (f: ReturnType<typeof fakeRest>, o: Partial<Parameters<typeof clearMessages>[0]> = {}) =>
  clearMessages({ channel: ROOM, all: false, dm: false, botId: BOT, appPermissions: MANAGE, now: NOW, ...o }, f.rest)

describe('/clear', () => {
  test('looks at the last 20 messages of everyone together', async () => {
    const f = fakeRest([])
    await clear(f)
    expect(f.calls[0].path).toBe(`/channels/${ROOM}/messages?limit=20`)
    expect(CLEAR_LOOK).toBe(20)
  })

  test('plain: only the bot\'s among them; 5 people + 15 bot = 15 deleted', async () => {
    const people = Array.from({ length: 5 }, () => msg(DEV))
    const bots = Array.from({ length: 15 }, () => msg(BOT))
    const f = fakeRest([...people, ...bots])
    const r = await clear(f)
    expect(r).toEqual({ deleted: 15, failed: 0, pinned: 0, noPermission: false })
    expect(f.bulk().sort()).toEqual(bots.map(m => m.id).sort())
    expect(f.deleted()).toEqual([])
  })

  test('all: the 20, whoever wrote them', async () => {
    const list = [...Array.from({ length: 5 }, () => msg(DEV)), ...Array.from({ length: 15 }, () => msg(BOT))]
    const f = fakeRest(list)
    const r = await clear(f, { all: true })
    expect(r.deleted).toBe(20)
    expect(f.bulk().length).toBe(20)
  })

  test('a pinned message is never touched', async () => {
    const pinned = msg(BOT, { pinned: true })
    const f = fakeRest([pinned, msg(BOT), msg(BOT)])
    const r = await clear(f)
    expect(r.pinned).toBe(1)
    expect(r.deleted).toBe(2)
    expect(f.bulk()).not.toContain(pinned.id)
    const g = fakeRest([msg(DEV, { pinned: true }), msg(DEV)])
    expect((await clear(g, { all: true })).pinned).toBe(1)
  })

  test('bulk takes only what is under 14 days old; older goes one by one', async () => {
    const old = msg(BOT, { ageDays: 20 })
    const fresh1 = msg(BOT)
    const fresh2 = msg(BOT)
    const f = fakeRest([old, fresh1, fresh2])
    const r = await clear(f)
    expect(r.deleted).toBe(3)
    expect(f.bulk().sort()).toEqual([fresh1.id, fresh2.id].sort())
    expect(f.deleted()).toEqual([old.id])
  })

  test('one message does not fit a bulk delete (2-100): deleted on its own', async () => {
    const one = msg(BOT)
    const f = fakeRest([one, msg(DEV)])
    expect((await clear(f)).deleted).toBe(1)
    expect(f.bulk()).toEqual([])
    expect(f.deleted()).toEqual([one.id])
  })

  test('with no Manage Messages: the bot\'s own one by one, others skipped and reported', async () => {
    const own = [msg(BOT), msg(BOT)]
    const f = fakeRest([...own, msg(DEV), msg(DEV)])
    const r = await clear(f, { all: true, appPermissions: '0' })
    expect(r).toEqual({ deleted: 2, failed: 2, pinned: 0, noPermission: true })
    expect(f.bulk()).toEqual([])
    expect(f.deleted().sort()).toEqual(own.map(m => m.id).sort())
  })

  test('plain /clear needs no Manage Messages at all', async () => {
    const f = fakeRest([msg(BOT), msg(BOT), msg(DEV)])
    const r = await clear(f, { appPermissions: '0' })
    expect(r).toEqual({ deleted: 2, failed: 0, pinned: 0, noPermission: false })
    expect(f.calls.some(c => c.path.endsWith('/bulk-delete'))).toBe(false)
  })

  test('a bulk delete that fails falls back to one by one, and says so when it was permission', async () => {
    const f = fakeRest([msg(BOT), msg(BOT), msg(DEV)], p => (p.endsWith('/bulk-delete') ? new DiscordError(403, 'x') : null))
    const r = await clear(f, { appPermissions: undefined })
    expect(r.deleted).toBe(2)
    expect(r.noPermission).toBe(true)
  })

  test('what cannot be deleted is skipped and counted; one already gone counts as done', async () => {
    const a = msg(BOT, { ageDays: 20 })
    const b = msg(BOT, { ageDays: 21 })
    const c = msg(BOT, { ageDays: 22 })
    const f = fakeRest([a, b, c], p => (p.endsWith(a.id) ? new DiscordError(500, 'x') : p.endsWith(b.id) ? new DiscordError(404, 'x') : null))
    expect(await clear(f)).toEqual({ deleted: 2, failed: 1, pinned: 0, noPermission: false })
  })

  test('in a DM: never a bulk delete, and only the bot\'s own, even if asked for all', async () => {
    const own = msg(BOT)
    const own2 = msg(BOT)
    const f = fakeRest([own, own2, msg(DEV)])
    const r = await clear(f, { dm: true, channel: DM, appPermissions: undefined })
    expect(r.deleted).toBe(2)
    expect(f.bulk()).toEqual([])
    expect(f.deleted().sort()).toEqual([own.id, own2.id].sort())
  })

  test('the summary says what happened, plainly', () => {
    const base = { all: false, dm: false, askedAll: false }
    expect(clearSummary({ deleted: 0, failed: 0, pinned: 0, noPermission: false }, base)).toContain('ไม่มีข้อความที่ต้องลบ')
    expect(clearSummary({ deleted: 3, failed: 2, pinned: 1, noPermission: true }, base)).toBe('ลบแล้ว 3 ข้อความ · ลบไม่ได้ 2 ข้อความ · ข้ามข้อความที่ pin 1 ข้อความ · บอตไม่มีสิทธิ์ Manage Messages ในห้องนี้: ให้สิทธิ์นี้กับบอต แล้วลองใหม่')
    expect(clearSummary({ deleted: 1, failed: 0, pinned: 0, noPermission: false }, { all: false, dm: true, askedAll: true })).toContain('ใน DM ลบได้เฉพาะข้อความของบอต')
  })
})

describe('running a command', () => {
  function env(o: { running?: boolean | null; messages?: any[]; fail?: (path: string, init?: RequestInit) => Error | null } = {}) {
    const f = fakeRest(o.messages ?? [], o.fail)
    const deps: SlashDeps = { rest: f.rest, botRunning: async () => (o.running === undefined ? true : o.running), botId: async () => BOT, now: () => NOW }
    return { f, deps }
  }
  const adminLines = () => {
    const dir = join(ROOT, 'logs')
    if (!existsSync(dir)) return []
    return readdirSync(dir).filter(n => n.startsWith('admin-')).flatMap(n => readFileSync(join(dir, n), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)))
  }
  const access = () => JSON.parse(readFileSync(ACCESS, 'utf8'))

  beforeEach(() => {
    seed({
      config: { $schemaVersion: 6, owners: [OWNER], guildId: GUILD, clientId: CLIENT, roomAccess: { [ROOM]: { allowFrom: [DEV] } } },
      access: { dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} },
    })
    loadRooms()
  })

  test('/on: the room opens and everyone in it can see that', async () => {
    const { f, deps } = env()
    await runInteraction(command('on', DEV, {}, [{ name: 'minutes', value: 30 }]), deps)
    expect(openRooms()[ROOM]).toEqual({ until: NOW + 30 * 60_000, by: DEV })
    expect(access().groups[ROOM].requireMention).toBe(false)
    const reply = f.calls[0]
    expect(reply.path).toBe('/interactions/500000000000000001/interaction-token/callback')
    expect(reply.body.type).toBe(4)
    expect(reply.body.data.flags).toBeUndefined()
    expect(reply.body.data.content).toContain('/off')
    expect(reply.body.data.allowed_mentions).toEqual({ parse: [] })
    expect(adminLines().some(l => l.actor === DEV && l.detail.includes(ROOM) && l.detail.includes('30'))).toBe(true)
  })

  test('/on with the bot off: only the one who asked sees why, and the room stays closed', async () => {
    const { f, deps } = env({ running: false })
    await runInteraction(command('on'), deps)
    expect(openRooms()).toEqual({})
    expect(access().groups).toEqual({})
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(f.calls[0].body.data.content).toContain('บอตปิดอยู่')
  })

  test('/on when the bot\'s state is unknown: not read as running', async () => {
    const { f, deps } = env({ running: null })
    await runInteraction(command('on'), deps)
    expect(openRooms()).toEqual({})
    expect(f.calls[0].body.data.flags).toBe(64)
  })

  test('/on that cannot be announced does not stay open: people must know the bot is reading', async () => {
    const { deps } = env({ fail: () => new DiscordError(500, 'x') })
    await expect(runInteraction(command('on'), deps)).rejects.toThrow()
    expect(openRooms()).toEqual({})
    expect(access().groups[ROOM]).toEqual({ requireMention: true, allowFrom: [CLIENT] })
  })

  test('someone with no right: answered privately, in the log, and nothing changes', async () => {
    const { f, deps } = env()
    await runInteraction(command('on', OTHER), deps)
    expect(openRooms()).toEqual({})
    expect(f.calls.length).toBe(1)
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(adminLines().some(l => l.actor === OTHER)).toBe(true)
  })

  test('/off: drains the room, and everyone can see that', async () => {
    const { f, deps } = env()
    openRoom(ROOM, 30, DEV, NOW)
    await runInteraction(command('off', DEV), deps)
    expect(openRooms()).toEqual({})
    expect(drainingRooms()[ROOM]).toBeGreaterThan(NOW)
    expect(access().groups[ROOM]).toEqual({ requireMention: true, allowFrom: [CLIENT] })
    expect(f.calls[0].body.data.flags).toBeUndefined()
  })

  test('/clear: deferred privately, summarised in place, in the log without any message text', async () => {
    const { f, deps } = env({ messages: [msg(BOT), msg(BOT), msg(DEV)] })
    await runInteraction({ ...command('clear', DEV), app_permissions: MANAGE }, deps)
    expect(f.calls[0].path).toEndWith('/callback')
    expect(f.calls[0].body).toEqual({ type: 5, data: { flags: 64 } })
    const edit = f.calls.at(-1)!
    expect(edit.path).toBe(`/webhooks/${CLIENT}/interaction-token/messages/@original`)
    expect(edit.method).toBe('PATCH')
    expect(edit.body.content).toContain('ลบแล้ว 2 ข้อความ')
    const row = adminLines().find(l => l.actor === DEV)
    expect(row.detail).toContain('ลบ 2')
    expect(JSON.stringify(adminLines())).not.toContain('never read')
    // The bot's memory is not touched: only these three kinds of call were made.
    expect(f.calls.every(c => /\/callback$|\/messages\?limit=20$|\/bulk-delete$|\/messages\/@original$/.test(c.path))).toBe(true)
  })

  test('/clear that cannot read the channel says so and keeps going', async () => {
    const { f, deps } = env({ fail: (p, init) => ((init?.method ?? 'GET') === 'GET' ? new DiscordError(403, 'Discord ตอบกลับ 403: Missing Access') : null) })
    await runInteraction(command('clear'), deps)
    expect(f.calls.at(-1)!.body.content).toContain('ไม่สำเร็จ')
  })

  test('every answer is a card in the one format, with a line of text and no URL', async () => {
    const cards: any[] = []
    const take = (body: any) => cards.push(body)
    const on = env()
    await runInteraction(command('on', DEV, {}, [{ name: 'minutes', value: 30 }]), on.deps)
    take(on.f.calls[0].body.data)
    const off = env()
    await runInteraction(command('off', DEV), off.deps)
    take(off.f.calls[0].body.data)
    const refused = env()
    await runInteraction(command('on', OTHER), refused.deps)
    take(refused.f.calls[0].body.data)
    const botOff = env({ running: false })
    await runInteraction(command('on'), botOff.deps)
    take(botOff.f.calls[0].body.data)
    const clear = env({ messages: [msg(BOT)] })
    await runInteraction({ ...command('clear', DEV), app_permissions: MANAGE }, clear.deps)
    take(clear.f.calls.at(-1)!.body)
    const clearFail = env({ fail: (_p, init) => ((init?.method ?? 'GET') === 'GET' ? new DiscordError(403, 'Discord ตอบกลับ 403: Missing Access') : null) })
    await runInteraction(command('clear'), clearFail.deps)
    take(clearFail.f.calls.at(-1)!.body)
    const help = env()
    await runInteraction(command('help', '100000000000000077'), help.deps)
    take(help.f.calls[0].body.data)
    const status = env()
    await runInteraction(command('status'), { ...status.deps, progress: () => ({ state: 'never', pending: false }) })
    take(status.f.calls[0].body.data)
    cards.push(offCard(NOW), roomExpiredCard(NOW))
    expect(cards.length).toBe(10)
    for (const c of cards) {
      expect(c.embeds.length).toBe(1)
      expect(Object.values(COLOR)).toContain(c.embeds[0].color)
      expect(Object.values(FOOTER)).toContain(c.embeds[0].footer.text)
      expect(c.embeds[0].timestamp).toBe(new Date(NOW).toISOString())
      expect(c.content.length).toBeGreaterThan(0)
      expect(c.content).not.toMatch(/https?:/)
      expect(c.allowed_mentions).toEqual({ parse: [] })
      withinDiscordLimits(c)
    }
  })

  // /status (docs/HANDOFF-progress-record.md 10.3): answered by the app from files on this PC.
  test('/status: only the one who asked sees it; it changes nothing, wakes nothing, calls Discord once, and is not in the log', async () => {
    const { f, deps } = env()
    const before = adminLines().length
    let asked = 0
    let botAsked = 0
    await runInteraction(command('status'), { ...deps, botRunning: async () => { botAsked++; return true }, progress: () => { asked++; return { state: 'never', pending: true } } })
    expect(asked).toBe(1)
    expect(botAsked).toBe(0)
    expect(f.calls.length).toBe(1)
    expect(f.calls[0].path).toEndWith('/callback')
    expect(f.calls[0].body.type).toBe(4)
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(f.calls[0].body.data.embeds[0].title).toContain('ยังไม่เคยบันทึก')
    expect(f.calls[0].body.data.embeds[0].description).toContain('รอบที่ 1 รอคำตอบอยู่')
    expect(adminLines().length).toBe(before)
    expect(openRooms()).toEqual({})
    expect(access().groups).toEqual({})
  })

  test('/status with no memory set up on this copy: says so, from the real reader, with nothing to read', async () => {
    const { f, deps } = env()
    await runInteraction(command('status'), deps)
    expect(f.calls.length).toBe(1)
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(f.calls[0].body.data.embeds[0].description).toContain('เตรียม repo memory')
  })

  test('/status: for whoever may open the room, open or closed, and from a thread of it; nobody else, and not in a DM', () => {
    expect(decide(command('status'), view())).toEqual({ kind: 'status', name: 'status', user: OWNER, room: ROOM })
    expect(decide(command('status', DEV), view())).toMatchObject({ kind: 'status', user: DEV })
    expect(decide(command('status', DEV), view({ open: { [ROOM]: { until: NOW + 60_000 } } }))).toMatchObject({ kind: 'status' })
    expect(decide(command('status', DEV, { channel: { id: THREAD, type: 11, parent_id: ROOM }, channel_id: THREAD }), view())).toMatchObject({ kind: 'status', room: ROOM })
    expect(decide(command('status', OTHER), view())).toMatchObject({ kind: 'refuse', text: 'คุณไม่มีสิทธิ์ใช้คำสั่งนี้ในห้องนี้' })
    expect(decide(dmCommand('status'), view())!.kind).toBe('refuse')
    expect(decide(command('status', OWNER, { guild_id: '300000000000000002' }), view())!.kind).toBe('refuse')
    expect(decide(command('status'), view({ dmPolicy: 'disabled' }))!.kind).toBe('refuse')
  })

  test('/status from someone with no right in the room: refused privately, in the log, and the files are not read', async () => {
    const { f, deps } = env()
    const before = adminLines().length
    let asked = 0
    await runInteraction(command('status', OTHER), { ...deps, progress: () => { asked++; return { state: 'never', pending: false } } })
    expect(asked).toBe(0)
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(f.calls[0].body.data.embeds[0].footer.text).toBe(FOOTER.command)
    expect(adminLines().length).toBe(before + 1)
    expect(adminLines().at(-1).action).toContain('/status')
  })

  test('/status: a few a minute per person, then a short refusal; it does not use up /help\'s', async () => {
    // The room's own person, who asks for /status nowhere else in this file: the count is per person.
    const asker = DEV
    const { f, deps } = env()
    let asked = 0
    const d = { ...deps, progress: () => { asked++; return { state: 'never', pending: false } as const } }
    for (let n = 0; n < 6; n++) await runInteraction(command('status', asker), d)
    expect(asked).toBe(5)
    expect(f.calls[5].body.data.content).toContain('/status ถี่เกินไป')
    expect(f.calls.every(c => c.body.data.flags === 64)).toBe(true)
    await runInteraction(command('help', asker), d)
    expect(f.calls.at(-1)!.body.data.embeds[0].footer.text).toBe(FOOTER.help)
  })

  test('/help: only the one who asked sees it, it changes nothing, and it is not in the log', async () => {
    const asker = '100000000000000078'
    const { f, deps } = env()
    const before = adminLines().length
    await runInteraction(command('help', asker), deps)
    expect(f.calls.length).toBe(1)
    expect(f.calls[0].path).toEndWith('/callback')
    expect(f.calls[0].body.type).toBe(4)
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(f.calls[0].body.data.embeds[0].footer.text).toBe(FOOTER.help)
    expect(adminLines().length).toBe(before)
    expect(openRooms()).toEqual({})
    expect(access().groups).toEqual({})
  })

  test('/help: a few a minute per person, then a short refusal only they see; others are not held back', async () => {
    const asker = '100000000000000079'
    const { f, deps } = env()
    for (let n = 0; n < 6; n++) await runInteraction(command('help', asker), deps)
    const replies = f.calls.map(c => c.body.data)
    expect(replies.slice(0, 5).every(r => r.embeds[0].footer.text === FOOTER.help)).toBe(true)
    expect(replies[5].embeds[0].footer.text).toBe(FOOTER.command)
    expect(replies[5].content).toContain('ถี่เกินไป')
    expect(replies.every(r => r.flags === 64)).toBe(true)
    await runInteraction(command('help', '100000000000000080'), deps)
    expect(f.calls.at(-1)!.body.data.embeds[0].footer.text).toBe(FOOTER.help)
  })

  test('/help refused: the limit comes first, so nobody can fill the admin log with it', async () => {
    seed({
      config: { $schemaVersion: 6, owners: [OWNER], guildId: GUILD, clientId: CLIENT, roomAccess: { [ROOM]: { allowFrom: [DEV] } } },
      access: { dmPolicy: 'disabled', allowFrom: [OWNER], groups: {}, pending: {} },
    })
    const asker = '100000000000000081'
    const { f, deps } = env()
    for (let n = 0; n < 8; n++) await runInteraction(command('help', asker), deps)
    expect(f.calls.length).toBe(8)
    expect(f.calls.every(c => c.body.data.flags === 64)).toBe(true)
    expect(f.calls[7].body.data.content).toContain('ถี่เกินไป')
    expect(adminLines().filter(l => l.actor === asker).length).toBe(5)
  })

  test('/help refused by the emergency switch: only they see it, and it is in the log like any refusal', async () => {
    seed({
      config: { $schemaVersion: 6, owners: [OWNER], guildId: GUILD, clientId: CLIENT, roomAccess: { [ROOM]: { allowFrom: [DEV] } } },
      access: { dmPolicy: 'disabled', allowFrom: [OWNER], groups: {}, pending: {} },
    })
    const { f, deps } = env()
    await runInteraction(command('help', OWNER), deps)
    expect(f.calls[0].body.data.flags).toBe(64)
    expect(f.calls[0].body.data.content).toContain('ปิดรับข้อความ')
    expect(adminLines().some(l => l.actor === OWNER && l.action.includes('/help'))).toBe(true)
  })

  test('the plugin\'s buttons: this app makes no call at all', async () => {
    const { f, deps } = env()
    await runInteraction({ id: '1', token: 't', type: 3, data: { custom_id: 'perm:allow:abcde' }, member: { user: { id: OWNER } } }, deps)
    expect(f.calls).toEqual([])
  })

  test('closeRoom on an open room leaves the time out of the file', () => {
    openRoom(ROOM, 30, DEV, NOW)
    closeRoom(ROOM, 'test', NOW)
    expect(JSON.parse(readFileSync(join(LOCAL, 'rooms.json'), 'utf8')).open).toEqual({})
  })
})

describe('the connection that receives commands', () => {
  test('a test instance never connects to Discord, and says so', async () => {
    const real = globalThis.fetch
    let sent = 0
    globalThis.fetch = (async () => { sent++; return new Response('{}') }) as unknown as typeof fetch
    try {
      startSlash({ botRunning: async () => false })
      await Bun.sleep(30)
    } finally { globalThis.fetch = real }
    expect(sent).toBe(0)
    const status = slashStatus()
    expect(status.gateway).toMatchObject({ state: 'safe', reason: null, identifies: 0 })
    expect(status.gateway.ceiling).toBeGreaterThan(0)
    // Whether the commands are on Discord is not known, and not claimed.
    expect(status.commands).toEqual({ registered: null, error: null })
  })
})
