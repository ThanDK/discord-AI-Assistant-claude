// What the bot may do without asking (lib/store.ts): the ready-made sets the permissions page offers, the
// owner's own rules beside them, and how both become the allow / ask / deny lists in the bot's settings.json.
// The page and the route are tested on a running app (tests/flow, web-contract.test.ts); these are the
// rules themselves.
import { ROOT, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ALWAYS_DENY, DISCORD_TOOLS, PRESETS, PRESET_DEFAULTS, customRules, permissionsFor, presetState, savePermissions, snowflake, snowflakes, validateRules,
  repoInstructions,
} from '../../settings-app/lib/store'
import { writeJson } from '../../settings-app/lib/infra/json-file'

const NONE = { allow: [], ask: [], deny: [] }
const status = (fn: () => unknown) => { try { fn() } catch (e) { return (e as { status?: number }).status } return 200 }
const MODES = ['allow', 'ask', 'deny']
// Every way the sets can be chosen: three choices for each of them.
const everyChoice = (): Record<string, string>[] => Object.keys(PRESETS).reduce<Record<string, string>[]>((all, k) => all.flatMap(c => MODES.map(m => ({ ...c, [k]: m }))), [{}])

describe('the ready-made sets', () => {
  test('untouched: the bot may read git and write its own notes; GitHub and the web ask first', () => {
    const p = permissionsFor({}, NONE)
    expect(PRESET_DEFAULTS).toEqual({ git: 'allow', gh: 'ask', web: 'ask', edit: 'allow' })
    expect(p.allow).toEqual([...DISCORD_TOOLS, ...PRESETS.git.rules, ...PRESETS.edit.rules])
    expect(p.ask).toEqual([...PRESETS.gh.rules, ...PRESETS.web.rules])
    expect(p.deny).toEqual(ALWAYS_DENY)
  })

  test('whatever is chosen, the secrets stay refused and replying on Discord stays allowed', () => {
    for (const choice of everyChoice()) {
      const p = permissionsFor(choice, NONE)
      for (const rule of ALWAYS_DENY) expect(p.deny).toContain(rule)
      for (const tool of DISCORD_TOOLS) expect(p.allow).toContain(tool)
      // No rule in two lists at once.
      expect(new Set([...p.allow, ...p.ask, ...p.deny]).size).toBe(p.allow.length + p.ask.length + p.deny.length)
    }
  })

  test('what was saved is what the page reads back, for every way to choose', () => {
    const choices = everyChoice()
    expect(choices.length).toBe(MODES.length ** Object.keys(PRESETS).length)
    for (const choice of choices) expect(presetState(permissionsFor(choice, NONE))).toEqual(choice)
  })

  test('a set with only some of its rules allowed reads as "ask", never as allowed', () => {
    const p = permissionsFor({ git: 'allow' }, NONE)
    p.allow = p.allow.filter(r => r !== PRESETS.git.rules[0])
    expect(presetState(p).git).toBe('ask')
    expect(presetState({}).web).toBe('ask')
  })

  test('a choice that is not allow, ask or deny is refused', () => {
    expect(status(() => permissionsFor({ git: 'always' }, NONE))).toBe(400)
    expect(status(() => permissionsFor({ git: '' }, NONE))).toBe(400)
  })
})

