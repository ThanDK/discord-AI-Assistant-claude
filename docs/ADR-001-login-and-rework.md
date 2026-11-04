# ADR-001: Login ด้วย Discord จริง + rework แอปตั้งค่า

- สถานะ: **อนุมัติทางเลือก A** (owner, 2026-11-04) · P1 Login with Discord เสร็จแล้ว (commit 39a371a) และใช้งานจริงแล้ว (owner ตั้ง Client Secret + ลงทะเบียน redirect แล้ว) · P2 Hono เสร็จ (`1403354`) · P3 Tailscale Funnel เสร็จ (`12c7b1b`, Cloudflare ปิดแล้ว) · rework ส่วนที่เหลือต่อใน [ADR-002](ADR-002-settings-schema-and-workspaces.md) (S1/S2 deploy แล้ว)
- ผู้ขอ: owner ("ไม่ควรมานั่งก๊อบไอดีใส่ ล็อกอินด้วย discord จริงๆ", "rework app setting web")

## ปัญหา

- **login ปัจจุบัน:** พิมพ์ชื่อหรือ ID แล้วรับลิงก์ใช้ครั้งเดียวทาง DM เป็นระบบที่เราเขียนเองทั้งหมด
  - ลิงก์ไปอยู่ใน DM ที่บอตอ่านได้ (ตอนนี้ guard กันการส่งต่อไว้แล้ว แต่ต้นเหตุยังอยู่)
- **แอปตั้งค่า:** ส่วนรักษาความปลอดภัยยังเป็นโค้ดเขียนเองหลายชิ้น (router, cookie, CSRF, rate limit) รีวิวรอบนี้เจอปัญหาในแอปมากที่สุด
- **ข้อจำกัดของ Discord OAuth2:** ต้องลงทะเบียน redirect URI แบบตรงตัว แต่ Quick Tunnel เปลี่ยน URL ทุกครั้งที่เริ่มใหม่ **จึงทำ OAuth จริงบน Quick Tunnel ไม่ได้**

## ทางเลือก

| | ทางเลือก | ใครยืนยันตัวตน | ค่าใช้จ่าย | ข้อเสีย |
|---|---|---|---|---|
| **A (แนะนำ)** | **Tailscale Funnel** (URL https คงที่ `*.ts.net`) + **Discord OAuth2 + PKCE** ผ่านไลบรารี `oauth4webapi` (panva) | **Discord** (บัญชีจริง + 2FA ของคนนั้น); แอปตรวจแค่ว่า user ID อยู่ในรายชื่อ owner | ฟรี (Tailscale Personal, ไม่ใช้เชิงพาณิชย์) ~~ต้องยืนยันว่าแผนฟรีใช้ Funnel ได้~~ Funnel เปิดใช้อยู่แล้วบน tailnet ของ owner (P3) | owner ต้องสมัคร Tailscale + ลงบนคอมนี้ + เพิ่ม redirect URI ใน Developer Portal |
| B | Quick Tunnel + หน้า relay บน GitHub Pages ที่ส่งต่อ code ไปยัง URL ปัจจุบัน | Discord | ฟรี ไม่ต้องสมัครอะไรเพิ่ม | ไม่ใช่รูปแบบมาตรฐาน มีหน้า redirect ที่ต้องดูแลเอง (ขัดกับหลัก "ไม่เขียนระบบความปลอดภัยเอง") |
| C | คงลิงก์ DM ไว้ + เปิดด่าน OTP อีเมลของ Cloudflare (มีใน v0.4.0 แล้ว) | Cloudflare (อีเมล) + Discord DM | ฟรี | ยังต้องพิมพ์ชื่อ ไม่ใช่ "Login with Discord" |

ไลบรารี: Arctic เลิกพัฒนาไปแล้ว (ก.ค. 2026) จึงเลือก `oauth4webapi` ซึ่งยังดูแลอยู่ ไม่มี dependency และใช้กับ Bun ได้

## แบบที่แนะนำ (A) เมื่อ owner อนุมัติ

**การ login**
1. แอป bind ที่ `127.0.0.1` เหมือนเดิม และใช้ `tailscale funnel` เป็นทางเข้าจาก internet แทน cloudflared
2. ปุ่ม **"Login with Discord"**
   - authorization code + PKCE (S256), scope `identify` เท่านั้น
   - state และ verifier ผูกกับ cookie ชั่วคราว (HttpOnly, SameSite=Lax, อายุ 10 นาที)
