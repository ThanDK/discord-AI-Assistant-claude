// The mutation tool's own tests (scripts/mutate.ts, docs/ADR-010). They hold the two harms it must never do:
//   1. change or delete anything outside its sandbox, or through a link. A copy of the project holds junctions
//      to the real node_modules folders, and the tool removes copies all the time;
//   2. call a change "noticed" for anything but a named test that failed.
// Everything here is a made-up folder under the user's profile (the tool refuses a home under AppData, where
// TEMP is). No link in this file points at the real project.
import { beforeAll, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { apply, classify, homeProblem, readLists, removeTree, sandbox } from '../../scripts/mutate'
import { RUN_LIMIT_MS, pool, run } from '../pool'
import { tempDir } from '../settings/temp'

const TOOL = resolve(import.meta.dir, '..', '..', 'scripts', 'mutate.ts')
const made = () => tempDir('.mutate-test-', { under: homedir() })
const put = (file: string, text: string) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text) }
const REAL = 'the real packages'

// A copy as the tool makes it: files, and junctions to a folder outside it (here: a made-up `target`).
function linked() {
  const base = made()
  const target = join(base, 'target')
  put(join(target, 'pkg', 'keep.txt'), REAL)
  const tree = join(base, 'tree')
  put(join(tree, 'src', 'a.ts'), 'x')
  symlinkSync(target, join(tree, 'node_modules'), 'junction')
  mkdirSync(join(tree, 'deep'), { recursive: true })
  symlinkSync(target, join(tree, 'deep', 'node_modules'), 'junction')
  return { base, target, tree }
}

describe('links out of a copy', () => {
  // removeTree and the check that a copy is still clean both ask "is this a link?" before they go into a
  // folder. If bun said "a folder" of a junction, removing a copy would empty the real node_modules.
  test('bun says of a junction that it is a link, to lstat and in a folder listing', () => {
    const { tree } = linked()
    expect(lstatSync(join(tree, 'node_modules')).isSymbolicLink()).toBe(true)
    const entry = readdirSync(tree, { withFileTypes: true }).find(d => d.name === 'node_modules')!
    expect(entry.isSymbolicLink()).toBe(true)
  })

  test('removing a copy takes the links away and leaves what they point at', () => {
    const { target, tree } = linked()
    removeTree(tree)
    expect(existsSync(tree)).toBe(false)
    expect(readFileSync(join(target, 'pkg', 'keep.txt'), 'utf8')).toBe(REAL)
    expect(readdirSync(target)).toEqual(['pkg'])
  })

  test('nothing is written, made, linked, renamed or removed outside the sandbox', () => {
    const { base, target, tree } = linked()
    const outside = join(base, 'outside.txt')
    put(outside, 'mine')
    const box = sandbox(tree)
    expect(() => box.write(outside, 'x')).toThrow('outside the sandbox')
    expect(() => box.write(join(tree, '..', 'outside.txt'), 'x')).toThrow('outside the sandbox')
    expect(() => box.mkdir(join(base, 'new'))).toThrow('outside the sandbox')
    expect(() => box.link(target, join(base, 'link'))).toThrow('outside the sandbox')
    expect(() => box.rename(join(tree, 'src', 'a.ts'), outside)).toThrow('outside the sandbox')
    expect(() => box.remove(target)).toThrow('outside the sandbox')
    // The sandbox's own folder is not the tool's to remove either: only what is in it.
    expect(() => box.remove(tree)).toThrow('outside the sandbox')
    expect(readFileSync(outside, 'utf8')).toBe('mine')
    expect(existsSync(join(base, 'new'))).toBe(false)
    expect(existsSync(join(base, 'link'))).toBe(false)
    expect(readFileSync(join(tree, 'src', 'a.ts'), 'utf8')).toBe('x')
    expect(readFileSync(join(target, 'pkg', 'keep.txt'), 'utf8')).toBe(REAL)
  })

  test('nothing is changed through a link, and the link itself can be taken away', () => {
    const { target, tree } = linked()
    const box = sandbox(tree)
    expect(() => box.write(join(tree, 'node_modules', 'pkg', 'keep.txt'), 'broken')).toThrow('through the link')
    expect(() => box.write(join(tree, 'node_modules', 'new.txt'), 'x')).toThrow('through the link')
    expect(() => box.mkdir(join(tree, 'node_modules', 'new'))).toThrow('through the link')
    expect(() => box.remove(join(tree, 'deep', 'node_modules', 'pkg'))).toThrow('through the link')
    expect(readFileSync(join(target, 'pkg', 'keep.txt'), 'utf8')).toBe(REAL)
    expect(readdirSync(target)).toEqual(['pkg'])
    box.remove(join(tree, 'deep', 'node_modules'))
    expect(readdirSync(join(tree, 'deep'))).toEqual([])
    expect(readFileSync(join(target, 'pkg', 'keep.txt'), 'utf8')).toBe(REAL)
  })

  test('the copies never go under AppData, into the project, or into a git repository', () => {
    const base = made()
    const project = join(base, 'project')
    mkdirSync(join(project, '.git'), { recursive: true })
    const other = join(base, 'other')
    mkdirSync(join(other, '.git'), { recursive: true })
    const was = process.env.APPDATA
    process.env.APPDATA = join(base, 'appdata')
    try {
      expect(homeProblem(join(base, 'appdata', 'sandbox'), project)).toContain('under APPDATA')
      expect(homeProblem(join(base, 'appdata'), project)).toContain('under APPDATA')
    } finally {
      if (was === undefined) delete process.env.APPDATA
      else process.env.APPDATA = was
    }
    expect(homeProblem(join(project, 'sandbox'), project)).toContain('inside the project')
    expect(homeProblem(project, project)).toContain('inside the project')
    expect(homeProblem(join(other, 'deep', 'home'), project)).toContain('inside the git repository')
    expect(homeProblem(join(base, 'home'), project)).toBeNull()
  })
})

