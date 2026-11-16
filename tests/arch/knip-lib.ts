// The knip gate (docs/review/architecture-2026-11-16/PLAN.md section 5, row "knip"; ADR-022): files nothing loads and
// exports nothing imports, in the app, the developer tools and the pages (knip.json's workspaces). That is what a
// move leaves behind as a dead copy. Import cycles are graph.test.ts's.
//
// What knip finds today is held BY NAME in baseline.knip.json, one sorted list per kind ("file:name"; a duplicate is
// "file:name = name"; an unused file is its path). A count alone let one fix pay for one new unused export; a list
// does not. The gate fails when a list differs in either direction: something new is used or removed, never added
// to the list; something gone is taken off the list in the same commit, so the lists only shrink.
//
//   bun tests/arch/knip-lib.ts                runs knip and compares (scripts/ci/checks.ps1 -Gate knip runs this)
//   bun tests/arch/knip-lib.ts --write        writes today's shorter lists; refuses while anything is new or a kind
//                                             has no entry
//   bun tests/arch/knip-lib.ts --add-missing  writes the first list of each kind the file has none for, never longer
//                                             than the count the gate held before (S0_COUNTS), and leaves the rest
// Exit 0 when the lists match, 1 when they differ or a write is refused, 2 when knip could not run.
//
// Unlisted dependencies and configuration hints are left to `bun run knip`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..', '..')
export const BASELINE_FILE = join(import.meta.dir, 'baseline.knip.json')
const BASELINE_NAME = 'tests/arch/baseline.knip.json'

// The kinds knip reports with --files --exports. Each has an entry in the baseline, an empty list when it holds none.
export const KINDS = ['files', 'exports', 'types', 'duplicates', 'enumMembers', 'namespaceMembers'] as const
// The counts the gate held in scripts/ci/checks.ps1 ($knipBaseline, measured 2026-11-16) before it held names. A first
// list may not be longer, so the move from counts to names cannot raise a number.
export const S0_COUNTS: Record<string, number> = { files: 0, exports: 60, types: 17, duplicates: 1, enumMembers: 0, namespaceMembers: 0 }

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export type Found = Record<string, string[]>
export type Baseline = { '//'?: string[] } & Record<string, string[] | undefined>

type KnipSymbol = { name?: unknown; namespace?: unknown; line?: unknown }
const nameOf = (x: KnipSymbol) => String(x.name)

// One kind's items from knip's JSON report: "file:name" for an export, a type or a member (an enum's member and a
// namespace's member carry their parent: "file:Parent.name"), "file:a = b" for a group of names of one export, and the
// path for a file nothing loads. No line numbers: a line that moves is not a change. `at`, when given, is filled with
// where each item is (file:line), for the messages only.
export function itemsOf(report: unknown, at: Record<string, string> = {}): Found {
  const issues = (report as { issues?: unknown } | null)?.issues
  if (!Array.isArray(issues)) throw new Error("knip's report has no list of issues")
  const found: Record<string, Set<string>> = Object.fromEntries(KINDS.map(k => [k, new Set<string>()]))
  for (const issue of issues as Record<string, unknown>[]) {
    const file = String(issue.file)
    for (const [kind, value] of Object.entries(issue)) {
      if (kind === 'file' || kind === 'owners' || !Array.isArray(value) || !value.length) continue
      const set = (found[kind] ??= new Set<string>())
      for (const x of value as unknown[]) {
        let item: string
        let line: unknown
        if (Array.isArray(x)) {
          item = `${file}:${(x as KnipSymbol[]).map(nameOf).join(' = ')}`
          line = (x as KnipSymbol[])[0]?.line
        } else if (kind === 'files') item = file
        else {
          const s = x as KnipSymbol
          const parent = (kind === 'enumMembers' || kind === 'namespaceMembers') && s.namespace ? `${String(s.namespace)}.` : ''
          item = `${file}:${parent}${nameOf(s)}`
          line = s.line
        }
        set.add(item)
        if (typeof line === 'number') at[item] = `${file}:${line}`
      }
    }
  }
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [k, [...v].sort(byText)]))
}

// A duplicate group that lost a name ("a = b = c" now "a = b") is progress, not a new item.
function within(now: string, old: string): boolean {
  if (now === old) return true
  const [a, b] = [now, old].map(i => ({ file: i.slice(0, i.indexOf(':')), names: i.slice(i.indexOf(':') + 1).split(' = ') }))
  return a.file === b.file && b.names.length > 1 && a.names.every(n => b.names.includes(n))
}
export const newItems = (baseline: string[], found: string[]) => found.filter(i => !baseline.some(old => within(i, old)))

// The kinds to compare: every kind of KINDS, and any other kind that knip found something of or the baseline holds.
const kindsOf = (baseline: Baseline, found: Found) =>
  [...new Set([...KINDS, ...Object.keys(found).filter(k => found[k].length), ...Object.keys(baseline).filter(k => k !== '//')])]

