# ทดสอบ: มีชุดอะไร ใช้ตอนไหน

ตัวเลขล่าสุด (2026-11-16, ADR-022 ขั้น S3+G1 ใน worktree ยังไม่ commit): `scripts\ci\checks.ps1` ผ่าน 16/16 ใน 191 วินาที · `tests/settings` 2,584 ข้อใน 88 ไฟล์ · `tests/tools` 144 ข้อ · `tests/arch` 75 ข้อ · guard 520/520 · ตัวตรวจหน้าจอ 60/60 · เทสต์การกดใช้งาน 38/38 · รายการปลูกบั๊ก 96 รายการ 1,170 จุด (`bun run mutate --changed 63a8fcc`: 53 รายการ 387 จุด จับได้ครบใน 50 นาที) · ตัวเลขของรุ่นก่อนอยู่ใน [VERSIONS](VERSIONS.md) และประวัติ git ของไฟล์นี้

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
| `scripts\ci\checks.ps1 -Gate knip` | ไฟล์ที่ไม่มีใคร import และ export ที่ไม่มีใครใช้ เทียบกับรายชื่อใน `tests/arch/baseline.knip.json` (`bun tests/arch/knip-lib.ts`) | ราว 3 วินาที · `bun run knip` แสดงทุกอย่างที่ knip เจอ รวมที่ด่านไม่นับ |
| `bun scripts/ci/coverage.ts <lcov.info>` | ด่านความครอบคลุมของเทสต์ | อยู่ในด่าน settings ของ `checks.ps1` · เกณฑ์อยู่ใน `tests/coverage.json` · ไฟล์ที่มีอะไรให้รัน (ฟังก์ชัน arrow function method หรือ class ตามตัวอ่านของ TypeScript: `scripts/ci/lcov.ts` `hasCode`) ต้องมีเทสต์โหลด หรือมีชื่อใน `tests/coverage.json` พร้อมเหตุผล · ก่อน 2026-11-16 ไฟล์ที่มีแต่ `() => x` หลุดด่านนี้ |
| `GOLDEN_WRITE=1 bun test tests/settings/bot-files-golden.test.ts` | เขียน golden ของไฟล์ที่บอตอ่านใหม่ (`tests/settings/golden/bot-files.json`) | ADR-022 S3 · ไม่ยอมเขียนถ้ามีช่องที่เปลี่ยนโดยไม่มีป้ายการตัดสินในเทสต์ หรือเปลี่ยนเกินที่ป้ายยอม · แถวใหม่ทั้งแถว (เคสที่เพิ่มในเทสต์) เขียนได้ · ช่องของเครื่องจริงห้ามเปลี่ยน · ราว 15 วินาที |
| `tests\bundle-attack-test.ps1` | zip ย้ายเครื่องที่ถูกดัดแปลง ส่งให้ `machine.ps1` import บนเครื่องจำลอง | 15/15 · เป็นด่าน zip ของ `checks.ps1` |
| `tests\launcher-test.ps1` | `Start-Clean` ที่เก็บ output ต้องคืนทันที | 5/5 · ไม่แตะแอปหรือบอต |
| `.\discord-bot.ps1 env-check` | ชื่อ env ที่บอตและแอปได้รับ (ไม่มีค่า) | ชื่อนอก allowlist ทำให้ exit 1 |
| `scripts\check-toolchain.ps1` | รุ่นของเครื่องมือบนเครื่อง | |
| `tests\public-test.ps1 -Base <url>` | ทางเข้าจากนอกบ้าน | ไม่ส่ง DM · เขียนไว้สำหรับ URL ของ tunnel ต้องปรับก่อนใช้กับ Funnel |

## ด่านโครงสร้าง (ADR-022 ขั้น S0 และ S1)

ด่านเหล่านี้ทำให้กติกาของโครงสร้างใน [ADR-022](ADR-022-root-cause-restructure.md) เป็นด่านที่ตกเองเมื่อผิด ตัวเลขของวันนี้จดไว้เป็น baseline **ด่านตกเมื่อตัวเลขต่างจาก baseline ไม่ว่าทางไหน** ตัวเลขขึ้นแปลว่ามีของผิดใหม่ ให้แก้โค้ด ห้ามเพิ่มตัวเลขใน baseline ตัวเลขลงแปลว่าแก้ได้แล้ว ให้ลดตัวเลขใน commit เดียวกับที่แก้ งานของ ADR-022 จบเมื่อทุกตัวเลขเป็น 0 · ขั้น S1 เพิ่มตัวนับให้ทุกช่องโหว่ที่ผู้ตรวจเจอ (ที่มีป้าย S1 ในตาราง) ของที่รอขั้นของมันจึงเพิ่มไม่ได้ระหว่างรอ

