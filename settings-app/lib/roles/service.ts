// The role service (docs/ADR-005-roles-and-angular-web.md): creating roles and giving them to people,
// with every rule that keeps that safe in one place. Routes only call this, and it knows nothing about
// the web framework, so a later change of framework stops at lib/roles/routes.ts.
import { GROUP_IDS, GUARD_GROUPS } from '../../hooks/guard-rules'
import type { RolesView } from '../contract/roles'
import { applyChanges, settings } from '../settings/service'
import { BUILTIN_ROLES, OWNER_ROLES, ROLE_COMMANDS, ROLE_ID, Role, isBuilt, roundToolsLimited, type RoleDef } from '../settings/schema/roles'
import { readBotSettings, readConfig, readRoles, refreshGuardPolicies, roleDefs, snowflake, writeBotSettings, writeRoles } from '../store'
import { HttpError } from '../infra/http-error'
import { addedRisk } from './compile'
import { foldersRoleMayNotList, foldersView } from './folders'
import type { Risk } from '../settings/meta'

// local: the request came from this PC. confirm: what the owner has already confirmed (428).
export type RoleOptions = { local: boolean; confirm?: readonly string[]; actor?: string }

export function rolesView(): RolesView {
  return {
    roles: roleDefs(),
    builtin: Object.keys(BUILTIN_ROLES),
    people: Object.fromEntries(Object.entries(readRoles().users).map(([id, u]) => [id, u.role])),
    owners: readConfig().owners,
    ownerRoles: [...OWNER_ROLES],
    groups: GROUP_IDS.map(id => ({ id, risk: GUARD_GROUPS[id].risk, rules: [...GUARD_GROUPS[id].rules] })),
    commands: [...ROLE_COMMANDS],
    folders: foldersView(),
    // Whether a round needs the agents group too: the Roles editor says what a role lacks for /progress-record.
    recordToolsLimited: roundToolsLimited(settings().director.progress),
  }
}

// Same rule as a critical setting: only from this PC, because from the internet a stolen login could
// otherwise run programs here. High risk asks first, through the same 428 the settings use. The permissions
// page's rules go through it too (lib/requests.ts, ADR-020 C9).
export function gate(risk: Risk, path: string, title: string, text: string, o: RoleOptions): void {
  if (risk === 'critical' && !o.local) throw new HttpError(403, `${title}: แก้ได้เฉพาะบนคอมที่รันบอต`)
  if ((risk === 'high' || risk === 'critical') && !o.confirm?.includes(path)) {
    throw new HttpError(428, 'ค่าบางอย่างต้องยืนยันก่อนบันทึก', { confirm: [{ path, title, text }] })
  }
}

// A person moves from one role to another (or gets a first one): what that adds for them passes the
// gate, on whichever page it is done. The people page and a pairing approval hand out roles too, and
// until 2026-11-11 only the Roles page asked. A role that is gone unlocks nothing.
export function gateRoleGain(userId: string, from: string | undefined, to: string, o: RoleOptions): void {
  const defs = roleDefs()
  if (!Object.hasOwn(defs, to)) return
  const was = from !== undefined && Object.hasOwn(defs, from) ? defs[from] : null
  const strength = addedRisk(was, defs[to])
  gate(strength, `roles.people.${userId}`, `ให้ role ${defs[to].label}`, strength === 'critical'
    ? 'คนนี้จะสั่งให้ AI รันอะไรก็ได้บนเครื่องนี้ได้ ยืนยันหรือไม่'
    : 'คนนี้จะได้สิทธิ์เพิ่มทันที ยืนยันหรือไม่', o)
}

// The order of the keys is no difference. The page sends a role back in the order the schema gives,
// and the built-in roles are written in another, so every save of Admin, Owner, Dev or Viewer was
// refused as changed by someone else (seen on screen, 2026-11-10).
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon((v as Record<string, unknown>)[k])])) : v
const sameJson = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))
export function checkFrom(current: unknown, from: unknown, what: string): void {
  if (from !== undefined && !sameJson(current ?? null, from ?? null)) throw new HttpError(409, `มีคนแก้${what}ไปก่อนแล้ว โหลดค่าล่าสุดแล้วลองใหม่`, { current: current ?? null })
}

// Policy and Claude Code's settings follow the roles. On failure the role is saved but not in force,
// so the error must reach the owner: the rights just taken away may still hold (ADR-005 case 15).
export function refreshAfterRoles(): void {
  refreshGuardPolicies()
  writeBotSettings(readBotSettings())
}

