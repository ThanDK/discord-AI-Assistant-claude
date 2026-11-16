// S3 (ROADMAP 1.2): the guard policy and hook commands the app projects into the bot's
// settings.json, the lockdown keys and flushed writes.
// The guard's side of the policy (fail closed, R-8) is in tests/guard-test.ts.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL, ROOT, seed } from './setup'
import { guardPolicy, hookCommands, subagentChoice } from '../../settings-app/lib/project'
import { CLAUDE_MODELS } from '../claude-models-fixture'
import {
  HOOKS, ensureLockdown, guardPolicyFile, hookCommand, hookEntries, lockdownState,
  readBotSettings, syncHooks,
} from '../../settings-app/lib/store'
import { LOG_DIR } from '../../settings-app/lib/infra/paths'
import { writeJson } from '../../settings-app/lib/infra/json-file'

const BOT_SETTINGS = join(ROOT, 'bot', '.claude', 'settings.json')
const policyOnDisk = () => JSON.parse(readFileSync(guardPolicyFile(), 'utf8'))
// How many of our entries each hook has in a settings file.
const ours = (s: any) => Object.fromEntries(Object.entries(HOOKS).map(([k, h]) => [k, (s.hooks?.[h.event] ?? []).filter((e: any) => e.matcher === h.matcher && (e.hooks ?? []).some((x: any) => x.command === hookCommand(k as keyof typeof HOOKS))).length]))

describe('projectors (lib/project.ts)', () => {
  test('guard policy: version, folders, sorted unique tools and subagent models', () => {
    expect(guardPolicy('C:\\w', 'C:\\l', ['mcp__b__y', 'mcp__a__x', 'mcp__b__y'], ['sonnet', 'haiku'])).toEqual({ v: 1, home: 'C:\\w', logs: 'C:\\l', tools: ['mcp__a__x', 'mcp__b__y'], models: ['haiku', 'sonnet'] })
    expect(guardPolicy('C:\\w', 'C:\\l')).toMatchObject({ tools: [], models: [] })
  })

  // ADR-021: by the price of what each name means today in Claude Code's list (tests/claude-models-fixture.ts);
  // tests/settings/models.test.ts holds the rest of the rule.
  test('subagent models: the bot model and every cheaper one; a model of no known price, the cheapest only', () => {
    const list = structuredClone(CLAUDE_MODELS)
    const subagentModels = (bot: unknown, l: typeof list | null) => subagentChoice('inherit', bot, l).allowed
    expect(subagentModels('haiku', list)).toEqual(['haiku'])
    expect(subagentModels('sonnet', list)).toEqual(['sonnet', 'haiku'])
    expect(subagentModels('opus', list)).toEqual(['opus', 'sonnet', 'haiku'])
    expect(subagentModels('fable', list)).toEqual(['opus', 'sonnet', 'haiku', 'fable'])
    expect(subagentModels('gpt', list)).toEqual(['haiku'])
    expect(subagentModels(undefined, list)).toEqual(['haiku'])
    expect(subagentModels('opus', null)).toEqual([])
  })

  // ADR-022 G1: the guard takes the shape of an alias and of a level, at most 50 and 10 (lib/contract/guard-shapes.ts);
  // one entry of another shape would make it stop every tool, so the policy never holds one.
  test('guard policy: only the names and levels the guard takes, models sorted, levels in the order given', () => {
    const p = guardPolicy('C:\\w', 'C:\\l', [], ['sonnet', 'claude-opus-5-5', 'Opus', 'o', 'opus[1m]', 'a'.repeat(21), 'haiku', 'sonnet'], undefined, '', {}, ['medium', 'low', 'Max', 'x', 'a'.repeat(13), 'low'])
    expect(p.models).toEqual(['haiku', 'sonnet'])
    expect(p.efforts).toEqual(['medium', 'low'])
    const many = Array.from({ length: 60 }, (_, i) => `m${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`)
    expect(guardPolicy('C:\\w', 'C:\\l', [], many).models).toEqual([...many].sort().slice(0, 50))
    expect(guardPolicy('C:\\w', 'C:\\l', [], [], undefined, '', {}, many.slice(0, 12)).efforts).toEqual(many.slice(0, 10))
    expect(guardPolicy('C:\\w', 'C:\\l', [], [], undefined, '', {}, ['Low'])).not.toHaveProperty('efforts')
  })

  test('hook paths a shell would expand are refused (a mangled guard path fails open)', () => {
    for (const bad of ['C:\\a$b', 'C:\\a`b', 'C:\\a"b', 'C:\\a%TEMP%b', 'C:\\a!b']) {
      expect(() => hookCommands(bad, 'C:\\x\\guard.json')).toThrow('shell')
      expect(() => hookCommands('C:\\x', `${bad}\\guard.json`)).toThrow('shell')
    }
  })

  test('hook commands: quoted, forward slashes, the guard names its policy (golden)', () => {
    expect(hookCommands('C:\\Discord Project\\settings-app\\hooks', 'C:\\Discord Project\\.local\\workspaces\\coordinator\\guard.json')).toEqual({
      notify: 'bun --config="C:/Discord Project/settings-app/hooks/bunfig.toml" --no-env-file "C:/Discord Project/settings-app/hooks/notify.ts" online',
      guard: 'bun --config="C:/Discord Project/settings-app/hooks/bunfig.toml" --no-env-file "C:/Discord Project/settings-app/hooks/guard.ts" --policy "C:/Discord Project/.local/workspaces/coordinator/guard.json"',
      audit: 'bun --config="C:/Discord Project/settings-app/hooks/bunfig.toml" --no-env-file "C:/Discord Project/settings-app/hooks/audit.ts"',
    })
  })

  // What a Bun config in the bot's folder does to a hook is measured in tests/tools/hook-failure.test.ts.
  test('the config the hooks name is there and sets nothing', () => {
    const text = readFileSync(join(import.meta.dir, '..', '..', 'settings-app', 'hooks', 'bunfig.toml'), 'utf8')
    expect(text.split(/\r?\n/).filter(line => line.trim() && !line.startsWith('#'))).toEqual([])
  })
})

