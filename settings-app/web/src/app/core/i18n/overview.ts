// The Thai words of the overview. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const OVERVIEW = {
  dmPeople: 'คุยกับบอตทาง DM ได้', owners: 'Owner', openRooms: 'ห้องที่เปิดอยู่', pairing: 'คำขอจับคู่',
  // The effort badge: the level's Thai word, or "Claude Code เลือก" when the app sends none (ADR-022 S3).
  since: (t: string) => `เปิดเมื่อ ${t}`, notStarted: 'ยังไม่ได้เปิด', effort: (e: string) => `ความคิด: ${e}`,
  modes: { manual: 'ถามก่อนทุกครั้ง', dontAsk: 'ทำเฉพาะที่อนุญาต', auto: 'ให้ AI ตัดสินเอง' } as Record<string, string>,
  checks: 'สิ่งที่ควรตรวจ', alsoKnow: (n: number) => `เรื่องที่ควรรู้อีก ${n} ข้อ`, allGood: 'ทุกอย่างเรียบร้อย ไม่มีอะไรต้องแก้', recentAdmin: 'การแก้ไขล่าสุด', recentAudit: 'บอตใช้เครื่องมือล่าสุด', all: 'ดูทั้งหมด',
  noAdmin: 'ยังไม่มีการแก้ไข', noAudit: 'บอตยังไม่ได้ใช้เครื่องมือ',
} as const;
