# D-ops: delta review of the ops layer since the v0.5 audit (fba9d88 -> 9cf59f3)

Scope: `discord-bot.ps1` (except `Test-WorkspaceDir`), `settings-app/lib/child-env.json`,
`settings-app/lib/script.ts`, the seven `*.cmd` launchers, `tests/*.ps1` (staging, restart-check,
local-api, settings-api, shutdown, http, funnel), `scripts/ci/*`, `scripts/check-toolchain.ps1`,
`toolchain.json`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.githooks/pre-push`.
Commits that touched this scope: f92a7bf (DevOps), df91f2d + 5daba5d (R-2, R-5, R-21 ps1 part),
e0fce5e (R-21 .cmd), d00946a (Funnel pre-checks), 28f3de5/bf4a968 (tests follow the 428 gate).

Method: `git diff fba9d88 HEAD`, ranged reads, and read-only probes in the scratchpad (a copy of
`Start-Clean`/`Get-CleanEnv` lifted out of `discord-bot.ps1` that only starts `cmd /c set` or a
hidden `ping`; nothing touched the bot, the settings app, Discord, `.local/`, `logs/` or the
plugin `.env`). No file in the repo was changed except this report.

Measured:

| Run | Result |
|---|---|
| `scripts\ci\checks.ps1` on this PC | 6/6 (guard 126/126, settings unit 263/263, 5 entry points built) |
| `checks.ps1` in a fresh `git clone` (CRLF checkout, empty `USERPROFILE`, none of the git-ignored files) | 6/6 |
| `bun install --frozen-lockfile` in that clone, empty bun cache | exit 0: hono 4.13.16, oauth4webapi 3.8.8, zod 4.6.7 |
| Names a `Start-Clean` child receives | 37: the allowlist minus 3 absent names, plus `PSExecutionPolicyPreference`, `PSMODULEPATH` (and `PROMPT`, which cmd adds itself) |
| Names a `New-CleanStartInfo` child receives (foreground `run`) | 35: allowlist + `PROMPT` only |
| `Start-Clean` with a long-lived child | returns in 0.43 s (no inherited pipe) |

Not run: `bun scripts/ci/scan.ts` (not on this task's allowed list; it downloads and runs the
scanners). A real bot start through `Start-Clean` (it DMs the owners).

---

## OPS-1 MEDIUM: the clean launcher passes PowerShell's own variables to the bot and the app (R-2 invariant broken, verification passed for the wrong reason)

- **Where:** `discord-bot.ps1:122-139` (`Start-Clean`, inner PowerShell started at line 128 with
  `-ExecutionPolicy Bypass`), used for the bot (line 372) and the settings app (line 473);
  `settings-app/lib/child-env.json` `about`; `docs/VERSIONS.md:86`; `docs/HANDOFF.md:422`.
- **Problem:** `Start-Clean` clears the environment of an intermediate `powershell.exe`, which then
  runs `Start-Process`. That PowerShell adds variables of its own before it launches the child:
  `PSExecutionPolicyPreference=Bypass` (set by the `-ExecutionPolicy Bypass` switch) and
  `PSModulePath` (Windows PowerShell 5.1's module folders). Both reach `claude.exe` (and so every
  tool, hook and MCP server under it) and the settings app. `child-env.json` says nothing outside
  the allowlist "ever reaches the bot", and VERSIONS.md records "ไม่มีตัวไหนหลุด (ส่งแค่ 37 ชื่อ)":
  the 37 measured names include these two.
- **Scenario:** any PowerShell the bot's session starts (Claude Code's own Windows helpers, a
  `powershell -File` that the guard would let through in the future, a hook) runs with execution
  policy Bypass regardless of the machine policy, and a `pwsh` 7 child inherits 5.1's module path.
  Neither is secret, and the guard limits who can start PowerShell today, so the practical impact
  is small. The real damage is that the check that is supposed to prove R-2 cannot see it:
  `env-check` lists names and the acceptance rule in HANDOFF is "no `CLAUDE*`, `ANTHROPIC_*`,
  `GUARD_*`" (a family denylist), so every new leak of another family passes.
- **Root-cause fix:**
  1. Drop `-ExecutionPolicy Bypass` from the inner command: `-EncodedCommand` is not a script file,
     so no execution policy applies to it and the variable is never created.
  2. In the inner command, `Remove-Item Env:PSModulePath, Env:PSExecutionPolicyPreference
     -ErrorAction SilentlyContinue` before `Start-Process`, so nothing PowerShell adds survives.
  3. Make `env-check` an allowlist assertion, not a listing: fail (exit 1) when any name outside
     `windows + tools + {Path, CLAUDE_CODE_USE_POWERSHELL_TOOL, NoDefaultCurrentDirectoryInExePath}`
     appears (ignoring `PROMPT`, which the cmd probe adds itself). Then HANDOFF's rule becomes
     "env-check exits 0".
- **Evidence:** scratchpad probe `probe-env.ps1` (copy of lines 76-141): `count: 37`,
  `not in allowlist: PROMPT, PSExecutionPolicyPreference, PSMODULEPATH`; the foreground path
  (`New-CleanStartInfo` without the intermediate) gives only `PROMPT`.

## OPS-2 LOW: two processes the script starts still get the caller's whole environment

- **Where:** `discord-bot.ps1:409` (offline notice: `Start-Process ... bun notify.ts offline`),
  `discord-bot.ps1:565` (`cloudflared` in `Start-Tunnel`).
- **Problem:** R-2 moved the bot, the app and `claude auth status` onto the allowlist, but these
  two launches still use plain `Start-Process`, which inherits everything. `notify.ts` imports
  `lib/store`, which honours `SETTINGS_ROOT`, `SETTINGS_SAFE` and `DISCORD_STATE_DIR` without the
  ps1's "only together with SETTINGS_SAFE" rule. cloudflared reads `TUNNEL_*` and proxy variables.
- **Scenario:** `stop-bot.cmd` from a shell where a staging run left `SETTINGS_ROOT`
  (staging.ps1 sets it only around its launch, but a crash between the two lines leaves it): the
  offline notice reads the staging copy's key, the production app answers 403, notify treats
  "answered" as done and exits, so the owners get no offline DM and nothing logs it. Through the
  app (the normal caller) the env is already filtered, so the exposure is manual runs only.
- **Root-cause fix:** start both through the same launcher:
  `$null = Start-Clean $bun @('"' + $NotifyHook + '"', 'offline') $Root 'Hidden'`. For cloudflared,
  `Start-Clean` needs output redirection, so add an optional `-StdOut/-StdErr` file pair to the
  launch spec (the inner `Start-Process` takes `-RedirectStandardOutput/-Error`) and use it in
  `Start-Tunnel`. Then "every process this script starts" is true by construction.
- **Evidence:** the two `Start-Process` calls above are the only launches left outside
  `Start-Clean`/`New-CleanStartInfo` (`Grep Start-Process|Process]::Start`).

## OPS-3 LOW: the script still assigns `$env:` in the caller's session; docs and comment say it does not

- **Where:** `discord-bot.ps1:70-73` (`Update-SessionPath`, called at 329, 408, 453, 546),
  `discord-bot.ps1:680` (`boot` sets `DISCORD_BOT_NONINTERACTIVE`); comment at line 80;
  `docs/VERSIONS.md:86` ("เลิก assign `$env:`", "Path ของ parent ไม่เปลี่ยน").
- **Problem:** the audit plan for R-2 was to stop assigning `$env:` because `& .\discord-bot.ps1`
  runs in the caller's session. Four paths still replace the caller's `Path`, and `boot` leaves
  `DISCORD_BOT_NONINTERACTIVE=1` behind. The "parent Path unchanged" result was measured with
  `env-check`, which calls neither.
- **Scenario:** an owner runs `& .\discord-bot.ps1 boot` in a console, then
  `& .\discord-bot.ps1 start` in the same console after a Claude logout: the start refuses the
  interactive login ("not logged in. Run start-bot.cmd once") although it is interactive. Tests
  that call the script with `&` (restart-check) get their `Path` rewritten.
- **Root-cause fix:** make the lookup pure: `function Get-SessionPath` returns the registry Path
  and `Find-Tool $name` resolves with `Get-Command` inside a scope that restores `$env:Path`
  (`try { $old = $env:Path; $env:Path = ...; (Get-Command ...).Source } finally { $env:Path = $old }`).
  For `boot`, pass non-interactive as a parameter (`Start-Bot -NonInteractive`) instead of an
  environment variable. Then the line-80 comment and the VERSIONS row become true.

## OPS-4 LOW: an unattended boot now refuses to start the app when the lockfile changed and the network is not up

- **Where:** `discord-bot.ps1:456-470` (`Start-SettingsApp` install stamp), reached from `boot`
  (`discord-bot.ps1:678-681`, run hidden by the Startup shortcut).
- **Problem:** the new stamp runs `bun install --frozen-lockfile` whenever `bun.lock` differs from
  the last install and throws if it fails. At Windows sign-in the network is often not ready. Before,
  an existing `node_modules` simply started; now a pulled version bump (Dependabot hono/zod PR)
  means the app and, with `autoStartBot`, the bot stay down until someone starts them by hand, and
  `boot` has no log (R-68), so nobody sees why. Two starts at once (boot + a click on
  `settings.cmd`) also run two installs into the same `node_modules`.
- **Root-cause fix:** fail closed only when the install is missing or unusable: if the install fails
  and `node_modules` exists, start on it and record the pending install (a line in
  `.local/boot.log` or a flag the app shows as a banner); retry the install at the next start.
  Serialise the install with a named mutex like `Enter-BotLock`.
- **Evidence:** lines 459-469; the `throw` at 468 precedes the launch at 473.

## OPS-5 LOW (cross-area, listen.ts): the shutdown request can leave a channel listening

- **Where:** `settings-app/server.ts:708-713`, `settings-app/lib/listen.ts:57-61` and `136-176`;
  caller `discord-bot.ps1:490-503` (`Stop-SettingsApp`).
- **Problem:** `/internal/shutdown` puts every window back to "mention first" and exits 200 ms
  later, but the listen loop keeps running in that gap. A `reconcile()` (every 10th tick) or a
  `/active` that `pollChannel` is processing writes `requireMention:false` again from the still
  recorded windows, and then the process exits: the R-5 state the endpoint was built to prevent.
- **Scenario:** a restart through `restart-check.ps1` lands on a tick where `ticks % 10 === 0`, or
  an owner types `/active` in a channel while `settings-stop` runs. Rare, but silent.
- **Root-cause fix:** a module-level `stopping` flag in `listen.ts`: `suspendWindows()` sets it,
  and `tick`, `reconcile` and `startWindow` return early when it is set (the loop also stops
  rescheduling). The windows stay saved, so the next start still re-opens them.

## OPS-6 LOW: the new script timeout can be shorter than the script's own waits

- **Where:** `settings-app/lib/script.ts:35` (`system.scriptTimeoutSec`, 30-300 s,
  `schema/system.ts:17`); `discord-bot.ps1:387` (`Stop-Bot` waits up to 45 s for the lock),
  `:670` (`restart` = stop + 2 s + start), `:476-479` (up to 30 s for the app).
- **Problem:** the fixed 60 s became a setting with a 30 s floor, below the 45 s a stop may wait for
  a running start. The kill is `proc.kill()` on `powershell.exe` only, so whatever it had started
  (the `Start-Clean` intermediate, `bun install`, `claude auth status`) keeps running.
- **Scenario:** with the setting at 30, an owner presses Stop while a start is in its 30 s app
  wait: the app reports 504 at 30 s, the stop never ran, and the bot comes up afterwards, which is
  the "late start" the comment in script.ts wants to rule out.
- **Root-cause fix:** derive the floor from the script (min = 60, and document that it must stay
  above `Stop-Bot`'s 45 s lock wait plus the app wait), or have the script take the deadline as a
  parameter (`-DeadlineSec`) and stop waiting itself; kill the process tree (`taskkill /T /F /PID`)
  instead of the single process on timeout.

## OPS-7 LOW: the subscription check runs in the wrong folder

- **Where:** `discord-bot.ps1:335` (`Invoke-Clean $claude 'auth status'` with no working directory),
  comment at 334 ("so the answer is the bot's").
- **Problem:** `New-CleanStartInfo` with `$Dir = $null` keeps the caller's current directory (the
  repo root from a `.cmd`, `settings-app` from the app), while the bot runs in `$BotDir`. Project
  settings of the bot workspace (`bot/.claude/settings*.json`: `env`, `apiKeyHelper`) are not seen
  by this check if Claude Code applies them to `auth status` (plausible, not verified).
- **Root-cause fix:** run the check where the bot will run: `New-CleanStartInfo $claude 'auth status' $BotDir`
  (give `Invoke-Clean` a `$Dir` parameter). One line, and the comment becomes true by construction.

## OPS-8 LOW: the CI launcher check only catches a bare `powershell` at the start of a line

- **Where:** `scripts/ci/checks.ps1:60-63`.
- **Problem:** the pattern `^\s*@?(powershell|pwsh)(\.exe)?\s` misses `call powershell ...`,
  `start "" powershell ...`, `if errorlevel 1 powershell ...`, `... && powershell ...`,
  `cmd /c pwsh ...` and a bare name at the end of a line. A launcher regressing R-21 in any of
  these forms passes CI.
- **Root-cause fix:** check every occurrence, not the line start: for each line of each tracked
  `.cmd`, every match of `(?i)\b(powershell|pwsh)(\.exe)?\b` must be the tail of
  `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` (a negative look-behind for
  `\\WindowsPowerShell\\v1\.0\\`), and `pwsh` is refused outright.

## OPS-9 LOW: the security floors in toolchain.json are not enforced where they matter

- **Where:** `toolchain.json:36-43` (`local`), `discord-bot.ps1:331-372` (bot start),
  `discord-bot.ps1:562` (cloudflared floor as a literal `'2026.9.3'`).
- **Problem:** `local.claude.min` (2.1.295) exists because the guard is fail-closed only from that
  version (`onFailure: block`), but only the manual `check-toolchain.ps1` reads it; `Start-Bot`
  starts any `claude` found first on PATH. The cloudflared floor is written twice (toolchain.json
  and the script), against DEVOPS.md rule 1 "one place".
- **Scenario:** a second, older `claude.exe` earlier on PATH (an npm global next to the WinGet one)
  starts the bot with a guard that fails open on a hook error. Today 2.1.302 is installed, so this
  is latent.
- **Root-cause fix:** `Start-BotLocked` reads `toolchain.json` `local.claude.min`, runs
  `claude --version` (through `Invoke-Clean`) and refuses below it; `Start-Tunnel` reads
  `local.cloudflared.min` instead of the literal.

## OPS-10 LOW: the new staging suites repeat R-58 (always exit 0)

- **Where:** `tests/http-test.ps1:160-161`, `tests/settings-api-test.ps1:91-92`,
  `tests/shutdown-test.ps1:41-42`; `tests/restart-check.ps1` prints booleans only.
- **Problem:** the three suites added after the audit end with a table and `pass: x / y`, never an
  exit code, so they cannot join `checks.ps1` (DEVOPS.md "ข้อจำกัด" already names R-58) and a
  caller script cannot tell a failure from a pass.
- **Root-cause fix:** one shared `tests/lib/check.ps1` (`Check`, `Send`, summary) whose summary
  ends with `exit [int](@($results | ? Result -eq 'FAIL').Count -gt 0)`; the suites dot-source it.
  That also removes three copies of `Send`/`Check`.

## OPS-11 LOW: the git hardening planned for the bot's environment was dropped without a record

- **Where:** `discord-bot.ps1:81-95` (`Get-CleanEnv`); audit `REPORT.md:139`, `F-supply-tests.md:79-81`.
- **Problem:** the R-3 plan puts `GIT_CONFIG_COUNT=2`, `protocol.file.allow=never`,
  `protocol.ext.allow=never` into the bot's environment (the "item 1" env, i.e. R-2) as a git-level
  backstop behind the guard. `Get-CleanEnv` sets only the PowerShell-tool and current-directory
  variables, and neither VERSIONS.md nor GAPS.md says it was left out or why.
- **Root-cause fix:** add the three-pair `GIT_CONFIG_*` block in `Get-CleanEnv` (names are not in
  `child-env.json`, they are fixed values like `CLAUDE_CODE_USE_POWERSHELL_TOOL`), or record in
  GAPS.md that the guard's per-subcommand allowlist (e0fce5e) replaces it.

## OPS-12 INFO: a failed clean launch reports CLIXML instead of the error

- **Where:** `discord-bot.ps1:128`, `:137`.
- **Problem:** with stderr redirected, the inner `powershell -EncodedCommand` writes errors as
  `#< CLIXML <Objs ...>`; that string goes into the `throw`, and from there into the app's 500
  message (first 500 characters).
