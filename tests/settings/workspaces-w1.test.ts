// W1 (ROADMAP 1.3): workspace homes, creating one from a template, renaming, taking it off the
// list, its CLAUDE.md and the read-only preflight. Runs on the throwaway data folder of setup.ts,
// where WORKSPACES_ROOT is <root>/workspaces (safe mode never touches the real profile folder).
import './setup'
import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, seed } from './setup'
import { DISCORD_TOOLS, WORKSPACES_ROOT, guardPolicyFile, hookCommand, readConfig, validWorkspaceHome } from '../../settings-app/lib/store'
import { writeJson } from '../../settings-app/lib/infra/json-file'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { createWorkspace, listWorkspaces, readClaudeMd, removeWorkspace, renameWorkspace, writeClaudeMd } from '../../settings-app/lib/workspaces'
import { preflight } from '../../settings-app/lib/domain/switch'

const OWNER = '100000000000000001'
const COORDINATOR_MD = '# Discord coordinator bot\n\nRead roles.json first.\n'
function fresh() {
  seed({
    config: { $schemaVersion: 5, owners: [OWNER], workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' },
    roles: { users: { [OWNER]: 'owner' } },
  })
  writeFileSync(join(ROOT, 'bot', 'CLAUDE.md'), COORDINATOR_MD)
  writeJson(join(ROOT, 'bot', '.claude', 'settings.json'), { permissions: { allow: ['Bash(git log:*)'], ask: ['WebFetch'], deny: [] }, hooks: {} })
}
const status = (fn: () => unknown) => { try { fn() } catch (e) { return (e as HttpError).status } return 200 }
const settingsOf = (id: string) => JSON.parse(readFileSync(join(WORKSPACES_ROOT, id, '.claude', 'settings.json'), 'utf8'))

describe('workspace homes', () => {
  test('the legacy bot folder, or exactly <root>/<id>', () => {
    fresh()
    expect(WORKSPACES_ROOT).toBe(join(ROOT, 'workspaces'))
    expect(validWorkspaceHome('coordinator', 'bot')).toBe(true)
    expect(validWorkspaceHome('blender', join(WORKSPACES_ROOT, 'blender'))).toBe(true)
    expect(validWorkspaceHome('blender', join(WORKSPACES_ROOT, 'BLENDER'))).toBe(true)
    expect(validWorkspaceHome('other', join(WORKSPACES_ROOT, 'blender'))).toBe(false)
    expect(validWorkspaceHome('blender', join(WORKSPACES_ROOT, 'blender', 'deeper'))).toBe(false)
    expect(validWorkspaceHome('blender', join(ROOT, 'blender'))).toBe(false)
    expect(validWorkspaceHome('blender', 'C:\\blender')).toBe(false)
    expect(validWorkspaceHome('Bad_Id', join(WORKSPACES_ROOT, 'Bad_Id'))).toBe(false)
    expect(validWorkspaceHome('blender', 42)).toBe(false)
  })

  test('a junction in place of the folder is refused', () => {
    fresh()
    const elsewhere = join(ROOT, 'elsewhere')
    mkdirSync(elsewhere, { recursive: true })
    mkdirSync(WORKSPACES_ROOT, { recursive: true })
    symlinkSync(elsewhere, join(WORKSPACES_ROOT, 'jx'), 'junction')
    expect(validWorkspaceHome('jx', join(WORKSPACES_ROOT, 'jx'))).toBe(false)
  })
})

describe('creating a workspace', () => {
  test('blank: folders, CLAUDE.md, locked settings naming its own guard policy, registered', () => {
    fresh()
    const w = createWorkspace({ id: 'art', label: ' Art room ', template: 'blank' })
    const home = join(WORKSPACES_ROOT, 'art')
    expect(w).toMatchObject({ id: 'art', label: 'Art room', template: 'blank', path: home, legacy: false, valid: true, exists: true, active: false })
    for (const d of ['progress', 'data', 'repos', '.claude']) expect(existsSync(join(home, d))).toBe(true)
    expect(readFileSync(join(home, 'CLAUDE.md'), 'utf8')).toContain('# Workspace')
    const s = settingsOf('art')
    expect(s.disableAllHooks).toBe(false)
    expect(s.permissions.blockReadsOutsideWorkingDirectories).toBe(true)
    expect(s.permissions.allow).toEqual(expect.arrayContaining(DISCORD_TOOLS))
    expect(s.enabledPlugins).toEqual({ 'discord@claude-plugins-official': true })
    const guard = s.hooks.PreToolUse.flatMap((e: any) => e.hooks).map((x: any) => x.command)
    expect(guard).toEqual([hookCommand('guard', 'art')])
    expect(guard[0]).toContain('/.local/workspaces/art/guard.json')
    // All our hooks, whatever the workspace in use has (its settings.json above has none).
    expect(s.hooks.SessionStart.flatMap((e: any) => e.hooks).map((x: any) => x.command)).toEqual([hookCommand('notify', 'art')])
    expect(s.hooks.PostToolUse.flatMap((e: any) => e.hooks).map((x: any) => x.command)).toEqual([hookCommand('audit', 'art')])
    expect(JSON.parse(readFileSync(guardPolicyFile('art'), 'utf8')).home).toBe(home)
    expect(JSON.parse(readFileSync(join(home, '.claude', 'settings.local.json'), 'utf8'))).toEqual({ syncClaudeAiPlugins: false, syncClaudeAiSkills: false })
    expect((readConfig().workspaces as any).art).toEqual({ label: 'Art room', template: 'blank', home })
    // The workspace in use is untouched.
    expect(readConfig().activeWorkspace).toBe('coordinator')
  })

  test("coordinator: a copy of the coordinator's CLAUDE.md, roles and permission rules", () => {
    fresh()
    createWorkspace({ id: 'second', template: 'coordinator' })
    const home = join(WORKSPACES_ROOT, 'second')
    expect(readFileSync(join(home, 'CLAUDE.md'), 'utf8')).toBe(COORDINATOR_MD)
    expect(JSON.parse(readFileSync(join(home, 'roles.json'), 'utf8')).users).toEqual({ [OWNER]: 'owner' })
    const s = settingsOf('second')
    expect(s.permissions.allow).toContain('Bash(git log:*)')
    expect(s.permissions.ask).toContain('WebFetch')
    expect(listWorkspaces().workspaces.find(w => w.id === 'second')?.label).toBe('second')
  })

  test('refused: bad names, unknown template, a name or folder that exists', () => {
    fresh()
    expect(status(() => createWorkspace({ id: 'Bad_Name', template: 'blank' }))).toBe(400)
    expect(status(() => createWorkspace({ id: 'current', template: 'blank' }))).toBe(400)
    expect(status(() => createWorkspace({ id: '../x', template: 'blank' }))).toBe(400)
    expect(status(() => createWorkspace({ id: 'ok', template: 'anything' }))).toBe(400)
    expect(status(() => createWorkspace({ id: 'coordinator', template: 'blank' }))).toBe(409)
    mkdirSync(join(WORKSPACES_ROOT, 'taken'), { recursive: true })
    expect(status(() => createWorkspace({ id: 'taken', template: 'blank' }))).toBe(409)
    createWorkspace({ id: 'twice', template: 'blank' })
    expect(status(() => createWorkspace({ id: 'twice', template: 'blank' }))).toBe(409)
  })
})

describe('renaming and taking off the list', () => {
  test('rename changes the label only', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    renameWorkspace('art', 'ห้องงานศิลป์')
    expect((readConfig().workspaces as any).art.label).toBe('ห้องงานศิลป์')
    expect(status(() => renameWorkspace('art', '  '))).toBe(400)
    expect(status(() => renameWorkspace('nope', 'x'))).toBe(404)
  })

  test('remove: off the list and its policy gone, the folder kept; never the one in use or bot/', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    expect(removeWorkspace('art')).toEqual({ path: join(WORKSPACES_ROOT, 'art') })
    expect((readConfig().workspaces as any).art).toBeUndefined()
    expect(existsSync(guardPolicyFile('art'))).toBe(false)
    expect(existsSync(join(WORKSPACES_ROOT, 'art', 'CLAUDE.md'))).toBe(true)
    expect(status(() => removeWorkspace('coordinator'))).toBe(409)
    expect(status(() => removeWorkspace('art'))).toBe(404)
  })
})

