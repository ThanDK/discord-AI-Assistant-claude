// How the coverage gate reads its report (scripts/ci/lcov.ts, used by scripts/ci/coverage.ts). The gate runs on
// a report `bun test --parallel --coverage` merges from several processes, so a file that is in the report
// more than once must be counted as one file, each line once.
import { describe, expect, test } from 'bun:test'
import { readLcov } from '../../scripts/ci/lcov'

const record = (file: string, lines: [number, number][]) =>
  [`SF:${file}`, ...lines.map(([line, times]) => `DA:${line},${times}`), `LF:${lines.length}`, `LH:${lines.filter(([, times]) => times > 0).length}`, 'end_of_record'].join('\n')

describe('reading an lcov report', () => {
  test('one record a file: the lines found and the lines hit, as the report says', () => {
    const got = readLcov([record('a.ts', [[1, 3], [2, 0], [3, 1]]), record('b.ts', [[1, 0]])].join('\n'))
    expect(got.get('a.ts')).toEqual({ lines: 3, hit: 2 })
    expect(got.get('b.ts')).toEqual({ lines: 1, hit: 0 })
    expect(got.size).toBe(2)
  })

  test('a file in two records is one file: a line counts once, and is hit when either record hit it', () => {
    // Two test processes loaded the file; each ran a different half of it.
    const got = readLcov([record('a.ts', [[1, 1], [2, 1], [3, 0], [4, 0]]), record('other.ts', [[1, 1]]), record('a.ts', [[1, 0], [2, 0], [3, 2], [4, 0]])].join('\n'))
    expect(got.get('a.ts')).toEqual({ lines: 4, hit: 3 })
    // The gate before 2026-11-15 kept the last record only: 1 of 4 here, and a file tested well looked untested.
    expect(got.get('other.ts')).toEqual({ lines: 1, hit: 1 })
  })

  test('two records that list different lines of one file are joined, not added twice', () => {
    const got = readLcov([record('a.ts', [[1, 1], [2, 0]]), record('a.ts', [[2, 1], [3, 0]])].join('\n'))
    expect(got.get('a.ts')).toEqual({ lines: 3, hit: 2 })
  })

  test('the two spellings of one path are one file when the caller says so', () => {
    const got = readLcov([record('settings-app\\lib\\x.ts', [[1, 1], [2, 0]]), record('C:/repo/settings-app/lib/x.ts', [[2, 4]])].join('\n'), f => f.replace(/\\/g, '/').replace(/^.*?(settings-app\/)/, '$1'))
    expect([...got.keys()]).toEqual(['settings-app/lib/x.ts'])
    expect(got.get('settings-app/lib/x.ts')).toEqual({ lines: 2, hit: 2 })
  })

  test('a record with totals and no line rows keeps its totals, and Windows line ends read the same', () => {
    const got = readLcov('SF:a.ts\r\nLF:10\r\nLH:7\r\nend_of_record\r\n' + record('b.ts', [[1, 1]]).replace(/\n/g, '\r\n'))
    expect(got.get('a.ts')).toEqual({ lines: 10, hit: 7 })
    expect(got.get('b.ts')).toEqual({ lines: 1, hit: 1 })
  })
})
