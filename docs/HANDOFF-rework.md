# HANDOFF ของงานจัดโครงสร้างใหม่ (ADR-022)

ภาพ ณ **2026-11-16 ราว 17:45** · เขียนให้ session ถัดไปทำต่อได้ทันที ไม่ต้องย้อนอ่านบทสนทนา · ทุกข้อที่บอกสถานะของบอต แอป หรือ git ให้เช็กด้วยคำสั่งในหัวข้อ 1 ก่อนเชื่อ

อ่านตามลำดับนี้: หัวข้อ 1 (ตอนนี้อยู่ตรงไหน) → 2 (S3+G1 ที่ยังทำไม่จบ) → 3 (วิธีทำแต่ละขั้น) → 6 (กับดัก) แล้วจึงอ่านหัวข้อของขั้นที่จะทำใน 8

## 1. ตอนนี้อยู่ตรงไหน

| อะไร | สถานะ | เช็กด้วย |
|---|---|---|
| โฟลเดอร์งาน | worktree `C:\Users\potat\DiscordBotRework` กิ่ง `rework/structure` · **มีงาน S3+G1 ที่ยังไม่ commit ราว 60 ไฟล์** | `git -C C:/Users/potat/DiscordBotRework status --short` |
| commit ล่าสุดของกิ่งงาน | `585320d` (เอกสารล้วน) เท่ากับ `develop` · งาน S3+G1 ทั้งหมดยังเป็นไฟล์ที่ไม่ commit ใน worktree · golden และการตัดสินของ S3 อ้าง commit ฐาน `63a8fcc` (โค้ดเหมือนกับ `585320d` ต่างแค่เอกสาร) | `git log --oneline -3 rework/structure` |
| `develop` ในโฟลเดอร์จริง (`C:\Discord Project`) | `585320d` = `origin/develop` · โค้ดของ S0 และ S1 (`716642f`) กับเอกสาร 3 commit หลังจากนั้น | `git -C "C:/Discord Project" log --oneline -1 develop origin/develop` |
| `main` บน GitHub | `ad73307` · ยังไม่มี S0, S1 · push `main` ต้องได้คำของ owner ทุกครั้ง | `git log --oneline -1 origin/main` |
| CI ของ GitHub บน `716642f` (โค้ดล่าสุด) | ผ่าน 18/18 รวมด่าน arch และ knip (ครั้งแรกที่ด่านใหม่รันนอกเครื่องนี้) · commit เอกสารหลังจากนั้นด่านก่อน push รันแค่ส่วนเอกสาร | `gh run list --branch develop --limit 1` |
| แอปจริง | เปิดอยู่ · รันโค้ดของ `26d0406` (deploy 10:15 ก่อน S0) · **ยังไม่ได้ deploy S0, S1, S3** | `curl.exe -s http://127.0.0.1:7878/health` ตอบ `ok` |
| บอต | ปิดอยู่ (เช็ก 17:18) ไม่รู้ใครปิด · การเปิดส่ง DM "ออนไลน์" ถึง owner จึงต้องถามก่อน | `.\discord-bot.ps1 state` ดู `running` (ช่อง `serverUp` ของคำสั่งนี้ขึ้น false แม้แอปเปิด ใช้ health แทน) |
| ของที่ทำงานจากดิสก์ของโฟลเดอร์จริงทันที | `settings-app/hooks/*.ts` (guard, notify, audit) และ `settings-app/cli/*` อ่านไฟล์ใหม่ทุกครั้งที่เริ่ม · การ merge เข้า `develop` ในโฟลเดอร์จริงจึงมีผลกับสิ่งเหล่านี้ทันที ส่วนแอปที่รันอยู่ยังใช้โค้ดในหน่วยความจำจน deploy | |

**ขั้นของ ADR-022** (ลำดับ เป้า และโควตากะไว้: [ADR-022](ADR-022-root-cause-restructure.md) "ลำดับขั้น" · ผลจริง: หัวข้อ "ผลของแต่ละขั้น")

| ขั้น | สถานะ | token ที่ใช้จริง |
|---|---|---|
| S0 ด่าน CI และ baseline | เสร็จ `dde1e8b` + `2cc60a9` | ราว 1.37 ล้าน (กะ 1.5) |
| S1 ชั้น infra และตัด import วน | เสร็จ `35138e0` + `b3b5dfd` | ราว 1.64 ล้าน (กะ 1) |
| S3+G1 ตัวเชื่อม Claude Code ช่องโมเดลกลาง ราคา guard ตรวจรูปร่าง | **กำลังทำ** (หัวข้อ 2) | อ่านโค้ด 1.32 ล้าน + สร้าง (ยังไม่จบ) · กะ 2.5 |
| S2, S4, S-Setup, S5, S6, S7a, S7b, S7c, S8, S9, S10, G2 | ยังไม่เริ่ม | กะรวมราว 28 ล้าน |

## 2. S3+G1: ทำถึงไหน และต้องทำอะไรต่อ

### 2.1 สิ่งที่ owner ตัดสินแล้ว (ADR-022 "ที่ owner ตัดสินแล้ว" ข้อ 5)

