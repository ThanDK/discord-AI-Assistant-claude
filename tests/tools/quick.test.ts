// The everyday check (scripts/quick.ts): which tests a changed file reaches. It is what a builder trusts
// between two changes, so one miss is a fault: a test that depends on a file must run when that file changes.
// Imports show most of it. The rest, a file read by path or a program that is started, is in tests/reads.json,
// where a row can be a test's or a source file's. The last tests here fail when a file a test reaches names a
// file of the project that neither its imports nor its row cover, or starts a program nobody has placed.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DOC_TESTS, isDoc } from '../../scripts/ci/docs-only'
import { covered, dependsOn, importGraph, importsOf, matches, pathsNamed, projectFiles, readReads, select, startsProgram } from '../../scripts/quick'

const ROOT = resolve(import.meta.dir, '..', '..')
const files = projectFiles(ROOT)
const known = new Set(files)
const graph = importGraph(ROOT, files)
const reads = readReads(ROOT)
const tests = files.filter(f => /^tests\/.+\.test\.ts$/.test(f))
const pick = (...changed: string[]) => select(changed, files, graph, reads)
// Every code file some test depends on: tests, their helpers and the source they load or start.
const reachedByTests = [...new Set(tests.flatMap(t => [...dependsOn(t, files, graph, reads).files]))].filter(f => graph.has(f)).sort()
const selects = (changed: string, ...wanted: string[]) => { const got = pick(changed).tests; for (const t of wanted) expect(`${changed} -> ${t}: ${got.has(t)}`).toBe(`${changed} -> ${t}: true`) }

describe('which tests a change reaches', () => {
  test('a test file that changed runs, and nothing else has to', () => {
    const s = pick('tests/settings/slash.test.ts')
    expect([...s.tests.keys()]).toEqual(['tests/settings/slash.test.ts'])
    expect(s.all).toBe(false)
  })

  test('a test runs when a file it imports changed', () => {
    selects('settings-app/lib/slash.ts', 'tests/settings/slash.test.ts')
    expect(pick('settings-app/lib/slash.ts').all).toBe(false)
  })

  test('a test runs when a file it reads by path changed: the bot\'s steps, a document, a script it starts', () => {
    selects('bot/.claude/progress-record.md', 'tests/settings/progress-steps.test.ts')
    selects('docs/TESTING.md', 'tests/tools/docs.test.ts')
    selects('discord-bot.ps1', 'tests/settings/cli-safe.test.ts', 'tests/settings/config-dir.test.ts', 'tests/tools/guard-check.test.ts')
    selects('settings-app/hooks/guard.ts', 'tests/settings/guard-roles.test.ts')
  })

  // A reader found these three missing on 2026-11-15: the program was started by the app's own code, not by
  // the test, and the path was a constant from another file. A source file has a row for that now.
  test('a test runs when the app it loads starts the changed file as a program', () => {
    // settings-app/lib/roles/check.ts runs the real guard for the rights check.
    selects('settings-app/hooks/guard.ts', 'tests/settings/rights-check.test.ts')
    // The real app, started by the fixture, runs discord-bot.ps1 for its state.
    selects('discord-bot.ps1', 'tests/settings/web-contract.test.ts', 'tests/settings/server-routes.test.ts')
    // rooms-page.test.ts reads the server and its routes as text, through a constant.
    selects('settings-app/server.ts', 'tests/settings/rooms-page.test.ts')
    selects(files.find(f => f.startsWith('settings-app/routes/'))!, 'tests/settings/rooms-page.test.ts', 'tests/settings/server-routes.test.ts')
  })

  test('a test that starts a program runs when a file that program loads changed', () => {
    const fromTest = new Set<string>()
    for (const todo = ['tests/settings/server-routes.test.ts']; todo.length;) { const f = todo.pop()!; if (!fromTest.has(f)) { fromTest.add(f); todo.push(...(graph.get(f) ?? [])) } }
    const app = dependsOn('settings-app/server.ts', files, graph, { ...reads, reads: {} }).files
    const onlyThroughTheApp = [...app].filter(f => !fromTest.has(f))
    expect(onlyThroughTheApp.length).toBeGreaterThan(0)
    for (const file of onlyThroughTheApp) selects(file, 'tests/settings/server-routes.test.ts')
  })

  test('a file that was deleted or moved away still reaches the tests whose row names its place', () => {
    expect(known.has('bot/.claude/gone.md')).toBe(false)
    selects('bot/.claude/gone.md', 'tests/settings/progress-steps.test.ts')
  })

  test('every test runs for a file that can change any of them, and for one no rule places', () => {
    const packages = pick('package.json')
    expect(packages.all).toBe(true)
    expect(packages.everything).toEqual(['package.json'])
    const stray = pick('settings-app/lib/slash.ts', 'somewhere/new.xyz')
    expect(stray.all).toBe(true)
    expect(stray.unplaced).toEqual(['somewhere/new.xyz'])
  })

  test('a check this command does not run is named, also for a file that check only reaches through others', () => {
    const named = (changed: string, word: string) => expect(`${changed}: ${[...pick(changed).notChecked.keys()].some(k => k.includes(word))}`).toBe(`${changed}: true`)
    const page = files.find(f => f.startsWith('settings-app/web/src/') && f.endsWith('.ts'))!
    named(page, 'bun run look')
    expect(pick(page).all).toBe(false)
    selects(page, 'tests/settings/web-rules.test.ts')
    named('settings-app/hooks/guard.ts', 'bun tests/guard-test.ts')
    // The preview the browser checks start, and the app behind it.
    named('tests/web-fixture.ts', 'bun run look')
    named('settings-app/server.ts', 'bun run flow')
    named('tests/pool.ts', 'bun tests/guard-test.ts')
    named('tests/bundle-attack-test.ps1', '-Gate zip')
  })

  test('imports are followed in every form a file writes them', () => {
    const has = new Set(['a/b.ts', 'a/c/index.ts', 'a/d.json', 'e.ts', 'a/f.ts'])
    const text = `import { x } from './b'\nimport './c'\nconst d = require('./d.json')\nconst e = await import('../e')\nexport { f } from "./f.js"\nimport { z } from 'zod'\nimport gone from './gone'`
    expect(importsOf('a/x.ts', text, has).sort()).toEqual(['a/b.ts', 'a/c/index.ts', 'a/d.json', 'a/f.ts', 'e.ts'])
  })

  test('a path is seen in a string, in join() and resolve(), and through a constant made by them', () => {
    const all = ['settings-app/server.ts', 'settings-app/routes/app.ts', 'discord-bot.ps1', 'tests/settings/x.test.ts', 'tests/web-fixture.ts', 'settings-app/web/src/a/page.ts', 'settings-app/web/src/a/page.html']
    const text = `const SRC = resolve(import.meta.dir, '..', '..', 'settings-app')\nconst a = join(SRC, 'server.ts')\nconst R = join(SRC, 'routes')\nrun(join(ROOT, 'discord-bot.ps1'))\nconst helper = '../web-fixture.ts'\nconst far = join(SRC, name)`
    // `join(SRC, name)` names nothing it can follow: that is the limit, and why such a test's row is written by hand.
    expect(pathsNamed('tests/settings/x.test.ts', text, all)).toEqual(['discord-bot.ps1', 'settings-app/routes', 'settings-app/server.ts', 'tests/web-fixture.ts'])
    // A page names its own template beside it: one unit, not a file read from elsewhere.
    expect(pathsNamed('settings-app/web/src/a/page.ts', `templateUrl: './page.html'`, all)).toEqual([])
  })
})

