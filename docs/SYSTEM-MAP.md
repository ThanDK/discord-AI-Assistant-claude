# แผนที่ระบบ

ย้ายมาจาก [HANDOFF.md](HANDOFF.md) หมวด 3. เมื่อ 2026-11-11 โดยไม่แก้เนื้อหา · ระบบประกอบด้วยอะไร อะไรเชื่อได้แค่ไหน ไฟล์และข้อมูลอยู่ที่ไหน และข้อเท็จจริงของ plugin ที่ต้องออกแบบรอบมัน

```
                 Internet
   ┌───────────────┴────────────────────────────┐
   │ Cloudflare Quick Tunnel (*.trycloudflare)   │ Tailscale Funnel https://sonyae.tail90a0b5.ts.net
   │  + Cloudflare email-OTP gate (--allowed-mail)│  (Funnel เปิดอยู่ · Cloudflare ปิดอยู่)
   └──────┬──────────────────────────────────────┘        │
          │ cloudflared (persistent, pid ใน .local/tunnel.json)  │ tailscaled (Windows service)
          ▼                                                 ▼
   127.0.0.1:7878  ◄── local listener ──┐      127.0.0.1:7879  ◄── public listener (viaPublic)
   (settings app: Bun, server.ts)        └──── same handle(req, viaPublic) ────┘
          │  runScript() → powershell discord-bot.ps1 <cmd>
          ▼
   discord-bot.ps1 ── start/stop ──► claude --channels plugin:discord@claude-plugins-official
                                         (cwd = bot/, window แยก, pid ใน .local\bot.pid)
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
| ↳ ค่าใน config | `owners` model effort permissionMode sessionName settingsPort remoteAccess autoStartBot `roomAccess` (ใครใช้ห้องได้, ADR-004) notify + ค่าที่ยังไม่มี type: `remoteEmails` `oauthBaseUrl` `publicPort` (type `Config` ใน `lib/store.ts` มี `[k: string]: unknown`) | |
| `~/.claude/channels/discord/access.json` | ของ plugin: dmPolicy allowFrom groups pending ackReaction replyToMode textChunkLimit chunkMode (plugin อ่านใหม่ทุกข้อความ) · `groups` เป็นผลที่แอปเขียนจากสถานะห้อง (`lib/rooms.ts`) ห้ามเก็บข้อมูลอื่นไว้ที่นี่ · แอปลบ `mentionPatterns` | นอก repo |
| `~/.claude/channels/discord/.env` | **token บอต ห้ามอ่าน** | นอก repo |
| `bot/.claude/settings.json` | สิทธิ์ของบอต + hooks + `disableClaudeAiConnectors` + `deniedMcpServers` (แอปเขียน) | track (GAPS: ควร generate) |
| `bot/.claude/settings.local.json` | `syncClaudeAiPlugins/Skills: false` | track |
| `bot/CLAUDE.md` | คำสั่งประจำของบอต | track |
| `bot/roles.json` | บทบาท owner/dev/viewer + คำสั่งที่แต่ละคนใช้ได้ | ignore |
| `.local/` | ACL ให้เฉพาะ owner: `settings.key` `sessions.json` `tunnel.json` `tunnel.log*` `tunnel-notified.json` `rooms.json` (เวลาเปิดห้อง) `gateway.json` (ตัวนับ IDENTIFY) `slash-commands.json` (รายการคำสั่งที่ลงทะเบียนแล้ว) `restart.json` `settings.pid` `devlog.json` (หน้าต่าง debug) `discord-oauth-secret` (ตั้งแล้ว) `backups/` | ignore |
| `%USERPROFILE%\DiscordBotReleases\<12 hex>` | **release copy (1.1):** แอปตั้งค่า production รันจากที่นี่ สร้างด้วย `discord-bot.ps1 deploy` (`git archive` ของ HEAD + `bun install --frozen-lockfile`) มี `release.json` (commit + โฟลเดอร์ข้อมูล) · เก็บ 3 ชุดล่าสุด + ชุดปัจจุบันและก่อนหน้าเสมอ · hook ของบอตยังรันจาก checkout (S3 ย้าย) | นอก repo |
| `.local/botctl.json` · `quiet.json` · `launch.json` · `discord-app.json` · `bot.pid` | **W2 (1.4):** journal ของ botctl (งานล่าสุด, งานก่อนหน้า 10 งาน, เวลาที่สลับ/ย้ายในชั่วโมงนี้) · quiet = ช่วงที่ไม่ส่ง DM ออนไลน์/ออฟไลน์ (หมดอายุเอง 5 นาที) · launch.json = คำขอเปิดครั้งเดียว (workspace + session ที่จะ resume) แอปเขียนก่อนสั่ง start และ `discord-bot.ps1 start` ลบทิ้ง · discord-app.json = application id ของบอต (เดิมอยู่ใน bot.config.json) · bot.pid ย้ายมาจาก `bot\.bot.pid` · staging มี `botctl-dry.json` (บอตจำลอง) เพิ่ม |
| `.local/release.json` · `.local/supervisor.json` | ชุดที่รันอยู่ + ชุดก่อนหน้า (deploy เขียน, boot/settings-start อ่าน) · pid ของ supervisor + cmd.exe ที่มันเปิดแอปไว้ (`settings-stop` ใช้หยุดให้ตรงตัว) | ignore |
| `logs/admin-YYYY-MM.jsonl` | ใครแก้อะไร (แหล่งความจริงเมื่อสงสัยว่าใครเปลี่ยนค่า) อ่านใน PS 5.1 ด้วย `-Encoding UTF8` | ignore |
| `logs/audit-*.jsonl` | ทุกเครื่องมือที่บอตใช้ + การบล็อกของ guard | ignore |
| `logs/app-YYYY-MM-DD.jsonl` | **devlog** ของแอปเอง (เริ่ม/หยุด/ล้ม, login, การเขียนค่า, tunnel/Funnel/listen, debug ทุก request เมื่อ owner เปิด) ไม่มีความลับ อ่านได้ (แท็บ devlog หรือ `Select-Object -Last N`) · `logs/app-stdout.log` `app-stderr.log` (+ `.1` `.2`) = output ดิบของแอป | ignore |

### โค้ด (จำนวนบรรทัดวัดเมื่อ 2026-11-11 ด้วย `wc -l`)

| ไฟล์ | บรรทัด | หน้าที่ |
|---|---|---|
| `settings-app/server.ts` | 774 | **Hono** (P2): middleware `secureHeaders` → no-store → host check + `makeCtx` → `bodyLimit`; route `app.get/post(...)` ของ auth, `api(method, path, fn)` ที่ไฟล์เส้นทางใช้ประกาศ `/api/*`; `afterChange`/`saveLegacy` (S1); 2 listener ส่ง `viaPublic` เข้า `app.fetch` |
| `settings-app/routes/*.ts` | 410 รวม 5 ไฟล์ | **เส้นทาง `/api` ทั้งหมด** ย้ายออกจาก `server.ts` เมื่อ 2026-11-11 ([ADR-011](ADR-011-server-file-split.md)): `app.ts` (ใครล็อกอิน, ข้อมูลรวม, บันทึก, ตั้งค่า, เปิดปิดบอต), `access.ts` (คน, จับคู่, ห้อง, สิทธิ์เครื่องมือ), `remote.ts` (tunnel, Funnel, OAuth, session, key), `workspaces.ts` (workspace, สลับและย้าย, usage, memory), `types.ts` · แต่ละไฟล์รับของที่ต้องใช้จาก `server.ts` เป็นค่า |
| `lib/people.ts` | 108 | กฎเรื่องคนและห้อง: บันทึกและลบคน (owner คนสุดท้าย, รายชื่อ DM, ออกจากระบบเมื่อเสียสิทธิ์), อนุมัติและปฏิเสธการจับคู่, เก็บและเอาห้องออก (ADR-011) |
| `lib/requests.ts` | 55 | สิ่งที่เส้นทางตรวจจาก body: ฟิลด์ที่การ์ดเก่าต้องส่ง, `oneOf`, `confirmOf`, กฎเครื่องมือของ owner (ADR-011) |
| `lib/settings/` | 1,086 | **S1** schema เดียว: `meta.ts` (`m()`, `SCHEMA_VERSION`, `newerLayout()` กฎเดียวของไฟล์จากแอปที่ใหม่กว่า), `schema/*.ts` (46 ค่า 12 กลุ่ม: 14 ช่องบนเว็บ, 32 ค่า `internal`), `leaves.ts`, `migrations.ts` (v1-v6 โดยขั้น v3 และ v4 เอาออกแล้ว เพราะ v6 ลบสิ่งที่สองขั้นนั้นเพิ่ม), `service.ts` (`settings()`, `applyChanges`, `riskGate`, `schemaInfo`) · `live-options.ts` (ADR-022 S3) ตัวเลือกของช่องที่มาจาก Claude Code ตามชนิดที่ช่องบอกใน `live`: ทุกรุ่น ผู้ช่วย ที่ปรึกษา และระดับความคิดของรุ่น พร้อมการตรวจตอนบันทึก · `effort-words.ts` คำไทยของระดับความคิด ไฟล์เดียวในแอปที่เขียนชื่อระดับ (1,499 บรรทัดรวม schema, 2026-11-16) |
| `lib/store.ts` | 592 (2026-11-16) | `bot.config.json` (`CONFIG_FILE`), defaults (มาจาก schema แล้ว), presets สิทธิ์, HOOKS, roles · import schema ได้ (pure) แต่ห้าม import `settings/service` (วน) · ที่อยู่ไฟล์และตัวอ่าน/เขียน JSON ย้ายไป `lib/infra/` แล้ว (ADR-022 S1) |
| `lib/infra/` | 506 รวม 5 ไฟล์ (2026-11-16) | **ชั้นล่างสุด** (ADR-022 S1): import ได้แค่ของ node/bun และไฟล์ใน `infra/` · `paths.ts` ที่อยู่โฟลเดอร์และไฟล์ทั้งหมด (`ROOT`, `SAFE`, `LOCAL_DIR`, `STATE_DIR`, release.json) และตัวหยุดเทสต์ที่ลืม `./setup` · `json-file.ts` `readJson`/`readCache`/`writeJson`/`writeFileAtomic`, `restrictToOwner` · `http-error.ts` `HttpError` · `windows.ts` `autostartEnabled` · `devlog.ts` ด้านล่าง |
| `lib/sources/` | 295 รวม 4 ไฟล์ (2026-11-16) | **ตัวกลางกับเจ้าของข้างนอก** (ADR-022 S1): import ได้แค่ `infra/` และโฟลเดอร์ `sources/<เจ้าของ>` ของตัวเอง · `claude-code/` (ADR-022 S3): ที่เดียวที่ชื่อและกติกาของ Claude Code อยู่ · `models.ts` กฎที่ถามจากรายการของ Claude Code (`modelsFrom`, ที่ปรึกษาจาก hint ของ `/advisor` `advisorsFrom`, ผู้ช่วย `helperAliases`, ระดับ `levelUnion`, ชื่อที่หน้าเว็บแสดง `nameOf`, รุ่นที่ใช้เทียบโควตา `costUnit`, `DEFAULT_MODEL`) ไม่แตะไฟล์ · `info.ts` คำตอบล่าสุดใน `.local/claude-info.json` (`knownModels`, `knownAdvisors`, `rememberModels`) · `anthropic-prices/prices.ts` ตารางราคาจากหน้าราคาของ Anthropic เขียนมือ (`priceOf`, `inputPrice`, `costRatio`) · `git/options.ts` ค่า `-c` ที่แอปใส่ให้ git ทุกครั้ง (`CREDENTIAL_HELPER`, `NO_HOOKS`, `quiet()`) ที่ `game-repos.ts` `memory-git.ts` `memory.ts` ใช้ร่วมกัน แยกออกมาเพื่อตัด import วนของสามไฟล์นั้น |
| `lib/domain/` | 66 รวม 1 ไฟล์ (2026-11-16) | **กฎของงาน** (ADR-022 S1, ส่วนที่เหลือมาใน S5) · `switch.ts` `preflight()` ตรวจก่อนสลับ workspace แบบอ่านอย่างเดียว ย้ายมาจาก `workspaces.ts` เพื่อตัด import วนกับ `botctl.ts`: ไฟล์นี้โหลดทั้งสองไฟล์ และไม่มีไฟล์ไหนในสองไฟล์นั้นโหลดมัน |
| `lib/auth.ts` | 179 | sessions, key, one-time link, rate limit, cookie |
| `lib/oauth.ts` | 80 | Discord OAuth2 + PKCE (oauth4webapi 3.8.8) |
| `lib/tunnel.ts` | 165 | คุม cloudflared ผ่านสคริปต์, adopt หลังรีสตาร์ต, backoff |
| `lib/rooms.ts` | 227 | **ADR-004** สถานะห้อง (ปิด, เปิด, ช่วงผ่อน) ใครสั่งได้ เวลาหมดอายุ และเขียน `access.groups` |
| `lib/slash.ts` | ~405 | **ADR-004** `/on` `/off` `/clear` `/status` `/help`: รายการเดียวของคำสั่ง, ตัดสินจาก payload ทุกครั้ง, ลงทะเบียน, `removeCommands` |
| `lib/progress.ts` | ~190 | `/progress-record` และ `/status` ([HANDOFF-progress-record.md](HANDOFF-progress-record.md)): รูปแบบไฟล์ใต้ `notes/` ของ repo `memory` (status, history, cursor, assets, stages) และข้อความของ `/status` · ไม่แตะไฟล์หรือเครือข่าย · ตัวอ่านไฟล์จาก clone อยู่ใน `lib/memory.ts` (`progressView`) · ขั้นตอนของบอตเองอยู่ที่ `bot/.claude/progress-record.md` |
| `lib/progress-report.ts` | ~240 | **ADR-013** สรุปสำหรับ Discord, ฉบับลึก (`STATUS.md`) และหน้าเว็บ (`page.html`) ของรอบ สร้างจากไฟล์ข้อมูล · ไม่แตะไฟล์หรือเครือข่าย ทุกค่าจากไฟล์ถูกทำให้ไม่มีพิษก่อนใช้ |
| `lib/progress-files.ts` | ~210 | **ADR-013** ไฟล์ที่แอปวางให้บอต (`.claude/progress-settings.json`, `progress-report.md`, ผู้ช่วยย่อยของโปรเจกต์) และตัวเช็กทุกวินาที (`tick`) ที่สร้างรายงานเมื่อไฟล์ข้อมูลเปลี่ยน และบอกเมื่อบอต pull |
| `lib/progress-rooms.ts` | ~240 | **ADR-013** อ่านห้องในรายการทาง REST (ทุกหน้า และทุกโพสต์ของฟอรัม) ลงไฟล์ให้บอต · โพสต์แจ้งในห้องหนึ่งครั้งก่อนอ่าน |
| `lib/game-repos.ts`, `lib/git-head.ts` | ~150 | **ADR-013** clone และ pull repo ของเกมด้วย token ของแอปเอง โดยไม่เขียน `.git/config` ของ clone |
| `lib/progress-app.ts` | ~50 | คำตอบให้การ์ดของ `/progress-record` ในหน้า Director |
| `lib/gateway.ts` | 238 | **ADR-004** การเชื่อมต่อคำสั่งแบบ intents 0 ด้วย `@discordjs/ws`, เพดาน IDENTIFY ข้ามการรีสตาร์ต |
| `lib/notices.ts` | 168 | **ADR-004** การ์ดรูปแบบเดียวของทุกข้อความที่แอปส่งเอง (`card`, `FOOTER`), DM แจ้งเตือน, ลิงก์ login แบบข้อความธรรมดา |
| `lib/system-dm.ts` | 214 | **ADR-004** จับและกวาด DM ระบบ, `cleanDm` ของ `dm-clean` · การ์ดจับจาก footer ข้อความเก่าจับจากข้อความเดิม ทั้งคู่มาจาก `lib/notices.ts` |
| `cli/*.ts` | 260 | คำสั่งบนเครื่องผ่าน `discord-bot.ps1`: `dm-clean.ts`, `slash-remove.ts` · ปฏิเสธใน safe mode |
| `lib/discord.ts` | 153 | REST ของ Discord (users, channels, DM) |
| `lib/script.ts` | 84 | `runScript` (safe mode ยอมแค่คำสั่งที่อ่านอย่างเดียว: `state` `tunnel-status` `funnel-status` `launch-args` `auth-status`) · เวลาจำกัดส่งเข้าเป็นค่าได้เพื่อเทสต์ |
| `lib/logs.ts` | 71 | admin log, อ่าน audit log, prune audit |
| `lib/infra/devlog.ts` | ~360 | **devlog** (ROADMAP 1.1): JSON lines `logs/app-YYYY-MM-DD.jsonl`, ระดับ debug/info/warn/error, `redact()`/`scrub()`, เพดานต่อวัน, retention, หน้าต่าง debug ที่ปิดเอง, `previousRun()`, process hooks, จับ `console.error/warn` · เทสต์ `tests/settings/devlog.test.ts` |
| `hooks/guard.ts` | 989 | allowlist ทุกเครื่องมือของบอต (ไม่พึ่งไฟล์อื่น) · ผู้ช่วยย่อย: ตรวจรูปแบบของชื่อย่อและระดับ (ADR-022 G1) ชื่อที่ใช้ได้มาจาก `guard.json` ที่แอปเขียน · แอปถือรูปแบบเดียวกันใน `lib/contract/guard-shapes.ts` (`tests/settings/guard-shapes.test.ts` เทียบสองฝั่งกับ guard ตัวจริง) |
| `hooks/audit.ts`, `notify.ts` | 23, 42 | log, DM online/offline |
| `web/src/app/` | Angular ต้อง build (deploy ทำให้) | `core/` (api, i18n, settings = ฟอร์มที่สร้างจาก `GET /api/schema`, state, ui), `features/` (หน้าละโฟลเดอร์), `shell/` · กฎอยู่ใน `settings-app/web/CLAUDE.md` |
| `discord-bot.ps1` | 1,699 | ทุกคำสั่งจัดการ (ดู `ValidateSet`) รวม `funnel-*`, `env-check` · env ของ child มาจาก allowlist `lib/child-env.json` (R-2) |
| `scripts/ci/`, `.github/workflows/ci.yml`, `.githooks/pre-push`, `toolchain.json` | — | DevOps (`f92a7bf`) ดู [DEVOPS.md](DEVOPS.md) |

**route ของ API** (`/api/...`, รายการ ณ S1 · S2 `28f3de5` ใส่ confirm gate ให้ทุกการเขียน setting · ดูของจริงด้วย Grep `api(` ใน `settings-app/routes/*.ts`, `server.ts` และ `lib/roles/routes.ts`: 53 เส้นทาง ณ 2026-11-11)
- **S1:** `GET schema` (JSON Schema + `x-*` + defaults + groups, ETag), `GET settings`, `PATCH settings` `{changes:[{path,from,to}], confirm?}` → 409 (ชนกันรายช่อง) / 428 (ต้องยืนยัน) / 403 (ล็อก หรือ critical จากนอกคอม)
- `GET` me, state, lookup/:id, status, logs, devlog, funnel
- `PUT` config, dm-policy, users/:id, channels/:id (`{everyone, allowFrom}`: ใครใช้ห้องได้ ไม่ใช่การเปิดห้อง), delivery, permissions, remote, oauth, funnel, remote-emails, notify, autostart (`hooks` เอาออกแล้ว: hook เปิดเสมอ)
- `POST` bot/:id, pairing/:id/approve|deny, remote/rotate, key/rotate
- `DELETE` users/:id, channels/:id (เอาออกจากรายการ), channels/:id/open (ปุ่ม "ปิดตอนนี้"), sessions/:id, sessions

**route ของ auth**
- `GET` /auth/methods, /auth/discord/start, /auth/discord/callback
- `POST` /auth/link, /auth/key, /auth/dm, /auth/logout

### ข้อเท็จจริงของ plugin ที่ต้องออกแบบรอบมัน (อย่า fork plugin)

- อ่าน `access.json` ใหม่ทุกข้อความ จึงแก้แล้วมีผลทันทีโดยไม่ต้องรีสตาร์ต
- ปุ่มอนุมัติสิทธิ์ไปถึง**ทุกคน**ใน `allowFrom` ([#6535](https://github.com/anthropics/claude-plugins-official/issues/6535))
- ห้องที่ไม่มีรายการใน `groups` ถูกทิ้งทุกข้อความ และเครื่องมือของ plugin ใช้ไม่ได้ (`server.ts:283-284`, `:405-415`) · `mentionPatterns` และ `@everyone` ปลุกบอตได้เฉพาะห้องที่มีรายการแบบ `requireMention: true` แอปจึงลบ `mentionPatterns` และใช้แบบนั้นเฉพาะช่วงผ่อนที่ไม่มีใครตรงรายชื่อ (ADR-004)
- ไม่สนข้อความจากบอตหรือ webhook (`server.ts:806`)
- ไม่ส่ง interaction ที่ไม่ใช่ปุ่ม `perm:*` ให้ Claude (`server.ts:747-750`): **คำสั่ง slash ปลุก Claude ไม่ได้**
- ที่อยู่ state ไม่ตาม `CLAUDE_CONFIG_DIR` อยู่ที่ `~/.claude/channels/discord` เสมอ (`server.ts:37`)
- `fetch_messages` อ่านได้เฉพาะห้องใน allowlist, 100 ข้อความล่าสุด, ไม่มี pagination

## หมายเหตุการทำงานกับ setting และ workspace (ย้ายมาจาก HANDOFF §6 เดิมตามตัวอักษร, 2026-11-14)

### วิธีเพิ่ม setting ใหม่ (S1 ขึ้นไป)

เพิ่ม 1 entry ใน `lib/settings/schema/<กลุ่ม>.ts` = zod type + `.default()` + `.meta(m({...}))` **เป็นตัวสุดท้ายเสมอ** (ไม่อย่างนั้น `leaves.ts` throw ตอนโหลด) → `bun test ./tests/settings/` (schema-lint บังคับชื่อไทย, risk, restart, store, ป้ายของทุก enum, ข้อความยืนยันของค่า high) → ค่าใหม่ในไฟล์ไม่ต้องมี migration (ค่าที่ไม่อยู่ในไฟล์ = default) · ถ้าเปลี่ยนโครงสร้างไฟล์ เพิ่มขั้นใน `migrations.ts` + เพิ่ม `SCHEMA_VERSION` + fixture
- `legacy: true` = ps1 อ่าน key นี้ ห้ามลบออกจากไฟล์ · `emptyUnset` = `''` แปลว่าลบ key · `tightenOnly` = max คือค่าเดิม · `locked` = แสดงอย่างเดียว · `internal` = ไม่มีช่องบนเว็บ แต่ทำงานเหมือนค่าอื่นทุกอย่าง
- **ช่องบนเว็บเป็นการตัดสินใจที่ตั้งใจ (ANKIDUN 2026-11-05, ADR-002 "เกณฑ์ของช่องใหม่"):** owner ต้องตัดสินใจเองในการใช้งานปกติหรือไม่ · ไม่ = ใส่ `internal: true` · ใช่ = เพิ่มชื่อใน `FIELDS` ของ `tests/settings/settings-fields.test.ts` และให้หน้าที่รับแสดงช่อง (`PAGE_OF_GROUP` + `renderGroup`) ไม่อย่างนั้นเทสต์ fail
- ผลข้างเคียงของการบันทึก (tunnel, policy ของ guard, ป้ายรีสตาร์ต) อยู่ใน `afterChange()` ของ server.ts เพราะ service ห้าม import tunnel (วน)
- หน้าเว็บสร้างการ์ดเองจาก schema (S2) การ์ดที่มี logic เฉพาะ (users, channels, pairing, tunnel, funnel, permissions, sessions) เขียนมืออยู่ใน `web/src/app/features/`

### Workspace (W1/W2 = ROADMAP 1.3/1.4)

- แผนหลัก: [research/panel-architecture.md](research/panel-architecture.md) (§c รูปแบบ `workspaces.<id>`) + ADR-002
- **pre-code ที่มีแล้ว (`c99e168`, ไม่เปลี่ยนพฤติกรรม):** `validWorkspaceDir()` (relative ธรรมดาเท่านั้น ห้าม `..`, drive, `/` นำหน้า, segment ขึ้นต้นด้วยจุด), `workspaceProfiles()` แสดงอย่างเดียว, การ์ด Workspace อ่านอย่างเดียว, ps1 start ตรวจ channelPlugin/permissionMode/model/effort/sessionName กับรายการตายตัว (ปิดช่อง `bypassPermissions` ที่พิมพ์มือ)
- **กฎเดียวกันอยู่ 3 ที่ ต้องแก้พร้อมกัน:** `store.ts`, `hooks/guard.ts` (ค่าผิด = บล็อกทุกอย่าง), `discord-bot.ps1` (ค่าผิด = throw) · test vector ชุดเดียว `tests/workspace-vectors.json`
- home แบบ absolute นอก repo (`workspacesRoot`) ทำใน W1 พร้อม validator ใหม่ · guard ต้องอ่าน root จาก profile ที่ active และยังเป็น allowlist ที่ไม่พึ่งไฟล์อื่นของแอป
- สลับ = stop → เปลี่ยน active → generate settings ของ profile → start ใน mutex `botBusy`/`Enter-BotLock` เดิม
- plugin Discord ต้องติดตั้งแบบ project scope ในโฟลเดอร์ของ profile (user scope = gateway ซ้อนทุก session) ตรวจกับเอกสารทางการก่อน
- Blender MCP ต้องตรวจว่าเป็นของจริง (repo ทางการ, OSV, อายุเวอร์ชัน, pin) และเปิดสิทธิ์น้อยที่สุด
- **ข้อห้ามจากงานวิจัย:** โฟลเดอร์ใหม่ต้อง **trust** แบบ interactive ครั้งแรก ไม่อย่างนั้น hook (รวม guard) ไม่ทำงาน · `cleanupPeriodDays` ค่าเริ่มต้น 30 วันลบ transcript เงียบ ๆ · ห้ามมี `CLAUDE_CODE_EFFORT_LEVEL` ใน env ของบอต

### ข้อเท็จจริงที่ยังใช้ (อย่าตรวจซ้ำ)

- ผลวิจัย setting (อ่านไฟล์ ไม่ต้องสั่งใหม่): [research/settings-catalogue.md](research/settings-catalogue.md), research/claude-code-settings.md (อ่าน "⚠ Findings" ก่อน), [research/panel-architecture.md](research/panel-architecture.md)
- สิทธิ์ Funnel ตรวจจาก `tailscale status --json`: `Self.CapMap` มี `funnel` และ `https`, `https://tailscale.com/cap/funnel-ports?ports=...` รวม 443, `CertDomains` มีชื่อเครื่อง · ทางที่ `Start-Funnel` throw เพราะขาดสิทธิ์ยังไม่ได้ทดสอบกับ tailnet จริง
- อุปกรณ์ใน tailnet ที่เปิด URL Funnel ก็เข้าทาง 7879 ถือเป็น public (ถูกต้อง) · header `Tailscale-User-Login` ยังไม่ใช้ เพราะแยก tailnet กับ Funnel ที่ socket ไม่ได้
- `tests\public-test.ps1` ยิง `/auth/dm` ด้วยชื่อที่ไม่ใช่ owner (`no-such-owner-test`) จึง**ไม่ส่ง DM** (หัวไฟล์บอกไว้ ตรวจแล้ว 2026-11-04) · ถ้าจะใช้กับ Funnel ต้องปรับ เพราะทาง Funnel ไม่มี DM-link (`/auth/methods` ตอบ `dm: false`)