| ด่าน | ถืออะไร | baseline อยู่ที่ |
|---|---|---|
| arch: `tests/arch/graph.test.ts` | ไฟล์ไหนโหลดไฟล์ไหนตอนรัน: ไฟล์ที่เอา `readConfig` `writeConfig` หรือ `CONFIG_FILE` ไปใช้ (S1: นับตามชื่อ ไม่ว่าชื่อนั้นย้ายไปอยู่ไฟล์ไหน หรือถูกส่งต่อในชื่ออื่น เช่น `export { readConfig as rc }` การย้ายชื่อจึงไม่ทำให้ตัวเลขลด) · ไฟล์ที่เอา `ACCESS_FILE` (ที่อยู่ของ `access.json`) ไปใช้ (S1, `accessFileReaders`: ชื่อนี้ย้ายจาก `store.ts` ไป `lib/infra/paths.ts` จึงต้องมีตัวนับของตัวเอง) · ไฟล์ที่โหลด `store.ts` หรือเอาชื่อของ `store.ts` ผ่านไฟล์อื่นที่ส่งต่อ (S1) · หน้าเว็บโหลดนอกสัญญา · หน้าเว็บเอา type มาจากนอกสัญญา (S1: `import type` และชื่อที่มี `type` นำหน้า) · ไฟล์ใน `lib/contract` โหลดไฟล์นอกสัญญาตอนรัน (S1) · `importTimeIO` (S1, กติกา R6): โค้ดที่รันทันทีตอนไฟล์ถูก import (ไม่อยู่ในฟังก์ชันหรือ class) แล้วอ่านหรือเขียนไฟล์ เริ่มโปรแกรม (`Bun.spawn` และ `node:child_process`) หรืออ่าน environment รวมถึงการเรียกฟังก์ชันที่ทำอย่างนั้นเมื่อถูกเรียก ทั้งในไฟล์เดียวกันและที่ import มาจากไฟล์อื่น ต่อกันกี่ชั้นก็ได้ เช่น `readCache(...)` ของ `infra/json-file.ts` ที่เรียก `readJson` ที่อ่านไฟล์ (ไม่นับฟังก์ชันหรือ method ที่มันสร้างไว้ให้เรียกทีหลัง) นับแยกไฟล์ ไม่รวมหน้าเว็บ และไม่รวมไฟล์ทางเข้า (ไฟล์นอก `lib/` ที่ไม่มีไฟล์ไหนของแอปโหลด เช่น `server.ts`, `cli/*`, `hooks/*` · ไฟล์ใน `lib/` นับเสมอแม้ยังไม่มีใครโหลด) เพราะ R6 ให้ไฟล์พวกนี้สร้างที่อยู่และของที่ต้องใช้ตอนเริ่ม · ดูจากกราฟ ไม่มีรายชื่อเขียนไว้ · **เด็ดขาด เป็น 0:** import วน (S1: จาก 3 กลุ่มเหลือ 0) · guard โหลดไฟล์ของแอป · `lib` โหลด `routes` หรือ `server.ts` · ไฟล์ใน `lib/infra` โหลดอย่างอื่นนอกจากของที่ Node และ Bun มีในตัว (`node:`, `bun`) และไฟล์ใน `lib/infra` ด้วยกัน (S1) · ไฟล์ใน `lib/sources` โหลดไฟล์ของแอปนอก `lib/infra` และโฟลเดอร์ `sources/<เจ้าของ>` ของตัวเอง (S1, แพ็กเกจและของในตัวไม่นับ) | `tests/arch/baseline.graph.json` (รายชื่อ ส่วน `importTimeIO` เป็นจำนวนแยกไฟล์) |
| arch: `tests/arch/literals.test.ts` | ค่าของเจ้าของข้างนอกที่เขียนนอกไฟล์เจ้าของ นับแยกไฟล์: ชื่อโมเดล · ชื่อย่อของโมเดลที่เป็นค่าเริ่มต้น เช่น `.default('sonnet')` (S1, `model-defaults`) · ชุดระดับความคิด · ชนิดช่องของ Discord · ชื่อ plugin Discord · ชื่อคำสั่งที่มี `/` · ชื่อคำสั่งที่ไม่มี `/` (S1, `command-ids-bare`: ชื่อที่มีขีด เช่น `'progress-record'` นับทุกที่ ชื่อธรรมดา เช่น `'help'` นับเมื่ออยู่ในรายการหรือ union ที่ทุกค่าเป็นชื่อคำสั่ง (สองค่าขึ้นไป) เป็น key ของ object ที่ทุก key เป็นชื่อคำสั่ง เทียบกับตัวแปรที่ชื่อมีคำว่า name, command หรือ cmd หรือเป็นค่าของ `name:` หรือ `id:` · ชุดที่มีค่าอื่นปน เช่น `'off' | 'starting' | 'on' | 'error'` ของ tunnel เป็นสถานะ ไม่นับ โดยไม่ต้องมีรายการยกเว้น) | `tests/arch/baseline.literals.json` |
| arch: `tests/arch/strict.test.ts` | error ของ TypeScript แบบ strict แยกไฟล์ ไฟล์ใหม่ต้องไม่มีเลย | `tests/arch/baseline.strict.json` |
| knip | ไฟล์ที่ไม่มีใครโหลด และ export ที่ไม่มีใครใช้ ทั้งแอป เครื่องมือ และหน้าเว็บ (ของที่การย้ายไฟล์ทิ้งไว้) **เก็บเป็นรายชื่อ** แยกชนิด (`ไฟล์:ชื่อ`) ตั้งแต่ S1 แก้ 1 ที่แล้วมีของใหม่ 1 ที่จึงตก ไม่ผ่านเหมือนตอนเก็บแค่จำนวน · ด่าน knip ของ `scripts/ci/checks.ps1` รัน `bun tests/arch/knip-lib.ts` ซึ่งรัน knip แล้วเทียบกับไฟล์นี้ | `tests/arch/baseline.knip.json` |
| lint | `settings-app/hooks/guard.ts` import ได้แค่ `node:` และ `import type` จาก `./guard-rules` (กติกา R8) | ไม่มี baseline: วันนี้เป็น 0 จึงเด็ดขาด กฎอยู่ใน `eslint.config.mjs` |

