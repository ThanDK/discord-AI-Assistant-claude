# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-04 หลัง delta audit `331e9ef`)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> - [HANDOFF.md](HANDOFF.md) คือเอกสารส่งต่อหลัก มีสถานะ งานค้าง กฎ และกับดักครบ
> - [ROADMAP.md](ROADMAP.md) คือลำดับงานที่ตกลงแล้ว · [VISION.md](VISION.md) คือเป้าหมาย
> - skill `project-handoff` กับ `coordinator-working-style` โหลดเองอัตโนมัติ

## สถานะ

- **v0.4.0** deploy แล้ว (tag `v0.4.0`) · **กำลังทำ v0.5.0** = ROADMAP Stage 0-1
- **ตำแหน่งตอนนี้: ROADMAP ขั้น 0.2** (แก้ข้อ must-fix ของ delta audit กำลังรัน ยังไม่ commit)
- บอต **ปิดอยู่** ห้ามเปิดจนกว่า 0.2 จะ commit + deploy · GitHub มีถึง `f92a7bf` push ต้องได้ "yes" จาก owner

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
| Stage 1 (release copy, S3, W1, W2, C1, release, `/code-review ultra`) | ยังไม่เริ่ม |

## owner ต้องทำ

ดู [HANDOFF.md §5](HANDOFF.md) (ดู UI, ตอบ yes ให้ push, ยืนยันแพ็กเกจ Max, 2FA, อัปเดต git, `core.hooksPath`, ตั้งค่า GitHub, ล็อกสิทธิ์โฟลเดอร์, `/code-review ultra` ตอนปิด v0.5)

## ถัดไป (Claude)

ทำตาม [ROADMAP.md](ROADMAP.md) · รายละเอียดและเงื่อนไขว่าเสร็จใน [HANDOFF.md §6](HANDOFF.md)

## การทดสอบ

ดู [HANDOFF.md §7](HANDOFF.md) · ผลล่าสุดที่รู้ (2026-11-04) **จะเปลี่ยนหลัง 0.2**

| ชุด | ผล |
|---|---|
| `scripts\ci\checks.ps1` | 6/6 |
| guard | 126 |
| bun test settings | 263+ |
| settings-api | 24/24 |
| staging | 23/23 |
| oauth | 11/11 |
| funnel | 18/18 |
| API บน staging | 50/51 (ข้อ lookup owner ต้องใช้ token จริง) |
| http | 64/64 |
| shutdown | 7/7 |
| scan (OSV + gitleaks) | สะอาด |
| restart-check | True ทุกบรรทัด ไม่มี DM |