- **Fix:** add `-OutputFormat Text` to the inner command line, or wrap the inner script in
  `try { ... } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }`.
- **Evidence:** probe with a null working directory: `Could not start ...PING.EXE (exit code 1): #< CLIXML <Objs Version="1.1.0.1" ...`.

## OPS-13 INFO: the CI parse step reads .ps1 as UTF-8, PowerShell 5.1 runs them as ANSI

- **Where:** `scripts/ci/checks.ps1:50-56`.
- **Problem:** the project's own trap ("`.ps1` files are read as ANSI, so build Thai strings from
  char codes") is not checked: a BOM-less `.ps1` with a Thai literal parses in CI and is mangled at
  run time. On this PC the ANSI code page is 932.
- **Fix:** fail any tracked BOM-less `.ps1` that contains a byte >= 0x80 (that is the rule; today
  only `tests/public-test.ps1:31` has one, a `·` inside a string, plus a comment at line 46).
- **Evidence:** a 5-character Thai literal written UTF-8 without BOM: the UTF-8 parse succeeds, and
  `powershell -File` prints `len=10 first=29369` (expected `len=5 first=3648`).

## OPS-14 INFO: the pre-push hook tests whatever node_modules is there

- **Where:** `.githooks/pre-push:7` (no `-Install`), `scripts/ci/checks.ps1:31-33`.
- **Problem:** after a pull that changes `bun.lock`, the local suite runs against the previous
  packages until something calls `Start-SettingsApp`; it can pass or fail for the wrong reason
  (CI is correct because it installs).
