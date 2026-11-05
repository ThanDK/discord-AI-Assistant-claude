# Design: schema-driven settings, cost controls, workspaces (2026-11-04)

From the Plan subagent `a46d4c148de4d1b73`. It worked read-only and its docs checks are dated 2026-11-04.

- **Basis for ADR-002.** The owner must still approve the decisions listed at the end.
- **UNVERIFIED** marks things the agent could not confirm. Test each one before relying on it.

## Verified facts (official docs, 2026-11-04)

**zod v4**
- `z.toJSONSchema()` copies all `.meta()` fields, so custom `x-*` keys survive. It supports `{io:'input'}`.
- How `.default()` is emitted is not documented, so ship defaults separately.
- Built-in Thai locale: `z.config(th())`. Errors can be customised with `customError` or a per-schema `error`.

**CLI**
- `--settings <file|json>` sits above user/project/local and below managed settings.
- Also present: `--setting-sources`, `--mcp-config`, `--strict-mcp-config`, `-n/--name`, `--fork-session`.
- `--resume` takes an id, a name or an absolute `.jsonl` path. **An id searches every project on the machine**, so it can pick up the wrong workspace's session. `--continue` takes the latest session in the current folder.
- `--max-budget-usd` works in print mode only.
- `--restricted` (v2.1.248+) loads only managed settings plus `--settings`, removes command tools unless listed in `--tools`, confines file tools and refuses bypass.

**Settings keys**
- `permissions.disableBypassPermissionsMode`, `disableAllHooks`.
- `availableModels`, `maxEffortLevel` (the lower cap wins, v2.1.267+), `modelSettings` (per-model effort cap and auto-compact window).
- `permissions.blockWritesOutsideWorkingDirectories` (v2.1.314+).
- `cleanupPeriodDays`, `env`.
- `syncClaudeAi*:false` is honoured from local settings and from `--settings`.

**Merge and reload**
- List settings such as `permissions.allow` merge across scopes.
- The docs say permissions and hooks reload live; model and effort are read only at session start.
- Live reload is still to be verified on the installed version, so keep treating these as `bot` restart.

## Problems found in the current code

| # | Problem | Status |
|---|---|---|
| 1 | `discord-bot.ps1` passed `$Config.permissionMode` to `--permission-mode` unchecked, so a hand-edited `bypassPermissions` would go through | **fixed in the workspace pre-code commit** (fixed list in ps1) |
| 2 | `Join-Path $Root $Config.workspace` / `join(CODE_ROOT, workspace)` accepted absolute paths and `..` | **fixed**: one plain-folder rule in store.ts, guard.ts and ps1; the guard fails closed |
| 3 | The owner's `~/.claude/settings.json` (user scope) merges into the bot session, so their allow rules and hooks reach the bot | open → phase H (`--settings` + `--setting-sources`/`--restricted`) |
| 4 | Every start reuses `-n discord-coordinator`, so `--resume <name>` is ambiguous | **fixed in W2 (ROADMAP 1.4):** resume only by a session file's path inside the workspace's own project folder (`lib/botctl.ts`, `Get-LaunchSpec` in `discord-bot.ps1`) |
| 5 | The notify hook matches `startup` only; `--continue`/`--resume` fire `resume`, so no "online" DM | open; resume stays off by default (ROADMAP decisions 1.4) |
| 6 | `Start-Process` joins arguments unquoted; new path arguments must be quoted by hand and paths must not contain `"` | **handled in W2:** the folder goes as the working directory, and the one path argument (`--resume`) is quoted by hand and refused when it holds a quote or `%` |
| 7 | `restart.json` compares timestamps, so change-then-revert still shows "restart needed" | open → hashes vs `.local/launched.json` |

**UNVERIFIED**
- Whether the `--settings` file is hot-reloaded.
- Whether `--strict-mcp-config` and `--restricted` keep the Discord channel plugin working.
- The transcript JSONL format (per-turn `usage`, `<channel … user_id chat_id>` tags).
- Whether a resumed session re-reads an edited CLAUDE.md.
- Blender MCP tool names, telemetry and network behaviour.
- The current Hono and zod versions: pick at install time (OSV-clean, at least 14 days old, exact pin, lockfile).

## (a) Architecture

### Principles

