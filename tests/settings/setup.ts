// Import this first in every settings test: lib/store.ts reads these paths when it is first
// imported, so they must point at a throwaway folder before any app module loads. Never the
// real bot.config.json, .local or the plugin's state folder.
import { expect } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { madeTemp } from './temp'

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

// A fresh copy of the files a test starts from (objects are written as JSON).
export function seed(files: { config?: unknown; access?: unknown; roles?: unknown }): void {
  rmSync(TMP, { recursive: true, force: true })
  mkdirSync(join(ROOT, 'bot'), { recursive: true })
  mkdirSync(STATE, { recursive: true })
  mkdirSync(LOCAL, { recursive: true })
  const put = (file: string, v: unknown) => { if (v !== undefined) writeFileSync(file, JSON.stringify(v, null, 2)) }
  put(CONFIG, files.config)
  put(ACCESS, files.access)
  put(ROLES, files.roles)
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
