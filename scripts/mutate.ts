// Do the tests notice when the code is wrong? Each list in tests/mutations/ names a source file, the test that
// guards it, and small ways to break the source. This breaks it one way at a time and runs the test: every
// break must make a test fail. A test that passes on broken code proves nothing (docs/ADR-010).
//
//   bun run mutate                  every list
//   bun run mutate auth people      tests/mutations/auth.json and people.json only (a partial run)
//   bun run mutate --check          only: is every list well formed and every "from" found exactly once?
//   bun run mutate --changed main   the lists whose source, test or list differ from a git ref (a partial run)
//   --force      run every change again, also the ones the record holds
//   --jobs <n>   workers at the same time (default JOBS below)
//   --verbose    one line for every change, not only for what was not noticed
//
// IT NEVER WRITES INTO THE PROJECT. The first tool rewrote the real source file and put it back in a
// `finally`; a run that was cut off left the source broken, twice (docs/research/test-speed-2026-11-15.md).
// Now each worker has its own copy of the working tree in a folder outside the project (MUTATE_HOME, by
// default .mutate-sandbox in the user's profile), with junctions to the node_modules folders. A change is
// written into a copy and nowhere else: everything this tool changes on disk goes through sandbox() below,
// which refuses any path outside that folder. A run that is killed leaves a folder there, which the next
// start removes, and the project as it was.
//
// What a run does:
//   1. the static check (--check): shape, files, every "from" exactly once. No test is started for a list
//      that fails it;
//   2. a baseline: each test command once in an unchanged copy. It must pass, and its time sets the limit of
//      a change (five times the baseline, at least 20 seconds);
//   3. the changes, several workers at once, slowest test first, each run stopped at its first failing test;
//   4. whatever was not a plain answer (the code did not load, only a set-up step failed, a time limit) is
//      run once more alone, when nothing else runs, and reported under its own name. NOTICED is a named test
//      that failed. Two things are counted with it and always said, in the list's line and in the last line:
//      a set-up step that failed with an error of its own, and a build that failed (the baseline passed in an
//      unchanged copy, so the change caused it). A time limit never counts, unless the list says the change
//      makes a test wait for ever (`expect: "timeout"`);
//   5. the record: a change that was noticed is not run again while not one file of the copy has changed.
//
// Exit code: 0 every change that was looked at was noticed · 1 wrong use, or a list fails the static check ·
// 2 a change was MISSED · 3 a TIMEOUT · 4 a baseline fails · 5 a change DOES NOT LOAD.
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

// `build` (a command and the folder to run it in) is for code that must be built before its test can see a
// change, as the pages must; `run` replaces `bun test <test>` when the test is not a bun test. Such a command
// is handed MUTATE_JUNIT, the file to write its JUnit report to, and should stop at its first failing test
// (tests/flow/playwright.config.ts does both). `expect: "timeout"` on a change says the break makes a test
// wait for ever: reaching the time limit is then the answer the list asks for.
export type Command = { cmd: string[]; cwd?: string }
export type Change = { from: string; to: string; expect?: 'timeout' }
export type List = { name: string; source: string; test: string; build?: Command; run?: Command; changes: Change[] }

const LISTS = 'tests/mutations'
// The folders a copy reaches through a junction, where the project has them: the packages of the tools, of
// the app, and of the pages (for the lists that build the pages). Never copied, never written to.
const LINKS = ['node_modules', 'settings-app/node_modules', 'settings-app/web/node_modules']
// Workers at once: as many as a 12-core PC has places for programs (tests/pool.ts). The programs a test
// starts wait for a place whatever the number of workers, so more workers than places only wait. The number
// was not measured against others; --jobs tries another.
const JOBS = 4
const MIN_TIMEOUT_MS = 20_000 // with "five times the baseline": the rule cargo-mutants documents
const BASELINE_LIMIT_MS = 300_000 // a baseline has no baseline of its own
const MAX_AGE_MS = 7 * 24 * 3600 * 1000 // a result older than this is asked for again
const BUSY = ['EBUSY', 'EPERM', 'ENOTEMPTY', 'EACCES']

// ---------------------------------------------------------------------------------------------------------
// The sandbox: the one way this tool changes anything on disk.

export function within(parent: string, path: string): boolean {
  const rel = relative(resolve(parent), resolve(path))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

// Removes a folder and what is in it, without ever going through a link. A copy holds junctions to the
// project's node_modules: the link is taken away and its target is not looked at. Windows refuses to delete
// what a program still holds; that is waited for, up to `waitMs`.
export function removeTree(path: string, waitMs = 5000): void {
  const until = Date.now() + waitMs
  const attempt = (act: () => void, target: string): void => {
    for (;;) {
      try { act(); return } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? ''
        if (code === 'ENOENT') return
        if (!BUSY.includes(code) || Date.now() > until) throw e
        // Never through a link: chmod follows one, and a copy's links lead to the real node_modules.
        if (code === 'EPERM' || code === 'EACCES') try { if (!lstatSync(target).isSymbolicLink()) chmodSync(target, 0o666) } catch { /* not ours to change */ }
        Bun.sleepSync(25)
      }
    }
  }
  const go = (at: string): void => {
    let st
    try { st = lstatSync(at) } catch { return }
    if (st.isSymbolicLink() || !st.isDirectory()) { attempt(() => unlinkSync(at), at); return }
    for (;;) {
      for (const name of readdirSync(at)) go(join(at, name))
      try { rmdirSync(at); return } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? ''
        if (code === 'ENOENT') return
        if (!BUSY.includes(code) || Date.now() > until) throw e
        Bun.sleepSync(25) // a program still inside wrote something more: look again
      }
    }
  }
  go(path)
}

