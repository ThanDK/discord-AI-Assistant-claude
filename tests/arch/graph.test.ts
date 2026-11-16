// The arch-graph gate (docs/review/architecture-2026-11-16/PLAN.md section 5, row "arch-graph"; ADR-022). It builds
// the run-time import graph of the settings app (graph-lib.ts) and holds these to baseline.graph.json:
// import cycles (R5), files that take the path or the readers of bot.config.json, or the path of access.json, past
// the settings gate (R3, stage S4), files that load lib/store.ts or take its names from a file that passes them on
// (the fan-in ceiling, stage S5), page files that load app code outside the contract or take their types from it
// (R7), contract files that load app code outside it (R1), what the guard loads (R8), lib files that load the routes
// or server.ts (R1), what lib/infra and lib/sources load (R1, R2), and code that reads a file, starts a program or
// reads the environment while its file is imported, also through functions of other files (R6, a number per file).
//
// A number, or the list behind it, that differs from the baseline in either direction fails:
// - higher, or a new item: the change broke the rule, so fix the code; the baseline is never raised.
// - lower: write the lower number into baseline.graph.json in the same commit (bun tests/arch/graph-lib.ts --write),
//   so the numbers only shrink and a fixed break cannot come back unnoticed.
// A rule whose baseline is 0 is absolute. The work ends when every rule is 0 and the baseline file is deleted.
//
// It reads the app's files as text and loads none of them, so it needs no ./setup and touches no settings file. The
// made-up trees below are written to a temp folder of the OS, never into the project.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  ABSOLUTE, LIST_RULE_IDS, RULE_IDS, allDifferences, cycles, differences, importTimeIO, ioDifferences, loadTree,
  measure, newBreaks, parseSource, readBaseline, refusals, runtimeImports, type Edge, type ListRuleId, type Measured, type Rule,
} from './graph-lib'

const temps: string[] = []
afterAll(() => { for (const t of temps) rmSync(t, { recursive: true, force: true }) })
// A made-up tree of app files in a fresh temp folder, read the way the gate reads the real one.
function madeUp(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'arch-graph-'))
  temps.push(root)
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  return measure(loadTree(root))
}

