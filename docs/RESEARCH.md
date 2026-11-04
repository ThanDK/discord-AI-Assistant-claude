# เครื่องมือสำเร็จรูปที่ประเมินแล้ว (2026-11-04)

หลักที่ใช้ตัดสิน: ถ้ามีระบบที่ผู้ให้บริการทำไว้แล้ว ปลอดภัยกว่า และ **ฟรีจริง** ให้ใช้แทนการเขียนเอง
สิ่งที่ "ฟรีแต่อาจกลายเป็นเสียเงิน" ถูกบันทึกเป็นความเสี่ยงไว้ด้วย

## 1. การเข้าแอปตั้งค่าจากข้างนอก (login)

| ทางเลือก | ใครดูแลความปลอดภัย | ค่าใช้จ่าย | ข้อจำกัด | สถานะ |
|---|---|---|---|---|
| Quick Tunnel + ลิงก์ใช้ครั้งเดียวทาง DM Discord (ปัจจุบัน) | โค้ดเราเอง | ฟรี ไม่มีบัญชี | URL เปลี่ยนเมื่อ tunnel เริ่มใหม่ | ใช้อยู่ |
| **Protected Quick Tunnel** (`cloudflared --allowed-mail`) | **Cloudflare** ส่ง OTP ทางอีเมลก่อนถึงแอป | ฟรี ไม่ต้องมีบัญชี | ต้องใช้ cloudflared ≥ 2026.9.3 (เครื่องนี้ 2026.10.7) · ใช้ได้กับเบราว์เซอร์เท่านั้น · เปลี่ยนรายชื่ออีเมลต้องเริ่ม tunnel ใหม่ (ได้ URL ใหม่) | v0.4.0 เพิ่มเป็นตัวเลือก (ปิดไว้จนกว่า owner ใส่อีเมล) |
| Tailscale Serve + identity headers (`Tailscale-User-Login`) | **Tailscale** (WireGuard + SSO/MFA ของผู้ให้บริการ identity) | ฟรี (Personal plan) | ทุกอุปกรณ์ของ owner ต้องลง Tailscale และเข้า tailnet · ไม่เปิดสู่ internet เลย | แนะนำเป็นขั้นต่อไป ต้องให้ owner สมัครเอง |
| Named Tunnel + Cloudflare Access | Cloudflare | ต้องมีโดเมน (เสียเงินรายปี) | URL คงที่ | ไม่เลือก: ไม่ฟรี |
| Discord OAuth2 (ผ่านไลบรารีที่ตรวจสอบแล้ว) | Discord + ไลบรารี | ฟรี | ต้องมี redirect URI คงที่ ซึ่ง Quick Tunnel ให้ไม่ได้ | รอ URL คงที่ (Tailscale Funnel / Named Tunnel) |

