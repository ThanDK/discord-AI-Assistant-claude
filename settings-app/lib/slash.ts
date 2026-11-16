// The bot's one way of being told what to do in a room: Discord's own slash commands /on, /off and
// /clear, /status to see the last recorded progress, and /help to see them (docs/ADR-004). They arrive over this app's own gateway connection
// (lib/gateway.ts) and the app answers them itself: the plugin passes no interaction on to Claude
// (plugin server.ts:748), so a slash command can never wake the bot, only do what this file does.
//
// Who is asking comes from the interaction's payload every time, never from anything a message says.
// A closed gateway only means commands do not arrive: rooms still end on time (lib/rooms.ts).
import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { SNOWFLAKE, discordClientId, readAccess, readConfig, type RoomAccess } from './store'
import { LOCAL_DIR, SAFE } from './infra/paths'
import { readCache, writeJson } from './infra/json-file'
import { HttpError } from './infra/http-error'
import { DiscordError, botToken, botUser, discord } from './discord'
import { MAX_MINUTES, canControl, closeRoom, openRoom, openRooms } from './rooms'
import { createGateway, LIMITS, type GatewayStatus } from './gateway'
import { allow } from './auth'
import { card, type CardMessage } from './notices'
import { adminLog } from './logs'
import { devlog } from './infra/devlog'
import { settings } from './settings/service'
import { strangerWrote } from './pairing'
import { progressView } from './memory'
import { statusCard, type StatusView } from './progress'

export const GATEWAY_FILE = join(LOCAL_DIR, 'gateway.json')
export const COMMANDS_FILE = join(LOCAL_DIR, 'slash-commands.json')
export const CLEAR_LOOK = 20
const MANAGE_MESSAGES = 1n << 13n
// Discord refuses a bulk delete with anything older than 14 days: an hour's margin.
const BULK_MAX_AGE_MS = 14 * 24 * 3600_000 - 3600_000
const DISCORD_EPOCH = 1420070400000
const THREADS = [10, 11, 12]
const DM_CHANNEL = 1
const HELP_PER_MINUTE = 5

// The one list: what is registered with Discord (COMMANDS) and what /help says both come from here.
// Global commands: a guild command does not exist in DMs, and /clear and /help have to. contexts 0 = a
// server, 1 = the bot's DM. Global commands are visible in every server the bot is in, so guild_id is
// checked against the config on every use. {minutes} in `how` is the default time from the settings.
const ROOM_PEOPLE = 'owner และคนที่ใช้ห้องนั้นได้ (ห้องที่ตั้งให้ทุกคนใช้ได้: owner และคนที่คุย DM กับบอตได้)'
const DEFS = [
  {
    name: 'on', type: 1, description: 'เปิดให้บอตอ่านทุกข้อความในห้องนี้ชั่วคราว', integration_types: [0], contexts: [0],
    options: [{ type: 4, name: 'minutes', description: `เปิดกี่นาที (1-${MAX_MINUTES})`, required: false, min_value: 1, max_value: MAX_MINUTES }],
    how: `พิมพ์ /on แล้วบอตปิดเองใน {minutes} นาที · ระบุ minutes ได้ 1-${MAX_MINUTES}`,
    who: ROOM_PEOPLE,
  },
  { name: 'off', type: 1, description: 'ปิดบอตในห้องนี้', integration_types: [0], contexts: [0], how: 'พิมพ์ /off ในห้องที่เปิดอยู่', who: ROOM_PEOPLE },
  {
    name: 'clear', type: 1, description: `ลบข้อความของบอตใน ${CLEAR_LOOK} ข้อความล่าสุด`, integration_types: [0], contexts: [0, 1],
    options: [{ type: 5, name: 'all', description: `ลบทั้ง ${CLEAR_LOOK} ข้อความของทุกคน (เฉพาะ owner)`, required: false }],
    how: `พิมพ์ /clear · ตัวเลือก all ลบทั้ง ${CLEAR_LOOK} ข้อความของทุกคน · ไม่แตะข้อความที่ pin`,
    who: `${ROOM_PEOPLE} · all เฉพาะ owner · ใน DM: owner และคนที่คุย DM กับบอตได้ ลบได้เฉพาะของบอต`,
  },
  // Answered by this app from the files of the memory clone on this PC (docs/HANDOFF-progress-record.md
  // 10.3): the bot is not woken, and what it wrote there is shown as data (lib/progress.ts).
  { name: 'status', type: 1, description: 'ดูความคืบหน้าล่าสุดของเกมที่บอตบันทึกไว้', integration_types: [0], contexts: [0], how: 'พิมพ์ /status ในห้อง · เห็นคนเดียว · ไม่ปลุกบอตและไม่ใช้โควตา', who: ROOM_PEOPLE },
  { name: 'help', type: 1, description: 'ดูว่าแต่ละคำสั่งทำอะไร และคุณใช้คำสั่งไหนได้บ้าง', integration_types: [0], contexts: [0, 1], how: 'พิมพ์ /help ในห้องหรือใน DM · เห็นคนเดียว', who: 'ทุกคน' },
]
export const COMMANDS = DEFS.map(({ how, who, ...api }) => api)
const NAMES = DEFS.map(d => d.name)

