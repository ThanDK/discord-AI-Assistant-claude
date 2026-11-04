# v0.5 delta audit: REPORT

## 1. ขอบเขตและวิธี

- **ขอบเขต:** `fba9d88..9cf59f3` (HEAD `9cf59f3`, 2026-11-04, "docs: drop the extra-usage step (owner's Claude Max account has no such option)"). commit ที่ถูกตรวจ: P2 `1403354`/`dc0ea82`, S1 `05207ac`, audit fixes `d00946a`, group-1 `df91f2d`/`5daba5d`, DevOps `f92a7bf`, S2 `28f3de5`/`bf4a968`, guard `e0fce5e`
- **ไม่รวม:** `settings-app/hooks/guard.ts` และ `tests/guard-test.ts` (ตรวจแยกต่างหาก)
- **วิธี:** ใช้ Graphify (`graphify-out/GRAPH_REPORT.md`, `graph.json`) หาจุดที่ถูกแก้และผู้เรียก จากนั้นให้ reviewer 4 ด้านตรวจ (A server, B settings, C frontend, D ops) ด้วย `git diff fba9d88 HEAD` และ ranged read แล้วให้ verifier แบบ refute-first ตรวจซ้ำ **ทุกข้อระดับ medium ขึ้นไป** probe ทั้งหมดรันบน temp copy หรือใน scratchpad โดยไม่เปิด/ปิดบอตหรือ settings app ไม่ติดต่อ Discord และไม่อ่าน `.local/*`, `logs/*` หรือ `.env` ส่วนข้อ low/info ของ reviewer **ไม่ได้ตรวจซ้ำ**
- **เทสต์ตอนตรวจ** (วัดใน D-ops): `scripts\ci\checks.ps1` ผ่าน 6/6 (guard 126/126, settings unit 263/263) ทั้งบนเครื่องนี้และใน fresh clone เทสต์เขียวหมด แม้ทุกข้อด้านล่างยังอยู่ในโค้ด

## 2. จำนวนหลังตรวจซ้ำ

| ระดับ | ตรวจซ้ำแล้ว ยืนยันจริง | ไม่ได้ตรวจซ้ำ | รวม |
|---|---|---|---|
| critical / high | 0 | 0 | 0 |
| medium | 6 | 0 | 6 |
| low | 5 (ลดจาก medium) | 41 | 46 |
| info | 0 | 13 | 13 |
| **รวม** | **11** | **54** | **65** |

reviewer ให้ระดับ medium ไว้ 11 ข้อ verifier ยืนยันว่าเป็นปัญหาจริงทั้ง 11 ข้อ (ไม่มีข้อที่ถูกปัด) คงไว้ที่ medium 6 ข้อ และลดเป็น low 5 ข้อ (SERVER-1, SERVER-2, SERVER-3, SETTINGS-2, OPS-1) ข้อที่ลดระดับส่วนใหญ่มีมาตั้งแต่ก่อน `fba9d88` หรือเกิดได้เฉพาะเมื่อแก้ไฟล์ด้วยมือ

## 3. ข้อที่ยืนยันแล้ว ระดับ medium

เรียงตามความเร่งด่วน ("ตอนนี้" = ก่อนเปิดบอตหรือ deploy ครั้งถัดไป)

