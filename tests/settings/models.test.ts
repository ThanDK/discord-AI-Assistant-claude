// ADR-021, ADR-022 stage S3: every choice of a model, an effort or an advisor is what Claude Code answered
// (tests/claude-models-fixture.ts is its answer of 2026-11-16), never a list written here. What is still written by
// hand is held here to its source: the rule for a model's name that the app and discord-bot.ps1 both keep, and the
// price table. The shapes the guard takes are held to the real guard in tests/settings/guard-shapes.test.ts.
// First: the app's code reads its folders when it is first loaded, and they must be a test's own (lib/infra/paths.ts).
import './setup'
import { afterEach, describe, expect, test } from 'bun:test'
import { readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CLAUDE_MODELS, KEPT_ADVISORS } from '../claude-models-fixture'
import { CONFIG, LOCAL, seed, seedModels } from './setup'
import { PRICES, costRatio } from '../../settings-app/lib/sources/anthropic-prices/prices'
import { EFFORT_NAME, MODEL_NAME, modelsFrom, type AdvisorFacts, type ClaudeModel } from '../../settings-app/lib/sources/claude-code/models'
import { forgetModels, knownModels, rememberModels } from '../../settings-app/lib/sources/claude-code/info'
import { costWords, liveIssues, liveOptions } from '../../settings-app/lib/settings/live-options'
import { applyChanges, schemaInfo } from '../../settings-app/lib/settings/service'
import { LEAF, defaults } from '../../settings-app/lib/settings/leaves'
import type { Settings } from '../../settings-app/lib/settings/schema'
import { guardPolicy, roundLevel, subagentChoice, subagentEfforts } from '../../settings-app/lib/project'
import { cappedOf } from '../../settings-app/lib/progress-app'
import { advisorOf } from '../../settings-app/lib/store'
import { HttpError } from '../../settings-app/lib/infra/http-error'

const ROOT = resolve(import.meta.dir, '..', '..')
const PS1 = readFileSync(join(ROOT, 'discord-bot.ps1'), 'utf8')
const fixture = (): ClaudeModel[] => structuredClone(CLAUDE_MODELS)
// Each test starts from the answer of 2026-11-16, as the app would have it.
afterEach(() => { forgetModels(); seedModels() })
const rm = () => rmSync(join(LOCAL, 'claude-info.json'), { force: true })
const useList = (models: ClaudeModel[], advisors: AdvisorFacts = KEPT_ADVISORS) => { forgetModels(); rm(); rememberModels(models, 2, advisors) }
const noList = () => { forgetModels(); rm() }
const live = (path: string) => liveOptions(LEAF.get(path)!)!
// The rule with the list the app has now, as lib/store.ts, lib/progress-files.ts and the page call it.
const choice = (setting: string, bot: unknown) => subagentChoice(setting, bot, knownModels())
// Settings as a save would leave them: the defaults with these values.
function values(o: { model?: string; effort?: string; advisor?: string; round?: string; roundEffort?: string }): Settings {
  const v = defaults()
  if (o.model !== undefined) v.bot.model = o.model
  if (o.effort !== undefined) v.bot.effort = o.effort
  if (o.advisor !== undefined) v.bot.advisor = o.advisor
  if (o.round !== undefined) v.director.progress.model = o.round
  if (o.roundEffort !== undefined) v.director.progress.effort = o.roundEffort
  return v
}
const changed = (...p: string[]) => new Set(p)

