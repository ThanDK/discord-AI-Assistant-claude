# ประวัติเวอร์ชัน

เวอร์ชันตั้งแต่ v0.3.0 มี git tag ของตัวเอง (v0.1.0/v0.2.0 อยู่ก่อนขึ้น git · งานที่เคยเรียก v0.5.0 รวมอยู่ใน v0.5.6 ซึ่งไม่มี tag: คือ commit `7d981ff` บน `main`) ดูโค้ดด้วย `git checkout v0.x.y`
เปรียบเทียบสองเวอร์ชันด้วย `git diff v0.3.0 v0.4.0`

| เวอร์ชัน | วันที่ | สรุป | ผลทดสอบ |
|---|---|---|---|
| v0.1.0 | 2026-11-03 | ติดตั้ง plugin Discord ทางการ, จับคู่ owner, สคริปต์ start/stop, แอปตั้งค่าบนเครื่อง | ทดสอบด้วยมือ |
| v0.2.0 | 2026-11-03 | เข้าถึงจากทุกที่ (Cloudflare Quick Tunnel), login ด้วยลิงก์ใช้ครั้งเดียวทาง DM, บทบาท owner/dev/viewer, โหมดห้อง + /active, ล็อกความปลอดภัยของบอต | public 21/22, local 52/52 |
| v0.3.0 | 2026-11-03 | HSTS, หมดอายุเมื่อไม่ใช้ 3 วัน, สวิตช์แจ้งเตือน DM, โหมดทดสอบ (staging), tunnel อยู่รอดเมื่อรีสตาร์ตแอป | staging 22/22, public 22/22, local 52/52 |
| v0.4.0 | 2026-11-04 | ตรวจทั้งระบบ 2 รอบ (12 มุมมอง, ~130 ข้อ) แก้ guard, server, สคริปต์, UI และเพิ่มด่าน OTP อีเมลของ Cloudflare | guard 50/50, staging 22/22 + 45/51 (6 ข้อต้องใช้ token จริง), public 22/22, production API 52/52, deploy ไม่มี DM |
| v0.5.6 · คำสั่ง slash | 2026-11-05 | **ANKIDUN ริเริ่มและตัดสินใจ รายละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาอนุมัติ ผู้สร้างยังไม่ได้ตรวจ ([ADR-004](ADR-004-slash-commands-and-system-dms.md)):** `/on` `/off` `/clear` `/help` ผ่านการเชื่อมต่อของแอปแบบ intents 0, ห้องที่ปิดจริง, layout v6, ลบ DM ระบบ และ `dm-clean`, `slash-remove`, `bot.claudeConfigDir`, การ์ด embed รูปแบบเดียว, สรุป log `discord-bot.ps1 logs`, พรีวิวตัวตนและบุคลิกที่ไม่เชื่อมกับบอต, 14 ช่องบนเว็บ · ยังไม่ tag ยังไม่ผ่าน audit เต็มของเวอร์ชัน · deploy บนเครื่องจริงและรวมเข้า `main` แล้ว 2026-11-05 ตามคำสั่งผู้สร้าง · **คำสั่งในห้องจริงยังไม่ได้ทดสอบ** ([LOCAL-RUN.md](LOCAL-RUN.md)) | `6f9ce88`: guard 327/327, unit 704/704, checks 6/6, settings-api 37/37, staging 23/23, oauth 11/11, funnel 18/18, local-api 53/54, http 64/64, workspaces 20/20, switch 47/47, usage 14/14, memory 11/11, director 11/11, launcher 5/5, release 31/31, shutdown 12/12, env-check exit 0, scan สะอาด · หลังแก้ห้องที่กลับมาเปิดหลังสั่งปิด: unit 707/707, checks 6/6, local-api 53/54, shutdown 12/12, scan สะอาด (ชุดอื่นไม่ได้รันซ้ำ) |
| **v0.6.0** | 2026-11-10 | **ผู้สร้างสั่ง "merge เข้า main เลย และอัพ version":** ทุกอย่างบน `develop` ตั้งแต่ v0.5.6 รวม 53 commit เข้า `main` แบบ fast-forward และติด tag `v0.6.0` · ระบบ role ที่ตัวกันเช็ก Discord id ของคนสั่ง ([ADR-005](ADR-005-roles-and-angular-web.md)) · หน้าเว็บ Angular ครบทุกหน้า ชุดหน้าตาใหม่ ฟอนต์ไทยฝังมากับแอป ([ADR-007](ADR-007-ui-rework.md)) · หน้าเว็บเร็วขึ้นผ่าน Tailscale ([ADR-006](ADR-006-web-speed-over-tailscale.md)) · แอปรับคำขอคุยเอง และแจ้งเตือนรายคน · ย้ายเครื่องด้วยไฟล์ดับเบิลคลิก 3 ตัว ([ADR-008](ADR-008-new-machine.md)) · ตรวจใหญ่ 2 รอบและลองเจาะจริง ([รายงาน](review/2026-11-10-audit/REPORT.md)) · รายละเอียดอยู่ในสองแถวถัดไป · แอปบนเครื่องจริงรันจาก `2941e61` (commit หลังจากนั้นเป็นชุดทดสอบและเอกสาร จึงไม่ต้อง deploy) | `checks.ps1` 9/9 (guard 490, settings unit 1,570, hooks 68, zip ที่ถูกดัดแปลง 15/15) · `attack-test` 82/82 · บน staging วัดที่ `2941e61` ซึ่งโค้ดของแอปไม่เปลี่ยนหลังจากนั้น: settings-api 35/35, staging 23/23, local-api 53/54 (ข้อ lookup owner ต้องใช้ token จริง), oauth 11/11, funnel 18/18, http 64/64, shutdown 12/12, no-people-check 5/5 · **ยังไม่ได้ทำ:** `/code-review ultra` (ผู้สร้างรันเอง คิดเงิน), ย้ายเครื่องจริง, ลองด้วยโปรแกรมอ่านจอจริง, ชุดตรวจของ GitHub กับขั้น zip ใหม่ (รันครั้งแรกตอน push นี้) |
| **v0.6.1** | 2026-11-10 | **แก้บั๊กที่ชุดตรวจของ GitHub จับได้หลัง v0.6.0:** ชุดตรวจของ GitHub ล้มครั้งแรกที่ v0.6.0 เข้า `main`: 4 ข้อใน `web-contract.test.ts` (`/api/state`, `/api/status`, `/api/funnel`, `/api/claude-account`) ได้ "การเชื่อมต่อถูกตัด" แทนคำตอบ · **ต้นเหตุอยู่ในแอป:** Bun ปิดการเชื่อมต่อที่เงียบเกิน 10 วินาที แม้ตัวจัดการคำขอยังรอ `discord-bot.ps1` อยู่ (เอกสารของ Bun: `idleTimeout` ค่าเริ่มต้น 10 สูงสุด 255) ขณะที่แอปยอมให้สคริปต์รันได้ 60 วินาที (`system.scriptTimeoutSec`) · บนเครื่อง GitHub สคริปต์ใช้เกิน 12 วินาที หน้าเว็บจึงเห็นการเชื่อมต่อถูกตัด ไม่ใช่คำตอบหรือ 504 ของแอป · บนคอมผู้สร้างสคริปต์ตอบใน 1-2 วินาทีจึงไม่เคยเห็น แต่เกิดได้ตอนเครื่องช้า · **แก้:** คำขอที่ล็อกอินแล้วรอได้เท่าเวลาของสคริปต์บวก 15 วินาที (`socketWaitSec` ใน `lib/script.ts`, `server.timeout` ต่อคำขอ) · คนที่ยังไม่ล็อกอินยังใช้ 10 วินาทีเดิม | `checks.ps1` 9/9 (guard 490, settings unit 1,574, hooks 68, zip 15/15) · เทสต์ใหม่ `slow-script.test.ts` ใช้ตัวแทน PowerShell ที่ตอบช้า 13 วินาที: ล้มก่อนแก้ ผ่านหลังแก้ · ชุดบน staging รันซ้ำหลังแก้ (ตัวเลขใน HANDOFF แถว v0.6.1) · **ยังไม่ยืนยัน:** ทำไมสคริปต์ช้าบนเครื่อง GitHub (ไม่ได้วัดที่นั่น) จึงขยายเวลาของเทสต์ 4 ข้อนั้นเป็น 90 วินาที ให้เห็นคำตอบจริงของแอปในรอบถัดไป |
| หลัง v0.6.1 · **ยังไม่มีเลขรุ่นและไม่มี tag** (ผู้สร้างตัดสินเลขรุ่น) | 2026-11-11 | **ผู้สร้างสั่ง push เข้า `main` "ถ้าตรวจแล้ว":** หน้าเว็บหลังเปลี่ยนฟอนต์ไทย: หน้าการใช้งาน (กราฟ) ทำใหม่ทั้งหน้า, layout ที่เพี้ยนบนมือถือ, ตัวหนังสือเล็ก ([ADR-007](ADR-007-ui-rework.md) ท้ายไฟล์) · ตัวตรวจหน้าจอ `bun run look` ด้วย Playwright และสไตล์แยกเป็นส่วนกลางกับไฟล์ของแต่ละหน้า ([ADR-009](ADR-009-look-check-and-styles.md)) · ไม่ได้แตะ server, ตัวกัน หรือสคริปต์ของบอต | `checks.ps1` 10/10 (ข้อใหม่: ตัวตรวจหน้าจอ 32/32 แล้วเป็น 48/48 เมื่อเพิ่มจอ 900 px) · ชุดตรวจของ GitHub บน `main` ผ่านที่ `3611cb0` (ตัวตรวจหน้าจอขึ้น SKIP ที่นั่น) · ตรวจหน้าการใช้งานกับแอปจริงและตัวเลขจริงแล้ว ([ADR-009](ADR-009-look-check-and-styles.md)) · ย้ายสไตล์แล้วหน้าตาต่างกัน 0 จาก 10,822 ชิ้น · deploy แล้ววันเดียวกัน (`restart-check` ทุกบรรทัด `True`, แอปรันจาก `6338ee4`, ที่อยู่บนเครื่องและ Funnel ส่งไฟล์ชุดใหม่) · **ยังไม่ได้ทำ:** ดูหน้ากราฟด้วยข้อมูลจริง, ตัวตรวจหน้าจอบน CI ของ GitHub (ขึ้น SKIP), ชุดที่ต้องรันบน staging ไม่ได้รันซ้ำเพราะไม่ได้แก้ฝั่ง server |
| รวมใน v0.6.0 · role, หน้าเว็บ Angular และความเร็ว | 2026-11-06 ถึง 11-10 | ระบบ role ที่การ์ดเช็ก Discord id ของคนสั่ง ([ADR-005](ADR-005-roles-and-angular-web.md)) · ทุกหน้าเป็น Angular และลบหน้าเก่า · ความเร็วผ่าน Tailscale ([ADR-006](ADR-006-web-speed-over-tailscale.md)): Zod ไม่พ่วงภาษา, บีบอัด, จำไฟล์ตามชนิด, เปิดแอป 1 รอบคำขอ, ข้อความแยกรายหน้า, ไอคอนมี hash · push เข้า `develop` 2026-11-10 ยังไม่เข้า `main` ยังไม่ tag | `e7032a0`: restart-check 12/12 True (deploy 11-06) · ADR-006: checks 8/8 (guard 355, settings 1,392, hooks 68), http 64/64, oauth 11/11 · ตัวตรวจแยก 2 ด้าน พบ 4 ข้อจริงและแก้แล้ว · release-test ไม่ได้รันซ้ำ · ยังไม่ได้วัดผ่าน Funnel หลัง deploy |
| รวมใน v0.6.0 · ต่อจากแถวบน | 2026-11-10 | แอปรับคำขอคุยเอง (`access.requests`: การเชื่อมต่อคำสั่งขอ intent `DIRECT_MESSAGES` เพิ่มเมื่อเปิดข้อนี้ จึงไม่ใช่ "intents 0" อีกต่อไป) · แจ้งเตือนรายคน · โฟลเดอร์ของ role ชุดเดียวสำหรับการ์ดและ Claude Code · หน้าเว็บปรับใหม่ทั้งหมดพร้อมฟอนต์ไทย ([ADR-007](ADR-007-ui-rework.md)) · ย้ายเครื่องด้วยคำสั่งเดียว ([ADR-008](ADR-008-new-machine.md)) · dependency ใหม่ 1 ตัว: `@fontsource-variable/noto-sans-thai` 5.3.0 | ตรวจใหญ่ 2026-11-10 ([รายงาน](review/2026-11-10-audit/REPORT.md)): checks.ps1 8/8 (guard 357, settings unit 1,563, hooks 68) · settings-api 35/35 · staging 23/23 · local-api 53/54 (ข้อ lookup owner ต้องใช้ token จริง) · oauth 11/11 · funnel 18/18 · http 64/64 · shutdown 12/12 · no-people-check 5/5 · สแกน 4 lockfile ไม่มีช่องโหว่ |
| รวมใน `develop` · guard ที่รันไม่ได้ต้องหยุดเครื่องมือ | 2026-11-05 | `onFailure: "block"` ที่ hook ของ guard · hook ทั้ง 3 ตัวเริ่มด้วย `bun --config=<ไฟล์ว่าง> --no-env-file` · `discord-bot.ps1 guard-check` ก่อนทุกการเปิดและก่อนการรีสตาร์ต · เหตุผลขึ้นบนหน้าเว็บ · ขั้นต่ำ Claude Code 2.1.295 บังคับจริงตอนเปิดบอต ([ผลทดลอง](research/hook-failure-2026-11-05.md), `af0604d`) | guard 332, unit 716, tools 68, ชุดบน staging ผ่านครบตาม PRODUCTION-CHECK · restart-check 12/12 True ที่ `ed3bc47` (owner รัน 16:13) ไม่มี DM · บนบอตจริง 16:23 การอ่านนอกโฟลเดอร์ผ่าน DM ถูกปฏิเสธด้วย hook แบบใหม่ |
| รวมใน v0.5.6 · devlog | 2026-11-04 | **devlog ของแอป (ROADMAP 1.1 ส่วน log):** `logs/app-<วัน>.jsonl` ระดับ info/warn/error เสมอ + debug เฉพาะช่วงที่ owner เปิด (`logs.debug` เปิดได้เฉพาะบนคอม + ยืนยัน, ปิดเองหลัง `logs.debugHours`), redaction ตามการออกแบบ + `redact()`, เพดาน `logs.devlogMaxMb`/วัน, อายุเก็บ `logs.devlogRetentionDays`, แท็บ devlog, stdout/stderr ของแอปผ่าน `cmd /d /s /c` ลง `logs/`, `app.previous-run` + `app.killed` จาก settings-stop | unit 312/312, guard 126/126, checks 6/6, settings-api 32/32, staging 23/23, oauth 11/11, funnel 18/18, http 64/64, local-api 50/51, shutdown 10/10, launcher 5/5, env-check 0 · deploy 1 ครั้ง ตรวจ 7/7 True ไม่มี DM (restart-check ค้างใน launcher เดิม แก้แล้ว) |
| รวมใน v0.5.6 · S2 + audit กลุ่ม 1 + DevOps | 2026-11-04 | **DevOps** CI ฟรี, สแกน OSV + gitleaks, `toolchain.json` แหล่งเดียว (`f92a7bf`, [DEVOPS.md](DEVOPS.md)) · **guard กลุ่ม 1** R-3 (option ของ git/gh เป็น allowlist), R-7 (WebFetch ปฏิเสธที่อยู่ภายในตาม address), R-34 (`files` ต้องเป็นรายการ path), R-9 + launcher `.cmd` เรียก PowerShell ด้วย path เต็ม (R-21) (`e0fce5e`) · **S2** confirm gate เดียวของทุกการเขียน setting (`28f3de5`) + หน้าเว็บ ES modules สร้างจาก `GET /api/schema` (`bf4a968`, owner ยังไม่ได้ดู UI: ROADMAP 0.3) · **delta audit must-fix** SETTINGS-3/4/5, FRONTEND-1, OPS-1 (`3f7ea79`) · โปรไฟล์บอตตาม Discord (`8dba90e`) | `e0fce5e`: guard 126/126, checks 6/6 (ยังไม่ได้ลองเจาะ guard แบบอิสระ) · `bf4a968`: bun 263/263, settings-api 24/24, staging 23/23, oauth 11/11, funnel 18/18, local-api 50/51, http 64/64, shutdown 7/7, deploy ไม่มี DM (ยังไม่ได้ตรวจด้วยมือในเบราว์เซอร์) · `3f7ea79`: bun 278/278, checks 6/6, staging 23/23, oauth 11/11, funnel 18/18, http 64/64, shutdown 7/7, settings-api 24/24, local-api 50/51, env-check exit 0, deploy 1 ครั้ง · `8dba90e`: bun 279/279, checks 6/6 |
| รวมใน v0.5.6 | 2026-11-04 | P1 Login with Discord (OAuth2 + PKCE) · P3 Tailscale Funnel บน listener แยก (เข้าได้เฉพาะ Discord) · เอกสารส่งต่อ + skill `project-handoff` · งานวิจัย setting 3 ชุด (`docs/research/`) · pre-code workspace (กฎโฟลเดอร์ใน app/guard/ps1, การ์ดอ่านอย่างเดียว) · ps1 ตรวจ permissionMode/model/effort ก่อนเริ่มบอต (ปิดช่อง bypass ที่พิมพ์มือ) · [ADR-002](ADR-002-settings-schema-and-workspaces.md) · **P2** route ทั้งหมดย้ายไป Hono 4.13.13 (zod 4.6.7 ติดตั้งพร้อมกัน) · **S1** schema เดียวของทุก setting (zod + meta), migration v1-v5, `GET /api/schema`, `GET/PATCH /api/settings`, endpoint เดิมสร้างบน service | guard 50/50, staging 22/22, oauth 11/11, funnel 17/17, API staging 50/51 (เดิม 45/51; ดู P2), http 49/49, settings-api 24/24, bun test 85/85, deploy ไม่มี DM (4 ครั้ง) |

