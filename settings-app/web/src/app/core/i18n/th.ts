// Every Thai word the pages show, in one file (tests/settings/web-rules.test.ts fails a build that puts
// Thai anywhere else). Typed by the guard's own catalog: a new group with no text here does not compile.
import type { GroupId } from '../../../../../hooks/guard-rules';

type Risk = 'low' | 'medium' | 'high' | 'critical';

const GROUPS: Record<GroupId, { label: string; help: string }> = {
  'files.read': { label: 'อ่านไฟล์ทั้งเครื่อง', help: 'ยกเว้นไฟล์ระบบ ถ้ารู้โฟลเดอร์ชัดเจน ใส่ในช่องโฟลเดอร์ด้านล่างจะปลอดภัยกว่า · ต้องรีสตาร์ตบอต' },
  'files.write': { label: 'เขียนไฟล์ทั้งเครื่อง', help: 'วางไฟล์ที่รันทีหลังได้ เช่น git config จึงแรงเท่า Admin ถ้ารู้โฟลเดอร์ชัดเจน ใส่ในช่องโฟลเดอร์แทน' },
  'files.protected': { label: 'ไฟล์ระบบ', help: 'รหัสลับ ไฟล์สิทธิ์ โค้ดการ์ด และไฟล์ตั้งค่าของบอต คนที่แก้ไฟล์พวกนี้ได้ ก็ตั้งตัวเองเป็น Admin ได้' },
  'discord.attach': { label: 'แนบไฟล์จากนอกโฟลเดอร์', help: 'ส่งไฟล์นอกโฟลเดอร์บอตเข้า Discord ได้' },
  'web.private': { label: 'เว็บภายในเครื่องและเครือข่าย', help: 'เปิดเว็บในเครื่องนี้ วง LAN และ Tailscale ได้' },
  agents: { label: 'Subagent พิเศษ', help: 'ใช้ subagent ที่สร้างเอง รันเบื้องหลัง หรือรุ่นแพงกว่าบอต ซึ่งกินโควตามากขึ้น' },
  'tools.other': { label: 'เครื่องมืออื่นทั้งหมด', help: 'เครื่องมือทุกตัวที่การ์ดไม่รู้จัก รวมตัวที่มาใหม่ตอนอัปเดต จึงแรงเท่า Admin ถ้ารู้ชื่อชัดเจน ใส่ในช่องชื่อเครื่องมือแทน เช่น Skill' },
  'git.projects': { label: 'git ใน repo โปรเจกต์', help: 'รวม commit และ push เฉพาะใน repos/ ที่มี .git จริง ห้าม force push และห้าม push เข้า main' },
  'gh.projects': { label: 'GitHub CLI ใน repo โปรเจกต์', help: 'เปิด PR และ Issue ได้ แต่ merge ไม่ได้' },
  'shell.any': { label: 'รันคำสั่งอะไรก็ได้', help: 'การ์ดมองไม่เห็นข้างในคำสั่ง จึงแรงเท่า Admin' },
};

const RISK: Record<Risk, string> = { low: '', medium: 'กินโควตา', high: 'เสี่ยงสูง', critical: 'แรงเท่า Admin' };

const STATUS: Record<number, string> = {
  0: 'เชื่อมต่อแอปไม่ได้ ค่าที่กรอกยังอยู่ ลองใหม่อีกครั้ง',
  401: 'กรุณาเข้าสู่ระบบ',
  404: 'ไม่พบสิ่งที่ขอ',
  413: 'ข้อมูลใหญ่เกินไป',
  421: 'ที่อยู่นี้ไม่ได้ลงทะเบียนกับแอปแล้ว (ที่อยู่สำหรับ Login with Discord เปลี่ยนไป) · เปิดแอปจากที่อยู่ใหม่หรือบนคอม',
  429: 'ส่งบ่อยเกินไป รอสักครู่แล้วลองใหม่',
  500: 'เกิดข้อผิดพลาดภายในแอป',
  502: 'สคริปต์ของแอปตอบผิดรูปแบบ',
};

