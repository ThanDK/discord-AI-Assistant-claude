# คลัง: PROGRESS ก่อนจัดใหม่เมื่อ 2026-11-10

> **ไฟล์นี้เป็นประวัติ ไม่ใช่สถานะปัจจุบัน** ย้ายออกจาก [PROGRESS](../PROGRESS.md) เมื่อ 2026-11-10 ตามที่ผู้สร้างสั่งให้จัดเอกสาร · เนื้อหาตามเดิมทุกตัวอักษร แก้เฉพาะ path ของลิงก์

# งานที่ค้างอยู่ / วิธีทำต่อ (อัปเดต 2026-11-10 · v0.6.1 อยู่ใน `main` มี tag แล้ว · ตัวแก้ของ v0.6.1 ยังรอผู้สร้าง deploy)

> **เริ่ม session ใหม่:** บอก Claude ว่า "อ่าน docs/HANDOFF.md แล้วทำต่อ"
> - [HANDOFF.md](../HANDOFF.md) คือเอกสารส่งต่อหลัก มีสถานะ งานค้าง กฎ และกับดักครบ
> - [ROADMAP.md](../ROADMAP.md) คือลำดับงานที่ตกลงแล้ว · [VISION.md](../VISION.md) คือเป้าหมาย
> - [FEATURES.md](../FEATURES.md) คือความสามารถทั้งหมด ทำแล้ว / บางส่วน / ยังขาด · หน้าสรุปแบบเว็บ: https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy
> - skill `project-handoff` กับ `coordinator-working-style` โหลดเองอัตโนมัติ

## สถานะ

