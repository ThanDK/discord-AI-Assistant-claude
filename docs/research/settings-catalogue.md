# Settings catalogue: plugin + settings app + hard-coded values (2026-11-04)

Research by subagent `aa7e434150ec1523b`.

- **Method:** read-only, no secrets opened
- **CLI version:** values checked against strings in the local `claude.exe` v2.1.302
- **Line numbers:** relative to HEAD `90c1fee` plus the P3 working tree (now commit `12c7b1b`), so they may have shifted by a few lines
- **Rule:** verify by Grep before quoting a line

## A. Plugin discord@claude-plugins-official v0.0.4

- **Source:** `~/.claude/plugins/cache/claude-plugins-official/discord/0.0.4/server.ts`
- **Libraries:** discord.js 14.25.1, MCP SDK 1.27.1

### A1. Env vars and state files

| Name | Values | Default | Effect | Applies | Notes |
|---|---|---|---|---|---|
| `DISCORD_STATE_DIR` | path | `~/.claude/channels/discord` | root of all plugin state | restart | read from the real env only (before `.env` loads). app/guard always honour it (store.ts:19, guard.ts:20); ps1 only with `SETTINGS_SAFE=1` (ps1:44) → can disagree. Don't expose |
| `DISCORD_BOT_TOKEN` | secret | exit if missing | login | restart | env or `.env`, real env wins. Never in UI |
| `DISCORD_ACCESS_MODE` | `static`/unset | live | `static` reads access.json once, never writes, pairing→allowlist, clears pending, stops approvals poll | restart | settable from `.env`. Would break everything the app does live. Don't expose; **warn if detected** |
| `.env` | `^(\w+)=(.*)$` split on `\n` | — | loads any key | restart | **CRLF line doesn't match** (`.` excludes `\r`) → token silently missing; BOM breaks; quotes not stripped. ps1 writes LF + sets ACL (ps1:100-104,:131) |
| `access.json` | A2 | missing = pairing, empty lists | all access control | **live** (re-read every inbound msg, tool call, permission request, button) | `.tmp`+rename, 0600; corrupt → `access.json.corrupt-<ts>` and defaults (pairing) |
| `approved/<senderId>` | content = DM channel id | — | polled every 5 s → "Paired!" then deleted | live (not static) | app writes it on approve |
| `inbox/` | `<ms>-<attId>.<ext>` | — | `download_attachment` target | — | **never cleaned up**; only place `reply` may attach from |

### A2. access.json fields (all live)

| Field | Values | Default | Effect | Cost / security |
|---|---|---|---|---|
| `dmPolicy` | pairing/allowlist/disabled | pairing | unknown DM → code / dropped; `disabled` drops all inbound incl. channels | **`disabled` does NOT stop permission prompts** (buttons still DMed and clicks accepted, :476-517, :747-803) |
| `allowFrom` | snowflake[] | [] | DM allowlist = who receives AND may click permission prompts = outbound DM check | anyone listed can approve tool use |
| `groups` | {channelId: {requireMention, allowFrom}} | {} | per-channel opt-in; threads use parent entry | no thread setting |
| `groups[].requireMention` | bool | true | false = every message from allowed senders | highest cost; app derives from channelModes + listen windows |
| `groups[].allowFrom` | string[] | [] = any member | who can trigger | empty = whole channel steers the bot; doesn't limit what `fetch_messages`/`download_attachment` can read |
| `pending` | {code: {senderId, chatId, createdAt, expiresAt, replies}} | {} | pairing | plugin-managed; app only approves/denies |
| `mentionPatterns` | regex[] (i) | unset | extra triggers when requireMention | compiled per message, no timeout → ReDoS can hang the loop; invalid silently skipped |
| `ackReaction` | emoji or `<:name:id>` | unset | reaction on receipt | 1 REST call per msg, no tokens |
| `replyToMode` | off/first/all | first | which chunks quote the original (only when model passes `reply_to`) | — |
| `textChunkLimit` | 1–2000 | 2000 | split threshold | app limits to 200–2000 |
| `chunkMode` | length/newline | **length** (ACCESS.md example shows newline) | newline prefers `\n\n`→`\n`→space if past half | — |

