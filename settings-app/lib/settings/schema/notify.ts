// Which DMs owners get. Login links an owner asks for are always sent.
import { z } from 'zod'
import { m } from '../meta'

export const Notify = z.object({
  online: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อบอตออนไลน์', description: 'DM ถึง owner ทุกคนเมื่อบอตเริ่มหรือรีสตาร์ต พร้อมลิงก์เข้าแอป (Funnel ถ้าเปิดอยู่ ไม่อย่างนั้น Cloudflare · ถ้าปิดทั้งคู่ ลิงก์ใช้ได้เฉพาะบนคอม) · ไม่เกิน 6 ครั้ง/ชม. · ต้องเปิด hook "แจ้ง owner" ที่หน้าสิทธิ์ด้วย',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.online', since: '0.3.0',
  })),
  offline: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อบอตออฟไลน์', description: 'ส่งเฉพาะเมื่อสั่งปิดหรือรีสตาร์ตจากแอปหรือสคริปต์ · บอตค้างหรือปิดหน้าต่างเองจะไม่แจ้ง · ไม่เกิน 6 ครั้ง/ชม. · ต้องเปิด hook "แจ้ง owner" ด้วย',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.offline', since: '0.3.0',
  })),
  url: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อที่อยู่สาธารณะเปลี่ยน', description: 'DM ถึง owner ทุกคนเมื่อ Cloudflare tunnel ได้ที่อยู่ใหม่ (เช่น หลังรีบูตคอม) ไม่เกิน 6 ครั้ง/ชม. · ถ้าปิด คุณจะไม่รู้ที่อยู่ใหม่จนกว่าจะเปิดแอปบนคอมหรือเข้าทาง Funnel',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.url', since: '0.3.0',
  })),
})
