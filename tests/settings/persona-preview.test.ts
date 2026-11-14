// The preview of who the bot could be, on the Bot page (docs/ADR-004). It must read as a preview and it
// must be connected to nothing: the day someone adds a field or an action to it, these fail.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { LEAVES } from '../../settings-app/lib/settings/leaves'
import { NAV } from '../../settings-app/web/src/app/core/i18n/text'
import { BOT } from '../../settings-app/web/src/app/core/i18n/bot'

const LEAD = 'พรีวิวเท่านั้น · ยังไม่ได้เชื่อมกับบอต Discord จริง · ค่าในส่วนนี้ไม่ถูกบันทึกและไม่มีผลกับบอต'
const SOURCE = readFileSync(resolve(import.meta.dir, '../../settings-app/web/src/app/features/bot/bot-page.ts'), 'utf8')
const TEMPLATE = SOURCE.slice(SOURCE.indexOf('template: `'), SOURCE.indexOf('export class BotPage'))
const PREVIEW = TEMPLATE.slice(TEMPLATE.indexOf('<details'), TEMPLATE.indexOf('</details>'))
const BOXES = [...BOT.sharedBoxes, ...BOT.mineBoxes]

describe('where it sits', () => {
  test('at the end of the Bot page, after the real settings and outside their card', () => {
    expect(PREVIEW.length).toBeGreaterThan(200)
    expect(TEMPLATE.indexOf('<app-settings-group')).toBeGreaterThan(-1)
    expect(TEMPLATE.indexOf('<app-settings-group')).toBeLessThan(TEMPLATE.indexOf('<details'))
    expect(TEMPLATE.indexOf('</app-settings-group')).toBe(-1)
    expect(TEMPLATE.slice(TEMPLATE.indexOf('</details>'))).not.toContain('<app-')
  })

  test('folded by default, and its title and "preview" show while it is folded', () => {
    expect(PREVIEW.startsWith('<details>')).toBe(true)
    const summary = PREVIEW.slice(PREVIEW.indexOf('<summary>'), PREVIEW.indexOf('</summary>'))
    expect(summary).toContain('t.personaTitle')
    expect(summary).toContain('t.preview')
    expect(BOT.personaTitle).toBe('ตัวตนและบุคลิกของบอต')
    expect(BOT.preview).toBe('พรีวิว')
  })

  test('the first thing inside says it is only a preview, word for word', () => {
    expect(PREVIEW.split('</summary>')[1].trim()).toStartWith('<div class="notice warn">{{ t.previewNote }}</div>')
    expect(BOT.previewNote).toBe(LEAD)
  })
})

describe('connected to nothing', () => {
  test('every box is disabled', () => {
    expect(BOXES.length).toBe(10)
    const found = PREVIEW.match(/<(input|textarea|select)\b[^>]*>/g) ?? []
    expect(found.length).toBeGreaterThan(0)
    for (const c of found) expect(c).toMatch(/\sdisabled(\s|>|\/)/)
  })

  test('no button, form, action, field or anything the page reacts to', () => {
    expect(PREVIEW).not.toMatch(/<(button|form|a|select|app-setting)\b/)
    expect(PREVIEW).not.toMatch(/\(\w+\)=|\[\(|\bname=|\bvalue=|\bdata-[a-z-]+=/)
  })

  test('the page makes no request and stores nothing', () => {
    expect(SOURCE).not.toMatch(/ApiClient|\bfetch\(|localStorage|sessionStorage|indexedDB|document\.|window\./)
  })

  test('the counted settings do not change', () => {
    expect(LEAVES.filter(l => !l.meta.internal).length).toBe(27)
    expect(LEAVES.some(l => /persona|character|nickname/i.test(l.path))).toBe(false)
  })

  test('no page of its own', () => {
    expect(NAV.some(n => n.id === 'persona')).toBe(false)
  })
})

describe('what it says', () => {
  const NOTES = [...BOT.sharedHints, BOT.mineHint, BOT.rulesHint].join(' ')

  test('the three parts, in order, each saying who it is for', () => {
    expect(BOT.shared).toBe('ตั้งค่ากลาง (owner · มีผลกับทุกคน)')
    expect(BOT.mine).toBe('ของฉัน (คนที่ login · มีผลเฉพาะตัวเอง)')
    expect(BOT.rules).toBe('กฎความปลอดภัย (อ่านอย่างเดียว)')
    expect(PREVIEW.indexOf('t.shared }}')).toBeLessThan(PREVIEW.indexOf('t.mine }}'))
    expect(PREVIEW.indexOf('t.mine }}')).toBeLessThan(PREVIEW.indexOf('t.rules }}'))
  })

  test('every box the outline asks for', () => {
    expect(BOXES.map(b => b.label)).toEqual(['ชื่อบอต', 'บทบาท', 'บุคลิก', 'สไตล์การพูด', 'ตัวอย่างบทสนทนา', 'ข้อความตอนเปิดห้อง', 'ให้บอตเรียกฉันว่า', 'สรรพนามและระดับภาษา', 'เกี่ยวกับฉัน', 'ความยาวคำตอบที่ชอบ'])
  })

  test('what is in a box reads as an example', () => {
    for (const b of BOXES) expect(b.example).toStartWith('ตัวอย่าง')
  })

  test('the honest notes: quota, {{user}}, what works today, who can log in, and what wins', () => {
    expect(NOTES).toContain('ยิ่งยาวยิ่งใช้โควตา')
    expect(NOTES).toContain('{{user}}')
    expect(NOTES).toContain('หน้า Workspace ปุ่ม CLAUDE.md')
    expect(NOTES).toContain('มีเฉพาะ owner ที่ login ได้')
    expect(NOTES).toContain('ยังไม่ได้ออกแบบ')
    expect(NOTES).toContain('กฎความปลอดภัยและการตรวจของระบบชนะการตั้งค่าด้านบนเสมอ')
  })

  test('no counter or number for how long a text may be: nothing has been measured', () => {
    expect(PREVIEW).not.toContain('maxlength')
    expect(`${NOTES} ${BOXES.map(b => b.example).join(' ')}`).not.toMatch(/\d+\s*(ตัวอักษร|tokens?|characters?)/i)
  })
})

describe('whose it is', () => {
  test('a Discord login: the real name of who logged in', () => {
    expect(BOT.mineFor('เจ้าของ')).toBe('ตั้งค่าของ: เจ้าของ')
  })

  test('only the key on this PC counts as nobody: a Discord login from this PC is still that person', () => {
    expect(SOURCE).toContain("this.app.state()!.me.id === 'local'")
    expect(PREVIEW).toContain('keyLogin() ? t.mineKey : t.mineFor(name())')
  })

  test('the key on this PC: says the system does not know who, and that it will need a choice', () => {
    expect(BOT.mineKey).toContain('login ด้วย key')
    expect(BOT.mineKey).toContain('ยังไม่รู้ว่าเป็น Discord คนไหน')
    expect(BOT.mineKey).toContain('ต้องมีตัวเลือก')
  })
})