- **v0.6.0 (2026-11-10, ผู้สร้างสั่ง "merge เข้า main เลย และอัพ version"):** `main` เท่ากับ `develop` · tag `v0.6.0` · สรุปและตัวเลขอยู่ใน [VERSIONS.md](../VERSIONS.md) · แอปบนเครื่องจริงรันจาก `2941e61` ไม่ต้อง deploy เพิ่ม · ยังไม่ได้ทำ: `/code-review ultra` (ผู้สร้างรันเอง), อัปเดตหน้าสรุป artifact, แผนที่โค้ดแบบคลิกได้, ย้ายเครื่องจริง · บรรทัดถัดจากนี้เขียนก่อนรวม อ่านเป็นประวัติ
- **ล่าสุด (2026-11-10, `develop` push แล้ว · แอปบนเครื่องจริงเป็น `c02def7` ตั้งแต่ 08:50 · ลองระบบ role กับบอตจริงแล้ว ถูกต้องทุกข้อที่ลอง (Admin ผ่าน, คนที่ไม่ใช่ Admin ถูกปฏิเสธใน session เดียวกัน) · ระบบโฟลเดอร์ชุดเดียว (role → policy ของการ์ด → ไฟล์ `--settings` ตอนเปิดบอต) และการ์ดที่หนาขึ้นเสร็จแล้ว แก้เรื่องไฟล์แนบอ่านไม่ได้ตอนไม่มี Admin ไปด้วย ([research/attachment-inbox-2026-11-10.md](../research/attachment-inbox-2026-11-10.md)) · สถานะ deploy ดู HANDOFF):** หน้าเว็บผ่าน Tailscale เร็วขึ้นตาม [ADR-006](../ADR-006-web-speed-over-tailscale.md) · ระบบ role และหน้าเว็บ Angular ทุกหน้าที่ `/app/` ทุกทางเข้าไปหน้าใหม่ และลบหน้าเก่าแล้ว ([ADR-005](../ADR-005-roles-and-angular-web.md)) · ขั้นถัดไปคือผู้สร้างลองบนบอตจริง ตามหัวข้อ "งานใหม่ 2026-11-06" ใน [HANDOFF.md](../HANDOFF.md)
- **รวมเข้า `main` แล้ว (ผู้สร้างสั่ง 2026-11-05):** `main` เท่ากับ `develop` · ยังไม่ tag `v0.5.6` · PRODUCTION-CHECK ข้อ A2-A9 ยังไม่ครบ · สิ่งที่ ANKIDUN ควรรู้และปัญหาที่พบอยู่ใน [HANDOFF.md](../HANDOFF.md) หัวข้อ "อัปเดตถึง ANKIDUN"
- **ล่าสุด (2026-11-05, `develop`):** guard ที่รันไม่ได้ปิดแล้วและ **deploy แล้ว 16:13** (`af0604d`, `ed3bc47`, restart-check True ครบ ไม่มี DM ไม่ได้รีสตาร์ตบอต) · ก่อนหน้านี้ถ้า guard พัง เครื่องมือจะทำงานต่อโดยไม่มีด่านตรวจ ([ผลทดลอง](../research/hook-failure-2026-11-05.md)) · owner รีสตาร์ตบอตจากเว็บ 16:17 และ session ใหม่ใช้ hook ใหม่แล้ว · **พิสูจน์บนบอตจริงแล้ว 16:23:** DM ขอให้อ่านไฟล์นอกโฟลเดอร์ถูก guard ปฏิเสธ · ข้อความเรื่อง "ยังไม่ deploy" ในบรรทัดถัดไปเขียนก่อนหน้านั้น
- **v0.4.0** มี tag `v0.4.0` · **v0.5.6** รวม ROADMAP Stage 0-1, 2.1-2.3 และงานของ ANKIDUN อยู่ใน `main` และรันบนเครื่องจริงแล้ว ยังไม่ tag
- **ตำแหน่งของ autonomous run ของ ANKIDUN (เขียนก่อน deploy):** **1.1 เสร็จ** (`f1c4594`: release copy + rollback, R-19, supervisor) · **1.2 เสร็จ** (`10b250e`: guard allowlist R-8, policy ต่อ workspace, `disableAllHooks:false`, fsync, SETTINGS-2) · ทดสอบบนเครื่อง dev แล้ว ยังไม่ deploy ที่ production · **1.3 เสร็จ** (`d52d4d0`: workspace storage, API, หน้า Workspace) · **1.4 เสร็จ** (`a295400`: สลับ workspace ผ่าน botctl, ย้ายออกจาก repo, resume policy) · **1.5 เสร็จ** (`059ab9a`: หน้าการใช้งาน) · **1.6 เสร็จ** (audit v0.5.0 ขั้น 0-5: [REPORT](../review/v0.5.0-audit/REPORT.md) 30 ข้อ high 0, แก้ 19 ข้อ, gap 11 ข้อ) · **2.1 เสร็จ** (`f5780bb`: ออกแบบ ADR-003 + worker kit `/director-inbox`) · **2.2 เสร็จ** (`e98aca2`: repo memory ฝั่ง director + กฎ guard + สคริปต์ token · แก้ตาม verifier `6f4940f`, `bfb89aa`) · **2.3 เสร็จ** (`a3a37bf`: หน้า admin 5 หน้า) · **run จบที่ 2.3 ตามแผน** · ลำดับของ run: 1.1 → 1.6 → 2.1 → 2.2 → 2.3 แล้วหยุด · **ต่อมา ANKIDUN ตัดสินใจลดหน้าเว็บ** (`ce31915` ถึง `81b8631`: 15 หน้าเหลือ 11, 49 ช่องเหลือ 17, ป้าย 148 เหลือ 8, hook เปิดเสมอ · owner คนที่สองเป็นผู้ริเริ่มและตัดสินใจ รายการละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาตรวจและอนุมัติ และผู้สร้างยังไม่ได้ตรวจ: [ADR-002](../ADR-002-settings-schema-and-workspaces.md) หัวข้อสุดท้าย) · **แล้วจึงเปลี่ยนเป็นคำสั่ง slash** (`fb7c0d8` เป็นต้นมา: `/on` `/off` `/clear`, ห้องที่ปิดจริง, ลบ DM ระบบ, โฟลเดอร์ Claude Code ของบอต · ANKIDUN เป็นผู้ริเริ่มและตัดสินใจ รายละเอียดมาจากข้อเสนอของ coordinator AI ที่เขาอนุมัติ · ผู้สร้างยังไม่ได้ตรวจ · **ยังไม่เคยทดสอบกับ Discord จริง**: [ADR-004](../ADR-004-slash-commands-and-system-dms.md), [LOCAL-RUN.md](../LOCAL-RUN.md)) · การตัดสินใจที่รอ owner ดูอยู่ใน [ROADMAP.md](../ROADMAP.md) "Decisions to review" และขั้นบน production อยู่ใน [PRODUCTION-CHECK.md](../PRODUCTION-CHECK.md)
- **production ตามที่ตรวจล่าสุด 2026-11-04:** บอตเปิดอยู่ (session `discord-coordinator` เริ่ม 15:15 · ไม่ได้เปิดจากแอป ไม่มีใน admin log รอ owner ยืนยันว่าใครเปิด · การเปิด/รีสตาร์ตส่ง DM ต้องให้ owner อนุมัติก่อน) · แอปตั้งค่าตัวจริงรันตั้งแต่ 15:48 (pid 22572) ไม่มี stop/crash ตั้งแต่เริ่ม devlog · push ต้องได้ "yes" จาก owner