| id | ระดับ | ที่ไหน | ปัญหา | วิธีแก้ | แก้เมื่อไร |
|---|---|---|---|---|---|
| SETTINGS-5 | medium | `server.ts:195-198`, `:1009-1010`; `lib/logs.ts:34-43`; `service.ts:36-64` | ถ้าแก้ `logs.auditRetentionDays` ด้วยมือเป็นค่านอกช่วง (เช่น 730 หรือ `"365"`) ระบบจะซ่อมเป็น 90 แล้ว prune ตอนเปิดแอปกับ prune รายวันจะลบไฟล์ `audit-*.jsonl` ทิ้งถาวร (probe ใน temp ลบไฟล์จริง) โค้ดนี้มาใหม่ใน S1 | ข้าม prune และเขียน log เตือนเมื่อ `readSettings().invalid` มี `logs.auditRetentionDays` หรือเมื่ออ่านแบบ degraded (เพิ่ม flag) | ตอนนี้ |
| FRONTEND-1 | medium | `public/js/forms/store.js:35-43`, `:86-89`; `main.js:155-160`; `save.js:131` | `from` อ่านจาก base ตอนกดบันทึก ไม่ใช่ค่าที่ owner เห็นตอนเริ่มแก้ เมื่อ poll 15 วินาทีหรือคำตอบ PATCH ทำให้ draft ถูก rebase แล้ว `checkFrom` จะผ่าน ผลคือค่าของ owner อีกคนถูกทับเงียบๆ โดยไม่มี 409 ซึ่งขัดกับ `store.js:3-5`, `server.ts:768-770` และ HANDOFF:220 | เก็บ `from` ไว้ใน draft ตั้งแต่ตอนสร้าง ส่ง `d.from` และคงค่าไว้ข้าม `setValues` ใน `resolveConflicts` ให้ตั้ง `d.from = c.current` แล้วเพิ่ม test ว่า edit → `setValues` → `applyChanges(...,{checkFrom:true})` ได้ 409 | ตอนนี้ |
| SETTINGS-3 | medium | `lib/settings/service.ts:150-166`; `public/js/forms/store.js:55`, `render.js:74` | เมื่อค่าที่เก็บไว้ไม่ valid `cur.values` จะเป็น default อยู่แล้ว ทำให้ `{to:null}` และ `{to:default}` ถูกกรองว่า "ไม่เปลี่ยน" และไฟล์ยังผิดอยู่ เช่น model `'gpt-5'` ทำให้ ps1 ไม่ยอมเปิดบอต และซ่อมจากหน้าเว็บไม่ได้ นอกจากนี้การ validate ทำบน doc ที่ซ่อมแล้ว จึงตอบ applied ทั้งที่ไฟล์ยัง invalid | เทียบกับค่าดิบ `getAt(fresh[store], at)` และถือว่า path ใน `cur.invalid` เปลี่ยน validate doc ที่จะเขียนจริง แล้วตอบ 400 พร้อมรายชื่อ field ที่ยังผิด แสดงปุ่ม reset เมื่อ `invalidOf(path)` มีค่า | ตอนนี้ |
| SETTINGS-4 | medium | `service.ts:51-59`; `schema/security.ts` superRefine; `tests/settings/service.test.ts:48-53` | เมื่อกฎ cross-field (`idleTtlHours <= sessionTtlDays*24`) ชี้ไปที่ leaf ที่ยังเป็น default `parseRepaired` จะทิ้งทุก leaf ใน `security` รวมถึง `rateLimits.*` ค่าที่ owner รัดไว้จึงกลับเป็นค่าสูงสุดเงียบๆ ส่วน test ล็อกพฤติกรรมนี้ไว้ | บังคับตอนใช้ด้วย `min(idleTtlHours, sessionTtlDays*24)` ใน `lib/auth.ts` แล้วเลิกใช้ superRefine ให้ repair ทิ้งเฉพาะ leaf ที่กฎระบุ และเลือกค่าที่เข้มกว่าสำหรับ tightenOnly แล้วแก้ test ให้ตรวจ clamp | ตอนนี้ |
| SETTINGS-1 | medium | `lib/store.ts:122-126`, `181-182`, `201-215`, `253-265`; `server.ts:100-103`, `287/314/328/340`, `749/947/1007`; `render.js:70` | S1 เพิ่ม `settings()` เป็นตัวอ่านที่ซ่อมตาม schema แต่ plugin, tunnel, OAuth และ overview ยังอ่าน `readConfig()` แบบดิบ หน้าเว็บจึงแสดง default ขณะที่ runtime ใช้ค่าในไฟล์ เช่น `remoteAccess:'yes'` หน้าเว็บแสดงว่าปิด แต่ `server.ts:1007` เปิด tunnel ข้อความ "แอปใช้ค่าเริ่มต้น" จึงไม่จริงสำหรับคีย์เหล่านี้ (เกิดเฉพาะเมื่อแก้ไฟล์ด้วยมือ) | ให้ `settings()` เป็นตัวอ่านเดียวของคีย์ใน schema (`triggers`, `remote.*`, `oauthBaseUrl` และ `listen` สำหรับ `modeDefaults` หลังแยก import cycle) และเขียนข้อความเตือนราย leaf สำหรับคีย์ที่ ps1 หรือ plugin อ่านแบบดิบ | S3 (projectors) |
| FRONTEND-2 | medium | `public/js/pages/permissions.js:27`, `33-34`, `42`, `54-64`, `74`, `83`; `core/state.js:30-34`; `main.js:66-76`, `140-143` | preset, custom rule และ hook switch บนหน้าสิทธิ์อยู่แค่ใน DOM ไม่ได้อยู่ใน store เมื่อบันทึกการ์ดหนึ่ง `reload()` จะวาดหน้าใหม่ทั้งหมดและทิ้งการแก้ในอีกการ์ด การเปลี่ยนเมนูหรือ poll ก็ทิ้งเหมือนกัน และไม่มี save bar หรือ beforeunload GAPS UI #1 จึงยังเป็นจริงที่หน้านี้ แม้ `save.js:1-2` และ `bf4a968` จะบอกว่าแก้แล้ว | ย้าย permissions และ hooks เข้า schema/store (แผน S3) หรือทำ registry ของ draft ที่ `renderSaveBar` และ beforeunload นับรวม แล้วให้ `reload()`, `renderWhenIdle()` และ hashchange ข้ามการ์ดที่มี draft | S3 (ส่วนข้อความที่อ้างใน GAPS และ `save.js` แก้ตอนนี้) |

