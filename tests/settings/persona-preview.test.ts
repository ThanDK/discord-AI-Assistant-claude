// The preview of who the bot could be, on the Bot page (docs/ADR-004). It must read as a preview and it
// must be connected to nothing: the day someone adds a field or an action to it, these fail.
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { LEAVES, defaults } from '../../settings-app/lib/settings/leaves'
import { frag } from '../../settings-app/public/js/core/html.js'
import { NAV, app } from '../../settings-app/public/js/core/state.js'
import { settingsStore } from '../../settings-app/public/js/forms/store.js'
import { renderGroup } from '../../settings-app/public/js/forms/render.js'
import { personaPreview, render } from '../../settings-app/public/js/pages/bot.js'

const LEAD = 'พรีวิวเท่านั้น · ยังไม่ได้เชื่อมกับบอต Discord จริง · ค่าในส่วนนี้ไม่ถูกบันทึกและไม่มีผลกับบอต'
const OWNER = { id: '100000000000000001', name: 'เจ้าของ', avatar: null, local: false, door: 'local' }
const SOURCE = readFileSync(resolve(import.meta.dir, '../../settings-app/public/js/pages/bot.js'), 'utf8')

beforeAll(() => {
  settingsStore.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
  settingsStore.setValues({ values: defaults(), explicit: [], invalid: [], readOnly: false, version: 'v' })
  app.S = { autostart: true }
  app.ME = OWNER
})

const preview = (me: unknown = OWNER) => { app.ME = me; const out = frag(personaPreview()); app.ME = OWNER; return out }
const controls = (out: string) => out.match(/<(input|textarea|select|button)\b[^>]*>/g) ?? []

describe('where it sits', () => {
  test('at the end of the Bot page, after the real settings and outside their card', () => {
    const out = frag(render())
    const group = out.indexOf('data-group="bot"')
    const start = out.indexOf('ตัวตนและบุคลิกของบอต')
    expect(group).toBeGreaterThan(-1)
    expect(start).toBeGreaterThan(group)
    expect(out.startsWith(frag(renderGroup(settingsStore, 'bot', { disabled: {} })))).toBe(true)
    expect(out.endsWith(preview())).toBe(true)
  })

  test('folded by default, and its title and "preview" show while it is folded', () => {
    const out = preview()
    expect(out).toContain('<details class="advanced card-details">')
    expect(out).not.toMatch(/<details[^>]*\bopen\b/)
    const summary = out.slice(out.indexOf('<summary>'), out.indexOf('</summary>'))
    expect(summary).toContain('ตัวตนและบุคลิกของบอต')
    expect(summary).toContain('พรีวิว')
  })

  test('the first thing inside says it is only a preview, word for word', () => {
    const inside = preview().split('</summary>')[1].replace(/<svg[\s\S]*?<\/svg>/g, '')
    expect(inside.replace(/<[^>]+>/g, '').trim().startsWith(LEAD)).toBe(true)
  })
})

