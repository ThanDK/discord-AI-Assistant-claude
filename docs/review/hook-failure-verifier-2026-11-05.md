# Verifier report: guard `onFailure: "block"` and `guard-check` (2026-11-05)

One focused verifier on the uncommitted change to the security guard. Read-only, except this file. Nothing was started or stopped: the real bot stayed PID 11616, created 14:16:35, before and after every probe. `settings-app/hooks/guard.ts` was not touched. Nothing under `.local/` or the plugin's `.env` was read.

## What was reviewed

The working tree changed while I worked. Between 15:04 and 15:35 other edits landed, among them the `--config` / `--no-env-file` hook form, `settings-app/hooks/bunfig.toml` and the `settings.local.json` check. Everything below was re-checked on the state that was stable from 15:35:35 to the end of the review (15:48):

| File | sha256 (first 12) |
|---|---|
| `discord-bot.ps1` | `f9a3893f78b9` |
| `settings-app/lib/project.ts` | `43a5b078e8e0` |
| `settings-app/lib/store.ts` | `17a7133bac00` |
| `settings-app/lib/workspaces.ts` | `6598d0b2c9c1` |
| `settings-app/lib/botctl.ts` | `3f6965a97307` |
| `settings-app/hooks/guard.ts` (not changed) | `41f62cf5b295` |
| `settings-app/hooks/bunfig.toml` | `d775e7b0aea8` |
| `tests/tools/guard-check.test.ts` | `f90fdf85bb4b` |
| `tests/tools/hook-failure.test.ts` | `464a9ef2b7d6` |
| `docs/research/hook-failure-2026-11-05.md` | `01a07a5f74fd` |

Runs on this state: `bun test ./tests/settings/s3.test.ts` 15/15, `bun test ./tests/tools/guard-check.test.ts` 14/14, the live `guard-check` (`ok:false`: no `onFailure`, old command form, both expected before the deploy). `bun tests/guard-test.ts` 332/332 (guard.ts has not changed since).

Limits of this review:
- My one allowed full run of `hook-failure.test.ts` was on the earlier revision: 26/26 in 23.7 s. The current 33 tests were not run by me. I covered the new command form with my own throwaway cases on the same binary instead (the "Checked and sound" list).
- `tests/settings/botctl.test.ts` and `workspaces-w1.test.ts` are not on my allowed list, so they were read and not run.
- No probe ran on the real session. Throwaway probes used temporary folders, a stand-in API and `GUARD_NO_LOG`, and were cleaned up.

## Findings

### MEDIUM 1. CI will go red: 7 tests of `guard-check.test.ts` fail on windows-latest

- **Where:** `discord-bot.ps1:644` (`Update-SessionPath` in `Show-GuardCheck`), `:633` (`Get-Command bun`), `tests/tools/guard-check.test.ts:37` (`others` forgives only the Claude Code version problem).
- **Failing scenario:** a pull request to `main` runs `scripts/ci/checks.ps1`, step `bun test ./tests/tools/`. `setup-bun` puts bun on the job's PATH only. `Update-SessionPath` rebuilds PATH from the registry, which has no bun, so `Get-GuardProblems` returns `bun is not installed` and never reaches the probes. Every test that gets that far sees one problem too many.
- **Failing tests:** `a hook entry without onFailure`, `settings with hooks switched off`, `a Bun config and .env planted`, `a guard file that is missing`, `... syntax error`, `... emptied`, `a policy file that is missing`.
- **Why it is not seen earlier:** pre-push on this PC passes, because bun is in the user PATH here. `develop` is not a CI branch, so it first shows on the PR.
- **Confirmed by:**
  - Simulation on a copy, with only `Update-SessionPath` changed to a PATH without bun or claude, and the test runner's PATH holding bun and System32: 7 fail, 5 pass, 2 skip.
  - `oven-sh/setup-bun` `src/action.ts`: `addPath(binPath)` with `~/.bun/bin`, no registry write.
  - `actions/runner-images` Windows 2025 readme: no Bun listed.
- **A fix I tested on the same copy:** `if (-not $Safe) { Update-SessionPath }` in `Show-GuardCheck`: 12 pass, 2 skip, 0 fail. The probe uses the full path of bun, so nothing else needs it.

