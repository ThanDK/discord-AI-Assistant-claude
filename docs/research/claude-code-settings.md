# Claude Code settings, flags and env vars for the Discord bot (2026-11-04)

From the claude-code-guide subagent `a3c33d774fe32a34b`. It read the official docs at code.claude.com on 2026-11-04; the sources are listed at the end.

- Anything marked **UNVERIFIED** must be tested on the installed CLI before use. Use `claude --version`, `claude --help`, `/status` and `claude doctor`.
- `--channels` and some other flags do not show in `--help`.

**Conflict:** `--fallback-model` is in the docs, but [settings-catalogue.md](settings-catalogue.md) B6 did not find it in the local binary v2.1.302. Check before use.

**Scope shorthand**

| Code | Meaning |
|---|---|
| U | `~/.claude/settings.json` |
| P | `<cwd>/.claude/settings.json` |
| L | `<cwd>/.claude/settings.local.json` (on Windows, the opened folder, not the git root) |
| M | managed settings |
| G | `~/.claude.json` (trust records, user MCP) |

Restart: **Live** = reloads during the session · **Launch** = needs a new process (every CLI flag) · **n/s** = the docs don't say; assume a restart and test.

## ⚠ Findings that change our design

1. **Hook `onFailure: "block"` (v2.1.295+).**
   - A command hook that fails can block instead of being a non-blocking error.
   - This may close GAPS security #5 (if bun is missing or crashes, the guard fails open).
   - **Verified and added on 2026-11-05:** measured on the installed 2.1.302, [hook-failure-2026-11-05.md](hook-failure-2026-11-05.md). It is on the guard entry in `HOOKS` (store.ts), so `syncHooks` keeps it.
2. **Workspace trust.** In P/L, allow rules, `additionalDirectories`, `.mcp.json` servers, env, `apiKeyHelper`, **hooks** and statusLine apply only after the folder is trusted (interactive, once). deny/ask apply immediately.
   - A new workspace folder must be trusted once, or the guard hook in its P settings won't run, and the bot may sit waiting on the trust prompt.
   - The switch flow must check trust first, or put the hooks in `--settings` (CLI scope). UNVERIFIED: whether `--settings` hooks need trust.
3. **`cleanupPeriodDays` defaults to 30.** Older transcripts are deleted silently and disappear from `/resume`. Set it explicitly per workspace (the panel design has 1–90).
4. **`permissions.disableBypassPermissionsMode: "disable"`** is a string, not a boolean. Setting it in U also locks the owner's own sessions; put it in the bot's settings (P/`--settings`).
5. **`blockReadsOutsideWorkingDirectories` / `blockWritesOutsideWorkingDirectories`** (v2.1.257+ / v2.1.314+) cover the file tools only, **not Bash, MCP or hook programs**. The guard stays necessary.
6. **Sandbox is not supported on native Windows.** `sandbox.failIfUnavailable: true` exits immediately; WSL2 is the only OS sandbox.
7. **Bash deny rules are not a security boundary.** `/usr/bin/curl` and `sh -c` get past them. A PreToolUse exit 2 blocks before rules, and a hook "allow" cannot override deny/ask.
8. **The bot cannot change its own cwd.** `/cd` is user-only and Claude can't call `Cd`, so switching workspace = stop + start in the new folder (matches the panel design).
9. **`--resume <name>` searches the current folder, then every project** (v2.1.223+). Use `--session-id <uuid>` or a transcript path. Duplicate names: UNVERIFIED.
10. **A resumed session reuses the saved system prompt** until compaction. After changing `--append-system-prompt`, use `--system-prompt-snapshot off`.
11. **Never use with the bot:** `--dangerously-skip-permissions`, `--allow-dangerously-skip-permissions`, `--dangerously-load-development-channels`, `--system-prompt` (replaces safety guidance), `--bare` / `--safe-mode` / `CLAUDE_CODE_SIMPLE` (no plugins, so no channel), `claude purge` (deletes all transcripts).

## Channels prerequisites

