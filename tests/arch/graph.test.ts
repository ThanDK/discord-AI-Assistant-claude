// The arch-graph gate (docs/review/architecture-2026-11-16/PLAN.md section 5, row "arch-graph"; ADR-022). It builds
// the run-time import graph of the settings app (graph-lib.ts) and holds six numbers to baseline.graph.json:
// import cycles (R5), files that read bot.config.json past the settings gate (R3, stage S4), files that load
// lib/store.ts (the fan-in ceiling, stage S5), page files that load app code outside the contract (R7), what the
// guard loads (R8) and lib files that load the routes or server.ts (R1).
//
// A number, or the list behind it, that differs from the baseline in either direction fails:
// - higher, or a new item: the change broke the rule, so fix the import.
// - lower: write the lower number into baseline.graph.json in the same commit (bun tests/arch/graph-lib.ts --write),
//   so the numbers only shrink and a fixed break cannot come back unnoticed.
// A rule whose baseline is 0 is absolute. The work ends when every rule is 0 and the baseline file is deleted.
//
// It reads the app's files as text and loads none of them, so it needs no ./setup and touches no settings file.
import { describe, expect, test } from 'bun:test'
import { ABSOLUTE, RULE_IDS, buildGraph, cycles, differences, measure, newBreaks, readBaseline, runtimeImports } from './graph-lib'

describe('the arch-graph gate', () => {
  const graph = buildGraph()
  const measured = measure(graph)

  // A rule at 0 would pass on a scan that found nothing, or that no longer finds the file it is about.
  test('the scan reads the app, the guard and the pages', () => {
    expect(graph.size).toBeGreaterThan(100)
    for (const file of ['settings-app/server.ts', 'settings-app/lib/store.ts', 'settings-app/hooks/guard.ts', 'settings-app/hooks/guard-rules.ts']) {
      expect(graph.has(file)).toBe(true)
    }
    expect([...graph.keys()].some(f => f.startsWith('settings-app/web/src/app/'))).toBe(true)
    expect(graph.get('settings-app/hooks/guard.ts')!.some(e => e.to === 'node:fs')).toBe(true)
  })

  test('every rule is as baseline.graph.json says', () => {
    const baseline = readBaseline()
    const unknown = Object.keys(baseline).filter(k => k !== '//' && !(RULE_IDS as string[]).includes(k))
    expect(unknown.map(k => `${k}: in baseline.graph.json but no rule measures it; remove it`)).toEqual([])
    expect(RULE_IDS.flatMap(id => differences(id, baseline[id], measured[id]))).toEqual([])
  })
})

describe('what the gate counts as a load', () => {
  test('imports used only as types are not loads; values, re-exports, import() and side effects are', () => {
    const text = [
      "import type { A } from './type-only'",
      "import { type B } from './inline-type-only'",
      "import { C } from './used-as-type'",
      "import * as z from 'zod'",
      "import { D } from './value'",
      "import './side-effect'",
      "export { E } from './re-export'",
      "export type { F } from './type-re-export'",
      'const x: C = D as z.output<typeof D>',
      "const later = () => import('./dynamic')",
    ].join('\n')
    expect(runtimeImports(text).sort()).toEqual(['./dynamic', './re-export', './side-effect', './value'])
  })

  // Today the absolute rules read 0, so only a planted edge shows their checks can fire at all.
  test('a planted edge outside the rules is counted, and one the rules allow is not', () => {
    const planted = new Map([...buildGraph()].map(([file, edges]) => [file, [...edges]]))
    const plant = (file: string, ...edges: { to: string; local: boolean }[]) => planted.get(file)!.push(...edges)
    plant('settings-app/hooks/guard.ts',
      { to: 'zod', local: false }, { to: 'settings-app/lib/store.ts', local: true }, { to: 'settings-app/hooks/guard-rules.ts', local: true })
    plant('settings-app/lib/notices.ts', { to: 'settings-app/routes/app.ts', local: true }, { to: 'settings-app/server.ts', local: true })
    plant('settings-app/web/src/app/core/i18n/bot.ts',
      { to: 'settings-app/lib/contract/app.ts', local: true }, { to: 'settings-app/hooks/guard-rules.ts', local: true })
    const m = measure(planted)
    expect(m.guardImports.items).toEqual(['settings-app/hooks/guard.ts: settings-app/lib/store.ts', 'settings-app/hooks/guard.ts: zod'])
    expect(m.libImportsOuter.items).toEqual(['settings-app/lib/notices.ts: settings-app/routes/app.ts, settings-app/server.ts'])
    expect(m.webOutsideContract.items).toContain('settings-app/web/src/app/core/i18n/bot.ts: settings-app/hooks/guard-rules.ts')
    expect(m.webOutsideContract.count).toBe(measure(buildGraph()).webOutsideContract.count + 1)
  })

  test('cycles finds each group of files that load each other, a file that loads itself, and nothing else', () => {
    const graph = new Map([
      ['a', ['b']], ['b', ['a', 'c']], ['c', []],
      ['x', ['y']], ['y', ['z']], ['z', ['x', 'outside']],
      ['self', ['self']],
      ['chain1', ['chain2']], ['chain2', ['c']],
    ])
    expect(cycles(graph)).toEqual([['a', 'b'], ['self'], ['x', 'y', 'z']])
    expect(cycles(new Map([['a', ['b']], ['b', []]]))).toEqual([])
  })
})

