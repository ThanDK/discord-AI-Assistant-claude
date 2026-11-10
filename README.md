# discord-AI-Assistant-claude

ระบบควบคุมบอต Discord ที่ตัวบอตคือ Claude Code ผ่าน plugin ทางการ `discord@claude-plugins-official` รันบน Windows ด้วย subscription ของ Claude ไม่ใช้ API แบบคิดเงินต่อ token owner คุมบอตผ่านเว็บภาษาไทยและคำสั่ง slash ใน Discord เป้าหมายระยะยาวคือให้บอตเป็น director ที่สั่งงาน dev session อื่นได้ ([VISION](docs/VISION.md))

> **สถานะ ณ 2026-11-10:** **v0.6.1** อยู่ใน `main` มี tag `v0.6.1` (v0.6.0 กับตัวแก้หนึ่งข้อ): ระบบ role, หน้าเว็บ Angular ชุดใหม่, แอปรับคำขอคุยเอง, ย้ายเครื่องด้วยไฟล์ดับเบิลคลิก, ตรวจใหญ่และลองเจาะจริง · สรุปและตัวเลขอยู่ใน [VERSIONS](docs/VERSIONS.md) · สิ่งที่ยังค้างหรือยังไม่ได้ทดสอบอยู่ใน [HANDOFF](docs/HANDOFF.md) และ [GAPS](docs/GAPS.md)
>
> **ANKIDUN:** อ่าน [HANDOFF](docs/HANDOFF.md) หัวข้อ "อัปเดตถึง ANKIDUN" ก่อนเปิดอะไรบนเครื่องคุณ
>
> **ผู้สร้าง:** บอก AI ว่า "สรุป branch นี้ให้หน่อย" จะได้สไลด์สรุปแบบ artifact หรืออ่านเองที่ [HANDOFF](docs/HANDOFF.md) หัวข้อ "สรุปทั้ง branch สำหรับผู้สร้าง"

## ระบบประกอบด้วยอะไร

```mermaid
flowchart LR
  O["Owner"] -->|"เว็บบนเครื่อง หรือ Funnel"| A["แอปตั้งค่า"]
  A -->|"discord-bot.ps1"| B["บอต (Claude Code)"]
  A <-->|"คำสั่ง slash (ไม่รับข้อความ)"| D["Discord"]
  B <-->|"plugin ทางการ"| D
  B -->|"ทุกการเรียกเครื่องมือ"| G["guard.ts"]
  B -.->|"เมื่อตั้งค่าแล้ว"| M["repo memory บน GitHub"]
```

| ส่วน | อยู่ที่ | หน้าที่ |
|---|---|---|
| บอต | `bot/`, `discord-bot.ps1`, `*.cmd` | เปิด Claude Code ในโฟลเดอร์ของ workspace ที่ใช้อยู่ และจัดการการเปิดปิด |
| แอปตั้งค่า | `settings-app/` | เว็บ Bun + Hono + zod พอร์ต 7878 บนเครื่อง และ 7879 สำหรับ Tailscale Funnel · ตอบคำสั่ง slash และเปิดปิดห้อง |
| Hooks | `settings-app/hooks/` | `guard.ts` ตรวจทุกเครื่องมือก่อนรัน, `audit.ts` บันทึก, `notify.ts` แจ้ง owner |
| Worker kit | `worker-kit/` | skill `/director-inbox` สำหรับ dev และแม่แบบของ repo memory |
| เทสต์และ CI | `tests/`, `scripts/ci/`, `.github/` | ชุดเทสต์, staging โหมด safe, สแกน dependency และความลับ |

## คำสั่งใน Discord

| คำสั่ง | ทำอะไร | ใครใช้ได้ |
|---|---|---|
| `/on` | เปิดห้องให้บอตรับทุกข้อความของคนที่ใช้ได้ · หมดเวลาเอง ค่าเริ่มต้น 60 นาที เลือกได้ 1-480 | owner และคนที่อนุญาตในห้องนั้น |
| `/off` | ปิดห้อง · งานที่ค้างอยู่ตอบกลับได้อีก 10 นาที | เหมือน `/on` |
| `/clear` | ดู 20 ข้อความล่าสุด ลบเฉพาะของบอต · `all` ลบทั้ง 20 ข้อความ · ไม่แตะข้อความที่ pin | เหมือน `/on` · `all` เฉพาะ owner |
| `/help` | บอกคำสั่ง สิทธิ์ของคนที่ถาม และสถานะห้อง · เห็นคนเดียว ไม่ปลุก Claude | ทุกคน |

