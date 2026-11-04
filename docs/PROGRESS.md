# งานที่ค้างอยู่ / วิธีทำต่อ (บันทึก 2026-11-04)

> ไฟล์นี้คือจุดเริ่มต้นเมื่อกลับมาทำต่อ: บอก Claude ว่า "อ่าน docs/PROGRESS.md แล้วทำต่อ"

## สถานะตอนนี้

- [x] ผูก git กับ repo `ThanDK/discord-AI-Assistant-claude` (private)
- [x] commit + tag + push **v0.3.0** (โค้ดชุดที่ deploy อยู่จริง ยังไม่มีการแก้ในรอบนี้)
- [x] ค้นคว้าเครื่องมือสำเร็จรูปแล้ว: ดู [RESEARCH.md](RESEARCH.md)
- [~] ตรวจทั้งระบบ 12 มุมมอง (code-review skill ระดับ max) กำลังรัน
  - ผลที่ได้จะถูกเก็บใน `docs/review/` ทีละมุมเมื่อเสร็จ
  - ถ้าผลหาย ให้รันใหม่ตาม [review/ANGLES.md](review/ANGLES.md)
- [ ] ยังไม่ได้แก้โค้ดรอบ v0.4.0
  - production ยังรันโค้ด v0.3.0
  - tunnel ยังเป็นตัวเดิม (ไม่มี DM ใหม่)

## ลำดับงานที่ต้องทำต่อ

1. **ปิดงานรีวิว** (เก็บผล → ตัดซ้ำ → verify ข้อละ 1 ตัวตรวจ → sweep หาช่องที่หลุด → สรุปไม่เกิน 32 ข้อ)
2. **แก้โค้ด v0.4.0:** รายการ F1–F7 ด้านล่าง + ผลจากรีวิว
3. **ทดสอบ:** ลำดับด้านล่าง ห้ามส่ง DM โดยไม่จำเป็น
4. **เอกสาร:** เพิ่มแถว v0.4.0 ใน [VERSIONS.md](VERSIONS.md) และย้ายรายการ "สิ่งที่ยังขาด" ไป `GAPS.md`
5. **git:** commit, `git tag v0.4.0`, push
6. **Artifact เชิงลึก (ภาษาไทย):** รายงาน audit + roadmap สำหรับบอต director/coordinator
7. **ReportFindings:** รายงานผลรีวิวอีกครั้ง พร้อมสถานะการแก้ (`outcome`) ของแต่ละข้อ

## รายการแก้ที่ออกแบบไว้แล้ว (v0.4.0)

### F1 — `settings-app/hooks/guard.ts` (สำคัญที่สุด)
- **ครอบคลุมเครื่องมือ `PowerShell`**
  - ตอนนี้ matcher มีแต่ `Bash` แต่ Claude Code บน Windows มีเครื่องมือ PowerShell ด้วย
  - ต้องแก้ทั้ง matcher ใน `HOOKS.guard` (`lib/store.ts`) และการตรวจใน guard
