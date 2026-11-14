# สิ่งที่ยังขาด (แก้ล่าสุด 2026-11-10)

> **2026-11-10:** ไฟล์นี้ยังไม่ได้จัดใหม่ทั้งไฟล์ในรอบจัดเอกสาร ข้อที่ปิดไประหว่าง 2026-11-06 ถึง 11-10 ขีดไว้ในหัวข้อของมันแล้ว แต่ข้ออื่นยังไม่ได้ตรวจซ้ำทีละข้อ · งานถัดไปและเจ้าของงานอยู่ที่ [HANDOFF](HANDOFF.md) หัวข้อ "ตอนนี้"

เรียงจากสำคัญมากไปน้อย ข้อที่ **[รอ owner]** ต้องให้ owner ตัดสินใจหรือลงมือเอง

**ปิดแล้วตั้งแต่ v0.4.0**
- ANKIDUN เปิด DM ต่อได้: owner ตัดสินใจคงไว้ "เป็นเพื่อนไว้ใจกัน"
- ด่าน OTP อีเมลเปิดแล้ว
- Graphify ติดตั้งแล้ว
- คำเรียก "นาย": owner เคยขอคงไว้ · ระบบคำเรียกเอาออกทั้งหมดแล้ว (ANKIDUN 2026-11-05, [ADR-004](ADR-004-slash-commands-and-system-dms.md))
- Login with Discord + Funnel: ใช้ได้จริงแล้ว (secret ตั้งแล้ว, Funnel เปิด) และ Cloudflare ปิดอยู่ (`remoteAccess: false`)
- router/secure headers ย้ายไป Hono แล้ว (P2) · ค่าเริ่มต้นและการตรวจค่าของ setting ส่วนใหญ่อยู่ใน schema เดียวแล้ว (S1)

## ระบบ role และหน้าเว็บ Angular ([ADR-005](ADR-005-roles-and-angular-web.md), 2026-11-06)

ย้ายไป **[roles-and-web.md](gaps/roles-and-web.md)** (2026-11-11) · สิ่งที่ยังขาดของระบบ role และหน้าเว็บ Angular (ADR-005)

**เปิดเมื่อ:** จะแตะ role สิทธิ์ของ guard หรือหน้าเว็บ · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## พบตอนรวมงานลง develop (2026-11-05)

ย้ายไป **[merge-2026-11-05.md](gaps/merge-2026-11-05.md)** (2026-11-11) · สิ่งที่พบตอนรวมงานลง develop เมื่อ 2026-11-05 รวมผลของ release-test

**เปิดเมื่อ:** จะ deploy หรือแตะสำเนา deploy, supervisor, ชุด hook ของ Claude Code · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## ความปลอดภัย

ย้ายไป **[security.md](gaps/security.md)** (2026-11-11) · ช่องที่ยังเปิดอยู่ด้านความปลอดภัย

**เปิดเมื่อ:** จะแตะ guard การล็อกอิน ความลับ หรือสิ่งที่ Discord เข้าถึงได้ · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## ค่าใช้จ่าย

ย้ายไป **[cost.md](gaps/cost.md)** (2026-11-11) · สิ่งที่อาจกลายเป็นค่าใช้จ่าย และการคุมโควตา

**เปิดเมื่อ:** จะเลือกโมเดล บริการ หรืออะไรที่กินโควตา · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## ดูแลระบบ (จากงานวิจัย setting)

ย้ายไป **[operations.md](gaps/operations.md)** (2026-11-11) · สิ่งที่ยังขาดในการดูแลระบบ: ตั้งค่า สำรอง ติดตั้ง อัปเดต

**เปิดเมื่อ:** จะแตะการตั้งค่า การติดตั้ง หรือสคริปต์ `discord-bot.ps1` · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## การใช้งาน / UI

ย้ายไป **[ui.md](gaps/ui.md)** (2026-11-11) · สิ่งที่ยังขาดด้านการใช้งานและหน้าจอ

**เปิดเมื่อ:** จะแตะหน้าเว็บหรือข้อความที่คนเห็น · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## Coordinator (ยังไม่ได้สร้าง)

ย้ายไป **[coordinator.md](gaps/coordinator.md)** (2026-11-11) · คำสั่งของ coordinator ที่ยังไม่ได้สร้าง