- ค่าเริ่มต้นของคอมที่ยังไม่มีค่า: โมเดล `default` (ค่าที่ Claude Code แนะนำ) · ระดับความคิด `''` = ไม่ส่ง `--effort` ให้ Claude Code เลือก (เขียนบนหน้าว่า "Claude Code เลือก") · รอบ `inherit` (ตามบอต) · ที่ปรึกษา `off` · คอมที่มีค่าแล้วไม่เปลี่ยน
- รายชื่อที่ปรึกษาจาก Claude Code: **วัดแล้ว** คำตอบ initialize มีคำสั่ง `advisor` ใน `commands` และ `argumentHint` = `[fable|opus|sonnet|off]` (วัดผ่าน `discord-bot.ps1 claude-info` ของ worktree ซึ่งใช้โฟลเดอร์ Claude ของผู้ใช้ Windows ไม่ใช่ของบอต: 69 คำสั่ง ขณะที่ ADR-021 นับได้ 72 · **หลัง deploy ให้กด "ตรวจใหม่" ในการ์ดบัญชีเพื่ออ่านซ้ำด้วยโฟลเดอร์ของบอต**)
- guard.json ตอนไม่มีรายชื่อ: ไม่ใส่ระดับความคิด
- ป้ายโควตา: เอาป้ายเล็กออก เหลือบรรทัดเดียวที่บอกชื่อรุ่นที่ใช้เทียบเต็ม ("ประมาณ 2× ของ Sonnet 5.5")
- กล่องพรีวิวตัวตนของบอต: เอาออก (owner อนุญาต ตามที่ Fable ตรวจ)
- owner บอก 2026-11-16: **ทำ S3+G1 เสร็จแล้ว deploy เลย จะได้ใช้** · การเปิดบอตยังถามตอนนั้น (DM ถึง owner ทั้งสองคน)

### 2.2 workflow ที่กำลังรัน

- run `wf_75107353-565` (task `w7hehqb44`) เริ่ม 15:45 · script: `C:\Users\potat\.claude\projects\C--Discord-Project\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\workflows\scripts\rework-s3-g1-wf_75107353-565.js` (มีคำสั่งเต็มของผู้ช่วยทุกตัว ใช้เป็นแม่แบบของขั้นถัดไปได้)
- ผลของผู้ช่วยแต่ละตัว: `C:\Users\potat\.claude\projects\C--Discord-Project\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\subagents\workflows\wf_75107353-565\journal.jsonl` (บรรทัด `"type":"result"` ละตัว)
- ลำดับ: `g1-guard` ขนานกับ `facts-adapter-golden` → `settings-domain` → `pages` → `settle` → `review-guard` กับ `review-cases` ขนานกัน → `fix` (เฉพาะเมื่อผู้ตรวจพบ blocker, should-fix หรือ FAIL)
- เวลาจริง (เวลาไทย): เริ่ม 15:45 · g1-guard เสร็จ 15:58 · facts เสร็จ 16:27 · settings เสร็จ 17:11 · pages เริ่ม 17:11 ยังทำอยู่ ณ 17:36 · ที่เหลือ (settle รันเทสต์ทั้งชุดและบั๊กปลอมของทุกรายการที่การแก้ไปถึง, ผู้ตรวจ 2 ตัว, ตัวแก้) น่าจะอีก 1.5–2 ชั่วโมง (เดาจากเวลาของ S1 ไม่ได้วัด) · รายงานของ 3 ตัวที่เสร็จคัดไว้ที่ [review/architecture-2026-11-16/s3/](review/architecture-2026-11-16/s3/) (`build-*.md`) พร้อมผลสำรวจก่อนสร้าง (`survey-*.md` มี file:line ของทุกจุดที่เกี่ยวกับโมเดล guard ราคา และหน้าเว็บ ณ `b3b5dfd`)
- **ถ้า session นี้จบก่อน workflow จบ:** resume ของ workflow ใช้ได้ใน session เดิมเท่านั้น session ใหม่ให้ (1) อ่าน journal ว่าตัวไหนเสร็จ (2) ดู `git status` ใน worktree (3) สั่ง workflow ใหม่เฉพาะส่วนที่เหลือ โดยคัดคำสั่งจาก script ข้างบนและแนบรายงานของตัวที่เสร็จแล้ว (4) ถ้า pages ค้างครึ่งทาง ให้ผู้ช่วยตัวใหม่อ่าน `git diff 63a8fcc -- settings-app/web tests/look tests/flow` ก่อนทำต่อ

### 2.3 สิ่งที่สร้างแล้ว (ยังไม่ commit)

