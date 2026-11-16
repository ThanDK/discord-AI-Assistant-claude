// bot.claudeConfigDir (docs/LOCAL-RUN.md): a Claude Code folder of the bot's own. Empty, the default,
// must change nothing. Set, it reaches the bot and the checks of its account only, never the machine,
// and the guard's policy carries it. tests/guard-test.ts holds the guard to it.
import { seed } from './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from './temp'
import { Bot, CLAUDE_CONFIG_DIR } from '../../settings-app/lib/settings/schema/bot'
import { LEAVES } from '../../settings-app/lib/settings/leaves'
import { guardPolicy, subagentEfforts as rule } from '../../settings-app/lib/project'
import { CLAUDE_MODELS } from '../claude-models-fixture'
import { projectsDirFor } from '../../settings-app/lib/transcripts'
import { childEnv } from '../../settings-app/lib/script'
import { botConfigDir, guardPolicyFile, writeGuardPolicy } from '../../settings-app/lib/store'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const REPO = resolve(import.meta.dir, '..', '..')
// Every start of PowerShell below has a folder of its own. The starts are declared while the file loads and
// run several at a time before the tests (tests/pool.ts): one after another they took 10 seconds. Each test
// asserts on its own starts.
const jobs = pool()
beforeAll(jobs.run, RUN_LIMIT_MS)
const GOOD = ['C:\\Users\\me\\.claude-bot', 'D:/bot/claude', 'C:\\Users\\a b\\.claude-bot', 'c:\\x', 'C:\\Users\\me\\..hidden\\x', 'C:\\x\\', 'D:\\caf\u00e9\\bot', 'D:\\งาน\\บอต',
  // The Unicode form is not the rule's business: the guard compares the NFC form itself.
  'D:\\cafe\u0301\\bot', 'C:/x\ufdd0']
const BAD = ['claude', '.claude-bot', '~/.claude-bot', '\\\\server\\share', 'C:relative', 'C:\\x\\..\\y', 'C:\\..', 'C:\\x\\..', 'C:/x/../y', 'C:\\x"y', 'C:\\%USERPROFILE%', 'C:\\$x', 'C:\\`x', 'C:\\!x', 'C:\\x\ny', `C:\\${'a'.repeat(241)}`,
  // A NUL would add variables to the environment block the bot starts with.
  'C:\\x\u0000y', 'C:/x\u0000ANTHROPIC_BASE_URL=http://evil\u0000GUARD_NO_LOG=1', 'C:\\x\ty', 'C:\\x\u007fy',
  // JavaScript's . stops at these and .NET's does not.
  'C:\\a\u2028\\..\\b', 'C:\\a\u2029b',
  // Bun reads these literally, and Windows path handling drops the dot or the space.
  'C:\\x.', 'C:\\x ', 'C:\\x.\\y', 'C:\\x \\y', 'C:\\.\\y', 'C:\\x\\.', 'C:/x./y',
  'C:\\x:y', 'C:\\x*', 'C:\\x?', 'C:\\x<y', 'C:\\x>y', 'C:\\x|y',
  // JavaScript and .NET read these differently, or JSON hands them on as another character.
  'C:/x\ud806\udd35', 'C:/x\ud800', 'C:/x\ufffd', 'C:/x\u0085']

