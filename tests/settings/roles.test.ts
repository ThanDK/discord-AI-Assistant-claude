// The role service on a throwaway copy (docs/ADR-005-roles-and-angular-web.md): creating and changing
// roles, giving them to people, what each change needs before it passes, and what the guard's policy
// and Claude Code's settings come to afterwards.
import { ACCESS, ROLES, ROOT, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { RESTART_FILE, guardPolicyFile, readRoles, syncOwners, writeRoles } from '../../settings-app/lib/store'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { applyChanges, settings } from '../../settings-app/lib/settings/service'
import { BUILTIN_ROLES, COMMAND_BUILT, ROLE_COMMANDS, isBuilt, parseRoleDefs, recordLacks, type RoleDef } from '../../settings-app/lib/settings/schema/roles'
import { COMMANDS as SLASH_COMMANDS } from '../../settings-app/lib/slash'
import { addedRisk, compilePeople, rulesOf, settingsNeeds } from '../../settings-app/lib/roles/compile'
import { assignRole, deleteRole, rolesView, saveRole } from '../../settings-app/lib/roles/service'
import { RolesView } from '../../settings-app/lib/contract/roles'
import { GROUP_IDS, RULE_IDS } from '../../settings-app/hooks/guard-rules'

const OWNER = '100000000000000001'
const OTHER = '100000000000000002'
const baseConfig = () => ({
  $schemaVersion: 6, owners: [OWNER], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
  settingsPort: 7878, remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', roomAccess: {},
  notify: { online: true, offline: true, url: true }, workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator',
})
const baseRoles = () => ({ users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [OTHER]: { role: 'dev', commands: null, topics: ['x'] } } })
const baseAccess = () => ({ dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} })

