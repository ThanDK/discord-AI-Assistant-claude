// The Thai words of the people page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).
import { GROUP_TEXT } from './roles';

export const PEOPLE = {
  pendingTitle: 'คำขอจับคู่รออนุมัติ', noName: 'ไม่พบชื่อ',
  pendingLead: 'ใครก็สร้างคำขอได้แค่ส่ง DM หาบอต · ให้เจ้าตัวบอกรหัสที่บอตตอบเขาทางช่องทางอื่น แล้วตรวจว่าตรงกับรหัสและ ID ที่นี่ (ชื่อที่แสดงตั้งซ้ำกับคนอื่นได้) · คำขอหมดอายุใน 1 ชม.',
  codeLine: (id: string, code: string, age: number) => `${id} · รหัส ${code} · ${age} นาทีที่แล้ว`, deny: 'ปฏิเสธ', approve: 'อนุมัติ',
  users: 'ผู้ใช้', add: 'เพิ่มผู้ใช้', you: 'คุณ', unset: 'ยังไม่ตั้งบทบาท', canApprove: 'กดอนุมัติได้', dmOff: 'ปิด DM', rooms: (n: number) => `${n} ห้อง`, topics: (n: number) => `${n} หัวข้อ`,
  // ADR-020 C2: a list of a person's own, which the bot reads before the role's, and the way back to the role.
  ownCommands: 'คำสั่งเฉพาะคน', ownCommandsLine: (list: string) => `ใช้แทนคำสั่งของ role: ${list}`, ownNone: 'ไม่มีคำสั่งเลย', topicsLine: (list: string) => `คุยได้เฉพาะหัวข้อ: ${list}`,
  useRole: 'ใช้ตาม role', useRoleTitle: 'ใช้คำสั่งตาม role?', useRoleDone: 'ใช้คำสั่งตาม role แล้ว',
  useRoleText: (who: string, role: string) => `${who} จะใช้คำสั่งของ role ${role} แทนรายการเฉพาะคน · มีผลกับข้อความถัดไปของเขา`,
  edit: 'แก้ไข', remove: 'ลบ', none: 'ยังไม่มีผู้ใช้', noneHint: 'กด "เพิ่มผู้ใช้" หรือให้คนนั้น DM หาบอตเพื่อขอคุย',
  addTitle: 'เพิ่มผู้ใช้', editTitle: (n: string) => `แก้ไข ${n}`, idLabel: 'Discord User ID', idPlaceholder: 'ตัวเลข 17-20 หลัก', lookup: 'ตรวจ', found: 'พบผู้ใช้',
  idHelp: 'เปิด Developer Mode ใน Discord (User Settings → Advanced) แล้วคลิกขวาที่ชื่อ → Copy User ID',
  role: 'บทบาท', roles: { owner: 'Owner', dev: 'Dev', viewer: 'Viewer' } as Record<string, string>,
  roleHelp: {
    owner: 'เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง ได้ปุ่มอนุมัติคำสั่งของบอตใน DM',
    // The group's own name, from the Roles page's words: the guard stops a round without it (ADR-020 C3).
    dev: `บอตถูกสั่งให้ทำตามคำสั่งของทีมที่อนุญาต (คุมด้วย AI ไม่ใช่โค้ด) · /progress-record ต้องมีหมวด "${GROUP_TEXT['git.projects'].label}" ใน role ด้วย ไม่งั้น guard หยุดรอบ (ตั้งที่หน้า Roles) · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย`,
    viewer: 'บอตถูกสั่งให้แค่คุยถามตอบและดูสถานะ (คุมด้วย AI: ข้อความแฝงคำสั่งอาจทำให้หลุดได้ สิ่งที่ล็อกจริงคือสิทธิ์และด่านตรวจของแอป) · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
  } as Record<string, string>,
  rolesPage: 'สิทธิ์ที่ปลด guard ตั้งที่หน้า Roles',
  dmLabel: 'คุยทาง DM ได้ (ได้ปุ่มอนุมัติด้วย)',
  dmOnNote: 'คนนี้จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย แยกสองอย่างนี้ไม่ได้ · ถ้าอยากให้แค่คุยกับบอต ปิดข้อนี้แล้วเพิ่มเขาในห้อง',
  dmOffNote: 'คนนี้คุยกับบอตได้ในห้องที่มีชื่อเขา และไม่ได้ปุ่มอนุมัติ', toRooms: 'ไปหน้าห้อง', dmHelp: 'ได้ปุ่มอนุมัติคำสั่งของบอตด้วย (กดให้บอตใช้เครื่องมือบนคอมคุณได้) · เปิดให้เฉพาะคนที่ไว้ใจเท่า owner · owner เปิดไว้เสมอ',
  removeUser: 'ลบผู้ใช้', save: 'บันทึก', customRole: (r: string) => `คนนี้มี role ${r} ที่ตั้งจากหน้า Roles · บันทึกที่นี่ไม่เปลี่ยน role นั้น เว้นแต่จะเอาสิทธิ์ owner ออก`, saved: 'บันทึกแล้ว', badId: 'User ID ต้องเป็นตัวเลข 17-20 หลัก', exists: 'มีผู้ใช้นี้อยู่แล้ว กดแก้ไขจากรายชื่อแทน',
  ownerTitle: 'ตั้งเป็น owner?', ownerText: 'owner เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง รวมถึงถอด owner คนอื่น ตั้งเฉพาะบัญชีที่ไว้ใจเต็มที่', ownerOk: 'ตั้งเป็น owner',
  selfTitle: 'ถอดสิทธิ์ owner ของตัวเอง?', selfText: 'คุณจะออกจากระบบทันทีและเข้าแอปนี้ไม่ได้อีก จนกว่า owner คนอื่นจะตั้งคืนให้', selfOk: 'ถอดสิทธิ์',
  removeTitle: 'ลบผู้ใช้?', removeOk: 'ลบ', removed: 'ลบผู้ใช้แล้ว',
  removeText: (who: string, rooms: string[], owner: boolean, self: boolean) => `ลบ ${who} ออกจากรายชื่อ DM${rooms.length ? ` และห้อง ${rooms.join(', ')}` : ''}${owner ? ' รวมถึงสิทธิ์ owner' : ''} · ห้องที่ไม่เหลือใครจะถูกเอาออกจากรายการ${self ? ' · คุณจะออกจากระบบทันที' : ''}`,
  closedRooms: (n: number) => `เอาห้องที่ไม่เหลือใครออกจากรายการแล้ว ${n} ห้อง`,
  approveFallback: (code: string) => ({ title: 'อนุมัติการจับคู่?', text: `รหัส ${code}: คนนี้จะได้ปุ่มอนุมัติเครื่องมือเหมือน owner`, danger: true }),
  approveText: (text: string, code: string) => `${text} · รหัส ${code}`,
  approvedOwner: 'อนุมัติแล้ว และตั้งเป็น owner คนแรก', approvedOn: 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันให้คนนั้นภายในไม่กี่วินาที', approvedOff: 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันเมื่อบอตออนไลน์', denied: 'ปฏิเสธแล้ว',
  atHandle: (u: string) => `@${u}`,
} as const;
