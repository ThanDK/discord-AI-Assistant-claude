// The one schema of every setting (docs/ADR-002). A new setting is one entry in one of these
// sections: validation, default, Thai label, risk and restart class all come from it, and the
// page renders it from GET /api/schema without a UI change. Pure: no file access.
import { z } from 'zod'
import { Bot } from './bot'
import { Access, Delivery } from './access'
import { Triggers } from './triggers'
import { Listen } from './listen'
import { Notify } from './notify'
import { Remote } from './remote'
import { Security } from './security'
import { System } from './system'
import { Workspace } from './workspace'
import { Logs } from './logs'
import { Director } from './director'

// Ordered as the page shows them.
export const GROUPS = [
  { id: 'bot', title: 'บอต', description: 'โมเดล ระดับความคิด และการอนุมัติของ session หลัก' },
  { id: 'access', title: 'DM', description: 'ใครคุยกับบอตทาง DM ได้' },
  { id: 'delivery', title: 'การส่งข้อความ', description: 'บอตตอบใน Discord อย่างไร' },
  { id: 'triggers', title: 'วิธีเรียกบอต', description: 'อะไรปลุกบอตในห้อง นอกจาก @mention' },
  { id: 'listen', title: 'โหมดฟัง', description: 'คำสั่ง /active และค่าเริ่มต้นของห้องใหม่' },
  { id: 'notify', title: 'การแจ้งเตือนทาง DM', description: 'DM อัตโนมัติถึง owner' },
  { id: 'remote', title: 'เข้าถึงจากทุกที่', description: 'ทางเข้าแอปจากอินเทอร์เน็ต' },
  { id: 'security', title: 'ความปลอดภัย', description: 'อายุการ login และ rate limit (ปรับได้แค่ให้เข้มขึ้น)' },
  { id: 'system', title: 'ระบบ', description: 'เวลารอและการจำค่าของแอป' },
  { id: 'devlog', title: 'บันทึกของแอป (devlog)', description: 'log ของแอปตั้งค่าเอง ใช้หาสาเหตุเมื่อแอปดับหรือทำงานผิด · ดูได้ที่หน้า บันทึก → devlog ของแอป' },
  { id: 'workspace', title: 'Workspace', description: 'โฟลเดอร์ที่ session หลักของบอตทำงาน' },
  { id: 'director', title: 'Director', description: 'repo memory ที่เป็นคิวงานของ worker และที่เก็บรายงาน (ADR-003)' },
  { id: 'workers', title: 'Workers', description: 'คนที่รับงานจาก director ผ่าน Issue ใน repo memory (ADR-003)' },
] as const

export const Root = z.looseObject({
  bot: Bot,
  access: Access,
  delivery: Delivery,
  triggers: Triggers,
  listen: Listen,
  notify: Notify,
  remote: Remote,
  security: Security,
  system: System,
  logs: Logs,
  workspace: Workspace,
  director: Director,
})

export type Settings = z.output<typeof Root>

export { LOCKED } from './locked'
export { Bot, Access, Delivery, Triggers, Listen, Notify, Remote, Security, System, Logs, Workspace, Director }