## Dependency ที่ตรวจแล้ว (settings-app)

กฎ: package ทางการ, OSV สะอาด, เวอร์ชันออกมาแล้ว ≥14 วัน (ยกเว้น security fix), pin ตรงตัวใน `package.json` + `bun.lock`, ติดตั้งด้วย `bun install --exact`

| package | เวอร์ชัน | ออกเมื่อ (อายุตอนติดตั้ง) | ต้นทาง / ผู้ดูแล | OSV (2026-11-04) | dependency | integrity ใน bun.lock = registry | เหตุผลที่เลือกเวอร์ชันนี้ |
|---|---|---|---|---|---|---|---|
| `oauth4webapi` | 3.8.8 | ตรวจตอน P1 (`39a371a`) | github.com/panva/oauth4webapi | สะอาด (ตอน P1) | ไม่มี | ใช่ | Arctic เลิกพัฒนา |
| `hono` | ~~4.13.13~~ → **4.13.16** (`d00946a`) | 2026-11-01 (3 วัน) **ข้อยกเว้น security fix** | github.com/honojs/hono · เผยแพร่โดย GitHub Actions · MIT | OSV ว่างทั้งสองเวอร์ชัน **แต่ OSV ตามไม่ทัน**: ต้นทางประกาศ 5 advisory วันที่ 2026-11-01 ที่ 4.13.13 โดน (audit F-2) ตัวที่กระทบแอปนี้ GHSA-h7mg-cq63-vhpq: path ที่มี `%0A` ทำให้ middleware `*` ไม่ทำงาน **ทดลองซ้ำบน staging ก่อนอัปเกรดแล้วเป็นจริง** (Host allowlist + header หาย) และหลังอัปเกรดปิดแล้วทั้ง staging และ production | ไม่มี | ใช่ (`sha512-AOLOEhvr…`) · มี attestation | 4.13.13 เดิมเลือกตามกฎ 14 วัน + OSV เท่านั้น จึงพลาด → กฎตรวจ dependency เพิ่มขั้น "อ่าน Security advisories ของ repo ต้นทาง + release notes ตั้งแต่เวอร์ชันที่ pin" |
| `zod` | **4.6.7** | 2026-10-12 (23 วัน) | github.com/colinhacks/zod · npm `colinhacks` · MIT | สะอาด | ไม่มี | ใช่ (`sha512-g8W2D2kU…`) · มี npm provenance | ล่าสุดที่อายุถึง 14 วัน |
| `@discordjs/ws` | **2.0.4** ([ADR-004](ADR-004-slash-commands-and-system-dms.md)) | 2025-11-10 (ประมาณ 360 วัน) | github.com/discordjs/discord.js (repo ทางการของ discord.js) · มี npm provenance · Apache-2.0 | สะอาดทั้ง OSV และ GitHub Advisory DB (2026-11-05) | 14 ตัว ตารางด้านล่าง | ใช่ | client ของ gateway ที่พร้อมใช้และผ่านกฎข้อ 7 ของ HANDOFF · resume, heartbeat, close code และคิว IDENTIFY เป็นจุดที่พลาดง่ายถ้าเขียนเอง |