export type View = {
  owners: string[]; guildIds: string[]; rooms: Record<string, RoomAccess>; dmAllow: string[]; dmPolicy: string
  open: Record<string, { until?: number }>; defaultMinutes: number
}
export type Decision =
  | { kind: 'refuse'; name: string; user: string; text: string }
  | { kind: 'help'; name: 'help'; user: string; room: string | null }
  | { kind: 'on'; name: 'on'; user: string; room: string; minutes: number }
  | { kind: 'off'; name: 'off'; user: string; room: string }
  | { kind: 'status'; name: 'status'; user: string; room: string }
  | { kind: 'clear'; name: 'clear'; user: string; channel: string; all: boolean; dm: boolean; askedAll: boolean }

const option = (i: any, name: string): unknown => (Array.isArray(i?.data?.options) ? i.data.options.find((o: any) => o?.name === name)?.value : undefined)
const WRONG_SERVER = 'บอตนี้รับคำสั่งเฉพาะในเซิร์ฟเวอร์ที่ owner เลือกไว้ในแอปตั้งค่า (หน้าห้อง)'

// What a command means here, from the payload and the files as they are now. Pure. null: not ours,
// such as the plugin's Allow and Deny buttons (type 3), which must get no answer from this app.
export function decide(i: any, v: View): Decision | null {
  if (i?.type !== 2) return null
  const name = i.data?.name
  if (!NAMES.includes(name)) return null
  const id = i.member?.user?.id ?? i.user?.id
  const user = typeof id === 'string' && SNOWFLAKE.test(id) ? id : ''
  const refuse = (text: string): Decision => ({ kind: 'refuse', name, user: user || 'unknown', text })
  if (!user) return refuse('อ่านไม่ได้ว่าใครสั่ง จึงไม่ทำตามคำสั่งนี้')
  // The emergency switch stops every command, as it stops every message.
  if (v.dmPolicy === 'disabled') return refuse('ตอนนี้ตั้งนโยบาย DM เป็น "ปิดรับข้อความ" อยู่ จึงใช้คำสั่งไม่ได้')
  const channel = i.channel ?? {}
  const channelId = channel.id ?? i.channel_id
  if (typeof channelId !== 'string' || !SNOWFLAKE.test(channelId)) return refuse('อ่านไม่ได้ว่าสั่งจากห้องไหน จึงไม่ทำตามคำสั่งนี้')

  if (!i.guild_id) {
    if (name === 'help') return { kind: 'help', name, user, room: null }
    if (name !== 'clear' || channel.type !== DM_CHANNEL) return refuse('คำสั่งนี้ใช้ได้เฉพาะในห้องของเซิร์ฟเวอร์')
    if (!v.owners.includes(user) && !v.dmAllow.includes(user)) return refuse('คุณไม่มีสิทธิ์ใช้คำสั่งนี้')
    return { kind: 'clear', name, user, channel: channelId, all: false, dm: true, askedAll: option(i, 'all') === true }
  }
  // Global commands show in every server the bot is in, and the bot is public: only a chosen server counts
  // (ADR-019 S1). No server chosen: every command in a server is refused.
  if (!v.guildIds.includes(i.guild_id)) return refuse(WRONG_SERVER)
  // A thread counts as its parent room, as it does in the plugin (server.ts:280-282).
  const room = THREADS.includes(channel.type) ? channel.parent_id : channelId
  const roomKnown = typeof room === 'string' && SNOWFLAKE.test(room)
  // Anyone may ask. The room's state is left out when it cannot be read, not the answer.
  if (name === 'help') return { kind: 'help', name, user, room: roomKnown ? room : null }
  if (!roomKnown) return refuse('อ่านไม่ได้ว่า thread นี้อยู่ในห้องไหน จึงไม่ทำตามคำสั่งนี้')
  if (!canControl(room, user, v.rooms, v.owners, v.dmAllow)) return refuse('คุณไม่มีสิทธิ์ใช้คำสั่งนี้ในห้องนี้')

  // For whoever may open this room, open or not: it reads a file and wakes nobody.
  if (name === 'status') return { kind: 'status', name, user, room }
  if (name === 'clear') {
    const all = option(i, 'all') === true
    if (all && !v.owners.includes(user)) return refuse('/clear all ใช้ได้เฉพาะ owner')
    return { kind: 'clear', name, user, channel: channelId, all, dm: false, askedAll: all }
  }
  if (name === 'off') {
    if (!Object.hasOwn(v.open, room)) return refuse('ห้องนี้ปิดอยู่แล้ว')
    return { kind: 'off', name, user, room }
  }
  if (!Object.hasOwn(v.rooms, room)) return refuse('ห้องนี้ยังไม่อยู่ในรายการ เพิ่มได้ที่หน้าห้องของแอปตั้งค่า')
  const asked = option(i, 'minutes')
  const minutes = asked === undefined ? v.defaultMinutes : asked
  if (!Number.isInteger(minutes) || (minutes as number) < 1 || (minutes as number) > MAX_MINUTES) return refuse(`minutes ต้องเป็น 1-${MAX_MINUTES}`)
  return { kind: 'on', name, user, room, minutes: minutes as number }
}

