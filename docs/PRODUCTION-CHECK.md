# PRODUCTION-CHECK: สิ่งที่ต้องตรวจบนเครื่อง production

> **เอกสารนี้เขียนสำหรับ v0.5.6 (2026-11-05) และยังไม่ได้ปรับตาม v0.6.x:** หน้าเว็บเป็น Angular ทั้งหมดแล้ว มีระบบ role และแอปรับคำขอคุยเอง ขั้นตอนที่อ้างถึงหน้าเว็บหรือพฤติกรรมเดิมอาจไม่ตรง · สถานะปัจจุบันอยู่ที่ [HANDOFF](HANDOFF.md) หัวข้อ "ตอนนี้"

สำหรับผู้สร้างและ AI ของผู้สร้าง เมื่อรับงานจาก branch `claude/ankidun-v0.5` เขียนจาก commit `2f53252` (2026-11-05) และปรับตามการลดหน้าเว็บของ ANKIDUN (`ce31915` ถึง `81b8631`, [ADR-002](ADR-002-settings-schema-and-workspaces.md) หัวข้อสุดท้าย: owner คนที่สองเป็นผู้ริเริ่มและตัดสินใจ รายการละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาตรวจและอนุมัติ และผู้สร้างยังไม่ได้ตรวจ) และคำสั่ง slash ของ ANKIDUN (`fb7c0d8` เป็นต้นมา, [ADR-004](ADR-004-slash-commands-and-system-dms.md): ที่มาเดียวกัน และผู้สร้างยังไม่ได้ตรวจเช่นกัน)

เครื่อง dev ของ ANKIDUN ไม่มีข้อมูล production, `claude` ใน PATH และ Tailscale จึงไม่เคยเปิดบอตหรือเข้า HTTPS จริง (ANKIDUN ใส่ token ของ ClaudeChan เมื่อ 2026-11-05 เพื่อเตรียมทดสอบ งานนี้ไม่ได้ใช้ token นั้น) สิ่งที่ผ่านบนเครื่องนั้นพิสูจน์ได้แค่ระดับโค้ดและ staging ขั้นตอนในเอกสารนี้คือส่วนที่เหลือ เรียงตามลำดับที่ควรทำจริง

**รายงานผลกลับ:** แจ้งรหัสข้อ (เช่น `E2`) พร้อมผ่านหรือไม่ผ่าน และข้อความ error ถ้ามี ข้อที่ไม่ผ่านให้แก้เป็น commit แยกแล้วตรวจข้อนั้นซ้ำ

## 1. อะไรตรวจแล้ว อะไรยังไม่เคยรันจริง

| ส่วน | ตรวจแล้วบนเครื่อง dev | ยังไม่เคยรันจริง | ข้อ |
|---|---|---|---|
| deploy, rollback, supervisor | `release-test` 31/31 ในโหมด safe บน checkout ชั่วคราว | deploy จากแอปรุ่นเก่าที่รันอยู่บน production · `tests\restart-check.ps1` ฉบับใหม่ | C1-C2, H3 |
| guard | `guard-test` 327/327 ด้วย input ที่สร้างขึ้นเอง · **guard ที่รันไม่ได้ต้องหยุดเครื่องมือ:** ทดลองกับ Claude Code ตัวจริงด้วย API จำลอง (`tests/tools/hook-failure.test.ts`) | plugin Discord จริง · การล้มเหลวของ guard บนบอตตัวจริง (ไม่ทำให้พังโดยตั้งใจ) · การโจมตีแบบอิสระ | A4, E2-E4 |
| สลับ workspace, ย้ายออกจาก repo | `switch-test` 47/47 ด้วยบอตจำลอง | `realExecutor` ใน `lib/botctl.ts`, การ trust โฟลเดอร์ | F1-F2 |
| Login with Discord | `oauth-test` 11/11 (ไม่ถึง token endpoint ของ Discord), `funnel-test` 18/18 บน staging | login จริงผ่าน HTTPS หลังแอปย้ายไปรันจาก release copy | D1 |
| `/on`, `/off`, `/clear`, `/help`, การ์ด, การเชื่อมต่อคำสั่ง, ห้องที่ปิดจริง, การลบ DM ระบบ ([ADR-004](ADR-004-slash-commands-and-system-dms.md)) | unit test ด้วย Discord ปลอมและ gateway ปลอม | **Discord จริงทั้งหมด** · การเชื่อมต่อ intents 0 คู่กับ plugin, ปุ่ม Allow/Deny, สถานะออนไลน์, การ์ดบนคอมและมือถือ, ลิงก์ login หลังส่งจริง | [LOCAL-RUN.md](LOCAL-RUN.md), E3, I6-I9 |
| สรุป log `discord-bot.ps1 logs` | `log-digest.test.ts` กับไฟล์ตัวอย่างในโหมด safe · guard กันบอตอ่าน log | **log จริงทั้งหมด** · เนื้อหาจริงของ log plugin | LOCAL-RUN ข้อ 18 |
| repo memory | `memory-test` 11/11 กับ bare repo ในเครื่อง | GitHub จริง, token, credential helper, gitleaks ใน repo memory | G1-G4 |
| worker kit | `worker-kit.test.ts` ตรวจคุณสมบัติของไฟล์ skill | `/director-inbox` บนเครื่องของ dev | G6 |
| หน้าเว็บ | เปิดครบ 11 หน้าบน staging ข้อมูลว่าง, ไม่ล้นจอที่ 375px ทั้งธีมสว่างและมืด, นับได้ 14 ช่องและ 8 ป้าย · การ์ดพรีวิวบุคลิกท้ายหน้าบอตไม่นับเป็นช่องและไม่บันทึกอะไร | ตัวเลขและรายการจากข้อมูลจริง | D2, H2 |
| ค่า internal, hook เปิดเสมอ | unit test และการลองจริงบน staging | ค่าจริงของ production และ hook ที่ production เคยปิดไว้ | I1-I2 |
| `discord-bot.ps1 start`, `memory-token`, `check` | `launch-args` และ `env-check` เท่านั้น | เส้นทางจริงทั้งหมด (ต้องใช้ token) | C3, E1, E5, G1 |

**ผลเทสต์ที่ `6f9ce88`:** checks 6/6 (guard 327, unit 704) · settings-api 37/37 · staging 23/23 · oauth 11/11 · funnel 18/18 · local-api 53/54 · http 64/64 · workspaces 20/20 · switch 47/47 · usage 14/14 · memory 11/11 · director 11/11 · launcher 5/5 · release 31/31 · shutdown 12/12 · env-check ผ่าน · scan สะอาด · **ไม่มีชุดไหนต่อ Discord จริง**

