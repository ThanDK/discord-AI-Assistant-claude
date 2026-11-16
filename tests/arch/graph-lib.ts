// The measuring half of the arch-graph gate (docs/review/architecture-2026-11-16/PLAN.md section 5, row "arch-graph";
// ADR-022). graph.test.ts compares what it measures with baseline.graph.json.
//
// It reads the app's files as text and never imports them: an app module run here would read files and the
// environment at import time (lib/infra/paths.ts), and the gate is about which file loads which, not what they do.
//
// Run it alone to see today's numbers against the baseline:
//   bun tests/arch/graph-lib.ts                prints each rule's number and what changed
//   bun tests/arch/graph-lib.ts --write        writes today's numbers into baseline.graph.json, only when nothing is new,
//                                              nothing went up and every rule has an entry
//   bun tests/arch/graph-lib.ts --add-missing  writes the first entry of each rule the file has none for (a rule just
//                                              added to this file), and leaves every other entry as it is
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

export const ROOT = resolve(import.meta.dir, '..', '..')
export const BASELINE_FILE = join(import.meta.dir, 'baseline.graph.json')
const BASELINE_NAME = 'tests/arch/baseline.graph.json'

// The app's own code, as the task of stage S0 names it. Tests, scripts and web/src/main.ts (which only boots the
// pages) are not part of the structure the rules talk about. A .d.ts file holds types only, so nothing of it runs.
const SCANNED = ['lib/**/*.ts', 'routes/**/*.ts', 'server.ts', 'cli/**/*.ts', 'hooks/**/*.ts', 'web/src/app/**/*.ts']

const STORE = 'settings-app/lib/store.ts'
const GUARD = 'settings-app/hooks/guard.ts'
const GUARD_RULES = 'settings-app/hooks/guard-rules.ts'
const WEB = 'settings-app/web/src/'
const WEB_APP = 'settings-app/web/src/app/'
const CONTRACT = 'settings-app/lib/contract/'
const LIB = 'settings-app/lib/'
const INFRA = 'settings-app/lib/infra/'
const SOURCES = 'settings-app/lib/sources/'
// R7: the pages may load the contract, and later each command's own contract.ts (no lib/commands/ folder exists yet).
const WEB_MAY_LOAD = [/^settings-app\/lib\/contract\//, /^settings-app\/lib\/commands\/[^/]+\/contract\.ts$/]
// The raw readers of bot.config.json that stage S4 replaces with the one settings gate.
const RAW_SETTINGS = ['readConfig', 'writeConfig', 'CONFIG_FILE']
// The path of access.json, whose plain keys R3 gives to the settings gate too. It left lib/store.ts for
// lib/infra/paths.ts in stage S1, out of storeFanIn's sight, so it has a rule of its own.
const ACCESS_NAMES = ['ACCESS_FILE']
// R6: the modules whose calls read or write files (any call of node:fs) or start a program (the calls of
// node:child_process named here), and Bun's own calls that do (Bun.file, Bun.write, Bun.spawn, Bun.spawnSync).
const FS_MODULES = new Set(['node:fs', 'fs', 'node:fs/promises', 'fs/promises'])
const CHILD_MODULES = new Set(['node:child_process', 'child_process'])
const CHILD_CALLS = new Set(['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'])
const BUN_IO = /^(?:file|write|spawn\w*)$/
// The modules the infra layer may load besides its own files: what Node and Bun have built in.
const builtIn = (spec: string) => spec.startsWith('node:') || spec === 'bun' || spec.startsWith('bun:')

// Forward slashes on every machine, so the baseline is the same on Windows and on the CI runner. Sorting compares
// code units, not the machine's language, for the same reason.
const posix = (p: string) => p.split(sep).join('/')
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

// One edge per module a file loads: `local` when the import was a relative path, resolved to a file and written
// relative to the repository root; otherwise the bare name as written ('node:fs', 'zod', '@angular/core').
// `type` marks a reach that does not run: `import type`, a name marked `type`, an import whose names are used only as
// types, or import('x').T in a type. Only webTypeOutsideContract counts those; every rule about loads leaves them out.
// `line` is where the import is written, for the messages; the baseline never holds it.
export type Edge = { to: string; local: boolean; type?: boolean; line?: number }
export type Graph = Map<string, Edge[]>
// The scanned files: what each loads and its parsed text. root is where they were read, the repository or a test's
// made-up tree in a temp folder.
export type Tree = { root: string; graph: Graph; parsed: Map<string, ts.SourceFile> }

// trimUnusedImports drops an import whose names are used only as types, which is what Bun does when it runs a .ts
// file and what TypeScript does when it builds the pages. Without it, `import * as z from 'zod'` used only in
// `z.output<...>` (lib/progress-report.ts) would count as a load. `import type` is dropped either way.
const transpiler = new Bun.Transpiler({ loader: 'ts', trimUnusedImports: true })

// What a file's text loads when it runs: static imports, re-exports, import() and require() with a fixed name.
export function runtimeImports(text: string): string[] {
  return [...new Set(transpiler.scanImports(text).map(i => i.path))]
}

export const parseSource = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const lineAt = (sf: ts.SourceFile, n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1

// A relative import that names no file is a broken file, not a graph to measure, so it stops the gate.
function resolveLocal(spec: string, fromFile: string, root: string): string {
  let target: string
  try {
    target = Bun.resolveSync(spec, dirname(join(root, fromFile)))
  } catch (e) {
    throw new Error(`${fromFile}: its import '${spec}' names no file`, { cause: e })
  }
  return posix(relative(root, target))
}

// Every module name the file's text writes, with its line, and whether that place is a type only.
type Spec = { spec: string; line: number; type: boolean }
function specifiersOf(sf: ts.SourceFile): Spec[] {
  const out: Spec[] = []
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause
      const b = c?.namedBindings
      const type = !!c && (c.isTypeOnly || (!!b && ts.isNamedImports(b) && b.elements.some(e => e.isTypeOnly)))
      out.push({ spec: n.moduleSpecifier.text, line: lineAt(sf, n), type })
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.exportClause
      const type = n.isTypeOnly || (!!c && ts.isNamedExports(c) && c.elements.some(e => e.isTypeOnly))
      out.push({ spec: n.moduleSpecifier.text, line: lineAt(sf, n), type })
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteral(n.argument.literal)) {
      out.push({ spec: n.argument.literal.text, line: lineAt(sf, n), type: true })
    } else if (ts.isCallExpression(n) && n.arguments.length && ts.isStringLiteralLike(n.arguments[0])
      && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === 'require'))) {
      out.push({ spec: n.arguments[0].text, line: lineAt(sf, n), type: false })
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out
}