describe('tests/reads.json', () => {
  test('every row is a file that is there, and every pattern still finds a file', () => {
    const problems: string[] = []
    for (const [name, patterns] of Object.entries(reads.reads)) {
      if (!known.has(name)) problems.push(`${name}: no such file`)
      for (const p of patterns) if (!files.some(f => matches(p, f))) problems.push(`${name}: ${p} finds no file`)
    }
    for (const name of [...Object.keys(reads.inputsOnly), ...Object.keys(reads.startsOutside)]) if (!known.has(name)) problems.push(`${name}: no such file`)
    for (const p of reads.everything) if (!files.some(f => matches(p, f))) problems.push(`everything: ${p} finds no file`)
    expect(problems).toEqual([])
  })

  test('a file of the project that a test, a helper or the source it reaches names is covered by an import or by a row', () => {
    const problems: string[] = []
    for (const file of reachedByTests) {
      if (reads.inputsOnly[file]) continue
      const d = dependsOn(file, files, graph, reads)
      const patterns = [...d.patterns, ...reads.everything]
      for (const p of pathsNamed(file, readFileSync(join(ROOT, file), 'utf8'), files)) {
        if (reads.madeUpNames.includes(p)) continue
        // The app's own data, which every test points at a temp folder: only in the app's code, never in a test.
        if (file.startsWith('settings-app/') && reads.appData.includes(p)) continue
        if (!covered(p, !known.has(p), d.files, patterns)) problems.push(`${file} names ${p}: add it to the file's row in tests/reads.json`)
      }
    }
    expect(problems).toEqual([])
  })

  // The path of a program is often a constant from another file, which reading the text does not find. So a
  // helper or a source file that starts any program says what: a row, or a word in "startsOutside".
  test('a helper or a source file that starts a program has a row, or says that it starts none of the project\'s', () => {
    const problems: string[] = []
    for (const file of reachedByTests) {
      if (tests.includes(file) || !startsProgram(readFileSync(join(ROOT, file), 'utf8'))) continue
      if (!reads.reads[file]?.length && !reads.startsOutside[file]) problems.push(`${file} starts a program: give it a row in tests/reads.json, or a line in "startsOutside"`)
    }
    expect(problems).toEqual([])
    expect(startsProgram(`Bun.spawnSync(['git'])`)).toBe(true)
    expect(startsProgram(`const p = spawn (cmd)`)).toBe(true)
    expect(startsProgram(`// respawn the worker`)).toBe(false)
  })

  test('a test that reads documents is among the tests a push of documents runs', () => {
    const named = DOC_TESTS.map(t => t.replace(/^\.\//, ''))
    for (const [name, patterns] of Object.entries(reads.reads)) {
      if (tests.includes(name) && patterns.some(p => p.startsWith('docs/') || isDoc(p))) expect(`${name}: ${named.includes(name)}`).toBe(`${name}: true`)
    }
    // This file depends on which files there are under docs/: a new document with the name of some test's
    // made-up path would fail the test above this one.
    expect(named).toContain('tests/tools/quick.test.ts')
  })
})
