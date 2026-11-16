// The knip gate's comparison (tests/arch/knip-lib.ts; docs/review/architecture-2026-11-16/PLAN.md section 5, row
// "knip"). knip itself runs in scripts/ci/checks.ps1 -Gate knip, which calls knip-lib.ts; these tests feed the same
// comparison made-up reports, so each way the gate fails is shown without running knip, and check that
// baseline.knip.json is a file the gate can hold to.
//
// It reads no app file and loads none, so it needs no ./setup.
import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { BASELINE_FILE, KINDS, S0_COUNTS, differences, firstLists, itemsOf, newItems, readBaseline, refusals, type Found } from './knip-lib'

// A report in the shape of `knip --reporter json`: one row per file, a list per kind.
const report = (rows: Record<string, Record<string, unknown[]>>) => ({
  issues: Object.entries(rows).map(([file, kinds]) => ({ file, files: [], exports: [], types: [], duplicates: [], enumMembers: [], namespaceMembers: [], ...kinds })),
})
const sym = (name: string, line = 1, namespace?: string) => ({ name, line, col: 1, pos: 0, ...(namespace && { namespace }) })
const empty = (): Found => Object.fromEntries(KINDS.map(k => [k, []]))
const held = (found: Found) => ({ ...empty(), ...found })

describe('what the knip gate holds', () => {
  test('one name per item, without its line: exports and types by file:name, members with their parent, a duplicate as one group, a file by its path', () => {
    const found = itemsOf(report({
      'lib/b.ts': { exports: [sym('zeta', 9), sym('alpha', 3, 'C')], types: [sym('T', 4)] },
      'lib/a.ts': { enumMembers: [sym('Red', 2, 'Color')], duplicates: [[sym('ONE'), sym('UNO')]] },
      'lib/dead.ts': { files: [sym('lib/dead.ts')] },
    }))
    expect(found).toEqual({
      ...empty(),
      files: ['lib/dead.ts'],
      exports: ['lib/b.ts:alpha', 'lib/b.ts:zeta'],
      types: ['lib/b.ts:T'],
      enumMembers: ['lib/a.ts:Color.Red'],
      duplicates: ['lib/a.ts:ONE = UNO'],
    })
  })

  test('a report without a list of issues stops the gate', () => {
    expect(() => itemsOf({})).toThrow('no list of issues')
    expect(() => itemsOf(null)).toThrow('no list of issues')
  })

  // The file is written by --add-missing once the tree has settled (ADR-022 S1); until then this test says so.
  test('baseline.knip.json holds a sorted list of names for every kind', () => {
    expect(existsSync(BASELINE_FILE) ? [] : ['tests/arch/baseline.knip.json is missing: bun tests/arch/knip-lib.ts --add-missing writes it']).toEqual([])
    const baseline = readBaseline()
    const problems: string[] = []
    for (const kind of KINDS) if (!Array.isArray(baseline[kind])) problems.push(`${kind}: no list`)
    for (const [kind, list] of Object.entries(baseline)) {
      if (kind === '//' || !list) continue
      const sorted = [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      if (JSON.stringify(sorted) !== JSON.stringify(list)) problems.push(`${kind}: not sorted by code unit, or a name twice`)
      if (list.length > (S0_COUNTS[kind] ?? 0)) problems.push(`${kind}: ${list.length} names, above the ${S0_COUNTS[kind] ?? 0} the count gate held`)
    }
    expect(problems).toEqual([])
  })
})

describe('how the knip gate compares names with the baseline', () => {
  const base = held({ exports: ['lib/a.ts:one', 'lib/a.ts:two'], duplicates: ['lib/c.ts:A = B = C'] })

  test('the same names pass, in any order', () => {
    expect(differences(base, held({ exports: ['lib/a.ts:two', 'lib/a.ts:one'], duplicates: ['lib/c.ts:A = B = C'] }))).toEqual([])
  })

  // The case a count let through: one export fixed, another left unused, the same number.
  test('one fix swapped for one new unused export fails and names both', () => {
    const out = differences(base, held({ exports: ['lib/a.ts:one', 'lib/b.ts:three'], duplicates: ['lib/c.ts:A = B = C'] }))
    expect(out).toContain('knip exports: today 2, the baseline holds 2.')
    expect(out).toContain('  new:  lib/b.ts:three')
    expect(out).toContain('  gone: lib/a.ts:two')
    expect(out.join('\n')).toContain('the baseline is never raised')
    expect(refusals(base, held({ exports: ['lib/a.ts:one', 'lib/b.ts:three'], duplicates: ['lib/c.ts:A = B = C'] }))).toEqual(['exports has something new'])
  })

  test('a planted unused file or export fails; nothing planted passes', () => {
    const at: Record<string, string> = {}
    const planted = itemsOf(report({ 'lib/a.ts': { exports: [sym('one'), sym('two'), sym('planted', 12)] }, 'lib/c.ts': { duplicates: [[sym('A'), sym('B'), sym('C')]] }, 'lib/new.ts': { files: [sym('lib/new.ts')] } }), at)
    const out = differences(base, planted, at)
    expect(out).toContain('  new:  lib/a.ts:planted  (lib/a.ts:12)')
    expect(out).toContain('  new:  lib/new.ts')
    const clean = itemsOf(report({ 'lib/a.ts': { exports: [sym('one', 40), sym('two', 41)] }, 'lib/c.ts': { duplicates: [[sym('A'), sym('B'), sym('C')]] } }))
    expect(differences(base, clean)).toEqual([])
  })

  test('a shorter list fails until it is written, and --write takes it', () => {
    const now = held({ exports: ['lib/a.ts:one'], duplicates: ['lib/c.ts:A = B'] })
    const out = differences(base, now)
    expect(out).toContain('  gone: lib/a.ts:two')
    expect(out).toContain('  now:  lib/c.ts:A = B')
    expect(out.join('\n')).toContain('bun tests/arch/knip-lib.ts --write')
    expect(out.join('\n')).not.toContain('never raised')
    expect(newItems(base.duplicates!, now.duplicates)).toEqual([])
    expect(refusals(base, now)).toEqual([])
  })

  test('a kind with no list fails and says how to add it; a kind the gate does not know fails only when it holds something', () => {
    expect(differences({ ...base, types: undefined }, held({ exports: base.exports!, duplicates: base.duplicates! }))[0]).toContain('--add-missing')
    expect(differences(base, { ...held({ exports: base.exports!, duplicates: base.duplicates! }), nsExports: [] })).toEqual([])
    expect(differences(base, { ...held({ exports: base.exports!, duplicates: base.duplicates! }), nsExports: ['lib/a.ts:x'] })[0]).toContain('knip nsExports: ')
  })

  test('--add-missing writes only the kinds without a list, and never above the count the gate held before', () => {
    const { lists, refused } = firstLists({ exports: ['lib/a.ts:one'] }, held({ exports: ['lib/a.ts:one'], types: ['lib/a.ts:T'] }))
    expect(refused).toEqual([])
    expect(lists.exports).toEqual(['lib/a.ts:one'])
    expect(lists.types).toEqual(['lib/a.ts:T'])
    expect(lists.files).toEqual([])
    const tooMany = firstLists({}, held({ files: ['lib/dead.ts'] }))
    expect(tooMany.refused).toEqual(['files: knip finds 1, above the 0 the count gate held'])
  })
})
