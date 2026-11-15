// What the role form does to its data (settings-app/web). No Angular in it, so it runs here.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BUILTIN_ROLES } from '../../settings-app/lib/settings/schema/roles'
import { GROUP_IDS, GUARD_GROUPS } from '../../settings-app/hooks/guard-rules'
import { blankModes, blankRole, commandOpen, withoutPlanned, folderKey, folderRows, foldersFrom, holdersOf, linesOf, problemsOf, rolesFor, sameRole, strongGroups, toggled } from '../../settings-app/web/src/app/features/roles/role-draft'

const groups = GROUP_IDS.map(id => ({ id, risk: GUARD_GROUPS[id].risk, rules: [...GUARD_GROUPS[id].rules] as string[] }))

describe('the draft', () => {
  test('a new role unlocks nothing and asks before acting', () => {
    expect(blankRole()).toMatchObject({ groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask' })
  })
  test('toggling adds once and removes', () => {
    expect(toggled(['a'], 'b', true)).toEqual(['a', 'b'])
    expect(toggled(['a', 'b'], 'b', true)).toEqual(['a', 'b'])
    expect(toggled(['a', 'b'], 'a', false)).toEqual(['b'])
  })
  test('lines: trimmed, no blanks, no repeats, either line ending', () => {
    expect(linesOf(' C:/a \r\n\r\nC:/b\nC:/a\n')).toEqual(['C:/a', 'C:/b'])
    expect(linesOf('')).toEqual([])
  })
  test('sameRole sees a change', () => {
    expect(sameRole(blankRole(), blankRole())).toBe(true)
    expect(sameRole(blankRole(), { ...blankRole(), label: 'x' })).toBe(false)
  })
})

describe('what to say before saving', () => {
  const taken = Object.keys(BUILTIN_ROLES)
  const draft = (id: string, label = 'x', isNew = true) => ({ id, isNew, def: { ...blankRole(), label } })
  test('a good new role', () => expect(problemsOf(draft('tester'), taken)).toEqual([]))
  test('a bad or taken name', () => {
    for (const id of ['', 'Bad Name', '1x', 'admin', '../x']) expect(problemsOf(draft(id), taken)).toContain('badId')
  })
  test('no label', () => expect(problemsOf(draft('tester', ' '), taken)).toEqual(['badLabel']))
  test('a saved role keeps its name', () => expect(problemsOf(draft('admin', 'Admin', false), taken)).toEqual([]))
})

describe('as strong as Admin', () => {
  const def = (over = {}) => ({ ...blankRole(), ...over })
  test('none', () => expect(strongGroups(def({ groups: ['agents', 'files.read'] }), groups)).toEqual([]))
  test('through a group', () => expect(strongGroups(def({ groups: ['shell.any', 'agents'] }), groups)).toEqual(['shell.any']))
  test('through one rule of it', () => expect(strongGroups(def({ rules: ['write.protected'] }), groups)).toEqual(['files.protected']))
  test('writing anywhere counts', () => expect(strongGroups(def({ groups: ['files.write'] }), groups)).toEqual(['files.write']))
})

describe('who may hold what', () => {
  const all = Object.keys(BUILTIN_ROLES)
  test('an owner: Owner or Admin', () => expect(rolesFor(all, true, ['owner', 'admin']).sort()).toEqual(['admin', 'owner']))
  test('anyone else: all but Owner', () => expect(rolesFor(all, false, ['owner', 'admin']).sort()).toEqual(['admin', 'dev', 'viewer']))
  test('holders are counted', () => {
    expect(holdersOf({ a: 'dev', b: 'dev', c: 'viewer' }, 'dev')).toBe(2)
    expect(holdersOf({}, 'dev')).toBe(0)
  })
})

describe('folders as rows', () => {
  test('one row per folder, with what the role may do there', () => {
    expect(folderRows({ read: ['C:/a', 'C:/b'], write: ['C:\\B\\', 'C:/c'] })).toEqual([{ path: 'C:/a', mode: 'read' }, { path: 'C:/b', mode: 'both' }, { path: 'C:/c', mode: 'write' }])
  })
  test('and back to the two lists: a row with no path is no folder, and each folder is there once', () => {
    const rows = [{ path: ' C:/a ', mode: 'read' }, { path: 'C:/b', mode: 'both' }, { path: '  ', mode: 'read' }, { path: 'C:/c', mode: 'write' }, { path: 'C:/a', mode: 'read' }] as const
    expect(foldersFrom(rows)).toEqual({ read: ['C:/a', 'C:/b'], write: ['C:/b', 'C:/c'] })
  })
  test('a round trip keeps what a role may do', () => {
    const def = { read: ['C:/Games/Project', 'C:/Docs'], write: ['C:/Games/Project', 'C:/Out'] }
    expect(foldersFrom(folderRows(def))).toEqual({ read: ['C:/Games/Project', 'C:/Docs'], write: ['C:/Games/Project', 'C:/Out'] })
  })
  test('the same folder spelled two ways is one folder', () => expect(folderKey('C:\\Games\\Project\\')).toBe(folderKey('c:/games/project')))
  // The owner added a folder row, saw the choice stuck on "read" and took it for a limit of the role
  // (2026-11-10): the choice was shut until a path was typed. It is open from the start now.
  test('a new row keeps the read-or-write choice made before its path is typed', () => {
    const rows = [{ path: 'C:/a', mode: 'read' }, { path: '', mode: 'both' }, { path: '  ', mode: 'write' }] as const
    expect(blankModes(rows)).toEqual(['both', 'write'])
    expect(foldersFrom(rows)).toEqual({ read: ['C:/a'], write: [] })
    // The path arrives: the row is a folder with the choice it already had.
    expect(foldersFrom([rows[0], { path: 'C:/b', mode: rows[1].mode }])).toEqual({ read: ['C:/a', 'C:/b'], write: ['C:/b'] })
  })
  test('the page never shuts that choice', () => {
    const html = readFileSync(join(import.meta.dir, '..', '..', 'settings-app', 'web', 'src', 'app', 'features', 'roles', 'roles-page.html'), 'utf8')
    const select = html.match(/<select class="plain-input folder-mode"[^>]*>/)?.[0] ?? ''
    expect(select).toContain('(change)="setFolderMode($index, $event)"')
    expect(select).not.toContain('disabled')
  })
})

// ADR-020 C10: a command the bot does not have yet is shown, marked, and cannot be newly ticked.
describe('commands the bot does not have yet', () => {
  test('one the bot has can always be ticked; a planned one only where the saved role holds it', () => {
    expect(commandOpen('/status', null)).toBe(true)
    expect(commandOpen('/replan', null)).toBe(false)
    expect(commandOpen('/replan', { commands: ['chat'] })).toBe(false)
    expect(commandOpen('/next', BUILTIN_ROLES.dev)).toBe(true)
    expect(commandOpen('*', null)).toBe(true)
  })
  test('a copy keeps only what the bot has, so its first save is not refused', () => {
    expect(withoutPlanned({ ...BUILTIN_ROLES.dev, label: 'Dev (สำเนา)' }).commands).toEqual(['chat', '/help', '/status', '/progress-record'])
    expect(withoutPlanned(BUILTIN_ROLES.owner).commands).toEqual(['*'])
  })
  // A box that is ticked can always be unticked: a draft can hold a planned command the saved role no longer has
  // (another owner saved meanwhile), and the save would refuse it.
  test('the page marks a planned command and keeps it from being ticked, and says what a role lacks for /progress-record', () => {
    const html = readFileSync(join(import.meta.dir, '../../settings-app/web/src/app/features/roles/roles-page.html'), 'utf8')
    expect(html).toContain(`[disabled]="hasCommand('*') || (!canTick(command) && !hasCommand(command))"`)
    expect(html).toContain('@if (!built(command)) { <span class="badge">{{ t.planned }}</span> }')
    expect(html).toContain('@if (recordNeeds(); as g)')
  })
})