1. **One schema** (zod + `.meta()`). It decides validation, defaults, Thai labels and help, widget, scope, restart class, risk, and the version used by migrations.
2. **Projection + reconcile.** Every file the bot reads is produced by a pure function of the settings:
   - workspace `settings.json`, guard policy, MCP config, launch args, `roles.json`;
   - the derived parts of `access.json`, and the managed block of CLAUDE.md.
   - One `reconcile()` writes only the files that changed. It replaces `ensureLockdown`/`syncHooks`/`syncOwners`/`applyTriggers`.
3. **One writer per file.**
   - The app owns `bot.config.json`; PowerShell stops writing it (`clientId` moves to `.local/discord-app.json`).
   - `access.json` stays the only file with two writers (GAPS #8).
4. **Secrets by reference only:** `{ "$secret": "name" }`, never a value.
5. **Fail closed.**
   - A missing or invalid guard policy blocks the call.
   - A config file newer than the code opens read-only.

### Modules

```
lib/settings/meta.ts        m() helper: title/description + x-group,x-order,x-scope,x-restart,x-risk,x-store,
                            x-widget,x-unit,x-options{label,help,cost,risk,confirm},x-confirm,x-visibleIf,
                            x-keySource,x-tightenOnly,x-since,x-locked
lib/settings/schema/*.ts    bot, workspace, permissions, hooks, mcp, access, listen, cost, notify, remote,
                            security, system, locked → index.ts: Root = z.looseObject({...}).superRefine(cross-field)
lib/settings/migrations.ts  [{to, up(raw, ctx)}]; today's migrateConfig/Triggers/ChannelModes become steps 2-4
lib/settings/stores.ts      adapters: config | access.json (documented keys only) | computed | locked
lib/settings/service.ts     read virtual doc (mtime cache), patch (field-level concurrency, risk gate), history, export/import
lib/settings/effects.ts     side effects by path (revoke sessions of removed owners, end listen windows, close empty channels)
lib/project/*.ts            claudeSettings(ws), guardPolicy(ws), mcpConfig(ws), launch(ws), roles(), accessDerived(),
                            claudeMdBlock(ws); index.ts reconcile() → {changedArtifacts, hashes}
lib/workspaces.ts           registry, path validator, templates, CLAUDE.md I/O, per-workspace state.json
lib/botctl.ts               one lifecycle controller: start/stop/restart/switch, op journal, quiet token,
                            launched snapshot, idle-reset scheduler, single-flight lock + rate limit
lib/usage.ts                audit log + transcript tail → logs/usage-YYYY-MM.jsonl, counters
lib/budgets.ts              budget evaluator + access overlay engine (mutes, owners-only audience)
lib/secrets.ts              .local/secrets/<name> (owner ACL); status only
routes/*.ts                 Hono: settings, workspaces, usage, bot, auth, legacy
hooks/guard.ts              --policy <file>; multi-root; MCP pass list; fail closed; still dependency-free
hooks/audit.ts              + workspace id, transcript_path, chat_id
hooks/notify.ts             honours the quiet token
templates/workspaces/{coordinator,blank,blender}/{workspace.json, CLAUDE.template.md}  (never named CLAUDE.md)
templates/mcp/blender.json  pinned version, tool list, default policy per tool, risk notes
public/js/core/{html,api,store,router}.js  public/js/forms/{render,widgets/*}.js  public/js/pages/*.js
```

### Data flow

```
schema ──► GET /api/schema (JSON Schema + groups + defaults + locked) ──► generic UI renderer
   │                                                                       │ PATCH {changes[{path,from,to}]}
   ▼                                                                       ▼
service: concurrency check → Root.safeParse → risk gate → stores write → effects → reconcile()
   ▼
projectors → <home>/.claude/settings(.local).json, <home>/roles.json, CLAUDE.md managed block,
             .local/workspaces/<id>/{guard.json, mcp.json, generated.json}, .local/launch.json, access.json
   ▼                                   hashes vs .local/launched.json → exact "needs restart" list
botctl → discord-bot.ps1 start (reads launch.json, re-validates) → claude.exe (cwd=home, --mcp-config, --resume <path>)
   ▼
logs/audit-*.jsonl + ~/.claude/projects/<home>/*.jsonl → usage.ts → dashboard + budgets → overlay → access.json
```

### a1. Schema format

Put `.meta()` last in each chain, because it registers that exact instance:

```ts
pollSeconds: z.int().min(3).max(30).default(3).meta(m({ title: 'ความถี่ตรวจคำสั่ง /active', description: '…',
  group: 'listen', scope: 'app', restart: 'live', risk: 'low', unit: 'วินาที' })),
maxModel: z.enum(['haiku','sonnet','opus','fable']).default('sonnet').meta(m({ title: 'โมเดลแพงสุดที่อนุญาต', …,
  restart: 'bot', risk: 'medium', options: { haiku:{label:'Haiku',cost:0.05}, sonnet:{label:'Sonnet',cost:1},
  opus:{label:'Opus',cost:2,confirm:'…'}, fable:{label:'Fable',cost:5,risk:'high',confirm:'…'} } })),
```

**Metadata contract**, checked by a `bun test` schema-lint because Bun does not type-check:
- Every leaf has a Thai `title` and `description` (`/[\u0E00-\u0E7F]/`) and valid group, scope, restart and risk.
- Every enum value has an `x-options` entry.
- The defaults parse.
- `toJSONSchema` output still contains the `x-` keys. This catches a zod upgrade that changes behaviour.

**Cross-field rules** go in `superRefine`:
- `activeDefault` ≤ `activeMax`.
- A workspace's model and effort stay within the caps.
- At least one owner.
- `activeWorkspace` exists, and no two workspaces share a home.
- A critical MCP tool may be `pass` only in an owners-only workspace.

### a2. Restart classes and risk levels

**Restart classes**
- `live`: read at use.
- `bot`: launch args, model, effort, MCP, CLAUDE.md.
- `app`: the port.
- `tunnel`: the URL changes, so owners get a DM.

The restart banner compares artifact hashes with `.local/launched.json`, which is written at each bot start, so change-then-revert leaves no banner.

**Risk levels**
- `low` / `medium`: saved directly.
- `high`: the server returns 428 with the Thai confirm texts; the client resends with confirmation tokens.
- `critical`: also needs the **local listener** (from this PC). This relies on the P3 socket split, which is now done.

### a3. Generated UI

No build step: ES modules work under the current `script-src 'self'` CSP.

**`GET /api/schema`** returns:
- `jsonSchema`: `z.toJSONSchema(Root,{io:'input',unrepresentable:'any'})`
- `defaults`
- `groups`: ordered, with Thai labels
- `locked`
- `hash`, served as an ETag

**Widgets**: `x-widget` if set, otherwise chosen by type:

| Type | Widget |
|---|---|
| boolean | toggle |
| enum | segmented control or select, with cost/risk chips |
| int | number with unit |
| string[] | list editor |
| record | table, rows from `x-keySource` (guildChannels/knownUsers/workspaces) |
| `secretRef` | status chip + "ตั้งบนคอมด้วย setup-secret.cmd" |
| `path` | path field with a server-side check |
| unknown | JSON textarea, so a new schema entry always renders |

**Every field** shows its scope, restart badge, risk badge, a reset-to-default button and a dirty marker.

**One central store** holds `base` and `draft`:
- one save bar for all unsaved changes, plus `beforeunload` (GAPS UI #1);
- actions such as start/stop/switch/approve/rotate stay hand-written components.

### a4. Concurrency, history, migrations

- **PATCH** sends `{path, from, to}` per field. The server rejects only fields whose current value ≠ `from` (409 with current values). This fixes GAPS UI #2 without whole-file ETag conflicts.
- **History**: `.local/history/` keeps the last 20 revisions, for undo.
- **Export** excludes secrets and runtime state. **Import** runs migrations, shows a diff and a dry-run, then applies (GAPS UI #3).
- **Migrations**
  - `"$schemaVersion"` is stored in the file. Without it, the version is inferred: `ownerId` → 1, no triggers → 2, no channelModes → 3, otherwise 4.
  - Back up to `.local/backups/bot.config.<ts>.v<n>.json` first.
  - A file newer than the code opens read-only; unknown keys are kept (`looseObject`).
  - **v5 only adds sections** (`app`, `listen`, `cost`, `security`, `system`, `workspaces`, `activeWorkspace`) and keeps today's top-level keys, because PowerShell reads them.
  - In W2 PowerShell switches to `launch.json`; the top-level keys become projections, and v6 drops them.

### a5. Secrets

- Bot token, OAuth secret, settings key and sessions stay where they are. The schema has only computed status fields (`tokenSet`, `secretSet`).
- An MCP env secret is `{ "$secret": "name" }`. The value lives in `.local/secrets/<name>`, set with `setup-secret.cmd <name>` (hidden `Read-Host`).
- Secrets are resolved only into `.local/workspaces/<id>/mcp.json` (passed with `--mcp-config`, outside the bot's readable area). Never into `.mcp.json` or `env`, because the Bash tool inherits `env`.
- Test: plant a fake secret in staging and assert that no API response or export contains it.

## (b) Settings taxonomy

Defaults equal today's values unless noted.

| Group / key | Type | Default | Scope | Restart | Risk |
|---|---|---|---|---|---|
| **bot** `model` | enum (cost 0.05/1/2/5) | sonnet | workspace | bot | medium (opus/fable confirm) |
| `effort` | low…max | medium | workspace | bot | medium (xhigh/max confirm) |
| `permissionMode` | manual\|dontAsk\|auto | manual | workspace | bot | auto = high (classifier uses quota) |
| `sessionName` | `^[A-Za-z0-9._-]{1,40}$` | `discord-<id>` | workspace | bot | low |
| `fallbackModel` | enum[] within cap | [] | workspace | bot | medium (**`--fallback-model` not found in CLI binary; see settings-catalogue B6**) |
| `alwaysThinking`, `env.MAX_THINKING_TOKENS`, `env.CLAUDE_CODE_MAX_OUTPUT_TOKENS` | bool/int | true/unset | workspace | bot | low (cost levers) |
| `resume.policy/maxAgeHours/maxContextTokens` | auto\|always\|never / int / int | auto/24/60000 | workspace | next start | low |
| `cleanupPeriodDays` | 1–90 | 30 | app | bot | medium (transcripts hold Discord text) |
| `autoStartBot` | bool | false | app | live | medium |
| **permissions** `presets.{git,gh,web,edit}` | allow\|ask\|deny | allow/ask/ask/allow | workspace | bot | web allow = high |
| `custom.{allow,ask,deny}` | rule[] (BROAD_RULE warning) | [] | workspace | bot | allow = high |
| `roots[]` | {path, read\|write} | [] | workspace | bot | read medium, write high |
| **hooks** `notify`, `audit` | bool | true | workspace | bot | audit off = medium |
| `guard` | locked true | — | — | — | RO |
| **mcp** `servers.<n>.enabled` | bool | false | workspace | bot | high |
| `servers.<n>.launcher/args` | uvx\|npx\|bunx\|exe, **version must be pinned** | template | workspace | bot | critical, local only |
| `servers.<n>.env.<K>` | string\|secretRef | — | workspace | bot | high |
| `servers.<n>.tools.<tool>` | {perm allow\|ask\|deny, guard block\|paths\|pass} | ask + block | workspace | bot | pass on code-exec = critical |
| **access** `dmPolicy` | allowlist\|pairing\|disabled | as now | app | live | pairing = high |
| `users.<id>.{role,dm,commands,topics}` | … | dev, dm on | user | live | dm = high (Allow button) |
| `channels.<id>.{enabled,everyone,allowFrom,mode}` | … | mention | channel | live | everyone high, listen medium |
| `delivery.{ackReaction,replyToMode,textChunkLimit,chunkMode}` | … | ''/first/2000/length | app | live | low |
| `triggers.{slash,bang,keywords≤10,custom≤10}` | … | off | app | live | medium |
| **listen** `channels.<id>.activeDefault/activeMax` | 1–480 | 15/120 | channel | live | medium |
| `listen.pollSeconds` | 3–30 | 3 | app | live | low |
| `listen.words.{active,quiet}` | string[] | [active,ฟัง]/[quiet,inactive,เงียบ] | app | live + CLAUDE.md block | low |
| `listen.feedback` | post\|reaction | post (reaction recommended) | app | live | low |
| `listen.{maxConcurrent,maxMinutesPerChannelDay,cooldownMinutes,maxPerUserDay}` | int, 0 = off | 0 | app/channel | live | medium |
| `listen.whoCanActivate` | allowed\|owners | allowed | channel | live | medium |
| **cost** `caps.maxModel/maxEffort` | enum | max(current, sonnet/medium) | app | bot → `availableModels` + `maxEffortLevel` | medium |
| `budgets.enabled` | bool | false | app | live | — |
| `budgets.perUser.{perHour,perDay}` (+ overrides) | int, 0 = off | 20/100 | user | live | low |
| `budgets.perChannel.{perHour,perDay}` | int | 60/300 | channel | live | low |
| `budgets.global.{perHour,perDay,weightedTokensPerDay}` | int | 0 | app | live | low |
| `budgets.owners` | exempt\|warn\|channels | warn | app | live | medium |
| `budgets.action/feedback` | warn\|mute\|mention-only / reaction\|none | mute/reaction | app | live | low |
| `idleReset.{minutes,minIntervalHours,onlyIfContextOver}` | int | 0 (off)/6/50000 | workspace | live | low |
| **notify** `online/offline/url` | bool | true | app | live | low |
| `notify.switch/budgetDigest` | bool / off\|daily | false/off | app | live | low |
| `notify.maxPerHour` (tighten-only) | 1–6 | 6 | app | live | low |
| **remote** `enabled/provider` | bool / quick-tunnel\|funnel | false / quick → funnel | app | tunnel | high |
| `oauthBaseUrl`, `emails≤10`, `checkSeconds` | … | unset/[]/20 | app | live/tunnel | high/high/low |
| **security** (tighten-only) `sessionTtlDays/idleTtlHours/loginLinkMinutes` | 1–7 / 1–72 / 5–15 | 7/72/15 | app | live | medium |
| `rateLimits.*` | int, max = today | today | app | live | low |
| **system** `port` | 1024–65535 | 7878 | app | app (redirects change) | high, local only |
| `scriptTimeoutSec/discordTimeoutSec/userCacheMin/stateCacheSec` | int | 60/15/10/8 | app | live | low |
| `logs.auditRetentionDays` | 0 = keep, 7–365 | 0 (90 recommended, owner decides) | app | live | medium |
| `workspacesRoot` | absolute path | `%USERPROFILE%\DiscordBotWorkspaces` | app | live | high, local only |

Implementation constants (retry counts, BOM handling, snowflake and secret regexes) are not settings. Security invariants are **locked entries**, shown read-only with the reason.

## (c) Workspaces

### Model

```ts
Workspace = { id /^[a-z0-9][a-z0-9-]{0,31}$/, label ≤40, template: coordinator|blank|blender,
  home: 'bot' (legacy, relative to ROOT) | absolute path under workspacesRoot,
  roots: [{path, access:'read'|'write', label}] ≤8, audience: 'as-configured'|'owners-only',
  bot:{model,effort,permissionMode,sessionName,resume,env,…}, permissions, hooks, mcpServers, idleReset }
activeWorkspace: id
.local/workspaces/<id>/state.json = {lastTranscript, lastSessionId, lastStartedAt, lastStoppedAt, lastContextTokens}
```

- **Migration v5** imports today's `bot/` as workspace `coordinator` (home `bot`), shown as "อยู่ใน repo" (GAPS #6), and offers a later move.
- **Pre-code already in the repo** (`workspaceProfiles()` in store.ts) reads this same shape, `workspaces.<id>.{label, home, bot.{model,effort}}`, for display only. The legacy `workspace` key is still the folder actually used.
- **Home validation.** The same test vectors run against the app and the guard copies. A home must:
  - be absolute, on a local drive, with its real path resolved through junctions;
  - not be UNC, use 8.3 names, or end in a trailing dot;
  - not equal, be inside, or contain CODE_ROOT (only `bot` is grandfathered);
  - not be inside `~/.claude`, the profile root, or a drive root;
  - not overlap another home;
  - contain no `"`.

### Files per workspace (written by projectors; the guard marks them as config)

- **`<home>/CLAUDE.md`**
  - Owners edit it in the app: up to 20 KB, scanned for secret-shaped text, saved with hash-based concurrency.
  - A generated `<!-- managed -->` block sits on top (roles.json location, /active and /quiet words).
- **`<home>/roles.json`**: projected from the users settings.
- **`<home>/.claude/settings(.local).json`**: `bot/.claude/*` gets untracked from git (GAPS UI #4).
- **`<home>/repos/`** is the only place git/gh run. Also `<home>/progress/` and `<home>/data/`.
- **`.local/workspaces/<id>/`**: `guard.json`, `mcp.json` (resolved secrets), `generated.json` (hashes, to warn about outside edits).
- **`.local/launch.json`**: active workspace only.

### settings.json build order

Same order every time; lockdown runs last so nothing can drop it.

1. `enabledPlugins` = the Discord plugin only.
2. Permissions: presets → rules + custom + MCP tool rules; `additionalDirectories` = roots + inbox.
3. Caps: `availableModels` and `maxEffortLevel`, if `claude --version` ≥ 2.1.267. Otherwise the app's validation is the only cap, and the UI says so.
4. `env`: allowlisted keys only.
5. Hooks:
   - guard (always): `bun ".../guard.ts" --policy "<ROOT>/.local/workspaces/<id>/guard.json"`
   - audit: `--ws <id>`
   - notify (optional)
6. Lockdown:
   - `disableAllHooks:false`
   - `permissions.disableBypassPermissionsMode:"disable"`
   - `blockReadsOutsideWorkingDirectories:true`
   - `blockWritesOutsideWorkingDirectories:true` (≥ 2.1.314)
   - `disableClaudeAiConnectors`, `deniedMcpServers` (claude-in-chrome)
   - `enableAllProjectMcpServers:false`
   - ALWAYS_DENY
   - local: `syncClaudeAi*:false`

**Phase H:** move to `--settings .local/workspaces/<id>/settings.json` and evaluate `--setting-sources`/`--restricted`. This stops the owner's user settings leaking in.

### Guard policy per workspace (`guard.json`)

```json
{"v":1,"workspace":"blender","home":"c:/…/blender","read":["<home>","<inbox>","d:/art/proj"],
 "write":["<home>","d:/art/proj/renders"],"repos":"<home>/repos","shellRules":[allow+ask of this workspace],
 "mcp":{"mcp__blender__get_scene_info":"pass","mcp__blender__execute_blender_code":"block"}}
```

- **The policy supplies data only.** The checks stay in code: path canonicalisation, the shell character ban, git/gh confinement, the reply secret filter, the WebFetch private-host block.
- **Hard deny roots.** The guard rejects the whole policy and blocks every call if any root equals, sits inside, or contains:
  - CODE_ROOT (except a legacy `bot` home), `.local`, `logs`, `settings-app`;
  - `~/.claude` (except the inbox), the profile root, a drive root;
  - `C:/Windows`, Program Files, AppData.
- Config protection (CLAUDE.md, `.claude/`, `.mcp.json`, `.git/`, roles.json) applies under every root.
- The MCP pass list accepts `mcp__*` names only, never built-in or Discord tools.
- No `--policy` means legacy behaviour, needed only until one restart; remove it in the next version.
- **Blender `execute_blender_code` runs arbitrary Python with full OS access** (remote code execution as the owner). Default: guard `block` + permission `deny`. `pass` is refused until an owners-only audience exists.

### Switch flow

`POST /api/workspaces/:id/activate {resume:'auto'|'fresh', force?}`: a botctl state machine journaled in `.local/botctl.json`.

1. **Preflight** (`GET …/preflight`, no side effects):
   - the schema parses, the home exists, the projector dry runs succeed (the diff is shown);
   - MCP launchers are found with `Bun.which`, and secrets are present;
   - model and effort are within the caps; the target is not already active; botctl is idle;
   - the bot is idle: last activity ≥ 20 s ago, otherwise `force` is required;
   - the UI warns that messages sent during the 15–40 s gap are not seen.
2. **Quiet on:** `.local/quiet.json {until: now+3min, op}`. `/internal/notify` and notify.ts send nothing.
3. **Stop:** `discord-bot.ps1 stop -Quiet`. Record the outgoing `lastTranscript` from the audit `transcript_path`, after checking it is under `~/.claude/projects/<encoded home>/`.
4. **Generate** the target artifacts and check the lockdown is complete. On failure: abort and roll back.
5. **Flip** `activeWorkspace` (atomic) and write `launch.json`: `{cwd, model, effort, mode, sessionName, mcpConfig, resume}`.
   - Resume choice: the stored transcript path if recent and small enough → otherwise `--continue` (per-folder) → otherwise fresh.
   - **Never resume by name or by bare id.**
6. **Start:** `discord-bot.ps1 start`.
   - PowerShell re-validates `launch.json` with fixed lists and regexes, and quotes each path argument.
   - It keeps the pid in `.local\bot.pid` and clears its temporary env.
7. **Verify:** poll `state` until running and serverUp (60 s), then write `launched.json`.
8. **Done:** quiet off, admin log entry. At most one DM, only if `notify.switch` is on (default off).

- **Failure:** roll back to the previous workspace (quiet) and show a red banner.
- **Limits:** single-flight, at most 6 operations per hour, never an automatic retry loop.
- **App crash mid-switch:** show a banner with "ทำต่อ / ย้อนกลับ". Never auto-resume.
- **Idle reset** reuses the same primitive with `fresh` + quiet.
- **Later:** Discord `/workspace` through the listen.ts poller (owners only).

## (d) Phases

Each phase is committable and testable on `tests\staging.ps1`.

| Phase | Content | Tests | Restart / DM |
|---|---|---|---|
| **P2** | Vet and install Hono + zod; move routes 1:1 (secureHeaders, csrf, bodyLimit, serveStatic); no `@hono/zod-validator` | existing suites unchanged | no |
| **S1** Schema core | meta, schema, migrations v1–v5, stores, service, `GET /api/schema`, `GET/PATCH /api/settings`; old endpoints rebuilt on the service; constants read from settings (behaviour unchanged) | `bun test`: schema-lint, defaults == today's constants, migration fixtures (idempotent, newer refused), field conflicts, risk gate; staging: real copy migrates + backup | no (`restart-check.ps1`) |
| **S2** Generated UI | split app.js; renderer, widgets, dirty store, save bar, conflict and risk dialogs, restart badges, locked panel | API additions + manual check on staging (recorded as not automated) | no |
| **S3** Projectors + guard | `lib/project/*` + reconcile; hash-based restart banner; guard `--policy`, multi-root, MCP pass list, fail closed; audit ws/transcript/chat; `disableBypassPermissionsMode`; quiet token; untrack `bot/.claude/*` | guard-test 50 → ~75 (fixtures in `tests/guard-fixtures/`); golden-file projections; change-revert leaves no banner; second review pass on the guard | **yes, once** (new hook command; quiet token first, verify with dm-peek, **ask the owner**) |
| **W1** Workspace storage/API/UI stub | registry, path validator (shared vectors with the guard), templates, CRUD (registry only), CLAUDE.md editor, preflight, Workspaces page (switch disabled) | SAFE forces workspacesRoot under staging; rejection vectors (UNC, CODE_ROOT, ~/.claude, junctions, drive roots) | no |
| **W2** botctl + switch | state machine, journal, rollback, resume; PS: `launch.json`, `-Quiet`, read-only `launch-args` (allowed in SAFE; `-LaunchFile` only when `SETTINGS_SAFE=1`); clientId → `.local/discord-app.json` | `tests\switch-test.ps1` with a dry-run executor (journal order, quiet, rollback, launch.json parsing) | production check only with owner approval: coordinator → blank → coordinator, no DM |
| **C1** Usage + dashboard | audit aggregation + transcript tail (parser self-test, banner on failure); `GET /api/usage`; inline-SVG dashboard; weights labelled "ประมาณเทียบราคา API" | sanitised fixtures (never real logs in staging) | no |
| **C2** Native caps + listen caps | `availableModels`/`maxEffortLevel` (version-gated), thinking/output env, listen caps, reaction feedback | staging + listen unit tests | restart to apply (quiet) |
| **C3** Budgets, overlays, idle reset | overlay engine (mute record saved before editing access.json, restored exactly; owners never removed; never empty a list, pause the group instead; open-to-everyone channels get channel budgets only), ⏳ feedback, owners-only audience, idle-reset scheduler | overlay unit tests incl. simulated concurrent plugin edit | no |
| **H** Hardening | `--settings`, `--setting-sources`/`--restricted`, `--strict-mcp-config` with the channel plugin, `blockWritesOutsideWorkingDirectories` | one verification restart each, recorded in VERSIONS | **yes, ask first** |

**Order:** P2 → S1 → S2 → S3 → W1 → W2 → C1 → C2 → C3. P3 is done.

**ADR-002 owner decisions**
- `workspacesRoot`
- budget defaults
- audit retention
- moving the coordinator out of the repo
- Blender MCP vetting
- idle-reset default

## (e) Risks and what stays hard-coded

### Risks and mitigations

1. **access.json has two writers, and overlays write it more.** Write only on change, re-read just before writing, write-then-rename, let reconcile re-apply. Pairing loss stays a known gap.
2. **The transcript format is internal.** Parser self-test + banner + `budgets.onUnknownUsage`.
3. **Wrong-session resume.** Resume only by transcript path, checked under the workspace's projects folder.
4. **Switch downtime or a half-done switch.** Journal, rollback, rate limit, no automatic retries.
5. **A generic widget for a dangerous setting.** Schema-lint requires a risk on every field; high needs confirmation; critical is local only.
6. **Command-line injection through generated artifacts.** Fixed regexes in TS and PS, manual quoting, no free text in command lines.
7. **MCP supply chain and arbitrary code.** Pinned versions, OSV and age vetting, per-tool guard policy, Blender exec blocked. Paid APIs (Hyper3D) are cost flags.
8. **Workspace roots can expose files.** Validator, hard deny roots, read-only by default.
9. **New dependencies (Hono, zod).** Vetting, plus the schema-lint test.
10. **Cost numbers are API-equivalent estimates;** subscription quota is not visible. There is no extra usage to set: the owner moved to Claude Max, which has no such option (2026-11-04).
11. **A bad migration.** Backups, newer-version refusal, run on the real copy in staging first.
12. **CLAUDE.md edited from the web steers the bot.** High risk; the guard still enforces the limits.
13. **Settings that can lock owners out** (port, remote off, owners). Keep their invariants; the port is local only.

### Must stay hard-coded (shown as locked entries)

- **Permission modes:** only {manual, dontAsk, auto}, checked in TS **and** PS.
  - Never `bypassPermissions`, `acceptEdits`, `plan`, `--dangerously-skip-permissions` or `--allow-dangerously-skip-permissions`.
  - `disableBypassPermissionsMode:"disable"` is always set.
- **Guard always on:** dependency-free, fails closed, and every change runs guard-test plus a second review.
  - Fixed rules: hard deny roots, config-file protection, shell character ban, git/gh only in `<home>/repos`, reply secret filter, WebFetch private-host block.
- **Lockdown:**
  - `--no-chrome`, claude-in-chrome denied, `disableClaudeAiConnectors`, `syncClaudeAi*:false`
  - `blockReadsOutsideWorkingDirectories`, token-read deny, `CLAUDE_CODE_USE_POWERSHELL_TOOL=0`
  - `disableAllHooks:false`, `enabledPlugins` = the Discord plugin only, no project `.mcp.json`
- **No arbitrary hook commands or extra plugins from the UI.**
- **Secrets:** never in schema, config, API or chat; entered only through local prompt scripts.
- **Owners:**
  - always on the DM allowlist, and at least one owner;
  - removing one revokes their sessions;
  - never leave an empty `allowFrom` (empty = everyone).
- **Auth:**
  - OAuth `identify` + PKCE S256, cookie flags, Origin and custom-header checks, Host allowlist;
  - local key only from the local socket, CSP, body limit;
  - TTLs and rate limits are tighten-only.
- **SAFE mode gates:** no Discord writes and no process control.
- **botctl:** single flight, operation rate limit, ceiling on the notify rate.
- **Regexes and rules:**
  - workspace id, session name and path rules;
  - `workspacesRoot` not inside the repo or `~/.claude`;
  - MCP edits and anything critical only from this PC.
- **Fixed values:** the invite permission integer, and model cost metadata (in code).

### Critical files

- `settings-app/lib/store.ts`
- `settings-app/hooks/guard.ts`
- `discord-bot.ps1`
- `settings-app/server.ts`
- `settings-app/public/app.js`
- `tests/guard-test.ts`
- `tests/staging.ps1`
- `hooks/audit.ts`
- `hooks/notify.ts`
- `lib/listen.ts`
