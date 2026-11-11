# ทดสอบและ deploy

ย้ายมาจาก [HANDOFF.md](HANDOFF.md) หมวด 7. เมื่อ 2026-11-11 โดยไม่แก้เนื้อหา · คำสั่งทดสอบทุกชุดพร้อมตัวเลขล่าสุด ชุดไหนปลอดภัย ชุดไหนแตะของจริง และขั้นตอน deploy

**ตัวเลขล่าสุด (2026-11-11 บนเครื่องผู้สร้าง หลังงานของ ADR-010, 011 และ 012):** `checks.ps1` 13/13 (ตัวตรวจชนิดข้อมูล, ESLint 0 ปัญหา, guard **490/490**, build หน้าเว็บ, ตัวตรวจหน้าจอ **48/48**, เทสต์การกดใช้งาน **21/21**, settings unit **1,719** ใน 55 ไฟล์ ทดสอบ 96.7% ของบรรทัด (4,884 จาก 5,051) ใน 74 ไฟล์, เทสต์เครื่องมือ 76 ใน 4 ไฟล์, zip ที่ถูกดัดแปลง 15/15) · `bun run mutate` **144/144** ใน 22 รายการ · บน GitHub ชุดเดียวกันเป็น 15 ข้อ (รวมการติดตั้งสองขั้น) ผ่านที่ `267586d` · `tests\release-test.ps1` 31 จาก 34 (ข้อที่ตกคือกรณีที่รู้อยู่แล้ว) · ชุดบน staging ไม่ได้รันใหม่ในวันนี้: ตัวเลขของชุดนั้นคือบรรทัดถัดไป

**ตัวเลข ณ v0.6.1 (บนเครื่องผู้สร้าง, 2026-11-10):** `checks.ps1` 9/9 (guard **490/490**, settings unit **1,574** ใน 44 ไฟล์, hooks 68, zip ที่ถูกดัดแปลง 15/15) · บน staging ที่ตั้งใหม่: settings-api 35/35, staging 23/23, local-api 53/54 (ข้อ lookup owner ต้องใช้ token จริง), oauth 11/11, funnel 18/18, http 64/64, shutdown 12/12, attack 82/82 · no-people-check 5/5 (วัดที่ `2941e61`) · scan สะอาด · ชุดตรวจของ GitHub บน `main` ผ่าน (บนเครื่องของ GitHub คำสั่ง `discord-bot.ps1` แต่ละครั้งใช้ 24-34 วินาที ยังไม่ได้วัดสาเหตุ) · ตัวเลขของรุ่นก่อนอยู่ใน [VERSIONS](VERSIONS.md) และ [archive](archive/HANDOFF-2026-11-05-to-11-10.md)

