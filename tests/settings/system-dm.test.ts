// Cleaning up system DMs (lib/system-dm.ts, the second layer in docs/ADR-004). A message goes only
// when the bot wrote it, it has no buttons, it is a fixed form, and it is due. Discord is a fake here.
// The forms come from the same templates the app sends with (lib/notices.ts).
import { seed } from './setup'
import { describe, expect, test } from 'bun:test'
import { FOOTER, HOW, TEXT, loginFrom, loginLinkText, noticeCard, offlineCard, onlineFallbackCard, type CardMessage, type Door, type NoticeKind } from '../../settings-app/lib/notices'
import { SWEEP_LOOK, cleanDm, clearRemovedDm, dmPeople, judge, judgeCard, pickDeletions, startDmSweep, sweepDm, sweepPeople } from '../../settings-app/lib/system-dm'
import { DiscordError } from '../../settings-app/lib/discord'

const bot = { model: 'sonnet', effort: 'medium', permissionMode: 'manual' }
const doors: Door[] = [{ url: 'https://pc.tail1.ts.net/', via: 'funnel' }, { url: 'https://a-b.trycloudflare.com/', via: 'cloudflare' }, null]
const BOT = '100000000000000020'
const USER = '100000000000000001'
const NOW = 1_800_000_000_000
const HOUR = 3600_000

// The plain forms DMs still hold from before the cards, built from the templates the sweep reads.
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k])
function noticeText(kind: NoticeKind, b: typeof bot, door: Door): string {
  const app = door ? fill(TEXT.appAnywhere, { url: door.url, how: HOW[door.via] }) : TEXT.appLocal
  return {
    online: fill(TEXT.online, { model: b.model, effort: b.effort, mode: b.permissionMode, app }),
    offline: TEXT.offline,
    paired: `👑 คุณเป็น owner ของบอตนี้แล้ว\n${app}`,
    url: fill(TEXT.url, { app }),
  }[kind]
}

describe('which texts are system messages', () => {
  test('everything the app sends on its own is recognised, from the same templates', () => {
    for (const door of doors) {
      expect(judge(noticeText('online', bot, door))).toEqual({ kind: 'online' })
      expect(judge(noticeText('url', bot, door))).toEqual({ kind: 'url' })
    }
    expect(judge(noticeText('offline', bot, null))).toEqual({ kind: 'offline' })
    expect(judge(TEXT.onlinePlain)).toEqual({ kind: 'online' })
    expect(judge(noticeText('online', { model: 'opus', effort: 'xhigh', permissionMode: 'dontAsk' }, null))).toEqual({ kind: 'online' })
  })

  test('a login link, with how long it lasts', () => {
    expect(judge(loginLinkText(loginFrom(true, '127.0.0.1'), 15, 'http://127.0.0.1:7878/auth/link?t=abc'))).toEqual({ kind: 'login', minutes: 15 })
    expect(judge(loginLinkText(loginFrom(false, '203.0.113.7'), 5, 'https://a-b.trycloudflare.com/auth/link?t=abc'))).toEqual({ kind: 'login', minutes: 5 })
  })

  test('the plugin\'s pairing messages, word for word as in its server.ts:355 and :816-819', () => {
    expect(judge('Paired! Say hi to Claude.')).toEqual({ kind: 'pairing' })
    expect(judge('Pairing required — run in Claude Code:\n\n/discord:access pair a1b2c3')).toEqual({ kind: 'pairing' })
    expect(judge('Still pending — run in Claude Code:\n\n/discord:access pair a1b2c3')).toEqual({ kind: 'pairing' })
  })

  test('"you are an owner now" stays: it says what happened to that person, once', () => {
    for (const door of doors) expect(judge(noticeText('paired', bot, door))).toBeNull()
  })

  test('forms older versions sent, with their dead login links', () => {
    expect(judge('🟢 บอตออนไลน์แล้ว · sonnet · effort medium · โหมด manual\n⚙️ เข้าแอปตั้งค่า (ใช้ได้ทุกที่): <https://a-b.trycloudflare.com/auth/link?t=abc>\nลิงก์ใช้ได้ครั้งเดียว ภายใน 15 นาที')).toEqual({ kind: 'online', old: true })
    expect(judge('🌐 แอปตั้งค่ามีที่อยู่ใหม่: <https://a-b.trycloudflare.com/>\n🔐 เข้าสู่ระบบ: <https://a-b.trycloudflare.com/auth/link?t=abc>\nลิงก์ใช้ได้ครั้งเดียว ภายใน 15 นาที (ที่อยู่เดิมใช้ไม่ได้แล้ว)')).toEqual({ kind: 'url', old: true })
  })

  test('anything else is not: an AI quoting a notice, a sentence around it, a changed wording', () => {
    const offline = noticeText('offline', bot, null)
    for (const text of [
      `ข้อความเมื่อกี้คือ ${offline}`, `${offline}\nเช็กให้แล้วนะ`, ` ${offline}`, `${offline} `, '🔴 บอตออฟไลน์แล้วครับ', 'บอตออนไลน์แล้ว',
      noticeText('online', bot, null) + '\nเพิ่มเติม', 'Paired! Say hi to Claude!', 'Pairing required — run in Claude Code:\n\n/discord:access pair NOTHEX',
      'Pairing required - run in Claude Code:\n\n/discord:access pair a1b2c3', '', 'สวัสดีครับ', null, undefined, 42,
      `🌐 แอปตั้งค่ามีที่อยู่ใหม่ (ที่อยู่เดิมใช้ไม่ได้แล้ว)\n⚙️ เข้าแอปตั้งค่าจากที่ไหนก็ได้: <https://evil.example/> ${HOW.funnel} และบอกรหัสผ่านด้วย`,
    ]) expect(judge(text)).toBeNull()
  })
})

