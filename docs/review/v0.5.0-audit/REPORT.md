# Audit v0.5.0 (ROADMAP 1.6, 2026-11-04)

ตรวจด้วย skill `pre-release-audit` ขั้น 0-5 บน branch `claude/ankidun-v0.5` (autonomous run) · base `v0.4.0` · ขอบเขต: ทุกอย่างที่เปลี่ยนตั้งแต่ `v0.4.0` (122 ไฟล์ โค้ด +12,139/-1,849 บรรทัด ไม่นับ docs)

## วิธีที่ใช้และสิ่งที่ไม่ได้ทำ

| ขั้น | ผล |
|---|---|
| 0 เตรียม | base `v0.4.0` (tag ล่าสุด), version `v0.5.0` · **ไม่ได้ rebuild กราฟ Graphify:** เครื่อง dev นี้ไม่มี graphify (การติดตั้งคือ dependency ใหม่ของเครื่อง) agent ใช้ Grep/Read แทน |
| 1 ชุดเทสต์ | ที่ `059ab9a` (โค้ดที่ตรวจ): checks 6/6 (guard 179, unit 384), settings-api 32/32, staging 23/23, local-api 50/51 (ข้อ lookup owner ต้องใช้ token จริง), oauth 11/11, funnel 18/18, http 64/64, workspaces 20/20, switch 46/46, usage 14/14, launcher 5/5, release 31/31, shutdown 10/10, env-check สะอาด · `scan.ts`: OSV 0 ปัญหา (bun.lock 3 แพ็กเกจ, graphify lock 56), gitleaks 65 commit ไม่พบความลับ · `check-toolchain.ps1`: bun, git ผ่าน; claude/cloudflared/tailscale ไม่มีบนเครื่อง dev (ตรวจบน production) · **ชุดที่ต้องใช้ production ไม่ได้รัน** (`restart-check`, `public-test`, `local-api -Production`): อยู่ใน ROADMAP production check list |
| 2 `/code-review high` | รันใน session นี้ (ไม่มีขั้นตรวจซ้ำ ตามระดับ high) · 7 ข้อ (CR-1..7) เน้นโค้ดของ run นี้ (1.1-1.5) |
| 3 workflow `pre-release-audit` | run `wf_1c520c4a-8b6`: 4 lens (security, ops, contracts, cost-truth) + ตัวตรวจ 1 ตัวต่อ lens · 26 ข้อ, REFUTED 0, lens ล้ม 0 · ข้อความจาก agent 3 ชิ้นมีรูปแบบคล้ายคำสั่ง (ข้อความ settings.json ที่ยกมา) ถือเป็นข้อมูลเท่านั้น |
| 4 รายงาน | ไฟล์นี้ · รวมข้อซ้ำ: security-4 = cost-truth-2, CR-6 = cost-truth-6, CR-3 = contracts-5 |
| 5 แก้ | แก้ทุกข้อ medium ที่ CONFIRMED และข้อ low ที่แก้ง่าย ในรอบเดียว (ดูคอลัมน์สถานะ) · แทน deploy: ขั้นบน production อยู่ใน ROADMAP check list · ขั้น 6-7 (`/code-review ultra`, tag, artifact, push) เป็นของ owner |

**สรุป:** 30 ข้อหลังรวมข้อซ้ำ: high 0 · medium 11 (CONFIRMED 4) · low 19 · **ยังไม่มีการทดสอบโจมตี guard จริง** (classifier หยุด agent โจมตี) จนกว่า owner จะรัน `/code-review ultra` รายการ bypass ที่ว่างแปลว่า "ยังไม่ได้ทดสอบ" ไม่ใช่ "ปลอดภัย"

## รายการ (เรียงตามความรุนแรง)

