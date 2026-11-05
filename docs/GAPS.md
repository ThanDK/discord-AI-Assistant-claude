# สิ่งที่ยังขาด (อัปเดต 2026-11-05 หลังงานคำสั่ง slash ของ ANKIDUN)

เรียงจากสำคัญมากไปน้อย ข้อที่ **[รอ owner]** ต้องให้ owner ตัดสินใจหรือลงมือเอง

**ปิดแล้วตั้งแต่ v0.4.0**
- ANKIDUN เปิด DM ต่อได้: owner ตัดสินใจคงไว้ "เป็นเพื่อนไว้ใจกัน"
- ด่าน OTP อีเมลเปิดแล้ว
- Graphify ติดตั้งแล้ว
- คำเรียก "นาย": owner เคยขอคงไว้ · ระบบคำเรียกเอาออกทั้งหมดแล้ว (ANKIDUN 2026-11-05, [ADR-004](ADR-004-slash-commands-and-system-dms.md))
- Login with Discord + Funnel: ใช้ได้จริงแล้ว (secret ตั้งแล้ว, Funnel เปิด) และ Cloudflare ปิดอยู่ (`remoteAccess: false`)
- router/secure headers ย้ายไป Hono แล้ว (P2) · ค่าเริ่มต้นและการตรวจค่าของ setting ส่วนใหญ่อยู่ใน schema เดียวแล้ว (S1)

## พบตอนรวมงานลง develop (2026-11-05)

