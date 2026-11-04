// Import this first in every settings test: lib/store.ts reads these paths when it is first
// imported, so they must point at a throwaway folder before any app module loads. Never the
// real bot.config.json, .local or the plugin's state folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const TMP = mkdtempSync(join(tmpdir(), 'settings-test-'))
export const ROOT = join(TMP, 'root')
export const STATE = join(TMP, 'state')
process.env.SETTINGS_ROOT = ROOT
process.env.DISCORD_STATE_DIR = STATE
process.env.SETTINGS_SAFE = '1'

export const CONFIG = join(ROOT, 'bot.config.json')
export const ACCESS = join(STATE, 'access.json')
export const ROLES = join(ROOT, 'bot', 'roles.json')
export const LOCAL = join(ROOT, '.local')

// A fresh copy of the files a test starts from (objects are written as JSON).
export function seed(files: { config?: unknown; access?: unknown; roles?: unknown; listen?: unknown }): void {
  rmSync(TMP, { recursive: true, force: true })
  mkdirSync(join(ROOT, 'bot'), { recursive: true })
  mkdirSync(STATE, { recursive: true })
  mkdirSync(LOCAL, { recursive: true })
  const put = (file: string, v: unknown) => { if (v !== undefined) writeFileSync(file, JSON.stringify(v, null, 2)) }
  put(CONFIG, files.config)
  put(ACCESS, files.access)
  put(ROLES, files.roles)
  put(join(LOCAL, 'listen.json'), files.listen)
}

process.on('exit', () => rmSync(TMP, { recursive: true, force: true }))