// What one file loads when it runs (Bun's scan), and the app files it reaches only as types (TypeScript's parser).
// A mixed import such as `import { isBuilt, type RoleDef } from '...'` is both: a load and a type reach, so turning
// it into `import type` later lowers the load rule and leaves the type rule as it was.
function edgesOf(file: string, sf: ts.SourceFile, root: string): Edge[] {
  const specs = specifiersOf(sf)
  const runtime = runtimeImports(sf.text)
  const lineOf = (spec: string) => specs.find(s => s.spec === spec)?.line
  const edges: Edge[] = runtime.map(spec => spec.startsWith('.')
    ? { to: resolveLocal(spec, file, root), local: true, line: lineOf(spec) }
    : { to: spec, local: false, line: lineOf(spec) })
  const typed = new Set<string>()
  for (const s of specs) {
    if (!s.spec.startsWith('.') || !(s.type || !runtime.includes(s.spec))) continue
    const to = resolveLocal(s.spec, file, root)
    if (typed.has(to)) continue
    typed.add(to)
    edges.push({ to, local: true, type: true, line: s.line })
  }
  return edges.sort((a, b) => byText(a.to, b.to) || Number(!!a.type) - Number(!!b.type))
}

export function loadTree(root = ROOT): Tree {
  const files = new Set<string>()
  for (const pattern of SCANNED) {
    for (const f of new Bun.Glob(pattern).scanSync({ cwd: join(root, 'settings-app') })) {
      if (!f.endsWith('.d.ts')) files.add(`settings-app/${posix(f)}`)
    }
  }
  const graph: Graph = new Map()
  const parsed = new Map<string, ts.SourceFile>()
  for (const file of [...files].sort(byText)) {
    const sf = parseSource(file, readFileSync(join(root, file), 'utf8'))
    parsed.set(file, sf)
    graph.set(file, edgesOf(file, sf, root))
  }
  return { root, graph, parsed }
}

export const buildGraph = (root = ROOT): Graph => loadTree(root).graph

// Tarjan's strongly connected components over the edges between scanned files. Each group of two or more files
// (or one file that loads itself) is one cycle: every file in it loads, through the others, itself. Sorted, so the
// same graph always gives the same list.
export function cycles(graph: Map<string, string[]>): string[][] {
  let next = 0
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const onStack = new Set<string>()
  const found: string[][] = []
  const visit = (v: string) => {
    index.set(v, next)
    low.set(v, next)
    next++
    stack.push(v)
    onStack.add(v)
    for (const w of graph.get(v) ?? []) {
      if (!graph.has(w)) continue
      if (!index.has(w)) {
        visit(w)
        low.set(v, Math.min(low.get(v)!, low.get(w)!))
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!))
      }
    }
    if (low.get(v) !== index.get(v)) return
    const group: string[] = []
    let w: string
    do {
      w = stack.pop()!
      onStack.delete(w)
      group.push(w)
    } while (w !== v)
    if (group.length > 1 || graph.get(v)!.includes(v)) found.push(group.sort())
  }
  for (const v of [...graph.keys()].sort()) if (!index.has(v)) visit(v)
  return found.sort((a, b) => byText(a[0], b[0]))
}

// The import and export lines of a file that take something from a local module at run time, with the names taken.
// A namespace import, `export *` or `export * as x` reaches every name, so it is written as one of its own.
type Taken = { target: string; names: string[]; line: number }
function takenOf(file: string, sf: ts.SourceFile, root: string): Taken[] {
  const out: Taken[] = []
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) && !ts.isExportDeclaration(st)) continue
    const spec = st.moduleSpecifier
    if (!spec || !ts.isStringLiteral(spec) || !spec.text.startsWith('.')) continue
    const names: string[] = []
    if (ts.isImportDeclaration(st)) {
      const clause = st.importClause
      if (clause?.isTypeOnly) continue
      const bindings = clause?.namedBindings
      if (bindings && ts.isNamespaceImport(bindings)) names.push(`* as ${bindings.name.text}`)
      else if (bindings && ts.isNamedImports(bindings)) for (const el of bindings.elements) if (!el.isTypeOnly) names.push((el.propertyName ?? el.name).text)
    } else {
      if (st.isTypeOnly) continue
      const clause = st.exportClause
      if (!clause) names.push('export *')
      else if (ts.isNamespaceExport(clause)) names.push(`export * as ${clause.name.text}`)
      else for (const el of clause.elements) if (!el.isTypeOnly) names.push((el.propertyName ?? el.name).text)
    }
    out.push({ target: resolveLocal(spec.text, file, root), names, line: lineAt(sf, st) })
  }
  return out
}

