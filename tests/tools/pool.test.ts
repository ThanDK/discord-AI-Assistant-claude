// tests/pool.ts runs the programs of about 800 assertions (the guard's cases, guard-roles, guard-check,
// log-digest, config-dir, cli-safe). A test there reads the result of a job that ran before it, so the pool
// must never hand back a result that is not one: these are its three ways to fail, and the one place where it
// rests on what Bun does on Windows (a program ended at its limit is reported with a signal).
import { beforeAll, describe, expect, test } from 'bun:test'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const bun = (code: string) => [process.execPath, '-e', code]

// Declared while the file loads and run in one beforeAll, as every file that uses the pool does: a job waits
// for one of the PC's places, and in a whole run that wait can be longer than a test's own five seconds (this
// file's first version ran its pool inside the tests, and two of them were cut off beside the other files).
const jobs = pool()
const first = jobs.add(async () => 'first')
const broken = jobs.add(async () => { throw new Error('this job broke') })
const afterTheBrokenOne = jobs.add(async () => 'after the broken one')
const program = jobs.add(() => run(bun(`console.log('to out'); console.error('to err'); process.exit(3)`)))
const fed = jobs.add(() => run(bun(`console.log((await Bun.stdin.text()).toUpperCase())`), { stdin: 'asked' }))
// If this did not throw, a program that was ended would come back with an exit code, and a test that only
// asks "is the code not 0" would take that for the program's answer.
const ended = jobs.add(() => run(bun(`await Bun.sleep(30000)`), { limitMs: 400 }))
beforeAll(jobs.run, RUN_LIMIT_MS)

describe('a pool of jobs', () => {
  test('each job gives its own result, to the test that asks for it', () => {
    expect(jobs.count()).toBe(6)
    expect(first()).toBe('first')
  })

  test('a job that threw throws again for the test that asks, and the jobs after it still ran', () => {
    expect(() => broken()).toThrow('this job broke')
    expect(afterTheBrokenOne()).toBe('after the broken one')
  })

  test('a result asked for before the pool ran is an error, never an empty answer', () => {
    const notRun = pool()
    const early = notRun.add(async () => 'late')
    expect(() => early()).toThrow('has not run')
  })

  test('a job declared after the pool ran is refused: it would never run', () => {
    expect(() => jobs.add(async () => 2)).toThrow('declared after the pool ran')
  })
})

describe('one program', () => {
  test('gives its exit code and what it wrote to both streams', () => {
    expect(program().code).toBe(3)
    expect(program().out.trim()).toBe('to out')
    expect(program().err.trim()).toBe('to err')
  })

  test('is handed its input', () => {
    expect(fed().out.trim()).toBe('ASKED')
  })

  test('ended at its limit is an error for the test that asks, not an exit code', () => {
    let said = ''
    try { ended() } catch (e) { said = (e as Error).message }
    expect(said).toContain('did not end by itself')
    expect(said).toContain('400 ms')
  })
})
