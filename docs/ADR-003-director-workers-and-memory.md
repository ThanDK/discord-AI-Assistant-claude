# ADR-003: ช่องทาง director ↔ worker, repo `memory` และหน้า admin ของ director

- สถานะ: **ตัดสินใจหลักแล้ว** (ANKIDUN `421631328803356672` ในฐานะ owner, 2026-11-04) · รายละเอียดการออกแบบเขียนเพิ่มใน ROADMAP 2.1 โดยต้องไม่ขัดกับข้อที่ตัดสินแล้วด้านล่าง · **แก้เพิ่ม 2026-11-05:** หน้า admin ลดลง ดูหัวข้อ "หน้า admin หลังการลดหน้าเว็บ"
- ต่อจาก [VISION.md](VISION.md) (software house ที่ director คือ Claude) และ [ADR-002](ADR-002-settings-schema-and-workspaces.md)
- ข้อจำกัดเดิมที่ยังใช้: ทุกอย่างรันบน Claude Max (ไม่มี API key ที่คิดต่อ token) · ห้ามมีพอร์ตของ worker เปิดสู่ internet · บอต token เดียวห้ามเปิด gateway ซ้อน (ข้อยกเว้นเดียว: การเชื่อมต่อคำสั่งของแอปตั้งค่าแบบ intents 0 ซึ่งไม่รับข้อความและไม่มี Claude อยู่หลังมัน จึงไม่มีอะไรให้ตอบซ้ำ, [ADR-004](ADR-004-slash-commands-and-system-dms.md))

## การตัดสินใจของ owner

| # | เรื่อง | ตัดสินแล้ว | เหตุผล / ผลที่ตามมา |
|---|---|---|---|
| 1 | ช่องทาง director → worker | **GitHub Issues ใน repo `ThanDK/memory`** เป็นคิวงาน · worker ตอบด้วย comment และ commit | ฟรี มีบันทึกทุกขั้น ไม่เปิดพอร์ต ทำงานได้แม้เครื่อง dev ออฟไลน์ · ช้ากว่าแบบ real-time · ไม่เลือกห้อง Discord ต่อ worker (worker ใช้ token บอตร่วมไม่ได้ และข้อความ Discord อาจมี prompt injection) และไม่เลือก tailnet ตรง (ต้องเปิดพอร์ตบนเครื่อง dev ทุกเครื่อง) |
| 2 | ที่อยู่ repo `memory` | **`ThanDK/memory`** (private) | คนสร้างสร้าง repo + fine-grained token (contents read/write เฉพาะ repo นี้) แล้วใส่ token ผ่านสคริปต์บนเครื่อง production เอง · ระหว่างพัฒนาใช้ bare repo ทดสอบบนเครื่อง ชื่อ repo เป็น setting ไม่ hard-code |
| 3 | worker รับงานอย่างไร | **dev สั่งเองด้วยคำสั่งใน Claude Code ของตัวเอง** (ชื่อชั่วคราว `/director-inbox`) แสดงงานที่เปิดอยู่ของ worker นั้น แล้ว dev เลือกว่าจะรันงานไหน | ไม่มีอะไรรันบนเครื่อง dev โดยไม่มีคนเห็น ไม่กินโควตาเบื้องหลัง · ไม่เลือก polling อัตโนมัติ (ทำตามข้อความใน Issue โดยไม่มีคนดู = เสี่ยง prompt injection) |
| 4 | ผลงานของ worker (ข้อความ + รูป) | **commit ลง `ThanDK/memory` ที่ `reports/<task>/`** แล้วลิงก์ใน Issue · director ส่งต่อเข้า Discord | ถาวร ตรวจย้อนได้ ผ่าน gitleaks · มีเพดานขนาดต่อไฟล์ (ค่าเริ่มต้น 5 MB ต่อรูป, เป็น setting) · plugin Discord ส่งได้ไม่เกิน 25 MiB / 10 ไฟล์ต่อข้อความ |
| 5 | หน้า "Claude account" | **แสดงอย่างเดียวก่อน** (บัญชีและแพ็กเกจที่บอตใช้) | การสลับบัญชี (`CLAUDE_CONFIG_DIR` ต่อโปรไฟล์) รอจนตรวจกับเอกสารทางการและทดสอบด้วยการรีสตาร์ตบอตจริงบนเครื่อง production · **2026-11-05:** ไม่มีหน้าของตัวเองแล้ว เหลือคำเตือนในหน้าภาพรวมเฉพาะเมื่อมีปัญหาหรือตรวจไม่ได้ |
| 6 | ไอเดียจาก OpenClaw ที่ทำใน Stage 2 (ROADMAP 2.5) | **รายงานตามเวลา** และ **ความจำระยะยาวใน repo `memory`** · ไม่ทำแอปแชตอื่นใน Stage 2 | ทั้งสองอย่างใช้ช่องทางที่ตัดสินแล้วในข้อ 1-2 ได้เลย |
| 7 | รายงานตามเวลาไปที่ไหน | **ห้องเดียวที่ owner เลือกในแอปตั้งค่า** · สร้างแบบ **ปิดเป็นค่าเริ่มต้น** | ไม่ส่ง DM ทุกวัน (owner ขอให้ DM น้อยที่สุด) · การเปิดใช้ = โพสต์ใน Discord จึงต้องเป็นการกดของ owner |