// How a file takes names from other app files and passes them on, read once per file for the rules below that follow
// a name rather than a path. `links` is what it passes on: `export { a as b } from './y'` (from a, as b),
// `export * from './y'` (from and as '*'), and a name it imports and exports again with `export { a as b }`.
type Link = { target: string; from: string; as: string }
type Names = {
  imported: Map<string, { target: string; name: string }> // `import { a as b } from './y'`: b -> ./y and a
  spaces: Map<string, string> // `import * as x from './y'`: x -> ./y
  aliases: Map<string, string> // `export { a as b }` with no module: b -> a
  links: Link[]
}
function namesOf(file: string, sf: ts.SourceFile, root: string): Names {
  const out: Names = { imported: new Map(), spaces: new Map(), aliases: new Map(), links: [] }
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.moduleSpecifier.text.startsWith('.')) continue
    const c = st.importClause
    const b = c?.namedBindings
    if (!c || c.isTypeOnly || !b) continue
    const target = resolveLocal(st.moduleSpecifier.text, file, root)
    if (ts.isNamespaceImport(b)) out.spaces.set(b.name.text, target)
    else for (const el of b.elements) if (!el.isTypeOnly) out.imported.set(el.name.text, { target, name: (el.propertyName ?? el.name).text })
  }
  for (const st of sf.statements) {
    if (!ts.isExportDeclaration(st) || st.isTypeOnly) continue
    const spec = st.moduleSpecifier
    const clause = st.exportClause
    if (spec) {
      if (!ts.isStringLiteral(spec) || !spec.text.startsWith('.')) continue
      const target = resolveLocal(spec.text, file, root)
      if (!clause) out.links.push({ target, from: '*', as: '*' })
      else if (ts.isNamedExports(clause)) for (const el of clause.elements) if (!el.isTypeOnly) out.links.push({ target, from: (el.propertyName ?? el.name).text, as: el.name.text })
    } else if (clause && ts.isNamedExports(clause)) {
      for (const el of clause.elements) {
        if (el.isTypeOnly) continue
        const local = (el.propertyName ?? el.name).text
        out.aliases.set(el.name.text, local)
        const via = out.imported.get(local)
        if (via) out.links.push({ target: via.target, from: via.name, as: el.name.text })
      }
    }
  }
  return out
}

// The names each file exports that `seed` gives it, and, to a fixed point, the ones it passes on from another file
// under any name (Names.links). A file that takes `rc` from one that passes readConfig on as rc takes readConfig.
function passedOn(names: Map<string, Names>, seed: Map<string, Set<string>>): Map<string, Set<string>> {
  const out = new Map([...seed].map(([file, set]) => [file, new Set(set)]))
  for (let changed = true; changed;) {
    changed = false
    for (const [file, n] of names) {
      for (const l of n.links) {
        const there = out.get(l.target)
        if (l.target === file || !there?.size) continue
        const set = out.get(file) ?? new Set<string>()
        out.set(file, set)
        for (const name of l.from === '*' ? [...there] : there.has(l.from) ? [l.as] : []) {
          if (set.has(name)) continue
          set.add(name)
          changed = true
        }
      }
    }
  }
  return out
}

const exportedHere = (mods: ts.NodeArray<ts.ModifierLike> | undefined) => !!mods?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)
// The names a file exports when it runs: its exported declarations and every name of an `export { }` (types left out).
function exportNames(sf: ts.SourceFile | undefined): Set<string> {
  const out = new Set<string>()
  for (const st of sf?.statements ?? []) {
    if (ts.isVariableStatement(st) && exportedHere(st.modifiers)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) out.add(d.name.text)
    } else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) && st.name && exportedHere(st.modifiers)) {
      out.add(st.name.text)
    } else if (ts.isExportDeclaration(st) && !st.isTypeOnly && st.exportClause && ts.isNamedExports(st.exportClause)) {
      for (const el of st.exportClause.elements) if (!el.isTypeOnly) out.add(el.name.text)
    }
  }
  return out
}

// Which of `wanted` (RAW_SETTINGS, ACCESS_NAMES) each file exports, under whatever name: the ones it declares, the
// ones it exports with `export { x }` or `export { x as y }`, with or without a module, and, to a fixed point, the
// ones it passes on from another file. By name, so moving readConfig to another file moves its exporter here with
// it, and its importers stay counted.
function exportersOf(tree: Tree, names: Map<string, Names>, wanted: string[]): Map<string, Set<string>> {
  const seed = new Map<string, Set<string>>()
  for (const [file, sf] of tree.parsed) {
    const set = new Set([...exportNames(sf)].filter(n => wanted.includes(n)))
    for (const st of sf.statements) {
      if (!ts.isExportDeclaration(st) || st.isTypeOnly || !st.exportClause || !ts.isNamedExports(st.exportClause)) continue
      for (const el of st.exportClause.elements) if (!el.isTypeOnly && el.propertyName && wanted.includes(el.propertyName.text)) set.add(el.name.text)
    }
    if (set.size) seed.set(file, set)
  }
  return passedOn(names, seed)
}