**ผลเทสต์ที่ `af0604d` (guard ที่รันไม่ได้ต้องหยุดเครื่องมือ, บนเครื่องจริง):** checks ผ่านทุกข้อ (guard 332, unit 716, tools 68 ซึ่งรวมการทดลองกับ `claude` ตัวจริงด้วย API จำลอง) · settings-api 35/35 · staging 23/23 · oauth 11/11 · funnel 18/18 · local-api 53/54 · http 64/64 · workspaces 20/20 · switch 47/47 · usage 14/14 · memory 11/11 · director 11/11 · launcher 5/5 · release 31/31 · shutdown 12/12 · scan สะอาด · **restart-check ที่ `ed3bc47` True ครบ 12 ข้อ (owner รัน 16:13)** · `guard-check` บนไฟล์จริง `"ok":true` · **บนบอตจริง 16:23:** `Read` นอกโฟลเดอร์ผ่าน DM ถูกปฏิเสธด้วย hook แบบใหม่ และ `Read` ในโฟลเดอร์กับ `reply` ผ่าน · ปุ่มรีสตาร์ตบนเว็บรันขั้น `generate` และ `guard-check` จริงแล้ว 16:17

**หลังแก้ห้องที่กลับมาเปิดหลังสั่งปิด (รอบเก็บเอกสาร 2026-11-05, ต่อจาก `f0eaa05`):** รันซ้ำ checks 6/6 (guard 327, unit 707 เพิ่มเทสต์ 3 ข้อใน `rooms.test.ts`) · scan สะอาด · local-api 53/54 · shutdown 12/12 · ชุดอื่นไม่ได้รันซ้ำ เพราะโค้ดที่เปลี่ยนคือ `lib/rooms.ts` และค่า `since` ของ 2 setting ซึ่งไม่มีโค้ดอ่าน

ตัวเลขที่ต่างจาก `b2d4665` มาจากงานคำสั่ง slash: guard 273 → 327 (โฟลเดอร์ Claude Code ของบอต 36 ข้อ, บอตอ่าน log ไม่ได้ 18 ข้อ) · unit 448 → 704 (เพิ่มชุด rooms, slash, gateway, system-dm, config-dir, notify-switch, rooms-page, cli-safe, log-digest, persona-preview · เอาออก `listen.test.ts` และกฎของ trigger เพราะฟีเจอร์ไม่มีแล้ว) · settings-api 32 → 37 (migration v6) · local-api 53 → 54 (เว็บเปิดห้องไม่ได้ 2 ข้อ แทนข้อเดิมของโหมดฟัง 1 ข้อ) · http 63 → 64 (`/api/triggers` ตรวจว่าได้ 404 แทน, path ของคำขอที่ถูกปฏิเสธไม่เข้า log) · shutdown 10 → 12 (เปิดกลับเมื่อยังมีเวลา, ไม่กลับเมื่อหมดเวลา)

ตัวเลขที่ต่างจาก `2f53252` มาจากฟีเจอร์ที่เอาออกหรือเทสต์ที่เพิ่ม: unit 420 → 448 (เอาออก LOCKED 1 ข้อ, หน้ากิจกรรม 1 ข้อ, คลัง MCP 3 ข้อ · เพิ่มรายการ 17 ช่อง, คำเตือนหน้าภาพรวม, hook เปิดเสมอ ฯลฯ) · http 64 → 63 (`PUT /api/hooks` ไม่มีแล้ว จึงเหลือข้อที่ตรวจว่าได้ 404 ข้อเดียว) · local-api 51 → 53 (เพิ่มการแก้ห้องโดยไม่ส่งเวลาฟัง 2 ข้อ) · director 13 → 11 (เอาออกกิจกรรม 2 ข้อ, คลัง MCP 2 ข้อ · เพิ่ม route ที่เอาออกได้ 404 และหน้าที่เอาออกไม่ถูกเสิร์ฟ)

## 2. ก่อน merge

**สถานะ 2026-11-05:** ผู้สร้างสั่ง push เข้า `main` แล้วก่อนข้อเหล่านี้จะครบ ตารางนี้จึงเป็นการตรวจหลังรวม · A1: CI ของ PR #2 ผ่าน ส่วนงานรวมรัน CI ครั้งแรกตอน push เข้า `main` · A7: ข้อ 1 มีหลักฐานจาก log และ DM จริง (ยังไม่ได้ดูคำเตือนหน้าภาพรวม) ข้อ 2-4 ยังไม่ผ่าน · ข้ออื่นยังไม่มีบันทึกว่าทำ

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| A1 | GitHub | ดู CI ของ PR | job บน `windows-latest` และ `ubuntu-latest` ผ่าน · CI ของ branch นี้รันครั้งแรกตอนเปิด PR |
| A2 | เอกสาร | อ่าน "Decisions to review" ใน [ROADMAP.md](ROADMAP.md) | ค่าที่ AI เลือกแทน owner ทั้งหมดรับได้ ข้อที่ไม่รับให้แจ้งก่อน merge |
| A3 | โค้ด | รีวิว `git diff main...claude/ankidun-v0.5` ตามหัวข้อ 3 | ไม่พบปัญหาที่ต้องแก้ก่อน deploy |
| A4 | โค้ด | owner รัน `/code-review ultra` บน PR (คิดเงิน, ROADMAP 1.7) | ครอบคลุมการโจมตี guard แบบอิสระ ถ้ายังไม่ได้รัน รายการ bypass ที่ว่างแปลว่า "ยังไม่ได้ทดสอบ" |
| A5 | เอกสาร | ผู้สร้างอ่าน [ADR-002](ADR-002-settings-schema-and-workspaces.md) หัวข้อสุดท้าย: ANKIDUN เป็นผู้ริเริ่มและตัดสินใจลดหน้าเว็บ รายการละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาตรวจและอนุมัติ | ยอมรับ หรือคุยกับ ANKIDUN ก่อน merge · ย้อนกลับได้ทีละส่วนตามตารางในหัวข้อนั้น |
| A6 | เอกสาร | ผู้สร้างอ่าน [ADR-004](ADR-004-slash-commands-and-system-dms.md): ANKIDUN เป็นผู้ริเริ่มและตัดสินใจเปลี่ยนเป็นคำสั่ง slash ระบบเดียว รายละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาอนุมัติ และรับ "งานส่งต่อให้ผู้สร้าง" ใน HANDOFF §6 | ยอมรับ หรือคุยกับ ANKIDUN ก่อน merge · **หลัง deploy คำเรียก, regex, `!`, @mention และ `/active` เดิมใช้ไม่ได้ และทุกห้องเริ่มที่ปิด** ควรบอกคนในเซิร์ฟเวอร์ล่วงหน้า |
| A7 | Discord | ณ ตอนเปิด PR ยังไม่ได้ทดสอบตาม [LOCAL-RUN.md](LOCAL-RUN.md) · ผู้สร้างทำข้อ 1-4 เอง ตามหัวข้อ "ใครทำ" ในเอกสารนั้น | ข้อ 1-4 ต้องผ่านก่อน merge เพราะเป็นฐานของทุกอย่าง ถ้าไม่ผ่านต้องทบทวน ADR-004 · E3 และ I9 คือการทำซ้ำบนเครื่องจริงหลัง deploy ไม่ได้แทนข้อนี้ |
| A8 | เอกสาร | ผู้สร้างอ่าน [ADR-003](ADR-003-director-workers-and-memory.md): ANKIDUN ตัดสินข้อหลักเมื่อ 2026-11-04 และไม่มีบันทึกว่าผู้สร้างตรวจแล้ว | ยอมรับ หรือคุยกับ ANKIDUN ก่อน merge |
| A9 | โค้ด | ตัดสินว่าจะรัน full audit ของ v0.5.6 (skill `pre-release-audit`) ก่อน merge หรือไม่ | รอบนี้ ANKIDUN สั่งไม่ทำ review หลาย agent จึงยังไม่ได้ทำ · ถ้าไม่ทำ A3 และ A4 คือการตรวจโค้ดรวมครั้งเดียวของงานหลังข้อ 1.5 |