// Every write, folder, link, rename and removal of this tool passes own(): a path that is not inside `dir`,
// or that is reached through a link on the way (a junction leads out of the folder), throws.
export function sandbox(dir: string) {
  const root = resolve(dir)
  mkdirSync(root, { recursive: true })
  const own = (path: string): string => {
    const full = resolve(path)
    if (!within(root, full)) throw new Error(`mutate: ${full} is outside the sandbox ${root}: nothing is changed there`)
    for (let up = dirname(full); within(root, up); up = dirname(up)) {
      let st
      try { st = lstatSync(up) } catch { continue }
      if (st.isSymbolicLink()) throw new Error(`mutate: ${full} is reached through the link ${up}: nothing is changed through a link`)
    }
    return full
  }
  return {
    root,
    write(path: string, data: string | Uint8Array): void {
      const full = own(path)
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, data)
    },
    mkdir(path: string): void { mkdirSync(own(path), { recursive: true }) },
    link(target: string, path: string): void {
      const full = own(path)
      mkdirSync(dirname(full), { recursive: true })
      symlinkSync(target, full, 'junction')
    },
    rename(from: string, to: string): void { renameSync(own(from), own(to)) },
    remove(path: string, waitMs?: number): void { removeTree(own(path), waitMs) },
  }
}
type Box = ReturnType<typeof sandbox>

// Where the copies go. Not under AppData: the guard refuses a bot home there, and tests put one beside
// their code. Not inside a git repository: git started in a copy would climb to it. Not inside the project.
export function homeProblem(home: string, root: string): string | null {
  for (const name of ['APPDATA', 'LOCALAPPDATA']) {
    const dir = process.env[name]
    if (dir && (within(dir, home) || resolve(dir).toLowerCase() === resolve(home).toLowerCase())) return `${home} is under ${name}: tests refuse a home there. Set MUTATE_HOME to a folder in the profile.`
  }
  if (within(root, home) || resolve(root).toLowerCase() === resolve(home).toLowerCase()) return `${home} is inside the project: the copies must be outside it.`
  for (let up = resolve(home); ; up = dirname(up)) {
    if (existsSync(join(up, '.git'))) return `${home} is inside the git repository ${up}: git started in a copy would act on it.`
    if (dirname(up) === up) return null
  }
}

// ---------------------------------------------------------------------------------------------------------
// The lists and the static check.

export type Problem = { list: string; text: string }
const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max)
export const label = (c: Change) => `${oneLine(c.from, 60)}  ->  ${oneLine(c.to, 40) || '(removed)'}`
const lf = (text: string) => text.replace(/\r\n/g, '\n') // the lists are written with plain newlines; a checkout may hold CRLF

function times(text: string, part: string): number {
  let n = 0
  for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + 1)) n++
  return n
}
// The text with one change made. Cut and joined by position: a replacement string would read `$&` or `$1`
// in a "to" as a pattern.
export function apply(text: string, c: Change): string {
  const at = text.indexOf(c.from)
  return text.slice(0, at) + c.to + text.slice(at + c.from.length)
}

function isCommand(v: unknown): v is Command {
  const c = v as Command
  return !!c && typeof c === 'object' && Array.isArray(c.cmd) && c.cmd.length > 0 && c.cmd.every(a => typeof a === 'string') && (c.cwd === undefined || typeof c.cwd === 'string')
}
// Reads every list of the project and says what is wrong with each. Reads only: no test, no copy.
export function readLists(root: string): { lists: List[]; problems: Problem[] } {
  const dir = join(root, LISTS)
  const lists: List[] = []
  const problems: Problem[] = []
  if (!existsSync(dir)) return { lists, problems: [{ list: '', text: `no folder ${LISTS} in ${root}` }] }
  const listFiles = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
  // No list at all is a problem, not "every change of 0 lists was noticed".
  if (!listFiles.length) return { lists, problems: [{ list: '', text: `no list in ${LISTS}` }] }
  for (const file of listFiles) {
    const name = file.replace(/\.json$/, '')
    const bad = (text: string) => { problems.push({ list: name, text }) }
    let raw: any
    try { raw = JSON.parse(readFileSync(join(dir, file), 'utf8')) } catch (e) { bad(`SHAPE  not JSON: ${(e as Error).message}`); continue }
    const extra = Object.keys(raw ?? {}).filter(k => !['source', 'test', 'build', 'run', 'changes'].includes(k))
    if (!raw || typeof raw.source !== 'string' || typeof raw.test !== 'string' || !Array.isArray(raw.changes) || !raw.changes.length || extra.length
      || (raw.build !== undefined && !isCommand(raw.build)) || (raw.run !== undefined && !isCommand(raw.run))) {
      bad(`SHAPE  a list is { source, test, changes: [{ from, to }], build?, run? }${extra.length ? `; not known: ${extra.join(', ')}` : ''}`)
      continue
    }
    const list: List = { name, source: raw.source, test: raw.test, build: raw.build, run: raw.run, changes: raw.changes }
    lists.push(list)
    if (!existsSync(join(root, list.test))) bad(`MISSING  the test ${list.test}`)
    let text: string | null = null
    try { if (statSync(join(root, list.source)).isFile()) text = lf(readFileSync(join(root, list.source), 'utf8')) } catch { /* said below */ }
    if (text === null) { bad(`MISSING  the source ${list.source}`); continue }
    const seen = new Set<string>()
    list.changes.forEach((c, i) => {
      const at = `#${i + 1}`
      const more = Object.keys(c ?? {}).filter(k => !['from', 'to', 'expect'].includes(k))
      if (!c || typeof c.from !== 'string' || typeof c.to !== 'string' || !c.from || more.length || (c.expect !== undefined && c.expect !== 'timeout')) { bad(`SHAPE  ${at} a change is { from, to, expect?: "timeout" }`); return }
      if (c.from === c.to) bad(`SHAPE  ${at} changes nothing: ${label(c)}`)
      // Several changes of one "from" are several ways to break one line; the same change twice is a slip.
      const both = JSON.stringify([c.from, c.to])
      if (seen.has(both)) bad(`DUPLICATE  ${at} is an earlier change once more: ${label(c)}`)
      seen.add(both)
      const found = times(text, c.from)
      if (found === 0) bad(`STALE  ${at} (found 0 times in ${list.source}) ${label(c)}`)
      if (found > 1) bad(`AMBIGUOUS  ${at} (found ${found} times in ${list.source}) ${label(c)}`)
    })
  }
  return { lists, problems }
}

