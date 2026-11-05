// Which DMs owners get (the first of two layers, docs/ADR-004: off means never sent, on every path:
// lib/notices.ts noticeAllowed). One switch for all owners. Login links an owner asks for are always sent.
import { z } from 'zod'
import { m } from '../meta'

export const Notify = z.object({
  online: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อบอตออนไลน์', description: 'DM ถึง owner ทุกคนเมื่อบอตเริ่มหรือรีสตาร์ต พร้อมลิงก์เข้าแอป (Funnel ถ้าเปิดอยู่ ไม่อย่างนั้น Cloudflare · ถ้าปิดทั้งคู่ ลิงก์ใช้ได้เฉพาะบนคอม) · ไม่เกิน 6 ครั้ง/ชม.',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.online', since: '0.3.0',
  })),
  offline: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อบอตออฟไลน์', description: 'DM ถึง owner ทุกคนเมื่อสั่งปิดหรือรีสตาร์ตจากแอปหรือสคริปต์ ไม่เกิน 6 ครั้ง/ชม. · ถ้าปิดสวิตช์นี้ บอตล่มหรือถูกสั่งปิดแล้วจะไม่มี DM แจ้ง · แม้เปิดไว้ บอตค้างหรือหน้าต่างถูกปิดเองก็ยังไม่แจ้ง',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.offline', since: '0.3.0',
  })),
  url: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อที่อยู่สาธารณะเปลี่ยน', description: 'DM ถึง owner ทุกคนเมื่อ Cloudflare tunnel ได้ที่อยู่ใหม่ (เช่น หลังรีบูตคอม) ไม่เกิน 6 ครั้ง/ชม. · ถ้าปิด คุณจะไม่รู้ที่อยู่ใหม่จนกว่าจะเปิดแอปบนคอมหรือเข้าทาง Funnel',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.url', since: '0.3.0',
  })),
})
