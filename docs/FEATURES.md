# FEATURES: ทำแล้ว / บางส่วน / ยังขาด (ปรับล่าสุด 2026-11-10 · v0.6.1)

หน้านี้รวบรวมความสามารถทั้งหมดไว้ที่เดียว เทียบกับเป้าหมายใน [VISION.md](VISION.md) ลำดับงานที่ต้องทำดูได้ที่ [ROADMAP.md](ROADMAP.md) และ artifact สรุปอยู่ที่ https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy
**รวม: ✅ 25 · 🟡 21 · ❌ 9** (autonomous run บน `claude/ankidun-v0.5`: 1.1-1.6 และ 2.1-2.3 เสร็จ, 1.6 = audit v0.5.0 ขั้น 0-5 · ต่อมา ANKIDUN ตัดสินใจลดหน้าเว็บ และเปลี่ยนเป็นคำสั่ง slash · ข้อที่ขึ้น 🟡 เพราะยังไม่เคยทดสอบกับ Discord จริง จะขึ้น ✅ หลังทดสอบตาม [LOCAL-RUN.md](LOCAL-RUN.md))

**งานถัดไป (2026-11-11):** `/progress-record` และ `/status` สร้างแล้วและรอบแรกบนบอตจริงผ่าน · ค่าตั้งของ `/progress-record` สร้างแล้ว รอรอบจริงของผู้สร้าง ([ADR-013](ADR-013-progress-settings.md)) · ที่เหลือ: คำสั่ง `/` จริง (รอผู้สร้างเปิดเรื่อง guard) · บุคลิกของบอตเป็นงานของ ANKIDUN

## Director (บอต)

