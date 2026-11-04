# แก้ไปแล้วในรอบ v0.4.0 (สำหรับ reviewer ที่อ่านต่อ)

ดูโค้ดปัจจุบันใน working tree (`git -C "C:\Discord Project" diff v0.3.0` = ทุกอย่างที่เปลี่ยน)

- **guard.ts (เขียนใหม่)**
  - matcher `*` ครอบทุกเครื่องมือ และปิดไม่ได้
  - อ่านไฟล์ได้เฉพาะใน `bot/` และ inbox; เขียนได้เฉพาะใน `bot/` (ยกเว้น `.claude/`, `roles.json`, `CLAUDE.md`, `.git/`)
  - แปลง path ให้เป็นรูปจริงก่อนตรวจ (realpath) และปฏิเสธชื่อแบบสั้น 8.3, จุดหรือช่องว่างท้ายชื่อ, ADS, UNC
  - shell ทำได้เฉพาะคำสั่งที่ตรงกับกฎ Bash/PowerShell ใน settings, ทีละคำสั่ง ไม่มี operator, ตัวแปร, wildcard, path นอกโฟลเดอร์ หรือ URL
  - git ห้าม `--output`, `--no-index`, `--upload-pack` ฯลฯ; `pull`/`fetch` ทำได้เฉพาะใน `bot/repos/`
  - `reply` แนบได้เฉพาะไฟล์ใน `bot/` หรือ inbox
- **store.ts**
  - `readJson` โยน error เมื่อไฟล์มีอยู่แต่อ่านไม่ได้ (แทนการคืนค่าเริ่มต้นแล้วถูกเขียนทับ)
  - `writeJson` ใช้ชื่อ temp ไม่ซ้ำ และลอง rename ใหม่เมื่อเจอ EPERM/EBUSY
  - โหมดห้องอ่านจาก config อย่างเดียว + มี `migrateChannelModes`
  - ค่าเริ่มต้นเป็น sonnet/medium
  - มี `syncHooks` ตอนเริ่มแอป, `lockdown.guardHook`, `EMAIL_RE`/`remoteEmails`
- **server.ts**
  - `makeCtx` อยู่ใน `try`, อ่าน cookie ด้วย `Bun.CookieMap`, ตั้ง `development:false` + `error` handler, จำกัด body 64 KB
  - สั่งบอตได้ทีละคำสั่ง (mutex), เก็บสถานะ "ต้องรีสตาร์ต" ฝั่ง server, cache สถานะบอต 8 วินาที
  - ปฏิเสธ regex ที่ตรงกับข้อความว่าง
  - บันทึกห้องไม่ปิดโหมดฟังที่กำลังทำงาน
  - เพิ่ม route `PUT remote-emails`
- **script.ts:** ตรวจ exit code ทุกครั้ง และฆ่า process เมื่อ timeout
- **listen.ts**
  - `endWindow` เขียน `access.json` ก่อน
  - มี `reconcile` คืนค่า requireMention ให้ตรงกับโหมด
  - `windowMinutes` (`/active 0` ใช้ค่าเริ่มต้นของห้อง)
  - DM policy `disabled` หยุดการรับ `/active`
- **tunnel.ts**
  - URL_RE ไม่จับ `api.`
  - `adopt` เช็ก `wanted` ก่อนเปิด
  - บันทึกว่าแจ้ง URL แล้วก็ต่อเมื่อส่ง DM สำเร็จจริง
  - ตรวจ pid ซ้ำทุก 3 รอบ (กัน pid ถูกนำไปใช้ใหม่)
  - `disableTunnel` ตั้งสถานะ off ก่อนสั่งหยุด
  - ถ้ารายชื่ออีเมลของด่านเปลี่ยน จะเปิด tunnel ใหม่
- **notify.ts:** ใช้ `lib` ร่วมกับแอป, เคารพสวิตช์แจ้งเตือน, ไม่ส่ง DM ซ้ำเมื่อแอปตอบแล้ว
- **discord.ts:** โหมด SAFE ห้ามเรียกแบบที่ไม่ใช่ GET, timeout 15 วินาที
- **discord-bot.ps1**
  - อ่าน config เป็น UTF-8, ถ้าไม่มี config ให้สร้างจาก example
  - รองรับ `DISCORD_STATE_DIR`
  - `Save-Config` อ่านค่าล่าสุดก่อน แล้วเขียนแบบ atomic
  - `Get-ProcessTree` มี visited set กันวนซ้ำ
  - `Start-Bot` ใช้ mutex
  - `Stop-Bot` ตรวจรายการ process ใหม่หลังส่งแจ้งเตือน
  - รอแอปขึ้นได้นาน 30 วินาที
  - เพิ่มคำสั่ง `settings-start`
  - เพิ่ม `--allowed-mail`