export type Rest = (path: string, init?: RequestInit) => Promise<any>
export type ClearResult = { deleted: number; failed: number; pinned: number; noPermission: boolean }

const ageOf = (id: string, now: number) => now - (Number(BigInt(id) >> 22n) + DISCORD_EPOCH)
const statusOf = (e: unknown) => (e instanceof DiscordError ? e.discordStatus : 0)

// Looks at the last 20 messages of the channel, whoever wrote them, and deletes the bot's among them,
// or all of them with `all`. A pinned message is never touched. What can go in one bulk delete does
// (a server only, needs Manage Messages, 2-100 messages, under 14 days); the rest go one by one,
// where a bot can always delete its own. Whatever cannot be deleted is skipped and counted.
export async function clearMessages(o: { channel: string; all: boolean; dm: boolean; botId: string; appPermissions?: string; now: number }, rest: Rest): Promise<ClearResult> {
  const msgs: any[] = await rest(`/channels/${o.channel}/messages?limit=${CLEAR_LOOK}`)
  const out: ClearResult = { deleted: 0, failed: 0, pinned: 0, noPermission: false }
  const own = (m: any) => m.author?.id === o.botId
  let targets = msgs.filter(m => (o.all ? true : own(m)))
  out.pinned = targets.filter(m => m.pinned).length
  targets = targets.filter(m => !m.pinned)
  // The payload says what the bot may do in this channel. Absent: it is tried, and Discord decides.
  const manage = o.dm ? false : typeof o.appPermissions === 'string' && /^\d+$/.test(o.appPermissions) ? (BigInt(o.appPermissions) & MANAGE_MESSAGES) !== 0n : null
  if (manage === false && !o.dm) {
    const others = targets.filter(m => !own(m))
    out.failed += others.length
    if (others.length) out.noPermission = true
    targets = targets.filter(own)
  }
  let single = targets
  const young = targets.filter(m => ageOf(m.id, o.now) < BULK_MAX_AGE_MS)
  if (!o.dm && manage !== false && young.length >= 2) {
    try {
      await rest(`/channels/${o.channel}/messages/bulk-delete`, { method: 'POST', body: JSON.stringify({ messages: young.map(m => m.id) }) })
      out.deleted += young.length
      single = targets.filter(m => !young.includes(m))
    } catch (e) {
      if (statusOf(e) === 403) out.noPermission = true
    }
  }
  for (const m of single) {
    try {
      await rest(`/channels/${o.channel}/messages/${m.id}`, { method: 'DELETE' })
      out.deleted++
    } catch (e) {
      const status = statusOf(e)
      if (status === 404) { out.deleted++; continue } // already gone: what was asked for is true
      out.failed++
      if (status === 403 && !own(m)) out.noPermission = true
    }
  }
  return out
}