describe('CLAUDE.md', () => {
  test("the coordinator's (in git) is read-only here", () => {
    fresh()
    const r = readClaudeMd('coordinator')
    expect(r).toMatchObject({ text: COORDINATOR_MD, editable: false })
    expect(status(() => writeClaudeMd('coordinator', 'x', r.hash))).toBe(409)
  })

  test('edit with the hash it was read with; a stale hash is a conflict', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const r = readClaudeMd('art')
    expect(r.editable).toBe(true)
    const w = writeClaudeMd('art', '# Art\n\nใช้ภาษาไทย\n', r.hash)
    expect(readFileSync(join(WORKSPACES_ROOT, 'art', 'CLAUDE.md'), 'utf8')).toBe('# Art\n\nใช้ภาษาไทย\n')
    expect(w.hash).not.toBe(r.hash)
    let conflict: HttpError | null = null
    try { writeClaudeMd('art', 'late edit', r.hash) } catch (e) { conflict = e as HttpError }
    expect(conflict?.status).toBe(409)
    expect((conflict?.extra as any)?.current?.hash).toBe(w.hash)
  })

  test('refused: too long, secret-shaped text, not text', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const { hash } = readClaudeMd('art')
    expect(status(() => writeClaudeMd('art', 'x'.repeat(20 * 1024 + 1), hash))).toBe(400)
    expect(status(() => writeClaudeMd('art', `key ${'a1'.repeat(24)}`, hash))).toBe(400)
    expect(status(() => writeClaudeMd('art', 'see https://x.example/auth/link?t=abc', hash))).toBe(400)
    expect(status(() => writeClaudeMd('art', 42, hash))).toBe(400)
  })
})