| id | ระดับ | ไฟล์:บรรทัด | สรุป | verdict | สถานะ |
|---|---|---|---|---|---|
| security-4 / cost-truth-2 | medium | `settings-app/hooks/guard.ts:309` | guard ตรวจ Task/Agent แค่ `isolation` จึงสั่ง subagent ด้วย `model` แพงกว่าที่ owner ตั้ง และ `run_in_background` ได้ ข้ามการยืนยันราคาของแอป กินโควตา Max | CONFIRMED | แก้ในรอบนี้ |
| ops-2 | medium | `discord-bot.ps1` Invoke-Deploy | ถ้า Start-AppFrom โยน error หลังหยุดแอป production ไปแล้ว จะไม่ย้อนกลับไปชุดเดิม แอปดับค้าง | CONFIRMED | แก้ในรอบนี้ |
| ops-3 | medium | `discord-bot.ps1` Start-Bot -Foreground | `run` ถือ lock เริ่ม/หยุดบอตตลอดอายุบอต ปุ่มหยุดในแอปจึงใช้ไม่ได้ระหว่างนั้น | CONFIRMED | แก้ในรอบนี้ |
| cost-truth-1 | medium | `settings-app/lib/listen.ts:152` | ตอน dmPolicy `disabled` (หรือห้องที่ถูกพัก) tick() return ก่อนล้าง cursor เก่า เมื่อกลับมา poll อาจปลุกบอตด้วยข้อความเก่า | CONFIRMED | แก้ในรอบนี้ |
| ops-1 | medium | `discord-bot.ps1` Start-BotLocked | หลัง `claude auth login` แบบ interactive ไม่ตรวจซ้ำว่าเป็น subscription จึงอาจเปิดบอตด้วย API key ที่คิดเงิน | PLAUSIBLE | แก้ในรอบนี้ (รวม cost-truth-4) |
| CR-1 | medium | `settings-app/lib/botctl.ts:277` | ช่วงเงียบจบทันทีที่ server ขึ้น แต่ hook SessionStart ของ session ใหม่อาจทำงานช้ากว่า จึงส่ง DM ออนไลน์หลังการสลับ "เงียบ" | ตรวจใน session (ไม่มีตัวตรวจแยก) | แก้ในรอบนี้ |
| CR-2 | medium | `discord-bot.ps1:103` Test-WorkspaceHome | home ที่แก้มือผิดรูป เช่น `C:\a:b` ทำให้ GetFullPath โยน error จนสั่งหยุดบอตไม่ได้ แทนที่จะถอยไปโฟลเดอร์เดิม | ตรวจใน session | แก้ในรอบนี้ |
| security-1 | medium | `settings-app/hooks/guard.ts:248` | เขียน bare repo (HEAD, config) ใต้ bot/repos/ ได้ แล้ว `git fetch` ทำตาม config นั้น (เช่น uploadpack) | PLAUSIBLE | gap: ต้องมี cwd ใต้ bot/repos/ ซึ่งยังไม่มีคำสั่งไหนตั้งได้ แก้พร้อม hardening git (R-3/OPS-11) |
| security-2 | medium | `settings-app/hooks/guard.ts:360` | ใน bot/repos/ ที่ไม่ใช่ repo ของตัวเอง git/gh เดินขึ้นไปใช้ repo ของแอป | PLAUSIBLE | gap: เงื่อนไขเดียวกัน |
| security-3 | medium | `settings-app/hooks/guard.ts:428` | `gh repo view <ชื่อเปล่า>` อ่าน repo อื่นในบัญชี owner ได้ | PLAUSIBLE | gap: เงื่อนไขเดียวกัน |
| CR-3 / contracts-5 | medium | `settings-app/lib/usage.ts` | รายงานการใช้งานอ่านไฟล์แบบ sync ครั้งแรกอาจบล็อกแอปหลายวินาที (/health ไม่ตอบ) | ตรวจใน session + UNVERIFIED | แก้ในรอบนี้ |
| ops-4 | low | `discord-bot.ps1` Start-BotLocked | เมื่อแอปสั่ง start แล้ว /health ช้ากว่า 2 วินาที สคริปต์จะหยุดแอปที่สั่งมันเอง | UNVERIFIED | แก้ในรอบนี้ |
| security-5 | low | `settings-app/hooks/guard.ts:212` | WebFetch ไปชื่อในวง LAN ได้ (.lan, .home.arpa, .home, .localdomain, .corp, .intranet) | UNVERIFIED | แก้ในรอบนี้ |
| contracts-3 | low | `settings-app/server.ts:267` | syncDebug เขียนไฟล์นอก try ใน setInterval เขียนไม่ได้ = แอปล้ม | UNVERIFIED | แก้ในรอบนี้ |
| contracts-4 | low | `settings-app/lib/settings/schema/bot.ts` | resumePolicy `auto` และเพดาน context ไม่ต้องยืนยัน ทั้งที่เพิ่มโควตาทุกข้อความ | UNVERIFIED | แก้ในรอบนี้ |
| CR-6 / cost-truth-6 | low | `toolchain.json:39` | เหตุผลของ claude ขั้นต่ำอ้าง `onFailure: block` ซึ่งไม่มีจริง **(ข้อนี้ผิด: มี field นี้จริง ทดลองแล้ว 2026-11-05 ดู [ผลทดลอง](../../research/hook-failure-2026-11-05.md))** | - | แก้ในรอบนี้ |
| cost-truth-5 | low | `.github/workflows/ci.yml:8` | DEVOPS.md บอกว่าสแกนทุก push/PR แต่ CI สแกนเฉพาะ main, PR, dispatch และรายสัปดาห์ | UNVERIFIED | แก้ข้อความใน docs |
| cost-truth-7 | low | `docs/FEATURES.md:58` | ตัวเลขเทสต์และจำนวน setting ในเอกสารขัดกันเอง | UNVERIFIED | แก้ตัวเลขตามที่วัดได้ |
| CR-4 | low | `settings-app/lib/usage.ts:108` | รายการคำตอบต่อไฟล์ไม่ถูกตัด จำได้ทั้งหมดตลอดอายุแอป | ตรวจใน session | แก้ในรอบนี้ |
| CR-7 | low | `settings-app/lib/usage.ts:106` | perDay กระจาย tools/blocked ซ้ำ | ตรวจใน session | แก้ในรอบนี้ |
| contracts-6 | low | `settings-app/lib/settings/migrations.ts:24` | กฎ "ไฟล์นี้ layout ไหน" มีสองแบบที่ไม่ตรงกัน | UNVERIFIED | แก้ในรอบนี้ |
| cost-truth-4 | low | `discord-bot.ps1` Start-BotLocked | ตรวจ subscription ในโฟลเดอร์ของผู้เรียก ไม่ใช่โฟลเดอร์ของ workspace | UNVERIFIED | แก้พร้อม ops-1 |
| security-6 | low | `settings-app/lib/oauth.ts:40` | เพดาน OAuth ค้าง 200 รายการรวม ทำให้คนนอกกันการ login ผ่าน Funnel ได้ชั่วคราว | UNVERIFIED | gap |
| ops-5 | low | `tests/staging.ps1:17` | Stop-Staging อ้าง pid file ที่ไม่ถูกอัปเดต | UNVERIFIED | gap (เครื่องมือเทสต์) |
| ops-6 | low | `discord-bot.ps1` boot | Startup shortcut และ .cmd รัน ps1 จาก working tree ขณะแอปรันจาก release copy | UNVERIFIED | gap |
| ops-7 | low | `discord-bot.ps1:442` | ถ้า claude ติดตั้งแบบ npm (claude.cmd) สคริปต์จะไม่รู้ว่าบอตรันอยู่ | UNVERIFIED | gap |
| contracts-1 | low | `settings-app/lib/store.ts:444` | hook แจ้ง owner จับเฉพาะ `startup` เมื่อเปิดแบบ resume จะไม่มี DM ออนไลน์ | UNVERIFIED | gap (resume ปิดเป็นค่าเริ่มต้น ตรวจบนบอตจริงก่อนเปิด) |
| contracts-2 | low | `settings-app/lib/settings/service.ts:209` | บันทึกหลายไฟล์ไม่มี rollback ถ้าไฟล์ที่สองเขียนไม่สำเร็จ | UNVERIFIED | gap |
| cost-truth-3 | low | `settings-app/server.ts:554` | เปลี่ยนห้องจาก activatable เป็น mention แล้วหน้าต่างฟังที่เปิดอยู่ยังค้าง | UNVERIFIED | gap |
| CR-5 | low | `settings-app/lib/store.ts:270` | botDir() ตรวจทุก workspace ทุกครั้งที่เรียก | ตรวจใน session | gap |