## 3. จุดที่ควรรีวิวในโค้ด

Audit v0.5.0 ([REPORT](review/v0.5.0-audit/REPORT.md)) ครอบคลุมตั้งแต่ `v0.4.0` ถึงข้อ 1.5 ส่วนการแก้ตาม audit, ข้อ 2.1-2.3 และงานของ ANKIDUN มาทีหลัง แผนเดิมให้มี audit อีกครั้งก่อนเปิด PR แต่ ANKIDUN สั่งไม่ทำ review หลาย agent รอบนี้ **จึงยังไม่ได้ทำ** ผู้สร้างตัดสินใน A9 · ข้อที่ audit พบแต่ยังไม่แก้อยู่ใน [GAPS.md](GAPS.md) หัวข้อ "จาก audit v0.5.0"

| ไฟล์ | เหตุผล |
|---|---|
| `settings-app/hooks/guard.ts` | เปลี่ยนเป็น allowlist และเพิ่มกฎ git/gh ของ memory · การแก้รอบสองของ 2.2 (`bfb89aa`) ไม่ได้ผ่าน verifier รอบที่สาม |
| `discord-bot.ps1` | เปลี่ยนมากที่สุด และเส้นทางจริงของ start, deploy, memory-token ยังไม่เคยรัน |
| `settings-app/lib/botctl.ts` | ควบคุมการเปิดปิดบอตทุกทาง แต่เทสต์ใช้บอตจำลองทั้งหมด |
| `settings-app/lib/memory.ts` | credential helper และการส่ง token ยังไม่เคยเจอ GitHub จริง |
| `settings-app/lib/oauth.ts`, `discordClientId()` ใน `lib/store.ts` | application id ย้ายที่เก็บ และเป็นโค้ดของทางเข้าสาธารณะ |
| `settings-app/lib/rooms.ts`, `lib/slash.ts`, `lib/gateway.ts`, `lib/settings/migrations.ts` ขั้น v6 | ระบบคำสั่งใหม่ (ADR-004): เขียน `access.groups`, ตัดสินสิทธิ์จาก payload, นับ IDENTIFY, ย้ายข้อมูลห้อง · ยังไม่เคยเจอ Discord จริงหรือข้อมูลจริง |
| `settings-app/lib/system-dm.ts` | **ลบข้อความจริงใน DM** ดูว่ารูปแบบตายตัวและ `judgeCard` ไม่จับข้อความของ AI และปุ่มอนุมัติ · การแก้ตามตัวตรวจรอบล่าสุดไม่ผ่านตัวตรวจรอบสอง |
| `settings-app/lib/discord.ts` `sendDM`, `dmBody` | **ลิงก์ login ต้องเป็นข้อความธรรมดาพร้อม flags 4** · การ์ดไม่มี flags 4 เพราะจะซ่อน embed |
| `discord-bot.ps1` `Show-Logs`, `Format-BlockedLine` | จาก audit ต้องไม่มีข้อความจาก Discord ออกมา · บรรทัดใน log ปลอมเป็นหัวข้อไม่ได้ |
| `bot.claudeConfigDir` ใน `discord-bot.ps1` และ `hooks/guard.ts` | ค่าว่างต้องไม่เปลี่ยนอะไร · ตัวตรวจตามกฎข้อ 13 รอบแรกพบ 7 ข้อ แก้ครบใน `92c15d6` · รอบที่สองพบอีก 4 ข้อระดับต่ำ แก้ 2 ข้อ ที่เหลือมีเหตุผลใน ADR-004 · **การแก้รอบที่สองไม่ได้ผ่านตัวตรวจรอบที่สาม** · กฎเดียวกันอยู่สองภาษา เทสต์ตรึงให้ตอบเหมือนกัน |
| `lib/account.ts`, `web/src/app/features/*` (ข้อ 2.3 และการลดหน้าเว็บ) | ยังไม่ผ่าน audit หรือ verifier |
| `syncHooks` ใน `lib/store.ts`, `prepare` ใน `lib/settings/service.ts` | hook เปิดเสมอ · ค่า internal ที่ผิดในไฟล์ไม่กันการบันทึกค่าอื่น (ROADMAP decision 2026-11-05) · ยังไม่ผ่าน audit หรือ verifier |

## 4. ขั้นตอนบนเครื่อง production

**สถานะ 2026-11-05:** B1 (สำรอง 12:39), B3-B4 (ชุดเทสต์ที่ `af0604d`) และ C1 ทำแล้ว (deploy 13:04 และ 16:13, restart-check ครั้งหลัง True ครบ 12 ข้อ) · E1: รีสตาร์ตจากเว็บ 16:17 และ `guard-check` ผ่าน · ข้ออื่นยังไม่มีบันทึกผล

