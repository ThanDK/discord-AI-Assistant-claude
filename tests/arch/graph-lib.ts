// The measuring half of the arch-graph gate (docs/review/architecture-2026-11-16/PLAN.md section 5, row "arch-graph";
// ADR-022). graph.test.ts compares what it measures with baseline.graph.json.
//
// It reads the app's files as text and never imports them: an app module run here would read the settings files at
// import time (lib/store.ts), and the gate is about which file loads which, not about what they do.
//
// Run it alone to see today's numbers against the baseline:
//   bun tests/arch/graph-lib.ts           prints each rule's number and what changed
//   bun tests/arch/graph-lib.ts --write   writes today's numbers into baseline.graph.json, only when nothing is new
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..', '..')
const APP = join(ROOT, 'settings-app')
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
// R7: the pages may load the contract, and later each command's own contract.ts (no lib/commands/ folder exists yet).
const WEB_MAY_LOAD = [/^settings-app\/lib\/contract\//, /^settings-app\/lib\/commands\/[^/]+\/contract\.ts$/]
// The raw readers of bot.config.json that stage S4 replaces with the one settings gate.
const RAW_SETTINGS = ['readConfig', 'writeConfig', 'CONFIG_FILE']

// Forward slashes on every machine, so the baseline is the same on Windows and on the CI runner. Sorting compares
// code units, not the machine's language, for the same reason.
const posix = (p: string) => p.split(sep).join('/')
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

// One edge per module a file loads: `local` when the import was a relative path, resolved to a file and written
// relative to the repository root; otherwise the bare name as written ('node:fs', 'zod', '@angular/core').
export type Edge = { to: string; local: boolean }
export type Graph = Map<string, Edge[]>

// trimUnusedImports drops an import whose names are used only as types, which is what Bun does when it runs a .ts
// file and what TypeScript does when it builds the pages. Without it, `import * as z from 'zod'` used only in
// `z.output<...>` (lib/progress-report.ts) would count as a load. `import type` is dropped either way.
const transpiler = new Bun.Transpiler({ loader: 'ts', trimUnusedImports: true })

// What a file's text loads when it runs: static imports, re-exports, import() and require() with a fixed name.
export function runtimeImports(text: string): string[] {
  return [...new Set(transpiler.scanImports(text).map(i => i.path))]
}

// A relative import that names no file is a broken file, not a graph to measure, so it stops the gate.
function resolveLocal(spec: string, fromFile: string): string {
  let target: string
  try {
    target = Bun.resolveSync(spec, dirname(join(ROOT, fromFile)))
  } catch (e) {
    throw new Error(`${fromFile}: its import '${spec}' names no file`, { cause: e })
  }
  return posix(relative(ROOT, target))
}

export function buildGraph(): Graph {
  const files = new Set<string>()
  for (const pattern of SCANNED) {
    for (const f of new Bun.Glob(pattern).scanSync({ cwd: APP })) {
      if (!f.endsWith('.d.ts')) files.add(`settings-app/${posix(f)}`)
    }
  }
  const graph: Graph = new Map()
  for (const file of [...files].sort()) {
    const edges = runtimeImports(readFileSync(join(ROOT, file), 'utf8'))
      .map(spec => spec.startsWith('.') ? { to: resolveLocal(spec, file), local: true } : { to: spec, local: false })
      .sort((a, b) => byText(a.to, b.to))
    graph.set(file, edges)
  }
  return graph
}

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

// The names a file takes from lib/store.ts that read or write bot.config.json without the settings gate. A namespace
// import, `export *` or an import() of store.ts reaches every name, so it counts as one too. The names come from
// TypeScript's parser, because Bun's scan gives only the module, not what is taken from it.
function rawSettingsNames(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(join(ROOT, file), 'utf8'), ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)
  const names = new Set<string>()
  let declared = false
  for (const st of source.statements) {
    if (!ts.isImportDeclaration(st) && !ts.isExportDeclaration(st)) continue
    const spec = st.moduleSpecifier
    if (!spec || !ts.isStringLiteral(spec) || !spec.text.startsWith('.') || resolveLocal(spec.text, file) !== STORE) continue
    if (ts.isImportDeclaration(st)) {
      const clause = st.importClause
      if (clause?.isTypeOnly) continue
      declared = true
      if (!clause?.namedBindings) continue
      const bindings = clause.namedBindings
      if (ts.isNamespaceImport(bindings)) names.add(`* as ${bindings.name.text}`)
      else for (const el of bindings.elements) if (!el.isTypeOnly) names.add((el.propertyName ?? el.name).text)
    } else if (!st.isTypeOnly) {
      declared = true
      const clause = st.exportClause
      if (!clause) names.add('export *')
      else if (ts.isNamespaceExport(clause)) names.add(`export * as ${clause.name.text}`)
      else for (const el of clause.elements) if (!el.isTypeOnly) names.add((el.propertyName ?? el.name).text)
    }
  }
  // Bun saw a load of store.ts that no import or export line names: an import() or require() of it.
  if (!declared) names.add('import()')
  return [...names].filter(n => RAW_SETTINGS.includes(n) || n.includes('*') || n === 'import()').sort()
}

