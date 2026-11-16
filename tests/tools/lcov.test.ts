// How the coverage gate reads its report (scripts/ci/lcov.ts, used by scripts/ci/coverage.ts). The gate runs on
// a report `bun test --parallel --coverage` merges from several processes, so a file that is in the report
// more than once must be counted as one file, each line once. And which files hold code for it to ask about.
import { describe, expect, test } from 'bun:test'
import { hasCode, readLcov } from '../../scripts/ci/lcov'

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

describe('which files hold code, so the gate wants a test to load them', () => {
  test('anything that runs: an arrow function alone (lib/infra/windows.ts was let through before 2026-11-16), a function, a method, an accessor, a class', () => {
    for (const text of [
      'export const autostartEnabled = () => existsSync(STARTUP_SHORTCUT)',
      'export const f=(x:number)=>x+1',
      'export const words = { worker: (w: string) => `helper ${w}` }',
      'export function f() { return 1 }',
      'export const o = { f() { return 1 } }',
      'export const o = { get x() { return 1 } }',
      'export class A {}',
      'export const A = class {}',
      'export const f = async function () {}',
    ]) expect(`${text}: ${hasCode('x.ts', text)}`).toBe(`${text}: true`)
  })
  test('nothing that runs: types, constants, and the words in a comment or a type', () => {
    for (const text of [
      'export type F = () => void',
      'export interface I { f(): void; g: (x: number) => string }',
      'export const LIMIT = 10 // a function => class of its own',
      '/* function f() {} */ export const RULE = /^[a-z]{2,12}$/',
      'export declare function f(): void',
      'export type C = new () => object',
    ]) expect(`${text}: ${hasCode('x.ts', text)}`).toBe(`${text}: false`)
    expect(hasCode('x.d.ts', 'export const f = () => 1')).toBe(false)
  })
})