### A3. Fixed behaviour (show read-only)

| Item | Value |
|---|---|
| Max message | 2000 |
| Attachment size (in/out) | 25 MiB |
| Files per reply | 10 |
| `fetch_messages` | default 20, cap 100 |
| Pairing code | 6 hex, TTL 1 h; cap 3 pending; 2 replies to an unpaired sender |
| Approvals poll | 5 s |
| Recent-sent-ID memory | 200 |
| Typing indicator | always on |
| Permission text reply | `^\s*(y|yes|n|no)\s+([a-km-z]{5})\s*$` |
| Permission prompts | DMed to every allowFrom user, never to channels |
| Mention detection | `msg.mentions.has(bot)`: also @everyone/@here and roles the bot holds wake it (cost) |
| Intents | DM, Guilds, GuildMessages, MessageContent (privileged) |
| Other | bot authors ignored; forced exit 2 s on shutdown; fixed model instructions; attachments listed only, not auto-downloaded |

### A4. Contract findings for the rework

1. **The plugin drops unknown keys from access.json whenever it writes** (`readAccessFile` keeps only its own fields; pairing or pruning then saves).
   - Never store app data there; keep it in `bot.config.json`, as `channelModes` already is.
2. **"disabled" is not a full emergency stop.** The permission relay ignores `dmPolicy`, but app.js:101 calls it an emergency switch.
   - A real stop = `dontAsk` mode or stopping the bot.
   - **The UI text must be fixed.**
3. **"yes abcde" text approvals are accepted from any gated sender, including channel members** (:837-849).
   - Risk is low because the id isn't shown in DM text.
   - Whether Claude Code shows the id elsewhere: UNVERIFIED.
4. **A half-written access.json resets access to pairing defaults.** Every writer must use temp + rename (the app already does).

## B. Settings app

### B1. bot.config.json keys

| Key | Values | Default | UI | Applies | Notes |
|---|---|---|---|---|---|
| `workspace` | folder | `bot` | no | app + bot restart (guard re-reads every call) | moves guard root. File-only / RO |
| `channelPlugin` | string | **missing from CONFIG_DEFAULTS** | no | bot restart | if absent `--channels` gets nothing |
| `guildId` | snowflake | '' | shown only | live (channel list cached 60 s) | should be editable + validated |
| `clientId` | snowflake | ps1 fills | RO | live | — |
| `owners` | snowflake[] (old `ownerId` migrated) | [] | users page | live | ≥1 enforced |
| `model` | opus/sonnet/haiku/fable | sonnet | yes | bot restart | **CLI accepts these 4 aliases (verified)** |
| `effort` | low/medium/high/xhigh/max | medium | yes | bot restart | verified = CLI list |
| `permissionMode` | manual/dontAsk/auto | manual | yes | bot restart | CLI accepts acceptEdits, auto, bypassPermissions, default, dontAsk, plan; `manual`→`default`. Keep bypass/acceptEdits/plan excluded |
| `sessionName` | `^[A-Za-z0-9._-]{1,40}$` | discord-coordinator | yes | bot restart | `-n` |
| `settingsPort` | int | 7878 | no | app restart + tunnel target + localhost OAuth redirect + Funnel target | 1024–65534, avoid 7979/7980 |
| `publicPort` | int | settingsPort+1 | RO | app restart then funnel-start | ≠ settingsPort |
| `remoteAccess` | bool | false | yes | live | — |
| `remoteEmails` | ≤10, EMAIL_RE | absent | yes | live; **replaces tunnel → new URL → owners DMed** | not in example |
| `oauthBaseUrl` | https origin, not trycloudflare | absent | yes (auto-filled by Funnel) | live | not in example |
| `autoStartBot` | bool | false | yes | next sign-in | — |
| `triggers` | {slash, bang, keywords≤10, custom≤10} | off | yes | live (→ mentionPatterns) | — |
| `channelModes[id]` | {mode: mention/activatable/listen, activeDefault, activeMax} 1–480 min | mention/15/120 | yes | live | — |
| `notify` | {online, offline, url} | all true | yes | live | — |