- **Fix:** move the stamp comparison from `Start-SettingsApp` into a small shared script
  (`scripts/install-locked.ps1`) and call it from both `checks.ps1` and `Start-SettingsApp`.

## OPS-15 INFO: scan.ts promises a gitleaks allowlist that does not exist, and cannot tell leaks from errors

- **Where:** `scripts/ci/scan.ts:72-77`.
- **Problem:** the comment says `.gitleaks.toml at the repo root holds the reviewed exceptions`;
  there is no such file (tracked or not). gitleaks exits 1 both on a leak and on a fatal error, and
  `--exit-code 1` makes those indistinguishable, so an error is reported as "possible secret in
  history".
- **Fix:** reword the comment (or add the file when the first exception is reviewed) and use a
  distinct leak code, e.g. `--exit-code 3`, mapping 3 to "secret" and anything else to "error".

## OPS-16 INFO: child-env.json lists a variable the script never reads, and omits one it does

- **Where:** `settings-app/lib/child-env.json:2,12`; `settings-app/lib/script.ts:30`.
- **Problem:** `SETTINGS_ROOT` is passed app -> script, but `discord-bot.ps1` always uses its own
  folder and the production `bot.config.json` (even for the staging app). `about` does not mention
  `DISCORD_BOT_NONINTERACTIVE`, which `script.ts` adds.
