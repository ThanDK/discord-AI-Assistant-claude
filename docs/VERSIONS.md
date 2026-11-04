# ประวัติเวอร์ชัน

แต่ละเวอร์ชันมี git tag ของตัวเอง ดูโค้ดเวอร์ชันไหนก็ได้ด้วย `git checkout v0.x.y`
เปรียบเทียบสองเวอร์ชันด้วย `git diff v0.3.0 v0.4.0`

| เวอร์ชัน | วันที่ | สรุป | ผลทดสอบ |
|---|---|---|---|
| v0.1.0 | 2026-11-03 | ติดตั้ง plugin Discord ทางการ, จับคู่ owner, สคริปต์ start/stop, แอปตั้งค่าบนเครื่อง | ทดสอบด้วยมือ |
| v0.2.0 | 2026-11-03 | เข้าถึงจากทุกที่ (Cloudflare Quick Tunnel), login ด้วยลิงก์ใช้ครั้งเดียวทาง DM, บทบาท owner/dev/viewer, โหมดห้อง + /active, ล็อกความปลอดภัยของบอต | public 21/22, local 52/52 |
| v0.3.0 | 2026-11-03 | HSTS, หมดอายุเมื่อไม่ใช้ 3 วัน, สวิตช์แจ้งเตือน DM, โหมดทดสอบ (staging), tunnel อยู่รอดเมื่อรีสตาร์ตแอป | staging 22/22, public 22/22, local 52/52 |
| v0.4.0 | 2026-11-04 | ตรวจทั้งระบบ 2 รอบ (12 มุมมอง, ~130 ข้อ) แก้ guard, server, สคริปต์, UI และเพิ่มด่าน OTP อีเมลของ Cloudflare | guard 50/50, staging 22/22 + 45/51 (6 ข้อต้องใช้ token จริง), public 22/22, production API 52/52, deploy ไม่มี DM |
| v0.5.0 (กำลังทำ) | 2026-11-04 | P1 Login with Discord (OAuth2 + PKCE) · P3 Tailscale Funnel บน listener แยก (เข้าได้เฉพาะ Discord) · เอกสารส่งต่อ + skill `project-handoff` · งานวิจัย setting 3 ชุด (`docs/research/`) · pre-code workspace (กฎโฟลเดอร์ใน app/guard/ps1, การ์ดอ่านอย่างเดียว) · ps1 ตรวจ permissionMode/model/effort ก่อนเริ่มบอต (ปิดช่อง bypass ที่พิมพ์มือ) · [ADR-002](ADR-002-settings-schema-and-workspaces.md) · **P2** route ทั้งหมดย้ายไป Hono 4.13.13 (zod 4.6.7 ติดตั้งพร้อมกัน) | guard 50/50, staging 22/22, oauth 11/11, funnel 17/17, API staging 50/51 (เดิม 45/51; ดู P2), http 32/32 (ใหม่) |

## Dependency ที่ตรวจแล้ว (settings-app)

กฎ: package ทางการ, OSV สะอาด, เวอร์ชันออกมาแล้ว ≥14 วัน (ยกเว้น security fix), pin ตรงตัวใน `package.json` + `bun.lock`, ติดตั้งด้วย `bun install --exact`

| package | เวอร์ชัน | ออกเมื่อ (อายุตอนติดตั้ง) | ต้นทาง / ผู้ดูแล | OSV (2026-11-04) | dependency | integrity ใน bun.lock = registry | เหตุผลที่เลือกเวอร์ชันนี้ |
|---|---|---|---|---|---|---|---|
| `oauth4webapi` | 3.8.8 | ตรวจตอน P1 (`39a371a`) | github.com/panva/oauth4webapi | สะอาด (ตอน P1) | ไม่มี | ใช่ | Arctic เลิกพัฒนา |
| `hono` | **4.13.13** | 2026-10-04 (31 วัน) | github.com/honojs/hono · npm `yusukebe` · MIT | ไม่มีช่องโหว่ที่กระทบ (advisory ล่าสุด GHSA-5r4p-p66f-jhc7 serveStatic decode ซ้ำ แก้ใน 4.13.11) | ไม่มี | ใช่ (`sha512-CQ46U0Zk…`) · มี npm provenance | 4.13.14-4.13.16 ออก 2026-10-25 ถึง 11-01 (ไม่ถึง 14 วัน) และไม่มี advisory ที่ต้องรีบตาม |
| `zod` | **4.6.7** | 2026-10-12 (23 วัน) | github.com/colinhacks/zod · npm `colinhacks` · MIT | สะอาด | ไม่มี | ใช่ (`sha512-g8W2D2kU…`) · มี npm provenance | ล่าสุดที่อายุถึง 14 วัน |

