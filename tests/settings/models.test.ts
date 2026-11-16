// ADR-021: the bot's choices of model and effort are what Claude Code lists (tests/claude-models-fixture.ts is its
// answer of 2026-11-16), never a list written here. What is still written by hand is held here to its source:
// the guard's names for a subagent's model (parked, so read and never changed), the rule for a model's name that
// the app and discord-bot.ps1 both keep, and the price table.
// First: the app's code reads its folders when it is first loaded, and they must be a test's own (lib/infra/paths.ts).
import './setup'
import { afterEach, describe, expect, test } from 'bun:test'
import { readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CLAUDE_MODELS } from '../claude-models-fixture'
import { LOCAL, seedModels } from './setup'
import { ADVISOR_MODELS, GUARD_MODELS, PRICES, costRatio, costWords, isAdvisor, isGuardModel } from '../../settings-app/lib/contract/models'
import { EFFORT_NAME, MODEL_NAME, forgetModels, knownModels, modelsFrom, rememberModels, type ClaudeModel } from '../../settings-app/lib/claude-models'
import { liveIssues, liveOptions } from '../../settings-app/lib/settings/live-options'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { ADVISORS } from '../../settings-app/lib/settings/schema/bot'
import { PROGRESS_MODELS } from '../../settings-app/lib/settings/schema/director'
import { subagentModels as rule } from '../../settings-app/lib/project'
import { workerModel } from '../../settings-app/lib/progress-files'
import { cappedOf } from '../../settings-app/lib/progress-app'
import { advisorOf } from '../../settings-app/lib/store'

const ROOT = resolve(import.meta.dir, '..', '..')
// The rule with the list the app has now, as lib/store.ts and lib/progress-files.ts call it.
const subagentModels = (model: unknown) => rule(model, knownModels())
const PS1 = readFileSync(join(ROOT, 'discord-bot.ps1'), 'utf8')
const GUARD = readFileSync(join(ROOT, 'settings-app', 'hooks', 'guard.ts'), 'utf8')
const fixture = (): ClaudeModel[] => structuredClone(CLAUDE_MODELS)
// Each test starts from the list of 2026-11-16, as the app would have it.
afterEach(() => { forgetModels(); seedModels() })
const useList = (models: ClaudeModel[]) => { forgetModels(); rm(); rememberModels(models, 2) }
const rm = () => rmSync(join(LOCAL, 'claude-info.json'), { force: true })

describe('what is still written by hand, held to its source', () => {
  test('the guard takes exactly the names the app may write for a subagent, and no more than four', () => {
    const pattern = /const SUBAGENT_MODELS = \/\^\(([a-z|]+)\)\$\//.exec(GUARD)
    expect(pattern).not.toBeNull()
    expect(pattern![1].split('|').sort()).toEqual([...GUARD_MODELS].sort())
    expect(GUARD).toContain('p.models.length > 4')
    expect(GUARD_MODELS.length).toBeLessThanOrEqual(4)
    expect(PROGRESS_MODELS).toEqual(['inherit', ...GUARD_MODELS])
  })

  test('the start script checks the shape of a name with the app\'s own rule, and no list of models', () => {
    const model = /\$ModelNameRule = '([^']+)'/.exec(PS1)
    const effort = /\$EffortNameRule = '([^']+)'/.exec(PS1)
    expect(model?.[1]).toBe(MODEL_NAME.source.replace('[A-Za-z0-9._[\\]-]', '[A-Za-z0-9._\\[\\]-]').replace(/\$$/, '\\z'))
    expect(effort?.[1]).toBe(EFFORT_NAME.source.replace(/\$$/, '\\z'))
    expect(PS1).toContain('"$($Config.model)" -cnotmatch $ModelNameRule')
    expect(PS1).toContain('"$($Config.effort)" -cnotmatch $EffortNameRule')
    expect(PS1).not.toMatch(/-cnotin 'opus'/)
    expect(PS1).not.toMatch(/-cnotin 'low', 'medium'/)
  })

  test('a name the rule takes, and one it does not', () => {
    for (const ok of ['opus', 'default', 'claude-fable-5-2', 'opus[1m]', 'claude-haiku-4-5-20251001']) expect(`${ok} ${MODEL_NAME.test(ok)}`).toBe(`${ok} true`)
    for (const bad of ['', ' opus', 'opus --dangerously-skip-permissions', 'opus"', 'a'.repeat(81), '-opus', 'op us']) expect(`${bad} ${MODEL_NAME.test(bad)}`).toBe(`${bad} false`)
    for (const ok of ['low', 'xhigh', 'max']) expect(EFFORT_NAME.test(ok)).toBe(true)
    for (const bad of ['', 'x', 'High', 'max ', 'a'.repeat(13)]) expect(EFFORT_NAME.test(bad)).toBe(false)
  })

  test('the price table knows every model Claude Code listed on 2026-11-16', () => {
    for (const m of CLAUDE_MODELS) expect(`${m.resolved} ${Object.hasOwn(PRICES, m.resolved)}`).toBe(`${m.resolved} true`)
    expect(costRatio('claude-opus-5-5', 'claude-sonnet-5-5')).toBe(2)
    expect(costRatio('claude-haiku-5-5', 'claude-sonnet-5-5')).toBe(0.05)
    expect(costRatio('claude-made-up-9', 'claude-sonnet-5-5')).toBeUndefined()
    expect(costWords(2)).toBe('ประมาณ 2× ของ Sonnet')
    expect(costWords(0.05)).toBe('ประมาณ 1/20 ของ Sonnet')
    expect(costWords(1)).toBe('กินโควตาเท่า Sonnet')
    expect(costWords(undefined)).toBe('ยังไม่รู้ราคา')
  })

  test('the advisor takes what Claude Code\'s /advisor takes: Fable, Opus and Sonnet, never Haiku', () => {
    expect(ADVISORS).toEqual(['off', 'sonnet', 'opus', 'fable'])
    expect(ADVISOR_MODELS).not.toContain('haiku' as never)
    expect(isAdvisor('fable')).toBe(true)
    expect(isAdvisor('haiku')).toBe(false)
    expect(advisorOf({ bot: { advisor: 'fable' } })).toBe('fable')
    expect(advisorOf({ bot: { advisor: 'opus[1m]' } })).toBe(null)
  })
})