describe('what is still written by hand, held to its source', () => {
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

  test('the price table knows every model Claude Code listed on 2026-11-16, and a cost names its unit in full', () => {
    for (const m of CLAUDE_MODELS) expect(`${m.resolved} ${Object.hasOwn(PRICES, m.resolved)}`).toBe(`${m.resolved} true`)
    expect(costRatio('claude-opus-5-5', 'claude-sonnet-5-5')).toBe(2)
    expect(costRatio('claude-haiku-5-5', 'claude-sonnet-5-5')).toBe(0.05)
    expect(costRatio('claude-made-up-9', 'claude-sonnet-5-5')).toBeUndefined()
    expect(costWords(2, 'Sonnet 5.5')).toBe('ประมาณ 2× ของ Sonnet 5.5')
    expect(costWords(0.05, 'Sonnet 5.5')).toBe('ประมาณ 1/20 ของ Sonnet 5.5')
    expect(costWords(1, 'Sonnet 5.5')).toBe('กินโควตาเท่า Sonnet 5.5')
    expect(costWords(undefined, 'Sonnet 5.5')).toBe('ยังไม่รู้ราคา')
    expect(costWords(2, undefined)).toBe('ยังไม่รู้ราคา')
  })

  test('the advisor in the bot\'s file is read by its shape only: nothing is switched off for want of a list', () => {
    expect(advisorOf({ bot: { advisor: 'fable' } })).toBe('fable')
    expect(advisorOf({ bot: { advisor: 'haiku' } })).toBe('haiku')
    expect(advisorOf({ bot: { advisor: 'claude-opus-5-5' } })).toBe('claude-opus-5-5')
    expect(advisorOf({ bot: { advisor: 'off' } })).toBe(null)
    // "Off" by hand is off too: it once switched the advisor on (S3 review).
    expect(advisorOf({ bot: { advisor: 'Off' } })).toBe(null)
    expect(advisorOf({ bot: { advisor: 'OFF' } })).toBe(null)
    expect(advisorOf({ bot: { advisor: 'opus 5!' } })).toBe(null)
    expect(advisorOf({ bot: { advisor: 42 } })).toBe(null)
    expect(advisorOf({})).toBe(null)
    noList()
    expect(advisorOf({ bot: { advisor: 'fable' } })).toBe('fable')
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
    noList()
    expect(knownModels()).toBeNull()
  })
})

describe('the bot page\'s choices', () => {
  test('the models in Claude Code\'s order, with its names and lines, and one line of what each costs next to Sonnet 5.5', () => {
    const o = live('bot.model')
    expect(o.enum).toEqual(CLAUDE_MODELS.map(m => m.value))
    expect(o.options.opus).toEqual({ label: 'Opus 5.5', help: 'For complex work and everyday tasks · ประมาณ 2× ของ Sonnet 5.5', cost: 2, means: 'claude-opus-5-5', risk: 'high', confirm: expect.any(String) })
    expect(o.options.sonnet).toEqual({ label: 'Sonnet 5.5', help: 'Most efficient for simpler tasks · กินโควตาเท่า Sonnet 5.5', cost: 1, means: 'claude-sonnet-5-5' })
    expect(o.options.haiku).toMatchObject({ cost: 0.05, help: 'Fastest for quick answers · ประมาณ 1/20 ของ Sonnet 5.5' })
    // The name means what Claude Code says today: "fable" is 5.1 on 2.1.302, so it costs 5.1's price.
    expect(o.options.fable).toMatchObject({ label: 'Fable 5.1', cost: 5, risk: 'high', means: 'claude-fable-5-1' })
    expect(o.options['claude-fable-5-2']).toMatchObject({ label: 'Fable 5.2', cost: 4, risk: 'high' })
    expect(o.options.default).toMatchObject({ label: 'Default (recommended)', cost: 2, means: 'claude-opus-5-5' })
  })

  test('the unit is what Claude Code calls "sonnet" today, by its name: no such alias, no cost said', () => {
    useList(fixture().map(m => (m.value === 'sonnet' ? { ...m, resolved: 'claude-sonnet-5', name: 'Sonnet 5' } : m)))
    expect(live('bot.model').options.opus.help).toBe('For complex work and everyday tasks · ประมาณ 2× ของ Sonnet 5')
    useList(fixture().filter(m => m.value !== 'sonnet'))
    expect(live('bot.model').options.opus).toMatchObject({ help: 'For complex work and everyday tasks · ยังไม่รู้ราคา', risk: 'high' })
  })

  test('a model the price table does not know asks first and says so', () => {
    useList([...fixture(), { value: 'claude-made-up-9', resolved: 'claude-made-up-9', name: 'Made Up 9', about: 'New', effort: true, levels: ['low'] }])
    const o = live('bot.model').options['claude-made-up-9']
    expect(o).toMatchObject({ label: 'Made Up 9', help: 'New · ยังไม่รู้ราคา', risk: 'high' })
    expect(o.cost).toBeUndefined()
  })

  test('the effort: "Claude Code chooses" first, then the levels in Claude Code\'s order, in Thai, the two highest asking first', () => {
    const o = live('bot.effort')
    expect(o.enum).toEqual(['', 'low', 'medium', 'high', 'xhigh', 'max'])
    expect(Object.values(o.options).map(x => x.label)).toEqual(['Claude Code เลือก', 'ต่ำ', 'กลาง', 'สูง', 'สูงมาก', 'สูงสุด'])
    expect(Object.values(o.options).map(x => x.rank)).toEqual([0, 1, 2, 3, 4, 5])
    expect(Object.entries(o.options).filter(([, x]) => x.risk === 'high').map(([k]) => k)).toEqual(['xhigh', 'max'])
    expect(o.optionsBy?.path).toBe('bot.model')
    expect(o.optionsBy?.values['claude-opus-4-6']).toEqual(['', 'low', 'medium', 'high', 'max'])
    // A model with no levels has no choice at all: the page says so, and the bot starts without --effort.
    expect(o.optionsBy?.values['claude-haiku-4-5-20251001']).toEqual([])
  })

  test('a level Claude Code adds later shows under its own name and asks first', () => {
    useList([{ value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: '', effort: true, levels: ['turbo', 'low', 'medium', 'high'] }])
    const o = live('bot.effort').options
    // First in the list, so only being unknown makes it ask first.
    expect(o.turbo).toMatchObject({ label: 'turbo', rank: 1, risk: 'high' })
    expect(o.low.risk).toBeUndefined()
  })

  test('no list yet: no model to choose, "Claude Code chooses" still, and a save of a model is refused with what to do', () => {
    noList()
    expect(live('bot.model')).toEqual({ enum: [], options: {} })
    expect(live('bot.effort').enum).toEqual([''])
    expect(liveIssues(changed('bot.model'), values({ model: 'opus' }))[0].message).toContain('ตรวจใหม่')
    // Claude Code's documented "default" is what a new PC starts on and what a reset writes: taken with no list.
    expect(liveIssues(changed('bot.model'), values({ model: 'default' }))).toEqual([])
  })
})

