// S3 (ROADMAP 1.2): the guard policy and hook commands the app projects into the bot's
// settings.json, the lockdown keys, flushed writes and hand-edited trigger values.
// The guard's side of the policy (fail closed, R-8) is in tests/guard-test.ts.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CONFIG, LOCAL, ROOT, seed } from './setup'
import { guardPolicy, hookCommands, subagentModels } from '../../settings-app/lib/project'
import {
  HOOKS, LOG_DIR, applyTriggers, ensureLockdown, guardPolicyFile, hookCommand, lockdownState, readAccess,
  readBotSettings, syncHooks, triggerPatterns, writeJson,
} from '../../settings-app/lib/store'

const BOT_SETTINGS = join(ROOT, 'bot', '.claude', 'settings.json')
const policyOnDisk = () => JSON.parse(readFileSync(guardPolicyFile(), 'utf8'))
// How many of our entries each hook has in a settings file.
const ours = (s: any) => Object.fromEntries(Object.entries(HOOKS).map(([k, h]) => [k, (s.hooks?.[h.event] ?? []).filter((e: any) => e.matcher === h.matcher && (e.hooks ?? []).some((x: any) => x.command === hookCommand(k as keyof typeof HOOKS))).length]))

describe('projectors (lib/project.ts)', () => {
  test('guard policy: version, folders, sorted unique tools and subagent models', () => {
    expect(guardPolicy('C:\\w', 'C:\\l', ['mcp__b__y', 'mcp__a__x', 'mcp__b__y'], ['sonnet', 'haiku'])).toEqual({ v: 1, home: 'C:\\w', logs: 'C:\\l', tools: ['mcp__a__x', 'mcp__b__y'], models: ['haiku', 'sonnet'] })
    expect(guardPolicy('C:\\w', 'C:\\l')).toMatchObject({ tools: [], models: [] })
  })

  test('subagent models: the bot model and every cheaper one; anything unknown counts as sonnet', () => {
    expect(subagentModels('haiku')).toEqual(['haiku'])
    expect(subagentModels('sonnet')).toEqual(['haiku', 'sonnet'])
    expect(subagentModels('opus')).toEqual(['haiku', 'sonnet', 'opus'])
    expect(subagentModels('fable')).toEqual(['haiku', 'sonnet', 'opus', 'fable'])
    expect(subagentModels('gpt')).toEqual(['haiku', 'sonnet'])
    expect(subagentModels(undefined)).toEqual(['haiku', 'sonnet'])
  })

  test('hook paths a shell would expand are refused (a mangled guard path fails open)', () => {
    for (const bad of ['C:\\a$b', 'C:\\a`b', 'C:\\a"b', 'C:\\a%TEMP%b', 'C:\\a!b']) {
      expect(() => hookCommands(bad, 'C:\\x\\guard.json')).toThrow('shell')
      expect(() => hookCommands('C:\\x', `${bad}\\guard.json`)).toThrow('shell')
    }
  })

  test('hook commands: quoted, forward slashes, the guard names its policy (golden)', () => {
    expect(hookCommands('C:\\Discord Project\\settings-app\\hooks', 'C:\\Discord Project\\.local\\workspaces\\coordinator\\guard.json')).toEqual({
      notify: 'bun "C:/Discord Project/settings-app/hooks/notify.ts" online',
      guard: 'bun "C:/Discord Project/settings-app/hooks/guard.ts" --policy "C:/Discord Project/.local/workspaces/coordinator/guard.json"',
      audit: 'bun "C:/Discord Project/settings-app/hooks/audit.ts"',
    })
  })
})

describe('the bot settings the app writes', () => {
  test('lockdown writes the policy first, then hooks that name it; disableAllHooks stays false', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    ensureLockdown()
    syncHooks()
    const p = policyOnDisk()
    // No model in the config: the default (sonnet) and cheaper.
    expect(p).toEqual(guardPolicy(join(ROOT, 'bot'), LOG_DIR, [], ['haiku', 'sonnet']))
    expect(guardPolicyFile()).toBe(join(LOCAL, 'workspaces', 'current', 'guard.json'))
    const s = readBotSettings()
    expect(s.disableAllHooks).toBe(false)
    const guard = s.hooks.PreToolUse.find((e: any) => e.matcher === HOOKS.guard.matcher)
    expect(guard.hooks).toEqual([{ type: 'command', command: hookCommand('guard') }])
    expect(hookCommand('guard')).toContain(`--policy "${guardPolicyFile().replace(/\\/g, '/')}"`)
    expect(lockdownState()).toMatchObject({ guardHook: true, hooksOn: true, readsConfined: true, tokenDenied: true })
  })

  test('a user-level disableAllHooks: true in the project file is put back to false', () => {
    seed({ config: { owners: ['100000000000000001'] } })
    writeJson(BOT_SETTINGS, { disableAllHooks: true })
    expect(lockdownState().hooksOn).toBe(false)
    ensureLockdown()
    expect(readBotSettings().disableAllHooks).toBe(false)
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
    expect(pre.filter((e: any) => (e.hooks ?? []).some((x: any) => String(x.command).includes('guard.ts')))).toEqual([{ matcher: '*', hooks: [{ type: 'command', command: hookCommand('guard') }] }])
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

describe('hand-edited trigger values (SETTINGS-2)', () => {
  test('wrong types give no patterns instead of an exception', () => {
    expect(triggerPatterns({ keywords: 'Claude' as any, custom: null as any, slash: 'yes' as any })).toEqual([])
    expect(triggerPatterns(undefined)).toEqual([])
    expect(triggerPatterns({ keywords: ['Claude', 1 as any], custom: [3 as any, '^deploy\\b'], bang: true })).toEqual(['^\\s*!\\S', 'Claude', '^deploy\\b'])
  })

  test('the app still starts its trigger sync with such a file', () => {
    seed({ config: { owners: ['100000000000000001'], triggers: { keywords: 'Claude', custom: 'x' } }, access: { dmPolicy: 'pairing', allowFrom: [], groups: {}, mentionPatterns: ['old'] } })
    expect(() => applyTriggers()).not.toThrow()
    expect(readAccess().mentionPatterns).toBeUndefined()
    // The owner's file is left as it is; only the plugin's list is rebuilt.
    expect(readFileSync(CONFIG, 'utf8')).toContain('"keywords": "Claude"')
  })
})