- **Auth:** claude.ai login or a Console API key only (`claude auth status --text`).
- **Plans:** Team/Enterprise need Channels enabled by the org. Pro/Max/Ultra have no gate.
- **Allowlist:** `--channels` accepts allowlisted plugins only (default: claude-plugins-official). Managed `allowedChannelPlugins` can replace the list.
- **Status:** research preview, so syntax and protocol may change. Events arrive only while the session is open.

## settings.json

### Merge rules

- **Precedence:** managed > `--settings` > L > P > U.
  - Scalars override.
  - Lists (`permissions.allow` …) merge across files.
  - A deny from any file beats every allow.
- P/L cannot set `defaultMode` to auto or bypass.
- `CLAUDE_CONFIG_DIR` and telemetry-export env vars in P/L are ignored.
- Settings files reload live: permissions, hooks, apiKeyHelper. Model and effort are read at start.

### Permissions

| Key | Values | Default | Scope | Restart | Bot note |
|---|---|---|---|---|---|
| `permissions.allow` | rule[] | — | U P L M, `--allowedTools` | Live | `Bash` / `Bash(*)` = every shell command; use exact or prefix rules |
| `permissions.ask` | rule[] | — | U P L M | Live | Needs someone to answer; in dontAsk it becomes deny |
| `permissions.deny` | rule[] | — | U P L M, `--disallowedTools` | Live | Strongest, all modes. A bare tool name removes the tool |
| `permissions.defaultMode` | default, acceptEdits, plan, auto, dontAsk, bypassPermissions, manual (= default) | **auto if available (v2.1.283+)**, else default | U M, `--permission-mode` | Launch | **Always pass `--permission-mode`** (we do), or the bot may start in auto |
| `permissions.disableBypassPermissionsMode` | `"disable"` | — | any | Live | Also refuses `--dangerously-skip-permissions` |
| `permissions.disableAutoMode` | `"disable"` | — | any | n/s | — |
| `permissions.additionalDirectories` | path[] | — | U P L M, `--add-dir` | Live | Widens file access; P needs trust · from P it does not count for the read limit below, from a `--settings` file it does, measured on 2.1.302 ([attachment-inbox-2026-11-10.md](attachment-inbox-2026-11-10.md)) |
| `permissions.blockReadsOutsideWorkingDirectories` | bool | — | true wins from any scope | Launch to undo | File tools only |
| `permissions.blockWritesOutsideWorkingDirectories` | bool (v2.1.314+) | — | same | Launch to undo | Not Bash, MCP or hooks |
| `allowManagedPermissionRulesOnly` | bool | false | M | n/s | — |
| `autoMode` | {environment, allow, soft_deny, hard_deny, classifyAllShell} | built-in | U M | n/s | — |
| `skipDangerousModePermissionPrompt`, `skipAutoPermissionPrompt` | bool | — | U (L) M | n/s | Don't set for the bot |

### Rule syntax

| Rule | Behaviour and caveats |
|---|---|
| `Bash(npm run build)` | Exact match |
| `Bash(npm run *)` | Prefix match; the space before `*` matters |
| Compound commands | Every part split on `&&` `\|\|` `;` `\|` `&` and newlines must match; subshells and `$( )` are checked |
| Stripped wrappers | `timeout` `time` `nice` `nohup` `stdbuf` `command` `builtin` `xargs`; **not** `npx`, `docker exec` |
| `PowerShell(...)` | Same syntax; aliases resolved, case-insensitive, AST split |
| `Read(./.env)`, `Read(//c/**/.env)` | gitignore syntax; `//` = filesystem root; Windows `C:\x` is matched as `/c/x`. A Read deny also blocks Edit/Write to that path, but not other programs reading it |
| `Write(...)`, `NotebookEdit(...)`, `Glob(...)` | **Never match**; use `Edit(...)` / `Read(...)` |
| `WebFetch(domain:x.com)`, `domain:*.x.com` | Subdomains, not the apex |
| `mcp__<server>__*` / `mcp__<server>__<tool>` / `mcp__*` | Plugin servers are `mcp__plugin_<plugin>_<server>__*`; parentheses are ignored in settings |
| `Agent(Explore)`, `Agent(model:opus)` | — |
| `Cd` | User `/cd` only |
| Evaluation | deny > ask > allow, first match wins |

