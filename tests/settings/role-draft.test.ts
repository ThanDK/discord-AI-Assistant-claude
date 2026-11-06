// What the role form does to its data (settings-app/web). No Angular in it, so it runs here.
import { describe, expect, test } from 'bun:test'
import { BUILTIN_ROLES } from '../../settings-app/lib/settings/schema/roles'
import { GROUP_IDS, GUARD_GROUPS } from '../../settings-app/hooks/guard-rules'
import { blankRole, holdersOf, linesOf, problemsOf, rolesFor, sameRole, strongGroups, toggled } from '../../settings-app/web/src/app/features/roles/role-draft'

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
