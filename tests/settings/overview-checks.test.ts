// The overview's checks (pages/overview-checks.js). An internal setting has no field, so this is
// the only place that says it differs from its default or is invalid; the Claude account has no
// page either, so a problem with it shows here, and only a known-good answer stays quiet.
import './setup'
import { describe, expect, test } from 'bun:test'
import { accountFrom } from '../../settings-app/lib/account'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { frag } from '../../settings-app/public/js/core/html.js'
import { createStore } from '../../settings-app/public/js/forms/store.js'
import { accountWarning, settingsChecks } from '../../settings-app/public/js/pages/overview-checks.js'

type Values = ReturnType<typeof defaults>
function checks(change: (v: Values) => void = () => {}, invalid: { path: string; message: string }[] = []) {
  const s = createStore()
  s.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
  const values = defaults()
  change(values)
  s.setValues({ values, explicit: [], invalid, readOnly: false, version: 'v' })
  return settingsChecks(s).map(([kind, text, action]: [string, string, unknown]) => ({ kind, text, action: frag(action) }))
}

describe('the Claude account', () => {
  const answer = (raw: unknown) => accountWarning(accountFrom(raw))
  const text = (w: any) => frag(w[1])
  const OK = { installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', apiProvider: 'firstParty' }

  test('logged in on the subscription: nothing to say', () => expect(answer(OK)).toBeNull())

  test('each problem has its own notice', () => {
    expect(answer({ installed: false })![0]).toBe('warn')
    expect(text(answer({ installed: false }))).toContain('ไม่พบคำสั่ง claude')
    expect(text(answer({ installed: true, readable: false }))).toContain('claude auth status')
    expect(text(answer({ ...OK, loggedIn: false }))).toContain('ยังไม่ได้ login')
    const key = answer({ ...OK, authMethod: 'api_key' })!
    expect(key[0]).toBe('danger')
    expect(text(key)).toContain('api_key')
    expect(text(key)).toContain('ไม่ใช่ subscription')
  })

  test('a check that could not be made is said, never read as fine', () => {
    const w = accountWarning(null, 'อ่านสถานะบัญชี Claude ไม่ได้')!
    expect(w[0]).toBe('warn')
    expect(text(w)).toContain('ตรวจบัญชี Claude ของบอตไม่ได้')
    expect(text(w)).toContain('อ่านสถานะบัญชี Claude ไม่ได้')
    expect(accountWarning(undefined)).not.toBeNull()
    expect(accountWarning({})).not.toBeNull()
  })

  test('the method comes from the machine, so it is escaped', () => {
    expect(text(accountWarning({ installed: true, readable: true, loggedIn: true, subscription: false, authMethod: '<b>x</b>' }))).not.toContain('<b>')
  })
})

describe('internal settings that differ from their default', () => {
  test('all at their defaults: nothing to say', () => expect(checks()).toEqual([]))

  test('an info notice names the setting, says it still applies and where to edit it', () => {
    const [c, ...rest] = checks(v => { v.security.sessionTtlDays = 3; v.listen.defaultMinutes = 30 })
    expect(rest).toEqual([])
    expect(c.kind).toBe('info')
    expect(c.text).toContain('2 ค่า')
    expect(c.text).toContain('อายุ session สูงสุด (security.sessionTtlDays)')
    expect(c.text).toContain('เวลาเปิดห้องเริ่มต้น (listen.defaultMinutes)')
    expect(c.text).toContain('ยังมีผล')
    expect(c.text).toContain('bot.config.json')
    expect(c.text).not.toContain('access.json')
  })

  test('the name is the key in the file, and a setting of the plugin\'s file says that file', () => {
    expect(checks(v => { v.bot.sessionName = 'other' })[0].text).toContain('(sessionName)')
    const [c] = checks(v => { v.delivery.textChunkLimit = 1500 })
    expect(c.text).toContain('ความยาวต่อข้อความ (textChunkLimit)')
    expect(c.text).toContain('access.json ของ plugin')
    expect(c.text).not.toContain('bot.config.json')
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
    expect(c.text).toContain('1 ค่า')
    expect(c.text).not.toContain('oauthBaseUrl')
  })
})

describe('values in the file that fail validation', () => {
  test('the settings could not be read at all: said loudly, never read as fine', () => {
    const [c, ...rest] = checks(() => {}, [{ path: '', message: 'อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('danger')
    expect(c.text).toContain('อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด')
  })

  test('an internal one: named with the file to edit, no link to a page that has no field', () => {
    const [c, ...rest] = checks(() => {}, [{ path: 'listen.defaultMinutes', message: 'ผิด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('warn')
    expect(c.text).toContain('เวลาเปิดห้องเริ่มต้น (listen.defaultMinutes)')
    expect(c.text).toContain('bot.config.json')
    expect(c.action).toBe('')
  })

  test('a wrong Funnel address in the file still warns, like any other internal value', () => {
    const [c, ...rest] = checks(() => {}, [{ path: 'remote.oauthBaseUrl', message: 'ผิด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('warn')
    expect(c.text).toContain('(oauthBaseUrl)')
    expect(c.text).toContain('bot.config.json')
  })

  test('one with a field: a link to the page that shows it', () => {
    const [c] = checks(() => {}, [{ path: 'bot.model', message: 'ผิด' }])
    expect(c.kind).toBe('warn')
    expect(c.text).toContain('โมเดล')
    expect(c.action).toContain('href="#/bot"')
  })

  test('a repaired tighten-only value is reported as invalid, not also as changed', () => {
    const list = checks(v => { v.security.sessionTtlDays = 7; v.security.idleTtlHours = 1 }, [{ path: 'security.idleTtlHours', message: 'ผิด' }])
    expect(list.length).toBe(1)
    expect(list[0].kind).toBe('warn')
  })
})
