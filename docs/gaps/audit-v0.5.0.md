# สิ่งที่ยังขาด: จาก audit v0.5.0

ย้ายมาจาก [GAPS.md](../GAPS.md) หมวด "จาก audit v0.5.0 (ROADMAP 1.6) ที่ยังไม่แก้" เมื่อ 2026-11-11 โดยไม่แก้เนื้อหา · ข้อจากการตรวจใหญ่ v0.5.0 ที่ยังไม่ได้แก้

รายงานเต็ม: `docs/review/v0.5.0-audit/REPORT.md`

1. **git/gh ใน `bot/repos/` (security-1, -2, -3, medium, PLAUSIBLE):** ยังเกิดไม่ได้วันนี้ เพราะไม่มีคำสั่งที่อนุญาตตั้ง cwd ของ session ไปใน `bot/repos/` (ข้อ Coordinator 4 ยังไม่ทำ) · ต้องแก้ก่อนเปิดใช้ repo ในนั้น:
   - guard กันเขียนเฉพาะ path ที่มี `.git` บอตจึงสร้าง bare repository (HEAD, config, objects/) ที่ไหนก็ได้ใน `bot/repos/` แล้ว config ของมันข้ามการตรวจ flag ทั้งหมด
   - cwd ที่ขึ้นต้นด้วย `bot/repos/` แต่ไม่ใช่ repo ของตัวเอง ทำให้ git/gh เดินขึ้นไปใช้ checkout ของแอปควบคุม
   - `gh repo view <ชื่อ>` (ไม่มี `/`) อ่าน repo อื่นในบัญชีของ owner ได้
   - ทางแก้ที่วางไว้ (R-3/OPS-11): ตั้ง `GIT_CEILING_DIRECTORIES`, `safe.bareRepository=explicit`, `protocol.file.allow=never` ให้บอต, บังคับให้มี `<cwd repo>/.git` และไม่รับ argument ตำแหน่งของ `gh repo view`
2. **คิว OAuth ที่รอได้รวม 200 รายการ (security-6, low):** client จาก internet ไม่กี่ตัว (หรือ IPv6 /64 เดียว) ทำให้ทางเข้าจากนอกบ้านตอบ 429 ให้ owner ได้นาน · กระทบการใช้งาน ไม่กระทบสิทธิ์
3. **`staging.ps1 stop` เชื่อ pid file เก่า (ops-5, low):** ไฟล์ `tests\staging\.local\settings.pid` ไม่ถูกลบหลัง `Stop-Process -Force` ถ้า pid ถูกใช้ซ้ำโดยแอป production ที่รันจากโฟลเดอร์อื่นและ command line ตรงรูปแบบ ก็ถูกหยุดได้ · ใช้บนเครื่อง dev เท่านั้น
4. **launcher กับแอปใช้สคริปต์คนละชุด (ops-6, low):** shortcut ตอนเปิดเครื่องและไฟล์ `.cmd` รัน `discord-bot.ps1` ของ working tree ส่วนแอปรันจากสำเนา release · การแก้ที่ยังไม่ deploy จึงคุมบอตได้ · ต้องออกแบบ launcher ใหม่ให้รันจากสำเนา release
5. **`claude.cmd` ของ npm ไม่ถูกนับเป็นบอต (ops-7, low):** `Get-BotProcesses` หาเฉพาะ `claude.exe` แต่ตอนเริ่มใช้อะไรก็ได้ที่ `Get-Command claude` เจอก่อน · ควรเริ่มด้วย path ที่ตรวจแล้วว่าเป็น `claude.exe`
6. **แจ้งเตือน "ออนไลน์" ไม่ทำงานเมื่อ resume (contracts-1, low):** hook ลงทะเบียนกับ SessionStart matcher `startup` แต่ W2 เริ่มด้วย `--resume` ซึ่งมี source `resume` · resume ปิดเป็นค่าเริ่มต้น · ต้องตรวจ matcher บนบอตจริง (ROADMAP production check list)
7. **บันทึกหลาย store ไม่มี rollback (contracts-2, low):** `applyChanges` เขียน `bot.config.json` แล้วจึง `access.json` ถ้าไฟล์ที่สองล้ม ไฟล์แรกเปลี่ยนไปแล้ว และไม่มี log · เรื่องเดียวกับข้อความปลอดภัย 8 (สองโปรแกรมเขียนไฟล์เดียว)
8. ~~เปลี่ยนห้องจาก activatable เป็น mention ระหว่างฟังอยู่ (cost-truth-3, low)~~ ไม่มีแล้ว: โหมดห้องและ poller เอาออกแล้ว (ADR-004)
9. **`botDir()` ตรวจทุก workspace ทุกครั้งที่เรียก (CR-5, low):** realpath ของทุก profile ต่อการเรียกหนึ่งครั้ง · ควรตรวจเฉพาะ profile ที่ใช้อยู่
10. ~~ตรวจ key ของ Agent/Task ทั้งชุด~~ **ทำแล้ว (ตัวตรวจของ 1.6):** allowlist ของ key ตาม AgentInput, agent ในตัวเท่านั้น, ต้องปิดงานเบื้องหลัง · ที่ยังต้องดูบนบอตจริง: subagent รันแบบรอจนจบจริงหรือไม่ (R-36, ROADMAP check list) · tool call ของ subagent ผ่าน hook ของ guard ทดลองแล้ว 2026-11-05 (research/hook-failure-2026-11-05.md)
