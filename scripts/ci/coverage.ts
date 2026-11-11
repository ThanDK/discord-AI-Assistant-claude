// The gate on what the unit tests reach (docs/ADR-010). Bun's own report lists only the files a test loaded,
// so a new file with no test at all never shows up in it, and its one threshold applies the same number to
// every file. This reads the lcov report and holds three things:
//   1. every code file in the watched folders is loaded by some test, or is listed in tests/coverage.json
//      with the reason it is tested another way;
//   2. each file has the default share of its lines tested; one that cannot is in tests/coverage.json with its
//      own lower floor and the reason, and the list holds no file that needs no exception;
//   3. the list does not outlive what it lists.
// A floor only goes up: when a file passes its floor by a wide margin this says so, and the number is raised by hand.
//
//   bun test ./tests/settings/ --coverage --coverage-reporter=lcov --coverage-dir=<dir>
//   bun scripts/ci/coverage.ts <dir>/lcov.info
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..', '..')
const rules: { watched: string[]; defaultFloor: number; floors: Record<string, { floor: number; why: string }>; testedAnotherWay: Record<string, string> } =
  JSON.parse(readFileSync(join(ROOT, 'tests', 'coverage.json'), 'utf8'))
const lcov = process.argv[2]
if (!lcov) throw new Error('usage: bun scripts/ci/coverage.ts <lcov.info>')

// lcov: SF:<file>, then LF:<lines found> and LH:<lines hit>, closed by end_of_record.
const seen = new Map<string, { lines: number; hit: number }>()
let file = ''
for (const row of readFileSync(lcov, 'utf8').split('\n')) {
  if (row.startsWith('SF:')) file = row.slice(3).trim().replace(/\\/g, '/').replace(/^.*?(settings-app\/)/, '$1')
  else if (row.startsWith('LF:')) seen.set(file, { lines: Number(row.slice(3)), hit: seen.get(file)?.hit ?? 0 })
  else if (row.startsWith('LH:')) seen.set(file, { lines: seen.get(file)?.lines ?? 0, hit: Number(row.slice(3)) })
}

// A file with nothing to run (types only, or constants a test cannot miss) has no lines to count.
const isCode = (path: string) => {
  const text = readFileSync(join(ROOT, path), 'utf8')
  return !path.endsWith('.d.ts') && /\b(function|=>|class)\b/.test(text)
}
// In the pages, a file Angular builds into a component is exercised by the look check, not by bun test.
const isAngular = (path: string) => /@(Component|Injectable|Directive|Pipe)\(/.test(readFileSync(join(ROOT, path), 'utf8'))
const watched = rules.watched.flatMap(pattern => [...new Bun.Glob(pattern).scanSync(ROOT)].map(p => p.replace(/\\/g, '/'))).filter(p => !p.includes('/node_modules/') && !p.includes('/dist/')).sort()

const problems: string[] = []
const notes: string[] = []
for (const path of watched) {
  const reason = rules.testedAnotherWay[path]
  const got = seen.get(path)
  if (!got) {
    if (!reason && isCode(path) && !isAngular(path)) problems.push(`${path}: no unit test loads this file (write one, or name it in tests/coverage.json with how it is tested)`)
    continue
  }
  if (reason) { problems.push(`${path}: listed as tested another way, but a unit test loads it now: take it off the list`); continue }
  const share = got.lines ? (got.hit / got.lines) * 100 : 100
  const own = rules.floors[path]
  const floor = own?.floor ?? rules.defaultFloor
  if (own && !(typeof own.floor === 'number' && own.floor < rules.defaultFloor && typeof own.why === 'string' && own.why.trim().length >= 20)) {
    problems.push(`${path}: its entry in tests/coverage.json needs a floor under ${rules.defaultFloor} and the reason it cannot reach ${rules.defaultFloor}`)
  } else if (share + 0.005 < floor) problems.push(`${path}: ${share.toFixed(1)}% of its lines are tested, under its floor of ${floor}%`)
  else if (own && share + 0.005 >= rules.defaultFloor) problems.push(`${path}: ${share.toFixed(1)}% now, which needs no exception: take it out of "floors" in tests/coverage.json`)
  else if (own && share - floor >= 3) notes.push(`${path}: ${share.toFixed(1)}% now, floor ${floor}% (raise it)`)
}
for (const path of [...Object.keys(rules.floors), ...Object.keys(rules.testedAnotherWay)]) {
  if (!watched.includes(path)) problems.push(`${path}: named in tests/coverage.json but not a watched file any more`)
}

const counted = watched.filter(p => seen.has(p))
const lines = counted.reduce((n, p) => n + seen.get(p)!.lines, 0)
const hit = counted.reduce((n, p) => n + seen.get(p)!.hit, 0)
console.log(`unit tests load ${counted.length} of ${watched.length} watched files and run ${((hit / lines) * 100).toFixed(1)}% of their lines (${hit} of ${lines})`)
for (const n of notes) console.log(`note: ${n}`)
for (const p of problems) console.error(`FAIL: ${p}`)
process.exit(problems.length ? 1 : 0)