describe('the round\'s choices: the aliases a subagent takes, never dearer than the bot\'s model', () => {
  test('"as the bot" first, then each alias Claude Code lists, by its name and cost', () => {
    const o = live('director.progress.model')
    expect(o.enum).toEqual(['inherit', 'opus', 'sonnet', 'haiku', 'fable'])
    expect(o.options.inherit).toMatchObject({ label: 'ตามบอต', costFrom: 'bot.model' })
    expect(o.options.fable).toMatchObject({ label: 'Fable 5.1', help: 'Most capable for your hardest and longest-running tasks · ประมาณ 5× ของ Sonnet 5.5', cost: 5, means: 'claude-fable-5-1', risk: 'high' })
    expect(o.options.sonnet).toMatchObject({ label: 'Sonnet 5.5', cost: 1 })
    expect(o.options.sonnet.risk).toBeUndefined()
  })

  test('which may be picked next to each model of the bot, and why the others may not', () => {
    const by = live('director.progress.model').allowedBy!
    expect(by.path).toBe('bot.model')
    expect(by.rows.opus).toEqual({ allowed: ['inherit', 'opus', 'sonnet', 'haiku'], reason: 'แพงกว่าโมเดลของบอต (Opus 5.5)' })
    expect(by.rows.default.allowed).toEqual(['inherit', 'opus', 'sonnet', 'haiku'])
    expect(by.rows.sonnet.allowed).toEqual(['inherit', 'sonnet', 'haiku'])
    expect(by.rows.fable.allowed).toEqual(['inherit', 'opus', 'sonnet', 'haiku', 'fable'])
    // "fable" is 5.1 today, dearer than 5.2.
    expect(by.rows['claude-fable-5-2'].allowed).toEqual(['inherit', 'opus', 'sonnet', 'haiku'])
    // A bot model of no known price: the cheapest only, and said so.
    expect(by.otherwise).toEqual({ allowed: ['inherit', 'haiku'], reason: 'แอปไม่รู้ราคาของโมเดลของบอต จึงให้ผู้ช่วยย่อยใช้ได้แค่รุ่นที่ถูกที่สุด' })
    expect(Object.keys(by.rows)).toEqual(CLAUDE_MODELS.map(m => m.value))
  })

  test('the round\'s effort: the levels of the round\'s model, shown only when it is not the bot\'s', () => {
    const o = live('director.progress.effort')
    expect(o.enum).toEqual(['inherit', 'low', 'medium', 'high', 'xhigh', 'max'])
    expect(o.options.inherit).toMatchObject({ label: 'ตามปกติ', rank: 0 })
    expect(o.options.max).toMatchObject({ label: 'สูงสุด', risk: 'high', confirm: expect.stringContaining('/progress-record') })
    expect(o.optionsBy).toEqual({ path: 'director.progress.model', values: { opus: ['inherit', 'low', 'medium', 'high', 'xhigh', 'max'], sonnet: ['inherit', 'low', 'medium', 'high', 'xhigh', 'max'], haiku: ['inherit', 'low', 'medium', 'high', 'xhigh', 'max'], fable: ['inherit', 'low', 'medium', 'high', 'xhigh', 'max'] } })
    expect(LEAF.get('director.progress.effort')!.meta.visibleWhen).toEqual({ path: 'director.progress.model', differsFrom: 'bot.model' })
  })

  test('no list: "as the bot" alone, and a new alias is refused with what to do', () => {
    noList()
    expect(live('director.progress.model')).toEqual({ enum: ['inherit'], options: { inherit: expect.objectContaining({ label: 'ตามบอต' }) } })
    expect(liveIssues(changed('director.progress.model'), values({ round: 'haiku' }))[0].message).toContain('ตรวจใหม่')
    expect(liveIssues(changed('director.progress.model'), values({ round: 'inherit' }))).toEqual([])
  })

  test('an alias of no known price is offered, never to be picked, and says why (the owner, 2026-11-16)', () => {
    useList([...fixture(), { value: 'x', resolved: 'claude-x-1', name: 'X 1', about: '', effort: false, levels: [] }, { value: 'quill', resolved: 'claude-quill-1', name: 'Quill 1', about: '', effort: false, levels: [] }])
    const o = live('director.progress.model')
    // "x" is no alias the guard takes (one letter); "quill" is, and the price table does not know it.
    expect(o.enum).toEqual(['inherit', 'opus', 'sonnet', 'haiku', 'fable', 'quill'])
    // It says what it is and asks nothing: it is never picked.
    expect(o.options.quill).toEqual({ label: 'Quill 1', help: 'ยังไม่รู้ราคา', means: 'claude-quill-1' })
    const by = o.allowedBy!
    for (const r of [...Object.values(by.rows), by.otherwise]) {
      expect(r.allowed).not.toContain('quill')
      expect(r.reasons).toEqual({ quill: 'แอปยังไม่รู้ราคาของรุ่นนี้ จึงเทียบกับโมเดลของบอตไม่ได้' })
    }
    // The other choices keep the bot's reason, and a list with every alias priced has no reasons at all.
    expect(by.rows.sonnet.reason).toBe('แพงกว่าโมเดลของบอต (Sonnet 5.5)')
    // A save of it says why: the price is unknown, not the alias.
    expect(liveIssues(changed('director.progress.model'), values({ model: 'opus', round: 'quill' }))).toEqual([{ path: 'director.progress.model', message: 'แอปยังไม่รู้ราคาของ Quill 1 จึงเทียบกับโมเดลของบอตไม่ได้ ผู้ช่วยย่อยจึงใช้รุ่นนี้ไม่ได้: เลือกรุ่นอื่น หรือ "ตามบอต"' }])
  })
})

