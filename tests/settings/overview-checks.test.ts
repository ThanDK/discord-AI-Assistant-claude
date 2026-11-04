// The overview's checks about the settings files (pages/overview-checks.js): an internal setting
// has no field, so this is the only place that says it differs from its default or is invalid.
import './setup'
import { describe, expect, test } from 'bun:test'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { frag } from '../../settings-app/public/js/core/html.js'
import { createStore } from '../../settings-app/public/js/forms/store.js'
import { settingsChecks } from '../../settings-app/public/js/pages/overview-checks.js'

type Values = ReturnType<typeof defaults>
function checks(change: (v: Values) => void = () => {}, invalid: { path: string; message: string }[] = []) {
  const s = createStore()
  s.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
  const values = defaults()
  change(values)
  s.setValues({ values, explicit: [], invalid, readOnly: false, version: 'v' })
  return settingsChecks(s).map(([kind, text, action]: [string, string, unknown]) => ({ kind, text, action: frag(action) }))
}

describe('internal settings that differ from their default', () => {
  test('all at their defaults: nothing to say', () => expect(checks()).toEqual([]))

  test('an info notice names the setting, says it still applies and where to edit it', () => {
    const [c, ...rest] = checks(v => { v.security.sessionTtlDays = 3; v.triggers.custom = ['^deploy\\b'] })
    expect(rest).toEqual([])
    expect(c.kind).toBe('info')
    expect(c.text).toContain('2 ค่า')
    expect(c.text).toContain('อายุ session สูงสุด (security.sessionTtlDays)')
    expect(c.text).toContain('regex เพิ่มเติม (triggers.custom)')
    expect(c.text).toContain('ยังมีผล')
    expect(c.text).toContain('bot.config.json')
    expect(c.text).not.toContain('access.json')
  })

  test('the name is the key in the file, and a setting of the plugin\'s file says that file', () => {
    expect(checks(v => { v.remote.oauthBaseUrl = 'https://pc.tail1.ts.net' })[0].text).toContain('(oauthBaseUrl)')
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
})

describe('values in the file that fail validation', () => {
  test('the settings could not be read at all: said loudly, never read as fine', () => {
    const [c, ...rest] = checks(() => {}, [{ path: '', message: 'อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('danger')
    expect(c.text).toContain('อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด')
  })

  test('an internal one: named with the file to edit, no link to a page that has no field', () => {
    const [c, ...rest] = checks(() => {}, [{ path: 'listen.pollSeconds', message: 'ผิด' }])
    expect(rest).toEqual([])
    expect(c.kind).toBe('warn')
    expect(c.text).toContain('ความถี่ตรวจคำสั่ง /active (listen.pollSeconds)')
    expect(c.text).toContain('bot.config.json')
    expect(c.action).toBe('')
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