const PC = { local: true }
const WEB = { local: false }
const yes = (path: string, o: { local: boolean } = PC) => ({ ...o, confirm: [path] })
const role = (over: Partial<RoleDef> = {}): RoleDef => ({ label: 'Tester', commands: ['chat'], groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask', ...over })
const fails = (fn: () => unknown): HttpError => { try { fn() } catch (e) { return e as HttpError } throw new Error('expected an error') }
const file = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
const policy = () => file(guardPolicyFile('coordinator'))
const botSettings = () => file(join(ROOT, 'bot', '.claude', 'settings.json'))

beforeEach(() => seed({ config: baseConfig(), access: baseAccess(), roles: baseRoles() }))

describe('the built-in roles', () => {
  test('are there with no setting saved, and Admin unlocks every group', () => {
    const defs = settings().roles.defs
    expect(Object.keys(defs).sort()).toEqual(['admin', 'dev', 'owner', 'viewer'])
    expect(defs.admin.groups).toEqual(GROUP_IDS)
    expect(rulesOf(defs.admin).sort()).toEqual([...RULE_IDS].sort())
  })
  test('nothing opens by itself: owner, dev and viewer unlock nothing', () => {
    for (const id of ['owner', 'dev', 'viewer']) expect(rulesOf(BUILTIN_ROLES[id])).toEqual([])
    expect(compilePeople(BUILTIN_ROLES, baseRoles().users)).toEqual({})
  })
  test('a broken stored value falls back to them', () => {
    expect(Object.keys(parseRoleDefs({ admin: { label: 1 } })).sort()).toEqual(['admin', 'dev', 'owner', 'viewer'])
    expect(Object.keys(parseRoleDefs('nonsense')).sort()).toEqual(['admin', 'dev', 'owner', 'viewer'])
  })
})

describe('what roles come to', () => {
  const defs = { ...BUILTIN_ROLES, tester: role({ groups: ['agents'], rules: ['web.private'], tools: ['Skill'], read: ['C:/a'], write: ['C:\\b'] }), auto: role({ approval: 'auto' }) }
  test('a person, with groups turned into rules', () => {
    const people = compilePeople(defs, { [OWNER]: { role: 'tester' } })
    expect(people[OWNER].rules.sort()).toEqual(['agents.background', 'agents.model', 'agents.option', 'agents.type', 'web.private'])
    expect(people[OWNER]).toMatchObject({ role: 'tester', tools: ['Skill'], read: ['C:/a'], write: ['C:\\b'], auto: false })
  })
  test('auto alone is a right too', () => expect(compilePeople(defs, { [OWNER]: { role: 'auto' } })[OWNER].auto).toBe(true))
  test('no entry for no rights, an unknown role, or an id that is no id', () => {
    expect(compilePeople(defs, { [OWNER]: { role: 'viewer' }, [OTHER]: { role: 'gone' }, abc: { role: 'admin' }, '100000000000000003': {} })).toEqual({})
  })
  test('a prototype key is no role', () => expect(compilePeople(defs, { [OWNER]: { role: 'constructor' } })).toEqual({}))
  test('what Claude Code must open', () => {
    expect(settingsNeeds({})).toEqual({ wholeDiskRead: false, folders: [] })
    const people = compilePeople({ ...defs, reader: role({ groups: ['files.read'] }) }, { [OWNER]: { role: 'tester' }, [OTHER]: { role: 'reader' } })
    expect(settingsNeeds(people)).toEqual({ wholeDiskRead: true, folders: ['C:/a', 'C:/b'] })
  })
  test('a change is as risky as what it adds', () => {
    const before = role({ groups: ['shell.any'] })
    expect(addedRisk(before, role())).toBe('low')
    expect(addedRisk(before, role({ groups: ['shell.any', 'agents'] }))).toBe('medium')
    expect(addedRisk(role(), role({ read: ['C:/a'] }))).toBe('high')
    expect(addedRisk(role(), role({ rules: ['agents.mode'] }))).toBe('critical')
    expect(addedRisk(role(), role({ approval: 'auto' }))).toBe('critical')
    expect(addedRisk(null, role())).toBe('low')
  })
})

describe('saving a role', () => {
  test('one with no rights saves straight away, from anywhere', () => {
    expect(saveRole('tester', role(), undefined, WEB).roles.tester.label).toBe('Tester')
    expect(settings().roles.defs.tester.commands).toEqual(['chat'])
  })
  test('its commands reach what the bot reads', () => {
    saveRole('tester', role({ commands: ['chat', '/status'] }), undefined, PC)
    writeRoles(readRoles())
    expect(file(ROLES).roleDefaults.tester).toEqual(['chat', '/status'])
  })
  test('adding rights asks first', () => {
    const e = fails(() => saveRole('tester', role({ groups: ['web.private'] }), undefined, WEB))
    expect(e.status).toBe(428)
    expect((e as any).extra.confirm[0].path).toBe('roles.defs.tester')
    expect(saveRole('tester', role({ groups: ['web.private'] }), undefined, yes('roles.defs.tester', WEB)).roles.tester.groups).toEqual(['web.private'])
  })
  for (const [what, over] of [['a group as strong as Admin', { groups: ['shell.any'] }], ['writing anywhere', { groups: ['files.write'] }], ['every unknown tool', { groups: ['tools.other'] }], ['protected files', { groups: ['files.protected'] }], ['no Allow button', { approval: 'auto' }], ['one strong rule', { rules: ['write.protected'] }]] as [string, Partial<RoleDef>][]) {
    test(`${what}: only from this PC, and it still asks`, () => {
      expect(fails(() => saveRole('tester', role(over), undefined, yes('roles.defs.tester', WEB))).status).toBe(403)
      expect(fails(() => saveRole('tester', role(over), undefined, PC)).status).toBe(428)
      expect(saveRole('tester', role(over), undefined, yes('roles.defs.tester')).roles.tester).toMatchObject(over)
    })
  }
  test('taking rights away never asks, from anywhere', () => {
    saveRole('tester', role({ groups: ['web.private', 'agents'] }), undefined, yes('roles.defs.tester'))
    expect(saveRole('tester', role({ groups: ['agents'] }), undefined, WEB).roles.tester.groups).toEqual(['agents'])
  })
  test('two people editing: the second is told, with the latest value', () => {
    saveRole('tester', role(), undefined, PC)
    const stale = role({ label: 'Old' })
    const e = fails(() => saveRole('tester', role({ label: 'New' }), stale, PC))
    expect(e.status).toBe(409)
    expect((e as any).extra.current.label).toBe('Tester')
    expect(saveRole('tester', role({ label: 'New' }), role(), PC).roles.tester.label).toBe('New')
  })
  for (const [what, id, body] of [
    ['a bad name', 'Bad Name', role()], ['a name that is a path', '../x', role()], ['no label', 'tester', role({ label: ' ' })], ['an extra field', 'tester', { ...role(), extra: 1 }],
    ['no body', 'tester', undefined], ['an unknown group', 'tester', role({ groups: ['nope' as never] })], ['an unknown rule', 'tester', role({ rules: ['nope' as never] })],
    ['an unknown command', 'tester', role({ commands: ['/nope' as never] })], ['approval of another kind', 'tester', role({ approval: 'never' as never })],
    ['a relative folder', 'tester', role({ read: ['repos/x'] })], ['a whole drive', 'tester', role({ read: ['C:/'] })], ['a climbing folder', 'tester', role({ write: ['C:/a/../b'] })], ['a drive as a dot', 'tester', role({ read: ['C:/.'] })], ['a dot inside a folder', 'tester', role({ read: ['C:/a/./b'] })],
    ['a folder ending in a dot', 'tester', role({ read: ['C:/Windows.'] })], ['a folder ending in a space', 'tester', role({ write: ['C:/a /b'] })],
    ['a stream in a folder', 'tester', role({ read: ['C:/a:b'] })], ['a wildcard in a folder', 'tester', role({ read: ['C:/a/*'] })], ['a UNC folder', 'tester', role({ read: ['\\\\host\\share'] })],
    ['Bash as a tool name', 'tester', role({ tools: ['Bash'] })], ['PowerShell as a tool name', 'tester', role({ tools: ['PowerShell'] })], ['Monitor as a tool name', 'tester', role({ tools: ['Monitor'] })],
    ['Workflow as a tool name', 'tester', role({ tools: ['Workflow'] })], ['CronCreate as a tool name', 'tester', role({ tools: ['CronCreate'] })],
    ['the home folder', 'tester', role({ read: [homedir()] })], ['a folder that holds the home folder', 'tester', role({ read: [dirname(homedir())] })],
    ['the Claude Code folder', 'tester', role({ write: [join(homedir(), '.claude', 'x')] })],
    ['the Discord tools', 'tester', role({ tools: ['mcp__plugin_discord_discord__reply'] })], ['a bare wildcard', 'tester', role({ tools: ['*'] })],
  ] as [string, string, unknown][]) {
    test(`refuses ${what}`, () => expect(fails(() => saveRole(id, body, undefined, PC)).status).toBe(400))
  }
  test('a tool name and a whole MCP server are fine', () => {
    expect(saveRole('tester', role({ tools: ['Skill', 'mcp__github__*', 'mcp__blender__get_scene'] }), undefined, yes('roles.defs.tester')).roles.tester.tools.length).toBe(3)
  })
  test('Admin cannot lose a group', () => {
    const narrower = { ...BUILTIN_ROLES.admin, groups: GROUP_IDS.slice(1) }
    expect(fails(() => saveRole('admin', narrower, undefined, PC)).status).toBe(400)
    expect(settings().roles.defs.admin.groups).toEqual(GROUP_IDS)
  })
  test('Admin can be renamed and set to skip the Allow button', () => {
    expect(saveRole('admin', { ...BUILTIN_ROLES.admin, label: 'Boss', approval: 'auto' }, undefined, yes('roles.defs.admin')).roles.admin).toMatchObject({ label: 'Boss', approval: 'auto' })
  })
  // The creator's decision of 2026-11-11: an owner need not be Admin to get one group. Owner ships
  // unlocking nothing (above), and what is added to it passes the gate every role passes.
  test('Owner can be given rights like any role: it asks first, and the guard\'s policy then holds every owner who has it', () => {
    const git = { ...BUILTIN_ROLES.owner, groups: ['git.projects' as const] }
    const e = fails(() => saveRole('owner', git, undefined, WEB))
    expect(e.status).toBe(428)
    expect((e as any).extra.confirm[0].path).toBe('roles.defs.owner')
    expect(settings().roles.defs.owner.groups).toEqual([])
    expect(saveRole('owner', git, undefined, yes('roles.defs.owner', WEB)).roles.owner.groups).toEqual(['git.projects'])
    expect(policy().people).toEqual({ [OWNER]: { role: 'owner', rules: ['git.projects'], tools: [], read: [], write: [], auto: false } })
    // Taken away again from anywhere, with no question.
    expect(saveRole('owner', BUILTIN_ROLES.owner, undefined, WEB).roles.owner.groups).toEqual([])
    expect(policy().people).toBeUndefined()
  })
  test('Owner made as strong as Admin: only from this PC, and it still asks', () => {
    const strong = { ...BUILTIN_ROLES.owner, groups: ['shell.any' as const] }
    expect(fails(() => saveRole('owner', strong, undefined, yes('roles.defs.owner', WEB))).status).toBe(403)
    expect(fails(() => saveRole('owner', strong, undefined, PC)).status).toBe(428)
    expect(settings().roles.defs.owner.groups).toEqual([])
    expect(saveRole('owner', strong, undefined, yes('roles.defs.owner')).roles.owner.groups).toEqual(['shell.any'])
  })
  test('Owner keeps every command, whatever else changes', () => {
    expect(fails(() => saveRole('owner', { ...BUILTIN_ROLES.owner, commands: ['chat'] }, undefined, PC)).status).toBe(400)
    expect(fails(() => saveRole('owner', { ...BUILTIN_ROLES.owner, commands: [], groups: ['agents'] }, undefined, PC)).status).toBe(400)
    expect(settings().roles.defs.owner.commands).toEqual(['*'])
  })
  test('the general settings route cannot go round this from the internet', () => {
    const next = { ...BUILTIN_ROLES, sneaky: role({ groups: ['shell.any'] }) }
    expect(fails(() => applyChanges([{ path: 'roles.defs', to: next }], { checkFrom: false, gate: true, local: false })).status).toBe(403)
    expect(settings().roles.defs.sneaky).toBeUndefined()
  })
})

describe('deleting a role', () => {
  test('a built-in one: no', () => { for (const id of Object.keys(BUILTIN_ROLES)) expect(fails(() => deleteRole(id, PC)).status).toBe(400) })
  test('one that does not exist', () => expect(fails(() => deleteRole('nope', PC)).status).toBe(404))
  test('a prototype key is not a role', () => expect(fails(() => deleteRole('constructor', PC)).status).toBe(404))
  test('one in use: no, and it says who', () => {
    saveRole('tester', role(), undefined, PC)
    assignRole(OTHER, 'tester', undefined, PC)
    const e = fails(() => deleteRole('tester', PC))
    expect(e.status).toBe(409)
    expect((e as any).extra.holders).toEqual([OTHER])
  })
  test('one nobody holds', () => {
    saveRole('tester', role(), undefined, PC)
    expect(deleteRole('tester', WEB).roles.tester).toBeUndefined()
  })
})

describe('giving a role to someone', () => {
  const ADMIN_PATH = `roles.people.${OWNER}`
  test('reaches roles.json and keeps their commands and topics', () => {
    saveRole('tester', role(), undefined, PC)
    expect(assignRole(OTHER, 'tester', 'dev', WEB).people[OTHER]).toBe('tester')
    expect(file(ROLES).users[OTHER]).toEqual({ role: 'tester', commands: null, topics: ['x'] })
  })
  // ADR-020 C2: the bot reads a person's own list before the role's, so a list kept from before would leave
  // someone moved to Dev without Dev's commands. Topics stay: no page edits them either.
  test('a list of commands of the person\'s own goes: the new role\'s commands hold, and topics stay', () => {
    writeRoles({ ...readRoles(), users: { ...readRoles().users, [OTHER]: { role: 'viewer', commands: ['chat'], topics: ['x'] } } })
    expect(assignRole(OTHER, 'dev', 'viewer', WEB).people[OTHER]).toBe('dev')
    expect(file(ROLES).users[OTHER]).toEqual({ role: 'dev', commands: null, topics: ['x'] })
  })
  test('the same role again keeps a list of the person\'s own: nothing was moved', () => {
    writeRoles({ ...readRoles(), users: { ...readRoles().users, [OTHER]: { role: 'dev', commands: ['chat'], topics: [] } } })
    assignRole(OTHER, 'dev', 'dev', WEB)
    expect(file(ROLES).users[OTHER].commands).toEqual(['chat'])
  })
  test('someone new gets an entry', () => {
    assignRole('100000000000000003', 'viewer', undefined, PC)
    expect(readRoles().users['100000000000000003']).toEqual({ role: 'viewer', commands: null, topics: [] })
  })
  test('refuses a bad id or an unknown role', () => {
    expect(fails(() => assignRole('abc', 'viewer', undefined, PC)).status).toBe(400)
    expect(fails(() => assignRole(OTHER, 'gone', undefined, PC)).status).toBe(400)
    expect(fails(() => assignRole(OTHER, 'constructor', undefined, PC)).status).toBe(400)
    expect(fails(() => assignRole(OTHER, 5, undefined, PC)).status).toBe(400)
  })
  test('an owner may only be Owner or Admin', () => expect(fails(() => assignRole(OWNER, 'viewer', undefined, PC)).status).toBe(400))
  test('Owner is set on the people page, with what that brings', () => expect(fails(() => assignRole(OTHER, 'owner', undefined, PC)).status).toBe(400))
  test('Admin: only from this PC, and it asks', () => {
    expect(fails(() => assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH, WEB))).status).toBe(403)
    expect(fails(() => assignRole(OWNER, 'admin', undefined, PC)).status).toBe(428)
    expect(assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH)).people[OWNER]).toBe('admin')
  })
  test('moving down never asks, from anywhere', () => {
    assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH))
    expect(assignRole(OWNER, 'owner', 'admin', WEB).people[OWNER]).toBe('owner')
  })
  test('two people at once: the second is told', () => {
    const e = fails(() => assignRole(OTHER, 'viewer', 'viewer', PC))
    expect(e.status).toBe(409)
    expect((e as any).extra.current).toBe('dev')
  })
  test('the same role again changes nothing and asks nothing', () => {
    assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH))
    expect(assignRole(OWNER, 'admin', undefined, WEB).people[OWNER]).toBe('admin')
  })
})