describe('the advisor\'s choices: what Claude Code\'s /advisor takes', () => {
  test('off first, then the names of its hint by Claude Code\'s names, each asking first', () => {
    const o = live('bot.advisor')
    expect(o.enum).toEqual(['off', 'fable', 'opus', 'sonnet'])
    expect(o.options.off).toMatchObject({ label: 'ปิด', rank: 0 })
    expect(o.options.fable).toMatchObject({ label: 'Fable 5.1', cost: 5, means: 'claude-fable-5-1', risk: 'high' })
    expect(o.options.sonnet).toMatchObject({ label: 'Sonnet 5.5', cost: 1, risk: 'high' })
    // The confirm says the rule, and names no model.
    expect(o.options.opus.confirm).toContain('ไม่ต่ำกว่าโมเดลที่ถาม')
    expect(o.options.opus.confirm).not.toMatch(/Fable|Opus|Sonnet|Haiku/)
    expect(o.note).toBeUndefined()
  })

  test('absent, unknown or empty: off alone, and the field says why; the stored value is never refused', () => {
    useList(fixture(), { state: 'absent', names: [] })
    expect(live('bot.advisor')).toMatchObject({ enum: ['off'], note: expect.stringContaining('/advisor') })
    expect(liveIssues(changed('bot.advisor'), values({ advisor: 'opus' }))[0].message).toContain('/advisor')
    expect(liveIssues(changed('bot.permissionMode'), values({ advisor: 'opus' }))).toEqual([])
    useList(fixture(), { state: 'unknown', names: [] })
    expect(live('bot.advisor')).toMatchObject({ enum: ['off'], note: expect.stringContaining('ตรวจใหม่') })
    expect(liveIssues(changed('bot.advisor'), values({ advisor: 'opus' }))[0].message).toContain('ตรวจใหม่')
    useList(fixture(), { state: 'known', names: [] })
    expect(live('bot.advisor')).toMatchObject({ enum: ['off'], note: expect.any(String) })
    expect(liveIssues(changed('bot.advisor'), values({ advisor: 'off' }))).toEqual([])
  })

  test('a name the hint does not hold is refused when saved', () => {
    expect(liveIssues(changed('bot.advisor'), values({ advisor: 'fable' }))).toEqual([])
    expect(liveIssues(changed('bot.advisor'), values({ advisor: 'haiku' }))).toEqual([{ path: 'bot.advisor', message: 'Claude Code ไม่รับ "haiku" เป็นที่ปรึกษา: เลือกจากรายการ' }])
  })
})