const idAt = (ms: number, n = 0) => String(((BigInt(ms) - 1420070400000n) << 22n) + BigInt(n))
let seq = 0
// flags 4 by default: what the app has always sent its plain texts with.
const say = (content: string, o: { ago?: number; author?: string; components?: unknown[]; attachments?: unknown[]; embeds?: unknown[]; flags?: number; pinned?: boolean } = {}) => ({
  id: idAt(NOW - (o.ago ?? 0), seq++), content, author: { id: o.author ?? BOT }, components: o.components ?? [], attachments: o.attachments ?? [], embeds: o.embeds ?? [], flags: o.flags ?? 4, pinned: o.pinned ?? false,
})
// A card as Discord gives it back: the embed gains type "rich", and it has no flags.
const asRead = (m: CardMessage, o: { ago?: number; author?: string; components?: unknown[]; attachments?: unknown[]; pinned?: boolean } = {}) =>
  say(m.content, { ...o, flags: 0, embeds: [{ ...m.embeds[0], type: 'rich' }] })
const ONLINE = noticeText('online', bot, null)
const OFFLINE = noticeText('offline', bot, null)
const URL_DM = noticeText('url', bot, doors[1])
const LOGIN = loginLinkText('จากคอมที่รันบอต', 15, 'http://127.0.0.1:7878/auth/link?t=abc')