export const TH = {
  appTitle: 'ตั้งค่าบอต',
  oldPages: 'หน้าตั้งค่าอื่น',
  groups: GROUPS,
  risk: RISK,
  errors: {
    status: (code: number) => STATUS[code] ?? `เกิดข้อผิดพลาด (${code})`,
    badAnswer: 'แอปตอบผิดรูปแบบ อาจเป็นเพราะเปิดหน้าเว็บรุ่นเก่าค้างไว้ ลองโหลดหน้าใหม่',
  },
  confirm: { title: 'ยืนยันก่อนบันทึก', titleOf: (t: string) => `${t}: ยืนยันก่อนบันทึก`, ok: 'ยืนยันและบันทึก', cancel: 'ยกเลิก' },
  roles: {
    title: 'Roles',
    intro: 'Role บอกว่าแต่ละคนสั่งบอตได้แค่ไหน การ์ดเช็ก Discord id ของคนสั่งทุกครั้ง · คนที่ไม่มี role ที่ปลด การ์ดจะล็อกครบ',
    list: 'Role ทั้งหมด',
    add: 'สร้าง role ใหม่',
    builtin: 'มีมาให้',
    holders: (n: number) => (n ? `${n} คน` : 'ยังไม่มีคนใช้'),
    pick: 'เลือก role จากรายการ หรือสร้างใหม่',
    id: 'ชื่อภายใน (a-z, 0-9 และ -)',
    label: 'ชื่อที่แสดง',
    groups: 'ปลดการ์ดหมวดไหนบ้าง',
    allGroups: 'Admin ปลดทุกหมวดเสมอ',
    noGroups: 'Owner ไม่ปลดการ์ด ถ้าต้องการให้ตั้งตัวเองเป็น Admin ด้านล่าง',
    advanced: 'ขั้นสูง',
    readFolders: 'โฟลเดอร์ที่อ่านได้ (บรรทัดละหนึ่ง path เต็ม)',
    writeFolders: 'โฟลเดอร์ที่เขียนได้ (บรรทัดละหนึ่ง path เต็ม)',
    tools: 'ชื่อเครื่องมือ (บรรทัดละหนึ่ง เช่น Skill หรือ mcp__github__*)',
    rules: 'เลือกทีละข้อ',
    commands: 'คำสั่งที่ใช้ได้ (AI เช็กเอง ไม่ใช่การ์ด)',
    autoApproval: 'ไม่ต้องกด Allow',
    autoHelp: 'ปกติคำสั่งนอกรายการจะเด้งปุ่ม Allow ให้กดก่อน ถ้าเปิดข้อนี้จะทำเลยโดยไม่ถาม',
    save: 'บันทึก',
    saved: 'บันทึกแล้ว มีผลกับคำสั่งถัดไปของบอต',
    revert: 'ยกเลิกที่แก้',
    remove: 'ลบ role นี้',
    removeConfirm: (name: string) => `ลบ role ${name} ยืนยันหรือไม่`,
    unsaved: 'มีค่าที่ยังไม่ได้บันทึก',
    people: 'ใครมี role อะไร',
    person: 'คน',
    role: 'Role',
    owner: 'owner',
    noName: 'ไม่ทราบชื่อ',
    noRole: 'ยังไม่ได้ตั้ง',
    reload: 'โหลดค่าล่าสุด',
    notLocal: 'คุณเข้าจากอินเทอร์เน็ต สิทธิ์ที่แรงเท่า Admin เพิ่มได้เฉพาะบนคอมที่รันบอต ส่วนการลดสิทธิ์ทำได้จากที่นี่',
    restart: 'การเปลี่ยนโฟลเดอร์และการอ่านไฟล์ทั้งเครื่องมีผลหลังรีสตาร์ตบอต สิทธิ์อื่นมีผลทันที',
    warnStrong: (names: string) => `Role นี้แรงเท่า Admin เพราะมี: ${names}`,
    warnAuto: 'Role นี้ไม่ถามก่อนทำ ถ้า AI โดนหน้าเว็บหลอก จะไม่มีใครเห็นก่อนคำสั่งทำงาน',
    badId: 'ชื่อภายในใช้ได้เฉพาะ a-z, 0-9 และ - ขึ้นต้นด้วยตัวอักษร และต้องไม่ซ้ำ',
    badLabel: 'ใส่ชื่อที่แสดง',
  },
} as const;
