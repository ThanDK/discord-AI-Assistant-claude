// The commands that act on Discord from this PC (settings-app/cli, through discord-bot.ps1) refuse in
// safe mode, at both levels: a test instance and these tests never reach Discord.
import './setup'
import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { stateDirFor } from '../../settings-app/lib/store'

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

// The plugin's real folder holds the production token. Only paths are looked at here, and no command
// of the script runs: a mistake in this rule must not reach that file or Discord.
describe('where safe mode looks for the token', () => {
  const home = 'C:\\Users\\someone'
  const real = join(home, '.claude', 'channels', 'discord')

  test('the rule: a folder of its own in safe mode, the real one otherwise', () => {
    expect(stateDirFor({ safe: true, root: 'C:\\data', home })).toBe(join('C:\\data', '.local', 'safe-state'))
    expect(stateDirFor({ safe: true, root: 'C:\\data', own: 'C:\\state', home })).toBe('C:\\state')
    expect(stateDirFor({ safe: false, root: 'C:\\data', home })).toBe(real)
  })

  test('the app in safe mode with no folder named stays inside its data copy', () => {
    inTemp(root => {
      const { DISCORD_STATE_DIR: _, ...rest } = process.env
      const store = join(APP, 'lib', 'store.ts').replaceAll('\\', '/')
      const p = Bun.spawnSync(['bun', '-e', `import { ENV_FILE, STATE_DIR } from '${store}'; console.log(JSON.stringify({ ENV_FILE, STATE_DIR }))`], {
        cwd: APP, env: { ...rest, SETTINGS_SAFE: '1', SETTINGS_ROOT: root }, stdout: 'pipe', stderr: 'pipe',
      })
      const got = JSON.parse(p.stdout.toString())
      expect(got.STATE_DIR).toBe(join(root, '.local', 'safe-state'))
      expect(got.ENV_FILE).toBe(join(root, '.local', 'safe-state', '.env'))
      return { code: p.exitCode, text: '' }
    })
  })

  test('discord-bot.ps1 gives the same answers: its one assignment, lifted out by the parser', () => {
    const script = [
      "$ErrorActionPreference = 'Stop'",
      '$ast = [System.Management.Automation.Language.Parser]::ParseFile($env:WS_SCRIPT, [ref]$null, [ref]$null)',
      "$line = $ast.Find({ param($n) $n -is [System.Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -eq '$StateDir' }, $true)",
      "if (-not $line) { throw 'the $StateDir line is missing from discord-bot.ps1' }",
      "$Root = 'C:\\data'; $env:USERPROFILE = 'C:\\Users\\someone'",
      '$out = foreach ($c in @(@($true, $null), @($true, "C:\\state"), @($false, $null), @($false, "C:\\state"))) {',
      '  $Safe = $c[0]; $env:DISCORD_STATE_DIR = $c[1]',
      '  Invoke-Expression $line.Extent.Text',
      '  $StateDir',
      '}',
      'ConvertTo-Json -InputObject @($out) -Compress',
    ].join('\n')
    const p = Bun.spawnSync(['powershell', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
      env: { ...process.env, WS_SCRIPT: join(REPO, 'discord-bot.ps1') }, stdout: 'pipe', stderr: 'pipe',
    })
    if (p.exitCode !== 0) throw new Error(`powershell exit ${p.exitCode}: ${p.stderr.toString().slice(0, 500)}`)
    expect(JSON.parse(p.stdout.toString())).toEqual(['C:\\data\\.local\\safe-state', 'C:\\state', `${real}`, `${real}`])
  })

  test('what the script starts in safe mode is told the same folder, so a hook or the plugin cannot look elsewhere', () => {
    expect(readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')).toContain('if ($Safe) { $env:DISCORD_STATE_DIR = $StateDir }')
  })
})
