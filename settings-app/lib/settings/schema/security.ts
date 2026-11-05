// Login lifetimes and rate limits (lib/auth.ts, server.ts). Tighten-only: each maximum is the
// value the app has always used, so an owner can make them stricter but never looser.
import { z } from 'zod'
import { m } from '../meta'

const limit = (max: number, title: string, description: string) => z.int().min(1).max(max).default(max).meta(m({
  title, description, scope: 'app', restart: 'live', risk: 'low', store: 'config', tightenOnly: true, internal: true, since: '0.5.0',
}))

export const Security = z.object({
  sessionTtlDays: z.int().min(1).max(7).default(7).meta(m({
    title: 'อายุ session สูงสุด', description: 'หลัง login นานเท่านี้ต้อง login ใหม่ แม้ใช้งานอยู่ (ลดลงแล้วมีผลกับการเข้าสู่ระบบเดิมด้วย)',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', unit: 'วัน', tightenOnly: true, internal: true, since: '0.5.0',
  })),
  idleTtlHours: z.int().min(1).max(72).default(72).meta(m({
    title: 'ออกจากระบบเมื่อไม่ได้ใช้', description: 'การเข้าสู่ระบบที่ไม่มีการใช้งานนานเท่านี้หมดอายุ',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', unit: 'ชั่วโมง', tightenOnly: true, internal: true, since: '0.5.0',
  })),
  loginLinkMinutes: z.int().min(5).max(15).default(15).meta(m({
    title: 'อายุลิงก์ login ทาง DM', description: 'ลิงก์ใช้ครั้งเดียวที่ส่งทาง DM ใช้ได้นานเท่านี้',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', unit: 'นาที', tightenOnly: true, internal: true, since: '0.5.0',
  })),
  rateLimits: z.object({
    oauthPerIp: limit(20, 'Login with Discord ต่อ IP', 'ครั้งต่อ 10 นาที'),
    linkPerIp: limit(30, 'เปิดลิงก์ login ต่อ IP', 'ครั้งต่อ 10 นาที'),
    keyPerIp: limit(20, 'ลอง key ของเครื่อง ต่อ IP', 'ครั้งต่อ 10 นาที'),
    dmPerIp: limit(5, 'ขอลิงก์ login ทาง DM ต่อ IP', 'ครั้งต่อ 10 นาที'),
    dmPerOwner: limit(3, 'ลิงก์ login ทาง DM ต่อ owner', 'ครั้งต่อ 10 นาที (กันการส่ง DM รัว ๆ ถึงคนเดียว)'),
    notifyPerHour: limit(6, 'DM ออนไลน์/ออฟไลน์', 'ครั้งต่อชั่วโมงต่อชนิด (กันบอตที่รีสตาร์ตวนส่ง DM ไม่หยุด)'),
    notifyUrlPerHour: limit(6, 'DM ที่อยู่สาธารณะใหม่', 'ครั้งต่อชั่วโมง'),
  }),
}).superRefine((s, ctx) => {
  // A save that breaks this is refused. A file that breaks it is repaired by lowering the leaf
  // the rule names (idle, the stricter direction) and nothing else in the section
  // (service.ts parseRepaired); lib/auth.ts also caps idle by the session lifetime where it is used.
  if (s.idleTtlHours > s.sessionTtlDays * 24) ctx.addIssue({ code: 'custom', message: 'เวลาออกจากระบบเมื่อไม่ได้ใช้ต้องไม่เกินอายุ session สูงสุด', path: ['idleTtlHours'] })
})