export function clearSummary(r: ClearResult, d: { all: boolean; dm: boolean; askedAll: boolean }): string {
  const parts = [r.deleted || r.failed ? `ลบแล้ว ${r.deleted} ข้อความ` : `ไม่มีข้อความที่ต้องลบใน ${CLEAR_LOOK} ข้อความล่าสุด`]
  if (r.failed) parts.push(`ลบไม่ได้ ${r.failed} ข้อความ`)
  if (r.pinned) parts.push(`ข้ามข้อความที่ pin ${r.pinned} ข้อความ`)
  if (r.noPermission) parts.push('บอตไม่มีสิทธิ์ Manage Messages ในห้องนี้: ให้สิทธิ์นี้กับบอต แล้วลองใหม่')
  if (d.dm && d.askedAll) parts.push('ใน DM ลบได้เฉพาะข้อความของบอต')
  return parts.join(' · ')
}

const stamp = (ms: number, style: string) => `<t:${Math.floor(ms / 1000)}:${style}>`
export const onText = (until: number, everyone: boolean) =>
  `🟢 บอตเปิดในห้องนี้ถึง ${stamp(until, 't')} (${stamp(until, 'R')}) · บอตอ่านทุกข้อความของ${everyone ? 'ทุกคนในห้อง' : 'คนที่ได้รับอนุญาต'} · สั่ง /off เพื่อปิดก่อนเวลา`
export const OFF_TEXT = '🔴 บอตปิดในห้องนี้แล้ว · ผู้ที่มีสิทธิ์สั่ง /on เพื่อเปิดอีกครั้ง'

const onCard = (until: number, everyone: boolean, now: number) => card({
  content: onText(until, everyone), title: '🟢 บอตเปิดในห้องนี้', color: 'good', footer: 'room', now,
  description: `บอตอ่านทุกข้อความของ${everyone ? 'ทุกคนในห้อง' : 'คนที่ได้รับอนุญาต'}`,
  fields: [{ name: 'ปิดเองเมื่อ', value: `${stamp(until, 't')} (${stamp(until, 'R')})` }, { name: 'ปิดก่อนเวลา', value: 'ผู้ที่มีสิทธิ์สั่ง /off' }],
})
export const offCard = (now: number) =>
  card({ content: OFF_TEXT, title: '🔴 บอตปิดในห้องนี้แล้ว', description: 'ผู้ที่มีสิทธิ์สั่ง /on เพื่อเปิดอีกครั้ง', color: 'off', footer: 'room', now })
const refuseCard = (text: string, now: number) =>
  card({ content: `⛔ ${text}`, title: '⛔ ทำตามคำสั่งไม่ได้', description: text, color: 'warn', footer: 'command', now })
const clearCard = (text: string, failed: boolean, now: number) =>
  card({ content: `${failed ? '⚠️' : '🧹'} ${text}`, title: failed ? '⚠️ ลบข้อความไม่สำเร็จ' : '🧹 ลบข้อความ', description: text.replaceAll(' · ', '\n'), color: failed ? 'warn' : 'info', footer: 'command', now })

