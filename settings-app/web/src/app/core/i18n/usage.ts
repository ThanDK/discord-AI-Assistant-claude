// The Thai words of the usage page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const USAGE = {
  title: 'การใช้งานของบอต', ranges: [{ days: 7, label: '7 วัน' }, { days: 14, label: '14 วัน' }, { days: 30, label: '30 วัน' }, { days: 90, label: '90 วัน' }],
  note: (src: string) => `นับจากไฟล์ของบอตเอง: บันทึกรอบการทำงานของ Claude Code ในโฟลเดอร์ของแต่ละ workspace และ audit log · เงินเป็นค่าประมาณเทียบราคา Claude API (${src}) บอตใช้ subscription จึงไม่ได้จ่ายตามนี้ และแอปมองไม่เห็นโควตาที่เหลือ`,
  parser: (n: number) => `อ่านไฟล์บันทึกรอบการทำงานของบอตไม่ออก ${n} ไฟล์ (รูปแบบไฟล์ของ Claude Code อาจเปลี่ยน) ตัวเลขด้านล่างอาจขาด`,
  estimated: (n: string) => `มี ${n} คำตอบจากรุ่นที่ตารางราคายังไม่มี: คิดเงินตามรุ่นล่าสุดของตระกูลเดียวกัน จึงเป็นค่าประมาณ`,
  unpriced: (n: string) => `มี ${n} คำตอบจากโมเดลที่ไม่มีในตารางราคา: นับ token แต่ไม่คิดเงิน`,
  none: (d: number) => `ยังไม่มีการใช้งานในช่วง ${d} วันนี้`, noneHint: 'เมื่อบอตตอบใน Discord ตัวเลขจะขึ้นที่นี่ · ลองเลือกช่วงที่ยาวขึ้น', failed: 'อ่านข้อมูลการใช้งานไม่ได้',
  replies: 'คำตอบของบอต', plusSub: (n: string) => `+ subagent ${n}`, sessions: 'รอบการทำงาน', tokens: 'token รวม',
  tokenParts: (a: string, b: string, c: string) => `ส่ง ${a} · อ่าน cache ${b} · ตอบ ${c}`, cost: 'ค่าประมาณเทียบ API', range: (a: string, b: string) => `${a} ถึง ${b}`,
  perDayChart: 'ค่าประมาณต่อวัน (USD)', daily: 'รายวัน',
  cacheHelp: 'อ่าน cache: ส่วนของบทสนทนาที่ Claude จำไว้แล้วและนำมาใช้ซ้ำ ถูกกว่าส่งใหม่มาก · เขียน cache: ส่วนที่ส่งไปใหม่แล้วให้ Claude จำไว้ใช้รอบถัดไป แพงกว่าส่งปกติ',
  // The cost next to the date: on a phone the rest scrolls sideways while the date stays (ADR-020 E8).
  dailyHead: ['วันที่', 'ค่าประมาณ', 'คำตอบ', 'subagent', 'ส่งเข้า', 'อ่าน cache', 'เขียน cache', 'ตอบ', 'เครื่องมือ', 'ถูกกัน'],
  byWorkspace: 'ตาม workspace', byModel: 'ตามโมเดล', modelHead: 'โมเดล', head: (first: string) => [first, 'คำตอบ', 'token', 'ค่าประมาณ'], noPrice: 'ไม่มีราคา',
  topTools: 'เครื่องมือที่ใช้บ่อย', toolHead: ['เครื่องมือ', 'ครั้ง'],
  chartLabel: (n: number, max: string) => `ค่าประมาณต่อวัน ${n} วัน สูงสุด ${max} ดูตัวเลขทั้งหมดในตารางด้านล่าง`,
  tip: (day: string, usd: string, turns: string, sub: string, tokens: string) => `${day}: ${usd} · ตอบ ${turns} ครั้ง${sub ? ` (+ subagent ${sub})` : ''} · token ${tokens}`,
} as const;
