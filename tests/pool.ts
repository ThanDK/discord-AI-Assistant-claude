// Programs the tests start, and how many of them run at the same time on this PC.
//
// 1. A POOL, for a file whose cases each start one program. Such a test used to wait for its program with
//    spawnSync, so the programs of a file ran one after another: 492 guard starts took 17 seconds, 30 starts of
//    discord-bot.ps1 took 19 (docs/research/test-speed-2026-11-15.md). A file declares each start as a job
//    while it loads, one beforeAll runs them all, several at once, and each test asserts on its own job:
//
//      const jobs = pool()
//      const r = jobs.add(() => run(['bun', GUARD], { stdin: body }))   // while the file loads: nothing starts
//      beforeAll(jobs.run, RUN_LIMIT_MS)                                 // every job, a few at a time
//      test('...', () => { expect(r().code).toBe(2) })                  // the test asserts its own case
//
//    Why not started from inside the tests: when a test passes its time limit bun ends every program the test
//    process has running (measured on bun 1.4.4: "killed 4 dangling processes"), so one slow case would take
//    the programs of the next tests with it. In a beforeAll no test is running. A job that fails, or a program
//    that passes its own limit, fails the one test that asks for it and no other.
//
// 2. PLACES, for the whole PC. Starting programs does not get faster with more of them at once: 12 workers
//    each starting git, PowerShell or Claude Code made every start three to six times slower than alone
//    (measured on 12 cores, 2026-11-15: a test of 2.3 seconds took 5 to 6 and was cut off at its limit, 10
//    tests failed in one run). So there is a fixed number of places, shared by every test process on the PC
//    whatever started it (`bun test --parallel` with any number of workers, a second run beside it, the
//    mutation tool's workers): a pool job holds a place while its program runs, and a file that starts
//    programs one after another holds one from its first test to its last (heavy()). The files that start no
//    program take none and run on every core.
import { afterAll, beforeAll } from 'bun:test'
import { mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown }

// How many programs at once on the PC: a third of its logical cores. Measured with the whole suite on 12 logical
// cores (6 real ones, a game using a fifth of them beside the run; docs/ADR-016 has the table): with 4 places
// the longest test stayed under four fifths of its limit, with 5 it reached nine tenths, with none 10 tests
// were cut off. A 2- or 4-core CI runner gets one place: its programs run one after another, as before.
// TEST_PLACES is for measuring another number.
export const PLACES = Math.max(1, Number(process.env.TEST_PLACES) || Math.floor(availableParallelism() / 3))
// The time one program gets: what a test had while it started the program itself (bun's default limit).
export const JOB_LIMIT_MS = 5000
// The limit of a beforeAll that runs a pool or waits for a place. It is no budget for the programs: each has
// its own limit in run(), and a healthy pool ends in seconds. Bun gives a hook 5 seconds unless told, which is
// less than a few hundred programs need, or a wait for a place behind other files, so these hooks get a limit
// no healthy run comes near.
export const RUN_LIMIT_MS = 600_000