- **Fix:** remove `SETTINGS_ROOT` from `app` (or have the script honour it together with
  `SETTINGS_SAFE`, like `DISCORD_STATE_DIR`), and name `DISCORD_BOT_NONINTERACTIVE` in `about`.

## OPS-17 INFO: docs still say the guard group and the .cmd launchers wait for the owner

- **Where:** `docs/HANDOFF.md:228`, `docs/VERSIONS.md:92`.
- **Problem:** both say R-3/R-7/R-34 and `.cmd` R-21 are "รอ owner มอบหมาย"; e0fce5e did them
  and `checks.ps1` enforces the launcher part.
- **Fix:** update both lines (VERSIONS gets the e0fce5e row with its test numbers).

## OPS-18 INFO: `sessionName` is checked with `$`, the exact pitfall the workspace rule fixed

- **Where:** `discord-bot.ps1:358`.
- **Problem:** .NET `$` also matches before a final newline, so a hand-edited `"name\n"` passes and
  reaches the command line; the app's zod regex (JavaScript `$`) refuses it.
- **Fix:** `\z` instead of `$` (and for the same reason in any other `-cmatch` validator).

---

## Checked and fine

- **CI really passes from a clean checkout.** A fresh clone (CRLF working tree via `autocrlf=true`,
  empty home, no `bot.config.json`, `bot/roles.json`, `.local`, `bot/repos`) ran `checks.ps1` 6/6;
  `bun install --frozen-lockfile` with an empty cache installed exactly the locked versions. Tests
  import `hono`/`zod` from `settings-app/node_modules` (no root package.json needed).
