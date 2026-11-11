// Do the tests notice when the code is wrong? Each list in tests/mutations/ names a source file, the test file
// that guards it, and small ways to break the source. This breaks it one way at a time and runs the test:
// every break must make it fail. A test that passes on broken code proves nothing (docs/ADR-010).
//
//   bun run mutate            every list
//   bun run mutate auth       tests/mutations/auth.json only
//
// The source file is put back after each change, also when something throws. It is run by hand after
// writing or changing tests: it takes a test run per change, so it is not part of checks.ps1. A change
// whose text is no longer in the source is reported, so a list cannot quietly go stale.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const DIR = join(ROOT, 'tests', 'mutations')
// `build` (a command and the folder to run it in) is for code that must be built before its test can see a
// change, as the pages must; `run` replaces `bun test <test>` when the test is not a bun test. A build that
// fails on the broken code counts as noticed: the type checks caught it.
type Command = { cmd: string[]; cwd?: string }
type List = { source: string; test: string; build?: Command; run?: Command; changes: { from: string; to: string }[] }
const exec = (c: Command) => Bun.spawnSync(c.cmd, { cwd: join(ROOT, c.cwd ?? '.'), stdout: 'pipe', stderr: 'pipe' })
const wanted = process.argv.slice(2)
const names = readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')).filter(n => !wanted.length || wanted.includes(n))
if (!names.length) throw new Error(`no list named ${wanted.join(', ')} in tests/mutations`)

let unnoticed = 0
for (const name of names) {
  const list: List = JSON.parse(readFileSync(join(DIR, `${name}.json`), 'utf8'))
  const source = join(ROOT, list.source)
  const original = readFileSync(source, 'utf8')
  // The lists are written with plain newlines; a checkout on Windows may hold CRLF.
  const text = original.replace(/\r\n/g, '\n')
  console.log(`\n${name}: ${list.source} guarded by ${list.test}`)
  try {
    for (const c of list.changes) {
      const label = `${c.from.replace(/\s+/g, ' ').slice(0, 60)}  ->  ${c.to.replace(/\s+/g, ' ').slice(0, 40) || '(removed)'}`
      const found = text.split(c.from).length - 1
      if (found !== 1) { console.log(`  STALE  (found ${found} times) ${label}`); unnoticed++; continue }
      writeFileSync(source, text.replace(c.from, c.to))
      if (list.build && exec(list.build).exitCode !== 0) { console.log(`  caught (the build fails)  ${label}`); continue }
      const run = exec(list.run ?? { cmd: ['bun', 'test', list.test] })
      const failing = Number(/^\s*(\d+) fail/m.exec(run.stdout.toString() + run.stderr.toString())?.[1] ?? 0)
      if (run.exitCode === 0) unnoticed++
      console.log(`  ${run.exitCode === 0 ? 'MISSED' : 'caught'} (${failing} failing)  ${label}`)
    }
  } finally {
    writeFileSync(source, original)
    // What was built from broken code must not be what stays on disk.
    if (list.build && exec(list.build).exitCode !== 0) console.log('  the build after putting the source back failed: build again by hand')
  }
}
console.log(unnoticed ? `\n${unnoticed} change(s) went unnoticed or are stale` : '\nevery change was noticed')
process.exit(unnoticed ? 1 : 0)