- **`mcp__plugin_discord_discord__reply` ที่มี `files`**
  - ทุกไฟล์ต้องอยู่ใน `bot/` หรือ inbox และต้องไม่ใช่ไฟล์ลับหรือไฟล์ config
  - ใช้ `realpathSync.native`
  - บล็อก path แบบ UNC และ device (`\\`, `//`, `\\?\`)
- **คำสั่ง git** (เพราะได้รับอนุญาตโดยไม่ถาม)
  - บล็อกตัวเลือก: `--output`, `--upload-pack`, `--receive-pack`, `--no-index`, `--ext-diff`, `--textconv`, `--git-dir`, `--work-tree`, `-c`, `--config-env`, `ext::`
  - บล็อกอักขระ shell `> < | ; & \` $(`
- **ตอนเริ่มแอป:** ต้องซิงก์ matcher ของ hook ที่เปิดอยู่ใน `bot/.claude/settings.json` ใหม่
  - ไฟล์เดิมจะคง matcher เก่าไว้จนกว่าจะกดบันทึก hooks
  - เพิ่ม `syncHooks()` ใน `migrate`

### F2 — สิทธิ์กดอนุมัติคำสั่งผ่าน DM
- plugin ส่งปุ่ม Allow/Deny ให้ **ทุกคนใน DM allowlist** ([#6535](https://github.com/anthropics/claude-plugins-official/issues/6535))
- `warnings()` ใน `public/app.js`: เตือนเมื่อมีคนที่ไม่ใช่ owner เปิด DM อยู่ ขณะใช้โหมด manual หรือ auto
- `userModal`:
  - แสดงคำเตือนเมื่อ role ไม่ใช่ owner และเปิด DM อยู่
  - ตอนลด owner ลงเป็นบทบาทอื่น ให้ DM เริ่มต้นเป็นปิด
- แก้ข้อความที่ผิด:
  - `MODES.manual` และคอลัมน์ "ถามก่อน" ในหน้าสิทธิ์ (บอกว่าส่งถึง owner เท่านั้น ซึ่งไม่จริง)
  - `ROLE_DESC.dev/viewer`
  - `LOCK_ITEMS.readsConfined` ให้ตรงหลังทำ F1
- ตอนนี้ ANKIDUN เป็น viewer แต่ยังเปิด DM อยู่ จึง **ยังกดอนุมัติคำสั่งบนคอมได้** ← ต้องให้ owner ตัดสินใจ

### F3 — ค่าใช้จ่าย
- ใส่คำบอกต้นทุนในตัวเลือกโมเดล เทียบกับ Sonnet:
  - Haiku ~1/20
  - Sonnet 1×
  - Opus ~2×
  - Fable ~5×
  - (อิงราคา API: [RESEARCH.md](RESEARCH.md) §5)
- ถามยืนยันเมื่อเลือก Fable หรือ Opus คู่กับ effort xhigh/max
- เตือนในหน้าภาพรวมเมื่อมีคำเรียกบอตสั้นกว่า 4 ตัวอักษร (ตอนนี้มี "นาย")
- บอกใน hint ว่า @everyone, @here และ @ยศ ก็ปลุกบอตได้ (plugin ใช้ `mentions.has`)
- บอก owner ให้ตั้งเพดาน extra usage เป็น 0 ที่ claude.ai → Settings → Usage

### F4 — ด่าน OTP อีเมลของ Cloudflare (ระบบสำเร็จรูป ฟรี ไม่ต้องมีบัญชี)
- เพิ่ม config `remoteEmails: string[]`
  - ตรวจรูปแบบเข้ม: `^(\*|[A-Za-z0-9._%+-]+)@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$`
  - เพราะ `Start-Process -ArgumentList` ใน PowerShell 5.1 ไม่ใส่ quote ให้
- `Start-Tunnel` ใน `discord-bot.ps1`:
  - เติม `--allowed-mail a,b`
  - บันทึก `mails` ลงใน `tunnel.json`
- แอป: ถ้ารายชื่ออีเมลเปลี่ยน ให้ restart tunnel (ได้ URL ใหม่ และส่ง DM 1 ครั้ง)
- UI: เพิ่มช่องอีเมลในหน้า "การเข้าถึง"
- ชุดทดสอบ public ต้องรองรับหน้า OTP ของ Cloudflare เมื่อเปิดด่านนี้
- **อีเมลต้องให้ owner กรอกเอง** (ห้ามเดา และห้ามใช้อีเมลจากที่อื่น)

### F5–F7 — อื่น ๆ
- **F5:** คำเตือน "การล็อกความปลอดภัยไม่ครบ" ขัดกันเอง
  - ข้อความบอกให้รีสตาร์ต **แอปตั้งค่า** แต่สั่งให้ใช้ stop-bot/start-bot ซึ่งเป็นการรีสตาร์ตบอต
  - แก้ข้อความ หรือเพิ่มปุ่ม "ซ่อม"
- **F6:** `needsRestart` อยู่แค่ฝั่งเบราว์เซอร์ รีเฟรชหน้าแล้วหาย
  - ฝั่ง server ควรเทียบเวลาที่ config/permissions/hooks เปลี่ยน กับเวลาที่บอตเริ่ม
- **F7:** `discord-bot.ps1 setup` ต้องสร้าง `bot.config.json` และ `bot/roles.json` จากไฟล์ `*.example.json` เมื่อยังไม่มี (ตอนนี้ git-ignore ไว้แล้ว)

## ลำดับการทดสอบ (ห้ามส่ง DM โดยไม่จำเป็น)

1. **staging (โหมดทดสอบ):**
   ```
   tests\staging.ps1 setup
   tests\staging.ps1 start
   tests\staging-test.ps1
   tests\local-api-test.ps1 -Port 7979 -Root tests\staging -StateDir tests\staging-state -Safe
   ```
   - ข้อที่เรียก Discord ไม่ผ่าน 6 ข้อ เป็นเรื่องปกติ เพราะ staging ไม่มี token
2. **ทดสอบ guard โดยตรง:** ป้อน JSON เข้า `bun settings-app/hooks/guard.ts` ทาง stdin แล้วตรวจ exit code (2 = บล็อก)
3. **deploy:**
   ```
   discord-bot.ps1 settings-stop
   discord-bot.ps1 boot
   ```
   - tunnel ต้องถูก adopt → URL เดิม และไม่มี DM
   - ตรวจด้วย `tests\restart-check.ps1`
4. **production:**
   - `tests\public-test.ps1 -Base <URL>`
   - `tests\local-api-test.ps1` (อย่ารันตอน owner กำลังแก้ค่าอยู่ในแอป)
5. **hooks ของบอต:** มีผลหลังรีสตาร์ตบอต ซึ่งจะส่ง DM ออฟไลน์/ออนไลน์ → **ถาม owner ก่อนรีสตาร์ต**

## สิ่งที่ยังขาด (gaps)

- **ฟีเจอร์ coordinator ยังไม่ได้สร้าง:**
  - `/progress-record`, `/progress-next`
  - โปรไฟล์แบ่งงาน dev A/B
  - Graphify (เฉพาะ code graph), GitHub MCP แบบ read-only
- **คุมการใช้งาน:** ไม่มีเพดานจำนวนข้อความต่อคนต่อชั่วโมง
  - plugin ไม่เปิดให้ดักข้อความ
  - ทางที่เป็นไปได้: watchdog อ่าน audit log แล้วถอดคนออกจากห้องชั่วคราว
- **ไม่มีหน้าแสดงการใช้โควตา** (ข้อความต่อห้อง/ต่อคน)
- **owner 2 คนแก้พร้อมกัน:** ไม่มี ETag หรือ version → ค่าที่อีกคนบันทึกอาจถูกทับ
- **ไม่มีปุ่มสำรอง/นำเข้า config** (ไฟล์ runtime ไม่อยู่ใน git)
- **sandbox ของ Bash:** ต้องใช้ WSL2 เพราะ Windows แบบ native ไม่รองรับ
- **URL คงที่ + Discord OAuth:** ต้องใช้ Tailscale (owner ต้องสมัครเอง)
- **บั๊กของ plugin ทางการ:** #6535, #6929, #1174 (รอ Anthropic แก้)
- **ชุดทดสอบ:** ยังไม่มี CI และบางชุดยิงไปที่ production

## เรื่องที่รอ owner ตัดสินใจ

1. ANKIDUN (viewer) ยังเปิด DM อยู่ จึงกดอนุมัติคำสั่งได้ → จะปิด DM หรือคงไว้
2. จะเปิดด่าน OTP อีเมลของ Cloudflare ไหม และใช้อีเมลอะไร (กรอกในแอปเอง)
3. จะย้ายไปใช้ Tailscale ไหม (ต้องสมัครบัญชีและลงแอปทุกเครื่อง)
4. ตั้งเพดาน extra usage เป็น 0 ที่ claude.ai (owner ต้องทำเอง)