// What this person can use where they are, by asking decide() itself, so /help cannot drift from the
// rules. A refusal's own words say why not.
function canUse(i: any, v: View): string {
  const ask = (name: string, options?: unknown[]) => decide({ ...i, data: { name, ...(options ? { options } : {}) } }, v)!
  const line = (label: string, d: Decision) => (d.kind === 'refuse' ? `⛔ ${label}: ${d.text}` : `✅ ${label}`)
  const all = ask('clear', [{ name: 'all', value: true }])
  return [
    line('/on', ask('on')),
    line('/off', ask('off')),
    line('/clear', ask('clear')),
    all.kind === 'clear' && !all.all ? '⛔ /clear all: ใน DM ลบได้เฉพาะข้อความของบอต' : line('/clear all', all),
    line('/status', ask('status')),
    line('/help', ask('help')),
  ].join('\n')
}

function roomState(room: string, v: View): string {
  if (!Object.hasOwn(v.rooms, room)) return 'ห้องนี้ยังไม่อยู่ในรายการของบอต'
  const until = Object.hasOwn(v.open, room) ? v.open[room].until : undefined
  return until ? `🟢 เปิดอยู่ · ปิดเอง ${stamp(until, 't')} (${stamp(until, 'R')})` : '🔴 ปิดอยู่ บอตไม่อ่านข้อความในห้องนี้'
}

// Says what each command is for and who may use it. It holds no address, link or id: it goes to anyone.
export function helpCard(i: any, room: string | null, v: View, now: number): CardMessage {
  const value = (d: (typeof DEFS)[number]) => `${d.description}\nวิธีใช้: ${d.how.replace('{minutes}', String(v.defaultMinutes))}\nใครใช้ได้: ${d.who}`
  return card({
    content: `📖 คำสั่งของบอต: ${NAMES.map(n => `/${n}`).join(' ')}`,
    title: '📖 คำสั่งของบอต',
    description: '@mention ปลุกบอตไม่ได้แล้ว · ห้องที่ปิดอยู่บอตไม่อ่านข้อความเลย ต้องสั่ง /on ก่อน',
    fields: [
      ...DEFS.map(d => ({ name: `/${d.name}`, value: value(d) })),
      // Not a command of Discord's menu: the plugin hands no menu command to Claude, so it is typed as a message
      // (bot/CLAUDE.md). People looked for it in the menu and did not find it (ADR-018 case 13).
      { name: '/progress-record', value: 'บันทึกความคืบหน้าของเกม\nวิธีใช้: พิมพ์ /progress-record ส่งเป็นข้อความธรรมดาในห้อง (ไม่อยู่ในเมนูคำสั่ง)\nใครใช้ได้: คนที่ role ให้ใช้คำสั่งนี้' },
      { name: 'คุณใช้คำสั่งไหนได้บ้างตอนนี้', value: canUse(i, v) },
      ...(room ? [{ name: 'ห้องนี้', value: roomState(room, v) }] : []),
    ],
    color: 'info', footer: 'help', now,
  })
}

export type SlashDeps = {
  rest: Rest
  // true or false when known, null when the check did not answer in time: then no room opens.
  botRunning: () => Promise<boolean | null>
  botId: () => Promise<string | null>
  now?: () => number
  // What /status shows. Left out: read from the memory clone of the workspace in use (lib/memory.ts).
  progress?: () => StatusView
}

const EPHEMERAL = 64
const answer = (i: any, rest: Rest, message: CardMessage, ephemeral: boolean) =>
  rest(`/interactions/${i.id}/${encodeURIComponent(i.token)}/callback`, {
    method: 'POST',
    body: JSON.stringify({ type: 4, data: { ...message, ...(ephemeral ? { flags: EPHEMERAL } : {}) } }),
  })

function view(): View {
  const cfg = readConfig()
  const a = readAccess()
  return { owners: cfg.owners, guildIds: cfg.guildIds, rooms: cfg.roomAccess, dmAllow: a.allowFrom, dmPolicy: a.dmPolicy, open: openRooms(), defaultMinutes: settings().listen.defaultMinutes }
}