| งาน | สถานะ |
|---|---|
| P1 Login with Discord · P3 Funnel | ใช้ได้จริง (local + จากข้างนอก, IP จริงใน log) · Funnel เปิด, Cloudflare ปิด |
| ADR-002 | อนุมัติทั้ง 6 ข้อ (`dd1beb9`) · admin log 365 วัน ไม่อนุมัติ |
| P2 Hono + S1 schema + แก้ตาม audit | deploy แล้ว (`1403354`, `dc0ea82`, `05207ac`, `d00946a`) |
| DevOps (CI, scan, toolchain) | commit + push แล้ว (`f92a7bf`) |
| audit v0.5 กลุ่ม 1 | เสร็จ (`df91f2d`, `5daba5d`, `e0fce5e`) ยกเว้น guard attack อิสระ → `/code-review ultra` ของ owner |
| S2 หน้าเว็บจาก schema | deploy แล้ว (`28f3de5`, `bf4a968`) **รอ owner ดู UI** (ROADMAP 0.3) |
| VISION + ROADMAP | owner ยืนยันแล้ว (`7cec3d4`, `bbb0a69`, `962b200`, `89b8efc`) · ROADMAP 2.5 ไอเดียจาก OpenClaw (`e608f44`; ไม่ใช้ OpenClaw เอง ดู [research/openclaw.md](../research/openclaw.md)) · FEATURES.md (`d47949d`) |
| 0.1 delta audit | เสร็จ (`331e9ef`): 0 high, 6 medium |
| 0.2 must-fix (SETTINGS-3/4/5, FRONTEND-1, OPS-1, ข้อความที่อ้างเกินจริง) | เสร็จ (`3f7ea79`) deploy แล้ว |
| 1.1 ส่วน log: devlog + โหมด debug ของ owner + เก็บ stdout/stderr | **เสร็จ deploy แล้ว** (2026-11-04) |
| 1.1 ส่วนที่เหลือ: release copy + rollback, R-19, supervisor | **เสร็จ** `f1c4594` (branch `claude/ankidun-v0.5`) · release-test 31/31 · deploy แล้ว 2026-11-05 |
| 1.2 S3: guard allowlist (R-8), policy ต่อ workspace, lockdown, fsync | **เสร็จ** `10b250e` · guard 179/179 · ต้องรีสตาร์ตบอต 1 ครั้งบน production (check list) |
| 1.3 W1: workspace storage, API, หน้า Workspace | **เสร็จ** `d52d4d0` · workspaces 20/20 |
| 1.5 C1: หน้าการใช้งาน (คำตอบ, token, ค่าประมาณเทียบ API ต่อวัน) | **เสร็จ** `059ab9a` · usage 14/14 · ดูกับข้อมูลจริงใน production check list |
| 1.4 W2: สลับ workspace (botctl), ย้ายออกจาก repo, resume policy | **เสร็จ** `a295400` · switch 46/46 · สลับจริง/ย้าย/trust อยู่ใน production check list |
| 1.6 audit v0.5.0 (skill `pre-release-audit` ขั้น 0-5) | **เสร็จ** · REPORT `93f477f` + แก้ 19 ข้อในรอบเดียว (subagent model/background ใน guard, ชื่อ LAN, deploy rollback, lock ตอน `run`, ตรวจ subscription ซ้ำหลัง login, `/active` เก่าไม่ถูกทำ, quiet grace, usage ไม่บล็อกแอป, ...) · gap 11 ข้อใน GAPS · ขั้น 6-7 (tag, artifact, push) และ `/code-review ultra` (1.7) รอ owner |
| Stage 1 ส่วนที่เหลือ | 1.6 ขั้น 6-7 และ 1.7 เป็นของ owner |
| คำสั่ง slash, ห้องที่ปิดจริง, DM ระบบ, `/help`, การ์ด, สรุป log (การตัดสินใจของ ANKIDUN 2026-11-05, **v0.5.6** ยังไม่ tag) | **เสร็จบนเครื่อง dev** `fb7c0d8` เป็นต้นมา · ผ่านเทสต์ที่ไม่ต่อ Discord (unit 707 หลังแก้ห้องที่กลับมาเปิดหลังสั่งปิด) **คำสั่งในห้องจริงยังไม่ได้ทดสอบ** · อยู่ใน `main` และรันบนเครื่องจริงแล้ว · ยังไม่มีบันทึกว่าผู้สร้างตรวจ · พรีวิวตัวตนและบุคลิก (ส่วน D) อยู่ท้ายหน้าบอต `dc8fc6c` ยังไม่เชื่อมกับบอต · สรุปทั้ง branch สำหรับผู้สร้างอยู่ใน [HANDOFF.md](../HANDOFF.md) |
| ลดหน้าและค่าบนเว็บ (การตัดสินใจของ ANKIDUN 2026-11-05) | **เสร็จ** `ce31915` ถึง `81b8631` · นับจาก staging จริงหลังงาน slash: 11 หน้า 14 ช่อง 8 ป้าย · ค่า internal 32 ตัวทำงานเหมือนเดิม · deploy แล้ว 2026-11-05 · ยังไม่มีบันทึกว่าผู้สร้างตรวจ |
| 2.3 หน้า admin: ตั้งค่า director, Workers (กิจกรรม director, คลัง MCP และบัญชี Claude เอาออกจากเมนูตามแถวบน) | **เสร็จ** `a3a37bf` · director 11/11 · ตรวจบน staging ด้วย browser |
| 2.2 repo memory: clone, credential helper, กฎ guard, `setup-memory-token.cmd`, template | **เสร็จ** `e98aca2` · memory 11/11 · guard 251 · ใช้จริงหลังขั้นของ owner (check list 2.2) |
| 2.1 ADR-003: รูปแบบ Issue/label/รายงาน, token, กฎ guard + worker kit | **เสร็จ** `f5780bb` · worker-kit 5/5 · ฝั่ง director สร้างใน 2.2 |
| เครื่อง dev ของ ANKIDUN (clone ใหม่) | **รันชุดเทสต์ได้เท่ากับ production แล้ว** (2026-11-04): สคริปต์ไม่ฝัง path ของเครื่องเดิม, staging เริ่มจาก example + ID ทดสอบ, `check-toolchain` ตรวจว่า `bun` เป็น `bun.exe` · ผลอยู่ใน [HANDOFF.md §7](../HANDOFF.md) |

