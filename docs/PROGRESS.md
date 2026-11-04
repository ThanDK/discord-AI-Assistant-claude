# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-04 หลัง P2 + S1)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> - [HANDOFF.md](HANDOFF.md) คือเอกสารส่งต่อหลัก มีสถานะ งานค้าง กฎ และกับดักครบ
> - skill `project-handoff` กับ `coordinator-working-style` โหลดเองอัตโนมัติ

## สถานะ

- **v0.4.0** deploy แล้ว (tag `v0.4.0`)
- **กำลังทำ v0.5.0** ตาม [ADR-001](ADR-001-login-and-rework.md) (อนุมัติ A) และ [ADR-002](ADR-002-settings-schema-and-workspaces.md) (อนุมัติทั้ง 6 ข้อ 2026-11-04)

| เฟส | สถานะ |
|---|---|
| P1 Login with Discord (OAuth2 + PKCE, oauth4webapi 3.8.8) | ใช้ได้จริงแล้ว (secret ตั้งแล้ว) |
| P3 Tailscale Funnel | เปิดแล้ว `https://sonyae.tail90a0b5.ts.net` (listener 7879 เข้าได้เฉพาะ Discord) · Cloudflare ปิดอยู่ |
| ADR-002 | อนุมัติทั้ง 6 ข้อแล้ว (owner 2026-11-04) · อายุเก็บ audit log 90 วัน deploy แล้ว |
| **P2** Hono 4.13.16 + zod 4.6.7 | **deploy แล้ว** (`1403354`, `dc0ea82`, Hono 4.13.16 ใน `d00946a`) |
| **S1** schema เดียว + migration v5 + `/api/schema`, `/api/settings` | **deploy แล้ว** (`05207ac`) config จริงเป็น v5 + backup |
| แก้ตาม audit v0.5 ในโค้ดที่ P2/S1 แตะ | **deploy แล้ว** (`d00946a`) Hono 4.13.16 (security), body เสีย = 400, แจ้งเตือนไม่มี token, Funnel ตรวจผล + สิทธิ์, regex ชุดย่อย |
| S2 หน้าเว็บจาก schema | ถัดไป (HANDOFF §6.0) |
| S3, W1, W2, C1-C3, H | ยังไม่เริ่ม (ADR-002 ตารางเฟส) |

## owner ต้องทำ

1. ~~ตัดสินใจ 6 ข้อใน ADR-002~~ **อนุมัติทั้งหมดแล้ว** (2026-11-04) · ยังเปิดอยู่: ข้อเสนอเก็บ admin log 365 วัน
2. ยืนยันว่า ANKIDUN (`421631328803356672`) ควรเป็น owner (อยู่ใน `owners` ของ config ตอนนี้)
3. ~~extra usage = 0~~ ไม่ต้องทำ: บัญชีของ owner (Claude Max) ไม่มีตัวเลือก extra usage เมื่อโควตาหมดจะแค่หยุดรอรอบใหม่ (owner ยืนยัน 2026-11-04) 

## ถัดไป (Claude)

ดูลำดับ เงื่อนไขว่าเสร็จ และรายละเอียดทั้งหมดใน [HANDOFF.md §6](HANDOFF.md)

## การทดสอบ

ดู [HANDOFF.md §7](HANDOFF.md)

| ชุด | ผล |
|---|---|
| guard | 50/50 |
| bun test settings (ใหม่) | 90/90 |
| settings-api (ใหม่) | 24/24 |
| staging | 22/22 |
| oauth | 11/11 |
| funnel | 17/17 |
| API บน staging | 50/51 (ข้อ lookup owner ต้องใช้ token จริง) |
| http (ใหม่) | 64/64 |
| shutdown (ใหม่) | 7/7 |
| restart-check | True ทุกบรรทัด ไม่มี DM (deploy 6 ครั้ง) |