## สิ่งที่ยังต้องออกแบบใน ROADMAP 2.1 (ไม่ต้องรอ owner ถ้าไม่ขัดตารางด้านบน)

- รูปแบบ Issue ของงาน: label ต่อ worker (`worker:a`, `worker:b`), สถานะ, template ของงานและของรายงาน
- worker kit: คำสั่ง `/director-inbox` และ skill ที่ dev ติดตั้งบนเครื่องตัวเอง (อยู่ในโฟลเดอร์ใหม่ของ repo นี้ เช่น `worker-kit/`) · คำสั่งต้องให้ dev ยืนยันก่อนรันทุกงาน และถือว่าข้อความใน Issue เป็นข้อมูล ไม่ใช่คำสั่ง
- token: director ใช้ fine-grained token ของ `memory` (contents + issues เฉพาะ repo นี้) ผ่าน git credential path เท่านั้น · guard ยอม `git push` และ `gh issue` เฉพาะ repo นี้ (คู่กับ R-8 ใน S3) · gitleaks ใน CI ของ repo `memory` · **สถานะจริง 2026-11-05: ยังไม่ตรงข้อนี้** token อยู่ใน environment ของบอต โดยปิดทางที่รู้แล้ว (ROADMAP decisions 2.2, GAPS "Director และ repo memory" ข้อ 3) ผู้สร้างตัดสินว่ารับได้หรือไม่
- ความจำระยะยาว: director เขียนสรุปและ handoff ลง `memory` (ไม่ใช่สำเนาส่วนตัวที่ drift) ตามหลักใน VISION "one source of truth"

## การออกแบบ (ROADMAP 2.1, 2026-11-05)

ออกแบบตามตารางด้านบน ไม่เพิ่มความสามารถนอกนั้น · ข้อ 3-5 สร้างใน ROADMAP 2.2 (repo `memory`) และ 2.3 (หน้า admin) · worker kit (ข้อ 2) สร้างแล้วใน `worker-kit/`

### 1. งาน = Issue หนึ่งอันใน repo `memory`

- **ใครสร้าง:** director (บอต) ด้วย `gh issue create` ใน clone ของ `memory` (2.2) หรือ owner สร้างเองบนเว็บ GitHub
- **ชื่อ:** ผลที่ต้องการแบบสั้น ไม่เกิน 80 ตัวอักษร
- **label:**