### B. เตรียมก่อน deploy

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| B1 | คำสั่ง | จด `git rev-parse HEAD` และสำรอง `bot.config.json`, `bot\roles.json`, `bot\.claude\settings.json`, `bot\.claude\settings.local.json` และ `access.json` ของ plugin ไว้นอก repo | มีไว้ใช้ในหัวข้อ 6 |
| B2 | คำสั่ง | `git pull` ตอนบอตไม่ได้ทำงานอยู่ | ไม่มี conflict · **hook ของบอตชี้ไฟล์ใน checkout ดังนั้นบอตที่รันอยู่จะใช้ `guard.ts` ใหม่ทันที:** เครื่องมือนอก allowlist ถูกปฏิเสธ และ subagent ใช้ไม่ได้จนกว่าจะรีสตาร์ต (E1) · แอปรุ่นเก่าจะเสิร์ฟไฟล์หน้าเว็บใหม่ จึงควรทำ B3 ถึง C1 ต่อเนื่องกัน |
| B3 | คำสั่ง | `scripts\ci\checks.ps1`, `bun scripts/ci/scan.ts`, `scripts\check-toolchain.ps1`, `.\discord-bot.ps1 env-check` | checks 6/6, scan สะอาด, env-check exit 0 · check-toolchain ขึ้น FAIL ที่ git จนกว่าจะอัปเดต git |
| B4 | คำสั่ง | `tests\staging.ps1 setup` แล้ว `start` รันชุดเทสต์ตามลำดับใน [HANDOFF.md](HANDOFF.md) §7 โดยเริ่มที่ `settings-api-test` และจบที่ `shutdown-test` แล้ว `tests\staging.ps1 stop` | ตัวเลขเท่าหัวข้อ 1 (local-api 53/54 เพราะ staging ไม่มี token) · **เป็นครั้งแรกที่ migration และชุดเทสต์เจอสำเนา config จริง** เครื่อง dev ใช้ค่าตัวอย่าง · บางชุด exit 0 เสมอ ให้อ่านบรรทัดผลรวม |

ไม่ต้องรัน `adopt-test` ถ้า Cloudflare ปิดอยู่ (ต้องมีไฟล์ tunnel) และไม่ต้องรัน `public-test` กับ Funnel (HANDOFF §6)

### C. Deploy

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| C1 | คำสั่ง | รัน `tests\restart-check.ps1` จาก Windows PowerShell หรือ cmd โดยไม่มีไฟล์ค้างที่ควรส่ง (deploy ส่งเฉพาะ HEAD) ห้ามเปิดด้วย `Start-Process` จาก PowerShell 7 (`Get-FileHash` จะหาไม่เจอ, HANDOFF §9) · **ข้อนี้มีผลจริงทันที:** พอแอปรุ่นนี้เริ่ม ทุกห้องปิด, คำสั่ง slash ลงทะเบียน และภายใน 60 วินาทีจะเริ่มกวาด DM ระบบของ owner และรายชื่อ DM โดยไม่มีสวิตช์ปิด จึงต้องทำ A3 และแจ้งคนในเซิร์ฟเวอร์ก่อน | ทุกบรรทัด True รวม "deploy: HEAD runs from its release copy", "deploy: the supervisor runs", "no new DM to any owner" · สคริปต์ฉบับใหม่นี้ยังไม่เคยรัน ถ้าล้มให้ดูว่าเป็นที่สคริปต์หรือที่แอป · **deploy ครั้งแรกถ้าล้ม จะถอยกลับไปที่ checkout ซึ่งเป็นโค้ดใหม่ชุดเดียวกัน ไม่ใช่รุ่นเก่า** (หัวข้อ 6) |
| C2 | หน้าเว็บ, คำสั่ง | ดูแท็บ devlog, ป้ายของบอต, `Test-Path .local\workspaces\coordinator\guard.json`, `GET /api/botctl`, `.\discord-bot.ps1 launch-args` | มี `app.deploy` และ `app.start` ที่ `release: true` · **ขึ้นป้าย "ต้องรีสตาร์ตบอต" 1 ครั้ง** เพราะคำสั่ง guard เปลี่ยนไปชี้ policy · `guard.json` มีอยู่และมี `models` · executor คือ `discord-bot.ps1` ไม่มีงานค้าง · launch-args แสดงโฟลเดอร์ของ coordinator และ argument ของบอตเหมือนเดิม |
| C3 | คำสั่ง, หน้าเว็บ | `.\discord-bot.ps1 check` | ไม่มี error และ Login with Discord ยังใช้ได้ · `.local\discord-app.json` เขียนเฉพาะเมื่อยังไม่รู้ client id ถ้า `bot.config.json` มี `clientId` อยู่แล้วไฟล์นี้อาจไม่เกิด และแอปยังอ่านจากค่าเดิมได้ |

### D. Login และหน้าเว็บด้วยข้อมูลจริง

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| D1 | หน้าเว็บ | เข้า URL ของ Funnel จากนอกเครื่องแล้ว Login with Discord ด้วยบัญชี owner และบัญชีที่ไม่ใช่ owner · เข้า local ด้วยคีย์ | owner เข้าได้ คนอื่นถูกปฏิเสธ admin log มี IP จริง |
| D2 | หน้าเว็บ | Ctrl+F5 แล้วเปิดทุกหน้าตามตารางด้านล่าง ดูทั้งธีมสว่างและมืด | ข้อมูลถูกต้อง ไม่มี error ใน console ข้อความอ่านเข้าใจ |