describe('what the guard and Claude Code get', () => {
  const ADMIN_PATH = `roles.people.${OWNER}`
  test('no field in the policy until someone unlocks something', () => {
    writeRoles(readRoles())
    expect(policy().people).toBeUndefined()
  })
  test('Admin is in force on the next tool call, and gone when taken away', () => {
    assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH))
    expect(policy().people[OWNER].rules.sort()).toEqual([...RULE_IDS].sort())
    assignRole(OWNER, 'owner', 'admin', PC)
    expect(policy().people).toBeUndefined()
  })
  test('changing a role reaches everyone who holds it', () => {
    saveRole('tester', role(), undefined, PC)
    assignRole(OTHER, 'tester', undefined, PC)
    expect(policy().people).toBeUndefined()
    saveRole('tester', role({ groups: ['agents'] }), undefined, PC)
    expect(policy().people[OTHER].rules).toContain('agents.type')
    saveRole('tester', role(), undefined, PC)
    expect(policy().people).toBeUndefined()
  })
  test('every workspace gets it', () => {
    seed({ config: { ...baseConfig(), workspaces: { coordinator: { label: 'C', home: 'bot' }, other: { label: 'O', home: 'bot/other' } } }, access: baseAccess(), roles: baseRoles() })
    assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH))
    expect(existsSync(guardPolicyFile('coordinator'))).toBe(true)
    expect(file(guardPolicyFile('coordinator')).people[OWNER]).toBeTruthy()
  })
  test('reads stay confined until someone in use holds files.read', () => {
    saveRole('reader', role({ groups: ['files.read'] }), undefined, yes('roles.defs.reader'))
    expect(botSettings().permissions.blockReadsOutsideWorkingDirectories).toBe(true)
    assignRole(OTHER, 'reader', undefined, yes(`roles.people.${OTHER}`))
    expect(botSettings().permissions.blockReadsOutsideWorkingDirectories).toBe(false)
    assignRole(OTHER, 'dev', 'reader', PC)
    expect(botSettings().permissions.blockReadsOutsideWorkingDirectories).toBe(true)
  })
  test('a role\'s folders reach Claude Code, and leave with it', () => {
    saveRole('tester', role({ read: ['C:/Games/Project'], write: ['C:\\Games\\Out'] }), undefined, yes('roles.defs.tester'))
    assignRole(OTHER, 'tester', undefined, yes(`roles.people.${OTHER}`))
    const dirs = () => botSettings().permissions.additionalDirectories
    expect(dirs()).toContain('C:/Games/Project')
    expect(dirs()).toContain('C:/Games/Out')
    assignRole(OTHER, 'dev', 'tester', PC)
    expect(dirs()).not.toContain('C:/Games/Project')
    expect(dirs().some((d: string) => d.endsWith('/inbox'))).toBe(true)
  })
  // What Claude Code reads only when the bot starts. On 2026-11-10 an owner became Admin here, nothing
  // asked for a restart, and the bot kept refusing.
  const restartAsked = (work: () => void) => { rmSync(RESTART_FILE, { force: true }); work(); return existsSync(RESTART_FILE) }
  test('a role given to someone asks for a bot restart when it opens the whole disk to Claude Code', () => {
    expect(restartAsked(() => assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH)))).toBe(true)
    expect(restartAsked(() => assignRole(OWNER, 'owner', 'admin', PC))).toBe(true)
  })
  test('so does a folder added to a role that someone holds, and taking it away', () => {
    saveRole('tester', role(), undefined, PC)
    assignRole(OTHER, 'tester', undefined, PC)
    expect(restartAsked(() => saveRole('tester', role({ read: ['C:/Games/Project'] }), undefined, yes('roles.defs.tester')))).toBe(true)
    expect(restartAsked(() => saveRole('tester', role(), undefined, PC))).toBe(true)
  })
  test('a change only the guard reads asks for none: it holds from the next call', () => {
    saveRole('tester', role(), undefined, PC)
    assignRole(OTHER, 'tester', undefined, PC)
    expect(restartAsked(() => saveRole('tester', role({ groups: ['agents'] }), undefined, yes('roles.defs.tester')))).toBe(false)
    expect(restartAsked(() => saveRole('nobody-holds-this', role({ read: ['C:/Games/Project'] }), undefined, yes('roles.defs.nobody-holds-this')))).toBe(false)
  })
  test('a built-in role saves from the page: the page sends it back in the schema\x27s key order, which is not the order it is written in', () => {
    const fromPage = RolesView.parse(rolesView()).roles.dev
    expect(Object.keys(fromPage)).not.toEqual(Object.keys(BUILTIN_ROLES.dev))
    saveRole('dev', { ...fromPage, label: 'Developer' }, fromPage, PC)
    expect(rolesView().roles.dev.label).toBe('Developer')
    const stale = fails(() => saveRole('dev', { ...fromPage, label: 'Again' }, fromPage, PC))
    expect(stale.status).toBe(409)
  })
  test('the view names the attachment inbox, and the folders in any role that the bot cannot open', () => {
    const there = (process.env.SystemRoot ?? 'C:\\Windows').replace(/\\/g, '/')
    saveRole('finder', role({ read: [there, 'C:/no-such-folder-here'], write: ['C:/50%off'] }), undefined, yes('roles.defs.finder'))
    const { inbox, missing } = rolesView().folders
    expect(inbox.endsWith('/inbox')).toBe(true)
    expect(inbox).not.toContain('\\')
    expect([...missing].sort()).toEqual(['C:/50%off', 'C:/no-such-folder-here'])
  })
  test('the rule against reading the token is there whatever the roles', () => {
    assignRole(OWNER, 'admin', undefined, yes(ADMIN_PATH))
    expect(botSettings().permissions.deny).toContain('Read(~/.claude/channels/discord/.env)')
  })
})

