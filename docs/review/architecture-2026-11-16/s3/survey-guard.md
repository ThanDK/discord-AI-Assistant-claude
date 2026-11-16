# G1 read-only survey: how the guard checks model and effort names

Worktree: C:\Users\potat\DiscordBotRework, branch rework/structure, HEAD b3b5dfd. I edited, created and committed nothing there. My scratch probes are in C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\scratchpad\s3-read\ (shape-probe.ts, effort-probe.ts, count-probe.ts).

## 0. What I did and what I did not do

- **Read in full:** settings-app/hooks/guard.ts (967 lines, per ADR-022:90), tests/guard-test.ts (513 lines), settings-app/hooks/guard-rules.ts, tests/settings/guard-roles.test.ts, tests/tools/guard-check.test.ts, tests/settings/models.test.ts, tests/claude-models-fixture.ts, lib/contract/models.ts, lib/project.ts and lib/claude-models.ts. Also read: the relevant parts of store.ts, schema/bot.ts, schema/director.ts, progress-files.ts, roles/check.ts, domain/switch.ts, infra/json-file.ts, infra/paths.ts, discord-bot.ps1 (guard probes and the policy reader), scripts/ci/checks.ps1, tests/arch/literals-lib.ts and baseline.literals.json, ADR-022, PLAN.md sections 2, 4, 5 and 6, and ADR-021.
- **Not run:** I did not run guard-test.ts, guard-roles.test.ts, guard-check.test.ts or models.test.ts. They create folders under the worktree's `bot\data` and start the guard with its working folder in `bot\` (guard-test.ts:25-26, 57-70, 493; guard-roles.test.ts:18-20). That breaks both the read-only rule and the no-`bot\` rule. I did not start the real guard either.
- **What I did run:** only bun scripts in the scratch folder. They import pure files of the worktree (project.ts, contract/models.ts, claude-models-fixture.ts, guard-attack-vectors.ts). None of them reads or writes a file at import.
- **Official sources, all read 2026-11-16:**
  - https://code.claude.com/docs/en/sub-agents (read whole, in two parts)
  - https://code.claude.com/docs/en/agent-sdk/typescript (the "Tool Input Types > Agent" part, at character 200000 onward)
  - https://code.claude.com/docs/en/model-config (only the first 100,000 of 135,287 characters)
  - https://code.claude.com/docs/en/hooks (only the first 100,000 of 293,529 characters)
  - https://code.claude.com/docs/en/advisor (whole)
- **Version caveat:** the docs describe the current Claude Code. This PC runs 2.1.302 (tests/claude-models-fixture.ts:1; ADR-021:13). The docs say `fable` means Fable 5.2 from v2.1.321 on, and the fixture says `fable` means claude-fable-5-1 (fixture:14). I could not check the Agent tool's input schema of 2.1.302 itself. guard.ts:617 cites sdk-tools.d.ts 2.1.310.

## 1. Every place guard.ts deals with a model, effort, family or advisor

### 1.1 The places in guard.ts

