// .claude/settings.json and the hook scripts it runs. Real sessions confirm that Claude Code enforces the rules;
// these tests stop the rules being dropped and cover the script's own decisions.
import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from '../settings/temp'
import { checkoutOf, checkoutOfFile } from '../../.claude/hooks/work-root.mjs'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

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

// What a session is told before anything else, and the skills it can reach (docs/ADR-012, docs/ADR-014). A rule that must
// hold in every session is printed by the SessionStart hook; a skill's description is a pointer the model
// sees all the time, so it stays short.
describe('skills and the session-start text', () => {
  const SKILLS = join(ROOT, '.claude', 'skills')
  const skills = readdirSync(SKILLS).map(name => {
    const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n')
    const head = text.slice(4, text.indexOf('\n---\n', 4))
    const field = (key: string) => new RegExp(`^${key}: (.*)$`, 'm').exec(head)?.[1] ?? ''
    return { name, text, head, named: field('name'), description: field('description'), ownerOnly: field('disable-model-invocation') === 'true' }
  })
  // Needed in every session, so the start text names them. The release audit is asked for by the owner.
  // fable-audit: the owner, 2026-11-14, asked for the Fable advisor's audit on every complex task.
  // test-loop: the owner, 2026-11-15, after the same over-testing came back a day after one sentence was
  // written against it (docs/FEEDBACK.md).
  const ALWAYS = ['design-talk', 'fable-audit', 'root-cause', 'session-retro', 'test-loop']
  const ON_REQUEST = ['pre-release-audit']
  const handoffTop = readFileSync(join(ROOT, 'docs', 'HANDOFF.md'), 'utf8').split('<!-- end of what the start hook prints -->')[0]
  const start = readFileSync(join(ROOT, '.claude', 'hooks', 'session-start.txt'), 'utf8')

  test('the SessionStart hook prints the standing rules, well under the size Claude Code cuts off', () => {
    const command: string = settings.hooks.SessionStart[0].hooks[0].command
    expect(command).toContain('cat "$CLAUDE_PROJECT_DIR/.claude/hooks/session-start.txt"')
    // Claude Code replaces hook output over 10,000 characters with a file path (hooks reference).
    // The second command prints the top of the hand-off, down to its marker. Together they stay under the cut.
    expect(settings.hooks.SessionStart[0].hooks[1].command).toContain('docs/HANDOFF.md')
    expect(readFileSync(join(ROOT, 'docs', 'HANDOFF.md'), 'utf8')).toContain('<!-- end of what the start hook prints -->')
    expect(start.length).toBeLessThan(6000)
    expect(start.length + handoffTop.length).toBeLessThan(9400)
  })

  test('the text names the Skill tool and only skills the model can start', () => {
    const named = [...start.matchAll(/call the Skill tool with "([a-z-]+)"/g)].map(m => m[1])
    expect(named.length).toBe(5)
    for (const name of named) {
      const skill = skills.find(s => s.name === name)
      expect(`${name} ${skill ? 'exists' : 'is missing'}`).toBe(`${name} exists`)
      expect(`${name} owner-only: ${skill!.ownerOnly}`).toBe(`${name} owner-only: false`)
    }
    // Every skill a session always needs is named there, and a new skill is put in one list or the other.
    expect([...named].sort()).toEqual(ALWAYS)
    expect(skills.map(s => s.name).sort()).toEqual([...ALWAYS, ...ON_REQUEST].sort())
    // A compaction runs the same hook: the text says the task goes on.
    expect(start).toContain('After a compaction')
  })

  test('each skill has a name that matches its folder and a short description that parses', () => {
    for (const s of skills) {
      expect(s.named).toBe(s.name)
      expect(`${s.name}: ${s.description.length > 0 && s.description.length <= 700}`).toBe(`${s.name}: true`)
      // A colon followed by a space inside an unquoted YAML value ends the value early.
      expect(`${s.name}: ${/: /.test(s.description)}`).toBe(`${s.name}: false`)
    }
  })

  // Hidden from the model (disable-model-invocation), the saved workflow of the same name took its place in
  // the skills list with its own, older text (seen 2026-11-11). It stays a model-invoked skill, described briefly.
  test('the release audit stays reachable by the model, with a description of one line', () => {
    const audit = skills.find(s => s.name === 'pre-release-audit')!
    expect(audit.ownerOnly).toBe(false)
    expect(audit.description.length).toBeLessThan(300)
  })

  test('a file a skill points to is there', () => {
    for (const s of skills) {
      for (const [, target] of s.text.matchAll(/\]\(([^)#]+\.md)\)/g)) {
        if (/^https?:/.test(target)) continue
        expect(`${s.name} -> ${target}: ${existsSync(join(SKILLS, s.name, target))}`).toBe(`${s.name} -> ${target}: true`)
      }
      for (const [, doc] of s.text.matchAll(/`(docs\/[A-Za-z0-9_./-]+\.md)`/g)) {
        expect(`${s.name} -> ${doc}: ${existsSync(join(ROOT, doc))}`).toBe(`${s.name} -> ${doc}: true`)
      }
    }
  })
})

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
    // Every gate is this script started again with -Gate, so the line must stand before the gates are listed:
    // then it runs in the process of each gate as well, before the gate's own work.
    const gates = text.indexOf('$gates = @(')
    expect(gates).toBeGreaterThan(-1)
    expect(clear).toBeLessThan(gates)
  })
})

describe('work-root', () => {
  // Real repositories in a temp folder. No GIT_* from the caller: a hook's GIT_DIR would aim these at the real repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
  const temp = () => tempDir('hook-root-', { real: true })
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
    const outside = join(tempDir('hook-outside-'), 'a.ts')
    writeFileSync(outside, 'export const a = 1\n')
    expect(check({ tool_input: { file_path: outside } }).text).toBe('')
  })
  test('a missing checker asks for a manual check', () => {
    const project = tempDir('hook-project-')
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
