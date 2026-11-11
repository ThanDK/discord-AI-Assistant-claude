# งานที่ค้างอยู่ / วิธีทำต่อ (จัดใหม่ 2026-11-10 · v0.6.1 อยู่ใน `main` มี tag แล้ว)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> ไฟล์นี้สั้นโดยตั้งใจ: บอกแค่ว่าค้างที่ไหนและเริ่มตรงไหน · ฉบับยาวก่อนจัดใหม่อยู่ที่ [archive/PROGRESS-until-2026-11-10.md](archive/PROGRESS-until-2026-11-10.md) ตามเดิมทุกตัวอักษร

## ตอนนี้

- **v0.6.1** อยู่ใน `main` และ `develop` (commit เดียวกัน) มี tag `v0.6.1` · ชุดตรวจของ GitHub บน `main` ผ่าน
- 2026-11-11: งานหน้าเว็บ (หน้ากราฟใหม่, layout บนมือถือ, ตัวตรวจหน้าจอ `bun run look`, สไตล์แยกไฟล์) อยู่ใน `main` แล้ว ไม่มีเลขรุ่นใหม่ · รายละเอียด: [ADR-007](ADR-007-ui-rework.md) ท้ายไฟล์ และ [ADR-009](ADR-009-look-check-and-styles.md)
- แอปบนเครื่องจริงยังรันจาก `2941e61` · ตัวแก้ของ v0.6.1 และ Angular รุ่นย่อยใหม่รอ owner deploy ด้วย `tests\restart-check.ps1`
- สิ่งที่เปลี่ยนในแต่ละรุ่นและผลทดสอบ: [VERSIONS](VERSIONS.md) · สถานะและกฎ: [HANDOFF](HANDOFF.md)

## ทำต่อจากตรงไหน

| ใคร | งาน | เริ่มอ่านที่ | ขั้นแรก |
|---|---|---|---|
| ผู้สร้างและ AI ของผู้สร้าง | `/progress-record` และ `/status` | [HANDOFF-progress-record.md](HANDOFF-progress-record.md) | owner สร้าง repo `memory` กับ token และตอบข้อ D1-D7 แล้วทำเฟส 0 (พิสูจน์กับบอตตัวจริง) ก่อนเขียนโค้ด |
| ANKIDUN | ตัวตนและบุคลิกของบอต | [HANDOFF](HANDOFF.md) หัวข้อ "ถึง ANKIDUN" | เขาตัดสินเองว่าจะทำอย่างไร |
| พักไว้ | ตัวกัน (guard) | — | รอผู้สร้างเปิดเรื่อง ห้ามแก้ระหว่างนี้ |

## รอ owner

รายการเต็มอยู่ใน [HANDOFF](HANDOFF.md) §5 · ข้อแรกคือ deploy

## ที่เหลือของแผนใหญ่

[ROADMAP](ROADMAP.md): 2.4 คุมงบ · 2.5 รายงานตามเวลาและความจำระยะยาว · Stage 3 คำสั่งของ director (เริ่มด้วย `/progress-record`) · [FEATURES](FEATURES.md) รวม ✅ 24 · 🟡 19 · ❌ 9 · สิ่งที่ยังขาดทั้งหมดอยู่ใน [GAPS](GAPS.md)