**ยังไม่แก้ (กำลังทำ):**
- `public/app.js` ทั้งหมด (คำเตือน DM approver, ป้ายราคาโมเดล, toggle ที่ไม่ถูกคืนค่าเมื่อบันทึกไม่สำเร็จ, simulator ฯลฯ)
- `tests/staging.ps1` env รั่วไปคำสั่งถัดไป
- `tests/restart-check.ps1`

## รอบที่ 2 (หลังให้ reviewer ทุกตัวอ่านต่อจนครบ)

**ผลรีวิวรอบแรก:** 32 ข้อ แก้แล้ว 31 ข้อ, ข้าม 1 ข้อ (คำเรียก "นาย" เป็นการตัดสินใจของ owner แอปทำได้แค่เตือน)

**แก้เพิ่มจากรอบ 2**

guard:
- ไม่ import ไฟล์อื่นของแอปแล้ว
- ห้าม quote, backslash, `(){}` และ `$` ในคำสั่ง shell (กัน `--"output"` และ subexpression ของ PowerShell)
- git และ gh ทำงานได้เฉพาะใน `bot/repos/`
- ห้าม `rev:path`, `-O<file>`, `gh --repo` และ `gh --web`
- `CLAUDE.md` ทุกตำแหน่งถือเป็นไฟล์ config
- `reply`/`edit` ห้ามมีลิงก์ login, key หรือ token
- WebFetch ไปได้เฉพาะเว็บสาธารณะ
- glob ที่ใช้ `../` ไต่ขึ้นนอกโฟลเดอร์ถูกปฏิเสธ
- เครื่องมือที่ guard ไม่รู้จักและมีช่องคำสั่งหรือ path ถูกปฏิเสธ
- บันทึกทุกครั้งที่บล็อก

server:
- ไฟล์ cache ที่เสียไม่ทำให้แอปเปิดไม่ขึ้น
- ข้อความ error จริงถึง UI
- `limit` เป็น NaN ไม่ได้
- startup ที่เปลี่ยน hook ตั้งสถานะ "ต้องรีสตาร์ต"
- DM แจ้งออนไลน์/ออฟไลน์มี rate limit
- ปฏิเสธ regex ที่ตรงกับข้อความทั่วไปและ regex ที่มี quantifier ซ้อน
- อีเมลถูก normalize เหมือนกันทั้งสองฝั่ง และถ้ารายชื่อไม่เปลี่ยนจะไม่หมุน tunnel
- tunnel ลองใหม่แบบ backoff และตรวจ health ผ่าน URL สาธารณะ
- poller ของห้องว่างได้ cursor ทันที
- post แจ้งในห้องที่ล้มเหลวไม่ทำให้คำสั่งถัดไปหลุด
- การค้นชื่อผู้ใช้ที่ล้มเหลว cache แค่ 30 วินาที

สคริปต์:
- Stop ฆ่าก่อนแล้วแจ้งในพื้นหลัง; start และ stop ใช้ lock เดียวกัน
- เขียน config ด้วย `File.Replace`
- ใช้ `DISCORD_STATE_DIR` เฉพาะโหมดทดสอบ
- ตรวจเวอร์ชัน cloudflared ก่อนเปิดด่านอีเมล
- บอตรันโดยไม่มี PowerShell tool
- ค่าว่างใน example config

UI:
- หน้าต่างยืนยันไม่ลบฟอร์ม
- simulator ตรงกับแอป
- ข้อความโหมด dontAsk
- ข้อความหลังอนุมัติการจับคู่
- polling หลัง start
- หน้าไม่พังจากชื่อหมวดห้อง

**ไม่ได้แก้ (บันทึกไว้ใน [GAPS.md](../GAPS.md)):**
- การแก้ access.json ข้ามโปรเซสยังทับกันได้
- context ของ session บอตโตขึ้นเรื่อย ๆ
- thread ในห้องที่ฟังทุกข้อความ
- โพสต์ของแอปเมื่อมีคนตอบกลับจะปลุก Claude
- เพดานข้อความต่อคน
- credential ของ gh
- การย้าย workspace ของบอตออกนอก repo
- login แบบ OAuth (ดู [ADR-001](../ADR-001-login-and-rework.md))