**เปิดเมื่อ:** จะเริ่มงานคำสั่งของ director (ROADMAP Stage 3) · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## การทดสอบ

ย้ายไป **[testing.md](gaps/testing.md)** (2026-11-11) · สิ่งที่ยังทดสอบไม่ได้หรือยังรันมือ และข้อที่ค้างของ ADR-010 (1a ถึง 1f)

**เปิดเมื่อ:** ก่อนบอกว่าส่วนไหน "ทดสอบครบ" · จะเพิ่มเทสต์หรือแก้ CI · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## คำสั่ง slash และ DM ระบบ ([ADR-004](ADR-004-slash-commands-and-system-dms.md))

ย้ายไป **[slash-and-dm.md](gaps/slash-and-dm.md)** (2026-11-11) · สิ่งที่ยังขาดของคำสั่ง slash ห้อง และข้อความระบบใน DM (ADR-004)

**เปิดเมื่อ:** จะแตะ `/on` `/off` `/clear` ห้อง หรือการแจ้งเตือนทาง DM · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## Director และ repo memory (ROADMAP 2.1-2.3)

ย้ายไป **[director-memory.md](gaps/director-memory.md)** (2026-11-11) · สิ่งที่ยังขาดของ director, worker และ repo memory (ROADMAP 2.1-2.3)

**เปิดเมื่อ:** จะแตะ director, worker kit หรือ repo memory · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## จาก audit v0.5.0 (ROADMAP 1.6) ที่ยังไม่แก้

ย้ายไป **[audit-v0.5.0.md](gaps/audit-v0.5.0.md)** (2026-11-11) · ข้อจากการตรวจใหญ่ v0.5.0 ที่ยังไม่ได้แก้

**เปิดเมื่อ:** จะปิดรุ่น หรือแตะส่วนที่การตรวจนั้นชี้ไว้ · เจอสิ่งที่ขาดเรื่องนี้ให้เพิ่มในไฟล์นั้น เลขข้อเดิมคงไว้

## คำถามที่ยังไม่ได้ตรวจ (ย้ายมาจาก HANDOFF §10 เดิมตามตัวอักษร, 2026-11-14)

อย่าเดา ตรวจจากเอกสารทางการหรือของจริง