describe('the rules an owner adds', () => {
  const OWN = { allow: ['Bash(npm test:*)'], ask: ['Bash(npm publish:*)'], deny: ['Read(./secrets/**)'] }

  test('sit beside the sets, and read back as exactly what was written', () => {
    const p = permissionsFor({ web: 'deny' }, OWN)
    expect(p.allow).toContain('Bash(npm test:*)')
    expect(p.ask).toContain('Bash(npm publish:*)')
    expect(p.deny).toContain('Read(./secrets/**)')
    expect(customRules(p)).toEqual(OWN)
    // A rule of a set, a Discord tool or a refused secret is never shown as the owner's own.
    expect(customRules(permissionsFor({}, NONE))).toEqual(NONE)
    expect(customRules({})).toEqual(NONE)
  })

  test('are trimmed, and a repeat or an empty line is dropped', () => {
    expect(validateRules([' Bash(npm test:*) ', 'Bash(npm test:*)', '', '   ', 'WebSearchX'], 'allow')).toEqual(['Bash(npm test:*)', 'WebSearchX'])
    expect(validateRules([], 'allow')).toEqual([])
  })

  test('refused: not a list, not the shape of a rule, more than one line, or a rule a set already manages', () => {
    expect(status(() => validateRules('Bash(ls)', 'allow'))).toBe(400)
    expect(status(() => validateRules(undefined, 'allow'))).toBe(400)
    for (const bad of ['rm -rf /', 'Bash(', 'Bash()', '(x)', '1Tool', 'Bash(a)\nBash(b)', `Bash(${'x'.repeat(301)})`]) {
      expect(`${bad.slice(0, 20)} ${status(() => validateRules([bad], 'allow'))}`).toBe(`${bad.slice(0, 20)} 400`)
    }
    for (const managed of [PRESETS.web.rules[0], DISCORD_TOOLS[0], ALWAYS_DENY[0]]) expect(status(() => validateRules([managed], 'deny'))).toBe(400)
    expect(validateRules([`Bash(${'x'.repeat(300)})`], 'allow').length).toBe(1)
  })
})

