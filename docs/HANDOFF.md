# HANDOFF: ส่งต่องานให้ session ถัดไป (2026-11-04, หลัง ADR-002 `fba9d88` + P2 `1403354` + S1 `05207ac` + body limit `dc0ea82` + แก้ตาม audit `d00946a` — ดู `git log -8`)

> **ถ้าคุณคือ Claude ที่เพิ่งเริ่ม session ใหม่ในโปรเจกต์นี้ ให้อ่านไฟล์นี้ก่อน** แล้วทำตาม skill `project-handoff` (โหลดเองอัตโนมัติ)
> ไฟล์นี้คือ "สมองที่ส่งต่อ" ของโปรเจกต์ ทุก session ต้องอัปเดตก่อนจบงานหรือก่อน context เต็ม

## 0. ลำดับการอ่าน (ใช้ context น้อยที่สุด)

| ลำดับ | ไฟล์ | อ่านเพื่อ |
|---|---|---|
| 1 | ไฟล์นี้ | สถานะทั้งหมด งานค้าง กับดัก |
| 2 | `.claude/skills/coordinator-working-style/SKILL.md` | วิธีทำงานที่ owner บังคับ (โหลดเองเมื่อทำงานในโปรเจกต์นี้) |
| 3 | [PROGRESS.md](PROGRESS.md) | ขั้นตอนของ owner + คำสั่งทดสอบ |
| 4 | [GAPS.md](GAPS.md) | สิ่งที่ยังขาด เรียงตามความสำคัญ |
| 5 | [ADR-001](ADR-001-login-and-rework.md) | การตัดสินใจเรื่อง login + rework (อนุมัติ A แล้ว) |
| 5b | [ADR-002](ADR-002-settings-schema-and-workspaces.md) | schema เดียว + projector + botctl + workspace, แผนเฟส, **6 ข้อที่รอ owner ตัดสินใจ** |
| 6 | `docs/research/*.md` (ถ้ามี) | ผลวิจัย setting เชิงลึกจาก subagent (ดูข้อ 6B) |
| 7 | [VERSIONS.md](VERSIONS.md) | ประวัติเวอร์ชัน (อ่านเฉพาะเมื่อต้องการ) |

**ประหยัด context:**
- อย่าอ่าน `server.ts` (~790 บรรทัด) หรือ `app.js` (~1,200 บรรทัด) ทั้งไฟล์
- ใช้ Grep หาชื่อฟังก์ชัน/route แล้ว Read เฉพาะช่วง
- ถ้าต้องการภาพรวมการเรียกกัน ใช้ Graphify (ข้อ 8)

## 1. โปรเจกต์นี้คืออะไร

- **บอต Discord ชื่อ ClaudeAI** = Claude Code session ที่รันผ่าน plugin ทางการ `discord@claude-plugins-official` v0.0.4
  - client `1567009135143420087`
  - เซิร์ฟเวอร์ IT LEARNING `1269292306285203537`
- **owner** = `300861432600330240` (ณ 2026-11-04) · `667670291333382145` "Muedutun" เป็นบัญชีทดสอบ owner ลบเองแล้ว (03:18Z ตั้งใจ)
- **ANKIDUN** `421631328803356672`
  - เดิมเป็น viewer ที่เปิด DM ไว้ (**owner ตัดสินใจแล้วว่าคงไว้** "เป็นเพื่อนไว้ใจกัน ปลอดภัย" อย่าถามเรื่อง DM ซ้ำ)
  - **ณ 2026-11-04 อยู่ใน `owners` ของ `bot.config.json`** ซึ่งขัดกับข้อมูลว่าเหลือ owner คนเดียว → รอ owner ยืนยัน (§5)
- **แอปตั้งค่า** (`settings-app/`)
  - Bun + SPA ภาษาไทย สำหรับ owner เท่านั้น
  - คุมบอต สิทธิ์ ห้อง ผู้ใช้ tunnel และ login
- **เป้าหมายระยะยาว:** บอตเป็น "coordinator" ของ dev 2 คน (A, B) ที่ใช้บัญชี Claude เดียวกันคนละเครื่อง
  - มีคำสั่ง `/progress-record` (บันทึกความคืบหน้าจากหลายห้อง + GitHub + code graph)
  - และ `/progress-next` (วางแผนงานถัดไปให้ A/B)
  - **ยังไม่ได้สร้าง** owner ให้ทำหลังแอปพร้อมและหลัง `/ultrareview`
- **repo:** private `ThanDK/discord-AI-Assistant-claude` (branch `main`)
  - tag: `v0.1.0` ถึง `v0.4.0`
  - v0.5.0 กำลังทำ

## 2. กฎเหล็ก (ห้ามฝ่า ไม่มีข้อยกเว้น)

1. **ตอบ owner เป็นภาษาไทยเสมอ** ส่วน code, identifier และ commit message ใช้ภาษาอังกฤษ
2. **"ขอข้อมูลจากฉันเพียง Bot Token และ Client ID เท่านั้น"**
   - ส่วนอื่นตรวจ ติดตั้ง และจัดการเอง
   - secret ทุกตัวให้ owner ใส่ผ่านสคริปต์บนเครื่อง (`setup-token.cmd`, `setup-discord-login.cmd`)
3. **"ใช้เอกสาร Anthropic อย่างเป็นทางการล่าสุด ห้ามใช้ Plugin ปลอม ห้ามเปิดเผย Token และห้ามข้ามระบบความปลอดภัย"**
4. **ห้ามอ่านหรือพิมพ์ไฟล์ลับ:** `.local/*` (ยกเว้นดูชื่อไฟล์ หรือใช้ `Test-Path`), `logs/`, `~/.claude/channels/discord/.env`
   - เทสต์บน staging อ่าน `tests/staging/.local/settings.key` ได้ เพราะเป็นของสำเนา
5. **ห้ามทำให้เกิด DM หรือโพสต์ใน Discord** ("ไม่ต้อง spam")
   - การรีสตาร์ตบอต การ login แบบ DM และการเปิด tunnel ใหม่ จะส่ง DM ถึง owner
   - **ถามก่อนทุกครั้ง** ทดสอบบน staging (safe mode) เท่านั้น
   - deploy ได้แค่การรีสตาร์ตแอปตั้งค่าด้วย `tests\restart-check.ps1` (ไม่ส่ง DM)
6. **หาต้นเหตุก่อนแก้** ห้ามแก้ปลายเหตุเอาหน้ารอด
7. **ใช้ของสำเร็จรูปที่ตรวจแล้ว** แทนการเขียนระบบความปลอดภัยเอง
   - dependency ทุกตัว: ตรวจว่าเป็นของทางการ, ดู OSV, ใช้เวอร์ชันที่ออกมาแล้วอย่างน้อย 14 วัน (ยกเว้น security fix), pin แบบตรงตัว + lockfile
8. **ของฟรีต้องฟรีตลอด** ห้ามเปิดอะไรที่อาจคิดเงิน (extra usage, โมเดลแพงโดยไม่ถาม, บริการเสียเงิน)
9. **ห้ามสร้าง `CLAUDE.md` ที่ root ของ repo**
   - บอตรันจาก `bot/` ซึ่งอยู่ใน repo และจะโหลดไฟล์นั้นเป็นคำสั่ง
   - ห้ามรัน `graphify install` ที่ root ด้วยเหตุผลเดียวกัน
10. **ห้ามเลี่ยงการปฏิเสธของ auto-mode classifier**
    - ถ้าถูกปฏิเสธ ให้บอก owner ว่าต้องทำอะไรเอง
    - ตัวอย่างที่ถูกปฏิเสธ: เริ่ม cloudflared เอง, อ่าน token login จาก DM
