# discord-AI-Assistant-claude

ระบบควบคุมบอต Discord ที่ตัวบอตคือ Claude Code ผ่าน plugin ทางการ `discord@claude-plugins-official` รันบน Windows ด้วย subscription ของ Claude ไม่ใช้ API แบบคิดเงินต่อ token owner คุมบอตผ่านเว็บภาษาไทยในโปรเจกต์นี้ เป้าหมายระยะยาวคือให้บอตเป็น director ที่สั่งงาน dev session อื่นได้ ([VISION](docs/VISION.md))

> **สถานะ ณ 2026-11-05:** งานล่าสุดอยู่บน branch `claude/ankidun-v0.5` จากเครื่อง dev ของ ANKIDUN ROADMAP 1.1-1.6 และ 2.1-2.3 เขียนและเทสต์บนเครื่อง dev แล้ว แต่**ยังไม่เคยรันกับบอตจริง ยังไม่ deploy และยังไม่ได้ push** ก่อนเปิด PR ยังเหลือฟีเจอร์เว็บของ ANKIDUN และ audit v0.6

## ระบบประกอบด้วยอะไร

```mermaid
flowchart LR
  O["Owner"] -->|"เว็บบนเครื่อง หรือ Funnel"| A["แอปตั้งค่า"]
  A -->|"discord-bot.ps1"| B["บอต (Claude Code)"]
  B <-->|"plugin ทางการ"| D["Discord"]
  B -->|"ทุกการเรียกเครื่องมือ"| G["guard.ts"]
  B -.->|"เมื่อตั้งค่าแล้ว"| M["repo memory บน GitHub"]
```

| ส่วน | อยู่ที่ | หน้าที่ |
|---|---|---|
| บอต | `bot/`, `discord-bot.ps1`, `*.cmd` | เปิด Claude Code ในโฟลเดอร์ของ workspace ที่ใช้อยู่ และจัดการการเปิดปิด |
| แอปตั้งค่า | `settings-app/` | เว็บ Bun + Hono + zod พอร์ต 7878 บนเครื่อง และ 7879 สำหรับ Tailscale Funnel |
| Hooks | `settings-app/hooks/` | `guard.ts` ตรวจทุกเครื่องมือก่อนรัน, `audit.ts` บันทึก, `notify.ts` แจ้ง owner |
| Worker kit | `worker-kit/` | skill `/director-inbox` สำหรับ dev และแม่แบบของ repo memory |
| เทสต์และ CI | `tests/`, `scripts/ci/`, `.github/` | ชุดเทสต์, staging โหมด safe, สแกน dependency และความลับ |

## หน้าเว็บมีอะไรบ้าง

**หน้าเดิม** (มีอยู่ก่อน branch นี้)

| หน้า | ใช้ทำอะไร |
|---|---|
| ภาพรวม | สถานะบอต, สิ่งที่ควรตรวจ, การแก้ไขล่าสุด, เครื่องมือที่บอตใช้ล่าสุด |
| บอต | โมเดล, ระดับความคิด, โหมดอนุมัติ, ชื่อเซสชัน · ใหม่: setting "ทำต่อจาก session เดิม" · ปุ่มเปิดบอตและรีสตาร์ตอยู่ด้านบนของแอป |
| ผู้ใช้ | ผู้ใช้, บทบาท, DM และคำขอจับคู่ |
| ห้อง | ห้องในเซิร์ฟเวอร์, วิธีเรียกบอต, ทดลองข้อความ, โหมดฟัง, การส่งข้อความ |
| สิทธิ์ | ชุดสิทธิ์, กฎเพิ่มเติม, Hooks, การล็อกความปลอดภัย |
| การเข้าถึง | เข้าจากนอกเครื่อง, Login with Discord, แจ้งเตือนทาง DM, เริ่มเองตอนเปิดเครื่อง, อุปกรณ์, owner, คีย์ |
| ระบบ | ค่าความปลอดภัย, devlog ของแอป, ค่าที่ล็อกไว้ในโค้ด |
| บันทึก | ประวัติการใช้เครื่องมือของบอต, การแก้ค่าของ admin, devlog |

**หน้าใหม่ใน branch นี้** (เห็นบน staging ด้วยข้อมูลว่างเท่านั้น ตัวเลขจริงต้องดูบน production)