| หน้า | สิ่งที่ต้องเห็น |
|---|---|
| เมนู | 11 หน้า ตามตารางนี้ · หน้าระบบ, กิจกรรม director, คลัง MCP และบัญชี Claude เอาออกแล้วโดยการตัดสินใจของ ANKIDUN · hash เก่าอย่าง `#/system` เปิดหน้าภาพรวม |
| ภาพรวม | ถ้าบัญชี Claude ปกติ ไม่มีคำเตือนเรื่องบัญชี · ถ้าเห็นคำเตือนว่าตรวจไม่ได้หรือแพ็กเกจไม่ใช่ subscription ให้เทียบ HANDOFF §5 ข้อ 3 ก่อนสรุปว่าเป็นบั๊ก · ค่า internal ที่ต่างจากค่าเริ่มต้นตรวจใน I1 |
| บอต, ผู้ใช้, ห้อง, สิทธิ์, การเข้าถึง, บันทึก | ข้อมูลเดิมครบ ไม่มีค่าหาย · สวิตช์ debug อยู่ที่แท็บ devlog ของหน้าบันทึก · ROADMAP 0.3 (ดู UI ใหม่) ยังรอ owner |
| การใช้งาน | ตัวเลขวันนี้สอดคล้องกับงานจริง |
| บอต | setting "ทำต่อจาก session เดิม" เป็น `fresh` |
| Workspace | coordinator ใช้อยู่ · สร้าง `blank` แล้วมีโฟลเดอร์ `%USERPROFILE%\DiscordBotWorkspaces\blank` พร้อม `CLAUDE.md` และ `.claude\settings.json` · "ตรวจความพร้อม" ทำงาน · เอาออกจากรายการได้ (โฟลเดอร์ยังอยู่ ให้ลบเอง) · ขั้นนี้ไม่แตะบอตที่รันอยู่ |
| ตั้งค่า director | repo เป็น `ThanDK/memory` และเตือนว่ายังไม่มี token |
| Workers | ว่าง จนถึง G6 |

ทำ I1 ในหัวข้อ 8 ต่อจากตารางนี้

### E. รีสตาร์ตบอต (ต้องได้ OK จาก owner เพราะส่ง DM ถึงทั้งสองคน)

**ทำ I2 ในหัวข้อ 8 ก่อน E1** เพื่อไม่ให้มี DM ที่ไม่ได้ตั้งใจ

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| E1 | หน้าเว็บ, Discord | รีสตาร์ตจากปุ่มบอตในแอป | owner ได้ DM ปกติ ลิงก์ใน DM ใช้ได้ ป้ายรีสตาร์ตหาย · `.\discord-bot.ps1 env-check` มี `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` · `.\discord-bot.ps1 guard-check` ตอบ `"ok":true` (ถ้าไม่ผ่าน การเปิดบอตจะถูกปฏิเสธพร้อมเหตุผล) |
| E2 | Discord, บันทึก | **ทำทันที:** ให้บอตตอบ, แก้ข้อความ, react, อ่านข้อความย้อนหลัง, โหลดไฟล์แนบ, และใช้เครื่องมือที่ต้องขออนุมัติทาง DM | ทำได้ครบ และ audit log ไม่มี `BLOCKED: tool ... is not covered by the guard` · ถ้าเครื่องมือที่จำเป็นถูกกัน ให้เพิ่มใน `SAFE_TOOLS` ของ guard พร้อม test case · ถ้าบอตตอบไม่ได้เลยให้ไปหัวข้อ 6 |
| E3 | Discord | ในห้องส่วนตัว: `/on` และ `/on minutes:5`, `/off`, @mention ตอนห้องปิด, `/clear` และ `/clear all:True`, `/help` · รายละเอียดทุกข้อและสิ่งที่ต้องเห็น: [LOCAL-RUN.md](LOCAL-RUN.md) ขั้นที่ 5 · การลบ DM (ข้อ 4 ของเอกสารนั้น) อยู่ใน I9 | ห้องเปิดและปิดตามคำสั่ง · ห้องปิด @mention ไม่ปลุก · ปุ่ม Allow/Deny ยังใช้ได้คู่กับคำสั่ง · สถานะออนไลน์ของบอตไม่เพี้ยน · ถ้าการเชื่อมต่อคำสั่งล่ม หน้าภาพรวมเตือน และปุ่ม "ปิดตอนนี้" ยังใช้ได้ |
| E4 | Discord, บันทึก | ให้บอตใช้ subagent 3 แบบ: แบบปกติ, อ่านไฟล์นอกโฟลเดอร์, ระบุโมเดลแพงกว่าหรือ `effort: max` | แบบปกติรันจนจบใน turn ไม่มีข้อความว่ารันเบื้องหลัง · อีกสองแบบ audit log ขึ้น `BLOCKED` · ถ้า subagent ยังรันเบื้องหลังหรืออ่านนอกโฟลเดอร์ได้ ให้แก้ guard ให้ปฏิเสธ `Task` และ `Agent` ทั้งหมด (ROADMAP decision 1.6) · คำสั่ง Bash แบบเบื้องหลังก็ปิดไปด้วย |
| E5 | หน้าเว็บ, คำสั่ง | เปิดบอตจากปุ่มในแอปและจาก `start-bot.cmd` · ลองหลัง `claude auth login` หนึ่งครั้ง · เปิดด้วย `.\discord-bot.ps1 run` แล้วกดหยุดจากแอป | ผ่านการตรวจ subscription ทุกทาง ไม่ขึ้นปฏิเสธเรื่อง API key · ปุ่มหยุดใช้ได้ระหว่าง `run` |

### F. Workspace (ทำเมื่อ owner พร้อม เลื่อนได้)

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| F1 | หน้าเว็บ, Discord | สร้าง `blank` แล้ว trust หนึ่งครั้ง: `cd %USERPROFILE%\DiscordBotWorkspaces\blank`, รัน `claude`, ยอมรับ, `/exit` · เปิดบอตแล้วสลับ coordinator → blank → coordinator | ไม่มี DM ระหว่างสลับ · หน้าต่างบอตเปิดในโฟลเดอร์ใหม่ · ขึ้น "สำเร็จ" ทั้งสองครั้ง · บอตตอบได้ทั้งสอง workspace · การแจ้งเตือนกลับมาเองหลังจบ 60 วินาที · โฟลเดอร์ที่ยังไม่ trust จะรอ 60 วินาทีแล้วย้อนกลับเอง · จำกัด 6 ครั้งต่อชั่วโมง |
| F2 | หน้าเว็บ, Discord | หยุดบอต, หน้า Workspace → coordinator → "ย้ายออกจาก repo", trust `%USERPROFILE%\DiscordBotWorkspaces\coordinator`, เปิดบอต | บอตตอบได้ · `bot/` ยังอยู่เป็นสำเนา (ลบเองทีหลัง) · หลังจากนี้แก้ `CLAUDE.md` ของ coordinator ในแอป ไม่ตาม git แล้ว · ควรทำหลัง E2 ผ่านและใช้งานไประยะหนึ่ง |
| F3 | Discord | เฉพาะเมื่อจะเปิด resume `auto`: เริ่มบอตแบบ resume แล้วทดสอบ | บอตตอบใน Discord · จดว่าได้ DM ออนไลน์หรือไม่ (hook จับเฉพาะ `startup`, GAPS) ก่อนเปิดใช้จริง |