describe('owners', () => {
  test('an owner who chose Admin stays Admin', () => {
    assignRole(OWNER, 'admin', undefined, yes(`roles.people.${OWNER}`))
    syncOwners()
    expect(readRoles().users[OWNER].role).toBe('admin')
  })
  test('an owner with any other role goes back to Owner', () => {
    writeRoles({ ...readRoles(), users: { [OWNER]: { role: 'viewer', commands: null, topics: [] } } })
    syncOwners()
    expect(readRoles().users[OWNER].role).toBe('owner')
  })
  // This repair runs when the app starts and when the bot starts, and asks nobody. Owner can hold
  // rights since 2026-11-11, so a move that would add rights is left for the Roles page, where it is asked.
  test('an owner with another role is not moved to Owner while that would add rights', () => {
    saveRole('owner', { ...BUILTIN_ROLES.owner, groups: ['git.projects'] }, undefined, yes('roles.defs.owner'))
    writeRoles({ ...readRoles(), users: { [OWNER]: { role: 'viewer', commands: null, topics: [] } } })
    syncOwners()
    expect(readRoles().users[OWNER].role).toBe('viewer')
    expect(policy().people).toBeUndefined()
    // Once Owner unlocks nothing more than they have, the move is made.
    saveRole('owner', BUILTIN_ROLES.owner, undefined, PC)
    syncOwners()
    expect(readRoles().users[OWNER].role).toBe('owner')
  })
  test('someone who is no owner but holds Owner goes to Dev, unless Dev would add rights', () => {
    const users = { [OWNER]: { role: 'owner', commands: null, topics: [] }, [OTHER]: { role: 'owner', commands: null, topics: [] } }
    writeRoles({ ...readRoles(), users: structuredClone(users) })
    syncOwners()
    expect(readRoles().users[OTHER].role).toBe('dev')
    saveRole('dev', { ...BUILTIN_ROLES.dev, groups: ['web.private'] }, undefined, yes('roles.defs.dev'))
    writeRoles({ ...readRoles(), users: structuredClone(users) })
    syncOwners()
    expect(readRoles().users[OTHER].role).toBe('owner')
    expect(policy().people).toBeUndefined()
  })
  test('the view says who the owners are', () => expect(rolesView().owners).toEqual([OWNER]))
  test('the view is what the shared contract says it is', () => {
    saveRole('tester', role({ tools: ['Skill'], read: ['C:/a'] }), undefined, yes('roles.defs.tester'))
    expect(RolesView.safeParse(rolesView()).success).toBe(true)
  })
  test('the file the plugin owns is not touched', () => {
    const before = readFileSync(ACCESS, 'utf8')
    assignRole(OWNER, 'admin', undefined, yes(`roles.people.${OWNER}`))
    expect(readFileSync(ACCESS, 'utf8')).toBe(before)
  })
})

