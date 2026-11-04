# ANGLE F — Supply chain, installed tools and test coverage (v0.5)

**สรุปภาษาไทย (สำหรับ owner):** dependency ของแอป (oauth4webapi, zod) ปลอดภัยและ pin ถูกต้อง แต่ Hono 4.13.13 ที่เพิ่ง commit (`1403354`) มี security release 4.13.16 แก้ 5 ช่องโหว่ที่ OSV ยังไม่มี (ควร pin 4.13.16) · พบช่องเลี่ยง guard ใหม่: `git fetch --upload=<โปรแกรม> .` (git รับชื่อ option แบบย่อ) จะรันโปรแกรมได้เมื่อบอตทำงานใน `bot/repos/<project>` · plugin Discord เป็นของทางการตรงกับ GitHub ทุกไฟล์ แต่จะอัปเดตตัวเองอัตโนมัติ · Git for Windows ตกรุ่น security 2 รุ่น · เทสต์ครอบคลุม guard/Funnel/OAuth แค่บางส่วน และยังไม่มี CI (ทำฟรีได้)

- Reviewer: read-only supply-chain + test-quality review, 2026-11-04 (UTC 03:50-04:30).
- Code read from the frozen snapshot of `fba9d88` (`scratchpad/audit-head/`). The Hono/zod change was
  uncommitted when the task started and was committed meanwhile as **`1403354`** ("P2: move every
  route to Hono 4.13.13"); that part is audited from `git show 1403354:…`.
- Run here: `bun tests/guard-test.ts` (live repo, guard unchanged) → **50/50**. Every other probe ran in
  the scratchpad only (a throw-away git repo, a copied guard in a fake tree, a Hono probe importing the
  installed `node_modules/hono`). Nothing was installed, no app/bot/tunnel touched, nothing sent to Discord.
- Network: OSV (`api.osv.dev`), npm registry metadata, PyPI JSON, GitHub repo advisories/releases
  (unauthenticated API until rate-limited, then the HTML pages), vendor release notes and docs.

## Summary

| ID | Sev | State | Title |
|----|-----|-------|-------|
| F-1 | HIGH | CONFIRMED | Guard misses git's abbreviated long options: `git fetch --upload=<prog> .` runs `<prog>` (auto-allowed rule) |
| F-2 | MEDIUM | CONFIRMED | Hono pinned at 4.13.13 although 4.13.16 is a security release (5 advisories OSV doesn't list yet) |
| F-3 | MEDIUM | CONFIRMED | oauth-test negative paths can't tell "refused before the token request" from "Discord rejected the dummy code" |
| F-4 | MEDIUM | CONFIRMED | Discord plugin auto-updates in the bot session; nothing pins or detects a new plugin version |
| F-5 | MEDIUM | CONFIRMED (latent) | Workspace rule accepts `settings-app` → guard lets the bot rewrite `guard.ts`; the "20 cases" are not a committed test |
| F-6 | MEDIUM | CONFIRMED | Git for Windows 2.55.0.windows.5 misses two security releases (eMudhra CA, brotli CVE) |
| F-7 | LOW | CONFIRMED | Plugin's locked transitive deps carry 93 OSV advisories (mostly unreachable); plugin `start` runs its own unconstrained `bun install` |
| F-8 | LOW | CONFIRMED | PowerShell suites always exit 0, known-failing cases are FAIL not SKIP, two suites have no pass/fail at all |
| F-9 | LOW | CONFIRMED | guard-test depends on the live, app-mutable `bot/.claude/settings.json` |
| F-10 | LOW | PLAUSIBLE | `staging.ps1` can kill the production settings app on PID reuse |
| F-11 | LOW | CONFIRMED | `local-api-test -Production` changes persistent state without try/finally (Startup shortcut, real channel) |
| F-12 | LOW | CONFIRMED | Claude Code via WinGet never auto-updates; toolchain versions are not recorded anywhere |
| F-13 | LOW | CONFIRMED | Graphify lock has no hashes and a UTF-8 BOM; base Python 3.12.10 is 6 security releases behind |
| F-14 | LOW | CONFIRMED | No CI at all, although a safe subset fits GitHub's free allowance |

Counts: CRITICAL 0 · HIGH 1 · MEDIUM 5 · LOW 8.
Overlap with other angles: the WebFetch 100.64/10 gap is **B-2** (not repeated; listed here only as a
test gap). F-1 contradicts B's "shell allowlist held against `--upload-pack`": the exact spelling is
blocked, the abbreviation is not.

---

## F-1 · HIGH · CONFIRMED — abbreviated git long options bypass `GIT_FLAGS`

**Where:** `settings-app/hooks/guard.ts:65` (`GIT_FLAGS = /^(--output|--upload-pack|…)(=|$)|^-O/`),
`:188-192` (path checks look only at the start of each word); `bot/.claude/settings.json` allows
`Bash(git fetch:*)` and `Bash(git pull:*)` without a prompt; `tests/guard-test.ts:46` tests only the
exact `--upload-pack=calc`.

**What:** git's parse-options accepts any unique prefix of a long option for commands that don't
pass unknown options on (`fetch`, `pull`). `--upload=X` is `--upload-pack=X`. Verified in a scratch
repo with the installed git 2.55.0.windows.5:
```
GIT_TRACE=1 git fetch --upload=<prog> .
  trace: start_command: 'C:/Program Files/Git/usr/bin/sh.exe' -c '<prog> '\''.'\''' ...
GIT_TRACE=1 git pull --upload=<prog> .   → run_command: git fetch --update-head-ok --upload-pack=<prog> .
```
(`git log/diff/show --outp=` are rejected by git itself because those parsers keep unknown options,
so only fetch/pull are exposed.) Live guard verdicts with cwd `bot/repos/game`:

| command | guard |
|---|---|
| `git fetch --upload-pack=calc .` | block (control) |
| `git fetch --upload=calc .` | **allow** |
| `git pull --upl=calc .` | **allow** |
| `git fetch --upload=C:/DISCOR~1/bot/data/x.cmd .` | **allow** (drive/8.3 checks only look at the word's start) |
| same via the PowerShell tool name | **allow** |

**Scenario:** a Discord message prompt-injects the bot. It writes `bot/data/x.cmd` (`Edit(./data/**)` is
pre-approved; the guard allows writes under `bot/`), then runs
`git fetch --upload=C:/DISCOR~1/bot/data/x.cmd .` in a project repo. No Allow click is needed
(`git fetch:*` is in `allow`). The script runs as the owner, outside the guard: it can read
`~/.claude/channels/discord/.env`, `.local/settings.key`, the owners' git/gh credentials.
**Today it is latent:** the session cwd stays `bot/` (`cd` is not an allowed command), and `bot/repos/`
is not populated yet (GAPS Coordinator #4). It becomes reachable as soon as the planned coordinator
flow runs git inside `bot/repos/<project>`. Whether Claude Code's own Bash checker would also prompt
was not verified; the guard is the layer meant to hold even after a click.

**Fix (root cause, not a longer denylist):**
1. Turn off the local transports that run `upload-pack` at all, with git's own switch, in the bot's
   launch environment (`discord-bot.ps1` Start-Bot): `GIT_CONFIG_COUNT=2`,
   `GIT_CONFIG_KEY_0=protocol.file.allow GIT_CONFIG_VALUE_0=never`,
   `GIT_CONFIG_KEY_1=protocol.ext.allow GIT_CONFIG_VALUE_1=never`. A `.`/path remote then fails before
   any program starts.
2. In the guard, treat any `--name[=…]` as the full option it abbreviates: block when a blocked flag
   `startsWith(name)` (name ≥ 3 chars), and apply the drive/absolute/`..` checks to the value after `=`.
   Better: a per-subcommand allowlist of options (`fetch`/`pull` need none; `log` needs a handful).
3. guard-test vectors: `git fetch --upload=calc .`, `git pull --upl=calc .`, `git fetch --upload-p=calc origin`,
   `git fetch --upload=C:/DISCOR~1/x.cmd .`, `git pull --upload-pa=calc .`; all → block.

## F-2 · MEDIUM · CONFIRMED — Hono 4.13.13 instead of the 4.13.16 security release

**Where:** `settings-app/package.json` / `bun.lock` at `1403354` (`"hono": "4.13.13"`);
`docs/VERSIONS.md` (1403354) row: "4.13.14-4.13.16 … ไม่มี advisory ที่ต้องรีบตาม".

**What:** Hono 4.13.16 (2026-11-01) is titled "Security fixes" and fixes five advisories that the
honojs/hono repository published on 2026-11-01. On 2026-11-04 none of them was in OSV
(`/v1/vulns/GHSA-h7mg-cq63-vhpq` → "not found"; `/v1/query hono 4.13.13` → `{}`) nor in the global
GitHub Advisory DB, so "OSV clean" was a false negative. Affected ranges include 4.13.13:

| GHSA | sev | range | relevant to this app? |
|---|---|---|---|
| GHSA-h7mg-cq63-vhpq | medium 5.3 | >=4.1.4 <=4.13.15 | **yes**: RegExpRouter (default SmartRouter) skips wildcard middleware; the app's guards are `app.use('*', …)` and `app.use('/api/*', …)` |
| GHSA-46wx-v44x-9hh2 | medium | <4.13.16 | `csrf()` — not used |
| GHSA-4h7h-rv7c-7m2v | medium | >=4.5.1 <=4.13.15 | `validator('form')` — not used (zod planned) |
| GHSA-4m76-xfj5-7975 | medium | <4.13.16 | `mount()` — not used |
| GHSA-3gg2-335m-rxc6 | low | >=3.12.0 <=4.13.15 | `css` helper — not used |

Probe against the installed 4.13.13 with the same middleware shape as `server.ts@1403354`:
```
/api/state            401  mw=star,auth
/api/lookup/%0A123    401  mw=star,auth
/api/state%0A         404  mw=            ← no '*' middleware ran (Host allowlist, secureHeaders, bodyLimit)
/api%0A/state         404  mw=
```
Today this only produces a header-less 404 (route handlers are not reached and `notFound` uses no
ctx), so there is no auth bypass now. But the advisory targets exactly the "auth as wildcard
middleware" design P2 introduced, and case 2 (`/x*` route next to `/x/*` middleware) would become a
real bypass with the next route added in that style.

**Fix:** pin `hono` **4.13.16** (security-fix exception to the 14-day rule, as HANDOFF §2.7 allows;
registry integrity `sha512-AOLOEhvrV+iH92xXCnFr/5+3KjPKcI3xP63XJtX5spAnkznPdHijlIsUTpi7/9EhWqrTCekw5c5zh1K+YsVw7A==`,
published by GitHub Actions with attestations like 4.13.13), `bun install --exact`,
commit lock. Add an `http-test.ps1` case `GET /api/me%0A` → expect 401/404 **with** `Secured` headers
(fails on 4.13.13). Process fix: the dependency rule must also read the upstream repo's
**Security advisories** page and the release notes since the pinned version — OSV lags repository
advisories by days. (Alternative workaround if staying on 4.13.13: `new Hono({ router: new TrieRouter() })`.)

## F-3 · MEDIUM · CONFIRMED — OAuth negative tests pass even if state/iss checks were removed

**Where:** `tests/oauth-test.ps1:38-46`; `settings-app/lib/oauth.ts:64-66`; `lib/discord.ts:20`.

**What:** the "wrong state", "replay" and "wrong issuer … refused before any token request" cases
only assert `302 → /?login=failed` and no `sid` cookie. If `validateAuthResponse` stopped throwing,
`authorizationCodeGrantRequest` would POST `code=x` with the real `client_id` and the dummy secret to
`https://discord.com/api/oauth2/token`; Discord answers `invalid_client`/`invalid_grant`,
`processAuthorizationCodeResponse` throws, and the test still sees `/?login=failed` → **PASS**.
SAFE mode does not stop this request: the SAFE check lives in `discord.ts api()`, while oauth4webapi
uses the global `fetch`. The test header ("Nothing reaches Discord's token endpoint") is true only
while the code under test is correct.

**Fix:** in `oauth.ts`, pass oauth4webapi's own `[oauth.customFetch]` option to the three requests and
make it throw `HttpError(409,'โหมดทดสอบ: ไม่เรียก token endpoint')` when `SAFE`; then assert in the
test that `staging.err` contains the specific reason (`unexpected "state" response parameter value`,
`unexpected "iss" (issuer) response parameter value`, `response parameter "iss" (issuer) missing`) and
never the SAFE token-endpoint message. Add the missing negative cases: no `iss`, `error=access_denied`
(user pressed Cancel), expired tx (TTL), 201st pending start → 429, `oauth-ip` rate limit → `?login=slow`.

## F-4 · MEDIUM · CONFIRMED — the official plugin auto-updates under the bot

**Where:** `~/.claude/plugins/known_marketplaces.json` (claude-plugins-official, no `autoUpdate`
override → default on); `discord-bot.ps1` Start-Bot sets no `DISABLE_AUTOUPDATER`/`DISABLE_UPDATES`;
docs: code.claude.com/docs/en/plugins/loading.md "When auto-update runs".

**What:** per the docs, in an interactive session (the bot's `claude --channels` window is one) Claude
Code waits up to 10 minutes after the first message, refreshes every auto-update marketplace and
updates the installed plugins on disk; the next start loads the new version. Official marketplaces
are on by default. The plugin's manifest pins `"version": "0.0.4"`, so an update arrives when
Anthropic bumps that string. The app and guard are built on exact plugin behaviour (tool names in
`SAFE_TOOLS` and the `reply`/`edit_message` cases, `files` argument shape, `access.json` schema,
permission relay); a new tool or argument would pass the guard's default branch (see B-4), and nobody
would notice the version changed. The marketplace copy was refreshed today (lastUpdated
2026-11-04T03:38:58Z) by some session.

**Fix:** pin it deliberately: add `"env": { "DISABLE_AUTOUPDATER": "1" }` to `bot/.claude/settings.json`
(written by `store.ts` lockdown so the app re-asserts it) or set it in Start-Bot; optionally the owner
turns auto-update off for the marketplace (`/plugin` → Marketplaces). Have the app read
`installed_plugins.json` (`version`, `gitCommitSha`) and show/warn when it differs from the recorded
`a7ba5b93…`; update only after reading the diff and re-running guard-test.

## F-5 · MEDIUM · CONFIRMED (latent) — `workspace: "settings-app"` makes the guard writable

**Where:** `guard.ts:81-86`, `lib/store.ts:192-193` (`validWorkspaceDir`), `discord-bot.ps1` (same rule);
HANDOFF §6D "ทดสอบ 20 กรณีแล้ว" — no such test exists in `tests/`.

**What:** the rule only checks the folder's spelling (`[A-Za-z0-9_-][A-Za-z0-9._-]*` per segment).
Any repo-relative folder passes and becomes the guard's write root. On a copy of the guard in a
scratch tree:
```
workspace=bot                → Write settings-app/hooks/guard.ts: block
workspace=settings-app       → ALLOW
workspace=settings-app/hooks → ALLOW
```
Today `workspace` is changed only by hand in `bot.config.json` (the card is read-only), so this is a
misconfiguration risk, not an attack path. W1 (workspace profiles) will make it settable from the app.

**Fix:** allow only `bot` and `bot/<seg>` (or a dedicated `workspaces/<id>` root) in all three places,
from one test-vector file (`tests/workspace-vectors.json`) that guard-test, a new bun unit test for
`validWorkspaceDir`, and a ps1 check all read, so the three copies can't drift. Include `settings-app`,
`settings-app/hooks`, `.git`, `docs`, `tests`, `logs`, `bot/../x`, `bot.` (Win32 trailing dot), `''`.

## F-6 · MEDIUM · CONFIRMED — Git for Windows two security releases behind

**Installed:** `git version 2.55.0.windows.5` (released 2026-08-20). **Latest:** 2.56.0.windows.4
(2026-10-26). From `git-for-windows/build-extra/ReleaseNotes.md`:
- 2.56.0(3) (2026-10-22): "security fix release, addressing the eMudhra Intermediate CA Compromise"
  plus Git LFS CVE-2026-105803.
- 2.56.0(4) (2026-10-26): "another urgent security bug fix release", brotli → 1.2.1 for CVE-2026-111497.

The bot's `git fetch`/`git pull` and the owners' pushes go over HTTPS with Git's bundled curl
(which advertises brotli) and CA bundle. Repo advisories GHSA-v3h4/5j7x (wincred) end at 2.54.0 and
don't apply.
**Fix (owner):** `winget upgrade Git.Git` → 2.56.0.windows.4 (9 days old; security exception). Note the
2.56 MINGW64→UCRT64 path change (`/ucrt64/bin/git.exe`); the project calls `git` from PATH, so no
script change expected — verify `bun tests/guard-test.ts` and `git --version` after.

## F-7 · LOW · CONFIRMED — plugin dependency tree and its own install step

**Where:** `~/.claude/plugins/cache/claude-plugins-official/discord/0.0.4/{bun.lock,package.json,.mcp.json}`.

- The plugin is the genuine official copy (see "Checked and fine"). Its lock resolves 115 packages;
  OSV batch query: **93 advisories in 14 packages**: hono 4.12.5 (33), undici 6.21.3 (19), fast-uri 3.1.0 (12),
  MCP SDK 1.27.1 (6), ip-address 10.1.0 (6), qs 6.15.0 (4), @hono/node-server 1.19.11 (3), body-parser 2.2.2,
  path-to-regexp 8.3.0, ws 8.19.0, lodash 4.17.23 (2 each), proxy-addr 2.0.7, zod 4.3.6 (1 each).
- Reachability: `server.ts` imports only `@modelcontextprotocol/sdk/server/stdio.js` + `discord.js` +
  `zod`; express/hono/@hono/node-server/qs/body-parser are MCP-HTTP-transport code that never loads.
  The MCP SDK advisories are all HTTP/OAuth/tasks (stdio unaffected). Reachable: undici (pinned
  exactly by `@discordjs/rest`, used for every REST call) and ws (gateway) — their advisories need a
  malicious `discord.com`/`gateway.discord.gg` or a TLS MITM (TLS validated by Bun 1.4.4, which already
  dropped the compromised eMudhra roots). zod 4.3.6's memory-exhaustion advisory needs oversized input
  from Claude Code (trusted side).
- The plugin's `start` script is `bun install --no-summary && bun server.ts`, run on every bot start.
  That install is **not** Claude Code's constrained one (frozen, `--ignore-scripts`, separate folder):
  it reads the plugin's `.npmrc`, isn't `--frozen-lockfile`, and package.json uses `^` ranges. While
  `node_modules` matches the lock it is a no-op; if `node_modules` is lost and the lock no longer
  satisfies package.json, Bun re-resolves to newer versions at start.

**Fix:** nothing to change locally (rule: don't fork the plugin). Record the advisory count per plugin
version in VERSIONS.md, re-run the OSV batch when the plugin updates (F-4), and optionally report the
undici/ws pins upstream (anthropics/claude-plugins-official).

## F-8 · LOW · CONFIRMED — suites can't gate anything

- `staging-test.ps1`, `oauth-test.ps1`, `funnel-test.ps1`, `local-api-test.ps1`, `public-test.ps1` (and
  `http-test.ps1` in 1403354) print `pass: x / y` and **exit 0 even when cases fail**; only
  `guard-test.ts` exits 1. A CI step or a wrapper can't detect failure.
- `local-api-test.ps1` on staging reports the cases that need a real bot token as **FAIL** (6/51 at
  `fba9d88`, 1/51 at `1403354`, "= ปกติ"), which trains everyone to read red as normal. They should be
  `SKIP` when `$Safe`/no token, and excluded from the denominator.
- `adopt-test.ps1` and `restart-check.ps1` print a `Format-List` of booleans with no pass count or exit
  code; `adopt-test` isn't in HANDOFF §7 at all.
- Doc mismatch: HANDOFF §7 says `public-test.ps1` sends a real DM; the code only uses
  `no-such-owner-test`, and `/auth/dm` matches owners by exact id/username/name, so it never DMs. (It
  does spend 2 of the 5 `dm-ip` tokens of the tester's IP for 10 minutes.)

**Fix:** end every suite with `if ($fails) { exit 1 }`; add a `SKIP` result; give adopt/restart a count.

## F-9 · LOW · CONFIRMED — guard-test reads live, mutable rules

`tests/guard-test.ts` runs the real guard, which reads `bot/.claude/settings.json` permissions — the file
the settings app rewrites when an owner changes permissions. If an owner removes `Bash(git log:*)` the
"allow" cases fail; if an owner adds e.g. `Bash(curl:*)`, "not in rules" starts failing. Results depend
on the owner's current settings, not only on the code. **Fix:** copy `guard.ts` into a temp tree with a
fixture `bot/.claude/settings.json` and `bot.config.json` (exactly how F-5 was verified; `CODE_ROOT` is
derived from the guard's own path, so the guard needs no test hook), plus one smoke case against the
live file.

## F-10 · LOW · PLAUSIBLE — staging stop can hit production on PID reuse

`tests/staging.ps1:9-17` kills the `bun.exe` whose command line matches `*settings-app*server.ts*` and
whose PID equals `tests/staging/.local/settings.pid`. Production runs the same command line, and the
pid file is never deleted after `Stop-Process`. After the staging bun exits (crash, reboot, `stop`), a
later production app that receives the same PID is killed by the next `staging.ps1 setup|start|stop`
(no DM, but the Funnel/tunnel door and the hooks' `/internal/notify` go down). Windows reuses PIDs
readily. **Fix:** start staging with a marker argument (e.g. `server.ts --instance=staging`, ignored by
the app) and match on it, or compare the process `CreationDate` with the pid file's write time; delete
the pid file after stopping.

## F-11 · LOW · CONFIRMED — `-Production` mode has no cleanup guarantee

`local-api-test.ps1 -Production` creates and restores the real Startup shortcut, opens a real closed
channel to a fake user, adds/deletes a fake user, and rewrites `bot/.claude/settings.json` with the same
hooks. Any exception between "autostart on" and "back to original" leaves the shortcut → the bot
autostarts at the next Windows login and DMs the owners. No `try/finally`. **Fix:** wrap each
create/restore pair in `try/finally`; drop the autostart round-trip from Production mode (staging
already proves the 409 refusal; the shortcut code can be tested against a temp folder).

## F-12 · LOW · CONFIRMED — toolchain drift is invisible

| tool | installed | latest (2026-11-04) | advisories affecting installed | auto-update |
|---|---|---|---|---|
| Claude Code | 2.1.302 (2026-10-16, WinGet) | stable 2.1.311 · latest 2.1.318 | none (newest repo advisory GHSA-5xjx-9qx6-jcrv, fixed 2.1.251) | **WinGet never auto-updates** (docs: setup) |
| Bun | 1.4.4 | 1.4.4 | none — 1.4.4 *is* the fix for GHSA-663w (brotli), GHSA-26q8 (eMudhra roots), GHSA-cf8x (HTTP/3) | WinGet, manual |
| cloudflared | 2026.10.7 | 2026.10.7 | none (repo advisories are 2020/2023 installer LPEs) | started with `--no-autoupdate` ✔ |
| Tailscale | 1.104.5 | 1.104.5 (2026-11-03) | none (TS-2026-010…017 fixed ≤1.104.4) | Windows client setting, not checked (no admin read) |
| Git for Windows | 2.55.0.windows.5 | 2.56.0.windows.4 | see F-6 | opt-in, off |
| Windows PowerShell | 5.1.26100.9711 | serviced by Windows Update (Win 11 25H2 26200.9711) | — | Windows Update |
| Python (Graphify venv base) | 3.12.10 | 3.12.16 | see F-13 | manual |
| Node (not used by the app) | 26.13.0 | 26.13.0 LTS | — | manual |

Only Tailscale's version is written down (HANDOFF §4). Nothing alerts the owners when a fix ships for a
manually-updated tool. **Fix:** add a "Toolchain" table to `docs/VERSIONS.md` (version, date checked,
advisory sources) and refresh it at each release step; monthly `winget upgrade Anthropic.ClaudeCode
Oven-sh.Bun Git.Git` by the owner, or `CLAUDE_CODE_PACKAGE_MANAGER_AUTO_UPDATE=1` with
`"autoUpdatesChannel": "stable"` for Claude Code.

## F-13 · LOW · CONFIRMED — Graphify lock integrity

`docs/graphify-requirements.lock.txt`: 56 exact pins, equal to `pip freeze` of the venv (plus `pip==26.2`,
which the lock omits). **OSV batch: 0 advisories in all 57.** But: no `--hash=sha256:` lines (can't
`pip install --require-hashes`; reinstall trusts PyPI at that moment), and the file starts with a UTF-8
BOM (`\uFEFFboolean.py==5.0`) — pip tolerates it, other scanners may skip line 1. Base interpreter
CPython 3.12.10 is behind 3.12.11-3.12.16 security releases (3.12 is security-only). Risk is low: Graphify
runs offline with `--code-only`/`GRAPHIFY_BACKEND=none` on this repo's own code.
**Fix:** regenerate with hashes (`pip-compile --generate-hashes` or `uv pip compile --generate-hashes`
inside the venv), save without BOM, pin `pip==26.2` (latest 26.3, OSV clean either way); upgrade
Python to 3.12.16 or 3.13.18 at the next venv rebuild. graphifyy 0.9.93 is 9 releases behind 0.9.102;
its only advisory (GHSA-pcc4-rvhr-2pr8, Fortran `#include` file read) is fixed in 0.9.70.

## F-14 · LOW · CONFIRMED — no CI; a free safe subset exists

No `.github/` in the repo (GAPS การทดสอบ #1). Plan that stays free and never touches production:

**Cost (docs.github.com, GitHub Free, private repo):** $12/month included compute; Windows 2-core
$0.010/min (≈1,200 min), Linux 2-core $0.006/min (≈2,000 min). Without a payment method usage is
**blocked** when the allowance is used up — keep it that way, or set an Actions budget of $0 with
"stop usage". Artifacts 500 MB (don't upload any). Self-hosted runners are free but would run workflow
code on the owner's production PC — don't.

**Job 1 — `windows-latest`, `shell: powershell` (5.1), est. 2-4 min:**
1. `actions/checkout` and `oven-sh/setup-bun` pinned by commit SHA, `bun-version: 1.4.4`.
2. `cd settings-app; bun install --frozen-lockfile` (verifies the lock's sha512).
3. `bun tests/guard-test.ts` (exits 1 on failure; works from any checkout path; falls back to the
   committed `bot/.claude/settings.json`; better after F-9).
4. `bun build settings-app/server.ts --target bun --outdir $env:RUNNER_TEMP` and the same for `public/app.js`.
5. Parse every `*.ps1`: `[void][scriptblock]::Create((Get-Content $f -Raw))`.

**Job 2 — `ubuntu-latest`, est. 1 min:** `osv-scanner` on `settings-app/bun.lock` (bun.lock is a listed
format) and the Graphify lock (BOM stripped); plus `gh api repos/{honojs/hono,colinhacks/zod,panva/oauth4webapi}/security-advisories`
with the job's `GITHUB_TOKEN`, failing if an advisory's range covers the pinned version (catches F-2-type
lag; Dependabot alerts are also free for private repos but read the same lagging global DB).

**Later (needs F-8 exit codes + path parametrisation):** staging suites against fixture data built from
`*.example.json` (`staging.ps1` hard-codes `C:\Discord Project\…` and copies production files today).
On a runner there is no `.env`, no tailscale, no cloudflared, and `SETTINGS_SAFE=1`.

**Never in CI:** `restart-check.ps1`, `public-test.ps1`, `dm-peek.ts`, `adopt-test.ps1`,
`local-api-test.ps1 -Production`.
**Workflow hygiene:** `permissions: contents: read`, triggers `push` to `main` + `workflow_dispatch`
only (no `pull_request_target`), no secrets. Estimate ≈3 Windows + 1 Linux minute per push → 60
pushes/month ≈ $2.2 of the $12 (estimate, not measured).

---

## Coverage matrix

Snapshot `fba9d88`; "1403354" marks coverage added by that commit (`tests/http-test.ps1`).

| Behaviour | Test file | Covered |
|---|---|---|
| File read/write confinement (bot/, inbox, config files, 8.3, trailing dot, UNC, `../` globs) | guard-test.ts | yes |
| Same, other spellings: ADS, trailing space, `\\?\`, drive-relative `C:x`, junction/symlink inside bot/, NotebookRead/LS/MultiEdit/NotebookEdit | — (probed: ADS/MultiEdit/NotebookEdit block) | no |
| Shell: one plain command, no operators/quotes/`$`/subexpressions | guard-test.ts | yes |
| git dangerous flags | guard-test.ts | **partial** — exact spellings only (F-1) |
| gh repo scoping | guard-test.ts | partial (tests `--repo`, `--web`; the code also blocks `-R`, `-w`, positional OWNER/REPO but no test does) |
| WebFetch private hosts | guard-test.ts | partial (127.0.0.1, file:; not localhost names, 100.64/10, DNS→loopback — B-2) |
| Secret text in reply/edit | guard-test.ts | partial (link + 48-hex key; no Discord-token shape, no split/encoded forms — B-1) |
| Reply attachments | guard-test.ts | yes (array form only; non-array is B-3) |
| Unknown tools | guard-test.ts | partial (one `command` case; `files`/`url` args not — B-4) |
| Guard fails closed (bad JSON input, crash, invalid workspace) | — | no |
| Workspace rule identical in store/guard/ps1 | — ("20 cases" not committed) | no (F-5) |
| Funnel door: Host pinning, no DM/key login, local session refused, Secure tx cookie | funnel-test.ps1 | yes (staging, fake Host) |
| Funnel door: client IP = last `X-Forwarded-For`, `cf-*` ignored on 7879, per-IP limits | — | no (real Funnel XFF still unverified, HANDOFF §10 Q2) |
| Funnel door black-box through Tailscale | — (`public-test` assumes the Cloudflare door's answers) | no |
| OAuth start: PKCE S256, state, `identify`, redirect_uri, tx cookie flags, 127.0.0.1→localhost | oauth-test.ps1, funnel-test.ps1 | yes |
| OAuth negative: wrong state, replay, no tx, wrong iss | oauth-test.ps1 | **partial** — can't detect a missing check (F-3) |
| OAuth negative: missing iss, `error=access_denied`, expired tx, MAX_PENDING, rate limit | — | no |
| OAuth success, non-owner denied, token revoked | — (manual, admin log 03:11Z/03:18Z) | no |
| Local key login, cookie flags, logout, forged cookie, tunneled-looking local request | local-api-test.ps1, public-test.ps1 | yes |
| Session idle 3 days | staging-test.ps1 | yes |
| Session absolute 7 days, revoke all | — | no |
| CSRF (`X-Requested-With` + Origin allowlist) | local-api-test, public-test, http-test (1403354) | partial (no "Origin absent", `null`, stale tunnel origin) |
| Host allowlist / DNS rebinding | local-api-test, funnel-test, http-test (1403354) | partial (only `evil.example`; no `localhost.`/port/case variants, no `%0A` path — F-2) |
| Security headers on every response type | public-test (tunnel), http-test (1403354) | yes |
| Body limit with length and chunked | http-test (1403354) | yes |
| Safe mode isolation (no tunnel/bot/autostart, DMs logged, real cloudflared untouched) | staging-test.ps1 | yes |
| Notify on/off switches | staging-test.ps1 | yes |
| Notify rate limits (6/h online/offline/url) | — | no |
| Login rate limits | local-api-test (`dm-ip` 5/10 min) | partial (`key-ip`, `link-ip`, `oauth-ip`, `dm-user` not) |
| Link-preview bots, forged link token | public-test.ps1 | yes |
| API validation (model, `bypassPermissions`, sessionName, dmPolicy, snowflake) | local-api-test.ps1 | partial |
| ps1 start-arg validation of a hand-edited config | — (only reachable through `start`, which DMs) | no — extract a `check-config` command |
| ps1 parse check | manual one-liner (HANDOFF §7) | partial (not scripted) |
| Concurrent writes (writeJson temp+rename, app vs plugin on access.json, two owners) | — | no |
| Migrations (`migrateChannelModes`, example→config) | — | no |
| Prototype-key lookups (`__proto__` pairing codes) | http-test (1403354) | yes |
| UI XSS (`html` escaping, attribute contexts, Discord names) | — (CSP header asserted only) | partial |
| Tunnel adoption after app restart, no DM | adopt-test.ps1 (no pass/fail), restart-check.ps1 | partial |
| Deploy without DM | restart-check.ps1 (production) | partial (Cloudflare only; never checks the 7879 Funnel listener came back; breaks once Cloudflare is off) |
| `/active` listen windows, reconcile, poller | — | no |
| Pairing approve/deny happy path | — | no |
| Dependency integrity / advisories | — | no (F-2, F-14) |

**Unsafe or production-touching tests** (by design, but never automate): `restart-check.ps1` (restarts
production, reads `.local/settings.key` and tunnel records, uses `dm-peek.ts` which reads the bot token
and calls Discord REST — opens DM channels, sends nothing); `dm-peek.ts` (prints owners' DM text,
redacting only `#k=` and `?t=` shapes); `public-test.ps1` (production through the tunnel); `adopt-test.ps1`
(copies production tunnel records, staging adopts the production cloudflared — SAFE stops it from
killing it); `local-api-test.ps1 -Production` (F-11). Flaky: F-9, F-10, and `local-api-test`'s file
snapshot, which fails if the plugin legitimately rewrites `access.json` (other than `pending`) mid-run.

---

## Checked and fine

- **oauth4webapi 3.8.8** — official (github.com/panva/oauth4webapi, npm `panva`), exact pin, `bun.lock`
  sha512 = registry, npm provenance (published by GitHub Actions, attestations), no dependencies, no
  install scripts, published 2026-09-05 (60 days), still latest; OSV and repo advisories: none.
- **`lib/oauth.ts` API use is correct for v3** (checked against the installed `build/index.d.ts`/`index.js`):
  `validateAuthResponse(as, client, URL, expectedState)` throws on error/state/iss problems;
  `authorization_response_iss_parameter_supported: true` + the pinned static `issuer:'https://discord.com'`
  makes a missing or different `iss` fail before any request (RFC 9207 mix-up defence);
  `authorizationCodeGrantRequest(as, client, ClientSecretBasic(secret), params, redirectUri, verifier, {signal})`
  argument order matches; `ClientSecretBasic` form-urlencodes id/secret (RFC 6749 §2.3.1);
  `processAuthorizationCodeResponse` enforces `token_type` bearer/dpop; PKCE S256 via
  `calculatePKCECodeChallenge`; random state; tx single-use with TTL and cap; best-effort revocation;
  15 s timeouts. A missing secret makes `ClientSecretBasic` throw → caught → `login=failed`.
- **zod 4.6.7** — official (colinhacks), exact pin, integrity = registry, provenance, 23 days old, latest;
  OSV clean (already includes the 4.6.6 fix for GHSA-mrhx-c7xc-m3w5). Not imported anywhere yet at
  `1403354` (pinned for the schema work) — no runtime surface.
- **hono 4.13.13** — official (honojs, npm `yusukebe`), exact pin, integrity = registry, provenance, no
  dependencies/scripts, 31 days old. Only problem is F-2.
- **Install path** (`discord-bot.ps1` @1403354): `bun install --frozen-lockfile` whenever the bun.lock
  SHA-256 changes; Bun verifies tarball integrity; none of the three packages has lifecycle scripts.
- **Bun 1.4.4** is the patched release for all three Bun advisories (brotli RCE, eMudhra roots, HTTP/3
  DoS); the app does not enable `http3`.
- **Plugin is the official copy:** `known_marketplaces.json` source `github: anthropics/claude-plugins-official`;
  `installed_plugins.json` records `gitCommitSha a7ba5b93db0c7c8d17f3f1d25853adca79598a1a`; SHA-256 of
  `server.ts`, `package.json`, `bun.lock`, `.mcp.json`, `.npmrc`, `.claude-plugin/plugin.json` are equal in
  the cache, the marketplace copy and raw.githubusercontent at that commit; `server.ts` equals `main`
  (0.0.4 is current). `.npmrc` = `registry=https://registry.npmjs.org/`. Plugin code: `assertSendable`
  refuses files under the state dir except `inbox/`; downloaded attachment extensions are reduced to
  `[A-Za-z0-9]`; `chmodSync(.env)` is a no-op on Windows (the ps1 ACL covers it). These and the
  catalogue's A1-A4 facts match the code (small correction: the catalogue's A1 "inbox is the only place
  `reply` may attach from" is the guard's rule — the plugin itself allows any path outside its state dir).
- **Graphify venv** equals the lock; 57/57 packages OSV-clean; `graphifyy` is the official package
  (repo Graphify-Labs/graphify); certifi 2026.10.23 was under 14 days old at install — likely the
  CA-bundle update for the eMudhra compromise (not verified), which would make it a valid security exception.
- **cloudflared 2026.10.7**: launched with `--no-autoupdate`; 2026.10.4-10.6 contain VULN fixes (go-jose,
  chi, metrics debug endpoints), so taking a <14-day release was justified.
- **Tailscale 1.104.5**, **Claude Code 2.1.302**, **Claude desktop 4.4212.0**: no open advisory.
- **Staging isolation** holds in code: the bot token is read from `STATE_DIR/.env` and the staging state
  dir has none; SAFE refuses non-GET Discord calls and logs DMs/posts; `runScript` allows only
  `state`/`tunnel-status`/`funnel-status`; staging-test checks the production cloudflared PIDs are unchanged.
- **guard-test 50/50** today.