// ---------------------------------------------------------------------------------------------------------
// What a copy holds, and its key.

// git's own list of the variables that point it at one repository (git rev-parse --local-env-vars): a run
// started from a git hook inherits them, and git started in a copy or by a test would act on the project.
const GIT_LOCAL = ['GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_OBJECT_DIRECTORY', 'GIT_DIR', 'GIT_WORK_TREE',
  'GIT_IMPLICIT_WORK_TREE', 'GIT_GRAFT_FILE', 'GIT_INDEX_FILE', 'GIT_NO_REPLACE_OBJECTS', 'GIT_REPLACE_REF_BASE', 'GIT_PREFIX', 'GIT_SHALLOW_FILE', 'GIT_COMMON_DIR']
function cleanEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env }
  for (const name of GIT_LOCAL) delete env[name]
  return env
}
function git(root: string, args: string[]): string {
  const r = Bun.spawnSync(['git', '-C', root, ...args], { env: cleanEnv(), stdout: 'pipe', stderr: 'pipe' })
  if (r.exitCode !== 0) throw new Usage(`git ${args.join(' ')} failed in ${root}: ${r.stderr.toString().trim()}`)
  return r.stdout.toString()
}
class Usage extends Error {}

// Every file git knows or would add (tracked, and untracked but not ignored), with the bytes the working
// tree holds now: what a fresh checkout of this state has. No .git, nothing ignored (settings, secrets,
// logs, built pages). The key is a hash over all of it: one byte changed anywhere and nothing is skipped.
// It is that wide on purpose: guarded tests read files of the project by path, not only by import.
function snapshot(root: string): { files: Map<string, Buffer>; key: string } {
  const names = git(root, ['ls-files', '-co', '--exclude-standard', '-z']).split('\0').filter(Boolean).sort()
  const files = new Map<string, Buffer>()
  const hash = createHash('sha256').update(`bun ${Bun.version} ${process.platform} ${process.arch}\0`)
  for (const name of names) {
    let bytes: Buffer
    try { if (!lstatSync(join(root, name)).isFile()) continue; bytes = readFileSync(join(root, name)) } catch { continue } // deleted on disk
    files.set(name, bytes)
    hash.update(`${name}\0${bytes.length}\0`).update(bytes)
  }
  return { files, key: hash.digest('hex') }
}

type Manifest = Map<string, { size: number; mtimeMs: number }>
function makeCopy(box: Box, dir: string, root: string, files: Map<string, Buffer>): Manifest {
  for (const [name, bytes] of files) box.write(join(dir, name), bytes)
  const manifest: Manifest = new Map()
  for (const name of files.keys()) {
    const st = statSync(join(dir, name))
    manifest.set(name, { size: st.size, mtimeMs: st.mtimeMs })
  }
  for (const link of LINKS) {
    let there = false
    try { there = statSync(join(root, link)).isDirectory() } catch { /* the project has none */ }
    if (there) box.link(resolve(root, link), join(dir, link))
  }
  return manifest
}
// Is the copy still what was copied? Says the first difference, or null. Links are never followed. With
// `strayOk` (after a build) new files and folders are let be: they are what the build made.
function dirt(dir: string, manifest: Manifest, strayOk: boolean): string | null {
  const folders = new Set<string>()
  for (const name of manifest.keys()) for (let up = dirname(name); up !== '.'; up = dirname(up)) folders.add(up.replace(/\\/g, '/'))
  let seen = 0
  const walk = (at: string, rel: string): string | null => {
    for (const d of readdirSync(at, { withFileTypes: true })) {
      const name = rel ? `${rel}/${d.name}` : d.name
      if (d.isSymbolicLink()) { if (!LINKS.includes(name)) return `a link appeared: ${name}`; continue }
      if (d.isDirectory()) {
        if (!folders.has(name)) { if (strayOk) continue; return `a folder appeared: ${name}` }
        const inside = walk(join(at, d.name), name)
        if (inside) return inside
        continue
      }
      const was = manifest.get(name)
      if (!was) { if (strayOk) continue; return `a file appeared: ${name}` }
      const st = statSync(join(at, d.name))
      if (st.size !== was.size || st.mtimeMs !== was.mtimeMs) return `a file changed: ${name}`
      seen++
    }
    return null
  }
  return walk(dir, '') ?? (seen === manifest.size ? null : 'a file is gone')
}

// ---------------------------------------------------------------------------------------------------------
// One run of a test command, and what its end means.