function writeDefs(next: Record<string, RoleDef>, o: RoleOptions): void {
  // The gate ran above, on what this change adds. The schema still checks the whole document.
  applyChanges([{ path: 'roles.defs', to: next }], { checkFrom: false, gate: false, local: true, actor: o.actor })
  refreshAfterRoles()
}

export function saveRole(id: string, body: unknown, from: unknown, o: RoleOptions) {
  if (!ROLE_ID.test(id)) throw new HttpError(400, 'ชื่อ role ใช้ได้เฉพาะ a-z, 0-9 และ - ขึ้นต้นด้วยตัวอักษร ไม่เกิน 32 ตัว')
  const parsed = Role.safeParse(body)
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message, { issues: parsed.error.issues })
  const refused = foldersRoleMayNotList([...parsed.data.read, ...parsed.data.write])
  if (refused.length) throw new HttpError(400, `โฟลเดอร์นี้ครอบหรืออยู่ในไฟล์ระบบ ใส่ใน role ไม่ได้: ${refused.join(', ')}`)
  const defs = roleDefs()
  const before = Object.hasOwn(defs, id) ? defs[id] : null
  checkFrom(before, from, ` role ${id} `)
  // A command the bot does not have yet gives nothing (ADR-020 C10). One a role already holds stays, so saving a
  // built-in role is not refused for what it shipped with.
  const planned = parsed.data.commands.filter(c => !isBuilt(c) && !before?.commands.includes(c))
  if (planned.length) throw new HttpError(400, `บอตยังไม่มีคำสั่ง ${planned.join(', ')} ใส่ใน role ไม่ได้`)
  const strength = addedRisk(before, parsed.data)
  gate(strength, `roles.defs.${id}`, `Role ${parsed.data.label}`, strength === 'critical'
    ? 'สิทธิ์นี้แรงเท่า Admin: AI รันอะไรก็ได้บนเครื่องนี้เมื่อคนที่มี role นี้สั่ง ยืนยันหรือไม่'
    : 'เพิ่มสิทธิ์ให้ role นี้ มีผลทันทีกับทุกคนที่มี role นี้ ยืนยันหรือไม่', o)
  writeDefs({ ...defs, [id]: parsed.data }, o)
  return rolesView()
}

export function deleteRole(id: string, o: RoleOptions) {
  const defs = roleDefs()
  if (!Object.hasOwn(defs, id)) throw new HttpError(404, 'ไม่พบ role นี้')
  if (Object.hasOwn(BUILTIN_ROLES, id)) throw new HttpError(400, `ลบ role ${id} ไม่ได้`)
  const holders = Object.entries(readRoles().users).filter(([, u]) => u.role === id).map(([uid]) => uid)
  if (holders.length) throw new HttpError(409, `ยังมีคนใช้ role นี้ ${holders.length} คน ย้ายคนเหล่านี้ไป role อื่นก่อน`, { holders })
  delete defs[id]
  writeDefs(defs, o)
  return rolesView()
}

export function assignRole(userId: string, roleId: unknown, from: unknown, o: RoleOptions) {
  snowflake(userId, 'User ID')
  const defs = roleDefs()
  if (typeof roleId !== 'string' || !Object.hasOwn(defs, roleId)) throw new HttpError(400, 'ไม่พบ role นี้')
  const owner = readConfig().owners.includes(userId)
  if (owner && !OWNER_ROLES.includes(roleId)) throw new HttpError(400, 'owner ใช้ได้เฉพาะ role Owner หรือ Admin เอาออกจาก owner ก่อนที่หน้าผู้ใช้')
  if (!owner && roleId === 'owner') throw new HttpError(400, 'ตั้ง owner ที่หน้าผู้ใช้')
  const r = readRoles()
  const entry = Object.hasOwn(r.users, userId) ? r.users[userId] : null
  checkFrom(entry?.role, from, 'role ของคนนี้')
  if (entry?.role === roleId) return rolesView()
  gateRoleGain(userId, entry?.role, roleId, o)
  // The bot reads a person's own list before the role's: moved to another role, the person gets that role's
  // commands, not a list kept from before (ADR-020 C2). Topics stay.
  r.users[userId] = { role: roleId, commands: null, topics: entry?.topics ?? [] }
  writeRoles(r) // writes the guard's policy too
  writeBotSettings(readBotSettings())
  return rolesView()
}
