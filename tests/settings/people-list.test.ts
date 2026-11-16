// One list of people for the whole bot, and a copy of the coordinator that is one (docs/ADR-020 E9, E10, E1,
// E2). Until 2026-11-15 the list was the roles.json of the workspace in use: a switch showed another folder's
// list, every guard policy was compiled from it, and a person an owner had removed could come back. And a
// "copy of the coordinator" took its CLAUDE.md from whichever workspace was in use and had no steps of a round.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL, ROLES, ROOT, seed } from './setup'
import {
  WORKSPACES_ROOT, adoptActivePeople, guardPolicyFile, mirrorPeople, readConfig, readRoles, refreshGuardPolicies, rolesFile,
  workspaceProfiles, writeConfig, writeRoles,
} from '../../settings-app/lib/store'
import { writeJson } from '../../settings-app/lib/infra/json-file'
import { STEPS_FILE, createWorkspace, syncActiveSteps, syncSteps } from '../../settings-app/lib/workspaces'
import { preflight } from '../../settings-app/lib/domain/switch'

const OWNER = '100000000000000001'
const DEV = '100000000000000002'
const GONE = '100000000000000003'
const MARK = join(LOCAL, 'people-list.json')
const COORDINATOR_MD = '# Discord coordinator bot\n\nThe coordinator\'s own instructions.\n'
const STEPS = '# The steps of a round\n\n1. Read the rooms.\n'
const entry = (role: string) => ({ role, commands: null, topics: [] })
const usersIn = (file: string) => Object.keys(JSON.parse(readFileSync(file, 'utf8')).users).sort()
const home = (id: string) => join(WORKSPACES_ROOT, id)
const stepsIn = (dir: string) => join(dir, ...STEPS_FILE.split('/'))
const use = (id: string) => writeConfig({ ...readConfig(), activeWorkspace: id } as never)