**dependency ของ `@discordjs/ws`** (ทุกตัวอายุเกิน 14 วัน สะอาดทั้ง OSV และ GitHub Advisory DB ที่เวอร์ชันนี้ · ติดตั้งด้วย `bun add --exact @discordjs/ws@2.0.4 --ignore-scripts --minimum-release-age 1209600` · script `prepare` ของ `magic-bytes.js` และ `undici` ไม่รันเมื่อเป็น dependency)

| package | เวอร์ชัน | หมายเหตุ |
|---|---|---|
| `@discordjs/collection` | 2.1.1 | |
| `@discordjs/rest` | 2.6.3 (2026-07-19) | ติดมาเป็น dependency แต่ไม่ถูกโหลดตอนรัน: `lib/gateway.ts` ส่ง `rest` ของแอปเอง (`.get` ผ่าน `lib/discord.ts`) ให้ client |
| `@discordjs/util` | 1.2.0 | |
| `@sapphire/async-queue` | 1.5.5 | |
| `@sapphire/snowflake` | 3.5.5 | |
| `@types/node` | 26.6.5 | type เท่านั้น |
| `@types/ws` | 8.18.2 | type เท่านั้น |
| `@vladfrangu/async_event_emitter` | 2.4.7 | |
| `discord-api-types` | 0.38.57 (2026-10-19) | |
| `magic-bytes.js` | 1.13.1 | ของ `@discordjs/rest` ไม่ถูกโหลดตอนรัน |
| `tslib` | 2.8.1 | |
| `undici` | 6.29.1 (2026-10-15) | ของ `@discordjs/rest` ไม่ถูกโหลดตอนรัน · เป็นเวอร์ชันที่แก้ advisory ของวันนั้นแล้ว |
| `undici-types` | 8.9.0 | type เท่านั้น |
| `ws` | 8.22.0 (2026-09-26) | ใหม่กว่า 8.21.0 ที่แก้ advisory · 8.22.1 (2026-10-31) อายุไม่ถึง 14 วันและไม่ใช่ security fix · บน Bun client ใช้ `WebSocket` ในตัว |