```powershell
scripts\ci\checks.ps1                   # 9/9 (guard, web pages build, hooks, settings unit, zip ย้ายเครื่องที่ถูกดัดแปลง, build ทุก entry, parse .ps1, launcher ใช้ path เต็ม, parse .json) = ชุดเดียวกับ CI และ pre-push, exit 1 เมื่อล้ม
bun tests/guard-test.ts                 # 490 (รวม 133 แบบจากการลองเจาะ 2026-11-10 ใน tests/guard-attack-vectors.ts · 1.2: R-8 allowlist ของเครื่องมือ + กรณี --policy · 1.6: key/model/agent/background ของ subagent, ชื่อ LAN · ADR-004: โฟลเดอร์ Claude Code ของบอต)
bun test ./tests/tools/                 # hook ของ Claude Code: settings ของเครื่องมือ dev, guard-check และ hook-failure (claude ตัวจริงกับ API จำลอง ไม่กินโควตา ~35 วินาที ข้ามถ้าไม่มี claude) · รันซ้ำทุกครั้งที่อัปเกรด Claude Code
.\discord-bot.ps1 guard-check           # JSON: guard พร้อมให้เปิดบอตหรือไม่ (ขั้นต่ำ claude, onFailure ใน settings, guard ตอบถูก) · อ่านอย่างเดียว · การเปิดบอตทุกครั้งตรวจข้อนี้
bun run look                            # 48/48 ตัวตรวจหน้าจอ (ADR-009, 2026-11-11): Playwright เปิด 12 หน้า pop-up 2 ตัว และหน้าเข้าสู่ระบบของแอปจำลองที่จอ 375, 900 และ 1280 px หลัง build หน้าเว็บ · ราว 20 วินาที · ภาพอยู่ที่ tests/look/shots · อยู่ใน checks.ps1 (SKIP ถ้าเครื่องยังไม่ได้ติดตั้งเบราว์เซอร์ของ Playwright)
bun run mutate                          # 188 จุดใน 25 รายการ (เพิ่มรายการ progress และ slash-status รวม 20 จุด รันแล้วผ่านครบ) · ก่อนหน้านั้น 168 จุดใน 23 รายการ: 144/144 ใน 22 รายการเมื่อจบวัน 2026-11-11 แล้วงาน role ช่วงค่ำเพิ่ม 24 จุดและรายการ owners · รอบล่าสุดรันเฉพาะ 6 รายการที่แก้ (people, routes-access, owners, pages-people, pages-pairing, pages-roles รวม 56 จุด) ผ่านครบ ไม่ได้รันอีก 17 รายการซ้ำ (52/52 ใน 4 รายการตอนเริ่ม ADR-010) แกล้งทำโค้ดให้ผิดทีละจุดตามรายการใน tests/mutations (auth, discord, oauth, server) เทสต์ต้องล้มทุกจุด · รันด้วยมือหลังแก้เทสต์ของส่วนนั้น
bun scripts/ci/coverage.ts <lcov.info>  # ด่านความครอบคลุม (ADR-010): อยู่ในขั้น unit test ของ checks.ps1 · เกณฑ์และข้อยกเว้นอยู่ใน tests/coverage.json
bun run flow                            # 24/24 (21 ก่อนงาน role ของ 2026-11-11 ช่วงค่ำ) เทสต์การกดใช้งานหน้าเว็บ (ADR-010 ช่วง 3): Playwright ใช้หน้าของแอปจำลอง (พอร์ต 7986) แบบที่คนใช้ แล้วอ่านผลกลับจากแอป · ล็อกอินด้วย key ครั้งเดียวทั้งรอบ เพราะแอปรับการลอง key 20 ครั้งต่อ 10 นาที · ราว 25 วินาที อยู่ใน checks.ps1
bun run lint                            # 0 ปัญหา เป็นด่านใน checks.ps1 ตั้งแต่ 2026-11-11 · กฎที่ผ่อนทุกข้อมีเหตุผลเขียนไว้ใน eslint.config.mjs · guard.ts ยกเว้น 3 กฎผ่านไฟล์ตั้งค่า ไม่ได้แก้ตัวไฟล์
tests\release-test.ps1                  # 34 ข้อ โหมดทดสอบ: deploy สำเนาจาก working tree นี้บนพอร์ต 7989 แล้วลอง rollback และ supervisor · ต้องมี tests\staging.ps1 setup ก่อน · รันเมื่อเพิ่มโฟลเดอร์หรือไฟล์ที่แอปต้องใช้ตอนเริ่ม (checks.ps1 ไม่ได้ทดสอบจากสำเนา) · **ผลที่รู้อยู่แล้วบนเครื่องนี้คือ 31 จาก 34:** 3 ข้อของ "hung deploy" ตกมาตั้งแต่ `b09b6cc` (GAPS หมวดรวมงานลง develop) รันสองรอบเมื่อ 2026-11-11 ได้ผลเดิม ทั้งตอนเครื่องยุ่งและตอนว่าง
bun test ./tests/settings/              # 1,798 ใน 57 ไฟล์ หลังสร้าง `/progress-record` และ `/status` (1,753 ใน 55 ไฟล์ก่อนหน้านั้น) · หลังงาน role ของ 2026-11-11 ช่วงค่ำ (1,719 ก่อนหน้านั้นในวันเดียวกัน · 1,574 ใน 44 ไฟล์ ณ v0.6.1) · หลัง ADR-010 (2026-11-11) ดูตัวเลขในเอกสารนั้น: เพิ่ม auth, discord, oauth, account, script, tunnel, web-address, server-routes (web-contract ตรวจกฎการจำไฟล์และขนาดหน้าเว็บ, log-digest, persona-preview, schema-lint, defaults, migration, service, notices, log retention, settings-fields, workspace, childenv, botctl, usage, rooms, slash, gateway, system-dm, config-dir, ...) บนโฟลเดอร์ชั่วคราว ไม่แตะไฟล์จริง
bun tests/progress-dry-run.ts           # 40 จาก 41 เมื่อ 2026-11-11 (haiku): Claude Code ตัวจริงทำตามขั้นตอนของ `/progress-record` สองรอบเต็มบน repo ทดสอบใต้ bot/data ไม่มี Discord ไม่มี guard ในรอบ · ตรวจไฟล์ที่ได้กับ schema, สรุป 10 หัวข้อ, ฉบับลึก 13 ส่วน และคำสั่งที่โมเดลพิมพ์ทุกตัว · ใช้โควตาของบัญชี Claude 4 ถึง 5 ข้อความ รวมราว 8 นาที · ไม่อยู่ใน CI: รันเมื่อแก้ `bot/CLAUDE.md` หรือ `bot/.claude/progress-record.md` · ใส่ชื่อโมเดลต่อท้ายได้ เช่น `sonnet`
bun scripts/ci/scan.ts                  # OSV (--no-resolve) + gitleaks: สะอาด
scripts\check-toolchain.ps1             # FAIL ที่ git จนกว่า owner อัปเดต
tests\staging.ps1 setup                 # คัดลอกข้อมูลไป tests/staging (ไม่มี token/key/sessions)
tests\staging.ps1 start                 # staging บน 7979 (+ public 7980), SETTINGS_SAFE=1
tests\settings-api-test.ps1             # 35/35 (รันก่อนชุดอื่น: ตรวจ migration ของสำเนาจริง รวม layout v6)
tests\staging-test.ps1                  # 23/23
tests\oauth-test.ps1                    # 11/11
tests\funnel-test.ps1                   # 18/18
tests\local-api-test.ps1                # 53/54 บน staging (ข้อ lookup owner ต้องใช้ token บอตจริง = ปกติ)
tests\http-test.ps1                     # 64/64 (header, %0A, 401/403/404, body limit, body เสีย/ขาดช่อง, ผู้อนุมัติ, prototype key)
tests\shutdown-test.ps1                 # 12/12 รันท้ายสุด (ปิด/เปิด staging เอง, ห้องปิดเมื่อแอปปิด, เปิดกลับเฉพาะที่ยังมีเวลา, ตรวจ app.stop/previous-run ใน devlog)
tests\attack-test.ps1                   # 82/82 ลองเจาะประตูของแอปบน staging: ทุก route โดยไม่ล็อกอิน, cookie ปลอม, คำขอข้ามเว็บ, ปลอม host, ปีน path, เดา key · รันหลัง shutdown-test เป็นชุดสุดท้ายบน staging เพราะการเดา key ล็อกการเข้าด้วย key จากคอมนี้ 10 นาที (เฉพาะ staging)
tests\bundle-attack-test.ps1            # 15/15 zip ย้ายเครื่องที่ถูกดัดแปลง ส่งให้ machine.ps1 import บนเครื่องจำลองในโฟลเดอร์ชั่วคราว · ไม่ต้องมี staging · อยู่ใน checks.ps1 แล้ว
tests\launcher-test.ps1                 # 5/5 Start-Clean ที่เก็บ output ต้องคืนทันที (ไม่แตะแอป/บอต) · รันทุกครั้งที่แก้ Start-Clean
tests\workspaces-test.ps1               # 20/20 (1.3) API ของ workspace บน staging: สร้าง, แก้ CLAUDE.md, preflight, เปลี่ยนชื่อ, เอาออก · staging เก็บ workspace ใน tests\staging\workspaces
tests\switch-test.ps1                   # 47/47 (1.4, 1.6) launch-args ของ discord-bot.ps1 บนโฟลเดอร์ชั่วคราว (โฟลเดอร์ที่ใช้, คำขอ resume ที่รับ/ไม่รับ) + การสลับผ่านแอปบน staging ด้วยบอตจำลอง (.local\botctl-dry.json): ลำดับขั้น, quiet, resume, rollback, กันสลับตอนบอตทำงาน, งานค้าง, ย้ายออกจาก repo · หลัง workspaces-test
tests\memory-test.ps1                   # 11/11 (2.2) /api/memory บน staging: clone จาก bare repo ใน tests\staging\test-remotes, credential helper, hash ใน guard policy, ทำซ้ำได้, config ที่เปลี่ยนไม่ ready, โฟลเดอร์ที่ไม่ใช่ clone ไม่ถูกทับ · หลัง usage-test
tests\director-test.ps1                 # 11/11 (2.3) /api/claude-account (ฟิลด์ที่อนุญาตเท่านั้น, เก็บ 30 วินาที), director.workers ผ่าน PATCH /api/settings, หน้าที่ยังอยู่ถูกเสิร์ฟ, route และหน้าที่เอาออกตอบ 404 · หลัง memory-test
tests\usage-test.ps1                    # 14/14 (1.5) GET /api/usage บน staging ด้วยไฟล์ session และ audit ที่สร้างขึ้นเอง (ไม่ใช้ข้อมูลจริง): นับคำตอบครั้งเดียวต่อ message id, subagent แยก, วัน, ค่าประมาณ, เครื่องมือ/ที่ถูกกัน, ช่วงวัน, ไฟล์ที่อ่านไม่ออก, ไม่มีข้อความแชตในผล · หลัง switch-test
tests\release-test.ps1                  # 31/31 ณ 1.1 บนเครื่อง ANKIDUN (ตอนนี้มี 34 ข้อ บนเครื่องผู้สร้างได้ 31 จาก 34: ดูบรรทัดของชุดนี้ด้านบน) deploy/rollback/settings-stop/supervisor บน checkout ชั่วคราว พอร์ต 7989 · ต้องมี staging ขึ้นอยู่ ~3 นาที
.\discord-bot.ps1 env-check             # ชื่อ env ที่บอต/แอปได้รับ (ไม่มีค่า) · หลัง OPS-1: ต้อง exit 0 (ชื่อนอก allowlist = exit 1) · บนเครื่องที่มี token ให้ตั้ง SETTINGS_SAFE, SETTINGS_ROOT, DISCORD_STATE_DIR ก่อน (§9)
tests\staging.ps1 stop                  # ต้องหยุดก่อน deploy
tests\restart-check.ps1                 # deploy: รีสตาร์ตแอปจริง, ต้องได้ True ทุกบรรทัด, ไม่มี DM
```

