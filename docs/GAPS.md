# สิ่งที่ยังขาด (อัปเดต 2026-11-04 หลัง P3)

เรียงจากสำคัญมากไปน้อย ข้อที่ **[รอ owner]** ต้องให้ owner ตัดสินใจหรือลงมือเอง

**ปิดแล้วตั้งแต่ v0.4.0**
- ANKIDUN เปิด DM ต่อได้: owner ตัดสินใจคงไว้ "เป็นเพื่อนไว้ใจกัน"
- ด่าน OTP อีเมลเปิดแล้ว
- Graphify ติดตั้งแล้ว
- คำเรียก "นาย": owner ขอคงไว้
- Login with Discord + Funnel: โค้ดเสร็จแล้ว (P1, P3) เหลือ owner ตั้ง secret และเปิด Funnel

## ความปลอดภัย

1. **[รอ owner] login ผ่าน internet ยังเป็นลิงก์ DM** จนกว่าจะตั้ง Client Secret และเปิด Funnel
   - หลังจากนั้นพิจารณาปิด Cloudflare tunnel
2. **ข้อความ "ปิดทั้งหมด (ฉุกเฉิน)" ของ dmPolicy `disabled` ทำให้เข้าใจผิด**
   - plugin ยังส่งปุ่มอนุมัติสิทธิ์และรับการกด แม้ตั้งเป็น disabled ([research](research/settings-catalogue.md) A4.2)
   - ปุ่มฉุกเฉินจริงต้องปิดบอต หรือใช้ `dontAsk`
3. **plugin ลบ key ที่ไม่รู้จักออกจาก access.json ทุกครั้งที่เขียน** ห้ามเก็บข้อมูลของแอปในไฟล์นั้น
4. **ที่อยู่ state ของ plugin หาด้วยกฎ 4 แบบ** (plugin, store.ts, guard.ts, ps1) ต้องรวมเหลือแหล่งเดียว
5. **ALWAYS_DENY ใช้ path ของ `.env` แบบตายตัว** ไม่ตาม state folder
6. **guard ยังแยกคำสั่ง shell ด้วยตัวเอง**
   - ทางที่ลึกกว่าคือให้บอตใช้ git ผ่าน MCP แบบมีโครงสร้าง (เช่น `mcp-server-git`) แล้วปิด Bash ทั้งหมด
   - หรือย้ายบอตไปรันใน WSL2 เพื่อใช้ sandbox ของ Claude Code
5. **ถ้า bun หาไม่เจอหรือ crash ก่อนรันโค้ด guard** Claude Code จะถือว่า "ผ่าน" (exit code ที่ไม่ใช่ 2 = ไม่บล็อก)
   - แก้ใน guard เองไม่ได้ ต้องใช้กฎ deny ของ Claude Code เป็นชั้นสำรอง
6. **บอตอยู่ในโฟลเดอร์เดียวกับ repo ของแอปควบคุม**
   - ห้ามสร้าง `CLAUDE.md` ที่ root ของ repo เพราะบอตจะโหลดเป็นคำสั่ง
   - ทางที่ดีกว่าคือย้าย workspace ของบอตออกไปนอก repo
7. **gh / git ใช้ credential ของ owner** → ควรใช้ fine-grained token เฉพาะ repo โปรเจกต์ ส่งให้บอตตอนเริ่ม
8. **access.json ถูกแก้ทั้งจากแอปและ plugin** ยังมีโอกาสที่การแก้ของฝั่งหนึ่งทับอีกฝั่ง (ไม่มี lock ข้ามโปรเซส)
   - แอปคืนค่า requireMention ทุก 30 วินาที แต่ pending pairing ที่เขียนในช่วงเดียวกันอาจหาย

## ค่าใช้จ่าย

1. **[รอ owner]** ตั้งเพดาน extra usage เป็น 0 ที่ claude.ai → Settings → Usage
2. **@everyone, @here และ role ที่บอตมี ปลุกบอตได้** เพราะ plugin ใช้ `mentions.has`
3. **ไม่มีเพดานข้อความต่อคนต่อชั่วโมง** (plugin ไม่เปิดให้ดักข้อความ)
4. **session ของบอตไม่เคยถูกล้าง** context จึงโตขึ้นเรื่อย ๆ ทำให้ข้อความหลังเงียบไปนานแพงขึ้น
   - ควรมีปุ่ม หรือรีสตาร์ตตามเวลาแบบไม่ส่ง DM
5. **โพสต์แจ้งของแอป ("👂", "⏱️") เป็นข้อความของบอต** ถ้ามีคนตอบกลับจะปลุก Claude
   - ควรเปลี่ยนเป็น reaction หรือแก้ข้อความเดิมแทนการโพสต์ใหม่
6. **ห้องที่ฟังทุกข้อความรวม thread ด้วย** แต่ poller อ่านแค่ห้องหลัก จึงไม่เห็น `/quiet` ที่พิมพ์ใน thread
7. **ไม่มีหน้าแสดงการใช้โควตา**

## ดูแลระบบ (จากงานวิจัย setting)

1. **`logs/` ไม่มีการลบของเก่า** และ `inbox/` ของ plugin (ไฟล์แนบที่โหลดมา) ไม่ถูกล้าง
   - ควรเพิ่ม `logs.retentionDays` / `inbox.retentionDays`
2. **ค่าหลายตัวประกาศซ้ำหลายที่:** port, TTL ของลิงก์, คำสั่ง /active, รายชื่อโมเดล ฯลฯ ([research](research/settings-catalogue.md) B4)
   - ต้องรวมเป็น schema เดียวก่อนทำหน้า admin แบบ schema-driven
3. **ความไม่สอดคล้องที่เจอ** (B5)
   - ps1 ไม่สน `SETTINGS_PORT`
   - `channelPlugin` ไม่มีค่า default
   - `roleDefaults` ใน roles.json ถูกเขียนทับ
   - type ของ Session ไม่มี `'discord-oauth'`
   - audit log ไม่ตาม `SETTINGS_ROOT`
   - topic ไม่จำกัดความยาว

## การใช้งาน / UI

1. **แก้หลายการ์ดพร้อมกัน:** กดบันทึกการ์ดหนึ่งแล้วการ์ดอื่นที่ยังไม่บันทึกหาย
2. **owner 2 คนแก้พร้อมกัน:** ไม่มี ETag → ค่าทับกัน
3. **ไม่มีปุ่มสำรอง/นำเข้า config** (ไฟล์ runtime ไม่อยู่ใน git)
4. **`bot/.claude/settings.json` อยู่ใน git** และมี path ที่ผูกกับเครื่องนี้
   - ควร generate ตอนติดตั้งแทนการ track

## Coordinator (ยังไม่ได้สร้าง)

1. `/progress-record`, `/progress-next` และโปรไฟล์แบ่งงาน dev A/B
2. **Workspace profiles** (สลับ session หลักของบอต เช่นไปทำ Blender) มีแค่แบบร่างใน HANDOFF §6D
   - **ห้ามรัน `graphify install` ที่ root ของ repo** เพราะจะเขียนไฟล์ที่บอตโหลด
3. GitHub MCP แบบ read-only ด้วย token สิทธิ์เฉพาะ repo โปรเจกต์
4. clone repo โปรเจกต์ไว้ใน `bot/repos/` (guard อนุญาต git/gh เฉพาะในนั้น)

## การทดสอบ

1. ยังไม่มี CI (ทุกชุดรันมือบนเครื่องนี้)
2. ทดสอบ hook ของบอตกับ bot session จริงไม่ได้โดยไม่รีสตาร์ตบอต ซึ่งส่ง DM ทุกครั้ง
