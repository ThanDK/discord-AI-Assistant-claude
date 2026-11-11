# สิ่งที่ยังขาด: Director และ repo memory

ย้ายมาจาก [GAPS.md](../GAPS.md) หมวด "Director และ repo memory (ROADMAP 2.1-2.3)" เมื่อ 2026-11-11 โดยไม่แก้เนื้อหา · สิ่งที่ยังขาดของ director, worker และ repo memory (ROADMAP 2.1-2.3)

1. **guard ไม่ยอมเครื่องหมายคำพูด:** ข้อความ commit และชื่อ Issue จึงเป็นคำเดียว (ใช้ `-` แทนช่องว่าง) · เนื้อหา Issue ใช้ `--body-file` ได้ · คำสั่งของ director ใน Stage 3 ต้องมีทางที่ดีกว่า (เช่นเครื่องมือเฉพาะที่ guard ตรวจโครงสร้างได้)
2. **ไฟล์ร่างของ `--body-file` อยู่ที่ root ของ clone** (guard ไม่ยอม argument ที่มี `/` ใน gh) · ไม่ถูก commit เพราะ `git add` รับเฉพาะ `notes/`
3. **token ของ repo memory อยู่ใน environment ของทุกคำสั่งที่บอตรัน** (verifier ของ 2.2): ทางที่รู้ปิดแล้ว (gh `--jq`/`-q`/`--editor` ถูกปฏิเสธ, reply check และ audit log รู้จักรูปแบบ token ของ GitHub) แต่ถ้ามีทางใหม่ที่พิมพ์ env ได้ token จะออกได้ · ทางที่ลึกกว่า: ให้ gh และ git ได้ token ผ่านทางของตัวเอง แทน environment ของบอต
4. **หน้า Workers:** แก้ worker ที่มีอยู่ = ลบแล้วเพิ่มใหม่ (widget `records` ยังไม่มีการแก้ในแถว) · แอปยังไม่ใช้รายชื่อนี้สั่งงาน (Stage 3)
5. **บัญชี Claude:** ไม่มีหน้าของตัวเองแล้ว (ANKIDUN 2026-11-05) เหลือคำเตือนในหน้าภาพรวมเฉพาะเมื่อมีปัญหาหรือตรวจไม่ได้ · การสลับบัญชี (`CLAUDE_CONFIG_DIR` ต่อโปรไฟล์) รอตรวจกับเอกสารทางการและรีสตาร์ตบอตจริง (ADR-003 ข้อ 5)
6. **กิจกรรม director:** ไม่มีหน้าแล้ว (ANKIDUN 2026-11-05) กลับมาใน Stage 3 พร้อมคำสั่งของ director · โค้ดเดิมดูได้จาก `git show 6e6f044`
7. **คลัง MCP:** ไม่มีหน้าแล้ว (ANKIDUN 2026-11-05) กลับมาเมื่อเพิ่ม MCP server ให้บอตได้จริง · โค้ดเดิมดูได้จาก `git show 42e5d6b` · การตรวจ Blender MCP (ADR-002 ข้อ 5) ยังรอ
8. **[รอ owner] ทางส่งงานของ 2.2 ใช้กับ session จริงไม่ได้ (ถาม guard ตัวจริง 2026-11-05):** session อยู่ที่ `bot/` และ guard ปฏิเสธ `cd` กับ `git -C` คำสั่ง git จึงไปไม่ถึง `bot/repos/memory` · เทสต์ของ 2.2 ไม่ได้รันผ่าน session จริงจึงไม่เห็น · บอตยังใช้ `Skill`, MCP, subagent ที่สร้างเอง, `CronCreate`, `SendMessage` และ `claude -p` ไม่ได้ · ข้อเสนอและทางเลือก: [research/director-architecture-2026-11-05.md](../research/director-architecture-2026-11-05.md) ซึ่งเปลี่ยนวิธีส่งงานใน ADR-003 จึงต้องคุยกับ ANKIDUN ด้วย