ตรวจบน merge `6fbf7b2` (`main` + PR #1 + PR #2) · `scripts/ci/checks.ps1` ผ่าน 7/7 · ยังไม่ได้รัน staging และยังไม่ได้ทดสอบกับ Discord จริง

1. **แก้แล้วบน `develop`, guard: smart quote เลี่ยงการตรวจ option ได้เมื่อใช้ PowerShell tool**
   - `git log “--output=x.txt”` ผ่าน guard เพราะคำนี้ไม่ขึ้นต้นด้วย `-` แต่ PowerShell ตัดเครื่องหมายออกก่อนส่งให้ git (ทดลองแล้ว ไฟล์ถูกเขียนจริง) · มีอยู่แล้วใน `main` · บอตที่เริ่มด้วย `discord-bot.ps1` เข้าไม่ถึง เพราะตั้ง `CLAUDE_CODE_USE_POWERSHELL_TOOL=0`
   - แก้ที่ต้นเหตุ: guard จำลองการอ่านคำสั่งแบบ bash เท่านั้น จึงปฏิเสธ PowerShell tool ทั้งหมด · **`main` ยังมีช่องนี้จนกว่า `develop` จะเข้า**
2. **แก้แล้วบน `develop`, hook ของ Claude Code เงียบเมื่อไฟล์อยู่ใน worktree**
   - เดิม `check-edited-file.mjs` และ `prepare-session.mjs` เชื่อ `CLAUDE_PROJECT_DIR` จึงทำงานผิดโฟลเดอร์ · ตอนนี้ `.claude/hooks/work-root.mjs` หาโฟลเดอร์ที่ไฟล์หรือ session อยู่จริง
   - ยังเหลือ: hook `SessionStart` แรกใน `.claude/settings.json` ยังแสดงสถานะ git ของ `CLAUDE_PROJECT_DIR` ใน worktree ของแอปจึงอาจแสดงของโฟลเดอร์หลัก
3. **`.claude/settings.json` มีผลแล้ว** ตั้งแต่โฟลเดอร์หลักอยู่บน `develop` (ทดลองอ่าน path ที่ไม่มีอยู่ใต้ `.local` แล้วถูก deny) · `typescript-lsp` และ `context7` ลงทะเบียนไว้เฉพาะ `.claude/worktrees/optimize-tools-setup-00d2ce` ใน `installed_plugins.json` อาจต้องติดตั้ง scope project ใหม่ในโฟลเดอร์ที่จะใช้ (ยังไม่ได้ทดลอง)
4. **[รอ owner] `develop` ไม่เข้า CI:** `ci.yml` รันเมื่อ push ขึ้น `main` หรือเปิด PR เข้า `main` เท่านั้น · PR จาก `develop` เข้า `main` ทำให้ CI รันได้โดยไม่ต้องแก้ workflow
5. **lint และ typecheck ยังไม่เป็นด่าน:** lint 50 error (PR #1 อย่างเดียว 36) · tsc 5 error (PR #1 อย่างเดียว 4) · lint ที่เพิ่ม 14 ข้อยังไม่ได้ไล่อ่านทีละข้อ · `gateway.ts` 2 error มาจากชนิด `Awaitable<void>` ของ `@discordjs/ws` ตอนรันจริง `destroy` เป็น `async` จึงไม่ใช่บั๊ก
6. **[รอ owner] กฎอ่าน log:** skill `project-handoff` ของ PR #2 ให้ AI อ่าน `logs/app-*` ได้ และเขียนเองว่าผู้สร้างยังไม่ได้ตรวจ · กฎนี้เป็นข้อความ ไม่มี deny rule รองรับ
7. **`~/.claude-bot`:** `docs/LOCAL-RUN.md` ใช้โฟลเดอร์นี้เก็บ credentials ของบอต แต่ deny rule ใน `.claude/settings.json` ยังไม่ครอบคลุม (เครื่องผู้สร้างยังไม่มีโฟลเดอร์นี้)
8. **guard: ภาษาแบบ single-byte ทำให้ bash แยกคำต่างจากที่ guard เห็น** (verifier ของ `339a156` พบ มีอยู่ก่อนแล้ว)
   - เมื่อ `LANG` หรือ `LC_ALL` เป็น `th_TH.TIS-620` หรือ `en_US.ISO-8859-1` bash แยกคำที่ byte 0xA0 ของตัวอักษร UTF-8 เช่น U+00E0 · `git log --format=%H<U+00E0>--output=out.txt` ผ่าน guard และเขียนไฟล์จริง (ทดลองใน repo ชั่วคราวแล้ว)
   - บอตที่เริ่มด้วย `discord-bot.ps1` ไม่โดน: `lib/child-env.json` ไม่ส่งตัวแปรภาษาเข้าบอต และเครื่องผู้สร้างไม่ได้ตั้งค่าเหล่านี้
   - ถ้าจะปิดถาวร: ตรึง `LC_ALL=C.UTF-8` ใน `Get-CleanEnv` หรือปฏิเสธตัวอักษร non-ASCII ใน `checkShell` ซึ่งต้องดูผลกับ commit และ Issue ภาษาไทยของ repo memory ก่อน
9. **แอปเปิดเองตอนล็อกอิน (ผู้สร้างเลือกเปิดไว้ 2026-11-05):** shortcut ใน Startup รัน `discord-bot.ps1 boot` จากโฟลเดอร์นี้ · ตอนนี้จึงเปิดแอปรุ่นใหม่ (บอตไม่เปิด เพราะ `autoStartBot` ปิด) ซึ่ง `server.ts` เรียก `startSlash` และ `startDmSweep` ตอนเริ่ม · ปิดได้ด้วย `discord-bot.ps1 autostart-off`

## ความปลอดภัย

1. **[รอ owner] ทางเข้าจาก internet:** Funnel + Login with Discord ใช้ได้แล้ว และ Cloudflare ปิดอยู่ · ถ้าจะไม่กลับไปใช้ Cloudflare อีก ควรเลิกส่งลิงก์ DM ผ่าน `publicOrigin()` (HANDOFF §4 "DM แจ้งเตือน")
2. **ข้อความ "ปิดทั้งหมด (ฉุกเฉิน)" ของ dmPolicy `disabled` ทำให้เข้าใจผิด**
   - plugin ยังส่งปุ่มอนุมัติสิทธิ์และรับการกด แม้ตั้งเป็น disabled ([research](research/settings-catalogue.md) A4.2)
   - ปุ่มฉุกเฉินจริงต้องปิดบอต หรือใช้ `dontAsk`
   - ข้อความใน schema (S1) แก้ให้ถูกแล้ว และหน้าเว็บ S2 ใช้ข้อความใหม่แล้ว ("ปิดรับข้อความ" ไม่ใช่ปุ่มหยุดฉุกเฉิน)
3. **plugin ลบ key ที่ไม่รู้จักออกจาก access.json ทุกครั้งที่เขียน** ห้ามเก็บข้อมูลของแอปในไฟล์นั้น
4. **ที่อยู่ state ของ plugin หาด้วยกฎ 4 แบบ** (plugin, store.ts, guard.ts, ps1) ต้องรวมเหลือแหล่งเดียว
5. **ALWAYS_DENY ใช้ path ของ `.env` แบบตายตัว** ไม่ตาม state folder
6. **guard ยังแยกคำสั่ง shell ด้วยตัวเอง**
   - ทางที่ลึกกว่าคือให้บอตใช้ git ผ่าน MCP แบบมีโครงสร้าง (เช่น `mcp-server-git`) แล้วปิด Bash ทั้งหมด
   - หรือย้ายบอตไปรันใน WSL2 เพื่อใช้ sandbox ของ Claude Code
5. **ถ้า bun หาไม่เจอหรือ crash ก่อนรันโค้ด guard** Claude Code จะถือว่า "ผ่าน" (exit code ที่ไม่ใช่ 2 = ไม่บล็อก)
   - แก้ใน guard เองไม่ได้ ต้องใช้กฎ deny ของ Claude Code เป็นชั้นสำรอง
   - ตรวจเอกสารทางการ 2026-11-04 (ROADMAP 1.2): ไม่มี field `onFailure` ของ hook ที่ทำให้ล้มแล้วบล็อก (R-35 จึงไม่ได้ใส่) · ใส่ `disableAllHooks: false` ใน lockdown แล้ว
   - guard เป็น allowlist ของเครื่องมือแล้ว (R-8, 1.2): เครื่องมือที่ guard ไม่รู้จักถูกปฏิเสธทั้งหมด · การตรวจ subagent (R-36) ต้องทำบนบอตจริง (ROADMAP production check list)
6. **บอตอยู่ในโฟลเดอร์เดียวกับ repo ของแอปควบคุม**
   - ห้ามสร้าง `CLAUDE.md` ที่ root ของ repo เพราะบอตจะโหลดเป็นคำสั่ง
   - ทางที่ดีกว่าคือย้าย workspace ของบอตออกไปนอก repo
   - W2 (ROADMAP 1.4): ปุ่ม "ย้ายออกจาก repo" ทำแล้ว (คัดลอก `bot/` ไป `%USERPROFILE%\DiscordBotWorkspaces\coordinator` แล้วให้ workspace ใช้ที่ใหม่) · การย้ายจริงต้องปิดบอต แล้ว trust โฟลเดอร์ใหม่ก่อนเปิดบอตบน production (ROADMAP check list) · หลังย้าย `bot/CLAUDE.md` ใน git ไม่ถึง coordinator อีก แก้ CLAUDE.md ในแอปแทน
7. **gh / git ใช้ credential ของ owner** → ควรใช้ fine-grained token เฉพาะ repo โปรเจกต์ ส่งให้บอตตอนเริ่ม · repo `memory` ทำแล้ว (ROADMAP 2.2: token เฉพาะ repo นั้นเป็น `GH_TOKEN` ของบอต และ credential helper ของ clone) · gh ของบอตเป็น allowlist ของคำสั่งย่อยแล้ว · ที่ยังค้าง: repo โปรเจกต์ (เมื่อบอตมี `GH_TOKEN` ของ memory แล้ว gh อ่าน repo โปรเจกต์ที่เป็น private ไม่ได้ จนกว่าจะมีสิทธิ์ของตัวเอง)
8. **access.json ถูกแก้ทั้งจากแอปและ plugin** ยังมีโอกาสที่การแก้ของฝั่งหนึ่งทับอีกฝั่ง (ไม่มี lock ข้ามโปรเซส)
   - แอปเขียน `groups` กลับภายใน 5 วินาทีเมื่อไม่ตรงกับสถานะห้อง (`lib/rooms.ts`) แต่ pending pairing ที่ plugin เขียนในช่วงเดียวกันอาจหาย

## ค่าใช้จ่าย

1. **[รอ owner]** ~~extra usage = 0~~ ไม่ต้องทำ: บัญชีของ owner (Claude Max) ไม่มีตัวเลือก extra usage เมื่อโควตาหมดจะแค่หยุดรอรอบใหม่ (owner ยืนยัน 2026-11-04) 
2. ~~@everyone, @here และ role ที่บอตมี ปลุกบอตได้~~ ไม่มีผลแล้ว: ห้องที่ปิด plugin ทิ้งทุกข้อความ และห้องที่เปิดทุกข้อความของคนที่ใช้ได้ไปถึงบอตอยู่แล้ว (ADR-004)
3. **ไม่มีเพดานข้อความต่อคนต่อชั่วโมง** (plugin ไม่เปิดให้ดักข้อความ) · ห้องที่เปิดด้วย `/on` ทุกข้อความปลุกบอต จึงมีเวลาหมดอายุเสมอ แต่ไม่มีเพดานจำนวน
4. **session ของบอตไม่เคยถูกล้าง** context จึงโตขึ้นเรื่อย ๆ ทำให้ข้อความหลังเงียบไปนานแพงขึ้น
   - ควรมีปุ่ม หรือรีสตาร์ตตามเวลาแบบไม่ส่ง DM
5. **โพสต์แจ้งของแอปในห้อง ("🟢", "🔴", "⏱️") เป็นข้อความของบอต** ไม่ปลุก Claude แล้ว เพราะ plugin ทิ้งข้อความจากบอต (`server.ts:806`) แต่ระหว่างห้องเปิด ถ้ามีคนตอบกลับ ข้อความนั้นก็ถึงบอตเหมือนข้อความอื่น
6. ~~ห้องที่ฟังทุกข้อความรวม thread ด้วย แต่ poller อ่านแค่ห้องหลัก~~ ไม่มี poller แล้ว: `/off` ใน thread มีผลกับห้องแม่ (ADR-004)
7. ~~ไม่มีหน้าแสดงการใช้โควตา~~ หน้า "การใช้งาน" (C1, ROADMAP 1.5) แสดงจำนวนคำตอบ token และค่าเทียบราคา API ต่อวันจากไฟล์ของบอตแล้ว · โควตาจริงของ Max ยังดูไม่ได้ (ไม่มี API ให้แอปอ่าน)

## ดูแลระบบ (จากงานวิจัย setting)

1. **audit log เก็บ 90 วันแล้ว** (owner อนุมัติ ADR-002 ข้อ 3, setting `logs.auditRetentionDays`) · ที่ยังไม่มีการลบ: admin log (**[รอ owner]** ข้อเสนอ 365 วัน ยังไม่อนุมัติ) และ `inbox/` ของ plugin (ไฟล์แนบที่โหลดมา)
2. **ค่าหลายตัวประกาศซ้ำหลายที่** ([research](research/settings-catalogue.md) B4) · S1 รวมแล้ว: รายชื่อโมเดล/effort/โหมด (ฝั่ง TS), `EMAIL_RE`, ค่าเริ่มต้นของ config/triggers/notify/โหมดห้อง, อายุลิงก์ (รวมข้อความ DM), rate limit, 15/120
   - ยังซ้ำ: port (schema `system`/server/ps1/notify.ts), รายการในหน้าที่เขียนเอง (`public/js/pages/` · ช่องที่สร้างจาก schema อ่าน `/api/schema` แล้วใน S2), ประเภทห้อง 0/5, path ของ cloudflared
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

## การใช้งาน / UI

1. **แก้หลายการ์ดพร้อมกัน:** แก้แล้วใน S2 เฉพาะช่องที่สร้างจาก schema (save bar เดียวรวมทุกการแก้ที่ยังไม่บันทึกในทุกหน้า + เตือนตอนออกจากหน้า)
   - **ยังเป็นจริงที่หน้าสิทธิ์จนถึง S3:** preset และกฎที่เพิ่มเองอยู่แค่ใน DOM ไม่อยู่ใน store การกดบันทึกการ์ดหนึ่ง, poll ที่วาดหน้าใหม่ หรือการเปลี่ยนเมนู ทำให้การแก้ที่ยังไม่บันทึกในการ์ดเหล่านี้หายโดยไม่เตือน (ไม่มี save bar, ไม่มี beforeunload) ระหว่างนี้ต้องบันทึกทีละการ์ด (FRONTEND-2: ย้าย permissions เข้า schema ใน S3 · สวิตช์ hooks เอาออกแล้ว 2026-11-05)
2. **owner 2 คนแก้พร้อมกัน:** ฝั่ง server แก้แล้วใน S1 (`PATCH /api/settings` ส่ง `from` ต่อช่อง ชนกัน = 409 พร้อมค่าปัจจุบัน) · หน้าเว็บ S2 ใช้ `PATCH` นี้แล้วกับช่องที่สร้างจาก schema (FRONTEND-1 แก้ใน `3f7ea79`) · การ์ดที่เขียนเอง (ห้อง, คน, สิทธิ์) ยังใช้ `PUT` เดิมที่ทับกันได้
3. **ไม่มีปุ่มสำรอง/นำเข้า config** (ไฟล์ runtime ไม่อยู่ใน git)
4. **`bot/.claude/settings.json` อยู่ใน git** และมี path ที่ผูกกับเครื่องนี้
   - ควร generate ตอนติดตั้งแทนการ track
   - ยังไม่เลิก track ใน 1.2: commit ที่เลิก track จะลบไฟล์นี้ออกจาก checkout ของ production ตอน merge และกฎสิทธิ์ของ owner อยู่ในไฟล์นี้ที่เดียว · ต้องย้ายสิทธิ์เข้า `bot.config.json` ก่อน (FRONTEND-2/SETTINGS-1) แล้วค่อยเลิก track · hook ไม่มีค่าให้ย้ายแล้ว เพราะแอปสร้างครบทั้ง 3 ตัวเสมอ (2026-11-05)
   - ตั้งแต่ 1.2 คำสั่ง guard ในไฟล์นี้ชี้ไปที่ policy ของ workspace (`.local/workspaces/<id>/guard.json`) ซึ่งแอปเขียนเอง
5. **ค่าที่ไม่มีช่องบนเว็บแล้ว (ANKIDUN ริเริ่มและตัดสินใจ 2026-11-05, รายการละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาตรวจและอนุมัติ, ผู้สร้างยังไม่ได้ตรวจ: [ADR-002](ADR-002-settings-schema-and-workspaces.md) หัวข้อสุดท้าย):**
   - ค่า internal 32 ค่าแก้ได้ในไฟล์เท่านั้น (`bot.config.json` หรือ `access.json` ของ plugin) หรือเรียก `PATCH /api/settings` · owner ที่อยู่นอกบ้านปรับจากหน้าเว็บไม่ได้ · การแก้ไฟล์ด้วยมือไม่ผ่าน `afterChange` ของ server: ค่าที่ต้องเขียน policy ของ guard ต่อ (`bot.claudeConfigDir`) จึงมีผลเมื่อแอปเริ่มใหม่
   - คำสั่งและหัวข้อรายคนอยู่ใน `roles.json` · หน้าต่างผู้ใช้ส่งค่าเดิมกลับ แต่แก้จากหน้าเว็บไม่ได้ · ชื่อคำสั่งที่ไม่อยู่ใน `COMMANDS` ถูก server ตัดตอนบันทึก (พฤติกรรมเดิม)
   - **คำสั่งเฉพาะรายคนใน `roles.json` ยังมีผลกับบอต แต่บนเว็บไม่เห็น:** owner ดูจากหน้าเว็บไม่ได้ว่าใครถูกจำกัดหรือเปิดคำสั่งอะไรไว้ ต้องเปิดไฟล์
   - `remote.oauthBaseUrl` ถูก Funnel ตั้งให้เอง จึงไม่นับว่า "ต่างจากค่าเริ่มต้น" ในหน้าภาพรวม (ANKIDUN ตัดสินใจ 2026-11-05) · ค่าที่ผิดในไฟล์ยังเตือนเหมือนเดิม
   - **`remote.oauthBaseUrl` ค้างหลังปิด Funnel:** การเปิด Funnel ตั้งค่านี้ แต่การปิดไม่ล้าง (`PUT /api/funnel` ใน `server.ts`) และแก้บนเว็บไม่ได้แล้ว · ค่าที่ค้างไม่เปิดทางเข้าเพิ่ม เพราะการปิด Funnel ปิดทางเข้าจากอินเทอร์เน็ตอยู่แล้ว · ถ้าจะล้างต้องแก้ใน `bot.config.json` หรือเรียก `PATCH /api/settings`

## Coordinator (ยังไม่ได้สร้าง)

1. `/progress-record`, `/progress-next` และโปรไฟล์แบ่งงาน dev A/B
2. **Workspace profiles** (สลับ session หลักของบอต เช่นไปทำ Blender) แบบร่างอยู่ใน HANDOFF §6 (Workspace) + ADR-002 และมี schema `workspace` แล้ว · W1 (ROADMAP 1.3) และ W2 (1.4: สลับผ่าน `lib/botctl.ts`, ย้ายออกจาก repo, resume policy) ทำบนเครื่อง dev แล้ว ยังไม่ deploy · การสลับจริงและการ trust โฟลเดอร์ใหม่อยู่ใน ROADMAP "Production check list"
   - **ห้ามรัน `graphify install` ที่ root ของ repo** เพราะจะเขียนไฟล์ที่บอตโหลด
3. GitHub MCP แบบ read-only ด้วย token สิทธิ์เฉพาะ repo โปรเจกต์
4. clone repo โปรเจกต์ไว้ใน `bot/repos/` (guard อนุญาต git/gh เฉพาะในนั้น)

## การทดสอบ

1. CI มีแล้ว (`f92a7bf`): `scripts\ci\checks.ps1` (guard, unit, build, parse) + OSV/gitleaks · ชุดที่ต้องรันแอปจริง (staging, http, oauth, funnel, settings-api, shutdown, launcher, restart-check) ยังรันมือบนเครื่องนี้
2. ทดสอบ hook ของบอตกับ bot session จริงไม่ได้โดยไม่รีสตาร์ตบอต ซึ่งส่ง DM ทุกครั้ง
3. **เครื่อง dev (clone ใหม่) รันชุด staging ได้ครบแล้ว** (2026-11-04) ยกเว้นชุดที่ต้องใช้ production: `restart-check`, `public-test`, `adopt-test`, `dm-peek`, `local-api-test -Production` และข้อ lookup owner (ต้องใช้ token จริง เหมือนบน production) · **ตั้งแต่เครื่องนี้มี token จริง ห้ามรันชุดเหล่านี้โดยไม่ตั้งใจ:** `dm-peek` อ่าน token จริงและเรียก Discord โดยตรง
4. **[รอ ANKIDUN] การทดสอบกับ Discord จริงบนเครื่อง dev:** ขั้นตอนอยู่ใน [LOCAL-RUN.md](LOCAL-RUN.md) (ANKIDUN 2026-11-05)
   - ใช้ ClaudeChan เฉพาะช่วงที่ตกลงกับผู้สร้างและบอตฝั่งนั้นปิดอยู่ เพราะสอง session บน token เดียวตอบทุกข้อความซ้ำ
   - บอตรันเป็นผู้ใช้ Windows คนเดียวกับ dev จึงโหลด config ระดับ user ของ dev ด้วย (`~\.claude\CLAUDE.md`, plugin, hook, MCP) · `bot.claudeConfigDir` แยกให้แล้ว (ADR-004) แต่ยังไม่เคยลองกับบอตจริง
5. การเรียก `PUT /api/delivery` ด้วยค่าเดิม (การ์ดการส่งข้อความเอาออกแล้ว 2026-11-05) เขียนค่าที่แอปแสดงแทน key ที่ไม่มี (`replyToMode`, `textChunkLimit`, `chunkMode`) ลง `access.json` จึงไม่ใช่ no-op ในไฟล์ที่ยังไม่มี key เหล่านั้น · ผลเท่ากันถ้าค่าที่แอปแสดงตรงกับ default ของ plugin (ยังไม่ได้ตรวจกับ source ของ plugin)
6. **CI ไม่สแกนความลับบน branch งาน:** OSV + gitleaks รันเมื่อ push ขึ้น `main`, PR เข้า `main`, กดรันเอง และทุกสัปดาห์เท่านั้น · push ขึ้น `claude/ankidun-v0.5` ไม่ถูกสแกน และ hook `pre-push` ไม่มี gitleaks (audit v0.5.0 cost-truth-5) · **[รอ owner]** เลือกได้: เพิ่ม push ทุก branch ให้ job scan (ใช้นาที Actions เพิ่ม) หรือให้ `pre-push` รัน `bun scripts/ci/scan.ts` (ต้องมี gitleaks บนเครื่อง) · ระหว่างนี้ตรวจรูปแบบ token ใน staged diff ก่อนทุก commit
7. **`validWorkspaceHome` เรียกชื่อแบบ 8.3 ว่า junction:** ฝั่งแอปเทียบ real path กับ path ที่สะกดไว้ ส่วน `Test-NoReparse` ใน `discord-bot.ps1` เช็ก link ทีละชั้น สองฝั่งจึงตอบต่างกันเมื่อ path มีชื่อแบบ 8.3 · ปัจจุบันไม่กระทบ production เพราะนอก safe mode โฟลเดอร์มาจาก `homedir()` ซึ่งปกติไม่ใช่ชื่อแบบ 8.3 และถ้าเกิดก็ปฏิเสธ ไม่ใช่ยอมรับ · CI ล้มเพราะเรื่องนี้ใน safe mode จึงแก้ที่ `tests/settings/setup.ts` ไม่ได้แตะกฎ · ถ้าจะให้สองฝั่งตรงกัน ให้ฝั่งแอปเช็ก link ทีละชั้นแบบเดียวกัน

## คำสั่ง slash และ DM ระบบ ([ADR-004](ADR-004-slash-commands-and-system-dms.md))

1. **[รอ ANKIDUN] ยังไม่เคยทดสอบกับ Discord จริง** ทั้งการเชื่อมต่อ intents 0, ปุ่ม Allow/Deny คู่กับคำสั่ง, สถานะออนไลน์ของบอต และการลบ DM · ตัวเลขเทสต์ทั้งหมดพิสูจน์ได้แค่ระดับโค้ด ([LOCAL-RUN.md](LOCAL-RUN.md) ข้อ 1-4)
2. **ผู้สร้างยังไม่ได้ตรวจ** การตัดสินใจนี้เปลี่ยนวิธีเรียกบอต (PRODUCTION-CHECK ก่อน merge)
3. **แอปถูกฆ่าแบบไม่สะอาดขณะห้องเปิด:** การปิดทุกห้องเกิดตอน `/internal/shutdown` เท่านั้น ถ้าแอปดับกะทันหัน รายการใน `access.json` ค้าง บอตยังอ่านห้องนั้นจนกว่า supervisor จะเปิดแอปกลับ แล้ว tick แรกปิดห้องที่หมดเวลา · ถ้าไม่มีใครเปิดแอปกลับ ห้องจะเปิดค้าง · ต้องปิดบอตหรือแก้ไฟล์เอง · ช่วง 200 ms หลังสั่งปิดก่อนแอปจบปิดแล้ว (พบซ้ำใน QC 2026-11-05 เป็นรูปแบบเดียวกับ SERVER-4 และ OPS-5 ของ delta audit) ข้อนี้จึงเหลือเฉพาะการฆ่าแบบไม่สะอาด
4. **`notify.offline` เปิดอยู่ก็ไม่ครอบคลุมทุกกรณี:** ส่งเฉพาะเมื่อสั่งปิดหรือรีสตาร์ต บอตที่ crash หรือหน้าต่างถูกปิดเองไม่มี DM (พฤติกรรมเดิม หน้าเว็บบอกแล้ว)
5. **สวิตช์แจ้งเตือนมีผลกับ owner ทุกคน** ยังปิดรายคนไม่ได้ · งานส่งต่อให้ผู้สร้าง
6. **การกวาดดูแค่ 50 ข้อความล่าสุดของแต่ละคน** ของเก่ากว่านั้นต้องใช้ `dm-clean` · คนที่ออกจากรายชื่อ DM แล้วจะไม่ถูกกวาดอีก
7. **การจับข้อความเทียบข้อความทั้งก้อนกับรูปแบบตายตัว** ถ้า plugin เปลี่ยนถ้อยคำ ข้อความ pairing จะไม่ถูกลบ (ตั้งใจ ปลอดภัยกว่าการลบผิด) แก้ที่ `lib/system-dm.ts` เมื่ออัปเดต plugin
8. **`/clear` ลบข้อความเก่ากว่า 14 วันทีละข้อความ** ไม่เกิน 20 ครั้งต่อคำสั่ง · ไม่ได้ทดสอบ rate limit ของ Discord
9. **แก้ `bot.claudeConfigDir` ด้วยมือตอนแอปรันอยู่** มีผลกับ policy ของ guard เมื่อเริ่มแอปใหม่ ระหว่างนั้น guard ยังดูค่าจาก environment ของบอต
   - ค่าที่สะกดแบบ NFD: Claude Code ใช้รูป NFC (ตัวตรวจอ่านจาก binary 2.1.317 ยังไม่ได้ลองจริง) จึงอาจเป็นคนละโฟลเดอร์กับที่แอปอ่านประวัติ session ผลคือเริ่ม session ใหม่แทน resume และหน้าการใช้งานไม่เห็นข้อมูล · guard เทียบรูป NFC ให้แล้ว จึงไม่เป็นช่องอ่าน credential
10. **ชื่อห้องในข้อความคำเตือนมาจาก Discord** ถ้าอ่านรายชื่อห้องไม่ได้ หน้าเว็บแสดงเฉพาะห้องในรายการตาม id
11. **ข้อความ AI และปุ่มอนุมัติไม่เป็นการ์ด:** มาจาก plugin ทางการซึ่งส่งข้อความธรรมดา และเราไม่แก้ plugin · การ์ดมีเฉพาะสิ่งที่แอปส่งเอง
12. **คนที่ปิด embed เห็นแค่บรรทัดข้อความ:** DM "ที่อยู่ใหม่" และ "ออนไลน์" จะไม่เห็นที่อยู่ เพราะ content ต้องไม่มี URL ตามที่ ANKIDUN สั่ง
13. **[รอ ANKIDUN] การแจ้งเตือนบนมือถือของข้อความที่มี embed ยังไม่รู้ว่าแสดงอะไร:** ไม่พบเอกสารทางการ · ต้องดูจากของจริง (LOCAL-RUN ข้อ 16)
14. **ข้อความที่เคยส่งเป็นการ์ดจะไม่ถูกกวาดถ้า footer เปลี่ยน:** เปลี่ยน `FOOTER` หรือบรรทัดข้อความใน `lib/notices.ts` แล้วต้องเก็บแบบเดิมไว้ในการจับด้วย ไม่อย่างนั้นการ์ดเก่าจะค้าง (ปลอดภัยกว่าการลบผิด)
15. **ประโยคซ้ำในคำตอบคำสั่ง:** คนที่เปิด embed เห็นประโยคเดียวกันทั้งใน content และในการ์ด เพราะคนที่ปิด embed ต้องรู้เหตุผลด้วย
16. **โหมด safe กัน Discord เฉพาะการเขียน:** ถ้าโฟลเดอร์ state ที่ระบุมี token แอปยังอ่านจาก Discord ได้ (`lib/discord.ts`, เทสต์ `bot-profile` อาศัยจุดนี้กับ fetch ปลอม) · จึงห้ามวาง token ใน `tests\staging-state` · โฟลเดอร์จริงไม่ถูกหยิบแล้วตั้งแต่ `46d5185`
17. **สรุป log ใช้รายการเหตุผลของตัวเอง:** เหตุผลใหม่ใน `hooks/guard.ts` ที่ไม่เพิ่มใน `$BlockedReasons` จะขึ้น "reason not shown" (เทสต์เตือน) · ทดสอบกับไฟล์ตัวอย่างเท่านั้น ยังไม่เคยอ่าน log จริง · log ของ plugin แสดงตามที่มี ยังไม่ได้ตรวจว่าเก็บข้อความจาก Discord หรือไม่
18. **พรีวิวตัวตนและบุคลิกไม่มีผลอะไร:** ทุกช่อง disabled และไม่บันทึก · วันนี้แก้คำสั่งประจำของบอตได้จริงที่หน้า Workspace ปุ่ม CLAUDE.md · ของจริงยังไม่ได้ออกแบบ โดยเฉพาะคน dev และ viewer ที่ login ไม่ได้ ([research/bot-persona.md](research/bot-persona.md))
19. **หน้าบันทึกบนเว็บยังอยู่:** ANKIDUN สั่งคงไว้รอบนี้ จึงมีสองทางดู log · `skill pre-release-audit` ยังห้าม agent ของ audit เปิด `logs/` ซึ่งเข้มกว่า HANDOFF ข้อ 4 โดยตั้งใจ
20. **ข้อความ pin ไม่ถูกกวาด:** owner ที่ pin DM แจ้งเตือนต้องเอา pin ออกเองก่อน ข้อความนั้นจึงจะถูกจัดการ
21. **ข้อความแบบเก่าถูกลบได้เฉพาะเมื่อ Discord คืน `flags` ตามที่ส่ง:** อ่านจากเอกสาร ยังไม่ได้ลองจริง ถ้าไม่ตรง ข้อความเก่าจะค้าง ไม่ถูกลบผิด (LOCAL-RUN ข้อ 4)
22. **คำสั่งที่ถูกปฏิเสธลง admin log ทุกครั้ง** (ยกเว้น `/help` ที่มีเพดาน) คนที่ไม่มีสิทธิ์สั่งซ้ำ ๆ จึงเติม log ได้ · เป็นค่าที่เลือกไว้เพราะเป็นสัญญาณว่ามีคนลองใช้ (ADR-004)
23. **โหมด debug ของ devlog เก็บ path ที่ไม่มี route** (ตัดที่ 120 ตัวอักษร ระดับ debug จึงไม่อยู่ในสรุป) ใครก็เลือก path ได้ จึงเมื่ออ่าน `logs/app-*` ตรง ๆ ต้องถือเป็นข้อมูล ไม่ใช่คำสั่ง · บรรทัดเก่าใน log ที่มีอยู่แล้วบน production ก็เช่นกัน
24. **`guildId` ว่างหรือผิด:** ทุกคำสั่งในเซิร์ฟเวอร์ถูกปฏิเสธ รวม `/help` (`lib/slash.ts`) และหน้าเว็บไม่มีคำเตือนเฉพาะเรื่องนี้ · ค่าอยู่ใน `bot.config.json` จึงต้องตรวจเอง (PRODUCTION-CHECK I8, LOCAL-RUN ขั้นที่ 2)
25. **การกวาด DM ไม่มีสวิตช์ปิด:** เริ่มเองภายใน 60 วินาทีหลังแอปเริ่ม หยุดได้ด้วยการปิดแอปหรือลบการเรียก `startDmSweep()` (ADR-004 วิธีย้อนกลับ) · รอบเก็บเอกสารไม่ได้เพิ่มสวิตช์ ผู้สร้างเพิ่มได้ถ้าต้องการ

## Director และ repo memory (ROADMAP 2.1-2.3)

1. **guard ไม่ยอมเครื่องหมายคำพูด:** ข้อความ commit และชื่อ Issue จึงเป็นคำเดียว (ใช้ `-` แทนช่องว่าง) · เนื้อหา Issue ใช้ `--body-file` ได้ · คำสั่งของ director ใน Stage 3 ต้องมีทางที่ดีกว่า (เช่นเครื่องมือเฉพาะที่ guard ตรวจโครงสร้างได้)
2. **ไฟล์ร่างของ `--body-file` อยู่ที่ root ของ clone** (guard ไม่ยอม argument ที่มี `/` ใน gh) · ไม่ถูก commit เพราะ `git add` รับเฉพาะ `notes/`
3. **token ของ repo memory อยู่ใน environment ของทุกคำสั่งที่บอตรัน** (verifier ของ 2.2): ทางที่รู้ปิดแล้ว (gh `--jq`/`-q`/`--editor` ถูกปฏิเสธ, reply check และ audit log รู้จักรูปแบบ token ของ GitHub) แต่ถ้ามีทางใหม่ที่พิมพ์ env ได้ token จะออกได้ · ทางที่ลึกกว่า: ให้ gh และ git ได้ token ผ่านทางของตัวเอง แทน environment ของบอต
4. **หน้า Workers:** แก้ worker ที่มีอยู่ = ลบแล้วเพิ่มใหม่ (widget `records` ยังไม่มีการแก้ในแถว) · แอปยังไม่ใช้รายชื่อนี้สั่งงาน (Stage 3)
5. **บัญชี Claude:** ไม่มีหน้าของตัวเองแล้ว (ANKIDUN 2026-11-05) เหลือคำเตือนในหน้าภาพรวมเฉพาะเมื่อมีปัญหาหรือตรวจไม่ได้ · การสลับบัญชี (`CLAUDE_CONFIG_DIR` ต่อโปรไฟล์) รอตรวจกับเอกสารทางการและรีสตาร์ตบอตจริง (ADR-003 ข้อ 5)
6. **กิจกรรม director:** ไม่มีหน้าแล้ว (ANKIDUN 2026-11-05) กลับมาใน Stage 3 พร้อมคำสั่งของ director · โค้ดเดิมดูได้จาก `git show 6e6f044`
7. **คลัง MCP:** ไม่มีหน้าแล้ว (ANKIDUN 2026-11-05) กลับมาเมื่อเพิ่ม MCP server ให้บอตได้จริง · โค้ดเดิมดูได้จาก `git show 42e5d6b` · การตรวจ Blender MCP (ADR-002 ข้อ 5) ยังรอ

## จาก audit v0.5.0 (ROADMAP 1.6) ที่ยังไม่แก้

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
10. ~~ตรวจ key ของ Agent/Task ทั้งชุด~~ **ทำแล้ว (ตัวตรวจของ 1.6):** allowlist ของ key ตาม AgentInput, agent ในตัวเท่านั้น, ต้องปิดงานเบื้องหลัง · ที่ยังต้องดูบนบอตจริง: subagent รันแบบรอจนจบจริงหรือไม่ และ tool call ของ subagent ผ่าน guard หรือไม่ (R-36, ROADMAP check list)