describe('preflight (read-only)', () => {
  test('a new workspace is ready; trust is a note the app cannot check', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blender' })
    const p = preflight('art')
    expect(p.ready).toBe(true)
    expect(p.checks.find(c => c.id === 'trust')?.ok).toBeNull()
    expect(p.checks.find(c => c.id === 'target')?.ok).toBe(true)
    expect(p.checks.filter(c => c.ok === false)).toEqual([])
  })

  test('a settings.json that lost its lockdown or guard is not ready', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    writeJson(join(WORKSPACES_ROOT, 'art', '.claude', 'settings.json'), { disableAllHooks: true })
    const p = preflight('art')
    expect(p.ready).toBe(false)
    expect(p.checks.filter(c => c.ok === false).map(c => c.id).sort()).toEqual(['guard', 'lockdown'])
  })

  test('a workspace last written by an older version is still ready, and a guard naming another policy is not', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const file = join(WORKSPACES_ROOT, 'art', '.claude', 'settings.json')
    const s = JSON.parse(readFileSync(file, 'utf8'))
    const guard = s.hooks.PreToolUse[0].hooks[0]
    const write = (command: string) => { s.hooks.PreToolUse[0].hooks[0] = { type: 'command', command }; writeJson(file, s) }
    write(`bun "C:/old/settings-app/hooks/guard.ts" --policy "${guardPolicyFile('art').replace(/\\/g, '/')}"`)
    expect(preflight('art').checks.find(c => c.id === 'guard')?.ok).toBe(true)
    write(guard.command.replace(/--policy "[^"]+"/, '--policy "C:/other/guard.json"'))
    expect(preflight('art').checks.find(c => c.id === 'guard')?.ok).toBe(false)
  })
})
