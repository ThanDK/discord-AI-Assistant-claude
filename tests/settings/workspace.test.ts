import './setup'
// The bot-folder rule (workspace in bot.config.json) exists three times: validWorkspaceDir() in
// lib/store.ts, a copy in hooks/guard.ts (which imports nothing from the app) and
// Test-WorkspaceDir in discord-bot.ps1. All three must give the answers in
// tests/workspace-vectors.json. The guard and the ps1 function are run as they are, never
// reimplemented here.
import { describe, expect, test } from 'bun:test'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from './temp'
import { validWorkspaceDir } from '../../settings-app/lib/store'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const REPO = resolve(import.meta.dir, '..', '..')
const VECTORS = join(REPO, 'tests', 'workspace-vectors.json')
const { accept, reject } = JSON.parse(readFileSync(VECTORS, 'utf8')) as { accept: unknown[]; reject: unknown[] }
const cases: [unknown, boolean][] = [...accept.map(v => [v, true] as [unknown, boolean]), ...reject.map(v => [v, false] as [unknown, boolean])]
const label = (v: unknown, want: boolean) => `${JSON.stringify(v)} -> ${want ? 'accept' : 'reject'}`

test('the vector file has both kinds', () => {
  expect(accept.length).toBeGreaterThan(3)
  expect(reject.length).toBeGreaterThan(20)
})

describe('lib/store.ts validWorkspaceDir', () => {
  for (const [v, want] of cases) test(label(v, want), () => expect(validWorkspaceDir(v)).toBe(want))
  test('no value is not a folder (the callers fall back to bot)', () => {
    expect(validWorkspaceDir(undefined)).toBe(false)
    expect(validWorkspaceDir(null)).toBe(false)
  })
})

describe('hooks/guard.ts, a byte-identical copy in a throwaway tree', () => {
  // The guard reads bot.config.json two folders above its own file, so the copy reads this
  // tree's config, never the real one. A text-only reply passes every other check, so the
  // workspace rule alone decides.
  const tree = tempDir('guard-workspace-')
  process.on('exit', () => rmSync(tree, { recursive: true, force: true }))
  const guard = join(tree, 'settings-app', 'hooks', 'guard.ts')
  mkdirSync(join(tree, 'settings-app', 'hooks'), { recursive: true })
  mkdirSync(join(tree, 'bot'), { recursive: true })
  copyFileSync(join(REPO, 'settings-app', 'hooks', 'guard.ts'), guard)
  const run = (config: Record<string, unknown>) => {
    writeFileSync(join(tree, 'bot.config.json'), JSON.stringify(config))
    const input = { tool_name: 'mcp__plugin_discord_discord__reply', tool_input: { chat_id: '1', text: 'hi' }, cwd: join(tree, 'bot') }
    return Bun.spawnSync([process.execPath, guard], {
      stdin: Buffer.from(JSON.stringify(input)), cwd: tree,
      env: { ...process.env, GUARD_NO_LOG: '1', DISCORD_STATE_DIR: join(tree, 'state') },
    })
  }
  for (const [v, want] of cases) test(label(v, want), () => {
    const p = run({ workspace: v })
    expect(p.exitCode).toBe(want ? 0 : 2)
    if (!want) expect(p.stderr.toString()).toContain('workspace in bot.config.json')
  })
  test('no workspace key means bot', () => expect(run({}).exitCode).toBe(0))
})

describe('discord-bot.ps1 Test-WorkspaceDir', () => {
  // Running discord-bot.ps1 would start doing its job, so the PowerShell parser lifts the
  // function out of the file and only that function is defined and called.
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$tokens = $null; $errors = $null',
    '$ast = [System.Management.Automation.Language.Parser]::ParseFile($env:WS_SCRIPT, [ref]$tokens, [ref]$errors)',
    "$fn = $ast.Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Test-WorkspaceDir' }, $true)",
    "if (-not $fn) { throw 'Test-WorkspaceDir is missing from discord-bot.ps1' }",
    'Invoke-Expression $fn.Extent.Text',
    '$v = Get-Content -LiteralPath $env:WS_VECTORS -Raw -Encoding UTF8 | ConvertFrom-Json',
    '$out = foreach ($x in @($v.accept) + @($v.reject)) { [bool](Test-WorkspaceDir $x) }',
    'ConvertTo-Json -InputObject @($out) -Compress',
  ].join('\n')
  const p = Bun.spawnSync(['powershell', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
    env: { ...process.env, WS_SCRIPT: join(REPO, 'discord-bot.ps1'), WS_VECTORS: VECTORS },
  })
  let got: boolean[] = []
  try { got = JSON.parse(p.stdout.toString()) } catch {}
  test('PowerShell ran and answered every vector', () => {
    if (p.exitCode !== 0) throw new Error(`powershell exit ${p.exitCode}: ${p.stderr.toString().slice(0, 500)}`)
    expect(got.length).toBe(cases.length)
  })
  cases.forEach(([v, want], i) => test(label(v, want), () => expect(got[i]).toBe(want)))
})