// Every way the lists of knip's report and the baseline disagree, as lines a person can act on. It reads no file, so
// knip.test.ts proves each kind of failure on made-up reports.
export function differences(baseline: Baseline, found: Found, at: Record<string, string> = {}): string[] {
  const out: string[] = []
  for (const kind of kindsOf(baseline, found)) {
    const now = found[kind] ?? []
    const before = baseline[kind]
    if (!before) {
      out.push(`knip ${kind}: ${BASELINE_NAME} has no list for this kind; today knip finds ${now.length}. bun tests/arch/knip-lib.ts --add-missing writes the first one.`)
      continue
    }
    const added = now.filter(i => !before.includes(i))
    const gone = before.filter(i => !now.includes(i))
    if (!added.length && !gone.length) continue
    const fresh = newItems(before, now)
    out.push(`knip ${kind}: today ${now.length}, the baseline holds ${before.length}.`)
    for (const i of added) out.push(`  ${fresh.includes(i) ? 'new: ' : 'now: '} ${i}${at[i] ? `  (${at[i]})` : ''}`)
    for (const i of gone) out.push(`  gone: ${i}`)
    if (fresh.length) out.push('  The lines marked new are unused: use them or remove them. Fix the code; the baseline is never raised.')
    out.push(`  What is gone is taken off ${BASELINE_NAME} in the same commit: bun tests/arch/knip-lib.ts --write, which refuses while anything is new.`)
    if (fresh.length && gone.length) out.push(`  If a file only moved or was renamed, its names moved with it: write the new path in ${BASELINE_NAME} in place of the old one.`)
  }
  return out
}

// What --write must not take: a kind with no list, or anything new. It writes only shorter lists.
export function refusals(baseline: Baseline, found: Found): string[] {
  return kindsOf(baseline, found).flatMap(kind => {
    const before = baseline[kind]
    if (!before) return [`${kind} has no list`]
    return newItems(before, found[kind] ?? []).length ? [`${kind} has something new`] : []
  })
}

// The first list of each kind with none: today's, unless it is longer than the count the gate held before.
export function firstLists(baseline: Baseline, found: Found): { lists: Baseline; refused: string[] } {
  const lists: Baseline = {}
  const refused: string[] = []
  for (const kind of kindsOf(baseline, found)) {
    const now = found[kind] ?? []
    if (baseline[kind]) lists[kind] = baseline[kind]
    else if (now.length > (S0_COUNTS[kind] ?? 0)) refused.push(`${kind}: knip finds ${now.length}, above the ${S0_COUNTS[kind] ?? 0} the count gate held`)
    else lists[kind] = now
  }
  return { lists, refused }
}

const NOTE = [
  'The knip gate (tests/arch/knip-lib.ts, run by scripts/ci/checks.ps1 -Gate knip): what knip finds unused today, by name.',
  'The gate fails when a list differs in either direction. Something new is used or removed in the code, never added here.',
  'Something gone is taken off in the same commit (bun tests/arch/knip-lib.ts --write), so the lists only shrink.',
]
export const baselineText = (lists: Baseline) =>
  `${JSON.stringify({ '//': NOTE, ...Object.fromEntries(Object.entries(lists).filter(([k]) => k !== '//')) }, null, 2)}\n`

export function readBaseline(file = BASELINE_FILE): Baseline {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Baseline : {}
}

function runKnip(): unknown {
  const knip = join(ROOT, 'node_modules', 'knip', 'bin', 'knip.js')
  if (!existsSync(knip)) throw new Error('knip is not installed: bun install at the repo root')
  const r = Bun.spawnSync(['node', knip, '--files', '--exports', '--reporter', 'json', '--no-progress'], { cwd: ROOT, stdout: 'pipe', stderr: 'pipe' })
  // knip ends with 1 when it finds anything, as it does today. Above 1 it could not do its work.
  if (r.exitCode !== 0 && r.exitCode !== 1) throw new Error(`knip could not run (exit ${r.exitCode}): ${r.stderr.toString().trim()}`)
  try {
    return JSON.parse(r.stdout.toString())
  } catch (e) {
    throw new Error(`knip's report is not JSON: ${String(e)}`, { cause: e })
  }
}

function main(args: string[]): number {
  const at: Record<string, string> = {}
  let found: Found
  try {
    found = itemsOf(runKnip(), at)
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    return 2
  }
  const baseline = readBaseline()
  const out = differences(baseline, found, at)
  for (const line of out) console.log(line)
  if (args.includes('--add-missing')) {
    const { lists, refused } = firstLists(baseline, found)
    if (refused.length) {
      console.error(`Not written (${refused.join('; ')}): fix the code until the first list is no longer than the old count.`)
      return 1
    }
    writeFileSync(BASELINE_FILE, baselineText(lists))
    console.log(`Written: ${BASELINE_NAME}, the first list of each kind it had none for; every other list is as it was.`)
    return 0
  }
  if (args.includes('--write')) {
    const refused = refusals(baseline, found)
    if (refused.length) {
      console.error(`Not written (${refused.join('; ')}): ${BASELINE_NAME} only takes shorter lists. A kind with no list gets it from --add-missing.`)
      return 1
    }
    writeFileSync(BASELINE_FILE, baselineText(Object.fromEntries(kindsOf(baseline, found).map(k => [k, found[k] ?? []]))))
    console.log(`Written: ${BASELINE_NAME}`)
    return 0
  }
  if (out.length) return 1
  console.log(`knip, as the baseline holds: ${kindsOf(baseline, found).map(k => `${k} ${found[k]?.length ?? 0}`).join(', ')}`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