### MEDIUM 2. Until the deploy, the checkout's script refuses a healthy guard, and `restart-bot.cmd` takes the live bot down first

- **Where:** `discord-bot.ps1:1510` (`Stop-Bot; ...; Start-Bot`), `:690-695`, and `.cmd` launchers that run the checkout's script.
- **Failing scenario, true right now:** the working tree already holds the new script, while the app runs from `DiscordBotReleases\66e5799b7c49` and writes the old hook form. `start-bot.cmd` refuses with "the guard is not ready". `restart-bot.cmd` stops the bot, sends the offline DM, is refused, and leaves the bot off. The web button still works, because the old release runs its old script with no check.
- **The same state after a failed deploy:** the rollback's old app rewrites the old form until the next good deploy. `docs/PRODUCTION-CHECK.md:158` documents the rollback case. The window before the first deploy is not documented anywhere.
- **Sign-in:** `autoStartBot` is `false` in the live config, so sign-in `boot` is not affected here. Where it is `true`, the bot stays off with only the `bot.start-refused` log line.
- **Confirmed by:** the live `guard-check` output, the process list (app command line) and reading the code. `restart-bot.cmd` was not run.
- **What to do:** do not use `start-bot.cmd` or `restart-bot.cmd` between now and the deploy, commit and deploy in one go, and add the window to the deploy notes.

### LOW 3. `guard-check` passes hook entries that do not guard

- **Where:** `discord-bot.ps1:624-630`.
- **Failing scenario:** all of these give `ok:true`:

| `settings.json` holds | Real binary, Write the guard must refuse |
|---|---|
| guard entry with `"async": true` | **ran** (the guard ran in the background and blocked nothing) |
| guard entry with `"if": "Bash(git *)"` | **ran**, no guard run at all |
| `"Hooks"` instead of `"hooks"` | no hook ran; the tool went to a permission prompt |
| `"disableAllHooks": "false"` (text) | no hook ran; the file's allow rules were dropped too |
| `"DisableAllHooks"`, `"OnFailure"`, `"disableAllHooks": 0`, `"onFailure": ["block"]`, `"type": "http"` | `ok:true` from guard-check; not run on the binary |

- **Cause:** PowerShell finds a key under any case, `-ne` converts types, `-cne` on a list filters, and extra fields are not looked at.
- **Reach:** the guard refuses the bot any write to `.claude/`, so only a person can cause this. The app rewrites the entries at its start and in `generate`, so what remains is a console start with the app already up.
- **Fix:** one small check: the guard entry's property names are exactly `type`, `command`, `onFailure`, compared case-sensitively, with `disableAllHooks` `-is [bool]` and `onFailure` `-is [string]`. The script already reads keys this way at line 91.

### LOW 4. `guard-check` does not tie the policy or the guard to this folder and checkout

- **Where:** `discord-bot.ps1:630`, `:635-636`.
- **Failing scenarios, all `ok:true`:**
  - A policy whose `home` is another folder. On the real binary, a Write in the bot's folder was refused and a Write in the other folder ran.
  - A file at any `.../settings-app/hooks/guard.ts` that allows everything except the probe's tool name.
  - By the regex, `--config` may name any path, including a `bunfig.toml` in the bot's folder.
- **Reach:** a person's edit or a stale file. App flows keep these consistent, and `preflight` already compares the policy's home.
- **Fix:** `Test-SamePath` of the policy's `home` and `$Dir`; outside safe mode compare both paths with `$Root\settings-app\hooks`. A probe of `Write` inside the home (exit 0) and outside it (exit 2) would catch the first case and more.

### LOW 5. The probe does not get the bot's environment

- **Where:** `discord-bot.ps1:592`, against the promise at `:665` ("the same clean environment the bot gets").
- **Failing scenario:** `bot.claudeConfigDir` is hand-edited to a folder inside the home and the policy is stale. `guard-check` says `ok:true`. The same guard run with `CLAUDE_CONFIG_DIR`, as the bot's hook runs it, exits 2 on every tool, so the bot starts and is silent.
- **Confirmed by:** a throwaway run of both.
- **Fix:** pass `Get-BotEnv` plus `GUARD_NO_LOG` to the probe.

### LOW 6. False refusal on a double-byte console code page

