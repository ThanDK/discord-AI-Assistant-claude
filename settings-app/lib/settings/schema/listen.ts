// "/active" listen windows (lib/listen.ts) and the defaults new channels get.
import { z } from 'zod'
import { m } from '../meta'

const minutes = (what: string) => z.int({ error: `${what} ต้องเป็น 1-480 นาที` }).min(1, { error: `${what} ต้องเป็น 1-480 นาที` }).max(480, { error: `${what} ต้องเป็น 1-480 นาที` })

export const Listen = z.object({
  defaultMinutes: minutes('เวลาเปิดห้อง').default(60).meta(m({
    title: 'เวลาเปิดห้องเริ่มต้น', description: 'สั่ง /on โดยไม่ใส่ minutes บอตเปิดในห้องนั้นกี่นาที · ใช้ค่านี้ทุกห้อง',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'นาที', internal: true, since: '0.6.0',
  })),
  pollSeconds: z.int().min(3).max(30).default(3).meta(m({
    title: 'ความถี่ตรวจคำสั่ง /active', description: 'แอปอ่านข้อความล่าสุดของห้องแบบ "เรียกก่อน + /active" ทุกกี่วินาที · ถี่ = ตอบเร็วแต่เรียก Discord บ่อย',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'วินาที', internal: true, since: '0.5.0',
  })),
  activeDefault: minutes('เวลาฟังเริ่มต้น').default(15).meta(m({
    title: 'เวลาฟังเริ่มต้น (ห้องใหม่)', description: 'พิมพ์ /active โดยไม่ใส่ตัวเลข บอตฟังกี่นาที · ห้องที่ตั้งเวลาเองไว้แล้วไม่เปลี่ยน',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'นาที', internal: true, since: '0.5.0',
  })),
  activeMax: minutes('เวลาฟังสูงสุด').default(120).meta(m({
    title: 'เวลาฟังสูงสุด (ห้องใหม่)', description: 'เพดานของ /active <นาที> · ฟังนาน = กินโควตามาก',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', unit: 'นาที', internal: true, since: '0.5.0',
  })),
}).superRefine((l, ctx) => {
  if (l.activeDefault > l.activeMax) ctx.addIssue({ code: 'custom', message: 'เวลาฟังเริ่มต้นต้องไม่เกินเวลาสูงสุด', path: ['activeDefault'] })
})
