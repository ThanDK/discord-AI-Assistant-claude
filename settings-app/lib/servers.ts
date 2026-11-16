// The Discord servers the bot works in (docs/ADR-019). Until 2026-11-15 the app knew one server, typed by hand
// into bot.config.json, and every room list, command and round was tied to it. Now the servers are the ones
// Discord says the bot is in, and an owner chooses which of them count: the bot is public in the Developer
// Portal, so anyone with its link can add it to a server of their own, and a server nobody chose must be able to
// do nothing (no command, no room, no reading).
import { botServers, serverRooms, type RoomInfo, type ServerInfo } from './discord'
import { runScript } from './script'
import { SNOWFLAKE, readConfig, writeConfig, type RoomAccess } from './store'
import { HttpError } from './infra/http-error'
import { syncRooms } from './rooms'

export const MAX_SERVERS = 20

// present: Discord says the bot is in this server now. null: Discord could not be asked.
export type ServerRow = ServerInfo & { selected: boolean; present: boolean | null }
export function rowsOf(live: ServerInfo[] | null, chosen: string[]): ServerRow[] {
  const rows: ServerRow[] = (live ?? []).map(s => ({ ...s, selected: chosen.includes(s.id), present: true }))
  for (const id of chosen) if (!rows.some(r => r.id === id)) rows.push({ id, name: id, icon: null, selected: true, present: live ? false : null })
  return rows
}
export async function serverRows(fresh = false): Promise<{ servers: ServerRow[]; error: string | null }> {
  let live: ServerInfo[] | null = null
  let error: string | null = null
  try { live = await botServers(fresh) } catch (e) { error = (e as Error).message }
  return { servers: rowsOf(live, readConfig().guildIds), error }
}

// The rooms of every chosen server. Each server is asked on its own: one that cannot be read is named in
// `failed` and never empties the list of another (ADR-019 case 5).
export type ChosenRooms = { rooms: RoomInfo[]; failed: Record<string, string> }
export async function chosenRooms(fresh = false, list: (guild: string, fresh: boolean) => Promise<RoomInfo[]> = serverRooms): Promise<ChosenRooms> {
  const ids = readConfig().guildIds
  const got = await Promise.allSettled(ids.map(id => list(id, fresh)))
  const out: ChosenRooms = { rooms: [], failed: {} }
  got.forEach((g, i) => {
    if (g.status === 'fulfilled') out.rooms.push(...g.value)
    else out.failed[ids[i]] = (g.reason as Error)?.message ?? 'อ่านไม่ได้'
  })
  return out
}

// What can be said about a room on a list that Discord's lists do not show (ADR-019 cases 3, 5, 6):
//   unselected  its server is not one of the chosen ones (or it names none): closed until the server is chosen
//   left        the bot is no longer in its server
//   unknown     its server could not be read just now: nothing is known, so nothing is called deleted
//   gone        its server was read and the room is not there: deleted
export type RoomState = 'ok' | 'gone' | 'unknown' | 'unselected' | 'left'
export function roomState(found: boolean, guild: string | undefined, servers: ServerRow[], failed: Record<string, string>): RoomState {
  if (found) return 'ok'
  const s = guild ? servers.find(x => x.id === guild) : undefined
  if (!guild || !s?.selected) return 'unselected'
  if (s.present === false) return 'left'
  if (s.present === null || Object.hasOwn(failed, guild)) return 'unknown'
  return 'gone'
}

// The server of a room being added: looked up in the chosen servers' own lists, never taken from the page.
export async function serverOfRoom(id: string, known: Record<string, RoomAccess> = readConfig().roomAccess): Promise<string> {
  if (known[id]?.guild) return known[id].guild!
  const { rooms, failed } = await chosenRooms()
  const hit = rooms.find(r => r.id === id)
  if (hit) return hit.guild
  if (Object.keys(failed).length) throw new HttpError(502, 'อ่านรายชื่อห้องจาก Discord ไม่ได้ตอนนี้ จึงยังเพิ่มห้องไม่ได้ ลองใหม่อีกครั้ง')
  throw new HttpError(400, 'ห้องนี้ไม่อยู่ในเซิร์ฟเวอร์ที่เลือกไว้')
}