| | ความสามารถ | สถานะ / หลักฐาน | ต่อไป |
|---|---|---|---|
| ✅ | บอต Discord บน plugin ทางการ (Claude Code + channels) | v0.1+ | — |
| ✅ | ใช้แพ็กเกจ Max เท่านั้น ไม่ใช้ API | env allowlist R-2 (`df91f2d`); ตอนเริ่มตรวจว่า `authMethod` เป็น claude.ai | — |
| 🟡 | เปิดปิดห้องด้วยคำสั่ง slash `/on` `/off` เท่านั้น: ห้องที่ปิด @mention ปลุกไม่ได้ · เอาคำเรียก, regex, `!` และ `/active` `/quiet` แบบข้อความออก | ANKIDUN ตัดสินใจ 2026-11-05 ([ADR-004](ADR-004-slash-commands-and-system-dms.md)) · ผ่านเทสต์ที่ไม่ต่อ Discord **ยังไม่เคยทดสอบกับ Discord จริง** ผู้สร้างยังไม่ได้ตรวจ | ทดสอบตาม [LOCAL-RUN.md](LOCAL-RUN.md) |
| 🟡 | ห้องปิดเองเมื่อหมดเวลา, งานค้างตอบได้หลังปิด, แอปปิด = ทุกห้องปิด และเปิดกลับเฉพาะที่ยังมีเวลา | `lib/rooms.ts` · R-5 เดิมยังใช้ และปิดช่วงหลังสั่งปิดก่อนแอปจบแล้ว (QC 2026-11-05) · **ยังไม่เคยทดสอบกับ Discord จริง** | LOCAL-RUN ข้อ 7, 10, 11 · กรณีแอปถูกฆ่าแบบไม่สะอาด: GAPS "คำสั่ง slash และ DM ระบบ" |
| 🟡 | `/clear` ลบข้อความของบอตใน 20 ข้อความล่าสุด · `all` เฉพาะ owner | `lib/slash.ts` · บันทึกใน admin log โดยไม่เก็บเนื้อหา · **ยังไม่เคยทดสอบกับ Discord จริง** | LOCAL-RUN ข้อ 9 · ต้องมีสิทธิ์ Manage Messages (PRODUCTION-CHECK) |
| 🟡 | DM ระบบสองชั้น: สวิตช์ `notify.*` ไม่ส่งตั้งแต่ต้น · การกวาดลบสิ่งที่ยังส่ง · `discord-bot.ps1 dm-clean` สำหรับของเก่า | `lib/system-dm.ts` · **ยังไม่เคยทดสอบกับ Discord จริง** | LOCAL-RUN ข้อ 4 · ปิดรายคนและช่องทางอื่น: งานส่งต่อให้ผู้สร้าง |
| 🟡 | `/help` คำสั่งที่ 4: ทุกคนเรียกได้ทั้งในห้องและ DM เห็นคนเดียว บอกคำสั่ง สิทธิ์ของคนที่ถาม และสถานะห้อง | `lib/slash.ts` รายการเดียวกับที่ลงทะเบียน · ANKIDUN ตัดสินใจ ผู้สร้างยังไม่ได้ตรวจ · **ยังไม่เคยทดสอบกับ Discord จริง** | LOCAL-RUN ข้อ 15 |
| 🟡 | การ์ด embed แบบเดียวกันทุกข้อความที่แอปส่งเอง พร้อมบรรทัดข้อความที่ไม่มี URL · ลิงก์ login ยังเป็นข้อความธรรมดาไม่มี preview | `lib/notices.ts` · ANKIDUN ตัดสินใจ ผู้สร้างยังไม่ได้ตรวจ · ข้อความ AI และปุ่มอนุมัติยังเป็นข้อความธรรมดาเพราะมาจาก plugin · **ยังไม่เคยทดสอบกับ Discord จริง** | LOCAL-RUN ข้อ 16-17 |
| 🟡 | โฟลเดอร์ Claude Code แยกของบอต (`bot.claudeConfigDir`) สำหรับเครื่องที่ `~/.claude` เป็นของคน | internal ค่าเริ่มต้นว่าง ค่าว่างทำงานเหมือนเดิม · guard ห้าม home ซ้อนกับโฟลเดอร์นี้ และห้ามโฟลเดอร์นี้อยู่ใน inbox · **ยังไม่เคยลองกับบอตจริง** | LOCAL-RUN ขั้นที่ 3 |
| ✅ | อนุมัติเครื่องมือทาง DM; การจับคู่ต้องยืนยันก่อนได้สิทธิ์อนุมัติ | R-4 | — |
| 🟡 | สลับ workspace (เช่น Blender) | W1 + W2 เสร็จบนเครื่อง dev (`d52d4d0`, `a295400`): สร้างจาก template, แก้ CLAUDE.md, preflight, สลับผ่าน botctl (quiet, rollback, งานค้างรอ owner), ย้าย coordinator ออกจาก repo, resume policy · ยังไม่มีเครื่องมือ Blender | สลับจริง + trust โฟลเดอร์ + ย้าย บน production (ROADMAP check list 1.4) · Blender MCP เมื่อเพิ่ม server ได้จริง |
| 🟡 | MCP แยกตาม workspace | policy ต่อ workspace รองรับแล้ว (1.2 `10b250e`) · หน้า "คลัง MCP" (2.3) เอาออกแล้วโดยการตัดสินใจของ ANKIDUN (`42e5d6b`) | การเพิ่ม server: owner ตรวจก่อน (ADR-002 ข้อ 5) · หน้ากลับมาพร้อมกัน |
| 🟡 | push ความจำลง repo `memory` | 2.2 `e98aca2`: clone ใน workspace, credential helper ของ clone, กฎ guard (push/commit/Issue เฉพาะใน clone), `setup-memory-token.cmd`, template + gitleaks | owner สร้าง repo, token และเพิ่มกฎสิทธิ์ (check list 2.2) · ความจำระยะยาวจริง: 2.5 |
| ❌ | สั่งงาน worker dev A/B แล้วรับผลและรูปกลับ | 2.1 `f5780bb`: ออกแบบรูปแบบ Issue รายงาน token และกฎ guard (ADR-003) + worker kit `/director-inbox` สำหรับเครื่อง dev | ฝั่ง director: 2.2 (repo memory) · สั่งงานจาก Discord: Stage 3 |
| 🟡 | `/progress-record` (บอตอ่านความจำ แชต และโค้ด ถามถ้างง แล้วบันทึกลง repo `memory`) และ `/status` (แอปตอบจากไฟล์ในเครื่อง) | รูปแบบไฟล์และ `/status`: `progress.test.ts`, `slash.test.ts` · ขั้นตอนของบอตกับ guard ตัวจริง: `progress-steps.test.ts` · **รอบที่ 1 บนบอตจริงผ่านครบ (2026-11-11, คนสั่งเป็น Admin)** · ยังไม่เคยลองกับคนที่มีแค่หมวด git และไฟล์แนบ | สั่งด้วยข้อความ `/progress-record` ไม่ใช่คำสั่งในเมนู: คำสั่ง `/` จริงต้องแก้ guard ซึ่งพักอยู่ ([ADR-013](ADR-013-progress-settings.md) หัวข้อท้าย) |
| 🟡 | ค่าตั้งของ `/progress-record` (หน้า Director): โมเดลของรอบ, เวลารอคำตอบ, รอบต่อวัน, จำกัดเครื่องมือ, repo ของเกม, ห้องที่อ่านทุกรอบรวมฟอรัม · แอปสร้างสรุป ฉบับลึก และหน้าเว็บของรอบจากไฟล์ข้อมูล | `progress-files.test.ts`, `progress-report.test.ts`, `game-repos.test.ts`, `progress-rooms.test.ts`, `server-routes.test.ts`, เทสต์การกดใช้งานหน้า Director · Claude Code ตัวจริงทำตามขั้นตอนชุดใหม่ใน `bun tests/progress-dry-run.ts` (สามแบบ: มีผู้ช่วยย่อย, บอตทำเอง, ไม่มีแอป) · **ยังไม่เคยลองกับบอตจริง** | [ADR-013](ADR-013-progress-settings.md) · รายการที่รอรอบจริงของผู้สร้างอยู่ท้ายไฟล์นั้น |
| ✅ | ที่ปรึกษา (advisor) ของบอตตัดสินที่ไฟล์ของบอตเอง ปิดเป็นค่าเริ่มต้น (`bot.advisor`) | `server-routes.test.ts`, `permissions.test.ts` · ต้นเหตุที่วัดได้: บอตรับ `advisorModel: fable` จากไฟล์ของผู้ใช้ Windows | มีผลเมื่อเริ่มบอตใหม่ ([ADR-013](ADR-013-progress-settings.md) ข้อ 1) |
| ❌ | คำสั่ง Director `/progress-next` `/conflicts` | — | Stage 3 · ผู้สร้างตัดสินว่ายังไม่ทำ ([HANDOFF-progress-record.md](HANDOFF-progress-record.md) หัวข้อ 3) |
| ❌ | `/active` แบบใหม่ของผู้สร้าง | ยังไม่ได้สร้าง · ANKIDUN ตัดสินใจยกให้ผู้สร้างทำต่อ | HANDOFF §6 "งานส่งต่อให้ผู้สร้าง" |
| ❌ | บุคลิกและพฤติกรรมบอต (**ของ ANKIDUN ตั้งแต่ 2026-11-10 เขาตัดสินเองว่าทำอย่างไร**) | มีเฉพาะการ์ดพรีวิวท้ายหน้าบอต (`dc8fc6c`) ทุกช่อง disabled **ยังไม่เชื่อมกับบอต** · ANKIDUN ตัดสินใจยกของจริงให้ผู้สร้างทำต่อ | HANDOFF §6 "งานส่งต่อให้ผู้สร้าง" · [research/bot-persona.md](research/bot-persona.md) |
| 🟡 | ระบบแจ้งเตือนที่ผู้สร้างเสนอ: ปิดรายคน และช่องทางอื่นนอกจาก DM | **ปิดรายคนทำแล้ว 2026-11-10** (`73d4c87`: owner แต่ละคนปิดเรื่องที่ไม่อยากได้ที่หน้า การเข้าถึง, `notify-for.test.ts`) · ช่องทางอื่นนอกจาก DM ยังไม่ได้สร้าง | ผู้สร้างตัดสินว่าจะทำช่องทางอื่นหรือไม่ |
| ❌ | รายงานตามเวลา และคุยผ่านแอปแชตอื่น (ไอเดียจาก OpenClaw) | — | ROADMAP 2.5 |