| หน้า | ใช้ทำอะไร | ROADMAP |
|---|---|---|
| Workspace | สร้าง workspace จากแม่แบบ, แก้ `CLAUDE.md`, ตรวจความพร้อม, สลับ workspace, ย้าย coordinator ออกจาก repo | 1.3, 1.4 |
| การใช้งาน | คำตอบ, token และค่าประมาณเทียบราคา API รายวัน แยกตาม workspace และโมเดล | 1.5 |
| กิจกรรม director | session ล่าสุด, ตัวเลขวันนี้, งานใน repo memory, เครื่องมือที่ใช้ล่าสุด | 2.3 |
| ตั้งค่า director | ชื่อ repo memory และปุ่มเตรียม clone | 2.2, 2.3 |
| Workers | รายชื่อ dev และคำสั่งให้ dev ใช้รับงาน | 2.3 |
| คลัง MCP | ดูอย่างเดียวว่าแต่ละ workspace มี MCP server อะไร | 2.3 |
| บัญชี Claude | ดูอย่างเดียว: login, วิธี login, แพ็กเกจ · ไม่แสดงอีเมล | 2.3 |

**ยังไม่มี:** การสลับบัญชี Claude, การคุมงบ (2.4), รายงานตามเวลาและความจำระยะยาว (2.5), คำสั่งของ director และการสั่งงาน worker จริง (Stage 3) · รายการเต็มอยู่ใน [FEATURES](docs/FEATURES.md)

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
| 2.3 หน้า admin | หน้า Director 5 หน้าด้านบน |

**ผลเทสต์ล่าสุดบนเครื่อง dev:** checks 6/6 (guard 273, unit 420) และชุดบน staging ผ่านทุกข้อ ยกเว้น local-api 50/51 ซึ่งข้อที่เหลือต้องใช้ token จริง ([PROGRESS](docs/PROGRESS.md))

## ปัญหาที่เจอ

**ข้อจำกัดของเครื่อง dev:** ไม่มี token ของบอต, ข้อมูล production, `claude` ใน PATH และ Tailscale จึงเปิดบอตและเข้า HTTPS จริงไม่ได้ และห้ามใช้ token เดียวกับ production เพราะบอตสองตัวจะตอบซ้ำ การเปิดบอตบนเครื่อง dev ต้องมี Discord application และเซิร์ฟเวอร์ทดสอบแยก ([GAPS](docs/GAPS.md) การทดสอบ ข้อ 4) งานทั้งหมดจึงพิสูจน์ได้แค่ระดับโค้ดและ staging

**สิ่งที่ต้องแก้เพื่อให้รันบนเครื่องนี้ได้:** สคริปต์เทสต์ฝัง path เครื่องเดิม, `staging.ps1 setup` รายงานสำเร็จทั้งที่คัดลอกไม่ได้, bun จาก npm เปิดด้วย `Start-Process` ไม่ได้ และคำสั่งบางตัวทำงานต่างกันบน Windows รุ่นนี้ รายละเอียดและผลต่อ production อยู่ใน [PRODUCTION-CHECK](docs/PRODUCTION-CHECK.md) หัวข้อ 7

**ปัญหาที่พบตอนตรวจโค้ด** (แก้แล้วพร้อมเทสต์)
- subagent ของ Claude Code รันเบื้องหลังเป็นค่าเริ่มต้น การห้ามแค่ `run_in_background` จึงกันไม่อยู่
- `gh issue list --jq env.GH_TOKEN` พิมพ์ token ของ repo memory ออกมาได้

**ความเสี่ยงที่ยังเหลือ**
- deploy ครั้งแรกบน production ถ้าล้มจะถอยกลับไปที่ checkout ซึ่งเป็นโค้ดใหม่ชุดเดียวกัน ไม่ใช่รุ่นเก่า
- หลัง `git pull` บอตที่รันอยู่จะใช้ `guard.ts` ใหม่ทันที เพราะ hook ชี้ไฟล์ใน checkout
- token ของ repo memory ยังอยู่ใน environment ของบอต (ปิดทางที่รู้แล้ว ทางที่แน่นกว่าอยู่ใน GAPS)
- ข้อ 2.1-2.3 ยังไม่ผ่าน audit เต็ม ต้องทำก่อนเปิด PR ตาม [ROADMAP](docs/ROADMAP.md)

## สิ่งที่ฝั่งเครื่อง production ต้องตรวจ