describe('the rule', () => {
  test('a full path that means one folder to everything reading it', () => {
    for (const v of GOOD) expect(CLAUDE_CONFIG_DIR.test(v)).toBe(true)
    for (const v of BAD) expect(CLAUDE_CONFIG_DIR.test(v)).toBe(false)
  })

  const dotNet = jobs.add(async () => {
    const rule = /\$BotConfigDir -cnotmatch '([^']+)'/.exec(readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8'))![1]
    const dir = tempDir('config-dir-rule-')
    try {
      const file = join(dir, 'vectors.json')
      writeFileSync(file, JSON.stringify([...GOOD, ...BAD]))
      const script = '$v = [IO.File]::ReadAllText($env:VECTORS) | ConvertFrom-Json; ConvertTo-Json -Compress @($v | ForEach-Object { $_ -cmatch $env:RULE })'
      return await run(['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { env: { ...process.env, VECTORS: file, RULE: rule } })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  test('discord-bot.ps1 repeats it: .NET gives the same answers', () => {
    const p = dotNet()
    expect(p.err).toBe('')
    expect(JSON.parse(p.out)).toEqual([...GOOD.map(() => true), ...BAD.map(() => false)])
  })

  test('the setting: empty by default, no field on the page, and only from this PC', () => {
    const leaf = LEAVES.find(l => l.path === 'bot.claudeConfigDir')!
    expect(leaf.default).toBe('')
    expect(leaf.meta.internal).toBe(true)
    expect(leaf.meta.risk).toBe('critical')
    expect(leaf.meta.emptyUnset).toBe(true)
    expect(leaf.meta.restart).toBe('bot')
    const field = Bot.shape.claudeConfigDir
    expect(field.safeParse('').success).toBe(true)
    for (const v of GOOD) expect(field.safeParse(v).success).toBe(true)
    for (const v of BAD) expect(field.safeParse(v).success).toBe(false)
  })
})

describe('the guard\'s policy', () => {
  const POLICY = guardPolicy('C:\\h', 'C:\\l', [], ['haiku'])

  // The round's effort (2026-11-14): the levels a subagent may ask for, written by the app, read by the guard.
  test('the efforts a subagent may ask for: every level up to the bot\'s own, or up to the one the owner set for a round', () => {
    // ADR-022 S3: the levels are those Claude Code lists (tests/claude-models-fixture.ts), in its order.
    const subagentEfforts = (bot: unknown, round: unknown) => rule(bot, round, structuredClone(CLAUDE_MODELS))
    expect(subagentEfforts('medium', 'inherit')).toEqual(['low', 'medium'])
    expect(subagentEfforts('medium', 'high')).toEqual(['low', 'medium', 'high'])
    expect(subagentEfforts('max', 'low')).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    // A value that is no level Claude Code lists adds nothing: no level is guessed for it, never everything.
    expect(subagentEfforts('ultra', undefined)).toEqual([])
    expect(subagentEfforts('ultra', 'low')).toEqual(['low'])
    // None set ('', the default: Claude Code chooses) adds nothing either.
    expect(subagentEfforts('', 'inherit')).toEqual([])
    // With no list from Claude Code, no level at all (the owner's decision 3 of 2026-11-16).
    expect(rule('max', 'max', null)).toEqual([])
    expect(guardPolicy('C:\\h', 'C:\\l', [], ['haiku'], undefined, '', {}, ['low', 'medium'])).toEqual({ ...POLICY, efforts: ['low', 'medium'] })
  })
  test('empty: the file is what it has always been', () => {
    expect(POLICY).toEqual({ v: 1, home: 'C:\\h', logs: 'C:\\l', tools: [], models: ['haiku'] })
    expect(guardPolicy('C:\\h', 'C:\\l', [], ['haiku'], undefined, '')).toEqual(POLICY)
  })

  test('set: the policy names it', () => {
    expect(guardPolicy('C:\\h', 'C:\\l', [], [], undefined, 'C:\\c').configDir).toBe('C:\\c')
    expect(guardPolicy('C:\\h', 'C:\\l', [], [], { config: 'a'.repeat(64) }, 'C:\\c')).toEqual({ v: 1, home: 'C:\\h', logs: 'C:\\l', tools: [], models: [], memory: { config: 'a'.repeat(64) }, configDir: 'C:\\c' })
  })

  describe('as the app writes it', () => {
    const withDir = (v: unknown) => seed({ config: { $schemaVersion: 6, model: 'sonnet', bot: { claudeConfigDir: v } } })
    const written = () => { writeGuardPolicy(); return JSON.parse(readFileSync(guardPolicyFile(), 'utf8')) }

    test('without a value it has no such field', () => {
      seed({ config: { $schemaVersion: 6, model: 'sonnet' } })
      expect(botConfigDir()).toBe('')
      expect('configDir' in written()).toBe(false)
      withDir('')
      expect(botConfigDir()).toBe('')
      expect('configDir' in written()).toBe(false)
    })

    test('with one it does', () => {
      withDir('C:\\Users\\me\\.claude-bot')
      expect(botConfigDir()).toBe('C:\\Users\\me\\.claude-bot')
      expect(written().configDir).toBe('C:\\Users\\me\\.claude-bot')
    })

    test('a wrong value in the file is not passed on', () => {
      for (const v of ['relative', 'C:\\x\\..\\y', 'C:\\x\u0000y', 'C:\\x.', 7, ['C:\\x'], null]) {
        withDir(v)
        expect(botConfigDir()).toBe('')
        expect('configDir' in written()).toBe(false)
      }
    })
  })
})

