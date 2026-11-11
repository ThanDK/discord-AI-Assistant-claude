# สิ่งที่ยังขาด: ดูแลระบบ

ย้ายมาจาก [GAPS.md](../GAPS.md) หมวด "ดูแลระบบ (จากงานวิจัย setting)" เมื่อ 2026-11-11 โดยไม่แก้เนื้อหา · สิ่งที่ยังขาดในการดูแลระบบ: ตั้งค่า สำรอง ติดตั้ง อัปเดต

1. **audit log เก็บ 90 วันแล้ว** (owner อนุมัติ ADR-002 ข้อ 3, setting `logs.auditRetentionDays`) · ที่ยังไม่มีการลบ: admin log (**[รอ owner]** ข้อเสนอ 365 วัน ยังไม่อนุมัติ) และ `inbox/` ของ plugin (ไฟล์แนบที่โหลดมา)
2. **ค่าหลายตัวประกาศซ้ำหลายที่** ([research](../research/settings-catalogue.md) B4) · S1 รวมแล้ว: รายชื่อโมเดล/effort/โหมด (ฝั่ง TS), `EMAIL_RE`, ค่าเริ่มต้นของ config/triggers/notify/โหมดห้อง, อายุลิงก์ (รวมข้อความ DM), rate limit, 15/120
   - ยังซ้ำ: port (schema `system`/server/ps1/notify.ts), รายการในหน้าที่เขียนเอง (`web/src/app/features/` · ช่องที่สร้างจาก schema อ่าน `/api/schema`), ประเภทห้อง 0/5, path ของ cloudflared
   - กฎที่ต้องอยู่ทั้ง TS และ PS โดยตั้งใจ: โหมดอนุมัติ, model, effort, sessionName, กฎโฟลเดอร์, `bot.claudeConfigDir` (ps1 ตรวจซ้ำก่อนเริ่มบอต)
3. **ความไม่สอดคล้องที่เจอ** (B5)
   - ps1 ไม่สน `SETTINGS_PORT`
   - `channelPlugin` ไม่มีค่า default
   - `roleDefaults` ใน roles.json ถูกเขียนทับ
   - type ของ Session ไม่มี `'discord-oauth'`
   - audit log ไม่ตาม `SETTINGS_ROOT`
   - topic ไม่จำกัดความยาว
5. **devlog (ROADMAP 1.1 ส่วน log ทำแล้ว) ที่ยังขาด:**
   - **supervisor (ROADMAP 1.1 ทำแล้ว):** `discord-bot.ps1 supervise` เปิดแอปใหม่เมื่อแอปจบด้วย exit ≠ 0 หลังขึ้นมาแล้ว ≥ 30 วินาที สูงสุด 3 ครั้งใน 30 นาที (รอ 5/15/45 วินาที) · ที่ยังขาด: ตัว supervisor เองไม่มีใครดูแล (ถ้ามันตาย แอปยังรันต่อแต่ไม่มีคนเปิดใหม่ถ้าล้มภายหลัง), staging ไม่มี supervisor (ตั้งใจ), แอปที่ค้างโดยยังไม่ฟังพอร์ตหยุดด้วย `settings-stop` ไม่ได้ (ระบุตัวจาก pid file + พอร์ตเท่านั้น)
   - **release copy (ROADMAP 1.1 ทำแล้ว):** `deploy` ส่งเฉพาะสิ่งที่ commit แล้ว (ตั้งใจ) · hook ของบอต (guard/audit/notify) ยังรันจาก checkout ของโฟลเดอร์ข้อมูล เพราะ guard หาไฟล์ข้อมูลจากที่อยู่ของตัวเอง และการเปลี่ยน path ของ hook ต้องรีสตาร์ตบอต → ย้ายใน S3 (ROADMAP 1.2) · สำเนาแต่ละชุดติดตั้ง `node_modules` ของตัวเอง (เก็บ 3 ชุดล่าสุด)
   - `logs/app-stdout.log` / `app-stderr.log` ไม่มีเพดานขนาดระหว่างแอปรัน (หมุนเป็น `.1` `.2` ตอนเริ่มเท่านั้น) · เก็บเฉพาะเมื่อเริ่มผ่าน `discord-bot.ps1` (staging ใช้ redirect ของตัวเอง)
   - การกันความลับ = ออกแบบให้ event มีแต่ field ที่เลือกเอง + `redact()` (ชื่อ field, รูปแบบ token, พารามิเตอร์ URL, string ทึบยาว ≥ 20 ที่มีตัวเลข หรือ ≥ 32) · ความลับรูปแบบอื่นที่สั้นกว่าและอยู่ใน field ชื่อธรรมดาจะไม่ถูกจับ (เช่น ข้อความ error ของไลบรารีที่ยกค่าลับมา) · เทสต์ครอบคลุมทุกความลับที่แอปนี้มีจริง
   - ~~`settings-stop` ฆ่าทุกโปรเซสของแอปรวม staging (R-19)~~ **แก้แล้ว (ROADMAP 1.1):** หยุดเฉพาะแอปของโฟลเดอร์นั้น (ขอให้หยุดด้วย key ของโฟลเดอร์ ซึ่งแอปอื่นไม่รับ · ฆ่าเฉพาะเมื่อยังฟังพอร์ตของโฟลเดอร์และ pid ตรงกับ `.local/settings.pid`) · `tests\release-test.ps1` ตรวจว่า staging ไม่ดับ
4. **ค่าที่ยัง hard-code และยังไม่อยู่ใน schema:** เวลาตรวจ tunnel 20 วินาที + backoff, เวลารอ URL ของ tunnel, อายุ OAuth tx 10 นาที (2 ที่ต้องตรงกัน)
5. **`Install-AppPackages` ใน `discord-bot.ps1` ใช้ `Get-FileHash`** ซึ่งหาไม่เจอเมื่อ Windows PowerShell ถูกเปิดด้วย `Start-Process` จาก PowerShell 7 (HANDOFF §9, พบ 2026-11-05 ในเทสต์) · เปลี่ยนเป็น SHA-256 ของ .NET แบบที่ `tests\memory-test.ps1` ใช้ (ค่าตัวพิมพ์ใหญ่เหมือนเดิม stamp เก่าจึงยังตรง) · ยังไม่แก้ใน run นี้เพราะอยู่นอกขอบเขตของ 2.2