**ส่วนของ Hono ที่ใช้และไม่ใช้ (ตรวจจากซอร์สที่ติดตั้งแล้ว ไม่ใช่จากความจำ)**
- ใช้: `Hono` (router), `secureHeaders` (ค่า CSP/HSTS/X-Frame-Options ตั้งให้ตรงของเดิมทุกตัวอักษร + header เสริมที่ Hono ใส่เอง: COOP, CORP, Origin-Agent-Cluster, X-DNS-Prefetch-Control, X-Download-Options, X-Permitted-Cross-Domain-Policies, X-XSS-Protection: 0), `bodyLimit` (64 KiB เป็นด่านที่สอง Bun `maxRequestBodySize` ปฏิเสธก่อนอยู่แล้วทั้งแบบมี length และ chunked)
- ไม่ใช้ `csrf()`: `node_modules/hono/dist/middleware/csrf/index.js` ตรวจเฉพาะ content type แบบฟอร์ม (`isRequestedByFormElementRe`) และผ่านถ้า `Sec-Fetch-Site` **หรือ** Origin ถูก ของเราตรวจทุก mutation ทุก content type ด้วย `X-Requested-With` **และ** Origin allowlist จึงเข้มกว่า
- ไม่ใช้ `serveStatic`: ไฟล์ static มี 5 ไฟล์ในแผนที่ตายตัว ไม่ต้องแปลง URL เป็น path (advisory ในอดีตของ serveStatic ส่วนใหญ่เป็น path traversal บน Windows)
- ไม่ใช้ cookie helper ของ Hono ใน P2 (cookie ยังอยู่ใน `lib/auth.ts` ที่ทดสอบแล้ว)

### P2 — ย้าย route ไป Hono (behaviour เท่าเดิม)

- route ทุกตัวย้าย 1:1 (`server.ts`) แต่ละ listener ส่ง `viaPublic` ของตัวเองเข้า `app.fetch(req, env)` ความเชื่อใจยังมาจาก socket
- **ต่างจากเดิมโดยตั้งใจ (เข้มขึ้นหรือถูกต้องขึ้น เฉพาะ request ที่ผิดรูป)**
  - path ที่มี segment ว่าง (`/api/channels//active`) ไม่ถูกยุบเป็น path อื่นแล้ว → 404 (เดิม `split('/').filter(Boolean)` ยุบให้)
  - path ที่ลงท้าย `/` ไม่ match route (Hono strict)
  - `HEAD` ตอบเหมือน `GET` ไม่มี body (เดิม 404)
  - `:id` ใน URL ถูก percent-decode (id ทุกตัวยังผ่านการตรวจรูปแบบเหมือนเดิม)
- **บั๊กที่เจอและแก้:** `POST /api/pairing/__proto__/approve` (หรือ `constructor`) อ่าน prototype แทนรหัสจับคู่ แล้วใส่ `undefined` ลง DM allowlist ก่อนตอบ 500 → ใช้ `Object.hasOwn` (ต้องเป็น owner ที่ login แล้วจึงยิงได้)
- **`discord-bot.ps1`:** ติดตั้ง package ตาม `bun.lock` ทุกครั้งที่ lockfile เปลี่ยน (เทียบ SHA-256 กับ `node_modules/.installed-lock.sha256`) เดิมติดตั้งเฉพาะเมื่อไม่มี `node_modules` เลย เครื่องที่ pull P2 มาจะเริ่มแอปไม่ขึ้นเพราะไม่มี `hono`
- **เทสต์**
  - `tests/http-test.ps1` ใหม่ 32 ข้อ: header ความปลอดภัยบนทุกชนิดของ response, ลำดับ 401/403/404, body เกิน 64 KiB, `HEAD`, prototype key
  - `staging-test.ps1` ตั้ง `remoteAccess` เองก่อนตรวจ tunnel (เดิมพึ่งค่าที่คัดลอกจาก production; owner ปิด Cloudflare แล้วจึงตก 2 ข้อ)
  - `local-api-test.ps1` ใช้ channel id สมมุติเมื่อไม่มี token → route ห้องทั้ง 4 ตัวถูกทดสอบบน staging เป็นครั้งแรก (45/51 → 50/51; ข้อที่เหลือ `lookup owner` ต้องเรียก Discord จริง) และอ่าน admin log หลังการเขียนของตัวเอง
  - `restart-check.ps1` ตรวจทางเข้าที่เปิดอยู่จริง: Cloudflare (เมื่อเปิด) และ Funnel `https://<pc>.ts.net/health` (เมื่อเปิด)