ขั้นตอนเต็มเรียงตามลำดับอยู่ใน **[docs/PRODUCTION-CHECK.md](docs/PRODUCTION-CHECK.md)** สรุปได้ดังนี้

| ตรวจผ่าน | เรื่อง |
|---|---|
| โค้ด | CI ของ PR, รีวิวตามไฟล์ที่ระบุ, `/code-review ultra`, ค่าที่ AI เลือกแทน owner ใน ROADMAP "Decisions to review" |
| คำสั่ง | ชุดเทสต์บนสำเนาข้อมูลจริง, `tests\restart-check.ps1` ฉบับใหม่ที่ยังไม่เคยรัน, deploy จริง |
| หน้าเว็บ | Login with Discord ผ่าน HTTPS, ทุกหน้าด้วยข้อมูลจริง, การใช้งานหลังผ่านไป 1 วัน |
| Discord | รีสตาร์ตบอต, เครื่องมือของ plugin และการอนุมัติทาง DM, `/active` `/quiet`, subagent, การสลับ workspace |
| GitHub | สร้าง repo `ThanDK/memory`, token, label, กฎสิทธิ์, ทดสอบ Issue และ push, `/director-inbox` บนเครื่อง dev |

ค่าที่ตั้งได้เฉพาะบนเครื่องจริง: token ของ repo memory, กฎสิทธิ์ของคำสั่ง memory, การ trust โฟลเดอร์ใหม่, รายชื่อ worker, resume แบบ `auto`

## เริ่มใช้งาน

**เครื่อง production:** `setup-token.cmd` ใส่ token ของบอต, `settings.cmd` เปิดแอปตั้งค่า, `start-bot.cmd` / `stop-bot.cmd` / `restart-bot.cmd` / `status-bot.cmd` คุมบอต, `setup-discord-login.cmd` ตั้ง Login with Discord

**เครื่อง dev:** ทดสอบผ่าน staging ซึ่งไม่ส่งอะไรเข้า Discord และไม่เปิดบอต

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\staging.ps1 setup
powershell -NoProfile -ExecutionPolicy Bypass -File tests\staging.ps1 start
```

จากนั้นเปิด `http://127.0.0.1:7979/#k=<ค่าใน tests\staging\.local\settings.key>` · ตรวจโค้ดด้วย `scripts\ci\checks.ps1` · ชุดเทสต์ทั้งหมดอยู่ใน [HANDOFF](docs/HANDOFF.md) §7

ถ้าเริ่ม session ใหม่กับ Claude ให้บอกว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"

## เอกสาร

| เอกสาร | ใช้เมื่อ |
|---|---|
| [HANDOFF](docs/HANDOFF.md) | ทำงานต่อ: สถานะ, กฎ, งานค้าง, กับดักที่เคยเจอ |
| [PRODUCTION-CHECK](docs/PRODUCTION-CHECK.md) | ตรวจบนเครื่อง production |
| [ROADMAP](docs/ROADMAP.md) · [VISION](docs/VISION.md) | ลำดับงาน, การตัดสินใจที่ต้องทบทวน, เป้าหมาย |
| [FEATURES](docs/FEATURES.md) · [PROGRESS](docs/PROGRESS.md) | ทำแล้ว / บางส่วน / ยังขาด และผลเทสต์ |
| [GAPS](docs/GAPS.md) | สิ่งที่ยังขาดและข้อจาก audit ที่ยังไม่แก้ |
| [ADR-001](docs/ADR-001-login-and-rework.md) · [ADR-002](docs/ADR-002-settings-schema-and-workspaces.md) · [ADR-003](docs/ADR-003-director-workers-and-memory.md) | การตัดสินใจด้านออกแบบ |
| [DEVOPS](docs/DEVOPS.md) · [VERSIONS](docs/VERSIONS.md) · [RESEARCH](docs/RESEARCH.md) | CI และเครื่องมือ, ประวัติเวอร์ชัน, เครื่องมือที่ประเมินแล้ว |
| [docs/review/](docs/review/) | ผลรีวิวโค้ดทุกรอบ |

ไฟล์ที่มีข้อมูลลับหรือข้อมูลของเครื่อง (`.local/`, `logs/`, `bot.config.json`, `bot/roles.json`) ไม่ขึ้น git ใช้ไฟล์ `*.example.json` เป็นแม่แบบแทน