describe('the lists', () => {
  test('the static check names a "from" that is gone, one found twice, a wrong shape, a repeat and a missing file', () => {
    const root = made()
    put(join(root, 'src', 'a.ts'), 'const a = 1\r\nconst b = 1\r\nexport const sum = a + b\r\n')
    put(join(root, 'a.test.ts'), '')
    const list = (name: string, v: unknown) => put(join(root, 'tests', 'mutations', `${name}.json`), JSON.stringify(v))
    const at = { source: 'src/a.ts', test: './a.test.ts' }
    list('good', { ...at, changes: [{ from: 'a + b', to: 'a - b' }, { from: 'const b = 1\nexport', to: 'const b = 2\nexport' }] })
    list('stale', { ...at, changes: [{ from: 'a * b', to: 'a' }] })
    list('twice', { ...at, changes: [{ from: '= 1', to: '= 2' }] })
    list('shape', { ...at, changes: [{ from: 'a + b' }] })
    list('same', { ...at, changes: [{ from: 'a + b', to: 'a - b' }, { from: 'a + b', to: 'a - b' }] })
    list('nothing', { ...at, changes: [{ from: 'a + b', to: 'a + b' }] })
    list('nosource', { source: 'src/none.ts', test: './a.test.ts', changes: [{ from: 'x', to: 'y' }] })
    list('notest', { source: 'src/a.ts', test: './none.test.ts', changes: [{ from: 'a + b', to: 'a - b' }] })
    const { lists, problems } = readLists(root)
    const of = (name: string) => problems.filter(p => p.list === name).map(p => p.text.split(' ')[0])
    expect(of('good')).toEqual([])
    expect(of('stale')).toEqual(['STALE'])
    expect(of('twice')).toEqual(['AMBIGUOUS'])
    expect(of('shape')).toEqual(['SHAPE'])
    expect(of('same')).toEqual(['DUPLICATE'])
    expect(of('nothing')).toEqual(['SHAPE'])
    expect(of('nosource')).toEqual(['MISSING'])
    expect(of('notest')).toEqual(['MISSING'])
    expect(lists.map(l => l.name)).toContain('good')
  })

  test('a "to" is put in as written, also when it holds what a replacement would read as a pattern', () => {
    expect(apply('a + b', { from: '+', to: '$&$1' })).toBe('a $&$1 b')
  })
})