## v0.4.0 — ตรวจทั้งระบบและอุดช่องโหว่

ผลรีวิวและสถานะทีละข้อ: [review/FIXED-SO-FAR.md](review/FIXED-SO-FAR.md) · สิ่งที่ยังขาด: [GAPS.md](GAPS.md) · ทางต่อ: [ADR-001](ADR-001-login-and-rework.md)

**guard (ส่วนที่เข้มงวดที่สุด)**
- เปลี่ยนจาก "ห้ามคำเหล่านี้" เป็น "ทำได้เฉพาะสิ่งที่อนุญาต" และไม่พึ่งไฟล์อื่นของแอป
- ครอบทุกเครื่องมือ
- อ่านไฟล์ได้เฉพาะ `bot/` และ inbox; เขียนได้เฉพาะ `bot/` (ไม่รวมไฟล์ config และ `CLAUDE.md` ทุกตำแหน่ง)
- shell ทำได้ทีละคำสั่งตามกฎในแอป
- git/gh ทำงานได้เฉพาะใน `bot/repos/` และห้ามใช้ flag อันตราย
- ห้ามส่งลิงก์ login, key หรือ token ลง Discord
- WebFetch ไปได้เฉพาะเว็บสาธารณะ
- บันทึกทุกครั้งที่บล็อก

**server**
- request พังจาก cookie ที่ผิดรูปแบบไม่ได้แล้ว
- สั่งเปิด/ปิดบอตได้ทีละคำสั่ง (บอตไม่ซ้อน 2 ตัว)
- เก็บสถานะ "ต้องรีสตาร์ต" ไว้ฝั่ง server
- tunnel
  - ไม่เปิดเองหลัง owner สั่งปิดแล้ว
  - ไม่ใช้ host API ของ Cloudflare เป็น URL
  - บันทึกว่าแจ้ง URL แล้วก็ต่อเมื่อส่ง DM ถึงจริง
  - ลองใหม่ห่างขึ้นเรื่อย ๆ เมื่อเปิดไม่ขึ้น
- โหมดฟังทุกข้อความไม่ค้างถาวร
- DM แจ้งเตือนมี rate limit

**ค่าใช้จ่าย**
- ป้ายราคาโมเดล + ยืนยันก่อนเลือกค่าแพง
- เตือนคำเรียกบอตที่สั้น
- ปฏิเสธ regex ที่จับทุกข้อความ
- ค่าเริ่มต้นเป็น sonnet/medium

**UI**
- เตือนเมื่อมีคนที่ไม่ใช่ owner กดอนุมัติคำสั่งได้
- ลด owner แล้วปิด DM ให้อัตโนมัติ
- ข้อความตรงกับพฤติกรรมจริง
- สวิตช์ไม่โกหกเมื่อบันทึกไม่สำเร็จ
- หน้าต่างยืนยันไม่ลบฟอร์มที่กำลังแก้

**ระบบสำเร็จรูป:** ด่าน OTP อีเมลของ Cloudflare (`--allowed-mail`) ใส่อีเมลได้ในหน้า "การเข้าถึง"

**สคริปต์**
- Stop ฆ่าบอตก่อนแล้วค่อยแจ้ง
- อ่าน config เป็น UTF-8 และเขียนแบบ atomic
- บอตรันโดยไม่มีเครื่องมือ PowerShell

**เทสต์**
- guard-test 50 กรณี
- local-api-test ใช้ staging เป็นค่าเริ่มต้น
- env ของ staging ไม่รั่วไปคำสั่งอื่น

## v0.3.0 — baseline ที่ขึ้น git

- โค้ดทั้งหมดที่ deploy อยู่ ณ 2026-11-03 15:36
- ไฟล์ runtime (`.local/`, `logs/`, `bot.config.json`, `bot/roles.json`) ไม่ขึ้น git
- ใช้ไฟล์ `*.example.json` เป็นแม่แบบแทน