## ความปลอดภัย

| | ความสามารถ | สถานะ / หลักฐาน | ต่อไป |
|---|---|---|---|
| ✅ | guard แบบ allowlist ครอบคลุม path, shell, git/gh, WebFetch ไปช่วง private (รวมชื่อ LAN เช่น `.lan`, `.home.arpa`), รูปแบบ `files`, กฎ workspace และ subagent (ต้องปิดงานเบื้องหลัง, เฉพาะ agent ในตัว, โมเดลไม่เกินของบอต, ห้าม `effort`/`mode`) | 327 เทสต์ (`10b250e` + audit 1.6 `3f618d8`, `7416866` + ROADMAP 2.2 + โฟลเดอร์ของบอต `92c15d6`, `f9fdfa4` + บอตอ่าน log ไม่ได้ `bc87c7e`) | ดูบนบอตจริงว่า subagent รันแบบรอจนจบ (check list 1.6) |
| 🟡 | ให้คนนอกลองเจาะ guard แบบอิสระ | ยังไม่ได้ทำ เพราะ classifier หยุด agent ที่ใช้โจมตี | owner สั่ง `/code-review ultra` (1.7) |
| 🟡 | role ปลด guard เป็นหมวดตาม Discord id ของคนสั่ง (`guard-rules.ts`, `lib/roles/`) · ไม่มี role guard ล็อกครบ · Admin ปลดทุกหมวด แต่ไฟล์ลับและ token ในข้อความยังห้าม | `guard-test` 355 ข้อ, `guard-roles.test` · ตัวตรวจแยก 3 รอบ รอบสามไม่พบทางทะลุ ([ADR-005](ADR-005-roles-and-angular-web.md)) · **ลองกับบอตจริงแล้ว 2026-11-10** ถูกต้องทุกข้อที่ลอง · ส่วน "ขั้นสูง" (ชื่อเครื่องมือ, กฎทีละข้อ) ลองกับ guard ตัวจริงใน `rights-check.test.ts` · รายการคำสั่ง 16 ชื่อส่วนใหญ่ยังไม่ได้สร้าง (GAPS) | คำสั่งของ director (ROADMAP) |
| ✅ | allowlist ของเครื่องมือ (R-8), policy ของ guard ต่อ workspace, `disableAllHooks: false` | 1.2 `10b250e` (ตัวตรวจ 1 ตัวบน diff ของ guard: 5 ข้อ แก้ครบ) · R-35 `onFailure: "block"` ใส่แล้ว 2026-11-05 พร้อม `discord-bot.ps1 guard-check` ทุกครั้งที่เปิดบอต ([ผลทดลอง](research/hook-failure-2026-11-05.md)) | ตรวจ R-36 ส่วนที่เหลือ: subagent รันแบบรอจนจบจริงหรือไม่ (PRODUCTION-CHECK E4) |
| ✅ | env ของบอตมาจาก allowlist; `env-check` ตรวจแบบเข้ม | R-2, OPS-1 | — |
| ✅ | launcher เรียก PowerShell ด้วย path เต็ม | R-21 + ตรวจใน CI | — |
| ✅ | audit log ของเครื่องมือที่บอตใช้ เก็บ 90 วัน | ADR-002 | — |
| ✅ | devlog ของแอป + โหมด debug เฉพาะ owner (ปิดเองหลัง 4 ชม.) | `5408433` | — |
| 🟡 | สรุป log คำสั่งเดียว `discord-bot.ps1 logs` สำหรับคนหรือ AI บนคอม · จาก audit แสดงเฉพาะเวลา เครื่องมือ และเหตุผล · บอตฝั่ง Discord อ่านไม่ได้ | ANKIDUN ตัดสินใจ ผู้สร้างยังไม่ได้ตรวจ · ทดสอบกับไฟล์ตัวอย่างเท่านั้น · guard ตรวจแล้ว | LOCAL-RUN ข้อ 18 |
| ❌ | ล็อก ACL ของโฟลเดอร์ repo (R-1) | — | **owner** |
| ❌ | 2FA ของ Discord ทั้ง 2 owner และของ Tailscale | — | **owner** |