function fresh(users: Record<string, unknown> = { [OWNER]: entry('owner'), [DEV]: entry('dev') }) {
  rmSync(WORKSPACES_ROOT, { recursive: true, force: true })
  rmSync(join(LOCAL, 'workspaces'), { recursive: true, force: true })
  rmSync(join(LOCAL, 'backups'), { recursive: true, force: true })
  seed({
    config: { $schemaVersion: 6, owners: [OWNER], workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' },
    roles: { users },
  })
  rmSync(MARK, { force: true })
  writeFileSync(join(ROOT, 'bot', 'CLAUDE.md'), COORDINATOR_MD)
  writeJson(join(ROOT, 'bot', '.claude', 'settings.json'), { permissions: { allow: [], ask: [], deny: [] }, hooks: {} })
  writeFileSync(stepsIn(join(ROOT, 'bot')), STEPS)
}
beforeEach(() => fresh())

describe('one list of people, whichever workspace is in use (E9)', () => {
  test('the list is the bot folder\'s own file, and it does not follow a switch', () => {
    createWorkspace({ id: 'art', template: 'blank' })
    expect(rolesFile()).toBe(ROLES)
    use('art')
    expect(workspaceProfiles().active).toBe('art')
    expect(rolesFile()).toBe(ROLES)
    expect(Object.keys(readRoles().users).sort()).toEqual([OWNER, DEV])
  })

  test('a person removed while another workspace is in use does not come back after the switch back', () => {
    createWorkspace({ id: 'art', template: 'blank' })
    use('art')
    const r = readRoles()
    delete r.users[DEV]
    writeRoles(r)
    use('coordinator')
    expect(Object.keys(readRoles().users)).toEqual([OWNER])
    // And nobody was lost or kept in the other folder's copy either.
    expect(usersIn(join(home('art'), 'roles.json'))).toEqual([OWNER])
  })

  test('every change of the list reaches every workspace\'s copy and every guard policy', () => {
    createWorkspace({ id: 'art', template: 'blank' })
    createWorkspace({ id: 'second', template: 'coordinator' })
    const r = readRoles()
    // An Admin: a role with rights of its own, so the person is named in the policy the guard reads.
    r.users[GONE] = entry('admin')
    writeRoles(r)
    for (const id of ['art', 'second']) {
      expect(usersIn(join(home(id), 'roles.json'))).toEqual([OWNER, DEV, GONE].sort())
      expect(readFileSync(guardPolicyFile(id), 'utf8')).toContain(GONE)
    }
    expect(readFileSync(guardPolicyFile('coordinator'), 'utf8')).toContain(GONE)
    // The policies are the same whichever workspace is in use.
    const before = ['coordinator', 'art', 'second'].map(id => JSON.stringify(JSON.parse(readFileSync(guardPolicyFile(id), 'utf8')).people ?? null))
    use('art')
    refreshGuardPolicies()
    expect(['coordinator', 'art', 'second'].map(id => JSON.stringify(JSON.parse(readFileSync(guardPolicyFile(id), 'utf8')).people ?? null))).toEqual(before)
  })

  test('a copy that cannot be written is named, and the others are still written', () => {
    createWorkspace({ id: 'art', template: 'blank' })
    createWorkspace({ id: 'blocked', template: 'blank' })
    rmSync(join(home('blocked'), 'roles.json'), { force: true })
    mkdirSync(join(home('blocked'), 'roles.json'))
    const r = readRoles()
    r.users[GONE] = entry('viewer')
    writeJson(ROLES, { users: r.users })
    expect(mirrorPeople()).toEqual(['blocked'])
    expect(usersIn(join(home('art'), 'roles.json'))).toContain(GONE)
  })
})

describe('the move to one list, made once (E9)', () => {
  // The state of an install from before: the workspace in use is not the bot folder, and has its own file.
  const before = () => {
    createWorkspace({ id: 'art', template: 'blank' })
    writeJson(ROLES, { users: { [OWNER]: entry('owner'), [GONE]: entry('dev') } })
    writeJson(join(home('art'), 'roles.json'), { users: { [OWNER]: entry('owner'), [DEV]: entry('dev') } })
    use('art')
    rmSync(MARK, { force: true })
  }

  test('the list of the workspace in use is taken: it is the one the guard enforces, and the replaced file is kept', () => {
    before()
    expect(Object.keys(readRoles().users).sort()).toEqual([OWNER, DEV])
    expect(usersIn(ROLES)).toEqual([OWNER, DEV])
    const kept = readdirSync(join(LOCAL, 'backups')).filter(n => /^roles\.\d+\.json$/.test(n))
    expect(kept.length).toBe(1)
    expect(usersIn(join(LOCAL, 'backups', kept[0]))).toEqual([OWNER, GONE].sort())
    expect(existsSync(MARK)).toBe(true)
  })

  test('only once: a workspace\'s file changed by hand afterwards is not taken again', () => {
    before()
    adoptActivePeople()
    writeJson(join(home('art'), 'roles.json'), { users: { [GONE]: entry('admin') } })
    adoptActivePeople()
    expect(Object.keys(readRoles().users).sort()).toEqual([OWNER, DEV])
  })

  test('the bot folder in use, as on every install that never switched: nothing is copied', () => {
    writeJson(ROLES, { users: { [OWNER]: entry('owner') } })
    rmSync(MARK, { force: true })
    adoptActivePeople()
    expect(usersIn(ROLES)).toEqual([OWNER])
    expect(existsSync(join(LOCAL, 'backups'))).toBe(false)
    expect(JSON.parse(readFileSync(MARK, 'utf8')).from).toBe('bot')
  })
})

describe('a workspace of any kind is told who may ask for what (E10)', () => {
  test('blank and Blender: the rule is in CLAUDE.md, and the list of people is in the folder', () => {
    for (const template of ['blank', 'blender'] as const) {
      createWorkspace({ id: template, template })
      const md = readFileSync(join(home(template), 'CLAUDE.md'), 'utf8')
      expect(md).toContain('roles.json')
      expect(md).toContain('Senders missing from `roles.json` get no action')
      expect(usersIn(join(home(template), 'roles.json'))).toEqual([OWNER, DEV])
    }
  })
})

describe('a copy of the coordinator (E1, E2)', () => {
  test('it is the coordinator\'s CLAUDE.md and steps of a round, whichever workspace is in use when it is made', () => {
    createWorkspace({ id: 'art', template: 'blank' })
    use('art')
    createWorkspace({ id: 'second', template: 'coordinator' })
    expect(readFileSync(join(home('second'), 'CLAUDE.md'), 'utf8')).toBe(COORDINATOR_MD)
    expect(readFileSync(stepsIn(home('second')), 'utf8')).toBe(STEPS)
    // Another kind of workspace has no steps of a round.
    expect(existsSync(stepsIn(home('art')))).toBe(false)
  })

  test('the steps follow the coordinator\'s while nobody touched the copy, and a copy changed by hand is left alone', () => {
    createWorkspace({ id: 'second', template: 'coordinator' })
    expect(syncSteps('second', home('second'), false)).toBe('same')
    writeFileSync(stepsIn(join(ROOT, 'bot')), STEPS + '2. Write the notes.\n')
    // Looking does not write.
    expect(syncSteps('second', home('second'), false)).toBe('behind')
    expect(readFileSync(stepsIn(home('second')), 'utf8')).toBe(STEPS)
    expect(syncSteps('second', home('second'))).toBe('updated')
    expect(readFileSync(stepsIn(home('second')), 'utf8')).toBe(STEPS + '2. Write the notes.\n')
    expect(syncSteps('second', home('second'))).toBe('same')
    writeFileSync(stepsIn(home('second')), 'changed by hand\n')
    expect(syncSteps('second', home('second'))).toBe('edited')
    expect(readFileSync(stepsIn(home('second')), 'utf8')).toBe('changed by hand\n')
    // Deleted by the owner: the coordinator's is written again.
    rmSync(stepsIn(home('second')))
    expect(syncSteps('second', home('second'))).toBe('updated')
  })

  test('a copy made before the app wrote steps (no record): a missing file is written, a file that is there and differs is left alone', () => {
    createWorkspace({ id: 'second', template: 'coordinator' })
    rmSync(join(LOCAL, 'workspaces', 'second', 'steps.json'))
    rmSync(stepsIn(home('second')))
    expect(syncSteps('second', home('second'))).toBe('updated')
    rmSync(join(LOCAL, 'workspaces', 'second', 'steps.json'))
    writeFileSync(stepsIn(home('second')), 'someone else wrote this\n')
    expect(syncSteps('second', home('second'))).toBe('edited')
    // Equal to the coordinator's by whatever road: taken as the app's from now on.
    writeFileSync(stepsIn(home('second')), STEPS)
    expect(syncSteps('second', home('second'))).toBe('same')
    writeFileSync(stepsIn(join(ROOT, 'bot')), STEPS + 'more\n')
    expect(syncSteps('second', home('second'))).toBe('updated')
  })

  test('the coordinator has no steps: nothing is written, and it is said', () => {
    rmSync(stepsIn(join(ROOT, 'bot')))
    createWorkspace({ id: 'second', template: 'coordinator' })
    expect(existsSync(stepsIn(home('second')))).toBe(false)
    expect(syncSteps('second', home('second'))).toBe('none')
    expect(preflight('second').checks.find(c => c.id === 'steps')).toMatchObject({ ok: null })
  })

  test('the workspace in use: only a copy of the coordinator is kept equal, and the bot folder itself is never written', () => {
    expect(syncActiveSteps()).toBe('same')
    createWorkspace({ id: 'art', template: 'blank' })
    createWorkspace({ id: 'second', template: 'coordinator' })
    use('art')
    expect(syncActiveSteps()).toBeNull()
    writeFileSync(stepsIn(join(ROOT, 'bot')), STEPS + 'new\n')
    use('second')
    expect(syncActiveSteps()).toBe('updated')
    expect(readFileSync(stepsIn(home('second')), 'utf8')).toBe(STEPS + 'new\n')
  })

  test('before a switch the page says what a round there shares, and that its memory clone is not set up yet', () => {
    createWorkspace({ id: 'second', template: 'coordinator' })
    createWorkspace({ id: 'art', template: 'blank' })
    const of = (id: string, check: string) => preflight(id).checks.find(c => c.id === check)
    expect(of('second', 'steps')).toMatchObject({ ok: true })
    expect(of('second', 'shared')!.ok).toBeNull()
    expect(of('second', 'shared')!.text).toContain('เตรียม repo memory')
    mkdirSync(join(home('second'), 'repos', 'memory', '.git'), { recursive: true })
    expect(of('second', 'shared')!.text).not.toContain('เตรียม repo memory')
    writeFileSync(stepsIn(home('second')), 'by hand\n')
    expect(of('second', 'steps')).toMatchObject({ ok: null })
    expect(of('second', 'steps')!.text).toContain('แก้ด้วยมือ')
    // Not a copy of the coordinator, or the coordinator itself: no such lines.
    expect(of('art', 'steps')).toBeUndefined()
    expect(of('coordinator', 'shared')).toBeUndefined()
  })
})