- **Pins.** `actions/checkout@3d3c42e...` = tag v7.0.1 and `oven-sh/setup-bun@0c5077e...` = v2.2.0
  (`git ls-remote`). osv-scanner 2.7.0 and gitleaks 8.30.1 tags exist and all four SHA-256 pins in
  `toolchain.json` (linux-x64 and win32-x64) equal the releases' own checksum files, so the Linux
  scan job (never run locally) will not fail on a hash.
- **Workflow hygiene.** `permissions: contents: read`, `persist-credentials: false`, `pull_request`
  (not `_target`), timeouts, no secrets; Dependabot `bun` + `github-actions` with 14-day cooldown
  (security updates are exempt, as the comment says).
- **pre-push.** Mode 100755, `core.hooksPath=.githooks` is set, Git Bash exposes `SYSTEMROOT`
  (upper case) so the full path resolves, and Git's `sh` tolerates a CRLF copy of the hook (probe).
- **`.cmd` launchers.** All seven call `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`
  by full path; `Set-Autostart` uses `[Environment]::SystemDirectory`. (`setup-discord-login.cmd`
  is LF in this working tree only; `.gitattributes` gives CRLF on checkout.)
- **Clean launcher mechanics.** The launch spec travels as data in `CLEAN_LAUNCH` (removed before
  `Start-Process`) and the encoded inner command is constant, so no argument can inject code;
  `Start-Clean` does not block on a long-lived child; `.Environment` keeps name case; every caller
  passes a non-null working directory; bot arguments are checked against the same lists as
  `schema/bot.ts` (`MODELS`, `EFFORTS`, `PERMISSION_MODES`, `SESSION_NAME`) before joining.