**ข้อที่ยืนยันแล้วแต่ลดเป็น low** (ตรวจซ้ำแล้ว)

| id | ที่ไหน | ปัญหา | วิธีแก้ | แก้เมื่อไร |
|---|---|---|---|---|
| SERVER-1 | `server.ts:809/827/878/907`; `permissions.js:80`, `access.js:120` | route นอก schema (hooks, users, channels, funnel) ไม่ตอบ 428 จึงปิด audit hook ได้โดยไม่มีการยืนยันเลย และ `withConfirm` ที่ครอบ `PUT /api/hooks` เป็น dead code | ใช้ `gateAction` ตอบ 428 สำหรับ `hooks.audit=false` (และ channels listen, users dm/owner) หรือย้ายเข้า schema | S3 |
| SERVER-2 | `server.ts:866-871`, `323`, `492`; `store.ts:352-364`, `457` | preset web เพิ่ม `WebFetch` เปล่าๆ ซึ่ง `broadWhy` ถือว่ากว้าง แต่ไม่ตอบ 428 และไม่ขึ้นใน broad warning ของ overview ส่วน body ที่ไม่มี preset key จะตกไปใช้ `PRESET_DEFAULTS` | รัน `broadRules` บน allow/ask ที่จะเขียนจริงแล้วเทียบกับที่เก็บไว้ ใช้ผลเดียวกันใน `state.permissions.broad` และให้ทุก PRESETS key เป็น `z.enum` แบบ required | S3 |
| SERVER-3 | `server.ts:781-783`, `231-234`, `206-222` | เขียนไฟล์ก่อน side effect และเขียน admin log หลัง side effect ถ้า `afterChange` throw การแก้จะค้างอยู่โดยไม่มี log และ client ได้ error | log ทันทีหลัง `applyChanges` ห่อ `afterChange` ให้ตอบ 200 พร้อม `effects.errors[]` และใช้ลำดับเดียวกันใน `saveLegacy` | S3 |
| SETTINGS-2 | `store.ts:164`, `254-255`; `server.ts:44`, `314` | ถ้าแก้ `triggers` ด้วยมือเป็นชนิดผิด (string หรือ null) `triggerPatterns` จะ throw ที่ top level ทำให้ settings app ไม่เปิดและ `GET /api/state` ตอบ 500 (มีมาตั้งแต่ก่อน fba9d88) | สร้าง pattern จาก `settings().triggers` (ทำพร้อม SETTINGS-1) | S3 |
| OPS-1 | `discord-bot.ps1:122-139` (`:128`); `child-env.json` about; `HANDOFF.md:422` | `powershell.exe` ตัวกลางของ `Start-Clean` เพิ่ม `PSExecutionPolicyPreference=Bypass` และ `PSMODULEPATH` ให้ `claude.exe` และ settings app แต่ env-check แค่ list ชื่อ และกฎใน HANDOFF เป็น denylist จึงตรวจผ่าน | `Remove-Item Env:PSMODULEPATH, Env:PSExecutionPolicyPreference` ก่อน `Start-Process` ให้ env-check exit 1 เมื่อพบชื่อนอก allowlist และเปลี่ยนกฎใน HANDOFF เป็น "env-check exit 0" | release (ส่วนข้อความใน `child-env.json` แก้ตอนนี้ได้) |

## 4. ต้องแก้ก่อนเปิดบอตครั้งถัดไป

1. **SETTINGS-5:** guard prune ใน `server.ts:195-198` เพราะ prune รันทันทีตอนเปิด settings app และลบแล้วย้อนคืนไม่ได้
2. **FRONTEND-1:** บันทึก `from` ไว้ใน draft ตั้งแต่ตอนสร้าง พร้อม test 409 เพราะมี owner 2 คนใช้หน้าเว็บนี้ และขั้น 0.3 owner จะเข้ามาดู UI
3. **SETTINGS-3 และ SETTINGS-4:** แก้ `applyChanges` / `parseRepaired` ใน `service.ts` พร้อมกัน แล้วแก้ `service.test.ts:48-53`
4. **แก้ข้อความที่อ้างเกินจริง:** GAPS UI #1 และ `save.js:1-2` (หน้าสิทธิ์ยังทิ้ง draft ตาม FRONTEND-2), `child-env.json` about (OPS-1) และแถว R-5 ใน VERSIONS (SERVER-10)
5. ตรวจด้วย `bun test ./tests/settings/` และ `scripts\ci\checks.ps1` แล้ว deploy ครั้งเดียวด้วย `tests\restart-check.ps1` (ไม่ส่ง DM) ระหว่างรอ S3 ให้บอก owner ว่าหน้าสิทธิ์ต้องบันทึกทีละการ์ด