export type ServersSaved = { added: string[]; removed: string[] }
export type ServersConfirm = { confirm: { path: string; title: string; text: string }[] }
// Only a server Discord says the bot is in right now can be added. Adding one makes its rooms and commands
// count; taking one off closes its rooms at once. Both are asked first.
export async function saveServers(ids: unknown, confirmed: boolean, live: (fresh: boolean) => Promise<ServerInfo[]> = botServers): Promise<ServersSaved | ServersConfirm> {
  if (!Array.isArray(ids) || ids.some(x => typeof x !== 'string' || !SNOWFLAKE.test(x))) throw new HttpError(400, 'รายการเซิร์ฟเวอร์ไม่ถูกต้อง')
  const next = [...new Set(ids as string[])]
  if (next.length > MAX_SERVERS) throw new HttpError(400, `เลือกได้ไม่เกิน ${MAX_SERVERS} เซิร์ฟเวอร์`)
  const cfg = readConfig()
  const added = next.filter(id => !cfg.guildIds.includes(id))
  const removed = cfg.guildIds.filter(id => !next.includes(id))
  if (!added.length && !removed.length) return { added, removed }
  let names: ServerInfo[] = []
  if (added.length) {
    try { names = await live(true) } catch (e) { throw new HttpError(502, `ถาม Discord ไม่ได้ว่าบอตอยู่เซิร์ฟเวอร์ไหน จึงยังเพิ่มไม่ได้: ${(e as Error).message}`) }
    const stray = added.filter(id => !names.some(s => s.id === id))
    if (stray.length) throw new HttpError(400, 'บอตไม่ได้อยู่ในเซิร์ฟเวอร์นี้ เชิญบอตเข้าเซิร์ฟเวอร์ก่อนแล้วลองใหม่')
  }
  if (!confirmed) {
    const name = (id: string) => names.find(s => s.id === id)?.name ?? id
    const closing = Object.values(cfg.roomAccess).filter(r => r.guild && removed.includes(r.guild)).length
    const parts = [
      ...(added.length ? [`เพิ่ม ${added.map(name).join(', ')}: ห้องของเซิร์ฟเวอร์นี้เพิ่มเข้ารายการได้ และคำสั่งของบอตใช้ที่นั่นได้`] : []),
      ...(removed.length ? [`เอาออก ${removed.length} เซิร์ฟเวอร์: ห้องของเซิร์ฟเวอร์นั้น ${closing} ห้องปิดทันที และคำสั่งของบอตใช้ที่นั่นไม่ได้`] : []),
      ...(!next.length ? ['ไม่เหลือเซิร์ฟเวอร์ที่เลือก: บอตจะไม่รับคำสั่งและไม่เปิดห้องที่ไหนเลย'] : []),
    ]
    return { confirm: [{ path: 'servers', title: 'เปลี่ยนเซิร์ฟเวอร์ที่บอตทำงาน', text: `${parts.join(' · ')} ยืนยันหรือไม่` }] }
  }
  // `guildId`: the mirror of the first server, for a release from before the list (lib/store.ts readConfig).
  writeConfig({ ...cfg, guildIds: next, guildId: next[0] })
  syncRooms()
  return { added, removed }
}

// The link that adds the bot to a server. Discord shows its own list of the servers the person may add a bot
// to (ADR-019 S4); the permission number lives in discord-bot.ps1, the one place that builds the link.
let invite: string | null = null
export async function inviteUrl(run: (command: string) => Promise<string> = runScript): Promise<string | null> {
  if (invite) return invite
  try {
    const out = (await run('invite')).trim().split(/\r?\n/).at(-1) ?? ''
    if (/^https:\/\/discord\.com\/oauth2\/authorize\?[\w=&%.+-]+$/.test(out)) invite = out
  } catch { /* no application id yet: the page shows no link */ }
  return invite
}
