// Discord REST calls with the bot token. REST opens no gateway connection, so it never competes with
// the running bot for events. The rule against a second connection on one token is about sessions of
// Claude, which would answer every message twice. The app's only one is lib/gateway.ts, with no
// intents and so no messages, because a slash command can reach an app in no other way that leaves
// the plugin's Allow and Deny buttons working (docs/ADR-004).
import { readFileSync } from 'node:fs'
import { ENV_FILE, HttpError, SAFE, readConfig } from './store'
import { settings } from './settings/service'
import { devlog, restPath } from './devlog'
import type { CardMessage } from './notices'
import { canRead, permissionsIn } from './discord-perms'

const API = 'https://discord.com/api/v10'

// What Discord answered, for callers that treat 403 and 404 differently. To the page it is a 502.
export class DiscordError extends HttpError {
  constructor(public discordStatus: number, message: string) { super(502, message) }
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

export type ChannelInfo = { id: string; name: string; category: string; type: number }
let channelCache: { at: number; guild: string; value: ChannelInfo[] } | null = null
export async function guildChannels(guildId: string): Promise<ChannelInfo[]> {
  if (channelCache && channelCache.guild === guildId && Date.now() - channelCache.at < settings().system.channelCacheSec * 1000) return channelCache.value
  const all: any[] = await discord(`/guilds/${guildId}/channels`)
  const cats = new Map(all.filter(c => c.type === 4).map(c => [c.id, c]))
  const value = all
    .filter(c => c.type === 0 || c.type === 5)
    .sort((a, b) => (cats.get(a.parent_id)?.position ?? -1) - (cats.get(b.parent_id)?.position ?? -1) || a.position - b.position)
    .map(c => ({ id: c.id, name: c.name, category: cats.get(c.parent_id)?.name ?? '', type: c.type }))
  channelCache = { at: Date.now(), guild: guildId, value }
  return value
}

// The rooms /progress-record can be told to read (lib/progress-rooms.ts): text and announcement rooms
// as above, and forum and media rooms (15, 16), whose messages live in their posts. Not cached: the
// director page asks once when it opens.
// `readable`: whether the bot may see the room and read its past (lib/discord-perms.ts, ADR-018 D7); null when
// the server's roles or the bot's own roles could not be asked. A room it cannot read came back as "0 messages"
// with no word of why (the use audit of 2026-11-14, finding 34).
export type RoomInfo = { id: string; name: string; category: string; kind: 'text' | 'forum'; readable?: boolean | null }
export async function guildRooms(guildId: string): Promise<RoomInfo[]> {
  const all: any[] = await discord(`/guilds/${guildId}/channels`)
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
  return all
    .filter(c => [0, 5, 15, 16].includes(c.type))
    .sort((a, b) => (cats.get(a.parent_id)?.position ?? -1) - (cats.get(b.parent_id)?.position ?? -1) || a.position - b.position)
    .map(c => ({ id: String(c.id), name: String(c.name), category: String(cats.get(c.parent_id)?.name ?? ''), kind: c.type === 15 || c.type === 16 ? 'forum' as const : 'text' as const, readable: reads ? reads(c) : null }))
}

// The bot's own name and picture, refreshed like any other user (system.userCacheMin) instead of
// once per app start, so a change in the Developer Portal shows up without a restart. A server
// profile (nickname / server avatar set with "Edit Server Profile") wins over the global one,
// because that is what people in the server see. A failed refresh keeps the last good value.
let botCache: { at: number; info: UserInfo } | null = null
export async function botUser(): Promise<UserInfo | null> {
  if (botCache && Date.now() - botCache.at < settings().system.userCacheMin * 60_000) return botCache.info
  try {
    const u = await discord('/users/@me')
    let name = u.global_name || u.username
    let avatar = avatarUrl(u)
    const guildId = readConfig().guildId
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
