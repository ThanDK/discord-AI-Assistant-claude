# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-04 หลัง v0.4.0)

> จุดเริ่มต้นเมื่อกลับมาทำต่อ: บอก Claude ว่า "อ่าน docs/PROGRESS.md แล้วทำต่อ"

## สถานะ

**เสร็จแล้ว**
- v0.4.0 ขึ้น git (tag `v0.4.0`) และ deploy แอปตั้งค่าแล้ว
  - URL เดิม ไม่มี DM ใหม่
  - ทดสอบผ่านทุกชุด (ตัวเลขดูใน [VERSIONS.md](VERSIONS.md))
- รีวิว 2 รอบครบทั้ง 12 มุม: ผลและสถานะดูใน [review/FIXED-SO-FAR.md](review/FIXED-SO-FAR.md)

**ยังค้าง**
- บอตยังปิดอยู่ (owner ปิดไว้เอง)
  - เปิดครั้งหน้าบอตจะโหลด guard ใหม่และรันโดยไม่มีเครื่องมือ PowerShell
  - การเปิดบอตจะส่ง DM ออนไลน์ตามปกติ

## ถัดไป (เรียงตามลำดับ)

1. **[รอ owner]** ตัดสินใจตาม [ADR-001](ADR-001-login-and-rework.md): Login with Discord (OAuth2 + Tailscale Funnel) และ rework แอปตั้งค่า
2. **[รอ owner]** ตัดสินเรื่องที่อยู่ใน [GAPS.md](GAPS.md)
   - DM ของ ANKIDUN
   - extra usage
   - คำเรียก "นาย"
   - เปิดด่านอีเมล
3. **ติดตั้ง Graphify (owner รันเอง)** แล้วให้ Claude ใช้ code graph อ่านโค้ดเพื่อประหยัด token ใน rework
4. **rework ตาม ADR-001:** Hono + zod + oauth4webapi, แยกโมดูลหน้าเว็บ, แยก listener ระหว่าง local กับ public
5. **coordinator:** `/progress-record`, `/progress-next`, GitHub MCP read-only, `bot/repos/`

## การทดสอบ (ห้ามส่ง DM โดยไม่จำเป็น)

```
bun tests/guard-test.ts
tests\staging.ps1 setup
tests\staging.ps1 start
tests\staging-test.ps1
tests\local-api-test.ps1                              # staging เป็นค่าเริ่มต้น
tests\restart-check.ps1                               # deploy: รีสตาร์ตเฉพาะแอป ตรวจว่าไม่มี DM
tests\public-test.ps1 -Base <URL>
tests\local-api-test.ps1 -Production                  # เฉพาะตอนไม่มี owner กำลังแก้ค่าในแอป
```