### G. repo memory (ทำเมื่อจะเริ่มใช้ Director)

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| G1 | GitHub, คำสั่ง | สร้าง repo ส่วนตัว `ThanDK/memory` จาก `worker-kit/memory-repo/` (README, `templates/`, `.github/`) สร้าง label ตาม README เพิ่ม dev เป็น collaborator สิทธิ์ Write · สร้าง fine-grained token เฉพาะ repo นี้ (Contents และ Issues: read/write) แล้วใส่ผ่าน `setup-memory-token.cmd` | สคริปต์ตรวจกับ GitHub ผ่าน · รับเฉพาะ token แบบ `github_pat_` |
| G2 | หน้าเว็บ | **ก่อนรีสตาร์ต:** เพิ่มกฎถามหรืออนุญาตที่หน้าสิทธิ์: `Bash(gh issue:*)`, `Bash(git push)`, `Bash(git add:*)`, `Bash(git commit:*)` แล้วรีสตาร์ตบอต (ส่ง DM) | บอตได้ทั้ง `GH_TOKEN` และกฎใหม่ในรีสตาร์ตเดียว ทั้งสองอย่างถึงบอตตอนเริ่มเท่านั้น |
| G3 | หน้าเว็บ | หน้าตั้งค่า director → "เตรียม repo memory" (ขั้นนี้ไม่ต้องรีสตาร์ต จึงทำก่อนการรีสตาร์ตใน G2 ตามลำดับบนหน้าเว็บก็ได้) | ขึ้น "พร้อม" และ `GET /api/memory` เป็น `ready` |
| G4 | Discord, GitHub | ให้บอตเปิด Issue ใน `repos/memory`: `gh issue create --title Test --body-file task.md --label task` และ push โน้ตใต้ `notes/` | GitHub เห็นทั้งสองอย่าง commit เป็นชื่อ "Director" ไม่มีหน้าต่าง Git Credential Manager และ workflow สแกนผ่าน · ชื่อ Issue และข้อความ commit เป็นคำเดียว ใช้ `-` แทนช่องว่าง (GAPS) |
| G5 | Discord | ลอง `gh` กับ repo โปรเจกต์ส่วนตัว ถ้ามีใช้งาน | เมื่อบอตมี `GH_TOKEN` แล้ว `gh` อ่าน repo อื่นไม่ได้จนกว่าจะให้สิทธิ์แยก (GAPS Coordinator 3) |
| G6 | หน้าเว็บ, เครื่อง dev | ใส่ dev ในหน้า Workers (id ตรงกับ label `worker:<id>`) สร้าง label ให้ครบ · ให้ dev ติดตั้ง `worker-kit/` แล้วรันคำสั่งที่หน้า Workers แสดง | dev เห็น Issue ทดสอบ และงานต้องให้ dev ยืนยันก่อนเริ่ม |

### H. หลังใช้งานจริง 1 วัน

| ข้อ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|
| H1 | บันทึก | ค้น `BLOCKED: tool ... is not covered by the guard` ใน audit log | ไม่มีเครื่องมือที่จำเป็นถูกกัน ถ้ามีให้ทำตาม E2 |
| H2 | หน้าเว็บ | หน้าการใช้งาน | จำนวนคำตอบใกล้เคียงงานจริง โมเดลตรงกับการตั้งค่า ไม่มีคำเตือนอ่านไฟล์ session ไม่ได้ · ถ้ามี ให้จดเวอร์ชัน CLI และดู `docs/research/claude-usage-data.md` |
| H3 | Windows, หน้าเว็บ | Sign out จาก Windows แล้วเข้าใหม่ **บอตจะหยุด และถ้า `autoStartBot` เปิดอยู่ `boot` จะเปิดบอตและส่ง DM** ให้เลือกเวลาที่เหมาะสม | devlog มี `app.start` ที่ `release: true` คือแอปเริ่มจาก release copy ไม่ใช่ checkout |

## 5. ปิดเวอร์ชัน (owner)

เลขที่ตั้งไว้คือ `v0.5.6` (ANKIDUN) · ตาม skill `pre-release-audit` ขั้น 7: tag, ตัวเลขจริงใน `docs/VERSIONS.md`, `docs/FEATURES.md`, artifact, แผนที่โค้ด (ใช้ graph จาก Graphify), `docs/HANDOFF.md`, `docs/archive/PROGRESS-until-2026-11-14.md` · รายการอื่นของ owner อยู่ใน ROADMAP "Owner checklist" · การเลือกวิธีสแกนความลับบน branch งานอยู่ใน HANDOFF §5 ข้อ 12 · index ของ MCP `graphify` และ `codegraph` อยู่เฉพาะเครื่องและไม่มากับ PR ถ้าจะใช้บนเครื่องนี้ให้สร้างตาม HANDOFF §8 · หลัง merge ให้ลบหัวข้อ "วิธีสรุปให้ผู้สร้าง" ใน HANDOFF และย่อหน้าเดียวกันใน skill `project-handoff`

## 6. ทางกลับ (อ่านจากโค้ด ยังไม่เคยทดลองจริง)

