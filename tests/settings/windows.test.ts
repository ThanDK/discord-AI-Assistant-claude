// lib/infra/windows.ts: whether Windows starts the app at sign-in, that is whether the app's shortcut is in this
// account's Startup folder (lib/infra/paths.ts STARTUP_SHORTCUT). A test never changes this PC's Startup folder:
// here the answer is only compared with the folder as it is, and it is checked both ways in a program of its own
// whose APPDATA is a temp folder. The coverage gate let this file go without a test until its check of what is
// code was fixed (ADR-022 S1 hand-off, scripts/ci/lcov.ts hasCode).
// First, before any app module: lib/infra/paths.ts fixes its folders when it is first imported (./setup.ts).
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { STARTUP_SHORTCUT } from '../../settings-app/lib/infra/paths'
import { autostartEnabled } from '../../settings-app/lib/infra/windows'
import { tempDir } from './temp'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const WINDOWS_TS = resolve(import.meta.dir, '..', '..', 'settings-app', 'lib', 'infra', 'windows.ts')
const APPDATA = tempDir('windows-appdata-')
const SHORTCUT = join(APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Discord Coordinator.lnk')
const jobs = pool()
const ask = async () => {
  const r = await run([process.execPath, '-e', `import(${JSON.stringify(pathToFileURL(WINDOWS_TS).href)}).then(m => console.log(m.autostartEnabled()))`], { env: { ...process.env, APPDATA } })
  return `${r.code} ${r.out.trim()}`
}
// One job: the shortcut is made between its two runs.
const both = jobs.add(async () => {
  const before = await ask()
  mkdirSync(dirname(SHORTCUT), { recursive: true })
  writeFileSync(SHORTCUT, '')
  return [before, await ask()]
})
beforeAll(jobs.run, RUN_LIMIT_MS)

describe('autostart: the shortcut in the Startup folder', () => {
  test('off with no shortcut, on once it is there (a program whose APPDATA is a temp folder)', () => {
    expect(both()).toEqual(['0 false', '0 true'])
  })
  test('this PC: the answer is the folder as it is, at the path Windows starts programs from at sign-in', () => {
    expect(STARTUP_SHORTCUT).toBe(join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Discord Coordinator.lnk'))
    expect(autostartEnabled()).toBe(existsSync(STARTUP_SHORTCUT))
  })
})
