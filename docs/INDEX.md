# สารบัญเอกสาร: ไฟล์ไหนคืออะไร และเปิดเมื่อไร

ไฟล์เดียวที่บอกว่าเอกสารแต่ละไฟล์ใน `docs/` มีอะไร และ **เมื่อไรควรเปิด** · [HANDOFF.md](HANDOFF.md) คือไฟล์ที่อ่านทุก session ไฟล์อื่นเปิดเมื่อเข้าเงื่อนไขในตารางนี้ · เพิ่มเอกสารใหม่ต้องเพิ่มแถวที่นี่ (`tests/tools/docs.test.ts` ตรวจ) · คำที่ใช้ในเอกสาร: [GLOSSARY.md](GLOSSARY.md)

## อ่านทุก session

| ไฟล์ | มีอะไร |
|---|---|
| [HANDOFF.md](HANDOFF.md) | ตอนนี้อยู่ตรงไหน ใครทำอะไรต่อ อะไรรอ owner (ส่วนบนถูกพิมพ์ตอนเริ่ม session) · ท้ายไฟล์บอกว่าเลขหัวข้อของฉบับเก่าไปอยู่ที่ไหน |

## กฎและวิธีทำงาน

| ไฟล์ | เปิดเมื่อ |
|---|---|
| [RULES.md](RULES.md) | ต้องรู้เหตุผลหรือขอบเขตของกฎข้อหนึ่งก่อนลงมือ · owner เปลี่ยนกฎ |
| [WORKING.md](WORKING.md) | ก่อนแก้โค้ด ติดตั้ง ตรวจ หรือสืบหา · ต้องรู้ว่าเมื่อไรคุยแผนก่อน เมื่อไรทำเลย และเมื่อไรควรแย้ง |
| [PEOPLE.md](PEOPLE.md) | จะออกแบบหรือแก้สิ่งที่คนเห็น · ก่อนบอกว่างานที่คนเห็นเสร็จ |
| [WRITING.md](WRITING.md) | จะเขียนหรือแก้เอกสาร skill ข้อความตอนเริ่ม session หรือโน้ตความจำ · จะตัดสินว่าคำติข้อหนึ่งควรเป็นกฎไหม |
| [FEEDBACK.md](FEEDBACK.md) | owner ติหรือชม (เพิ่มหนึ่งแถว) · ทบทวน session |

## งานและสถานะ

| ไฟล์ | เปิดเมื่อ |
|---|---|
| [ROADMAP.md](ROADMAP.md) | จะเลือกงานชิ้นต่อไป หรือเจอเลขอ้างอิงเช่น "ROADMAP 1.6" |
| [FEATURES.md](FEATURES.md) | อยากรู้ว่าความสามารถไหนทำแล้ว ทำบางส่วน หรือยังขาด |
| [GAPS.md](GAPS.md) | ก่อนบอกว่าส่วนไหน "ครบ" · เจอสิ่งที่ขาดหรือเลื่อนไว้ · ไฟล์นี้เป็นรายการหมวด แต่ละหมวดอยู่ใน [gaps/](gaps/) เปิดเฉพาะหมวดของเรื่องที่ทำ |
| [VERSIONS.md](VERSIONS.md) | อยากรู้ว่ารุ่นไหนเปลี่ยนอะไร และผลทดสอบจริงของรุ่นนั้น |
| [ANKIDUN.md](ANKIDUN.md) | session นี้เป็นของ ANKIDUN หรือจะบันทึกการตัดสินใจที่กระทบงานของเขา |
| [HANDOFF-progress-record.md](HANDOFF-progress-record.md) | รับงาน `/progress-record` หรือ `/status` (อ่านไฟล์นั้นให้จบก่อนแตะอะไร) |
| [HANDOFF-progress-settings.md](HANDOFF-progress-settings.md) | รับงานขั้นถัดไปของ `/progress-record`: ค่าตั้งขั้นสูง (โมเดล เครื่องมือ advisor repo ของเกม), อ่านห้องแบบฟอรัม, ลดการเขียนซ้ำ, คำสั่ง `/` จริง · มีผลของรอบแรกบนบอตจริง |
| [VISION.md](VISION.md) | ต้องตัดสินว่างานชิ้นหนึ่งเข้ากับเป้าหมายของโปรเจกต์หรือไม่ |

## อ้างอิงระหว่างทำงาน

| ไฟล์ | เปิดเมื่อ |
|---|---|
| [SYSTEM-MAP.md](SYSTEM-MAP.md) | จะแก้ส่วนที่ยังไม่รู้จัก · ต้องรู้ว่าไฟล์หรือข้อมูลอยู่ที่ไหน · ต้องตัดสินว่าข้อมูลจากทางไหนเชื่อได้ |
| [TESTING.md](TESTING.md) | ก่อนรันหรือเพิ่มเทสต์ · ก่อน deploy · ก่อนบอกว่างานผ่าน |
| [RELEASE.md](RELEASE.md) | จะปิดรุ่น deploy หรือ push ของรุ่น: ลำดับคำสั่งทั้งหมด |
| [TRAPS.md](TRAPS.md) | สิ่งที่ทำล้มแบบอธิบายไม่ได้ · ใช้เครื่องมือตัวหนึ่งเป็นครั้งแรกใน session · ค้นด้วยคำ |
| [DEVOPS.md](DEVOPS.md) | จะแก้ CI, hook ของ Claude Code หรือเครื่องมือของนักพัฒนา |
| [DEPENDENCIES.md](DEPENDENCIES.md) | จะเพิ่ม อัปเดต หรือเอา dependency ออก |
| [graphify-requirements.lock.txt](graphify-requirements.lock.txt) | จะติดตั้งหรืออัปเดต Graphify: รายการแพ็กเกจที่ตรึงรุ่นไว้ (วิธีใช้อยู่ใน DEVOPS.md) |
| [RESEARCH.md](RESEARCH.md) | คิดจะเขียนของเองแทนเครื่องมือสำเร็จรูป: ดูก่อนว่าเคยประเมินตัวไหนไว้ |
| [LOCAL-RUN.md](LOCAL-RUN.md) | จะทดสอบกับ Discord จริงบนเครื่อง dev · **เขียนสำหรับ v0.5.6 ยังไม่ได้ปรับตาม v0.6.x และยังไม่เคยรันจริง** |
| [PRODUCTION-CHECK.md](PRODUCTION-CHECK.md) | จะตรวจงานที่รับมาจาก ANKIDUN บนเครื่องจริง · **เขียนสำหรับ v0.5.6 ยังไม่ได้ปรับตาม v0.6.x** |

