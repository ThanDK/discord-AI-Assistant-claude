// How long the bot's tool audit log is kept (ADR-002 owner decision 3, accepted 2026-11-04: 90
// days). The audit lines quote Discord messages, so they are not kept forever. The admin log
// (who changed what in this app) is a separate file and is not touched by this setting.
// The app's own log (devlog, lib/devlog.ts, ROADMAP 1.1): its debug mode, retention and size cap.
import { z } from 'zod'
import { m } from '../meta'

const DAYS = 'ต้องเป็น 0 (เก็บตลอด) หรือ 7-365 วัน'
const DEVLOG = { group: 'devlog', scope: 'app', restart: 'live', store: 'config', since: '0.5.0' } as const

export const Logs = z.object({
  auditRetentionDays: z.int({ error: DAYS }).min(0, { error: DAYS }).max(365, { error: DAYS })
    .refine(v => v === 0 || v >= 7, { error: DAYS }).default(90).meta(m({
      title: 'อายุเก็บ audit log ของบอต', description: 'ไฟล์ logs/audit-<วันที่>.jsonl ที่เก่ากว่านี้ถูกลบเอง (ตรวจตอนแอปเริ่มและทุกวัน) · 0 = เก็บตลอด · ไม่รวมบันทึกการแก้ค่าของแอป (admin log)',
      group: 'system', scope: 'app', restart: 'live', risk: 'high', store: 'config', unit: 'วัน', internal: true, since: '0.5.0',
      confirm: 'ไฟล์ audit log ที่เก่ากว่าค่านี้จะถูกลบทันทีและกู้คืนไม่ได้ ยืนยันหรือไม่',
    })),
  // Turning it on is critical (this PC only, confirmed); turning it off is a downgrade (rank)
  // and so allowed from anywhere with no question. It closes by itself after debugHours.
  debug: z.boolean().default(false).meta(m({
    title: 'โหมด debug ของแอป', description: 'บันทึกละเอียดทุก request, การเรียก Discord, สคริปต์ และการเขียนค่าตั้ง ลง logs/app-<วันที่>.jsonl (ไม่บันทึก token, cookie, key, ลิงก์ login หรือข้อความ Discord) · ปิดเองเมื่อครบเวลาด้านล่าง · เปิดได้เฉพาะบนคอมที่รันบอต',
    ...DEVLOG, risk: 'low',
    options: {
      true: { label: 'เปิด', rank: 1, risk: 'critical', confirm: 'เปิดโหมด debug: แอปจะบันทึกรายละเอียดทุกคำขอ (ไม่รวมความลับ) จนครบเวลาที่ตั้งไว้แล้วปิดเอง ยืนยันหรือไม่' },
      false: { label: 'ปิด', rank: 0 },
    },
  })),
  debugHours: z.int().min(1).max(24).default(4).meta(m({
    title: 'ปิดโหมด debug เองหลัง', description: 'นับจากตอนเปิด · ค่าใหม่มีผลตอนเปิดครั้งถัดไป (รีสตาร์ตแอปไม่ต่อเวลาให้)',
    ...DEVLOG, risk: 'low', unit: 'ชั่วโมง', internal: true,
  })),
  devlogRetentionDays: z.int().min(1).max(90).default(14).meta(m({
    title: 'อายุเก็บ devlog', description: 'ไฟล์ logs/app-<วันที่>.jsonl ที่เก่ากว่านี้ถูกลบเอง (ตรวจตอนแอปเริ่มและทุกวัน)',
    ...DEVLOG, risk: 'high', unit: 'วัน', internal: true,
    confirm: 'ไฟล์ devlog ที่เก่ากว่าค่านี้จะถูกลบทันทีและกู้คืนไม่ได้ ยืนยันหรือไม่',
  })),
  devlogMaxMb: z.int().min(1).max(100).default(20).meta(m({
    title: 'ขนาด devlog สูงสุดต่อวัน', description: 'เกินแล้วหยุดบันทึกระดับ debug/info ของวันนั้น (warn/error ยังบันทึกต่ออีกเล็กน้อย)',
    ...DEVLOG, risk: 'low', unit: 'MB', internal: true,
  })),
})
