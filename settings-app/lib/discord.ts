// Discord REST calls with the bot token. REST opens no gateway connection, so it never competes with
// the running bot for events. The rule against a second connection on one token is about sessions of
// Claude, which would answer every message twice. The app's only one is lib/gateway.ts, with no
// intents and so no messages, because a slash command can reach an app in no other way that leaves
// the plugin's Allow and Deny buttons working (docs/ADR-004).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readConfig } from './store'
import { ENV_FILE, LOCAL_DIR, SAFE } from './infra/paths'
import { HttpError } from './infra/http-error'
import { settings } from './settings/service'
import { devlog, restPath } from './infra/devlog'
import type { CardMessage } from './notices'
import { canRead, permissionsIn } from './discord-perms'

const API = 'https://discord.com/api/v10'

// What Discord answered, for callers that treat 403 and 404 differently. To the page it is a 502.
export class DiscordError extends HttpError {
  constructor(public discordStatus: number, message: string) { super(502, message) }
}

// A safe-mode instance can be given made-up answers in place of Discord's reads (tests/web-fixture.ts writes
// the file), so the preview shows servers and rooms: until 2026-11-15 the rooms page was only ever looked at
// with rooms a test painted over the app's answer. Safe mode only: the real app never opens this file. A key is
// the path asked; `{ "error": 503 }` answers that status; a path the file does not name answers 404.
const STAND_IN = join(LOCAL_DIR, 'discord-stand-in.json')
function standIn(path: string): { body: unknown } | null {
  let map: Record<string, any>
  try { map = JSON.parse(readFileSync(STAND_IN, 'utf8')) } catch { return null }
  const a = map[path]
  if (a === undefined) throw new DiscordError(404, 'Discord ตอบกลับ 404 (ข้อมูลจำลอง)')
  if (a && typeof a === 'object' && !Array.isArray(a) && typeof a.error === 'number') throw new DiscordError(a.error, `Discord ตอบกลับ ${a.error} (ข้อมูลจำลอง)`)
  return { body: a }
}

export function botToken(): string | null {
  try {
    const m = readFileSync(ENV_FILE, 'utf8').match(/^DISCORD_BOT_TOKEN=(.+)$/m)
    return m ? m[1].trim() : null
  } catch {
    return null
  }
}

export async function discord(path: string, init: RequestInit = {}, retry = true): Promise<any> {
  // One gate for every caller: a safe-mode instance never changes anything on Discord, even
  // if it was pointed at a state folder that still holds a token.
  if (SAFE && (init.method ?? 'GET') !== 'GET') throw new HttpError(409, 'โหมดทดสอบ: ไม่ส่งอะไรเข้า Discord')
  if (SAFE) { const made = standIn(path); if (made) return made.body }
  const token = botToken()
  if (!token) throw new HttpError(409, 'ยังไม่ได้ตั้ง Bot Token (ดับเบิลคลิก setup-token.cmd)')
  // devlog: method, path pattern (no ids, no query), status and time; never headers or bodies.
  const method = init.method ?? 'GET'
  const t0 = performance.now()
  const ms = () => Math.round(performance.now() - t0)
  let r: Response
  try {
    r = await fetch(API + path, {
      ...init,
      signal: AbortSignal.timeout(settings().system.discordTimeoutSec * 1000),
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (claude-code-settings, 2.0)' },
    })
  } catch (e) {
    devlog.warn('discord.rest', { ms: ms(), result: 'network error', method, path: restPath(path), error: (e as Error).message })
    throw e
  }
  // 404 is an answer (an unknown user or channel), not a fault; 401/403/429/5xx are always written.
  const fields = { ms: ms(), result: r.status, method, path: restPath(path) }
  if (r.ok || r.status === 404) devlog.debug('discord.rest', fields)
  else devlog.warn('discord.rest', { ...fields, ...(r.status === 429 ? { retry } : {}) })
  if (r.status === 429 && retry) {
    const body: any = await r.json().catch(() => ({}))
    await Bun.sleep(Math.min(5000, Math.ceil((body.retry_after ?? 1) * 1000)))
    return discord(path, init, false)
  }
  if (r.status === 204) return null
  const body: any = await r.json().catch(() => null)
  if (!r.ok) throw new DiscordError(r.status, `Discord ตอบกลับ ${r.status}${body?.message ? `: ${body.message}` : ''}`)
  return body
}