describe('the arch-graph gate', () => {
  const tree = loadTree()
  const measured = measure(tree)

  // A rule at 0 would pass on a scan that found nothing, or that no longer finds the file it is about.
  test('the scan reads the app, the guard and the pages', () => {
    expect(tree.graph.size).toBeGreaterThan(100)
    for (const file of ['settings-app/server.ts', 'settings-app/lib/store.ts', 'settings-app/hooks/guard.ts', 'settings-app/hooks/guard-rules.ts']) {
      expect(tree.graph.has(file)).toBe(true)
    }
    expect([...tree.graph.keys()].some(f => f.startsWith('settings-app/web/src/app/'))).toBe(true)
    expect(tree.graph.get('settings-app/hooks/guard.ts')!.some(e => e.to === 'node:fs')).toBe(true)
    // lib/infra/paths.ts reads the environment at its top: R6 sees the real code, not only made-up code. The guard
    // and server.ts do the same, but they are entry files (no app file loads them), which R6 leaves their I/O.
    expect(measured.importTimeIO.some(h => h.file === 'settings-app/lib/infra/paths.ts')).toBe(true)
    expect(measured.importTimeIO.some(h => h.file === 'settings-app/hooks/guard.ts' || h.file === 'settings-app/server.ts')).toBe(false)
  })

  test('every rule is as baseline.graph.json says', () => {
    const baseline = readBaseline()
    const unknown = Object.keys(baseline).filter(k => k !== '//' && !(RULE_IDS as string[]).includes(k))
    expect(unknown.map(k => `${k}: in baseline.graph.json but no rule measures it; remove it`)).toEqual([])
    expect(allDifferences(baseline, measured)).toEqual([])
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
    const tree = loadTree()
    const planted = new Map([...tree.graph].map(([file, edges]) => [file, [...edges]]))
    const plant = (file: string, ...edges: Edge[]) => planted.set(file, [...planted.get(file) ?? [], ...edges])
    plant('settings-app/hooks/guard.ts',
      { to: 'zod', local: false }, { to: 'settings-app/lib/store.ts', local: true }, { to: 'settings-app/hooks/guard-rules.ts', local: true },
      { to: 'settings-app/lib/settings/meta.ts', local: true, type: true })
    plant('settings-app/lib/notices.ts', { to: 'settings-app/routes/app.ts', local: true }, { to: 'settings-app/server.ts', local: true })
    plant('settings-app/web/src/app/core/i18n/bot.ts',
      { to: 'settings-app/lib/contract/app.ts', local: true }, { to: 'settings-app/hooks/guard-rules.ts', local: true })
    plant('settings-app/lib/infra/planted.ts',
      { to: 'node:fs', local: false }, { to: 'bun:sqlite', local: false }, { to: 'settings-app/lib/infra/paths.ts', local: true },
      { to: 'settings-app/lib/settings/meta.ts', local: true, type: true },
      { to: 'settings-app/lib/store.ts', local: true, line: 4 }, { to: 'zod', local: false, line: 3 })
    plant('settings-app/lib/sources/git/planted.ts',
      { to: 'settings-app/lib/infra/paths.ts', local: true }, { to: 'settings-app/lib/sources/git/options.ts', local: true }, { to: 'node:child_process', local: false },
      { to: 'settings-app/lib/sources/discord/api.ts', local: true })
    plant('settings-app/lib/contract/planted.ts',
      { to: 'zod', local: false }, { to: 'settings-app/lib/contract/app.ts', local: true }, { to: 'settings-app/lib/store.ts', local: true, type: true },
      { to: 'settings-app/lib/settings/meta.ts', local: true })
    const m = measure({ ...tree, graph: planted })
    expect(m.guardImports.items).toEqual(['settings-app/hooks/guard.ts: settings-app/lib/store.ts', 'settings-app/hooks/guard.ts: zod'])
    expect(m.libImportsOuter.items).toEqual(['settings-app/lib/notices.ts: settings-app/routes/app.ts, settings-app/server.ts'])
    expect(m.webOutsideContract.items).toContain('settings-app/web/src/app/core/i18n/bot.ts: settings-app/hooks/guard-rules.ts')
    expect(m.webOutsideContract.count).toBe(measure(tree).webOutsideContract.count + 1)
    expect(m.infraLayer.items).toEqual(['settings-app/lib/infra/planted.ts: settings-app/lib/store.ts, zod'])
    expect(m.infraLayer.at!['settings-app/lib/infra/planted.ts: settings-app/lib/store.ts, zod']).toBe('settings-app/lib/infra/planted.ts:4, settings-app/lib/infra/planted.ts:3')
    expect(m.sourcesLayer.items).toEqual(['settings-app/lib/sources/git/planted.ts: settings-app/lib/sources/discord/api.ts'])
    expect(m.contractOutside.items).toContain('settings-app/lib/contract/planted.ts: settings-app/lib/settings/meta.ts')
    expect(m.contractOutside.count).toBe(measure(tree).contractOutside.count + 1)
  })

  // Since S1 the cycles rule reads 0 as well. The import that made lib/workspaces.ts load lib/botctl.ts, put back
  // alone (the edges above would join it into one larger cycle through the routes).
  test('a planted import back from lib/workspaces.ts to lib/botctl.ts is a cycle again', () => {
    const tree = loadTree()
    expect(measure(tree).cycles.items).toEqual([])
    const planted = new Map([...tree.graph].map(([file, edges]) => [file, [...edges]]))
    planted.set('settings-app/lib/workspaces.ts', [...planted.get('settings-app/lib/workspaces.ts')!, { to: 'settings-app/lib/botctl.ts', local: true }])
    expect(measure({ ...tree, graph: planted }).cycles.items).toEqual(['settings-app/lib/botctl.ts + settings-app/lib/workspaces.ts'])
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

// The rules that need the files' text, on a made-up tree written to a temp folder: real resolution, real parse.
describe('the rules that read the text, on a made-up tree', () => {
  const page = 'settings-app/web/src/app/page.ts'
  const m: Measured = madeUp({
    // CONFIG_FILE has moved to infra/paths; store.ts passes it on.
    'settings-app/lib/store.ts': "export { CONFIG_FILE } from './infra/paths'\nexport function readConfig() { return 1 }\nexport const other = 2\n",
    'settings-app/lib/infra/paths.ts': "import { readFileSync } from 'node:fs'\nexport const CONFIG_FILE = 'bot.config.json'\nexport const TEXT = readFileSync(CONFIG_FILE, 'utf8')\nexport const ROOT = process.env.SETTINGS_ROOT ?? '.'\nexport const later = () => process.env.LATER\n",
    'settings-app/lib/infra/bad.ts': "import { other } from '../store'\nimport * as z from 'zod'\nexport const x = [other, z]\n",
    'settings-app/lib/a.ts': "import { CONFIG_FILE } from './infra/paths'\nexport const a = CONFIG_FILE\n",
    'settings-app/lib/b.ts': "import { readConfig, other } from './store'\nexport const b = () => readConfig() + other\n",
    'settings-app/lib/c.ts': "import { other } from './store'\nexport const c = other\nexport type Y = number\n",
    'settings-app/lib/types.ts': 'export type X = number\n',
    'settings-app/lib/contract/roles.ts': "import { other } from '../store'\nimport type { X } from '../types'\nexport const r: X = other\n",
    'settings-app/lib/contract/app.ts': "import { r } from './roles'\nexport const app = r\n",
    'settings-app/lib/sources/git/options.ts': "import { CONFIG_FILE } from '../../infra/paths'\nimport { r } from '../discord/api'\nimport { o } from './more'\nexport const g = [CONFIG_FILE, r, o]\n",
    'settings-app/lib/sources/git/more.ts': 'export const o = 1\n',
    'settings-app/lib/sources/discord/api.ts': 'export const r = 1\n',
    [page]: "import { c, type Y } from '../../../lib/c'\nimport type { X } from '../../../lib/types'\nimport type { app } from '../../../lib/contract/app'\nexport const p: X | Y = c\nexport type A = typeof app\n",
  })

  test('raw settings readers follow the name to whichever module exports it, not one path', () => {
    expect(m.rawSettingsReaders.items).toEqual([
      'settings-app/lib/a.ts: CONFIG_FILE',
      'settings-app/lib/b.ts: readConfig',
      'settings-app/lib/sources/git/options.ts: CONFIG_FILE',
      'settings-app/lib/store.ts: CONFIG_FILE',
    ])
    expect(m.rawSettingsReaders.at!['settings-app/lib/b.ts: readConfig']).toBe('settings-app/lib/b.ts:1')
  })

  test('a page that takes a type from outside the contract is counted, also beside a load; the contract is not', () => {
    expect(m.webTypeOutsideContract.items).toEqual([`${page}: settings-app/lib/c.ts, settings-app/lib/types.ts`])
    expect(m.webOutsideContract.items).toEqual([`${page}: settings-app/lib/c.ts`])
  })

  test('a contract file that loads app code outside the contract is counted; a type from outside or the contract itself is not', () => {
    expect(m.contractOutside.items).toEqual(['settings-app/lib/contract/roles.ts: settings-app/lib/store.ts'])
  })

  test('infra loads only built-ins and infra; sources load only infra and their own folder', () => {
    expect(m.infraLayer.items).toEqual(['settings-app/lib/infra/bad.ts: settings-app/lib/store.ts, zod'])
    expect(m.sourcesLayer.items).toEqual(['settings-app/lib/sources/git/options.ts: settings-app/lib/sources/discord/api.ts'])
  })

  test('code at the top of a file that reads a file or the environment is counted with its line, a function body is not', () => {
    expect(m.importTimeIO).toEqual([
      { file: 'settings-app/lib/infra/paths.ts', line: 3, what: 'readFileSync (node:fs)' },
      { file: 'settings-app/lib/infra/paths.ts', line: 4, what: 'process.env.SETTINGS_ROOT' },
    ])
    expect(m.cycles.items).toEqual([])
  })
})

describe('R6: what runs when a file is imported', () => {
  const hits = (code: string) => importTimeIO(parseSource('x.ts', code)).map(h => `${h.line} ${h.what}`)

  test('a node:fs call, a Bun file or program call and an environment read at the top count', () => {
    expect(hits([
      "import { readFileSync, existsSync } from 'node:fs'",
      "import * as fs from 'fs'",
      "const a = readFileSync('x', 'utf8')",
      "const b = fs.promises.readFile('x')",
      "const c = Bun.file('x')",
      "Bun.spawnSync(['git'])",
      'if (process.env.X === "1") existsSync("y")',
      'const { Y } = process.env',
      "const z = process.env['Z'] ?? Bun.env.W",
    ].join('\n'))).toEqual([
      '3 readFileSync (node:fs)', '4 fs.promises.readFile (node:fs)', '5 Bun.file', '6 Bun.spawnSync',
      '7 process.env.X', '7 existsSync (node:fs)', '8 process.env', '9 process.env.Z', '9 Bun.env.W',
    ])
  })

  test('a program started through node:child_process counts, by each of its calls, also under another name', () => {
    expect(hits([
      "import { spawnSync, execSync as run, ChildProcess } from 'node:child_process'",
      "import * as cp from 'child_process'",
      "spawnSync('icacls.exe', ['x'])",
      "run('dir')",
      "cp.execFile('git')",
      'const k = ChildProcess',
      "function f() { return cp.fork('x') }",
      'f()',
    ].join('\n'))).toEqual([
      '3 spawnSync (node:child_process)', '4 run (node:child_process)', '5 cp.execFile (node:child_process)',
      '8 f() of this file, which calls cp.fork (node:child_process)',
    ])
  })

  test('a call of a function of the same file that does it counts, also through other functions of the file', () => {
    expect(hits([
      "import { readFileSync } from 'node:fs'",
      "function load() { return readFileSync('x') }",
      'const env = () => process.env.HOME',
      'function outer() { return load() }',
      'export const L = load()',
      'env()',
      'outer()',
      'function pure() { return 1 }',
      'pure()',
    ].join('\n'))).toEqual([
      '5 load() of this file, which calls readFileSync (node:fs)',
      '6 env() of this file, which calls process.env.HOME',
      '7 outer() of this file, which calls load() of the same file, which calls readFileSync (node:fs)',
    ])
  })

  // lib/botctl.ts: `let exec = SAFE ? dryRunExecutor() : realExecutor`, where only the methods of the object it
  // returns touch files. Calling the factory at the top runs none of them.
  test('a function whose I/O sits only in a function, a method or a class it holds does not count when called', () => {
    expect(hits([
      "import { rmSync } from 'node:fs'",
      "function factory() { const read = () => rmSync('x'); return { async start() { rmSync('y') }, read } }",
      'function classy() { return class { v = process.env.Y } }',
      "const direct = () => (rmSync('z'), 1)",
      'export const exec = factory()',
      'classy()',
      'direct()',
    ].join('\n'))).toEqual(['7 direct() of this file, which calls rmSync (node:fs)'])
  })

  // A name from another file counts only when that file is read too: the made-up tree below.
  test('the same inside a function, a method, an arrow function or a class body does not count, nor a name from a file not read', () => {
    expect(hits([
      "import { readFileSync } from './my-reader'",
      "import { existsSync } from 'node:fs'",
      "function f() { return existsSync('x') }",
      "const g = () => process.env.X",
      "class K { v = process.env.Y; static s = existsSync('z'); m() { return Bun.file('x') } }",
      "export const r = readFileSync('x')",
      'export const h = { m() { return process.env.Z } }',
    ].join('\n'))).toEqual([])
  })
})

// The rules that follow a name rather than a path: a name passed on by another file, under the same name or another,
// and a function imported from another file that reads a file when it is called.
describe('names followed through other files, on a made-up tree', () => {
  const m: Measured = madeUp({
    'settings-app/lib/store.ts': "export function readConfig() { return 1 }\nexport const WORKSPACES_ROOT = 'w'\n",
    'settings-app/lib/infra/paths.ts': "export const ACCESS_FILE = 'access.json'\n",
    'settings-app/lib/infra/json-file.ts': [
      "import { existsSync, readFileSync } from 'node:fs'",
      "export function readJson(f: string) { return existsSync(f) ? readFileSync(f, 'utf8') : '' }",
      "export function readCache(f: string) { try { return readJson(f) } catch { return '' } }",
      'export const pure = (x: number) => x + 1',
    ].join('\n'),
    // store.ts's names passed on: under another name, an import exported again under other names, everything.
    'settings-app/lib/pass.ts': "export { readConfig as rc } from './store'\n",
    'settings-app/lib/pass2.ts': "import { readConfig, WORKSPACES_ROOT } from './store'\nexport { readConfig as rc2, WORKSPACES_ROOT as root }\n",
    'settings-app/lib/pass3.ts': "export * from './pass'\n",
    'settings-app/lib/user.ts': "import { rc } from './pass'\nexport const u = () => rc()\n",
    'settings-app/lib/user2.ts': "import { root } from './pass2'\nexport const u2 = root\n",
    'settings-app/lib/user3.ts': "import * as p from './pass3'\nexport const u3 = () => p.rc()\n",
    'settings-app/lib/access.ts': "import { ACCESS_FILE as A } from './infra/paths'\nexport const a = A\n",
    // R6: calls at the top of functions imported from other files.
    'settings-app/lib/loader.ts': "import { readJson } from './infra/json-file'\nexport function load() { return readJson('z') }\n",
    'settings-app/lib/again.ts': "export { readCache as again } from './infra/json-file'\n",
    'settings-app/lib/boot.ts': [
      "import { readCache as cache, pure } from './infra/json-file'",
      "import * as jf from './infra/json-file'",
      "import { load } from './loader'",
      "import { again } from './again'",
      "export const a = cache('x')",
      "export const b = jf.readJson('y')",
      'export const c = load()',
      "export const d = again('w')",
      'export const e = pure(1)',
      "export const later = () => cache('z')",
    ].join('\n'),
    // An entry file: outside lib/ and no app file loads it, so its own read at the top is the composition root's
    // (R6), not counted. A lib file nobody loads is still a module, and its read counts.
    'settings-app/lib/lonely.ts': "import { readFileSync } from 'node:fs'\nexport const l = readFileSync('q')\n",
    'settings-app/server.ts': "import { readFileSync } from 'node:fs'\nimport { a } from './lib/boot'\nexport const s = readFileSync('x') + a\n",
  })

  test('a file that takes a name of lib/store.ts from a file that passes it on is counted like one that loads it', () => {
    expect(m.storeFanIn.items).toEqual(['pass', 'pass2', 'pass3', 'user', 'user2', 'user3'].map(f => `settings-app/lib/${f}.ts`))
    expect(m.storeFanIn.at!['settings-app/lib/user2.ts']).toBe('settings-app/lib/user2.ts:1 (through settings-app/lib/pass2.ts)')
    expect(m.storeFanIn.at!['settings-app/lib/pass.ts']).toBe('settings-app/lib/pass.ts:1')
  })

  test('a raw settings name passed on under another name is followed, and so are its importers', () => {
    expect(m.rawSettingsReaders.items).toEqual([
      'settings-app/lib/pass.ts: readConfig',
      'settings-app/lib/pass2.ts: readConfig',
      'settings-app/lib/pass3.ts: export *',
      'settings-app/lib/user.ts: rc',
      'settings-app/lib/user3.ts: * as p',
    ])
  })

  test('a file that takes ACCESS_FILE is counted, under any name', () => {
    expect(m.accessFileReaders.items).toEqual(['settings-app/lib/access.ts: ACCESS_FILE'])
  })

  test('R6: a call at the top of a function imported from another file that reads a file counts, through any number of files', () => {
    expect(m.importTimeIO.filter(h => h.file === 'settings-app/lib/boot.ts').map(h => `${h.line} ${h.what}`)).toEqual([
      '5 readCache() of settings-app/lib/infra/json-file.ts, which calls readJson() of the same file, which calls existsSync (node:fs)',
      '6 readJson() of settings-app/lib/infra/json-file.ts, which calls existsSync (node:fs)',
      '7 load() of settings-app/lib/loader.ts, which calls readJson() of settings-app/lib/infra/json-file.ts, which calls existsSync (node:fs)',
      '8 readCache() of settings-app/lib/infra/json-file.ts, which calls readJson() of the same file, which calls existsSync (node:fs)',
    ])
    expect(m.importTimeIO.filter(h => h.file !== 'settings-app/lib/lonely.ts').map(h => h.file)).toEqual(['settings-app/lib/boot.ts', 'settings-app/lib/boot.ts', 'settings-app/lib/boot.ts', 'settings-app/lib/boot.ts'])
  })

  test('R6: an entry file, outside lib/ and loaded by no app file, may read at its top; a lib file counts even when nothing loads it', () => {
    expect(m.importTimeIO.some(h => h.file === 'settings-app/server.ts')).toBe(false)
    expect(m.importTimeIO.some(h => h.file === 'settings-app/lib/boot.ts')).toBe(true)
    expect(m.importTimeIO.filter(h => h.file === 'settings-app/lib/lonely.ts').length).toBe(1)
  })
})

describe('how the gate compares a rule with its baseline', () => {
  const rule = (...items: string[]) => ({ count: items.length, items })

  test('the same list passes, in any order the file was written', () => {
    expect(differences('storeFanIn', rule('b.ts', 'a.ts'), rule('a.ts', 'b.ts'))).toEqual([])
  })

  test('a higher number fails, names the new file and where it is, and says the baseline only shrinks', () => {
    const out = differences('storeFanIn', rule('a.ts'), { ...rule('a.ts', 'b.ts'), at: { 'b.ts': 'b.ts:7' } })
    expect(out[0]).toContain('Today 2, the baseline says 1.')
    expect(out).toContain('  new:  b.ts  (b.ts:7)')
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
    expect(ABSOLUTE).toEqual(['cycles', 'guardImports', 'libImportsOuter', 'infraLayer', 'sourcesLayer'])
    for (const id of ['cycles', 'guardImports', 'infraLayer', 'sourcesLayer'] as const) {
      const raised = rule('settings-app/lib/infra/x.ts: zod')
      expect(differences(id, raised, raised)[0]).toContain('the plan makes this rule absolute')
    }
  })

  test('a baseline whose number is not the length of its list, or a missing rule, fails and says how to add it', () => {
    expect(differences('cycles', { count: 2, items: ['a + b'] }, rule('a + b'))[0]).toContain('the baseline says 2 but lists 1 items')
    const missing = differences('webTypeOutsideContract', undefined, rule())[0]
    expect(missing).toContain('has no entry for this rule')
    expect(missing).toContain('bun tests/arch/graph-lib.ts --add-missing')
  })
})

describe('how importTimeIO compares its numbers per file', () => {
  const hit = (file: string, line: number) => ({ file, line, what: 'process.env.X' })
  const counts = (files: Record<string, number>) => ({ count: Object.values(files).reduce((a, b) => a + b, 0), files })

  test('the same number in each file passes', () => {
    expect(ioDifferences(counts({ 'a.ts': 2 }), [hit('a.ts', 1), hit('a.ts', 5)])).toEqual([])
  })

  test('a file that went up, or a new file, fails with file:line of each hit and says to fix the code', () => {
    const out = ioDifferences(counts({ 'a.ts': 1 }), [hit('a.ts', 1), hit('a.ts', 5), hit('b.ts', 2)]).join('\n')
    for (const part of ['up:   a.ts: baseline 1, now 2', 'a.ts:5 process.env.X', 'up:   b.ts: baseline 0, now 1', 'b.ts:2', 'do not raise the baseline']) expect(out).toContain(part)
  })

  test('a file that went down fails until the lower number is written', () => {
    const out = ioDifferences(counts({ 'a.ts': 2 }), [hit('a.ts', 1)]).join('\n')
    expect(out).toContain('down: a.ts: baseline 2, now 1')
    expect(out).toContain('bun tests/arch/graph-lib.ts --write')
    expect(out).not.toContain('do not raise')
  })

  test('a missing entry, a total that is not the sum, or a file at 0 fails', () => {
    expect(ioDifferences(undefined, [])[0]).toContain('--add-missing')
    expect(ioDifferences({ count: 3, files: { 'a.ts': 2 } }, [hit('a.ts', 1), hit('a.ts', 2)])[0]).toContain('add up to 2')
    expect(ioDifferences({ count: 0, files: { 'a.ts': 0 } }, [])[0]).toContain('a file holds a whole number above 0')
  })
})

describe('what --write takes', () => {
  const empty = (): Measured => ({
    ...Object.fromEntries(LIST_RULE_IDS.map(id => [id, { count: 0, items: [] as string[] }])) as Record<ListRuleId, Rule>,
    importTimeIO: [],
  })
  const full = () => ({ ...Object.fromEntries(LIST_RULE_IDS.map(id => [id, { count: 0, items: [] }])), importTimeIO: { count: 0, files: {} } })

  test('lower numbers only: a rule with no entry, a new item or a file that went up is refused', () => {
    expect(refusals(full(), empty())).toEqual([])
    expect(refusals({ ...full(), webTypeOutsideContract: undefined }, empty())).toEqual(['webTypeOutsideContract has no entry'])
    const fewer = { ...full(), storeFanIn: { count: 2, items: ['a.ts', 'b.ts'] }, importTimeIO: { count: 2, files: { 'a.ts': 2 } } }
    const now = { ...empty(), storeFanIn: { count: 1, items: ['a.ts'] }, importTimeIO: [{ file: 'a.ts', line: 1, what: 'Bun.file' }] }
    expect(refusals(fewer, now)).toEqual([])
    const grew = { ...now, storeFanIn: { count: 2, items: ['a.ts', 'c.ts'] }, importTimeIO: [{ file: 'c.ts', line: 1, what: 'Bun.file' }] }
    expect(refusals(fewer, grew)).toEqual(['storeFanIn has something new or went up', 'importTimeIO went up in a file'])
  })
})