// R6: code that runs when the file is imported (not inside a function, a method, an arrow function or a class body)
// and reads or writes a file, starts a program or reads the environment, or calls a function that does so when it
// is called. Such a function is one declared at the top of its file whose own body (not a function, method or class
// inside it) does it, or calls another such function: of the same file, or one imported from another app file (a
// named or namespace import, followed through re-exports and aliases), to any depth. One hit per call or read.
export type Hit = { file: string; line: number; what: string }

// One file as R6 reads it: what a node does by itself, its top-level functions, and which of them do I/O.
type IOFile = {
  sf: ts.SourceFile
  names: Names
  direct: (n: ts.Node) => string
  bodies: Map<string, ts.Node>
  doers: Map<string, string>
}
function ioFile(sf: ts.SourceFile, names: Names): IOFile {
  const fsNames = new Set<string>()
  const fsSpaces = new Set<string>()
  const childNames = new Set<string>()
  const childSpaces = new Set<string>()
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue
    const fs = FS_MODULES.has(st.moduleSpecifier.text)
    const child = CHILD_MODULES.has(st.moduleSpecifier.text)
    const c = st.importClause
    if (!(fs || child) || !c || c.isTypeOnly) continue
    const spaces = fs ? fsSpaces : childSpaces
    if (c.name) spaces.add(c.name.text)
    const b = c.namedBindings
    if (b && ts.isNamespaceImport(b)) spaces.add(b.name.text)
    else if (b && ts.isNamedImports(b)) {
      for (const el of b.elements) {
        if (el.isTypeOnly) continue
        if (fs) fsNames.add(el.name.text)
        else if (CHILD_CALLS.has((el.propertyName ?? el.name).text)) childNames.add(el.name.text)
      }
    }
  }
  const leftmost = (e: ts.Expression): ts.Expression => {
    while (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) e = e.expression
    return e
  }
  // What this one node does, or '' when it is no I/O and no environment read.
  const direct = (n: ts.Node): string => {
    if (ts.isCallExpression(n)) {
      const callee = n.expression
      if (ts.isIdentifier(callee) && fsNames.has(callee.text)) return `${callee.text} (node:fs)`
      if (ts.isIdentifier(callee) && childNames.has(callee.text)) return `${callee.text} (node:child_process)`
      const left = leftmost(callee)
      if (callee !== left && ts.isIdentifier(left) && fsSpaces.has(left.text)) return `${callee.getText(sf)} (node:fs)`
      if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && childSpaces.has(callee.expression.text) && CHILD_CALLS.has(callee.name.text)) return `${callee.getText(sf)} (node:child_process)`
      if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === 'Bun' && BUN_IO.test(callee.name.text)) return `Bun.${callee.name.text}`
    }
    if (ts.isPropertyAccessExpression(n) && n.name.text === 'env' && ts.isIdentifier(n.expression) && (n.expression.text === 'process' || n.expression.text === 'Bun')) {
      const p = n.parent
      const env = `${n.expression.text}.env`
      if (ts.isPropertyAccessExpression(p) && p.expression === n) return `${env}.${p.name.text}`
      if (ts.isElementAccessExpression(p) && p.expression === n && ts.isStringLiteralLike(p.argumentExpression)) return `${env}.${p.argumentExpression.text}`
      return env
    }
    return ''
  }
  const bodies = new Map<string, ts.Node>()
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name && st.body) bodies.set(st.name.text, st.body)
    else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        let init = d.initializer
        while (init && (ts.isParenthesizedExpression(init) || ts.isAsExpression(init) || ts.isSatisfiesExpression(init))) init = init.expression
        if (ts.isIdentifier(d.name) && init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) bodies.set(d.name.text, init.body)
      }
    }
  }
  return { sf, names, direct, bodies, doers: new Map() }
}