แหล่งอ้างอิง:
[Cloudflare changelog: Protected Quick Tunnels](https://developers.cloudflare.com/changelog/post/2026-10-02-protected-quick-tunnels/) ·
[Cloudflare blog](https://blog.cloudflare.com/protected-quick-tunnels/) ·
[Tailscale Serve identity headers](https://tailscale.com/kb/1312/serve)

## 2. เครื่องมือให้บอตเป็น director / coordinator

| เครื่องมือ | ทำอะไร | ค่าใช้จ่าย / ความเสี่ยง | คำแนะนำ |
|---|---|---|---|
| [Graphify](https://github.com/Graphify-Labs/graphify) (`/graphify` skill) | แปลงโค้ด + เอกสารเป็น knowledge graph (`graphify-out/graph.json`, `GRAPH_REPORT.md`), มีโหมด `--watch` อัปเดตเอง | ส่วนโค้ดใช้ tree-sitter บนเครื่อง **ฟรี** · ส่วนเอกสาร/PDF เรียก LLM ทีละชิ้น ถ้าใช้ API key จะ **เสียเงินจริง** (ราว $0.07 ต่อเอกสาร) · มี fork และชื่อแพ็กเกจคล้ายกันหลายตัว เสี่ยงลงของปลอม | ใช้เฉพาะ code graph บนเครื่อง dev, pin เวอร์ชันจาก repo ทางการ, ให้บอตอ่านไฟล์ผลลัพธ์แทนการไล่อ่านโค้ด (ประหยัดโควตา) |
| [GitHub MCP server (ทางการ)](https://github.com/github/github-mcp-server) | อ่าน repo, issues, PR | ฟรีสำหรับบัญชี GitHub (ยังไม่ยืนยันเงื่อนไขบัญชีฟรี) · มีโหมด read-only (`X-MCP-Readonly` หรือ `/readonly`) และเลือก toolsets ได้ | ใช้แบบ read-only + toolsets `repos,issues,pull_requests` ด้วย token สิทธิ์อ่านอย่างเดียว |
| [Serena](https://github.com/oraios/Serena) | เครื่องมือโค้ดระดับ symbol ผ่าน LSP | โอเพนซอร์ส ฟรี · ทับซ้อนกับเครื่องมือของ Claude Code | ใช้กับ session ของ dev ไม่จำเป็นกับบอต Discord |
| Claude Code skills / subagents / hooks / MCP tool search | ความสามารถในตัว | รวมอยู่ในแผน Claude อยู่แล้ว · MCP tool search เปิดเป็นค่าเริ่มต้น ช่วยไม่ให้ MCP หลายตัวกิน context | ใช้เป็นแกนหลัก |

ข้อควรระวัง "auto update": อัปเดตอัตโนมัติ = รับโค้ดใหม่โดยไม่ผ่านการตรวจ (supply-chain risk)
แนวทาง: pin เวอร์ชัน แล้วอัปเดตเป็นรอบ ๆ ผ่าน git (มี diff ให้ตรวจ) แทนการใช้ `@latest`

## 3. สถานะ plugin Discord ทางการ

- เวอร์ชันล่าสุดยังเป็น 0.0.4
- ปัญหาที่ Anthropic รับรู้แล้ว:
  - [#6535](https://github.com/anthropics/claude-plugins-official/issues/6535) ปุ่มอนุมัติคำสั่งถูกส่งถึงทุกคนที่คุย DM ได้ ไม่ใช่แค่ owner (ตรงกับที่เราเจอ)
  - [#6929](https://github.com/anthropics/claude-plugins-official/issues/6929) กดปุ่มอนุมัติก่อนพิมพ์ DM ครั้งแรกแล้ว reply พังทั้ง session
  - [#1174](https://github.com/anthropics/claude-plugins-official/issues/1174) ข้อความไม่ถูกส่งหลังกด Allow/Deny
  - [#965](https://github.com/anthropics/claude-plugins-official/issues/965) ขอให้ส่งปุ่มอนุมัติไปห้องแทน DM
- ผลต่อเรา: ห้ามเปิด DM ให้คนที่ไม่ใช่ owner ถ้ายังใช้โหมด "ถามก่อนทุกครั้ง" (แอปเตือนให้แล้วใน v0.4.0)

## 4. Sandbox

- Sandbox ของ Claude Code ยังไม่รองรับ Windows แบบ native (ต้องใช้ WSL2)
- ตอนนี้จึงพึ่ง permission rules + hook `guard.ts`
- ถ้าย้ายบอตไปรันใน WSL2 จะเปิด sandbox ของ Bash ได้ (บันทึกเป็นงานอนาคต)

## 5. ค่าใช้จ่าย Claude

- บอตใช้โควตาก้อนเดียวกับแผน Claude ของบัญชีที่ล็อกอิน
- จะเสียเงินเพิ่มก็ต่อเมื่อเปิด "extra usage / usage credits" ไว้ที่ claude.ai → Settings → Usage
- ควรตั้งเพดานเป็น 0 หรือปิดไว้ (มีรายงานว่าปิดแล้วอาจขึ้น rate limit เร็ว ให้ทดสอบหลังปิด)
- ราคา API ต่อ 1M token (ข้อมูล 2026-10-06) ใช้ดูสัดส่วนการกินโควตาคร่าว ๆ:

| โมเดล | input | output | เทียบ Sonnet |
|---|---|---|---|
| Haiku 5.5 | $0.10 | $0.50 | ~1/20 |
| Sonnet 5.5 | $2 | $10 | 1× |
| Opus 5.5 | $4 | $20 | ~2× |
| Fable 5.1 | $10 | $50 | ~5× |

- effort สูงขึ้น = คิดนานขึ้น = กินโควตามากขึ้น (Fable คิดตลอดเวลา ปิดไม่ได้)
