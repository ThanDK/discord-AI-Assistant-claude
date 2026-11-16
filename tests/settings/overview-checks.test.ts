// The overview's checks (core/i18n/checks.ts). An internal setting has no field, so this is the only place
// that says it differs from its default or is invalid; the Claude account has no page either, so a problem
// with it shows here, and only a known-good answer stays quiet. Runs on the real schema.
import { LOCAL, seedModels } from './setup'
import { afterEach, describe, expect, test } from 'bun:test'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { CLAUDE_MODELS } from '../claude-models-fixture'
import { forgetModels, rememberModels } from '../../settings-app/lib/sources/claude-code/info'
import { FIELD_TEXT } from '../../settings-app/web/src/app/core/i18n/text'
import { accountFrom } from '../../settings-app/lib/account'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'
import { accountWarning, modelChecks, settingsChecks, type Check } from '../../settings-app/web/src/app/core/i18n/checks'
import { optionsOf, valueName } from '../../settings-app/web/src/app/core/settings/schema'
import { BOT, infoRows } from '../../settings-app/web/src/app/core/i18n/bot'
import { roundLevel } from '../../settings-app/lib/project'
import { knownModels } from '../../settings-app/lib/sources/claude-code/info'
import { infoFrom } from '../../settings-app/lib/account'

type Values = ReturnType<typeof defaults>
function checks(change: (v: Values) => void = () => {}, invalid: { path: string; message: string }[] = []) {
  const d = new SettingsDraft()
  d.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
  const values = defaults()
  change(values)
  d.setValues({ values, explicit: [], invalid, readOnly: false, version: 'v' })
  return settingsChecks(d)
}
const said = (c: Check | null | undefined) => `${c?.text} ${c?.more ?? ''}`