const running = new Set<number>()
function killTree(pid: number): void {
  // Ending a program on Windows leaves the programs it started; taskkill /T takes them too.
  if (process.platform === 'win32') Bun.spawnSync(['taskkill', '/PID', String(pid), '/T', '/F'], { stdout: 'ignore', stderr: 'ignore' })
  else try { process.kill(pid, 'SIGKILL') } catch { /* already gone */ }
}
type Ran = { exit: number | null; timedOut: boolean; ms: number; tail: string }
async function exec(cmd: string[], cwd: string, env: Record<string, string | undefined>, limitMs: number): Promise<Ran> {
  const started = performance.now()
  const p = Bun.spawn(cmd, { cwd, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  running.add(p.pid)
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; killTree(p.pid) }, limitMs)
  const said = { text: '' }
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder()
    try { for await (const chunk of stream) said.text = (said.text + decoder.decode(chunk, { stream: true })).slice(-6000) } catch { /* the program was ended */ }
  }
  const output = Promise.all([read(p.stdout), read(p.stderr)])
  const exit = await p.exited
  clearTimeout(timer)
  running.delete(p.pid)
  // A program it started can outlive it with the pipe still open: the output is not waited for for ever.
  await Promise.race([output, Bun.sleep(2000)])
  return { exit, timedOut, ms: performance.now() - started, tail: said.text }
}

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#10;/g, ' ').replace(/&amp;/g, '&')
const attr = (attrs: string, name: string) => unescape(new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1] ?? '')
// The test cases of a JUnit report (bun's or Playwright's) that failed: their name and the kind of failure.
export function failures(xml: string): { name: string; type: string }[] {
  const out: { name: string; type: string }[] = []
  const open = /<testcase\b((?:[^>"]|"[^"]*")*)>/g
  for (let m = open.exec(xml); m; m = open.exec(xml)) {
    if (m[1].trimEnd().endsWith('/')) continue // closed at once: it passed
    const end = xml.indexOf('</testcase>', open.lastIndex)
    const failed = /<(?:failure|error)\b((?:[^>"]|"[^"]*")*)>/.exec(xml.slice(open.lastIndex, end === -1 ? undefined : end))
    if (!failed) continue
    const group = attr(m[1], 'classname')
    const name = attr(m[1], 'name')
    out.push({ name: group && name !== '(unnamed)' ? `${group} > ${name}` : name, type: attr(failed[1], 'type') })
  }
  return out
}
// What one run on changed code says. Only `noticed` and `missed` are answers; the rest is run again alone.
//   noticed  a named test failed on an assertion or an error of its own
//   missed   everything passed
//   limit    the only tests that failed ran into bun's time limit for a test: under load that can be the PC
//   setup    only a set-up step failed (bun reports it as a test named "(unnamed)")
//   noload   the run failed and no test did: the code did not load, or the runner broke
//   timeout  the whole run was ended at its limit
export type FirstKind = 'noticed' | 'missed' | 'limit' | 'setup' | 'noload' | 'timeout' | 'build'
export function classify(r: { exit: number | null; timedOut: boolean; junit: string | null }): { kind: FirstKind; by: string } {
  if (r.timedOut) return { kind: 'timeout', by: '' }
  if (r.exit === 0) return { kind: 'missed', by: '' }
  const failed = failures(r.junit ?? '')
  const named = failed.filter(f => f.name !== '(unnamed)')
  const real = named.find(f => f.type !== 'TimeoutError')
  if (real) return { kind: 'noticed', by: real.name }
  if (named.length) return { kind: 'limit', by: named[0].name }
  // A set-up step that ran into its time limit is a time limit too, as a named test's is: a busy PC does that.
  if (failed.length) return failed.every(f => f.type === 'TimeoutError') ? { kind: 'limit', by: 'a set-up step' } : { kind: 'setup', by: '' }
  return { kind: 'noload', by: '' }
}

// ---------------------------------------------------------------------------------------------------------
// The record of what was noticed, and the report of the last run. Both live in MUTATE_HOME.

// The final word on a change. The first four count as noticed and are kept in the record.
type Status = 'noticed' | 'setup' | 'build' | 'timeout-expected' | 'missed' | 'timeout' | 'noload' | 'notrun'
const PASS: Status[] = ['noticed', 'setup', 'build', 'timeout-expected']
type Entry = { status: Status; by: string; at: number }
type Kept = { key: string; changes: Record<string, Entry>; times: Record<string, number> }
type Store = { version: 1; roots: Record<string, Kept> }
function readStore(file: string): Store {
  try {
    const s = JSON.parse(readFileSync(file, 'utf8'))
    if (s && s.version === 1 && s.roots && typeof s.roots === 'object') return s
  } catch { /* none yet, or cut off while it was written: start again */ }
  return { version: 1, roots: {} }
}
const changeId = (list: List, i: number) => `${list.name}#${i + 1}:${createHash('sha256').update(JSON.stringify(list.changes[i])).digest('hex').slice(0, 16)}`
const commandKey = (list: List) => JSON.stringify([list.test, list.build ?? null, list.run ?? null])

// ---------------------------------------------------------------------------------------------------------

const USAGE = `usage: bun scripts/mutate.ts [list ...] [--check] [--force] [--changed <ref>] [--jobs <n>] [--verbose]
  --root <dir>         the project to work on (default: the one this script is in)
  --min-timeout <ms>   the least time a change gets before it is a TIMEOUT (default ${MIN_TIMEOUT_MS})
  MUTATE_HOME          where the copies and the record go (default: .mutate-sandbox in the profile)`

type Result = { status: Status; by: string; reused: boolean; at: number; ms: number; note: string }
type Worker = { id: number; dir: string | null; generation: number; manifest: Manifest; built: string; junit: string; temp: string }

export async function main(argv: string[]): Promise<number> {
  const flags = { check: false, force: false, verbose: false, jobs: JOBS, root: resolve(import.meta.dir, '..'), changed: '', minTimeout: MIN_TIMEOUT_MS }
  const wanted: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const [name, inline] = argv[i].split(/=(.*)/s)
    const value = () => inline ?? argv[++i] ?? ''
    if (name === '--check') flags.check = true
    else if (name === '--force') flags.force = true
    else if (name === '--verbose') flags.verbose = true
    else if (name === '--jobs') flags.jobs = Number(value())
    else if (name === '--root') flags.root = resolve(value())
    else if (name === '--changed') flags.changed = value()
    else if (name === '--min-timeout') flags.minTimeout = Number(value())
    else if (name.startsWith('-')) throw new Usage(`not known: ${name}`)
    else wanted.push(name)
  }
  if (!Number.isInteger(flags.jobs) || flags.jobs < 1 || flags.jobs > 32) throw new Usage('--jobs is a whole number from 1 to 32')
  if (!(flags.minTimeout >= 100)) throw new Usage('--min-timeout is a number of milliseconds, 100 or more')
  const root = flags.root

  // 1. The static check, before anything is made.
  const all = readLists(root)
  const unknown = wanted.filter(n => !all.lists.some(l => l.name === n) && !all.problems.some(p => p.list === n))
  if (unknown.length) throw new Usage(`no list named ${unknown.join(', ')} in ${LISTS}`)
  let lists = wanted.length ? all.lists.filter(l => wanted.includes(l.name)) : all.lists
  const problems = wanted.length ? all.problems.filter(p => wanted.includes(p.list)) : all.problems
  if (problems.length) {
    for (const p of problems) console.log(`${p.list || LISTS}: ${p.text}`)
    console.log(`\n${problems.length} problem(s) in the lists: no test was started. A STALE or AMBIGUOUS "from" is made exact again by hand, with its meaning kept.`)
    return 1
  }
  const count = (ls: List[]) => ls.reduce((n, l) => n + l.changes.length, 0)
  if (flags.check) {
    console.log(`${lists.length} list(s), ${count(lists)} changes: well formed, and every "from" is found exactly once`)
    return 0
  }

  // 2. The place for the copies.
  const home = resolve(process.env.MUTATE_HOME || join(homedir(), '.mutate-sandbox'))
  const refused = homeProblem(home, root)
  if (refused) throw new Usage(refused)
  const box = sandbox(home)
  const leftovers = sweep(box)

  const snap = snapshot(root)
  for (const list of lists) if (!snap.files.has(list.source)) throw new Usage(`${list.name}: the source ${list.source} is not a file git knows under that spelling (ignored, or written another way)`)
  let whole = !wanted.length
  if (flags.changed) {
    whole = false
    // A name of a commit or a branch and nothing else: git would read a value that starts with a dash as an
    // option, and one of its options writes a file.
    if (!/^[0-9A-Za-z._/@^~-]+$/.test(flags.changed) || flags.changed.startsWith('-')) throw new Usage(`--changed takes a commit or a branch, not "${flags.changed}"`)
    const touched = new Set((git(root, ['diff', '--name-only', flags.changed, '--']) + git(root, ['ls-files', '-o', '--exclude-standard'])).split('\n').map(s => s.trim()).filter(Boolean))
    const under = (path: string) => { const p = path.replace(/^\.\//, '').replace(/\/$/, ''); return [...touched].some(t => t === p || t.startsWith(`${p}/`)) }
    lists = lists.filter(l => under(l.source) || under(l.test) || touched.has(`${LISTS}/${l.name}.json`))
    // Said as it is: "all 0 were noticed" would read as a result.
    if (!lists.length) {
      console.log(`no list has a source, a test or a list file that differs from ${flags.changed}: nothing was run`)
      return 0
    }
  }

  // 3. What the record already holds for exactly this state of the project.
  const storeFile = join(home, 'record.json')
  const rootKey = root.toLowerCase()
  const kept = (): Kept => {
    const store = readStore(storeFile)
    const mine = store.roots[rootKey]
    return mine && mine.key === snap.key ? mine : { key: snap.key, changes: {}, times: mine?.times ?? {} }
  }
  const keep = (change: (mine: Kept) => void): void => {
    const store = readStore(storeFile)
    const mine = kept()
    change(mine)
    store.roots[rootKey] = mine
    box.write(`${storeFile}.tmp`, JSON.stringify(store))
    box.rename(`${storeFile}.tmp`, storeFile)
  }
  const now = Date.now()
  const before = kept()
  const results = new Map<List, Result[]>()
  const todo: { list: List; i: number }[] = []
  for (const list of lists) {
    results.set(list, list.changes.map((_, i) => {
      const e = before.changes[changeId(list, i)]
      if (e && !flags.force && PASS.includes(e.status) && now - e.at < MAX_AGE_MS) return { status: e.status, by: e.by, reused: true, at: e.at, ms: 0, note: '' }
      todo.push({ list, i })
      return null as unknown as Result
    }))
  }

  // 4. Printing: one line a list when its last change has its final word, details only for what was not noticed.
  const when = (at: number) => new Date(at).toLocaleString('sv-SE').slice(0, 16)
  const WORDS: Record<Status, string> = { noticed: 'noticed', setup: 'noticed by set-up', build: 'noticed by the build', 'timeout-expected': 'timeout, as its list says',
    missed: 'MISSED', timeout: 'TIMEOUT', noload: 'DOES NOT LOAD', notrun: 'NOT RUN: BASELINE FAILS' }
  const printed = new Set<List>()
  const line = (list: List): void => {
    const rs = results.get(list)!
    if (printed.has(list) || rs.some(r => !r)) return
    printed.add(list)
    const n = (s: Status) => rs.filter(r => r.status === s).length
    const passed = rs.filter(r => PASS.includes(r.status)).length
    const reused = rs.filter(r => r.reused)
    const sides = [n('setup') ? `${n('setup')} by set-up` : '', n('build') ? `${n('build')} by the build` : '', n('timeout-expected') ? `${n('timeout-expected')} by a timeout its list expects` : '',
      reused.length === rs.length ? `not run again: unchanged since ${when(Math.min(...reused.map(r => r.at)))}` : reused.length ? `${reused.length} not run again` : ''].filter(Boolean)
    const fails = (['missed', 'timeout', 'noload', 'notrun'] as Status[]).filter(s => n(s)).map(s => `${n(s)} ${WORDS[s]}`)
    const seconds = rs.reduce((t, r) => t + r.ms, 0) / 1000
    console.log(`${list.name.padEnd(24)} ${String(rs.length).padStart(3)} changes: ${[`${passed} noticed${sides.length ? ` (${sides.join(', ')})` : ''}`, ...fails].join(', ')}${seconds ? `  ${seconds.toFixed(1)} s` : ''}`)
    rs.forEach((r, i) => {
      if (flags.verbose || !PASS.includes(r.status) || r.note) console.log(`    ${WORDS[r.status].padEnd(8)} #${i + 1}  ${label(list.changes[i])}${r.by ? `  [${r.by}]` : ''}${r.note ? `  (${r.note})` : ''}`)
    })
  }
  for (const list of lists) line(list)

  const started = performance.now()
  const baselines: Record<string, number> = {}
  let cleanup = (): void => {}
  if (todo.length) {
    // 5. The run's own folder: an owner file (so a later start knows whether this run is alive), and for each
    // worker a copy, a JUnit file and a temp folder. A worker's number is not one a living run has: tests take
    // their ports from it (tests/port.ts, tests/flow/playwright.config.ts).
    const runDir = join(home, `run-${Date.now().toString(36)}-${process.pid}`)
    box.write(join(runDir, 'owner.json'), JSON.stringify({ pid: process.pid, at: Date.now(), root }))
    const taken = new Set<number>()
    for (const run of readdirSync(home)) {
      if (!run.startsWith('run-') || join(home, run) === runDir) continue
      try { for (const name of readdirSync(join(home, run))) { const m = /^w(\d+)/.exec(name); if (m) taken.add(Number(m[1])) } } catch { /* gone meanwhile */ }
    }
    const workers: Worker[] = []
    for (let id = 0; workers.length < Math.min(flags.jobs, todo.length); id++) {
      if (taken.has(id)) continue
      box.mkdir(join(runDir, `w${id}`))
      box.mkdir(join(runDir, `t${id}`))
      workers.push({ id, dir: null, generation: 0, manifest: new Map(), built: '', junit: join(runDir, `w${id}.xml`), temp: join(runDir, `t${id}`) })
    }
    let cleaned = false
    cleanup = () => {
      if (cleaned) return
      cleaned = true
      for (const pid of running) killTree(pid)
      try { box.remove(runDir) } catch { console.log(`left behind (a program is still inside): ${runDir}. The next start removes it; do not delete it with another tool.`) }
    }
    const stop = () => { cleanup(); process.exit(130) }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)

    const base = cleanEnv()
    // The tests' temp folder is the worker's own, inside the run's folder: a run stopped at its first
    // failing test runs no clean-up of its own (bun 1.4.4 with --bail: no afterAll, measured), and what it
    // leaves goes with the run. What every test process on the PC must share (the places of tests/pool.ts)
    // stays in the PC's real temp folder.
    for (const name of Object.keys(base)) if (['TEMP', 'TMP', 'TMPDIR'].includes(name.toUpperCase())) delete base[name]
    const envOf = (w: Worker) => ({ ...base, TEMP: w.temp, TMP: w.temp, TMPDIR: w.temp, MUTATE_WORKER: String(w.id), MUTATE_JUNIT: w.junit, MUTATE_REAL_TEMP: process.env.MUTATE_REAL_TEMP || tmpdir() })
    const sig = (list: List) => (list.build ? JSON.stringify(list.build) : '')
    const drop = (w: Worker): void => {
      if (w.dir) try { box.remove(w.dir) } catch { /* a program is still inside: it goes with the run's folder */ }
      w.dir = null
      w.generation++
      w.built = ''
    }
    // A clean copy for this worker. One that holds what a build made is used again only for the same build.
    const copyFor = (w: Worker, list: List): string => {
      if (w.dir && w.built && w.built !== sig(list)) drop(w)
      if (!w.dir) {
        w.dir = join(runDir, `w${w.id}${w.generation ? `-${w.generation}` : ''}`)
        w.manifest = makeCopy(box, w.dir, root, snap.files)
      }
      return w.dir
    }
    // After a run: is the copy still clean? If not it is thrown away, and the next change gets a new one.
    const settle = (w: Worker, list: List, killed: boolean): void => {
      w.built = sig(list)
      const why = killed ? 'its run was ended' : dirt(w.dir!, w.manifest, !!list.build)
      if (why) drop(w)
    }
    const testCommand = (w: Worker, list: List): Command => list.run ?? { cmd: [process.execPath, 'test', '--bail', '--no-orphans', '--reporter=junit', `--reporter-outfile=${w.junit}`, list.test] }
    const limits = new Map<string, { test: number; build: number }>()
    const limitOf = (ms: number) => Math.max(flags.minTimeout, 5 * ms)

    // The baseline of one test command, in an unchanged copy.
    const baseline = async (w: Worker, list: List): Promise<{ ok: boolean; tail: string; ms: number }> => {
      const dir = copyFor(w, list)
      let buildMs = 0
      let r: Ran | null = null
      if (list.build) {
        r = await exec(list.build.cmd, join(dir, list.build.cwd ?? '.'), envOf(w), BASELINE_LIMIT_MS)
        buildMs = r.ms
      }
      if (!r || (r.exit === 0 && !r.timedOut)) {
        box.remove(w.junit)
        const t = testCommand(w, list)
        r = await exec(t.cmd, join(dir, t.cwd ?? '.'), envOf(w), BASELINE_LIMIT_MS)
      }
      const ok = r.exit === 0 && !r.timedOut
      settle(w, list, r.timedOut)
      if (ok) limits.set(commandKey(list), { test: limitOf(r.ms), build: limitOf(buildMs) })
      return { ok, tail: r.timedOut ? `${r.tail}\n(ended at the baseline's limit of ${BASELINE_LIMIT_MS / 1000} s)` : r.tail, ms: r.ms + buildMs }
    }
    // One change, written into this worker's copy, tested, and taken out again.
    const attempt = async (w: Worker, list: List, i: number): Promise<{ kind: FirstKind; by: string; ms: number }> => {
      const dir = copyFor(w, list)
      const original = snap.files.get(list.source)!
      const limit = limits.get(commandKey(list))!
      let killed = false
      let ms = 0
      try {
        box.write(join(dir, list.source), apply(lf(original.toString('utf8')), list.changes[i]))
        if (list.build) {
          const b = await exec(list.build.cmd, join(dir, list.build.cwd ?? '.'), envOf(w), limit.build)
          ms += b.ms
          killed = b.timedOut
          if (b.timedOut) return { kind: 'timeout', by: '', ms }
          if (b.exit !== 0) return { kind: 'build', by: '', ms }
        }
        box.remove(w.junit)
        const t = testCommand(w, list)
        const r = await exec(t.cmd, join(dir, t.cwd ?? '.'), envOf(w), limit.test)
        ms += r.ms
        killed = r.timedOut
        let junit: string | null = null
        try { junit = readFileSync(w.junit, 'utf8') } catch { /* none written: the run broke before any test */ }
        return { ...classify({ exit: r.exit, timedOut: r.timedOut, junit }), ms }
      } finally {
        if (!killed) {
          box.write(join(dir, list.source), original)
          const st = statSync(join(dir, list.source))
          w.manifest.set(list.source, { size: st.size, mtimeMs: st.mtimeMs })
        }
        settle(w, list, killed)
      }
    }
    const final = (list: List, i: number, status: Status, by: string, ms: number, note = ''): void => {
      const at = Date.now()
      results.get(list)![i] = { status, by, reused: false, at, ms, note }
      if (PASS.includes(status)) keep(mine => { mine.changes[changeId(list, i)] = { status, by, at } })
      line(list)
    }

    // 6. The work: a baseline for each test command, then its changes. Slowest first. Worker 0 does the lists
    // with a build (one copy holds what the build made, and one browser at a time uses the pages); the others
    // take the rest.
    type Task = { est: number; build: boolean; order: number; go: (w: Worker) => Promise<void> }
    const queue: Task[] = []
    let order = 0
    const unsettled: { list: List; i: number; first: FirstKind; ms: number }[] = []
    const failedBaselines: { lists: List[]; tail: string }[] = []
    const changeTasks = (group: List[], est: number): void => {
      for (const list of group) list.changes.forEach((_, i) => {
        if (results.get(list)![i]) return
        queue.push({ est, build: !!list.build, order: order++, go: async w => {
          const r = await attempt(w, list, i)
          if (r.kind === 'noticed') final(list, i, 'noticed', r.by, r.ms)
          else if (r.kind === 'missed') final(list, i, 'missed', '', r.ms)
          else unsettled.push({ list, i, first: r.kind, ms: r.ms })
        } })
      })
    }
    const groups = new Map<string, List[]>()
    for (const { list } of todo) {
      const g = groups.get(commandKey(list)) ?? []
      if (!g.includes(list)) g.push(list)
      groups.set(commandKey(list), g)
    }
    for (const [key, group] of groups) {
      queue.push({ est: before.times[key] ?? Number.MAX_SAFE_INTEGER, build: !!group[0].build, order: order++, go: async w => {
        const b = await baseline(w, group[0])
        if (!b.ok) { failedBaselines.push({ lists: group, tail: b.tail }); return }
        baselines[key] = b.ms
        changeTasks(group, b.ms)
      } })
    }
    const pool = async (): Promise<void> => {
      let busy = 0
      let waiting: (() => void)[] = []
      await Promise.all(workers.map(async (w, n) => {
        for (;;) {
          const mine = queue.filter(t => n === 0 || workers.length === 1 || !t.build).sort((a, b) => (n === 0 ? Number(b.build) - Number(a.build) : 0) || b.est - a.est || a.order - b.order)[0]
          if (!mine) {
            if (!busy) return
            await new Promise<void>(wake => waiting.push(wake))
            continue
          }
          queue.splice(queue.indexOf(mine), 1)
          busy++
          try { await mine.go(w) } finally {
            busy--
            const wake = waiting
            waiting = []
            for (const f of wake) f()
          }
        }
      }))
    }
    try {
      await pool()
      // A baseline that failed while others ran is tried once more alone. Still failing: its changes are
      // not run, and none of them is called noticed.
      for (const f of failedBaselines.splice(0)) {
        const again = await baseline(workers[0], f.lists[0])
        if (again.ok) {
          baselines[commandKey(f.lists[0])] = again.ms
          console.log(`the baseline of ${f.lists[0].test} failed beside other runs and passed alone`)
          changeTasks(f.lists, again.ms)
          continue
        }
        console.log(`\nBASELINE FAILS: ${f.lists[0].test} does not pass on unchanged code in a copy (lists: ${f.lists.map(l => l.name).join(', ')}). Its end:\n${again.tail.trim().split('\n').slice(-25).map(l => `    ${l}`).join('\n')}\n`)
        for (const list of f.lists) list.changes.forEach((_, i) => { if (!results.get(list)![i]) final(list, i, 'notrun', '', 0) })
      }
      await pool()
      // What was not a plain answer, once more, alone: with nothing beside it, a time limit is not the PC's.
      for (const u of unsettled.splice(0)) {
        const r = await attempt(workers[0], u.list, u.i)
        const expectsTimeout = u.list.changes[u.i].expect === 'timeout'
        const timedOut = r.kind === 'timeout' || r.kind === 'limit'
        const status: Status = r.kind === 'noticed' ? 'noticed' : r.kind === 'missed' ? 'missed' : r.kind === 'setup' ? 'setup' : r.kind === 'build' ? 'build' : r.kind === 'noload' ? 'noload' : expectsTimeout ? 'timeout-expected' : 'timeout'
        const same = r.kind === u.first || (timedOut && (u.first === 'timeout' || u.first === 'limit'))
        const notes = [same ? '' : `beside other runs it was "${u.first}"; alone it is this`,
          r.kind === 'limit' ? `the test ran into its own time limit: ${r.by}` : '',
          status === 'noticed' && expectsTimeout ? 'its list expects a timeout: take the mark away' : ''].filter(Boolean)
        final(u.list, u.i, status, r.kind === 'limit' ? '' : r.by, u.ms + r.ms, notes.join('; '))
      }
    } finally {
      cleanup()
      process.off('SIGINT', stop)
      process.off('SIGTERM', stop)
    }
    keep(mine => { Object.assign(mine.times, baselines) })
  }

  // 7. The summary. A partial run never says the words of a whole one.
  const flat = [...results.entries()].flatMap(([list, rs]) => rs.map((r, i) => ({ list: list.name, n: i + 1, change: label(list.changes[i]), ...r })))
  const n = (s: Status) => flat.filter(r => r.status === s).length
  const noticed = flat.filter(r => PASS.includes(r.status)).length
  const reused = flat.filter(r => r.reused).length
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  const ran = `${flat.length - reused} run now in ${seconds} s, ${reused} not run again${reused ? ' (unchanged since they were noticed)' : ''}`
  const bad = (['missed', 'timeout', 'noload', 'notrun'] as Status[]).filter(s => n(s)).map(s => `${n(s)} ${WORDS[s]}`).join(', ')
  const scope = whole ? `${lists.length} lists, ${flat.length} changes` : `partial run, ${lists.length} of ${all.lists.length} lists, ${flat.length} changes`
  // Said every time there is one: these count as noticed and are not a named test that failed.
  const other = [n('setup') ? `${n('setup')} by a set-up step` : '', n('build') ? `${n('build')} by the build` : '', n('timeout-expected') ? `${n('timeout-expected')} by a timeout its list expects` : ''].filter(Boolean)
  const how = other.length ? `, of them ${other.join(', ')}` : ''
  if (leftovers) console.log(leftovers)
  if (bad) console.log(`\nNOT every change was noticed: ${bad}. ${scope} (${ran})`)
  else if (whole) console.log(`\nevery change of every list was noticed${how}: ${scope} (${ran})`)
  else console.log(`\n${scope}: all ${noticed} were noticed${how} (${ran}). The other lists were not looked at.`)
  box.write(join(home, 'last-run.json'), JSON.stringify({ root, key: snap.key, at: Date.now(), whole, jobs: flags.jobs, seconds: Number(seconds), ran: flat.length - reused, reused, baselines, changes: flat }, null, 1))
  return n('missed') ? 2 : n('timeout') ? 3 : n('notrun') ? 4 : n('noload') ? 5 : 0
}

// Folders of runs that are gone (killed, or a PC that went down): removed at the next start. A run that is
// alive (its owner's process id answers) is another session's and is left alone.
function sweep(box: Box): string {
  const alive = (pid: number): boolean => {
    try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' }
  }
  const left: string[] = []
  for (const name of readdirSync(box.root)) {
    const dir = join(box.root, name)
    if (!name.startsWith('run-')) continue
    try {
      if (!lstatSync(dir).isDirectory()) continue
      let owner = 0
      try { owner = Number(JSON.parse(readFileSync(join(dir, 'owner.json'), 'utf8')).pid) } catch { if (Date.now() - statSync(dir).mtimeMs < 60_000) continue } // being made this moment
      if (owner && alive(owner)) continue
      box.remove(dir, 3000)
    } catch { left.push(dir) }
  }
  return left.length ? `still in use by a program of a run that is gone, left for the next start: ${left.join(', ')}` : ''
}

if (import.meta.main) {
  try {
    process.exit(await main(process.argv.slice(2)))
  } catch (e) {
    if (!(e instanceof Usage)) throw e
    console.error(`${e.message}\n\n${USAGE}`)
    process.exit(1)
  }
}