## แอปตั้งค่า (admin)

| | ความสามารถ | สถานะ / หลักฐาน | ต่อไป |
|---|---|---|---|
| 🟡 | หน้าเว็บใหม่ด้วย Angular ครบทุกหน้าที่ `/app/` รวมหน้า Roles · ลบหน้าเก่าแล้ว · ความเร็วผ่าน Tailscale แก้ตาม ADR-006 (2026-11-10 รอ deploy) | ลองกดบนแอปจริงในโหมดทดสอบ · เทสต์เทียบข้อมูลกับแอปจริง และเทียบคำสั่งกับหน้าเก่าครบ 43 แบบก่อนลบ · deploy แล้ว 2026-11-06 · ยังไม่มีบันทึกว่าลอง login Discord จริงกับแถวของห้องจริง | ผู้สร้างลองบนเครื่องจริง |
| ✅ | Login with Discord (OAuth2 + PKCE) | P1 · ใช้งานจริงแล้ว | — |
| ✅ | ที่อยู่ Funnel คงที่ และทางนี้เข้าได้ด้วย Discord เท่านั้น | P3 · ปิด Cloudflare แล้ว | — |
| ✅ | หน้าตั้งค่าสร้างจาก schema: setting ทั้งหมด 48 ตัว ใน 13 กลุ่ม | S1/S2 + devlog + W2 (resume) + 2.2-2.3 (director, workers) · ADR-004 เอา `triggers` และ `listen` เดิมออก เพิ่ม `listen.defaultMinutes` และ `bot.claudeConfigDir` | — |
| ✅ | หน้าเว็บเหลือเฉพาะสิ่งที่ owner ต้องตัดสินใจ: 12 หน้า 15 ช่อง 8 ป้าย · ค่าอีก 33 ตัวเป็น `internal` (ทำงานเหมือนเดิม แก้ในไฟล์ หน้าภาพรวมบอกเมื่อไม่ตรงค่าเริ่มต้น) · hook เปิดเสมอ | ANKIDUN ริเริ่มและตัดสินใจ 2026-11-05 รายการละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาตรวจและอนุมัติ (`ce31915` ถึง `81b8631`, ADR-002 หัวข้อสุดท้าย; จาก 17 ช่องเหลือ 14 ตาม ADR-004 แล้วเป็น 15 เมื่อเพิ่ม "รับคำขอคุยจากคนใหม่" 2026-11-10) · นับจาก staging จริงและ `settings-fields.test.ts` | ผู้สร้างยังไม่ได้ตรวจ · PRODUCTION-CHECK I1-I5 |
| ✅ | แอปรับคำขอคุยจากคนใหม่เอง เป็นการ์ดภาษาไทย ไม่ให้บรรทัดอังกฤษของ plugin ขึ้น (`lib/pairing.ts`, `access.requests`) · จำกัด 1 ชม. ต่อคำขอ, รอได้ 3 คน, แจ้ง owner ไม่เกิน 3 ครั้งต่อชั่วโมงและ 8 ครั้งต่อวัน | ลองบน Discord จริง 2026-11-10 · `pairing-flow.test.ts`, `pairing.test.ts` · ADR-004 | — |
| ✅ | หน้าเว็บปรับใหม่ทั้งหมด ([ADR-007](ADR-007-ui-rework.md)): ชุดสีและตัวปรับชุดเดียว, pop-up 7 ตัวหัวเดียวกัน, ฟอนต์ไทยฝังมากับแอป, ใช้ด้วยแป้นพิมพ์และตัวอ่านหน้าจอได้ | ตรวจบนจอจำลอง 12 หน้า สองโหมดสี และจอ 375 px · กฎใน `web-rules.test.ts` · ยังไม่ได้ลองกับโปรแกรมอ่านหน้าจอตัวจริง | — |
| 🟡 | ย้ายไปเครื่องใหม่ ([ADR-008](ADR-008-new-machine.md)): `export-settings.cmd`, `setup-new-pc.cmd`, `check-machine.cmd` · ไฟล์ค่าตั้งไม่มีความลับและไม่พก hook | `machine.test.ts` รันคำสั่งจริงระหว่างเครื่องจำลองสองเครื่อง · **ยังไม่เคยย้ายเครื่องจริง และยังไม่เคยรันบนเครื่องเปล่า** | ผู้สร้างลองตอนย้ายจริง |
| ✅ | แถบบันทึก, 409 เมื่อแก้ชนกัน, 428 ยืนยันค่าเสี่ยง, ค่าวิกฤตแก้ได้เฉพาะบนคอมนี้ | FRONTEND-1 แก้แล้ว (`3f7ea79`) | — |
| 🟡 | การ์ดสิทธิ์ยังไม่อยู่ใน store (ค่าที่ยังไม่บันทึกหายได้) | FRONTEND-2 · การ์ด hooks เอาออกแล้ว (`875ad51`) | ไม่ได้ทำใน 1.2 (ดู ROADMAP decisions) · ไม่อยู่ในรายการของ audit v0.5.0 จึงยังค้าง: ย้ายสิทธิ์เข้า schema |
| 🟡 | อ่านค่าตั้งผ่านทางเดียว | SETTINGS-1 (SETTINGS-2 แก้แล้วใน 1.2) | ไม่อยู่ในรายการของ audit v0.5.0 จึงยังค้าง |
| ✅ | โปรไฟล์บอตตาม Discord (รีเฟรช 10 นาที, ใช้โปรไฟล์ของเซิร์ฟเวอร์ก่อน) | `8dba90e` | — |
| ✅ | หน้าสำหรับ Director: ตั้งค่า Director, Workers · บัญชี Claude เป็นคำเตือนในหน้าภาพรวม | 2.3 `a3a37bf` สร้าง 5 หน้า แล้ว ANKIDUN ตัดสินใจเหลือ 2 หน้า (2026-11-05) · บัญชี Claude อ่านอย่างเดียว ไม่แสดงอีเมล เตือนเฉพาะเมื่อมีปัญหาหรือตรวจไม่ได้ · Workers เป็น setting ที่แก้ด้วย widget `records` · director 11/11 | สลับบัญชี: รอเอกสารทางการ + รีสตาร์ตจริง (ADR-003 ข้อ 5) · หน้ากิจกรรม director กลับมาใน Stage 3 |
| ✅ | dashboard การใช้งาน | 1.5 `059ab9a`: หน้า "การใช้งาน" คำตอบ token และค่าประมาณเทียบราคา API ต่อวัน ต่อ workspace ต่อโมเดล + เครื่องมือที่ใช้ (ไม่ใช่โควตา Max ที่แอปมองไม่เห็น) | ดูกับข้อมูลจริงบน production (check list 1.5) · เพดานและงบ (2.4) อยู่นอก run นี้ |
| ❌ | คุมค่าใช้จ่าย: งบ, idle reset | — | C2/C3 |