### Hooks

- **Handlers:** `type` command | http | mcp_tool | prompt | agent.
- **Command handler fields:** `command`, `args` (exec form), `if` (rule syntax, tool events only), `timeout` (s), `statusMessage`, `async`, `asyncRewake`, `shell` (`"powershell"`), **`onFailure: "block"` (v2.1.295+)**, `once` (skills only).
- **Default timeouts:** 600 s for command/http/mcp_tool; 30 s for prompt and UserPromptSubmit; 60 s for agent.
- **Exit codes:**
  - 0 = pass. Plain stdout reaches the context only for UserPromptSubmit, UserPromptExpansion, SessionStart and PostModelSwitch.
  - 2 = block, with stderr as the reason.
  - Anything else = non-blocking error, unless `onFailure: "block"` is set.
- **`disableAllHooks: true`** turns off all hooks. P beats U, and `--settings` beats P/L. Managed hooks can only be disabled from M. **Our lockdown should force `disableAllHooks:false`.**

**Events**

| Event | Matcher | Can block |
|---|---|---|
| SessionStart | startup, resume, clear, compact, fork | no |
| UserPromptSubmit | — | yes (UNVERIFIED for channel messages) |
| PreToolUse | tool name | yes (exit 2) |
| PermissionRequest | tool name | via `decision` |
| PermissionDenied | tool name | no |
| PostToolUse / PostToolUseFailure | tool name | no |
| PostToolBatch | — | yes |
| Notification | type | no |
| SubagentStart | agent type | no |
| SubagentStop | agent type | yes |
| Stop | — | yes |
| StopFailure | error type | no |
| InstructionsLoaded | reason | no |
| ConfigChange | source | yes, except policy |
| FileChanged | filename | no |
| PreCompact / PostCompact | manual, auto | yes / no |
| PreModelSwitch / PostModelSwitch | model | yes / no |
| Elicitation / ElicitationResult | server | yes |
| SessionEnd | reason | no |

Others: Setup, UserPromptExpansion, MessageDisplay, TaskCreated, TaskCompleted, TeammateIdle, CwdChanged, DirectoryAdded, WorktreeCreate, WorktreeRemove.

**Matcher rules**
- `"*"`, `""` or no matcher = everything.
- Only letters, digits, `_`, `-`, space, `,` and `|` = exact names or a list (`"Edit|Write"`).
- Anything else is an unanchored JS regex: `Edit.*` also matches NotebookEdit, so use `^Edit$`.
- MCP names are `mcp__<server>__<tool>`; a bare `mcp__memory` matches nothing.
- The matcher is ignored on UserPromptSubmit, PostToolBatch, Stop, TeammateIdle, Task*, Worktree*, CwdChanged and MessageDisplay.

### MCP