1. **แพ็กเกจจริงคือ Max หรือไม่:** owner บอก Max แต่ `claude auth status` ยังพิมพ์ "Claude Pro account" → owner ดู `/status` หรือหน้า billing (§5.3) · อย่าเชื่อป้ายนี้ และอย่าให้ ps1 ตรวจป้าย (ตรวจแค่ `authMethod == claude.ai`)
2. **แอปตั้งค่าหยุดตอน 13:24:** ผลตรวจ 2026-11-04 ท้ายข้อ (น่าจะถูกหยุด ไม่ใช่ crash พิสูจน์ย้อนหลังไม่ได้) · **มี devlog แล้ว (2026-11-04):** ครั้งหน้าดู `app.previous-run` · ตรวจแล้ว: แอปที่ deploy จาก shell ของ Claude อยู่ใน job object เดียวกับ shell (IsProcessInJob = True, explorer = False) แต่ job นั้นมีแค่ `BREAKAWAY_OK` (0x800) **ไม่มี KILL_ON_JOB_CLOSE** การปิด Claude จึงไม่น่าใช่ต้นเหตุ (ตรวจเฉพาะ job ของ session นี้) · · ตรวจแล้วว่าไม่ใช่ S2 และไม่ใช่ workflow guard · ทางที่เป็นไปได้ (ยังไม่ยืนยัน): `settings-stop` จาก session อื่นซึ่งฆ่าทุก bun ของแอป (R-19) · ทางแก้เชิงโครงสร้าง = ROADMAP 1.1 (release copy + rollback → แก้ R-19 → supervisor) · **ผลตรวจ 2026-11-04:** ไม่มีการหยุดหรือ crash ตั้งแต่เริ่ม devlog · Windows Application log ไม่มี bun crash ใน 2 วัน · วันนี้ไม่มี reboot/sleep (boot 07:31, 3 พ.ย. 17:31 = owner ปิดเครื่องปกติ) · แอปรันแบบซ่อน (ไม่มีหน้าต่างให้ปิดพลาด) · autostart ตอน login มีแล้วและเปิดอยู่ (shortcut ใน Startup folder จาก `discord-bot.ps1 autostart-on` รัน `boot`, สลับในแอป) ไม่ต้องใช้ Task Scheduler → ต้นเหตุที่น่าเป็นที่สุด = มีอะไรหยุดมัน: owner กดทดสอบเอง (owner ยืนยันบางครั้ง), deploy (`tests\restart-check.ps1` เรียก `settings-stop`), หรือ `settings-stop` ฆ่าทุก bun ของแอปรวม staging (R-19) · พิสูจน์ย้อนหลังไม่ได้ (ตอนนั้นไม่มี log) · ตอนนี้ทุกการหยุดลง devlog: `app.stop` + เหตุผล, `app.killed` + process ผู้เรียกเมื่อ `settings-stop` ฆ่า
3. **guard ยังไม่เคยโดนโจมตีแบบอิสระ:** agent ที่ตั้งเป็นผู้โจมตีถูก classifier หยุดก่อน probe รายการ bypass ที่ว่างจึงแปลว่า "ยังไม่ได้ทดสอบ" · owner รับผลเทสต์ไว้ก่อนและจะรัน `/code-review ultra` ตอนปิด v0.5 (ROADMAP 1.7)
4. **`memory` repo:** ออกแบบและสร้างฝั่ง director แล้ว (ADR-003, ROADMAP 2.1-2.2) · ที่ยังไม่รู้คือการทำงานกับ GitHub จริง เพราะ repo และ token ยังไม่มี (PRODUCTION-CHECK G1-G4)
5. **ช่องทาง director ↔ worker:** ตัดสินแล้วว่าใช้ GitHub Issues ใน `ThanDK/memory` (ADR-003 ข้อ 1) · ฝั่งสั่งงานจาก Discord ยังไม่มี และ plugin ไม่ส่ง slash ให้ Claude จึงต้องออกแบบทางเข้าใหม่ (ROADMAP Stage 3) · backend แบบ "Claude API + Agent SDK" ในภาพร่าง ChatGPT **ไม่ใช่แผน** (คิดเงินต่อ token)
6. ~~บอต (cwd `bot/`) โหลด `.claude/skills/` ที่ root ของ repo หรือไม่~~ **ตอบแล้วจากเอกสารทางการ (2026-11-11): โหลด** · Claude Code โหลด skill "in the directory where you start it and in every parent directory up to the repository root" ([skills](https://code.claude.com/docs/en/skills)) · บอตจึงเห็นคำอธิบายของ skill ที่รากทั้ง 8 ตัว (รวมราว 2,800 ตัวอักษร) guard ปฏิเสธเครื่องมือ Skill อยู่แล้ว บอตจึงเรียกไม่ได้ · ยังไม่ได้ดูกับบอตจริง ([ADR-012](ADR-012-skills-and-docs-for-agents.md))
   - skill ของ coordinator ไม่ลับแต่เปลือง token ของบอต
   - ทางแก้ระยะยาว = ย้าย workspace ของบอตออกนอก repo (W2, ROADMAP 1.4)
7. Discord รองรับ public client (PKCE ไม่ใช้ secret) สำหรับแอปนี้หรือไม่ (ตอนนี้ใช้ `client_secret_basic` ตาม metadata)
8. hook `UserPromptSubmit` ใช้นับหรือจำกัดข้อความที่มาจาก channel ได้หรือไม่ (คุมค่าใช้จ่าย C2/C3)
9. **ยืนยันแล้ว (ไม่ต้องตรวจซ้ำ):** Funnel ใส่ `X-Forwarded-For` จริง (IP จริงใน admin log) · `csrf()` ของ Hono 4.13.13 ตรวจเฉพาะ content type แบบฟอร์ม · zod 4.6.7 `toJSONSchema` คง `title` + `x-*` และใส่ `default` ให้ · `z.locales.th()` มีจริง · `.trim()`/`.toLowerCase()` แปลงก่อนตรวจ regex · Bun 1.4.4 ปฏิเสธ body แบบมี length ก่อนเรียก fetch แต่แบบ chunked throw ระหว่างอ่าน
