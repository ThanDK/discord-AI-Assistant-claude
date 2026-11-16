// The strict TypeScript gate (docs/review/architecture-2026-11-16/PLAN.md section 5, row "strict"; ADR-022).
// tsconfig.json still says strict: false, so `bun run typecheck` lets through what strict mode refuses: a value
// that may be null used as if it were there, a parameter or a module with no type. This gate compiles the same
// files as tsconfig.json with strict: true added in memory, counts the errors in each file, and compares the
// counts with baseline.strict.json ({ file: errors }, only the files that have any). A count that differs in
// either direction fails:
// - higher, or a file the baseline does not name: new code is strict from now on, so fix the new errors.
// - lower: write the lower number into the baseline in the same commit (remove the line at 0), so the list only
//   shrinks and a fixed error cannot come back unnoticed.
// A file that moves takes its line to its new path in the same commit, with the same number. The work ends
// when the baseline is empty and tsconfig.json itself says strict: true (stage S10).
import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..', '..')
const BASELINE = join(import.meta.dir, 'baseline.strict.json')
// One compile of the whole project, with no output: about 5 seconds warm and 12 cold on the owner's PC
// (2026-11-16). Bun gives a hook 5 seconds unless told, and a full run shares the cores with the other files.
const COMPILE_LIMIT_MS = 120_000
// How many errors of one file a failure prints. A new file written without strict can have hundreds.
const SHOWN_PER_FILE = 10

type Counts = Record<string, number>
type Measured = { counts: Counts; details: Record<string, string[]>; unplaced: string[] }

// The project's own tsconfig.json, read the way tsc reads it, so the gate checks exactly the files and options
// `bun run typecheck` checks. strict is set on the parsed options, not passed into the parse, so it does not
// depend on which side of that merge wins. One Program, no emit.
function measure(): Measured {
  const configPath = join(ROOT, 'tsconfig.json')
  const read = ts.readConfigFile(configPath, ts.sys.readFile)
  if (read.error) throw new Error(`tsconfig.json: ${ts.flattenDiagnosticMessageText(read.error.messageText, ' ')}`)
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, ROOT, undefined, configPath)
  if (parsed.errors.length) throw new Error(`tsconfig.json: ${parsed.errors.map(e => ts.flattenDiagnosticMessageText(e.messageText, ' ')).join('; ')}`)
  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: { ...parsed.options, strict: true },
    projectReferences: parsed.projectReferences,
  })
  const counts: Counts = {}
  const details: Record<string, string[]> = {}
  const unplaced: string[] = []
  for (const d of ts.getPreEmitDiagnostics(program)) {
    if (d.category !== ts.DiagnosticCategory.Error) continue
    const text = `TS${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`
    // An error of the options or of the whole program belongs to no file, so no baseline line can allow it.
    if (!d.file) { unplaced.push(text); continue }
    // ROOT has the backslashes of Windows and the compiler's file names have forward slashes: relative() reads
    // both, and the key is written with forward slashes so the baseline is the same on every machine.
    const file = relative(ROOT, d.file.fileName).replaceAll('\\', '/')
    const line = d.start === undefined ? '' : `:${d.file.getLineAndCharacterOfPosition(d.start).line + 1}`
    counts[file] = (counts[file] ?? 0) + 1
    ;(details[file] ??= []).push(`${file}${line} ${text}`)
  }
  return { counts, details, unplaced }
}