| Key | Values | Default | Note |
|---|---|---|---|
| `enableAllProjectMcpServers` | bool | unset (asks per server) | U/M/`--settings` only in untrusted folders. **Force false** |
| `enabledMcpjsonServers` / `disabledMcpjsonServers` | name[] | — | disabled wins; P counts |
| `allowedMcpServers` | [{serverUrl}\|{serverCommand}\|{serverName}] | unset = all, `[]` = none | Plugin servers (Discord) must pass too; entry format UNVERIFIED |
| `deniedMcpServers` | same | — | Always wins (we deny claude-in-chrome) |
| `allowManagedMcpServersOnly`, `managedMcpServers` | M | — | — |
| `managed-mcp.json` | `C:\Program Files\ClaudeCode\` | — | **Exclusive**: would remove plugin servers and `--mcp-config` (could kill the Discord channel) |
| `.mcp.json` | `${VAR}` / `${VAR:-d}` | — | Credential vars in url/headers read as empty |
| env | `MCP_TIMEOUT` 30000, `MCP_CONNECT_TIMEOUT_MS` 5000, `MAX_MCP_OUTPUT_TOKENS` 25000, `MCP_TOOL_TIMEOUT` (~28 h, unit UNVERIFIED) | | |

### Model, effort, context (cost levers)

| Key | Values | Default | Note |
|---|---|---|---|
| `model` | alias or id | account default | `--model` > `ANTHROPIC_MODEL` > `model`. Aliases: default, best, fable, sonnet, opus, haiku, sonnet[1m], opus[1m], opusplan |
| `availableModels` | family/prefix/id[] | — | `[]` blocks named models; M wins. Also `deniedModels` (M), `availableModelsMatch`, `enforceAvailableModels` (v2.1.175+) |
| `effortLevel` | low, medium, high, xhigh (**no max in the file**) | model default | `--effort` also accepts max and `ultracode` (v2.1.203+). **`CLAUDE_CODE_EFFORT_LEVEL` env beats the flag** |
| `maxEffortLevel` | low…max | — | Lowest across scopes wins: **the cost cap** |
| `modelSettings` | per model {effortLevel, maxEffortLevel, autoCompactWindow} | — | — |
| `alwaysThinkingEnabled` | bool | — | false turns thinking off |
| `fallbackModel` | ≤3 models | — | Overload/server errors only (see the conflict at the top) |
| `autoCompactWindow` | 100k–1M or "auto" | UNVERIFIED | Also `--autocompact`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW` |
| `idleCompaction` | bool (v2.1.290+) | true | — |
| `cleanupPeriodDays` | int ≥1 | **30** | Silent transcript deletion |
| `outputStyle` | name | default | Explanatory-style output makes Discord replies longer |
| `attribution` | {commit, pr, sessionUrl} or false (v2.1.281+) | Co-Authored-By | — |

### Env block, plugins, privacy

- `env` applies to every subprocess. P/L values apply after trust; some names are ignored (listed below).
- `autoUpdatesChannel` latest|stable; `minimumVersion`. `requiredMinimumVersion` / `requiredMaximumVersion` (M) refuse to start out of range. **`autoUpdates` is not in the docs**; use `DISABLE_AUTOUPDATER`.
- `enabledPlugins` (P can override U; M false blocks install). `extraKnownMarketplaces` (P needs trust); `strictKnownMarketplaces` (M).
- `syncClaudeAiSkills` / `syncClaudeAiPlugins` false work from M, `--settings`, U and L, **not P**. We set them in L, which is correct.
- `disableClaudeAiConnectors` true works from any scope.
- `skipWebFetchPreflight`: by default WebFetch checks each first host with api.anthropic.com. `disableSideloadFlags` (M) refuses `--plugin-dir`, `--agents` and `--mcp-config`.
- **Ignored from P/L:** `CLAUDE_CONFIG_DIR` HOME TMP* XDG_* SystemRoot ComSpec ProgramData LOCALAPPDATA PATHEXT PSModulePath ProgramFiles* `CLAUDE_CODE_ENABLE_TELEMETRY` OTEL exporters `CLAUDE_CODE_OAUTH_TOKEN`.
- **Ignored from any settings file:** `CLAUDE_CODE_REMOTE`, `CLAUDE_CODE_RESTRICTED`, `CLAUDE_CODE_EVEN_MORE_DANGEROUSLY_SKIP_PERMISSIONS`, `CLAUDE_CODE_WARN_*_GIB`.

### Sandbox

Not supported on native Windows (macOS, Linux and WSL2 only). The sandbox doesn't cover Read/Edit/Write/WebFetch/WebSearch either; use permission rules for those.

## CLI flags (all Launch)

