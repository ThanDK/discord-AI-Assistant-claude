// How long /on opens a room when it names no time (docs/ADR-004). One value for every room.
import { z } from 'zod'
import { m } from '../meta'

const MINUTES = 'เวลาเปิดห้องต้องเป็น 1-480 นาที'

export const Listen = z.object({
  defaultMinutes: z.int({ error: MINUTES }).min(1, { error: MINUTES }).max(480, { error: MINUTES }).default(60).meta(m({
    title: 'เวลาเปิดห้องเริ่มต้น', description: 'สั่ง /on โดยไม่ใส่ minutes บอตเปิดในห้องนั้นกี่นาที · ใช้ค่านี้ทุกห้อง',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'นาที', internal: true, since: '0.5.0',
  })),
})