// One command, start to end. Every use is in the admin log, with no message text in it, but for /help:
// it changes nothing, and anyone can call it.
export async function runInteraction(i: any, d: SlashDeps): Promise<void> {
  const v = view()
  const decision = decide(i, v)
  if (!decision) return
  const now = d.now?.() ?? Date.now()
  const where = String(i.channel?.id ?? i.channel_id ?? '-')
  // Anyone can call /help, so its limit comes before anything else, a refusal included. /status has
  // the same limit: it changes nothing either, and each use reads a file.
  if ((decision.name === 'help' || decision.name === 'status') && !allow(`${decision.name}:${decision.user}`, HELP_PER_MINUTE, 60_000)) {
    await answer(i, d.rest, refuseCard(`เรียก /${decision.name} ถี่เกินไป ลองอีกครั้งในอีกสักครู่`, now), true)
    return
  }
  if (decision.kind === 'refuse') {
    adminLog(decision.user, `คำสั่ง /${decision.name} ถูกปฏิเสธ`, `${where} · ${decision.text}`)
    await answer(i, d.rest, refuseCard(decision.text, now), true)
    return
  }
  if (decision.kind === 'help') {
    await answer(i, d.rest, helpCard(i, decision.room, v, now), true)
    return
  }
  if (decision.kind === 'status') {
    // Two small files on this PC, so the answer is inside Discord's three seconds. Nothing changes,
    // so it is not in the admin log, like /help.
    await answer(i, d.rest, statusCard((d.progress ?? progressView)(), { repo: settings().director.memoryRepo, now }), true)
    return
  }
  if (decision.kind === 'on') {
    const running = await d.botRunning()
    if (running !== true) {
      const text = running === false ? 'บอตปิดอยู่ จึงยังไม่เปิดห้องนี้ · เปิดบอตที่แอปตั้งค่าก่อน แล้วสั่ง /on อีกครั้ง' : 'ตรวจสถานะบอตไม่ทัน จึงยังไม่เปิดห้องนี้ · ลองสั่งอีกครั้ง'
      adminLog(decision.user, 'คำสั่ง /on ถูกปฏิเสธ', `${decision.room} · ${text}`)
      await answer(i, d.rest, refuseCard(text, now), true)
      return
    }
    const until = openRoom(decision.room, decision.minutes, decision.user, now)
    adminLog(decision.user, 'เปิดบอตในห้อง (/on)', `${decision.room} · ${decision.minutes} นาที`)
    const everyone = !view().rooms[decision.room]?.allowFrom.length
    try {
      await answer(i, d.rest, onCard(until, everyone, now), false)
    } catch (e) {
      // People in the room must know the bot is reading: no announcement, no open room.
      closeRoom(decision.room, 'not announced', now)
      adminLog('system', 'ปิดห้องเพราะแจ้งในห้องไม่สำเร็จ', decision.room)
      throw e
    }
    return
  }
  if (decision.kind === 'off') {
    closeRoom(decision.room, '/off', now)
    adminLog(decision.user, 'ปิดบอตในห้อง (/off)', decision.room)
    await answer(i, d.rest, offCard(now), false)
    return
  }
  // Deferred: a clear can take longer than the 3 seconds an answer has.
  await d.rest(`/interactions/${i.id}/${encodeURIComponent(i.token)}/callback`, { method: 'POST', body: JSON.stringify({ type: 5, data: { flags: EPHEMERAL } }) })
  let message: CardMessage
  let detail: string
  try {
    const botId = await d.botId()
    if (!botId) throw new HttpError(502, 'อ่านข้อมูลของบอตไม่ได้')
    const r = await clearMessages({ channel: decision.channel, all: decision.all, dm: decision.dm, botId, appPermissions: i.app_permissions, now }, d.rest)
    message = clearCard(clearSummary(r, decision), false, now)
    detail = `${decision.channel} · ลบ ${r.deleted} · ลบไม่ได้ ${r.failed} · ข้าม pin ${r.pinned}`
  } catch (e) {
    message = clearCard(`ลบข้อความไม่สำเร็จ: ${(e as Error).message}`, true, now)
    detail = `${decision.channel} · ไม่สำเร็จ`
  }
  adminLog(decision.user, decision.all ? 'ลบข้อความทุกคน (/clear all)' : 'ลบข้อความของบอต (/clear)', detail)
  await d.rest(`/webhooks/${i.application_id}/${encodeURIComponent(i.token)}/messages/@original`, { method: 'PATCH', body: JSON.stringify(message) })
}

