// Import this first in every settings test: lib/infra/paths.ts reads these paths when it is first
// imported, so they must point at a throwaway folder before any app module loads. Never the
// real bot.config.json, .local or the plugin's state folder.
import { expect } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { madeTemp, remove } from './temp'
import { infoFileText } from '../claude-models-fixture'

// The real path: where the user name is long, as on a GitHub runner, TEMP is spelled with an 8.3 name
// (RUNNER~1), and validWorkspaceHome refuses a home whose real path is spelled differently.
export const TMP = mkdtempSync(join(realpathSync.native(tmpdir()), 'settings-test-'))
export const ROOT = join(TMP, 'root')
export const STATE = join(TMP, 'state')
process.env.SETTINGS_ROOT = ROOT
process.env.DISCORD_STATE_DIR = STATE
process.env.SETTINGS_SAFE = '1'
madeTemp(TMP)

export const CONFIG = join(ROOT, 'bot.config.json')
export const ACCESS = join(STATE, 'access.json')
export const ROLES = join(ROOT, 'bot', 'roles.json')
export const LOCAL = join(ROOT, '.local')
// ADR-021: the list of models Claude Code gave (tests/claude-models-fixture.ts), where the app keeps it: every test
// starts with it, as the real app has it from its first start. A test of "no list" removes the file.
export function seedModels(): void {
  mkdirSync(LOCAL, { recursive: true })
  writeFileSync(join(LOCAL, 'claude-info.json'), infoFileText())
}
seedModels()

// A fresh copy of the files a test starts from (objects are written as JSON).
export function seed(files: { config?: unknown; access?: unknown; roles?: unknown }): void {
  // Waits for the folder to be free (./temp.ts remove): a program the test before started can still be inside
  // when that test was cut off, and one refused delete here failed every later test of the file.
  remove(TMP)
  mkdirSync(join(ROOT, 'bot'), { recursive: true })
  mkdirSync(STATE, { recursive: true })
  mkdirSync(LOCAL, { recursive: true })
  const put = (file: string, v: unknown) => { if (v !== undefined) writeFileSync(file, JSON.stringify(v, null, 2)) }
  put(CONFIG, files.config)
  put(ACCESS, files.access)
  put(ROLES, files.roles)
  seedModels()
}

// Work of the app a test started. A test that is cut off at its time limit is not stopped: bun reports it and
// starts the next test, while the cut-off one runs on, step after step, in the same folder and the same app.
// The next test then found the app still busy (prepareGame answered null), or could not empty the folder while
// git still ran in it (EBUSY), and every later test of the file failed with it (measured:
// docs/research/test-speed-2026-11-15.md: one test over its limit, 25 failures). A file whose tests start git
// through the app wraps those calls in tracked() and has `afterEach(settled)`: the next test starts only when
// the one before has nothing going and starts nothing more.
// The app's root is one folder for the whole test process (lib/infra/paths.ts reads SETTINGS_ROOT once, when it is
// first imported), so tests of a file cannot each have a root of their own: they have it one after another.
const going = new Set<Promise<unknown>>()
export function tracked<T>(work: Promise<T>): Promise<T> {
  going.add(work)
  const done = () => { going.delete(work) }
  work.then(done, done)
  return work
}
export async function settled(): Promise<void> {
  for (;;) {
    while (going.size) await Promise.allSettled([...going])
    // A test still running takes its next step as soon as what it waited for ends: look once more after it could.
    await new Promise(resolve => setTimeout(resolve, 0))
    if (!going.size) return
  }
}

// The limits in Discord's documentation (message resource, embed limits): over them the send fails.
export function withinDiscordLimits(m: { content: string; embeds: { title: string; description?: string; fields?: { name: string; value: string }[]; footer: { text: string } }[] }): void {
  const e = m.embeds[0]
  expect(m.content.length).toBeGreaterThan(0)
  expect(m.content.length).toBeLessThanOrEqual(2000)
  expect(e.title.length).toBeLessThanOrEqual(256)
  expect((e.description ?? '').length).toBeLessThanOrEqual(4096)
  expect((e.fields ?? []).length).toBeLessThanOrEqual(25)
  for (const f of e.fields ?? []) {
    expect(f.name.length).toBeGreaterThan(0)
    expect(f.name.length).toBeLessThanOrEqual(256)
    expect(f.value.length).toBeGreaterThan(0)
    expect(f.value.length).toBeLessThanOrEqual(1024)
  }
  expect(e.footer.text.length).toBeLessThanOrEqual(2048)
  const total = e.title.length + (e.description ?? '').length + e.footer.text.length + (e.fields ?? []).reduce((n, f) => n + f.name.length + f.value.length, 0)
  expect(total).toBeLessThanOrEqual(6000)
}

process.on('exit', () => rmSync(TMP, { recursive: true, force: true }))