describe('the Claude account', () => {
  const answer = (raw: unknown) => accountWarning(accountFrom(raw))
  const OK = { installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty' }

  test('logged in on the subscription: nothing to say', () => expect(answer(OK)).toBeNull())

  test('each problem has its own notice', () => {
    expect(answer({ installed: false })!.kind).toBe('warn')
    expect(said(answer({ installed: false }))).toContain('ไม่พบ Claude Code')
    expect(said(answer({ installed: true, readable: false }))).toContain('claude auth status')
    expect(said(answer({ ...OK, loggedIn: false }))).toContain('ยังไม่ได้ login')
    const key = answer({ ...OK, authMethod: 'api_key' })!
    expect(key.kind).toBe('danger')
    expect(said(key)).toContain('api_key')
    expect(said(key)).toContain('ไม่ใช่ subscription')
  })

  test('a check that could not be made is said, never read as fine', () => {
    const w = accountWarning(null, 'อ่านสถานะบัญชี Claude ไม่ได้')!
    expect(w.kind).toBe('warn')
    expect(said(w)).toContain('ตรวจบัญชี Claude ของบอตไม่ได้')
    expect(said(w)).toContain('อ่านสถานะบัญชี Claude ไม่ได้')
    expect(accountWarning(undefined as never)).not.toBeNull()
    expect(accountWarning({} as never)).not.toBeNull()
  })
})

describe('internal settings that differ from their default', () => {
  test('all at their defaults: nothing to say', () => expect(checks()).toEqual([]))

  test('an info notice names the setting, says it still applies and where to edit it', () => {
    const [c, ...rest] = checks(v => { v.security.sessionTtlDays = 3; v.listen.defaultMinutes = 30 })
    expect(rest).toEqual([])
    expect(c.kind).toBe('info')
    expect(said(c)).toContain('2 ค่า')
    expect(said(c)).toContain('อายุ session สูงสุด (security.sessionTtlDays)')
    expect(said(c)).toContain('เวลาเปิดห้องเริ่มต้น (listen.defaultMinutes)')
    expect(said(c)).toContain('ยังมีผล')
    expect(said(c)).toContain('bot.config.json')
    expect(said(c)).not.toContain('access.json')
  })

  test('the name is the key in the file, and a setting of the plugin\'s file says that file', () => {
    expect(said(checks(v => { v.bot.sessionName = 'other' })[0])).toContain('(sessionName)')
    const [c] = checks(v => { v.delivery.textChunkLimit = 1500 })
    expect(said(c)).toContain('ความยาวต่อข้อความ (textChunkLimit)')
    expect(said(c)).toContain('access.json ของ plugin')
    expect(said(c)).not.toContain('bot.config.json')
  })

  test('a locked setting is not counted', () => {
    expect(checks(v => { v.system.settingsPort = 7979; v.workspace.active = 'blank'; v.workspace.profiles = { blank: { label: 'b', home: 'x' } } as any })).toEqual([])
  })

  test('a setting with a field is not counted: its own page shows it', () => {
    expect(checks(v => { v.bot.model = 'haiku'; v.notify.url = false })).toEqual([])
  })

  test('the Funnel address is not counted: the app sets it itself when Funnel opens', () => {
    expect(checks(v => { v.remote.oauthBaseUrl = 'https://pc.tail1.ts.net' })).toEqual([])
    const [c, ...rest] = checks(v => { v.remote.oauthBaseUrl = 'https://pc.tail1.ts.net'; v.bot.sessionName = 'other' })
    expect(rest).toEqual([])
    expect(said(c)).toContain('1 ค่า')
    expect(said(c)).not.toContain('oauthBaseUrl')
  })
})

describe('values in the file that fail validation', () => {
  test('the settings could not be read at all: said loudly, never read as fine', () => {
    const [c, ...rest] = checks(() => {}, [{ path: '', message: 'อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('danger')
    expect(said(c)).toContain('อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด')
  })

  test('an internal one: named with the file to edit, no link to a page that has no field', () => {
    const [c, ...rest] = checks(() => {}, [{ path: 'listen.defaultMinutes', message: 'ผิด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('warn')
    expect(said(c)).toContain('เวลาเปิดห้องเริ่มต้น (listen.defaultMinutes)')
    expect(said(c)).toContain('bot.config.json')
    expect(c.action).toBeUndefined()
  })

  test('a wrong Funnel address in the file still warns, like any other internal value', () => {
    const [c, ...rest] = checks(() => {}, [{ path: 'remote.oauthBaseUrl', message: 'ผิด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('warn')
    expect(said(c)).toContain('(oauthBaseUrl)')
    expect(said(c)).toContain('bot.config.json')
  })

  test('one with a field: a link to the page that shows it', () => {
    const [c] = checks(() => {}, [{ path: 'bot.model', message: 'ผิด' }])
    expect(c.kind).toBe('warn')
    expect(said(c)).toContain('โมเดล')
    expect(c.action).toMatchObject({ type: 'route', to: 'bot' })
  })

  test('a repaired tighten-only value is reported as invalid, not also as changed', () => {
    const list = checks(v => { v.security.sessionTtlDays = 7; v.security.idleTtlHours = 1 }, [{ path: 'security.idleTtlHours', message: 'ผิด' }])
    expect(list.length).toBe(1)
    expect(list[0].kind).toBe('warn')
  })
})

// ADR-021: the plan and version rows of the bot page's account card. Claude Code's own words, or why there are none:
// never `claude auth status`'s label, which named an Ultra account "max".
describe('the plan and the version on the account card', () => {
  const rows = (raw: unknown, error = '') => infoRows(raw === undefined ? null : infoFrom(raw), error)
  test('an answer: as Claude Code says it', () => {
    expect(rows({ installed: true, answered: true, plan: 'Claude Ultra', version: '2.1.302', problem: '' })).toEqual({ plan: 'Claude Ultra', version: 'รุ่น 2.1.302' })
  })
  test('an answer without a plan or a version says Claude Code did not say', () => {
    expect(rows({ installed: true, answered: true, plan: '', version: '' })).toEqual({ plan: BOT.infoNone, version: BOT.infoNone })
    // A plan the app drops (not plain short text) is shown the same way, not as it came.
    expect(rows({ installed: true, answered: true, plan: '<b>max</b>', version: '2.1.302' }).plan).toBe(BOT.infoNone)
  })
  test('still asking, not installed, no answer, timed out, or the app could not ask: each said', () => {
    expect(rows(undefined)).toEqual({ plan: BOT.infoAsking, version: BOT.infoAsking })
    expect(rows({ installed: false }).plan).toBe(BOT.notInstalled)
    expect(rows({ installed: true, answered: false, problem: 'timeout' }).plan).toContain('25 วินาที')
    expect(rows({ installed: true, answered: false, problem: 'refused' }).plan).toBe('ถาม Claude Code ไม่สำเร็จ')
    expect(rows(undefined, 'discord-bot.ps1 ใช้เวลานานเกินไป').version).toBe('ถาม Claude Code ไม่ได้: discord-bot.ps1 ใช้เวลานานเกินไป')
    // An error wins over an answer still on the card.
    expect(rows({ installed: true, answered: true, plan: 'Claude Ultra', version: '2.1.302' }, 'x').plan).toBe('ถาม Claude Code ไม่ได้: x')
  })
})

// ADR-022 S3: the five fields as the pages read them from the real schema, made from Claude Code's answer of
// 2026-11-16 (tests/claude-models-fixture.ts, seeded by ./setup). The page names nothing itself: every name below
// comes through the schema.
describe('Claude Code\'s choices as the pages read them', () => {
  function draft(change: (v: Values) => void = () => {}) {
    const d = new SettingsDraft()
    d.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
    const values = defaults()
    change(values)
    d.setValues({ values, explicit: [], invalid: [], readOnly: false, version: 'v' })
    return d
  }
  // The PC that runs the bot today (read from its page, 2026-11-16).
  const realPc = (v: Values) => {
    v.bot.model = 'opus'; v.bot.effort = 'medium'; v.bot.advisor = 'fable'
    v.director.progress.model = 'fable'; v.director.progress.effort = 'medium'
  }

  test('the overview names the bot\'s model and level as their fields do, and a value no list names as it is', () => {
    const d = draft()
    const named = (path: string, v: string) => valueName(d.leaf(path), v)
    expect(named('bot.model', 'opus')).toBe('Opus 5.5')
    expect(named('bot.model', 'default')).toBe('Default (recommended)')
    expect(named('bot.model', 'claude-made-up-9')).toBe('claude-made-up-9')
    expect(named('bot.effort', '')).toBe('Claude Code เลือก')
    expect(named('bot.effort', 'medium')).toBe('กลาง')
    // The overview's check of the dearest setting says it with the same names.
    const said = modelChecks({ config: { model: 'fable', effort: 'max' } } as Parameters<typeof modelChecks>[0], d)
    expect(said.map(c => c.text)).toEqual(['บอตใช้ Fable 5.1 ระดับ สูงสุด'])
  })

  test('a new PC: Claude Code chooses the level, and the round\'s level does not show', () => {
    const d = draft()
    expect(optionsOf(d.leaf('bot.effort')!, d.other, d.value('bot.effort'))[0]).toMatchObject({ id: '', label: 'Claude Code เลือก' })
    expect(d.shows('director.progress.effort')).toBe(false)
  })

  test('the real PC: its dearer round model shows as chosen, cannot be picked again, and says why', () => {
    const d = draft(realPc)
    const round = optionsOf(d.leaf('director.progress.model')!, d.other, d.value('director.progress.model'))
    expect(round.map(o => [o.label, o.blocked ?? ''])).toEqual([['ตามบอต', ''], ['Opus 5.5', ''], ['Sonnet 5.5', ''], ['Haiku 5.5', ''], ['Fable 5.1', 'แพงกว่าโมเดลของบอต (Opus 5.5)']])
    expect(round.some(o => o.missing)).toBe(false)
    // Fable 5.1 is another model than Opus 5.5: the round's own level shows.
    expect(d.shows('director.progress.effort')).toBe(true)
    // Its advisor is one of the three Claude Code's /advisor names, by their names.
    expect(optionsOf(d.leaf('bot.advisor')!, d.other, d.value('bot.advisor')).map(o => o.label)).toEqual(['ปิด', 'Fable 5.1', 'Opus 5.5', 'Sonnet 5.5'])
    expect(d.leaf('bot.advisor')!.meta.note).toBeUndefined()
  })

  test('the round\'s level shows only for another model than the bot\'s, by the model each value means', () => {
    expect(draft(v => { v.bot.model = 'default'; v.director.progress.model = 'opus' }).shows('director.progress.effort')).toBe(false)
    expect(draft(v => { v.bot.model = 'default'; v.director.progress.model = 'sonnet' }).shows('director.progress.effort')).toBe(true)
    expect(draft(v => { v.bot.model = 'sonnet'; v.director.progress.model = 'inherit' }).shows('director.progress.effort')).toBe(false)
  })

  // The S3+G1 review (finding 2): a level set before the round moved to the bot's own model, or to "ตามบอต", stayed
  // hidden while the round's call still named it. A level set now always shows, and one hidden is never named.
  test('a round level that is set shows, whatever model the round names, and a hidden one is never named', () => {
    expect(draft(v => { v.bot.model = 'opus'; v.director.progress.model = 'opus'; v.director.progress.effort = 'max' }).shows('director.progress.effort')).toBe(true)
    expect(draft(v => { v.bot.model = 'default'; v.director.progress.model = 'opus'; v.director.progress.effort = 'low' }).shows('director.progress.effort')).toBe(true)
    expect(draft(v => { v.bot.model = 'opus'; v.director.progress.model = 'inherit'; v.director.progress.effort = 'max' }).shows('director.progress.effort')).toBe(true)
    const hiddenButNamed: string[] = []
    for (const bot of ['default', 'opus', 'sonnet', 'claude-fable-5-2']) for (const round of ['inherit', 'opus', 'sonnet', 'haiku', 'fable']) for (const effort of ['inherit', 'low', 'medium', 'high', 'xhigh', 'max']) {
      const d = draft(v => { v.bot.model = bot; v.director.progress.model = round; v.director.progress.effort = effort })
      if (!d.shows('director.progress.effort') && roundLevel(effort, knownModels())) hiddenButNamed.push(`${bot} ${round} ${effort}`)
    }
    expect(hiddenButNamed).toEqual([])
  })

  // No answer from Claude Code yet (a new PC, or its answer could not be read), and a Claude Code with no /advisor:
  // the stored values stay and show as chosen, never "no longer offered" (decision 2 of 2026-11-16). The made-up
  // preview always has the list, so only here.
  describe('without Claude Code\'s list', () => {
    afterEach(() => { forgetModels(); seedModels() })
    const stored = (d: SettingsDraft, path: string) => optionsOf(d.leaf(path)!, d.other, d.value(path)).find(o => o.id === d.value(path))

    test('no list: every stored value stays chosen, said as kept; the overview names it as it is', () => {
      forgetModels()
      rmSync(join(LOCAL, 'claude-info.json'), { force: true })
      const d = draft(realPc)
      for (const path of ['bot.model', 'bot.effort', 'director.progress.model', 'director.progress.effort']) expect(stored(d, path)).toMatchObject({ missing: 'unlisted', help: FIELD_TEXT.noList })
      // The advisor's note says why; the stored one is not told to choose again.
      expect(d.leaf('bot.advisor')!.meta.note).toBeTruthy()
      expect(stored(d, 'bot.advisor')).toMatchObject({ id: 'fable', missing: 'unlisted' })
      expect(stored(d, 'bot.advisor')?.help).toBeUndefined()
      expect(valueName(d.leaf('bot.model'), 'opus')).toBe('opus')
      expect(valueName(d.leaf('bot.effort'), '')).toBe('Claude Code เลือก')
      // The round's level it holds stays in sight, kept as the rest (no list names a model to compare it by).
      expect(d.shows('director.progress.effort')).toBe(true)
    })

    test('a list, and no /advisor in Claude Code: the advisor keeps its value with the note, the rest are Claude Code\'s', () => {
      forgetModels()
      rmSync(join(LOCAL, 'claude-info.json'), { force: true })
      rememberModels(structuredClone(CLAUDE_MODELS), 2, { state: 'absent', names: [] })
      const d = draft(realPc)
      expect(d.leaf('bot.advisor')!.meta.note).toBeTruthy()
      expect(optionsOf(d.leaf('bot.advisor')!, d.other, 'fable').map(o => [o.id, o.missing ?? ''])).toEqual([['off', ''], ['fable', 'unlisted']])
      expect(stored(d, 'bot.model')).toMatchObject({ label: 'Opus 5.5' })
      expect(stored(d, 'bot.model')?.missing).toBeUndefined()
    })
  })

  test('each model offers its own levels, after "Claude Code เลือก", and each choice says its cost in one line', () => {
    const d = draft(v => { v.bot.model = 'claude-opus-4-6' })
    expect(optionsOf(d.leaf('bot.effort')!, d.other).map(o => o.label)).toEqual(['Claude Code เลือก', 'ต่ำ', 'กลาง', 'สูง', 'สูงสุด'])
    const models = optionsOf(d.leaf('bot.model')!, d.other)
    expect(models.find(o => o.id === 'sonnet')?.help).toEndWith('กินโควตาเท่า Sonnet 5.5')
    expect(models.find(o => o.id === 'claude-fable-5-2')?.help).toEndWith('ประมาณ 4× ของ Sonnet 5.5')
  })
})