// ---------- registering the commands ----------

const commandsHash = (clientId: string) => createHash('sha256').update(JSON.stringify(COMMANDS) + clientId).digest('hex')

// One PUT, only when the list or the application changed: Discord replaces the whole list with it.
// false: there is no application id to register under.
export async function registerCommands(rest: Rest, clientId: string): Promise<boolean> {
  if (!SNOWFLAKE.test(clientId)) return false
  const hash = commandsHash(clientId)
  if (readCache<{ hash?: unknown }>(COMMANDS_FILE, {}).hash === hash) return true
  await rest(`/applications/${clientId}/commands`, { method: 'PUT', body: JSON.stringify(COMMANDS) })
  writeJson(COMMANDS_FILE, { hash, clientId, at: Date.now() })
  devlog.info('slash.register', { result: 'ok', commands: COMMANDS.length })
  return true
}

// `discord-bot.ps1 slash-remove`: an empty list replaces the commands, and the record goes so that
// a later start registers them again. Returns how many Discord still lists, read back to be sure.
export async function removeCommands(rest: Rest, clientId: string): Promise<number> {
  await rest(`/applications/${clientId}/commands`, { method: 'PUT', body: '[]' })
  rmSync(COMMANDS_FILE, { force: true })
  const left = await rest(`/applications/${clientId}/commands`)
  return Array.isArray(left) ? left.length : 0
}

// ---------- the running connection ----------

export type SlashStatus = { gateway: GatewayStatus | { state: 'safe' | 'no-token'; reason: string | null; since: number; identifies: number; ceiling: number }; commands: { registered: boolean | null; error: string | null } }

const startedAt = Date.now()
let gateway: ReturnType<typeof createGateway> | null = null
let gatewayOff: 'safe' | 'no-token' = 'safe'
let registered: boolean | null = null
let registerError: string | null = null

export function slashStatus(): SlashStatus {
  return {
    gateway: gateway ? gateway.status() : { state: gatewayOff, reason: null, since: startedAt, identifies: 0, ceiling: LIMITS.ceiling },
    commands: { registered, error: registerError },
  }
}

async function ensureRegistered(rest: Rest): Promise<void> {
  if (registered) return
  try {
    registered = await registerCommands(rest, discordClientId())
    registerError = registered ? null : 'ยังไม่มี clientId ของแอปใน Discord'
    if (!registered) devlog.warn('slash.register', { result: 'skipped', error: registerError })
  } catch (e) {
    registered = false
    registerError = (e as Error).message
    devlog.warn('slash.register', { result: 'failed', error: registerError })
  }
}

// A test instance (safe mode) never connects and never calls Discord.
export function startSlash(o: Pick<SlashDeps, 'botRunning'>): void {
  if (gateway || SAFE) return
  const token = botToken()
  if (!token) { gatewayOff = 'no-token'; return }
  const deps: SlashDeps = { rest: discord, botRunning: o.botRunning, botId: async () => (await botUser())?.id ?? null }
  gateway = createGateway({
    token,
    rest: { get: route => discord(route) },
    file: GATEWAY_FILE,
    onInteraction: i => {
      void runInteraction(i, deps).catch(e => devlog.warn('slash.interaction', { result: 'failed', command: String(i?.data?.name ?? '-'), error: (e as Error).message }))
    },
    onReady: () => { void ensureRegistered(discord) },
    // Asked of Discord only while the owner has "รับคำขอคุยจากคนใหม่" on: read when the app starts.
    ...(settings().access.requests ? { onDirectMessage: (m: { authorId: string; channelId: string }) => { void strangerWrote(m.authorId, m.channelId) } } : {}),
  })
  void gateway.start()
}