describe('saving into the settings.json of the bot', () => {
  const FILE = join(ROOT, 'bot', '.claude', 'settings.json')
  beforeEach(() => seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } }))

  test('replaces the three lists and keeps everything else in the file', () => {
    writeJson(FILE, { hooks: { PreToolUse: [{ matcher: '*' }] }, env: { A_SETTING: '1' }, permissions: { defaultMode: 'dontAsk', allow: ['Old(rule)'] } })
    savePermissions({ gh: 'deny' }, { allow: ['Bash(npm test:*)'], ask: [], deny: [] })
    const saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.hooks).toEqual({ PreToolUse: [{ matcher: '*' }] })
    expect(saved.permissions.defaultMode).toBe('dontAsk')
    // The owner's own entry stays; the advisor switch is the app's (bot.advisor is off by default).
    expect(saved.env).toEqual({ A_SETTING: '1', CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' })
    expect(saved.permissions.allow).not.toContain('Old(rule)')
    expect(presetState(saved.permissions)).toEqual({ ...PRESET_DEFAULTS, gh: 'deny' })
    expect(customRules(saved.permissions).allow).toEqual(['Bash(npm test:*)'])
  })

  // Measured on 2026-11-11: the bot runs as the PC's own Windows user and took that user's advisor
  // (Fable) and output style (Explanatory) from ~/.claude/settings.json. This file is where the bot's
  // own values are set, because a project file outranks the user's.
  test('the bot takes neither the PC user\'s advisor nor their output style; a style set here on purpose stays', () => {
    writeJson(FILE, { permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    let saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.outputStyle).toBe('default')
    expect(saved.env).toEqual({ CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' })
    expect(saved.advisorModel).toBeUndefined()
    writeJson(FILE, { outputStyle: 'Concise', advisorModel: 'fable', permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.outputStyle).toBe('Concise')
    // An advisor typed into the file by hand is not the setting: the setting says off.
    expect(saved.advisorModel).toBeUndefined()
    expect(saved.env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL).toBe('1')
  })

  // A game repository made with Claude Code carries its own CLAUDE.md. Claude Code loads one as
  // instructions when the bot reads a file beside it, so the bot is told to skip those under repos/.
  test('instruction files under repos/ are never loaded by the bot, and the exclusions the owner added stay', () => {
    writeJson(FILE, { claudeMdExcludes: ['**/old/CLAUDE.md', 5], permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    const first = JSON.parse(readFileSync(FILE, 'utf8')).claudeMdExcludes
    expect(first).toEqual(['**/old/CLAUDE.md', '**/bot/repos/**/CLAUDE.md', '**/bot/repos/**/CLAUDE.local.md', '**/bot/repos/**/AGENTS.md', '**/bot/repos/**/.claude/**'])
    savePermissions({}, { allow: [], ask: [], deny: [] })
    expect(JSON.parse(readFileSync(FILE, 'utf8')).claudeMdExcludes).toEqual(first)
  })

  // A checkout can itself sit under a folder named repos (Visual Studio's default: source\repos). The
  // patterns are tied to the bot folder, or the bot's own CLAUDE.md and .claude would be skipped too.
  test('the exclusions catch what is under repos/ of the bot folder, and never the instructions of the bot itself', () => {
    const home = 'C:/Users/x/source/repos/project/bot'
    const hit = (path: string) => repoInstructions(home).some(p => new Bun.Glob(p).match(path))
    for (const path of [`${home}/repos/game/CLAUDE.md`, `${home}/repos/game/docs/CLAUDE.local.md`, `${home}/repos/game/src/AGENTS.md`, `${home}/repos/game/.claude/rules/style.md`, `${home}/repos/memory/notes/CLAUDE.md`]) expect(`${path}: ${hit(path)}`).toBe(`${path}: true`)
    for (const path of [`${home}/CLAUDE.md`, `${home}/.claude/settings.json`, `${home}/.claude/progress-record.md`, 'C:/Users/x/source/repos/project/CLAUDE.md', `${home}/repos/game/README.md`]) expect(`${path}: ${hit(path)}`).toBe(`${path}: false`)
  })

  test('the advisor the setting names is written, and the switch that would silence it is taken out', () => {
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], bot: { advisor: 'opus' } } })
    writeJson(FILE, { env: { CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1', A_SETTING: '1' }, permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    let saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.advisorModel).toBe('opus')
    expect(saved.env).toEqual({ A_SETTING: '1' })
    // Fable is offered as the advisor since 2026-11-15 (ADR-018 D2): until then it was never written.
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], bot: { advisor: 'fable' } } })
    writeJson(FILE, { permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.advisorModel).toBe('fable')
    expect(saved.env).toBeUndefined()
    // ADR-022 S3: only the shape of a name is asked here, never Claude Code's list, so an advisor stored while the
    // list is missing or names it no more stays (the owner's decision 2 of 2026-11-16): whether Claude Code's
    // /advisor takes it is asked when someone saves it.
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], bot: { advisor: 'haiku' } } })
    writeJson(FILE, { permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.advisorModel).toBe('haiku')
    expect(saved.env).toBeUndefined()
    // Off is off: the switch that silences every advisor is set.
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], bot: { advisor: 'off' } } })
    writeJson(FILE, { permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.advisorModel).toBeUndefined()
    expect(saved.env).toEqual({ CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' })
    // A value of another shape (a hand edit) is off too.
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], bot: { advisor: 'opus 5!' } } })
    writeJson(FILE, { permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.advisorModel).toBeUndefined()
    expect(saved.env).toEqual({ CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' })
    // So is "Off" typed by hand: it once switched the advisor on, at a cost to the shared quota (S3 review).
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], bot: { advisor: 'Off' } } })
    writeJson(FILE, { permissions: {} })
    savePermissions({}, { allow: [], ask: [], deny: [] })
    saved = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(saved.advisorModel).toBeUndefined()
    expect(saved.env).toEqual({ CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' })
  })
})

describe('Discord ids', () => {
  test('17 to 20 digits as text, and nothing else', () => {
    expect(snowflake('100000000000000001')).toBe('100000000000000001')
    expect(snowflake('12345678901234567890')).toBe('12345678901234567890')
    for (const bad of ['1234567890123456', '123456789012345678901', '10000000000000000a', ' 100000000000000001', '', 12345, null, undefined, ['100000000000000001']]) {
      expect(status(() => snowflake(bad))).toBe(400)
    }
  })

  test('a list of them: repeats are dropped, one bad id refuses the whole list', () => {
    expect(snowflakes(['100000000000000001', '100000000000000002', '100000000000000001'])).toEqual(['100000000000000001', '100000000000000002'])
    expect(snowflakes([])).toEqual([])
    expect(status(() => snowflakes(['100000000000000001', 'x']))).toBe(400)
    expect(status(() => snowflakes('100000000000000001'))).toBe(400)
    expect(status(() => snowflakes(null))).toBe(400)
  })
})
