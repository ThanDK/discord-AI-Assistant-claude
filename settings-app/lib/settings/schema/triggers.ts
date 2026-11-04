// How a message wakes the bot in server channels, besides @mention and replies (the plugin's own
// rule). Turned into the plugin's mentionPatterns by applyTriggers() in lib/store.ts, which the
// plugin compiles with new RegExp(pattern, 'i') on every message.
import { z } from 'zod'
import { m } from '../meta'

// Custom triggers are a small subset of regex that is safe by construction (audit E-2, E-3; a
// check against sample sentences was bypassed by `..` and by one more group level):
//   literal text (letters, digits, Thai, spaces, \-escaped punctuation), the anchors ^ $ \b,
//   \s, `?` after a single character or \s, and `|` between alternatives, also inside one
//   level of (?:...).
// Without other quantifiers, classes or nesting a pattern can't backtrack for long (the plugin
// runs it on every message with no timeout), and requiring 3 fixed non-space characters in
// every alternative keeps it from matching ordinary chat.
const META = new Set([...'.*+{}[]()|^$?\\'])
const MIN_LITERALS = 3

// The fewest fixed characters any match must contain, or why the pattern is outside the subset.
function minLiterals(p: string): number | string {
  let i = 0
  const alt = (inGroup: boolean): number | string => {
    let best = Infinity
    for (;;) {
      let count = 0
      while (i < p.length && p[i] !== '|' && p[i] !== ')') {
        const c = p[i]
        let lit = 0
        if (c === '^' || c === '$') i++
        else if (c === '(') {
          if (inGroup) return 'ใช้กลุ่มซ้อนกันไม่ได้'
          if (p.slice(i, i + 3) !== '(?:') return 'ใช้ได้เฉพาะกลุ่มแบบ (?:...)'
          i += 3
          const inner = alt(true)
          if (typeof inner === 'string') return inner
          if (p[i] !== ')') return 'วงเล็บไม่ครบ'
          i++
          if (p[i] === '?' || p[i] === '*' || p[i] === '+' || p[i] === '{') return 'ใส่ตัวคูณหลังกลุ่มไม่ได้'
          count += inner
          continue
        } else if (c === '\\') {
          const n = p[i + 1]
          if (n === undefined) return 'มี \\ เกินมาท้ายสุด'
          if (n === 'b') { i += 2; continue }
          if (n === 's') { i += 2; if (p[i] === '?') i++; continue }
          if (/[A-Za-z0-9]/.test(n)) return `ใช้ \\${n} ไม่ได้ (ใช้ได้แค่ \\b และ \\s)`
          lit = 1
          i += 2
        } else if (META.has(c)) {
          return `ใช้ ${c} ไม่ได้ในตำแหน่งนี้ (ห้าม . * + {} [] และตัวคูณอื่น)`
        } else {
          lit = /\s/.test(c) ? 0 : 1
          i++
        }
        if (p[i] === '?') { lit = 0; i++ }
        if (p[i] === '*' || p[i] === '+' || p[i] === '{') return `ใช้ ${p[i]} ไม่ได้ (ใช้ได้แค่ ? หลังตัวอักษรเดียว)`
        count += lit
      }
      best = Math.min(best, count)
      if (p[i] !== '|') return best
      i++
    }
  }
  const n = alt(false)
  if (typeof n === 'string') return n
  return i < p.length ? 'วงเล็บปิดเกินมา' : n
}

// Why a custom pattern is refused, or null.
export function badPattern(p: string): string | null {
  try { new RegExp(p, 'i') } catch { return `regex ไม่ถูกต้อง: ${p}` }
  const n = minLiterals(p)
  if (typeof n === 'string') return `${n}: ${p}`
  if (n < MIN_LITERALS) return `ทุกทางเลือกต้องมีตัวอักษรตายตัวอย่างน้อย ${MIN_LITERALS} ตัว ไม่อย่างนั้นบอตจะตื่นกับข้อความทั่วไปและกินโควตา: ${p}`
  return null
}

const unique = (list: string[]) => new Set(list).size === list.length

export const Triggers = z.object({
  slash: z.boolean().default(false).meta(m({
    title: 'คำสั่งขึ้นต้นด้วย /', description: 'ข้อความที่ขึ้นต้นด้วย / (เช่น /status) ปลุกบอตได้โดยไม่ต้อง @mention · คำสั่งทีม เช่น /progress-record ยังไม่เปิดใช้ · ถ้าเปิดไว้ /active และ /quiet ก็ปลุกบอตด้วย 1 ครั้ง (กินโควตา)',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'triggers.slash', since: '0.2.0',
  })),
  bang: z.boolean().default(false).meta(m({
    title: 'คำสั่งขึ้นต้นด้วย !', description: 'ข้อความที่ขึ้นต้นด้วย ! ปลุกบอตได้โดยไม่ต้อง @mention และไม่ชนกับเมนูคำสั่งของ Discord · ถ้าเปิดไว้ !active และ !quiet ก็ปลุกบอตด้วย 1 ครั้ง',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'triggers.bang', since: '0.2.0',
  })),
  keywords: z.array(z.string().trim()
    .min(2, { error: 'คำเรียกสั้นเกินไป (บอตจะตื่นทุกข้อความที่มีคำนี้)' })
    .max(80, { error: 'คำเรียกยาวเกินไป' }))
    .max(10, { error: 'คำเรียกได้ไม่เกิน 10 รายการ' })
    .refine(unique, { error: 'มีคำเรียกซ้ำกัน' })
    .default([]).meta(m({
      title: 'คำเรียกบอต', description: 'ข้อความที่มีคำเหล่านี้ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) ปลุกบอต · คำสั้นทำให้บอตตื่นบ่อยและกินโควตา',
      scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'triggers.keywords', widget: 'list', since: '0.2.0',
    })),
  custom: z.array(z.string().trim().min(1).max(80, { error: 'regex ยาวเกินไป' }))
    .max(10, { error: 'regex ได้ไม่เกิน 10 รายการ' })
    .refine(unique, { error: 'มี regex ซ้ำกัน' })
    .superRefine((list, ctx) => {
      for (const [i, p] of list.entries()) {
        const why = badPattern(p)
        if (why) ctx.addIssue({ code: 'custom', message: why, path: [i] })
      }
    })
    .default([]).meta(m({
      title: 'regex เพิ่มเติม', description: 'สำหรับผู้ใช้ขั้นสูง: รูปแบบ regex (ไม่สนตัวพิมพ์) ที่ปลุกบอต',
      scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'triggers.custom', widget: 'regex-list', internal: true, since: '0.2.0',
    })),
})