3. callback รับ code แล้วแลก token
   - ถ้า Discord เปิด public client ได้ ใช้ PKCE อย่างเดียว ไม่ต้องมี secret
   - ถ้าไม่ได้ เก็บ client secret ใน `.local/` (ACL ให้เฉพาะ owner)
   - แอปเรียก `/users/@me` ได้ user ID แล้วตรวจกับ `owners` ก่อนออก session
   - access token ไม่เก็บไว้
4. **ทางเข้าแบบ local:** ใช้ key บนเครื่องได้เหมือนเดิม และแยก listener ระหว่าง local กับ public เพื่อให้ความเชื่อใจมาจาก socket ไม่ใช่จาก header

**ส่วนที่เปลี่ยนเป็นของสำเร็จรูป**
- router + secure headers → **Hono** (CSRF ยังเป็นของเรา: `csrf()` ของ Hono ตรวจเฉพาะ content type แบบฟอร์ม ดู ADR-002 §5)
- validation → **zod**
- OAuth → **oauth4webapi**
- ทั้งหมด pin เวอร์ชันและตรวจ diff ทุกครั้งที่อัปเดต

**หน้าเว็บ**
- คงแบบไม่ต้อง build
- แยก `app.js` (ตอนนั้น 1,288 บรรทัด) ออกเป็นโมดูล: ทำแล้วใน S2 (`bf4a968`, `public/js/`)
- state กลางจุดเดียว
- ฟอร์มรู้ว่ามีการแก้ที่ยังไม่บันทึก

**การทดสอบ**
- ใช้ `bun test` + staging + guard-test เหมือนเดิม
- เพิ่มเทสต์ OAuth แบบ mock

## สิ่งที่ owner ต้องทำ (Claude ทำแทนไม่ได้)

**ทำแล้ว (2026-11-04):** ติดตั้ง Tailscale + เปิด Funnel, เพิ่ม redirect, ตั้ง Client Secret (HANDOFF §5)

1. สมัคร Tailscale และติดตั้งบนคอมเครื่องนี้ (`winget install Tailscale.Tailscale`) แล้วเปิด Funnel ใน admin console
2. ใน Discord Developer Portal → OAuth2:
   - เพิ่ม redirect `https://<เครื่อง>.<tailnet>.ts.net/auth/discord/callback`
   - เปิด Public Client (ถ้ามี) หรือส่ง client secret ผ่าน `setup-token.cmd` รุ่นใหม่
3. ยืนยันว่ายอมรับเงื่อนไขของ Tailscale เอง

## ผลที่ตามมา

- **ข้อดี**
  - ไม่ต้องพิมพ์ ID อีก
  - ตัวตนยืนยันโดย Discord
  - URL คงที่ จึงไม่มี DM แจ้งที่อยู่ใหม่ และไม่ต้องมีระบบ "แจ้ง URL"
  - โค้ดความปลอดภัยที่เขียนเองลดลงมาก
- **ข้อเสีย**
  - เพิ่มบริการภายนอกหนึ่งตัว (Tailscale)
  - Funnel ยังเป็นสถานะ beta
  - ทางเข้าเปลี่ยนจาก Cloudflare เป็น Tailscale

แหล่งอ้างอิง:
- [Arctic deprecation](https://github.com/pilcrowonpaper/arctic)
- [arcticjs.dev](https://arcticjs.dev/)
- [Tailscale plans](https://tailscale.com/plans/)
- [Tailscale Serve / Funnel](https://tailscale.com/kb/1312/serve)
- ข้อมูลเรื่อง PKCE + Public Client ของ Discord ยังมาจากแหล่งรอง ([rollout.com](https://rollout.com/integration-guides/discord/how-to-build-a-public-discord-integration-building-the-auth-flow), [pub.dev discord_oauth2](https://pub.dev/packages/discord_oauth2)) → P1 จึงใช้ client secret (`ClientSecretBasic`, เก็บใน `.local/`) + PKCE S256 และทดสอบกับ Discord จริงแล้ว (`1169d67`) · ยังไม่ได้ยืนยันว่า public client ใช้ได้ (HANDOFF §10.7)
