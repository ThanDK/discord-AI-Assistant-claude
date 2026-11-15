// The Thai words of the workspaces page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const WORKSPACES = {
  title: 'โฟลเดอร์ทั้งหมด', more: 'เพิ่มเติม', createTitle: 'สร้าง workspace ใหม่', createLead: 'แอปสร้างโฟลเดอร์ใหม่เอง (ไม่มีการพิมพ์ path) พร้อม CLAUDE.md, settings.json ที่ล็อกครบ และด่านตรวจของ workspace นั้น · บอตยังทำงานที่เดิมจนกว่าจะสลับ',
  id: 'ชื่อ (a-z, 0-9, -)', idExample: 'เช่น blender', label: 'ชื่อที่แสดง', labelExample: 'เช่น งาน Blender', template: 'แบบเริ่มต้น', create: 'สร้าง',
  templates: [{ id: 'blank', label: 'ว่าง' }, { id: 'coordinator', label: 'สำเนาของ coordinator (คำสั่ง บทบาท และสิทธิ์)' }, { id: 'blender', label: 'งาน Blender (ยังไม่มีเครื่องมือ Blender)' }],
  invalid: 'โฟลเดอร์ไม่ถูกต้อง', missing: 'ไม่พบโฟลเดอร์', active: 'ใช้อยู่', inRepo: 'อยู่ใน repo', preflight: 'ตรวจความพร้อม', rename: 'เปลี่ยนชื่อ', switch: 'สลับไปใช้', moveOut: 'ย้ายออกจาก repo', remove: 'เอาออก',
  lead: (root: string) => `workspace ใหม่อยู่ใน ${root} · ข้อความที่ส่งมาระหว่างสลับ (ราว 15-60 วินาที) บอตจะไม่เห็น`, readFailed: 'อ่านรายการ workspace ไม่ได้',
  kinds: { switch: 'สลับ workspace', move: 'ย้าย workspace ออกจาก repo', start: 'เปิดบอต', stop: 'ปิดบอต', restart: 'รีสตาร์ตบอต' } as Record<string, string>,
  states: { running: 'กำลังทำ', done: 'สำเร็จ', 'rolled-back': 'ไม่สำเร็จ จึงย้อนกลับแล้ว', failed: 'ไม่สำเร็จ และย้อนกลับไม่ได้: ตรวจบนคอม', interrupted: 'ค้างอยู่ (แอปหยุดระหว่างทำ)' } as Record<string, string>,
  steps: { stop: 'หยุดบอต (ไม่แจ้ง owner)', flip: 'เปลี่ยน workspace ที่ใช้', generate: 'สร้างไฟล์ของบอตและตรวจ lockdown', 'guard-check': 'ตรวจว่าด่านตรวจทำงาน', launch: 'เตรียมการเปิด', start: 'เปิดบอต', verify: 'รอ Discord server ของบอตขึ้น', copy: 'คัดลอกโฟลเดอร์', check: 'ตรวจโฟลเดอร์ใหม่', 'remove-copy': 'ลบสำเนาที่คัดลอกไว้' } as Record<string, string>,
  rollback: (s: string) => `ย้อนกลับ: ${s}`, stepsTitle: (n: number) => `ขั้นตอน (${n})`, limit: (left: number, max: number) => `สลับหรือย้ายได้อีก ${left} จาก ${max} ครั้งในชั่วโมงนี้`,
  goOn: (to: string) => `ทำต่อ (ไป ${to})`, goBack: (from: string) => `ย้อนกลับ${from ? ` (ไป ${from})` : ''}`, dismiss: 'ปิดแจ้งเตือน', dismissed: 'ปิดแจ้งเตือนแล้ว', resolving: 'เริ่มแก้งานที่ค้างแล้ว',
  needId: 'ใส่ชื่อ workspace ก่อน', created: (id: string) => `สร้าง workspace ${id} แล้ว`,
  busyTitle: 'บอตอาจกำลังทำงานอยู่', busyText: (m: string) => `${m} · ถ้าสลับตอนนี้ งานที่ทำค้างอยู่จะหยุดกลางคัน`, busyOk: 'สลับทันที',
  switchTitle: (l: string) => `สลับบอตไปใช้ ${l}?`, switchText: (path: string) => `ถ้าบอตเปิดอยู่: แอปจะหยุดบอต (ไม่ส่ง DM แจ้ง owner) เปลี่ยนไปใช้โฟลเดอร์ ${path} สร้างไฟล์ของบอตใหม่ แล้วเปิดบอตอีกครั้ง ถ้าขั้นไหนไม่สำเร็จจะย้อนกลับไปที่เดิมเอง · ถ้าบอตปิดอยู่: เปลี่ยน workspace อย่างเดียว ใช้ครั้งถัดไปที่เปิดบอต`,
  trust: 'ครั้งแรกที่บอตใช้โฟลเดอร์นี้ Claude Code ต้อง trust ก่อน: ปิดบอต แล้วที่คอมที่รันบอต ดับเบิลคลิก setup-trust.cmd เลือก workspace นี้ กดยอมรับ แล้วพิมพ์ /exit · อย่าเปิด claude ในโฟลเดอร์นี้เอง: จะต่อ Discord ด้วย token ของบอตซ้ำอีกตัว · ถ้ายังไม่ได้ trust บอตจะไม่ขึ้นและการสลับย้อนกลับเอง', resume: 'ทำต่อจากรอบการทำงานล่าสุดของ workspace นี้ (ถ้ายังใหม่และไม่ใหญ่เกินไป)', switchOk: 'สลับ', switching: (id: string) => `เริ่มสลับไป ${id} แล้ว`,
  moveTitle: (l: string) => `ย้าย ${l} ออกจาก repo?`, moveText: (path: string, root: string, id: string) => `ปิดบอตก่อน · แอปคัดลอกโฟลเดอร์ ${path} ทั้งหมดไปที่ ${root}\\${id} แล้วให้ workspace นี้ใช้โฟลเดอร์ใหม่ (โฟลเดอร์เดิมยังอยู่ ไม่ถูกลบ) · ก่อนเปิดบอตครั้งถัดไป ต้อง trust โฟลเดอร์ใหม่ด้วย setup-trust.cmd ที่คอมที่รันบอต (อย่าเปิด claude ในโฟลเดอร์เอง) · หลังย้าย CLAUDE.md ของ workspace นี้แก้ได้ในแอป และไม่ตาม bot/CLAUDE.md ใน git อีก`, moveOk: 'ย้าย', moving: (id: string) => `เริ่มย้าย ${id} แล้ว`,
  mdTitle: (l: string) => `CLAUDE.md · ${l}`, mdHelp: (kb: number) => `คำสั่งประจำของบอตใน workspace นี้ (ไม่เกิน ${kb} KB) · ห้ามใส่ลิงก์เข้าระบบ key หรือ token: บอตอ่านไฟล์นี้และอาจยกไปตอบใน Discord`, mdReadonly: 'CLAUDE.md ของ workspace ใน bot/ อยู่ใน git: แก้ผ่าน commit จึงดูได้อย่างเดียว', mdSaved: 'บันทึก CLAUDE.md แล้ว (มีผลกับบอตเมื่อเริ่มรอบการทำงานใหม่ใน workspace นี้)',
  preflightTitle: (l: string) => `ความพร้อม · ${l}`, ready: 'พร้อมสำหรับการสลับ (ข้อที่มีเครื่องหมาย i แอปตรวจเองไม่ได้)', notReady: 'ยังไม่พร้อม: ดูข้อที่มีเครื่องหมายเตือน',
  renameTitle: (id: string) => `เปลี่ยนชื่อที่แสดง · ${id}`, removeTitle: (l: string) => `เอา ${l} ออกจากรายการ?`, removeText: (path: string) => `โฟลเดอร์ ${path} และไฟล์ข้างในยังอยู่ (ลบเองได้ภายหลัง) · กฎของด่านตรวจของ workspace นี้ถูกลบ`, removed: (id: string, path: string) => `เอา ${id} ออกแล้ว · โฟลเดอร์ยังอยู่ที่ ${path}`,
  save: 'บันทึก', checkOk: 'ผ่าน', checkBad: 'ไม่ผ่าน', checkInfo: 'ตรวจเอง',
} as const;