- **เทสต์ golden** `tests/settings/bot-files-golden.test.ts` + `tests/settings/golden/bot-files.json`: เทียบทีละไบต์ทุกไฟล์ที่บอตอ่าน (guard.json 1,428 กรณี, `.claude/settings.json` ส่วนที่ปรึกษา, `progress-settings.json`, ไฟล์ agent ของรอบ, `bot.config.json`, ผลของ `launch-args`) ทำจากโค้ด `63a8fcc` ก่อนแก้ · มีกรณี "real PC" (opus, medium, ที่ปรึกษา fable, รอบ fable ระดับ medium) ที่ต้องเท่าเดิมตลอดไป · กรณีที่ยอมให้เปลี่ยนต้องมีป้าย: `DECISION_1` (ค่าเริ่มต้นใหม่), `DECISION_3` (ไม่มีรายชื่อ → ไม่มี efforts) และ **`S3_UNLISTED_LEVEL` ที่ผู้ช่วยเพิ่มเอง**: ระดับความคิดของบอตที่ไม่ใช่ระดับจริง (เช่น `ultra` ที่แก้ไฟล์เอง) เคยถูกเดาว่าเป็น medium ตอนนี้ไม่ให้อะไร 32 กรณี · **ต้องบอก owner ว่ามีจุดต่างที่ 3 นี้** (กระทบเฉพาะค่าที่ผิดอยู่แล้ว ไม่กระทบคอมจริง) · เขียนใหม่ด้วย `GOLDEN_WRITE=1 bun test tests/settings/bot-files-golden.test.ts` ซึ่งไม่ยอมถ้ากรณีที่ไม่มีป้ายต่างไป
- **ตัวเชื่อม Claude Code** `settings-app/lib/sources/claude-code/`: `models.ts` (ล้วน: `ClaudeModel`, `MODEL_NAME`, `EFFORT_NAME`, `DEFAULT_MODEL`, `modelsFrom`, `AdvisorFacts` 3 สถานะ known/absent/unknown, `advisorsFrom`, `helperAliases` = รายการที่ `resolved` ขึ้นต้นด้วย `claude-<value>-`, `levelsOf`, `levelUnion`, `nameOf`, `costUnit`) และ `info.ts` (ไฟล์ `.local/claude-info.json` เป็น `{at, models, advisors}`, `knownModels`, `knownAdvisors`, `modelsVersion`, `rememberModels`, `forgetModels`) · `lib/claude-models.ts` และ `lib/contract/models.ts` ถูกลบ · `lib/contract/guard-shapes.ts` ใหม่ (รูปร่างที่ guard รับ ใช้กรองก่อนเขียน)
- **ราคา** `settings-app/lib/sources/anthropic-prices/prices.ts` (ตารางเดียว อ่านจากหน้าราคาของ Anthropic 2026-11-16 · `priceOf` เดาตระกูลจากรหัสรุ่น แล้วใช้ราคาของรุ่นที่ชื่อย่อของตระกูลนั้นชี้ไปวันนี้ `estimated: true`)
- **สคริปต์** `discord-bot.ps1`: `claude-info` ส่งออก `advisor: {command, hint}` · stdin ยังเป็นบรรทัด initialize บรรทัดเดียว (ห้ามเปลี่ยน: ADR-021) · ระดับความคิด `''` หรือไม่มีคีย์ ไม่ส่ง `--effort`
- **ค่าตั้ง** (settings agent): `x-live` เป็น object `{kind:'model', use:'all'|'helper'|'advisor'}` หรือ `{kind:'effort', of:'<path>'}` · `live-options.ts` เขียนใหม่ตาม kind · คำไทยของระดับอยู่ไฟล์เดียว `lib/settings/effort-words.ts` · รุ่นที่แพงกว่าบอตแสดงแต่เลือกไม่ได้พร้อมเหตุผล · ค่าที่บันทึกไว้แล้วไม่ถูกนับว่าผิด (มีเทสต์: เครื่องจริงที่รอบตั้ง fable บันทึกช่องอื่นได้) · `subagentChoice` ใน `lib/project.ts` แทน 3 ที่เดิม · การ์ด DM ออนไลน์: มีระดับ → ข้อความเดิมทุกตัวอักษร · ไม่มีระดับ → `<model> · โหมด <mode>` · `bot.config.example.json` เป็น `default` และ `''`
- **guard (G1)** `settings-app/hooks/guard.ts`: ไม่มีชื่อโมเดลหรือระดับเขียนไว้แล้ว · ไฟล์ policy: ชื่อรุ่นต้องตรง `^[a-z]{2,20}$` ไม่เกิน 50 · ระดับ `^[a-z]{2,12}$` ไม่เกิน 10 · ผิดรูป → ปิดทุกเครื่องมือเหมือนเดิม · คำสั่ง Agent/Task ที่ model หรือ effort ผิดรูป → `deny` ทุกคน แม้ role ปลดล็อก `agents.model` (เดิมผ่านหมด) · ที่ไม่อยู่ในรายชื่อของ policy → `block('agents.model')` ข้อความเดิม ปลดล็อกได้เหมือนเดิม · `guard-rules.ts` ไม่เปลี่ยน · **`guard.ts:363` ยังอ้าง `lib/contract/models.ts` ที่ถูกลบ ต้องแก้ข้อความอ้างอิง**
- **เรื่องที่ผู้ช่วยตัดสินเองและควรรู้:** `settings/live-options.ts` import `lib/project.ts` (subagentChoice) ซึ่งผิดทิศของชั้นเมื่อ `project.ts` ย้ายไป `domain/` (S5 ต้องย้าย `subagentChoice` ไป `settings/live` หรือกลับทิศ) · รุ่นช่วยของรอบที่ไม่รู้ราคาไม่ถูกเสนอเลย (ข้อความปฏิเสธเขียนว่า Claude Code ไม่มี ซึ่งไม่ตรงนัก) · `default` บันทึกได้แม้ยังไม่มีรายชื่อ · migration v1 ใช้ค่าเริ่มต้นใหม่ · ไม่มีรุ่นที่ชื่อย่อ `sonnet` → ทุกรุ่นขึ้น "ยังไม่รู้ราคา"

### 2.4 หลัง workflow จบ ต้องทำตามนี้ทีละข้อ