| Flag | Bot note |
|---|---|
| `--channels plugin:discord@claude-plugins-official` | research preview; not in `--help` |
| `-n/--name` | `/rename` mid-session |
| `-r/--resume [id\|name\|path.jsonl]`, `-c/--continue`, `--session-id <uuid>`, `--fork-session` | Prefer `--session-id` or the transcript path |
| `--add-dir` | **No.** It gives file access and also loads skills, commands and agents from that folder (measured on 2.1.302). The bot gets its extra folders from a `--settings` file instead ([attachment-inbox-2026-11-10.md](attachment-inbox-2026-11-10.md)). |
| `--settings <file\|json>` (≤2 MiB) | Above U/P/L; `/path` anchors at the file's folder; can't set managed/global keys |
| `--setting-sources user,project,local` | Effect on plugins enabled by P: UNVERIFIED |
| `--mcp-config`, `--strict-mcp-config` | Whether strict drops plugin servers (Discord): UNVERIFIED |
| `--permission-mode` | Always pass it; never bypassPermissions |
| `--allowedTools` / `--disallowedTools` / `--tools` | `--disallowedTools "mcp__*"` would remove Discord's reply tool |
| `--append-system-prompt[-file]` | Safer than replacing the prompt; pair with `--system-prompt-snapshot on\|off` (v2.1.257+) |
| `--autocompact <auto\|tokens>` (v2.1.221+) | — |
| `--no-chrome` | Used (beats `claudeInChromeDefaultEnabled`) |
| `--model`, `--effort` (low…max, ultracode), `--fallback-model` | — |
| print-mode only | `--max-turns`, `--max-budget-usd`, `--output-format`, `--json-schema`, `--permission-prompt-tool`, `--no-session-persistence`: **no budget flag for interactive sessions** |
| `--debug[=filter]`, `--debug-file` | — |
| `--bg` | channels support UNVERIFIED |
| `-w/--worktree` | — |
| `--bare`, `--safe-mode`, `--plugin-dir`, `--rc` | not for the bot |

**Maintenance:** `claude auth status --text`, `claude doctor`, `claude mcp list|get|reset-project-choices`, `claude plugin validate`, `claude attach|logs|stop|respawn|rm`, `claude update`, `claude install`. **`claude purge` deletes all transcripts and state.**

## Env vars that change behaviour