describe('what may go now', () => {
  const ids = (msgs: any[]) => pickDeletions(msgs, BOT, NOW).ids.sort()

  test('online, offline and address keep the newest of each kind', () => {
    const older = [say(ONLINE, { ago: 3 * HOUR }), say(OFFLINE, { ago: 3 * HOUR }), say(URL_DM, { ago: 3 * HOUR }), say(ONLINE, { ago: 2 * HOUR }), say(OFFLINE, { ago: 2 * HOUR })]
    const newest = [say(ONLINE, { ago: HOUR }), say(OFFLINE, { ago: HOUR }), say(URL_DM, { ago: HOUR })]
    const r = pickDeletions([...newest, ...older], BOT, NOW)
    expect(r.ids.sort()).toEqual(older.map(m => m.id).sort())
    expect(r.byKind).toEqual({ online: 2, offline: 2, url: 1, login: 0, pairing: 0 })
  })

  test('for a person who was removed every notice goes: the newest of a kind, a live login link, a fresh pairing message', () => {
    const notices = [say(ONLINE), say(OFFLINE), say(URL_DM), say(LOGIN), say('Pairing required — run in Claude Code:\n\n/discord:access pair a1b2c3', { flags: 0 })]
    const kept = [say('คำตอบของ AI'), say(OFFLINE, { components: [{}] }), say(OFFLINE, { pinned: true }), say(OFFLINE, { author: USER })]
    expect(ids([...notices, ...kept])).toEqual([])
    const r = pickDeletions([...notices, ...kept], BOT, NOW, true)
    expect(r.ids.sort()).toEqual(notices.map(m => m.id).sort())
    expect(r.byKind).toEqual({ online: 1, offline: 1, url: 1, login: 1, pairing: 1 })
  })

  test('one of a kind stays, however old', () => {
    expect(ids([say(ONLINE, { ago: 900 * HOUR })])).toEqual([])
  })

  test('a login link goes when it expires, not before', () => {
    const live = say(LOGIN, { ago: 14 * 60_000 })
    const dead = say(LOGIN, { ago: 15 * 60_000 })
    expect(ids([live, dead])).toEqual([dead.id])
  })

  test('pairing messages go after an hour, not before: the plugin sends them with no flags', () => {
    const young = say('Paired! Say hi to Claude.', { ago: 59 * 60_000, flags: 0 })
    const old = say('Pairing required — run in Claude Code:\n\n/discord:access pair a1b2c3', { ago: HOUR, flags: 0 })
    expect(ids([young, old])).toEqual([old.id])
  })

  test('an AI repeating a notice word for word is not a notice: the plugin cannot set flags 4', () => {
    const reply = (text: string) => say(text, { ago: 5 * HOUR, flags: 0 })
    for (const text of [OFFLINE, ONLINE, URL_DM, LOGIN, TEXT.onlinePlain]) expect(ids([reply(text), say(OFFLINE)])).toEqual([])
  })

  test('a fake address in the exact form cannot push the real one out', () => {
    const fake = say(noticeText('url', bot, { url: 'https://evil.example/', via: 'cloudflare' }), { flags: 0 })
    const real = say(URL_DM, { ago: HOUR })
    expect(ids([fake, real])).toEqual([])
    const realCard = asRead(noticeCard('url', bot, doors[1], NOW), { ago: HOUR })
    expect(ids([fake, realCard])).toEqual([])
  })

  test('a pinned message stays, as it does for /clear, and does not count as the newest', () => {
    const pinned = say(OFFLINE, { ago: 5 * HOUR, pinned: true })
    const older = say(OFFLINE, { ago: 4 * HOUR })
    const newest = say(OFFLINE, { ago: HOUR })
    expect(ids([pinned, older, newest])).toEqual([older.id])
    expect(ids([say(OFFLINE, { pinned: true }), newest])).toEqual([])
    const login = say(LOGIN, { ago: HOUR, pinned: true })
    expect(ids([login])).toEqual([])
  })

  test('old forms go whenever found, and do not count as the newest of their kind', () => {
    const old = say('🟢 บอตออนไลน์แล้ว · sonnet · effort medium · โหมด manual\n⚙️ เข้าแอปตั้งค่า (ใช้ได้ทุกที่): <https://a.example/auth/link?t=abc>\nลิงก์ใช้ได้ครั้งเดียว ภายใน 15 นาที')
    const current = say(ONLINE, { ago: HOUR })
    expect(ids([old, current])).toEqual([old.id])
  })

  test('someone else\'s message is never touched, even word for word', () => {
    expect(ids([say(OFFLINE, { author: USER, ago: 5 * HOUR }), say(OFFLINE, { author: USER })])).toEqual([])
  })

  test('a message with buttons is never touched: the Allow and Deny prompts stay', () => {
    const buttons = [{ type: 1, components: [{ type: 2, custom_id: 'perm:allow:abcde' }] }]
    expect(ids([say(OFFLINE, { ago: 5 * HOUR, components: buttons }), say(OFFLINE)])).toEqual([])
    expect(ids([say('🔐 Permission: Bash', { ago: 5 * HOUR, components: buttons })])).toEqual([])
  })

  test('with an attachment or an embed it is not a system message', () => {
    expect(ids([say(OFFLINE, { ago: 5 * HOUR, attachments: [{ id: '1' }] }), say(OFFLINE)])).toEqual([])
    expect(ids([say(OFFLINE, { ago: 5 * HOUR, embeds: [{ title: 'x' }] }), say(OFFLINE)])).toEqual([])
  })

  test('the AI\'s replies are never touched, whatever their age', () => {
    expect(ids([say('สรุปให้แล้วครับ', { ago: 900 * HOUR }), say(`บอตบอกว่า ${OFFLINE}`, { ago: 900 * HOUR })])).toEqual([])
  })

  test('"you are an owner now" is never touched', () => {
    expect(ids([say(noticeText('paired', bot, null), { ago: 900 * HOUR }), say(noticeText('paired', bot, null))])).toEqual([])
  })

  test('with the switches off nothing new arrives, and a sweep has nothing to do', () => {
    expect(ids([])).toEqual([])
    expect(ids([say('คำตอบของ AI')])).toEqual([])
  })
})