รายละเอียดเต็มของแต่ละข้อ (failure scenario และเหตุผลของตัวตรวจ) อยู่ในผลของ workflow run `wf_1c520c4a-8b6` · สถานะสุดท้ายหลังแก้อยู่ในหัวข้อ "ผลการแก้" ด้านล่าง

## ผลการแก้

แก้ในรอบเดียวตามขั้น 5: **แก้ 19 แถว · gap 11 แถว** (บันทึกใน `docs/GAPS.md` หัวข้อ "จาก audit v0.5.0") · commit โค้ด: ดู `git log` หลัง `93f477f` (ข้อความ "1.6: audit fixes")

| id | สิ่งที่เปลี่ยน | เทสต์ |
|---|---|---|
| security-4 / cost-truth-2 | guard: Task/Agent ปฏิเสธ `run_in_background` (ยกเว้น false) และ `model` ที่ policy ไม่ได้ระบุ · policy ของ guard มี `models` = โมเดลของบอตและรุ่นที่ถูกกว่า (`lib/project.ts subagentModels`) แอปเขียนใหม่ทุกครั้งที่เปลี่ยน `bot.model` · ไม่มี policy = ระบุ model ไม่ได้เลย · **ยังไม่พอ:** ตัวตรวจพบว่ารันเบื้องหลังเป็นค่าเริ่มต้น และ `effort`/agent definition ยังเปิด จึงแก้ต่อ (H1, M1, L1 ด้านล่าง) | guard-test +13 (+16 จากตัวตรวจ), s3.test.ts |
| security-5 | WebFetch: `.lan` `.home.arpa` `.home` `.localdomain` `.corp` `.intranet` นับเป็นวงใน | guard-test +7 |
| ops-2 | `Invoke-Deploy`: Start-AppFrom ที่โยน error ไปทางย้อนกลับเหมือนเปิดไม่ขึ้น | parse + release-test (ทาง throw ไม่มีเทสต์ของตัวเอง) |
| ops-3 | `Start-Bot -Foreground`: รอ claude หลังปล่อย lock เริ่ม/หยุด (รูปแบบสุดท้ายหลัง M2 ของตัวตรวจ: ไม่จับ output) | parse · ต้องดูบนบอตจริง (check list) |
| ops-1 + cost-truth-4 | `Start-BotLocked`: `claude auth status` รันในโฟลเดอร์ของ workspace ที่จะเปิด และตรวจซ้ำหลัง `auth login` แบบ interactive ก่อนตรวจว่าเป็น subscription · ใช้คำขอ launch หลังผ่านการตรวจ (L3 ของตัวตรวจ) | parse · ตัวตรวจทดสอบตรรกะการตัดสินใจแยก · ต้องดูบนบอตจริง (check list) |
| ops-4 | แอปสั่ง start (`DISCORD_BOT_NONINTERACTIVE`) แล้วไม่เรียก `Start-SettingsApp` (แอปที่สั่งยังรันอยู่) | parse |
| CR-2 | `Test-WorkspaceHome` จับ error ของ path ที่ .NET อ่านไม่ได้ (เช่น `C:\a:b`) แล้วตอบ ไม่ผ่าน | switch-test +1 |
| cost-truth-1 | `listen.ts`: cursor ที่อ่านครั้งสุดท้ายเกิน 2 นาที (ปิดรับข้อความ, ห้องที่ถูกพัก, เครื่องหลับ) เริ่มใหม่จาก "ตอนนี้" คำสั่งที่เข้ามาระหว่างนั้นไม่ถูกทำ · อ่านว่างก็นับว่าตามทัน | listen.test.ts 3 ข้อ (ใหม่) |
| CR-1 | `botctl.ts`: ช่วงเงียบค้างต่ออีก 60 วินาทีหลังงานจบ (ทั้งสำเร็จและย้อนกลับ) · ปุ่มเปิด/ปิดของ owner ล้างช่วงเงียบทันที | botctl.test.ts, switch-test (ตรวจว่า DM ออนไลน์หลังสลับไม่ถูกส่ง) |
| CR-3 / contracts-5, CR-4, CR-7 | `usage.ts`: อ่านแบบ async คืน event loop ทุก chunk, สแกนทีละครั้ง (รายงานที่มาพร้อมกันรอกัน), ตัดคำตอบที่เก่ากว่า 90 วันออกจากหน่วยความจำ, perDay ไม่กระจายซ้ำ | usage.test.ts +2 (ข้อ "สองรายงานพร้อมกัน" ตรวจแล้วว่าล้มเมื่อเอา lock ออก) |
| contracts-3 | `syncDebug`: เขียน `.local/devlog.json` ใน try (ตอนเริ่มแอปและใน timer โยน error = แอปล้ม) | — |
| contracts-4 | `resumePolicy` = `auto` ต้องยืนยัน (risk high) เปลี่ยนกลับเป็น `fresh` ไม่ต้อง · เพดาน context เป็น risk medium | service.test.ts +1 |
| contracts-6 | กฎเดียว `newerLayout()` ใน `meta.ts` ใช้ทั้งตัวอ่าน ตัวเขียน และ migration (`"6"` แบบ string ก็นับว่าใหม่กว่า ไม่ถูก migrate) | migrations.test.ts +1 |
| CR-6 / cost-truth-6 | `toolchain.json` บอกเหตุผลของขั้นต่ำ claude ตามจริง (ไม่มี `onFailure`, guard ที่รันไม่ได้ยังปล่อยผ่าน) · แถว 1.2 ใน ROADMAP บอกว่า R-35 ไม่ได้ใส่ **(การแก้นี้ทำให้เอกสารผิดไปด้วย: แก้กลับและใส่ `onFailure` แล้ว 2026-11-05)** | — |
| cost-truth-5 | `DEVOPS.md` บอก trigger ของ CI ตามจริง · branch งานไม่ถูกสแกน → GAPS (การทดสอบ 6) **[รอ owner]** | — |
| cost-truth-7 | ตัวเลขเทสต์และจำนวน setting (49 ตัว 11 กลุ่ม) ใน FEATURES/HANDOFF/PROGRESS ตามที่วัดในรอบนี้ | — |