// R6 over a set of files, keyed by their path. A call of a function of a file outside the set counts as nothing.
function ioHits(files: Map<string, IOFile>): Hit[] {
  // The function another file exports as `name`, followed through its aliases and re-exports, if it does I/O.
  const lookup = (file: string, name: string, seen = new Set<string>()): { file: string; name: string; what: string } | undefined => {
    const f = files.get(file)
    if (!f || seen.has(`${file} ${name}`)) return undefined
    seen.add(`${file} ${name}`)
    const local = f.names.aliases.get(name) ?? name
    const what = f.doers.get(local)
    if (what) return { file, name: local, what }
    for (const l of f.names.links) {
      if (l.as !== name && l.as !== '*') continue
      const found = lookup(l.target, l.as === '*' ? name : l.from, seen)
      if (found) return found
    }
    return undefined
  }
  // What one call does when it runs, through a function of this file or one it imports; '' when nothing. `here` names
  // the file of a call at the top ("this file"); a call inside a function is described as part of a longer chain.
  const calls = (f: IOFile, n: ts.Node, here = 'the same file'): string => {
    if (!ts.isCallExpression(n)) return ''
    const e = n.expression
    let found: { file: string; name: string; what: string } | undefined
    if (ts.isIdentifier(e)) {
      const own = f.doers.get(e.text)
      if (own) return `${e.text}() of ${here}, which calls ${own}`
      const from = f.names.imported.get(e.text)
      found = from && lookup(from.target, from.name)
    } else if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && f.names.spaces.has(e.expression.text)) {
      found = lookup(f.names.spaces.get(e.expression.text)!, e.name.text)
    }
    return found ? `${found.name}() of ${found.file}, which calls ${found.what}` : ''
  }
  // A function, a method or a class inside a body runs only when something calls it later, not when the outer
  // function is called: the same line the top of the file draws below. So a factory that returns an object whose
  // methods read files (lib/botctl.ts dryRunExecutor) does no I/O when it is called at the top.
  const firstIn = (f: IOFile, body: ts.Node): string => {
    let found = ''
    const walk = (n: ts.Node) => {
      if (found || ts.isFunctionLike(n) || ts.isClassLike(n)) return
      found = f.direct(n) || calls(f, n)
      if (!found) ts.forEachChild(n, walk)
    }
    walk(body)
    return found
  }
  for (let changed = true; changed;) {
    changed = false
    for (const f of files.values()) {
      for (const [name, body] of f.bodies) {
        if (f.doers.has(name)) continue
        const what = firstIn(f, body)
        if (!what) continue
        f.doers.set(name, what)
        changed = true
      }
    }
  }
  const hits: Hit[] = []
  for (const [file, f] of files) {
    const walk = (n: ts.Node) => {
      if (ts.isFunctionLike(n) || ts.isClassLike(n)) return
      const what = f.direct(n) || calls(f, n, 'this file')
      if (what) hits.push({ file, line: lineAt(f.sf, n), what })
      ts.forEachChild(n, walk)
    }
    ts.forEachChild(f.sf, walk)
  }
  return hits
}

// One file alone: a call of a function imported from another file counts as nothing (graph.test.ts feeds it text).
export function importTimeIO(sf: ts.SourceFile): Hit[] {
  return ioHits(new Map([[sf.fileName, ioFile(sf, { imported: new Map(), spaces: new Map(), aliases: new Map(), links: [] })]]))
}

export const RULES = {
  cycles: 'R5: run-time import cycles among the scanned files, one item per cycle',
  rawSettingsReaders: 'R3 (stage S4): files that take readConfig, writeConfig or CONFIG_FILE from the module that exports them (lib/store.ts today)',
  accessFileReaders: 'R3 (stage S4): files that take ACCESS_FILE, the path of access.json, from the module that exports it (lib/infra/paths.ts today)',
  storeFanIn: 'fan-in ceiling (stage S5): files that load lib/store.ts, or take one of its names from a file that passes it on',
  webOutsideContract: 'R7: page files (web/src/app) that load an app file outside lib/contract',
  webTypeOutsideContract: 'R7: page files (web/src/app) whose types come from an app file outside lib/contract (import type, a name marked type)',
  contractOutside: 'R1: lib/contract files that load an app file outside lib/contract when they run',
  guardImports: 'R8: what hooks/guard.ts loads besides node: modules and ./guard-rules',
  libImportsOuter: 'R1: lib files that load routes/** or server.ts',
  infraLayer: 'R1: lib/infra files that load anything but node: or bun built-ins and other lib/infra files',
  sourcesLayer: 'R2: lib/sources files that load an app file outside lib/infra and their own lib/sources/<owner> folder',
  importTimeIO: 'R6: code that runs at import (outside any function or class) and reads or writes a file, starts a program or reads the environment, itself or through a function it calls (of this file or another), per file; an entry file (outside lib/, and no app file loads it) is the composition root and is left out',
} as const
export type RuleId = keyof typeof RULES
export const RULE_IDS = Object.keys(RULES) as RuleId[]
// importTimeIO holds a number per file, like the strict gate; every other rule holds a list of items.
export type ListRuleId = Exclude<RuleId, 'importTimeIO'>
export const LIST_RULE_IDS = RULE_IDS.filter((id): id is ListRuleId => id !== 'importTimeIO')

// Absolute: the plan says these hold and must always hold, so their baseline may never be raised above 0
// (graph.test.ts checks the baseline file too, not only the measurement). cycles joined them when stage S1 took
// the last of its 3 cycles away (PLAN.md section 6, row S1).
export const ABSOLUTE: readonly RuleId[] = ['cycles', 'guardImports', 'libImportsOuter', 'infraLayer', 'sourcesLayer']

// One rule's measurement: the number, and the items behind it, one line each. `at` says where each item is written
// (file:line), for the messages only.
export type Rule = { count: number; items: string[]; at?: Record<string, string> }
export type FileCounts = { count: number; files: Record<string, number> }
export type Measured = Record<ListRuleId, Rule> & { importTimeIO: Hit[] }

const rule = (items: string[], at?: Record<string, string>): Rule => ({ count: items.length, items: [...items].sort(byText), ...(at && { at }) })
const loads = (edges: Edge[]) => edges.filter(e => e.local && !e.type).map(e => e.to)
const runs = (edges: Edge[]) => edges.filter(e => !e.type)

