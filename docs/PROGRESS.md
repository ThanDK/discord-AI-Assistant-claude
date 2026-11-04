# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-04 หลัง devlog = ROADMAP 1.1 ส่วน log)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> - [HANDOFF.md](HANDOFF.md) คือเอกสารส่งต่อหลัก มีสถานะ งานค้าง กฎ และกับดักครบ
> - [ROADMAP.md](ROADMAP.md) คือลำดับงานที่ตกลงแล้ว · [VISION.md](VISION.md) คือเป้าหมาย
> - [FEATURES.md](FEATURES.md) คือความสามารถทั้งหมด ทำแล้ว / บางส่วน / ยังขาด · หน้าสรุปแบบเว็บ: https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy
> - skill `project-handoff` กับ `coordinator-working-style` โหลดเองอัตโนมัติ

## สถานะ

- **v0.4.0** deploy แล้ว (tag `v0.4.0`) · **กำลังทำ v0.5.0** = ROADMAP Stage 0-1
- **ตำแหน่งตอนนี้:** 0.2 เสร็จ (`3f7ea79`) · 0.3/0.4 รอ owner · **1.1 ส่วน log เสร็จ** (devlog deploy แล้ว) · ต่อไป 1.1 ส่วนที่เหลือ: supervisor + release copy
- บอต **ปิดอยู่** (เปิดได้เมื่อ owner อนุมัติ การเปิดส่ง DM) · GitHub มีถึง `9084f3e` push ต้องได้ "yes" จาก owner

| งาน | สถานะ |
|---|---|
| P1 Login with Discord · P3 Funnel | ใช้ได้จริง (local + จากข้างนอก, IP จริงใน log) · Funnel เปิด, Cloudflare ปิด |
| ADR-002 | อนุมัติทั้ง 6 ข้อ (`dd1beb9`) · admin log 365 วัน ไม่อนุมัติ |
| P2 Hono + S1 schema + แก้ตาม audit | deploy แล้ว (`1403354`, `dc0ea82`, `05207ac`, `d00946a`) |
| DevOps (CI, scan, toolchain) | commit + push แล้ว (`f92a7bf`) |
| audit v0.5 กลุ่ม 1 | เสร็จ (`df91f2d`, `5daba5d`, `e0fce5e`) ยกเว้น guard attack อิสระ → `/code-review ultra` ของ owner |
| S2 หน้าเว็บจาก schema | deploy แล้ว (`28f3de5`, `bf4a968`) **รอ owner ดู UI** (ROADMAP 0.3) |
| VISION + ROADMAP | owner ยืนยันแล้ว (`7cec3d4`, `bbb0a69`, `962b200`, `89b8efc`) |
| 0.1 delta audit | เสร็จ (`331e9ef`): 0 high, 6 medium |
| **0.2 must-fix** (SETTINGS-3/4/5, FRONTEND-1, OPS-1, ข้อความที่อ้างเกินจริง) | **กำลังทำ** |
| 1.1 ส่วน log: devlog + โหมด debug ของ owner + เก็บ stdout/stderr | **เสร็จ deploy แล้ว** (2026-11-04) · เหลือ supervisor + release copy |
| Stage 1 ส่วนที่เหลือ (S3, W1, W2, C1, release, `/code-review ultra`) | ยังไม่เริ่ม |

## owner ต้องทำ

ดู [HANDOFF.md §5](HANDOFF.md) (ดู UI, ตอบ yes ให้ push, ยืนยันแพ็กเกจ Max, 2FA, อัปเดต git, `core.hooksPath`, ตั้งค่า GitHub, ล็อกสิทธิ์โฟลเดอร์, `/code-review ultra` ตอนปิด v0.5)

## ถัดไป (Claude)

ทำตาม [ROADMAP.md](ROADMAP.md) · รายละเอียดและเงื่อนไขว่าเสร็จใน [HANDOFF.md §6](HANDOFF.md)

## การทดสอบ

ดู [HANDOFF.md §7](HANDOFF.md) · ผลล่าสุด (2026-11-04, devlog)

| ชุด | ผล |
|---|---|
| `scripts\ci\checks.ps1` | 6/6 |
| guard | 126 |
| bun test settings | 312/312 |
| settings-api | 32/32 |
| staging | 23/23 |
| oauth | 11/11 |
| funnel | 18/18 |
| API บน staging | 50/51 (ข้อ lookup owner ต้องใช้ token จริง) |
| http | 64/64 |
| shutdown | 10/10 |
| launcher (Start-Clean เก็บ output) | 5/5 |
| scan (OSV + gitleaks) | สะอาด |
| restart-check | deploy devlog: สคริปต์ค้างใน launcher เดิม (แก้แล้ว) · ตรวจหลังแอปขึ้น 7/7 True ไม่มี DM |