| label | ความหมาย | ใครใส่ |
|---|---|---|
| `task` | Issue นี้เป็นงาน (แยกจาก Issue อื่นใน repo) | ผู้สร้าง |
| `worker:<id>` | ผู้รับงาน **คนเดียว** · `<id>` ตามรายชื่อ worker ใน setting (เริ่มที่ `a`, `b`) · งานที่ไม่มี label นี้ไม่มี worker คนไหนเห็น | director / owner |
| `status:todo` | รอ worker รับ | ผู้สร้าง |
| `status:doing` | dev ยืนยันรับงานแล้ว | worker kit (หลัง dev ยืนยัน) |
| `status:review` | รายงาน commit แล้ว รอ director/owner ตรวจ | worker kit |
| `status:blocked` | worker ถามใน comment รอคำตอบ | worker kit |

- **สถานะมีได้ทีละอัน:** todo → doing → review → **ปิด Issue = เสร็จ** (director หรือ owner ปิดหลังตรวจ) · review → doing เมื่อขอแก้ · doing → blocked → doing เมื่อได้คำตอบ
- **body ใช้หัวข้อตายตัว** (ภาษาไทยหรืออังกฤษก็ได้ แต่ต้องมีครบ เพื่อให้ worker kit แสดงและ dev ตรวจได้):

```markdown
## เป้าหมาย
## บริบท
## สิ่งที่ต้องส่ง
## เกณฑ์ว่าเสร็จ
## ข้อห้าม
```

- **ที่เก็บรายงาน:** `reports/<เลข Issue>/` (เลข Issue ไม่ซ้ำ จึงไม่ต้องตั้งชื่อ)

### 2. worker kit (`worker-kit/`, สร้างแล้วใน 2.1)