| guard.ts | What it is | What it decides | Allows | Refuses |
|---|---|---|---|---|
| 353-357 | Comment on the `models` and `efforts` fields of the policy | Says the app writes them: the bot's model and cheaper ones, and efforts up to the bot's or the round's | – | – |
| 358 | `type Policy = {...; models: string[]; efforts: string[]; ...}` | The shape after parsing | – | – |
| **359** | `const SUBAGENT_MODELS = /^(haiku|sonnet|opus|fable)$/` | Used only at :374, to check the policy file. It is not used for the call | – | – |
| **360** | `const SUBAGENT_EFFORTS = /^(low|medium|high|xhigh|max)$/` | Used only at :375, to check the policy file | – | – |
| 361 | `AGENT_KEYS = {description, prompt, subagent_type, model, effort, run_in_background}` | Which keys an Agent or Task call may carry | These 6 keys | Any other key: block('agents.option'). The key `mode`: block('agents.mode') (:618) |
| 362 | `BUILTIN_AGENTS = {general-purpose, Explore, Plan}` | Which `subagent_type` values pass (:628-630). A custom agent's frontmatter model is never seen by the guard | The 3 built-in agents | Any other type, or one that is not a string: block('agents.type') |
| **374** | `p.models` is undefined, or an array of at most **4** strings, each matching SUBAGENT_MODELS | Whether the policy file is valid | Missing; [] up to 4 of the four names | Not a list, more than 4 entries, any other string. The result is **deny()** of the whole policy: every tool stops, Discord reply and the SAFE_TOOLS included, because readPolicy runs at :477 before the SAFE_TOOLS exit at :479. A role cannot unlock deny() |
| **375** | `p.efforts` is undefined, or an array of at most **5** strings matching SUBAGENT_EFFORTS | Same as :374 | Missing; up to 5 of the 5 levels | Same as :374, deny() of everything |
| 398 | `models: p.models ?? []`, `efforts: p.efforts ?? []` | A missing field means none | – | – |
| 487-498 | Legacy mode with no `--policy`: `policy` is null | `policy?.models ?? []` is empty. A role can exist only when the policy has `people` (:480), so nothing can be unlocked here | – | Every `model` and every `effort` |
| 612-613 | `case 'Task': case 'Agent':` | Both tool names | – | – |
| 623-624 | Background tasks | – | Bot started with CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1; `run_in_background` missing or false | Otherwise block('agents.background') |
| **633-635** | `args.model !== undefined && !(typeof args.model === 'string' && policy.models.includes(args.model))`, then block('agents.model', ...) | **The real check, made on the call.** An exact, case-sensitive match against the list the app wrote | No model (the subagent runs on the session's model), or a string listed exactly | Anything else |
| **638-640** | The same for `args.effort` against `policy.efforts`, under the same rule id 'agents.model' | The effort check on the call | No effort, or a level listed exactly | Anything else |
| 618, 629, 634, 639 | block() calls | – | – | A role whose rules include 'agents.option', 'agents.mode', 'agents.type' or 'agents.model' passes them (block() returns at :58) |

**Important, not tested today:**
- When a role unlocks `agents.model` (guard-rules.ts:17, group `agents`, risk 'medium'), block() at :634 and :639 returns. **Any** value then passes, including one that is not a string and full model ids. guard-roles.test.ts:367 pins only the unlocked `opus` case.
- :634 copies `String(args.model)` into stderr **without cutting it**. Only the audit line is cut to 500 characters, and it is JSON-encoded (:49).

**Not in guard.ts:**
- No advisor logic. I grepped for `advisor`, `famil` and `family`: no hit.
- No price table, and no family logic beyond the 4 literal aliases.
- The guard imports nothing at run time, only the type from guard-rules (:31). guard-roles.test.ts:512-515 holds it to that. guard.ts exports nothing, so **no file imports SUBAGENT_MODELS or SUBAGENT_EFFORTS.**

### 1.2 The app's copies and who imports them

| Constant | Where | Imported and used by |
|---|---|---|
| `GUARD_MODELS = ['haiku','sonnet','opus','fable']`, `GuardModel`, `isGuardModel` | contract/models.ts:9-11 | project.ts:6, used in subagentModels at :45 · schema/director.ts:8, making `PROGRESS_MODELS = ['inherit', ...GUARD_MODELS]` at :32, used at :44 as z.enum with default 'sonnet' and option keys :50-53 · progress-files.ts:18 (`GuardModel` :87, :120; `isGuardModel` :123, :126 in workerModel) · contract/models.ts itself: `NEWEST` :47 (Record&lt;GuardModel,…&gt;), `priceOf` :54 (the family guess `claude-${m}-`), `ADVISOR_MODELS ... satisfies GuardModel[]` :79 · tests/settings/models.test.ts:12, used at :38, :40, :41, :242 |
| `ADVISOR_MODELS = ['sonnet','opus','fable']`, `isAdvisor` | contract/models.ts:79-81 | schema/bot.ts:5, giving `ADVISORS = ['off', ...]` at :24, used at :48 · store.ts:16, `advisorOf` at :438 · models.test.ts:73-80 |
| `EFFORTS = ['low','medium','high','xhigh','max']` | schema/bot.ts:9 | schema/director.ts:9, for progress.effort at :58 with option keys :61-67 |
| `EFFORT_ORDER` (the same 5) | project.ts:29 | project.ts:22 (sets the order of `efforts` in guard.json) and :30-34 (subagentEfforts) |
| `subagentModels(model, list)` | project.ts:42-50 | store.ts:14, used at :410 · progress-files.ts:17, used at :122 · s3.test.ts:9, used at :33-39 · models.test.ts:18 and :25 |
| `subagentEfforts(bot, round)` | project.ts:30-34 | store.ts:14, used at :410 · config-dir.test.ts:11, used at :80-85 |
| `guardPolicy(...)` | project.ts:21-23 | store.ts:14, used at :410 · s3.test.ts:25-26 and :72 · config-dir.test.ts:76-94 |
| `MODEL_NAME`, `EFFORT_NAME` (shape rules) | contract/models.ts:16-17 | claude-models.ts:20-21, used at :33, :35 and :38 · schema/bot.ts:36 and :40 · discord-bot.ps1 `$ModelNameRule` and `$EffortNameRule`, held to these by models.test.ts:44-53 |

**store.ts does not import GUARD_MODELS** (grep: no hit). It reaches the four names only through `subagentModels` (store.ts:410).

**Counted by the arch gate** (tests/arch/baseline.literals.json; owners claude-models.ts and contract/models.ts):

| Rule | Files and counts |
|---|---|
| model-names (12) | guard.ts 4 (the regex at :359) · live-options.ts 1 (`m.value === 'sonnet'`, :25) · schema/bot.ts 3 (:53-55) · schema/director.ts 4 |
| effort-sets (5) | guard.ts 1 (:360) · project.ts 1 (:29) · live-options.ts 1 · schema/bot.ts 1 (:9) · schema/director.ts 1 |
| model-defaults (2) | schema/bot.ts:36 `.default('sonnet')` · schema/director.ts:44 |

The gate fails on a count that differs in either direction (literals-lib.ts header). So the commit that changes guard.ts:359-360 must also take guard.ts out of `counts` in that same commit.

## 2. guard-rules.ts, guard.json, and what "the guard's rule file stays unchanged" means

### 2.1 guard-rules.ts

- **Content:** no model, effort or advisor content at all. `GUARD_GROUPS` (:11-22) puts the model and effort refusals under the group `agents` (:17): `['agents.option','agents.background','agents.type','agents.model']`. Then `SHELL_LIKE_TOOLS` (:27) and the derived `GROUP_IDS` and `RULE_IDS` (:32-33).
- **Importers:**
  - guard.ts:31 (type only)
  - lib/roles/check.ts:7
  - tests/settings/guard-roles.test.ts:9
  - lib/contract/roles.ts and the web pages (PLAN:271; ADR-022:123)
- **G1 needs no new rule id:** 'agents.model' already covers both model and effort (:634, :639). Adding a group or rule would make every stored Admin role invalid. schema/roles.ts:87 requires Admin to hold every group, and parseRoleDefs (:99-102) then falls back to BUILTIN_ROLES, which resets every custom role (PLAN:111). **So guard-rules.ts must stay byte-equal in G1 too.**

### 2.2 The per-workspace policy, guard.json

| | Where | What |
|---|---|---|
| Path | store.ts:398 | `LOCAL_DIR/workspaces/<id>/guard.json`, with `LOCAL_DIR = ROOT/.local` (infra/paths.ts:24) |
| Builder | project.ts:21-23 `guardPolicy` | Keys in this order: `v:1, home, logs, tools (deduped, sorted), models (deduped, **sorted alphabetically**), memory?, configDir?, people?, efforts? (only when not empty, ordered by EFFORT_ORDER)` |
| Writer | store.ts:406-411 `writeGuardPolicy` | models = `subagentModels(readConfig().model, knownModels())`; efforts = `subagentEfforts(readConfig().effort, director.progress.effort)` |
| Byte format | infra/json-file.ts:36-58 | `JSON.stringify(data, null, 2) + '\n'`, written to a temp file, fsync, then rename |
| Who writes it | – | store.ts:414 refreshGuardPolicies, :504 ensureLockdown (called at every app start, server.ts:84), :579 syncHooks · server.ts:340 (after bot.model, bot.effort, bot.claudeConfigDir or director.progress.effort changes) · account.ts:141 (a new list from Claude Code) · botctl.ts:425 and :528 · memory.ts:252 and :271 · workspaces.ts:139 |
| Reader: guard | guard.ts:368-399 `readPolicy` | Through `--policy <file>`, which is in the hook command (project.ts:66) |
| Other readers | – | discord-bot.ps1:1119-1140 (`people` only) · domain/switch.ts:40 (`home` only) · roles/check.ts:61 (runs the real guard against it) |

**Exact shape for models and efforts.**
- `"models"` is always present. It may be [] (no list from Claude Code), and is otherwise a sorted subset of the four aliases.
- With today's code, `"efforts"` is always present: subagentEfforts never returns [] (project.ts:31-33). Even with no Claude Code list it gives at least `["low"]`, and `["low","medium"]` for the default 'medium'.

An example of the bytes, from the inputs of s3.test.ts:72:

```
{
  "v": 1,
  "home": "<root>\\bot",
  "logs": "<root>\\logs",
  "tools": [],
  "models": [
    "haiku",
    "sonnet"
  ],
  "efforts": [
    "low",
    "medium"
  ]
}
```

The file ends with "\n".

### 2.3 Which file "ไฟล์กติกาของ guard ไม่เปลี่ยน" means

- **guard.json.** PLAN.md:231-233 lists what every stage keeps: "guard.json bytes stay identical (golden test)". PLAN.md:244 makes "guard.json bytes equal" the done-when of S3. The list at ADR-022:154 matches PLAN:231-236 item for item (bot.config.json keys, guard rule file, slash JSON, notice words), so "ไฟล์กติกาของ guard" there is guard.json.
- **A tension inside the ADR.** ADR-022:154 says the rule file stays unchanged "(ยกเว้น G1, G2)", which allows G1 to change it. ADR-022:47 makes "ไฟล์กติกาของ guard ไม่เปลี่ยน" the done-when of the combined S3+G1. Read together: guard.ts changes in G1, but **for S3+G1 the guard.json the app writes must be byte-identical.**
- **The other reading.** The phrase could also be read as guard-rules.ts, whose own header calls it "The guard's rule catalog". It has no model or effort content, and must not change anyway (2.1). So both readings hold if both files are proven equal.

### 2.4 How a test can prove the bytes are equal

- **What exists does not prove it.** s3.test.ts:19 and :72, config-dir.test.ts:76-94, account.test.ts:294-297 and models.test.ts:205-218 all compare **parsed** JSON with `toEqual`. That ignores key order, indentation and the final newline. A refactor into domain/guard-policy could reorder keys, drop the `.sort()`, or reorder efforts, and every one of these tests would still pass.
- **A golden test for guard.json.** Add one in tests/settings (safe mode, through setup.ts):
  1. Seed Claude Code's list with `seedModels()` (models.test.ts:30-32 shows the pattern), plus a "no list" case with `forgetModels()` and the info file removed.
  2. Build a matrix: every fixture bot model, plus 'claude-made-up-9', undefined and ''. Bot effort: each level, missing, and 'turbo'. director.progress.effort: inherit and each level. Memory record: none and a hash. configDir: '' and a path. people: none and compiled.
  3. For each input, call `writeGuardPolicy(id, home)` and compare `readFileSync(guardPolicyFile(id))` as a Buffer against golden text files.
  4. Make the goldens with the unchanged b3b5dfd code, in the first commit of the stage, before anything changes. To keep the bytes stable, use fixed folders, or replace only the temp-root string with a placeholder before comparing. The placeholder still checks key order, indentation, array order and the newline.
- **guard-rules.ts.** `git diff --exit-code b3b5dfd -- settings-app/hooks/guard-rules.ts` in CI, or a git blob-hash comparison. Avoid a raw-bytes hash: a CRLF checkout (ADR-022:134) changes the bytes on disk.

### 2.5 Probe results: can the lists come from Claude Code and keep the same bytes?

**Models: yes.**
- My proposed helper rule takes the listed values that equal the family word of the model each one means today: `value === /^claude-([a-z]+)-/.exec(resolved)[1]`. From the fixture it gives exactly opus, sonnet, haiku and fable. It drops default (which means claude-opus-5-5), every full id, and so best, opusplan and the [1m] forms too.
- Through the same price rule as project.ts:42-50, after the `.sort()` of project.ts:22, the derived lists equal today's for **19 of 19** bot models tried: every fixture value, 'claude-made-up-9', undefined, '', 'opus --x', 'Opus'. With no list it gives [], as today.

**Efforts, ordered by each bot model's own levels: no.**
- 97 of 686 cases differ: claude-haiku-4-5-20251001 (no levels) 49, claude-opus-4-6 24 and claude-sonnet-4-6 24 (no xhigh).

**Efforts, ordered by every level Claude Code lists, first-seen order** (low, medium, high, xhigh, max): **686 of 686 equal.**

**The no-list case breaks byte equality.**
- Today efforts are written even when Claude Code never answered, because EFFORT_ORDER is fixed: `["low","medium"]` for the default.
- An order taken from Claude Code's list is empty with no list, so the `efforts` key disappears (project.ts:22), and the bytes change.
- The same happens with a list that lacks 'medium' and a bot effort that is no level: `lv.indexOf('medium') = -1`, so [].
- **S3 has to decide one of these explicitly:**
  - (a) Accept the change. "No list, no efforts" matches project.ts:39-41: "A name is never let through on a guess".
  - (b) Keep a stated fallback, which is a fixed value and goes against the owner's order.

## 3. What "check model names by shape instead of 4 names" means concretely

### 3.1 What the Agent tool's `model` can hold, per the official docs

- **AgentInput** (agent-sdk/typescript, "Tool Input Types > Agent"):
  ```ts
  model?: "sonnet" | "opus" | "haiku" | "fable";
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  ```
  The same type has `subagent_type?: string`, `run_in_background?: boolean`, `name`, `team_name` (deprecated, ignored), `mode` (deprecated, ignored from v2.1.212) and `isolation?: "worktree" | "remote"`. `Task` is still accepted as a name for `Agent`.
- **sub-agents doc, "Choose a model":** "On an Agent tool call, the parameter takes a model alias, not a full model ID or `inherit`." The per-invocation parameter comes first in the model order, ahead of the frontmatter `model` field, then CLAUDE_CODE_SUBAGENT_MODEL, then the main model. The per-invocation `effort` parameter needs v2.1.292 or later.
- **Frontmatter `model`, which the guard never sees:** sonnet, opus, haiku, fable, a full id, or inherit. The project's own agent file is written by the app (progress-files.ts:161-175) into `.claude/`, where the bot cannot write (guard.ts:501-505). Using it needs `agents.type` unlocked (:628-630).
- **model-config also lists** default ("Not itself a model alias"), best (= opus), sonnet[1m], opus[1m] and opusplan. Nothing says the Agent call takes these. Unverified on 2.1.302.

**Result:** today, Claude Code itself takes only the four family aliases on an Agent call. "By shape" therefore widens nothing Claude Code accepts. What it does is take the list of names out of guard.ts (the 4 at :359 and :374, the 5 at :360 and :375). After that, the app can derive the list from Claude Code's facts, and a fifth family that Claude Code adds can reach the bot without reopening the guard.

### 3.2 What G1 changes, and what must stay

- **Change:**
  - guard.ts:359 and :374: replace the alias list and the cap `> 4` (a hidden "4 names").
  - guard.ts:360 and :375: replace the level list and the cap `> 5`.
- **Keep exactly:**
  - The exact, case-sensitive `includes` at :633 and :638. **That is the policy part**, "never dearer than the bot". The guard cannot do it itself: it has no price table and imports nothing (R8). The app works it out by price (project.ts:42-50, and later `subagentChoice`, PLAN:157), and the guard enforces the list exactly.
  - Fail-closed deny() of the whole policy on a bad entry (:378).
  - Rule id 'agents.model'.
  - Every message text.

### 3.3 Candidate shape rules for the policy file

| Candidate | Rule for `models` entries / `efforts` entries | Accepts | Refuses | Note |
|---|---|---|---|---|
| **A (recommended)** | Alias shape `^[a-z]{2,20}$`, cap about 50 (claude-models.ts:32) / `EFFORT_NAME` `^[a-z]{2,12}$`, cap 10 (claude-models.ts:35) | haiku, sonnet, opus, fable, a future family word. Also default, inherit, best, opusplan, gpt (harmless, see below) | Opus, SONNET, opus[1m], every claude-… id, '', ' opus', 'opus ', 'opus\n', fullwidth ｏｐｕｓ, NUL, 1 letter, 21 or more letters | Matches what the Agent tool takes. A full id can never be used on an Agent call, so the guard can refuse it in the policy. The regex holds no model name, so the arch count is 0 |
| B | `MODEL_NAME` `^[A-Za-z0-9][A-Za-z0-9._[\]-]{0,79}$` (contract/models.ts:16), the rule surveys.json:2373 and PLAN:254 point at | Everything A accepts, plus full ids, `opus[1m]`, upper case, 1 character | '', spaces, control characters, '--…' | One rule for every model name, but it lets the policy hold values the Agent tool cannot take. Still safe, because of the exact match |
| C | Any string up to 80 characters, no control characters | Almost anything | Control characters | Weakest; not recommended |

**Probe of A, MODEL_NAME and EFFORT_NAME** (scratch shape-probe.ts). JavaScript `$` without the m flag does not match before a final "\n", so 'opus\n' is refused. PowerShell's `$` would match there, which is why discord-bot.ps1 uses `\z` (models.test.ts:47-48).

**Pinned cases that flip under A or B** (they pin the 4-name behaviour on purpose; G1 must replace them):

| Case | Today | Under A or B |
|---|---|---|
| guard-test.ts:421 `policy models unknown name` (`['gpt']`) | block | allow ('gpt' fits the shape) |
| guard-test.ts:399 `policy with a made-up effort` (`['low','ultra']`) | block | allow ('ultra' fits EFFORT_NAME) |
| guard-test.ts:416 full id, policy without it | block | **block** (exact match) |
| guard-test.ts:409-415 and :392-398, :400, :420 | – | **unchanged** |

Replace the two flipped cases with shape violations that keep the fail-closed behaviour pinned, for example `['Opus']`, `['opus[1m]']`, `['claude-opus-5-5']` (A only), `['']`, `['op us']`, a string with NUL, 51 entries, and an 11-letter or 13-character effort.

**Tests that read the guard's source text break as soon as :359 changes:**
- models.test.ts:36-41 parses `const SUBAGENT_MODELS = /^(...)$/` and expects `GUARD` to contain `'p.models.length > 4'`.
- models.test.ts:197 builds a regex from the same text at describe time. A null match throws, so the whole file fails to load.
- PLAN:206 says vector mirror tests replace these.

### 3.4 The app side that pairs with A

- **Helper list:** Claude Code's entries whose `value` equals the family word of their own `resolved` id. This is Claude Code's own data, with no name written in the code, and it matches the docs' "a model family alias, opus, sonnet, haiku, or fable".
- **Filter before writing:** the app must also drop anything the guard's shape refuses. Otherwise one odd new alias makes the guard deny the whole policy, and the bot stops every tool.
- **Hold the two sides together:** a vector test that runs the **real** guard against policies the app wrote (the mirrors gate, PLAN:189 and :206). Today's text-regex test (models.test.ts:36) cannot survive G1.

### 3.5 What must stay refused after G1

- A model or effort that is not a string. Today a role unlock passes it (see 5.1). Pinned at guard-test.ts:398 and :415.
- Any value not exactly in the policy list: other case (:397, :410), a full id (:416), a dearer alias (:411, :412), any model with a policy that has no `models` (:413), any model with no policy (:414), effort above the list (:396), any effort with no policy (:393).
- A policy with a malformed `models` or `efforts`. This denies everything (:420, :400) and must stay fail-closed for shape violations.
- `mode` (shell.any group), `isolation`, team keys and unknown keys (:385-386, :401-403); background (:390-391, :417-419); non-built-in types (:404-406).
- The legacy no-policy path: no models and no efforts.

## 4. The tests that pin model behaviour, and how they run

### 4.1 Where the cases are

| File:line | What it pins |
|---|---|
| guard-test.ts:383-386 | Agent and Task allowed; `isolation` refused |
| guard-test.ts:390-391 | Background tasks must be off |
| guard-test.ts:392-400 | Effort: refused with no policy list, the listed level passes, above the list, case, not a string, the policy's made-up level (:399), efforts not a list (:400) |
| guard-test.ts:401-408 | mode, team, unknown key (`Model`), plugin type, custom type, type not a string, Explore, Plan |
| guard-test.ts:409-416 | Model: listed, case, dearer opus, dearer fable, policy without models, no policy, not a string, full id |
| guard-test.ts:417-419 | Background flags |
| guard-test.ts:420-421 | Policy `models` not a list, and 'gpt' |
| guard-test.ts:36 | The default test policy has no `models` or `efforts` |
| guard-attack-vectors.ts | No model or effort case (grep) |
| guard-roles.test.ts:362-368 | `dearer model, group` (opus with `agents` unlocked → allow, :367); mode needs shell.any (:368-369). Its policy has `models: ['sonnet']` (:95) |
| guard-roles.test.ts:493-515 | Catalog: every block() names a rule id from guard-rules.ts; every rule is used; 10 groups; imports only `node:` |
| tests/tools/guard-check.test.ts | **No model case.** Policies are written with `models: []` (:59, :230). The start check's three probes (write inside → 0, write outside → 2, unknown tool → 2; see discord-bot.ps1:927-933) **never exercise models**, so a broken model check would pass a bot start |
| tests/tools/hook-failure.test.ts:87 | Real Claude Code against a policy with `models: []`; the subagent case is at :113-122 |
| tests/settings/rights-check.test.ts:38, :111 | Policies with `models: ['sonnet']` |
| tests/settings/models.test.ts:34-42, :195-219 | Text parse of guard.ts (breaks under G1); subagentModels results |
| tests/settings/s3.test.ts:25-39, :72 · config-dir.test.ts:76-94 · account.test.ts:294-297 | The policy builder and its inputs (parsed-JSON `toEqual` only) |
| tests/arch/baseline.literals.json | guard.ts model-names 4 and effort-sets 1; these must reach 0 in the same commit |
| tests/mutations/*.json | No list targets hooks/guard.ts (grep) |

### 4.2 How they run

- **`bun run guard` does not exist.** The root package.json:5-17 has no `guard` script, and settings-app/package.json has no scripts.
- **The guard gate:** `scripts\ci\checks.ps1 -Gate guard` runs `@{ Id = 'guard'; Wave = 1; ... Run = { bun tests/guard-test.ts } }` (checks.ps1:78). Without `-Gate`, it is one gate in wave 1 of the full run. The same command is in docs/TESTING.md:16.
- **How guard-test.ts works:**
  - Each case is its own start of `bun settings-app/hooks/guard.ts [--policy file]`, with JSON on stdin (`tool_name`, `tool_input`, `cwd`).
  - The process runs in `bot\` with `GUARD_NO_LOG=1` and `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`, plus each case's own environment changes (:488-494).
  - Cases run several at a time through tests/pool.ts.
  - Exit 2 means block, exit 0 means allow (:505).
  - It prints only the failures and `pass: N / M`, all lines with `--all` or GUARD_TEST_ALL=1 (:499-512), and exits 1 on any failure.
- **The case count:** 364 literal cases plus 133 from attackVectors() = **497**, counted statically in count-probe.ts. That matches guard-test.ts:486 and tests/reads.json:33. **tests/coverage.json:21 says 490, which is out of date.**
- **`bun run test`** (`bun test ./tests/`) runs only `*.test.ts` files. guard-test.ts is not one, so it runs only through the guard gate.
- **The other two gates:** guard-roles.test.ts, models.test.ts, s3.test.ts, config-dir.test.ts and rights-check.test.ts run in the `settings` gate (checks.ps1:126-129, `bun test ./tests/settings/`). guard-check.test.ts and hook-failure.test.ts run in the `tools` gate (checks.ps1:133).

## 5. Risks, the safest rule, and what a running bot does

### 5.1 What an attacker-controlled model string could do

The bot writes its own Agent and Task calls, and a Discord message can steer it.

- **If G1 turned the call check into a shape check** (a "loose" G1 that drops the `includes` at :633 and :638):
  - The bot could hand work to opus or fable, or set effort `max`, on any subagent, spending the shared subscription quota (the guard.ts:614 comment).
  - Under the MODEL_NAME shape, full ids like `claude-fable-5` would pass the guard too. Claude Code's enum should refuse them, but that is not verified on 2.1.302, and the guard should not depend on it.
  - **Rule: the shape is only for the policy file. The call needs an exact match.**
- **The policy file itself is out of the attacker's reach.**
  - Its folder is in the protected read and write lists (guard.ts:521-524, `dirname` of the `--policy` file).
  - A home that overlaps the policy's folder is refused (:387-392).
  - So the shape rule in readPolicy guards only against a damaged or hand-edited file. Only the settings app, or Admin, writes it.
- **The model string never reaches a shell or a file in the guard.** It is only compared, and Claude Code consumes it. There is no command or argument injection through the guard.
- **Text that comes back:** :634 and :639 copy the raw string, uncut, into stderr, and Claude sees it. That is the bot's own text, so it adds nothing an attacker can do. The audit line is JSON-encoded and cut to 500 characters (:49), so a log line cannot be forged.
- **Today's gap when a role unlocks `agents.model`:** :633-640 pass anything, including a non-string, an array, or a full id. Claude Code's enum is then the only check.
- **Drift outside the guard:**
  - An alias's meaning moves with Claude Code releases (fable 5.1 to 5.2; model-config doc).
  - It can also move through `ANTHROPIC_DEFAULT_*_MODEL`. I found neither that nor `CLAUDE_CODE_SUBAGENT_MODEL` or `CLAUDE_CODE_EFFORT_LEVEL` in child-env.json or discord-bot.ps1.
  - The policy is recomputed only when the app gets a new list (account.ts:141) and at app start (server.ts:84 → store.ts:504).
- **Advisor cost is not capped by the guard.** "Subagents inherit the configured advisor and apply the same pairing check against their own model" (advisor doc). The advisor "runs server-side ... as a server tool". The doc does not say whether PreToolUse fires for it, and guard.ts has no branch for it. Not verified.
- **Claude Code's own model allowlist:** `availableModels` does cover "the Agent tool's `model` parameter" (model-config doc). But it lives in managed or policy settings and applies machine-wide, which would also restrict the owner's own sessions. A blocked model falls back instead of failing. It is defence in depth at best.

### 5.2 The safest rule I can propose

This sketch is for illustration only. I changed nothing.

```ts
// readPolicy (replaces :359-360 and the caps at :374-375; neither regex holds a model name)
const ALIAS = /^[a-z]{2,20}$/   // a family alias: what the Agent tool's `model` takes (AgentInput, sub-agents doc)
const LEVEL = /^[a-z]{2,12}$/   // the app's EFFORT_NAME (contract/models.ts:17), held to it by a vector test
...(p.models !== undefined && (!Array.isArray(p.models) || p.models.length > 50 || !p.models.every(m => typeof m === 'string' && ALIAS.test(m))))
...(p.efforts !== undefined && (!Array.isArray(p.efforts) || p.efforts.length > 10 || !p.efforts.every(e => typeof e === 'string' && LEVEL.test(e))))
// Task/Agent call: the shape refuses for everyone (deny), and the list is the policy part (block, unlockable as today)
if (args.model !== undefined) {
  if (typeof args.model !== 'string' || !ALIAS.test(args.model)) deny(`subagent model ${JSON.stringify(String(args.model).slice(0, 40))} is not a model alias`)
  if (!(policy?.models ?? []).includes(args.model)) block('agents.model', /* message as today */)
}
// effort: the same with LEVEL and policy.efforts
```

**Why this is the safest form:**
- The exact match keeps the "never dearer than the bot" rule.
- The shape refusal on the call closes today's gap where an unlocked role passes anything. It costs nothing legitimate, because Claude Code's own enum accepts only these shapes. It is a behaviour change for role holders; add guard-roles cases for it.
- No rule id is added, so guard-rules.ts stays byte-equal.
- guard.ts holds no model name or effort level, so the arch counts go to 0.
- Every policy today's app writes is still accepted, so guard.json stays byte-equal.
- The caps 50 and 10 are limits of the guard's own, not facts about Claude Code. They mirror claude-models.ts:32 and :35. Hold them with a mirror test.

### 5.3 What happens to a running bot when guard.ts changes on disk

- **No long-lived guard.** Each tool call starts a new `bun --config=".../hooks/bunfig.toml" --no-env-file ".../hooks/guard.ts" --policy "..."` (project.ts:60-66; hook entry store.ts:391: PreToolUse, matcher `*`, onFailure `block`). So **the next tool call after a change runs the new code, with no restart.**
- **Which guard.ts runs.** The hook path is `HOOKS_DIR` (infra/paths.ts:26, :59-61): the data checkout's `settings-app/hooks` when a release is installed. Editing the worktree therefore never touches the running bot; only deploying into the data checkout does (PLAN:229; ADR-022:135).
- **During the copy:**
  - A half-written file is a syntax error. Bun exits 1, and `onFailure: block` refuses the tool (hooks doc: with "block", a failure does what exit code 2 does).
  - **An emptied file exits 0 and allows everything** (guard-check.test.ts:217-220).
  - That is why the bot must be off during G1 (ADR-022:47; PLAN:254; ADR-021:66).
- **guard.json is read on every call**, so a rewrite is live (store.ts:412 comment).
- **Hook entries:** "Direct edits to hooks in settings files are normally picked up automatically by the file watcher" (hooks doc). G1 should not change the entry or the command.
- **Deploy order.** The old guard refuses a fifth name and more than 4 models (:374). With guard.json byte-equal and the new rule accepting a superset of the old one, old guard plus new policy and new guard plus old policy both work, so the order does not matter. If S3 ever writes something new before the new guard is deployed, every tool stops.
- **Restart needed:**
  1. Stop the bot.
  2. Deploy guard.ts and the app together.
  3. Restart the settings app. Its lib code loads once (ADR-022:135), and its start rewrites every guard.json (server.ts:84 → store.ts:504).
  4. Start the bot **once** through tests\detached.ps1 (PLAN:244 and the owner's rule).
  
  The bot restart is for S3's launch-time changes (effort in launch.json, advisor), not for guard.ts itself. `discord-bot.ps1 start` runs Assert-GuardReady (guard-check.test.ts:78-91), but its probes do not touch models. **Run `bun tests/guard-test.ts` against the deployed tree before the start.**

## 6. Not verified, said plainly

- I ran none of the suites; the counts and expected results here are from reading.
- The Agent tool's enum, and whether `best`, `opusplan` or `[1m]` work on an Agent call in 2.1.302: not verified. The docs read are for the current Claude Code.
- I read only part of model-config and hooks (both pages were cut off at 100,000 characters). The CLAUDE_CODE_SUBAGENT_MODEL section and PreToolUse input details beyond the Bash example were not read.
- Whether PreToolUse fires for the advisor server tool: not stated in the docs.
- Whether Claude Code checks the Agent input against its enum before or after PreToolUse hooks: not verified.
- The bot's current bot.config.json model and effort: not read. Which branch of the efforts no-list decision (2.5) affects the real bot is unknown.