### B2. Other state

- **`bot/roles.json`**
  - Holds `users[id] = {role, commands|null, topics≤20}`.
  - **`roleDefaults` in the file is ignored and rewritten from code** (store.ts:277).
  - Enforcement is soft: the model reads the file.
- **`bot/.claude/settings.json`**: `applyLockdown` forces on every write:
  - `disableClaudeAiConnectors`
  - `deniedMcpServers` includes claude-in-chrome
  - `permissions.blockReadsOutsideWorkingDirectories`
  - `additionalDirectories` includes the inbox
  - `deny` includes ALWAYS_DENY
  - `allow` includes DISCORD_TOOLS
- **What the app edits there:**
  - allow/ask/deny
  - hooks containing `/settings-app/hooks/`
  - `enabledPlugins` is untouched
- **Reload:** whether Claude Code reloads this file live is UNVERIFIED (the app assumes a restart is needed).
- **`settings.local.json`**: `syncClaudeAiPlugins`/`Skills` false.
- **`logs/`**: `admin-YYYY-MM.jsonl` and `audit-YYYY-MM-DD.jsonl`. **No retention.**
- **Env** (infra/tests, show RO only):
  - `SETTINGS_ROOT`, `SETTINGS_SAFE`
  - `SETTINGS_PORT` (server.ts only)
  - `SETTINGS_PUBLIC_PORT`
  - `GUARD_NO_LOG`
  - `DISCORD_BOT_NONINTERACTIVE`
  - `CLAUDE_CODE_USE_POWERSHELL_TOOL=0` (forced)

### B3. Hard-coded values

**Expose:** Yes = owner setting · Adv = advanced with bounds · RO = read-only · No = security/internal.

**Login / sessions / rate limits**

| Constant | Where | Value | Setting | Range | Expose |
|---|---|---|---|---|---|
| session lifetime | auth.ts:10 | 7 d | `auth.sessionTtlHours` | 1–720 | Yes |
| idle timeout | auth.ts:12 | 3 d | `auth.idleTtlHours` | 1..session | Yes |
| DM link lifetime | auth.ts:13 | 15 min | `auth.dmLinkTtlMin` | 5–60 | Yes; the "15 นาที" texts (server.ts ×3, app.js ×2) must derive from it |
| OAuth tx lifetime | oauth.ts:156 + cookie Max-Age=600 | 10 min | `auth.oauthTxTtlMin` | 5–15 | RO (2 places must match) |
| notify online/offline | server.ts:123 | 6/h | `rateLimits.notify` | 1–12 | Yes |
| notify new URL | server.ts:145 | 6/h | `rateLimits.notifyUrl` | 1–12 | Yes |
| OAuth per IP | server.ts | 20/10 min | `rateLimits.oauthIp` | lower only | Adv |
| link per IP | server.ts | 30/10 min | `rateLimits.linkIp` | lower only | Adv |
| key per IP | server.ts | 20/10 min | `rateLimits.keyIp` | lower only | Adv |
| DM request per IP | server.ts | 5/10 min (text hard-codes "10 นาที") | `rateLimits.dmIp` | lower only | Adv |
| DM per owner | server.ts | 3/10 min | `rateLimits.dmUser` | lower only | Adv |
| pending OAuth cap, token sizes, lastSeen throttle, bucket TTL 1 h, sweep 60 s, crawler UA, cookie flags | auth.ts / oauth.ts | — | — | — | No |

**Discord REST / caches**