// ADR-020 C10: the Roles editor offered commands the bot does not have, and ticking one saved as if it worked.
describe('commands the bot has, and the ones still planned', () => {
  const lines = readFileSync(join(import.meta.dir, '..', '..', 'bot', 'CLAUDE.md'), 'utf8').split(/\r?\n/)
  // The line that says what is not built names commands too: naming one there is no proof that it is built.
  const notBuilt = lines.filter(l => /not built/i.test(l)).join('\n')
  const told = lines.filter(l => !/not built/i.test(l)).join('\n')
  const slash = SLASH_COMMANDS.map(c => `/${c.name}`)
  const named = (c: string) => slash.includes(c) || new RegExp(c === 'chat' ? '`chat`' : `(^|[^\\w/-])${c.replace(/[-/]/g, '\\$&')}(?![\\w-])`).test(told)

  test('every command marked built is named by the bot\'s instructions or is one of the app\'s slash commands', () => {
    const built = ROLE_COMMANDS.filter(c => COMMAND_BUILT[c])
    expect(built).toContain('/progress-record')
    for (const c of built) expect({ c, named: named(c) }).toEqual({ c, named: true })
  })
  test('what the bot\'s instructions call not built yet is marked planned', () => {
    const said = (notBuilt.match(/\/[a-z][a-z-]*/g) ?? []).filter(c => Object.hasOwn(COMMAND_BUILT, c))
    expect(said).toContain('/progress-next')
    for (const c of said) expect({ c, built: COMMAND_BUILT[c as keyof typeof COMMAND_BUILT] }).toEqual({ c, built: false })
  })
  test('"*" counts as built, and a name the list does not hold does not', () => {
    expect(isBuilt('*')).toBe(true)
    expect(isBuilt('/status')).toBe(true)
    expect(isBuilt('/replan')).toBe(false)
    expect(isBuilt('constructor')).toBe(false)
  })
  test('a planned command newly ticked is refused, and nothing is saved', () => {
    const e = fails(() => saveRole('tester', role({ commands: ['chat', '/replan'] }), undefined, PC))
    expect(e.status).toBe(400)
    expect(e.message).toContain('/replan')
    expect(settings().roles.defs.tester).toBeUndefined()
    expect(saveRole('tester', role({ commands: ['*'] }), undefined, PC).roles.tester.commands).toEqual(['*'])
  })
  test('a role that already holds a planned command keeps it when saved, but once taken off it cannot come back', () => {
    expect(BUILTIN_ROLES.dev.commands).toContain('/next')
    expect(saveRole('dev', { ...BUILTIN_ROLES.dev, label: 'Developer' }, undefined, PC).roles.dev.commands).toEqual(BUILTIN_ROLES.dev.commands)
    const without = BUILTIN_ROLES.dev.commands.filter(c => c !== '/next')
    saveRole('dev', { ...BUILTIN_ROLES.dev, label: 'Developer', commands: without }, undefined, PC)
    expect(fails(() => saveRole('dev', { ...BUILTIN_ROLES.dev, label: 'Developer' }, undefined, PC)).status).toBe(400)
    expect(settings().roles.defs.dev.commands).toEqual(without)
  })
})

