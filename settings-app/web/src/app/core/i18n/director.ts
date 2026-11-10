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