ตรวจจากซอร์สที่ติดตั้งแล้ว: ถ้าเน็ตล่ม client ลองต่อใหม่ทุก 500 มิลลิวินาที เว้นแต่จะถูกหน่วงใน `retrieveSessionInfo` ซึ่งเรียกก่อนการต่อทุกครั้ง · `lib/gateway.ts` ใช้จุดนี้ทำ backoff ของการต่อ (`connectDelay`) และใช้ `waitForIdentify` เป็นเพดานของเรา

**ส่วนของ Hono ที่ใช้และไม่ใช้ (ตรวจจากซอร์สที่ติดตั้งแล้ว ไม่ใช่จากความจำ)**
- ใช้: `Hono` (router), `secureHeaders` (ค่า CSP/HSTS/X-Frame-Options ตั้งให้ตรงของเดิมทุกตัวอักษร + header เสริมที่ Hono ใส่เอง: COOP, CORP, Origin-Agent-Cluster, X-DNS-Prefetch-Control, X-Download-Options, X-Permitted-Cross-Domain-Policies, X-XSS-Protection: 0), `bodyLimit` (นโยบาย 64 KiB ตอบ 413 JSON ทั้งแบบมี length และ chunked)
- **Bun `maxRequestBodySize` = 128 KiB เป็นเพดานแข็ง** (`dc0ea82`): ถ้าตั้งเท่ากับ 64 KiB, body แบบ chunked Bun ไม่ปฏิเสธก่อน แต่ throw ระหว่างที่ `bodyLimit` อ่าน stream → client ได้ 413 ของ Bun แต่แอปบันทึกเป็น error 500 พร้อม stack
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
  - `tests/http-test.ps1` ใหม่ 35 ข้อ: header ความปลอดภัยบนทุกชนิดของ response, ลำดับ 401/403/404, body 70 kB (413 JSON) และ 200 kB (เพดาน) ทั้งมี length และ chunked โดยไม่มี error ใน log, `HEAD`, prototype key
  - `staging-test.ps1` ตั้ง `remoteAccess` เองก่อนตรวจ tunnel (เดิมพึ่งค่าที่คัดลอกจาก production; owner ปิด Cloudflare แล้วจึงตก 2 ข้อ)
  - `local-api-test.ps1` ใช้ channel id สมมุติเมื่อไม่มี token → route ห้องทั้ง 4 ตัวถูกทดสอบบน staging เป็นครั้งแรก (45/51 → 50/51; ข้อที่เหลือ `lookup owner` ต้องเรียก Discord จริง) และอ่าน admin log หลังการเขียนของตัวเอง
  - `restart-check.ps1` ตรวจทางเข้าที่เปิดอยู่จริง: Cloudflare (เมื่อเปิด) และ Funnel `https://<pc>.ts.net/health` (เมื่อเปิด)

