# สิ่งที่ยังขาด: Coordinator

ย้ายมาจาก [GAPS.md](../GAPS.md) หมวด "Coordinator (ยังไม่ได้สร้าง)" เมื่อ 2026-11-11 โดยไม่แก้เนื้อหา · คำสั่งของ coordinator ที่ยังไม่ได้สร้าง

1. `/progress-record`, `/progress-next` และโปรไฟล์แบ่งงาน dev A/B
2. **Workspace profiles** (สลับ session หลักของบอต เช่นไปทำ Blender) แบบร่างอยู่ใน HANDOFF §6 (Workspace) + ADR-002 และมี schema `workspace` แล้ว · W1 (ROADMAP 1.3) และ W2 (1.4: สลับผ่าน `lib/botctl.ts`, ย้ายออกจาก repo, resume policy) ทำบนเครื่อง dev แล้ว ยังไม่ deploy · การสลับจริงและการ trust โฟลเดอร์ใหม่อยู่ใน ROADMAP "Production check list"
   - **ห้ามรัน `graphify install` ที่ root ของ repo** เพราะจะเขียนไฟล์ที่บอตโหลด
3. GitHub MCP แบบ read-only ด้วย token สิทธิ์เฉพาะ repo โปรเจกต์
4. clone repo โปรเจกต์ไว้ใน `bot/repos/` (guard อนุญาต git/gh เฉพาะในนั้น)