- **`script.ts`.** The allowlist is complete for what the script reads (`SETTINGS_SAFE`,
  `DISCORD_STATE_DIR`, `SETTINGS_PUBLIC_PORT`, `DISCORD_BOT_NONINTERACTIVE`); no secret or provider
  variable passes. `Bun.spawn(['powershell.exe', ...])` resolves through PATH, not the current
  folder (probe with a planted `powershell.exe` in `cwd`: the real one ran).
- **Reset to default vs the script.** `applyChanges` writes the default value for `legacy` keys
  instead of deleting them (`service.ts:175`), so "no key -> no `--model`" in the script is not
  reachable from the app's reset button.
- **Funnel.** `CapMap` / `CertDomains` / `funnel-ports?ports=` are the fields tailscale 1.104 emits;
  `Stop-Funnel` now refuses to report "off" while 443 serves another target, and the app re-checks
  `public`/`ours` after every start/stop.
- **Shutdown contract.** Path, header (`x-settings-key`), `ctx.local` + key check and the JSON reply
  match between `Stop-SettingsApp` and `server.ts:708-713`; `tests/shutdown-test.ps1` covers the
  wrong-key 403 and the damaged `listen.json` start.
- **Tests following the 428 gate.** `staging-test.ps1` and `funnel-test.ps1` now send `confirm`
  for `remote.enabled` / `remote.oauthBaseUrl` and assert the 428 first; `local-api-test.ps1` reads
  the admin log after a write so a fresh staging copy has a row.
- **check-toolchain.ps1.** Fallback paths equal `Find-Cloudflared`/`Find-Tailscale`; the
  `.windows.N` patch level is compared; read-only.
- **No token shapes** (Discord bot token, `sk-ant-`, `ghp_`, AWS key, PEM) in any line added since
  f92a7bf.
- **Still open from the audit, not re-scored here:** R-13 ("ours" decided by the `/` handler only),
  R-18 (the top-level config parse/workspace `throw` also blocks `stop`), R-19 (`Stop-SettingsApp`
  kills the staging instance too), R-58, R-68 (`2>$null` under `ErrorActionPreference=Stop` in
  `Get-FunnelInfo`).