### S1 — schema เดียวของทุก setting (behaviour เท่าเดิม)

- **`settings-app/lib/settings/`** ([ADR-002](ADR-002-settings-schema-and-workspaces.md))
  - `meta.ts`: `m()` + ชนิดของ metadata (scope, restart, risk, store, legacy, tightenOnly, locked, options พร้อมป้ายราคา) · `SCHEMA_VERSION = 5`
  - `schema/*.ts`: 10 กลุ่ม 41 ค่า (bot, access, delivery, triggers, listen, notify, remote, security, system, workspace) + `locked.ts` (invariant 8 ข้อที่แสดงอย่างเดียว)
  - `leaves.ts`: เดินทั้ง schema ครั้งเดียว ได้รายการค่า + default + ตัวช่วย path ที่ไม่ยอมผ่าน `__proto__`
  - `migrations.ts`: v1 (`ownerId`) → v2 (owners) → v3 (triggers) → v4 (channelModes) → **v5** (`$schemaVersion`, `workspaces.coordinator` = โฟลเดอร์ที่ใช้อยู่, `activeWorkspace`) · สำรองไฟล์ไป `.local/backups/` ก่อนเขียน · ไฟล์ที่ใหม่กว่าแอป = อ่านอย่างเดียวทุกทางที่เขียน
  - `service.ts`: `settings()` (cache ตาม mtime ของ 2 ไฟล์), ค่าที่ผิดในไฟล์กลับเป็น default ทีละค่าและรายงาน, `applyChanges` (ตรวจทั้งเอกสาร → เขียนเฉพาะ key ที่เปลี่ยน ลงไฟล์และตำแหน่งเดิม), ชนกันรายช่อง (409), risk gate (high = 428 ยืนยัน, critical = เฉพาะคอมนี้)
