// The commands that act on Discord from this PC (settings-app/cli, through discord-bot.ps1) refuse in
// safe mode, at both levels: a test instance and these tests never reach Discord.
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from './temp'
import { stateDirFor } from '../../settings-app/lib/infra/paths'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const REPO = resolve(import.meta.dir, '..', '..')
const APP = join(REPO, 'settings-app')

// Every program below starts in a folder of its own. The starts are declared while the file loads and run
// several at a time before the tests (tests/pool.ts), and each test asserts on its own.
const jobs = pool()
beforeAll(jobs.run, RUN_LIMIT_MS)
async function inTemp<T>(go: (root: string) => Promise<T>): Promise<T> {
  const root = tempDir('cli-safe-')
  try { return await go(root) } finally { rmSync(root, { recursive: true, force: true }) }
}
const env = (root: string) => ({ ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: root })

const ps1 = (args: string[]) => jobs.add(() => inTemp(async root => {
  const p = await run(['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'discord-bot.ps1'), ...args], { env: env(root) })
  return { code: p.code, text: p.out + p.err }
}))
const cli = (file: string, args: string[] = []) => jobs.add(() => inTemp(async root => {
  const p = await run(['bun', join(APP, 'cli', file), ...args], { cwd: APP, env: env(root) })
  return { code: p.code, text: p.out + p.err }
}))

describe('discord-bot.ps1', () => {
  const ROWS: [string[]][] = [[['dm-clean']], [['dm-clean', '-Apply']], [['slash-remove']]]
  const refused = new Map(ROWS.map(([args]) => [args.join(' '), ps1(args)]))
  test.each(ROWS)('%j is refused in safe mode', args => {
    const r = refused.get(args.join(' '))!()
    expect(r.code).not.toBe(0)
    expect(r.text).toContain('refused in safe mode')
  })
})

describe('the scripts behind them', () => {
  const clean = [[], ['--apply']].map(args => cli('dm-clean.ts', args))
  test('dm-clean.ts is refused in safe mode, with or without --apply', () => {
    for (const got of clean) {
      const r = got()
      expect(r.code).toBe(1)
      expect(r.text).toContain('refused in safe mode')
    }
  })

  const remove = cli('slash-remove.ts')
  test('slash-remove.ts is refused in safe mode', () => {
    const r = remove()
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

  const noFolder = jobs.add(() => inTemp(async root => {
    const { DISCORD_STATE_DIR: _, ...rest } = process.env
    const paths = join(APP, 'lib', 'infra', 'paths.ts').replaceAll('\\', '/')
    const p = await run(['bun', '-e', `import { ENV_FILE, STATE_DIR } from '${paths}'; console.log(JSON.stringify({ ENV_FILE, STATE_DIR }))`], {
      cwd: APP, env: { ...rest, SETTINGS_SAFE: '1', SETTINGS_ROOT: root },
    })
    return { root, out: p.out }
  }))
  test('the app in safe mode with no folder named stays inside its data copy', () => {
    const r = noFolder()
    const got = JSON.parse(r.out)
    expect(got.STATE_DIR).toBe(join(r.root, '.local', 'safe-state'))
    expect(got.ENV_FILE).toBe(join(r.root, '.local', 'safe-state', '.env'))
  })

  const sameAnswers = jobs.add(() => {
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
    return run(['powershell', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
      env: { ...process.env, WS_SCRIPT: join(REPO, 'discord-bot.ps1') },
    })
  })
  test('discord-bot.ps1 gives the same answers: its one assignment, lifted out by the parser', () => {
    const p = sameAnswers()
    if (p.code !== 0) throw new Error(`powershell exit ${p.code}: ${p.err.slice(0, 500)}`)
    expect(JSON.parse(p.out)).toEqual(['C:\\data\\.local\\safe-state', 'C:\\state', `${real}`, `${real}`])
  })

  test('what the script starts in safe mode is told the same folder, so a hook or the plugin cannot look elsewhere', () => {
    expect(readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')).toContain('if ($Safe) { $env:DISCORD_STATE_DIR = $StateDir }')
  })
})