describe('a save, by Claude Code\'s list', () => {
  test('a model Claude Code lists is saved; one it does not is refused', () => {
    expect(liveIssues(changed('bot.model'), values({ model: 'claude-fable-5-2' }))).toEqual([])
    expect(liveIssues(changed('bot.model'), values({ model: 'claude-made-up-9' }))).toEqual([{ path: 'bot.model', message: 'Claude Code ไม่มี "claude-made-up-9" ในรายการ: เลือกจากรายการ' }])
  })
  test('an effort the model does not take is refused, with the model or the effort saved; "Claude Code chooses" always fits', () => {
    expect(liveIssues(changed('bot.model'), values({ model: 'claude-opus-4-6', effort: 'xhigh' }))).toEqual([{ path: 'bot.effort', message: 'Opus 4.6 ไม่มีระดับความคิด "สูงมาก": เลือกระดับใหม่' }])
    expect(liveIssues(changed('bot.effort'), values({ model: 'claude-opus-4-6', effort: 'xhigh' })).map(i => i.path)).toEqual(['bot.effort'])
    expect(liveIssues(changed('bot.effort'), values({ model: 'claude-opus-4-6', effort: 'max' }))).toEqual([])
    expect(liveIssues(changed('bot.model', 'bot.effort'), values({ model: 'claude-opus-4-6', effort: '' }))).toEqual([])
  })
  test('a model with no effort levels takes any stored effort: the start script leaves it out', () => {
    expect(liveIssues(changed('bot.model'), values({ model: 'claude-haiku-4-5-20251001', effort: 'xhigh' }))).toEqual([])
  })
  test('the round: a dearer alias is refused with the reason; one no dearer, or "as the bot", is saved', () => {
    expect(liveIssues(changed('director.progress.model'), values({ model: 'opus', round: 'fable' }))).toEqual([{ path: 'director.progress.model', message: 'ผู้ช่วยย่อยใช้ Fable 5.1 ไม่ได้ เพราะแพงกว่าโมเดลของบอต (Opus 5.5): เลือกรุ่นที่ไม่แพงกว่า หรือ "ตามบอต"' }])
    expect(liveIssues(changed('director.progress.model'), values({ model: 'opus', round: 'opus' }))).toEqual([])
    expect(liveIssues(changed('director.progress.model'), values({ model: 'claude-made-up-9', round: 'sonnet' }))[0].message).toContain('แอปไม่รู้ราคาของโมเดลของบอต')
    expect(liveIssues(changed('director.progress.model'), values({ model: 'opus', round: 'claude-opus-5-5' }))[0].message).toBe('Claude Code ไม่มี "claude-opus-5-5" ให้ผู้ช่วยย่อยใช้: เลือกจากรายการ')
    // The round's effort, by the levels of the round's model.
    useList(fixture().map(m => (m.value === 'haiku' ? { ...m, levels: ['low', 'medium'] } : m)))
    expect(liveIssues(changed('director.progress.effort'), values({ round: 'haiku', roundEffort: 'max' }))[0].path).toBe('director.progress.effort')
    expect(liveIssues(changed('director.progress.effort'), values({ round: 'haiku', roundEffort: 'inherit' }))).toEqual([])
  })
  test('nothing stored is refused when it is not what is saved, a dearer round included', () => {
    expect(liveIssues(changed('bot.permissionMode'), values({ model: 'claude-made-up-9', effort: 'turbo' }))).toEqual([])
    expect(liveIssues(changed('director.progress.waitHours'), values({ model: 'opus', round: 'fable', roundEffort: 'medium' }))).toEqual([])
    // A new bot model that makes the stored round dearer still saves: the round then runs as the bot's.
    expect(liveIssues(changed('bot.model'), values({ model: 'sonnet', round: 'opus' }))).toEqual([])
  })
})

