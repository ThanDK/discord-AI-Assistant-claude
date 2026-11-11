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
| **v0.6.0** | 2026-11-10 | **ผู้สร้างสั่ง "merge เข้า main เลย และอัพ version":** ทุกอย่างบน `develop` ตั้งแต่ v0.5.6 รวม 53 commit เข้า `main` แบบ fast-forward และติด tag `v0.6.0` · ระบบ role ที่ guard เช็ก Discord id ของคนสั่ง ([ADR-005](ADR-005-roles-and-angular-web.md)) · หน้าเว็บ Angular ครบทุกหน้า ชุดหน้าตาใหม่ ฟอนต์ไทยฝังมากับแอป ([ADR-007](ADR-007-ui-rework.md)) · หน้าเว็บเร็วขึ้นผ่าน Tailscale ([ADR-006](ADR-006-web-speed-over-tailscale.md)) · แอปรับคำขอคุยเอง และแจ้งเตือนรายคน · ย้ายเครื่องด้วยไฟล์ดับเบิลคลิก 3 ตัว ([ADR-008](ADR-008-new-machine.md)) · ตรวจใหญ่ 2 รอบและลองเจาะจริง ([รายงาน](review/2026-11-10-audit/REPORT.md)) · รายละเอียดอยู่ในสองแถวถัดไป · แอปบนเครื่องจริงรันจาก `2941e61` (commit หลังจากนั้นเป็นชุดทดสอบและเอกสาร จึงไม่ต้อง deploy) | `checks.ps1` 9/9 (guard 490, settings unit 1,570, hooks 68, zip ที่ถูกดัดแปลง 15/15) · `attack-test` 82/82 · บน staging วัดที่ `2941e61` ซึ่งโค้ดของแอปไม่เปลี่ยนหลังจากนั้น: settings-api 35/35, staging 23/23, local-api 53/54 (ข้อ lookup owner ต้องใช้ token จริง), oauth 11/11, funnel 18/18, http 64/64, shutdown 12/12, no-people-check 5/5 · **ยังไม่ได้ทำ:** `/code-review ultra` (ผู้สร้างรันเอง คิดเงิน), ย้ายเครื่องจริง, ลองด้วยโปรแกรมอ่านจอจริง, ชุดตรวจของ GitHub กับขั้น zip ใหม่ (รันครั้งแรกตอน push นี้) |
| **v0.6.1** | 2026-11-10 | **แก้บั๊กที่ชุดตรวจของ GitHub จับได้หลัง v0.6.0:** ชุดตรวจของ GitHub ล้มครั้งแรกที่ v0.6.0 เข้า `main`: 4 ข้อใน `web-contract.test.ts` (`/api/state`, `/api/status`, `/api/funnel`, `/api/claude-account`) ได้ "การเชื่อมต่อถูกตัด" แทนคำตอบ · **ต้นเหตุอยู่ในแอป:** Bun ปิดการเชื่อมต่อที่เงียบเกิน 10 วินาที แม้ตัวจัดการคำขอยังรอ `discord-bot.ps1` อยู่ (เอกสารของ Bun: `idleTimeout` ค่าเริ่มต้น 10 สูงสุด 255) ขณะที่แอปยอมให้สคริปต์รันได้ 60 วินาที (`system.scriptTimeoutSec`) · บนเครื่อง GitHub สคริปต์ใช้เกิน 12 วินาที หน้าเว็บจึงเห็นการเชื่อมต่อถูกตัด ไม่ใช่คำตอบหรือ 504 ของแอป · บนคอมผู้สร้างสคริปต์ตอบใน 1-2 วินาทีจึงไม่เคยเห็น แต่เกิดได้ตอนเครื่องช้า · **แก้:** คำขอที่ล็อกอินแล้วรอได้เท่าเวลาของสคริปต์บวก 15 วินาที (`socketWaitSec` ใน `lib/script.ts`, `server.timeout` ต่อคำขอ) · คนที่ยังไม่ล็อกอินยังใช้ 10 วินาทีเดิม | `checks.ps1` 9/9 (guard 490, settings unit 1,574, hooks 68, zip 15/15) · เทสต์ใหม่ `slow-script.test.ts` ใช้ตัวแทน PowerShell ที่ตอบช้า 13 วินาที: ล้มก่อนแก้ ผ่านหลังแก้ · ชุดบน staging รันซ้ำหลังแก้ (ตัวเลขใน HANDOFF แถว v0.6.1) · **ยังไม่ยืนยัน:** ทำไมสคริปต์ช้าบนเครื่อง GitHub (ไม่ได้วัดที่นั่น) จึงขยายเวลาของเทสต์ 4 ข้อนั้นเป็น 90 วินาที ให้เห็นคำตอบจริงของแอปในรอบถัดไป |
| หลัง v0.6.1 · **ยังไม่มีเลขรุ่นและไม่มี tag** (ผู้สร้างตัดสินเลขรุ่น) | 2026-11-11 | **ผู้สร้างสั่ง push เข้า `main` "ถ้าตรวจแล้ว":** หน้าเว็บหลังเปลี่ยนฟอนต์ไทย: หน้าการใช้งาน (กราฟ) ทำใหม่ทั้งหน้า, layout ที่เพี้ยนบนมือถือ, ตัวหนังสือเล็ก ([ADR-007](ADR-007-ui-rework.md) ท้ายไฟล์) · ตัวตรวจหน้าจอ `bun run look` ด้วย Playwright และสไตล์แยกเป็นส่วนกลางกับไฟล์ของแต่ละหน้า ([ADR-009](ADR-009-look-check-and-styles.md)) · ไม่ได้แตะ server, guard หรือสคริปต์ของบอต | `checks.ps1` 10/10 (ข้อใหม่: ตัวตรวจหน้าจอ 32/32 แล้วเป็น 48/48 เมื่อเพิ่มจอ 900 px) · ชุดตรวจของ GitHub บน `main` ผ่านที่ `3611cb0` (ตัวตรวจหน้าจอขึ้น SKIP ที่นั่น) · ตรวจหน้าการใช้งานกับแอปจริงและตัวเลขจริงแล้ว ([ADR-009](ADR-009-look-check-and-styles.md)) · ย้ายสไตล์แล้วหน้าตาต่างกัน 0 จาก 10,822 ชิ้น · deploy แล้ววันเดียวกัน (`restart-check` ทุกบรรทัด `True`, แอปรันจาก `6338ee4`, ที่อยู่บนเครื่องและ Funnel ส่งไฟล์ชุดใหม่) · **ยังไม่ได้ทำ:** ดูหน้ากราฟด้วยข้อมูลจริง, ตัวตรวจหน้าจอบน CI ของ GitHub (ขึ้น SKIP), ชุดที่ต้องรันบน staging ไม่ได้รันซ้ำเพราะไม่ได้แก้ฝั่ง server |
| หลัง v0.6.1 ช่วงหลังของวันเดียวกัน · **ยังไม่มีเลขรุ่นและไม่มี tag** | 2026-11-11 | **ผู้สร้างสั่ง "Yes, merge and deploy" แล้ว "Yes, push":** เทสต์ครอบคลุมขึ้นและด่านความครอบคลุม, ต้นเหตุที่ CI ช้าถูกแก้ (`PSModuleAnalysisCachePath` ใน `child-env.json`), ตัวตรวจชนิดข้อมูล ESLint ตัวตรวจหน้าจอ และเทสต์การกดใช้งานเป็นด่านใน `checks.ps1` และ CI ([ADR-010](ADR-010-test-coverage-and-ci.md)) · `server.ts` แยกเป็นไฟล์ย่อย โค้ดของแอปเปลี่ยนเฉพาะการย้ายและการแก้เล็กที่ ESLint ชี้ ([ADR-011](ADR-011-server-file-split.md)) · skill และเอกสารจัดใหม่ ([ADR-012](ADR-012-skills-and-docs-for-agents.md)) · ไม่ได้แตะ guard | `checks.ps1` 13/13: guard 490/490, ตัวตรวจหน้าจอ 48/48, เทสต์การกดใช้งาน 21/21, unit 1,719 ใน 55 ไฟล์ (96.7% ของบรรทัด), เทสต์เครื่องมือ 76 · `bun run mutate` 144/144 · ชุดตรวจของ GitHub ผ่านที่ `eae8e64` และ `267586d` · แอปจริง deploy จาก `eae8e64` ทุกบรรทัดของ `restart-check` เป็น True ไม่มี DM · `release-test` 31 จาก 34 (กรณีรุ่นใหม่ค้าง: gaps) · ชุดบน staging ไม่ได้รันใหม่ |
| รวมใน v0.6.0 · role, หน้าเว็บ Angular และความเร็ว | 2026-11-06 ถึง 11-10 | ระบบ role ที่ guard เช็ก Discord id ของคนสั่ง ([ADR-005](ADR-005-roles-and-angular-web.md)) · ทุกหน้าเป็น Angular และลบหน้าเก่า · ความเร็วผ่าน Tailscale ([ADR-006](ADR-006-web-speed-over-tailscale.md)): Zod ไม่พ่วงภาษา, บีบอัด, จำไฟล์ตามชนิด, เปิดแอป 1 รอบคำขอ, ข้อความแยกรายหน้า, ไอคอนมี hash · push เข้า `develop` 2026-11-10 ยังไม่เข้า `main` ยังไม่ tag | `e7032a0`: restart-check 12/12 True (deploy 11-06) · ADR-006: checks 8/8 (guard 355, settings 1,392, hooks 68), http 64/64, oauth 11/11 · ตัวตรวจแยก 2 ด้าน พบ 4 ข้อจริงและแก้แล้ว · release-test ไม่ได้รันซ้ำ · ยังไม่ได้วัดผ่าน Funnel หลัง deploy |
| รวมใน v0.6.0 · ต่อจากแถวบน | 2026-11-10 | แอปรับคำขอคุยเอง (`access.requests`: การเชื่อมต่อคำสั่งขอ intent `DIRECT_MESSAGES` เพิ่มเมื่อเปิดข้อนี้ จึงไม่ใช่ "intents 0" อีกต่อไป) · แจ้งเตือนรายคน · โฟลเดอร์ของ role ชุดเดียวสำหรับ guard และ Claude Code · หน้าเว็บปรับใหม่ทั้งหมดพร้อมฟอนต์ไทย ([ADR-007](ADR-007-ui-rework.md)) · ย้ายเครื่องด้วยคำสั่งเดียว ([ADR-008](ADR-008-new-machine.md)) · dependency ใหม่ 1 ตัว: `@fontsource-variable/noto-sans-thai` 5.3.0 | ตรวจใหญ่ 2026-11-10 ([รายงาน](review/2026-11-10-audit/REPORT.md)): checks.ps1 8/8 (guard 357, settings unit 1,563, hooks 68) · settings-api 35/35 · staging 23/23 · local-api 53/54 (ข้อ lookup owner ต้องใช้ token จริง) · oauth 11/11 · funnel 18/18 · http 64/64 · shutdown 12/12 · no-people-check 5/5 · สแกน 4 lockfile ไม่มีช่องโหว่ |
| รวมใน `develop` · guard ที่รันไม่ได้ต้องหยุดเครื่องมือ | 2026-11-05 | `onFailure: "block"` ที่ hook ของ guard · hook ทั้ง 3 ตัวเริ่มด้วย `bun --config=<ไฟล์ว่าง> --no-env-file` · `discord-bot.ps1 guard-check` ก่อนทุกการเปิดและก่อนการรีสตาร์ต · เหตุผลขึ้นบนหน้าเว็บ · ขั้นต่ำ Claude Code 2.1.295 บังคับจริงตอนเปิดบอต ([ผลทดลอง](research/hook-failure-2026-11-05.md), `af0604d`) | guard 332, unit 716, tools 68, ชุดบน staging ผ่านครบตาม PRODUCTION-CHECK · restart-check 12/12 True ที่ `ed3bc47` (owner รัน 16:13) ไม่มี DM · บนบอตจริง 16:23 การอ่านนอกโฟลเดอร์ผ่าน DM ถูกปฏิเสธด้วย hook แบบใหม่ |
| รวมใน v0.5.6 · devlog | 2026-11-04 | **devlog ของแอป (ROADMAP 1.1 ส่วน log):** `logs/app-<วัน>.jsonl` ระดับ info/warn/error เสมอ + debug เฉพาะช่วงที่ owner เปิด (`logs.debug` เปิดได้เฉพาะบนคอม + ยืนยัน, ปิดเองหลัง `logs.debugHours`), redaction ตามการออกแบบ + `redact()`, เพดาน `logs.devlogMaxMb`/วัน, อายุเก็บ `logs.devlogRetentionDays`, แท็บ devlog, stdout/stderr ของแอปผ่าน `cmd /d /s /c` ลง `logs/`, `app.previous-run` + `app.killed` จาก settings-stop | unit 312/312, guard 126/126, checks 6/6, settings-api 32/32, staging 23/23, oauth 11/11, funnel 18/18, http 64/64, local-api 50/51, shutdown 10/10, launcher 5/5, env-check 0 · deploy 1 ครั้ง ตรวจ 7/7 True ไม่มี DM (restart-check ค้างใน launcher เดิม แก้แล้ว) |
| รวมใน v0.5.6 · S2 + audit กลุ่ม 1 + DevOps | 2026-11-04 | **DevOps** CI ฟรี, สแกน OSV + gitleaks, `toolchain.json` แหล่งเดียว (`f92a7bf`, [DEVOPS.md](DEVOPS.md)) · **guard กลุ่ม 1** R-3 (option ของ git/gh เป็น allowlist), R-7 (WebFetch ปฏิเสธที่อยู่ภายในตาม address), R-34 (`files` ต้องเป็นรายการ path), R-9 + launcher `.cmd` เรียก PowerShell ด้วย path เต็ม (R-21) (`e0fce5e`) · **S2** confirm gate เดียวของทุกการเขียน setting (`28f3de5`) + หน้าเว็บ ES modules สร้างจาก `GET /api/schema` (`bf4a968`, owner ยังไม่ได้ดู UI: ROADMAP 0.3) · **delta audit must-fix** SETTINGS-3/4/5, FRONTEND-1, OPS-1 (`3f7ea79`) · โปรไฟล์บอตตาม Discord (`8dba90e`) | `e0fce5e`: guard 126/126, checks 6/6 (ยังไม่ได้ลองเจาะ guard แบบอิสระ) · `bf4a968`: bun 263/263, settings-api 24/24, staging 23/23, oauth 11/11, funnel 18/18, local-api 50/51, http 64/64, shutdown 7/7, deploy ไม่มี DM (ยังไม่ได้ตรวจด้วยมือในเบราว์เซอร์) · `3f7ea79`: bun 278/278, checks 6/6, staging 23/23, oauth 11/11, funnel 18/18, http 64/64, shutdown 7/7, settings-api 24/24, local-api 50/51, env-check exit 0, deploy 1 ครั้ง · `8dba90e`: bun 279/279, checks 6/6 |
| รวมใน v0.5.6 | 2026-11-04 | P1 Login with Discord (OAuth2 + PKCE) · P3 Tailscale Funnel บน listener แยก (เข้าได้เฉพาะ Discord) · เอกสารส่งต่อ + skill `project-handoff` · งานวิจัย setting 3 ชุด (`docs/research/`) · pre-code workspace (กฎโฟลเดอร์ใน app/guard/ps1, guard อ่านอย่างเดียว) · ps1 ตรวจ permissionMode/model/effort ก่อนเริ่มบอต (ปิดช่อง bypass ที่พิมพ์มือ) · [ADR-002](ADR-002-settings-schema-and-workspaces.md) · **P2** route ทั้งหมดย้ายไป Hono 4.13.13 (zod 4.6.7 ติดตั้งพร้อมกัน) · **S1** schema เดียวของทุก setting (zod + meta), migration v1-v5, `GET /api/schema`, `GET/PATCH /api/settings`, endpoint เดิมสร้างบน service | guard 50/50, staging 22/22, oauth 11/11, funnel 17/17, API staging 50/51 (เดิม 45/51; ดู P2), http 49/49, settings-api 24/24, bun test 85/85, deploy ไม่มี DM (4 ครั้ง) |

## Dependency ที่ตรวจแล้ว (settings-app)

ย้ายไป **[DEPENDENCIES.md](DEPENDENCIES.md)** (2026-11-11) · ตารางของ dependency ทุกตัวที่ผ่านการตรวจ: รุ่น วันที่ออก ผล OSV และเหตุผลที่เลือก

**อ่านเมื่อ:** จะเพิ่ม อัปเดต หรือเอา dependency ออก (กฎเหล็กข้อ 7) · บันทึกตัวที่ตรวจผ่านแล้วลงในไฟล์นั้น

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