describe('what is kept of Claude Code\'s list', () => {
  test('each field by its rule, an address dropped, at most 50, no name twice', () => {
    const kept = modelsFrom([
      { value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: 'ask k***h@x.com or kenneth@x.com', effort: true, levels: ['low', 'High', 'max', 'max'] },
      { value: 'opus', name: 'twice' },
      { value: 'bad name' },
      { value: 'haiku', resolved: 'not a name!', name: 42, effort: true, levels: [] },
    ])
    expect(kept).toEqual([
      { value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: '', effort: true, levels: ['low', 'max'] },
      { value: 'haiku', resolved: '', name: 'haiku', about: '', effort: false, levels: [] },
    ])
    expect(modelsFrom(Array.from({ length: 60 }, (_, i) => ({ value: `m${i}` }))).length).toBe(50)
    expect(modelsFrom('not a list')).toEqual([])
  })

  test('an empty list never replaces a good one, and the list is read from its file after a restart', () => {
    expect(knownModels()?.length).toBe(CLAUDE_MODELS.length)
    rememberModels([], 3)
    expect(knownModels()?.length).toBe(CLAUDE_MODELS.length)
    forgetModels()
    expect(knownModels()?.map(m => m.value)).toEqual(CLAUDE_MODELS.map(m => m.value))
    forgetModels(); rm()
    expect(knownModels()).toBeNull()
  })
})