ห้องเริ่มที่ปิดเสมอ @mention, คำเรียก, regex, `!` และ `/active` `/quiet` แบบข้อความใช้ไม่ได้แล้ว · `/active` แบบใหม่เป็นงานของผู้สร้าง ยังไม่ได้สร้าง ([ADR-004](docs/ADR-004-slash-commands-and-system-dms.md))

## หน้าเว็บมีอะไรบ้าง

12 หน้า 15 ช่อง · ค่าอีก 33 ตัวยังทำงานเหมือนเดิม แต่แก้ในไฟล์ ([ADR-002](docs/ADR-002-settings-schema-and-workspaces.md) หัวข้อสุดท้าย)

| หน้า | ใช้ทำอะไร |
|---|---|
| ภาพรวม | สถานะบอตและสิ่งที่ควรตรวจ |
| บอต | โมเดล, ระดับความคิด, วิธีขออนุญาต · ท้ายหน้ามีพรีวิวตัวตนและบุคลิก **ยังไม่เชื่อมกับบอต** |
| Workspace | สร้าง workspace จากแม่แบบ, แก้ `CLAUDE.md`, ตรวจความพร้อม, สลับ workspace, ย้าย coordinator ออกจาก repo |
| การใช้งาน | คำตอบ, token และค่าประมาณเทียบราคา API รายวัน |
| ผู้ใช้ | ใครคุยกับบอตได้ บทบาท และคำขอจับคู่ |
| ห้อง | ห้องที่บอตใช้ได้ ใครใช้ได้ สถานะ เวลาที่เหลือ และปุ่ม "ปิดตอนนี้" · เปิดห้องจากเว็บไม่ได้ |
| สิทธิ์ | สิ่งที่บอตทำเองได้ ต้องถามก่อน หรือห้ามทำ |
| การเข้าถึง | ทางเข้าจากนอกบ้าน, การแจ้งเตือนทาง DM, อุปกรณ์ที่เข้าสู่ระบบอยู่ |
| บันทึก | การใช้เครื่องมือของบอต, การแก้ค่าของ admin, devlog |
| ตั้งค่า director | ชื่อ repo memory และปุ่มเตรียม clone |
| Workers | รายชื่อ dev และคำสั่งให้ dev ใช้รับงาน |

**เอาออกแล้ว (ANKIDUN 2026-11-05):** ระบบ, กิจกรรม director, คลัง MCP และบัญชี Claude

**ยังไม่มี:** บุคลิกบอตของจริง, ระบบแจ้งเตือนรายคนหรือช่องทางอื่น, การสลับบัญชี Claude, การคุมงบ (2.4), รายงานตามเวลาและความจำระยะยาว (2.5), คำสั่งของ director และการสั่งงาน worker จริง (Stage 3) · รายการเต็มอยู่ใน [FEATURES](docs/FEATURES.md)

## ทำอะไรไปแล้วใน branch นี้

| งาน | ผลลัพธ์ |
|---|---|
| เตรียมเครื่อง dev | รันชุดเทสต์จาก clone ใดก็ได้ และได้ผลเท่ากับ production |
| 1.1 Deploy | รันแอปจากสำเนา release, ย้อนกลับเองเมื่อไม่ขึ้น, `settings-stop` หยุดเฉพาะแอปของตัวเอง, มี supervisor |
| 1.2 Guard | เป็น allowlist ของเครื่องมือ และมี policy แยกตาม workspace |
| 1.3-1.4 Workspace | ที่เก็บ workspace, API, สลับผ่าน `botctl`, ย้ายออกจาก repo, resume policy |
| 1.5 การใช้งาน | หน้าสรุปการใช้งานจากไฟล์ session และ audit log |
| 1.6 Audit v0.5.0 | พบ 30 ข้อ ไม่มีระดับ high แก้ 19 ข้อ อีก 11 ข้ออยู่ใน [GAPS](docs/GAPS.md) ([รายงาน](docs/review/v0.5.0-audit/REPORT.md)) |
| 2.1-2.2 Repo memory | ออกแบบตาม [ADR-003](docs/ADR-003-director-workers-and-memory.md), worker kit, clone และกฎ guard ของ repo memory |
| 2.3 หน้า admin | ตั้งค่า director และ Workers |
| ลดหน้าเว็บ (ANKIDUN) | 15 หน้าเหลือ 11, ค่าที่ไม่ต้องตัดสินใจบ่อยย้ายไปอยู่ในไฟล์, hook เปิดเสมอ |
| คำสั่ง slash (ANKIDUN) | `/on` `/off` `/clear` `/help`, ห้องที่ปิดจริง, การแจ้งเตือนสองชั้น, การ์ด embed, สรุป log `discord-bot.ps1 logs`, โฟลเดอร์ Claude Code ของบอต ([ADR-004](docs/ADR-004-slash-commands-and-system-dms.md)) |