// What the end of one test run means. The cases are bun's own report for each (the last describe runs the
// real thing); here every kind is told from the others.
describe('what one run on changed code says', () => {
  const passed = '<testcase name="adds" classname="calc" time="0" file="calc.test.ts" line="3" assertions="1" />'
  const failed = (name: string, type: string) => `<testcase name="${name}" classname="calc" time="0" file="calc.test.ts" line="3" assertions="1">\n  <failure type="${type}" />\n</testcase>`
  const report = (...cases: string[]) => `<?xml version="1.0"?><testsuites><testsuite name="calc.test.ts">${cases.join('\n')}</testsuite></testsuites>`

  test('only a named test that failed is "noticed"', () => {
    expect(classify({ exit: 1, timedOut: false, junit: report(passed, failed('adds', 'AssertionError')) })).toEqual({ kind: 'noticed', by: 'calc > adds' })
  })
  test('every test passing is "missed", whatever a report says', () => {
    expect(classify({ exit: 0, timedOut: false, junit: report(passed) }).kind).toBe('missed')
    expect(classify({ exit: 0, timedOut: false, junit: null }).kind).toBe('missed')
  })
  test('a run ended at its limit is a timeout, not an answer', () => {
    expect(classify({ exit: 1, timedOut: true, junit: report(failed('adds', 'AssertionError')) }).kind).toBe('timeout')
    expect(classify({ exit: null, timedOut: true, junit: null }).kind).toBe('timeout')
  })
  test('a test cut off at its own time limit is not "noticed": a busy PC does that too', () => {
    expect(classify({ exit: 1, timedOut: false, junit: report(passed, failed('waits', 'TimeoutError')) })).toEqual({ kind: 'limit', by: 'calc > waits' })
  })
  test('a failing run in which no test failed did not load', () => {
    expect(classify({ exit: 1, timedOut: false, junit: report(passed) }).kind).toBe('noload')
    expect(classify({ exit: 1, timedOut: false, junit: null }).kind).toBe('noload')
    expect(classify({ exit: 1, timedOut: false, junit: '' }).kind).toBe('noload')
  })
  test('a set-up step that failed is told from a test that failed', () => {
    expect(classify({ exit: 1, timedOut: false, junit: report(failed('(unnamed)', 'Error')) }).kind).toBe('setup')
  })
  // bun 1.4.4 writes a beforeAll past its limit as a test named "(unnamed)" with a TimeoutError (seen in review).
  test('a set-up step cut off at its time limit is a time limit, not "noticed by set-up"', () => {
    expect(classify({ exit: 1, timedOut: false, junit: report(failed('(unnamed)', 'TimeoutError')) }).kind).toBe('limit')
    expect(classify({ exit: 1, timedOut: false, junit: report(passed, failed('(unnamed)', 'TimeoutError'), failed('(unnamed)', 'TimeoutError')) }).kind).toBe('limit')
    // one of them failed for a reason of its own: that is a set-up failure
    expect(classify({ exit: 1, timedOut: false, junit: report(failed('(unnamed)', 'TimeoutError'), failed('(unnamed)', 'Error')) }).kind).toBe('setup')
  })
})

// The real tool on a made-up project: a source, its test, and four lists. One job runs the tool seven times, one
// after another (the second run of a list must find what the first left); each test asserts its own part.
const CALC = `export const add = (a: number, b: number) => a + b
export const big = (n: number) => n > 10
export const wait = async () => { await Bun.sleep(1); return 'done' }
`
// 'waits' has a limit of its own, so the change that makes it wait is cut off in under a second.
const TEST = `import { expect, test } from 'bun:test'
import { add, big, wait } from './src/calc'
test('adds', () => { expect(add(2, 3)).toBe(5) })
test('big', () => { expect(big(11)).toBe(true); expect(big(9)).toBe(false) })
test('waits', async () => { expect(await wait()).toBe('done') }, 400)
`
const jobs = pool()
const real = jobs.add(async () => {
  const base = made()
  const project = join(base, 'project')
  put(join(project, 'src', 'calc.ts'), CALC)
  put(join(project, 'calc.test.ts'), TEST)
  // A test that fails on unchanged code: its list has no baseline, and none of its changes may read "noticed".
  put(join(project, 'red.test.ts'), `import { expect, test } from 'bun:test'\ntest('never passes', () => { expect(1).toBe(2) })\n`)
  // Packages as the real project has them: a folder git leaves out, which a copy reaches through a junction.
  put(join(project, '.gitignore'), 'node_modules/\n')
  put(join(project, 'node_modules', 'pkg', 'keep.txt'), REAL)
  const list = (name: string, change: { from: string; to: string; expect?: 'timeout' }, test = './calc.test.ts') => put(join(project, 'tests', 'mutations', `${name}.json`), JSON.stringify({ source: 'src/calc.ts', test, changes: [change] }))
  list('calc', { from: 'a + b', to: 'a - b' })
  list('weak', { from: 'n > 10', to: 'n >= 10' })
  list('broken', { from: 'export const big', to: 'export cons big' })
  list('hangs', { from: 'Bun.sleep(1)', to: 'Bun.sleep(600000)' })
  list('slow', { from: 'Bun.sleep(1)', to: 'Bun.sleep(600000)', expect: 'timeout' })
  list('red', { from: 'a + b', to: 'a - b' }, './red.test.ts')
  await run(['git', 'init', '-q', project], { limitMs: 30_000 })
  const home = join(base, 'home')
  const env = { ...process.env, MUTATE_HOME: home }
  // The tool runs `bun test` several times for one change (a baseline, the change, and once more alone for what
  // was no plain answer), so one start of it gets minutes, not the five seconds of one program.
  const tool = (...args: string[]) => run([process.execPath, TOOL, '--root', project, ...args], { env, limitMs: 180_000 })
  const state = async () => {
    const hash = createHash('sha256')
    for (const name of ['src/calc.ts', 'calc.test.ts']) hash.update(readFileSync(join(project, name)))
    return `${hash.digest('hex')} ${(await run(['git', '-C', project, 'status', '--porcelain'], { limitMs: 30_000 })).out}`
  }
  const before = await state()
  const check = await tool('--check')
  const first = await tool('calc')
  const again = await tool('calc')
  const weak = await tool('weak')
  const weakAgain = await tool('weak')
  const broken = await tool('broken')
  const hangs = await tool('hangs', '--min-timeout', '4000')
  const slow = await tool('slow', '--min-timeout', '4000')
  const red = await tool('red')
  const dashed = await tool('--changed=--output=planted.txt')
  const after = await state()
  const packages = { names: readdirSync(join(project, 'node_modules')), text: readFileSync(join(project, 'node_modules', 'pkg', 'keep.txt'), 'utf8') }
  const left = readdirSync(home).filter(n => n.startsWith('run-'))
  // Last, the test is made weaker: it no longer looks at what add() gives. What was noticed before must not
  // be taken from the record now: one file of the project has changed.
  put(join(project, 'calc.test.ts'), TEST.replace('expect(add(2, 3)).toBe(5)', 'expect(add(2, 3)).toBeDefined()'))
  const weakened = await tool('calc')
  return { check, first, again, weak, weakAgain, broken, hangs, slow, red, dashed, weakened, before, after, left, packages, planted: existsSync(join(project, 'planted.txt')) }
})
beforeAll(jobs.run, RUN_LIMIT_MS)

