// Release copies (ROADMAP 1.1): what a copy's release.json must say before the app runs from it,
// and where the bot's hooks run from then. The end-to-end deploy, rollback, targeted stop and
// supervisor are in tests/release-test.ps1.
import './setup'
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hooksDir, readRelease } from '../../settings-app/lib/store'

const COMMIT = '0123456789abcdef0123456789abcdef01234567'
const BASE = mkdtempSync(join(tmpdir(), 'release-unit-'))
afterAll(() => rmSync(BASE, { recursive: true, force: true }))
function copyWith(info: unknown, raw?: string): string {
  const dir = mkdtempSync(join(BASE, 'copy-'))
  writeFileSync(join(dir, 'release.json'), raw ?? JSON.stringify(info))
  return dir
}
const dataRoot = mkdtempSync(join(BASE, 'data-'))

describe('readRelease', () => {
  test('no release.json: not a release copy', () => {
    expect(readRelease(mkdtempSync(join(BASE, 'checkout-')))).toBeNull()
  })

  test('a copy names its commit and the data folder it serves', () => {
    expect(readRelease(copyWith({ commit: COMMIT, dataRoot, created: '2026-11-04T00:00:00.000Z' }))).toEqual({ commit: COMMIT, dataRoot })
  })

  test('a byte-order mark (Windows PowerShell 5.1) is tolerated', () => {
    expect(readRelease(copyWith(null, '\uFEFF' + JSON.stringify({ commit: COMMIT, dataRoot })))?.commit).toBe(COMMIT)
  })

  test.each([
    ['short commit', { commit: COMMIT.slice(0, 12), dataRoot }],
    ['upper-case commit', { commit: COMMIT.toUpperCase(), dataRoot }],
    ['commit with a newline', { commit: COMMIT + '\n', dataRoot }],
    ['no commit', { dataRoot }],
    ['relative data folder', { commit: COMMIT, dataRoot: 'data' }],
    ['root-relative data folder', { commit: COMMIT, dataRoot: '\\data' }],
    ['data folder that does not exist', { commit: COMMIT, dataRoot: join(dataRoot, 'missing') }],
    ['data folder not a string', { commit: COMMIT, dataRoot: 1 }],
  ])('refused: %s', (_name, info) => {
    expect(() => readRelease(copyWith(info))).toThrow('release.json')
  })

  test('refused: release.json that is not JSON', () => {
    expect(() => readRelease(copyWith(null, '{ broken'))).toThrow()
  })
})

describe('hooksDir', () => {
  test('outside a release copy the hooks are next to the app', () => {
    expect(hooksDir(null, join('C:\\', 'checkout', 'settings-app'))).toBe(join('C:\\', 'checkout', 'settings-app', 'hooks'))
  })

  test("in a release copy they stay in the data folder's checkout (the bot keeps the same hook paths)", () => {
    mkdirSync(join(dataRoot, 'settings-app', 'hooks'), { recursive: true })
    expect(hooksDir({ commit: COMMIT, dataRoot }, join('C:\\', 'releases', '0123456789ab', 'settings-app'))).toBe(join(dataRoot, 'settings-app', 'hooks'))
  })
})