## owner ต้องทำ

ดู [HANDOFF.md §5](../HANDOFF.md) (ดู UI, ยืนยันแพ็กเกจ Max ด้วย `/status`, 2FA ของ Discord ทั้ง 2 owner และ Tailscale, อัปเดต git, ตั้งค่า GitHub, ล็อกสิทธิ์โฟลเดอร์ R-1, ลบเครื่อง `aperture` ถ้าไม่ใช้, `/code-review ultra` ตอนปิดเวอร์ชัน)

## ถัดไป (Claude)

ทำตาม [ROADMAP.md](../ROADMAP.md) · รายละเอียดและเงื่อนไขว่าเสร็จใน [HANDOFF.md §6](../HANDOFF.md)

## การทดสอบ

กติกา (owner, 2026-11-04): ระหว่างทำฟีเจอร์ เขียนเทสต์ของฟีเจอร์นั้นแล้วรันชุดอัตโนมัติที่มีอยู่ 1 รอบก่อน commit/deploy ไม่มีรีวิวแบบหลาย agent · full audit ทำครั้งเดียวตอน pre-release (ROADMAP 1.6/1.7) ด้วย skill `pre-release-audit` (subagent พอประมาณ) · `/code-review ultra` owner สั่งเอง

ดู [HANDOFF.md §7](../HANDOFF.md) · ผลล่าสุด (`6f9ce88` บนเครื่อง dev, 2026-11-05 · รอบเก็บเอกสารแก้ห้องที่กลับมาเปิดหลังสั่งปิด แล้วรันซ้ำเฉพาะ checks, scan, local-api และ shutdown) · **ไม่มีชุดไหนต่อ Discord จริง** · ส่วนที่เครื่อง dev ตรวจไม่ได้: [PRODUCTION-CHECK.md](../PRODUCTION-CHECK.md) และ [LOCAL-RUN.md](../LOCAL-RUN.md)

| ชุด | ผล |
|---|---|
| `scripts\ci\checks.ps1` | 6/6 |
| guard | 327 |
| bun test settings | 707/707 |
| memory (2.2 API บน staging) | 11/11 |
| director (2.3 API บน staging) | 11/11 |
| workspaces (W1 API บน staging) | 20/20 |
| switch (W2 บน staging + launch-args) | 47/47 |
| usage (C1 API บน staging) | 14/14 |
| release (1.1: deploy, rollback, settings-stop, supervisor) | 31/31 |
| settings-api | 37/37 |
| staging | 23/23 |
| oauth | 11/11 |
| funnel | 18/18 |
| API บน staging | 53/54 (ข้อ lookup owner ต้องใช้ token จริง) |
| http | 64/64 |
| shutdown | 12/12 |
| launcher (Start-Clean เก็บ output) | 5/5 |
| scan (OSV + gitleaks) | สะอาด |
| restart-check | ผลครั้งล่าสุดบน production ก่อน run นี้: deploy devlog, สคริปต์ค้างใน launcher เดิม (แก้แล้ว) · ตรวจหลังแอปขึ้น 7/7 True ไม่มี DM · ฉบับใหม่ (1.1) ยังไม่เคยรัน: PRODUCTION-CHECK C1 |
