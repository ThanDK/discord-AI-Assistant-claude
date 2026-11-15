// Whether the bot can read a room (settings-app/lib/discord-perms.ts, ADR-018 D7), case by case as Discord's
// documentation orders them.
import { describe, expect, test } from 'bun:test'
import { READ_MESSAGE_HISTORY, VIEW_CHANNEL, canRead, permissionsIn, type Overwrite, type Role } from '../../settings-app/lib/discord-perms'

const GUILD = '900000000000000001'
const BOT = '800000000000000001'
const ROLE = '700000000000000001'
const READ = String(VIEW_CHANNEL | READ_MESSAGE_HISTORY)
const VIEW = String(VIEW_CHANNEL)
const ow = (id: string, type: number, allow = '0', deny = '0'): Overwrite => ({ id, type, allow, deny })
const read = (roles: Role[], memberRoles: string[], overwrites: Overwrite[], owner: string | null = null) =>
  canRead(permissionsIn(GUILD, owner, roles, { userId: BOT, roles: memberRoles }, overwrites))

describe('can the bot read a room', () => {
  test('a room open to everyone, and one where @everyone may see it but not read its past', () => {
    expect(read([{ id: GUILD, permissions: READ }], [], [])).toBe(true)
    expect(read([{ id: GUILD, permissions: VIEW }], [], [])).toBe(false)
  })
  test('a private room: hidden from @everyone, opened to the bot\'s role', () => {
    const roles = [{ id: GUILD, permissions: READ }, { id: ROLE, permissions: '0' }]
    expect(read(roles, [ROLE], [ow(GUILD, 0, '0', VIEW), ow(ROLE, 0, READ)])).toBe(true)
    expect(read(roles, [], [ow(GUILD, 0, '0', VIEW), ow(ROLE, 0, READ)])).toBe(false)
  })
  test('a role\'s allow beats another role\'s deny, and the member\'s own overwrite beats both', () => {
    const other = '700000000000000002'
    const roles = [{ id: GUILD, permissions: READ }, { id: ROLE, permissions: '0' }, { id: other, permissions: '0' }]
    expect(read(roles, [ROLE, other], [ow(ROLE, 0, '0', VIEW), ow(other, 0, VIEW)])).toBe(true)
    expect(read(roles, [ROLE], [ow(BOT, 1, '0', VIEW)])).toBe(false)
  })
  test('an administrator and the server\'s owner read everything', () => {
    expect(read([{ id: GUILD, permissions: '0' }, { id: ROLE, permissions: String(1n << 3n) }], [ROLE], [ow(GUILD, 0, '0', READ)])).toBe(true)
    expect(read([{ id: GUILD, permissions: '0' }], [], [ow(GUILD, 0, '0', READ)], BOT)).toBe(true)
  })
  test('what Discord sends that is not a number reads as no permission', () => {
    expect(read([{ id: GUILD, permissions: 'lots' }], [], [])).toBe(false)
  })
})
