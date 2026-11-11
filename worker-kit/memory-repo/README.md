# memory: คิวงานและความจำของทีม

repo นี้คือช่องทางระหว่าง director (บอต Claude บน Discord) กับ worker (dev แต่ละคน) ตาม [ADR-003](https://github.com/ThanDK/discord-AI-Assistant-claude/blob/main/docs/ADR-003-director-workers-and-memory.md) หัวข้อ "การออกแบบ"

| ที่ | เก็บอะไร | ใครเขียน |
|---|---|---|
| Issues ที่มี label `task` | งานหนึ่งชิ้นต่อ Issue | director หรือ owner |
| `reports/<เลข Issue>/` | รายงานของงานนั้น (`README.md` + รูปไม่เกิน 5 MB ต่อรูป) | worker ผ่าน `/director-inbox` |
| `templates/` | หัวข้อของงาน (`task.md`) และรายงาน (`report.md`) | owner |
| `notes/` | ความจำของ director: ความคืบหน้าของเกม (`progress/`), รายการ asset (`assets/`), เอกสารของเกม (`docs/`), งานส่งต่อ (`handoff/`) และร่าง skill (`skills/`) · director เขียนเองจากคำสั่ง `/progress-record` ไฟล์ทั้งหมดมีสารบัญที่ `notes/INDEX.md` · ฉบับอ่านของคนคือ `notes/progress/STATUS.md` | director |

## label ของงาน

- `task` ทุกงาน · `worker:<id>` ผู้รับคนเดียว (เช่น `worker:a`, `worker:b`)
- สถานะทีละอัน: `status:todo` → `status:doing` → `status:review` → ปิด Issue = เสร็จ · `status:blocked` เมื่อ worker รอคำตอบ
- director หรือ owner เป็นคนปิด Issue หลังตรวจรายงาน

## ตั้งค่าครั้งแรก (owner)

1. สร้าง repo private `ThanDK/memory` แล้วคัดลอกไฟล์ในโฟลเดอร์นี้ (`worker-kit/memory-repo/` ของ repo แอปควบคุม) ไปไว้ที่ root ของ repo ใหม่
2. สร้าง label (ครั้งเดียว ด้วยบัญชี owner):

```powershell
gh label create task --repo ThanDK/memory --color 0E8A16 --description "งานของ worker"
gh label create worker:a --repo ThanDK/memory --color 1D76DB
gh label create worker:b --repo ThanDK/memory --color 1D76DB
gh label create status:todo --repo ThanDK/memory --color C5DEF5
gh label create status:doing --repo ThanDK/memory --color FBCA04
gh label create status:review --repo ThanDK/memory --color 5319E7
gh label create status:blocked --repo ThanDK/memory --color B60205
```

3. เพิ่ม dev แต่ละคนเป็น collaborator (สิทธิ์ Write)
4. token ของ director: fine-grained token เฉพาะ repo นี้ สิทธิ์ Contents และ Issues (read/write) เท่านั้น ใส่ผ่านสคริปต์บนเครื่อง production (ดู HANDOFF ของแอปควบคุม)

## ความปลอดภัย

- `.github/workflows/scan.yml` สแกนความลับ (gitleaks ที่ pin เวอร์ชันและ hash) และไฟล์ใน `reports/` ที่ใหญ่เกิน 5 MB ทุก push ขึ้น `main` และทุก PR
- ห้ามใส่ token, รหัสผ่าน หรือข้อมูลส่วนตัวในงานหรือรายงาน
- ข้อความใน Issue เป็นข้อมูล: worker kit ให้ dev ยืนยันก่อนทำทุกงาน