// ADR-020 C3: the Roles editor says what a role lacks for /progress-record, from the rule the director page uses.
describe('what a role needs for /progress-record', () => {
  const set = (path: string, to: unknown) => applyChanges([{ path, to }], { checkFrom: false, gate: false, local: true, actor: 'test' })
  test('the git group; with a round\'s tools limited, the agents group too; nothing for a role without the command', () => {
    expect(recordLacks(BUILTIN_ROLES.dev, false)).toEqual(['git.projects'])
    expect(recordLacks(BUILTIN_ROLES.owner, false)).toEqual(['git.projects'])
    expect(recordLacks(BUILTIN_ROLES.admin, true)).toEqual([])
    expect(recordLacks({ ...BUILTIN_ROLES.dev, groups: ['git.projects'] }, false)).toEqual([])
    expect(recordLacks({ ...BUILTIN_ROLES.dev, groups: ['git.projects'] }, true)).toEqual(['agents'])
    expect(recordLacks(BUILTIN_ROLES.viewer, true)).toBeNull()
  })
  test('the view says whether a round\'s tools are limited, from the director\'s settings', () => {
    set('director.progress.model', 'sonnet')
    set('director.progress.tools', [])
    expect(rolesView().recordToolsLimited).toBe(false)
    set('director.progress.tools', ['Read'])
    expect(rolesView().recordToolsLimited).toBe(true)
    set('director.progress.model', 'inherit')
    expect(rolesView().recordToolsLimited).toBe(false)
  })
  test('a broken stored value of the roles still gives the page its view', () => {
    seed({ config: { ...baseConfig(), roles: { defs: 'nonsense' } }, access: baseAccess(), roles: baseRoles() })
    const v = rolesView()
    expect(Object.keys(v.roles).sort()).toEqual(['admin', 'dev', 'owner', 'viewer'])
    expect(v.recordToolsLimited).toBe(false)
  })
})
