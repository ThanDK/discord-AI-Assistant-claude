// Whether the bot can read a room's messages, worked out the way Discord's documentation computes a member's
// permissions in a channel (developers, topics/permissions, "Permission Overwrites"): the @everyone role, then
// the member's roles, an administrator has everything, then the channel's overwrites in their order: @everyone,
// the member's roles together, the member. Reading a room's past needs both View Channel and Read Message History.
// ADR-018 D7: the room list shows every room and marks the ones the bot cannot read; it filters nothing by name.
// Pure: tests/settings/discord-perms.test.ts holds it.

export const VIEW_CHANNEL = 1n << 10n
export const READ_MESSAGE_HISTORY = 1n << 16n
const ADMINISTRATOR = 1n << 3n

export type Role = { id: string; permissions: string }
export type Overwrite = { id: string; type: number; allow: string; deny: string }
export type Member = { userId: string; roles: string[] }

const bits = (v: unknown): bigint => {
  try { return typeof v === 'string' && /^\d{1,30}$/.test(v) ? BigInt(v) : 0n } catch { return 0n }
}

// The permissions `member` has in a channel with `overwrites`, in a guild whose @everyone role has the guild's id.
export function permissionsIn(guildId: string, ownerId: string | null, roles: Role[], member: Member, overwrites: Overwrite[]): bigint {
  if (ownerId && member.userId === ownerId) return ~0n
  const roleOf = new Map(roles.map(r => [r.id, bits(r.permissions)]))
  let p = roleOf.get(guildId) ?? 0n
  for (const id of member.roles) p |= roleOf.get(id) ?? 0n
  if (p & ADMINISTRATOR) return ~0n
  const everyone = overwrites.find(o => o.id === guildId)
  if (everyone) p = (p & ~bits(everyone.deny)) | bits(everyone.allow)
  let allow = 0n
  let deny = 0n
  for (const o of overwrites) if (o.type === 0 && o.id !== guildId && member.roles.includes(o.id)) { allow |= bits(o.allow); deny |= bits(o.deny) }
  p = (p & ~deny) | allow
  const own = overwrites.find(o => o.type === 1 && o.id === member.userId)
  if (own) p = (p & ~bits(own.deny)) | bits(own.allow)
  return p
}

export const canRead = (p: bigint): boolean => (p & VIEW_CHANNEL) === VIEW_CHANNEL && (p & READ_MESSAGE_HISTORY) === READ_MESSAGE_HISTORY