describe('cards: known by their footer', () => {
  const ids = (msgs: any[]) => pickDeletions(msgs, BOT, NOW).ids.sort()
  const online = (ago = 0) => asRead(noticeCard('online', bot, doors[0], NOW), { ago })
  const offline = (ago = 0) => asRead(offlineCard(NOW), { ago })
  const url = (ago = 0) => asRead(noticeCard('url', bot, doors[1], NOW), { ago })

  test('everything the app sends on its own is recognised, whatever is in the card', () => {
    for (const door of doors) {
      expect(judgeCard(asRead(noticeCard('online', bot, door, NOW)))).toEqual({ kind: 'online' })
      expect(judgeCard(asRead(noticeCard('url', bot, door, NOW)))).toEqual({ kind: 'url' })
    }
    expect(judgeCard(asRead(onlineFallbackCard(NOW)))).toEqual({ kind: 'online' })
    expect(judgeCard(asRead(offlineCard(NOW)))).toEqual({ kind: 'offline' })
  })

  test('online, offline and address keep the newest of each kind', () => {
    const older = [online(3 * HOUR), offline(3 * HOUR), url(3 * HOUR)]
    const newest = [online(HOUR), offline(HOUR), url(HOUR)]
    const r = pickDeletions([...newest, ...older], BOT, NOW)
    expect(r.ids.sort()).toEqual(older.map(m => m.id).sort())
    expect(r.byKind).toEqual({ online: 1, offline: 1, url: 1, login: 0, pairing: 0 })
  })

  test('one of a kind stays, however old', () => {
    expect(ids([online(900 * HOUR)])).toEqual([])
  })

  test('a card and an older plain form are one kind: the newest of them stays', () => {
    const plain = say(noticeText('online', bot, null), { ago: 2 * HOUR })
    const newer = online(HOUR)
    expect(ids([plain, newer])).toEqual([plain.id])
    const oldCard = online(3 * HOUR)
    const newerPlain = say(noticeText('online', bot, null), { ago: HOUR })
    expect(ids([oldCard, newerPlain])).toEqual([oldCard.id])
  })

  test('"you are an owner now" is never touched, as a card either', () => {
    const paired = () => asRead(noticeCard('paired', bot, doors[0], NOW), { ago: 900 * HOUR })
    expect(judgeCard(paired())).toBeNull()
    expect(ids([paired(), paired()])).toEqual([])
  })

  test('a pinned card stays', () => {
    expect(ids([asRead(offlineCard(NOW), { ago: 5 * HOUR, pinned: true }), offline()])).toEqual([])
  })

  test('a card with buttons or an attachment is not ours to touch', () => {
    const buttons = [{ type: 1, components: [{ type: 2, custom_id: 'perm:allow:abcde' }] }]
    expect(ids([asRead(offlineCard(NOW), { ago: 5 * HOUR, components: buttons }), offline()])).toEqual([])
    expect(ids([asRead(offlineCard(NOW), { ago: 5 * HOUR, attachments: [{ id: '1' }] }), offline()])).toEqual([])
  })

  test('someone else\'s card is never touched, even exactly the same', () => {
    expect(ids([asRead(offlineCard(NOW), { ago: 5 * HOUR, author: USER }), asRead(offlineCard(NOW), { author: USER })])).toEqual([])
  })

  test('near misses stay: the footer, the line of text, the embed type, a second embed', () => {
    const base = asRead(offlineCard(NOW), { ago: 5 * HOUR })
    const e = base.embeds[0] as any
    const misses = [
      { ...base, embeds: [{ ...e, footer: { text: `${FOOTER.offline} ` } }] },
      { ...base, embeds: [{ ...e, footer: { text: FOOTER.command } }] },
      { ...base, embeds: [{ ...e, footer: undefined }] },
      { ...base, embeds: [{ ...e, type: 'link' }] },
      { ...base, embeds: [{ ...e, type: 'article' }] },
      { ...base, embeds: [e, e] },
      { ...base, content: `${base.content} ครับ` },
      { ...base, content: '' },
      { ...base, content: undefined },
    ]
    for (const m of misses) expect(ids([m, offline()])).toEqual([])
  })

  test('an AI\'s reply is never touched, with a link preview, or with the same words as a notice around a link', () => {
    const preview = [{ type: 'link', url: 'https://example.com/', title: 'x', footer: { text: FOOTER.offline } }]
    expect(ids([say('ลองดูลิงก์นี้ https://example.com/', { ago: 900 * HOUR, embeds: preview })])).toEqual([])
    expect(ids([say(`${offlineCard(NOW).content} https://example.com/`, { ago: 900 * HOUR, embeds: [{ ...preview[0], type: 'rich' }] }), offline()])).toEqual([])
  })

  test('a card about a room or a command is not a notice, even in a DM', () => {
    const other = { ...offline(5 * HOUR), embeds: [{ type: 'rich', footer: { text: FOOTER.room } }] }
    expect(ids([other, offline()])).toEqual([])
  })
})