| สถานการณ์ | วิธี |
|---|---|
| deploy ครั้งถัดไปไม่ขึ้นใน 30 วินาที | ระบบถอยกลับไป copy ก่อนหน้าเอง และ deploy แจ้ง error |
| ถอยไป commit หลัง `f1c4594` | `git checkout <commit>` แล้ว `.\discord-bot.ps1 deploy` (deploy ส่ง HEAD ของ checkout และ hook ของบอตใช้ไฟล์ใน checkout) |
| ถอยไปก่อน PR | ไม่มีคำสั่งสำเร็จรูป และ `deploy` ใช้กับ commit ก่อน `f1c4594` ไม่ได้ เพราะสคริปต์เก่าไม่มีคำสั่ง `supervise` ทำตามนี้: (1) หยุดบอต (2) `.\discord-bot.ps1 slash-remove` เพราะแอปเก่าตอบคำสั่งไม่ได้ (3) `.\discord-bot.ps1 settings-stop` ด้วยสคริปต์ปัจจุบัน (4) `git checkout <commit จาก B1>` (5) คืนไฟล์จาก B1 **ต้องคืน `bot.config.json` และ `access.json` เสมอ:** `$schemaVersion` เป็น 6 แล้ว แอปเก่าเปิดไฟล์นี้ได้แบบอ่านอย่างเดียว และห้องหายจาก `access.json` (6) เปิดแอปด้วย `settings.cmd` แล้วรีสตาร์ตบอต |
| บอตเงียบ หรือถูกกันทุกเครื่องมือ | รัน `.\discord-bot.ps1 guard-check` ก่อน (อ่านอย่างเดียว ไม่ส่งอะไร) · guard ที่รันไม่ได้หยุดทุกเครื่องมือรวมถึง `reply` และไม่ลง audit log เพราะโค้ด guard ไม่ได้ทำงาน ดูข้อความ `blocking because onFailure is "block"` ในหน้าต่างบอต · ถ้า log มี `BLOCKED: guard policy ...` ให้รีสตาร์ตแอปเพื่อเขียน policy ใหม่ ถ้ายังไม่หายให้หยุดบอตแล้วถอยตามแถวด้านบน |
| deploy ถอยกลับไปรุ่นก่อน 2026-11-05 (เองหรือด้วยมือ) | แอปรุ่นเก่าเขียน hook แบบเก่าทับตอนเริ่ม บอตที่เปิดอยู่จึงเสีย `onFailure` และ flag ของ Bun ทันที โดยไม่มีข้อความเตือน · `start-bot.cmd` จาก checkout ปัจจุบันจะปฏิเสธการเปิดด้วยเหตุผลของ `guard-check` ปุ่มบนหน้าเว็บของแอปรุ่นเก่าเปิดได้ · แก้ด้วยการ deploy รุ่นปัจจุบันอีกครั้ง |
| `git checkout` ไป commit ก่อน 2026-11-05 | `settings-app/hooks/bunfig.toml` หายไป hook ที่แอปรุ่นใหม่เขียนไว้จะ exit 1 และทุกเครื่องมือหยุดจนกว่าจะ deploy จาก commit นั้น ซึ่งเขียน hook ใหม่ · ทำตอนบอตปิด |
| ต้องปิดการหยุดเครื่องมือเมื่อ guard ล้มเป็นการชั่วคราว | เอา `onFailure` ออกจาก `HOOKS` ใน `settings-app/lib/store.ts` แล้ว deploy · ทำให้ guard ที่รันไม่ได้ปล่อยเครื่องมือผ่านเหมือนก่อน 2026-11-05 จึงไม่แนะนำ และ `guard-check` กับการเปิดบอตจะไม่ผ่านจนกว่าจะแก้ตามด้วย |

## 7. สิ่งที่แก้เพื่อให้รันบนเครื่อง dev ได้

ส่วนใหญ่อยู่ใน commit `1e68821` และกับดักอยู่ใน HANDOFF §9 ทุกข้อนี้ติดมากับ PR

| ปัญหาบนเครื่อง dev | สิ่งที่แก้ | ผลต่อ production |
|---|---|---|
| สคริปต์เทสต์ skill และ workflow ฝัง path `C:\Discord Project` | สคริปต์หา root จากที่อยู่ของตัวเอง skill และ workflow ใช้ path กลาง | รันเหมือนเดิม |
| `tests\staging.ps1 setup` รายงานสำเร็จทั้งที่คัดลอกไม่ได้ และต้องมีข้อมูล production | คัดลอกไม่ได้ให้ throw · ถ้า config ไม่มี owner จะใช้ค่าตัวอย่างและ ID ทดสอบ | ยังคัดลอกข้อมูลจริงตามเดิม ค่าทดสอบใส่เฉพาะเมื่อ config ไม่มี owner |
| `npm i -g bun` วาง wrapper ก่อน `bun.exe` ทำให้ `Start-Process` ล้มด้วย "%1 is not a valid Win32 application" | ติดตั้ง bun ด้วย winget · `scripts\check-toolchain.ps1` ขึ้น FAIL เมื่อ bun ไม่ใช่ `.exe` | เครื่องที่ใช้ bun จาก npm จะขึ้น FAIL ใหม่ |
| `discord-bot.ps1` คัดลอก example ไปเป็น `bot.config.json` ที่ root ทุกครั้งที่รัน | ไม่ได้แก้สคริปต์ · staging ตรวจจากเนื้อหาว่ามี owner หรือไม่ | ไม่กระทบ เพราะมี config จริงอยู่แล้ว |
| `Get-NetTCPConnection -State Listen` ไม่เจอ Bun บน Windows 10.0.26300 | ไม่กรอง state ใน `Get-AppListener` และ `restart-check.ps1` | ยังไม่เคยรันบน Windows ของ production ตรวจใน C1 |
| `[IO.File]::Replace` กับ `$null` throw บน PowerShell 5.1 | โค้ดใหม่ใช้ `[NullString]::Value` | ไม่มีอะไรต้องตรวจเพิ่ม |
| `Get-FileHash` หาไม่เจอเมื่อเปิด PowerShell 5.1 ด้วย `Start-Process` จาก PowerShell 7 | **ยังไม่แก้ในโค้ด** มีแค่คำเตือนใน C1 และ GAPS | ระวังตอนรัน deploy |
| `guard-test` ล้ม 6 ข้อเมื่อ checkout อยู่ใต้ `AppData` | ไม่ต้องแก้ guard ปฏิเสธ home ใต้ AppData โดยตั้งใจ · บันทึกใน HANDOFF §9 | ไม่กระทบ ถ้า checkout อยู่นอก AppData |

**การเปิดบอตบนเครื่องนี้:** ทำได้เฉพาะช่วงที่ตกลงกับผู้สร้างและบอตฝั่งนั้นปิดอยู่ โดยใช้ `bot.claudeConfigDir` แยก config ของบอตออกจากของ dev ขั้นตอนอยู่ใน [LOCAL-RUN.md](LOCAL-RUN.md) (GAPS การทดสอบ ข้อ 4)

## 8. เพิ่มแถวเมื่อมีฟีเจอร์ใหม่

ฟีเจอร์ที่เพิ่มหลัง `2f53252` และทดสอบบนเครื่อง dev ไม่ครบ ให้เพิ่มแถวที่นี่ และอัปเดตตัวเลขในหัวข้อ 1 ก่อนเปิด PR

