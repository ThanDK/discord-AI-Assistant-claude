// The program that stands in for PowerShell (./stand-in.ts says what the tests do with it), built once for
// the PC and used by every test file and every run after that.
//
// `bun build --compile` writes a whole bun for each program it makes: 115 MB. Until 2026-11-15 each of the four
// test files that need a stand-in built one of its own inside a beforeAll, and three of those hooks had bun's
// default limit of five seconds. The build takes 0.4 seconds on the owner's PC, and it passed on GitHub's
// machine for as long as the files ran one after another. With four files at once it was ended at the hook's
// limit there in one run of two (run 43700824358; the run after it passed on the same code), and the error
// read "the stand-in did not build:" with nothing after it, because a program that is ended writes no reason
// (docs/ADR-016, part 4). So:
//  - one program serves every file and every run. It is kept in the PC's temp folder, in a folder named after
//    its source and the version of bun, and is built again only when one of the two changes;
//  - the one build that is left is not on a test's clock or a default hook's: standInBuilt() gives its hook
//    the limit of a hook that waits (RUN_LIMIT_MS, tests/pool.ts), and the build has a limit of its own, which
//    is there to end a build that hangs. A build that is ended says that it was, and after how long.
// No test's limit changed: every test that calls the stand-in still has bun's five seconds.
import { beforeAll } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { RUN_LIMIT_MS, claim, run } from '../pool'
import { remove } from './temp'

// What one command answers: text on stdout and stderr, the exit code, a wait before answering, and a file
// to write when it ends by itself (so a test can tell a program that was killed from one that finished).
export type Answer = { out?: string; err?: string; exit?: number; waitMs?: number; mark?: string }

// What it answers for each command is read from stand-in.json in SETTINGS_ROOT, which the app passes on.
const SOURCE = `
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const at = process.argv.indexOf('-File')
const [command, ...flags] = process.argv.slice(at + 2)
const root = process.env.SETTINGS_ROOT ?? ''
let answers = {}
try { answers = JSON.parse(readFileSync(join(root, 'stand-in.json'), 'utf8')) } catch {}
appendFileSync(join(root, 'stand-in.calls'), JSON.stringify({ command, flags, names: Object.keys(process.env).sort() }) + '\\n')
const a = answers[command] ?? { err: 'stand-in: no answer for ' + command, exit: 1 }
if (a.waitMs) await Bun.sleep(a.waitMs)
if (a.out) process.stdout.write(a.out)
if (a.err) process.stderr.write(a.err)
if (a.mark) writeFileSync(a.mark, 'ended by itself')
process.exit(a.exit ?? 0)
`

// The time the build gets. It is a build, not a test, and this is no budget for it: 0.4 seconds on the owner's
// PC, and on GitHub's machine beside three other test files more than the five seconds it used to have (how
// much more was not measured: scripts/ci/measure.ps1 times it alone in every run there). The limit ends a
// build that hangs, as RUN_LIMIT_MS does for a hook that waits.
export const BUILD_LIMIT_MS = 120_000

// Builds the stand-in into a folder: powershell.exe, the name the app starts.
export async function build(dir: string, limitMs = BUILD_LIMIT_MS): Promise<void> {
  const source = join(dir, 'stand-in.ts')
  writeFileSync(source, SOURCE)
  const built = await run([process.execPath, 'build', '--compile', source, '--outfile', join(dir, 'powershell.exe')], { cwd: dir, limitMs })
    .catch((e: unknown) => { throw new Error(`the stand-in was not built: ${(e as Error).message}`) })
  if (built.code !== 0) throw new Error(`the stand-in did not build (exit ${built.code}): ${(built.err || built.out).trim().slice(0, 300)}`)
}

// Makes a folder once on this PC, however many processes ask for it and however many at the same moment: one
// makes it, the others wait and then find it made. `ready` is written last, so a folder whose maker failed or
// was ended half way is never taken for a made one: the next to ask empties it and makes it again. The maker
// holds no place of the PC (tests/pool.ts): a file that called heavy() holds its one place already, and on a
// PC with one place it would wait for itself.
export async function once(dir: string, make: (dir: string) => Promise<void>): Promise<void> {
  const ready = join(dir, 'ready')
  const making = `${dir}.making`
  mkdirSync(dirname(dir), { recursive: true })
  for (;;) {
    if (existsSync(ready)) return
    if (claim(making)) break
    await Bun.sleep(50)
  }
  try {
    // Made between the look and the claim, by the process that held the claim until now.
    if (existsSync(ready)) return
    remove(dir)
    mkdirSync(dir, { recursive: true })
    await make(dir)
    writeFileSync(ready, new Date().toISOString())
  } finally {
    try { unlinkSync(making) } catch { /* taken back already */ }
  }
}

// Where the built stand-ins of this PC are. The mutation tool gives its test processes a temp folder of their
// own and names the PC's real one in MUTATE_REAL_TEMP (scripts/mutate.ts): the stand-in is for the whole PC.
const HOME = join(process.env.MUTATE_REAL_TEMP || tmpdir(), 'discord-coordinator-test-stand-in')
const DAY_MS = 24 * 60 * 60 * 1000
// A stand-in of another source or another bun, made more than a day ago: nothing asks for it again, and each
// is 115 MB. One that a run of an older checkout is using this moment is refused by Windows and stays.
function dropOld(keep: string): void {
  for (const name of readdirSync(HOME)) {
    const dir = join(HOME, name)
    try {
      if (name !== keep && statSync(dir).isDirectory() && Date.now() - statSync(dir).mtimeMs > DAY_MS) remove(dir, 0)
    } catch { /* in use, or gone meanwhile */ }
  }
}

let asked: Promise<string> | null = null
// The folder that holds the stand-in, built first if this PC does not have it. Await it where no test's clock
// runs: standInBuilt() below is the hook for that.
export function standInDir(): Promise<string> {
  asked ??= (async () => {
    const name = createHash('sha256').update(`${Bun.version} ${Bun.revision}\n${SOURCE}`).digest('hex').slice(0, 16)
    const dir = join(HOME, name)
    await once(dir, async made => { await build(made); dropOld(name) })
    return dir
  })()
  return asked
}

// For a test file, or a describe of one: the stand-in is there before the first test. Returns where it is.
// The limit of this hook is the fix of 2026-11-15: without it the wait is on bun's default clock again.
// `where` is for the test of that (tests/tools/stand-in-hook.test.ts).
export function standInBuilt(where: () => Promise<string> = standInDir): () => string {
  let dir = ''
  beforeAll(async () => { dir = await where() }, RUN_LIMIT_MS)
  return () => {
    if (!dir) throw new Error('the stand-in is not there: the beforeAll that builds it did not finish')
    return dir
  }
}
