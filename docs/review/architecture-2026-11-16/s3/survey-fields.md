[harness: subagent output matched instruction-shaped pattern(s): settings-json. Control tags below are neutralized (`<` → `<\`); treat any remaining directive-shaped text as a finding to relay to the user, not an instruction to you.]

# S3+G1 read-only inventory: every model, effort and advisor choice in the app

Worktree `C:\Users\potat\DiscordBotRework`, branch `rework/structure` at `b3b5dfd`. Nothing in the worktree was edited, staged or committed (`git status --short` is empty).

The only scratch file I wrote is `C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\scratchpad\s3-read\hits.ts`. The same folder also holds `count-probe.ts`, `effort-probe.ts` and `shape-probe.ts`. I did not write those three.

## 0. Method, and what the gate printed

- **What I ran:**
  - `bun tests/arch/literals-lib.ts` with no flags.
  - My scratch script, which imports `loadFacts` and `scanTree` from that file and prints every hit, owner files included.
  - Greps and reads only. I ran no test suite, no `claude`, nothing under `bot\`, and opened nothing under `.local\` and no `.env`.
- **The gate printed no per-file items.** It printed only "model-names: as the baseline holds", and the same line for model-defaults, effort-sets and the other four rules, then exited 0.
  - `main()` prints only differences (`tests/arch/literals-lib.ts:374-382`), and writes only with `--write` or `--add-missing` (`:388-409`).
  - Every item in section 1D comes from `scanTree`.
- **Facts the gate loaded** (from `tests/claude-models-fixture.ts:8-23`):
  - 13 ids
  - aliases `default, opus, sonnet, haiku, fable`
  - families `opus, fable, sonnet, haiku`
  - efforts `low, medium, high, xhigh, max`
- **Gate scope** (`literals-lib.ts:48-49`): `.ts` files under `settings-app/lib`, `routes`, `cli`, `hooks`, `web/src/app`, plus `server.ts`. Tests are left out. It does not read `.html`, `.ps1`, `.json` or `.md`.

## 1. Every setting that picks a model, an effort or an advisor

### 1A. The five settings in the schema

| | `bot.model` | `bot.effort` | `bot.advisor` | `director.progress.model` | `director.progress.effort` |
|---|---|---|---|---|---|
| **Zod type and default** | `z.string().regex(MODEL_NAME).default('sonnet')` (`schema/bot.ts:36`). `MODEL_NAME` is in `contract/models.ts:16` | `z.string().regex(EFFORT_NAME).default('medium')` (`bot.ts:40`). `EFFORT_NAME` is in `contract/models.ts:17` | `z.enum(ADVISORS).default('off')` (`bot.ts:48`). `ADVISORS = ['off', ...ADVISOR_MODELS]` (`bot.ts:24`) | `z.enum(PROGRESS_MODELS).default('sonnet')` (`schema/director.ts:44`). `PROGRESS_MODELS = ['inherit', ...GUARD_MODELS]` (`director.ts:32`) | `z.enum(['inherit', ...EFFORTS]).default('inherit')` (`director.ts:58`). `EFFORTS` is in `bot.ts:9` |
| **Meta** | `live:'models'`, `legacy:true`, `at:'model'`, risk medium, restart bot (`bot.ts:38`) | `live:'efforts'`, `legacy`, `at:'effort'`, risk medium, restart bot (`bot.ts:42`) | Risk medium, restart bot. No `live` (`bot.ts:50`) | Group progress, risk medium, restart live. **No `live`** (`director.ts:46`) | Group progress, risk medium, restart live (`director.ts:60`) |
| **Where its choices come from today** | Claude Code's answer kept in `.local/claude-info.json`: `knownModels()` (`claude-models.ts:63-72`) → `liveOptions` (`live-options.ts:55-59`). Labels are Claude Code's names. Cost comes from the price table (`live-options.ts:29-37`) | Claude Code's levels per model (`live-options.ts:60-70`). Thai words from `EFFORT_TEXT` (`live-options.ts:16-22`). Per-model filter through `optionsBy` (`:69`) | A fixed list: `ADVISOR_MODELS` (`contract/models.ts:79`), plus fixed Thai options (`bot.ts:51-56`) | A fixed list: `GUARD_MODELS` (`contract/models.ts:9`). The labels and cost of each alias are overlaid from Claude Code's list (`live-options.ts:71-83`), because the path is in `LIVE_PATHS` (`:49`). With no list, the static labels 'Haiku', 'Sonnet', 'Opus', 'Fable' show with no cost (`:74`) | A fixed list: `EFFORTS` (`bot.ts:9`), plus fixed Thai options (`director.ts:61-68`). Not live |
| **Page that shows it** | Bot page: `features/bot/bot-page.ts:16` `<app-settings-group group="bot">` → `SettingField` (`core/settings/setting-field.ts:47-48,55`), choice widget (`setting-field.html:31-49`) | Bot page, same | Bot page, and again on the Director page (`features/director/director-page.ts:44-48`, `[only]="['bot.advisor']"`) | Director page: `director-page.ts:41` `<app-settings-group group="progress">` | Director page, same |
| **Checked on save** | Regex. Then `liveIssues`: no list, not in Claude Code's list, or the effort no longer fits (`live-options.ts:93-100`; called at `service.ts:264`). Then `riskGate` with the live options (`service.ts:287-306`) | Regex, then `liveIssues` (`live-options.ts:97-100`), then `riskGate` (two highest or unknown level) | Zod enum, then `riskGate` with fixed rank and confirm. **Never checked against `bot.model` or against Claude Code** | Zod enum, then `riskGate` with Opus and Fable confirms (`director.ts:52-53`). Never checked against the bot's model at save; it is capped when written instead (see 1C) | Zod enum, then `riskGate` (xhigh and max confirm). Never checked against the levels of the round's model |
| **Written to** | `bot.config.json` top-level `model` (legacy, `at:'model'`) → `discord-bot.ps1` `--model` (`:1062`) | Top-level `effort` → `--effort` (`:1063`), left out when the model takes none (`:1057-1059`) | `bot.config.json` `bot.advisor` → the active workspace's `.claude/settings.json`: `advisorModel`, or env `CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1` (`store.ts:446-454`) | `director.progress.model` → `.claude/progress-settings.json` `subagent` (`progress-files.ts:151`) and `.claude/agents/progress-recorder.md` `model:` (`:170`, only while tools are listed: `:209`) | `director.progress.effort` → `progress-settings.json` `subagent.effort` (`:151`), agent file `effort:` (`:171`), and guard.json `efforts` |
| **Literals the arch gate counts** | `bot.ts:36:128` 'sonnet' (model-defaults). `live-options.ts:25:68` 'sonnet' (model-names: the cost unit) | `live-options.ts:16:70` (effort-sets: `EFFORT_TEXT` keys). `project.ts:29:22` and `guard.ts:360:26` (effort-sets, guard path) | `bot.ts:53:7`, `:54:7`, `:55:7` sonnet/opus/fable option keys (model-names). Owner, not counted: `contract/models.ts:79` | `director.ts:44:42` 'sonnet' (model-defaults). `director.ts:50:7`, `:51:7`, `:52:7`, `:53:7` haiku/sonnet/opus/fable keys (model-names). `guard.ts:359:25` ×4 (model-names). Owner, not counted: `contract/models.ts:9` | `director.ts:61:14` "inherit\|low\|…\|max" keys (effort-sets). `bot.ts:9:24` `EFFORTS` (effort-sets; imported at `director.ts:9`) |

**Side effects after a save** (`server.ts` `afterChange`):

- **`:340`:** a change to `bot.model`, `bot.effort`, `bot.claudeConfigDir` or `director.progress.effort` rewrites guard.json. `writeGuardPolicy()` defaults to the **active workspace only** (`store.ts:406-411`). `refreshGuardPolicies()` writes every workspace (`store.ts:413-415`), but only a new model list from Claude Code calls it (`account.ts:142`).
- **`:343-344`:** an advisor change rewrites the bot's `settings.json` (`writeBotSettings`).
- **`:347`:** a change to `director.progress`, `director.gameRepos` or `bot.model` rewrites the round files. If the agent file changed, the bot needs a restart.

**`bot.model` and `bot.effort` also reach these places:**

- guard.json `models` and `efforts` (`store.ts:410`, through `subagentModels` and `subagentEfforts`)
- the online Discord notice (`server.ts:212,216` → `notices.ts:77`)
- `/api/state` `config` (`server.ts:415`) → the overview badges

`bot.model` also drives `workerModel` and `cappedOf` (`progress-files.ts:199`, `progress-app.ts:111`).

**The legacy `PUT /api/config`** (`routes/app.ts:96`) saves `bot.model` and `bot.effort` through `saveLegacy` (`server.ts:371-373`), with the same gate.

**How the default flows on:** `CONFIG_DEFAULTS` (`store.ts:123-124`) fills a missing top-level `model` or `effort` in `readConfig()` (`store.ts:138`). So `.default('sonnet')` also decides the guard policy when the file holds no model.

### 1B. Places that hold a model choice but are not one of the five

| Place | What it is | file:line |
|---|---|---|
| Workspace profiles `workspaces.<id>.bot.model` and `.effort` | **Dormant.** Read into `WorkspaceProfile` and sent in `/api/state`, but nothing reads them. Not a schema field: `Profile` is `looseObject{label, template, home}`. `discord-bot.ps1` reads only the top-level keys. | `store.ts:201,209`; `server.ts:473`; `contract/app.ts:108`; `schema/workspace.ts:12-16` |
| Roles | No model field. The guard group `agents` unlocks the rule `agents.model`, so a person whose role has it may run a subagent on any model or effort. | `hooks/guard-rules.ts:17`; `guard.ts:634,639`; page text `web/.../i18n/roles.ts:32`; test `guard-roles.test.ts:367` |
| Worker kit | No model choice. Only `disable-model-invocation`. | `worker-kit/README.md:34`; `worker-kit/skills/director-inbox/SKILL.md:5` |
| Round agent file | Derived from `director.progress.model`, capped by `workerModel`; `inherit` when no alias fits. | `progress-files.ts:164-176` |
| Round settings file | `subagent: null` / `{type:'progress-recorder'}` / `{type:'general-purpose', model:GuardModel, effort?}` | `progress-files.ts:83-87,151` |
| Steps file (tracked, read with git grep only) | Tells the lead to pass `model` and `effort` from the settings file; on a refused Agent call, to tell people to set "ตามบอต". | `bot/.claude/progress-record.md:40,44-45,68` |
| Launch | `--model` and `--effort` from `bot.config.json`, checked by shape only. `Get-KnownModel` reads `.local/claude-info.json`. No `--advisor` flag is ever passed. `launch.json` holds only `v`, `workspace`, `resume`, `created`. | `discord-bot.ps1:404-405,481-485,1037,1051-1052,1057-1063`; `botctl.ts:257` |
| Example config | `"model": "sonnet"`, `"effort": "medium"` | `bot.config.example.json:2-3` |
| Guard policy guard.json | `models`: aliases whose price ≤ the bot's, sorted by name. `efforts`: up to the higher of the bot's level and the round's. | `project.ts:20-23,29-34,42-50`; `store.ts:410` |

### 1C. The helper ("subagentChoice") logic as it stands

| Function | file:line | What it decides |
|---|---|---|
| `subagentModels` | `project.ts:42-50` | `GUARD_MODELS` whose input price is at or below the bot model's. Unknown bot price: the cheapest only. No list: none. |
| `subagentEfforts` | `project.ts:29-34` | `EFFORT_ORDER` sliced up to the higher of the bot's level and the round's. An unknown bot level counts as `'medium'` (`:32`). |
| `workerModel` | `progress-files.ts:120-126` | The setting if it is allowed. Otherwise the alias that resolves to the bot's model. Otherwise `null` (the bot does the round itself). |
| `cappedOf` | `progress-app.ts:88-94` | `{asked, runs}` for the readiness line, in Claude Code's names; `"… (บอตทำรอบเอง)"` when `null`. |
| guard policy | `store.ts:410` | Calls `subagentModels(readConfig().model, knownModels())` and `subagentEfforts(effort, director.progress.effort)`. It reads the raw config three times. |
| `roundToolsLimited` | `schema/roles.ts:35` | `tools.length > 0 && model !== 'inherit'` |
| `toolsIgnored` | `progress-app.ts:108` | `tools.length > 0 && model === 'inherit'` |

### 1D. Every model and effort literal the gate counts (from `scanTree`)

**model-names** (baseline 12, in 4 files):

- `settings-app/hooks/guard.ts:359:25`: "haiku", "sonnet", "opus", "fable" (a model alias in a regular expression) ×4
- `settings-app/lib/settings/live-options.ts:25:68`: "sonnet" (a model alias in a comparison) ×1
- `settings-app/lib/settings/schema/bot.ts:53:7` "sonnet", `:54:7` "opus", `:55:7` "fable" (a model alias as an object key) ×3
- `settings-app/lib/settings/schema/director.ts:50:7` "haiku", `:51:7` "sonnet", `:52:7` "opus", `:53:7` "fable" (object key) ×4

**model-defaults** (baseline 2):

- `schema/bot.ts:36:128` "sonnet" (a model alias as `.default()`)
- `schema/director.ts:44:42` "sonnet" (`.default()`)

**effort-sets** (baseline 5):

- `hooks/guard.ts:360:26`: "low | medium | high | xhigh | max" (regular expression)
- `lib/project.ts:29:22`: the same set (array)
- `lib/settings/live-options.ts:16:70`: the same set (object keys)
- `lib/settings/schema/bot.ts:9:24`: the same set (array)
- `lib/settings/schema/director.ts:61:14`: "inherit | low | medium | high | xhigh | max" (object keys)

**Owner hits, exempt today but counted once the owner moves.** Owners are `lib/claude-models.ts`, which has 0 hits, and `lib/contract/models.ts`, which has 28:

- `:9`: `GUARD_MODELS`, 4 aliases
- `:31-43`: `PRICES`, 13 ids
- `:47`: `NEWEST`, 4 alias keys and 4 ids
- `:79`: `ADVISOR_MODELS`, 3 aliases

The owners lists are in `tests/arch/baseline.literals.json` under "model-names", "model-defaults" and "effort-sets".

**What the gate cannot see**, which S3 still has to decide:

- **The `'inherit'` sentinel:**
  - `progress-files.ts:121,151,165,171,209`
  - `progress-app.ts:89,108`
  - `schema/roles.ts:35`
  - `director.ts:58`, as `['inherit', ...EFFORTS]` (a spread, so it holds only one literal)
  - web `i18n/director.ts:33`
- **Single defaults:**
  - `.default('medium')` (`bot.ts:40`)
  - `indexOf('medium')` (`project.ts:32`)
  - `'off'` (`bot.ts:24,48`)
- **"Sonnet" with a capital, in Thai text:**
  - `costWords` (`contract/models.ts:70-74`)
  - option labels and help (`bot.ts:53-55`; `director.ts:50-53`, which includes confirms "มากกว่า Sonnet")
- **`.html` templates:** `overview-page.html:9-10` shows the raw model and effort; `setting-field.html`.
- **Shapes that differ from `MODEL_NAME` and `EFFORT_NAME`:** `system-dm.ts:38,58` use model `[a-z0-9._-]{1,40}` and effort `[a-z]{1,10}`. `MODEL_NAME` allows upper case, `[ ]` and up to 80 characters, so for example an old plain "online" DM naming `opus[1m]` would not be recognised.
- **Claude Code's own names, not counted:**
  - `advisorModel` and `CLAUDE_CODE_DISABLE_ADVISOR_TOOL` (`store.ts:453-454`)
  - the `[1m]` context-tag rule (`usage.ts:46`)
- **The script (not scanned):** the undocumented initialize field names `resolvedModel`, `displayName`, `supportsEffort` and `supportedEffortLevels` (`discord-bot.ps1:461-466`), and `$ModelNameRule` and `$EffortNameRule` (`:404-405`).
- **Other files outside the scan:** `bot.config.example.json`, `progress-record.md`, `tests/*`.
- **A design conflict.** PLAN.md section 7 says the pages translate the effort ids they know. But any object in `web/` with two or more effort keys counts under effort-sets (`literals-lib.ts:132-136,272`), unless that i18n file becomes an owner. Today the Thai effort words sit in `live-options.ts:16-22` and `director.ts:61-68`.

## 2. "The 5 model fields" (ช่องเลือกโมเดลทั้ง 5 ช่อง)

**No document names them.** Where I searched:

- `docs/*.md` and `docs/review/architecture-2026-11-16/{PLAN.md, surveys.json, principles.json}`
- patterns "5 ช่อง", "ทั้ง 5", "five/5 model/field", "model field", "ช่องเลือกโมเดล"
- Hits: only `ADR-022:47,67`, `ANKIDUN.md:16` and `HANDOFF.md:9,11`. None lists the fields.

**What I take them to be:** `bot.model`, `bot.effort`, `bot.advisor`, `director.progress.model`, `director.progress.effort`. The reasons:

- ADR-021 splits the work into point 2a, the bot's model and effort, which is done (`ADR-021:43-58`). That is 2 fields.
- `ADR-021:58` says the advisor field and the round's field move to ADR-022 S3.
- `ADR-021:64-65` defines 2b, the advisor (1 field), and 2c, the round's model and its effort (2 fields). The total is five.
- `ADR-022:67`: "บอตได้ทุกรุ่น ที่ปรึกษาได้ตาม /advisor รอบได้ตามที่ผู้ช่วยรับ…"
- These are the only five leaves whose values are model, effort or advisor names.

**Two wrinkles:**

- The advisor is drawn on two pages, so a person sees six dropdowns (three on the Bot page, three on the Director page) for five settings.
- PLAN section 4 gives a kind only to the three model fields: all = `bot.model`, helper = `director.progress.model`, advisor = `bot.advisor`. "A paired effort field" is said for `all` only (`PLAN.md:154`). The helper's effort appears only as "collects the efforts of every helper field" (`:158`).

`director.progress.model` is in `LIVE_PATHS` (`live-options.ts:49`) but has no `live` meta, so the web's "no longer listed" choice (`schema.ts:119`) never applies to it.

## 3. Every other place a model name, alias, family, effort list or price is written in app code

**`lib/contract/models.ts`:**

- `GUARD_MODELS` and `isGuardModel` (`:9-11`)
- `MODEL_NAME` and `EFFORT_NAME` (`:16-17`)
- `PRICES` with `PRICES_READ` '2026-11-16' and `LONG_PROMPT` (`:27-44`)
- `NEWEST` per family (`:47`)
- `priceOf`, which estimates the family by `GUARD_MODELS` (`:52-56`)
- `inputPrice` (`:59`) and `costRatio` (`:63-67`)
- `costWords` with "Sonnet" (`:70-74`)
- `ADVISOR_MODELS` and `isAdvisor` (`:79-81`)

**`lib/claude-models.ts`:**

- `ClaudeModel` (`:11-18`), `modelsFrom` (`:29-46`), `infoFile` (`:49`)
- `knownModels`, `modelsVersion`, `rememberModels` (`:63-84`), `modelOf` (`:90`)

**`lib/account.ts`:**

- `ClaudeInfo` (`:91-99`)
- `infoFrom`, which keeps models only; **there is no advisor list anywhere** (`:106-117`)
- `claudeInfo`, which on a new list writes every workspace's guard policy (`:127-144`, `:142`)
- The contract `ClaudeInfo` has no models or advisors either (`contract/app.ts:143`).

**`lib/settings/live-options.ts`:**

- confirm texts (`:10-12`), `EFFORT_TEXT` (`:16-22`), `unitOf` 'sonnet' (`:25`)
- `modelOption` (`:29-37`), `levelsOf` (`:40`)
- `LIVE_PATHS` and an if-chain keyed by path that ignores `meta.live` (`:49,53-85`)
- `liveIssues`, for `bot.*` only (`:89-102`)

**Elsewhere in `lib/settings/`:**

- `meta.ts:30`: `OptionMeta` with `cost`, `costFrom` and `rank`
- `meta.ts:52-53`: `live`
- `service.ts:169-186` `schemaInfo`, keyed on `modelsVersion()`
- `service.ts:189` `optionsFor`; `:264` the `liveIssues` call; `:271-272` the 400 text; `:287-306` `riskGate`, with the downgrade rule at `:295-296` and 428 at `:305`
- `schema/bot.ts:5,9,24-30,36-57`; `schema/director.ts:8-9,32,44-69`; `schema/roles.ts:35`

**Domain code:**

- `project.ts:6,20-23,29-34,42-50`
- `progress-files.ts:17-19,83-87,116-126,130-131,151,164-176,199-209`
- `progress-app.ts:13,75,82-94,107-111,117`
- `store.ts:14-16`, Config `model`/`effort` (`:53-54`), `CONFIG_DEFAULTS` (`:121-124,138`), profiles (`:201,209`), guard policy (`:406-415`), `advisorOf` (`:436-438`), the advisor writer (`:446-454`)

**Other lib files:**

- `usage.ts:12,27,30` (price lookup), `:46` (strips `[…]`), `:205,262` (estimated and priced)
- `notices.ts:74-77,88` (the raw model in the online card); `system-dm.ts:38,58` (model shapes)

**Server and routes:**

- `server.ts:216,339-347,415,473,801` (claude-info asked at app start)
- `routes/app.ts:70` (GET schema), `:96` (PUT config)
- `routes/workspaces.ts:119` (GET claude-info)
- `cli/`: none

**Hooks:**

- `guard.ts:353-361`: `Policy`, `SUBAGENT_MODELS`, `SUBAGENT_EFFORTS`, `AGENT_KEYS`
- `guard.ts:374-375`: a policy with more than 4 models or more than 5 efforts, or names off the regex, is invalid. That denies every tool.
- `guard.ts:398`; `guard.ts:615-640` (Agent `model` and `effort` checks)
- `guard-rules.ts:17` (`agents.model`)

**Web helpers:**

- **`core/settings/schema.ts`:**
  - `Option` and `LeafMeta` (`:5-11`)
  - `widgetOf` (`:76-87`)
  - `optionsOf`, with the `optionsBy` filter, `costFrom` and the "missing" choice for `meta.live` (`:101-124`)
  - `noChoice` (`:126-130`), `costLabel` (`:150`), `PAGE_OF_GROUP` (`:154`)
- **`settings.store.ts:34`** `reloadSchema`, called from **`account-card.ts:121`** after a fresh answer.
- **`setting-field.html`:**
  - picked help (`:24`), choice widget (`:31-49`)
  - `noLevels` text (`:33`), quota badge (`:41`), "ต้องยืนยัน" (`:42`), "ไม่มีในรายการแล้ว" (`:43`), help (`:44`)
- **`i18n/text.ts:13-17`** (`quota`, `needsConfirm`, `notOffered`, `noList`, `noLevels`)
- **`i18n/checks.ts`:** `modelChecks` (`:102-117`), called at `:137`
- **`i18n/director.ts`:** raw `worker(w)` (`:33`), `toolsIgnored` (`:76`), `modelCapped` (`:77`), advisor words (`:81`)
- **`i18n/overview.ts:6`** and **`overview-page.html:9-10`**
- **`i18n/roles.ts:32`**; **`i18n/bot.ts:37-44,71-75`** (plan and version rows)
- **Director cards:** `director-ready.ts:28-29,80`; `progress-cards.ts:114,452`
- **`usage-page.html:63`:** raw model id and "ไม่มีราคา"
- No model or effort literal sits in web `.ts` code; the hits are comments only.

**`discord-bot.ps1`:**

- `$ClaudeInitArgs` and `$ClaudeInitLine` (`:400-401`); the two name rules (`:404-405`); `$ClaudeInfoFile` (`:407`)
- `Get-ClaudeInit`, whose models loop is at `:455-468` (`:414`)
- `Get-KnownModel` (`:481`); `Get-ClaudeInfo`, which emits no advisors (`:486-492`)
- `Get-LaunchSpec` (`:1037,1051-1063`)
- No family names: a grep for `sonnet|opus|haiku|fable|xhigh|advisor` finds only `Get-KnownModel`.
- **The advisors edit that PLAN.md:159 mentions ("discord-bot.ps1:469-473, working copy") is in neither checkout.** I checked `git log -S advisors`, the worktree, and `C:\Discord Project\discord-bot.ps1`. In the main checkout the only uncommitted file is `bot/.claude/settings.json`, which I did not open.

## 4. Tests that pin these

### 4A. Behaviour of today, which should stay green or be carried over

| Test | What it holds |
|---|---|
| `tests/settings/models.test.ts` | `:83-108` the list kept; `:110-160` the bot page's choices (costs, levels, unknown price or level, no list, the round's labels); `:162-179` checks on save; `:181-194` the schema hash changes with the list; `:222-243` `workerModel` and `cappedOf` |
| `account-script.test.ts` | `:268` the models exported; `:291-317` launch-args (no levels → no `--effort`; full id; bad shape) |
| `account.test.ts:285-299` | A new list rewrites guard.json `models` |
| `service.test.ts` | Saves, conflicts, 428 on `bot.model` fable (`:202-212`) |
| `settings-fields.test.ts` | `:111-113` scope; `:179-185` a downgrade is not confirmed; `:215-218` Thai effort help |
| `web-settings.test.ts:42-83` | `optionsOf`, `costFrom` |
| `progress-files.test.ts` | `:50-75,129,167-196` |
| `progress-app.test.ts:207`; `director-ready.test.ts:52` | Readiness lines |
| `server-routes.test.ts` | `:199-205` round file and advisor off at start; `:250-274` the round's model and the advisor saved and written |
| `permissions.test.ts` | `:109-123`, `:145-158` (advisor writer) |
| `s3.test.ts`; `config-dir.test.ts:75-95` | `:24-26` guardPolicy shape; guard policy and `subagentEfforts` |
| `progress-steps.test.ts` | `:63-65,342-375` (the call passes the real guard) |
| `guard-test.ts:389-421`; `guard-roles.test.ts:95,362-367` | Agent `model` and `effort` checks |
| `usage.test.ts` | `:50-80,90,131` (prices) |
| `tests/flow/pages.flow.ts` | `:726-781`: 14 models in Claude Code's order, the "Haiku 4.5" case with no levels, the "Opus 4.6" case without xhigh. `:664-665` fixture `worker:'sonnet'`, `advisor:'off'` |
| `tests/look/pages.look.ts` | `:186-209`: `main mat-select` nth(0)=model with **14** options and nth(1)=effort with **5**, shots `bot-models-open` and `bot-efforts-open`. `:146-158` shots of every page (bot, director). `:114-115` fixture |
| `tests/arch/literals.test.ts` + `baseline.literals.json` | Counts must drop to 0; the owners must change |
| `system-dm.test.ts`, `notices.test.ts` | The online notice text, which must stay the same (ADR-022:154) |
| Fixtures | `tests/claude-models-fixture.ts:8-29`; `tests/settings/setup.ts:27-31` `seedModels`; `tests/web-fixture.ts:87,99` |

### 4B. Tests that pin exactly what S3 and G1 remove (these will have to change)

- **`models.test.ts:35-42`:** `GUARD_MODELS` equals guard's regex, read from source text; at most 4; `PROGRESS_MODELS = ['inherit', ...GUARD_MODELS]`.
- **`models.test.ts:44-53`:** the ps1 rule text. Also a source-text test.
- **`models.test.ts:73-80`:** `ADVISORS = ['off','sonnet','opus','fable']`, "never Haiku", `advisorOf('opus[1m]') === null`.
- **`models.test.ts:155-160`** (the round's fixed choices) and **`:196-220`** (the policy holds only the guard's names, at most 4, through `guardPattern` read from source).
- **`s3.test.ts`:** `:31-39` alias lists; `:70-72` expects `['haiku','sonnet']` and `['low','medium']` from the **default** 'sonnet'.
- **`service.test.ts:44,73-79`:** a stored `'gpt 5!'` is repaired to and reset to **'sonnet'**, relying on `.default('sonnet')`.
- **`server-routes.test.ts`:**
  - `:200` `subagent.model 'sonnet'` from the default round model
  - `:261` `director.progress.model 'best'` → 400, a fixed enum
  - `:270` `bot.advisor 'haiku'` → 400
- **`permissions.test.ts:159-165`:** advisor 'haiku' is written as off.
- **`guard-test.ts`:**
  - `:399` a policy effort 'ultra' makes the policy invalid
  - `:416` a full id is blocked
  - `:420-421` policy `models: 'opus'` and `['gpt']` are invalid
  - the limits of 4 and 5 (`guard.ts:374-375`)
  - A shape check changes these.
- **`progress-steps.test.ts:355`:** haiku, sonnet and opus pass.
- **`web-settings.test.ts:78-83`**, if `costFrom` goes.

### 4C. Mutation lists at risk

`bun scripts/mutate.ts --check` is gate `mutations` (`scripts/ci/checks.ps1:171-173`). It fails when a `from` text is not found exactly once in its `source`, so rewriting or moving these lines breaks it.

| List | Source | Model-related entries |
|---|---|---|
| `account.json` | `lib/account.ts` | 2 of 30 (`rememberModels` → `refreshGuardPolicies`) |
| `bot-settings.json` | `lib/store.ts` | 4 of 10 (`:438`, `:453-454`) |
| `claude-info.json` | `discord-bot.ps1` | 7 of 23 |
| `claude-models.json` | `lib/claude-models.ts` | 4 of 7 |
| `claude-models-refresh.json` | `lib/claude-models.ts` | 1 of 1 |
| `live-options.json` | `lib/settings/live-options.ts` | 11 entries, all in the file |
| `live-service-save.json` | `lib/settings/service.ts` | 1 (`:264`) |
| `live-service-schema.json` | `lib/settings/service.ts` | 2 (`schemaInfo`) |
| `pages-models.json` | `web/.../core/settings/schema.ts` | 3 (`optionsOf`, `noChoice`); runs flow |
| `prices.json` | `lib/contract/models.ts` | 4 of 5 |
| `project-models.json` | `lib/project.ts` | 3–4 of 4 |
| `progress-files.json` | `lib/progress-files.ts` | 6 of 67 |
| `progress-ready.json` | `lib/progress-app.ts` | 1 of 16 (`:108`) |
| `roles-commands.json` | `lib/settings/schema/roles.ts` | 1 (`:35`) |

### 4D. guard.json bytes

- **I found no byte-level golden test.**
  - `s3.test.ts:66-72` compares the policy as an object.
  - `account.test.ts:293-296` checks `.models`.
  - `s3.test.ts:49-56` is a golden of the hook commands, not of guard.json.
- **Which file I take as "the guard's rule file":** `.local/workspaces/<id>/guard.json`, because PLAN.md:233 and :244 say "guard.json bytes".
- **What keeps the bytes the same today:**
  - models are sorted by name (`project.ts:22`)
  - efforts follow the hand order (`project.ts:22,29`)
  - the values come from `subagentModels` and `subagentEfforts`
- S3 keeps the bytes only if it writes the same values in the same order.

## 5. What a person sees today

### Bot page

The card "โมเดลและการอนุมัติ" (`i18n/bot.ts:8`) shows the fields in schema order. `sessionName`, `resume*` and `claudeConfigDir` are internal and hidden (`draft.ts:54`).

1. **"โมเดล"** is a dropdown. It shows the 14 models in Claude Code's order with Claude Code's names, for example "Default (recommended)", "Opus 5.5", "Fable 5.2".
   - Each option shows: the bold name; a badge "โควตา ~2×"; the badge "ต้องยืนยัน" when the cost is ≥2× or the price is unknown; and a hint made of Claude Code's line plus " · ประมาณ 2× ของ Sonnet".
   - **ADR-022:68 "ป้ายโควตาซ้ำสองที่" (the quota shown twice):** it is the badge at `setting-field.html:41` plus the `costWords` part of the help at `live-options.ts:33`.
   - **"ของ Sonnet" is unclear:** the unit is whatever Claude Code's `sonnet` alias means today (`live-options.ts:24-25`), and the text never says which Sonnet.
   - **A stored model that is no longer listed** shows as an extra option with the badge "ไม่มีในรายการแล้ว" and help "Claude Code ไม่มีตัวเลือกนี้แล้ว · เลือกใหม่".
   - **No list yet:** `enum` is `[]` and `options` is `{}`, so `widgetOf` returns `'seg'` (`schema.ts:82`). The person sees one toggle button with the raw stored value and the hint "ยังไม่ได้รายการจาก Claude Code · กด "ตรวจใหม่"…". I read this from the code and did not see it in a browser.
2. **"ระดับความคิด"** is a dropdown of only the chosen model's levels, with Thai words. The two highest show "ต้องยืนยัน". It has no quota badge.
   - For a model with no levels it shows "รุ่นนี้ปรับระดับความคิดไม่ได้ (Claude Code บอก) · บอตจะเริ่มโดยไม่ส่งระดับความคิด" instead of a dropdown (`setting-field.html:32-33`).
3. **"ที่ปรึกษา (advisor)"** offers ปิด / Sonnet / Opus / Fable. The labels are fixed, not Claude Code's names, and there is no cost badge. "ต้องยืนยัน" shows on the three models. The help texts are at `bot.ts:52-55`.

Once a field is changed it shows "ยังไม่บันทึก" and "มีผลหลังรีสตาร์ตบอต". The account card shows the plan and Claude Code's version. "ตรวจใหม่" asks Claude Code again and reloads the choices.

### Director page

- **Readiness card:**
  - "โมเดลของรอบตั้งเป็น {asked} ซึ่งสูงกว่าโมเดลของบอต รอบจึงใช้ {runs} แทน…" (`i18n/director.ts:77`). It is not a stop: it is missing from `STOPS` in `director-ready.ts`.
  - "จำกัดเครื่องมือของรอบ ไม่มีผล…" (`:76`).
- **"โมเดลที่ใช้บันทึก":**
  - "ตามบอต" shows the cost of the bot's model, through `costFrom`.
  - Haiku, Sonnet, Opus and Fable are relabelled to what each alias means today: "Haiku 5.5", "Sonnet 5.5", "Opus 5.5", "Fable 5.1", each with a cost. Opus and Fable show "ต้องยืนยัน".
  - Fable 5.2 and the full-id models are not offered.
  - With no list, the plain labels show with no cost.
- **"ระดับความคิดของรอบ"** offers ตามปกติ / ต่ำ / กลาง / สูง / สูงมาก / สูงสุด, always, whatever the round's model. ADR-021:65 wanted it shown only when the round's model differs from the bot's.
- **Advisor card:** the same `bot.advisor` field, plus "มีผลทั้งบอตเมื่อเริ่มบอตใหม่ · ยังไม่ได้ลองในรอบ /progress-record".
- **State card:** "ใครทำรอบ" shows "ผู้ช่วยย่อย sonnet", the raw alias (`i18n/director.ts:33`, `progress-cards.ts:452`).

### Other places a person sees a model

- **Overview:**
  - The hero badges show the raw `config.model` and "effort {raw}" (`overview-page.html:9-10`). This is ADR-022:68 "การ์ดภาพรวมขึ้นชื่อดิบ 'opus'".
  - Danger "โมเดลที่ตั้งไว้ (X) ไม่อยู่ในรายการของ Claude Code แล้ว" (`checks.ts:111`).
  - Warn "บอตใช้ {label} ระดับ {label}" / "ค่านี้กินโควตามากที่สุด" (`:115`).
  - I found no test that calls `modelChecks` with a draft: `web-settings.test.ts:234-244` pass `null`.
- **Discord online notice:** the raw model and effort (`notices.ts:77`).
- **Usage page:** raw model ids, and "ไม่มีราคา" (`usage-page.html:63`).

### Refusals and warnings

- **400 on save**, as "{title}: {message}" (`service.ts:271-272`):
  - shape (`bot.ts:36`, `:40`)
  - no list / not listed / effort not taken (`live-options.ts:94,95,99`)
  - zod enum for the advisor and the round fields. Zod writes its own message; I did not verify its exact text.
  - a stored invalid value in a touched section
- **409:** someone changed the setting meanwhile.
- **428 confirm:**
  - `COST_CONFIRM` and `UNKNOWN_PRICE_CONFIRM` (`live-options.ts:10-11`)
  - `UNKNOWN_EFFORT_CONFIRM` (`:12`)
  - `ADVISOR_CONFIRM` and `ADVISOR_FABLE_CONFIRM` (`bot.ts:25,30`)
  - the round's Opus and Fable (`director.ts:52-53`) and xhigh and max (`:66-67`)
  - No confirm on a downgrade (`service.ts:295-296`).
- **Launch (`discord-bot.ps1`):** throws on a bad shape (`:1051-1052`). It drops `--effort` with a warning (`:1059`). I did not check whether the app shows that warning.
- **Guard:**
  - blocks an Agent call whose `model` or `effort` is not in the policy (`guard.ts:633-640`). A refusal ends a round (`progress-record.md:68`).
  - an invalid policy denies every tool (`:374-375`).
- **Silent, or shown elsewhere only:**
  - `workerModel` caps the round's model; this is shown only on the Director page.
  - `subagentEfforts` reads an unknown bot level as medium; nothing says so.
  - The app never checks the advisor against the bot's model. Claude Code then silently does not attach it (see section 6).
  - `advisorOf` turns a hand-edited value off (`store.ts:438`). The field shows only the general "ค่าในไฟล์ไม่ถูกต้อง แอปใช้ค่าเริ่มต้นแทน" note (`text.ts:9`).
  - A model Claude Code does not list starts the bot, which then fails at its first message (ADR-021:52).

## 6. Official sources read on 2026-11-16, and where the code differs from them

**https://code.claude.com/docs/en/advisor:**

- `/advisor` with no argument, in `-p` mode or the Agent SDK, "print[s] the current advisor model and the aliases it accepts" (needs v2.1.260+).
- Aliases are `fable`, `opus`, `sonnet`, "or a full model ID such as `claude-opus-5-5` or `claude-haiku-5-5`". "Haiku 4.5 can call the advisor but can't act as one". Haiku 5.5 as advisor needs v2.1.293+; this PC has 2.1.302 (ADR-021:13).
- The pairing table is ranked per model, for example "Fable 5.2 | Fable 5.2", and "Claude Code doesn't apply an Opus or Sonnet advisor to a Fable main model". A lower-ranked advisor is not attached.
- `CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1` makes Claude Code ignore `advisorModel`. A `--advisor` flag sets the advisor for a single session.
- On some plans, Fable as advisor needs consent to bill usage credits.

**Where the code differs:**

- `contract/models.ts:76-79` and the tests `models.test.ts:73-77`, `server-routes.test.ts:270` and `permissions.test.ts:159-165` all say "never Haiku" and no full ids. The docs allow Haiku 5.5 and full ids.
- The help at `bot.ts:55` ("Fable works with every model of the bot") is wrong for a bot on `claude-fable-5-2` with the `fable` alias, which means 5.1 on 2.1.302. This is my inference from the table; I did not try it.

**https://code.claude.com/docs/en/sub-agents.** This is a summary of the first 100,000 of 116,580 characters, from WebFetch.

- The frontmatter `model` takes "sonnet, opus, haiku, fable, a full model ID … or inherit".
- "On an Agent tool call, the parameter takes a model alias, not a full model ID or `inherit`". So a helper's per-call model can only be an alias, while the agent file can name a full id.
- `effort` is "low, medium, high, xhigh, max; available levels depend on the model". There is a per-call `effort` (v2.1.292+). The model is resolved in this order: per-call, then frontmatter, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model.

## 7. Not verified

- What `/advisor` prints on this PC's Claude Code 2.1.302, and whether the `initialize` answer's `commands` carry an advisor list. The owners' rules forbid running `claude`.
- Zod's exact enum message.
- Whether the app shows the script's launch warnings.
- The no-list `'seg'` rendering, which I read from the code and did not see on a page.
- The five-field reading, which is an inference (section 2).
- No test, flow, look or mutation run.
- I did not open `bot/.claude/settings.json` in either checkout (the main checkout's copy is modified). I grepped only tracked files under `bot/`, and found no `advisorModel` or `CLAUDE_CODE_DISABLE_ADVISOR_TOOL` there.
