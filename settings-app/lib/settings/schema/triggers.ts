// How a message wakes the bot in server channels, besides @mention and replies (the plugin's own
// rule). Turned into the plugin's mentionPatterns by applyTriggers() in lib/store.ts, which the
// plugin compiles with new RegExp(pattern, 'i') on every message.
import { z } from 'zod'
import { m } from '../meta'

// Thai and English small talk: a pattern that matches all of these wakes the bot on ordinary chat.
const CHATTER = ['a', 'ก', 'ok', 'สวัสดีครับ วันนี้เป็นไงบ้าง', 'hello how are you']

// Why a custom pattern is refused, or null. The plugin has no timeout on these, so a pattern that
// can backtrack forever hangs its message loop, and one that matches everything burns quota.
export function badPattern(p: string): string | null {
  let re: RegExp
  try { re = new RegExp(p, 'i') } catch { return `regex ไม่ถูกต้อง: ${p}` }
  if (re.test('') || CHATTER.every(s => re.test(s))) return `regex นี้ตรงกับข้อความทั่วไปแทบทุกข้อความ บอตจะตื่นตลอดและกินโควตา: ${p}`
  // Nested quantifiers like (a+)+ can hang the plugin's message loop on a crafted message.
  if (/\([^)]*[+*][^)]*\)[+*{]/.test(p)) return `regex นี้มี quantifier ซ้อนกัน (เสี่ยงค้าง): ${p}`
  return null
}

const unique = (list: string[]) => new Set(list).size === list.length

export const Triggers = z.object({
  slash: z.boolean().default(false).meta(m({
    title: 'คำสั่งขึ้นต้นด้วย /', description: 'ข้อความที่ขึ้นต้นด้วย / (เช่น /progress-record) ปลุกบอตได้โดยไม่ต้อง @mention',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'triggers.slash', since: '0.2.0',
  })),
  bang: z.boolean().default(false).meta(m({
    title: 'คำสั่งขึ้นต้นด้วย !', description: 'ข้อความที่ขึ้นต้นด้วย ! ปลุกบอตได้โดยไม่ต้อง @mention',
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
      scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'triggers.custom', widget: 'regex-list', since: '0.2.0',
    })),
})
