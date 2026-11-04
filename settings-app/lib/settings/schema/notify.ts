// Which DMs owners get. Login links an owner asks for are always sent.
import { z } from 'zod'
import { m } from '../meta'

export const Notify = z.object({
  online: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อบอตออนไลน์', description: 'DM ถึง owner ทุกคนพร้อมลิงก์เข้าแอปเมื่อบอตเริ่ม',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.online', since: '0.3.0',
  })),
  offline: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อบอตออฟไลน์', description: 'DM ถึง owner ทุกคนเมื่อบอตหยุด',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.offline', since: '0.3.0',
  })),
  url: z.boolean().default(true).meta(m({
    title: 'แจ้งเมื่อที่อยู่สาธารณะเปลี่ยน', description: 'DM ถึง owner ทุกคนเมื่อ Cloudflare tunnel ได้ที่อยู่ใหม่',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', at: 'notify.url', since: '0.3.0',
  })),
})