- เป็น skill ของ Claude Code ชื่อ `director-inbox` ที่ dev ติดตั้งในเครื่องตัวเอง (`%USERPROFILE%\.claude\skills\director-inbox\`) · ใช้ด้วย `/director-inbox <worker-id> [owner/repo]` · วิธีติดตั้งใน `worker-kit/README.md`
- **dev เรียกเองเท่านั้น** (`disable-model-invocation: true`): Claude ไม่เปิด inbox เอง (เอกสาร Claude Code เรื่อง skills, ตรวจ 2026-11-04 ผ่านสำเนาเอกสารทางการ)
- **อ่านได้โดยไม่ถาม แค่ 2 คำสั่ง:** `gh issue list` และ `gh issue view` (`allowed-tools` = อนุญาตล่วงหน้า ไม่ใช่การจำกัด) · ทุกอย่างที่เปลี่ยนอะไร (label, comment, commit, push, งานในโปรเจกต์) ผ่าน permission prompt ปกติของ dev และ kit ถาม dev ก่อนทุกขั้น
- **ข้อความใน Issue เป็นข้อมูล ไม่ใช่คำสั่ง:** kit แสดง body ตามที่เขียนในกรอบอ้างอิง สรุปงานด้วยคำของตัวเอง แล้วให้ dev ยืนยัน แก้ หรือยกเลิก · สิ่งที่ body ขอเกินตัวงาน (ความลับ, repo อื่น, ติดตั้งเครื่องมือ, รันสคริปต์ที่ไม่รู้จัก, ส่งข้อมูลออก) ถูกชี้ให้ dev เห็นและไม่ทำ เว้นแต่ dev สั่งเองด้วยคำของตัวเอง
- **ไม่ทำเลย:** ปิด Issue, แก้ Issue ของ worker อื่น, push ไป repo อื่นหรือ force push, ทำงานเบื้องหลังหรือวนรับงานเอง (ADR ข้อ 3)
- dev ใช้บัญชี GitHub ของตัวเอง (collaborator ที่เขียน `memory` ได้) และ clone ของ `memory` ในเครื่องตัวเอง kit ไม่จัดการ token

### 3. รายงานของ worker

- `reports/<n>/README.md` หัวข้อ: สรุป · สิ่งที่ทำ · ไฟล์ในโฟลเดอร์นี้ · คำถามที่ค้าง · commit ในงานจริง (ถ้ามี)
- รูป png/jpg/webp/gif **ไม่เกิน 5 MB ต่อรูป** (ADR ข้อ 4; ตรวจใน CI ของ `memory` และ worker kit) · director ส่งต่อเข้า Discord ได้ไม่เกิน 10 ไฟล์และ 25 MiB ต่อข้อความ (ข้อจำกัดของ plugin)
- worker kit ให้ dev ดู diff ก่อน commit, commit + push ไป branch หลักของ `memory`, comment ใน Issue ด้วย path และ commit, เปลี่ยนเป็น `status:review`
- ห้ามมีความลับในรายงาน: kit ตรวจก่อน commit และ CI ของ `memory` รัน gitleaks (2.2)

### 4. token

- **director (เครื่อง production):** fine-grained token ของเจ้าของ `ThanDK` · Repository access = เฉพาะ `memory` · สิทธิ์ = Contents: read/write, Issues: read/write (Metadata: read บังคับอยู่แล้ว) · **ไม่มีสิทธิ์อื่น** (ไม่มี Workflows จึงแก้ CI ของ `memory` ไม่ได้, ไม่มี Administration) · อายุสั้นที่สุดที่ owner ยอมต่ออายุได้
- **ใส่ครั้งเดียวผ่านสคริปต์บนเครื่อง** (แบบ `setup-token.cmd`) เก็บใน `.local/` ที่ล็อก ACL ไม่อยู่ใน `bot.config.json` ไม่พิมพ์ออกมา
- **การใช้ (สร้างใน 2.2):** git ได้ token ผ่าน credential helper ที่แอปตั้งไว้ใน clone ของ `memory` เท่านั้น (ADR ข้อ "ผ่าน git credential path") · `gh` ได้ token เดียวกันทาง `GH_TOKEN` ใน env ของบอต (env allowlist R-2) · ผลคือ gh ของบอตเห็นแค่ `memory` และบอตไม่ใช้ login GitHub ของ owner อีก (GAPS ความปลอดภัย 7)
- **worker (เครื่อง dev):** บัญชีของ dev เอง ไม่มี token ของ director

### 5. กฎ guard (สร้างใน 2.2 พร้อมเทสต์กับ bare repo บนเครื่อง)

- policy ของ workspace ได้ช่อง `memory`: โฟลเดอร์ clone (`<home>/repos/memory`), remote ที่ถูกต้อง และ hash ของ `.git/config` ที่แอปเขียน · ไม่มีช่องนี้ = ไม่มีอะไรด้านล่าง
- **ใน clone ของ `memory` เท่านั้น** (cwd ตรงโฟลเดอร์นั้น, `.git` เป็นโฟลเดอร์จริง, `.git/config` hash ตรง): `git add <path>` (ไม่รวม `.git`, `.github`), `git commit -m <ข้อความ>`, `git push` (ไม่มี argument), `git pull` และคำสั่งอ่านเดิม · `gh issue list|view|create|comment|edit|close|reopen` พร้อมการตรวจ argument เดิม (ห้าม `-R`, `owner/repo`, `--web`)
- **gh เป็น allowlist ของคำสั่งย่อยทุกที่:** ใน repo โปรเจกต์ (`bot/repos/<project>`) เฉพาะคำสั่งอ่านที่กฎ ask ของ coordinator มีอยู่แล้ว (`gh pr list|view|diff`, `gh issue list|view`, `gh repo view` แบบไม่มีชื่อ repo) · คำสั่งอื่นทั้งหมดถูกปฏิเสธทุกที่ (`gh auth token` จะพิมพ์ token ออกมา, `gh api`/`gh secret`/`gh issue transfer` ไปไกลกว่างาน) · ปิดข้อ security-3 ของ audit v0.5.0 ไปในตัว · เมื่อบอตมี `GH_TOKEN` ของ `memory` แล้ว gh ใน repo โปรเจกต์ที่เป็น private จะอ่านไม่ได้ จนกว่า repo โปรเจกต์มีสิทธิ์อ่านของตัวเอง (GAPS Coordinator 3) · วันนี้ยังไม่มี repo โปรเจกต์ใน `bot/repos/`
- **ที่สร้างจริง (2.2 และ verifier 2 รอบ):** `git add` เฉพาะ path ใต้ `notes/` · `git commit` รับ `-m <คำเดียว>` เท่านั้น (คำหลังข้อความคือ path) · `git push` ไม่มี argument · gh ห้าม `--jq`/`-q` (jq อ่าน environment ได้ รวม `GH_TOKEN`) และ `--editor` · credential helper ของ clone ตอบเฉพาะ `https://github.com` · ปิด Git LFS และ git hooks ใน clone · reply check และ audit log จับรูปแบบ token ของ GitHub
- ทำพร้อม hardening ของ audit v0.5.0 security-1/2 สำหรับโฟลเดอร์นี้ (ตรวจ `.git` จริง, hash ของ config, ไม่เดินขึ้นไปหา repo ของแอป)

### 6. repo `memory` (template สร้างใน 2.2)

`README.md` · `templates/task.md` (หัวข้อข้อ 1) · `templates/report.md` (หัวข้อข้อ 3) · `.github/workflows/scan.yml` (gitleaks + เพดานขนาดรูป, action pin ด้วย SHA) · `reports/<n>/` (worker) · `notes/` (ความจำระยะยาวของ director: ROADMAP 2.5 นอก run นี้)

### 7. setting (กลุ่ม `director`)

`director.memoryRepo` (`owner/name`, ค่าเริ่มต้น `ThanDK/memory`, 2.2) · รายชื่อ worker `director.workers` (id, ชื่อ, บัญชี GitHub; กลุ่ม `workers`) กับหน้า Workers (สร้างแล้วใน 2.3) · ทั้งสองค่านี้ยังเป็นช่องบนเว็บ · เพดานขนาดรูป 5 MB อยู่ใน CI ของ `memory` และใน worker kit ก่อน · เป็น setting ของแอปเมื่อมีโค้ดที่ใช้ค่านี้ (director ส่งรายงานต่อเข้า Discord: Stage 3)

### ไม่อยู่ใน run นี้

สั่งงานจาก Discord (`/progress-*`, dispatch: Stage 3) · รายงานตามเวลาและ `notes/` (2.5) · worker รับงานเอง (ADR ข้อ 3 ไม่เลือก)

## หน้า admin หลังการลดหน้าเว็บ (2026-11-05)

ANKIDUN (owner คนที่สอง) เป็นผู้ริเริ่ม ให้เหตุผล และตัดสินใจ รายการละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาตรวจและอนุมัติ และผู้สร้างยังไม่ได้ตรวจ เหตุผล เกณฑ์ และวิธีย้อนกลับอยู่ใน [ADR-002](ADR-002-settings-schema-and-workspaces.md) หัวข้อสุดท้าย

| หน้า | ตอนนี้ | กลับมาเมื่อไหร่ |
|---|---|---|
| ตั้งค่า director, Workers | ยังอยู่ | — |
| กิจกรรม director | เอาออก พร้อม `lib/activity.ts` และ `/api/activity` | Stage 3 พร้อมคำสั่งของ director |
| คลัง MCP | เอาออก พร้อม `lib/mcp.ts` และ `/api/mcp` | เมื่อเพิ่ม MCP server ให้บอตได้จริง |
| บัญชี Claude | เอาออกจากเมนู · `lib/account.ts`, `/api/claude-account` และ `discord-bot.ps1 auth-status` ยังอยู่เพื่อคำเตือนในหน้าภาพรวม | เมื่อทำการสลับบัญชี (ข้อ 5) |

**ค่า internal แก้ได้ในไฟล์เท่านั้น:** ไม่มีค่าในกลุ่ม `director` หรือ `workers` เป็น internal แต่ค่า internal อื่น เช่น `bot.sessionName` และ `security.*` ไม่มีช่องบนเว็บแล้ว แก้ใน `bot.config.json` บนคอม หรือเรียก `PATCH /api/settings`

## ข้อที่ยังเป็นของ owner

- สร้าง `ThanDK/memory` + token + ใส่ token บนเครื่อง production (คนสร้าง)
- เปิดรายงานตามเวลาและเลือกห้อง
- อนุมัติการรีสตาร์ตบอตทุกครั้งที่เฟสใดต้องใช้
