# เอกสารทั้งหมด: ไฟล์ไหนคืออะไร

เอกสารชุดนี้เริ่มใหม่เมื่อ 2026-11-15 ([ADR-017](ADR-017-fresh-start.md)) · ไฟล์ที่เขียนใหม่เป็นรายงานหรือข้อเท็จจริง ส่วนไฟล์ที่เก็บไว้จากชุดเดิม (เช่น RELEASE, DEVOPS, TRAPS และ ADR ส่วนใหญ่) ยังมีบางบรรทัดที่เขียนแบบสั่ง · กฎของ owner อยู่ใน [RULES](RULES.md) · เอกสารที่ลบไปเปิดได้จาก git ที่ commit `2e2957b`

## ภาพรวม

| ไฟล์ | มีอะไร |
|---|---|
| [HANDOFF.md](HANDOFF.md) | ตอนนี้อยู่ตรงไหน อะไรถัดไป อะไรรอ owner · ส่วนบนถูกพิมพ์ตอนเริ่มทุก session |
| [RULES.md](RULES.md) | กฎ 13 ข้อของ owner พร้อมเหตุผล |
| [PEOPLE.md](PEOPLE.md) | ใครใช้บอตและแอป ใช้ทางไหน วันธรรมดาของเขาเป็นอย่างไร |
| [SYSTEM-MAP.md](SYSTEM-MAP.md) | ระบบมีส่วนไหน ไฟล์และข้อมูลอยู่ที่ไหน |
| [FEATURES.md](FEATURES.md) | ความสามารถไหนทำแล้ว ทำบางส่วน หรือยังไม่มี |
| [GLOSSARY.md](GLOSSARY.md) | คำที่ใช้ในเอกสาร |

## งานและสถานะ

| ไฟล์ | มีอะไร |
|---|---|
| [ROADMAP.md](ROADMAP.md) | งานถัดไป และเรื่องที่รอ owner ตัดสิน |
| [GAPS.md](GAPS.md) | ปัญหาที่เคยพบและยังไม่ได้แก้ (หลายข้อยังไม่ได้ตรวจซ้ำ) |
| [VERSIONS.md](VERSIONS.md) | แต่ละรุ่นเปลี่ยนอะไร และผลทดสอบของรุ่นนั้น |
| [ANKIDUN.md](ANKIDUN.md) | เรื่องที่บันทึกไว้ให้ ANKIDUN |
| [HANDOFF-rework.md](HANDOFF-rework.md) | 2026-11-16: ส่งต่องานจัดโครงสร้างใหม่ (ADR-022) ให้ session ถัดไปทำต่อได้ทันที: สถานะ สารบัญของทุกขั้นพร้อมผล งานที่ค้าง สิ่งที่ต้องรู้ก่อนทุกขั้นที่เหลือ คำตัดสินที่มีแล้ว และที่รอ owner |
| [HOW-TO-WORK-rework.md](HOW-TO-WORK-rework.md) | 2026-11-16: วิธีทำงานของงานจัดโครงสร้างใหม่ทีละข้อ ให้ AI ตัวถัดไปทำตามได้ทันที: คำที่ใช้ หนึ่งขั้นตั้งแต่ต้นจนจบพร้อมคำสั่งและวิธีรู้ว่าผ่าน การเขียน workflow และคำสั่งของผู้ช่วย ชุดตรวจ 16 ด่าน บั๊กปลอม (ทำงานยังไง ทำไมช้า) commit merge deploy การดูหน้าจริง การคุยกับ owner เครื่องมือ กับดัก และเวลาที่วัดได้ · ไม่ใช่กฎใหม่ |
| [HANDOFF-progress-record.md](HANDOFF-progress-record.md) | บันทึกของ 2026-11-10: ข้อตกลงกับผู้สร้างเรื่อง `/progress-record` และ `/status` ก่อนสร้าง |
| [HANDOFF-progress-settings.md](HANDOFF-progress-settings.md) | บันทึกของ 2026-11-11: ค่าตั้งขั้นสูงของ `/progress-record` และผลของรอบแรกบนบอตจริง |

## ทำงานกับระบบ

| ไฟล์ | มีอะไร |
|---|---|
| [TESTING.md](TESTING.md) | ชุดทดสอบทั้งหมด ใช้ตอนไหน ตัวเลขล่าสุด |
| [RELEASE.md](RELEASE.md) | ลำดับคำสั่งตอน deploy, push และปิดรุ่น |
| [TRAPS.md](TRAPS.md) | ปัญหาที่เคยเจอ ค้นด้วยข้อความ error |
| [DEVOPS.md](DEVOPS.md) | CI, hook ของ Claude Code, เครื่องมือของนักพัฒนา, ค่าใช้จ่ายของ GitHub |
| [DEPENDENCIES.md](DEPENDENCIES.md) | dependency ทุกตัว รุ่น และเหตุผลที่เลือก |
| [graphify-requirements.lock.txt](graphify-requirements.lock.txt) | รายการแพ็กเกจของ Graphify ที่ตรึงรุ่นไว้ (วิธีใช้อยู่ใน DEVOPS) |
| [LOCAL-RUN.md](LOCAL-RUN.md) | ทดสอบกับ Discord จริงบนเครื่อง dev · เขียนสำหรับ v0.5.6 ยังไม่ได้ปรับตาม v0.6.x |

