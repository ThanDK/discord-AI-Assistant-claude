// The bot's one way of being told what to do in a room: Discord's own slash commands /on, /off and
// /clear (docs/ADR-004). They arrive over this app's own gateway connection (lib/gateway.ts) and the
// app answers them itself: the plugin passes no interaction on to Claude (plugin server.ts:748), so a
// slash command can never wake the bot, only do what this file does.
//
// Who is asking comes from the interaction's payload every time, never from anything a message says.
// A closed gateway only means commands do not arrive: rooms still end on time (lib/rooms.ts).
import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, LOCAL_DIR, SAFE, SNOWFLAKE, discordClientId, readAccess, readCache, readConfig, writeJson, type RoomAccess } from './store'
import { DiscordError, botToken, botUser, discord } from './discord'
import { MAX_MINUTES, canControl, closeRoom, openRoom, openRooms } from './rooms'
import { createGateway, LIMITS, type GatewayStatus } from './gateway'
import { card, type CardMessage } from './notices'
import { adminLog } from './logs'
import { devlog } from './devlog'
import { settings } from './settings/service'

export const GATEWAY_FILE = join(LOCAL_DIR, 'gateway.json')
export const COMMANDS_FILE = join(LOCAL_DIR, 'slash-commands.json')
export const CLEAR_LOOK = 20
const MANAGE_MESSAGES = 1n << 13n
// Discord refuses a bulk delete with anything older than 14 days: an hour's margin.
const BULK_MAX_AGE_MS = 14 * 24 * 3600_000 - 3600_000
const DISCORD_EPOCH = 1420070400000
const THREADS = [10, 11, 12]
const DM_CHANNEL = 1

// Global commands: a guild command does not exist in DMs, and /clear has to. contexts 0 = a server,
// 1 = the bot's DM. Global commands are visible in every server the bot is in, so guild_id is checked
// against the config on every use.
export const COMMANDS = [
  {
    name: 'on', type: 1, description: 'เปิดให้บอตอ่านทุกข้อความในห้องนี้ชั่วคราว', integration_types: [0], contexts: [0],
    options: [{ type: 4, name: 'minutes', description: `เปิดกี่นาที (1-${MAX_MINUTES})`, required: false, min_value: 1, max_value: MAX_MINUTES }],
  },
  { name: 'off', type: 1, description: 'ปิดบอตในห้องนี้', integration_types: [0], contexts: [0] },
  {
    name: 'clear', type: 1, description: `ลบข้อความของบอตใน ${CLEAR_LOOK} ข้อความล่าสุด`, integration_types: [0], contexts: [0, 1],
    options: [{ type: 5, name: 'all', description: `ลบทั้ง ${CLEAR_LOOK} ข้อความของทุกคน (เฉพาะ owner)`, required: false }],
  },
]

export type View = {
  owners: string[]; guildId: string; rooms: Record<string, RoomAccess>; dmAllow: string[]; dmPolicy: string
  open: Record<string, unknown>; defaultMinutes: number
}
export type Decision =
  | { kind: 'refuse'; name: string; user: string; text: string }
  | { kind: 'on'; name: 'on'; user: string; room: string; minutes: number }
  | { kind: 'off'; name: 'off'; user: string; room: string }
  | { kind: 'clear'; name: 'clear'; user: string; channel: string; all: boolean; dm: boolean; askedAll: boolean }

const option = (i: any, name: string): unknown => (Array.isArray(i?.data?.options) ? i.data.options.find((o: any) => o?.name === name)?.value : undefined)

// What a command means here, from the payload and the files as they are now. Pure. null: not ours,
// such as the plugin's Allow and Deny buttons (type 3), which must get no answer from this app.
export function decide(i: any, v: View): Decision | null {
  if (i?.type !== 2) return null
  const name = i.data?.name
  if (name !== 'on' && name !== 'off' && name !== 'clear') return null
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
    if (name !== 'clear' || channel.type !== DM_CHANNEL) return refuse('คำสั่งนี้ใช้ได้เฉพาะในห้องของเซิร์ฟเวอร์')
    if (!v.owners.includes(user) && !v.dmAllow.includes(user)) return refuse('คุณไม่มีสิทธิ์ใช้คำสั่งนี้')
    return { kind: 'clear', name, user, channel: channelId, all: false, dm: true, askedAll: option(i, 'all') === true }
  }
  if (!v.guildId || i.guild_id !== v.guildId) return refuse('บอตนี้รับคำสั่งเฉพาะในเซิร์ฟเวอร์ที่ตั้งไว้ในแอปตั้งค่า')
  // A thread counts as its parent room, as it does in the plugin (server.ts:280-282).
  const room = THREADS.includes(channel.type) ? channel.parent_id : channelId
  if (typeof room !== 'string' || !SNOWFLAKE.test(room)) return refuse('อ่านไม่ได้ว่า thread นี้อยู่ในห้องไหน จึงไม่ทำตามคำสั่งนี้')
  if (!canControl(room, user, v.rooms, v.owners, v.dmAllow)) return refuse('คุณไม่มีสิทธิ์ใช้คำสั่งนี้ในห้องนี้')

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

export type SlashDeps = {
  rest: Rest
  // true or false when known, null when the check did not answer in time: then no room opens.
  botRunning: () => Promise<boolean | null>
  botId: () => Promise<string | null>
  now?: () => number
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
  return { owners: cfg.owners, guildId: cfg.guildId, rooms: cfg.roomAccess, dmAllow: a.allowFrom, dmPolicy: a.dmPolicy, open: openRooms(), defaultMinutes: settings().listen.defaultMinutes }
}

// One command, start to end. Every use is in the admin log, with no message text in it.
export async function runInteraction(i: any, d: SlashDeps): Promise<void> {
  const decision = decide(i, view())
  if (!decision) return
  const now = d.now?.() ?? Date.now()
  const where = String(i.channel?.id ?? i.channel_id ?? '-')
  if (decision.kind === 'refuse') {
    adminLog(decision.user, `คำสั่ง /${decision.name} ถูกปฏิเสธ`, `${where} · ${decision.text}`)
    await answer(i, d.rest, refuseCard(decision.text, now), true)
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
  })
  void gateway.start()
}
