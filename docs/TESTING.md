# ทดสอบ: มีชุดอะไร ใช้ตอนไหน

ตัวเลขล่าสุด (2026-11-16, ADR-022 ขั้น S0): `scripts\ci\checks.ps1` ผ่าน 16/16 ใน 156 วินาที · `tests/settings` 2,499 ข้อใน 85 ไฟล์ · `tests/tools` 142 ข้อ · `tests/arch` 35 ข้อ · guard 497/497 · ตัวตรวจหน้าจอ 57/57 · เทสต์การกดใช้งาน 32/32 · `bun run mutate` 849 จุดใน 53 รายการ (ของ 2026-11-15 ยังไม่ได้รันใหม่) · ตัวเลขของรุ่นก่อนอยู่ใน [VERSIONS](VERSIONS.md) และประวัติ git ของไฟล์นี้

## ระหว่างทำงาน และตอนจบ

ระหว่างแก้ ใช้ `bun run quick` ตรวจเฉพาะส่วนที่การแก้ไปถึง แล้วรันทั้งชุดครั้งเดียวตอนจบงาน (`scripts\ci\checks.ps1`) · hook ตอน push และ CI บน GitHub รันด่านเองอยู่แล้ว · ทำแบบนี้เพราะการรันทั้งชุดซ้ำทุกครั้งที่แก้นิดเดียวเคยกินเวลาครึ่งหนึ่งของงาน ([ADR-016](ADR-016-test-speed.md))

## คำสั่ง

| คำสั่ง | ทำอะไร | หมายเหตุ |
|---|---|---|
| `bun run quick` | ตัวตรวจชนิดข้อมูล ESLint และไฟล์เทสต์ที่ไฟล์ที่แก้ไปถึง | 12 ถึง 40 วินาที · `--list` บอกว่าจะรันอะไรโดยไม่รัน · `<ref>` เทียบกับ commit อื่น · ไฟล์ที่อ่านไฟล์อื่นหรือเริ่มโปรแกรมมีแถวใน `tests/reads.json` |
| `scripts\ci\checks.ps1` | 16 ด่านชุดเดียวกับ CI และ hook ตอน push | ด่านที่ไม่ขึ้นต่อกันรันพร้อมกัน · `-Gate <ชื่อ>` ด่านเดียว · `-Sequential` ทีละด่าน · ด่านที่ถูกข้ามทำให้ทั้งชุดตก เว้นแต่ใส่ `-AllowSkip` (หัวข้อ "ด่านโครงสร้าง" ข้างล่าง) · log ของทุกด่านอยู่ที่ `%TEMP%\ci-checks-logs` |
| `bun run test` | `bun test` ทั้งชุดแบบรันพร้อมกัน 4 worker | ราว 70 วินาทีเมื่อเครื่องว่าง · `bun run test:serial` ทีละไฟล์ ใช้เมื่อสงสัยว่าล้มเพราะรันพร้อมกัน |
| `bun tests/guard-test.ts` | กรณีของ guard ทั้งหมด | ราว 5 วินาที · `--all` พิมพ์ทุกข้อ |
| `bun run look` | Playwright ถ่ายรูปทุกหน้าของแอปจำลองที่จอ 375, 900, 1280 px | ต้อง build หน้าเว็บก่อน · รูปอยู่ที่ `tests/look/shots` ([ADR-009](ADR-009-look-check-and-styles.md)) |
| `bun run flow` | Playwright ใช้หน้าเว็บของแอปจำลองแบบที่คนใช้ แล้วอ่านผลจากแอป | พอร์ต 7987 |
| `bun run mutate` | แกล้งทำโค้ดให้ผิดทีละจุดตามรายการใน `tests/mutations` แล้วดูว่าเทสต์จับได้ไหม | ทำในสำเนาของโปรเจกต์ ไม่แตะไฟล์จริง · `<รายการ>` บางรายการ · `--changed <ref>` เฉพาะที่ต่างจาก ref · `--check` ตรวจรูปของรายการโดยไม่รัน · ผล: จับได้, MISSED, TIMEOUT, baseline ล้ม, โค้ดโหลดไม่ขึ้น ([ADR-010](ADR-010-test-coverage-and-ci.md)) |
| `bun tests/progress-dry-run.ts` | Claude Code ตัวจริงทำรอบ `/progress-record` บน repo ทดสอบ โดยมี Discord จำลอง | **ใช้โควตา 5 ถึง 7 ข้อความ** · ผลล่าสุด 103 จาก 104 ที่ `3b047ba` · `DRY_STAGE_ONLY=1` ตั้งเวทีโดยไม่ใช้โมเดล |
| `tests\release-test.ps1` | deploy สำเนาบนพอร์ต 7989 แล้วลอง rollback และ supervisor | ต้องมี staging ขึ้นอยู่ · บนเครื่องผู้สร้างได้ 31 จาก 34 (สามข้อ "hung deploy" ตกมาตั้งแต่ `b09b6cc`, [GAPS](GAPS.md)) |
| `bun scripts/ci/scan.ts` | OSV และ gitleaks | |
| `.\discord-bot.ps1 guard-check` | guard พร้อมให้เปิดบอตไหม | อ่านอย่างเดียว · การเปิดบอตทุกครั้งตรวจข้อนี้ |
| `tests\no-people-check.ps1 -Real` | กรณีที่ปกติต้องมีคนใน Discord ทดสอบโดยไม่ต้องมีคน | |
| `bun run lint` | ESLint | เป็นด่านใน `checks.ps1` · กฎที่ผ่อนมีเหตุผลเขียนไว้ใน `eslint.config.mjs` |
| `bun run arch` | กติกาโครงสร้างของ ADR-022 เทียบกับ baseline ใน `tests/arch` | ราว 6 วินาที · เป็นด่าน arch ของ `checks.ps1` |
| `scripts\ci\checks.ps1 -Gate knip` | ไฟล์ที่ไม่มีใคร import และ export ที่ไม่มีใครใช้ เทียบกับจำนวนที่จดไว้ | ราว 2 วินาที · `bun run knip` แสดงทุกอย่างที่ knip เจอ รวมที่ด่านไม่นับ |
| `bun scripts/ci/coverage.ts <lcov.info>` | ด่านความครอบคลุมของเทสต์ | อยู่ในด่าน settings ของ `checks.ps1` · เกณฑ์อยู่ใน `tests/coverage.json` |
| `tests\bundle-attack-test.ps1` | zip ย้ายเครื่องที่ถูกดัดแปลง ส่งให้ `machine.ps1` import บนเครื่องจำลอง | 15/15 · เป็นด่าน zip ของ `checks.ps1` |
| `tests\launcher-test.ps1` | `Start-Clean` ที่เก็บ output ต้องคืนทันที | 5/5 · ไม่แตะแอปหรือบอต |
| `.\discord-bot.ps1 env-check` | ชื่อ env ที่บอตและแอปได้รับ (ไม่มีค่า) | ชื่อนอก allowlist ทำให้ exit 1 |
| `scripts\check-toolchain.ps1` | รุ่นของเครื่องมือบนเครื่อง | |
| `tests\public-test.ps1 -Base <url>` | ทางเข้าจากนอกบ้าน | ไม่ส่ง DM · เขียนไว้สำหรับ URL ของ tunnel ต้องปรับก่อนใช้กับ Funnel |