export const RULES = {
  cycles: 'R5: run-time import cycles among the scanned files, one item per cycle',
  rawSettingsReaders: 'R3 (stage S4): files that take readConfig, writeConfig or CONFIG_FILE from lib/store.ts',
  storeFanIn: 'fan-in ceiling (stage S5): files that load lib/store.ts',
  webOutsideContract: 'R7: page files (web/src/app) that load an app file outside lib/contract',
  guardImports: 'R8: what hooks/guard.ts loads besides node: modules and ./guard-rules',
  libImportsOuter: 'R1: lib files that load routes/** or server.ts',
} as const
export type RuleId = keyof typeof RULES
export const RULE_IDS = Object.keys(RULES) as RuleId[]

// Absolute from the start: the plan says these hold today and must always hold, so their baseline may never be
// raised above 0 (graph.test.ts checks the baseline file too, not only the measurement).
export const ABSOLUTE: readonly RuleId[] = ['guardImports', 'libImportsOuter']

// One rule's measurement: the number, and the items behind it, one line each.
export type Rule = { count: number; items: string[] }
export type Measured = Record<RuleId, Rule>

const rule = (items: string[]): Rule => ({ count: items.length, items: [...items].sort() })
const loads = (edges: Edge[]) => edges.filter(e => e.local).map(e => e.to)

export function measure(graph: Graph): Measured {
  const local = new Map([...graph].map(([file, edges]) => [file, loads(edges)]))
  const entries = [...graph]
  const listed = (pick: (file: string, edges: Edge[]) => string[]) =>
    entries.flatMap(([file, edges]) => {
      const hits = pick(file, edges)
      return hits.length ? [`${file}: ${hits.join(', ')}`] : []
    })
  return {
    cycles: rule(cycles(local).map(group => group.join(' + '))),
    rawSettingsReaders: rule(listed((file, edges) => loads(edges).includes(STORE) ? rawSettingsNames(file) : [])),
    storeFanIn: rule(entries.filter(([, edges]) => loads(edges).includes(STORE)).map(([file]) => file)),
    // Only relative imports that leave web/src: the pages' own packages (@angular/*, rxjs, zod) are not app files.
    webOutsideContract: rule(listed((file, edges) => !file.startsWith(WEB_APP) ? [] :
      loads(edges).filter(to => !to.startsWith(WEB) && !WEB_MAY_LOAD.some(ok => ok.test(to))))),
    // One item per import, so a second outside import is seen even in a file already listed.
    guardImports: rule((graph.get(GUARD) ?? [])
      .filter(e => e.local ? e.to !== GUARD_RULES : !e.to.startsWith('node:'))
      .map(e => `${GUARD}: ${e.to}`)),
    libImportsOuter: rule(listed((file, edges) => !file.startsWith('settings-app/lib/') ? [] :
      loads(edges).filter(to => to.startsWith('settings-app/routes/') || to === 'settings-app/server.ts'))),
  }
}

// The baseline file: one entry per rule, the same shape measure() returns, and a note for the person who opens it.
const NOTE = [
  'The arch-graph gate (tests/arch/graph.test.ts, PLAN.md section 5): today\'s number of each rule and what is behind it.',
  'The gate fails when a number or its list differs in either direction. A lower number is written here in the same',
  'commit that lowers it (bun tests/arch/graph-lib.ts --write), so the numbers only shrink. A rule at 0 is absolute.',
]
export type Baseline = Partial<Record<RuleId, Rule>> & { '//'?: string[] }

export const baselineText = (measured: Measured) => `${JSON.stringify({ '//': NOTE, ...measured }, null, 2)}\n`

export function readBaseline(): Baseline {
  return JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as Baseline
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

// Every way one rule's measurement and its baseline disagree, as lines a person can act on. It reads no file, so
// graph.test.ts proves each kind of failure on made-up lists.
export function differences(id: RuleId, baseline: Rule | undefined, measured: Rule): string[] {
  if (!baseline) return [`${id}: ${BASELINE_NAME} has no entry for this rule (${RULES[id]}); today it is ${measured.count}`]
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
  for (const i of added) out.push(`  ${fresh.includes(i) ? 'new: ' : 'now: '} ${i}`)
  for (const i of gone) out.push(`  gone: ${i}`)
  if (fresh.length) out.push('  The lines marked new break this rule: change the import back, do not raise the baseline.')
  out.push(`  Lower numbers must be written into ${BASELINE_NAME} in the same commit (the plan's shrinking baseline):`)
  out.push('  bun tests/arch/graph-lib.ts --write writes them, and refuses while anything is new or a number went up.')
  if (baseline.count === 0 || ABSOLUTE.includes(id)) out.push('  A rule whose baseline is 0 is absolute: nothing may be added.')
  return out
}

function main(write: boolean): number {
  const measured = measure(buildGraph())
  const baseline = readBaseline()
  let refused = false
  for (const id of RULE_IDS) {
    const before = baseline[id]
    console.log(`${id}: ${measured[id].count} (baseline ${before?.count ?? 'none'})`)
    for (const line of differences(id, before, measured[id])) console.log(`  ${line}`)
    if (!before || measured[id].count > before.count || newBreaks(before, measured[id]).length) refused = true
  }
  if (!write) return 0
  if (refused) {
    console.error(`Not written: something above is new or went up, and ${BASELINE_NAME} only takes lower numbers.`)
    return 1
  }
  writeFileSync(BASELINE_FILE, baselineText(measured))
  console.log(`Written: ${BASELINE_NAME}`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.includes('--write')))