- **`http-test`, `settings-api-test`, `shutdown-test` exit 0 เสมอ** (delta OPS-10/R-58) → อ่านบรรทัดผลรวม ไม่ใช่ exit code
- **deploy production ครั้งเดียวตอนจบงาน** จากสถานะที่เทสต์แล้ว · ระหว่างทำงานใช้ staging เท่านั้น
- `discord-bot.ps1 settings-stop` หยุดเฉพาะแอปของโฟลเดอร์นั้นแล้ว (R-19 แก้ใน 1.1) ไม่ทำให้ staging ดับอีก · แต่ยังห้ามหยุดหรือรีสตาร์ต production ระหว่างทำงาน (กฎข้อ 5)
- **`tests\release-test.ps1`** (1.1, 31/31 ณ ตอนนั้น · ตอนนี้ 34 ข้อ และบนเครื่องผู้สร้างได้ 31 จาก 34 เพราะกรณีรุ่นใหม่ค้างก่อนเปิดพอร์ต: [gaps/merge-2026-11-05.md](gaps/merge-2026-11-05.md) · ~3 นาที เมื่อผ่านครบ): release copy, rollback เมื่อ build ล้มหรือค้าง, `settings-stop` แบบระบุตัว, supervisor · รันบน checkout ชั่วคราวใน `%TEMP%` (safe mode, พอร์ต 7989/7990, โฟลเดอร์ release ชั่วคราว) ต้องมี staging ขึ้นอยู่ (ตรวจว่า staging ไม่ดับ) · ไม่แตะ production หรือ `%USERPROFILE%\DiscordBotReleases`
- **build check:** `bun build settings-app/server.ts --target bun --outdir <scratchpad>` และ `node node_modules/@angular/cli/bin/ng.js build` ใน `settings-app/web` (อยู่ใน `checks.ps1` แล้ว)
- **parse check ps1:** `[void][scriptblock]::Create((Get-Content discord-bot.ps1 -Raw))`
- **ห้ามรัน `local-api-test.ps1 -Production`** ตอนที่ owner ใช้แอปอยู่ เพราะการเขียนค่าเดิมซ้ำอาจทับการแก้ที่เกิดพร้อมกัน
- **`public-test.ps1`** ไม่ส่ง DM (ใช้ชื่อที่ไม่ใช่ owner) แต่ยังเขียนไว้สำหรับ URL ของ tunnel ต้องปรับก่อนใช้กับ Funnel
