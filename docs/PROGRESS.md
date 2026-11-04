# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-04 หลัง P1)

> จุดเริ่มต้นเมื่อกลับมาทำต่อ: บอก Claude ว่า "อ่าน docs/PROGRESS.md แล้วทำต่อ"
> วิธีทำงานที่ owner กำหนดอยู่ใน skill `.claude/skills/coordinator-working-style/SKILL.md`

## สถานะ

- **v0.4.0:** deploy แล้ว (tag `v0.4.0`)
- **กำลังทำ v0.5.0** (rework ตาม [ADR-001](ADR-001-login-and-rework.md) ทางเลือก A ซึ่ง owner อนุมัติแล้ว)
  - **P1 Login with Discord:** OAuth2 + PKCE ด้วย oauth4webapi 3.8.8
    - เสร็จและ deploy แล้ว (ปุ่มยังซ่อนจนกว่าจะตั้ง secret)
    - ทดสอบบน staging ผ่าน 11/11
    - **การแลก code กับ Discord จริงยังไม่ได้ทดสอบ** เพราะต้องรอ owner ทำขั้นตอนด้านล่าง
  - **Graphify:** 0.9.93 (ตรวจแล้ว) อยู่ที่ `%USERPROFILE%\.venvs\graphify` ผลลัพธ์อยู่ใน `graphify-out/` (git-ignore)

## owner ต้องทำ (Claude ทำแทนไม่ได้)

1. Discord Developer Portal → แอป (client 1567009135143420087) → OAuth2 → Redirects → เพิ่ม `http://localhost:7878/auth/discord/callback`
2. ดับเบิลคลิก `setup-discord-login.cmd` แล้ววาง Client Secret (จากหน้า OAuth2 เดียวกัน)
3. เปิด `http://localhost:7878` แล้วกด "เข้าสู่ระบบด้วย Discord" เพื่อทดสอบ แล้วแจ้ง Claude ผลที่ได้
4. Tailscale เพื่อเข้าจากข้างนอกด้วย OAuth
   - สมัครบัญชี และติดตั้งบนคอมนี้ (`winget install Tailscale.Tailscale`)
   - เปิด Funnel ใน admin console
   - แจ้ง Claude ที่อยู่ `https://<เครื่อง>.<tailnet>.ts.net` (หรือใส่เองในหน้า การเข้าถึง → เข้าสู่ระบบด้วย Discord) แล้วเพิ่ม redirect ใน Portal
5. อัปเกรด pip ของ Python หลักในเครื่อง (มีช่องโหว่ 6 ข้อ): `python -m pip install --upgrade pip==26.2`
6. เรื่องที่รอตัดสินใจอยู่ใน [GAPS.md](GAPS.md) (DM ของ ANKIDUN, extra usage, คำเรียก "นาย")

## ถัดไป (Claude)

1. **P3 Tailscale Funnel**
   - เพิ่มคำสั่ง funnel ใน `discord-bot.ps1` แทน cloudflared
   - แยก listener ระหว่าง local กับ public
   - ปิดลิงก์ DM เมื่อ OAuth ใช้ได้ทั้งในเครื่องและข้างนอก
2. **P2 ย้ายไป Hono + zod:** ตรวจ dependency ก่อนติดตั้งเหมือน oauth4webapi
3. **P4 หน้าเว็บ**
   - แยกโมดูล
   - เตือนเมื่อมีการแก้ที่ยังไม่บันทึก
   - ETag กันค่าทับกันเมื่อแก้พร้อมกัน
4. **ปิดเวอร์ชัน v0.5.0**
   - รีวิวหลายมุม + รอบสองบนโค้ดที่แก้
   - ทดสอบครบทุกชุด แล้ว tag
   - **แผนที่โค้ดแบบคลิกได้** จาก `graphify-out/graph.json`
5. owner รัน `/ultrareview` (เสียค่าใช้จ่าย) แล้วค่อยเริ่มคำสั่ง coordinator

## การทดสอบ

```
bun tests/guard-test.ts
tests\staging.ps1 setup
tests\staging.ps1 start
tests\staging-test.ps1
tests\oauth-test.ps1
tests\local-api-test.ps1
tests\restart-check.ps1
tests\public-test.ps1 -Base <URL>
```