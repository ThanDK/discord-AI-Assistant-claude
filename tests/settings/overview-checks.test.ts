// The overview's checks (core/i18n/checks.ts). An internal setting has no field, so this is the only place
// that says it differs from its default or is invalid; the Claude account has no page either, so a problem
// with it shows here, and only a known-good answer stays quiet. Runs on the real schema.
import './setup'
import { describe, expect, test } from 'bun:test'
import { accountFrom } from '../../settings-app/lib/account'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'
import { accountWarning, settingsChecks, type Check } from '../../settings-app/web/src/app/core/i18n/checks'
import { BOT, infoRows } from '../../settings-app/web/src/app/core/i18n/bot'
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