**ชุดเทสต์หลังแก้ (รันครั้งเดียวทุกชุด):** checks 6/6 (guard **199**, unit **392**), settings-api 32/32, staging 23/23, local-api 50/51 (ข้อ lookup owner ต้องใช้ token จริง เหมือนเดิม), oauth 11/11, funnel 18/18, http 64/64, workspaces 20/20, usage 14/14, launcher 5/5, release 31/31, shutdown 10/10, env-check ไม่มีชื่อนอก allowlist · switch ได้ 44/46 ในรอบนั้น: 2 ข้อที่ล้มคือข้อที่ยังคาดว่าช่วงเงียบหายทันที ซึ่ง CR-1 ตั้งใจเปลี่ยน จึงเขียนข้อนั้นใหม่ (ตรวจว่า quiet ค้างไม่เกิน 60 วินาทีและ DM ออนไลน์หลังสลับไม่ถูกส่ง) + เพิ่มข้อ CR-2 แล้วรันชุดนั้นซ้ำ: **switch 47/47**

**ตัวตรวจ security 1 ตัวบน diff ของ guard และการตรวจ login ใน ps1 (ขั้น 5, 2026-11-05):** พบ 6 ข้อ แก้ครบใน commit "1.6: fixes from the security verifier" (guard **215/215**, env-check สะอาด):