export function measure(tree: Tree): Measured {
  const { graph } = tree
  const local = new Map([...graph].map(([file, edges]) => [file, loads(edges)]))
  const loaded = new Set([...local.values()].flat())
  const entries = [...graph]
  // One item per file: "file: name, name", with the lines the names are written on.
  const listed = (pick: (file: string, edges: Edge[]) => { name: string; line?: number }[]) => {
    const items: string[] = []
    const at: Record<string, string> = {}
    for (const [file, edges] of entries) {
      const hits = pick(file, edges)
      if (!hits.length) continue
      const item = `${file}: ${[...new Set(hits.map(h => h.name))].join(', ')}`
      items.push(item)
      at[item] = [...new Set(hits.map(h => `${file}:${h.line ?? '?'}`))].join(', ')
    }
    return rule(items, at)
  }
  const named = (edges: Edge[]) => edges.map(e => ({ name: e.to, line: e.line }))
  const scanned = [...tree.parsed].filter(([file]) => graph.has(file))
  const taken = new Map(scanned.map(([file, sf]) => [file, takenOf(file, sf, tree.root)]))
  const names = new Map(scanned.map(([file, sf]) => [file, namesOf(file, sf, tree.root)]))
  // One item per file that takes any of the names `exporters` lists, with the names it takes.
  const readers = (exporters: Map<string, Set<string>>) => listed((file, edges) => {
    const out: { name: string; line?: number }[] = []
    for (const target of new Set(loads(edges))) {
      const raw = exporters.get(target)
      if (!raw?.size) continue
      const lines = (taken.get(file) ?? []).filter(t => t.target === target)
      // Bun saw a load that no import or export line names: an import() or require() of it.
      if (!lines.length) out.push({ name: 'import()', line: edges.find(e => e.to === target)?.line })
      for (const t of lines) for (const n of t.names) if (raw.has(n) || n.includes('*')) out.push({ name: n, line: t.line })
    }
    return out.sort((a, b) => byText(a.name, b.name))
  })
  // Every name lib/store.ts exports, and each file that passes one on: a file that takes it from there depends on
  // lib/store.ts as much as one that loads it (lib/workspaces.ts passed two on to lib/domain/switch.ts in S1).
  const fromStore = passedOn(names, new Map([[STORE, exportNames(tree.parsed.get(STORE))]]))
  const storeTakers = (file: string, edges: Edge[]): { line?: number; through?: string }[] => {
    const direct = edges.filter(e => e.local && !e.type && e.to === STORE).map(e => ({ line: e.line }))
    if (direct.length || file === STORE) return direct
    return (taken.get(file) ?? []).filter(t => t.target !== STORE && t.target !== file
      && t.names.some(n => n.includes('*') ? !!fromStore.get(t.target)?.size : !!fromStore.get(t.target)?.has(n)))
      .map(t => ({ line: t.line, through: t.target }))
  }
  const ownFolder = (file: string) => {
    const rest = file.slice(SOURCES.length)
    return rest.includes('/') ? `${SOURCES}${rest.slice(0, rest.indexOf('/') + 1)}` : INFRA
  }
  const storeItems = entries.map(([file, edges]) => [file, storeTakers(file, edges)] as const).filter(([, hits]) => hits.length)
  return {
    cycles: rule(cycles(local).map(group => group.join(' + '))),
    rawSettingsReaders: readers(exportersOf(tree, names, RAW_SETTINGS)),
    accessFileReaders: readers(exportersOf(tree, names, ACCESS_NAMES)),
    storeFanIn: rule(storeItems.map(([file]) => file), Object.fromEntries(storeItems.map(([file, hits]) =>
      [file, hits.map(h => `${file}:${h.line ?? '?'}${h.through ? ` (through ${h.through})` : ''}`).join(', ')]))),
    // Only relative imports that leave web/src: the pages' own packages (@angular/*, rxjs, zod) are not app files.
    webOutsideContract: listed((file, edges) => !file.startsWith(WEB_APP) ? [] :
      named(edges.filter(e => e.local && !e.type && !e.to.startsWith(WEB) && !WEB_MAY_LOAD.some(ok => ok.test(e.to))))),
    webTypeOutsideContract: listed((file, edges) => !file.startsWith(WEB_APP) ? [] :
      named(edges.filter(e => e.type && !e.to.startsWith(WEB) && !WEB_MAY_LOAD.some(ok => ok.test(e.to))))),
    contractOutside: listed((file, edges) => !file.startsWith(CONTRACT) ? [] :
      named(edges.filter(e => e.local && !e.type && !e.to.startsWith(CONTRACT)))),
    // One item per import, so a second outside import is seen even in a file already listed.
    guardImports: rule(runs(graph.get(GUARD) ?? [])
      .filter(e => e.local ? e.to !== GUARD_RULES : !e.to.startsWith('node:'))
      .map(e => `${GUARD}: ${e.to}`),
    Object.fromEntries(runs(graph.get(GUARD) ?? []).map(e => [`${GUARD}: ${e.to}`, `${GUARD}:${e.line ?? '?'}`]))),
    libImportsOuter: listed((file, edges) => !file.startsWith('settings-app/lib/') ? [] :
      named(edges.filter(e => e.local && !e.type && (e.to.startsWith('settings-app/routes/') || e.to === 'settings-app/server.ts')))),
    infraLayer: listed((file, edges) => !file.startsWith(INFRA) ? [] :
      named(runs(edges).filter(e => e.local ? !e.to.startsWith(INFRA) : !builtIn(e.to)))),
    // Packages and built-ins are not this rule's business: it is about which app files an adapter leans on.
    sourcesLayer: listed((file, edges) => !file.startsWith(SOURCES) ? [] :
      named(edges.filter(e => e.local && !e.type && !e.to.startsWith(INFRA) && !e.to.startsWith(ownFolder(file))))),
    // The pages run in a browser, where the app's files and its environment are not. R6 leaves the entry files their
    // I/O: they are the composition root (server.ts, cli/*, hooks/*) that builds the paths and the gate at start. An
    // entry file is one no app file loads and that is not in lib/ (the layer of modules), read from the graph and
    // the folder, so no list of them is kept: a lib file nobody loads yet still counts.
    importTimeIO: ioHits(new Map(scanned.filter(([file]) => !file.startsWith(WEB) && (loaded.has(file) || file.startsWith(LIB))).map(([file, sf]) => [file, ioFile(sf, names.get(file)!)]))),
  }
}