describe('the bot page\'s choices', () => {
  test('the models in Claude Code\'s order, with its names and lines, and what each costs', () => {
    const live = liveOptions('bot.model')!
    expect(live.enum).toEqual(CLAUDE_MODELS.map(m => m.value))
    expect(live.options.opus).toEqual({ label: 'Opus 5.5', help: 'For complex work and everyday tasks · ประมาณ 2× ของ Sonnet', cost: 2, risk: 'high', confirm: expect.any(String) })
    expect(live.options.sonnet).toEqual({ label: 'Sonnet 5.5', help: 'Most efficient for simpler tasks · กินโควตาเท่า Sonnet', cost: 1 })
    expect(live.options.haiku.cost).toBe(0.05)
    // The name means what Claude Code says today: "fable" is 5.1 on 2.1.302, so it costs 5.1's price.
    expect(live.options.fable).toMatchObject({ label: 'Fable 5.1', cost: 5, risk: 'high' })
    expect(live.options['claude-fable-5-2']).toMatchObject({ label: 'Fable 5.2', cost: 4, risk: 'high' })
    expect(live.options.default).toMatchObject({ label: 'Default (recommended)', cost: 2 })
  })

  test('a model the price table does not know asks first and says so', () => {
    useList([...fixture(), { value: 'claude-made-up-9', resolved: 'claude-made-up-9', name: 'Made Up 9', about: 'New', effort: true, levels: ['low'] }])
    const o = liveOptions('bot.model')!.options['claude-made-up-9']
    expect(o).toMatchObject({ label: 'Made Up 9', help: 'New · ยังไม่รู้ราคา', risk: 'high' })
    expect(o.cost).toBeUndefined()
  })

  test('the effort levels in Claude Code\'s order, in Thai, the two highest asking first, and each model\'s own', () => {
    const live = liveOptions('bot.effort')!
    expect(live.enum).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    expect(Object.values(live.options).map(o => o.label)).toEqual(['ต่ำ', 'กลาง', 'สูง', 'สูงมาก', 'สูงสุด'])
    expect(Object.values(live.options).map(o => o.rank)).toEqual([1, 2, 3, 4, 5])
    expect(Object.entries(live.options).filter(([, o]) => o.risk === 'high').map(([k]) => k)).toEqual(['xhigh', 'max'])
    expect(live.optionsBy?.path).toBe('bot.model')
    expect(live.optionsBy?.values['claude-opus-4-6']).toEqual(['low', 'medium', 'high', 'max'])
    expect(live.optionsBy?.values['claude-haiku-4-5-20251001']).toEqual([])
  })

  test('a level Claude Code adds later shows under its own name and asks first', () => {
    useList([{ value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: '', effort: true, levels: ['turbo', 'low', 'medium', 'high'] }])
    const o = liveOptions('bot.effort')!.options
    // First in the list, so only being unknown makes it ask first.
    expect(o.turbo).toMatchObject({ label: 'turbo', rank: 1, risk: 'high' })
    expect(o.low.risk).toBeUndefined()
  })

  test('no list yet: no choices, and a save of the model is refused with what to do', () => {
    forgetModels(); rm()
    expect(liveOptions('bot.model')).toEqual({ enum: [], options: {} })
    expect(liveIssues(new Set(['bot.model']), { bot: { model: 'opus', effort: 'medium' } })[0].message).toContain('ตรวจใหม่')
  })

  test('the round\'s few choices state the cost of what each name means today, as the bot page does', () => {
    const live = liveOptions('director.progress.model', { fable: { label: 'Fable', help: 'ละเอียดที่สุด' }, sonnet: { label: 'Sonnet', help: 'สมดุล' } })!
    expect(live.options.fable).toEqual({ label: 'Fable 5.1', help: 'ละเอียดที่สุด · ประมาณ 5× ของ Sonnet', cost: 5 })
    expect(live.options.sonnet.cost).toBe(1)
  })
})

describe('a save, by Claude Code\'s list', () => {
  const changed = (...p: string[]) => new Set(p)
  test('a model Claude Code lists is saved; one it does not is refused', () => {
    expect(liveIssues(changed('bot.model'), { bot: { model: 'claude-fable-5-2', effort: 'medium' } })).toEqual([])
    expect(liveIssues(changed('bot.model'), { bot: { model: 'claude-made-up-9', effort: 'medium' } })).toEqual([{ path: 'bot.model', message: 'Claude Code ไม่มี "claude-made-up-9" ในรายการ: เลือกจากรายการ' }])
  })
  test('an effort the model does not take is refused, with the model or the effort saved', () => {
    expect(liveIssues(changed('bot.model'), { bot: { model: 'claude-opus-4-6', effort: 'xhigh' } })).toEqual([{ path: 'bot.effort', message: 'Opus 4.6 ไม่มีระดับความคิด "สูงมาก": เลือกระดับใหม่' }])
    expect(liveIssues(changed('bot.effort'), { bot: { model: 'claude-opus-4-6', effort: 'xhigh' } }).map(i => i.path)).toEqual(['bot.effort'])
    expect(liveIssues(changed('bot.effort'), { bot: { model: 'claude-opus-4-6', effort: 'max' } })).toEqual([])
  })
  test('a model with no effort levels takes any stored effort: the start script leaves it out', () => {
    expect(liveIssues(changed('bot.model'), { bot: { model: 'claude-haiku-4-5-20251001', effort: 'xhigh' } })).toEqual([])
  })
  test('nothing stored is refused when it is not what is saved', () => {
    expect(liveIssues(changed('bot.permissionMode'), { bot: { model: 'claude-made-up-9', effort: 'turbo' } })).toEqual([])
  })
})