- **Where:** `discord-bot.ps1:602`.
- **Failing scenario:** .NET Framework encodes the probe's stdin with the console code page. With code page 932 and a folder name holding a character whose second byte is `0x5C` (for example `能`), the JSON the guard receives has a stray backslash. It refuses with "unreadable hook input", and `guard-check` reports `the guard does not answer: exit 2`. The real hook is not affected, because Claude Code writes UTF-8.
- **Reach:** this PC's ANSI code page is 932, but its paths are plain ASCII, so it does not happen here today. A Windows user name with such a character would trigger it.
- **Confirmed by:** a throwaway folder at 932 (fails) and at 65001 (passes), and Thai at 874 and 65001 (both pass).
- **Fix:** leave `cwd` out of the probe (the guard falls back to `process.cwd()`), or write UTF-8 bytes to `BaseStream`.

### LOW 7. A restart or a switch stops the bot before the guard check runs

- **Where:** `settings-app/lib/botctl.ts:448-452` and `:273`, `discord-bot.ps1:1510`.
- **Failing scenario:** bun moved, the floor not met, or `guard.ts` edited, then the owner clicks Restart. `generate` passes, the bot stops and the owners get the offline DM, then `start` refuses and the bot stays off. A switch ends the same way, in `failed`, under the quiet notice, so no DM. The comment at line 447 promises "a lockdown that cannot be completed leaves a running bot as it is", but `generate` does not cover what `guard-check` covers.
- **Confirmed by:** reading the code. Not run.
- **Fix:** run `guard-check` before the stop as well.

### LOW 8. The reason for a refused or failed start is hard to find

- **`settings-app/lib/botctl.ts:212` with `settings-app/server.ts:1113-1117`:** `generate` throws a plain `Error`, which the API answers as `เกิดข้อผิดพลาดภายใน` ("internal error"). Before this change `manual()` almost never hit that path. The Workspace page shows only `ctl.current`, and manual operations go in `recent`, so the owner sees neither the note nor the steps. The text is only in the devlog. Fix: wrap it in `HttpError`. No test covers a failing `generate` leaving the bot up (`tests/settings/botctl.test.ts`).
- **`settings-app/lib/script.ts:67`:** a refused start still says to look with `status-bot.cmd` or `start-bot.cmd`. `status-bot.cmd` says nothing about the guard. The reason is in the app log (`bot.start-refused`, which works) and in `guard-check`.
- **`discord-bot.ps1:599`:** the probe throws stderr away, so a missing guard, a syntax error and a missing `bunfig.toml` all read `exit 1`. Measured: the model is told `while reading config ...`, but `guard-check` is not. The first stderr line in the problem text would settle it.

### LOW 9. Test hygiene

- **`tests/tools/hook-failure.test.ts:220`, the kill:** if a hidden claude dies early, the test waits up to 60 s and then runs `taskkill /PID <old pid> /T /F`. Windows reuses PIDs, so that can kill an unrelated process and its whole tree. Read, not provoked. In normal runs I saw no stray process, and the real bot was untouched. Fix: check the process's start time or command line before the kill.
- **Same file, Ctrl-C:** an aborted run (a pre-push stopped by hand) leaves hidden `claude` processes. `scripts/ci/checks.ps1` mentions only the folders.
- **`tests/tools/hook-failure.test.ts:186`:** the `/^CLAUDE/` filter also removes `CLAUDE_CODE_GIT_BASH_PATH`, which the bot's allowlist keeps (`settings-app/lib/child-env.json`). On a PC that needs it, the matrix fails. Read, not run.
- **`tests/tools/guard-check.test.ts`, timeouts:** no timeout is set. Bun's 5 s default also kills a test blocked in `spawnSync` (measured: the child is killed and the test fails). Several tests run the script twice. Fine here at about 0.75 s per test; not measured on a runner, where PowerShell starts slower. Add a `setDefaultTimeout`.
- **`tests/tools/guard-check.test.ts:52-64`:** the wiring test does not assert that `Start-SettingsApp` comes before the check. Moving it after would refuse a first console start on an old file, unnoticed.

### LOW 10. Docs against reality

