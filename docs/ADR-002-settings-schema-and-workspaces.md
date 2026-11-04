# ADR-002: ตั้งค่าแบบ schema เดียว + projector + botctl + workspace

- สถานะ: **อนุมัติ** (owner, 2026-11-04: ตอบ "Accept all" ต่อคำแนะนำทั้ง 6 ข้อในตารางท้ายไฟล์ ผ่าน coordinator session) · แผนหลักมาจาก [research/panel-architecture.md](research/panel-architecture.md) · P2, S1 และ S2 deploy แล้ว (`1403354`, `05207ac`, แก้ตาม audit `d00946a`, S2 `28f3de5` + `bf4a968` รอ owner ดู UI ตาม ROADMAP 0.3) · ข้อ 3 (อายุเก็บ audit log 90 วัน) ทำแล้ว ข้ออื่นใช้ในเฟสที่ระบุ
- ผู้ขอ: owner ("ครอบคลุมทุกอย่าง… รองรับ feature ในอนาคต… ห้าม hard", "สลับ session หลักไปทำ Blender ได้")
- ต่อจาก [ADR-001](ADR-001-login-and-rework.md) (ทางเลือก A: Hono + zod + oauth4webapi, Funnel, Login with Discord)

## ปัญหา

- **setting หนึ่งตัวกระจายอยู่หลายที่:** ค่าเริ่มต้นใน `store.ts`, ตรวจค่าใน `server.ts`, ฟอร์มใน `app.js`, บางตัวซ้ำใน `discord-bot.ps1` และ `bot/CLAUDE.md` ([settings-catalogue B4](research/settings-catalogue.md) นับได้ 18 ค่า)
  - เพิ่ม setting ใหม่ 1 ตัว = แก้ 3-5 ไฟล์ และลืมที่ใดที่หนึ่งได้ง่าย (เช่น `channelPlugin` ไม่มีค่าเริ่มต้น, `remoteEmails`/`oauthBaseUrl`/`publicPort` ไม่มี type)
