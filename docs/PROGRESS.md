# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-04 หลัง P3)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> - [HANDOFF.md](HANDOFF.md) คือเอกสารส่งต่อหลัก มีสถานะ งานค้าง กฎ และกับดักครบ
> - skill `project-handoff` กับ `coordinator-working-style` โหลดเองอัตโนมัติ

## สถานะ

- **v0.4.0** deploy แล้ว (tag `v0.4.0`)
- **กำลังทำ v0.5.0** ตาม [ADR-001](ADR-001-login-and-rework.md) (อนุมัติทางเลือก A แล้ว)

| เฟส | สถานะ |
|---|---|
| P1 Login with Discord (OAuth2 + PKCE, oauth4webapi 3.8.8) | deploy แล้ว ปุ่มยังซ่อน รอ owner ตั้ง Client Secret |
| P3 Tailscale Funnel | deploy แล้ว (`12c7b1b`) แยก listener 7879 ซึ่งเข้าได้เฉพาะ Login with Discord รอ owner เปิด Funnel |
| วิจัย setting เชิงลึก | catalogue ของ plugin + แอปเสร็จ ([research/settings-catalogue.md](research/settings-catalogue.md)) |
| P2 Hono + zod, schema-driven panel, workspace profiles, P4 | ยังไม่เริ่ม (แผนอยู่ใน HANDOFF §6) |

## owner ต้องทำ

1. Discord Developer Portal → OAuth2 → Redirects → เพิ่ม
   - `http://localhost:7878/auth/discord/callback`
   - `https://sonyae.tail90a0b5.ts.net/auth/discord/callback`
2. ดับเบิลคลิก `setup-discord-login.cmd` แล้ววาง Client Secret
3. เปิด `http://localhost:7878` → ออกจากระบบ → "เข้าสู่ระบบด้วย Discord" → แจ้งผล
4. หน้า การเข้าถึง → เปิด Funnel → ลองเข้าจากมือถือโดยปิด Wi-Fi
5. ตั้งเพดาน extra usage = 0 ที่ claude.ai → Settings → Usage

## ถัดไป (Claude)

ดูลำดับ เงื่อนไขว่าเสร็จ และรายละเอียดทั้งหมดใน [HANDOFF.md §6](HANDOFF.md)

## การทดสอบ

ดู [HANDOFF.md §7](HANDOFF.md)

| ชุด | ผล |
|---|---|
| guard | 50/50 |
| staging | 22/22 |
| oauth | 11/11 |
| funnel | 17/17 |
| API บน staging | 45/51 (6 ข้อต้องใช้ token จริง) |
| restart-check | True ทุกบรรทัด |