- **API ใหม่:** `GET /api/schema` (JSON Schema + `x-*` + defaults + groups + locked, ETag), `GET /api/settings`, `PATCH /api/settings` `{changes:[{path,from,to}], confirm?}` (`to: null` = กลับค่าเริ่มต้น) บันทึก admin log ทีละค่า
- **endpoint เดิมสร้างบน service:** `PUT config`, `dm-policy`, `delivery`, `triggers`, `notify`, `oauth`, `remote`, `remote-emails` และการตั้ง `oauthBaseUrl` ของ `PUT funnel` (request/response เดิม, หน้าเว็บเดิมใช้ได้, ไม่ถามยืนยันซ้ำเพราะหน้าเว็บถามแล้ว)
- **ค่าคงที่ที่ตอนนี้อ่านจาก settings** (default = ค่าเดิมทุกตัว, มีเทสต์ล็อก): อายุ session 7 วัน / ไม่ใช้ 72 ชม. / ลิงก์ DM 15 นาที (รวมข้อความใน DM) · rate limit 7 ตัว · poll `/active` 3 วินาที · เวลาฟังเริ่มต้น/สูงสุด 15/120 · cache สถานะบอต 8 วินาที · timeout สคริปต์ 60 วินาที · timeout Discord 15 วินาที · cache ชื่อผู้ใช้ 10 นาที · cache รายชื่อห้อง 60 วินาที
- **ค่าเริ่มต้นแหล่งเดียว:** `CONFIG_DEFAULTS`, ค่าเริ่มต้นของ triggers/notify/โหมดห้อง ใน `store.ts` มาจาก schema แล้ว รายชื่อโมเดล/effort/โหมด และ `EMAIL_RE` อยู่ใน schema ที่เดียว (ฝั่ง TS)
- **แก้ที่ต้นเหตุ:** `readConfig()` เคยใส่ default ไว้หน้าไฟล์ ลำดับ key ในไฟล์ของ owner จึงขึ้นกับลำดับของ default → ตอนนี้เติมเฉพาะ key ที่ขาดต่อท้าย การเขียนไม่สลับลำดับไฟล์อีก
- **ลดอายุ session แล้วมีผลกับ session เดิมด้วย** (ตรวจ `created` เพิ่ม) ค่าเท่าเดิมให้ผลเท่าเดิม
- **เทสต์**
  - `bun test ./tests/settings/` **81/81**: schema-lint (ชื่อ/คำอธิบายไทย, กลุ่ม, risk, restart, store, ป้ายของทุก enum, ข้อความยืนยันของค่าเสี่ยง, default parse ผ่าน, `x-*` รอด `toJSONSchema`), default = ค่าเดิมทุกตัว, migration fixture v1-v5 (idempotent, ใหม่กว่าไม่แตะ, key ที่ไม่รู้จักอยู่ครบ, backup), service (เขียนเฉพาะ key ที่เปลี่ยน, ชนกัน 409, 428/ยืนยัน, critical เฉพาะคอมนี้, ค่าล็อก 403, `__proto__`, ไฟล์ใหม่กว่า, ลำดับ key)
  - `tests/settings-api-test.ps1` **24/24** บน staging: สำเนา config จริง migrate เป็น v5 + backup ตรงไฟล์เดิม + key เดิมครบ 16 ตัว, schema/settings/PATCH ผ่าน HTTP รวม 409/428/400/403/CSRF/401 และคืนค่าทุกอย่าง