## ด่านโครงสร้าง (ADR-022 ขั้น S0)

ด่านเหล่านี้ทำให้กติกาของโครงสร้างใน [ADR-022](ADR-022-root-cause-restructure.md) เป็นด่านที่ตกเองเมื่อผิด ตัวเลขของวันนี้จดไว้เป็น baseline **ด่านตกเมื่อตัวเลขต่างจาก baseline ไม่ว่าทางไหน** ตัวเลขขึ้นแปลว่ามีของผิดใหม่ ให้แก้ ห้ามเพิ่มตัวเลข ตัวเลขลงแปลว่าแก้ได้แล้ว ให้ลดตัวเลขใน commit เดียวกับที่แก้ งานของ ADR-022 จบเมื่อทุกตัวเลขเป็น 0

| ด่าน | ถืออะไร | baseline ของวันที่ 2026-11-16 อยู่ที่ |
|---|---|---|
| arch: `tests/arch/graph.test.ts` | ไฟล์ไหนโหลดไฟล์ไหนตอนรัน: import วน (3 กลุ่ม) · ไฟล์ที่อ่านค่าตั้งดิบจาก `lib/store` (19) · ไฟล์ที่โหลด `store.ts` (42) · หน้าเว็บโหลดนอกสัญญา (3) · guard โหลดไฟล์ของแอป และ `lib` โหลด `routes` หรือ `server.ts` เป็น 0 และเด็ดขาด | `tests/arch/baseline.graph.json` (ทั้งจำนวนและรายชื่อ) |
| arch: `tests/arch/literals.test.ts` | ค่าของเจ้าของข้างนอก (ชื่อโมเดล ชุดระดับความคิด ชนิดช่องของ Discord ชื่อ plugin Discord ชื่อคำสั่ง) ที่เขียนนอกไฟล์เจ้าของ นับแยกไฟล์ | `tests/arch/baseline.literals.json` |
| arch: `tests/arch/strict.test.ts` | error ของ TypeScript แบบ strict แยกไฟล์ ไฟล์ใหม่ต้องไม่มีเลย | `tests/arch/baseline.strict.json` |
| knip | ไฟล์ที่ไม่มีใครโหลด และ export ที่ไม่มีใครใช้ ทั้งแอป เครื่องมือ และหน้าเว็บ (ของที่การย้ายไฟล์ทิ้งไว้) นับแยกชนิด | `$knipBaseline` ในด่าน knip ของ `scripts/ci/checks.ps1` (เก็บแค่จำนวน ไม่เก็บรายชื่อ) |
| lint | `settings-app/hooks/guard.ts` import ได้แค่ `node:` และ `import type` จาก `./guard-rules` (กติกา R8) | ไม่มี baseline: วันนี้เป็น 0 จึงเด็ดขาด กฎอยู่ใน `eslint.config.mjs` |