11. **ห้ามรัน `/ultrareview` เอง** (เสียเงิน owner ต้องสั่งเอง)
12. **Commit ได้** (owner ให้ทำงานบน `main` ใน repo ตัวเอง)
    - commit message ที่มี quote ใช้ `git commit -F <file>` เสมอ (PowerShell 5.1 ทำ quote พัง)
    - ท้าย commit ใส่ `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
    - **push ต้องถาม owner ก่อน** (ยังไม่เคย push ใน session นี้ หากจะ push ให้ถาม)

## 3. แผนที่ระบบ

```
                 Internet
   ┌───────────────┴────────────────────────────┐
   │ Cloudflare Quick Tunnel (*.trycloudflare)   │ Tailscale Funnel https://sonyae.tail90a0b5.ts.net
   │  + Cloudflare email-OTP gate (--allowed-mail)│  (ยังปิดอยู่; เปิดได้หลังตั้ง OAuth secret)
   └──────┬──────────────────────────────────────┘        │
          │ cloudflared (persistent, pid ใน .local/tunnel.json)  │ tailscaled (Windows service)
          ▼                                                 ▼
   127.0.0.1:7878  ◄── local listener ──┐      127.0.0.1:7879  ◄── public listener (viaPublic)
   (settings app: Bun, server.ts)        └──── same handle(req, viaPublic) ────┘
          │  runScript() → powershell discord-bot.ps1 <cmd>
          ▼
   discord-bot.ps1 ── start/stop ──► claude --channels plugin:discord@claude-plugins-official
                                         (cwd = bot/, window แยก, pid ใน bot/.bot.pid)
                                         └─ Bun MCP server ของ plugin ─► Discord Gateway
   hooks ของบอต (bot/.claude/settings.json): guard.ts (PreToolUse *), audit.ts (PostToolUse *), notify.ts (SessionStart)
