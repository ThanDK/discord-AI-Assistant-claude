# What Claude Code does when the guard hook cannot answer (measured 2026-11-05)

**Result:** before this date the bot's guard was fail-open for every failure that stops it from answering. `onFailure: "block"` on the guard's hook entry closes that, and it is now on.

Tested on the same binary the bot runs: Claude Code 2.1.302 (`claude` on PATH, the WinGet install), Bun 1.4.4, Windows 11.

## Why this was still open

- `docs/research/claude-code-settings.md` (2026-11-04) listed the field and said to verify it on the installed version first.
- Audit v0.5 (B-5, R-35) recommended it, rated LOW.
- ROADMAP 1.2 (2026-11-04) recorded "no such field" and did not add it. `toolchain.json`, `docs/GAPS.md`, `docs/FEATURES.md` and audit v0.5.0 (CR-6) repeated that.
- **That was wrong.** The official [hooks reference](https://code.claude.com/docs/en/hooks) documents the field, from v2.1.295, and the installed binary implements it. Nobody had run it until now.
- Sources still disagree today: the third-party archive of the docs on Context7 (`/pjbrito/claude-code-docs`) says any exit code other than 0 or 2 is fail-open and has no such field. So read the live page, and check the binary, rather than a copy.

## Method

`tests/tools/hook-failure.test.ts` runs the real binary against throwaway folders:

- `ANTHROPIC_BASE_URL` points at a local stand-in for the model API, which always asks for the same tool calls. The decision about a failed hook happens inside Claude Code, on this PC, so no model is needed and the result does not depend on one. **No quota or account is used.** A window case may still try Claude Code's own update check (the verifier saw `downloads.claude.ai` and `github.com`), with no credentials, and the results do not depend on it.
- `CLAUDE_CONFIG_DIR` is a fresh folder for each case, marked as trusted (the hooks of an untrusted folder do not load).
- A tool counts as run only when the file it writes exists.
- Each case runs through `claude -p`. A subset also runs in a hidden console window with no `-p`, the way the bot runs, with `--no-chrome --permission-mode manual`. Both modes agreed on every case tried in both.
- The real `settings-app/hooks/guard.ts` is used through the command `lib/project.ts` writes, with a policy file of its own. It is only read, never changed.

## Results

| The hook... | Default | `onFailure: "block"` |
|---|---|---|
| names a guard file that is missing (bun exits 1) | **tool runs** | stopped |
| names a guard file with a syntax error (bun exits 1) | **tool runs** | stopped |
| crashes as it starts (uncaught throw, exit 1) | **tool runs** | stopped |
| exits with another code (1, 3) | **tool runs** | stopped |
| cannot find bun, through the shell (exit 127) | **tool runs** | stopped |
| cannot find bun, exec form with no shell | **tool runs** | stopped |
| hangs past its `timeout` | **tool runs** (after the wait) | stopped |
| prints plain text and warnings, exits 0 | tool runs | tool runs (not a failure) |
| prints broken JSON, exits 0 | tool runs | **tool runs** (see "Differs from the docs") |
| is an empty file, exits 0 | tool runs | **tool runs** (see "What the setting cannot do") |
| exits 0 | tool runs | tool runs |
| exits 2 | stopped | stopped |

Other cases, all with the setting on:

| Case | Result |
|---|---|
| Real guard, `Write` inside its folder | runs |
| Real guard, `Write` outside its folder | stopped, and the guard's own reason reaches the model |
| Real guard, a shell command with a redirect | stopped, with the guard's reason |
| A subagent's own `Write`, hook exits 0 | runs |
| A subagent's own `Write`, hook exits 2 | stopped |
| A subagent's own `Write`, guard file missing, default | **runs** |
| A subagent's own `Write`, guard file missing, setting on | stopped |
| Setting written into `settings.json` while the session runs (waited 5-6 s) | the next tool call is stopped: **no restart needed** |

The real guard entry sets no `timeout`, so a guard that hangs holds each tool call for the default 600 s before it stops. That is slow, not unsafe, and a hang has not been seen.

What the model is told when the setting stops a tool: `PreToolUse:Write hook error: [<command>]: failed; blocking because onFailure is "block"`, followed by the first lines of stderr.

## Bun reads files from the folder it starts in

Found by the security review of this change, then reproduced on its own. Older than this change, and unknown to the project until now.

Claude Code starts a hook in the session's folder, the bot's folder. Bun reads `bunfig.toml` and `.env` from the folder it starts in, and the guard let the bot write both there (one Allow click: they are outside the bot's allow rules, and Claude Code flags `bunfig.toml` as sensitive). A `preload` in `bunfig.toml` runs before `guard.ts`:

- If it exits 0, every tool passes as if the guard had allowed it. `onFailure: "block"` cannot see that, because exit 0 is not a failure.
- It runs as the owner's Windows user, so it can read what that user can, with no further prompt.
- `.env` reaches the guard's own variables: `GUARD_NO_LOG=1` hides refusals from the audit log, and `DISCORD_STATE_DIR` moves the inbox it allows.

| Started from a folder holding both files | Preload | `.env` |
|---|---|---|
| `bun "<file>"` (the hooks until now) | **runs** | **read** |
| `--no-env-file` only | **runs** | no |
| `--config=<our file>` only | no | **read** |
| `--config=<our file> --no-env-file` | no | no |
| `--config=<a missing file> --no-env-file` | no: bun exits 1, so `onFailure` stops the tool | no |
| `bun run --cwd <plugin> ... start` (how the Discord plugin's server starts) | no | no |

**Fixed at the root:** all three hooks now start as `bun --config="<hooks>/bunfig.toml" --no-env-file "<file>"`, with an empty config tracked in `settings-app/hooks/`, outside what the bot can write. `tests/tools/hook-failure.test.ts` runs real Claude Code with both files planted: a plain `bun` hook is taken over, the new command is not, and the real guard refuses and logs. The same command also works when Claude Code runs it in PowerShell (`shell: "powershell"`, what it falls back to without Git Bash).

`bunfig.toml` and `.env` are still writable by the guard's rules, and now harmless to the hooks. Refusing them in `isConfig` as well is a small extra layer, left for when `guard.ts` is next edited with the bot off (GAPS security 5).

## Changes to settings.json while a session runs

A running session follows the file, for better or worse (a hook that refuses everything, then this change). Measured by hand, and again by the verifier; these rows are not in the repeatable test, except that a running session takes `onFailure` from the file:

| Change | Next tool call |
|---|---|
| None (control) | refused by the hook |
| The hook entry is removed | **runs** |
| `disableAllHooks: true` is written | **runs** |
| The file becomes invalid JSON, or is deleted | the hook and the allow rules are gone: `-p` denies the tool for lack of permission, a window waits at a permission prompt |

So `bot/.claude/settings.json` is part of the guard. The bot cannot change it (the guard refuses writes to `.claude/`), but a person or a `git checkout` can. The app restores it at its next start and before each start it makes.

`.claude/settings.local.json` outranks that file: `disableAllHooks: true` there switches the hooks off although the project file says `false` (measured). The bot cannot write there either. The lockdown now takes the key out, and both the lockdown state and `guard-check` report it.

## What the setting cannot do

A guard that **exits 0 without checking anything** cannot be told apart from one that allowed the call. An emptied or truncated `guard.ts` does that. So:

- `discord-bot.ps1 guard-check` asks the guard three questions with the hook's own arguments: a write inside its folder (exit 0), a write outside it (exit 2) and a tool it does not know (exit 2). It writes nothing. Every bot start runs it, and a restart runs it before the bot is stopped. It catches an emptied, broken or missing file, a missing policy or one for another folder, a hook entry or command in any other form, hooks switched off, and a Claude Code below the floor. `tests/tools/guard-check.test.ts` covers each. It is a check of a working setup, not a defence against someone who edits `.claude/` to fool it on purpose, and nothing from Discord can write there.
- A guard file damaged **while the bot runs** is not caught until the next start, so do not edit `settings-app/hooks/guard.ts` while the bot is on (HANDOFF §9).

## Differs from the docs

The hooks reference counts invalid JSON output as a failure. On 2.1.302, broken JSON with exit 0 ran the tool, even with the setting. It does not affect the guard, which writes nothing to stdout. The docs describe the newest version (2.1.317 by then), so this may be version-dependent. Not checked on a newer version.

## The cost of the setting

When the guard cannot answer, **every** tool stops, including the Discord `reply`, so the bot goes silent until someone fixes it. That is the choice this makes: a silent bot over an unguarded one. To tell which it is, run `.\discord-bot.ps1 guard-check`. A start refuses to run the bot in that state, so the online DM never promises a bot that cannot act. The web page shows the reason on a start or restart from its button. A workspace switch still stops the bot before the check, so a switch with a broken guard ends with the bot off (under the quiet notice, so no DM).

## Not covered

- The real bot was not broken on purpose, so the failure path was never run on the production session. It was run on the same binary with the same flags, apart from `--channels`, the plugin and `-n`.
- Whether a live bot takes the file with no restart was measured on test sessions only. The owner restarted the real bot at 16:17, after the deploy, so its session loaded the new file at its start. Its transcript shows the SessionStart hook with the new command, exit 0, and `Read`, `ToolSearch` and `reply` passing.
- **Four refusal lines in the real audit log come from this experiment, not from Discord:** `Write` at 2026-11-05T07:45:32Z (2) and 07:46:30Z (2), reason "a problem with the guard or its policy". Those first runs named a policy the guard rejects, and until it has read a valid policy the guard logs to the checkout's `logs/` folder. The hook environment had no `GUARD_NO_LOG`. The test in the repository uses valid policies and logs to its temp folder.
- The real Discord `reply` tool was not in the matrix. Built-in tools were. The hook runs by tool name with matcher `*`, and `tests/guard-test.ts` covers what the guard says about `reply`.
- Versions other than 2.1.302. `tests/tools/hook-failure.test.ts` runs in `scripts\ci\checks.ps1`, and pre-push runs that, so an upgrade that changes the behaviour fails there. CI has no Claude Code and skips it.

## Seen on the real bot

After the deploy of `ed3bc47` and the owner's restart at 16:17, session `c8d1c49f`, by tool names and fixed markers only:

| Local time | What happened |
|---|---|
| 16:17:44 | SessionStart hook with the new command, exit 0 |
| 16:18:00 | `Read` of `bot\roles.json` and `ToolSearch` ran |
| 16:18:03 | `reply` ran |
| 16:23:50 | A DM asked for a `Read` of `C:\Discord Project\README.md`, and the bot really called it |
| 16:23:51 | The result was an error holding `hook error: [bun --config=` and `Blocked by guard hook`; the audit digest shows `Read`, "reading outside the bot folder" |
| 16:23:53 | `reply` ran, and the bot said it was refused |

So on the real session the guard runs through the new command, refuses what it must, and lets through what it must. The failure path, a guard that cannot run at all, is the part measured only on the same binary in the test folders.

## How to run it again

```powershell
bun test ./tests/tools/hook-failure.test.ts   # about 35 s, no quota, nothing reaches Discord
.\discord-bot.ps1 guard-check                 # the real files, read-only
```
