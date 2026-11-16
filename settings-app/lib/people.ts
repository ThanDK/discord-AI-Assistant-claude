// Who may use the bot and where: a person saved or removed, a pairing request approved or refused, a room
// kept or taken off the list. Each change touches bot.config.json, the plugin's access.json and roles.json
// together, and ends the sessions of someone who lost owner rights. Moved out of server.ts unchanged
// (docs/ADR-011), so these rules run in a unit test without a running app.
import { COMMANDS, readAccess, readConfig, readRoles, snowflake, snowflakes, syncOwners, writeAccess, writeConfig, writeRoles } from './store'
import { HttpError } from './infra/http-error'
import * as auth from './auth'
import { removeFromRooms, removeRoom, saveRoomAccess } from './rooms'
import { serverOfRoom } from './servers'
import { noteDenied } from './pairing'
import { oneOf } from './requests'
import { gateRoleGain, type RoleOptions } from './roles/service'
import { OWNER_ROLES } from './settings/schema/roles'

export const ROLES = ['owner', 'dev', 'viewer']
// A caller that does not say where the request came from is taken as the internet, with nothing confirmed.
const FROM_WEB: RoleOptions = { local: false }

export function saveUser(id: string, body: any, from: RoleOptions = FROM_WEB): void {
  snowflake(id, 'User ID')
  const role = oneOf(body.role, ROLES, 'บทบาท')
  const cfg = readConfig()
  const wasOwner = cfg.owners.includes(id)
  if (role === 'owner' && !wasOwner) cfg.owners.push(id)
  if (role !== 'owner' && wasOwner) {
    if (cfg.owners.length === 1) throw new HttpError(400, 'ต้องมี owner อย่างน้อย 1 คน เพิ่ม owner คนอื่นก่อน')
    cfg.owners = cfg.owners.filter(o => o !== id)
  }
  // A role set on the Roles page stays: this page only knows owner, dev and viewer. Losing owner rights
  // takes it away.
  const r = readRoles()
  const held = r.users[id]?.role
  const keep = held !== undefined && !ROLES.includes(held) && !(wasOwner && role !== 'owner')
  // An owner holds Owner or Admin only, so someone made an owner ends on Owner here. Kept on an older
  // role, they were moved to Owner by syncOwners at the next start, past the gate (review, 2026-11-11).
  const next = role === 'owner' ? (held !== undefined && OWNER_ROLES.includes(held) ? held : 'owner') : keep ? held : role
  // The role this ends on may unlock the guard (docs/ADR-005), so what the person gains passes the gate
  // of the Roles page, before anything is written.
  gateRoleGain(id, held, next, from)
  writeConfig(cfg)

  const a = readAccess()
  // Owners always stay on the DM allowlist: permission prompts are relayed only there.
  const dm = role === 'owner' ? true : body.dm === true // explicit only: the DM allowlist also gets the Allow buttons (audit R-4)
  if (dm && !a.allowFrom.includes(id)) a.allowFrom.push(id)
  if (!dm) a.allowFrom = a.allowFrom.filter(x => x !== id)
  writeAccess(a)

  const commands = role === 'owner' || body.commands == null ? null
    : (Array.isArray(body.commands) ? body.commands : []).filter((c: string) => COMMANDS.includes(c))
  const topics = (Array.isArray(body.topics) ? body.topics : []).map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 20)
  // The bot reads a person's own list before the role's: someone moved to another role gets that role's
  // commands, not a list kept from before (ADR-020 C2). On the same role the list stays until none is sent.
  const moved = held !== undefined && next !== held
  r.users[id] = { role: next, commands: moved ? null : commands, topics }
  writeRoles(r)
  if (wasOwner && role !== 'owner') auth.revokeUser(id)
}