| ข้อ | ระดับ | สิ่งที่พบ | แก้อย่างไร |
|---|---|---|---|
| H1 | high | Claude Code รัน subagent เบื้องหลังเป็นค่าเริ่มต้น และใน terminal รันเบื้องหลังเสมอ การกัน `run_in_background` จึงไม่มีผล (ดูจาก type และข้อความใน CLI 2.1.310 ที่ติดตั้งบนเครื่อง ไม่ได้รัน session จริง) | `discord-bot.ps1` เปิดทุกโปรเซสด้วย `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` (เอกสารบอกว่าปิดงานเบื้องหลังทั้งหมดรวม parameter ของ subagent) · env-check ตรวจว่ามี · guard ยอม Task/Agent เฉพาะเมื่อ env ของ hook มีค่านี้ · **ต้องดูบนบอตจริงว่า subagent รันแบบรอจนจบ** (check list) |
| M1 | medium | `effort` ของ subagent ไม่ถูกตรวจ (`max` ผ่าน) | Task/Agent รับเฉพาะ key `description`, `prompt`, `subagent_type`, `model`, `run_in_background` ตาม AgentInput ของ Claude Code · `effort`, `mode` (รับ `bypassPermissions` ได้), `name`, `team_name`, `isolation` และ key อื่นถูกปฏิเสธ |
| M2 | medium | การแก้ ops-3 ทำให้ Start-Bot จับ output ของ Start-BotLocked จน `claude auth login` เสีย console (ยังปิดแบบปลอดภัย) | กลับไปไม่จับ output แล้วส่ง process ของ `run` ผ่านตัวแปรของสคริปต์ ยังรอนอก lock |
| L1 | low | `subagent_type` เลือก definition ของ plugin หรือของผู้ใช้ที่ตั้ง model/effort/background เองได้ | รับเฉพาะ agent ในตัว `general-purpose`, `Explore`, `Plan` · model ต้องตรงกับรายการใน policy ทุกตัวอักษร |
| L2 | low | `fritz.box`, `*.mshome.net`, `*.test` ยังผ่าน WebFetch | เพิ่มเป็นชื่อในวง (`.box` สาธารณะยังผ่าน) |
| L3 | low | คำขอ launch ของแอปถูกใช้ไปก่อนตรวจ subscription คำขอ resume จึงหายเมื่อถูกปฏิเสธ | อ่านโฟลเดอร์ก่อนโดยไม่ใช้คำขอ แล้วใช้คำขอหลังผ่านการตรวจ |

