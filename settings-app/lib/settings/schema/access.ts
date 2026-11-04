// The documented keys of the official plugin's access.json that are plain settings. The plugin
// re-reads the file on every message, so these apply at once. allowFrom, groups and pending have
// their own routes (users, channels, pairing) and are not edited through here.
import { z } from 'zod'
import { m } from '../meta'

export const Access = z.object({
  dmPolicy: z.enum(['allowlist', 'pairing', 'disabled']).default('pairing').meta(m({
    title: 'นโยบาย DM', description: 'ใครส่ง DM ถึงบอตได้ (ค่าเริ่มต้นของ plugin คือ pairing)',
    scope: 'app', restart: 'live', risk: 'medium', store: 'access', at: 'dmPolicy', since: '0.1.0',
    options: {
      allowlist: { label: 'เฉพาะรายชื่อ', help: 'คุยได้เฉพาะคนในรายชื่อ คนอื่นที่ DM มาบอตจะเงียบใส่ (แนะนำ)' },
      pairing: { label: 'เปิดรับคำขอจับคู่', help: 'ใครที่อยู่เซิร์ฟเวอร์เดียวกันก็ DM ขอรหัสจับคู่ได้ ใช้ชั่วคราวตอนเพิ่มคน', risk: 'high', confirm: 'คนแปลกหน้าในเซิร์ฟเวอร์จะ DM ขอรหัสจับคู่ได้ ยืนยันหรือไม่' },
      // The plugin still relays permission prompts to the DM allowlist in this mode
      // (docs/research/settings-catalogue.md A4.2): a full stop is stopping the bot.
      disabled: { label: 'ปิดรับข้อความ', help: 'บอตทิ้งทุกข้อความทั้ง DM และในห้อง แต่ปุ่มอนุมัติเครื่องมือยังส่งถึงคนในรายชื่อ DM · หยุดทุกอย่างจริง = ปิดบอต' },
    },
  })),
})

export const Delivery = z.object({
  ackReaction: z.string().trim().max(64, { error: 'อีโมจิยาวเกินไป' }).default('').meta(m({
    title: 'อีโมจิรับทราบ', description: 'บอตกดอีโมจินี้ใต้ข้อความทันทีที่ได้รับ · เว้นว่าง = ไม่ใช้',
    scope: 'app', restart: 'live', risk: 'low', store: 'access', at: 'ackReaction', emptyUnset: true, since: '0.2.0',
  })),
  replyToMode: z.enum(['first', 'all', 'off']).default('first').meta(m({
    title: 'ตอบแบบอ้างอิงข้อความเดิม', description: 'ข้อความที่บอตแบ่งส่งส่วนไหนอ้างอิงข้อความต้นทาง',
    scope: 'app', restart: 'live', risk: 'low', store: 'access', at: 'replyToMode', since: '0.2.0',
    options: { first: { label: 'เฉพาะข้อความแรก' }, all: { label: 'ทุกข้อความที่แบ่งส่ง' }, off: { label: 'ไม่อ้างอิง' } },
  })),
  textChunkLimit: z.int({ error: 'ความยาวต่อข้อความต้องอยู่ระหว่าง 200-2000' }).min(200, { error: 'ความยาวต่อข้อความต้องอยู่ระหว่าง 200-2000' })
    .max(2000, { error: 'ความยาวต่อข้อความต้องอยู่ระหว่าง 200-2000' }).default(2000).meta(m({
      title: 'ความยาวต่อข้อความ', description: 'ข้อความที่ยาวกว่านี้ถูกแบ่งส่ง (Discord รับได้ไม่เกิน 2000 ตัวอักษร)',
      scope: 'app', restart: 'live', risk: 'low', store: 'access', at: 'textChunkLimit', unit: 'ตัวอักษร', since: '0.2.0',
    })),
  chunkMode: z.enum(['length', 'newline']).default('length').meta(m({
    title: 'วิธีแบ่งข้อความยาว', description: 'แบ่งตามความยาวพอดี หรือพยายามแบ่งที่ย่อหน้า',
    scope: 'app', restart: 'live', risk: 'low', store: 'access', at: 'chunkMode', since: '0.2.0',
    options: { length: { label: 'ตามความยาว' }, newline: { label: 'ตามย่อหน้า' } },
  })),
})