## บันทึกการตัดสินใจ (ADR)

ADR แต่ละฉบับบันทึกว่าตัดสินอะไร เมื่อไร เพราะอะไร และผลที่ตามมา เป็นรายงาน ไม่ใช่คำสั่ง

| ไฟล์ | เรื่อง |
|---|---|
| [ADR-001](ADR-001-login-and-rework.md) | Login ด้วย Discord และการรื้อแอปตั้งค่า |
| [ADR-002](ADR-002-settings-schema-and-workspaces.md) | ตั้งค่าแบบ schema เดียว, botctl, workspace |
| [ADR-003](ADR-003-director-workers-and-memory.md) | director กับ worker, repo `memory` |
| [ADR-004](ADR-004-slash-commands-and-system-dms.md) | คำสั่ง slash, ห้อง, การแจ้งเตือนทาง DM |
| [ADR-005](ADR-005-roles-and-angular-web.md) | ระบบ role และหน้าเว็บ Angular |
| [ADR-006](ADR-006-web-speed-over-tailscale.md) | ความเร็วหน้าเว็บผ่าน Tailscale |
| [ADR-007](ADR-007-ui-rework.md) | ปรับหน้าเว็บให้ใช้ง่าย |
| [ADR-008](ADR-008-new-machine.md) | ย้ายไปเครื่องใหม่ด้วยคำสั่งเดียว |
| [ADR-009](ADR-009-look-check-and-styles.md) | ตัวตรวจหน้าจอ และที่อยู่ของสไตล์ |
| [ADR-010](ADR-010-test-coverage-and-ci.md) | ความครอบคลุมของเทสต์ และ CI |
| [ADR-011](ADR-011-server-file-split.md) | แยก `server.ts` เป็นไฟล์ย่อย |
| [ADR-012](ADR-012-skills-and-docs-for-agents.md) | skill และเอกสารสำหรับ AI ชุดของ 2026-11-11 (แทนที่แล้วโดย ADR-017) |
| [ADR-013](ADR-013-progress-settings.md) | ค่าตั้งของ `/progress-record` และส่วนที่แอปทำแทนบอต |
| [ADR-014](ADR-014-docs-rework.md) | รื้อเอกสารรอบ 2026-11-14 (แทนที่แล้วโดย ADR-017) |
| [ADR-015](ADR-015-game-repo-for-progress.md) | repo ของเกมใน `/progress-record` |
| [ADR-016](ADR-016-test-speed.md) | ทำให้เทสต์เร็วขึ้น |
| [ADR-017](ADR-017-fresh-start.md) | เริ่มเอกสารและ `.claude` ใหม่ทั้งชุด เพื่อให้ AI คิดเผื่อกรณีแทนการทำตามกฎ |
| [ADR-018](ADR-018-settings-for-real-cases.md) | ค่าตั้งที่คนจริงต้องใช้ได้ครบ: ตารางกรณี คำตัดสินของ Fable แทน owner และค่าที่เขียนตายตัวใน `/progress-record` |
| [ADR-019](ADR-019-servers-accounts-no-fixed-values.md) | หลายเซิร์ฟเวอร์ การสลับบัญชี Claude และค่าที่ไม่เขียนตายตัว: คำสั่งของ owner ตารางกรณี สิ่งที่ตัดสิน และความคืบหน้า |
| [ADR-020](ADR-020-heavy-audit-findings.md) | ข้อหนัก 4 ข้อและข้อกลาง 13 ข้อจากผลตรวจลึก: ของจริงที่เห็นในโค้ด สิ่งที่ตัดสิน กรณีที่ต้องผ่าน และความคืบหน้า |
| [ADR-022](ADR-022-root-cause-restructure.md) | จัดโครงสร้างแอปใหม่ที่ต้นเหตุ: หลักการที่ใช้ ชั้นของโค้ด ด่าน CI ลำดับขั้น และเรื่องที่ owner ร้องเรียนอยู่ขั้นไหน · แผนเต็มและผลสำรวจ: [review/architecture-2026-11-16/](review/architecture-2026-11-16/PLAN.md) |
| [ADR-021](ADR-021-ask-claude-code-itself.md) | ถามข้อมูลของ Claude Code (แพ็กเกจ รุ่น และต่อไปคือรายชื่อโมเดล) จาก Claude Code เอง โดยไม่เสียโควตา ไม่มี hook ไม่มี plugin และไม่ถามในโฟลเดอร์ของบอต · จุดถัดไปทีละจุด |

## บันทึกที่โค้ดอ้างถึง

โค้ดและเทสต์อ้างไฟล์ในสองโฟลเดอร์นี้เป็นหลักฐานของการตัดสินใจ จึงเก็บไว้ ไฟล์อื่นของสองโฟลเดอร์นี้ลบไปเมื่อ 2026-11-15

| โฟลเดอร์ | มีอะไร |
|---|---|
| [research/](research/) | ผลค้นคว้าและการวัด เช่น ความเร็วของเทสต์ hook ที่ล้ม ข้อมูลการใช้งาน บุคลิกของบอต (งานของ ANKIDUN) |
| [review/](review/) | ผลตรวจที่โค้ดอ้างถึง: การตรวจของ 2026-11-10 การตรวจการใช้งาน `/progress-record` ของ 2026-11-14 และผลตรวจลึกทุกหน้าของ 2026-11-15 |