**ผลเทสต์ล่าสุดบนเครื่องจริง (`af0604d`):** checks ผ่านทุกข้อ (guard 332, unit 716, tools 68), ชุดบน staging ผ่านครบ, local-api 53/54 ซึ่งข้อที่เหลือต้องใช้ token จริง, scan สะอาด ([PRODUCTION-CHECK](docs/PRODUCTION-CHECK.md) หัวข้อ 1) · **ไม่มีชุดไหนต่อ Discord จริง**

## ปัญหาที่เจอ

**ข้อจำกัดของเครื่อง dev:** ไม่มีข้อมูล production, `claude` ใน PATH และ Tailscale จึงเข้า HTTPS จริงไม่ได้ · ตั้งแต่ 2026-11-05 มี token ของบอตแล้วแต่ยังไม่ได้ใช้ และทุกอย่างอยู่ในโหมด safe · ห้ามเปิดบอตพร้อมบอตฝั่งผู้สร้าง เพราะบอตสองตัวบน token เดียวจะตอบซ้ำ ([LOCAL-RUN](docs/LOCAL-RUN.md)) งานทั้งหมดจึงพิสูจน์ได้แค่ระดับโค้ดและ staging

**สิ่งที่ต้องแก้เพื่อให้รันบนเครื่องนี้ได้:** สคริปต์เทสต์ฝัง path เครื่องเดิม, `staging.ps1 setup` รายงานสำเร็จทั้งที่คัดลอกไม่ได้, bun จาก npm เปิดด้วย `Start-Process` ไม่ได้ และคำสั่งบางตัวทำงานต่างกันบน Windows รุ่นนี้ รายละเอียดและผลต่อ production อยู่ใน [PRODUCTION-CHECK](docs/PRODUCTION-CHECK.md) หัวข้อ 7

**ปัญหาที่พบตอนตรวจโค้ด** (แก้แล้วพร้อมเทสต์)
- subagent ของ Claude Code รันเบื้องหลังเป็นค่าเริ่มต้น การห้ามแค่ `run_in_background` จึงกันไม่อยู่
- `gh issue list --jq env.GH_TOKEN` พิมพ์ token ของ repo memory ออกมาได้
- ช่วงสั้น ๆ หลังสั่งปิดแอป ห้องที่เปิดอยู่กลับมาเปิดได้ และค้างจนกว่าแอปจะเปิดใหม่

**ความเสี่ยงที่ยังเหลือ**
- **deploy ครั้งแรกมีผลทันที:** ทุกห้องปิด คำสั่งเดิมใช้ไม่ได้ และแอปเริ่มลบ DM ระบบเองภายใน 60 วินาทีโดยไม่มีสวิตช์ปิด
- deploy ครั้งแรกบน production ถ้าล้มจะถอยกลับไปที่ checkout ซึ่งเป็นโค้ดใหม่ชุดเดียวกัน ไม่ใช่รุ่นเก่า
- หลัง `git pull` บอตที่รันอยู่จะใช้ `guard.ts` ใหม่ทันที เพราะ hook ชี้ไฟล์ใน checkout
- token ของ repo memory ยังอยู่ใน environment ของบอต (ปิดทางที่รู้แล้ว ทางที่แน่นกว่าอยู่ใน GAPS)
- งานหลังข้อ 1.5 ยังไม่ผ่าน audit เต็ม เพราะ ANKIDUN สั่งไม่ทำ review หลาย agent รอบนี้ ผู้สร้างตัดสินว่าจะทำหรือไม่ ([PRODUCTION-CHECK](docs/PRODUCTION-CHECK.md) A9)

## สิ่งที่ฝั่งเครื่อง production ต้องตรวจ

ขั้นตอนเต็มเรียงตามลำดับอยู่ใน **[docs/PRODUCTION-CHECK.md](docs/PRODUCTION-CHECK.md)** สรุปได้ดังนี้

| ตรวจผ่าน | เรื่อง |
|---|---|
| โค้ด | CI ของ PR, รีวิวตามไฟล์ที่ระบุ, `/code-review ultra`, ค่าที่ AI เลือกแทน owner ใน ROADMAP "Decisions to review" และ ADR-004 |
| คำสั่ง | ชุดเทสต์บนสำเนาข้อมูลจริง, `tests\restart-check.ps1` ฉบับใหม่ที่ยังไม่เคยรัน, deploy จริง |
| หน้าเว็บ | Login with Discord ผ่าน HTTPS, ทุกหน้าด้วยข้อมูลจริง, การใช้งานหลังผ่านไป 1 วัน |
| Discord | การเชื่อมต่อคำสั่งคู่กับ plugin, ปุ่ม Allow/Deny, `/on` `/off` `/clear` `/help`, การลบ DM, รีสตาร์ตบอต, subagent, การสลับ workspace |
| GitHub | สร้าง repo `ThanDK/memory`, token, label, กฎสิทธิ์, ทดสอบ Issue และ push, `/director-inbox` บนเครื่อง dev |