describe('where the sessions are', () => {
  const at = (o: Partial<Parameters<typeof projectsDirFor>[0]>) => projectsDirFor({ safe: false, root: 'C:\\root', configDir: '', home: 'C:\\Users\\me', ...o })
  test('empty: ~/.claude/projects, as always', () => expect(at({})).toBe(join('C:\\Users\\me', '.claude', 'projects')))
  test('set: under that folder', () => expect(at({ configDir: 'D:\\bot-claude' })).toBe(join('D:\\bot-claude', 'projects')))
  test('a test instance keeps its own, whatever is set', () => expect(at({ safe: true, configDir: 'D:\\bot-claude' })).toBe(join('C:\\root', 'claude-projects')))
})

describe('the environment', () => {
  test('the name stays off the allowlist: a caller\'s own value never reaches the script', () => {
    expect(childEnv({ Path: 'C:\\bin', CLAUDE_CONFIG_DIR: 'C:\\leak' })).toEqual({ Path: 'C:\\bin' })
    const spec = JSON.parse(readFileSync(join(REPO, 'settings-app', 'lib', 'child-env.json'), 'utf8'))
    for (const list of [spec.windows, spec.tools, spec.app]) expect(list).not.toContain('CLAUDE_CONFIG_DIR')
  })

  test('discord-bot.ps1 never sets it for the machine, the user or its own shell', () => {
    const src = readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')
    expect(src).not.toMatch(/SetEnvironmentVariable\([^)]*CLAUDE_CONFIG_DIR/)
    expect(src).not.toMatch(/\$env:CLAUDE_CONFIG_DIR/)
    expect(src).not.toMatch(/setx/i)
  })

  test('the bot starts with it, and its account is checked with it', () => {
    const src = readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')
    const start = src.slice(src.indexOf('function Start-BotLocked'), src.indexOf('# W2 (ROADMAP 1.4): what `start` runs'))
    expect(start).toContain('$botEnv = Get-BotEnv')
    expect(start).toContain("Invoke-Clean $claude 'auth status' $dir $botEnv")
    expect(start).toContain("New-CleanStartInfo $claude 'auth login' $dir $botEnv")
    expect(start).toContain('$extra = $botEnv')
    expect(start).toContain('New-CleanStartInfo $claude ($spec.Args -join \' \') $spec.Dir $extra')
    expect(start).toContain("Start-Clean $claude $spec.Args $spec.Dir 'Normal' -Extra $extra")
  })
})

