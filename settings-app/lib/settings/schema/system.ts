// Timeouts and caches of the app itself. Each one trades freshness for fewer PowerShell or
// Discord calls; none of them is a security limit.
import { z } from 'zod'
import { m } from '../meta'

const seconds = (min: number, max: number, def: number, title: string, description: string, unit = 'วินาที') =>
  z.int().min(min).max(max).default(def).meta(m({ title, description, scope: 'app', restart: 'live', risk: 'low', store: 'config', unit, internal: true, since: '0.5.0' }))

export const System = z.object({
  settingsPort: z.int().min(1024).max(65535).default(7878).meta(m({
    title: 'พอร์ตของแอปตั้งค่า', description: 'แอปฟังที่ 127.0.0.1:<พอร์ต> (Funnel ใช้พอร์ตถัดไป)',
    scope: 'app', restart: 'app', risk: 'critical', store: 'config', at: 'settingsPort', legacy: true, internal: true, since: '0.1.0',
    // The script, hooks/notify.ts and the Discord redirect URI hold the port too (catalogue B5.1).
    locked: 'ยังแก้ไม่ได้: สคริปต์ของบอต ตัวส่งแจ้งเตือน และ redirect ของ Discord ใช้พอร์ตนี้ร่วมกัน',
  })),
  statusCacheSec: seconds(2, 60, 8, 'ใช้สถานะบอตซ้ำได้นาน', 'สถานะบอตอ่านผ่าน PowerShell + WMI ทุกแท็บที่เปิดใช้ผลเดียวกันภายในเวลานี้'),
  scriptTimeoutSec: seconds(30, 300, 60, 'เวลารอสคริปต์จัดการบอต', 'คำสั่งของ discord-bot.ps1 ที่ค้างนานกว่านี้ถูกยกเลิก (ไม่ปล่อยให้ "เปิดบอต" ทำงานทีหลังโดยไม่รู้ตัว)'),
  discordTimeoutSec: seconds(5, 30, 15, 'เวลารอ Discord', 'คำขอไปยัง Discord REST ที่นานกว่านี้ถูกยกเลิก'),
  userCacheMin: seconds(1, 60, 10, 'จำชื่อผู้ใช้ Discord', 'ชื่อและรูปของผู้ใช้ถูกใช้ซ้ำนานเท่านี้ก่อนถาม Discord ใหม่', 'นาที'),
  channelCacheSec: seconds(10, 600, 60, 'จำรายชื่อห้อง', 'รายชื่อห้องของเซิร์ฟเวอร์ถูกใช้ซ้ำนานเท่านี้'),
})