export function fileCounts(hits: Hit[]): FileCounts {
  const files: Record<string, number> = {}
  for (const h of hits) files[h.file] = (files[h.file] ?? 0) + 1
  return { count: hits.length, files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => byText(a, b))) }
}

// The baseline file: one entry per rule, the shape measure() returns without the lines, and a note for the person
// who opens it.
const NOTE = [
  'The arch-graph gate (tests/arch/graph.test.ts, PLAN.md section 5): today\'s number of each rule and what is behind it.',
  'The gate fails when a number or its list differs in either direction. A number that went up is fixed in the code,',
  'never by raising it here. A lower number is written here in the same commit that lowers it',
  '(bun tests/arch/graph-lib.ts --write), so the numbers only shrink. A rule at 0 is absolute.',
  'importTimeIO holds a number per file. A rule new to graph-lib.ts gets its first entry from --add-missing.',
]
export type Baseline = Partial<Record<ListRuleId, Rule>> & { importTimeIO?: FileCounts; '//'?: string[] }

const stored = (r: Rule): Rule => ({ count: r.count, items: r.items })
function entryOf(id: RuleId, measured: Measured): Rule | FileCounts {
  if (id === 'importTimeIO') return fileCounts(measured.importTimeIO)
  // An absolute rule's first entry is 0 whatever today holds: what it finds then fails the gate.
  return ABSOLUTE.includes(id) ? { count: 0, items: [] } : stored(measured[id])
}
export const baselineText = (entries: Partial<Record<RuleId, Rule | FileCounts>>) =>
  `${JSON.stringify({ '//': NOTE, ...Object.fromEntries(RULE_IDS.filter(id => entries[id]).map(id => [id, entries[id]])) }, null, 2)}\n`

export function readBaseline(file = BASELINE_FILE): Baseline {
  return JSON.parse(readFileSync(file, 'utf8')) as Baseline
}

// An item reads "file: name, name", or "file + file" for a cycle, or is one file alone.
function split(item: string): { key: string; parts: string[] } {
  const colon = item.indexOf(': ')
  if (colon >= 0) return { key: item.slice(0, colon), parts: item.slice(colon + 2).split(', ') }
  if (item.includes(' + ')) return { key: '+', parts: item.split(' + ') }
  return { key: item, parts: [] }
}

// True when `now` is `old` or a smaller piece of it: the same file taking fewer names, or a cycle through fewer files.
// That is progress, not a new break, so --write may take it.
function within(now: string, old: string): boolean {
  const a = split(now)
  const b = split(old)
  return a.key === b.key && a.parts.every(p => b.parts.includes(p))
}

// The items of today that no baseline item holds, even as a larger piece: what this change broke.
export function newBreaks(baseline: Rule | undefined, measured: Rule): string[] {
  return measured.items.filter(i => !baseline?.items.some(old => within(i, old)))
}

const ADD_MISSING = 'bun tests/arch/graph-lib.ts --add-missing writes its first entry'

// Every way one rule's measurement and its baseline disagree, as lines a person can act on. It reads no file, so
// graph.test.ts proves each kind of failure on made-up lists.
export function differences(id: ListRuleId, baseline: Rule | undefined, measured: Rule): string[] {
  if (!baseline) return [`${id}: ${BASELINE_NAME} has no entry for this rule (${RULES[id]}); today it is ${measured.count}. ${ADD_MISSING}`]
  const out: string[] = []
  if (baseline.count !== baseline.items.length) {
    out.push(`${id}: the baseline says ${baseline.count} but lists ${baseline.items.length} items; the number is the length of the list`)
  }
  // Checked on the file too: a raised baseline would otherwise let the measurement match it.
  if (ABSOLUTE.includes(id) && (baseline.count !== 0 || baseline.items.length)) {
    out.push(`${id}: the plan makes this rule absolute, so its baseline is 0 with no items; it says ${baseline.count}`)
  }
  const added = measured.items.filter(i => !baseline.items.includes(i))
  const gone = baseline.items.filter(i => !measured.items.includes(i))
  if (!added.length && !gone.length) return out
  const fresh = newBreaks(baseline, measured)
  out.push(`${id}: ${RULES[id]}. Today ${measured.count}, the baseline says ${baseline.count}.`)
  for (const i of added) out.push(`  ${fresh.includes(i) ? 'new: ' : 'now: '} ${i}${measured.at?.[i] ? `  (${measured.at[i]})` : ''}`)
  for (const i of gone) out.push(`  gone: ${i}`)
  if (fresh.length) out.push('  The lines marked new break this rule: change the import back, do not raise the baseline.')
  out.push(`  Lower numbers must be written into ${BASELINE_NAME} in the same commit (the plan's shrinking baseline):`)
  out.push('  bun tests/arch/graph-lib.ts --write writes them, and refuses while anything is new or a number went up.')
  if (baseline.count === 0 || ABSOLUTE.includes(id)) out.push('  A rule whose baseline is 0 is absolute: nothing may be added.')
  return out
}