```

### ความเชื่อใจ (trust model)

- **local**
  - request บน 7878 ที่ Host = `localhost:7878`/`127.0.0.1:7878` และไม่มี header `cf-connecting-ip`/`cf-ray`
  - ใช้ key บนเครื่องได้ (`settings.cmd` เปิดพร้อม key)
- **tunneled (Cloudflare):** มี header ของ Cloudflare ใช้ได้แค่ session ที่ได้จาก login แบบ DM-link หรือ OAuth
- **viaPublic (Funnel)**
  - ทุก request บนพอร์ต 7879
  - ไม่เชื่อ header ใด ๆ, ไม่เคยเป็น local, ถือเป็น https เสมอ
  - IP = ค่า**สุดท้าย**ของ `X-Forwarded-For` (Tailscale เขียนค่านี้เอง)
  - ตอบเฉพาะ Host = `oauthBaseUrl` (ไม่ตรงได้ 421)
  - login ได้ทาง **Discord OAuth เท่านั้น** (ไม่มี DM-link, ไม่มี key)
- **session:** owner เท่านั้น (ตรวจกับ `owners` ทุก request)
  - hash เก็บใน `.local/sessions.json`
  - cookie `sid` เป็น HttpOnly + SameSite=Lax (+Secure เมื่อเป็น https)
  - หมดอายุเมื่อไม่ใช้ 3 วัน และไม่เกิน 7 วันนับจาก login
- **CSRF:** ทุก mutation ต้องมี `X-Requested-With` + Origin อยู่ใน allowlist (local หรือ tunnel URL ปัจจุบัน หรือ `oauthBaseUrl`)
- **Host allowlist:** กัน DNS rebinding (421) และมี rate limit ต่อ IP ทุกทาง login

### ไฟล์และข้อมูล

| ที่อยู่ | คืออะไร | git |
|---|---|---|
| `bot.config.json` | config หลักของแอป | ignore (มี `bot.config.example.json`) |
| ↳ ค่าใน config | `owners` model effort permissionMode sessionName settingsPort remoteAccess autoStartBot triggers channelModes notify + ค่าที่ยังไม่มี type: `remoteEmails` `oauthBaseUrl` `publicPort` (type `Config` ใน `lib/store.ts` มี `[k: string]: unknown`) | |
| `~/.claude/channels/discord/access.json` | ของ plugin: dmPolicy allowFrom groups pending mentionPatterns ackReaction replyToMode textChunkLimit chunkMode (plugin อ่านใหม่ทุกข้อความ) | นอก repo |
| `~/.claude/channels/discord/.env` | **token บอต ห้ามอ่าน** | นอก repo |
| `bot/.claude/settings.json` | สิทธิ์ของบอต + hooks + `disableClaudeAiConnectors` + `deniedMcpServers` (แอปเขียน) | track (GAPS: ควร generate) |
| `bot/.claude/settings.local.json` | `syncClaudeAiPlugins/Skills: false` | track |
| `bot/CLAUDE.md` | คำสั่งประจำของบอต | track |
| `bot/roles.json` | บทบาท owner/dev/viewer + คำสั่งที่แต่ละคนใช้ได้ | ignore |
| `.local/` | ACL ให้เฉพาะ owner: `settings.key` `sessions.json` `tunnel.json` `tunnel.log*` `tunnel-notified.json` `listen.json` `restart.json` `settings.pid` และ `discord-oauth-secret` (**ยังไม่มี**) | ignore |
| `logs/admin-YYYY-MM.jsonl` | ใครแก้อะไร (แหล่งความจริงเมื่อสงสัยว่าใครเปลี่ยนค่า) อ่านใน PS 5.1 ด้วย `-Encoding UTF8` | ignore |
| `logs/audit-*.jsonl` | ทุกเครื่องมือที่บอตใช้ + การบล็อกของ guard | ignore |

### โค้ด (บรรทัดโดยประมาณ)

| ไฟล์ | บรรทัด | หน้าที่ |
|---|---|---|
| `settings-app/server.ts` | ~880 | **Hono** (P2): middleware `secureHeaders` → no-store → host check + `makeCtx` → `bodyLimit`; route `app.get/post(...)` ของ auth, `api(method, path, fn)` ของ `/api/*`; `afterChange`/`saveLegacy` (S1); 2 listener ส่ง `viaPublic` เข้า `app.fetch` |
| `lib/settings/` | ~700 | **S1** schema เดียว: `meta.ts` (`m()`, `SCHEMA_VERSION`), `schema/*.ts` (41 ค่า 10 กลุ่ม + `locked.ts`), `leaves.ts`, `migrations.ts` (v1-v5), `service.ts` (`settings()`, `applyChanges`, `riskGate`, `schemaInfo`) |
| `lib/store.ts` | ~430 | อ่าน/เขียนไฟล์ทั้งหมด, defaults (มาจาก schema แล้ว), presets สิทธิ์, HOOKS, roles · import schema ได้ (pure) แต่ห้าม import `settings/service` (วน) |
| `lib/auth.ts` | 149 | sessions, key, one-time link, rate limit, cookie |
| `lib/oauth.ts` | 74 | Discord OAuth2 + PKCE (oauth4webapi 3.8.8) |
| `lib/tunnel.ts` | 136 | คุม cloudflared ผ่านสคริปต์, adopt หลังรีสตาร์ต, backoff |
| `lib/listen.ts` | 151 | โหมด "ฟังทุกข้อความ" แบบมีเวลาหมด |
| `lib/discord.ts` | 87 | REST ของ Discord (users, channels, DM) |
| `lib/script.ts` | 28 | `runScript` (safe mode ยอมแค่ `state` `tunnel-status` `funnel-status`) |
| `lib/logs.ts` | 29 | อ่าน log |
| `hooks/guard.ts` | 199 | allowlist ทุกเครื่องมือของบอต (ไม่พึ่งไฟล์อื่น) |
| `hooks/audit.ts`, `notify.ts` | 20, 35 | log, DM online/offline |
| `public/app.js` | 1,180 | SPA: `PAGES` (render), `MOUNTS` (โหลดหลัง render), `ACTIONS` (data-action), `CHANGES` (data-change), `html`` ` escape อัตโนมัติ |
| `discord-bot.ps1` | ~560 | ทุกคำสั่งจัดการ (ดู `ValidateSet`) รวม `funnel-*` ใหม่ |

**route ของ API** (`/api/...`)
- **S1:** `GET schema` (JSON Schema + `x-*` + defaults + groups + locked, ETag), `GET settings`, `PATCH settings` `{changes:[{path,from,to}], confirm?}` → 409 (ชนกันรายช่อง) / 428 (ต้องยืนยัน) / 403 (ล็อก หรือ critical จากนอกคอม)
- `GET` me, state, lookup/:id, status, logs, funnel
- `PUT` config, dm-policy, users/:id, channels/:id, triggers, delivery, permissions, hooks, remote, oauth, funnel, remote-emails, notify, autostart
- `POST` bot/:id, pairing/:id/approve|deny, channels/:id/active, remote/rotate, key/rotate
- `DELETE` users/:id, channels/:id, channels/:id/active, sessions/:id, sessions

**route ของ auth**
- `GET` /auth/methods, /auth/discord/start, /auth/discord/callback
- `POST` /auth/link, /auth/key, /auth/dm, /auth/logout

### ข้อเท็จจริงของ plugin ที่ต้องออกแบบรอบมัน (อย่า fork plugin)

- อ่าน `access.json` ใหม่ทุกข้อความ จึงแก้แล้วมีผลทันทีโดยไม่ต้องรีสตาร์ต
- ปุ่มอนุมัติสิทธิ์ไปถึง**ทุกคน**ใน `allowFrom` ([#6535](https://github.com/anthropics/claude-plugins-official/issues/6535))
- `mentionPatterns` ใช้ `new RegExp(pat,'i')`
  - แอปปฏิเสธ regex ว่าง, regex ที่จับทุกอย่าง และ nested quantifier
- `@everyone` ปลุกบอตได้
- ไม่สนข้อความจากบอตหรือ webhook
- `fetch_messages` อ่านได้เฉพาะห้องใน allowlist, 100 ข้อความล่าสุด, ไม่มี pagination

## 4. สถานะ ณ ตอนส่งต่อ

| เรื่อง | สถานะ |
|---|---|
| บอต | **ปิดอยู่** (owner เปิดเองจากแอปหรือ `start-bot.cmd`; การเปิดจะส่ง DM "ออนไลน์") |
| แอปตั้งค่า | รันอยู่ที่ 7878 + 7879 (deploy `dc0ea82` = P2 Hono + S1 schema แล้ว, `restart-check` True ทุกบรรทัด ไม่มี DM) |
| `bot.config.json` | **layout v5** (`$schemaVersion: 5`, `workspaces.coordinator` home `bot`, `activeWorkspace`) migrate ตอน deploy S1 · ไฟล์เดิมสำรองที่ `.local/backups/bot.config.2026-11-04T04-12-20-197Z.v4.json` · key เดิมครบทุกตัว |
| owners (ตาม config ณ 2026-11-04) | `bot.config.json` มี `300861432600330240` และ `421631328803356672` (ANKIDUN) · owner ลบ `667670291333382145` เอง 03:18Z (บัญชีทดสอบ ตั้งใจ) · coordinator session บอกว่า "owner เหลือคนเดียวคือ `300861432600330240`" **ซึ่งไม่ตรงกับไฟล์** (ANKIDUN อยู่ใน `owners`) ไม่ได้แตะ ให้ owner ยืนยัน |
| model / effort (config) | **opus** / medium (owner ตั้งเอง 03:38Z) |
| Cloudflare tunnel | **ปิดอยู่** (owner ปิด 03:27Z, `remoteAccess: false`, ไม่มี cloudflared) |
| Funnel จากข้างนอก | login ผ่าน Funnel ได้จริงแล้ว 03:29Z (IPv6) และ 03:38Z (มือถือ IPv4) admin log บันทึก IP จริงของ client (ตอบคำถาม §10.2 แล้ว: Tailscale ใส่ `X-Forwarded-For`) |
| Tailscale | 1.104.5 ชื่อเครื่อง `sonyae.tail90a0b5.ts.net` (100.66.142.88) · **Funnel เปิดแล้ว** (2026-11-04 03:23Z, 443 → 127.0.0.1:7879, `oauthBaseUrl` ตั้งให้อัตโนมัติ) · ยังไม่มี login ผ่าน Funnel ใน admin log ณ ตอนบันทึก |
| Login with Discord | **ใช้ได้จริงแล้ว** ทั้งการแลก code กับ Discord จริงบน localhost (admin log 03:11Z, 03:18Z) และ secret ที่ตั้งแล้ว |
| DM แจ้งเตือน "ออนไลน์"/"owner ใหม่" | **ไม่มี token แล้ว** (`d00946a`): ชี้ `https://sonyae.tail90a0b5.ts.net/` + "เข้าสู่ระบบด้วย Discord" เมื่อ tailscale เปิด Funnel ให้แอปนี้จริง, ไม่อย่างนั้นชี้ Cloudflare หรือบอกให้เปิดบนคอม (`lib/notices.ts`) |
| คำเรียกบอต | Claude, Sensei, นาย (owner ขอคง "นาย" ไว้) |
| DM policy | pairing (owner `300861432600330240` ตั้ง) |
| Graphify | 0.9.93 ใน `%USERPROFILE%\.venvs\graphify` (pip 26.2, pip-audit ผ่าน) ผลอยู่ใน `graphify-out/` (ignore) |
| owner ทำแล้ว | ข้อ 4-8 ของรายการเดิม: Tailscale, pip, เปิด console |

### commit ล่าสุด

| commit | งาน |
|---|---|
| `d00946a` | แก้ตาม audit ในโค้ดที่ P2/S1 แตะ: Hono 4.13.16 (security), body เสีย = 400, `listen.json` เสียไม่ล้ม, แจ้งเตือนไม่มี token, Funnel ตรวจผล/ชื่อเครื่อง/สิทธิ์, regex ชุดย่อยที่ปลอดภัย |
| `dc0ea82` | body limit: Hono ตอบ 413 JSON ที่ 64 KiB, Bun เป็นเพดาน 128 KiB (ไม่มี error 500 ใน log อีก) |
| `05207ac` | **S1** schema เดียว + migration v1-v5 + `GET /api/schema`, `GET/PATCH /api/settings` + endpoint เดิมบน service + bun test 81 ข้อ |
| `1403354` | **P2** route ทั้งหมดไป Hono 4.13.13 (zod 4.6.7 pin) + `tests/http-test.ps1` + ps1 ติดตั้งตาม lockfile |
| `fba9d88` | ADR-002 |
| `12c7b1b` | P3 Funnel listener + คำสั่ง + การ์ด + เทสต์ 17 ข้อ |
| `90c1fee` | ติดตั้ง dependency แบบล็อกเวอร์ชันบน clone ใหม่ + docs |
| `39a371a` | OAuth P1 |
| `bf82caa` | skill working-style |
| `ed5f5ec` | deps (Graphify, oauth4webapi) |
| `c0790cd` | docs v0.4.0 |

## 5. สิ่งที่ owner ต้องทำ (บอก owner สั้น ๆ เฉพาะที่ยังไม่ทำ)

ข้อ 1-5 เดิม (redirect, Client Secret, ทดสอบ Login with Discord, เปิด Funnel, ปิด Cloudflare) **ทำแล้ว** ณ 2026-11-04 · **การตัดสินใจ 6 ข้อของ ADR-002 อนุมัติทั้งหมดแล้ว** (2026-11-04 "Accept all"; ค่าที่ได้อยู่ใน [ADR-002 "การตัดสินใจของ owner"](ADR-002-settings-schema-and-workspaces.md#การตัดสินใจของ-owner) ใช้ตามเฟส: workspacesRoot = `%USERPROFILE%\DiscordBotWorkspaces` ใน W1, ย้าย coordinator หลัง W2, Blender ใน W2, budget + idle-reset ใน C3, อายุ audit log 90 วันทำแล้ว)

1. (ข้อเสนอที่ยังไม่อนุมัติ) เก็บ admin log 365 วัน — ตอนนี้เก็บตลอด
2. **ยืนยันว่า ANKIDUN (`421631328803356672`) ควรเป็น owner** — ไฟล์ config มีชื่ออยู่ใน `owners` แต่ข้อมูลจาก coordinator session บอกว่าเหลือ owner คนเดียว · owner ได้ DM แจ้งเตือนและกดอนุมัติเครื่องมือได้ · การลบ `667670291333382145` เป็นความตั้งใจแล้ว (บัญชีทดสอบ)
3. (ค้างจาก GAPS) ~~extra usage = 0~~ ไม่ต้องทำ: บัญชีของ owner (Claude Max) ไม่มีตัวเลือก extra usage เมื่อโควตาหมดจะแค่หยุดรอรอบใหม่ (owner ยืนยัน 2026-11-04) 

## 6. งานค้างของ Claude (เรียงตามลำดับที่ควรทำ)

### 0. ถัดไปทันที (หลัง S1, 2026-11-04)

**เสร็จแล้วในรอบนี้:** ADR-002 · P2 (Hono, ตอนนี้ 4.13.16) · S1 (schema + migration + API) · แก้ตาม audit ในโค้ดที่แตะ (`d00946a`) · deploy 4 ครั้งไม่มี DM · รายละเอียด: [VERSIONS.md](VERSIONS.md) หัวข้อ P2/S1/"แก้ตาม audit v0.5"

1. **S2 หน้าเว็บจาก schema** (ไม่ต้องรีสตาร์ตบอต)
   - แยก `public/app.js` เป็น ES modules (`public/js/core/{html,api,store}.js`, `public/js/forms/{render,widgets/*}.js`, `public/js/pages/*.js`) ไม่ต้อง build (CSP `script-src 'self'` ใช้ได้)
   - หน้าเว็บอ่าน `GET /api/schema` + `GET /api/settings` แล้วสร้างการ์ดเอง เลือก widget ตาม `x-widget` หรือชนิด (ตาราง a3 ใน panel-architecture)
   - บันทึกผ่าน `PATCH /api/settings` ส่ง `from` = ค่าที่แสดง · 409 → แสดงค่าปัจจุบันให้เลือก · 428 → dialog ข้อความ `confirm[].text` แล้วส่งซ้ำพร้อม `confirm` · `to: null` = ปุ่มคืนค่าเริ่มต้น · save bar เดียว + `beforeunload` (GAPS UI #1)
   - ป้าย restart/risk/scope จาก `x-restart`/`x-risk`/`x-scope`, แผงค่าล็อกจาก `locked`, ค่าที่ `x-locked` แสดงแบบอ่านอย่างเดียวพร้อมเหตุผล
   - แก้ข้อความ "15 นาที" 2 ที่และคำอธิบาย dmPolicy `disabled` ใน app.js (อ่านจาก schema แทน)
   - การ์ดที่มี logic เฉพาะ (users, channels, pairing, tunnel, funnel, permissions, hooks, sessions) ยังเป็นของเดิม
   - endpoint เดิมเลิกใช้ได้เมื่อหน้าเว็บย้ายครบ (ลบใน S3 หรือหลังจากนั้น พร้อมแก้ `local-api-test.ps1`)
   - ทดสอบ: API + ตรวจด้วยมือบน staging (บันทึกว่าไม่ได้ทำอัตโนมัติ)
2. **ตรวจ `onFailure: "block"`** (ข้อ B.1 ด้านล่าง) ยังไม่ได้ทำ
3. **audit v0.5** (`docs/review/v0.5-audit/`, session อื่น, snapshot `fba9d88` = ก่อน P2 เลขบรรทัดใน `server.ts` เลื่อนแล้ว; `REPORT.md` ยังไม่มี ณ ตอนบันทึก)
   - **REPORT.md กลุ่ม 1 ในไฟล์แอป/ps1 แก้แล้วใน `df91f2d`** (R-2, R-4, R-5, R-11, R-21 ส่วน ps1; ตาราง VERSIONS.md) · ยังเหลือ: guard R-3/R-7/R-34 และ `.cmd` R-21 (รอ owner มอบหมาย), R-6 ผูกลิงก์ `/auth/dm` กับ browser (ต้องคุยเรื่องแอป Discord บนมือถือก่อน), R-5 (ข) · **การเปิดบอตจริงครั้งแรกหลัง R-2 คือการตรวจสุดท้าย (ถาม owner ก่อน)**
   - **แก้แล้วใน `d00946a`** (ตาราง: VERSIONS.md "แก้ตาม audit v0.5"): F-2, A-2 (ส่วน JSON เสีย), E-4, E-5, E-8, pre-check สิทธิ์ของ `Start-Funnel`, E-2/E-3 · ก่อนหน้า: A-7 บางส่วน (COOP/CORP), C-10 (เฉพาะ `bun install`), D-20 (`__proto__`)
   - **ยกไปทำต่อ (อยู่ในหรือติดกับโค้ดที่ P2/S1 แตะ เรียงตามความสำคัญ)**
     1. **A-1 (medium):** map `pending` ของ OAuth ใน `oauth.ts` ร่วมกันทุก client (เต็มที่ 200) → คนนอก ~10 IP ล็อกการ login ผ่าน Funnel ได้ ซึ่งตอนนี้เป็นทางเข้าเดียวจากข้างนอก · ทางแก้ที่ audit เสนอ: transaction แบบ stateless ใน cookie `oauth_tx` (seal ด้วย AES-GCM)
     2. **A-2 ส่วนที่สอง:** PUT ของการ์ดเดิมยังตีความ "ไม่มีช่อง" = "กลับค่าเริ่มต้น" (เช่น `PUT /api/permissions {}`) → หายไปเองเมื่อ S2 ย้ายหน้าเว็บไป `PATCH /api/settings`
     3. **E-15:** endpoint เดิมข้าม risk gate (`gate: false`) ค่าแพงจึงยืนยันแค่ในหน้าเว็บ → หายเมื่อ S2 ใช้ `PATCH`
     4. **E-5 ข้อ 5 (PLAUSIBLE):** ตอนบอตเริ่มพร้อมแอป แจ้งเตือนอาจออกก่อน tunnel ถูก adopt (Cloudflare ปิดอยู่ จึงยังไม่กระทบ)
     5. **D-12/D-13 (UI):** หัว dialog ของ `PUT /api/funnel` ที่ตอบ 409 เป็น "ปิด Tailscale Funnel?" เสมอ แม้เป็นกรณีชื่อเครื่องเปลี่ยน → S2
     6. A-4 (rate limit ต่อ IPv6 /128, map ไม่จำกัด), A-6, A-8, A-9, A-12, E-16, C-7 (timeout ของ `runScript` ฆ่าแค่ powershell), C-8, F-3 (เทสต์ OAuth ผ่านแม้ตัดการตรวจ state/iss ออก), F-8 (เทสต์ไม่คืน exit code) — อ่านรายละเอียดในไฟล์ของแต่ละมุม
   - ข้ออื่น (guard B-*, ps1 C-* ส่วนใหญ่, frontend D-*, F-1/F-4/F-5/F-6) เป็นของ coordinator/audit ตัดสินใจ

**วิธีเพิ่ม setting ใหม่ (S1 ขึ้นไป):** เพิ่ม 1 entry ใน `lib/settings/schema/<กลุ่ม>.ts` = zod type + `.default()` + `.meta(m({...}))` **เป็นตัวสุดท้ายเสมอ** (ไม่อย่างนั้น `leaves.ts` throw ตอนโหลด) → `bun test ./tests/settings/` (schema-lint บังคับชื่อไทย, risk, restart, store, ป้ายของทุก enum, ข้อความยืนยันของค่า high) → ถ้าเป็นค่าใหม่ในไฟล์ ไม่ต้องเขียน migration (ค่าที่ไม่อยู่ในไฟล์ = default) · ถ้าเปลี่ยนโครงสร้างไฟล์ เพิ่มขั้นใน `migrations.ts` + เพิ่ม `SCHEMA_VERSION` + fixture
- `legacy: true` = ps1 อ่าน key นี้ ห้ามลบออกจากไฟล์ · `emptyUnset` = `''` แปลว่าลบ key · `tightenOnly` = max คือค่าเดิม · `locked` = แสดงอย่างเดียว
- ผลข้างเคียงของการบันทึก (tunnel, applyTriggers, ป้ายรีสตาร์ต) อยู่ใน `afterChange()` ของ server.ts เพราะ service ห้าม import tunnel (วน)

### A. ตรวจ P3 กับของจริง (หลัง owner ทำข้อ 5.1-5.4)

- ยิง request จริงผ่าน Funnel แล้วดู admin log
  - IP ที่บันทึกต้องเป็น IP จริงของมือถือ ไม่ใช่ `funnel`
  - ถ้าได้ `funnel` แปลว่า Tailscale ไม่ใส่ `X-Forwarded-For` ต้องหาต้นเหตุก่อนแก้
- `tests\public-test.ps1 -Base https://sonyae.tail90a0b5.ts.net` อาจต้องปรับ เพราะ Funnel ไม่มี DM-link
- **ปรับปุ่ม "เปิด Funnel" ให้ตรวจสิทธิ์ก่อนสั่ง** — **ทำแล้ว** (`d00946a`: `funnel-status` มี `capFunnel/capHttps/port443/cert`, `Start-Funnel` throw พร้อมบอกว่าต้องเปิดอะไร; ทางที่ throw ยังไม่ได้ทดสอบกับ tailnet ที่ขาดสิทธิ์จริง)
  - ถ้าไม่ตรวจ `tailscale funnel` อาจพิมพ์ลิงก์ขอสิทธิ์แล้วรอจน script timeout 60 วินาที
  - **ชื่อสิทธิ์จริงที่ยืนยันแล้ว (2026-11-04):** ตรวจจาก `tailscale status --json`
    - `Self.CapMap` ต้องมี `funnel` และ `https`
    - `https://tailscale.com/cap/funnel-ports?ports=443,8443,10000` ต้องรวม 443
    - `CertDomains` ต้องมีชื่อเครื่อง
  - เพิ่มค่าเหล่านี้ใน `Get-FunnelInfo` และให้ `Start-Funnel` throw ข้อความที่บอกว่าต้องเปิดอะไร (DNS → HTTPS Certificates / Access controls → `nodeAttrs` `funnel`)
- **owner ตั้งค่าแล้ว (2026-11-04):** HTTPS Certificates เปิดแล้ว, policy มี `nodeAttrs: [{target: [autogroup:member], attr: [funnel]}]`, Client Secret ตั้งแล้ว
- อุปกรณ์ใน tailnet เดียวกันที่เปิด URL นี้ก็เข้าทาง 7879 เหมือนกัน ถือเป็น public ซึ่งถูกต้อง
- ทางที่ดีกว่าในอนาคต: header `Tailscale-User-Login` ใช้ได้เฉพาะ request ที่มาจาก tailnet (ไม่ใช่ Funnel) แต่**ยังไม่ใช้** เพราะแยก 2 แบบที่ socket ไม่ได้

### B. ผลวิจัยจาก subagent 3 ตัว (เริ่ม 2026-11-04 09:43)

- **ที่ส่งไป**
  1. `claude-code-guide`: รายการ setting/flag ทั้งหมดของ Claude Code ที่ใช้กับบอตได้
  2. `general-purpose`: setting ทั้งหมดของ `access.json` ของ plugin + config ของแอป + ค่าที่ hard-code อยู่ในโค้ด
  3. `Plan`: สถาปัตยกรรมหน้า admin แบบ schema-driven + การคุมค่าใช้จ่าย + workspace profiles + แผนเป็นเฟส
- **ได้ผลครบทั้ง 3 ตัวแล้ว** (บันทึกลงไฟล์แล้ว **อ่านไฟล์ ไม่ต้องสั่งใหม่**)
  - [research/settings-catalogue.md](research/settings-catalogue.md): plugin, config, ค่าที่ hard-code พร้อมช่วงที่ปลอดภัย, ค่าที่ซ้ำหลายที่, บั๊กที่เจอ
  - [research/claude-code-settings.md](research/claude-code-settings.md): setting/flag/env ของ Claude Code จากเอกสารทางการ หัวข้อ "⚠ Findings" อ่านก่อน
  - [research/panel-architecture.md](research/panel-architecture.md): สถาปัตยกรรม schema + projector + botctl + workspace + แผนเฟส P2→S1→S2→S3→W1→W2→C1→C2→C3→H **ใช้เป็นแผนหลักแทนร่างในข้อ 6C/6D**
- **งานถัดไปทันที (เรียงแล้ว)**
  1. **ตรวจ `onFailure: "block"` ของ hook** กับ CLI ที่ติดตั้ง
     - grep `onFailure` ใน claude.exe + ดู `claude --version` ≥ 2.1.295
     - ถ้ามี ให้เพิ่มในรายการ guard ของ `HOOKS` ใน store.ts เพื่อปิด GAPS ความปลอดภัย #6 (guard ไม่ทำงานเมื่อ bun crash)
     - ต้องรีสตาร์ตบอตจึงมีผล → **ถาม owner ก่อน**
  2. ~~เขียน ADR-002~~ **เสร็จ** (`fba9d88`) รอ owner ตัดสินใจ 6 ข้อ (§5)
  3. ~~P2 → S1~~ **เสร็จ** (`1403354`, `05207ac`, `dc0ea82`) ถัดไปคือ S2 (§6.0)
- **ข้อห้ามใหม่จากงานวิจัย**
  - โฟลเดอร์ workspace ใหม่ต้อง **trust** ครั้งแรกแบบ interactive ไม่อย่างนั้น hook (รวม guard) ใน settings ของโปรเจกต์ไม่ทำงาน → W2 ต้องตรวจ trust ก่อนสลับ
  - `cleanupPeriodDays` ค่าเริ่มต้น 30 วันลบ transcript เงียบ ๆ
  - ห้ามมี `CLAUDE_CODE_EFFORT_LEVEL` ใน env ของบอต เพราะทับทุกอย่าง

### C. Rework หน้า admin ให้ครอบคลุมทุก setting (owner ขอ: "ครอบคลุมทุกอย่าง… รองรับ feature ในอนาคต… ห้าม hard")

**หลักการ (ร่างจาก session นี้ ให้ยืนยันกับผลวิจัยก่อน)**

- **schema เดียว** (เช่น `settings-app/lib/schema.ts`) ประกาศทุก setting ครั้งเดียว:
  ```ts
  type SettingDef = {
    key: string                    // 'bot.model', 'plugin.ackReaction', 'cost.maxListenMinutes'
    target: 'config' | 'access' | 'botSettings' | 'botLocal' | 'roles'   // ไฟล์ปลายทาง
    path: string[]                 // ตำแหน่งในไฟล์นั้น
    schema: ZodType                // validation + default ในที่เดียว (P2: zod ต้องตรวจ/pin ก่อน)
    label: string; help: string    // ภาษาไทย
    group: string                  // หน้า/การ์ดที่แสดง
    apply: 'instant' | 'bot-restart' | 'app-restart'
    risk?: 'cost' | 'security'     // ขึ้นป้าย + ยืนยันก่อนบันทึก
    locked?: boolean               // ค่าล็อกความปลอดภัย (แสดงแต่แก้ไม่ได้)
    since: string                  // เวอร์ชันที่เพิ่ม → migration
    ui?: { kind: 'toggle'|'select'|'number'|'text'|'list'|'regex-list'; options?: [string,string][]; min?: number; max?: number; unit?: string }
  }
  ```
- **API กลาง** `GET /api/settings`
  - ส่ง schema (ไม่รวม zod) + ค่าปัจจุบัน + ป้าย "ต้องรีสตาร์ต"
- **API กลาง** `PATCH /api/settings` `{changes: {key: value}, etag}`
  - validate ทั้งชุด → เขียนแบบ atomic → คืน etag ใหม่ → บันทึก admin log ต่อ key
  - ETag ช่วยแก้ปัญหา owner 2 คนแก้พร้อมกัน (GAPS UI #2)
- **หน้าเว็บ** สร้างการ์ดจาก schema เอง
  - setting ใหม่ = เพิ่ม 1 entry ใน schema ไม่ต้องแก้ UI
  - route เดิมที่มี logic พิเศษ (users, channels, pairing, tunnel, funnel) ยังแยกไว้เหมือนเดิม
- **migration** ใช้ `configVersion` ใน `bot.config.json` + ฟังก์ชัน migrate ต่อเวอร์ชัน
  - ห้ามลบค่าที่ไม่รู้จัก เพราะอาจเป็นของเวอร์ชันใหม่กว่า

**กลุ่ม setting ที่ต้องมี (ตรวจกับผลวิจัย)**

- **โมเดลและความคิด:** model, effort, fallback model, เพดาน effort ต่อบทบาท
- **การปลุกบอต:** triggers, mentionPatterns, requireMention ต่อห้อง, ackReaction, replyToMode, textChunkLimit, chunkMode
- **สิทธิ์:** presets, กฎเพิ่ม, permissionMode (ล็อก bypass), additionalDirectories
  - additionalDirectories ต้องสอดคล้องกับ guard roots
- **ค่าใช้จ่าย (owner เน้น)**
  - เพดานเวลาโหมดฟัง (ตอนนี้ hard-code ใน `listen.ts`)
  - รีเซ็ต session อัตโนมัติเมื่อเงียบนาน โดยไม่ส่ง DM (GAPS ค่าใช้จ่าย #4)
  - จำกัดข้อความต่อคนต่อชั่วโมง: plugin ไม่เปิดให้ดัก จึงต้องหาทางที่ทำได้จริง เช่น hook `UserPromptSubmit`
  - หน้าแสดงการใช้งาน (นับจาก audit log)
  - ป้ายราคา + ยืนยันก่อนตั้งค่าแพง
- **การแจ้งเตือน:** notify online/offline/url
- **การเข้าถึง:** remote, emails, oauthBaseUrl, funnel, publicPort
- **ระบบ:** autostart, autoStartBot, settingsPort, sessionName
- **ค่าที่ hard-code อยู่และควรย้ายเข้า schema** (ให้ subagent 2 ยืนยัน)
  - TTL ต่าง ๆ ใน `auth.ts` (3 วัน/7 วัน/15 นาที)
  - rate limit
  - เวลาตรวจ tunnel
  - cache 8 วินาทีของ `botState`
  - คืนค่า requireMention ทุก 30 วินาที
  - TIMEOUT 60 วินาทีของ `script.ts`
  - **ค่าที่เป็นความปลอดภัย** (เช่น เพดาน body 64 KB, ล็อก bypass) ให้เป็น `locked` ไม่ใช่ปรับได้

### D. Workspace profiles (เตรียมโค้ดไว้ก่อน ยังไม่ต้องเปิดใช้)

owner อยากสลับ session หลักของบอตระหว่างโปรเจกต์ เช่น จาก audit ไปทำ Blender แล้วจะทำจริงพร้อมคำสั่ง `/`

**ร่างแบบ**

```jsonc
// bot.config.json
"workspaces": {
  "active": "coordinator",
  "profiles": {
    "coordinator": { "label": "Coordinator (audit)", "dir": "bot", "model": "sonnet", "effort": "medium",
                     "permissionPreset": "default", "mcp": [], "guardRoots": ["bot"] },
    "blender":     { "label": "Blender", "dir": "workspaces/blender", "model": "sonnet", "effort": "medium",
                     "permissionPreset": "readonly", "mcp": ["blender"], "guardRoots": ["workspaces/blender"] }
  }
}
```

- **ค่าเริ่มต้น:** ไม่มี `workspaces` = profile `coordinator` เทียบเท่า `workspace: "bot"` เดิม (migration ไม่ทำให้ของเดิมเปลี่ยน)
- **แต่ละ profile มีของตัวเอง:** โฟลเดอร์, `CLAUDE.md`, `.claude/settings.json` ที่แอป generate, MCP, model/effort, guard roots
  - **guard ต้องอ่าน root จาก profile ที่ active** (ตอนนี้ fix ไว้ที่ `bot/`) ต้องคงความเป็น allowlist และไม่พึ่งไฟล์อื่นของแอป
  - วิธีที่แนะนำ: ส่ง root ผ่าน env ตอนเริ่มบอต หรือเขียนไฟล์ `guard-roots.json` ที่ guard อ่านได้อย่างเดียว
- **ขั้นตอนสลับ**
  1. owner กดในแอป (ภายหลังเพิ่ม `/workspace <id>` จาก Discord)
  2. ยืนยัน (แสดง model, สิทธิ์, MCP ที่จะเปิด)
  3. stop bot → เปลี่ยน `active` → generate settings ของ profile → start bot
  4. ทั้งหมดอยู่ใน mutex `botBusy` / `Enter-BotLock` เดิม
- **plugin Discord:** ต้องติดตั้งแบบ project scope ในโฟลเดอร์ของ profile ด้วย
  - ห้ามติดตั้งแบบ user scope เพราะทุก session ของ Claude จะเปิด gateway ซ้อน
  - ตรวจกับเอกสารทางการก่อน
- **Blender MCP:** ต้องตรวจว่าเป็นของจริง (repo ทางการ, OSV, อายุเวอร์ชัน, pin) ก่อนติดตั้ง และเปิดแบบสิทธิ์น้อยที่สุด
- **pre-code ที่ทำแล้ว (2026-11-04) ไม่เปลี่ยนพฤติกรรม**
  - `store.ts`: `validWorkspaceDir()` (โฟลเดอร์แบบ relative ธรรมดาเท่านั้น ห้าม `..`, drive, `/` นำหน้า, segment ที่ขึ้นต้นด้วยจุด)
  - `store.ts`: `workspaceProfiles()` อ่านรูปแบบ `workspaces.<id>.{label, home, bot.{model,effort}}` ตาม panel-architecture §c และแสดงอย่างเดียว (`switchable: false`)
  - **`workspace` ยังเป็นแหล่งความจริงเดียวของโฟลเดอร์ที่ใช้**
  - **กฎเดียวกันอยู่ 3 ที่ (ต้องแก้พร้อมกัน):** store.ts, `hooks/guard.ts` (ค่าผิด = บล็อกทุกอย่าง) และ `discord-bot.ps1` (ค่าผิด = throw)
    - ทดสอบ 20 กรณีแล้ว
  - การ์ด "Workspace (session หลักของบอต)" แบบอ่านอย่างเดียว ในหน้า บอต
  - `discord-bot.ps1` start ตรวจค่าที่จะเข้า command line กับรายการตายตัวก่อนเริ่ม: channelPlugin, permissionMode (manual/dontAsk/auto), model, effort, sessionName
    - **ปิดช่องที่ `bypassPermissions` ที่พิมพ์มือในไฟล์จะผ่านไปได้**
  - **home แบบ absolute นอก repo:** ยังไม่รองรับ ทำใน W1 พร้อม validator ตัวใหม่ (ใช้ test vector ชุดเดียวกับ guard)

### E. P2 Hono + zod — **เสร็จแล้ว** (`1403354`, `dc0ea82`)

- การตรวจ dependency + เหตุผลที่ไม่ใช้ `csrf()`/`serveStatic`/`@hono/zod-validator`: [VERSIONS.md](VERSIONS.md) หัวข้อ "Dependency ที่ตรวจแล้ว"
- validation ไป zod แล้วสำหรับค่าที่อยู่ใน schema (S1); route ที่มี logic เฉพาะ (users, channels, pairing, permissions, hooks) ยังตรวจด้วยมือ → ย้ายเมื่อทำ S3/W1

### F. P4 หน้าเว็บ

- แยก `app.js` เป็นโมดูล (ไม่ต้อง build ใช้ ES modules)
- เตือนเมื่อออกจากการ์ดที่ยังไม่บันทึก (GAPS UI #1)
- ส่ง ETag กับทุกการบันทึก

### G. ปิด v0.5.0

1. รีวิวหลายมุม + รอบสองบนโค้ดที่แก้ (ดู `docs/review/ANGLES.md`)
2. รันเทสต์ครบ (ข้อ 7)
3. `git tag v0.5.0`
4. อัปเดต `VERSIONS.md` / `GAPS.md` / `PROGRESS.md` / ไฟล์นี้
5. Artifact เชิงลึกภาษาไทย (อัปเดตอันเดิม https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy หรือสร้างใหม่)
6. **ขั้นสุดท้าย: แผนที่โค้ดแบบคลิกได้** จาก `graphify-out/graph.json`
   - owner ขอให้คนตามทุก function และทุกเส้นทางการเรียกได้เองโดยไม่พึ่ง AI
   - คลิกแล้วไปถึงไฟล์:บรรทัด และแสดงว่า route ไหนเรียกอะไรต่อ

### H. หลัง v0.5.0

- owner รัน `/ultrareview` เอง
- จากนั้นเริ่มคำสั่ง coordinator: `/progress-record`, `/progress-next`, `/workspace` และโปรไฟล์แบ่งงาน A/B
  - repo ทดสอบ: NEJGameStudio/prototype-game

## 7. ทดสอบและ deploy

```powershell
bun tests/guard-test.ts                 # 50/50
bun test ./tests/settings/              # 90/90 (schema-lint, defaults, migration, service, notices, log retention) บนโฟลเดอร์ชั่วคราว ไม่แตะไฟล์จริง
tests\staging.ps1 setup                 # คัดลอกข้อมูลไป tests/staging (ไม่มี token/key/sessions)
tests\staging.ps1 start                 # staging บน 7979 (+ public 7980), SETTINGS_SAFE=1
tests\settings-api-test.ps1             # 24/24 (รันก่อนชุดอื่น: ตรวจ migration ของสำเนาจริง)
tests\staging-test.ps1                  # 22/22
tests\oauth-test.ps1                    # 11/11
tests\funnel-test.ps1                   # 17/17
tests\local-api-test.ps1                # 50/51 บน staging (ข้อ lookup owner ต้องใช้ token บอตจริง = ปกติ)
tests\http-test.ps1                     # 64/64 (header, %0A, 401/403/404, body limit, body เสีย/ขาดช่อง, ผู้อนุมัติ, prototype key)
tests\shutdown-test.ps1                 # 7/7 รันท้ายสุด (ปิด/เปิด staging เอง): หน้าต่างฟังถูกปิดก่อนแอปหยุด
.\discord-bot.ps1 env-check             # ชื่อ env ที่บอต/แอปได้รับ (ไม่มีค่า): ต้องไม่มี CLAUDE*, ANTHROPIC_*, GUARD_*
tests\staging.ps1 stop                  # ต้องหยุดก่อน deploy: staging ใช้ path server.ts เดียวกับของจริง
tests\restart-check.ps1                 # deploy: รีสตาร์ตแอปจริง, ต้องได้ True ทุกบรรทัด, ไม่มี DM (ตรวจ Cloudflare/Funnel ตามที่เปิดอยู่)
```

- **build check:** `bun build settings-app/server.ts --target bun --outdir <scratchpad>` และ `bun build settings-app/public/app.js --outdir <scratchpad>`
- **parse check ps1:** `[void][scriptblock]::Create((Get-Content discord-bot.ps1 -Raw))`
- **ห้ามรัน `local-api-test.ps1 -Production`** ตอนที่ owner ใช้แอปอยู่ เพราะการเขียนค่าเดิมซ้ำอาจทับการแก้ที่เกิดพร้อมกัน
- **`public-test.ps1`** ใช้ URL ของ tunnel และ login ผ่าน DM ซึ่งส่ง DM จริง → ถามก่อน

## 8. เครื่องมือประหยัด context

- **Graphify**
  ```powershell
  $env:GRAPHIFY_BACKEND='none'; & "$env:USERPROFILE\.venvs\graphify\Scripts\graphify.exe" extract . --code-only
  ```
  - ผลอยู่ใน `graphify-out/` (graph.json + รายงาน) ใช้ดูว่าใครเรียกใคร ก่อนเปิดไฟล์
  - รันใหม่หลังแก้โค้ดเยอะ
  - offline, ไม่เรียก LLM, ไม่มีค่าใช้จ่าย
- **Grep ก่อน Read:** เช่น `case 'PUT ` ใน server.ts, `^  async '` ใน app.js (ACTIONS), `function ` ใน ps1
- **subagent สำหรับงานอ่านกว้าง**
  - สั่งให้ "เขียนผลลงไฟล์ `docs/research/<ชื่อ>.md`" แทนการส่งกลับมาใน context อย่างเดียว
  - ถ้า context เต็ม ผลยังอยู่
- **อย่าอ่าน log ทั้งไฟล์:** ใช้ `Select-Object -Last N` หรือ API `/api/logs?limit=`

## 9. กับดักที่เคยเจอ (และวิธีที่ถูก)

| อาการ | ต้นเหตุ | วิธีที่ถูก |
|---|---|---|
| commit message เพี้ยน | PS 5.1 ส่ง quote ให้ native exe ผิด | `git commit -F file` |
| `server.ts` พังหลังแก้ | ใช้ string ของ PowerShell แทน template literal แล้ว `` `n `` กลายเป็นขึ้นบรรทัดใหม่ | **ห้ามแก้ .ts ผ่าน PowerShell string** ใช้ Edit tool |
| อ่านไฟล์ผิดที่ | `[IO.File]::ReadAllText` ไม่สนใจ `Set-Location` | ใช้ absolute path |
| `-like '*[safe mode]*'` ไม่เจอ | `[]` เป็น wildcard | `.Contains()` |
| อ่าน config ภาษาไทยเพี้ยน | PS 5.1 อ่าน UTF-8 ไม่มี BOM เป็น ANSI | `-Encoding UTF8` |
| guard บล็อก inbox | inbox อยู่ใต้ `~/.claude` | ตรวจ path config เทียบกับ `BOT` เท่านั้น |
| เทสต์เขียน BLOCKED ลง audit จริง | guard log ทุกการบล็อก | env `GUARD_NO_LOG=1` ในเทสต์ |
| แอปเริ่มไม่ได้เพราะไฟล์ cache เสีย | `readJson` แบบเข้ม | `readCache` สำหรับไฟล์ที่สร้างใหม่ได้ (sessions, listen, tunnel, restart) |
| tunnel รีสตาร์ตวน | ตัวพิมพ์เล็ก/ใหญ่ของอีเมลไม่ตรงกันระหว่าง TS กับ PS | lowercase ทั้งสองฝั่ง + `-cmatch` |
| role ของคนเปลี่ยนเอง | **ไม่ใช่บั๊ก**: เคยเป็นการกดของ owner เองสองครั้ง | ดู `logs/admin-*.jsonl` ก่อนสรุป |
| venv ไปอยู่ใน AppData แบบ MSIX | Python จาก Store | สร้างที่ `%USERPROFILE%\.venvs\...` |
| classifier ปฏิเสธ `pip install` | นโยบาย auto mode | owner อนุญาตแล้ว ทำได้แค่ใน venv แยก **ห้ามเลี่ยง** |
| `taskkill /T` ฆ่า tunnel | cloudflared เป็นลูกของแอป | เริ่มผ่านสคริปต์ที่จบเร็ว เพื่อให้ cloudflared ไม่ใช่ลูกของแอป |
| owner เปิด `https://sonyae.tail90a0b5.ts.net/...` แล้วได้ "DNS address could not be found" (2026-11-04) | **Funnel ยังไม่เปิด** (ยังไม่มี secret แอปจึงไม่ยอมเปิด) จึงไม่มีอะไรฟังที่ 443 · DNS สาธารณะ (1.1.1.1) ตอบ `100.66.142.88` ซึ่งเป็น IP ใน tailnet · Brave ที่ใช้ Secure DNS อาจไม่ resolve IP ช่วง 100.64/10 (ยังไม่ได้ยืนยัน) | ตั้ง secret → ทดสอบที่ `http://localhost:7878` ก่อน → กด "เปิด Funnel" → ทดสอบจากมือถือโดยปิด Wi-Fi ที่หน้าแรก (ไม่ใช่ `/auth/discord/callback`, เพราะ callback ใช้ได้เฉพาะตอน Discord ส่งกลับมาพร้อม code+state) |
| `icacls /T` กับ `(OI)(CI)` บนไฟล์ | — | ห้ามใช้กับไฟล์ ใช้กับโฟลเดอร์ `.local/` `logs/` เท่านั้น |
| เทสต์ staging ตกหลัง owner เปลี่ยนค่าจริง (2026-11-04: tunnel 2 ข้อ, backup 1 ข้อ) | `staging.ps1 setup` คัดลอกสถานะ production มา เทสต์ที่พึ่งค่าจริง (`remoteAccess`, layout ของ config) จึงตกเมื่อ owner เปลี่ยน ไม่ใช่โค้ดพัง | เทสต์ต้องตั้งเงื่อนไขตั้งต้นเอง หรือแยกกรณีตามค่าต้นทาง (ดู `staging-test.ps1`, `settings-api-test.ps1`) |
| `writeConfig` สลับลำดับ key ในไฟล์ของ owner | `readConfig()` เคย spread ค่า default ไว้หน้าไฟล์ ลำดับ key จึงตามลำดับ default | เติมเฉพาะ key ที่ขาดต่อท้าย (S1) · `local-api-test` เทียบ JSON แบบตามลำดับ จึงจับได้ |
| body เกินขนาดแบบ chunked ได้ 413 แต่ log มี stack 500 | Bun ไม่ปฏิเสธ chunked ล่วงหน้า แต่ throw ระหว่างที่ `bodyLimit` อ่าน stream เมื่อตั้งเพดานเท่ากัน | Bun = เพดานแข็ง 2 เท่า, `bodyLimit` = นโยบาย 64 KiB (`dc0ea82`) |
| เทสต์ body ใหญ่บางครั้งได้ reset แทน 413 | server ปฏิเสธแล้วปิด connection ระหว่าง client ยังส่ง body | ยอมรับทั้ง 413 และ reset และพิสูจน์ด้วยข้อถัดไปว่าคำขอไม่ได้ทำงาน |
| `bun test` หา `zod` ไม่เจอ | `tests/` ไม่มี `node_modules` (dependency อยู่ใน `settings-app/`) | ไฟล์เทสต์ห้าม import package เอง import ผ่านโมดูลของแอป · บรรทัดแรกต้องเป็น `import './setup'` เพื่อชี้ path ไปโฟลเดอร์ชั่วคราวก่อนโหลด `store.ts` |
| นับ owner ผิด (บอกว่ามี 1 คน ที่จริง 2) | PS 5.1: `$arr \| ConvertTo-Json` ส่งทีละตัวใน pipeline แล้ว `-f` ใช้ตัวแรก | นับด้วย `@($x).Count` และแสดงด้วย `@($x) -join ', '` |
| ข้อความ `·` ใน .ps1 กลายเป็น `ﾂｷ` | PS 5.1 อ่าน .ps1 เป็น ANSI | ใช้ ASCII ใน .ps1 เท่านั้น (ไทยสร้างจาก char code) |
| dependency "OSV สะอาด" แต่มีช่องโหว่ (Hono 4.13.13, 2026-11-04) | OSV ตาม advisory ของ repo ต้นทางไม่ทันหลายวัน | อ่าน Security advisories ของ repo + release notes ตั้งแต่เวอร์ชันที่ pin ทุกครั้ง (เพิ่มในกฎของ skill working-style แล้ว) · GitHub API แบบไม่ login โดน rate limit ง่าย และเครื่องนี้ไม่มี `gh` → ยืนยันด้วยการทดลองซ้ำบน staging ได้ |
| `api.github.com` ตอบ 403 rate limit | session อื่นใช้โควตา 60 ครั้ง/ชม. ของ IP เดียวกันไปแล้ว | อย่าวนยิงซ้ำ ใช้หน้าเว็บ (browser/web-fetch) หรือหลักฐานจากการทดลอง |

## 10. คำถามที่ยังไม่ได้ตรวจ (อย่าเดา ตรวจจากเอกสารทางการ)

1. **บอต (cwd `bot/`) โหลด `.claude/skills/` ที่ root ของ repo หรือไม่**
   - ถ้าโหลด skill ของ coordinator (ไฟล์นี้และ working-style) บอตจะเห็นด้วย ซึ่งไม่ลับแต่เปลือง token
   - ทางแก้ระยะยาว = ย้าย workspace ของบอตออกนอก repo (GAPS ความปลอดภัย #6) ซึ่งเข้ากับงาน workspace profiles ข้อ 6D พอดี
2. Funnel ส่ง `X-Forwarded-For` จริงหรือไม่ (ข้อ 6A)
3. Discord รองรับ public client (PKCE ไม่ใช้ secret) สำหรับแอปนี้หรือไม่
   - ตอนนี้ใช้ `client_secret_basic` ซึ่งถูกต้องตาม metadata
   - ถ้ารองรับ ไม่ต้องเก็บ secret
4. hook `UserPromptSubmit` ใช้นับหรือจำกัดข้อความที่มาจาก channel ได้หรือไม่ (ใช้กับการคุมค่าใช้จ่าย)
5. **ยืนยันแล้วรอบนี้ (ไม่ต้องตรวจซ้ำ):** `csrf()` ของ Hono 4.13.13 ตรวจเฉพาะ content type แบบฟอร์ม · zod 4.6.7 `toJSONSchema` คง `title` + `x-*` และใส่ `default` ให้ (แต่เราส่ง `defaults` แยกเผื่อเวอร์ชันหน้าเปลี่ยน) · `z.locales.th()` มีจริง · `.trim()`/`.toLowerCase()` แปลงก่อนตรวจ regex · Bun 1.4.4 ปฏิเสธ body แบบมี length ก่อนเรียก fetch แต่แบบ chunked throw ระหว่างอ่าน

## 11. ที่เก็บความรู้

- **memory ของ Claude (โหลดอัตโนมัติ):** `C:\Users\potat\.claude\projects\C--Discord-Project\memory\`
  - `discord-bot-setup.md`: สถานะโปรเจกต์
  - `reply-in-thai.md`
  - `no-discord-side-effects-in-tests.md`
- **skill:** `.claude/skills/coordinator-working-style/` (วิธีทำงาน), `.claude/skills/project-handoff/` (เริ่ม session / ส่งต่อ)
- **artifact รายงาน v0.4.0:** https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy
- **ผลรีวิว v0.4.0:** `docs/review/FIXED-SO-FAR.md`, มุมมองรีวิว `docs/review/ANGLES.md`
- **งานวิจัยเก่า:** `docs/RESEARCH.md` (Quick Tunnel, Funnel, plugin)
- **transcript ของ session นี้** (ถ้าต้องการรายละเอียดเก่า ใช้ Grep ห้ามอ่านทั้งไฟล์): `C:\Users\potat\.claude\projects\C--Discord-Project\c99e4404-90da-423a-9527-14d22c3924fd.jsonl`