## 5. regression ของ R-item เดิม

- **R-2 (OPS-1, ตรวจแล้ว ระดับ low):** แกนของ R-2 ยังใช้ได้ คือไม่มีตัวแปร credential/billing (`ANTHROPIC_*`, `CLAUDE*`) หลุดไปถึง child แต่ข้ออ้าง "only these variables" ใน `child-env.json` ไม่จริง และ env-check ผ่านด้วยเหตุผลที่ผิด (ไม่ได้ตรวจซ้ำ) ส่วน R-2 ยังไม่ครบ ได้แก่ OPS-2 (`notify.ts offline` และ `cloudflared` ยังได้ env ทั้งหมดของ caller) และ OPS-3 (ยัง assign `$env:` ใน session ของ caller ขณะที่ VERSIONS บอกว่าเลิกแล้ว)
- **R-5 (SERVER-4 และ OPS-5 เป็นบั๊กเดียวกันที่ reviewer 2 คนเจอ, ไม่ได้ตรวจซ้ำ, low):** หลัง `/internal/shutdown` ยังมีช่วง 200 ms ที่ `reconcile()` หรือ `pollChannel` เขียน `requireMention:false` กลับได้ และ `shutdown-test` มองไม่เห็นเพราะ staging รันแบบ SAFE
- **R-44 (FRONTEND-5, ไม่ได้ตรวจซ้ำ, low):** แก้ได้บางส่วน แบนเนอร์ restart ไม่ถูก poll อัปเดต ถ้ากด "รีสตาร์ตเลย" ตอนบอตหยุดอยู่ บอตจะเปิดขึ้นและส่ง DM ถึง owner (กรณี D-8)
- **R-58 (OPS-10, ไม่ได้ตรวจซ้ำ, low):** staging suite ใหม่ 3 ชุด (`http-test`, `settings-api-test`, `shutdown-test`) exit 0 เสมอ
- **R-3 (OPS-11, ไม่ได้ตรวจซ้ำ, low):** git hardening ที่วางแผนไว้ใน env ของบอต (`GIT_CONFIG_COUNT`, `protocol.file/ext.allow=never`) ถูกตัดออกโดยไม่มีบันทึก
- **R-14 (SETTINGS-2):** ข้ออ้างว่าครอบคลุมค่าที่แก้ด้วยมือนั้นครอบคลุมแค่ pattern ไม่ครอบคลุมชนิดของค่า (มีมาก่อน ไม่ได้เกิดจากการแก้รอบนี้)
- **ไม่ใช่ regression ของ R-item:** FRONTEND-8 คือพฤติกรรมที่ถอยหลัง เมื่อย้ายการแก้ `oauthBaseUrl` ไป PATCH การตัด `/` ท้ายหายไป ทำให้วาง URL ที่มี `/` แล้วได้ 400 ส่วน SERVER-1/2/3 verifier ยืนยันว่ามีมาก่อน fba9d88
- **ของใหม่จาก S1/S2 (ไม่ใช่ R-item):** SETTINGS-1 (ตัวอ่านตัวที่สอง), SETTINGS-5 (prune), FRONTEND-1 (store), FRONTEND-2 (ข้ออ้างว่า GAPS UI #1 แก้แล้ว)

## 6. รายละเอียดและข้อ low/info (ไม่ได้ตรวจซ้ำ)

- [A-server.md](A-server.md): SERVER-1..15 รวมถึงเทสต์ที่ผ่านด้วยเหตุผลผิด (SERVER-10) และเอกสารที่ไม่ตรงกับโค้ด (SERVER-11)
- [B-settings.md](B-settings.md): SETTINGS-1..14 รวมถึงแอปล้มเมื่อเจอ config จากแอปเวอร์ชันใหม่กว่า (SETTINGS-6) และเทสต์ที่ล็อกพฤติกรรมผิดไว้ (SETTINGS-14)
- [C-frontend.md](C-frontend.md): FRONTEND-1..18 รวมถึง R-12 lock ที่มีแค่ฝั่งหน้าเว็บ (FRONTEND-7) และ dead code จาก `app.js` (FRONTEND-17)
- [D-ops.md](D-ops.md): OPS-1..18 รวมถึง script timeout (OPS-6) และข้อตรวจ launcher ใน CI (OPS-8)