ค่าที่ตั้งได้เฉพาะบนเครื่องจริง: `guildId`, token ของ repo memory, กฎสิทธิ์ของคำสั่ง memory, การ trust โฟลเดอร์ใหม่, รายชื่อ worker, resume แบบ `auto`

## เริ่มใช้งาน

**เครื่อง production:** `setup-token.cmd` ใส่ token ของบอต, `settings.cmd` เปิดแอปตั้งค่า, `start-bot.cmd` / `stop-bot.cmd` / `restart-bot.cmd` / `status-bot.cmd` คุมบอต, `setup-discord-login.cmd` ตั้ง Login with Discord

**ย้ายไปเครื่องใหม่ ([ADR-008](docs/ADR-008-new-machine.md)):** เครื่องเก่าดับเบิลคลิก `export-settings.cmd` ได้ไฟล์ค่าตั้งหนึ่งไฟล์บน Desktop (ไม่มีความลับข้างใน) · เครื่องใหม่ clone โปรเจกต์ วางไฟล์นั้นบน Desktop แล้วดับเบิลคลิก `setup-new-pc.cmd` · `check-machine.cmd` ตรวจว่าเครื่องพร้อมหรือยังและเหลืออะไร ใช้ได้ทุกเมื่อ

**เครื่อง dev:** ทดสอบผ่าน staging ซึ่งไม่ส่งอะไรเข้า Discord และไม่เปิดบอต

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\staging.ps1 setup
powershell -NoProfile -ExecutionPolicy Bypass -File tests\staging.ps1 start
```

จากนั้นเปิด `http://127.0.0.1:7979/#k=<ค่าใน tests\staging\.local\settings.key>` · ตรวจโค้ดด้วย `scripts\ci\checks.ps1` · ชุดเทสต์ทั้งหมดอยู่ใน [HANDOFF](docs/HANDOFF.md) §7 · ทดสอบกับ Discord จริงตาม [LOCAL-RUN](docs/LOCAL-RUN.md)

ถ้าเริ่ม session ใหม่กับ Claude ให้บอกว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"

## เอกสาร

| เอกสาร | ใช้เมื่อ |
|---|---|
| [HANDOFF](docs/HANDOFF.md) | ทำงานต่อ: สถานะ, กฎ, งานค้าง, กับดักที่เคยเจอ |
| [PRODUCTION-CHECK](docs/PRODUCTION-CHECK.md) | ตรวจบนเครื่อง production |
| [LOCAL-RUN](docs/LOCAL-RUN.md) | ทดสอบกับ Discord จริงครั้งแรก |
| [ROADMAP](docs/ROADMAP.md) · [VISION](docs/VISION.md) | ลำดับงาน, การตัดสินใจที่ต้องทบทวน, เป้าหมาย |
| [FEATURES](docs/FEATURES.md) · [PROGRESS](docs/PROGRESS.md) | ทำแล้ว / บางส่วน / ยังขาด และผลเทสต์ |
| [GAPS](docs/GAPS.md) | สิ่งที่ยังขาดและข้อจาก audit ที่ยังไม่แก้ |
| [ADR-001](docs/ADR-001-login-and-rework.md) · [ADR-002](docs/ADR-002-settings-schema-and-workspaces.md) · [ADR-003](docs/ADR-003-director-workers-and-memory.md) · [ADR-004](docs/ADR-004-slash-commands-and-system-dms.md) | การตัดสินใจด้านออกแบบ |
| [DEVOPS](docs/DEVOPS.md) · [VERSIONS](docs/VERSIONS.md) · [RESEARCH](docs/RESEARCH.md) | CI และเครื่องมือ, ประวัติเวอร์ชัน, เครื่องมือที่ประเมินแล้ว |
| [docs/review/](docs/review/) | ผลรีวิวโค้ดทุกรอบ |

ไฟล์ที่มีข้อมูลลับหรือข้อมูลของเครื่อง (`.local/`, `logs/`, `bot.config.json`, `bot/roles.json`) ไม่ขึ้น git ใช้ไฟล์ `*.example.json` เป็นแม่แบบแทน
