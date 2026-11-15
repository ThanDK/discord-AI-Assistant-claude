// Who may use the bot and where (lib/people.ts): a person saved or removed, a pairing request approved or
// refused, a room kept or taken off the list. Each rule is checked on what is read back from the three
// files it touches. Until 2026-11-11 these lived in server.ts and ran only inside a whole app (docs/ADR-011).
import { seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import * as auth from '../../settings-app/lib/auth'
import { approvePairing, deleteChannel, deleteUser, denyPairing, saveChannel, saveUser } from '../../settings-app/lib/people'
import { COMMANDS, readAccess, readConfig, readRoles } from '../../settings-app/lib/store'
import { saveRole } from '../../settings-app/lib/roles/service'
import { BUILTIN_ROLES, type RoleDef } from '../../settings-app/lib/settings/schema/roles'

const OWNER = '100000000000000001'
const SECOND = '100000000000000002'
const DEV = '100000000000000003'
const NEW = '100000000000000009'
const ROOM = '300000000000000001'
const ROOM2 = '300000000000000002'
const HOUR = 3_600_000

type Pending = Record<string, { senderId: string; chatId: string; createdAt: number; expiresAt: number; replies: number }>
function start(o: { owners?: string[]; pending?: Pending; rooms?: Record<string, { allowFrom: string[] }>; roles?: Record<string, unknown>; notifyFor?: unknown } = {}) {
  const owners = o.owners ?? [OWNER]
  seed({
    config: { $schemaVersion: 6, owners, roomAccess: o.rooms ?? {}, ...(o.notifyFor ? { notifyFor: o.notifyFor } : {}) },
    access: { dmPolicy: 'pairing', allowFrom: [...owners], groups: {}, pending: o.pending ?? {} },
    roles: { users: { ...Object.fromEntries(owners.map(id => [id, { role: 'owner', commands: null, topics: [] }])), ...(o.roles ?? {}) } },
  })
}
const status = (fn: () => unknown) => { try { fn() } catch (e) { return (e as { status?: number }).status } return 200 }
const signedIn = (id: string) => auth.listSessions().some(s => s.userId === id)
const ask = (code: string, senderId = NEW, expiresAt = Date.now() + HOUR): Pending => ({ [code]: { senderId, chatId: '200000000000000050', createdAt: Date.now() - 60_000, expiresAt, replies: 1 } })

beforeEach(() => start())

describe('a person saved', () => {
  test('a dev gets a role and nothing more: the DM list, and the approval buttons that come with it, only when asked in so many words', () => {
    saveUser(NEW, { role: 'dev' })
    expect(readRoles().users[NEW]).toEqual({ role: 'dev', commands: null, topics: [] })
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(readConfig().owners).toEqual([OWNER])
    saveUser(NEW, { role: 'dev', dm: 'yes' })
    expect(readAccess().allowFrom).toEqual([OWNER])
    saveUser(NEW, { role: 'dev', dm: true })
    expect(readAccess().allowFrom).toEqual([OWNER, NEW])
    // Saved again without it: off the DM list.
    saveUser(NEW, { role: 'viewer' })
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(readRoles().users[NEW].role).toBe('viewer')
  })

  test('an owner is always on the DM list, where approval prompts go, and has every command', () => {
    saveUser(NEW, { role: 'owner', dm: false, commands: ['progress'] })
    expect(readConfig().owners).toEqual([OWNER, NEW])
    expect(readAccess().allowFrom).toContain(NEW)
    expect(readRoles().users[NEW]).toEqual({ role: 'owner', commands: null, topics: [] })
    // Saved twice: listed once.
    saveUser(NEW, { role: 'owner' })
    expect(readConfig().owners).toEqual([OWNER, NEW])
    expect(readAccess().allowFrom.filter(id => id === NEW).length).toBe(1)
  })

  test('the last owner cannot be made anything else, and nothing is written', () => {
    expect(status(() => saveUser(OWNER, { role: 'dev' }))).toBe(400)
    expect(readConfig().owners).toEqual([OWNER])
    expect(readRoles().users[OWNER].role).toBe('owner')
    expect(readAccess().allowFrom).toEqual([OWNER])
  })

  test('one of two owners steps down: off the owner list, signed out of the app at once, the other untouched', () => {
    start({ owners: [OWNER, SECOND] })
    auth.createSession(SECOND, 'discord-oauth', '203.0.113.5', 'a browser')
    auth.createSession(OWNER, 'discord-oauth', '203.0.113.6', 'a browser')
    saveUser(SECOND, { role: 'viewer' })
    expect(readConfig().owners).toEqual([OWNER])
    expect(readRoles().users[SECOND].role).toBe('viewer')
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(signedIn(SECOND)).toBe(false)
    expect(signedIn(OWNER)).toBe(true)
  })

  test('saving someone who stays what they are signs nobody out', () => {
    start({ owners: [OWNER, SECOND] })
    auth.createSession(SECOND, 'discord-oauth', '203.0.113.5', 'a browser')
    saveUser(SECOND, { role: 'owner' })
    expect(signedIn(SECOND)).toBe(true)
  })

  test('commands: only the ones the bot knows are kept; none named means all; topics are trimmed, at most 20', () => {
    const [one, two] = COMMANDS
    expect(COMMANDS.length).toBeGreaterThanOrEqual(2)
    saveUser(NEW, { role: 'dev', commands: [one, 'rm -rf', two, 7], topics: ['  api ', '', '   ', 'ui'] })
    expect(readRoles().users[NEW]).toEqual({ role: 'dev', commands: [one, two], topics: ['api', 'ui'] })
    saveUser(NEW, { role: 'dev', commands: one })
    expect(readRoles().users[NEW].commands).toEqual([])
    saveUser(NEW, { role: 'dev', commands: null, topics: Array.from({ length: 30 }, (_, i) => `t${i}`) })
    expect(readRoles().users[NEW].commands).toBeNull()
    expect(readRoles().users[NEW].topics.length).toBe(20)
    saveUser(NEW, { role: 'dev', topics: 'api' })
    expect(readRoles().users[NEW].topics).toEqual([])
  })

  // ADR-020 C2: the bot reads a person's own list before the role's. Moved to another role here, the person gets
  // that role's commands; saved on the same role, the list stays until "ใช้ตาม role" sends none.
  test('a person moved to another role loses a list of their own; on the same role it stays until none is sent', () => {
    start({ roles: { [DEV]: { role: 'viewer', commands: ['chat'], topics: ['api'] } } })
    saveUser(DEV, { role: 'dev', commands: ['chat'], topics: ['api'] })
    expect(readRoles().users[DEV]).toEqual({ role: 'dev', commands: null, topics: ['api'] })
    start({ roles: { [DEV]: { role: 'dev', commands: ['chat'], topics: [] } } })
    saveUser(DEV, { role: 'dev', commands: ['chat'], dm: true })
    expect(readRoles().users[DEV].commands).toEqual(['chat'])
    saveUser(DEV, { role: 'dev', commands: null, dm: true })
    expect(readRoles().users[DEV]).toEqual({ role: 'dev', commands: null, topics: [] })
    // A role from the Roles page that this page keeps is no move either.
    start({ roles: { [DEV]: { role: 'reviewer', commands: [], topics: [] } } })
    saveUser(DEV, { role: 'dev', commands: [] })
    expect(readRoles().users[DEV]).toEqual({ role: 'reviewer', commands: [], topics: [] })
  })

  test('a role given on the Roles page stays when this page saves the person, unless they lose owner rights', () => {
    start({ roles: { [DEV]: { role: 'reviewer', commands: null, topics: [] } } })
    saveUser(DEV, { role: 'dev', topics: ['api'] })
    expect(readRoles().users[DEV]).toEqual({ role: 'reviewer', commands: null, topics: ['api'] })
    // An owner who held such a role and steps down gets the role this page names.
    start({ owners: [OWNER, SECOND], roles: { [SECOND]: { role: 'reviewer', commands: null, topics: [] } } })
    saveUser(SECOND, { role: 'viewer' })
    expect(readRoles().users[SECOND].role).toBe('viewer')
  })

  test('refused before anything is written: an id that is not a Discord id, a role this page does not know', () => {
    for (const bad of ['', 'abc', '123', '1000000000000000091234']) expect(status(() => saveUser(bad, { role: 'dev' }))).toBe(400)
    for (const role of ['admin', 'reviewer', '', undefined, null, ['dev']]) expect(status(() => saveUser(NEW, { role }))).toBe(400)
    expect(readRoles().users[NEW]).toBeUndefined()
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(readConfig().owners).toEqual([OWNER])
  })
})

// A role can unlock the guard (docs/ADR-005). Giving such a role to a person is the same act on this
// page as on the Roles page, so it passes the same gate: as strong as Admin only from this PC, and
// anything that adds rights asks first.
describe('a role that unlocks the guard, given on this page', () => {
  const PC = { local: true }
  const WEB = { local: false }
  const yes = (id: string, o: { local: boolean } = PC) => ({ ...o, confirm: [`roles.people.${id}`] })
  const unlock = (id: string, over: Partial<RoleDef>) => saveRole(id, { ...BUILTIN_ROLES[id], ...over }, undefined, { local: true, confirm: [`roles.defs.${id}`] })
  const untouched = () => {
    expect(readRoles().users[NEW]).toBeUndefined()
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(readConfig().owners).toEqual([OWNER])
  }

  test('as strong as Admin: never from the internet, whatever was confirmed, and nothing is written', () => {
    unlock('dev', { groups: ['shell.any'] })
    expect(status(() => saveUser(NEW, { role: 'dev', dm: true }, yes(NEW, WEB)))).toBe(403)
    // Called with nothing said about where the request came from: taken as the internet.
    expect(status(() => saveUser(NEW, { role: 'dev', dm: true }))).toBe(403)
    untouched()
  })

  test('as strong as Admin, on this PC: it asks first, then saves', () => {
    unlock('dev', { groups: ['shell.any'] })
    expect(status(() => saveUser(NEW, { role: 'dev' }, PC))).toBe(428)
    untouched()
    saveUser(NEW, { role: 'dev' }, yes(NEW))
    expect(readRoles().users[NEW].role).toBe('dev')
  })

  test('a smaller gain asks first, from anywhere, and a yes for someone else does not count', () => {
    unlock('viewer', { groups: ['web.private'] })
    expect(status(() => saveUser(NEW, { role: 'viewer' }, WEB))).toBe(428)
    expect(status(() => saveUser(NEW, { role: 'viewer' }, yes(DEV, WEB)))).toBe(428)
    untouched()
    saveUser(NEW, { role: 'viewer' }, yes(NEW, WEB))
    expect(readRoles().users[NEW].role).toBe('viewer')
  })

  test('nothing gained, nothing asked: saved again as what they are, or moved to a role that unlocks less', () => {
    unlock('dev', { groups: ['shell.any'] })
    saveUser(NEW, { role: 'dev' }, yes(NEW))
    saveUser(NEW, { role: 'dev', topics: ['api'] }, WEB)
    expect(readRoles().users[NEW]).toEqual({ role: 'dev', commands: null, topics: ['api'] })
    saveUser(NEW, { role: 'viewer' }, WEB)
    expect(readRoles().users[NEW].role).toBe('viewer')
    // And back up again is a gain.
    expect(status(() => saveUser(NEW, { role: 'dev' }, yes(NEW, WEB)))).toBe(403)
    expect(readRoles().users[NEW].role).toBe('viewer')
  })

  const reviewer: RoleDef = { label: 'Reviewer', commands: ['chat'], groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask' }

  test('a role kept from the Roles page is no gain, whatever this page names', () => {
    start({ roles: { [DEV]: { role: 'reviewer', commands: null, topics: [] } } })
    saveRole('reviewer', reviewer, undefined, PC)
    unlock('dev', { groups: ['shell.any'] })
    saveUser(DEV, { role: 'dev' }, WEB)
    expect(readRoles().users[DEV].role).toBe('reviewer')
  })

  // An owner holds Owner or Admin only. Found in review, 2026-11-11: this page kept the old role of
  // someone it made an owner, asked the gate about that old role, and the repair at the next start
  // (syncOwners) moved them to Owner with nobody asked.
  test('made an owner while holding a role from the Roles page: they end on Owner now, through the gate', () => {
    start({ roles: { [DEV]: { role: 'reviewer', commands: null, topics: [] } } })
    saveRole('reviewer', reviewer, undefined, PC)
    unlock('owner', { groups: ['shell.any'] })
    expect(status(() => saveUser(DEV, { role: 'owner' }, yes(DEV, WEB)))).toBe(403)
    expect(status(() => saveUser(DEV, { role: 'owner' }, PC))).toBe(428)
    expect(readConfig().owners).toEqual([OWNER])
    expect(readRoles().users[DEV].role).toBe('reviewer')
    saveUser(DEV, { role: 'owner' }, yes(DEV))
    expect(readConfig().owners).toEqual([OWNER, DEV])
    expect(readRoles().users[DEV].role).toBe('owner')
  })

  test('an owner who is Admin stays Admin when this page saves them as owner', () => {
    start({ owners: [OWNER, SECOND], roles: { [SECOND]: { role: 'admin', commands: null, topics: [] } } })
    unlock('owner', { groups: ['web.private'] })
    saveUser(SECOND, { role: 'owner' }, WEB)
    expect(readRoles().users[SECOND].role).toBe('admin')
  })

  test('the first owner already had a role: the gate is asked about Owner, which is what they end on', () => {
    start({ owners: [], pending: ask('first1', DEV), roles: { [DEV]: { role: 'viewer', commands: null, topics: ['api'] } } })
    unlock('owner', { groups: ['shell.any'] })
    expect(status(() => approvePairing('first1', 'viewer', yes(DEV, WEB)))).toBe(403)
    expect(readConfig().owners).toEqual([])
    expect(readRoles().users[DEV].role).toBe('viewer')
    approvePairing('first1', 'viewer', yes(DEV))
    expect(readConfig().owners).toEqual([DEV])
    expect(readRoles().users[DEV]).toEqual({ role: 'owner', commands: null, topics: ['api'] })
  })

  test('a pairing request: the role it would give passes the same gate, and a refusal uses nothing up', () => {
    start({ pending: ask('abc123') })
    unlock('dev', { groups: ['shell.any'] })
    expect(status(() => approvePairing('abc123', 'dev', yes(NEW, WEB)))).toBe(403)
    expect(status(() => approvePairing('abc123', 'dev'))).toBe(403)
    expect(status(() => approvePairing('abc123', 'dev', PC))).toBe(428)
    expect(Object.keys(readAccess().pending)).toEqual(['abc123'])
    untouched()
    // The other role unlocks nothing, so it needs no yes.
    expect(approvePairing('abc123', 'viewer', WEB).role).toBe('viewer')
  })

  // Owner can hold rights since 2026-11-11, so becoming an owner can be a gain like any other.
  test('becoming an owner is a gain when Owner unlocks something, and a refusal leaves the owner list alone', () => {
    unlock('owner', { groups: ['shell.any'] })
    expect(status(() => saveUser(NEW, { role: 'owner' }, yes(NEW, WEB)))).toBe(403)
    expect(status(() => saveUser(NEW, { role: 'owner' }, PC))).toBe(428)
    untouched()
    saveUser(NEW, { role: 'owner' }, yes(NEW))
    expect(readConfig().owners).toEqual([OWNER, NEW])
    expect(readRoles().users[NEW].role).toBe('owner')
    // An owner saved again as owner gains nothing.
    saveUser(NEW, { role: 'owner' }, WEB)
    expect(readConfig().owners).toEqual([OWNER, NEW])
  })

  test('the first person of an app with no owner gets the Owner role through the same gate', () => {
    start({ owners: [], pending: ask('first1') })
    unlock('owner', { groups: ['shell.any'] })
    expect(status(() => approvePairing('first1', 'viewer', yes(NEW, WEB)))).toBe(403)
    expect(readConfig().owners).toEqual([])
    expect(Object.keys(readAccess().pending)).toEqual(['first1'])
    expect(approvePairing('first1', 'viewer', yes(NEW))).toMatchObject({ owner: true, role: 'owner' })
  })

  test('a pairing request from someone who already has a role gains nothing, so it is not asked about', () => {
    start({ pending: ask('abc123', DEV), roles: { [DEV]: { role: 'viewer', commands: null, topics: [] } } })
    unlock('dev', { groups: ['shell.any'] })
    expect(approvePairing('abc123', 'dev', WEB).role).toBe('viewer')
  })
})

describe('a person removed', () => {
  test('leaves every list, is signed out, and a room left with nobody comes off the list', () => {
    start({ rooms: { [ROOM]: { allowFrom: [DEV] }, [ROOM2]: { allowFrom: [DEV, OWNER] } }, roles: { [DEV]: { role: 'dev', commands: null, topics: [] } } })
    saveUser(DEV, { role: 'dev', dm: true })
    auth.createSession(DEV, 'discord-oauth', '203.0.113.5', 'a browser')
    expect(deleteUser(DEV)).toEqual([ROOM])
    expect(readRoles().users[DEV]).toBeUndefined()
    expect(readAccess().allowFrom).toEqual([OWNER])
    // Never widened: an empty list would mean everyone in the room.
    expect(readConfig().roomAccess).toEqual({ [ROOM2]: { allowFrom: [OWNER] } })
    expect(signedIn(DEV)).toBe(false)
  })

  test('an owner too, with their own notice switches; the last owner never', () => {
    start({ owners: [OWNER, SECOND], notifyFor: { [SECOND]: { online: false } } })
    expect(readConfig().notifyFor[SECOND]).toEqual({ online: false })
    deleteUser(SECOND)
    expect(readConfig().owners).toEqual([OWNER])
    expect(readConfig().notifyFor[SECOND]).toBeUndefined()
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(status(() => deleteUser(OWNER))).toBe(400)
    expect(readConfig().owners).toEqual([OWNER])
    expect(readRoles().users[OWNER].role).toBe('owner')
    expect(status(() => deleteUser('not-an-id'))).toBe(400)
  })
})

describe('a pairing request', () => {
  test('approved: the person is on the DM list with the role chosen, and the code is used up', () => {
    start({ pending: ask('abc123') })
    expect(approvePairing('abc123', 'dev')).toEqual({ senderId: NEW, chatId: '200000000000000050', owner: false, role: 'dev' })
    expect(readAccess().allowFrom).toEqual([OWNER, NEW])
    expect(readAccess().pending).toEqual({})
    expect(readRoles().users[NEW]).toEqual({ role: 'dev', commands: null, topics: [] })
    expect(readConfig().owners).toEqual([OWNER])
    expect(status(() => approvePairing('abc123', 'dev'))).toBe(404)
  })

  test('the first person of an app with no owner becomes the owner, whatever role was chosen', () => {
    start({ owners: [], pending: ask('first1') })
    expect(approvePairing('first1', 'viewer')).toMatchObject({ senderId: NEW, owner: true, role: 'owner' })
    expect(readConfig().owners).toEqual([NEW])
    expect(readRoles().users[NEW].role).toBe('owner')
  })

  test('a role the person already has is kept, not replaced by the one chosen here', () => {
    start({ pending: ask('abc123', DEV), roles: { [DEV]: { role: 'viewer', commands: ['progress'], topics: ['api'] } } })
    expect(approvePairing('abc123', 'dev').role).toBe('viewer')
    expect(readRoles().users[DEV]).toEqual({ role: 'viewer', commands: ['progress'], topics: ['api'] })
  })

  test('refused: an unknown code, one past its time, and a name every object has', () => {
    start({ pending: { ...ask('old111', NEW, Date.now() - 1) } })
    for (const code of ['nope', 'old111', '__proto__', 'constructor', 'toString', '']) {
      expect(`${code} ${status(() => approvePairing(code, 'dev'))}`).toBe(`${code} 404`)
    }
    expect(readAccess().allowFrom).toEqual([OWNER])
    expect(readRoles().users[NEW]).toBeUndefined()
  })

  test('denied: the code is gone and nobody is added', () => {
    start({ pending: { ...ask('abc123'), ...ask('other9', DEV) } })
    denyPairing('abc123')
    expect(Object.keys(readAccess().pending)).toEqual(['other9'])
    expect(readAccess().allowFrom).toEqual([OWNER])
    for (const code of ['abc123', '__proto__', 'constructor']) expect(status(() => denyPairing(code))).toBe(404)
    expect(Object.keys(readAccess().pending)).toEqual(['other9'])
  })
})

describe('a room', () => {
  // The room's server comes from Discord's own lists (lib/servers.ts, docs/ADR-019): here a stand-in names it.
  const SERVER = '300000000000000001'
  const inServer = async () => SERVER
  const refused = async (id: string, body: unknown) => saveChannel(id, body, inServer).then(() => 200, e => (e as { status?: number }).status)
  test('is kept for the people named, each once, or for everyone in it, with the server it is in', async () => {
    await saveChannel(ROOM, { allowFrom: [DEV, OWNER, DEV] }, inServer)
    expect(readConfig().roomAccess[ROOM]).toEqual({ allowFrom: [DEV, OWNER], guild: SERVER })
    // A room already listed keeps its server, whatever is said now.
    await saveChannel(ROOM, { everyone: true, allowFrom: [DEV] }, async () => '300000000000000002')
    expect(readConfig().roomAccess[ROOM]).toEqual({ allowFrom: [], guild: SERVER })
  })
  test('a room that is in no chosen server cannot be added', async () => {
    const no = async (): Promise<string> => { throw Object.assign(new Error('not there'), { status: 400 }) }
    expect(await saveChannel(ROOM, { everyone: true }, no).then(() => 200, e => e.status)).toBe(400)
    expect(readConfig().roomAccess).toEqual({})
  })

  test('nobody named is not "everyone": it is refused, as is anything that is not a list of Discord ids', async () => {
    expect(await refused(ROOM, { allowFrom: [] })).toBe(400)
    expect(await refused(ROOM, {})).toBe(400)
    expect(await refused(ROOM, { everyone: 'yes' })).toBe(400)
    expect(await refused(ROOM, { allowFrom: [DEV, 'x'] })).toBe(400)
    expect(await refused(ROOM, { allowFrom: DEV })).toBe(400)
    expect(await refused('room', { everyone: true })).toBe(400)
    expect(readConfig().roomAccess).toEqual({})
  })

  test('taken off the list, the others stay', () => {
    start({ rooms: { [ROOM]: { allowFrom: [DEV] }, [ROOM2]: { allowFrom: [] } } })
    deleteChannel(ROOM)
    expect(readConfig().roomAccess).toEqual({ [ROOM2]: { allowFrom: [] } })
    expect(status(() => deleteChannel('room'))).toBe(400)
  })
})