| Constant | Where | Value | Setting | Range | Expose |
|---|---|---|---|---|---|
| REST timeout | discord.ts:25, oauth.ts | 15 s (revoke 10 s) | `net.discordTimeoutMs` | 5–30 s | Adv |
| 429 retry | discord.ts:28-31 | 1 retry, ≤5 s | — | — | No |
| user info cache | discord.ts:51 | 10 min (fail 30 s) | `cache.userInfoMin` | 1–60 | Yes |
| channel list cache | discord.ts:70 | 60 s | `cache.channelListSec` | 10–600 | Yes |
| bot profile cache | discord.ts:83 | forever (rename needs app restart) | — | — | — |
| channel types | discord.ts:74, ps1:152 | text 0 + announcement 5 | `discord.channelTypes` | — | Adv; forum 15 / voice-text 2 unsupported, forum gating UNVERIFIED |
| bot status cache | server.ts:155 | 8 s | `status.cacheSec` | 2–60 | Yes (each refresh = PowerShell + WMI) |

**Listen windows (`/active`)**

| Constant | Where | Value | Setting | Expose |
|---|---|---|---|---|
| poll | listen.ts:12 | 3000 ms | `listen.pollMs` (2–30 s) | Yes (REST calls per activatable channel) |
| reconcile / backoff / page | listen.ts | 30 s / every 10th tick after 3 fails / 50 | — | No |
| minutes range | server.ts, app.js | 1–480 | `listen.maxMinutes` | RO |
| defaults | store.ts:113, app.js | 15 / 120 | `listen.defaults` | Yes |
| command words | listen.ts:24-25, app.js:118-119, bot/CLAUDE.md:96 | `/` or `!` + active/ฟัง, quiet/inactive/เงียบ, ≤4 digits | `listen.commands` | Adv, only if CLAUDE.md is generated from the same source |
| channel post texts | listen.ts, server.ts | Thai | `messages.*` | Yes (GAPS cost #5) |
| locale | listen.ts, app.js | th-TH | `ui.locale` | Yes |

**Tunnel / Funnel / process**

| Constant | Where | Value | Setting | Expose |
|---|---|---|---|---|
| tunnel check | tunnel.ts:13 | 20 s | `tunnel.checkSec` 10–120 | Adv |
| start backoff | tunnel.ts:20 | 0,1,2,5,15 min | `tunnel.backoffMin` | Adv (lower hammers a free service) |
| wait for URL | tunnel.ts:94,:117 | 45 / 30 s | `tunnel.startTimeoutSec` 15–120 | Adv |
| verify-every, health timeout, URL regex | tunnel.ts | 3, 10 s | — | No |
| exe paths | tunnel.ts:35, ps1 | Program Files | — | RO (an editable exe path = run any program) |
| cloudflared min version, Funnel port | ps1 | 2026.9.3, 443 | — | No |
| script timeout, safe commands | script.ts | 60 s | — | No |
| lock waits, mutex, probes, pauses | ps1 | — | — | No |
| app start wait | ps1 | 30 s | `boot.appWaitSec` 10–120 | Adv |
| `--no-chrome`, PowerShell tool off | ps1 | always | — | No (lockdown) |
| invite permissions | ps1 | 274878008384 | — | RO |
| notify hook port / timeout | notify.ts:173,:177 | 7878 / 25 s | derive from settingsPort | (currently ignores `SETTINGS_PORT`) |

**HTTP / UI**

| Constant | Value | Setting | Expose |
|---|---|---|---|
| bind 127.0.0.1, local hosts, security headers/CSP/HSTS, body 64 KiB | — | — | **No** (trust model) |
| logs API limit | 1–500, default 100; UI 6 and 200 | `ui.logPageSize` 50–500 | Yes |
| status poll | app.js | 15 s | `ui.statusPollSec` 5–120 | Yes |
| toast | app.js | 3.5 / 6.5 s | `ui.toastMs` | Yes |

**Validation limits**

| Constant | Value | Expose |
|---|---|---|
| keywords ≤10, regex ≤10, length ≤80, keyword ≥2 | — | RO (cost + ReDoS) |
| short-keyword warning | <4 chars | Yes (`ui.warnKeywordLen`) |
| ackReaction ≤64 | — | No |
| chunk limit 200–2000 | — | keep |
| emails ≤10 | — | RO |
| topics ≤20, **no per-topic length cap (gap)** | — | add a cap |
| log detail truncation | 300/300/500/120 | Adv |

**Lists**

| List | Recommendation |
|---|---|
| MODELS (+ cost hints "1×, ~1/20, ~2×, ~5×", UNVERIFIED), EFFORTS | one catalogue file restricted to CLI aliases |
| PERMISSION_MODES | RO; never add bypassPermissions |
| ROLES / ROLE_DEFAULTS (store.ts:267, roles.example.json) | editable dev/viewer sets; owner stays `["*"]` |
| COMMANDS (16, several not built) | descriptive only (the model enforces) |
| PRESETS | mode already exposed; rule lists RO (the guard builds its shell allowlist from allow + ask) |
| HOOKS, DISCORD_TOOLS, ALWAYS_DENY, DENIED_SERVERS, guard internals | **never expose** |
| UI labels, DM/notice texts | translations file / `messages.*` (keep `<link>` and SUPPRESS_EMBEDS) |

**New settings worth adding:** `logs.retentionDays` (7–365); `inbox.retentionDays` (the app cleans up; this deletes the owner's files).

### B4. Values defined in more than one place (need a single source before schema-driven)

| Value | Places |
|---|---|
| port 7878 | store.ts, server.ts, ps1, notify.ts |
| public port rule | server.ts, ps1 |
| link 15 min | auth.ts + 5 texts |
| OAuth tx 10 min | oauth.ts + server.ts cookie |
| EMAIL_RE | store.ts, ps1 |
| `/` and `!` trigger patterns | store.ts, app.js |
| `/active` / `/quiet` words | listen.ts, app.js, CLAUDE.md |
| listen minutes calculation | listen.ts, app.js |
| model / effort / mode / role lists | server.ts, app.js |
| role defaults | store.ts, roles.example.json |
| 15/120 window defaults | store.ts, app.js |
| 1–480 minutes | server.ts, app.js |
| 200–2000 chunk limit | server.ts, app.js |
| channel types 0/5 | discord.ts, ps1 |
| cloudflared paths | tunnel.ts, ps1 |
| Startup shortcut name | store.ts, ps1 |
| MCP tool prefix | store.ts, guard.ts, app.js |
| **state folder resolution** | **4 different rules**: plugin, store.ts, guard.ts, ps1 |
| delivery defaults | server.ts mirrors the plugin |

### B5. Inconsistencies (bugs to fix in the rework)

1. ps1 ignores `SETTINGS_PORT` but honours `SETTINGS_PUBLIC_PORT`; notify.ts ignores env too.
2. `channelPlugin` has no default in `CONFIG_DEFAULTS`.
3. `roleDefaults` in roles.json is ignored and overwritten.
4. The Session type allows `'local' | 'discord-dm'` (auth.ts:50), but server.ts passes `'discord-oauth'`. **Type gap.**
5. ALWAYS_DENY hard-codes the default `.env` path instead of the state folder (store.ts:306).
6. audit.ts writes logs under the code folder, not `SETTINGS_ROOT`.
7. The bot profile is cached forever.
8. The example config lacks `remoteEmails`, `oauthBaseUrl` and `publicPort`. One zod schema could generate the example, the defaults and the UI form.
9. The UI says "disabled" stops everything, but the plugin still relays permission prompts (A4.2).

### B6. Real CLI flags not used today (verified in binary v2.1.302)

| Flag | Recommendation |
|---|---|
| `--setting-sources` | Not used today; possible option. |
| `--append-system-prompt` / `--append-system-prompt-file` | Not used today; possible option. |
| `--add-dir` | **No.** It also loads skills, commands and agents from that folder (measured). The extra folders go in the `--settings` file that `discord-bot.ps1` writes at each start, see [attachment-inbox-2026-11-10.md](attachment-inbox-2026-11-10.md). |
| `--strict-mcp-config` | Lockdown option. |
| `--disable-slash-commands` | Help says "Disable all skills"; lockdown option. |

`--fallback-model` was **not found** in the binary.