- **ยังไม่ได้ทำใน S1 (ดู HANDOFF §6)**: หน้าเว็บจาก schema (ทำแล้วใน S2: `28f3de5`, `bf4a968`), เวลาตรวจ tunnel/backoff, port (ล็อกจนถึง S3), อายุเก็บ audit log (owner ตัดสินแล้ว 90 วัน ทำแล้วใน `dd1beb9` ดูหัวข้อ "owner อนุมัติ ADR-002" ด้านล่าง)

### แก้ตาม audit v0.5 ในโค้ดที่ P2/S1 แตะ (`d00946a`)

ที่มา: `docs/review/v0.5-audit/` (session อื่น, snapshot `fba9d88`) · ตรวจซ้ำกับโค้ดปัจจุบันก่อนแก้ทุกข้อ

| ข้อ | แก้อย่างไร | ทดสอบ |
|---|---|---|
| F-2 Hono ต่ำกว่า security release | 4.13.16 (ข้อยกเว้น security fix) | http-test: `%0A` 3 path ยังมี header + Host check (ก่อนอัปเกรดตก) |
| A-2 JSON เสีย → `{}` → ค่ากลับเป็น default | body ที่มีแต่ไม่ใช่ JSON object = 400 ก่อนถึง handler · ไม่มี body = `{}` เหมือนเดิม | http-test 8 ข้อ: hooks/permissions/delivery/oauth/auth ได้ 400 และไฟล์ไม่เปลี่ยน |
| E-4 `listen.json` เสีย → แอปเริ่มไม่ได้ | อ่านแบบไม่ล้ม + ไม่รู้ว่ามี window = ใช้ `mention` · runner ไม่อ่านไฟล์อื่นถ้าเป็น v5 แล้ว | bun: ไฟล์ขยะ → runner ไม่ throw, โหมด `mention` |
| E-5 DM แจ้งเตือนมี token + ลิงก์ localhost | ไม่มี token ในการแจ้งเตือนเลย ชี้ Funnel (ถ้า tailscale เปิดให้แอปนี้จริง) / Cloudflare / "บนคอมนี้" (`lib/notices.ts`) | bun: ทุกชนิด × ทุกทางเข้า ไม่มี `/auth/link`, `t=`, localhost |
| E-8 Funnel ไม่ตรวจผลจริง / เครื่องเปลี่ยนชื่อ | ตรวจสถานะหลังสั่ง (502 ถ้าไม่ตรง), ชื่อเปลี่ยน = ถามยืนยันก่อนเปลี่ยน `oauthBaseUrl`, status ไม่ใช่ JSON = 502 อ่านได้ · `Stop-Funnel` แจ้งเมื่อ 443 เป็นของคนอื่น | **ยังไม่ได้ทดสอบอัตโนมัติ** (ต้องเปลี่ยนสถานะ tailnet) |
| ตรวจสิทธิ์ก่อน `Start-Funnel` (HANDOFF §6A) | `funnel-status` มี `capFunnel/capHttps/port443/cert` · ขาดอะไร throw พร้อมบอกว่าต้องเปิดตรงไหน | อ่านค่าจริงแล้ว = true ทั้งหมด · ทางที่ throw **ยังไม่ได้ทดสอบ** |
| E-2/E-3 ตรวจ regex ข้ามได้ | regex ชุดย่อยที่ปลอดภัยโดยโครงสร้าง (ตัวอักษรตายตัว, `^ $ \b \s`, `?` หลังตัวเดียว, `|`, `(?:)` ชั้นเดียว, ทุกทางเลือก ≥3 ตัว) · ค่าที่พิมพ์มือในไฟล์ที่ผิดกฎไม่ถูกส่งเข้า plugin | bun: ทุกแถวในตาราง audit ถูกปฏิเสธ, รูปแบบปกติผ่าน |

ผลรวม: bun 85/85, http 49/49, staging 22/22, oauth 11/11, funnel 17/17, settings-api 24/24, API 50/51, guard 50/50, restart-check True ทุกบรรทัด

### แก้ตาม REPORT.md กลุ่ม 1 ในไฟล์ของแอปและ ps1 (`df91f2d`)