**ลด baseline (ทำใน commit เดียวกับที่แก้):**
- graph: `bun tests/arch/graph-lib.ts` บอกตัวเลขของวันนี้เทียบ baseline พร้อมไฟล์และบรรทัด แล้ว `bun tests/arch/graph-lib.ts --write` เขียนตัวเลขใหม่ลงไฟล์ ถ้ามีตัวเลขไหนขึ้น มีของใหม่ หรือมีกติกาที่ยังไม่มีบรรทัดใน baseline มันไม่ยอมเขียน
- literals: `bun tests/arch/literals-lib.ts` บอกไฟล์ บรรทัด และตัวเลข แล้ว `bun tests/arch/literals-lib.ts --write` เขียนตัวเลขที่ลดลง (ไม่ยอมเขียนถ้ามีไฟล์ไหนขึ้นหรือมีไฟล์ใหม่)
- strict: ข้อความตอนด่านตกบอกไฟล์และตัวเลขที่ต้องเขียน แก้ตัวเลขในไฟล์ baseline เอง ไฟล์ที่เหลือ 0 ให้ลบบรรทัดของมัน
- knip: `bun tests/arch/knip-lib.ts` บอกชื่อที่เพิ่มมา (new) และชื่อที่หายไป (gone) แล้ว `bun tests/arch/knip-lib.ts --write` เอาชื่อที่หายไปออกจาก baseline (ไม่ยอมเขียนถ้ามีชื่อใหม่)
- ไฟล์ที่ย้ายหรือเปลี่ยนชื่อ: ของในไฟล์ย้ายตามไปด้วย ให้แก้ชื่อไฟล์ใน baseline เป็นชื่อใหม่ด้วยตัวเลขหรือรายชื่อเดิม
- กติกาที่เป็น 0 แล้วเป็นเด็ดขาด ห้ามขึ้นอีก

**กติกาใหม่ที่ยังไม่มีบรรทัดใน baseline:** `--add-missing` ของแต่ละไฟล์ (`graph-lib.ts`, `literals-lib.ts`, `knip-lib.ts`) เขียนบรรทัดแรกให้เฉพาะกติกาที่ยังไม่มี และไม่แตะบรรทัดอื่น · กติกาเด็ดขาดได้ 0 เสมอ · กติกาใหม่ของ literals ใช้ไฟล์เจ้าของชุดเดียวกับกติกาที่มันแยกมา · knip ไม่ยอมเขียนรายการแรกที่ยาวกว่าจำนวนเดิมของ S0 (export 60, type 17, ค่าซ้ำ 1, ชนิดอื่น 0) · ห้ามลบบรรทัดเดิมแล้วใช้ `--add-missing` เขียนใหม่เพื่อให้ตัวเลขขึ้น

