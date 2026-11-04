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
| CR-6 / cost-truth-6 | low | `toolchain.json:39` | เหตุผลของ claude ขั้นต่ำอ้าง `onFailure: block` ซึ่งไม่มีจริง | - | แก้ในรอบนี้ |
| cost-truth-5 | low | `.github/workflows/ci.yml:8` | DEVOPS.md บอกว่าสแกนทุก push/PR แต่ CI สแกนเฉพาะ main, PR, dispatch และรายสัปดาห์ | UNVERIFIED | แก้ข้อความใน docs |
| cost-truth-7 | low | `docs/FEATURES.md:58` | ตัวเลขเทสต์และจำนวน setting ในเอกสารขัดกันเอง | UNVERIFIED | แก้ตัวเลขตามที่วัดได้ |
| CR-4 | low | `settings-app/lib/usage.ts:108` | รายการคำตอบต่อไฟล์ไม่ถูกตัด จำได้ทั้งหมดตลอดอายุแอป | ตรวจใน session | แก้ในรอบนี้ |
| CR-7 | low | `settings-app/lib/usage.ts:106` | perDay กระจาย tools/blocked ซ้ำ | ตรวจใน session | แก้ในรอบนี้ |
| contracts-6 | low | `settings-app/lib/settings/migrations.ts:24` | กฎ "ไฟล์นี้ layout ไหน" มีสองแบบที่ไม่ตรงกัน | UNVERIFIED | ดูรายละเอียดตอนแก้: ง่ายแก้ ไม่ง่ายเป็น gap |
| cost-truth-4 | low | `discord-bot.ps1` Start-BotLocked | ตรวจ subscription ในโฟลเดอร์ของผู้เรียก ไม่ใช่โฟลเดอร์ของ workspace | UNVERIFIED | แก้พร้อม ops-1 |
| security-6 | low | `settings-app/lib/oauth.ts:40` | เพดาน OAuth ค้าง 200 รายการรวม ทำให้คนนอกกันการ login ผ่าน Funnel ได้ชั่วคราว | UNVERIFIED | gap |
| ops-5 | low | `tests/staging.ps1:17` | Stop-Staging อ้าง pid file ที่ไม่ถูกอัปเดต | UNVERIFIED | gap (เครื่องมือเทสต์) |
| ops-6 | low | `discord-bot.ps1` boot | Startup shortcut และ .cmd รัน ps1 จาก working tree ขณะแอปรันจาก release copy | UNVERIFIED | gap |
| ops-7 | low | `discord-bot.ps1:442` | ถ้า claude ติดตั้งแบบ npm (claude.cmd) สคริปต์จะไม่รู้ว่าบอตรันอยู่ | UNVERIFIED | gap |
| contracts-1 | low | `settings-app/lib/store.ts:444` | hook แจ้ง owner จับเฉพาะ `startup` เมื่อเปิดแบบ resume จะไม่มี DM ออนไลน์ | UNVERIFIED | gap (resume ปิดเป็นค่าเริ่มต้น ตรวจบนบอตจริงก่อนเปิด) |
| contracts-2 | low | `settings-app/lib/settings/service.ts:209` | บันทึกหลายไฟล์ไม่มี rollback ถ้าไฟล์ที่สองเขียนไม่สำเร็จ | UNVERIFIED | gap |
| cost-truth-3 | low | `settings-app/server.ts:554` | เปลี่ยนห้องจาก activatable เป็น mention แล้วหน้าต่างฟังที่เปิดอยู่ยังค้าง | UNVERIFIED | gap |
| CR-5 | low | `settings-app/lib/store.ts:270` | botDir() ตรวจทุก workspace ทุกครั้งที่เรียก | ตรวจใน session | gap |

รายละเอียดเต็มของแต่ละข้อ (failure scenario และเหตุผลของตัวตรวจ) อยู่ในผลของ workflow run `wf_1c520c4a-8b6` · สถานะสุดท้ายหลังแก้อยู่ในหัวข้อ "ผลการแก้" ด้านล่าง (เติมหลัง commit)

## ผลการแก้

(เติมหลังแก้และรันชุดเทสต์ซ้ำ)