| ข้อ | แก้อย่างไร | ทดสอบ |
|---|---|---|
| R-2 env ของบอต | allowlist เดียว `settings-app/lib/child-env.json` ใช้ทั้ง `script.ts` (แอป → ps1) และ ps1 (→ claude, แอป, `claude auth status`) ผ่าน `ProcessStartInfo` ที่ล้าง env · หน้าต่างใหม่ใช้ PowerShell ตัวกลางที่มี env สะอาดสั่ง Start-Process · เลิก assign `$env:` · ปฏิเสธถ้า `authMethod` ไม่ใช่ `claude.ai` · คำสั่งใหม่ `env-check` | parent ที่มี `ANTHROPIC_API_KEY`, `CLAUDE_CODE_SIMPLE`, `GUARD_NO_LOG`, `DISCORD_STATE_DIR` + env ของ session Claude Code: ไม่มีตัวไหนหลุด (ส่งแค่ 37 ชื่อ), Path ของ parent ไม่เปลี่ยน, claude ยัง login ด้วย claude.ai · bun: allowlist · **ยังไม่ได้เปิดบอตจริง** (ส่ง DM ต้องถามก่อน) |
| R-4 ผู้อนุมัติ | บันทึกผู้ใช้ต้องมี `dm: true` จริงจึงเข้ารายชื่อ DM · จับคู่ได้ viewer เป็นค่าเริ่มต้น API คืน `role` + `approver: true` · หน้าเว็บยืนยันด้วยข้อความจาก server (ชื่อ, @username, ID, โหมดอนุมัติ, "ได้ปุ่มเหมือน owner") แบบ danger เว้นแต่ dontAsk · ผู้ใช้ใหม่ในหน้าเว็บเริ่มที่ DM ปิด | http-test 4 ข้อ + bun (`pairingConfirm`) |
| R-5 หน้าต่างฟัง | ครอบคลุมเฉพาะการหยุดผ่าน `settings-stop`: ขอ `POST /internal/shutdown` (local + key) ก่อน แอปคืน `requireMention` ตามโหมดของช่อง แต่เก็บ window ไว้ใน `listen.json` ตอนเริ่มใหม่ `reconcile()` เปิดต่อเฉพาะ window ที่ยังไม่หมดเวลา · **ยังไม่ครอบคลุม:** แอป crash, ถูก kill หรือปิดเครื่องโดยไม่ผ่าน `settings-stop` และกรณีแอปไม่ตอบคำขอ shutdown (ps1 kill ต่อเลย) ช่องที่อยู่ใน window ยังฟังทุกข้อความจนกว่าแอปจะเริ่มครั้งถัดไป · ช่วง 200 ms ก่อน exit ที่ `reconcile()` หรือ `/active` ยังเขียน `requireMention:false` กลับได้ (SERVER-4/OPS-5) · `notifyOwners('paired')` มี `.catch` | `tests/shutdown-test.ps1` 7/7: key ผิดได้ 403, ตอบจำนวน window ที่คืน, แอปจบเอง, ช่องกลับเป็นต้องเรียกก่อน, window ยังอยู่ใน `listen.json`, `listen.json` เสียแล้วแอปยังขึ้น · **ไม่ได้ทดสอบ** การเปิดต่อหลังเริ่มใหม่ (staging เป็น SAFE จึงไม่รัน `startListening()`/`reconcile()`) |
| R-11 ส่วนที่สอง | route ของการ์ดเดิมต้องมีช่องที่การ์ดส่งเสมอ (zod ต่อ route) `{}` = 400 · `{}` ไป `/api/funnel` ไม่ปิด Funnel, ไป `/api/oauth` ไม่ลบที่อยู่ | http-test 11 ข้อ |
| R-21 (ส่วน ps1) | ทางลัดเปิดเครื่องใช้ path เต็มของ PowerShell จาก `[Environment]::SystemDirectory` | parse + review |

ผลรวม: bun 90/90, http 64/64, shutdown 7/7, staging 22/22, oauth 11/11, funnel 17/17, settings-api 24/24, API 50/51, `scripts/ci/checks.ps1` 5/5, restart-check True ทุกบรรทัด (deploy นี้เปิดแอปผ่าน env สะอาดเป็นครั้งแรก) · guard (R-3, R-7, R-34) และ `.cmd` (R-21) ทำภายหลังแล้วใน `e0fce5e` · ยังไม่ทำ: ผูกลิงก์ `/auth/dm` กับ browser (R-6 ส่วนท้าย: เสี่ยงทำให้ login จากแอป Discord บนมือถือใช้ไม่ได้ ต้องคุยก่อน), R-5 (ข) ลำดับตอนเริ่ม + โหมดอ่านอย่างเดียว

### owner อนุมัติ ADR-002 + อายุเก็บ audit log 90 วัน

- owner ตอบ "Accept all" ต่อคำแนะนำทั้ง 6 ข้อ (2026-11-04) บันทึกใน ADR-002 หัวข้อ "การตัดสินใจของ owner"
- **setting ใหม่ `logs.auditRetentionDays`** (กลุ่ม ระบบ, ค่าเริ่มต้น **90** = ค่าเริ่มต้นใหม่ตัวเดียวที่ต่างจากพฤติกรรมเดิม เพราะ owner ตัดสิน, 0 = เก็บตลอด, 7-365, risk high + ข้อความยืนยัน) · `pruneAuditLogs()` ใน `lib/logs.ts` ลบเฉพาะไฟล์ชื่อ `audit-YYYY-MM-DD.jsonl` ที่วันเก่ากว่าเส้นตัด ตอนแอปเริ่ม ทุก 24 ชม. และทันทีที่ค่าเปลี่ยน แล้วบันทึกชื่อไฟล์ที่ลบลง admin log (actor `system`) · admin log ไม่ถูกแตะ (ข้อเสนอ 365 วันยังไม่อนุมัติ)
- ก่อน deploy ตรวจชื่อไฟล์แล้ว: audit เก่าสุดคือ 2026-11-03 เส้นตัดคือ 2026-08-06 → deploy ครั้งนี้ไม่ลบอะไร การลบครั้งแรกราว 2027-02-01
- เทสต์: bun 88/88 (ลบเฉพาะไฟล์ที่ควรลบ, 0 = ไม่ลบ, admin/ไฟล์ชื่ออื่นไม่ถูกแตะ, ค่า 1-6 และ 366 ถูกปฏิเสธ)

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
