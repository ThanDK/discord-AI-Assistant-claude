# v0.5 audit, angle E: business logic, state files, concurrency, cost leaks

**สรุปภาษาไทย (สั้น):** พบ 18 ข้อ (High 2, Medium 7, Low 9) + ข้อสังเกตสถานะจริง 1 ข้อที่ owner ต้องตรวจเอง
- **High:** โหมดฟัง (`/active`) ปิดได้เฉพาะตอนแอปตั้งค่ายังรันอยู่ ถ้าแอปถูกปิด/crash/เปิดไม่ขึ้น ห้องจะฟังทุกข้อความไปเรื่อย ๆ (E-1)
- **High:** ด่านกัน regex "จับทุกข้อความ" หลบได้ง่ายมาก เช่น `..` หรือ `[ก-๙]` (E-2)
- **ข้อสังเกต:** `bot.config.json` จริงตอนนี้เป็น `model: opus`, owner คือ `300861432600330240` กับ ANKIDUN และ `667670291333382145` ไม่ได้เป็น owner แล้ว ต้องดู admin log ยืนยัน (ผู้ตรวจไม่ได้อ่าน `logs/` ตามกฎ)

## Basis and method

- **Code:** the read-only snapshot of `fba9d88` at `C:\Users\potat\AppData\Local\Temp\claude\C--Discord-Project\c99e4404-90da-423a-9527-14d22c3924fd\scratchpad\audit-head\`.
  - `settings-app/lib/*.ts` and `hooks/*.ts` in the snapshot have the same content as the working tree (only line endings differ), so their line numbers hold for both.
  - `server.ts` line numbers are from the **snapshot** (the working tree is mid-Hono migration).
  - The plugin source is `~/.claude/plugins/cache/claude-plugins-official/discord/0.0.4/server.ts`.
- **Graphify** (snapshot graph, `GRAPHIFY_BACKEND=none`):
  - `explain writeAccess()`: 13 writers of access.json (handleApi dm-policy, saveChannel, deleteUser, saveUser, approvePairing, denyPairing, saveDelivery, deleteChannel, syncOwners, applyTriggers, reconcile, setRequireMention).
  - `explain endWindow()`: the only callers are handleApi, pollChannel, tick and forgetChannel. Nothing out of process and no shutdown path (evidence for E-1).
  - `explain notifyOwners()` / `runScript()`: used for E-5 and E-10..E-12.
- **Local experiments** (scratchpad only, no Discord, no app, no bot):
  - `e-audit/check.ts` runs the app's exact trigger checks against a 17-line chat corpus.
  - `e-audit/redos.ts` times accepted patterns in Bun 1.4.4, in a child process with a 15 s cap.
  - A 3-line test proved Bun 1.4.4 **exits with code 1 on an unhandled promise rejection**.
- **Live data read** (allowed, no secrets):
  - `~/.claude/channels/discord/access.json`
  - Selected non-secret keys of `bot.config.json`, and roles only from `bot/roles.json`
  - The **names** (not values) of `ANTHROPIC_*`/`CLAUDE_*` environment variables
- **Not read:** `.local/*`, `logs/*`, `.env`

## Live-state observation (not a code bug; the owner must verify)

`bot.config.json` and `bot/roles.json` were both written at 2026-11-04 10:43:20.57/.58 (8 ms apart, the pattern of one `PUT /api/users/:id`):

| Item | Live value | HANDOFF says |
|---|---|---|
| owners | `300861432600330240`, `421631328803356672` (ANKIDUN) | `667670291333382145` + `300861432600330240`; ANKIDUN = viewer with DM |
| `667670291333382145` | not in owners, roles or access.json `allowFrom` | owner |
| model | **opus** (the app's own hint: ~2× Sonnet) | sonnet |
| remoteAccess | false (Cloudflare off) | on |
| oauthBaseUrl | `https://sonyae.tail90a0b5.ts.net` | same |

- The test scripts can't produce this: `local-api-test.ps1` only writes back the same values.
- HANDOFF §9 says role changes have been owner clicks before, so check `logs/admin-2026-11.jsonl` before concluding anything.
- **Why it matters for cost and access:**
  - ANKIDUN can now sign in through the Funnel with Discord OAuth.
  - From there ANKIDUN can change the model and permissions and start the bot.
  - The next bot start DMs a login link to ANKIDUN too.
  - opus doubles the quota used per wake.

## Summary

| ID | Sev | Status | Title |
|---|---|---|---|
| E-1 | **High** | CONFIRMED | Listen windows only close while the settings app is alive |
| E-2 | **High** | CONFIRMED | "Matches almost everything" regex check is bypassed by `..`, `.{2}`, `\S\S`, `[ก-๙]`, `\w` |
| E-3 | Medium | CONFIRMED | Nested-quantifier check is bypassed by `((a+))+`, which hangs the plugin's message loop |
| E-4 | Medium | CONFIRMED | `migrateChannelModes` reads `listen.json` strictly: a damaged cache file stops the app starting |
| E-5 | Medium | CONFIRMED | Online/paired DM link is a one-time `127.0.0.1` token link (Cloudflare is off), and there is a boot race |
| E-6 | Medium | PLAUSIBLE | No fsync before rename, and the plugin's "corrupt → pairing defaults" reset is neither detected nor repaired |
| E-7 | Medium | CONFIRMED | `/quiet` (in a window) and `/active` (with the slash/bang trigger on) wake the bot: one full-context turn each |
| E-8 | Medium | CONFIRMED | Funnel on/off never checks the real ts.net name or the result: a rename gives 421 everywhere while the UI says "on" |
| E-9 | Medium | PLAUSIBLE | Bot inherits the whole environment: `ANTHROPIC_API_KEY` / `CLAUDE_CODE_EFFORT_LEVEL` etc. are not removed |
| E-10 | Low | CONFIRMED | `tunnel-start` failures skip the backoff: PowerShell every 20 s forever, and our tunnel is killed first |
| E-11 | Low | CONFIRMED | The tunnel health result is ignored whenever the pid looks like ours |
| E-12 | Low | CONFIRMED | Tunnel races: rotate silently dropped when busy; disable→enable adopts a dead URL; orphan cloudflared |
| E-13 | Low | CONFIRMED | The tick ends a window that was re-opened during its own `await` |
| E-14 | Low | CONFIRMED | Multi-file mutations are not atomic, and the only repair (`syncOwners`) runs at app start |
| E-15 | Low | CONFIRMED | Cost-raising settings have no server-side gate or ceiling (the confirm lives only in app.js) |
| E-16 | Low | CONFIRMED | PUT permissions/hooks always raise "needs restart", even with no change |
| E-17 | Low | CONFIRMED | The write retry widens the app↔plugin lost-update window to about 300 ms |
| E-18 | Low | CONFIRMED | The `/active` poller runs and answers while the bot is stopped |

---

## E-1 · High · CONFIRMED: listen windows only close while the settings app is alive

**Where**
- `lib/listen.ts:127-136` (`tick`: the only expiry) and `:156-167` (the loop starts last).
- `discord-bot.ps1:395-399`: `Stop-SettingsApp` = `taskkill /T /F`, with no cleanup.
- Snapshot `server.ts:23-35` and `:836-837`: startup is all-or-nothing. Every strict read and migration runs before `startListening()`, and any throw exits the process.
- Snapshot `server.ts:666`: `void notifyOwners('paired', …)` is the one async path that can reject (`readConfig` → 503), and Bun 1.4.4 exits on an unhandled rejection (verified).

**What is wrong**
- `requireMention:false` for a window lives in access.json, and the plugin obeys it as long as the bot runs.
- The bot is a separate process (its own window). It keeps running when the app stops.
- Only the app's 3 s timer ever writes `requireMention:true` back.
- Nothing supervises the app: it starts at sign-in (`boot`) or via `start-bot.cmd`/`settings.cmd`, and nothing restarts it after a crash.

**Scenario**
1. A dev types `/active 120` in an activatable channel.
2. Ten minutes later the owner runs `discord-bot.ps1 settings-stop` (or the app crashes, or `restart-check.ps1` stops it and the start fails because of E-4).
3. The bot stays online. Every message from that channel's allowed senders (and from every thread under it, since the plugin gates threads by parent) wakes the bot.
4. This lasts for hours or days, until someone happens to start the app again.
5. Each wake is a turn over an ever-growing context (GAPS cost #4), now with opus. Nobody is told.

**Root-cause fix (closing must not depend on the app being alive)**
1. **Planned stop closes windows first.**
   - Add a key-protected local `POST /internal/shutdown`, the same pattern as `/internal/notify`.
   - It ends every window (access.json first, as `endWindow` already does) and then exits.
   - `Stop-SettingsApp` calls it and falls back to `taskkill` after a few seconds. `restart-check.ps1` gets the same path.
2. **Unplanned exits are bounded.**
   - Run the app supervised: a Task Scheduler task with "restart on failure, every 1 min", or a `boot` loop.
   - After a restart, the existing `reconcile()` at start plus the first tick close every expired window.
3. **Degraded start instead of exit.**
   - Start the safety loop (`reconcile` + expiry) first, in its own try.
   - If a later startup step fails (unreadable config/settings), stay up read-only with a banner instead of exiting.
   - This is the panel-architecture "fail closed" principle applied to cost: an app that refuses to run must not leave a channel open.
4. **Every fire-and-forget promise gets a `.catch`.** Only `server.ts:666` is missing one today.
5. **The bot depends on a healthy app.** `Start-BotLocked` already calls `Start-SettingsApp`. Add a lightweight check that warns or stops the bot when the app has been unreachable for a long time while a window was recorded. That is the owner's call; record it in ADR-002.

**Test idea**
- Staging (SAFE does not start the poller, so use a test flag that runs `startListening` with a stub `discord()`):
  1. Start a window, then `taskkill /F` the app: access.json keeps `requireMention:false`. This shows the bug.
  2. After fix 1: `settings-stop` restores `true`.
  3. After fix 2: kill the app → the supervisor restarts it within 60 s → the expired window closes.

## E-2 · High · CONFIRMED: the "matches almost everything" regex check is trivially bypassed

**Where:** snapshot `server.ts:441-446` (`saveTriggers`), `store.ts:249-259` (`applyTriggers` passes custom patterns unchecked) and plugin `server.ts:290, 311-315` (every pattern is tested on every message from allowed senders in every mention-required group).

**What is wrong**
- A pattern is rejected only if it matches `''` or **all five** samples.
- A pattern only has to miss one sample, such as the 1-character `a` or `ก`.

**Measured with the app's exact checks** (`check.ts`, corpus of 17 ordinary Thai/English chat lines addressed to nobody):

| Pattern | App check | Corpus hits |
|---|---|---|
| `.` | rejected | 17/17 |
| `..`, `.{2}`, `\S\S`, `[^]{2}`, `[\s\S]{2}` | **accepted** | **16/17** |
| `[ก-๙]` | **accepted** | 10/17 (every Thai message) |
| `\w` | **accepted** | 6/17 (every message with a Latin letter or digit) |
| keyword `นาย` (owner's choice) | accepted | 3/17 (`ทำนายดวง`, `นายกฯ`, `นายว่าไง`) |

**Scenario**
1. The owner (or a stale form) saves `..` or a "Thai text" class.
2. Every message in every enabled channel wakes the bot. That is the same cost as turning every channel into `listen`, with no window to end it.
3. This also holds for patterns hand-written into `bot.config.json`, which `applyTriggers` passes on unchecked at every app start.

**Root-cause fix (replace the sample blacklist with a rule that holds by construction)**
1. **Restricted grammar for custom triggers.** Allow literals, alternation of literals, `^ $ \b`, `\s` and single-character `?`. Reject anything else, or require "advanced regex" from the local listener only (the panel-architecture `critical` risk level).
   - Under this grammar every match must contain a literal of at least 3 characters, which can be computed.
   - The same grammar removes E-3 entirely.
2. **Measured hit rate.**
   - On save, test the pattern against a checked-in corpus (about 200 Thai/English lines, also used by unit tests) and, on demand, against the last 100 messages of the enabled channels (one owner-triggered REST call per channel).
   - Reject above about 5% and show the rate in the existing simulator. Keywords get the same rate display; Thai has no spaces, so substring keywords are the real-world cost driver.
3. **`applyTriggers` runs the same validator.** An invalid pattern is skipped and a banner is shown (fail closed).

**Test idea:** a table test with every row above (`..` must be rejected, `Claude` accepted), plus the corpus hit-rate threshold.

## E-3 · Medium · CONFIRMED: the nested-quantifier check is bypassed by one extra group level

**Where:** snapshot `server.ts:448` (`/\([^)]*[+*][^)]*\)[+*{]/` only sees one level of parentheses) and plugin `server.ts:314` (`new RegExp(pat,'i').test(text)` per message, no timeout, on the plugin's only event loop).

**Measured** (Bun 1.4.4, input `'a'.repeat(n) + '!'`):

| Pattern | App check | n=18 | n=22 | n=26 |
|---|---|---|---|---|
| `((a+))+$` | **accepted** | 4 ms | 76 ms | **837 ms** |
| `((a)+)+$` | **accepted** | 5 ms | 96 ms | 367 ms |
| `(a|aa)+$` | accepted | 0.1 ms | 0.9 ms | 6 ms (exponential, slower) |

`(a|a)*b` and `a*a*a*a*a*a*b` are also accepted.

**Scenario**
1. The owner saves `((\w+\s?))+$` (a plausible "whole sentence" pattern).
2. Any allowed sender posts about 40 word characters ending in `!` (any member, in an "everyone" channel).
3. The plugin's loop blocks for hours: no replies, no permission relays, and the approvals poll stalls.
4. This is not a quota cost (no turn starts), but it is a bot-wide denial of service that the check claims to prevent.

**Fix**
- The E-2 grammar, which has no nested quantifiers by construction.
- If full regex must stay: a vetted analyzer such as `recheck` (used by eslint-plugin-redos; supply-chain checks per the working-style rules) instead of the hand-written regex check.

**Test:** the rows above must be rejected. Add a timing harness in a child process with a 2 s cap.

## E-4 · Medium · CONFIRMED: `migrateChannelModes` reads the rebuildable `listen.json` strictly

**Where:** `store.ts:283` uses `readJson(join(LOCAL_DIR,'listen.json'), {})`, called at snapshot `server.ts:28`. `listen.ts:15` reads the same file with `readCache`.

**What is wrong**
- HANDOFF §9 records the rule "readCache for files the app can rebuild (sessions, listen, tunnel, restart)". This call breaks it.
- A damaged `listen.json` makes `readJson` throw 503 at module load, and the app exits.
- Damage here means a zero-filled file after a power cut (see E-6), a hand edit, or an antivirus lock past the 3 tries.

**Scenario:** a power cut during an open window leaves `listen.json` zero-filled → at sign-in `boot` fails to start the app → E-1: the channel listens to everything until someone fixes the file by hand.

**Fix**
- Read windows through one loader, the one in `listen.ts` that uses `readCache`.
- When the file is unreadable, never infer `listen` mode from `requireMention:false`. Use `mention`, which is the cost-safe default, and show a banner.

**Test:** in staging, write `garbage` to `tests/staging/.local/listen.json` and start the app: it must come up.

## E-5 · Medium · CONFIRMED: online/paired DMs carry a one-time token link to `127.0.0.1`

**Where**
- Snapshot `server.ts:125-130`: `base = publicOrigin() ?? LOCAL_ORIGIN` and `link = <base>/auth/link?t=<mintLink(id)>`.
- `tunnel.ts:40`: `publicOrigin` is non-null only while Cloudflare is `on`.
- Snapshot `server.ts:543`: token links are refused on the Funnel listener.

**Confirmed against live data:** `remoteAccess` is false, so the next bot start DMs every owner, now including ANKIDUN, this:
```
<http://127.0.0.1:7878/auth/link?t=…>
```
- It works only on the PC, where `settings.cmd` already signs in with the key.
- It puts a live 15-minute credential into Discord DMs for no benefit.
- `oauthBaseUrl` (the Funnel) is set but never used for notices.

**Boot race (PLAUSIBLE)**
- Even with Cloudflare on, `state` starts `off` after an app start, and adoption needs `tunnel-status` (PowerShell) first (`tunnel.ts:106-119`).
- `boot` → `Start-Bot` → SessionStart → `/internal/notify` can win that race, and the DM then says "only on this PC" with a localhost link.

**Correct design**
1. **Funnel up** (`oauthReady()` and `funnel-status` is `public && ours && url === oauthBase()`):
   - Link: `<https://sonyae.tail90a0b5.ts.net/>`, with **no token**.
   - Text: "กด 'เข้าสู่ระบบด้วย Discord'".
   - One `funnel-status` call per notice is fine: online/offline notices are capped at 6 per hour each. Alternatively, cache the result from the Funnel card plus a slow re-check.
2. **Only Cloudflare up:**
   - Link: `<tunnel>/`, also without a token. The page's "send me a link" button mints one on demand (`POST /auth/dm`, already rate-limited).
   - A broadcast notice should never mint credentials.
3. **Neither:** no link and no token. Text: "เปิดบนคอมด้วย settings.cmd".
4. **Apply the same rule to `paired`.** `url` stays Cloudflare-only (it exists because that URL changes).
5. **Wait for adoption before sending.** `notifyOwners` waits up to about 10 s for the tunnel's first `check()` to settle when `remoteAccess` is on.
6. **Fix the header comment** (snapshot `server.ts:1-3`): it still describes Cloudflare + DM links as the remote path.

**Test idea**
- Extract a pure `noticeText(kind, {funnelUrl, tunnelUrl})` and unit-test it: none of the cases may contain `t=`.
- Staging SAFE already logs the first line of each DM; extend it to log the link host.

## E-6 · Medium · PLAUSIBLE: no fsync, and the plugin's corrupt-reset is never detected or repaired

**Where**
- `store.ts:57-74`: `writeFileSync(tmp)` then `renameSync`, with no `fsync`.
- Plugin `server.ts:151-171`: **any** non-ENOENT read error (EBUSY and EPERM too, not only bad JSON) → renames the good file to `access.json.corrupt-<ts>` and runs on defaults.
- `store.ts:313-330`: `syncOwners` runs only at app start.

**What is wrong**
- NTFS journals the rename, not the data. After a power loss the renamed file can be zero-filled.
- On access.json that means:
  - The plugin moves it aside and falls back to `pairing` with no groups and an empty `allowFrom`.
  - The bot drops every channel message.
  - DMs from owners get pairing codes.
  - Permission prompts go to nobody.
- The app then reads a missing file as defaults. It shows no users and no channels, gives no hint that `access.json.corrupt-*` holds the real data, and does not put owners back until it restarts.
- `bot.config.json` and `roles.json` behave the same way. The strict `readJson` is right not to overwrite them, but nothing offers a way back.
- A transient read error on the plugin side (antivirus, a rename in flight) leads to the same reset. That path is plugin behaviour, can't be fixed here, and is UNVERIFIED on this machine.

**Root-cause fix**
1. `writeJson`: open the temp file, write it, `fsyncSync`, close it, then rename.
2. Keep a last-good `.bak` for config, access and roles. panel-architecture §a4 already plans `.local/backups/`.
3. In the periodic reconcile (not only at start):
   - Detect access.json missing or older than the newest `access.json.corrupt-*` while the config has owners.
   - Show a banner with an owner-confirmed one-click restore.
   - Re-run the owner sync every time (see E-14).
4. Write access.json only on change. `applyTriggers` at every start rewrites it unconditionally (`store.ts:253-259`), which adds exposure.

**Test:** in staging, replace access.json with garbage, run reconcile → banner, restore the `.bak` → users and channels return.

## E-7 · Medium · CONFIRMED: the listen-window commands themselves wake the bot

**Where**
- `listen.ts:24-25` (command words), `store.ts:245-246` (`SLASH_PATTERN ^\s*/\S`, `BANG_PATTERN ^\s*!\S`).
- Plugin `server.ts:286-291`: in a window `requireMention` is false, so every message is delivered.
- `bot/CLAUDE.md:11` only says "Don't reply to them".

**What is wrong**
- Inside a window, `/quiet` (and a repeated `/active`) is delivered to Claude before the 3 s poller acts. That is one full-context model turn just to say nothing.
- With the slash or bang trigger on, every `/active` typed in a mention-required channel matches `^\s*/\S` and also wakes the bot.
- Windows opened from the app on a `mention`-mode channel (allowed by snapshot `server.ts:673-683`) are not in the poller's targets (`listen.ts:141` polls `activatable` only). There a typed `/quiet` is never acted on, yet it still wakes the bot.

**Fix**
1. Build `SLASH_PATTERN`/`BANG_PATTERN` from the same command list as `ACTIVE_CMD`/`QUIET_CMD`, with a negative lookahead such as `^\s*/(?!(?:active|ฟัง|quiet|inactive|เงียบ)\b)\S`. That is one source for the words, as the settings-catalogue B4 duplicate list already asks.
2. Poller targets = activatable channels plus every channel with a running window.
3. The `/quiet`-in-window turn can't be filtered with the plugin as it is. Document it next to the feature, and prefer the app button or the window timer. The C3 overlay design in panel-architecture is the long-term answer.

**Test:** the pattern must not match `/active`, `/active 30`, `!quiet` or `/เงียบ`, and must still match `/help` and `!status`.

## E-8 · Medium · CONFIRMED: Funnel on/off never reconciles the real name or the result

**Where:** snapshot `server.ts:733` (sets `oauthBaseUrl` only when it is empty), `:798` (the public listener answers only `Host == oauthBase`) and `discord-bot.ps1:526-531` (`Stop-Funnel` silently returns when the 443 proxy is not exactly ours).

**Scenarios**
1. **Machine or tailnet renamed.**
   - "Enable Funnel" runs `funnel-start` on the new name; `st.url` = new name, `oauthBaseUrl` = old name.
   - The route returns `ok:true` and the admin log says "เปิด Tailscale Funnel".
   - Every Funnel request answers `421 bad host`, and the Discord redirect does not match. The card cannot tell why.
2. **`publicPort` changed (file-only) while Funnel is on.**
   - "Disable Funnel" finds `proxy ≠ target` and does nothing, yet returns ok and logs "ปิด".
   - Funnel keeps exposing `127.0.0.1:<old port>` to the internet, which may be some other local service. That part is a security angle and is noted here because the error is swallowed.
3. A `funnel-status` output that isn't JSON makes `JSON.parse` throw → a generic 500 "เกิดข้อผิดพลาดภายใน" that hides the reason.

**Fix**
- After start, if `st.url !== oauthBase()`, return 409 `needsConfirm` with both values. On confirm, update `oauthBaseUrl` and show the new redirect URI to register.
- After start or stop, assert `st.public === enabled && (enabled ? st.ours : true)`. If not, return 502 with the actual state.
- `Stop-Funnel` reports "not ours: <proxy>" instead of returning silently.
- Parse errors become HttpError 502 with the first 200 characters of output.

**Test:** add cases to `funnel-test.ps1` with stubbed status JSON for a renamed host and a foreign proxy.

## E-9 · Medium · PLAUSIBLE: the bot inherits billing- and model-changing environment variables

**Where:** `lib/script.ts:15` (`env: {...process.env, …}`) and `discord-bot.ps1:273-283` (`Start-Process` inherits; only `CLAUDE_CODE_USE_POWERSHELL_TOOL` is set).

**What is wrong**
- Nothing removes `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK`/`_VERTEX`, `CLAUDE_CODE_EFFORT_LEVEL` or `ANTHROPIC_DEFAULT_*_MODEL`.
- `CLAUDE_CODE_EFFORT_LEVEL` beats `--effort` (docs/research/claude-code-settings.md:158; HANDOFF §6B already says it must never be in the bot's env, but no code enforces that).
- An API key in the environment can move a 24/7, Discord-steerable session to **pay-per-token** billing, or block its start on the "use this API key?" prompt.
- None of these variables is set today (checked by name only, User and Machine scopes).

**Scenario:** the owner runs `setx ANTHROPIC_API_KEY …` for another project. After the next sign-in the bot bills that key. "Extra usage = 0" on claude.ai does not cap API-key spend.

**Fix**
- In `Start-BotLocked`, remove a denylist (better: launch from an allowlisted environment) before `Start-Process`.
- After `claude auth status`, require subscription auth and refuse otherwise. The JSON field name is UNVERIFIED; check it on the installed CLI.
- Show the auth method on the bot card.

**Test:** a ps1 dry-run switch prints the environment names passed to claude. Set a dummy `ANTHROPIC_MODEL` in the calling shell and assert it is absent.

## E-10 · Low · CONFIRMED: `tunnel-start` failures skip the backoff

**Where:** `tunnel.ts:93` (the throw escapes `startNew` before `failures++`/`nextTryAt`), `:125-126` (the catch only sets `state`) and `discord-bot.ps1:441-452` (kills our tunnel and deletes the log **before** the version check that throws).

**Scenario**
- `remoteEmails` is set while the cloudflared on PATH is older than 2026.9.3, or `Start-Process` fails.
- Every 20 s: PowerShell plus a kill of any running tunnel of ours, then a throw. This goes on forever.
- Cloudflare is not contacted on this path, so it costs nothing, but it is endless process churn and an outage of remote access.

**Fix**
- Count script failures in the same backoff (wrap the `runScript` in `startNew`).
- In the ps1, validate (version, flags) before stopping the old tunnel.

**Test:** inject a `runScript` that throws and assert the next attempt is at least 60 s later.

## E-11 · Low · CONFIRMED: the tunnel health result is ignored when the pid looks ours

**Where:** `tunnel.ts:112`, `(await healthy(url)) || (await ours()) !== false` → return.

**What is wrong**
- `healthy()` false with `ours()` true keeps `on` forever.
- A cloudflared that is alive but whose quick tunnel no longer routes (it was dropped on Cloudflare's side) is never replaced, and the public URL stays dead.
- The PLAUSIBLE part is how often Cloudflare drops a live quick tunnel.

**Fix:** after N consecutive health failures (for example 3, about 9 minutes) while the PC has connectivity, replace the tunnel through the normal backoff and URL-notice path.

## E-12 · Low · CONFIRMED: tunnel enable/disable/rotate races

**Where:** `tunnel.ts:78-86, 88-99, 139-153` and snapshot `server.ts:704-705, 749, 766`.

**Cases**
- **(a) Rotate dropped:** `rotateTunnel` throws "busy" while a `check()` runs, and both callers swallow it into `console.error`. The owner's "new address" click returns ok and does nothing. The email-gate change self-heals within 20 s through `gateMatches()`, but an explicit rotate does not.
- **(b) Disable then enable during `startNew`:** `adopt()` sees `wanted === true` again and adopts the URL read from the log of the cloudflared that disable just killed. The state says `on` with a dead URL, and the owners are DMed it. The next check replaces it, which sends a second DM.
- **(c) Disable while starting:** if no URL appears, the state is left `error` while `wanted === false`, and the cloudflared from the start keeps running with nobody watching it.
- **(d) Disable failure:** when `tunnel-stop` fails, `PUT remote` answers 500 after `remoteAccess:false` was already saved. The orphan cloudflared is never stopped, because nothing calls `enableTunnel` at the next start.

**Fix:** a single-flight state machine:
- desired state plus a generation counter;
- `adopt` only if the generation is unchanged;
- rotate as a flag that `check()` consumes;
- on start with `remoteAccess:false`, stop any tunnel of ours (`Get-OurTunnels`).

This is the panel-architecture `botctl` "single-flight lock + op journal" applied to the tunnel.

## E-13 · Low · CONFIRMED: the tick ends a window re-opened during its own await

**Where:** `listen.ts:130-135`.

**What is wrong**
- The loop iterates a snapshot of `Object.entries(windows)` and checks the **old** `w.until` after awaiting the previous channel's `postToChannel` (up to 15 s, plus 5 s on a 429).
- If an owner re-opens channel B from the app during that await, the tick ends B's new window and posts "⏱️ หมดเวลา".
- The failure is in the cost-safe direction, but the owner's action is silently undone.

**Fix:** re-read `windows[id]` and `Date.now()` for each iteration.

## E-14 · Low · CONFIRMED: multi-file mutations are not atomic, and the repair runs only at start

**Where**
- Snapshot `server.ts:307-333` (`saveUser`: config → access → roles) and `:335-360` (`deleteUser`).
- `:371-387` (`approvePairing`) and `:402-420` (`saveChannel`).
- `store.ts:313` (`syncOwners`, start-up only).

**Scenarios**
- **Demoting an owner:**
  - The config write succeeds, then the roles write fails (EBUSY after 5 retries, about 0.3 s).
  - `roles.json` still says `owner`, so the bot, whose roles are soft and read by the model, keeps honouring owner commands from Discord until the app restarts.
  - `revokeUser` is never reached (`authorized()` still blocks the app itself).
- **Snapshot `approvePairing` with code `__proto__`/`constructor`:**
  - It pushes `undefined` into `allowFrom` (persisted as `null`) and writes access.json, then throws a TypeError at `join(APPROVED_DIR, undefined)` → 500.
  - That leaves a permanent junk row in the users list.
  - The WIP working tree already adds `Object.hasOwn`. Keep it.

**Fix (panel-architecture §principles 2 and service flow):**
1. Compute every target file from the desired settings.
2. Write each file with fsync.
3. Run one idempotent `reconcile()` (owners ↔ allowFrom ↔ roles, requireMention, mentionPatterns) both after every mutation and on the existing 30 s timer, so a partial state heals in seconds rather than at the next sign-in.

## E-15 · Low · CONFIRMED: cost-raising settings have no server-side gate or ceiling

**Where:** snapshot `server.ts:294-305` (opus/fable/xhigh/max accepted as-is), `:402-420` (`listen` + `everyone` accepted) and `:396-400` (windows up to 480 min, re-extendable without limit). The only confirmation is client-side (`app.js:868`).

**What is wrong**
- A stale tab, a scripted client, or the Hono migration losing the UI branch can raise cost without any prompt.
- `permissionMode: auto` may add classifier model calls per tool use. That is UNVERIFIED; check the official permission-modes page before labelling it free.

**Fix:** the panel-architecture §a2 risk gate:
- `high` risk → 428 plus a confirm token, enforced server-side;
- listen caps (`maxMinutesPerChannelDay`, cooldown, `whoCanActivate`) from the schema table.

## E-16 · Low · CONFIRMED: "needs restart" is raised without a change

**Where:** snapshot `server.ts:693-694` (`markRestartNeeded()` unconditional). `PUT config` compares first (`:637`).

**Scenario:** `local-api-test.ps1 -Production` ("same values") or a no-op save raises the banner → the owner restarts the bot → 2 DMs and a new session for nothing.

**Fix:** compare a hash of `settings.json` before and after. Long-term, use the panel-architecture `launched.json` artifact hashes.

## E-17 · Low · CONFIRMED: the write retry widens the app↔plugin lost-update window

**Where:** `store.ts:61-72` (the EPERM/EBUSY retry sleeps 30–120 ms per try, about 300 ms total, holding a copy of access.json read before the first try).

**What is wrong**
- In normal operation both sides do synchronous read-modify-writes, so a lost pairing needs the two to overlap within milliseconds.
- The retry only happens when another process holds the file, typically the plugin inside `gate()`, possibly while saving a new `pending` code. That is exactly when the stale copy is most likely to overwrite it.

**Fix:** `updateAccess(mutator)` that re-reads and re-applies the mutation on each attempt, takes the plugin-owned keys (`pending`) from the fresh read, and writes only when the result differs. This is panel-architecture risk 1: "re-read just before writing, write only on change". It narrows GAPS security #8 without a cross-process lock.

## E-18 · Low · CONFIRMED: the poller runs and answers while the bot is stopped

**Where:** `listen.ts:139-153`.

**What is wrong**
- Twenty REST calls per minute per activatable channel, 24/7. That is free and far below Discord's limits.
- While the bot is off, an allowed `/active` still flips access.json and posts "👂 บอตจะฟังทุกข้อความ…", although nothing is listening. The next bot start then begins inside an open window.

**Fix:** poll only while the bot is running (the cached `botState`) or slow down to 30 s. When the bot is off, answer "บอตปิดอยู่" and don't open a window.

---

## Checked and fine

- **Server-side validation:** model, effort, permissionMode and sessionName are checked against fixed lists (snapshot `server.ts:178-184, 294-305`), and `discord-bot.ps1:260-267` re-checks them before launch, so `bypassPermissions`/`plan` can't reach the CLI.
- **requireMention is derived, never read back:**
  - It comes from the mode plus the window (`store.ts:270-277`).
  - `saveChannel` keeps a running window.
  - `endWindow` writes access.json before dropping the record.
  - `reconcile` (every 30 s) writes only on change.
  - Windows survive app restarts: `until` is absolute, `reconcile` runs at start, and the first tick ends expired windows.
- **`/active` parsing and rules:**
  - Whole-message match; `\d{1,4}` is clamped to `activeMax`; `0` means the channel default.
  - `canControl` allows owners, the channel list, or the DM allowlist for open channels.
  - Non-allowed senders are ignored without a post.
  - Bot and webhook authors are skipped, the first poll only sets the cursor, and an empty channel gets a "now" cursor.
- **Poller failure backoff:** after 3 failures it polls every 30 s, about 20 invalid requests per 10 minutes per channel, far below Discord's 10,000 ban threshold.
- **discord.ts:** the SAFE gate blocks non-GET calls; 15 s timeout; one 429 retry of at most 5 s; user cache 10 min (30 s on failure); channel cache 60 s.
- **No unbounded REST from unauthenticated routes:** `POST /auth/dm` uses the cached `usersInfo`, 5 per IP and 3 per owner per 10 minutes.
- **Notification rate limits:**
  - online and offline 6/h each; `url` 6/h, and the URL is recorded only after a DM was actually sent.
  - `notify.ts` falls back to sending itself only when the app is unreachable, and a timeout never causes a double DM.
  - The code has no automatic bot restart loop (starts only by an owner, a test or sign-in).
- **Pairing approve/deny:**
  - access.json is written first, then `approved/<id>`.
  - Expired codes are refused.
  - The first owner can only come from a local-key session (owners are empty only then).
- **Bot start/stop:** `botBusy` plus the ps1 named mutex shared by start and stop; `runScript` kills on timeout and doesn't capture long-lived children.
- **State and restart tracking:** `restart.json` is read via `readCache` and compared with the WMI start time; the state cache shares one promise for 8 s.
- **readJson vs readCache choice:**
  - strict for config, access, roles and the bot settings, which is correct: never overwrite an unreadable source file;
  - cache for sessions, tunnel, tunnel-notified, restart and `listen.json` in `listen.ts`;
  - the one exception is E-4.
- **Atomic write:** unique temp name (the plugin uses `access.json.tmp`), rename retry, and the temp file is removed on the final failure. Unknown keys are kept on the app side.
- **Migrations are idempotent:**
  - owners: checks for an array;
  - triggers: checks presence;
  - channelModes: only adds missing modes;
  - none deletes data. `migrateChannelModes` keeps plugin-made `--no-mention` groups as `listen`, which matches their behaviour.
- **In-app read-modify-write races:** none across an `await`, except E-13. Routes that await (remote, funnel) re-read the config after the await.
- **Unbounded in-memory structures:** session, link and bucket maps are pruned; link tokens expire after 15 minutes; `userCache` is bounded by the IDs owners look up.
- **Disk growth:**
  - The tunnel log is deleted at each tunnel start.
  - Stray `*.tmp` files appear only after a crash between write and rename.
  - inbox (60 KB now) and log retention are already in GAPS.
- **Known items not re-reported** (unchanged, not worse):
  - GAPS cost #2 (@everyone), #4 (context growth), #5 (app posts wake Claude when replied to), #6 (threads)
  - GAPS security #8 (two writers; E-17 narrows it)
  - GAPS UI #2 (no ETag)
  - GAPS ops #1 (log/inbox retention)
