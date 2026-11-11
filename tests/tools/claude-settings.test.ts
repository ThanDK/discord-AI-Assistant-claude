// .claude/settings.json and the hook scripts it runs. Real sessions confirm that Claude Code enforces the rules;
// these tests stop the rules being dropped and cover the script's own decisions.
import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { checkoutOf, checkoutOfFile } from '../../.claude/hooks/work-root.mjs'

const ROOT = resolve(import.meta.dir, '..', '..')
const settings = JSON.parse(readFileSync(join(ROOT, '.claude', 'settings.json'), 'utf8'))
const CHECK = join(ROOT, '.claude', 'hooks', 'check-edited-file.mjs')
let counter = 0

// These tests start real node, git and ESLint processes, which can pass Bun's 5 s default on a busy PC.
setDefaultTimeout(60_000)

function check(payload: Record<string, unknown>, projectDir = ROOT, input?: string) {
  const r = spawnSync('node', [CHECK], {
    input: input ?? JSON.stringify({ session_id: `test-${process.pid}-${counter++}`, cwd: projectDir, hook_event_name: 'PostToolUse', ...payload }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  })
  return { status: r.status, text: r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '' }
}

describe('settings', () => {
  const deny: string[] = settings.permissions.deny
  test('deny rules protect secrets everywhere, including from a worktree', () => {
    expect(deny).toContain('Read(//**/.local/**)')
    expect(deny).toContain('Read(~/.claude/channels/discord/.env)')
  })
  test('deny rules stop instruction files at the repo root only', () => {
    for (const rule of ['Edit(/CLAUDE.md)', 'Edit(/CLAUDE.local.md)', 'Edit(/.claude/CLAUDE.md)']) expect(deny).toContain(rule)
    expect(deny).not.toContain('Edit(CLAUDE.md)')
  })
  test('Graphify hooks are its official commands', () => {
    const commands = settings.hooks.PreToolUse.map((g: any) => [g.matcher, g.hooks[0].command])
    expect(commands).toEqual([['Bash|Grep', 'graphify hook-guard search'], ['Read|Glob', 'graphify hook-guard read --strict']])
  })
  test('the session preparation hook runs in the background', () => {
    const prepare = settings.hooks.SessionStart[0].hooks.find((h: any) => h.args?.[0]?.includes('prepare-session.mjs'))
    expect(prepare.async).toBe(true)
  })
  test('edit checks are filtered by file type and each tool uses its own name', () => {
    for (const group of settings.hooks.PostToolUse) {
      expect(group.hooks.map((h: any) => h.if).sort()).toEqual(['.js', '.mjs', '.ps1', '.ts'].map(ext => `${group.matcher}(*${ext})`).sort())
    }
  })
  test('every script a hook names exists', () => {
    const args = Object.values(settings.hooks).flat().flatMap((g: any) => g.hooks).flatMap((h: any) => h.args ?? [])
    for (const a of args) expect(existsSync(a.replace('${CLAUDE_PROJECT_DIR}', ROOT))).toBe(true)
  })
})

describe('checks.ps1', () => {
  // The pre-push hook exports GIT_DIR. Left in place, a test's `git init` in a temp folder rewrites the real repository's config.
  test('clears git\'s own variables before any suite runs', () => {
    const text = readFileSync(join(ROOT, 'scripts', 'ci', 'checks.ps1'), 'utf8')
    const clear = text.indexOf('git rev-parse --local-env-vars')
    expect(clear).toBeGreaterThan(-1)
    expect(clear).toBeLessThan(text.indexOf("Step 'guard tests'"))
  })
})

describe('work-root', () => {
  // Real repositories in a temp folder. No GIT_* from the caller: a hook's GIT_DIR would aim these at the real repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
  const temp = () => mkdtempSync(join(realpathSync.native(tmpdir()), 'hook-root-'))
  function git(cwd: string, ...args: string[]) {
    const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
  }
  function repo(dir: string) {
    git(dir, 'init', '-q')
    git(dir, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'first')
  }
  const same = (a: string, b: string) => expect(a.toLowerCase()).toBe(b.toLowerCase())

  test('a file in a linked worktree belongs to that worktree, even one inside the main checkout', () => {
    const main = temp()
    repo(main)
    const tree = join(main, '.claude', 'worktrees', 'dev')
    git(main, 'worktree', 'add', '-q', tree)
    const sub = join(tree, 'lib')
    mkdirSync(sub)
    same(checkoutOfFile(sub, main), tree)
    same(checkoutOfFile(main, tree), main)
  })
  test('a file of another repository stays with the project, so the hook skips it', () => {
    const [mine, other] = [temp(), temp()]
    repo(mine)
    repo(other)
    same(checkoutOfFile(other, mine), mine)
  })
  test('outside git the project is the answer', () => {
    const [project, outside] = [temp(), temp()]
    same(checkoutOfFile(outside, project), project)
  })
  test('the session folder finds its checkout from a subfolder, and stays itself outside git', () => {
    const main = temp()
    repo(main)
    const sub = join(main, 'a')
    mkdirSync(sub)
    same(checkoutOf(sub), main)
    const plain = temp()
    same(checkoutOf(plain), plain)
  })
})

describe('check-edited-file', () => {
  test('stays silent on unreadable input', () => {
    const r = check({}, ROOT, 'not json')
    expect(r.status).toBe(0)
    expect(r.text).toBe('')
  })
  test('ignores a file outside the project', () => {
    const outside = join(mkdtempSync(join(tmpdir(), 'hook-outside-')), 'a.ts')
    writeFileSync(outside, 'export const a = 1\n')
    expect(check({ tool_input: { file_path: outside } }).text).toBe('')
  })
  test('a missing checker asks for a manual check', () => {
    const project = mkdtempSync(join(tmpdir(), 'hook-project-'))
    const file = join(project, 'a.ts')
    writeFileSync(file, 'export const a = 1\n')
    expect(check({ tool_input: { file_path: file } }, project).text).toContain('Verify the edit manually')
  })
  // Needs `bun install` at the repo root, which CI does not run for this suite.
  test.skipIf(!existsSync(join(ROOT, 'node_modules', 'eslint')))('a finding is reported once, then only when it changes', () => {
    // The hook remembers what it said per session in a file that outlives this run, and Windows hands
    // process ids out again: with the pid alone as the name, a later run found an earlier run's memory
    // and the first report came out empty (seen 2026-11-10).
    // A file of its own with one known finding. Until 2026-11-11 this used lib/auth.ts, which had lint
    // problems then; the linter became a gate and they were fixed (docs/ADR-010).
    const unique = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const sample = join(ROOT, 'tests', 'tools', `lint-sample-${unique}.ts`)
    writeFileSync(sample, 'let never = 1\nexport const twice = never * 2\n')
    try {
      const edit = { session_id: `test-${unique}-repeat`, tool_input: { file_path: sample } }
      expect(check(edit).text).toContain(`ESLint on lint-sample-${unique}.ts`)
      expect(check(edit).text).toBe('')
    } finally { rmSync(sample, { force: true }) }
  })
})
