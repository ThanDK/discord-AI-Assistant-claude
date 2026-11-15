// The Thai words of the log pages. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const LOGS = {
  tabs: [{ id: 'audit', label: 'บอตใช้เครื่องมือ' }, { id: 'admin', label: 'การแก้ไขในแอป' }, { id: 'devlog', label: 'devlog ของแอป' }],
  levels: [{ id: 'debug', label: 'ทุกระดับ' }, { id: 'info', label: 'info ขึ้นไป' }, { id: 'warn', label: 'warn ขึ้นไป' }, { id: 'error', label: 'error' }],
  about: 'เกี่ยวกับ devlog', filterTool: 'ค้นหา เช่น Bash, push, บันทึกห้อง (กด Enter)',
  // A filter that matches nothing is not "nothing happened" (docs/ADR-020 D6).
  noneFiltered: 'ไม่มีรายการที่ตรงกับคำค้น', noneFilteredHint: 'ค้นทั้งบันทึกแล้ว ไม่ใช่เฉพาะรายการล่าสุด · ลบคำค้นแล้วกด Enter เพื่อดูทั้งหมด', filterDev: 'กรอง เช่น auth, /api/settings', none: 'ยังไม่มีรายการ', noneHint: 'รายการจะขึ้นเมื่อบอตใช้เครื่องมือ หรือมีคนแก้ค่าในแอป', noneDev: 'ไม่มีบรรทัดที่ตรงกับตัวกรอง', failedDev: 'อ่าน devlog ไม่ได้',
  headAdmin: ['เวลา', 'โดย', 'การกระทำ', 'รายละเอียด'], headAudit: ['เวลา', 'เครื่องมือ', 'ข้อมูลที่ส่งเข้า', 'ผลลัพธ์'], headDev: ['เวลา', 'ระดับ', 'เหตุการณ์', 'ผล', 'โดย / ทางเข้า', 'ms', 'รายละเอียด'],
  chars: (n: string) => `${n} ตัวอักษร`,
  debugOn: (t: string) => `โหมด debug เปิดอยู่ ถึง ${t} แล้วปิดเอง · บันทึกทุก request, การเรียก Discord และสคริปต์ (ไม่บันทึก token, cookie, key หรือข้อความ Discord)`,
  debugOff: (h: string) => `โหมด debug ปิดอยู่: บันทึกเฉพาะ info, warn, error (เริ่ม/หยุด, แอปล้ม, ผล login, การแก้ค่า) · เปิดได้ด้วยสวิตช์ด้านบน บนคอมที่รันบอตเท่านั้น ปิดเองหลัง ${h} ชั่วโมง`,
  file: (name: string, used: string, max: string, capped: boolean, dropped: string, errors: number, keep: string) => `ไฟล์วันนี้ ${name}: ${used} จาก ${max} ต่อวัน${capped ? ' · เต็มแล้ว (หยุดบันทึก debug/info ของวันนี้)' : ''}${dropped ? ` · ทิ้งไป ${dropped} บรรทัด` : ''}${errors ? ` · เขียนไม่สำเร็จ ${errors} ครั้ง` : ''} · เก็บ ${keep} วัน`,
  actors: { local: 'บนคอมนี้', system: 'ระบบ' } as Record<string, string>,
  doors: { local: 'คอมนี้', funnel: 'Funnel', cloudflare: 'Cloudflare', 'local port': 'พอร์ตบนคอม' } as Record<string, string>,
} as const;