| ข้อ | ฟีเจอร์ | ตรวจผ่าน | ทำอะไร | ต้องได้ผล |
|---|---|---|---|---|
| I1 | ค่า internal (ลดหน้าเว็บ) | หน้าเว็บ, ไฟล์ | หน้าภาพรวมอาจขึ้น "ค่าที่ไม่ได้แสดงบนเว็บ N ค่าถูกตั้งต่างจากค่าเริ่มต้น" ให้เทียบกับ `bot.config.json` และ `access.json` จาก B1 โดยเฉพาะ `security.*` (อายุ session, rate limit) | ทุกค่าที่ขึ้นเป็นค่าที่ owner ตั้งใจ และยังมีผลเหมือนเดิม · ค่าที่จะเปลี่ยนต้องแก้ในไฟล์ เพราะไม่มีช่องบนเว็บแล้ว · `oauthBaseUrl` ไม่ขึ้นในรายการนี้ เพราะ Funnel ตั้งค่านี้เอง (ANKIDUN ตัดสินใจ 2026-11-05) แต่ถ้าค่าในไฟล์ผิด หน้าภาพรวมยังเตือน |
| I2 | hook เปิดเสมอ | ไฟล์, หน้าเว็บ | **ก่อน E1:** ดู `hooks` ใน `bot\.claude\settings.json` จาก B1 ว่าเดิมมี `notify` และ `audit` หรือไม่ แล้วดูสวิตช์ "แจ้งเมื่อบอตออนไลน์" และ "แจ้งเมื่อบอตออฟไลน์" ที่หน้าการเข้าถึง | แอปรุ่นนี้เปิด hook ครบทั้ง 3 ตัวตั้งแต่ C1 และมีผลเมื่อรีสตาร์ตบอต · ถ้าเดิมปิด `notify` ไว้และไม่ต้องการ DM ให้ปิดสวิตช์ทั้งสองก่อนรีสตาร์ต ไม่อย่างนั้นจะมี DM ที่เดิมไม่เคยส่ง · ถ้าเดิมปิด `audit` ไว้ audit log จะเริ่มบันทึกอีกครั้ง · hook ของเครื่องมืออื่นในไฟล์ต้องอยู่ครบ |
| I3 | คำเตือนบัญชี Claude | หน้าเว็บ | ดูหน้าภาพรวมบนเครื่องที่มี `claude` และ login แล้ว | ไม่มีคำเตือนเรื่องบัญชี · เครื่อง dev เห็นเฉพาะกรณี "ไม่พบคำสั่ง claude" ส่วนกรณีอื่นตรวจด้วย unit test เท่านั้น |
| I4 | ผู้ใช้และห้องจริง | หน้าเว็บ, ไฟล์ | เลือกผู้ใช้ที่มี `commands` หรือ `topics` ใน `bot\roles.json` กดแก้แล้วบันทึกโดยไม่เปลี่ยนอะไร แล้วเทียบไฟล์กับ B1 | `commands` และ `topics` อยู่ครบ · ชื่อคำสั่งที่ไม่อยู่ใน `COMMANDS` ถูกตัดเหมือนก่อน PR |
| I5 | Funnel | หน้าเว็บ | ปิดแล้วเปิด Funnel จากหน้าการเข้าถึง โดยเข้าแอปทาง local (ถ้าเข้าทาง Funnel จะหลุดตอนปิด) | ถามยืนยันเหมือนเดิม · การเปิดตั้ง `oauthBaseUrl` ให้ตรงกับที่อยู่ Funnel ส่วนการปิดไม่ล้างค่านี้ (`PUT /api/funnel` ใน `server.ts`, GAPS UI ข้อ 5) · Login with Discord ยังใช้ได้หลังเปิด |
| I6 | ข้อมูลห้องหลัง migration (ADR-004) | ไฟล์, หน้าเว็บ | หลัง C1 เทียบกับ B1: `$schemaVersion` ใน `bot.config.json` และ `.local\backups\` · เปิดหน้าห้อง | เป็น 6 · `roomAccess` มีห้องและคนตรงกับ `groups` เดิม · `triggers`, `channelModes`, `listen` เดิมหายไป · `mentionPatterns` และห้องทุกห้องหายจาก `access.json` · มีไฟล์สำรองทั้ง `bot.config` และ `access` · **ห้องที่ตั้ง "ฟังทุกข้อความ" ไว้จะกลายเป็นปิดจนกว่าจะสั่ง `/on`** ทุกห้องเริ่มที่ปิด |
| I7 | สิทธิ์ Manage Messages | Discord | `.\discord-bot.ps1 invite` แล้วเปิดลิงก์ด้วยบัญชีที่มี Manage Server (re-invite ไม่ต้องเตะบอตออก) · ดูสิทธิ์ของบอตในห้องจริง | บอตมี Manage Messages · ถ้ายังไม่ได้ทำ `/clear` ลบได้เฉพาะของบอต และ `/clear all` บอกตรง ๆ ว่าไม่มีสิทธิ์ |
| I8 | ลงทะเบียนคำสั่ง | ไฟล์, หน้าเว็บ, Discord | ก่อน C1: ดูว่า `guildId` ใน `bot.config.json` เป็น Server ID ของเซิร์ฟเวอร์จริง · เปิดแอปหลัง C1 แล้วดูหน้าภาพรวม · พิมพ์ `/` ในห้อง แล้วสั่ง `/help` | `guildId` ว่างหรือผิด ทุกคำสั่งในเซิร์ฟเวอร์จะถูกปฏิเสธ และหน้าเว็บไม่เตือนเรื่องนี้ · ไม่มีคำเตือนเรื่องการเชื่อมต่อคำสั่งหรือการลงทะเบียน · เห็น `/on` `/off` `/clear` `/help` ของบอต · ไม่มี client id: ข้ามและเตือน ให้รัน `.\discord-bot.ps1 check` |
| I9 | DM ระบบ | คำสั่ง, Discord | **ส่งผลกับ DM ของ owner จริง และการกวาดเริ่มตั้งแต่ C1 แล้ว ข้อนี้คือการตรวจผล** `.\discord-bot.ps1 dm-clean` ดูจำนวนต่อคนก่อน แล้วค่อยตัดสินใจเรื่อง `-Apply` · รีสตาร์ตบอต 2 ครั้ง (E1) แล้วรอไม่เกิน 6 นาที | เหลือออนไลน์และออฟไลน์อย่างละ 1 ข้อความล่าสุด · ข้อความของ AI, ปุ่มอนุมัติ และ "คุณเป็น owner แล้ว" อยู่ครบ · ถ้าลบผิดแม้แต่ข้อเดียว ให้ปิดแอปแล้วแจ้งก่อนใช้ต่อ |