describe('how the gate compares a rule with its baseline', () => {
  const rule = (...items: string[]) => ({ count: items.length, items })

  test('the same list passes, in any order the file was written', () => {
    expect(differences('storeFanIn', rule('b.ts', 'a.ts'), rule('a.ts', 'b.ts'))).toEqual([])
  })

  test('a higher number fails, names the new file and says the baseline only shrinks', () => {
    const out = differences('storeFanIn', rule('a.ts'), rule('a.ts', 'b.ts'))
    expect(out[0]).toContain('Today 2, the baseline says 1.')
    expect(out).toContain('  new:  b.ts')
    expect(out.join('\n')).toContain('do not raise the baseline')
    expect(out.join('\n')).toContain('Lower numbers must be written into tests/arch/baseline.graph.json in the same commit')
  })

  test('a lower number fails until it is written into the baseline', () => {
    const out = differences('storeFanIn', rule('a.ts', 'b.ts'), rule('a.ts'))
    expect(out[0]).toContain('Today 1, the baseline says 2.')
    expect(out).toContain('  gone: b.ts')
    expect(out.join('\n')).not.toContain('do not raise')
    expect(out.join('\n')).toContain('Lower numbers must be written into tests/arch/baseline.graph.json in the same commit')
  })

  test('one break fixed and another added at the same number still fails', () => {
    const out = differences('storeFanIn', rule('a.ts', 'b.ts'), rule('a.ts', 'c.ts'))
    expect(out).toContain('  new:  c.ts')
    expect(out).toContain('  gone: b.ts')
  })

  test('a file taking fewer names, or a cycle through fewer files, is progress and not a new break', () => {
    const readers = rule('a.ts: readConfig, writeConfig')
    expect(newBreaks(readers, rule('a.ts: readConfig'))).toEqual([])
    expect(newBreaks(readers, rule('a.ts: CONFIG_FILE'))).toEqual(['a.ts: CONFIG_FILE'])
    const loop = rule('a.ts + b.ts + c.ts')
    expect(newBreaks(loop, rule('a.ts + b.ts'))).toEqual([])
    expect(newBreaks(loop, rule('a.ts + d.ts'))).toEqual(['a.ts + d.ts'])
    expect(differences('cycles', loop, rule('a.ts + b.ts'))).toContain('  now:  a.ts + b.ts')
  })

  test('a rule at 0 is absolute, and an absolute rule cannot be raised in the file', () => {
    const out = differences('libImportsOuter', rule(), rule('lib/x.ts: routes/y.ts'))
    expect(out).toContain('  new:  lib/x.ts: routes/y.ts')
    expect(out.join('\n')).toContain('A rule whose baseline is 0 is absolute')
    expect(ABSOLUTE).toEqual(['guardImports', 'libImportsOuter'])
    const raised = rule('settings-app/hooks/guard.ts: zod')
    expect(differences('guardImports', raised, raised)[0]).toContain('the plan makes this rule absolute')
  })

  test('a baseline whose number is not the length of its list, or a missing rule, fails', () => {
    expect(differences('cycles', { count: 2, items: ['a + b'] }, rule('a + b'))[0]).toContain('the baseline says 2 but lists 1 items')
    expect(differences('cycles', undefined, rule())[0]).toContain('has no entry for this rule')
  })
})