## บันทึกการตัดสินใจ (ADR)

เปิดไฟล์ของเรื่องที่จะแตะ · ADR คือบันทึกของวันที่ตัดสิน: เพิ่มผลที่ตามมาได้ แต่ไม่แก้เหตุผลเดิม

| ไฟล์ | ตัดสินเรื่องอะไร | เปิดเมื่อจะแตะ |
|---|---|---|
| [ADR-001](ADR-001-login-and-rework.md) | Login ด้วย Discord จริง และ rework แอปตั้งค่า | การล็อกอิน OAuth session |
| [ADR-002](ADR-002-settings-schema-and-workspaces.md) | ตั้งค่าแบบ schema เดียว, botctl, workspace | เพิ่ม setting · การสลับหรือย้าย workspace |
| [ADR-003](ADR-003-director-workers-and-memory.md) | ช่องทาง director กับ worker, repo `memory` | director, worker kit, repo memory |
| [ADR-004](ADR-004-slash-commands-and-system-dms.md) | คำสั่ง slash, ห้องที่ปิดจริง, การแจ้งเตือนทาง DM | `/on` `/off` `/clear`, ห้อง, ข้อความระบบใน DM |
| [ADR-005](ADR-005-roles-and-angular-web.md) | ระบบ role, การ์ดที่มีชื่อ, หน้าเว็บ Angular | role, สิทธิ์ของ guard, โครงของหน้าเว็บ |
| [ADR-006](ADR-006-web-speed-over-tailscale.md) | ความเร็วหน้าเว็บผ่าน Tailscale | ขนาดไฟล์หน้าเว็บ การจำไฟล์ การบีบอัด |
| [ADR-007](ADR-007-ui-rework.md) | ปรับหน้าเว็บให้ใช้ง่ายและอ่านง่าย | หน้าตาและข้อความของหน้าเว็บ |
| [ADR-008](ADR-008-new-machine.md) | ย้ายไปเครื่องใหม่ด้วยคำสั่งเดียว | การย้ายเครื่อง ไฟล์ส่งออกและนำเข้า |
| [ADR-009](ADR-009-look-check-and-styles.md) | ตัวตรวจหน้าจอ และที่อยู่ของสไตล์ | `bun run look`, ไฟล์สไตล์ |
| [ADR-010](ADR-010-test-coverage-and-ci.md) | ทดสอบให้ครบทุกส่วน และ CI | เทสต์, ด่านความครอบคลุม, `checks.ps1`, CI |
| [ADR-011](ADR-011-server-file-split.md) | แยก `server.ts` เป็นไฟล์ย่อย | `server.ts`, `routes/`, `lib/people.ts` |
| [ADR-012](ADR-012-skills-and-docs-for-agents.md) | จัด skill และเอกสารให้ AI ใช้จริง | skill, ข้อความตอนเริ่ม session, โครงของเอกสาร |
| [ADR-013](ADR-013-progress-settings.md) | ค่าตั้งของ `/progress-record` และส่วนที่แอปทำแทนบอต | จะแก้ `/progress-record`, ไฟล์ที่แอปวางให้บอต, repo ของเกม, ห้องที่อ่านทุกรอบ หรือที่ปรึกษา (advisor) ของบอต · มีตารางกรณีที่คิดเผื่อและสิ่งที่วัดได้ |
| [ADR-014](ADR-014-docs-rework.md) | รื้อเอกสารและ skill แบบลงตรง (2026-11-14) | โครงของเอกสาร ชุด skill สิ่งที่ยังไม่ได้เขียนใหม่ |
| [ADR-015](ADR-015-game-repo-for-progress.md) | repo ของเกมใน `/progress-record`: แอปดึง บอตอ่านเอกสารกับ asset ไม่อ่านโค้ด `memory` เก็บทะเบียน asset (2026-11-14 ตกลงแล้ว ยังไม่ได้สร้าง) | จะแก้การดึง repo ของเกม ใบสรุปของ repo ทะเบียน asset หรือขั้น 2 และ 4 ของขั้นตอนของบอต · มีลำดับการสร้าง |

## บันทึกของอดีต (เปิดเมื่อต้องใช้เท่านั้น)

| โฟลเดอร์ | มีอะไร |
|---|---|
| [archive/](archive/) | ของที่ย้ายออกจาก HANDOFF, PROGRESS และ ROADMAP รวม HANDOFF และ PROGRESS ฉบับก่อน 2026-11-14 ทั้งไฟล์: ไม่ใช่สถานะปัจจุบัน |
| [research/](research/) | งานค้นคว้าแยกตามเรื่อง · งานค้นคว้าใหม่เขียนที่นี่เป็น `research/<เรื่อง>.md` · บุคลิกของบอต (งานของ ANKIDUN): [research/bot-persona.md](research/bot-persona.md) |
| [review/](review/) | ผลตรวจใหญ่ของแต่ละรุ่นและสถานะของแต่ละข้อ |