describe('the bot settings the app writes', () => {
  test('lockdown writes the policy first, then hooks that name it; disableAllHooks stays false', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    ensureLockdown()
    syncHooks()
    const p = policyOnDisk()
    // No model and no effort in the config: the default model (Claude Code's "default", Opus 5.5 on the list of
    // 2026-11-16) and cheaper; no effort is set, so Claude Code chooses and no level is named for a subagent
    // (the owner's decision 1 of 2026-11-16, ADR-022).
    expect(p).toEqual(guardPolicy(join(ROOT, 'bot'), LOG_DIR, [], ['haiku', 'opus', 'sonnet'], undefined, '', {}, []))
    expect(p).not.toHaveProperty('efforts')
    expect(guardPolicyFile()).toBe(join(LOCAL, 'workspaces', 'current', 'guard.json'))
    const s = readBotSettings()
    expect(s.disableAllHooks).toBe(false)
    const guard = s.hooks.PreToolUse.find((e: any) => e.matcher === HOOKS.guard.matcher)
    expect(guard.hooks).toEqual([{ type: 'command', command: hookCommand('guard'), onFailure: 'block' }])
    expect(hookCommand('guard')).toContain(`--policy "${guardPolicyFile().replace(/\\/g, '/')}"`)
    expect(lockdownState()).toMatchObject({ guardHook: true, hooksOn: true, readsConfined: true, tokenDenied: true })
  })

  // What Claude Code does with the setting is measured in tests/tools/hook-failure.test.ts.
  test('a guard that cannot answer stops the tool; the notify and audit hooks never hold the bot up', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    const only = (event: string) => hookEntries()[event]![0].hooks[0]
    expect(only('PreToolUse')).toEqual({ type: 'command', command: hookCommand('guard'), onFailure: 'block' })
    expect(only('SessionStart')).toEqual({ type: 'command', command: hookCommand('notify') })
    expect(only('PostToolUse')).toEqual({ type: 'command', command: hookCommand('audit') })
  })

  test('a guard entry without onFailure is not the lockdown, and syncing puts it back', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    ensureLockdown()
    writeJson(BOT_SETTINGS, { disableAllHooks: false, hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: hookCommand('guard') }] }] } })
    expect(lockdownState().guardHook).toBe(false)
    syncHooks()
    expect(lockdownState().guardHook).toBe(true)
    expect(ours(readBotSettings())).toEqual({ notify: 1, guard: 1, audit: 1 })
  })

  test('a user-level disableAllHooks: true in the project file is put back to false', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    writeJson(BOT_SETTINGS, { disableAllHooks: true })
    expect(lockdownState().hooksOn).toBe(false)
    ensureLockdown()
    expect(readBotSettings().disableAllHooks).toBe(false)
    expect(lockdownState().hooksOn).toBe(true)
  })

  test('a disableAllHooks in settings.local.json, which outranks the project file, is taken out and everything else kept', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    const local = join(ROOT, 'bot', '.claude', 'settings.local.json')
    writeJson(local, { disableAllHooks: true, keep: 'me' })
    writeJson(BOT_SETTINGS, { disableAllHooks: false })
    expect(lockdownState().hooksOn).toBe(false)
    ensureLockdown()
    expect(JSON.parse(readFileSync(local, 'utf8'))).toEqual({ keep: 'me', syncClaudeAiPlugins: false, syncClaudeAiSkills: false })
    expect(lockdownState().hooksOn).toBe(true)
  })

  test('an old guard command (no policy) is rewritten; hooks of other tools are kept', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    const other = { matcher: 'Bash', hooks: [{ type: 'command', command: 'graphify hook' }] }
    writeJson(BOT_SETTINGS, { hooks: { PreToolUse: [other, { matcher: '*', hooks: [{ type: 'command', command: 'bun "C:/Discord Project/settings-app/hooks/guard.ts"' }] }] } })
    expect(lockdownState().guardHook).toBe(false)
    ensureLockdown()
    syncHooks()
    const pre = readBotSettings().hooks.PreToolUse
    expect(pre).toContainEqual(other)
    expect(pre.filter((e: any) => (e.hooks ?? []).some((x: any) => String(x.command).includes('guard.ts')))).toEqual([{ matcher: '*', hooks: [{ type: 'command', command: hookCommand('guard'), onFailure: 'block' }] }])
    expect(lockdownState().guardHook).toBe(true)
  })

  test('all three hooks are always on: one left off by an older page, or taken out by hand, comes back', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    for (const start of [{}, { hooks: {} }, { hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: hookCommand('guard') }] }] } }]) {
      writeJson(BOT_SETTINGS, start)
      syncHooks()
      expect(ours(readBotSettings())).toEqual({ notify: 1, guard: 1, audit: 1 })
    }
    expect(policyOnDisk().home).toBe(join(ROOT, 'bot'))
  })

  test('syncing keeps the hooks of other tools on every event, and never doubles ours', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    const start = { matcher: 'startup', hooks: [{ type: 'command', command: 'other start' }] }
    const post = { matcher: 'Edit', hooks: [{ type: 'command', command: 'other post' }] }
    const old = 'bun "C:/somewhere/else/settings-app/hooks/audit.ts"'
    writeJson(BOT_SETTINGS, { model: 'keep', hooks: {
      SessionStart: [start],
      PostToolUse: [post, { matcher: '*', hooks: [{ type: 'command', command: old }, { type: 'command', command: 'other in the same entry' }] }],
      Stop: [{ hooks: [{ type: 'command', command: 'other stop' }] }],
    } })
    syncHooks()
    syncHooks()
    const s = readBotSettings()
    expect(s.model).toBe('keep')
    expect(ours(s)).toEqual({ notify: 1, guard: 1, audit: 1 })
    expect(s.hooks.SessionStart).toContainEqual(start)
    expect(s.hooks.PostToolUse).toContainEqual(post)
    expect(s.hooks.PostToolUse).toContainEqual({ matcher: '*', hooks: [{ type: 'command', command: 'other in the same entry' }] })
    expect(s.hooks.Stop).toEqual([{ hooks: [{ type: 'command', command: 'other stop' }] }])
    expect(JSON.stringify(s)).not.toContain(old)
  })

  test('the policy follows the workspace folder in bot.config.json', () => {
    seed({ config: { owners: ['100000000000000001'], workspace: 'bot/blender' } })
    ensureLockdown()
    expect(policyOnDisk().home).toBe(join(ROOT, 'bot', 'blender'))
  })
})

describe('writeJson (R-17)', () => {
  test('writes the whole file and leaves no temp file behind', () => {
    seed({})
    const f = join(LOCAL, 'x.json')
    writeJson(f, { a: [1, 2, 3], b: 'ข้อความ' })
    expect(JSON.parse(readFileSync(f, 'utf8'))).toEqual({ a: [1, 2, 3], b: 'ข้อความ' })
    expect(readdirSync(LOCAL).filter(n => n.endsWith('.tmp'))).toEqual([])
  })
})