// Every way the measured counts and the baseline disagree, as lines a person can act on. A file missing from
// either side counts 0, so one rule covers a count that grew, one that shrank, a new file and a stale line.
// It reads no file, so the tests below prove each kind of failure without a compile.
function differences(baseline: Counts, measured: Counts, details: Record<string, string[]> = {}): string[] {
  const out: string[] = []
  for (const [file, n] of Object.entries(baseline)) {
    // A line at 0 would let the file's errors come back unseen, and the list could never end up empty.
    if (!Number.isInteger(n) || n < 1) out.push(`${file}: the baseline says ${JSON.stringify(n)}; a line holds a whole number above 0, or is removed`)
  }
  const files = [...new Set([...Object.keys(baseline), ...Object.keys(measured)])].sort()
  for (const file of files) {
    const allowed = Number.isInteger(baseline[file]) && baseline[file] > 0 ? baseline[file] : 0
    const now = measured[file] ?? 0
    if (now === allowed) continue
    if (now < allowed) {
      out.push(now === 0
        ? `${file}: no strict errors now, the baseline says ${allowed}. Remove its line from tests/arch/baseline.strict.json in this commit`
        : `${file}: ${now} strict errors now, the baseline says ${allowed}. Write ${now} into tests/arch/baseline.strict.json in this commit`)
      continue
    }
    out.push(allowed === 0
      ? `${file}: ${now} strict errors in a file the baseline does not name. New code is strict: fix them`
      : `${file}: ${now} strict errors, the baseline allows ${allowed}. Fix the new ones`)
    const shown = details[file] ?? []
    for (const d of shown.slice(0, SHOWN_PER_FILE)) out.push(`  ${d}`)
    if (shown.length > SHOWN_PER_FILE) out.push(`  and ${shown.length - SHOWN_PER_FILE} more`)
  }
  return out
}

describe('the strict TypeScript gate', () => {
  let found: Measured
  beforeAll(() => { found = measure() }, COMPILE_LIMIT_MS)

  test('every file has exactly the strict errors baseline.strict.json allows', () => {
    const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as Counts
    expect([...found.unplaced, ...differences(baseline, found.counts, found.details)]).toEqual([])
  })
})

describe('how the gate compares counts with the baseline', () => {
  test('the same counts pass', () => {
    expect(differences({ 'a.ts': 2, 'b.ts': 1 }, { 'b.ts': 1, 'a.ts': 2 })).toEqual([])
    expect(differences({}, {})).toEqual([])
  })
  test('a count that went down fails until the baseline is lowered, and a file at 0 until its line goes', () => {
    expect(differences({ 'a.ts': 3 }, { 'a.ts': 1 })).toEqual([
      'a.ts: 1 strict errors now, the baseline says 3. Write 1 into tests/arch/baseline.strict.json in this commit',
    ])
    expect(differences({ 'gone.ts': 2 }, {})).toEqual([
      'gone.ts: no strict errors now, the baseline says 2. Remove its line from tests/arch/baseline.strict.json in this commit',
    ])
  })
  test('a count that went up fails and names the new errors', () => {
    const out = differences({ 'a.ts': 1 }, { 'a.ts': 2 }, { 'a.ts': ['a.ts:3 TS2322 x', 'a.ts:9 TS7006 y'] })
    expect(out).toEqual(['a.ts: 2 strict errors, the baseline allows 1. Fix the new ones', '  a.ts:3 TS2322 x', '  a.ts:9 TS7006 y'])
  })
  test('any error in a file the baseline does not name fails, and a long list is cut short', () => {
    const many = Array.from({ length: SHOWN_PER_FILE + 3 }, (_, i) => `new.ts:${i + 1} TS7006 p`)
    const out = differences({}, { 'new.ts': many.length }, { 'new.ts': many })
    expect(out[0]).toBe(`new.ts: ${many.length} strict errors in a file the baseline does not name. New code is strict: fix them`)
    expect(out.length).toBe(1 + SHOWN_PER_FILE + 1)
    expect(out.at(-1)).toBe('  and 3 more')
  })
  test('a baseline line at 0 or not a whole number fails', () => {
    expect(differences({ 'a.ts': 0 }, {})).toEqual(['a.ts: the baseline says 0; a line holds a whole number above 0, or is removed'])
    expect(differences({ 'a.ts': 1.5 }, { 'a.ts': 1 })[0]).toBe('a.ts: the baseline says 1.5; a line holds a whole number above 0, or is removed')
  })
})