// The real PC on 2026-11-16 (read from its settings page): bot on opus at medium, the advisor fable, the round on
// fable (dearer than the bot, so it runs on opus) at medium. Its owner can still save the round's other settings.
describe('a PC that holds a round dearer than its bot', () => {
  const REAL = { $schemaVersion: 6, workspace: 'bot', model: 'opus', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator', bot: { advisor: 'fable' }, director: { progress: { model: 'fable', effort: 'medium' } } }
  const save = (path: string, from: unknown, to: unknown, confirm: string[] = []) => applyChanges([{ path, from, to }], { checkFrom: true, gate: true, local: true, confirm })
  const refused = (fn: () => unknown): HttpError => { try { fn() } catch (e) { return e as HttpError } throw new Error('expected a refusal') }
  test('saving another setting of the round\'s section succeeds, and the stored round model stays', () => {
    seed({ config: REAL })
    expect(save('director.progress.waitHours', 24, 12).map(a => a.path)).toEqual(['director.progress.waitHours'])
    const file = JSON.parse(readFileSync(CONFIG, 'utf8'))
    expect([file.director.progress.model, file.director.progress.effort, file.director.progress.waitHours, file.model, file.effort, file.bot.advisor]).toEqual(['fable', 'medium', 12, 'opus', 'medium', 'fable'])
    expect(save('director.progress.effort', 'medium', 'high').length).toBe(1)
  })
  test('the bot\'s level set back to "Claude Code chooses" (\'\', the owner\'s decision 1) saves, and the file holds it', () => {
    seed({ config: REAL })
    expect(save('bot.effort', 'medium', '').map(a => a.path)).toEqual(['bot.effort'])
    expect(JSON.parse(readFileSync(CONFIG, 'utf8')).effort).toBe('')
  })
  test('picking the dearer alias as a new value is refused with the reason; a cheaper one is saved', () => {
    seed({ config: { ...REAL, director: { progress: { model: 'inherit' } } } })
    const e = refused(() => save('director.progress.model', 'inherit', 'fable', ['director.progress.model']))
    expect(e.status).toBe(400)
    expect(e.message).toBe('โมเดลที่ใช้บันทึก: ผู้ช่วยย่อยใช้ Fable 5.1 ไม่ได้ เพราะแพงกว่าโมเดลของบอต (Opus 5.5): เลือกรุ่นที่ไม่แพงกว่า หรือ "ตามบอต"')
    // One no dearer than the bot's, twice Sonnet 5.5: asked first.
    expect(refused(() => save('director.progress.model', 'inherit', 'opus')).status).toBe(428)
    expect(save('director.progress.model', 'inherit', 'opus', ['director.progress.model']).length).toBe(1)
    expect(save('director.progress.model', 'opus', 'sonnet').length).toBe(1)
  })
})

describe('the schema the page reads', () => {
  test('each live setting carries Claude Code\'s choices, and a new answer is a new schema', () => {
    const before = schemaInfo() as any
    const bot = before.jsonSchema.properties.bot.properties
    expect(bot.model.enum).toEqual(CLAUDE_MODELS.map(m => m.value))
    expect(bot.model['x-options'].opus.label).toBe('Opus 5.5')
    expect(bot.model['x-live']).toEqual({ kind: 'model', use: 'all' })
    expect(bot.effort['x-optionsBy'].values['claude-haiku-4-5-20251001']).toEqual([])
    expect(bot.advisor.enum).toEqual(['off', 'fable', 'opus', 'sonnet'])
    const progress = before.jsonSchema.properties.director.properties.progress.properties
    expect(progress.model['x-allowedBy'].rows.opus.allowed).toEqual(['inherit', 'opus', 'sonnet', 'haiku'])
    expect(progress.effort['x-visibleWhen']).toEqual({ path: 'director.progress.model', differsFrom: 'bot.model' })
    useList(fixture().slice(1))
    const after = schemaInfo() as any
    expect(after.hash).not.toBe(before.hash)
    expect(after.jsonSchema.properties.bot.properties.model.enum).not.toContain('default')
    // What Claude Code says of its advisor alone is a new schema too.
    useList(fixture().slice(1), { state: 'absent', names: [] })
    const absent = schemaInfo() as any
    expect(absent.hash).not.toBe(after.hash)
    expect(absent.jsonSchema.properties.bot.properties.advisor['x-note']).toContain('/advisor')
  })
  test('the defaults of a new PC: Claude Code\'s default model, no effort sent, the round as the bot, no advisor', () => {
    const d = defaults()
    expect([d.bot.model, d.bot.effort, d.bot.advisor, d.director.progress.model, d.director.progress.effort]).toEqual(['default', '', 'off', 'inherit', 'inherit'])
  })
})

// Who does a round (lib/project.ts subagentChoice): the guard's policy, the round's files and the director page.
describe('which models a subagent may use, and which one a round runs on', () => {
  test('the aliases whose model today costs no more than the bot\'s, in Claude Code\'s order', () => {
    expect(choice('inherit', 'opus').allowed).toEqual(['opus', 'sonnet', 'haiku'])
    expect(choice('inherit', 'sonnet').allowed).toEqual(['sonnet', 'haiku'])
    // "fable" is 5.1 today, dearer than 5.2: a bot on 5.2 may not hand a round to "fable".
    expect(choice('inherit', 'claude-fable-5-2').allowed).toEqual(['opus', 'sonnet', 'haiku'])
    expect(choice('inherit', 'fable').allowed).toEqual(['opus', 'sonnet', 'haiku', 'fable'])
    expect(choice('inherit', 'default').allowed).toEqual(['opus', 'sonnet', 'haiku'])
  })
  test('the levels a subagent may name: Claude Code\'s, lowest first, up to the higher of the bot\'s and the round\'s', () => {
    const efforts = (bot: unknown, round: unknown) => subagentEfforts(bot, round, knownModels())
    expect(efforts('medium', 'inherit')).toEqual(['low', 'medium'])
    expect(efforts('low', 'high')).toEqual(['low', 'medium', 'high'])
    // None set (Claude Code chooses) or a level no model takes adds nothing: no level is guessed.
    expect(efforts('', 'inherit')).toEqual([])
    expect(efforts('ultra', 'low')).toEqual(['low'])
    // No more than the guard takes: ten.
    const many = Array.from({ length: 12 }, (_, i) => `level${String.fromCharCode(97 + i)}`)
    expect(subagentEfforts(many[11], 'inherit', [{ value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: '', effort: true, levels: many }])).toEqual([])
    expect(subagentEfforts(many[9], 'inherit', [{ value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: '', effort: true, levels: many }])).toEqual(many.slice(0, 10))
    noList()
    expect(efforts('max', 'max')).toEqual([])
  })
  test('the level a round\'s call names is one guard.json holds, or none', () => {
    const level = (round: unknown) => roundLevel(round, knownModels())
    expect(level('high')).toBe('high')
    expect(level('low')).toBe('low')
    // "ตามปกติ", a level no model takes, and no text at all: none named, Claude Code chooses.
    expect(level('inherit')).toBeNull()
    expect(level('ultra')).toBeNull()
    expect(level(undefined)).toBeNull()
    // Whatever is named, the policy written beside it lets it through.
    for (const l of ['low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'inherit']) if (level(l)) expect(subagentEfforts('', l, knownModels())).toContain(l)
    // Past the guard's ten: not named, as guard.json cannot hold it.
    const many = Array.from({ length: 12 }, (_, i) => `level${String.fromCharCode(97 + i)}`)
    const long = [{ value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: '', effort: true, levels: many }]
    expect([roundLevel(many[9], long), roundLevel(many[10], long)]).toEqual([many[9], null])
    noList()
    expect(level('high')).toBeNull()
  })
  test('the policy holds only the names and levels the guard takes', () => {
    const p = guardPolicy('C:\\h', 'C:\\l', [], ['sonnet', 'claude-opus-5-5', 'Opus', 'opus[1m]', 'haiku'], undefined, '', {}, ['low', 'Max', 'medium'])
    expect([p.models, p.efforts]).toEqual([['haiku', 'sonnet'], ['low', 'medium']])
  })
  test('a bot model of no known price allows the cheapest only; no list at all, none', () => {
    expect(choice('inherit', 'claude-made-up-9').allowed).toEqual(['haiku'])
    expect(choice('inherit', undefined).allowed).toEqual(['haiku'])
    noList()
    expect(choice('opus', 'opus')).toEqual({ allowed: [], runsOn: null, capped: true })
  })
  test('a bot on Fable 5.1 runs a round on "fable"', () => {
    expect(choice('fable', 'fable')).toEqual({ allowed: ['opus', 'sonnet', 'haiku', 'fable'], runsOn: 'fable', capped: false })
    expect(cappedOf('fable', 'fable')).toBe(null)
  })
  test('a round dearer than the bot runs on the bot\'s model through its name, and the page is told by name', () => {
    expect(choice('fable', 'sonnet')).toMatchObject({ runsOn: 'sonnet', capped: true })
    expect(cappedOf('fable', 'sonnet')).toEqual({ asked: 'Fable 5.1', runs: 'Sonnet 5.5' })
    // "default" is Opus 5.5 today, which "opus" names. The real PC: bot opus, round fable.
    expect(choice('fable', 'default').runsOn).toBe('opus')
    expect(choice('fable', 'opus').runsOn).toBe('opus')
  })
  test('a bot model no name means: the bot does the round itself, and says so', () => {
    expect(choice('fable', 'claude-fable-5-2')).toMatchObject({ runsOn: null, capped: true })
    expect(cappedOf('fable', 'claude-fable-5-2')).toEqual({ asked: 'Fable 5.1', runs: 'Fable 5.2 (บอตทำรอบเอง)' })
    expect(choice('opus', 'claude-fable-5-2').runsOn).toBe('opus')
  })
  test('a round no dearer than the bot, or one the bot does itself, is not said', () => {
    expect(cappedOf('haiku', 'opus')).toBe(null)
    expect(cappedOf('opus', 'opus')).toBe(null)
    expect(cappedOf('inherit', 'haiku')).toBe(null)
    expect(choice('inherit', 'haiku')).toEqual({ allowed: ['haiku'], runsOn: null, capped: false })
  })
})
