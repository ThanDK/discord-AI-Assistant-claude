// The bot session: model, effort, approval mode. Stored as bot.config.json's top-level keys,
// which discord-bot.ps1 reads when it starts the bot (and re-checks against its own fixed lists).
import { z } from 'zod'
import { m } from '../meta'

// Relative cost per token from the API list prices (2026-10); subscription quota is used up in
// roughly the same proportion. The same hints the page has shown since v0.4.0.
export const MODELS = ['sonnet', 'haiku', 'opus', 'fable'] as const
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
// bypassPermissions, acceptEdits and plan are never offered for a Discord-facing session.
export const PERMISSION_MODES = ['manual', 'dontAsk', 'auto'] as const
export const SESSION_NAME = /^[A-Za-z0-9._-]{1,40}$/

const COST_CONFIRM = 'ค่านี้กินโควตามากกว่าปกติหลายเท่า ทุกข้อความที่ปลุกบอตจะใช้ค่านี้ ยืนยันหรือไม่'

export const Bot = z.object({
  model: z.enum(MODELS).default('sonnet').meta(m({
    title: 'โมเดล', description: 'โมเดลที่ session หลักของบอตใช้ (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'workspace', restart: 'bot', risk: 'medium', store: 'config', at: 'model', legacy: true, since: '0.1.0',
    options: {
      sonnet: { label: 'Sonnet', help: 'สมดุลระหว่างความเร็วกับความฉลาด · กินโควตา 1× (แนะนำ)', cost: 1 },
      haiku: { label: 'Haiku', help: 'เร็วและประหยัดที่สุด · ประมาณ 1/20 ของ Sonnet (เมื่อ context ไม่เกิน 100K token · เกินแล้วประมาณ 1/4)', cost: 0.05 },
      opus: { label: 'Opus', help: 'ฉลาดกว่า เหมาะกับงานวางแผนและวิเคราะห์ · ประมาณ 2× ของ Sonnet', cost: 2, risk: 'high', confirm: COST_CONFIRM },
      fable: { label: 'Fable', help: 'รุ่นสูงสุด คิดตลอดเวลาปิดไม่ได้ · ประมาณ 5× ของ Sonnet', cost: 5, risk: 'high', confirm: COST_CONFIRM },
    },
  })),
  effort: z.enum(EFFORTS).default('medium').meta(m({
    title: 'ระดับความคิด', description: 'ยิ่งสูงยิ่งคิดนานและกินโควตามากขึ้น (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'workspace', restart: 'bot', risk: 'medium', store: 'config', at: 'effort', legacy: true, since: '0.1.0',
    options: {
      low: { label: 'ต่ำ', rank: 1 }, medium: { label: 'กลาง', rank: 2 }, high: { label: 'สูง', rank: 3 },
      xhigh: { label: 'สูงมาก', rank: 4, risk: 'high', confirm: COST_CONFIRM },
      max: { label: 'สูงสุด', rank: 5, risk: 'high', confirm: COST_CONFIRM },
    },
  })),
  permissionMode: z.enum(PERMISSION_MODES).default('manual').meta(m({
    title: 'โหมดอนุมัติ', description: 'บอตทำอะไรได้เองเมื่อเจอเครื่องมือที่ไม่ได้อนุญาตไว้ (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'workspace', restart: 'bot', risk: 'medium', store: 'config', at: 'permissionMode', legacy: true, since: '0.1.0',
    options: {
      manual: { label: 'ถามก่อนทุกครั้ง', help: 'ส่งปุ่มอนุญาต/ปฏิเสธไปที่ DM ของทุกคนที่คุยกับบอตทาง DM ได้ · คำสั่ง shell นอกกฎถูก hook กันไว้เสมอ' },
      dontAsk: { label: 'ทำเฉพาะที่อนุญาต', help: 'ไม่ถามเลย อะไรนอกรายการอนุญาตถูกปฏิเสธทันที' },
      auto: { label: 'ให้ AI ตัดสินเอง', help: 'ตัวจัดประเภทของ Claude ตัดสินเองและใช้โควตาเพิ่ม ไม่แนะนำสำหรับบอตที่รับคำสั่งจาก Discord', risk: 'high', confirm: 'โหมดนี้ให้ตัวจัดประเภทตัดสินแทนคน และใช้โควตาเพิ่มทุกครั้งที่ตัดสิน ยืนยันหรือไม่' },
    },
  })),
  sessionName: z.string().regex(SESSION_NAME, { error: 'ชื่อเซสชันใช้ได้เฉพาะ A-Z, 0-9, . _ - (ไม่เกิน 40 ตัว)' }).default('discord-coordinator').meta(m({
    title: 'ชื่อเซสชัน', description: 'ชื่อที่ Claude Code แสดงสำหรับ session ของบอต',
    scope: 'workspace', restart: 'bot', risk: 'low', store: 'config', at: 'sessionName', legacy: true, since: '0.1.0',
  })),
  autoStartBot: z.boolean().default(false).meta(m({
    title: 'เปิดบอตเองเมื่อเปิดคอม', description: 'เมื่อแอปเริ่มพร้อม Windows ให้เปิดบอตด้วย (การเปิดบอตส่ง DM "ออนไลน์" ถึง owner)',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'autoStartBot', legacy: true, since: '0.2.0',
  })),
})