function fakeDiscord(pages: any[][], fail: (path: string) => Error | null = () => null) {
  const calls: { path: string; method: string }[] = []
  const rest = async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ path, method })
    const err = fail(path)
    if (err) throw err
    if (method === 'POST') return { id: '200000000000000050' }
    if (method === 'DELETE') return null
    const page = calls.filter(c => c.method === 'GET').length - 1
    return pages[page] ?? []
  }
  return { rest, calls, deleted: () => calls.filter(c => c.method === 'DELETE').map(c => c.path.split('/').pop()) }
}

describe('a sweep of one person', () => {
  test('reads at most the latest 50 messages, and deletes only what is due', async () => {
    const old = say(OFFLINE, { ago: 2 * HOUR })
    const f = fakeDiscord([[say(OFFLINE), old, say('คำตอบของ AI')]])
    const r = await sweepDm('100000000000000101', BOT, f.rest, NOW)
    expect(SWEEP_LOOK).toBe(50)
    expect(f.calls.find(c => c.method === 'GET')!.path).toBe('/channels/200000000000000050/messages?limit=50')
    expect(f.deleted()).toEqual([old.id])
    expect(r).toEqual({ deleted: 1, failed: 0 })
  })

  test('the DM channel is opened once per person, and reused', async () => {
    const f = fakeDiscord([[], []])
    await sweepDm('100000000000000102', BOT, f.rest, NOW)
    await sweepDm('100000000000000102', BOT, f.rest, NOW)
    expect(f.calls.filter(c => c.method === 'POST').length).toBe(1)
  })

  test('nothing due: only reads', async () => {
    const f = fakeDiscord([[say('คำตอบของ AI'), say(OFFLINE)]])
    expect(await sweepDm('100000000000000103', BOT, f.rest, NOW)).toEqual({ deleted: 0, failed: 0 })
    expect(f.calls.some(c => c.method === 'DELETE')).toBe(false)
  })

  test('one already gone counts as done; one that cannot go is counted and the rest carry on', async () => {
    const a = say(OFFLINE, { ago: 4 * HOUR })
    const b = say(OFFLINE, { ago: 3 * HOUR })
    const c = say(OFFLINE, { ago: 2 * HOUR })
    const f = fakeDiscord([[say(OFFLINE), a, b, c]], p => (p.endsWith(a.id) ? new DiscordError(404, 'x') : p.endsWith(b.id) ? new DiscordError(403, 'x') : null))
    expect(await sweepDm('100000000000000104', BOT, f.rest, NOW)).toEqual({ deleted: 2, failed: 1 })
  })
})

