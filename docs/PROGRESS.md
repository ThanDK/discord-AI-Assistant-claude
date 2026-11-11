# งานที่ค้างอยู่ / วิธีทำต่อ (จัดใหม่ 2026-11-10 · v0.6.1 อยู่ใน `main` มี tag แล้ว)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> ไฟล์นี้สั้นโดยตั้งใจ: บอกแค่ว่าค้างที่ไหนและเริ่มตรงไหน · ฉบับยาวก่อนจัดใหม่อยู่ที่ [archive/PROGRESS-until-2026-11-10.md](archive/PROGRESS-until-2026-11-10.md) ตามเดิมทุกตัวอักษร

## ตอนนี้

- **v0.6.1** อยู่ใน `main` และ `develop` (commit เดียวกัน) มี tag `v0.6.1` · ชุดตรวจของ GitHub บน `main` ผ่าน
- 2026-11-11: งานหน้าเว็บ (หน้ากราฟใหม่, layout บนมือถือ, ตัวตรวจหน้าจอ `bun run look`, สไตล์แยกไฟล์) อยู่ใน `main` แล้ว ไม่มีเลขรุ่นใหม่ · รายละเอียด: [ADR-007](ADR-007-ui-rework.md) ท้ายไฟล์ และ [ADR-009](ADR-009-look-check-and-styles.md)
- แอปบนเครื่องจริงรันงานของ 2026-11-11 ครบ (deploy สองครั้งวันนั้น รวมตัวแก้ของ v0.6.1 และ Angular รุ่นย่อยใหม่) · หน้าการใช้งานตรวจกับตัวเลขจริงของบอตแล้ว ([ADR-009](ADR-009-look-check-and-styles.md))
- 2026-11-11 (ช่วงหลัง): เทสต์ครอบคลุมขึ้น CI ตรวจ 15 อย่าง ต้นเหตุที่ CI ช้าถูกแก้ และ `server.ts` ถูกแยกไฟล์ ([ADR-010](ADR-010-test-coverage-and-ci.md), [ADR-011](ADR-011-server-file-split.md)) อยู่ใน `main` (`eae8e64`, PR #11) และแอปจริงรันจาก commit นั้น · การจัด skill และเอกสารใหม่ ([ADR-012](ADR-012-skills-and-docs-for-agents.md)) push เข้า `main` แล้วเช่นกัน ไม่มีโค้ดของแอปในนั้น จึงไม่ได้ deploy ซ้ำ
- 2026-11-11 (ช่วงค่ำ): role Owner ตั้งสิทธิ์ได้ และการให้ role กับคนผ่านด่านเดียวทุกหน้า ([ADR-005](ADR-005-roles-and-angular-web.md) ข้อสุดท้ายของ "ข้อมูลและ service") · ผู้สร้างสั่ง push และ deploy: `main` = `develop` = `8528f28` และแอปจริงรันจาก commit นั้น · ขั้นเตรียมของ `/progress-record` (repo `memory`, token, clone, กฎ git) ทำแล้ว ขั้นถัดไปคือลองกับบอตจริง (เฟส 0): แถว "`/progress-record` ขั้นเตรียม" ใน [HANDOFF](HANDOFF.md)
- 2026-11-11 (คืน): `/progress-record` และ `/status` สร้างแล้ว อยู่บน `develop` (ยังไม่รวมเข้า `main`) แอปจริงรันจาก `78a4e1b` · **รอบที่ 1 บนบอตจริงผ่านครบ** และบอตเผยแพร่หน้า artifact ได้ · งานถัดไปที่ผู้สร้างสั่งให้เขียนเป็นแผน: [HANDOFF-progress-settings.md](HANDOFF-progress-settings.md)
- สิ่งที่เปลี่ยนในแต่ละรุ่นและผลทดสอบ: [VERSIONS](VERSIONS.md) · สถานะและกฎ: [HANDOFF](HANDOFF.md)

## ทำต่อจากตรงไหน

| ใคร | งาน | เริ่มอ่านที่ | ขั้นแรก |
|---|---|---|---|
| ผู้สร้างและ AI ของผู้สร้าง | `/progress-record` และ `/status` | [HANDOFF-progress-settings.md](HANDOFF-progress-settings.md) | เฟส 0 ของไฟล์นั้น (อ่านเอกสารทางการ ลองในตัวลอง ไม่แก้โค้ดของแอป) แล้วถามผู้สร้างครั้งเดียวตามหัวข้อ 8 ของไฟล์นั้น |
| ANKIDUN | ตัวตนและบุคลิกของบอต | [HANDOFF](HANDOFF.md) หัวข้อ "ถึง ANKIDUN" | เขาตัดสินเองว่าจะทำอย่างไร |
| พักไว้ | guard | — | รอผู้สร้างเปิดเรื่อง ห้ามแก้ระหว่างนี้ |

## รอ owner

รายการเต็มอยู่ใน [HANDOFF](HANDOFF.md) §5 · ไม่มี deploy ค้าง (แอปจริงรัน `78a4e1b` จาก `develop`) · บอตเริ่มใหม่เมื่อ 20:07 ของ 2026-11-11 พร้อมขั้นตอนของ `/progress-record` · `develop` ยังไม่รวมเข้า `main` รอคำสั่งผู้สร้าง · คำถามแปดข้อที่รอผู้สร้างตอบครั้งเดียว: หัวข้อ 8 ของ [HANDOFF-progress-settings.md](HANDOFF-progress-settings.md) · ที่รอผู้สร้างตัดสินตอนนี้: ข้อเสนอเรื่องคำใน [GLOSSARY](GLOSSARY.md) และจะให้จัด `bot/CLAUDE.md` กับ skill ของ worker-kit ด้วยหรือไม่ (ADR-012)

## ที่เหลือของแผนใหญ่

[ROADMAP](ROADMAP.md): 2.4 คุมงบ · 2.5 รายงานตามเวลาและความจำระยะยาว · Stage 3 คำสั่งของ director (เริ่มด้วย `/progress-record`) · [FEATURES](FEATURES.md) รวม ✅ 24 · 🟡 20 · ❌ 9 · สิ่งที่ยังขาดทั้งหมดอยู่ใน [GAPS](GAPS.md)