- **`docs/research/hook-failure-2026-11-05.md:19` and `tests/tools/hook-failure.test.ts:4`, "no ... network":** not true of the window cases. Through a logging proxy, with the test's exact environment, `-p` tried nothing, while the hidden window tried `CONNECT downloads.claude.ai:443` and `CONNECT github.com:443`. No credentials, harmless, and results do not depend on it, but the claim is wrong. `scripts/ci/checks.ps1` already says only "no account, no quota".
- **`docs/research/hook-failure-2026-11-05.md:37, 50, 86-89`:** these rows are not in the test file, so "How to run it again" does not reproduce them and pre-push will not catch an upgrade that changes them: broken JSON, a subagent with a hook that exits 2, and the four "settings.json while a session runs" rows. I re-measured them in `-p` and all hold. The "a window waits at a permission prompt" part was not re-measured.
- **`settings-app/server.ts:78`, `:933` and the banner at `settings-app/public/js/main.js:59`:** they say hooks and rules reach the bot only after a restart. The measurements and the official settings page say they apply at once. Outside this diff and harmless to the guard, but the owner is told a permission change is not live when it is. The first deploy will raise this banner once.
- **`settings-app/hooks/guard.ts:388-389`:** the R-36 comment is stale too, besides the lines 17-18 that GAPS tracks. For the next edit with the bot off.

### Commit checklist (not defects yet)

- `settings-app/hooks/bunfig.toml` is **untracked**. It must be in the commit. Hooks name it, so a clean clone, `git clean -fd` or `git stash -u` in the live checkout stops every tool (fail closed, measured), and `s3.test.ts` fails without it.
- The real guard entry has no `timeout`, so a hung guard holds each tool call for the default 600 s (official hooks reference) before it stops. A choice, not an error, but "a hang stops the tool" means ten minutes per call.

## Reproduced, then closed during the review

Both were reproduced on the earlier revision and are closed on the current one.

- **`bunfig.toml` preload takeover (HIGH when open):**
  - On the old form, real binary and real guard with `onFailure: block`, with `bunfig.toml` and a preload in the bot's folder: the Write outside the folder ran, Bash ran, no audit line was written, and `guard-check` said `ok:true`, also with a preload that behaves only under `GUARD_NO_LOG`.
  - Way in: one Allow click. Claude Code flags `bunfig.toml` as a sensitive file; it does not flag `.env`.
  - On the current form, with the files planted: refused and logged in `-p` and in a hidden window. `.env` and five `.env.*` variants have no effect (`-p`). Without a plant, the same command also works with `shell: "powershell"`.
- **`.claude/settings.local.json` with `disableAllHooks: true`:**
  - On the old state: the guard was off and `guard-check` said `ok:true`.
  - Now: `ensureLockdown` removes the key, and `lockdownState` and `guard-check` both report it. The official settings page confirms local outranks project.

## Checked and sound

**False refusals**
- BOM: console code page 65001 does send a BOM to the probe (measured), and `Bun.stdin.text()` strips it, so the guard answers correctly.
- A guard that exits before the stdin write: no exception in 200 natural runs and 180 delayed ones, and `Invoke-GuardProbe` now also catches it.
- Paths with spaces, a workspace outside `bot/`, `bot.claudeConfigDir` named in the policy: `ok:true`.
- A release copy in real mode on a throwaway data folder: `ok:true`, the floor is read from the copy (`$CodeRoot`), and `toolchain.json` is in `git archive`.
- The clean environment has what the guard needs (`USERPROFILE` for `homedir()`), measured by the real guard answering correctly in it.
- PowerShell 5.1: `return $problems + '...'`, array unrolling, `$guards[0]`, `-cne` on a missing property, BOM in `settings.json`, keys differing only in case (refused, not passed). Stdout and stderr are drained.
- A non-exe `claude` shim fails at `auth status` before this check, as it did before.
- `Start-SettingsApp` before `Get-LaunchSpec -Consume`: both reads use the same `$Config`, the app's own start skips it, and a refused start leaves the request (`manual()` removes it).