// discord-bot.ps1 as the app runs it, in safe mode, on a throwaway data folder. A fake `claude` prints
// the variable it received in a field auth-status passes on. Nothing real is started.
const asEnv = (root: string, more: Record<string, string> = {}, path?: string) => {
  const env: Record<string, string | undefined> = { ...process.env }
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'path' && path) delete env[k]
  return { ...env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state'), ...(path ? { Path: `${path};${process.env.Path ?? process.env.PATH}` } : {}), ...more }
}
// One start of the script on a data folder of its own; the function it returns gives what the script answered.
const ps1 = (command: string, bot: unknown, more: Record<string, string> = {}, fakeClaude = false, top: Record<string, unknown> = {}) => jobs.add(async () => {
  const root = tempDir('config-dir-')
  try {
    for (const d of ['bot', '.local', 'state']) mkdirSync(join(root, d), { recursive: true })
    writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ $schemaVersion: 6, workspace: 'bot', model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'x', ...(bot === undefined ? {} : { bot }), ...top }))
    let path: string | undefined
    if (fakeClaude) {
      path = join(root, 'fake')
      mkdirSync(path)
      writeFileSync(join(path, 'claude.cmd'), '@echo off\r\necho {"loggedIn":true,"authMethod":"%CLAUDE_CONFIG_DIR%"}\r\n')
    }
    return await run(['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'discord-bot.ps1'), command], { env: asEnv(root, more, path) })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('discord-bot.ps1, really run', () => {
  const empty = [undefined, {}, { claudeConfigDir: '' }].map(bot => ps1('launch-args', bot))
  test('empty: launch-args says so, and starts the same as without the key', () => {
    for (const got of empty) {
      const r = got()
      expect(r.code).toBe(0)
      expect(JSON.parse(r.out).configDir).toBe('')
    }
  })

  const set = ps1('launch-args', { claudeConfigDir: 'C:\\Users\\me\\.claude-bot' })
  test('set: launch-args says which', () => {
    const r = set()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out).configDir).toBe('C:\\Users\\me\\.claude-bot')
  })

  // A table's rows start their script here; the row's test finds its own start by the row's value.
  const WRONG = ['claude-bot', 'C:\\x\\..\\y', 'C:\\%USERPROFILE%', 'C:\\x"y', '~/.claude-bot', 'C:/x\u0000INJECTED=1', 'C:\\x.', 'C:/x\ud806\udd35']
  const wrong = new Map(WRONG.map(v => [v, ps1('launch-args', { claudeConfigDir: v })]))
  test.each(WRONG)('wrong (%j): refuses, and never falls back to ~/.claude', v => {
    const r = wrong.get(v)!()
    expect(r.code).not.toBe(0)
    expect(r.err).toContain('claudeConfigDir')
  })

  // The app reads these as no value (botConfigDir), so the guard's policy would not name the folder.
  const NOT_TEXT: [unknown][] = [[['C:\\x']], [null], [{}], [[]], [7], [true]]
  const notText = new Map(NOT_TEXT.map(([v]) => [JSON.stringify(v), ps1('launch-args', { claudeConfigDir: v })]))
  test.each(NOT_TEXT)('not text (%j): refuses, and never falls back to ~/.claude', v => {
    const r = notText.get(JSON.stringify(v))!()
    expect(r.code).not.toBe(0)
    expect(r.err).toContain('claudeConfigDir')
  })

  const otherCase = [ps1('launch-args', { ClaudeConfigDir: 'C:\\x' }), ps1('launch-args', undefined, {}, false, { BOT: { claudeConfigDir: 'C:\\x' } })]
  test('the key under another case: refuses, where PowerShell alone would take it', () => {
    for (const got of otherCase) {
      const r = got()
      expect(r.code).not.toBe(0)
      expect(r.err).toContain('claudeConfigDir')
    }
  })

  const reaches = ps1('auth-status', { claudeConfigDir: 'C:/bot-claude' }, {}, true)
  test('auth-status: the bot\'s value reaches the check', () => {
    const r = reaches()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out).authMethod).toBe('C:/bot-claude')
  })

  const nothing = ps1('auth-status', {}, { CLAUDE_CONFIG_DIR: 'C:/leaked' }, true)
  test('auth-status: empty passes nothing on, not even a caller\'s own value', () => {
    const r = nothing()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out).authMethod).toBe('')
  })

  const relative = ps1('auth-status', { claudeConfigDir: 'relative' }, {}, true)
  test('auth-status: a wrong value is not read as an account', () => {
    const r = relative()
    expect(JSON.parse(r.out)).toEqual({ installed: true, readable: false })
  })

  const nul = ps1('auth-status', { claudeConfigDir: 'C:/x\u0000INJECTED=1' }, {}, true)
  test('auth-status: a NUL never reaches a process, so it cannot add a variable', () => {
    const r = nul()
    expect(JSON.parse(r.out)).toEqual({ installed: true, readable: false })
  })
})
