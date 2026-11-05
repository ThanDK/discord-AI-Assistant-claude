// The commands that act on Discord from this PC (settings-app/cli, through discord-bot.ps1) refuse in
// safe mode, at both levels: a test instance and these tests never reach Discord.
import { describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = resolve(import.meta.dir, '..', '..')
const APP = join(REPO, 'settings-app')

function inTemp(run: (root: string) => { code: number | null; text: string }) {
  const root = mkdtempSync(join(tmpdir(), 'cli-safe-'))
  try { return run(root) } finally { rmSync(root, { recursive: true, force: true }) }
}
const env = (root: string) => ({ ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: root })

function ps1(args: string[]) {
  return inTemp(root => {
    const p = Bun.spawnSync(['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'discord-bot.ps1'), ...args], { env: env(root), stdout: 'pipe', stderr: 'pipe' })
    return { code: p.exitCode, text: p.stdout.toString() + p.stderr.toString() }
  })
}
function cli(file: string, args: string[] = []) {
  return inTemp(root => {
    const p = Bun.spawnSync(['bun', join(APP, 'cli', file), ...args], { cwd: APP, env: env(root), stdout: 'pipe', stderr: 'pipe' })
    return { code: p.exitCode, text: p.stdout.toString() + p.stderr.toString() }
  })
}

describe('discord-bot.ps1', () => {
  test.each([[['dm-clean']], [['dm-clean', '-Apply']], [['slash-remove']]])('%j is refused in safe mode', args => {
    const r = ps1(args)
    expect(r.code).not.toBe(0)
    expect(r.text).toContain('refused in safe mode')
  })
})

describe('the scripts behind them', () => {
  test('dm-clean.ts is refused in safe mode, with or without --apply', () => {
    for (const args of [[], ['--apply']]) {
      const r = cli('dm-clean.ts', args)
      expect(r.code).toBe(1)
      expect(r.text).toContain('refused in safe mode')
    }
  })

  test('slash-remove.ts is refused in safe mode', () => {
    const r = cli('slash-remove.ts')
    expect(r.code).toBe(1)
    expect(r.text).toContain('refused in safe mode')
  })
})