**รันทุกชุดอีกครั้งหลังแก้ตามตัวตรวจ (2026-11-05):** checks 6/6 (guard 215/215, unit 397/397 = 392 + เทสต์ worker kit 5 ข้อของ ROADMAP 2.1), settings-api 32/32, staging 23/23, local-api 50/51 (ข้อ lookup owner เหมือนเดิม), oauth 11/11, funnel 18/18, http 64/64, workspaces 20/20, switch 47/47, usage 14/14, launcher 5/5, release 31/31, shutdown 10/10, env-check 36 ชื่อ ไม่มีชื่อนอก allowlist

ข้อที่ตรวจแล้วไม่พบปัญหา: รายการ model ทนทุกรูปแบบค่า, policy ที่เสียปิดทุกอย่าง, ไม่มีทางเปิดบอตโดยไม่ผ่านการตรวจ `claude.ai` ของสถานะล่าสุด (ทั้งคำตอบว่าง ไม่ใช่ JSON exception และทาง login) และการตรวจกับบอตใช้ env และโฟลเดอร์เดียวกัน

**สิ่งที่ยังไม่ได้ยืนยัน:** การแก้ใน `discord-bot.ps1` ที่เกี่ยวกับการเปิดบอตจริง (ops-1, ops-3, ops-4, cost-truth-4) ทดสอบได้แค่ parse และชุด staging เพราะเครื่อง dev เปิดบอตไม่ได้ · ข้อที่ต้องดูบน production อยู่ใน ROADMAP "Production check list" (1.6)