**ลด baseline (ทำใน commit เดียวกับที่แก้):**
- graph: `bun tests/arch/graph-lib.ts` บอกตัวเลขของวันนี้เทียบ baseline แล้ว `bun tests/arch/graph-lib.ts --write` เขียนตัวเลขใหม่ลงไฟล์ ถ้ามีตัวเลขไหนขึ้นหรือมีของใหม่ มันไม่ยอมเขียน
- literals และ strict: ข้อความตอนด่านตกบอกไฟล์ บรรทัด และตัวเลขที่ต้องเขียน แก้ตัวเลขในไฟล์ baseline เอง ไฟล์ที่เหลือ 0 ให้ลบบรรทัดของมัน ไฟล์ที่ย้ายหรือเปลี่ยนชื่อ ให้ย้ายบรรทัดไปชื่อใหม่ด้วยตัวเลขเดิม
- knip: ข้อความตอนด่านตกบอกชนิดและตัวเลขใหม่ แก้ตัวเลขใน `$knipBaseline` ของ `scripts/ci/checks.ps1` ถ้าตัวเลขขึ้น ด่านพิมพ์รายการทั้งหมดของชนิดนั้น ให้หาตัวที่เพิ่งเพิ่มจากรายการนั้น
- กติกาที่เป็น 0 แล้วเป็นเด็ดขาด ห้ามขึ้นอีก

**ด่านที่ถูกข้ามตก:** ก่อนหน้านี้ด่านที่เครื่องรันไม่ได้ (ไม่มีเครื่องมือหรือไม่มี browser ของ Playwright) ถูกข้ามแล้วชุดยังเขียว จึงเขียวได้โดยไม่เคยเปิดหน้าเว็บสักหน้า ตอนนี้ด่านที่ถูกข้ามทำให้ `checks.ps1` จบด้วย exit 1 ทั้งใน CI และ hook ตอน push ตารางยังขึ้น SKIP พร้อมเหตุผล ถ้าตั้งใจยอมให้ข้ามบนเครื่องนี้ ใส่ `-AllowSkip` (hook ตอน push รับ switch ไม่ได้: ตั้ง `CI_CHECKS_ALLOW_SKIP=1` ไว้ใน environment ของคำสั่ง push นั้น ถ้าตั้งด้วย `$env:` ใน PowerShell มันอยู่จนปิดหน้าต่างนั้น ทุกการรันในหน้าต่างนั้นจะยอมให้ข้าม)

## ชุดบน staging

staging คือแอปสำเนาที่ไม่มี token ไม่ส่งอะไรถึงคนจริง (`SETTINGS_SAFE=1`, พอร์ต 7979 และ 7980)

```powershell
tests\staging.ps1 setup        # คัดลอกข้อมูลไป tests/staging (ไม่มี token, key, session)
tests\staging.ps1 start
tests\settings-api-test.ps1    # 35/35 รันก่อนชุดอื่น
tests\staging-test.ps1         # 23/23
tests\oauth-test.ps1           # 11/11
tests\funnel-test.ps1          # 18/18
tests\local-api-test.ps1       # 53/54 (ข้อ lookup owner ต้องใช้ token จริง)
tests\http-test.ps1            # 64/64
tests\workspaces-test.ps1      # 20/20
tests\switch-test.ps1          # 47/47
tests\usage-test.ps1           # 14/14
tests\memory-test.ps1          # 11/11
tests\director-test.ps1        # 11/11
tests\shutdown-test.ps1        # 12/12 รันท้าย ๆ
tests\attack-test.ps1          # 82/82 รันสุดท้าย: การเดา key ล็อกการเข้าด้วย key จากคอมนี้ 10 นาที
tests\staging.ps1 stop
```

## ที่ควรรู้

- `http-test`, `settings-api-test` และ `shutdown-test` จบด้วย exit 0 เสมอ ต้องอ่านบรรทัดผลรวม
- `local-api-test.ps1 -Production` เขียนค่าลงแอปจริง ถ้า owner ใช้แอปอยู่พร้อมกัน ค่าที่ owner แก้อาจถูกทับ
- เทสต์ที่เริ่มโปรแกรม (git, PowerShell, guard, Claude Code, แอปจำลอง) ใช้ `pool()` และ `heavy()` ของ `tests/pool.ts`, `tempDir()` และ `testPort()` เครื่องจึงไม่ถูกเปิดโปรแกรมพร้อมกันมากเกินไป ([ADR-016](ADR-016-test-speed.md) หัวข้อ "สำหรับคนที่ทำต่อ")
- `bun test ./tests/tools/` มีเทสต์ที่เปิด Claude Code ตัวจริงกับ API จำลอง (ไม่กินโควตา) ควรรันซ้ำเมื่ออัปเกรด Claude Code
- deploy และ push อยู่ใน [RELEASE](RELEASE.md)