describe('connected to nothing', () => {
  test('every box is disabled', () => {
    const found = controls(preview())
    expect(found.length).toBe(10)
    for (const c of found) expect(c).toMatch(/\sdisabled(\s|>|\/)/)
  })

  test('no button, form, action, field or anything the page reacts to', () => {
    const out = preview()
    expect(out).not.toMatch(/<(button|form|a)\b/)
    expect(out).not.toMatch(/\bdata-[a-z-]+=/)
    expect(out).not.toMatch(/\bname=|\bvalue=|\bon[a-z]+=/)
  })

  test('its code makes no request, reads no setting and stores nothing', () => {
    const code = SOURCE.slice(SOURCE.indexOf('const box ='), SOURCE.indexOf('export function render()'))
    expect(code.length).toBeGreaterThan(500)
    expect(code).not.toMatch(/\bapi\(|\bfetch\(|localStorage|sessionStorage|indexedDB|\bstore\.|document\.|window\./)
  })

  test('the counted settings do not change: the page has the same fields as the group alone', () => {
    const fields = (s: string) => (s.match(/data-field-wrap="/g) ?? []).length
    expect(fields(frag(render()))).toBe(fields(frag(renderGroup(settingsStore, 'bot', { disabled: {} }))))
    expect(fields(preview())).toBe(0)
    expect(LEAVES.filter(l => !l.meta.internal).length).toBe(14)
    expect(LEAVES.some(l => /persona|character|nickname/i.test(l.path))).toBe(false)
  })

  test('no new page: the menu stays at 11', () => {
    expect(NAV.length).toBe(11)
    expect(NAV.some((n: any) => n.id === 'persona')).toBe(false)
  })
})

describe('what it says', () => {
  const out = preview()

  test('the three parts, each saying who it is for', () => {
    expect(out).toContain('ตั้งค่ากลาง (owner · มีผลกับทุกคน)')
    expect(out).toContain('ของฉัน (คนที่ login · มีผลเฉพาะตัวเอง)')
    expect(out).toContain('กฎความปลอดภัย (อ่านอย่างเดียว)')
    expect(out.indexOf('ตั้งค่ากลาง')).toBeLessThan(out.indexOf('ของฉัน'))
    expect(out.indexOf('ของฉัน')).toBeLessThan(out.indexOf('กฎความปลอดภัย'))
  })

  test('every box the outline asks for', () => {
    for (const label of ['ชื่อบอต', 'บทบาท', 'บุคลิก', 'สไตล์การพูด', 'ตัวอย่างบทสนทนา', 'ข้อความตอนเปิดห้อง', 'ให้บอตเรียกฉันว่า', 'สรรพนามและระดับภาษา', 'เกี่ยวกับฉัน', 'ความยาวคำตอบที่ชอบ']) {
      expect(out).toMatch(new RegExp(`<label for="pv-[a-z]+">${label}</label>`))
    }
  })

  test('what is in a box reads as an example', () => {
    const holders = [...out.matchAll(/placeholder="([^"]*)"/g)].map(m => m[1])
    expect(holders.length).toBe(10)
    for (const h of holders) expect(h).toStartWith('ตัวอย่าง')
  })

  test('the honest notes: quota, {{user}}, what works today, who can log in, and what wins', () => {
    expect(out).toContain('ยิ่งยาวยิ่งใช้โควตา')
    expect(out).toContain('{{user}}')
    expect(out).toContain('หน้า Workspace ปุ่ม CLAUDE.md')
    expect(out).toContain('มีเฉพาะ owner ที่ login ได้')
    expect(out).toContain('ยังไม่ได้ออกแบบ')
    expect(out).toContain('กฎความปลอดภัยและการตรวจของระบบชนะการตั้งค่าด้านบนเสมอ')
  })

  test('no counter or number for how long a text may be: nothing has been measured', () => {
    expect(out).not.toMatch(/maxlength|\d+\s*(ตัวอักษร|tokens?|characters?)/i)
  })
})

describe('whose it is', () => {
  test('a Discord login: the real name of who logged in', () => {
    expect(preview()).toContain('ตั้งค่าของ: <b>เจ้าของ</b>')
  })

  test('a Discord login from this PC is still that person, not the key', () => {
    const out = preview({ ...OWNER, local: true })
    expect(out).toContain('ตั้งค่าของ: <b>เจ้าของ</b>')
    expect(out).not.toContain('login ด้วย key')
  })

  test('the key on this PC: says the system does not know who, and that it will need a choice', () => {
    const out = preview({ id: 'local', name: 'เจ้าของเครื่อง (บนคอมนี้)', avatar: null, local: true, door: 'local' })
    expect(out).toContain('login ด้วย key')
    expect(out).toContain('ยังไม่รู้ว่าเป็น Discord คนไหน')
    expect(out).toContain('ต้องมีตัวเลือก')
    expect(out).not.toContain('ตั้งค่าของ:')
  })

  test('a name from Discord cannot add markup', () => {
    const out = preview({ ...OWNER, name: '<img src=x onerror=alert(1)>' })
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;img')
  })
})