## Ops / DevOps

| | ความสามารถ | สถานะ / หลักฐาน | ต่อไป |
|---|---|---|---|
| ✅ | CI (Windows checks + Linux OSV/gitleaks), Dependabot ที่ cooldown 14 วัน | `f92a7bf` · push แล้ว · 2026-11-11: ชุดตรวจเพิ่มเป็น 15 อย่างบน CI ([ADR-010](ADR-010-test-coverage-and-ci.md)) | ~~ดูผล CI ครั้งแรก~~ ดูแล้ว เขียวที่ `267586d` |
| ✅ | hook ก่อน push | owner เปิดแล้ว: รัน checks 6/6 ก่อนทุก push (ตรวจ 2026-11-04) | — |
| 🟡 | ขั้นต่ำของเวอร์ชันเครื่องมือ | git ต่ำกว่าขั้นต่ำ | **owner** รัน `winget upgrade Git.Git` |
| ✅ | staging + ชุดเทสต์ (หลังงานคำสั่ง slash, `/help`, การ์ด, สรุป log และพรีวิว `6f9ce88`, และการแก้ห้องในรอบเก็บเอกสาร: unit 707, guard 327, memory 11/11, director 11/11, http 64, local-api 53/54, staging 23, funnel 18, oauth 11, settings-api 37, workspaces 20, switch 47, usage 14, shutdown 12, launcher 5, release 31) · ไม่มีชุดไหนต่อ Discord จริง | — | ทดสอบตาม [LOCAL-RUN.md](LOCAL-RUN.md) |
| ✅ | ตัวจริงรันจากสำเนา release (deploy ที่ไม่ขึ้นย้อนกลับเอง), `settings-stop` หยุดเฉพาะตัวที่ระบุ (R-19) และตัวดูแล (supervisor) | `f1c4594` (branch `claude/ankidun-v0.5`) · release-test 31/31 บนเครื่อง dev · ส่วน log `5408433` · autostart ตอน login มีอยู่แล้ว | deploy แล้ว 2026-11-05 (restart-check True ครบ) · การถอยกลับบนเครื่องจริงยังไม่เคยลอง |
| ❌ | แผนที่โค้ดแบบคลิกได้ | — | ขั้น release กับ owner (ใช้กราฟ Graphify ที่ไม่อยู่ใน git ต้องสร้างบนเครื่องที่จะใช้, HANDOFF §8) |
| ✅ | ระบบส่งต่องาน: HANDOFF, skill, memory, ROADMAP | `aa77e6c` | — |

## ผลตรวจ

| รอบ | ผล | สถานะ |
|---|---|---|
| v0.4.0 (12 มุมมอง) | พบ ~130 ข้อ | แก้แล้ว 31/32 |
| v0.5 audit ([REPORT](review/v0.5-audit/REPORT.md)) | 69 ข้อ: critical 0 · high 5 · medium 23 | กลุ่ม 1 เสร็จทั้งหมด ยกเว้นการลองเจาะ guard แบบอิสระ |
| v0.5 delta ([REPORT](review/v0.5-delta/REPORT.md)) | 65 ข้อ: high 0 · medium 6 | medium แก้แล้ว 4 ข้อ (`3f7ea79`) อีก 2 ข้อย้ายไป S3 |
| pre-release v0.5.0 ([REPORT](review/v0.5.0-audit/REPORT.md), ROADMAP 1.6) | 30 ข้อหลังรวมข้อซ้ำ: high 0 · medium 11 · low 19 (`/code-review high` + workflow 8 agent) | ขั้น 0-5 เสร็จ: แก้ 19 ข้อ, gap 11 ข้อ (GAPS) · ขั้น 6-7 (tag, artifact, push) และ `/code-review ultra` (1.7) รอ owner |