describe('the sweep of everyone', () => {
  const OWNER = '100000000000000201'
  const DEV = '100000000000000202'
  const people = () => seed({ config: { $schemaVersion: 6, owners: [OWNER] }, access: { dmPolicy: 'allowlist', allowFrom: [OWNER, DEV], groups: {}, pending: {} } })

  test('covers each person who can DM the bot once: the owners, then the others', () => {
    people()
    expect(dmPeople()).toEqual([OWNER, DEV])
  })

  test('a DM that cannot be opened does not stop the sweep of the next person', async () => {
    people()
    const calls: string[] = []
    const rest = async (path: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push(`${method} ${path}`)
      if (method === 'POST') {
        const to = JSON.parse(String(init?.body)).recipient_id
        if (to === OWNER) throw new DiscordError(403, 'Cannot send messages to this user')
        return { id: '200000000000000077' }
      }
      return []
    }
    await sweepPeople(BOT, rest)
    expect(calls).toEqual(['POST /users/@me/channels', 'POST /users/@me/channels', `GET /channels/200000000000000077/messages?limit=${SWEEP_LOOK}`])
  })

  test('a test instance never reads or clears a DM: nothing is sent to Discord', async () => {
    people()
    const real = globalThis.fetch
    let sent = 0
    globalThis.fetch = (async () => { sent++; return new Response('{}') }) as unknown as typeof fetch
    try {
      startDmSweep()
      await clearRemovedDm(DEV)
      await Bun.sleep(30)
    } finally { globalThis.fetch = real }
    expect(sent).toBe(0)
  })
})

describe('dm-clean', () => {
  test('by default it only counts: nothing is deleted', async () => {
    const f = fakeDiscord([[say(OFFLINE), say(OFFLINE, { ago: HOUR }), say(ONLINE), say('คำตอบของ AI')]])
    const r = await cleanDm('100000000000000105', BOT, f.rest, { apply: false, now: NOW })
    expect(r).toMatchObject({ read: 4, found: 1, deleted: 0, failed: 0 })
    expect(r.byKind.offline).toBe(1)
    expect(f.calls.some(c => c.method === 'DELETE')).toBe(false)
  })

  test('with apply it deletes the same ones', async () => {
    const old = say(OFFLINE, { ago: HOUR })
    const f = fakeDiscord([[say(OFFLINE), old]])
    const r = await cleanDm('100000000000000106', BOT, f.rest, { apply: true, now: NOW, pauseMs: 0 })
    expect(r).toMatchObject({ found: 1, deleted: 1, failed: 0 })
    expect(f.deleted()).toEqual([old.id])
  })

  test('for a removed person it deletes every notice and nothing else', async () => {
    const notices = [say(ONLINE), say(OFFLINE), say(LOGIN)]
    const f = fakeDiscord([[...notices, say('คำตอบของ AI'), say('สวัสดี', { author: USER })]])
    const r = await cleanDm('100000000000000108', BOT, f.rest, { apply: true, everything: true, now: NOW, pauseMs: 0 })
    expect(r).toMatchObject({ read: 5, found: 3, deleted: 3, failed: 0 })
    expect(f.deleted().sort()).toEqual(notices.map(m => m.id).sort())
  })

  test('reads back through the whole DM, a page at a time, and keeps the newest of a kind across pages', async () => {
    const first = Array.from({ length: 100 }, (_, i) => say('คำตอบของ AI', { ago: i * 1000 }))
    first[0] = say(OFFLINE)
    const deep = say(OFFLINE, { ago: 50 * HOUR })
    const f = fakeDiscord([first, [deep]])
    const r = await cleanDm('100000000000000107', BOT, f.rest, { apply: false, now: NOW })
    const reads = f.calls.filter(c => c.method === 'GET').map(c => c.path)
    expect(reads[0]).toEndWith('?limit=100')
    expect(reads[1]).toContain('&before=')
    expect(r.read).toBe(101)
    expect(r.found).toBe(1)
  })
})
