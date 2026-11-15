// tests/settings/stand-in-build.ts makes the program that four test files put in PowerShell's place, once for
// the PC. On 2026-11-15 that build was ended by a hook's five seconds on GitHub's machine and said nothing of
// why (docs/ADR-016, part 4). These are the ways the making can go: asked for by several at once, a maker that
// fails, a maker whose process is gone, and a build that is ended at its limit. The makers here are small
// functions, so no test waits for a real build; the stand-in itself is built and used by the files that need
// it (tests/settings/script.test.ts, tunnel.test.ts, botctl.test.ts, slow-script.test.ts).
import { beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RUN_LIMIT_MS, pool } from '../pool'
import { build, once } from '../settings/stand-in-build'
import { tempDir } from '../settings/temp'

// The two cases that start a program run in the pool, in one beforeAll, as in every file that uses it: a job
// waits for one of the PC's places, and beside the other files that wait can be longer than a test has.
const jobs = pool()
const goneProcess = jobs.add(async () => {
  const p = Bun.spawn([process.execPath, '-e', ''], { stdout: 'ignore', stderr: 'ignore' })
  await p.exited
  return p.pid
})
const cutDir = join(tempDir('stand-in-cut-'), 'made')
const cut = jobs.add(() => once(cutDir, dir => build(dir, 50)).then(() => 'built', (e: unknown) => (e as Error).message))
beforeAll(jobs.run, RUN_LIMIT_MS)

describe('a folder that is made once for the PC', () => {
  test('is made one time, however many ask at the same moment, and not again for one who asks later', async () => {
    const dir = join(tempDir('once-'), 'made')
    let made = 0
    const make = async (at: string) => { made++; await Bun.sleep(150); writeFileSync(join(at, 'thing'), 'made') }
    await Promise.all([once(dir, make), once(dir, make), once(dir, make)])
    await once(dir, make)
    expect(made).toBe(1)
    expect(existsSync(join(dir, 'thing'))).toBe(true)
    expect(existsSync(`${dir}.making`)).toBe(false)
  })

  test('a maker that fails says why, leaves nothing that passes for made, and the next to ask makes it', async () => {
    const dir = join(tempDir('once-'), 'made')
    const failed = await once(dir, async at => { writeFileSync(join(at, 'half'), ''); throw new Error('the maker broke') }).catch((e: unknown) => (e as Error).message)
    expect(failed).toBe('the maker broke')
    expect(existsSync(join(dir, 'ready'))).toBe(false)
    expect(existsSync(`${dir}.making`)).toBe(false)
    await once(dir, async at => { writeFileSync(join(at, 'thing'), 'made') })
    expect(existsSync(join(dir, 'thing'))).toBe(true)
    // What the failed maker left is not part of what was made.
    expect(existsSync(join(dir, 'half'))).toBe(false)
  })

  test('a maker whose process is gone holds nobody up: what it left half made is made again', async () => {
    const dir = join(tempDir('once-'), 'made')
    // As a process that was ended while making leaves it: its claim, and a folder with no `ready` in it.
    await once(dir, async at => { writeFileSync(join(at, 'half'), '') })
    unlinkSync(join(dir, 'ready'))
    writeFileSync(`${dir}.making`, String(goneProcess()))
    let made = 0
    await once(dir, async at => { made++; writeFileSync(join(at, 'thing'), 'made') })
    expect(made).toBe(1)
    expect(existsSync(join(dir, 'half'))).toBe(false)
    expect(existsSync(join(dir, 'ready'))).toBe(true)
  })
})

describe('the build of the stand-in', () => {
  test('is the only program a test file builds: another would be on its own hook\'s clock again', () => {
    // The fault of 2026-11-15 was a build inside a hook with the default limit, four times over. A new test
    // that needs a program built asks stand-in-build.ts for it (once(), and a hook like standInBuilt()).
    // This case has no row in tests/reads.json, on purpose: a row for every test file would make `bun run quick`
    // run this file with any test that changed. The gates run it (scripts/ci/checks.ps1).
    const tests = join(import.meta.dir, '..')
    const flag = '--' + 'compile'
    const builders = ['settings/**/*.ts', 'tools/**/*.ts']
      .flatMap(pattern => [...new Bun.Glob(pattern).scanSync({ cwd: tests })])
      .filter(file => readFileSync(join(tests, file), 'utf8').includes(flag))
      .map(file => file.replaceAll('\\', '/'))
    expect(builders).toEqual(['settings/stand-in-build.ts'])
  })


  test('ended at its limit says that it was ended and after how long, and nothing passes for built', () => {
    expect(cut()).toContain('the stand-in was not built')
    expect(cut()).toContain('did not end by itself')
    expect(cut()).toContain('50 ms')
    expect(existsSync(join(cutDir, 'ready'))).toBe(false)
  })
})