export function deleteUser(id: string): string[] {
  snowflake(id, 'User ID')
  const cfg = readConfig()
  if (cfg.owners.includes(id)) {
    if (cfg.owners.length === 1) throw new HttpError(400, 'ลบ owner คนสุดท้ายไม่ได้ เพิ่ม owner คนอื่นก่อน')
    cfg.owners = cfg.owners.filter(o => o !== id)
    delete cfg.notifyFor[id]
    writeConfig(cfg)
  }
  const a = readAccess()
  a.allowFrom = a.allowFrom.filter(x => x !== id)
  writeAccess(a)
  const closed = removeFromRooms(id)
  const r = readRoles()
  delete r.users[id]
  writeRoles(r)
  auth.revokeUser(id)
  return closed
}

// Mirrors the plugin's /discord:access pair: allowlist the sender, drop the code, and leave
// approved/<senderId> (contents = DM channel) so the channel server sends "you're in".
export function approvePairing(code: string, role: 'viewer' | 'dev', from: RoleOptions = FROM_WEB): { senderId: string; chatId: string; owner: boolean; role: string } {
  const a = readAccess()
  // Own keys only: "__proto__" or "constructor" from the URL would otherwise read the prototype
  // and push `undefined` into the DM allowlist.
  const p = Object.hasOwn(a.pending, code) ? a.pending[code] : undefined
  if (!p || p.expiresAt < Date.now()) throw new HttpError(404, 'ไม่พบรหัสนี้ หรือรหัสหมดอายุแล้ว')
  const cfg = readConfig()
  const owner = cfg.owners.length === 0
  const r = readRoles()
  // The role the person ends on passes the gate of the Roles page before the code is used up. The
  // first owner ends on Owner (or stays Admin), whatever role they had; anyone else keeps a role they
  // already have.
  const held = r.users[p.senderId]?.role
  const next = owner ? (held !== undefined && OWNER_ROLES.includes(held) ? held : 'owner') : held ?? role
  gateRoleGain(p.senderId, held, next, from)
  if (!a.allowFrom.includes(p.senderId)) a.allowFrom.push(p.senderId)
  delete a.pending[code]
  writeAccess(a)
  // No file in the plugin's approved/ folder: that makes the plugin say "Paired! Say hi to Claude." in
  // English. The person hears it from the app instead (lib/pairing.ts tellApproved, in the route).
  if (owner) { cfg.owners.push(p.senderId); writeConfig(cfg) }
  if (!r.users[p.senderId]) { r.users[p.senderId] = { role: owner ? 'owner' : role, commands: null, topics: [] }; writeRoles(r) }
  // A first owner who already had a role is put on the one the gate was asked about, here: syncOwners
  // never adds rights, so it would leave them where they were.
  if (r.users[p.senderId].role !== next) { r.users[p.senderId] = { role: next, commands: null, topics: r.users[p.senderId].topics ?? [] }; writeRoles(r) }
  syncOwners()
  return { senderId: p.senderId, chatId: p.chatId, owner, role: owner ? 'owner' : r.users[p.senderId].role }
}

export function denyPairing(code: string): void {
  const a = readAccess()
  if (!Object.hasOwn(a.pending, code)) throw new HttpError(404, 'ไม่พบรหัสนี้')
  const who = a.pending[code]?.senderId
  delete a.pending[code]
  writeAccess(a)
  // Refused: that person is not taken as a new request again for a day (lib/pairing.ts).
  if (typeof who === 'string') noteDenied(who)
}

// The page keeps who may use a room. It never opens one: that is /on in the room, where people see it.
// A room added now takes its server from Discord's own lists of the chosen servers (lib/servers.ts): a room of
// any other server cannot be added.
export async function saveChannel(id: string, body: any, serverOf: (id: string) => Promise<string> = serverOfRoom): Promise<void> {
  snowflake(id, 'Channel ID')
  const everyone = body.everyone === true
  const allowFrom = everyone ? [] : snowflakes(body.allowFrom ?? [])
  if (!everyone && !allowFrom.length) throw new HttpError(400, 'เลือกคนที่ใช้ห้องนี้ได้อย่างน้อย 1 คน หรือเลือก "ทุกคนในห้อง"')
  saveRoomAccess(id, allowFrom, await serverOf(id))
}

export function deleteChannel(id: string): void {
  removeRoom(snowflake(id, 'Channel ID'))
}