describe('the schema the page reads', () => {
  test('the bot\'s model and effort carry Claude Code\'s choices, and a new list is a new schema', () => {
    const before = schemaInfo() as any
    const model = before.jsonSchema.properties.bot.properties.model
    expect(model.enum).toEqual(CLAUDE_MODELS.map(m => m.value))
    expect(model['x-options'].opus.label).toBe('Opus 5.5')
    expect(before.jsonSchema.properties.bot.properties.effort['x-optionsBy'].values['claude-haiku-4-5-20251001']).toEqual([])
    useList(fixture().slice(1))
    const after = schemaInfo() as any
    expect(after.hash).not.toBe(before.hash)
    expect(after.jsonSchema.properties.bot.properties.model.enum).not.toContain('default')
  })
})

// The guard refuses a policy whose models are not its names, and then stops every tool of the bot.
describe('which models a subagent may use (the guard\'s policy)', () => {
  const guardPattern = new RegExp(`^(${/const SUBAGENT_MODELS = \/\^\(([a-z|]+)\)\$\//.exec(GUARD)![1]})$`)
  test('whatever the bot runs on, the policy holds only the guard\'s names, at most four', () => {
    for (const bot of [...CLAUDE_MODELS.map(m => m.value), 'claude-made-up-9', undefined, '', 'opus --x']) {
      const names = subagentModels(bot)
      expect(names.length).toBeLessThanOrEqual(4)
      for (const n of names) expect(`${bot} ${n} ${guardPattern.test(n)}`).toBe(`${bot} ${n} true`)
    }
  })
  test('the names whose model today costs no more than the bot\'s', () => {
    expect(subagentModels('opus')).toEqual(['haiku', 'sonnet', 'opus'])
    expect(subagentModels('sonnet')).toEqual(['haiku', 'sonnet'])
    // "fable" is 5.1 today, dearer than 5.2: a bot on 5.2 may not hand a round to "fable".
    expect(subagentModels('claude-fable-5-2')).toEqual(['haiku', 'sonnet', 'opus'])
    expect(subagentModels('fable')).toEqual(['haiku', 'sonnet', 'opus', 'fable'])
    expect(subagentModels('default')).toEqual(['haiku', 'sonnet', 'opus'])
  })
  test('a bot model of no known price allows the cheapest only; no list at all, none', () => {
    expect(subagentModels('claude-made-up-9')).toEqual(['haiku'])
    expect(subagentModels(undefined)).toEqual(['haiku'])
    forgetModels(); rm()
    expect(subagentModels('opus')).toEqual([])
  })
})

// ADR-018 case 5, by Claude Code's list: the round's model dearer than the bot's runs as the bot's, said by name.
describe('the round\'s model next to the bot\'s', () => {
  test('a bot on Fable 5.1 runs a round on "fable"', () => {
    expect(workerModel('fable', 'fable')).toBe('fable')
    expect(cappedOf('fable', 'fable')).toBe(null)
  })
  test('a round dearer than the bot runs on the bot\'s model through its name, and the page is told by name', () => {
    expect(workerModel('fable', 'sonnet')).toBe('sonnet')
    expect(cappedOf('fable', 'sonnet')).toEqual({ asked: 'Fable 5.1', runs: 'Sonnet 5.5' })
    // "default" is Opus 5.5 today, which "opus" names.
    expect(workerModel('fable', 'default')).toBe('opus')
  })
  test('a bot model no name means: the bot does the round itself, and says so', () => {
    expect(workerModel('fable', 'claude-fable-5-2')).toBe(null)
    expect(cappedOf('fable', 'claude-fable-5-2')).toEqual({ asked: 'Fable 5.1', runs: 'Fable 5.2 (บอตทำรอบเอง)' })
    expect(workerModel('opus', 'claude-fable-5-2')).toBe('opus')
  })
  test('a round no dearer than the bot, or one the bot does itself, is not said', () => {
    expect(cappedOf('haiku', 'opus')).toBe(null)
    expect(cappedOf('opus', 'opus')).toBe(null)
    expect(cappedOf('inherit', 'haiku')).toBe(null)
    expect(isGuardModel(workerModel('sonnet', 'opus'))).toBe(true)
  })
})