**ที่ตัวนับรู้แต่ยังนับเกิน:** `importTimeIO`: ฟังก์ชันที่ทำ I/O แค่ในบางทาง (ใน `if`) ก็นับเป็นฟังก์ชันที่ทำ I/O · `command-ids-bare`: union รายการ หรือ key ของ object ที่มีแค่ `on` กับ `off` (เช่น `'on' | 'off'` ของสวิตช์) นับเป็นชื่อคำสั่ง 2 ตัว เพราะตัวนับไม่เก็บรายการยกเว้น วันนี้ไม่มีที่ไหนเขียนแบบนี้ สวิตช์ใช้ boolean แทน

**ที่ตัวนับยังไม่เห็น:** `importTimeIO` ไม่เห็นการเรียกผ่าน `new` (constructor), method ของ object (`x.load()` ที่ `x` ไม่ใช่ `import * as x`), ฟังก์ชันที่ส่งไปเป็นค่า (`list.map(load)`), ฟังก์ชันที่เรียกทันทีตอนประกาศ (`(() => ...)()`) และ `export default` · `command-ids-bare` ไม่นับรายการ union หรือ key ของ object ที่มีค่าอื่นปนอยู่ด้วย เพราะ object ที่มีฟิลด์ชื่อตรงกับคำสั่ง (`status`, `diff`, `next`, `approve`) มีหลายที่ที่ไม่ใช่คำสั่ง: ตาราง git ของ guard, `API` ของสัญญา, schema ของรายงาน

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
- **ไฟล์ที่บอตอ่าน (ADR-022 S3):** `tests/settings/bot-files-golden.test.ts` เทียบ `guard.json`, `.claude/settings.json` ของบอต, ไฟล์ของรอบ, `bot.config.json` และคำสั่งที่ `discord-bot.ps1 launch-args` จะเปิดบอต ทีละไบต์กับ golden ที่ทำจากโค้ดก่อน S3 · ช่องที่เปลี่ยนได้ต้องมีป้ายในเทสต์ (`DECISION_1`, `DECISION_3` ของ owner และ `S3_UNLISTED_LEVEL` ที่ owner รับแล้ว 2026-11-16) และเปลี่ยนได้แค่ที่ป้ายบอก: ช่องของ `DECISION_1` ต้องเท่ากับช่องที่เขียนค่าเริ่มต้นไว้ตรงๆ (ตรวจทุกครั้งที่รัน) · จำนวนช่องต่อแถวต้องเท่ากับ golden · ช่องของเครื่องจริงห้ามเปลี่ยน
- **guard กับแอปต้องรับชื่อเดียวกัน:** `tests/settings/guard-shapes.test.ts` เทียบรูปแบบของชื่อย่อและระดับความคิดของแอป (`lib/contract/guard-shapes.ts`) กับ guard ตัวจริงทีละค่าทั้งสองทาง แล้วรัน guard ตัวจริงกับ `guard.json` ที่ตัวเขียนของแอป (`writeGuardPolicy`) เขียนจากรายการของ Claude Code: guard ต้องรับไฟล์ ให้ผ่านทุกชื่อที่ไฟล์บอกและคำขอที่ไฟล์ของรอบสั่ง และกันที่เหลือด้วยกฎ `agents.model` · แก้รูปแบบใน guard ต้องแก้ไฟล์ของแอปด้วย ไม่อย่างนั้นเทสต์นี้ตก
- เทสต์ที่เริ่มโปรแกรม (git, PowerShell, guard, Claude Code, แอปจำลอง) ใช้ `pool()` และ `heavy()` ของ `tests/pool.ts`, `tempDir()` และ `testPort()` เครื่องจึงไม่ถูกเปิดโปรแกรมพร้อมกันมากเกินไป ([ADR-016](ADR-016-test-speed.md) หัวข้อ "สำหรับคนที่ทำต่อ")
- `bun test ./tests/tools/` มีเทสต์ที่เปิด Claude Code ตัวจริงกับ API จำลอง (ไม่กินโควตา) ควรรันซ้ำเมื่ออัปเกรด Claude Code
- deploy และ push อยู่ใน [RELEASE](RELEASE.md)