- **ค่าที่ hard-code อยู่ในโค้ด** (TTL, rate limit, เวลาตรวจ, cache) owner ปรับไม่ได้ และบางตัวเป็นความปลอดภัยที่ต้องล็อก ไม่ใช่ให้ปรับ
- **ไฟล์ที่บอตอ่าน** (`settings.json`, `roles.json`, `access.json`) ถูกเขียนจากหลายฟังก์ชัน (`ensureLockdown`, `syncHooks`, `syncOwners`, `applyTriggers`) ไม่มีจุดเดียวที่บอกว่า "ไฟล์นี้ควรมีหน้าตาอย่างไร"
- **"ต้องรีสตาร์ต"** เทียบเวลา จึงขึ้นป้ายค้างแม้แก้แล้วแก้กลับ
- **owner 2 คนแก้พร้อมกัน** ทับกันได้ (GAPS UI #2)
- **workspace:** บอตอยู่ใน `bot/` ใน repo ตายตัว สลับไปโปรเจกต์อื่น (เช่น Blender) ไม่ได้ และอยู่ใน repo ทำให้เห็นไฟล์ของ coordinator (GAPS ความปลอดภัย #6)

## การตัดสินใจ

### 1. schema เดียว (zod v4 + `.meta()`)

- ทุก setting ประกาศครั้งเดียวใน `settings-app/lib/settings/schema/*.ts`
  - zod ตัดสิน: ชนิด, ช่วงค่า, ค่าเริ่มต้น
  - `.meta()` บอก: ชื่อ/คำอธิบายภาษาไทย, กลุ่ม, scope, ประเภทการรีสตาร์ต (`live`/`bot`/`app`/`tunnel`), ระดับความเสี่ยง (`low`/`medium`/`high`/`critical`), widget, หน่วย, ตัวเลือกพร้อมป้ายราคา, `locked`, `since`
- `GET /api/schema` ส่ง JSON Schema (`z.toJSONSchema`) + ค่าเริ่มต้น + กลุ่ม + ค่าล็อก ให้หน้าเว็บสร้างฟอร์มเอง
  - **setting ใหม่ = เพิ่ม 1 entry** หน้าเว็บแสดงเองโดยไม่ต้องแก้ UI
- `GET/PATCH /api/settings` = API กลาง
  - PATCH ส่ง `{path, from, to}` ต่อช่อง: ปฏิเสธเฉพาะช่องที่ค่าปัจจุบัน ≠ `from` (409) จึงแก้ปัญหาแก้พร้อมกันโดยไม่ชนทั้งไฟล์
  - ความเสี่ยง `high` ต้องยืนยัน (428 + ข้อความภาษาไทย) · `critical` ต้องมาจากคอมนี้ (listener local) เท่านั้น
- **migration** ด้วย `$schemaVersion` ในไฟล์ (v1-v5) สำรองไฟล์ก่อนทุกครั้ง ไม่ลบ key ที่ไม่รู้จัก ไฟล์ที่ใหม่กว่าโค้ดเปิดแบบอ่านอย่างเดียว
- **schema-lint** ด้วย `bun test` (Bun ไม่ตรวจ type): ทุกช่องต้องมีชื่อไทย, risk, restart, ค่าเริ่มต้น parse ผ่าน, `x-*` ยังอยู่หลัง `toJSONSchema`

### 2. projector + reconcile

- ทุกไฟล์ที่บอตอ่านสร้างจาก **ฟังก์ชันบริสุทธิ์ของ settings** (`lib/project/*`): `settings.json`, guard policy, MCP config, launch args, `roles.json`, ส่วนที่ derive ของ `access.json`, ส่วน managed ของ `CLAUDE.md`
- `reconcile()` ตัวเดียวเขียนเฉพาะไฟล์ที่เปลี่ยน แทน `ensureLockdown`/`syncHooks`/`syncOwners`/`applyTriggers`
  - lockdown ใส่เป็นขั้นสุดท้ายเสมอ จึงไม่มีทางหลุด
- ป้าย "ต้องรีสตาร์ต" เทียบ **hash ของไฟล์ที่ generate** กับ `.local/launched.json` (เขียนตอนบอตเริ่ม) แก้แล้วแก้กลับ = ไม่มีป้าย
- **หนึ่งไฟล์ หนึ่งผู้เขียน:** แอปเป็นเจ้าของ `bot.config.json` (PowerShell เลิกเขียน) · `access.json` ยังมี 2 ผู้เขียน (plugin + แอป) เป็นข้อยกเว้นที่รู้อยู่

### 3. botctl (ตัวคุมวงจรชีวิตบอตตัวเดียว)

- start / stop / restart / switch / idle-reset ผ่าน state machine เดียว มี journal (`.local/botctl.json`), single-flight, จำกัด 6 ครั้ง/ชั่วโมง, ไม่ retry อัตโนมัติ
- **quiet token:** ระหว่างสลับหรือรีเซ็ต hook แจ้งเตือนไม่ส่ง DM (owner ไม่โดน spam)
- resume ด้วย **path ของ transcript เท่านั้น** (ไม่ใช้ชื่อหรือ id เปล่า เพราะ `--resume <id>` ค้นทุกโปรเจกต์ในเครื่อง)

### 4. workspace

- `workspaces.<id>` = โฟลเดอร์ (`home`) + model/effort/สิทธิ์/MCP/roots/idle-reset ของตัวเอง · `activeWorkspace` = ตัวที่ใช้
- migration v5 นำ `bot/` เดิมเข้าเป็น workspace `coordinator` (ไม่เปลี่ยนพฤติกรรม)
- workspace ใหม่อยู่ใต้ `workspacesRoot` (นอก repo และนอก `~/.claude`) ตรวจ path ด้วยชุด test vector เดียวกับ guard
- **guard อ่าน policy ต่อ workspace** (`--policy guard.json`) ยังไม่พึ่งไฟล์อื่นของแอปและ fail closed
- สลับ = stop → generate → flip → start → verify (ทั้งหมดใน botctl มี rollback)
- โฟลเดอร์ใหม่ต้อง **trust** ครั้งแรกแบบ interactive ไม่อย่างนั้น hook (รวม guard) ไม่ทำงาน → preflight ต้องตรวจก่อนสลับ

### 5. Hono เป็น router (P2)

- route ทั้งหมดย้ายไป Hono 1:1 พร้อม `secureHeaders` และ `bodyLimit`
- **ไม่ใช้** `@hono/zod-validator` (zod ใช้ตรงใน service), **ไม่ใช้** `csrf()` ของ Hono (ตรวจเฉพาะ content type แบบฟอร์ม แต่ของเราตรวจทุก mutation: header `X-Requested-With` + Origin allowlist ซึ่งเข้มกว่า), **ไม่ใช้** `serveStatic` (ไฟล์ static ของเรามี 5 ไฟล์ตายตัว ไม่ต้องแปลง path จาก URL ซึ่งเคยมี advisory path traversal บน Windows หลายตัว)
- ความเชื่อใจของ listener สาธารณะ (7879) ยังมาจาก socket: แต่ละ listener ส่ง `viaPublic` ของตัวเองเข้า `app.fetch(req, env)`

## ทางเลือกที่พิจารณา

| ทางเลือก | ข้อดี | เหตุที่ไม่เลือก |
|---|---|---|
| **คงแบบเดิม** (validate ทีละ endpoint + การ์ดเขียนมือ) | ไม่ต้องเปลี่ยน | ขัดกับ "ห้าม hard" ทุก setting ใหม่ต้องแก้ 3-5 ที่ และค่าซ้ำกันอยู่แล้ว 18 ค่า |
| JSON Schema ไฟล์ + ajv | มาตรฐาน | ต้องเขียน type แยกและตรรกะข้ามช่องไม่สะดวก; zod ได้ทั้ง validate + type + JSON Schema ในที่เดียว |
| TypeBox / valibot | เล็กกว่า | ADR-001 เลือก zod แล้ว; zod v4 มี `toJSONSchema` + locale ไทยในตัว |
| เก็บ setting ใน SQLite | query ได้ | ไฟล์ JSON เดิมที่ PowerShell และ plugin อ่านยังต้องมีอยู่ดี เพิ่มอีกชั้นโดยไม่จำเป็น |
| รันบอตหลายตัวพร้อมกัน (หนึ่งตัวต่อ workspace) | ไม่ต้องสลับ | token เดียวกันเปิด gateway ซ้อน ตอบซ้ำและกินโควตาซ้ำ |
| สลับด้วย `/cd` ใน session เดิม | ไม่มี downtime | บอตเรียก `Cd` เองไม่ได้ (`/cd` ใช้ได้เฉพาะคนพิมพ์) |
| fork plugin Discord | คุมได้ทุกอย่าง | ขัดกฎ "ใช้ของทางการ" และต้องดูแลเองตลอด |

## ผลที่ตามมา

- **ข้อดี**
  - setting ใหม่ = 1 entry, หน้าเว็บสร้างเอง, migration มีเวอร์ชัน
  - ทุกไฟล์ของบอตสร้างจากที่เดียว ตรวจด้วย golden file ได้
  - ป้ายรีสตาร์ตแม่นยำ, แก้พร้อมกันไม่ทับกัน, setting เสี่ยงต้องยืนยัน
  - พร้อมสำหรับ workspace / Blender / คำสั่ง `/workspace`
- **ข้อเสีย / ความเสี่ยง** (รายละเอียด: panel-architecture §e)
  - dependency ใหม่ 2 ตัว (Hono, zod) → ตรวจ + pin + schema-lint จับการเปลี่ยนพฤติกรรมตอนอัปเกรด
  - migration ผิด = config เสีย → สำรองไฟล์ก่อน, ไม่ลบ key ที่ไม่รู้จัก, ทดสอบกับสำเนาจริงบน staging ก่อน
  - S3 และ H ต้องรีสตาร์ตบอต (ส่ง DM) → ใช้ quiet token และ **ถาม owner ก่อนทุกครั้ง**
  - access.json ยังมี 2 ผู้เขียน → เขียนเมื่อเปลี่ยนเท่านั้น, อ่านใหม่ก่อนเขียน, write-then-rename

## ค่าที่ต้อง hard-code ตลอด (แสดงเป็น "ล็อก" ในหน้าเว็บ)

- permission mode ได้แค่ `manual`/`dontAsk`/`auto` (ตรวจทั้ง TS และ PS) และ `disableBypassPermissionsMode: "disable"` เสมอ
- guard เปิดตลอด, ไม่พึ่งไฟล์อื่น, fail closed, ทุกการแก้รัน guard-test (เพิ่ม attack vector ของกฎใหม่) + ตัวตรวจ 1 ตัวบน diff ก่อน deploy (ไม่ใช่ review หลาย agent: กฎ owner 2026-11-04, audit เต็มทำตอน pre-release)
- lockdown: `--no-chrome`, ปิด connectors, `syncClaudeAi*: false`, `blockReadsOutsideWorkingDirectories`, deny การอ่าน token, ไม่มี PowerShell tool, `enabledPlugins` = Discord เท่านั้น
- secret ไม่อยู่ใน schema/config/API/แชตเลย ใส่ผ่านสคริปต์บนเครื่องเท่านั้น
- owner อย่างน้อย 1 คน, อยู่ใน DM allowlist เสมอ, `allowFrom` ห้ามว่าง (ว่าง = ทุกคน)
- auth: PKCE S256, cookie flags, Origin + custom header, Host allowlist, key ใช้ได้เฉพาะ socket local, CSP, body limit · TTL และ rate limit **ลดได้อย่างเดียว**
- SAFE mode: ไม่แตะ Discord ไม่คุม process

## แผนเป็นเฟส

แต่ละเฟส commit แยก ทดสอบบน `tests\staging.ps1` ได้ และ deploy ด้วย `tests\restart-check.ps1` (ไม่ส่ง DM) เว้นแต่ระบุ

| เฟส | เนื้อหา | ทดสอบ | รีสตาร์ตบอต / DM |
|---|---|---|---|
| **P2** | ตรวจ + pin Hono 4.13.13 / zod 4.6.7 (OSV สะอาด, อายุ ≥14 วัน; Hono ขึ้นเป็น 4.13.16 ภายหลังตาม security fix `d00946a`), ย้าย route ไป Hono 1:1 | ชุดเดิมทั้งหมดผ่านเท่าเดิม | ไม่ |
| **S1** schema core | meta, schema, migration v1-v5, stores, service, `GET /api/schema`, `GET/PATCH /api/settings`, endpoint เดิมสร้างบน service | `bun test`: schema-lint, defaults = ค่าปัจจุบัน, migration fixture (idempotent, ใหม่กว่าปฏิเสธ), field conflict, risk gate; staging: สำเนาจริง migrate + backup | ไม่ |
| **S2** UI จาก schema | แยก app.js เป็นโมดูล, renderer, widget, save bar, dialog ชน/เสี่ยง, ป้ายรีสตาร์ต, แผงค่าล็อก | API + ตรวจด้วยมือบน staging (บันทึกว่าไม่ได้ทำอัตโนมัติ) | ไม่ |
| **S3** projector + guard | `lib/project/*` + reconcile, ป้ายรีสตาร์ตแบบ hash, guard `--policy` multi-root fail closed, audit ใส่ ws/transcript, quiet token, เลิก track `bot/.claude/*` | guard-test เพิ่มกรณีของ `--policy` (ตอนนี้ 126 ข้อ หลัง `e0fce5e`), golden file, แก้แล้วแก้กลับไม่มีป้าย, ตัวตรวจ guard 1 ตัวบน diff (audit เต็มรอ pre-release) | **ใช่ 1 ครั้ง** (hook command ใหม่) **ถามก่อน** |
| **W1** workspace storage/API | registry, path validator, template, CRUD, ตัวแก้ CLAUDE.md, preflight, หน้า Workspaces (ปุ่มสลับยังปิด) | vector ที่ต้องปฏิเสธ (UNC, CODE_ROOT, `~/.claude`, junction, drive root) | ไม่ |
| **W2** botctl + สลับ | state machine, journal, rollback, resume, ps1 อ่าน `launch.json` + `-Quiet`, `clientId` → `.local/discord-app.json` | `tests\switch-test.ps1` แบบ dry-run | ตรวจบน production เฉพาะเมื่อ owner อนุมัติ (coordinator → blank → coordinator, ไม่มี DM) |
| **C1** usage + dashboard | รวมจาก audit + transcript, `GET /api/usage`, กราฟ SVG (ป้าย "ประมาณเทียบราคา API") | fixture ที่ล้างข้อมูลแล้ว (ไม่ใช้ log จริง) | ไม่ |
| **C2** เพดานในตัว + เพดานโหมดฟัง | `availableModels`/`maxEffortLevel` (ตามเวอร์ชัน CLI), env คุม thinking/output, เพดานโหมดฟัง, ตอบด้วย reaction | staging + unit test | รีสตาร์ตเพื่อให้มีผล (quiet) |
| **C3** budget, overlay, idle reset | overlay engine (ปิดเสียงชั่วคราวใน access.json แล้วคืนตรงเดิม), ⏳ feedback, audience owners-only, ตัวตั้งเวลา idle-reset | overlay unit test รวมกรณี plugin เขียนพร้อมกัน | ไม่ |
| **H** hardening | `--settings`, `--setting-sources`/`--restricted`, `--strict-mcp-config` กับ plugin, `blockWritesOutsideWorkingDirectories` | รีสตาร์ตตรวจทีละตัว บันทึกใน VERSIONS | **ใช่ ถามก่อน** |

ลำดับ: P2 → S1 → S2 → S3 → W1 → W2 → C1 → C2 → C3 → H (P3, P2, S1, S2 เสร็จแล้ว) · ลำดับที่ใช้จริงอยู่ใน [ROADMAP.md](ROADMAP.md): Stage 1 ทำ 1.1 (release copy + rollback, R-19, supervisor) ก่อน S3 และ C2/C3 อยู่ใน Stage 2 (2.4) · W1 (ROADMAP 1.3) และ W2 (1.4) ทำบนเครื่อง dev แล้ว ยังไม่ deploy · W2 ต่างจากแผนข้อเดียว: `.local/launch.json` เก็บแค่คำขอเปิดครั้งเดียว (workspace + session ที่จะ resume) ส่วนโฟลเดอร์และค่าบอตมาจาก bot.config.json ตามเดิม (เหตุผลใน ROADMAP "Decisions to review")

## การตัดสินใจของ owner

**อนุมัติทั้ง 6 ข้อตามคำแนะนำ** (owner, 2026-11-04: "Accept all" ผ่าน coordinator session) ใช้ในเฟสที่ระบุ

| # | เรื่อง | ตัดสินแล้ว | ใช้ในเฟส / สถานะ |
|---|---|---|---|
| 1 | **`workspacesRoot`** โฟลเดอร์แม่ของ workspace ใหม่ | **`%USERPROFILE%\DiscordBotWorkspaces`** (นอก repo, นอก `~/.claude`, ไม่ใช่ราก drive) · เหตุผลเพิ่มจาก audit C-1: `C:\Discord Project` สืบทอดสิทธิ์ "Authenticated Users: Modify" จาก `C:\` ส่วนโฟลเดอร์ใน profile ของผู้ใช้เป็นส่วนตัวโดยค่าเริ่มต้น | W1 |
| 2 | **ค่าเริ่มต้นของ budget** (นับข้อความ) | ต่อคน 20/ชม. 100/วัน, ต่อห้อง 60/ชม. 300/วัน, รวม 0 (ปิด), owner = เตือนอย่างเดียว, เกินแล้ว = ปิดเสียงคนนั้นชั่วคราว · **`budgets.enabled = false`** จนกว่า C1 เก็บการใช้งานจริง ~1 สัปดาห์ แล้วปรับตัวเลขจากข้อมูลจริง | C3 |
| 3 | **อายุเก็บ audit log** (มีข้อความ Discord อยู่ในนั้น) | **90 วัน** | **ทำแล้ว:** setting `logs.auditRetentionDays` ค่าเริ่มต้น 90 (0 = เก็บตลอด, 7-365) ลบ `logs/audit-<วันที่>.jsonl` ที่เก่ากว่าตอนแอปเริ่ม ทุกวัน และทันทีที่ค่าเปลี่ยน · ไม่แตะ admin log · (ตอนเขียน ADR ผมระบุผิดว่า S1 มีช่องนี้แล้ว: ที่จริงตอน S1 ไม่ได้ใส่ เพราะช่องที่ไม่มีโค้ดลบจริงจะหลอกคนตั้ง) |
| 4 | **ย้าย coordinator ออกจาก repo** | **ย้าย** ไป `<workspacesRoot>\coordinator` หลัง W2 สลับได้จริง (ปิด GAPS ความปลอดภัย #6 และคำถาม HANDOFF §10.6) · ต้องรีสตาร์ตบอต 1 ครั้ง (**ถามก่อน**) + owner กด trust โฟลเดอร์ใหม่ครั้งแรก | หลัง W2 |
| 5 | **ตรวจ Blender MCP** | ตรวจตอน W2: repo ต้นทาง, advisory ของ repo + OSV, อายุเวอร์ชัน, pin · `execute_blender_code` (รัน Python ได้ทุกอย่าง = รันโค้ดบนเครื่องในนามของ owner) **block + deny เป็นค่าเริ่มต้น** เปิดได้เฉพาะ workspace ที่ audience = owners-only · **ตรวจด้วยว่า add-on ของ Blender เปิดพอร์ตรับคำสั่งบนเครื่องหรือไม่** (ถ้าเปิด โปรแกรมอื่นบนเครื่องสั่ง Blender ได้โดยไม่ผ่าน guard) · ยังไม่ได้ยืนยันว่า package ไหนเป็นตัวจริง (UNVERIFIED) | W2 / template blender |
| 6 | **idle-reset** (เริ่ม session ใหม่เมื่อเงียบนาน เพื่อไม่ให้ context บวมกินโควตา) | **ปิดเป็นค่าเริ่มต้น** เปิดต่อ workspace ได้ · เมื่อเปิด: เงียบ 180 นาที, ห่างกันอย่างน้อย 6 ชม., เฉพาะเมื่อ context > 50k token | C3 |

**ข้อเสนอที่ยังไม่ได้อนุมัติ:** เก็บ admin log (ใครแก้อะไร ไม่มีเนื้อหาข้อความ) 365 วัน (เสนอโดย coordinator session) · ตอนนี้ admin log ยังเก็บตลอดและไม่มีโค้ดลบ

อ้างอิง: [panel-architecture.md](research/panel-architecture.md) (แผนเต็ม), [settings-catalogue.md](research/settings-catalogue.md), [claude-code-settings.md](research/claude-code-settings.md), [VERSIONS.md](VERSIONS.md) (การตรวจ dependency)
