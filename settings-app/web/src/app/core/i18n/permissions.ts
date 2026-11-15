// The Thai words of the permissions page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const PERMISSIONS = {
  presets: 'ชุดสิทธิ์สำเร็จรูป', afterRestart: 'มีผลหลังรีสตาร์ต', lists: [{ id: 'allow', label: 'อนุญาต' }, { id: 'ask', label: 'ถามก่อน' }, { id: 'deny', label: 'ห้าม' }],
  askManual: 'ส่งปุ่มอนุมัติไปที่ DM ของทุกคนที่คุย DM ได้ (กดครั้งเดียว = ทำได้เหมือน "อนุญาต")', askDontAsk: 'โหมด "ทำเฉพาะที่อนุญาต" อยู่: กฎนี้ถูกปฏิเสธเหมือน "ห้าม"',
  presetsLead: (ask: string) => `อนุญาต: บอตทำได้ทันทีโดยไม่ถาม · ถามก่อน: ${ask} · ห้าม: บอตทำไม่ได้เลย`,
  custom: 'กฎเพิ่มเติม', customLead: 'รูปแบบเดียวกับ permission ของ Claude Code เช่น Bash(npm test:*) · Read(./docs/**) · WebFetch(domain:github.com) · กฎ "ห้าม" ชนะทุกกฎ',
  everyRole: 'กฎ Bash และ PowerShell ในช่องอนุญาตและถามก่อนใช้ได้กับทุกคนทุก role แอปจึงถามก่อนบันทึก · กฎที่ให้รันอะไรก็ได้ (เช่น Bash(npm:*)) เพิ่มได้เฉพาะบนคอมที่รันบอต',
  reload: 'โหลดค่าล่าสุด',
  addRule: 'เพิ่มกฎ', add: 'เพิ่ม', unsaved: 'สิทธิ์ที่แก้ยังไม่บันทึก', discard: 'ยกเลิก', duplicate: 'มีรายการนี้อยู่แล้ว', tooBroad: 'กว้างเกินไป', save: 'บันทึกสิทธิ์',
  lockTitle: 'การล็อกความปลอดภัย', lockLead: 'บอตรับข้อความจาก Discord จึงถูกล็อกเหล่านี้ไว้เสมอ แอปใส่ค่าซ้ำทุกครั้งที่บันทึก แก้จากหน้านี้ไม่ได้โดยตั้งใจ', locked: 'ล็อกแล้ว', notLocked: 'ยังไม่ล็อก', lockAll: (n: number) => `ล็อกครบ ${n} ข้อ`, lockMissing: (n: number) => `ยังไม่ล็อก ${n} ข้อ`,
  lockItems: [
    { id: 'chromeBlocked', label: 'บอตเข้าถึง Chrome ที่คุณล็อกอินบัญชีไว้ไม่ได้' }, { id: 'connectorsBlocked', label: 'ไม่มี connector จาก claude.ai (เช่น Claude Docs)' },
    { id: 'syncedPluginsBlocked', label: 'ไม่มีปลั๊กอินที่ sync จาก claude.ai (Gmail, Calendar, Slack, Notion …)' }, { id: 'syncedSkillsBlocked', label: 'ไม่มี skills ที่ sync จาก claude.ai' },
    { id: 'readsConfined', label: 'อ่านไฟล์ได้เฉพาะในโฟลเดอร์ของบอตและไฟล์แนบจาก Discord ยกเว้นคนที่มี role ซึ่งเปิดการอ่านไว้' }, { id: 'tokenDenied', label: 'อ่านไฟล์ Bot Token และไฟล์ลับอื่นไม่ได้' },
    { id: 'guardHook', label: 'ด่านตรวจของแอปตรวจทุกเครื่องมือ: ไม่ออกนอกโฟลเดอร์บอต ไม่แก้ตั้งค่าตัวเอง shell ทำได้เฉพาะตามกฎ ถ้าด่านตรวจรันไม่ได้ เครื่องมือทุกตัวจะหยุด' }, { id: 'hooksOn', label: 'ปิดด่านตรวจจากไฟล์ตั้งค่าของผู้ใช้ไม่ได้' },
  ],
  savedOn: 'บันทึกสิทธิ์แล้ว รีสตาร์ตบอตเพื่อให้มีผล', savedOff: 'บันทึกสิทธิ์แล้ว มีผลเมื่อเปิดบอตครั้งถัดไป', noChange: 'บันทึกแล้ว ไม่มีกฎที่เปลี่ยน',
} as const;
