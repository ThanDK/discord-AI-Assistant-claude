// The everyday check: what a change can reach, in seconds. The type check, the linter and the test files the
// changed files can affect run at the same time; what is printed is what failed and one line.
//
//   bun run quick            the changes not yet committed (changed, staged and new files)
//   bun run quick <ref>      everything that differs from a commit or a branch, committed or not
//   bun run quick --list     say which tests it would run and why, and run nothing
//
// It is for the loop of work: change, check what the change reaches, go on. It is NOT the gate: before a
// commit `bun run test` runs every test once, and the pre-push hook and CI run scripts/ci/checks.ps1, which
// never use this file (docs/ADR-016).
//
// Which tests a file reaches:
//   1. a test file that changed runs;
//   2. a test runs when it imports the changed file, directly or through other files;
//   3. a test runs when tests/reads.json says that it, or a file it reaches, reads the changed file by path
//      or starts it as a program (imports cannot show that): a row can be a test's or a source file's, and
//      what a started program imports counts too. tests/tools/quick.test.ts fails when a file a test reaches
//      names a file of the project that neither its imports nor its row cover, or starts a program with no
//      row and no word in "startsOutside";
//   4. a file under "everything" in tests/reads.json can change any test (the packages, the test set-up):
//      every test runs;
//   5. a changed file that no rule places runs every test too. This command would sooner be slow than say
//      "fine" about something it did not look at.
// Files under "notChecked" there have a check of their own that takes longer (a browser, a running app): the
// command names it and does not run it.
import { existsSync, readFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
export const READS = 'tests/reads.json'
// tests/reads.json. `madeUpNames`: names tests give to made-up files that the project happens to have too.
// `inputsOnly`: tests whose paths are inputs to the rule they test, with the reason; they open none of them.
// `startsOutside`: files that start a program, none of them the project's own (git, a file it wrote itself), with
// what they start. A file that starts a program has a row or is listed there: a program is not an import, and
// its path is often a constant from another file, which no reading of the text finds.
// `appData`: files the app's own code names under its data root (the bot's settings, its instructions, the
// launchers). Every test points that root at a temp folder (tests/settings/setup.ts, tests/web-fixture.ts), so
// in a file under settings-app/ such a name is not the project's file. A test that reads the real one says so
// in its own row.
export type Reads = { everything: string[]; madeUpNames: string[]; appData: string[]; inputsOnly: Record<string, string>; startsOutside: Record<string, string>; notChecked: Record<string, string>; reads: Record<string, string[]> }

const isTest = (file: string) => /^tests\/.+\.test\.ts$/.test(file)
const isCode = (file: string) => /\.(ts|tsx|mts|mjs|js)$/.test(file)
const globs = new Map<string, InstanceType<typeof Bun.Glob>>()
export function matches(pattern: string, file: string): boolean {
  if (pattern === file) return true
  let g = globs.get(pattern)
  if (!g) globs.set(pattern, g = new Bun.Glob(pattern))
  return g.match(file)
}

function git(root: string, args: string[]): string[] {
  const r = Bun.spawnSync(['git', '-C', root, ...args], { stdout: 'pipe', stderr: 'pipe' })
  if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr.toString().trim()}`)
  return r.stdout.toString().split('\0').filter(Boolean)
}
// Every file of the project git knows or would add, as git spells it (forward slashes).
export const projectFiles = (root = ROOT): string[] => git(root, ['ls-files', '-co', '--exclude-standard', '-z'])
// What differs: from HEAD (the work not committed) or from a ref, plus the new files git does not know yet.
// A file that was moved is two paths: the tests of the place it left must run as well.
export function changedFiles(root = ROOT, ref = 'HEAD'): string[] {
  return [...new Set([...git(root, ['diff', '--name-only', '--no-renames', '-z', ref, '--']), ...git(root, ['ls-files', '-o', '--exclude-standard', '-z'])])].sort()
}

// The files a code file imports by a relative path (also `import()`, `require()` and an import for its effect).
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]*)\1/g
export function importsOf(file: string, text: string, known: Set<string>): string[] {
  const out: string[] = []
  for (const m of text.matchAll(IMPORT)) {
    const base = posix.normalize(posix.join(posix.dirname(file), m[2]))
    const found = [base, `${base}.ts`, `${base}.tsx`, `${base}.mts`, `${base}.mjs`, `${base}.js`, `${base}.json`, `${base}/index.ts`, base.replace(/\.js$/, '.ts')].find(c => known.has(c))
    if (found) out.push(found)
  }
  return out
}
export function importGraph(root: string, files: string[]): Map<string, string[]> {
  const known = new Set(files)
  const graph = new Map<string, string[]>()
  for (const file of files) {
    if (!isCode(file)) continue
    let text: string
    try { text = readFileSync(join(root, file), 'utf8') } catch { continue } // deleted on disk, still in git's list
    graph.set(file, importsOf(file, text, known))
  }
  return graph
}
// Everything a file reaches through imports, itself included.
export function reach(graph: Map<string, string[]>, start: string): Set<string> {
  const seen = new Set([start])
  const todo = [start]
  for (let file = todo.pop(); file !== undefined; file = todo.pop()) for (const next of graph.get(file) ?? []) if (!seen.has(next)) { seen.add(next); todo.push(next) }
  return seen
}

// The files and folders of the project that a test's text names in a string, or builds with join() or
// resolve(): what it reads by path or starts as a program. Wider than what it really opens (a path that is
// only test data and happens to exist is named too): listing one too many only runs a test once more.
export function pathsNamed(test: string, text: string, files: string[]): string[] {
  const known = new Set(files)
  const folders = new Set<string>()
  for (const f of files) for (let up = posix.dirname(f); up !== '.'; up = posix.dirname(up)) folders.add(up)
  const here = posix.dirname(test)
  const found = new Set<string>()
  const consider = (path: string) => {
    const p = posix.normalize(path.replace(/\\/g, '/')).replace(/^(\.\.\/)+/, '').replace(/^\.\//, '').replace(/\/$/, '')
    // Not the test itself, nor a folder it is in (it names that to find its own helpers).
    if (!p || p === '.' || p === test || test.startsWith(`${p}/`) || p.startsWith('node_modules')) return
    if (known.has(p) || (folders.has(p) && p.includes('/'))) found.add(p)
  }
  const strings = (s: string) => [...s.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`$\n]*)`/g)].map(m => m[1] ?? m[2] ?? m[3] ?? '')
  for (const s of strings(text)) {
    if (!s || s.length > 200 || /\s/.test(s)) continue
    if (s.includes('/') || s.includes('\\')) { consider(s); consider(posix.join(here, s.replace(/\\/g, '/'))) }
    else if (/\.[A-Za-z0-9]+$/.test(s)) consider(s)
  }
  // join() and resolve(), in the order of the file. A constant made by one of them is remembered, so that
  // `const SRC = resolve(here, '..', 'settings-app')` followed by `join(SRC, 'server.ts')` names the file.
  // What this cannot see: a path that comes out of a loop or a function (`join(SRC, name)`), a folder that is
  // listed (readdirSync) and a program found on PATH. A test that reads so needs its row written by hand.
  const consts = new Map<string, { parts: string[]; fromHere: boolean }>()
  for (const m of text.matchAll(/(?:\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*)?\b(?:join|resolve)\(/g)) {
    let depth = 1
    let end = m.index + m[0].length
    for (; end < text.length && depth; end++) depth += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0
    const parts: string[] = []
    let fromHere = false
    let level = 0
    let arg = ''
    const take = () => {
      const a = arg.trim()
      arg = ''
      const literal = /^(?:'([^'\n]*)'|"([^"\n]*)"|`([^`$\n]*)`)$/.exec(a)
      const known = consts.get(a)
      if (literal) parts.push(literal[1] ?? literal[2] ?? literal[3] ?? '')
      else if (known) { parts.push(...known.parts); fromHere ||= known.fromHere }
      else if (/import\.meta\.dir|__dirname/.test(a)) fromHere = true
    }
    for (const ch of text.slice(m.index + m[0].length, end - 1)) {
      if (ch === ',' && level === 0) { take(); continue }
      level += '([{'.includes(ch) ? 1 : ')]}'.includes(ch) ? -1 : 0
      arg += ch
    }
    take()
    const clean = parts.filter(p => p && !/\s/.test(p))
    if (m[1]) consts.set(m[1], { parts: clean, fromHere })
    if (!clean.length) continue
    consider(clean.filter(p => p !== '..' && p !== '.').join('/'))
    if (fromHere) consider(posix.join(here, ...clean))
  }
  // A page's own template and styles beside it (x.ts names x.html and x.scss) are the same unit as the file.
  const stem = test.replace(/\.[^./]+$/, '')
  return [...found].filter(p => !(p.startsWith(`${stem}.`) && posix.dirname(p) === here)).sort()
}
export const startsProgram = (text: string): boolean => /\b(?:spawn|spawnSync|execFile|execFileSync|execSync)\s*\(/.test(text)
// Does a file's imports or its row in tests/reads.json cover a path it names?
export function covered(path: string, isFolder: boolean, reached: Set<string>, patterns: string[]): boolean {
  if (!isFolder) return reached.has(path) || patterns.some(p => matches(p, path))
  return patterns.some(p => p.startsWith(`${path}/`) || (p.includes('*') && `${path}/`.startsWith(p.split('*')[0])))
}

export function readReads(root = ROOT): Reads {
  const r = JSON.parse(readFileSync(join(root, READS), 'utf8')) as Partial<Reads>
  return { everything: r.everything ?? [], madeUpNames: r.madeUpNames ?? [], appData: r.appData ?? [], inputsOnly: r.inputsOnly ?? {}, startsOutside: r.startsOutside ?? {}, notChecked: r.notChecked ?? {}, reads: r.reads ?? {} }
}
// Everything a file depends on: what it imports, and for each file on the way the row tests/reads.json has for
// it (the files it reads by path, the programs it starts) with what those import and name in turn. A row can
// be a test's or a source file's: lib/script.ts starts discord-bot.ps1 for every test that reaches it.
// `patterns` are the rows met on the way: a file that was deleted is in no list of files, and a row still names it.
export function dependsOn(start: string, files: string[], graph: Map<string, string[]>, reads: Reads): { files: Set<string>; patterns: string[] } {
  const seen = new Set<string>()
  const patterns: string[] = []
  const todo = [start]
  for (let file = todo.pop(); file !== undefined; file = todo.pop()) {
    if (seen.has(file)) continue
    seen.add(file)
    for (const next of graph.get(file) ?? []) todo.push(next)
    for (const p of reads.reads[file] ?? []) {
      if (patterns.includes(p)) continue
      patterns.push(p)
      for (const f of files) if (!seen.has(f) && matches(p, f)) todo.push(f)
    }
  }
  return { files: seen, patterns }
}

export type Selection = {
  all: boolean // every test runs
  tests: Map<string, string[]> // test file -> the changed files that reach it
  everything: string[] // changed files that can change any test
  unplaced: string[] // changed files no rule places
  notChecked: Map<string, string[]> // the check this command does not run -> the changed files it is for
}
export function select(changed: string[], files: string[], graph: Map<string, string[]>, reads: Reads): Selection {
  const tests = files.filter(isTest)
  const reached = new Map(tests.map(t => [t, dependsOn(t, files, graph, reads)] as const))
  // A check this command does not run depends on files as a test does: the look check on the preview it starts.
  const unrun = Object.entries(reads.notChecked).map(([pattern, check]) => ({ pattern, check, on: new Set(files.filter(f => isCode(f) && matches(pattern, f)).flatMap(f => [...dependsOn(f, files, graph, reads).files])) }))
  const s: Selection = { all: false, tests: new Map(), everything: [], unplaced: [], notChecked: new Map() }
  const add = (test: string, why: string) => { s.tests.set(test, [...(s.tests.get(test) ?? []), why]) }
  for (const file of changed) {
    if (reads.everything.some(p => matches(p, file))) { s.everything.push(file); continue }
    let placed = false
    for (const test of tests) {
      // The patterns once more: a file that was deleted is in no list of files, and its row still names it.
      const d = reached.get(test)!
      if (d.files.has(file) || d.patterns.some(p => matches(p, file))) { add(test, file); placed = true }
    }
    for (const u of unrun) {
      if (matches(u.pattern, file) || u.on.has(file)) { s.notChecked.set(u.check, [...(s.notChecked.get(u.check) ?? []), file]); placed = true }
    }
    if (!placed) s.unplaced.push(file)
  }
  s.all = s.everything.length > 0 || s.unplaced.length > 0
  return s
}

type Ran = { name: string; ok: boolean; out: string; seconds: number }
async function run(name: string, cmd: string[]): Promise<Ran> {
  const started = performance.now()
  const p = Bun.spawn(cmd, { cwd: ROOT, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited])
  return { name, ok: code === 0, out: `${out}${err}`.trim(), seconds: (performance.now() - started) / 1000 }
}

async function main(argv: string[]): Promise<number> {
  const list = argv.includes('--list')
  const ref = argv.find(a => !a.startsWith('-')) ?? 'HEAD'
  const files = projectFiles()
  const changed = changedFiles(ROOT, ref)
  if (!changed.length) { console.log(`quick: nothing differs from ${ref}`); return 0 }
  const s = select(changed, files, importGraph(ROOT, files), readReads())
  const tests = s.all ? files.filter(isTest) : [...s.tests.keys()].sort()
  const notes = [...s.notChecked].map(([check, of]) => `not run here: ${check}  (for ${of.slice(0, 3).join(', ')}${of.length > 3 ? ` and ${of.length - 3} more` : ''})`)
  if (list) {
    console.log(`${changed.length} file(s) differ from ${ref}`)
    if (s.everything.length) console.log(`every test: ${s.everything.join(', ')} can change any of them`)
    if (s.unplaced.length) console.log(`every test: no rule places ${s.unplaced.join(', ')}`)
    if (!s.all) for (const t of tests) console.log(`${t}  <-  ${s.tests.get(t)!.join(', ')}`)
    for (const n of notes) console.log(n)
    console.log(`${tests.length} test file(s)${s.all ? ' (all of them)' : ''}`)
    return 0
  }
  const started = performance.now()
  const jobs: Promise<Ran>[] = []
  if (existsSync(join(ROOT, 'node_modules', 'typescript'))) jobs.push(run('types', ['node', 'node_modules/typescript/bin/tsc', '--noEmit']))
  if (existsSync(join(ROOT, 'node_modules', 'eslint'))) jobs.push(run('lint', ['node', 'node_modules/eslint/bin/eslint.js', '.']))
  // Test files four at a time, as `bun run test` runs them. Without a worker a test of one process could
  // leave the next its folders and its app.
  if (tests.length) jobs.push(run(`${tests.length} test file(s)${s.all ? ', all of them' : ''}`, [process.execPath, 'test', '--parallel=4', ...(s.all ? ['./tests/'] : tests.map(t => `./${t}`))]))
  const ran = await Promise.all(jobs)
  for (const r of ran.filter(r => !r.ok)) console.log(`--- ${r.name} FAILED\n${r.out}\n`)
  if (s.unplaced.length) console.log(`every test ran: no rule places ${s.unplaced.join(', ')} (${READS} or an import would)`)
  for (const n of notes) console.log(n)
  const counts = /(\d+) pass[\s\S]*?(\d+) fail/.exec(ran.find(r => r.name.includes('test file'))?.out ?? '')
  const parts = ran.map(r => `${r.name}${r.name.includes('test file') && counts ? `, ${Number(counts[1]) + Number(counts[2])} tests` : ''} ${r.ok ? 'ok' : 'FAILED'}`)
  if (!tests.length) parts.push('no test reaches the change')
  console.log(`quick: ${parts.join(' · ')} · ${((performance.now() - started) / 1000).toFixed(1)} s · ${changed.length} file(s) differ from ${ref}`)
  return ran.every(r => r.ok) ? 0 : 1
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)))