describe('the tool on a made-up project', () => {
  test('--check reads every list and starts no test', () => {
    expect(real().check.code).toBe(0)
    expect(real().check.out).toContain('6 list(s), 6 changes')
  })
  test('a change a test fails on is noticed, and a run of one list never says the words of a whole run', () => {
    expect(real().first.code).toBe(0)
    expect(real().first.out).toMatch(/calc\s+1 changes: 1 noticed/)
    expect(real().first.out).toContain('partial run, 1 of 6 lists')
    expect(real().first.out).not.toContain('every change of every list')
  })
  test('what was noticed is not run again while nothing has changed', () => {
    expect(real().again.code).toBe(0)
    expect(real().again.out).toContain('0 run now')
    expect(real().again.out).toContain('1 not run again')
  })
  test('a change every test passes on is MISSED, with exit code 2, and is run again every time', () => {
    expect(real().weak.code).toBe(2)
    expect(real().weak.out).toContain('1 MISSED')
    expect(real().weakAgain.code).toBe(2)
    expect(real().weakAgain.out).toContain('1 run now')
  })
  test('a change that stops the code from loading is its own answer, not "noticed"', () => {
    expect(real().broken.code).toBe(5)
    expect(real().broken.out).toContain('1 DOES NOT LOAD')
    expect(real().broken.out).not.toMatch(/broken\s+1 changes: 1 noticed/)
  })
  test('a change that only makes a test pass its time limit is a TIMEOUT, not "noticed"', () => {
    expect(real().hangs.code).toBe(3)
    expect(real().hangs.out).toContain('1 TIMEOUT')
    expect(real().hangs.out).not.toMatch(/hangs\s+1 changes: 1 noticed/)
  })
  test('a timeout the list says to expect counts, and the last line says how many were counted that way', () => {
    expect(real().slow.code).toBe(0)
    expect(real().slow.out).toMatch(/slow\s+1 changes: 1 noticed \(1 by a timeout its list expects\)/)
    expect(real().slow.out).toContain('all 1 were noticed, of them 1 by a timeout its list expects')
  })
  // If a failing baseline were let through, every change of the list would read "noticed": the test fails anyway.
  test('a test that fails on unchanged code runs none of its changes: exit code 4, and nothing is called noticed', () => {
    expect(real().red.code).toBe(4)
    expect(real().red.out).toContain('BASELINE FAILS')
    expect(real().red.out).toContain('1 NOT RUN: BASELINE FAILS')
    expect(real().red.out).toMatch(/red\s+1 changes: 0 noticed/)
  })
  test('what was noticed is run again once a file of the project has changed, and a weaker test is found out', () => {
    expect(real().weakened.code).toBe(2)
    expect(real().weakened.out).toContain('1 run now')
    expect(real().weakened.out).toContain('1 MISSED')
  })
  test('--changed takes a commit or a branch: a value git would read as an option is refused and writes nothing', () => {
    expect(real().dashed.code).toBe(1)
    expect(real().dashed.err).toContain('--changed takes a commit or a branch')
    expect(real().planted).toBe(false)
  })
  test('the project is byte for byte as it was, its packages too, and no folder of a run is left', () => {
    expect(real().after).toBe(real().before)
    expect(real().left).toEqual([])
    // Every run linked its copies to this folder and removed them: the folder is whole.
    expect(real().packages).toEqual({ names: ['pkg'], text: REAL })
  })
})
