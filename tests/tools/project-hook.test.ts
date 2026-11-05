// .claude/hooks/project-hook.mjs: what it refuses, where it stays silent, and that a missing tool means a manual check.
import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..', '..')
const HOOK = join(ROOT, '.claude', 'hooks', 'project-hook.mjs')
let counter = 0

function run(payload: Record<string, unknown>, projectDir = ROOT, input?: string) {
  const r = spawnSync('node', [HOOK], {
    input: input ?? JSON.stringify({ session_id: `test-${process.pid}-${counter++}`, cwd: ROOT, ...payload }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  })
  const out = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null
  return { status: r.status, decision: out?.permissionDecision, text: out?.additionalContext ?? out?.permissionDecisionReason ?? '' }
}
const pre = (tool_name: string, tool_input: Record<string, unknown>, cwd = ROOT) => run({ hook_event_name: 'PreToolUse', tool_name, tool_input, cwd })

describe('refuses', () => {
  const refused: [string, string, Record<string, unknown>][] = [
    ['reading a secret', 'Read', { file_path: join(ROOT, '.local', 'settings.key') }],
    ['searching secrets', 'Grep', { pattern: 'x', path: join(ROOT, '.local') }],
    ['the bot token file', 'Read', { file_path: join('C:', 'Users', 'x', '.claude', 'channels', 'discord', '.env') }],
    ['a root CLAUDE.md', 'Write', { file_path: join(ROOT, 'CLAUDE.md') }],
    ['a root CLAUDE.local.md', 'Write', { file_path: join(ROOT, 'CLAUDE.local.md') }],
    ['a root .claude/CLAUDE.md', 'Edit', { file_path: join(ROOT, '.claude', 'CLAUDE.md') }],
    ['a shell read of a secret', 'PowerShell', { command: 'Get-Content .local\\settings.key' }],
    ['a bash read of a secret', 'Bash', { command: 'cat "C:/Discord Project/.local/settings.key"' }],
    ['a shell read of the token file', 'Bash', { command: 'cat ~/.claude/channels/discord/.env' }],
    ['a shell copy of a secret', 'PowerShell', { command: 'Copy-Item .local\\settings.key C:\\temp\\x' }],
  ]
  for (const [name, tool, input] of refused) test(name, () => expect(pre(tool, input).decision).toBe('deny'))
})

describe('lets through', () => {
  const allowed: [string, string, Record<string, unknown>][] = [
    ['an ordinary file', 'Read', { file_path: join(ROOT, 'README.md') }],
    ['a large file, which is Claude\'s call', 'Read', { file_path: join(ROOT, 'docs', 'HANDOFF.md') }],
    ['settings.local.json', 'Read', { file_path: join(ROOT, '.claude', 'settings.local.json') }],
    ['the staging copy of the key', 'Read', { file_path: join(ROOT, 'tests', 'staging', '.local', 'settings.key') }],
    ['the bot CLAUDE.md', 'Edit', { file_path: join(ROOT, 'bot', 'CLAUDE.md') }],
    ['Test-Path on a secret', 'PowerShell', { command: 'Test-Path .local\\discord-oauth-secret' }],
    ['listing secret names', 'PowerShell', { command: 'Get-ChildItem .local -Name' }],
    ['the staging key through the shell', 'PowerShell', { command: 'Get-Content tests\\staging\\.local\\settings.key' }],
    ['an ordinary command', 'Bash', { command: 'git status --short' }],
  ]
  for (const [name, tool, input] of allowed) test(name, () => expect(pre(tool, input).decision).toBeUndefined())
})

describe('stays silent', () => {
  test('in the bot folder', () => {
    expect(run({ hook_event_name: 'SessionStart', cwd: join(ROOT, 'bot') }).text).toBe('')
    expect(pre('Read', { file_path: join(ROOT, '.local', 'x') }, join(ROOT, 'bot')).decision).toBeUndefined()
  })
  test('in the staging copy', () => expect(run({ hook_event_name: 'SessionStart', cwd: join(ROOT, 'tests', 'staging') }).text).toBe(''))
  test('outside the project', () => expect(run({ hook_event_name: 'SessionStart', cwd: tmpdir() }).text).toBe(''))
  test('on unreadable input', () => {
    const r = run({}, ROOT, 'not json')
    expect(r.status).toBe(0)
    expect(r.text).toBe('')
  })
  test('after editing a file no checker covers', () => {
    expect(run({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: join(ROOT, 'README.md') } }).text).toBe('')
  })
})

describe('Graphify guard', () => {
  const guard = (env: Record<string, string>) => spawnSync('node', [HOOK, 'graphify-guard', 'search'], {
    input: JSON.stringify({ session_id: `test-${process.pid}-${counter++}`, cwd: ROOT, hook_event_name: 'PreToolUse', tool_name: 'Grep', tool_input: { pattern: 'runScript' } }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, ...env },
  })
  test('is skipped quietly when Graphify is not installed', () => {
    const empty = mkdtempSync(join(tmpdir(), 'hook-home-'))
    const nodeOnly = dirname(Bun.which('node')!)
    const r = guard({ PATH: nodeOnly, Path: nodeOnly, USERPROFILE: empty, HOME: empty })
    expect(r.status).toBe(0)
    expect(r.stdout).toBe('')
  })
  test('exits cleanly with whatever Graphify answers', () => {
    const r = guard({})
    expect(r.status).toBe(0)
    if (r.stdout) expect(JSON.parse(r.stdout).hookSpecificOutput.hookEventName).toBe('PreToolUse')
  })
})

test('session start reports git state and the manual fallback', () => {
  const r = run({ hook_event_name: 'SessionStart', source: 'startup' })
  expect(r.text).toContain('Live state: branch')
  expect(r.text).toContain('check manually')
  expect(r.text.length).toBeLessThan(10_000)
})

test('a missing checker asks for a manual check', () => {
  const project = mkdtempSync(join(tmpdir(), 'hook-project-'))
  const file = join(project, 'a.ts')
  writeFileSync(file, 'export const a = 1\n')
  const r = run({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: file }, cwd: project }, project)
  expect(r.text).toContain('Verify the edit manually')
})

// Needs `bun install` at the repo root, which CI does not run for this suite.
test.skipIf(!existsSync(join(ROOT, 'node_modules', 'eslint')))('a finding is reported once, then only when it changes', () => {
  const session_id = `test-${process.pid}-repeat`
  const edit = { hook_event_name: 'PostToolUse', tool_name: 'Edit', session_id, tool_input: { file_path: join(ROOT, 'settings-app', 'lib', 'auth.ts') } }
  expect(run(edit).text).toContain('ESLint on auth.ts')
  expect(run(edit).text).toBe('')
})
