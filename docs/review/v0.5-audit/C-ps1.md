# v0.5 audit, angle C: `discord-bot.ps1`, `*.cmd` launchers, `lib/script.ts`

- **Snapshot audited:** commit `fba9d88` (read-only copy in the coordinator's scratchpad `audit-head\`). Every `file:line` below refers to that snapshot.
- **Live checks (read-only, 2026-11-04):**
  - Ran `state`, `tunnel-status`, `funnel-status` and `status` from the live repo.
  - Ran `icacls` on folders (never on file contents) and resolved tool paths.
  - Ran small PS 5.1, cmd.exe and Bun experiments in the scratchpad.
  - Did not read `.local/*`, `logs/*` or `.env`. Did not contact Discord.
- **Already known, so not re-reported:**
  - The Funnel CapMap pre-check (HANDOFF §6A).
  - B5#1: ps1 ignores `SETTINGS_PORT`.
  - B4: values defined in more than one place.
  - GAPS security #4: four different rules for finding the state folder.
- **Counts:**

  | Severity | Count |
  |---|---|
  | High | 2 |
  | Medium | 7 |
  | Low | 5 |
  | Info | 1 (several small items grouped) |

---

## C-1 · High · CONFIRMED: everyone on the PC can modify the repo, including the scripts that run as the owner

**Where**
- The whole tree `C:\Discord Project`.
- `discord-bot.ps1:396-405`: `Set-Autostart` points the Startup shortcut at `discord-bot.ps1` inside that tree.

**What's wrong**
- `icacls "C:\Discord Project"` (measured) shows these rights, all inherited from `C:\`:
  - `NT AUTHORITY\Authenticated Users:(I)(M)`
  - `Authenticated Users:(I)(OI)(CI)(IO)(M)`
  - `BUILTIN\Users:(I)(OI)(CI)(RX)`
- `discord-bot.ps1`, `settings-app\hooks\guard.ts` and `bot\` all carry `Authenticated Users:(M)` (measured).
- Only `.local\` and `logs\` are locked: owner-only, no inheritance (measured, correct).
- This PC has two enabled local accounts besides the owner, `CodexSandboxOffline` and `CodexSandboxOnline`. They are sandbox users whose whole purpose is to run untrusted code with less power.
- As Authenticated Users, they can write:
  - `discord-bot.ps1`. It runs as `potat` at every sign-in through the Startup shortcut (`-ExecutionPolicy Bypass … boot`) and on every `runScript` call.
  - `settings-app\**`, including `node_modules\`, `hooks\guard.ts` (the bot's only code-level enforcement) and `server.ts`.
  - `bot\.claude\settings.json` (the bot's hooks and permissions).
  - `bot.config.json`: `owners`, so a write makes the attacker an owner of the panel.
  - The repo root itself, where a planted `powershell.bat` hijacks every launcher (C-9).
- `Users:RX` also lets them read `bot.config.json`, `bot\roles.json` and everything under `bot\`.

**Scenario**
1. A Codex sandbox session runs a malicious install script.
2. It appends one line to `C:\Discord Project\discord-bot.ps1`.
3. At the next Windows sign-in, the Startup shortcut runs that line as `potat`: the sandbox is escaped and the owner's account is taken.
- **A quieter variant:** it edits `guard.ts` to `process.exit(0)`. The Discord-facing bot then loses every guard check, with no visible change.

**Root-cause fix**
- The repo sits directly under `C:\` and inherits the drive root's "Authenticated Users: Modify".
- **Option 1, lock the tree:**
  - Remove inheritance on `$Root`.
  - Grant `(OI)(CI)F` only to the owner SID, `S-1-5-18` (SYSTEM) and `S-1-5-32-544` (Administrators).
  - Do it once from `setup`, and refuse `autostart-on`, `boot` and `start` when `Get-Acl $Root` shows any write right for any other SID: `S-1-5-11`, `S-1-5-32-545`, `S-1-1-0`, `S-1-5-4`, and so on.
- **Option 2, move the repo** under `%USERPROFILE%`, which is private by default.
- **Also lock the plugin state folder** (`$StateDir`) the same way. On this PC it is readable by `CodexSandboxUsers:(RX)`. That covers `access.json`, `approved\` and `inbox\` (attachments sent from Discord). `.env` alone is locked (measured `SONYAE\potat:(F)`).

**Test**
- `tests\acl-check.ps1` lists every ACE on `$Root`, `$Root\discord-bot.ps1`, `settings-app\hooks` and `$StateDir`. It fails on any write or read right for a SID other than owner, SYSTEM or Administrators.
- Run it in `staging-test` and before `autostart-on`.

---

## C-2 · High · mechanism CONFIRMED, effects PLAUSIBLE: the bot inherits the caller's whole environment (no allowlist or scrub)

**Where**
- `discord-bot.ps1:282`: bot `Start-Process`.
- `discord-bot.ps1:373`: settings app `Start-Process`.
- `discord-bot.ps1:275`: `$env:` mutation.
- `settings-app/lib/script.ts:15`: `env: { ...process.env, … }`.
- `tests/restart-check.ps1:12-14`.

**What's wrong**
- No launcher builds a clean environment, so every variable flows down the chain:
  1. The shell that ran `settings-start`
  2. → the settings app, for its whole lifetime
  3. → every `runScript`
  4. → `claude --channels …`
  5. → the plugin, the hooks and every Bash command the bot runs.
- The plugin honours the environment over its own files. `server.ts:42-49` says "Real env wins", which covers `DISCORD_STATE_DIR`, `DISCORD_BOT_TOKEN` and `DISCORD_ACCESS_MODE`.
- `guard.ts` reads `DISCORD_STATE_DIR` and `GUARD_NO_LOG` from the environment.
- The comment at `discord-bot.ps1:46-47` promises that a leaked `DISCORD_STATE_DIR` "must never send … a real bot to a test copy". Only the script's own `$StateDir` ignores it; the child `claude` still gets it. **The invariant is broken.**

**Scenario (the documented deploy path)**
1. A dev Claude Code session runs `tests\restart-check.ps1`, as the "Finishing a version" checklist prescribes.
2. Its `& discord-bot.ps1 settings-start` starts production with the dev session's environment. Measured in this session: 30 `CLAUDE*`/`ANTHROPIC*` variables, including:
   - `CLAUDECODE=1` and `CLAUDE_CODE_CHILD_SESSION=1`
   - `CLAUDE_CODE_ENTRYPOINT=claude-desktop`
   - `ANTHROPIC_BASE_URL`
   - `CLAUDE_CODE_MESSAGING_SOCKET` (a named pipe) and `CLAUDE_CODE_MESSAGING_TOKEN` (a 32-character credential for the desktop host)
   - `CLAUDE_CODE_USER_EMAIL`, `CLAUDE_CODE_ACCOUNT_UUID`
   - `CLAUDE_PREVIEW_CLASSIFIER_FLOOR` (affects `--permission-mode auto`)
3. The next Start or Restart from the UI hands all of this to the Discord-steerable, prompt-injectable bot session. The desktop host credential is now inside the least-trusted process.
4. How the bot behaves (child-session flags, classifier floor, base URL) now depends on who restarted the app last.
- **Likely already the case:** the running app (pid 21708) started 10:49:28, 12 s after commit `1403354`, from a parent that has since exited. That matches a restart from a Claude session. Its environment was not read.
- **Side effect on the caller:** `restart-check` runs `& …ps1` in-process, and the script mutates that caller's environment. `Update-SessionPath` replaces `PATH`, and `CLAUDE_CODE_USE_POWERSHELL_TOOL=0` and `DISCORD_BOT_NONINTERACTIVE=1` stay set after it returns. `run` from an interactive shell leaves the same variables behind.

**Root-cause fix**
- Build each child's environment from an allowlist; never inherit.
- **For the bot (PS 5.1):** use a `ProcessStartInfo` with `UseShellExecute=$false`.
  - Clear `EnvironmentVariables`, then add only:
    - Windows basics: `SystemRoot`, `windir`, `ComSpec`, `PATHEXT`, `SystemDrive`, `OS`, `NUMBER_OF_PROCESSORS`, `PROCESSOR_*`
    - `Path`, rebuilt from Machine + User
    - User folders: `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`, `APPDATA`, `LOCALAPPDATA`, `ProgramData`, `ProgramFiles*`, `CommonProgramFiles*`, `PUBLIC`
    - `TEMP`, `TMP`, `USERNAME`, `USERDOMAIN`, `COMPUTERNAME`
    - The explicit values `CLAUDE_CODE_USE_POWERSHELL_TOOL=0` and `NoDefaultCurrentDirectoryInExePath=1`
  - Launch `cmd.exe /d /c start "ClaudeAI bot" /D "<BotDir>" "<claude>" <validated args>` to keep the separate window. The args are already restricted to `[A-Za-z0-9._:@-]`, so cmd parsing is inert.
- **For the settings app:** the same allowlist.
- **In `script.ts`:** pass the same allowlist instead of `...process.env`, a single source shared by the two languages, e.g. a JSON list in `settings-app/lib`.
- **Never assign `$env:`** in a script that may be dot-run or `&`-run.

**Test**
- Make the launcher take the executable as a parameter.
- Run it with `$env:ComSpec /c set > out.txt` while `CLAUDECODE`, `ANTHROPIC_BASE_URL`, `DISCORD_STATE_DIR` and `GUARD_NO_LOG` are set in the parent.
- Assert none of them appear in `out.txt`, and that the parent's `$env:Path` is unchanged afterwards.

---

## C-3 · Medium · CONFIRMED: the kill switch depends on config parsing and on a config-derived search pattern

**Where**
- `discord-bot.ps1:39` (`ConvertFrom-Json`), `:43` (workspace throw), `:55` and `:487` (`[int]` casts). All run at script scope for **every** command, including `stop`, `state` and `funnel-stop`.
- `discord-bot.ps1:216`: roots are matched with the raw `$Config.channelPlugin`.
- `discord-bot.ps1:260-262`: start only ever launches the hard-coded official plugin.

**Scenarios**
- An owner hand-edits `bot.config.json` and leaves a stray comma, or a workspace `bot/` with an empty segment, or `"publicPort": "x"`. Then:
  - `stop-bot.cmd` and the app's Stop both throw before any process lookup.
  - The bot keeps running; only Task Manager can stop it.
- `channelPlugin` is missing or empty (the app has no default for it, B5#2). The pattern becomes `*--channels**`, so:
  - `stop` kills any Claude session started with `--channels`, such as another channel plugin.
  - `start` refuses with "already running".
- `channelPlugin` has any other value: `stop` prints "Bot is not running" and exits 0 while the real bot keeps running.

**Root-cause fix**
- One constant `$OfficialPlugin`, used for both launching and finding the bot.
- Parse and validate config lazily, only in the commands that need it (`start`, `run`, `boot`, `check`, `invite`, the tunnel and Funnel commands).
- Discover processes for `stop`/`state` from the recorded launch identity (C-6), with no config needed.
- Wrap config parsing so that `stop` still works when the config is invalid.

**Test**
- With a stub process whose command line contains `--channels plugin:discord@claude-plugins-official` (e.g. a renamed `ping.exe` with those args), corrupt a copy of the config.
- Run `stop` against that copy.
- Assert the stub is killed and the exit code is 0.

---

## C-4 · Medium · CONFIRMED: `run` holds the start/stop mutex for the bot's whole lifetime

**Where**
- `discord-bot.ps1:232-234`: the lock is held around `Start-BotLocked -Foreground`.
- `discord-bot.ps1:276-280`: `& $claude @botArgs` blocks until the session ends.

**What's wrong**
- While a foreground bot runs (the use case comment at :277 is the Claude app's Terminal panel), `Stop-Bot` waits 45 s and then throws "A start of the bot is still running".
- So Stop and Restart from the app, including from a phone over the tunnel or Funnel, can never stop it.

**Scenario**
- The bot misbehaves in a Discord channel. The owner presses Stop remotely, gets an error after 45 s, and the bot keeps answering.

**Root-cause fix**
- Hold the lock only for "check, then launch".
- For `-Foreground`, launch with `Start-Process -NoNewWindow -PassThru` (or `ProcessStartInfo`), release the lock, then `Wait-Process`.

**Test**
- Run `run` with a stub `claude` (a parameterised exe path that sleeps 30 s).
- Call `stop` in parallel.
- Assert `stop` returns in under 5 s and the stub is gone.

---

## C-5 · Medium · CONFIRMED: Stop and Funnel-off report success without checking the result

**Where**
- `discord-bot.ps1:308-313`: taskkill's exit code is ignored and processes are not re-listed afterwards. "Stopped N…" is printed and the exit code is 0.
- `discord-bot.ps1:523`: `Stop-Funnel` returns success when the 443 config is not "ours".
- FIXED-SO-FAR lists "Stop-Bot re-checks the process list". That re-check went away when stop moved to "kill first, notify in the background", so this is a regression.

**Scenarios**
- **Access denied:**
  1. The bot was started from an elevated shell, e.g. `run` in an admin terminal.
  2. The non-elevated app's taskkill fails with "Access denied". stderr is not captured because capture is false.
  3. The app logs "ปิดบอต" (bot stopped) as a success.
  4. `restart` then sees the bot still running, prints "already running" and exits 0. The model or permission change is never applied. Only `needsRestart` in the UI hints at it.
- **Funnel left public:**
  1. `publicPort` changed, or `SETTINGS_PUBLIC_PORT` is set in the app's environment (C-2), after Funnel was turned on. `$FunnelTarget` no longer equals the live proxy.
  2. "ปิด Funnel" (turn off Funnel) returns OK and is logged as done, while `https://<pc>.ts.net` stays public.

**Root-cause fix**
- After the kill, poll `Get-BotProcesses` for up to 5 s and throw (exit code ≠ 0) if any target is still alive. Check `$LASTEXITCODE` from taskkill.
- `Stop-Funnel`: if `public` is true and the config is not ours, throw a message that says where 443 points, so the UI shows the door is still open.

**Test**
- Stub process with `/T` denied: simulate by passing a PID that has already exited, then assert the exit code is ≠ 0.
- For Funnel, unit-test `Get-FunnelInfo`'s decision with recorded `funnel status --json` samples (ours, foreign, none).

---

## C-6 · Medium · CONFIRMED patterns, PID-reuse kill PLAUSIBLE: processes are identified by command-line substring, with no creation-time check

**Where**
- `discord-bot.ps1:391-392`: `Stop-SettingsApp` kills every `bun.exe` matching `*settings-app*server.ts*`, with `/T`.
- `discord-bot.ps1:189-209`: `Get-ProcessTree` and `Test-HasClaudeAncestor` follow `ParentProcessId` only.
- `discord-bot.ps1:216`: roots are any `claude.exe` on the PC.
- `discord-bot.ps1:283`: `bot/.bot.pid` is written but never read, and it is not in `.gitignore`.

**Scenarios**
- **Staging killed:**
  - The staging app's command line is the same path, `C:\Discord Project\settings-app\server.ts` (`tests/staging.ps1:36`).
  - So `restart-check.ps1` (`settings-stop`) also kills a running staging instance, plus any worktree copy (`.claude\worktrees\*\settings-app\server.ts`).
- **Bot killed silently on deploy:**
  - The bot and cloudflared are detached on purpose, but their `ParentProcessId` still names their dead launcher `powershell`, which was a child of the app.
  - The app spawns a fresh `powershell` child every ~8 s for `state`.
  - When Windows reuses the launcher PID for one of those, the ParentProcessId chain links the app to the bot again.
  - `taskkill /PID <app> /T` during a deploy can then kill the bot. Killing skips hooks, so no offline DM is sent.
  - Whether taskkill itself compares creation times is unverified; the script's own tree walk certainly doesn't.
- **Second gateway:** an orphaned plugin `bun` whose dead parent PID was reused by a new `claude.exe` counts as "has a claude ancestor". It is never cleaned up and stays on the gateway with the same token, so `start` adds a second bot.
- **Wrong session treated as the bot:** a second `claude --channels plugin:discord@…` started in another folder (the planned workspace profiles, HANDOFF §6D) counts as "the bot". `stop` kills it and `start` refuses.

**Root-cause fix**
- Record identity at launch, `{pid, creationDate, exe}`, in `.local\bot.json`, and replace the unused `.bot.pid`.
- `server.ts:839` already writes `.local\settings.pid`; add the creation time there too.
- Kill only a PID whose `CreationDate` and executable match the record.
- In tree walks, accept a child only if `child.CreationDate >= parent.CreationDate`.
- Drop `/T` for the settings app: its only children are short-lived `runScript` shells.
- Keep a command-line scan only as an orphan fallback, matched on the full plugin path.

**Test**
- Unit-test `Get-ProcessTree` and `Test-HasClaudeAncestor` with synthetic CIM-like objects, including a stale child whose `CreationDate` is older than its "parent".
- Run staging, then `settings-stop`, and assert staging survives.

---

## C-7 · Medium · CONFIRMED kill scope, child hang PLAUSIBLE: the `runScript` timeout kills only `powershell.exe`, not its children

**Where**
- `settings-app/lib/script.ts:20`: `proc.kill()` terminates a single process.
- Native calls with no timeout of their own:
  - `discord-bot.ps1:247` (`claude auth status`)
  - `:369` (`bun install`)
  - `:449` (`cloudflared --version`)
  - `:517` (`tailscale funnel --bg`)

**Scenarios**
- **Funnel opens late:**
  1. Funnel permission is missing (the known pre-check gap). `tailscale funnel --bg --yes --https=443 …` prints an approval link and waits.
  2. After 60 s the app kills `powershell` and reports failure, but `tailscale.exe` keeps waiting.
  3. When the owner later enables Funnel in the admin console, that orphan turns Funnel on. This is the "late action after the owner was told it failed" case that `script.ts:17-19` says it prevents.
- **Bot starts after a reported failure:** a `restart` that spends 45 s waiting for the lock, then launches `claude`, gets killed at 60 s. The bot runs while the owner sees "ใช้เวลานานเกินไป" (took too long).

**Root-cause fix**
- Give every native call inside the ps1 its own bounded wait: one `Invoke-Native` helper (`ProcessStartInfo`, separate stdout/stderr, `WaitForExit(ms)`, kill on timeout, return the exit code). Then the script itself never outlives `TIMEOUT_MS`.
- Add the known CapMap pre-check to `Start-Funnel` so it never prompts.
- In the app, treat a timeout as "unknown" and re-query `state`/`funnel-status` before telling the owner it failed.

**Test**
- Point `Invoke-Native` at a stub that sleeps 120 s with a 2 s limit.
- Assert the helper returns a timeout and no stub process remains.

---

## C-8 · Medium (latent) · CONFIRMED by code: `Start-Funnel` checks only the `/` handler, but Funnel opens the whole `host:443`

**Where**
- `discord-bot.ps1:498`: `$web.Handlers.'/'.Proxy`.
- `discord-bot.ps1:516-517`: the start decision.
- `discord-bot.ps1:523-524`: `funnel --https=443 off`.

**What's wrong**
- `AllowFunnel` is keyed by `host:443`.
- If the owner has another tailnet-only `tailscale serve --https=443 --set-path=/x …` (or a TCP forwarder on 443), the following happens:
  - `$f.proxy` is empty, so the 443 config counts as "not foreign".
  - `funnel --bg --https=443` adds `/` and makes **every** path on 443 public on the internet.
  - Stop's `off` may then remove handlers that aren't ours. The exact scope of `off` is unverified.
- Today the live config has only `/`, and it is ours (measured), so this is latent.

**Root-cause fix**
- Treat 443 as "ours" or "free" only when `Web[host:443].Handlers` has no key other than `/` and `TCP.443` has no `TCPForward`.
- Otherwise refuse, for both start and stop, with the list of existing handlers.

**Test**
- Feed recorded `funnel status --json` samples (only `/`, `/` + `/x`, TCPForward) into a pure decision function, and assert refuse/allow.

---

## C-9 · Medium (High while C-1 stands) · CONFIRMED: launchers resolve `powershell` from the current folder first

**Where**
- All 7 `*.cmd` files: `powershell -NoProfile …`.
- `discord-bot.ps1:399`: the shortcut target comes from `Get-Command`.

**What's wrong**
- cmd.exe searches the current directory before `PATH` unless `NoDefaultCurrentDirectoryInExePath` is set.
- That variable is set in Claude sessions but not in the user or machine environment (measured).
- In a scratch folder, `cmd /c whoami` ran a planted `whoami.exe` (measured).
- A double-click from Explorer runs with cwd = the repo root, which any authenticated user can write (C-1).
- Bun.spawn in `script.ts` does **not** search the cwd (measured), so the app side is fine.

**Scenario**
1. A sandbox user drops `C:\Discord Project\powershell.bat`.
2. The owner double-clicks `setup-token.cmd`.
3. The fake prints the same "Paste the Discord bot token (input is hidden)" prompt and captures the token.
- Every other launcher gives the attacker code execution as the owner.

**Root-cause fix**
- Use the full path in every `.cmd`: `"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"`.
- In `Set-Autostart`, use `Join-Path $PSHOME 'powershell.exe'`.

**Test**
- A grep test in `staging-test`: no `.cmd` line starts with a bare `powershell`.

---

## C-10 · Low · CONFIRMED: under `$ErrorActionPreference='Stop'`, any native stderr line throws when stderr is redirected

**Where**
- `discord-bot.ps1:31` with `:493`, `:495` (`2>$null`) and `:449` (`2>&1`).

**What's wrong**
- Measured on PS 5.1: `cmd /c "echo err 1>&2" 2>$null` and the `2>&1` form both throw `RemoteException`.
- Today `tailscale status --json`, `tailscale funnel status --json` and `cloudflared --version` write nothing to stderr (measured), so it works.

**Scenario**
- Any tailscale warning on stderr (e.g. a client/daemon version-mismatch notice after an update), or tailscaled stopped, makes `funnel-status`, `funnel-start` and `funnel-stop` all throw. The Funnel card then shows a 500, and the app cannot close the door.

**Root-cause fix**
- The `Invoke-Native` helper from C-7 (separate streams, exit code checked).
- Never use `2>` under Stop.

**Test**
- Call the helper on `cmd /c "echo {} & echo warn 1>&2"` and assert stdout is `{}` and there is no throw.

---

## C-11 · Low · CONFIRMED: start validation is complete but placed after side effects, and `$` accepts a trailing newline

**Where**
- `discord-bot.ps1:238-253` runs before `:260-266`: orphan kill, `claude auth status` and the interactive `claude auth login` (opens a browser) all happen before the values are checked.
- `discord-bot.ps1:270-272` appends the raw `$Config.*` objects, while validation checked their string form.
- `discord-bot.ps1:43` and `:266` use a .NET `$`, which matches before a final `\n`. Measured: `"abc`n" -cmatch '^[a-z]{1,40}$'` is `True`. So the ps1 accepts `sessionName: "x\n"` and `workspace: "bot\n"`, which `store.ts` and `guard.ts` (JS `$`) reject.
- **Coverage:**
  - Values on the bot command line: channelPlugin (exact match), permissionMode (fixed list, no `bypassPermissions`/`plan`), model, effort and sessionName are all covered.
  - Nothing else from config reaches that command line.
  - `settingsPort`/`publicPort` are `[int]`.
  - Emails are regex-checked after Trim and lowercasing.

**Root-cause fix**
- Move the validation block to the top of `Start-BotLocked`, before `Get-BotProcesses`.
- Build `$botArgs` from the validated strings.
- Anchor with `\z` (or `^…$` with `-cmatch` plus a separate `-notmatch '\n'`).

**Test**
- Config copies with `"sessionName":"x\n"` and `"permissionMode":"bypassPermissions"`.
- Assert `start` throws before any process is created: watch `Win32_Process` creation for `claude.exe`.

---

## C-12 · Low · CONFIRMED: secret files are written before they are locked, and in folders that are not locked

**Where**
- `discord-bot.ps1:119` and `:135-136`.
- `discord-bot.ps1:416-417`.

**What's wrong**
- **The bot token:** `setup` writes `.env` and only then runs `icacls`.
  - A new `.env` first inherits the state folder's ACL, which includes `CodexSandboxUsers:(RX)` (measured on `access.json` next to it).
  - If `icacls` fails, the script throws and leaves the token readable. Nothing cleans it up.
- **The OAuth client secret:** `oauth-setup` creates `.local` with `New-Item` when it is missing.
  - On a fresh clone that folder inherits the repo ACL: Users RX and Authenticated Users M.
  - The client secret then waits there until the app's `restrictDirToOwner` runs.
- Today `.local` is owner-only and `.env` is `potat:(F)` (measured), so this is about ordering only.

**Root-cause fix**
- Create each secret file with its final ACL in one step: `New-Object IO.FileStream($path,'Create','Write','None',4096,'None',$fileSecurity)`, with a `FileSecurity` that has protected rules for the owner SID. Or lock the parent folder by SID first, then write.
- Delete the file if locking fails.

**Test**
- Run `setup` against a scratch `DISCORD_STATE_DIR` with `SETTINGS_SAFE=1` and a fake Discord endpoint.
- Assert that `Get-Acl` on `.env` at every point after creation has exactly one owner ACE.

---

## C-13 · Low · CONFIRMED: `settings` puts the permanent local key in a URL, and trusts any process that answers `/health`

**Where**
- `discord-bot.ps1:385-386` (`#k=<key>`).
- `discord-bot.ps1:357-359`, `:362`.

**What's wrong**
- The key never expires; it rotates only by hand.
- **Where it ends up:**
  - In the browser's process command line, when the browser was not already running.
  - In the browser's history. `app.js:1263` only `replaceState`s the visible entry; whether the first URL is still recorded is unverified.
  - In synced history.
- **Port squatting:** while the app is down (sign-in, a deploy window), any account can bind 127.0.0.1:7878 and answer `ok`. `settings.cmd` then opens the key URL on the squatter's page, which can read `location.hash`. That key is enough for owner-level admin of the panel.
- Low today, because a same-user attacker can already read `settings.key`.

**Root-cause fix**
- Open with a one-time, short-lived code instead. `auth.ts` already implements one-time links.
  - The ps1 POSTs the key in a request body to a new `/auth/key-link`, gets a one-time token, and opens `/#l=<token>`.
- Verify the listener before trusting it: `Get-NetTCPConnection -LocalPort $SettingsPort -State Listen` → `OwningProcess` must be our `bun` with the expected command line.

**Test**
- With staging up, assert the opened URL has no 48-hex value.
- With a dummy listener on the port, assert `settings` refuses.

---

## C-14 · Low · PLAUSIBLE: tunnel restart race, and the tunnel match is a prefix

**Where**
- `discord-bot.ps1:437-438`, `:453-454`.
- `discord-bot.ps1:430`.

**What's wrong**
- **Restart race:**
  - `Stop-Process -Force` returns before the old cloudflared has closed `tunnel.log`.
  - `Remove-Item … -ErrorAction SilentlyContinue` can fail silently.
  - The new `-RedirectStandardError` to the same path can then fail ("in use"), or the app's `urlFromLog` may briefly read the old file.
  - The app then backs off 60 s+.
- **Prefix match:** `-like "*--url http://127.0.0.1:$SettingsPort*"` treats port 78 as a match for 7878, or 80 for 8080. That matters only for unusual ports.

**Root-cause fix**
- After stopping, `Wait-Process -Id … -Timeout 10`.
- Use a log file name unique per start (`tunnel-<ticks>.log`, recorded in `tunnel.json`).
- Match with an anchored regex: `--url http://127\.0\.0\.1:$port(\s|$)`.

**Test**
- Call `tunnel-start` twice in a row against a stub "cloudflared" (an exe that holds stderr open), and assert the second call succeeds and records a new log.

---

## C-15 · Info

| Where | What | Fix |
|---|---|---|
| `discord-bot.ps1:149-186` | `check`/`invite` put `guildId`/`clientId` into Discord URLs unvalidated. The host stays fixed, so the worst case is another Discord GET with the bot token. | Validate against `^\d{17,20}$`, the same rule as `store.ts SNOWFLAKE`. |
| `discord-bot.ps1:115` | `Read-Access` reads without `-Encoding UTF8`, so Thai `mentionPatterns` print as mojibake in `check`. | Add `-Encoding UTF8`. |
| `discord-bot.ps1:37` | Even read-only commands (`state` from the safe staging app) create `bot.config.json` from the example when it is missing. | Only `setup` should create it. |
| `discord-bot.ps1:39` | PS 5.1 `ConvertFrom-Json` throws on keys that differ only in case (measured), e.g. future `workspaces.profiles` ids "Blender"/"blender". That breaks every command. | Validate ids as lowercase in the schema. |
| `discord-bot.ps1:127-132` | When Discord can't be reached, `setup` says "Discord rejected that token". The owner may reset a good token for nothing. | Give a separate message for network errors. |
| `discord-bot.ps1:558-561` | `boot` runs hidden. A failure (app not up within 30 s, `bun install` failing) is never logged and nobody is told. | `Start-Transcript` to `logs\boot-*.log`. |

---

## Uncommitted changes (other session)

- `git diff discord-bot.ps1` is now empty: the change was committed in `1403354` (live lines 365-376).
- **What it does:** `Start-SettingsApp` runs `bun install --frozen-lockfile` whenever the `bun.lock` hash differs from `node_modules\.installed-lock.sha256`.
- **Problems found:**
  - **Install race:** two simultaneous `Start-SettingsApp` calls (sign-in `boot` plus a `settings.cmd` click, both seeing the app down) now race two installs in one `node_modules` after every lock change. Before, this happened only on a fresh clone. Fix: take a named mutex around the install, or reuse `Enter-BotLock`.
  - **No audit step:** a pulled lockfile change installs automatically at the next hidden sign-in, without the OSV/audit step the working-style rule requires. A failure is silent (see C-15 `boot`). Bun does not run dependency lifecycle scripts, and `package.json` has no `trustedDependencies`, so this is not code execution. Fix: install only from an explicit `deps` command, and have `boot` refuse with a log line when the stamp differs.
  - **Writable `node_modules`:** `node_modules` inherits the repo ACL, so anyone can modify the installed packages (C-1).
- Otherwise the change is correct:
  - The hash is written only after a successful install.
  - `| Out-Null` hides only stdout, so bun's stderr does not trip `Stop`.

---

## Checked and fine

- **Argument injection:**
  - Every value on the bot command line is validated (C-11 caveat only).
  - The paths `-FilePath`, `-WorkingDirectory`, the quoted `server.ts` and the quoted `notify.ts` never go unquoted into `-ArgumentList`, and Windows paths cannot contain `"`.
  - cloudflared gets an `[int]` port and regex-filtered emails without spaces or quotes. `CreateProcess` has no cmd.exe, so `%` is inert.
  - tailscale is called through `&` with an int-built target.
  - Nothing from `access.json` reaches a command line.
- **Tool resolution:**
  - `Update-SessionPath` rebuilds PATH from Machine + User (expanded).
  - Resolved here: `claude.exe` and `bun.exe` under WinGet `Packages` (in the owner's `LOCALAPPDATA`), cloudflared and tailscale in Program Files, powershell in System32 (measured).
  - PowerShell's `&` and `Get-Command` never search the cwd, and Bun.spawn doesn't either (measured).
  - PATH entries are writable only by the owner, so a PATH hijack is not a new boundary beyond C-1.
- **Mutex:**
  - `Local\` named mutex; an abandoned mutex is handled.
  - It is released in `finally` on the owning thread.
  - Start waits 0 ms and stop waits 45 s, less than `runScript`'s 60 s.
  - The app's `botBusy` serialises its own calls.
- **Token setup:**
  - `-AsSecureString` input, BSTR zero-freed, `Bot ` prefix stripped, LF and no BOM (matches the plugin's `^(\w+)=(.*)$` on `\n`).
  - `icacls` uses the SID and checks `$LASTEXITCODE`.
  - The token is never printed. Errors show only the HTTP status, and PS 5.1 `Invoke-RestMethod` errors carry the response body, not request headers.
  - `.env` ACL is owner-only (measured).
- **OAuth secret:** hidden input, shape-checked, never echoed. `.local` and `logs` are owner-only `(OI)(CI)F` without inheritance and without `/T` on files (measured; the code is in `store.ts`).
- **JSON contract:** `state`, `tunnel-status` and `funnel-status` each print exactly one JSON line and exit 0 (measured). `funnel-status` drops `exe`.
- **Encoding:**
  - `discord-bot.ps1` and the `.cmd` files are pure ASCII with CRLF, enforced by `.gitattributes`.
  - Config is read with `-Encoding UTF8` and written as UTF-8 without BOM.
  - A PS 5.1 round-trip of `{}`, `[]`, `null` and Thai text is lossless (measured).
- **`Save-Config`:** re-reads, then `File.Replace` (atomic).
- **Tunnel identity:** the `tunnel.json` pid is only trusted together with the command-line match, so PID reuse is safe.
- **Funnel ownership:** a foreign `/` handler on 443 is never replaced. The live config is `/` → `http://127.0.0.1:7879`, ours, public (measured).
- **`script.ts`:** an argv array (no shell), a SAFE allowlist of read-only commands, `capture=false` for long-lived launches, and exit codes always checked.
- **Startup shortcut:** quoted `-File` path, working directory set, hidden window. The target path itself is C-9.
