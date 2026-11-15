// The everyday check (scripts/quick.ts): which tests a changed file reaches. It is what a builder trusts
// between two changes, so one miss is a fault: a test that depends on a file must run when that file changes.
// Imports show most of it. The rest, a file a test reads by path or a program it starts, is in tests/reads.json,
// and the last tests here fail when a test names a file of the project that neither covers.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DOC_TESTS, isDoc } from '../../scripts/ci/docs-only'
import { covered, importGraph, importsOf, matches, pathsNamed, projectFiles, reach, readClosure, readReads, select } from '../../scripts/quick'

const ROOT = resolve(import.meta.dir, '..', '..')
const files = projectFiles(ROOT)
const known = new Set(files)
const graph = importGraph(ROOT, files)
const reads = readReads(ROOT)
const tests = files.filter(f => /^tests\/.+\.test\.ts$/.test(f))
const pick = (...changed: string[]) => select(changed, files, graph, reads)

describe('which tests a change reaches', () => {
  test('a test file that changed runs, and nothing else has to', () => {
    const s = pick('tests/settings/slash.test.ts')
    expect([...s.tests.keys()]).toEqual(['tests/settings/slash.test.ts'])
    expect(s.all).toBe(false)
  })

  test('a test runs when a file it imports changed', () => {
    const s = pick('settings-app/lib/slash.ts')
    expect(s.tests.has('tests/settings/slash.test.ts')).toBe(true)
    expect(s.all).toBe(false)
  })

  test('a test runs when a file it reads by path changed: the bot\'s steps, a document, a script it starts', () => {
    expect(pick('bot/.claude/progress-record.md').tests.has('tests/settings/progress-steps.test.ts')).toBe(true)
    expect(pick('docs/TESTING.md').tests.has('tests/tools/docs.test.ts')).toBe(true)
    const script = pick('discord-bot.ps1').tests
    for (const t of ['tests/settings/cli-safe.test.ts', 'tests/settings/config-dir.test.ts', 'tests/tools/guard-check.test.ts']) expect(`${t}: ${script.has(t)}`).toBe(`${t}: true`)
    expect(pick('settings-app/hooks/guard.ts').tests.has('tests/settings/guard-roles.test.ts')).toBe(true)
  })

  test('a test that starts a program runs when a file that program loads changed', () => {
    const fromTest = reach(graph, 'tests/settings/server-routes.test.ts')
    const onlyThroughTheApp = [...reach(graph, 'settings-app/server.ts')].filter(f => !fromTest.has(f))
    expect(onlyThroughTheApp.length).toBeGreaterThan(0)
    for (const file of onlyThroughTheApp) expect(`${file}: ${pick(file).tests.has('tests/settings/server-routes.test.ts')}`).toBe(`${file}: true`)
  })

  test('a file that was deleted or moved away still reaches the tests whose row names its place', () => {
    expect(known.has('bot/.claude/gone.md')).toBe(false)
    expect(pick('bot/.claude/gone.md').tests.has('tests/settings/progress-steps.test.ts')).toBe(true)
  })

  test('every test runs for a file that can change any of them, and for one no rule places', () => {
    const packages = pick('package.json')
    expect(packages.all).toBe(true)
    expect(packages.everything).toEqual(['package.json'])
    const stray = pick('settings-app/lib/slash.ts', 'somewhere/new.xyz')
    expect(stray.all).toBe(true)
    expect(stray.unplaced).toEqual(['somewhere/new.xyz'])
  })

  test('a check this command does not run is named, and the tests it can run still run', () => {
    const page = files.find(f => f.startsWith('settings-app/web/src/') && f.endsWith('.ts'))!
    const s = pick(page)
    expect(s.all).toBe(false)
    expect([...s.notChecked.keys()].some(k => k.includes('bun run look'))).toBe(true)
    expect(s.tests.has('tests/settings/web-rules.test.ts')).toBe(true)
    expect([...pick('settings-app/hooks/guard.ts').notChecked.keys()].some(k => k.includes('bun tests/guard-test.ts'))).toBe(true)
  })

  test('imports are followed in every form a file writes them', () => {
    const has = new Set(['a/b.ts', 'a/c/index.ts', 'a/d.json', 'e.ts', 'a/f.ts'])
    const text = `import { x } from './b'\nimport './c'\nconst d = require('./d.json')\nconst e = await import('../e')\nexport { f } from "./f.js"\nimport { z } from 'zod'\nimport gone from './gone'`
    expect(importsOf('a/x.ts', text, has).sort()).toEqual(['a/b.ts', 'a/c/index.ts', 'a/d.json', 'a/f.ts', 'e.ts'])
  })
})

describe('tests/reads.json', () => {
  test('every row is a test that is there, and every pattern still finds a file', () => {
    const problems: string[] = []
    for (const [name, patterns] of Object.entries(reads.reads)) {
      if (!tests.includes(name)) problems.push(`${name}: no such test`)
      for (const p of patterns) if (!files.some(f => matches(p, f))) problems.push(`${name}: ${p} finds no file`)
    }
    for (const name of Object.keys(reads.inputsOnly)) if (!tests.includes(name)) problems.push(`inputsOnly ${name}: no such test`)
    for (const p of reads.everything) if (!files.some(f => matches(p, f))) problems.push(`everything: ${p} finds no file`)
    expect(problems).toEqual([])
  })

  // A test's own text, and the text of the helpers under tests/ it imports (a helper that starts the app names
  // the app for every test that uses it).
  test('a file of the project a test names is covered by an import or by its row', () => {
    const problems: string[] = []
    for (const t of tests) {
      if (reads.inputsOnly[t]) continue
      const reached = new Set([...reach(graph, t), ...readClosure(t, files, graph, reads)])
      const patterns = [...(reads.reads[t] ?? []), ...reads.everything]
      const named = new Set<string>()
      for (const file of reach(graph, t)) if (file.startsWith('tests/')) for (const p of pathsNamed(file, readFileSync(join(ROOT, file), 'utf8'), files)) named.add(p)
      for (const p of named) {
        if (p === t || reads.madeUpNames.includes(p)) continue
        if (!covered(p, !known.has(p), reached, patterns)) problems.push(`${t} names ${p}: add it to the test's row in tests/reads.json`)
      }
    }
    expect(problems).toEqual([])
  })

  test('a test that reads documents is among the tests a push of documents runs', () => {
    const named = DOC_TESTS.map(t => t.replace(/^\.\//, ''))
    for (const [name, patterns] of Object.entries(reads.reads)) {
      if (patterns.some(p => p.startsWith('docs/') || isDoc(p))) expect(`${name}: ${named.includes(name)}`).toBe(`${name}: true`)
    }
  })
})