// The same for importTimeIO, file by file: a file whose number differs fails, with file:line of each hit in it.
export function ioDifferences(baseline: FileCounts | undefined, hits: Hit[]): string[] {
  const now = fileCounts(hits)
  if (!baseline) return [`importTimeIO: ${BASELINE_NAME} has no entry for this rule (${RULES.importTimeIO}); today it is ${now.count}. ${ADD_MISSING}`]
  const out: string[] = []
  const sum = Object.values(baseline.files).reduce((a, b) => a + b, 0)
  if (baseline.count !== sum) out.push(`importTimeIO: the baseline says ${baseline.count} but its files add up to ${sum}; the number is their sum`)
  for (const [f, n] of Object.entries(baseline.files)) {
    if (!Number.isInteger(n) || n < 1) out.push(`importTimeIO: the baseline says ${JSON.stringify(n)} for ${f}; a file holds a whole number above 0, or is removed`)
  }
  const files = [...new Set([...Object.keys(baseline.files), ...Object.keys(now.files)])].sort(byText)
  const changed = files.filter(f => (now.files[f] ?? 0) !== (baseline.files[f] ?? 0))
  if (!changed.length) return out
  out.push(`importTimeIO: ${RULES.importTimeIO}. Today ${now.count}, the baseline says ${baseline.count}.`)
  let up = false
  for (const f of changed) {
    const was = baseline.files[f] ?? 0
    const is = now.files[f] ?? 0
    up ||= is > was
    out.push(`  ${is > was ? 'up:  ' : 'down:'} ${f}: baseline ${was}, now ${is}`)
    for (const h of hits) if (h.file === f) out.push(`    ${h.file}:${h.line} ${h.what}`)
  }
  if (up) out.push('  A file that went up reads a file or the environment while it loads: move that into a function its entry file calls (R6). Fix the code, do not raise the baseline.')
  out.push(`  Lower numbers must be written into ${BASELINE_NAME} in the same commit: bun tests/arch/graph-lib.ts --write.`)
  out.push(`  A file that only moved takes its number to its new path in ${BASELINE_NAME}, the same number.`)
  return out
}

export const allDifferences = (baseline: Baseline, measured: Measured): string[] => [
  ...LIST_RULE_IDS.flatMap(id => differences(id, baseline[id], measured[id])),
  ...ioDifferences(baseline.importTimeIO, measured.importTimeIO),
]

// What --write must not take: a rule with no entry, a list with something new or a higher number, a file whose
// importTimeIO number went up. --write only ever lowers.
export function refusals(baseline: Baseline, measured: Measured): string[] {
  const out: string[] = []
  for (const id of LIST_RULE_IDS) {
    const before = baseline[id]
    if (!before) out.push(`${id} has no entry`)
    else if (measured[id].count > before.count || newBreaks(before, measured[id]).length) out.push(`${id} has something new or went up`)
  }
  const io = baseline.importTimeIO
  const now = fileCounts(measured.importTimeIO)
  if (!io) out.push('importTimeIO has no entry')
  else if (Object.entries(now.files).some(([f, n]) => n > (io.files[f] ?? 0))) out.push('importTimeIO went up in a file')
  return out
}

function main(args: string[]): number {
  const measured = measure(loadTree())
  const baseline = readBaseline()
  for (const id of LIST_RULE_IDS) {
    console.log(`${id}: ${measured[id].count} (baseline ${baseline[id]?.count ?? 'none'})`)
    for (const line of differences(id, baseline[id], measured[id])) console.log(`  ${line}`)
  }
  console.log(`importTimeIO: ${measured.importTimeIO.length} (baseline ${baseline.importTimeIO?.count ?? 'none'})`)
  for (const line of ioDifferences(baseline.importTimeIO, measured.importTimeIO)) console.log(`  ${line}`)
  if (args.includes('--add-missing')) {
    const missing = RULE_IDS.filter(id => !baseline[id])
    if (!missing.length) {
      console.log(`Nothing to add: every rule has an entry in ${BASELINE_NAME}.`)
      return 0
    }
    const entries = Object.fromEntries(RULE_IDS.map(id => [id, baseline[id] ?? entryOf(id, measured)]))
    writeFileSync(BASELINE_FILE, baselineText(entries))
    console.log(`Written: the first entry of ${missing.join(', ')} in ${BASELINE_NAME}; every other entry is as it was.`)
    return 0
  }
  if (!args.includes('--write')) return 0
  const refused = refusals(baseline, measured)
  if (refused.length) {
    console.error(`Not written (${refused.join('; ')}): ${BASELINE_NAME} only takes lower numbers. A rule with no entry gets it from --add-missing.`)
    return 1
  }
  writeFileSync(BASELINE_FILE, baselineText(Object.fromEntries(RULE_IDS.map(id => [id, entryOf(id, measured)]))))
  console.log(`Written: ${BASELINE_NAME}`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
