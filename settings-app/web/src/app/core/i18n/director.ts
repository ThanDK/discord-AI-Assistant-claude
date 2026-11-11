// The Thai words of the director pages. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const DIRECTOR = {
  toPermissions: 'ไปหน้าสิทธิ์', groupTitle: 'repo กลาง', workersGroup: 'รายชื่อ',
  memoryTitle: 'เตรียม repo memory', ready: (d: string) => `พร้อม: บอตใช้ git และ gh ได้ใน ${d} เท่านั้น`,
  cloned: 'มี clone แล้ว แต่ยังไม่ได้เตรียมกับ repo นี้ หรือ .git/config ของมันเปลี่ยนไป: ด่านตรวจของแอปจึงยังไม่ยอมให้ push หรือสร้าง Issue · กดเตรียมอีกครั้ง', notCloned: 'ยังไม่ได้ clone: ทำตามขั้นตอนด้านล่าง',
  safe: 'โหมดทดสอบ: ใช้ bare repo ในโฟลเดอร์ข้อมูลของสำเนานี้ ไม่ใช่ GitHub', noToken: 'ยังไม่มี token ของ repo memory: ทำขั้นที่ 2 ก่อน',
  steps: (repo: string) => [`สร้าง repo ${repo} บน GitHub จากแม่แบบในโฟลเดอร์ worker-kit/memory-repo`, 'บนคอมที่รันบอต ดับเบิลคลิก setup-memory-token.cmd เพื่อใส่ token ที่ใช้ได้เฉพาะ repo นี้', 'กด "เตรียม repo memory" ด้านล่าง แอปจะ clone repo ลงในโฟลเดอร์ของ workspace ที่ใช้อยู่', 'ที่หน้าสิทธิ์ เพิ่มกฎถามก่อนหรืออนุญาต บอตจึงจะใช้ git และ gh ใน repo นี้ได้: Bash(gh issue:*), Bash(git add:*), Bash(git commit:*), Bash(git push)', 'รีสตาร์ตบอตหนึ่งครั้งเมื่อทำครบแล้ว บอตได้ token และกฎใหม่ตอนเริ่มเท่านั้น'],
  active: 'workspace ที่ใช้อยู่', badDir: 'โฟลเดอร์ไม่ถูกต้อง', setup: 'เตรียม repo memory', readFailed: (e: string) => `อ่านสถานะ repo memory ไม่ได้: ${e}`, done: 'เตรียม repo memory แล้ว', notDone: 'clone แล้ว แต่ยังไม่พร้อม',
  workersTitle: 'ให้ worker เริ่มรับงาน', workersLead: (repo: string) => `งานคือ Issue ใน repo ${repo} ที่มี label worker:<id> · dev ติดตั้ง worker kit จากโฟลเดอร์ worker-kit ของ repo นี้ บัญชี GitHub ของ dev ต้องเป็น collaborator ที่เขียน repo memory ได้ และ label ของแต่ละ worker ต้องสร้างใน repo memory ก่อน (คำสั่งอยู่ใน README ของ repo memory)`,
  workersHead: ['worker', 'GitHub', 'label', 'คำสั่งที่ dev พิมพ์ใน Claude Code'], noWorkers: 'ยังไม่มี worker', noWorkersHint: 'เพิ่มชื่อในการ์ดด้านบนแล้วกดบันทึก คำสั่งสำหรับ dev จะขึ้นที่นี่',
  statusReady: 'พร้อม', statusNot: 'ยังไม่พร้อม',
} as const;

// The cards of /progress-record on the director page.
export const PROGRESS = {
  groupTitle: '/progress-record',
  stateTitle: 'รอบล่าสุด',
  stateHelp: 'แอปสร้างสรุป ฉบับลึก และหน้าเว็บของรอบจากไฟล์ข้อมูลที่บอตเขียน · ถ้าไฟล์ข้อมูลผิดรูปแบบ บอตจะเห็นข้อที่ผิดและแก้ในรอบเดียวกัน',
  state: { 'no-memory': 'ยังไม่ได้เตรียม repo memory', 'no-data': 'ยังไม่เคยบันทึก', built: 'สร้างรายงานแล้ว', 'not-built': 'ไฟล์ข้อมูลผิดรูปแบบ' } as Record<string, string>,
  round: (n: number) => `รอบที่ ${n}`,
  worker: (w: string) => (w === 'inherit' ? 'บอตทำรอบเอง' : w === 'progress-recorder' ? 'ผู้ช่วยย่อยที่จำกัดเครื่องมือ' : `ผู้ช่วยย่อย ${w}`),
  workerLabel: 'ใครทำรอบ', todayLabel: 'วันนี้', today: (rounds: number, left: number) => `บันทึกแล้ว ${rounds} รอบ · เหลือ ${left}`,
  pageLabel: 'หน้าเว็บของรอบ', pageHint: 'เปิดได้เฉพาะบัญชี Claude ของบอต จนกว่าจะกด Share ที่หัวหน้าเว็บนั้น', noPage: 'ยังไม่มี (บอตสร้างเมื่อคนสั่งเป็น Admin)',
  readFailed: (e: string) => `อ่านไม่ได้: ${e}`,
  reposTitle: 'repo ของเกม',
  reposHelp: 'เพิ่มชื่อ repo ในช่อง "repo ของเกม" ด้านบนแล้วกดบันทึก จากนั้นกดปุ่มนี้ · แอปดึงของใหม่ให้เองทุกครั้งที่เริ่มรอบ บอตอ่านอย่างเดียว',
  reposNone: 'ยังไม่มี repo ในรายการ', reposNoneHint: 'ใส่ owner/ชื่อ ในช่อง "repo ของเกม" ของการ์ดบนสุดแล้วกดบันทึก',
  repoState: { ready: 'พร้อม', missing: 'ยังไม่ได้ดึง', other: 'โฟลเดอร์เป็นของ repo อื่น', 'not-a-clone': 'โฟลเดอร์ไม่ใช่ clone' } as Record<string, string>,
  noGameToken: 'repo ส่วนตัว: ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต เพื่อใส่ token ที่อ่าน repo ได้',
  reposSetup: 'เตรียม repo ของเกม', reposDone: 'เตรียม repo ของเกมแล้ว', reposFailed: 'บาง repo ยังไม่พร้อม ดูเหตุในการ์ด',
  roomsTitle: 'ห้องที่อ่านทุกรอบ',
  roomsHelp: 'ห้องที่ติ๊กจะถูกอ่านทุกรอบโดยไม่ต้องมีใครสั่ง /on รวมห้องแบบฟอรัมซึ่งอ่านทุกโพสต์ · แอปโพสต์แจ้งในห้องที่เพิ่มใหม่หนึ่งครั้ง ห้องที่ยังแจ้งไม่ได้จะไม่ถูกอ่าน · ห้องที่ไม่ติ๊กยังอ่านได้แบบเดิม คือสั่ง /progress-record จากห้องนั้น',
  forum: 'ฟอรัม', told: 'แจ้งแล้ว', untold: 'ยังไม่ได้แจ้ง', roomsSave: 'บันทึกรายการห้อง', roomsSaved: 'บันทึกรายการห้องแล้ว',
  roomsNone: 'ไม่พบห้อง', roomsNoneHint: 'ต้องตั้ง Bot Token และเซิร์ฟเวอร์ก่อน แอปจึงจะเห็นรายชื่อห้อง',
  noticeFailed: (n: number) => `แจ้งไม่ได้ ${n} ห้อง: บอตไม่มีสิทธิ์โพสต์ในห้องนั้น ห้องนั้นจะยังไม่ถูกอ่าน`,
} as const;