| Name | Default / values | Note |
|---|---|---|
| `CLAUDE_CODE_USE_POWERSHELL_TOOL` | 0/1 | With Git Bash it is on by default for claude.ai/Console. **We force 0** |
| `CLAUDE_CODE_GIT_BASH_PATH`, `CLAUDE_CODE_SHELL` | — | — |
| `BASH_DEFAULT_TIMEOUT_MS` / `BASH_MAX_TIMEOUT_MS` | 120000 / 600000 | — |
| `CLAUDE_CODE_MAX_OUTPUT_TOKENS` | default 32000 for unknown models, cap 128000 | Cost lever |
| `MAX_THINKING_TOKENS` | ≥1024, 0 = off (partly documented) | Cost lever |
| `CLAUDE_CODE_EFFORT_LEVEL` | low…max, auto | **Overrides everything**; make sure it is never set in the bot env |
| `ANTHROPIC_MODEL`, `ANTHROPIC_DEFAULT_MODEL`, `ANTHROPIC_DEFAULT_{OPUS,SONNET,HAIKU,FABLE}_MODEL` | — | — |
| `DISABLE_AUTOUPDATER` / `DISABLE_UPDATES` | 1 | — |
| `DISABLE_TELEMETRY`, `DO_NOT_TRACK`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `DISABLE_GROWTHBOOK` | — | Any non-empty value disables (even "0" for some). Effect on channels: UNVERIFIED |
| `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` | — | Strips credentials from Bash, hooks and stdio MCP env. **Check the Discord plugin still gets its token** (UNVERIFIED) |
| `CLAUDE_CODE_SKIP_PROMPT_HISTORY` | — | Disables resume |
| `DISABLE_AUTO_COMPACT` / `DISABLE_COMPACT`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `CLAUDE_CODE_DISABLE_1M_CONTEXT` | — | Context and cost |
| `CLAUDE_CODE_DISABLE_AUTO_MEMORY`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS` | — | — |
| `API_TIMEOUT_MS` | 600000 (0 = unlimited, v2.1.305+) | — |
| `CLAUDE_CODE_MAX_RETRIES` | 10 (cap 15) | — |
| `CLAUDE_CODE_TOOL_MEMORY_LIMIT` | — | Linux/WSL only |

## Windows notes

- **No sandbox.**
- **PowerShell tool:** prefers pwsh 7 and falls back to 5.1; profiles are not loaded.
- **A Bash deny rule silently disables the PowerShell tool for the whole session** when Git Bash exists.
- **Rule paths:** written as `/c/...`.
- **UNC paths:** confirmed every time and can't be a working directory.
- **L file:** lives in the opened folder.
- **Managed files:** `C:\Program Files\ClaudeCode\`.
- **Exit code 1** from grep/rg/`git diff` is not a failure.
- **Execution policy:** Claude Code uses Bypass at process level only; group policy still applies.

## Workspaces (one bot, several folders)

- **Per workspace:**
  - The cwd decides P, L, `.mcp.json`, CLAUDE.md, `.claude/skills|agents|commands`, hooks, project env, project-scoped plugins, and the default file scope.
  - `--add-dir` grants file access but does not load that folder's config.
  - `--settings` and `--mcp-config` can be generated per workspace.
  - **The first run in a new folder needs an interactive trust acceptance.**
- **Global:** U, G (trust records, user MCP), managed settings, the Discord token in `~/.claude/channels/discord/.env`, user-scope plugins.
- **Never run two processes with the same bot token** (plugin behaviour UNVERIFIED).
- **Switching:** the panel stops the process and starts it in the new folder. `/cd` (user only) would keep the conversation and load the new folder's settings, but the bot can't use it.

## UNVERIFIED list

1. `autoUpdates` key.
2. Defaults and units: autoCompactEnabled, bashOutputMaxChars, MCP_TOOL_TIMEOUT, MAX_THINKING_TOKENS, CLAUDE_STREAM_IDLE_TIMEOUT_MS, ENABLE_PROMPT_CACHING_1H, CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR.
3. `BASH_ENV`.
4. Discord plugin MCP server/tool names. Locally they are `mcp__plugin_discord_discord__*` (store.ts DISCORD_TOOLS), which answers this item.
5. Permission relay of the official plugin. The local plugin source shows it relays prompts by DM (settings-catalogue A3), which answers this item.
6. Plugin access/pairing paths. Answered locally (settings-catalogue A1).
7. `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` vs the plugin token.
8. `--strict-mcp-config` vs plugin servers.
9. `allowedMcpServers` entry for a plugin server.
10. Duplicate `-n` names; whether `--model` overrides on resume.
11. `--bg` with `--channels`; running as a Windows service.
12. `UserPromptSubmit` for channel messages.
13. Telemetry and feature-flag switches vs channels.
14. Types and defaults of the remaining keys in the docs' misc list.
15. ~~**New:** whether `onFailure: "block"` exists in v2.1.302 (grep the binary for `onFailure`).~~ It does: [hook-failure-2026-11-05.md](hook-failure-2026-11-05.md).
16. **New:** whether hooks given via `--settings` need folder trust.

## Sources

| Page | Path under code.claude.com/docs/en/ |
|---|---|
| [settings](https://code.claude.com/docs/en/settings) | `settings` |
| [settings-reference](https://code.claude.com/docs/en/settings-reference) | `settings-reference` |
| [permissions](https://code.claude.com/docs/en/permissions) | `permissions` |
| [permission-modes](https://code.claude.com/docs/en/permission-modes) | `permission-modes` |
| [hooks](https://code.claude.com/docs/en/hooks) | `hooks` |
| [cli-reference](https://code.claude.com/docs/en/cli-reference) | `cli-reference` |
| [env-vars](https://code.claude.com/docs/en/env-vars) | `env-vars` |
| [mcp](https://code.claude.com/docs/en/mcp) | `mcp` |
| [managed-mcp](https://code.claude.com/docs/en/managed-mcp) | `managed-mcp` |
| [sandboxing](https://code.claude.com/docs/en/sandboxing) | `sandboxing` |
| [tools-reference](https://code.claude.com/docs/en/tools-reference) | `tools-reference` |
| [headless](https://code.claude.com/docs/en/headless) | `headless` |
| [channels](https://code.claude.com/docs/en/channels) | `channels` |
| [channels-reference](https://code.claude.com/docs/en/channels-reference) | `channels-reference` |
| [model-config](https://code.claude.com/docs/en/model-config) | `model-config` |
| [statusline](https://code.claude.com/docs/en/statusline) | `statusline` |
