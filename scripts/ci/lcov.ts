// Reads an lcov report into lines found and lines hit for each source file (scripts/ci/coverage.ts is the gate
// that judges them). A report merged from several test processes (`bun test --parallel --coverage`) may hold
// more than one record for a file: bun 1.4.4 writes one record a file (measured 2026-11-15: 97 records, 97
// files, serial and parallel), but nothing in its documentation promises that, and the gate used to keep only
// the last record it saw. So records of one file are added up line by line: a line counts once, and it is hit
// when any record hit it.
//
// lcov: SF:<file>, then DA:<line>,<times run> for each line, LF:<lines found>, LH:<lines hit>, end_of_record.
// Also here, for the same gate: which source files hold code at all (hasCode below).
import ts from 'typescript'

export type Covered = { lines: number; hit: number }

// Whether a source file holds anything to run, so the gate wants a test to load it: a function with a body, an
// arrow function, a method, an accessor or a class, as the TypeScript compiler reads the file. A file of types
// and constants only has nothing a test could miss. The gate read the text with /\b(function|=>|class)\b/ until
// 2026-11-16 (ADR-022 S1 hand-off): \b needs a letter next to it, so "() => x" never matched and a file of arrow
// functions alone needed no test; a comment or a function type ("() => void") matched.
const RUNS = new Set([ts.SyntaxKind.FunctionDeclaration, ts.SyntaxKind.FunctionExpression, ts.SyntaxKind.ArrowFunction, ts.SyntaxKind.MethodDeclaration, ts.SyntaxKind.Constructor, ts.SyntaxKind.GetAccessor, ts.SyntaxKind.SetAccessor, ts.SyntaxKind.ClassDeclaration, ts.SyntaxKind.ClassExpression])
export function hasCode(path: string, text: string): boolean {
  if (path.endsWith('.d.ts')) return false
  const runs = (n: ts.Node): boolean => (RUNS.has(n.kind) && (ts.isClassLike(n) || (n as ts.FunctionLikeDeclaration).body !== undefined)) || ts.forEachChild(n, runs) === true
  return runs(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS))
}

export function readLcov(text: string, nameOf: (file: string) => string = f => f): Map<string, Covered> {
  const byLine = new Map<string, Map<number, number>>()
  // For a record with no DA rows (a report that only carries totals): the largest totals seen for the file.
  const totals = new Map<string, Covered>()
  let file = ''
  for (const raw of text.split('\n')) {
    const row = raw.trim()
    if (row.startsWith('SF:')) {
      file = nameOf(row.slice(3).trim())
      if (!byLine.has(file)) byLine.set(file, new Map())
    } else if (row.startsWith('DA:')) {
      const [line, times] = row.slice(3).split(',').map(Number)
      const lines = byLine.get(file)!
      lines.set(line, (lines.get(line) ?? 0) + (times || 0))
    } else if (row.startsWith('LF:') || row.startsWith('LH:')) {
      const t = totals.get(file) ?? { lines: 0, hit: 0 }
      const n = Number(row.slice(3))
      totals.set(file, row.startsWith('LF:') ? { lines: Math.max(t.lines, n), hit: t.hit } : { lines: t.lines, hit: Math.max(t.hit, n) })
    }
  }
  const out = new Map<string, Covered>()
  for (const [name, lines] of byLine) {
    out.set(name, lines.size ? { lines: lines.size, hit: [...lines.values()].filter(times => times > 0).length } : totals.get(name) ?? { lines: 0, hit: 0 })
  }
  return out
}