// A place is a file one process made and no other can make while it is there (the "wx" flag: create, or fail).
// It holds the maker's process id, so a place whose process is gone (a run that was killed) is taken back.
// The mutation tool gives its test processes a temp folder of their own (scripts/mutate.ts) and names the PC's
// real one in MUTATE_REAL_TEMP: the places are for the whole PC, so they stay there.
const DIR = join(process.env.MUTATE_REAL_TEMP || tmpdir(), 'discord-coordinator-test-places')
function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' }
}
// Makes the file if no process that is still alive has made it: true when it is now this process's. It is the
// one way a test process keeps others of the PC out of something: a place below, and a thing that is made once
// for the PC (tests/settings/stand-in-build.ts). The folder must be there.
export function claim(file: string): boolean {
  for (let again = 0; again < 2; again++) {
    try {
      writeFileSync(file, String(process.pid), { flag: 'wx' })
      return true
    } catch (e) {
      // EEXIST: taken. EPERM, EACCES, EBUSY: Windows says so of a file another process is giving back this
      // very moment (it is being deleted): taken as well, and looked at again on the next round.
      if (!['EEXIST', 'EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
    }
    // Taken. By a process that is gone? Then it is free again. An empty one is being written this moment,
    // unless it has been empty for ten seconds: its maker was ended between making it and writing in it.
    let gone = false
    try {
      const owner = Number(readFileSync(file, 'utf8'))
      gone = owner > 0 ? !alive(owner) : Date.now() - statSync(file).mtimeMs > 10_000
    } catch { /* given back while we looked: the second try takes it */ }
    if (!gone) return false
    try { unlinkSync(file) } catch { /* another process took it back first */ }
  }
  return false
}
let made = false
function take(): string | null {
  if (!made) { mkdirSync(DIR, { recursive: true }); made = true }
  for (let n = 0; n < PLACES; n++) {
    const file = join(DIR, String(n))
    if (claim(file)) return file
  }
  return null
}
// Waits for a place and returns the function that gives it back.
export async function place(): Promise<() => void> {
  for (;;) {
    const file = take()
    if (file) return () => { try { unlinkSync(file) } catch { /* already gone */ } }
    await Bun.sleep(30)
  }
}
// For a test file that starts programs one after another inside its tests (git through the app, the app
// itself, a script): it holds one place from before its first test until after its last. Call it first in the
// file, before the file's own beforeAll, so that what that builds is inside the place too.
export function heavy(): void {
  let giveBack: (() => void) | null = null
  beforeAll(async () => { giveBack = await place() }, RUN_LIMIT_MS)
  afterAll(() => { giveBack?.() })
}

export function pool() {
  const jobs: (() => Promise<void>)[] = []
  let ran = false
  return {
    // Declares a job. The function it returns gives the job's result once run() has finished.
    add<T>(job: () => Promise<T>): () => T {
      if (ran) throw new Error('pool: a job declared after the pool ran never runs')
      let settled: Settled<T> | null = null
      jobs.push(async () => {
        const giveBack = await place()
        try { settled = { ok: true, value: await job() } } catch (error) { settled = { ok: false, error } } finally { giveBack() }
      })
      return () => {
        const s = settled as Settled<T> | null
        if (!s) throw new Error('pool: this job has not run (is `beforeAll(jobs.run, RUN_LIMIT_MS)` in the file, and did it finish?)')
        if ('error' in s) throw s.error
        return s.value
      }
    },
    // Runs every declared job in the order they were declared, each in a place of the PC: as many at once as
    // there are places, fewer while other test processes hold some.
    async run(): Promise<void> {
      ran = true
      let next = 0
      await Promise.all(Array.from({ length: Math.min(PLACES, jobs.length) }, async () => {
        for (;;) {
          const job = jobs[next++]
          if (!job) return
          await job()
        }
      }))
    },
    count: (): number => jobs.length,
  }
}

export type Ran = { code: number; out: string; err: string }
// One program, run to its end without holding the test process: what Bun.spawnSync gave, as a promise. A
// program that does not end is ended at the limit, and that is an error for the test that asks for the
// result: it has no exit code a test could take for an answer.
export async function run(cmd: string[], o: { cwd?: string; env?: Record<string, string | undefined>; stdin?: string | Uint8Array; limitMs?: number } = {}): Promise<Ran> {
  const limitMs = o.limitMs ?? JOB_LIMIT_MS
  const p = Bun.spawn(cmd, {
    cwd: o.cwd, env: o.env, timeout: limitMs,
    stdin: o.stdin === undefined ? 'ignore' : typeof o.stdin === 'string' ? Buffer.from(o.stdin) : o.stdin,
    stdout: 'pipe', stderr: 'pipe',
  })
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited])
  if (p.signalCode) throw new Error(`${cmd[0]} did not end by itself (${p.signalCode}); a program gets ${limitMs} ms here`)
  return { code, out, err }
}