export async function postToChannel(channelId: string, message: CardMessage): Promise<void> {
  if (SAFE) { console.log(`[safe mode] post to ${channelId} not sent: ${message.content.split('\n')[0]}`); return }
  await discord(`/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(message) })
}

export type UserInfo = { id: string; name: string; username: string; avatar: string }

function avatarUrl(u: any): string {
  if (u.avatar) return `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=96`
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(u.id) >> 22n) % 6n)}.png`
}

const userCache = new Map<string, { at: number; info: UserInfo | null }>()
export async function userInfo(id: string): Promise<UserInfo | null> {
  const hit = userCache.get(id)
  // A failed lookup (timeout, 429) is retried after 30 s, not the full cache time: a cached miss
  // hides the owner's username and breaks "log in with your Discord name" for that whole time.
  if (hit && Date.now() - hit.at < (hit.info ? settings().system.userCacheMin * 60_000 : 30_000)) return hit.info
  let info: UserInfo | null = null
  try {
    const u = await discord(`/users/${id}`)
    info = { id: u.id, name: u.global_name || u.username, username: u.username, avatar: avatarUrl(u) }
  } catch {}
  userCache.set(id, { at: Date.now(), info })
  return info
}

export async function usersInfo(ids: string[]): Promise<Record<string, UserInfo | null>> {
  const out: Record<string, UserInfo | null> = {}
  await Promise.all([...new Set(ids)].map(async id => { out[id] = await userInfo(id) }))
  return out
}

// The servers the bot is in, as Discord says (GET /users/@me/guilds, 200 a page): the only source of a server's
// id and name in this app (ADR-019 S1). Kept for system.channelCacheSec; `fresh` asks again.
export type ServerInfo = { id: string; name: string; icon: string | null }
let serverCache: { at: number; value: ServerInfo[] } | null = null
export async function botServers(fresh = false): Promise<ServerInfo[]> {
  if (!fresh && serverCache && Date.now() - serverCache.at < settings().system.channelCacheSec * 1000) return serverCache.value
  const value: ServerInfo[] = []
  for (let after = ''; ;) {
    const page: any[] = await discord(`/users/@me/guilds?limit=200${after ? `&after=${after}` : ''}`)
    for (const g of Array.isArray(page) ? page : []) {
      value.push({ id: String(g.id), name: String(g.name), icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=64` : null })
    }
    if (!Array.isArray(page) || page.length < 200) break
    after = String(page.at(-1).id)
  }
  serverCache = { at: Date.now(), value }
  return value
}

// The rooms of one server that hold messages: text and announcement rooms, forum and media rooms (their messages
// live in their posts), and the chat of a voice or stage room. The official plugin keys a room by its own id and
// counts a thread as its parent (its server.ts:276-283), so each of these can be opened with /on. One lister for
// the rooms page and the director page (ADR-019 S3): two listers once disagreed about forums.
// `readable`: whether the bot may see the room and read its past (lib/discord-perms.ts, ADR-018 D7); null when
// the server's roles or the bot's own roles could not be asked.
export type RoomKind = 'text' | 'forum' | 'voice'
const ROOM_KIND: Record<number, RoomKind> = { 0: 'text', 5: 'text', 15: 'forum', 16: 'forum', 2: 'voice', 13: 'voice' }
export const roomKind = (type: unknown): RoomKind | null => ROOM_KIND[Number(type)] ?? null
export type RoomInfo = { id: string; name: string; category: string; kind: RoomKind; type: number; guild: string; readable: boolean | null }
const roomCache = new Map<string, { at: number; value: RoomInfo[] }>()
export async function serverRooms(guildId: string, fresh = false): Promise<RoomInfo[]> {
  const hit = roomCache.get(guildId)
  if (!fresh && hit && Date.now() - hit.at < settings().system.channelCacheSec * 1000) return hit.value
  const all: any[] = await discord(`/guilds/${guildId}/channels`)
  if (!Array.isArray(all)) throw new DiscordError(502, 'Discord ตอบรายชื่อห้องมาในรูปที่อ่านไม่ได้')
  const cats = new Map(all.filter(c => c.type === 4).map(c => [c.id, c]))
  let reads: ((c: any) => boolean) | null = null
  try {
    const me = await botUser()
    if (me) {
      const [roles, member]: [any[], any] = await Promise.all([discord(`/guilds/${guildId}/roles`), discord(`/guilds/${guildId}/members/${me.id}`)])
      const ownRoles: string[] = Array.isArray(member?.roles) ? member.roles.map(String) : []
      const roleList = (Array.isArray(roles) ? roles : []).map(r => ({ id: String(r.id), permissions: String(r.permissions) }))
      reads = c => canRead(permissionsIn(guildId, null, roleList, { userId: me.id, roles: ownRoles }, (Array.isArray(c.permission_overwrites) ? c.permission_overwrites : []).map((o: any) => ({ id: String(o.id), type: Number(o.type), allow: String(o.allow), deny: String(o.deny) }))))
    }
  } catch { reads = null }
  const value = all
    .filter(c => roomKind(c.type))
    .sort((a, b) => (cats.get(a.parent_id)?.position ?? -1) - (cats.get(b.parent_id)?.position ?? -1) || a.position - b.position)
    .map(c => ({ id: String(c.id), name: String(c.name), category: String(cats.get(c.parent_id)?.name ?? ''), kind: roomKind(c.type)!, type: Number(c.type), guild: guildId, readable: reads ? reads(c) : null }))
  roomCache.set(guildId, { at: Date.now(), value })
  return value
}

// The bot's own name and picture, refreshed like any other user (system.userCacheMin) instead of
// once per app start, so a change in the Developer Portal shows up without a restart. A server
// profile (nickname / server avatar set with "Edit Server Profile") wins over the global one,
// because that is what people in the server see: with several servers, the first chosen one. A failed refresh
// keeps the last good value.
let botCache: { at: number; info: UserInfo } | null = null
export async function botUser(): Promise<UserInfo | null> {
  if (botCache && Date.now() - botCache.at < settings().system.userCacheMin * 60_000) return botCache.info
  try {
    const u = await discord('/users/@me')
    let name = u.global_name || u.username
    let avatar = avatarUrl(u)
    const guildId = readConfig().guildIds[0]
    if (guildId) {
      try {
        const m = await discord(`/guilds/${guildId}/members/${u.id}`)
        if (m?.nick) name = m.nick
        if (m?.avatar) avatar = `https://cdn.discordapp.com/guilds/${guildId}/users/${u.id}/avatars/${m.avatar}.png?size=96`
      } catch {} // not in the server (or no access): the global profile is still right
    }
    botCache = { at: Date.now(), info: { id: u.id, name, username: u.username, avatar } }
  } catch {}
  return botCache?.info ?? null
}

// flags 4 = SUPPRESS_EMBEDS. Discord otherwise fetches every URL in a message's text to build a
// preview, and that fetch would open one-time login links before the owner does. So plain text always
// goes with it. A card goes without: the flag would hide its embed, and its text holds no URL.
export const dmBody = (message: string | CardMessage) =>
  typeof message === 'string' ? { content: message, flags: 4, allowed_mentions: { parse: [] } } : message

// Into a DM the bot already has, by its channel id: the plugin records that id with a request to pair.
export async function sendToChannel(channelId: string, message: string | CardMessage): Promise<void> {
  const first = (typeof message === 'string' ? message : message.content).split('\n')[0]
  if (SAFE) { console.log(`[safe mode] message to channel ${channelId} not sent: ${first}`); return }
  await discord(`/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(dmBody(message)) })
}

export async function sendDM(userId: string, message: string | CardMessage): Promise<void> {
  const first = (typeof message === 'string' ? message : message.content).split('\n')[0]
  if (SAFE) { console.log(`[safe mode] DM to ${userId} not sent: ${first}`); return }
  const dm = await discord('/users/@me/channels', { method: 'POST', body: JSON.stringify({ recipient_id: userId }) })
  await discord(`/channels/${dm.id}/messages`, { method: 'POST', body: JSON.stringify(dmBody(message)) })
}
