// The one list of models (settings-app/lib/contract/models.ts, ADR-018 D1) and the two copies that cannot import
// it: the check discord-bot.ps1 makes before it starts the bot, and the guard's own pattern (parked, so it is read
// here and never changed). A model added to the list and not to them would stop the bot at its start, or make the
// guard refuse the policy the app writes.
// First: the app's code reads its folders when it is first loaded, and they must be a test's own (lib/store.ts).
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ADVISOR_MODELS, EXPENSIVE, MODELS, MODEL_COST, NEWEST, PRICES, costWords, isAdvisor, isModel, notDearer } from '../../settings-app/lib/contract/models'
import { ADVISORS, Bot } from '../../settings-app/lib/settings/schema/bot'
import { PROGRESS_MODELS } from '../../settings-app/lib/settings/schema/director'
import { workerModel } from '../../settings-app/lib/progress-files'
import { cappedOf } from '../../settings-app/lib/progress-app'
import { advisorOf } from '../../settings-app/lib/store'

const ROOT = resolve(import.meta.dir, '..', '..')

describe('the one list of models', () => {
  test('the start script allows exactly the models of the list', () => {
    const ps1 = readFileSync(join(ROOT, 'discord-bot.ps1'), 'utf8')
    const line = /\$Config\.model\)" -cnotin ([^)]+?)\) \{ throw/.exec(ps1)
    expect(line).not.toBeNull()
    const names = [...line![1].matchAll(/'([a-z]+)'/g)].map(m => m[1]).sort()
    expect(names).toEqual([...MODELS].sort())
  })

  test('the guard takes exactly the models of the list, and the list fits its limit', () => {
    const guard = readFileSync(join(ROOT, 'settings-app', 'hooks', 'guard.ts'), 'utf8')
    const pattern = /const SUBAGENT_MODELS = \/\^\(([a-z|]+)\)\$\//.exec(guard)
    expect(pattern).not.toBeNull()
    expect(pattern![1].split('|').sort()).toEqual([...MODELS].sort())
    // The guard refuses a policy whose list of models is longer than four.
    expect(guard).toContain('p.models.length > 4')
    expect(MODELS.length).toBeLessThanOrEqual(4)
  })

  test('the settings offer every model, cheapest first, and the round can pick each of them too', () => {
    expect(Bot.shape.model.unwrap().options).toEqual([...MODELS])
    expect(PROGRESS_MODELS).toEqual(['inherit', ...MODELS])
    expect([...MODELS].map(m => MODEL_COST[m])).toEqual([...MODELS].map(m => MODEL_COST[m]).sort((a, b) => a - b))
  })

  test('the advisor takes what Claude Code\'s /advisor takes: Fable, Opus and Sonnet, never Haiku', () => {
    expect(ADVISORS).toEqual(['off', 'sonnet', 'opus', 'fable'])
    expect(ADVISOR_MODELS).not.toContain('haiku' as never)
    expect(isAdvisor('fable')).toBe(true)
    expect(isAdvisor('haiku')).toBe(false)
    expect(advisorOf({ bot: { advisor: 'fable' } })).toBe('fable')
    expect(advisorOf({ bot: { advisor: 'haiku' } })).toBe(null)
    expect(advisorOf({ bot: { advisor: 'opus[1m]' } })).toBe(null)
  })

  test('a subagent may use the bot\'s model and every cheaper one', () => {
    expect(notDearer('fable')).toEqual(['haiku', 'sonnet', 'opus', 'fable'])
    expect(notDearer('sonnet')).toEqual(['haiku', 'sonnet'])
    expect(notDearer('haiku')).toEqual(['haiku'])
    // Anything that is not a model of the list counts as Sonnet, the default.
    expect(notDearer('best')).toEqual(['haiku', 'sonnet'])
    expect(notDearer(undefined)).toEqual(['haiku', 'sonnet'])
    expect(isModel('opus')).toBe(true)
    expect(isModel('claude-opus-5-5')).toBe(false)
  })

  test('the pages say each cost from the list', () => {
    expect(costWords('sonnet')).toBe('1×')
    expect(costWords('opus')).toBe('ประมาณ 2× ของ Sonnet')
    expect(costWords('haiku')).toBe('ประมาณ 1/20 ของ Sonnet')
    expect(EXPENSIVE).toEqual(['opus', 'fable'])
    // docs/ADR-019 H1: what a model costs next to Sonnet comes from the one price table, for the model its
    // alias means now. Fable stood at a hand-written 5x, the price of 5.1, after 5.2 came out cheaper.
    expect(MODELS.every(m => Object.hasOwn(PRICES, NEWEST[m]))).toBe(true)
    expect(MODELS.map(m => MODEL_COST[m])).toEqual(MODELS.map(m => PRICES[NEWEST[m]].input / PRICES[NEWEST.sonnet].input))
    expect(costWords('fable')).toBe(`ประมาณ ${PRICES[NEWEST.fable].input / PRICES[NEWEST.sonnet].input}× ของ Sonnet`)
  })
})

// ADR-018 case 5: the round's model dearer than the bot's ran as the bot's, and only the setting's help said so.
describe('the round\'s model next to the bot\'s', () => {
  test('a bot on Fable runs a round on Fable: until 2026-11-15 that came out as "the bot does it itself"', () => {
    expect(workerModel('fable', 'fable')).toBe('fable')
    expect(cappedOf('fable', 'fable')).toBe(null)
  })
  test('a round dearer than the bot runs on the bot\'s model, and the page is told', () => {
    expect(workerModel('fable', 'sonnet')).toBe('sonnet')
    expect(cappedOf('fable', 'sonnet')).toEqual({ asked: 'fable', runs: 'sonnet' })
    expect(cappedOf('opus', 'sonnet')).toEqual({ asked: 'opus', runs: 'sonnet' })
  })
  test('a round no dearer than the bot, or one the bot does itself, is not said', () => {
    expect(cappedOf('haiku', 'opus')).toBe(null)
    expect(cappedOf('opus', 'opus')).toBe(null)
    expect(cappedOf('inherit', 'haiku')).toBe(null)
  })
})
