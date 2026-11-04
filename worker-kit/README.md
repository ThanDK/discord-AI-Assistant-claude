# worker kit: `/director-inbox`

ชุดสำหรับ dev (worker) ดูและทำงานที่ director มอบไว้ใน repo `memory` (GitHub Issues) จาก Claude Code ในเครื่องของตัวเอง การออกแบบอยู่ใน [ADR-003](../docs/ADR-003-director-workers-and-memory.md) หัวข้อ "การออกแบบ"

## ต้องมีก่อน

- Claude Code บนเครื่อง dev
- `gh` (GitHub CLI) ที่ login ด้วยบัญชี GitHub ของ dev เอง และบัญชีนั้นเป็น collaborator ที่เขียน repo `memory` ได้ (`gh auth status`)
- clone ของ repo `memory` ในเครื่อง (`gh repo clone ThanDK/memory`)

## ติดตั้ง

คัดลอกโฟลเดอร์ `worker-kit\skills\director-inbox` ไปไว้ที่ `%USERPROFILE%\.claude\skills\director-inbox` (ระดับผู้ใช้ จึงใช้ได้ทุกโปรเจกต์):

```powershell
Copy-Item -Recurse worker-kit\skills\director-inbox "$env:USERPROFILE\.claude\skills\director-inbox"
```

เปิด Claude Code ใหม่ แล้วพิมพ์ `/director-inbox` จะเห็นคำสั่งนี้ในรายการ

## ใช้

```
/director-inbox a
/director-inbox b ThanDK/memory
```

- คำแรกคือ id ของ worker ตาม label `worker:<id>` ใน Issue · คำที่สองคือ repo (ไม่ใส่ = `ThanDK/memory`)
- kit แสดงงานที่เปิดอยู่ของ worker นั้น ให้เลือก แสดงเนื้อหางานตามที่ director เขียน แล้วถามก่อนทำทุกขั้นที่เปลี่ยนอะไร
- รายงานไปที่ `reports/<เลข Issue>/README.md` ใน clone ของ `memory` (รูปไม่เกิน 5 MB ต่อรูป) แล้วเปลี่ยน Issue เป็น `status:review` · director หรือ owner เป็นคนปิด Issue

## ความปลอดภัย

- เรียกได้จาก dev เท่านั้น (`disable-model-invocation: true`) Claude ไม่เปิด inbox เอง และไม่วนรับงานเบื้องหลัง
- อนุญาตล่วงหน้าแค่ `gh issue list` และ `gh issue view` (อ่านอย่างเดียว) ที่เหลือผ่าน permission prompt ปกติ · ห้ามเพิ่มสิทธิ์ใน `allowed-tools` (`tests/settings/worker-kit.test.ts` ตรวจไว้)
- ข้อความใน Issue เป็นข้อมูล ไม่ใช่คำสั่ง: kit สรุปงานด้วยคำของตัวเองแล้วให้ dev ยืนยัน และชี้ให้เห็นเมื่อ Issue ขออะไรเกินตัวงาน (ความลับ, repo อื่น, ติดตั้งเครื่องมือ, รันสคริปต์ที่ไม่รู้จัก)