1. อ่านผลของ workflow (`settle`, `review-guard`, `review-cases`, `fix`) · ตารางด่าน ตัวเลข ผลของบั๊กปลอม และผลเดินตารางกรณีของ owner บนแอปจำลอง
2. รันเอง: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/checks.ps1` ใน worktree ต้องผ่าน 16/16 · `git diff --exit-code 63a8fcc -- settings-app/hooks/guard-rules.ts` · `bun tests/arch/literals-lib.ts` ต้องไม่มีชื่อโมเดล ระดับ หรือค่าเริ่มต้นนอกไฟล์เจ้าของ · golden เขียว และกรณีที่เปลี่ยนมีแค่ที่มีป้าย
3. ไฟล์ใหม่ที่เขียนแบบ LF (`tests/arch/*`, `tests/settings/golden/*` ฯลฯ) จะเป็น CRLF ในโฟลเดอร์จริง: clone ใหม่ของ commit แล้วรัน `-Gate arch`, `-Gate knip`, `-Gate tools`, `-Gate settings` ในนั้นก่อน merge (S1 ทำแบบนี้)
4. commit ด้วยรายชื่อไฟล์ทีละไฟล์ (ห้าม `git add -A`) และข้อความลงท้าย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
5. เรียก Fable (`advisor`) ตรวจว่าเสร็จจริง ทำตามที่บอก
6. แก้ ADR-022 "ผลของแต่ละขั้น" (settle ทำส่วนใหญ่) ADR-021 "จุดถัดไป" และส่วนบนของ [HANDOFF](HANDOFF.md) · บอก owner ว่าไฟล์ของบอตต่างจากเดิม 3 จุด (ไม่ใช่ 2 จุด: ข้อ 2.3)
7. **merge + deploy ต้องไปด้วยกัน** เพราะ guard และสคริปต์ทำงานจากดิสก์: เช็ก `discord-bot.ps1 state` (บอตต้องปิด) → `git merge --ff-only rework/structure` ใน `C:\Discord Project` → push `develop` (กฎข้อ 3: ได้เมื่อเทสต์ทั้งชุดผ่าน ตัว pre-push รันให้) → deploy ตาม [RELEASE](RELEASE.md) ผ่าน `tests\detached.ps1 tests\restart-check.ps1` (owner สั่งแล้วว่า S3 เสร็จให้ deploy) → `bun tests/guard-test.ts` บนโฟลเดอร์จริงก่อนเปิดบอต
8. เปิดหน้าจริงในแผง Browser (owner login ไว้ อ่านอย่างเดียว ห้ามกดบันทึก) กด "ตรวจใหม่" ในการ์ดบัญชี แล้วเดินตารางกรณีที่ owner อนุมัติ: หน้าบอต: โมเดลมีบรรทัดโควตาบรรทัดเดียวที่บอกชื่อเต็ม ไม่มีป้าย "โควตา ~2×" · ระดับความคิดมีตัวเลือก "Claude Code เลือก" · ที่ปรึกษาเป็นรายชื่อจาก Claude Code (fable, opus, sonnet ด้วยชื่อของ Claude Code) และปิด · ไม่มีกล่องพรีวิวตัวตน · หน้า director: รอบที่ตั้ง Fable 5.1 ไว้ (แพงกว่า Opus 5.5 ของบอต) ยังเป็นค่าเดิมและบอกว่ารอบใช้ Opus 5.5 จริง · รุ่นที่แพงกว่าบอตเลือกไม่ได้พร้อมเหตุผล · ระดับความคิดของรอบขึ้นเฉพาะเมื่อรุ่นต่างจากบอต · "ใครทำรอบ" ขึ้นชื่อรุ่น · หน้าภาพรวม: "Opus 5.5" ไม่ใช่ "opus" · หน้าการใช้งาน: ชื่อรุ่น ชี้แล้วเห็นรหัส · deploy รีสตาร์ตแค่แอป (deploy 10:15 ไม่มี DM ใหม่) บอตยังปิด
9. **ถาม owner ก่อนเปิดบอต** แล้วจึงเปิดผ่าน `tests\detached.ps1` · หลังเปิดดูว่าบอตขึ้นด้วยรุ่นที่ตั้งไว้
10. ใช้เวลา ณ ตอนนั้นปรับข้อ "ทำต่อ" ในหัวข้อ 8 ของไฟล์นี้

## 3. วิธีทำแต่ละขั้น (แบบที่ใช้ได้ผลใน S0, S1, S3)

1. อ่านแถวของขั้นใน ADR-022 หัวข้อ "ก่อนเริ่มแต่ละขั้นต้องอ่านเพิ่ม" หัวข้อ 8 ของไฟล์นี้ และส่วนของขั้นใน [PLAN.md](review/architecture-2026-11-16/PLAN.md) หัวข้อ 2–6
2. ถ้าขั้นนั้นมีสิ่งที่คนจะเห็นหรือใช้: เรียก Skill `think-ahead` · workflow อ่านอย่างเดียว ผู้ช่วยไม่เกิน 4 ตัว แบ่งตามเรื่อง (S3 ใช้: ช่องตั้งค่า, guard, ข้อเท็จจริงของ Claude Code, หน้าเว็บ) · ดูหน้าจริงในแผง Browser แบบอ่านอย่างเดียว · ส่งตารางกรณีและคำถามแบบมีคำแนะนำให้ owner ก่อนแก้ไฟล์แรก
3. วัดของจริงที่แผนพิงอยู่ก่อนออกแบบ (S3 วัด `/advisor` จากคำตอบ initialize ได้ใน 1 คำสั่ง จึงไม่ต้องเดา)
4. จดคำตัดสินลง ADR-022 แล้ว commit ก่อนเริ่มสร้าง
5. เรียก Fable ตรวจแผนสร้าง (มันจับของที่ตกหล่นได้จริงทุกครั้ง: S3 จับเรื่องจุดต่างของไบต์ 2 จุด ค่าเริ่มต้นที่อยู่หลายที่ และการตรวจตอนบันทึกค่าที่แพงกว่าบอต)
6. workflow สร้าง: ผู้ช่วยไม่เกิน 8 ตัว (คำสั่งของ owner) · ตัวที่เขียนโค้ดได้ไฟล์ไม่ซ้ำกัน · งานที่พึ่งกันให้ทำต่อกัน ส่วนที่อิสระ (เช่น guard) ให้ขนาน · **ทำ golden หรือเทสต์ที่ล็อกพฤติกรรมเดิมก่อนแก้** · S0, S1, S3 ใช้ตัว settle ที่รันเทสต์ทั้งชุด ผู้ตรวจ 2 มุม แล้วตัวแก้ · **ตั้งแต่ S2 ใช้แบบประหยัดในข้อ 9**
7. ตรวจเองตามหัวข้อ 2.4 ข้อ 1–6 ทุกขั้น
8. **ตั้งแต่ S2 (owner สั่ง 2026-11-16 "ลดเวลาลงแต่คุณภาพเท่าเดิม ประหยัด token"):** ลองบั๊กปลอมเฉพาะรายการที่ตรรกะในไฟล์ต้นทางถูกเขียนใหม่ ไม่ลองไฟล์ที่เปลี่ยนแค่บรรทัด import หรือคอมเมนต์ · session หลักเป็นคนสั่งรัน `bun scripts/mutate.ts <รายการ...>` แบบเบื้องหลังระหว่างที่ผู้ตรวจทำงาน ไม่ให้ผู้ช่วยนั่งรอ · ยังไม่มีตัวเลือกในเครื่องมือที่เลือกแบบนี้ให้: ทำเป็นงานแรกของ S2 (เพิ่มตัวเลือกใน `scripts/mutate.ts` ที่ข้ามไฟล์ซึ่ง diff เป็นแค่ import หรือคอมเมนต์ พร้อมเทสต์ใน `tests/tools/mutate.test.ts` และจดใน [TESTING](TESTING.md))
9. ตั้งแต่ S2 (owner เลือก 2026-11-16 "ใช้แบบที่เสนอ" หลังถามว่าจะเทสต์แค่ตอนจบได้ไหม · AI แนะนำไม่ตัดเทสต์ระหว่างขั้น เพราะเทสต์ทั้งชุดรันบนคอมใช้ token ราว 0 ทุกขั้นเข้าเครื่องจริง และบั๊กที่สะสมหาต้นเหตุยาก):
   - ผู้ช่วยเทสต์เฉพาะส่วนที่ตัวเองแก้ · session หลักรันเทสต์ทั้งชุดครั้งเดียวต่อขั้น
   - ผู้ตรวจ 1 ตัวต่อขั้น · ขั้นเบา (S2, S7a, S10) ไม่มีผู้ตรวจ session หลักตรวจเอง
   - ช่วงอ่านโค้ดใช้ graphify (`graphify query`) หาว่าอะไรเกี่ยวข้องก่อนเปิดไฟล์ · แผนที่โค้ดต้องสร้างใหม่ก่อนใช้ในแต่ละขั้น (ณ 2026-11-16 ยังไม่มีไฟล์ของ S1) และต้องเช็กก่อนว่าการสร้างใหม่ใช้โควตาไหม
   - ลองบั๊กปลอมตามข้อ 8
   - **ขั้นสุดท้ายหลัง G2: Fable audit** หน้าเว็บ (จากภาพทุกหน้าของ `bun run look`) และฝั่งเซิร์ฟเวอร์ แล้วไล่หาบั๊ก
10. เวลาที่ใช้จริง (วัดจากบันทึกของผู้ช่วย S1): ราว 70% คือ AI คิดและเขียน เทสต์ราว 1 ใน 6 และการลองบั๊กปลอมราว 10 นาทีต่อขั้น · S3: ตัวเชื่อม 41.5 นาที ค่าตั้ง 41.5 นาที guard 12.5 นาที

### คำสั่งร่วมที่ใส่ในผู้ช่วยทุกตัว (คัดจาก script ของ S3)

ผู้ช่วยไม่ได้อ่านกฎของ session หลัก ต้องใส่เองทุกครั้ง: ที่อยู่ worktree และ commit ฐาน · ห้ามแตะ `C:\Discord Project` · ห้ามอ่านหรือเช็กว่ามี `.local` จริง `.env` token key audit log transcript · ห้ามเปิดหรือปิดบอตและแอป ห้ามส่งอะไรถึง Discord หรือ GitHub ห้าม push ห้าม commit ห้าม stash, reset หรือ checkout ไฟล์ที่ผู้ช่วยตัวอื่นอาจถืออยู่ · ห้ามแก้ `bot/CLAUDE.md`, `bot/.claude/*.md`, `bot/.claude/settings.json`, `worker-kit/`, `settings-app/hooks/guard-rules.ts` · ห้ามเรียก `claude` เอง (ยกเว้น `discord-bot.ps1 claude-info` ของ worktree เมื่อจำเป็น) · รันด่าน guard ได้ด้วย `checks.ps1 -Gate guard` · รักษาการขึ้นบรรทัด (CRLF) ใช้เครื่องมือแก้ไฟล์ที่รักษา CRLF · ข้อความไทยของหน้าเว็บอยู่ใน `core/i18n/` เท่านั้น · ห้ามเพิ่ม dependency · แหล่งทางการเท่านั้น บอก URL และวันที่ · ไม่มีค่าตายตัว · ระหว่างทำใช้เทสต์เฉพาะส่วน ตัว settle ตัวเดียวรันทั้งชุด · แก้บรรทัดที่รายการบั๊กปลอมอ้างถึงต้องเขียนบั๊กปลอมใหม่ ห้ามลบเพื่อให้ `--check` ผ่าน · รายงาน CHANGED, RAN, NOT DONE, DECISIONS

## 4. ด่านและเครื่องมือ

| ใช้ทำอะไร | คำสั่ง |
|---|---|
| เทสต์ทั้งชุด (16 ด่าน ด่านที่ถูกข้ามทำให้ตก) | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/checks.ps1` · ด่านเดียว `-Gate <ชื่อ>` (ด่านเดียวพิมพ์ผลของเครื่องมือ ไม่พิมพ์ PASS: ดู exit code) · ยอมให้ข้าม `-AllowSkip` |
| เทสต์ที่การแก้ไปถึง | `bun run quick` (ถ้า `tests/reads.json` เปลี่ยน มันเลือกทุกเทสต์) |
| ด่านโครงสร้าง | `bun tests/arch/graph-lib.ts` · `bun tests/arch/literals-lib.ts` · `bun tests/arch/knip-lib.ts` · ตัวเลขลดได้อย่างเดียว: `--write` เขียนเฉพาะที่ลด และไม่ยอมของใหม่ · `--add-missing` เขียนบรรทัดแรกของกติกาใหม่ · ห้ามลบบรรทัดเดิมแล้วเขียนใหม่เพื่อให้เลขขึ้น · กติกาเด็ดขาด (เป็น 0 เสมอ): import วน, guard โหลดไฟล์แอป, lib โหลด routes, ชั้น infra, ชั้น sources |
| บั๊กปลอม | `bun scripts/mutate.ts --check` (ด่าน mutations) · `bun scripts/mutate.ts <รายการ...>` · `bun scripts/mutate.ts --changed <ref> [--force]` · ทำงานบนสำเนา แก้ worktree ระหว่างรันได้ |
| golden ของไฟล์บอต | `bun test tests/settings/bot-files-golden.test.ts` · เขียนใหม่ `GOLDEN_WRITE=1 ...` |
| ชนิดข้อมูล lint | `bun run typecheck` · `node node_modules/eslint/bin/eslint.js <ไฟล์>` (`bunx` ไม่มีใน PATH) |
| สถานะบอตและแอป | `.\discord-bot.ps1 state` · `curl.exe -s http://127.0.0.1:7878/health` |
| ข้อมูลของ Claude Code | `.\discord-bot.ps1 claude-info` เท่านั้น (0 token, ปิด hook, โฟลเดอร์ว่าง) |
| แอปจำลองไว้ดูหน้า | `bun tests/web-preview.ts` |

**ตัวช่วยแก้ไฟล์ที่รักษา CRLF** (สร้างไว้ใน scratchpad ของ session; ถ้าหายให้สร้างใหม่): ไฟล์ `apply.ts` รับไฟล์ที่ export `edits: [file, from, to][]` แต่ละ `from` ต้องเจอครั้งเดียว

```ts
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const CR = String.fromCharCode(13), LF = String.fromCharCode(10)
const { edits } = await import(resolve(process.argv[2]))
const byFile = new Map<string, [string, string][]>()
for (const [file, from, to] of edits as [string, string, string][]) byFile.set(file, [...(byFile.get(file) ?? []), [from, to]])
for (const [file, pairs] of byFile) {
  const raw = readFileSync(file, 'utf8'); const crlf = raw.includes(CR + LF); let s = raw.split(CR + LF).join(LF)
  for (const [from, to] of pairs) {
    const n = s.split(from).length - 1
    if (n !== 1) throw new Error(`${file}: found ${n} times: ${from.slice(0, 80)}`)
    s = s.replace(from, () => to)
  }
  writeFileSync(file, crlf ? s.split(LF).join(CR + LF) : s)
}
```

## 5. คำตัดสินและกฎที่เปลี่ยนแล้ว (อย่าถามซ้ำ)

- **กฎข้อ 3 (2026-11-16):** push `develop` ได้เมื่อเทสต์ทั้งชุดผ่าน ไม่ต้องถาม · push `main`, merge เข้า `main`, tag, เลขรุ่น ยังต้องได้คำของ owner ทุกครั้ง · การเปิดหรือรีสตาร์ตบอต DM และ deploy ยังถามตามกฎข้อ 1 และ 4 (ยกเว้น deploy หลัง S3 ที่ owner สั่งไว้แล้ว)
- **Discord types (Fable ตัดสินแทน owner):** ใช้ `discord-api-types` ที่ติดตั้งมากับ `@discordjs/ws` 2.0.4 (`lib/gateway.ts:18`) เฉพาะใน `sources/discord/` · ทำใน S6: pin ตาม lockfile ผ่านกฎข้อ 8 จดใน DEPENDENCIES ว่าเป็นของชุมชน มีด่านว่าโหลดได้แค่ในโฟลเดอร์นั้น ค่าที่ไม่รู้จักขึ้นว่าไม่รู้จัก · สเปกของ Discord เอง (github.com/discord/discord-api-spec) เป็นรุ่นทดลอง มีแค่ HTTP ไม่ใช้
- **`hooks/notify.ts` (Fable ตัดสิน):** ไม่ได้พักไว้ ที่อยู่ อาร์กิวเมนต์ และข้อความ DM ห้ามเปลี่ยน (`bot/.claude/settings.json:53` และ `discord-bot.ps1:174` เรียกด้วยที่อยู่นี้) · import ย้ายตามโครงสร้างใหม่ได้ · S4 เพิ่มเทสต์ที่รันไฟล์นี้จริงในโหมดปลอดภัย (ตอนนี้มีแค่เทสต์ที่อ่านข้อความในไฟล์)
- **ทางสำรองของรอบ (`bot/.claude/progress-record.md:142`):** ยังไม่ทำ · ทำใน S7b หรือ S7c และต้องก่อน S-Setup · ก่อนทำต้องตรวจว่า "ไฟล์รายงานไม่มีหรือเป็นของรอบอื่น" เกิดได้ตอนแอปทำงานไหม และหัวข้อ "The summary format" ใช้กับทางสำรองอย่างเดียวไหม · แก้ไฟล์นี้ต้องได้คำของ owner (กฎข้อ 13) และลองรอบด้วยตัวลอง (เสียโควตา)
- **บั๊กปลอมและวิธีทำแบบประหยัด (ตั้งแต่ S2):** หัวข้อ 3 ข้อ 8 และ 9 · ห้ามตัดเทสต์ทั้งชุดของแต่ละขั้น (owner ถามแล้ว และเลือกแบบที่เก็บเทสต์ไว้)
- **workflow ได้รับอนุญาตแล้วสำหรับงานนี้:** ผู้สร้างสั่ง "ทำแผนเสร็จแล้วลงมือได้ใช้ ultra code เลย" (2026-11-16) · ขั้นละ workflow ไม่ต้องถามใหม่ แต่ยังต้องบอกว่ากำลังจะเริ่มขั้นไหน และคำถามที่ต้องให้ owner ตัดสินยังถามก่อนสร้าง
- **การทำงาน:** ผู้ช่วยไม่เกิน 8 ตัว · ใช้ workflow · Fable ตรวจก่อนสร้างและก่อนบอกว่าเสร็จ · owner เป็นเจ้าของการตัดสิน ANKIDUN ตัดสินเท่ากันแต่ไม่ต้องรอ

## 6. กับดักที่เจอจริง

- **`sed -i` ใน Git Bash เปลี่ยน CRLF เป็น LF** (เกิด 3 ครั้ง) · ใช้ตัวช่วยในหัวข้อ 4 หรือ Edit แล้วนับ CR เทียบ LF ด้วย bun
- ไฟล์ที่ผู้ช่วยเขียนเป็น LF จะกลายเป็น CRLF ตอน checkout ในโฟลเดอร์อื่น (`core.autocrlf=true`) · เทสต์ที่อ่านไฟล์เป็นไบต์ต้องลองใน clone ใหม่
- worktree หรือ clone ใหม่ต้อง `bun install` ทั้งที่ root และใน `settings-app` · look และ flow ต้องมี browser ของ Playwright (`node node_modules/@playwright/test/cli.js install --only-shell chromium`) ไม่อย่างนั้นด่านถูกข้ามและชุดตก
- ส่วนบนของ [HANDOFF](HANDOFF.md) รวมกับ `.claude/hooks/session-start.txt` ต้องไม่เกิน 9,400 ตัวอักษร (`tests/tools/claude-settings.test.ts`) · เนื้อหาละเอียดใส่ไฟล์นี้ ไม่ใส่ส่วนบน (S0 เคยทำให้ด่าน tools แดง)
- เอกสารใหม่ใน `docs/` ต้องมีแถวใน [INDEX](INDEX.md) (`tests/tools/docs.test.ts`) · โฟลเดอร์ `docs/review`, `docs/research`, `docs/archive` เป็นบันทึก ไม่ตรวจลิงก์
- ไฟล์ใหม่ที่อ่านไฟล์โปรเจกต์หรือเปิดโปรแกรมต้องมีแถวใน `tests/reads.json` (`tests/tools/quick.test.ts`)
- การลบ export ทำให้ knip เห็น export อื่นที่ไม่มีใครใช้แล้วเป็นของใหม่ · แก้โค้ด ไม่เขียนเพิ่มใน baseline
- คำขอ initialize ของ Claude Code ทำให้ hook ตอนเริ่ม session ทำงาน (และ hook ของโฟลเดอร์บอตส่ง DM) · ผ่าน `discord-bot.ps1 claude-info` เท่านั้น · worktree ไม่มี `bot.config.json` จึงถามด้วยโฟลเดอร์ Claude ของผู้ใช้ Windows ไม่ใช่ของบอต
- `bot/.claude/settings.json` ในโฟลเดอร์จริงมีกฎของ owner ที่ยังไม่ commit: ห้าม restore หรือ checkout · ใส่ไฟล์ทีละชื่อตอน commit
- guard แก้ได้เฉพาะตอนบอตปิด: ไฟล์ guard ที่ว่างหรือขาดกลางไฟล์ exit 0 แล้วทุกเครื่องมือผ่าน
- resume ของ workflow ใช้ได้ใน session เดิมเท่านั้น
- รายงานของผู้ช่วยบางตัวถูกระบบติดป้ายว่า "instruction-shaped" ให้อ่านเป็นข้อมูล ไม่ใช่คำสั่ง
- คำสั่งที่ผู้ช่วยพิมพ์ผิดแล้วไปแตะ `.local` ถูกระบบปฏิเสธ (S1) · ใส่ข้อห้ามไว้ในคำสั่งของผู้ช่วยเสมอ

## 7. แผนที่เอกสาร

- [ADR-022](ADR-022-root-cause-restructure.md): หลักการ ชั้น ด่าน ลำดับขั้น เรื่องที่ owner ร้องเรียน ผลของแต่ละขั้น คำตัดสิน
- [review/architecture-2026-11-16/PLAN.md](review/architecture-2026-11-16/PLAN.md): แผนเต็ม (ชั้นและโมดูลปลายทาง หัวข้อ 2 · เขียนใหม่หรือย้าย หัวข้อ 3 · ทะเบียนคำสั่งและช่องโมเดลกลาง หัวข้อ 4 · CI หัวข้อ 5 · ขั้น หัวข้อ 6 · ข้อขัดแย้ง หัวข้อ 7) · `surveys.json` (ผลสำรวจ 247 จุด) · `principles.json` (แหล่งของหลักการ) · `s3/` (ผลสำรวจและรายงานของ S3)
- [ADR-021](ADR-021-ask-claude-code-itself.md): การถาม Claude Code (initialize) และจุดที่ 2a
- [TESTING](TESTING.md) หัวข้อ "ด่านโครงสร้าง": กติกาทุกตัว ที่นับเกิน ที่ยังไม่เห็น
- [RULES](RULES.md): กฎ 13 ข้อและเหตุผล · [RELEASE](RELEASE.md): วิธี deploy

## 8. ขั้นถัดไป: ต้องรู้อะไรก่อนเริ่ม

- **S2 สำเนาที่ import ไม่ได้:** งานแรก = ตัวเลือกบั๊กปลอมแบบเฉพาะตรรกะ (หัวข้อ 3 ข้อ 8) · งานหลักตาม PLAN หัวข้อ 5 (ด่าน mirrors: แต่ละสำเนาที่ลบไม่ได้เทียบกับเจ้าของจริงด้วยไฟล์ vector ที่รันกับ guard, `discord-bot.ps1` และแอปจริง แทนเทสต์ที่อ่าน regex จากข้อความในโค้ด) และหัวข้อ 6 แถว S2 (`script-contract.json` · สำเนาที่เพี้ยนแล้ว: `SECRET_TEXT`, การตรวจ lockdown ใน preflight ซึ่งตอนนี้อยู่ `lib/domain/switch.ts`, `TOOL_NAME` ใน `director.ts:37` กับ `roles.ts:50`, `sameRemote`, รายชื่อไฟล์คำสั่งของ AI, กฎ `.` และ `..` ของชื่อบน GitHub) · S3 เพิ่มเทสต์ที่รัน guard จริงกับ guard.json ที่แอปเขียนแล้ว (ดูรายงาน settle) · ถ้า settle ของ S3 ยังไม่ได้แก้ `scripts/ci/coverage.ts` (`isCode` ไม่นับ `() => x` ไฟล์ที่มีแต่ arrow function จึงไม่ถูกบังคับให้มีเทสต์ เช่น `lib/infra/windows.ts`) ให้แก้ก่อน · `lib/script.ts` ย้ายไป `infra/run-script` ได้เมื่อส่งเวลาจำกัดเข้าไปแทนการอ่านค่าตั้ง
- **S4 ประตูค่าตั้ง:** เพิ่มเทสต์ที่รัน `hooks/notify.ts` จริง · การย้าย `readConfig`, `writeConfig`, `CONFIG_FILE` ออกจาก `store.ts` ทำให้ `store.ts` เป็นผู้อ่านค่าตั้งดิบรายใหม่ที่ `--write` ไม่ยอม: แก้บรรทัดใน `baseline.graph.json` ด้วยมือใน commit ของการย้ายนั้น
- **S-Setup:** การออกแบบตัดสินแล้วใน ADR-022 หัวข้อ "ตั้งค่าในแอปของเจ้าของเครื่อง" (ย้ายทุก `.cmd` เข้าหน้าในแอป กดได้เฉพาะคอมที่รันบอต เก็บแบบเดิม ไม่ทำ service ของ Windows)
- **S5 แยก `store.ts`:** อ่าน `lib/logs.ts`, `lib/transcripts.ts`, `lib/machine.ts`, `cli/machine.ts` ก่อน · การอ่านไฟล์ตอนโหลดที่ด่าน R6 เห็นแล้ว: `lib/auth.ts:67`, `lib/rooms.ts:77`, `lib/infra/paths.ts` · `subagentChoice` (ข้อ 2.3) · ปิดบอตระหว่างอัปเดต
- **S6 Discord:** อ่าน plugin Discord ที่ติดตั้งอยู่ก่อน (ห้ามเปิด `.env`) · `discord-api-types` ตามข้อ 5 · dropdown เลือกเซิร์ฟเวอร์ · คำสั่ง slash ที่ลงทะเบียนต้องเหมือนเดิมทุกไบต์
- **S7a ทะเบียนคำสั่ง:** ย้ายเจ้าของชื่อคำสั่งไป `commands/` แล้วแก้ `SOURCES` ใน `tests/arch/literals-lib.ts`
- **S7b, S7c:** ทางสำรองของรอบ (ข้อ 5) · deploy ระหว่างรอบ · ใช้ตัวลองรอบ (`bun tests/progress-dry-run.ts`) ซึ่งเสียโควตา
- **S8:** อ่านไฟล์ชุดเดียวกับ S5 · ปิดบอต เปิดผ่าน `tests\detached.ps1`
- **S9 หน้าเว็บ:** ด่าน literals ยังไม่อ่านไฟล์ `.html` · `lib/contract/roles.ts` โหลด guard-rules และ `schema/roles` (ด่าน `contractOutside` นับไว้ 1)
- **S10:** TypeScript เข้มงวดทั้งหมด แล้วลบ baseline ทุกไฟล์ใน `tests/arch`
- **G2 guard:** กฎ shell แยกตาม role · ตัดทางสำรองเก่า (`guard.ts:487-498`) · ผู้ตรวจ 1 ตัวดู diff · บอตปิดระหว่างแก้ · อ่าน `guard.ts` และ `tests/guard-test.ts` ทั้งไฟล์ก่อน

## 9. ที่รอ owner (นอกจากในส่วนบนของ HANDOFF)

- เปิดบอตหลัง deploy S3 (ถามตอนนั้น) · ตั้ง tag และเลขรุ่นของ `main` · push `main`
- ของเดิม: ลองของ ADR-019 บนหน้าจริง · บัญชี Claude แยกของบอต · token ของ `ThanDK/game-test` · คำถามใน [PEOPLE](PEOPLE.md) · `/code-review ultra`