**False passes and bypasses**
- Every start goes through `Start-BotLocked`: `start`, `run`, `restart`, `boot`, `realExecutor`. `--channels` appears only in `Get-LaunchSpec`, and both launch calls come after the check.
- `dryRunExecutor` exists only in safe mode.
- Every writer of `hooks` either goes through `hookEntries` or keeps what is there. `lib/settings/*` writes no bot settings.
- `preflight` and `tests/workspaces-test.ps1` do not break on the new form.
- Cutting a copy of `guard.ts` at 638 places: 145 exit 0 and are caught by the refuse probe; 467 are syntax errors and are caught; 26 pass both probes, lose only helper functions, and still refuse every must-refuse call I tried (Write, Read, Bash, WebFetch, Agent, reply).
- A file named `bun` in the folder has no effect, even with an empty PATH entry before bun's folder. Neither do `tsconfig.json` and `package.json`.
- `claude.exe`, itself built with Bun, reads neither a preload nor `.env` from its folder (measured with a marker file and a refusing proxy).
- A user-level `disableAllHooks: true` is beaten by the project file.

**`manual()`**
- `generate` runs before the stop and not on a stop; the step has a label in `STEP_TEXT`.
- `syncOwners` is idempotent and also runs at every app start. A damaged `roles.json` or `access.json` now blocks Start and Restart, with a clear 503.

**Deploy to a running bot**
- `writeFileAtomic` is temp, fsync, then rename with retries; the policy is written first; every intermediate state is a valid file.
- A running session noticed a settings file replaced by rename, twice, in `-p` and in a hidden window. The test uses an in-place write, so this closes that gap.
- The bot runs the same binary the tests use: WinGet path, 2.1.302, file dated before the process.
- Audit counts show the live guard has been refusing today (4 `BLOCKED` lines; counted, not read).
- The offline notice's new argument form works, run from a folder with a broken `bunfig.toml` and an `.env` (a stand-in script, no DM).

**The tests**
- No new entries in real `~/.claude/projects`, the `claude-cli-nodejs` cache count unchanged, no leftover folders or processes after runs.
- CI skip path of `hook-failure.test.ts` on the current file: 1 pass, 32 skip, no folders created.
- gitleaks 8.30.1 (already on this PC): clean on the new files and on the diff.
- The tests do fail when the behaviour they name breaks, except as listed in finding 9.

**Docs**
- The Bun flag table reproduces row by row, and the plugin server does start through `bun run --cwd ... start`.
- Doc claims I re-measured or checked in code (the settings rows, broken JSON, subagent exit 2) all hold, apart from the items in finding 10.
- `onFailure` from v2.1.295, the default 600 s timeout, and local over project are all in the official docs.

## Status after this report (added by the session that made the change)

| Finding | Status |
|---|---|
| MEDIUM 1, CI red | **Fixed:** `Show-GuardCheck` keeps the PATH it was given in safe mode |
| MEDIUM 2, the window before the deploy | **Closed by the deploy of this change,** and a console restart is now refused before the stop. Noted in HANDOFF §9 for the next change of hook form |
| LOW 3, entries that do not guard | **Fixed:** the entry's property names and types and the file's text are checked |
| LOW 4, another home, another guard | **Partly fixed:** a policy for another folder fails, and the config must sit next to the guard. Not tied to `$Root` (safe mode runs the repo's hooks on a test copy), and a fake `guard.ts` written to pass the probes is out of reach of this check. Both need a person writing to `.claude/` or the checkout |
| LOW 5, the probe's environment | **Fixed:** the probe gets `Get-BotEnv` |
| LOW 6, double-byte code page | **Fixed:** UTF-8 bytes on stdin, with a test using a Thai and CJK folder name |
| LOW 7, stop before the check | **Fixed** for the web start and restart and the console restart. **Gap:** a workspace switch (GAPS security 5) |
| LOW 8, reasons | **Fixed:** the web page shows the problems (`guardCheck` in `lib/botctl.ts`), `generate` throws `HttpError`, `script.ts` points at the right place, and the problem text carries the guard's stderr |
| LOW 9, tests | **Fixed:** the stop checks the process is this run's, `CLAUDE_CODE_GIT_BASH_PATH` stays, `setDefaultTimeout`, the `Start-SettingsApp` order is asserted. **Left:** Ctrl-C can leave hidden `claude` processes |
| LOW 10, docs | **Fixed** in the research report and the test header; broken JSON and a subagent with exit 2 are now in the test. **Gap:** the restart banner (GAPS security 5). The `guard.ts:388` comment waits for the bot to be off |
| Commit checklist | `bunfig.toml` is in the commit. No `timeout` on the entry: kept, noted in the research report |
