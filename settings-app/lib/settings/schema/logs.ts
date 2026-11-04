// How long the bot's tool audit log is kept (ADR-002 owner decision 3, accepted 2026-11-04: 90
// days). The audit lines quote Discord messages, so they are not kept forever. The admin log
// (who changed what in this app) is a separate file and is not touched by this setting.
import { z } from 'zod'
import { m } from '../meta'

const DAYS = 'ต้องเป็น 0 (เก็บตลอด) หรือ 7-365 วัน'

export const Logs = z.object({
  auditRetentionDays: z.int({ error: DAYS }).min(0, { error: DAYS }).max(365, { error: DAYS })
    .refine(v => v === 0 || v >= 7, { error: DAYS }).default(90).meta(m({
      title: 'อายุเก็บ audit log ของบอต', description: 'ไฟล์ logs/audit-<วันที่>.jsonl ที่เก่ากว่านี้ถูกลบเอง (ตรวจตอนแอปเริ่มและทุกวัน) · 0 = เก็บตลอด · ไม่รวมบันทึกการแก้ค่าของแอป (admin log)',
      group: 'system', scope: 'app', restart: 'live', risk: 'high', store: 'config', unit: 'วัน', since: '0.5.0',
      confirm: 'ไฟล์ audit log ที่เก่ากว่าค่านี้จะถูกลบทันทีและกู้คืนไม่ได้ ยืนยันหรือไม่',
    })),
})
