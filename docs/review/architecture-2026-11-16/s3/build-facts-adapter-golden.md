[harness: subagent output matched instruction-shaped pattern(s): settings-json. Control tags below are neutralized (`<` → `<\`); treat any remaining directive-shaped text as a finding to relay to the user, not an instruction to you.]

FACTS AGENT REPORT: S3+G1, steps 1–6, worktree C:\Users\potat\DiscordBotRework (rework/structure, based on 63a8fcc)

Nothing was committed or pushed, and nothing was sent to Discord or GitHub. The bot and the settings app were not started or stopped. I did not touch bot/CLAUDE.md, bot/.claude/*, worker-kit/, guard-rules.ts or hooks/guard.ts. I opened no .local, .env, audit log or transcript.

One index slip: I ran `git rm --cached` on settings-app/lib/claude-models.ts and then `git restore --staged` on the same file. The index is back to HEAD; only the working tree shows the deletion.

## Golden test (step 1)

**Where it is:**
- tests/settings/bot-files-golden.test.ts
- tests/settings/golden/bot-files.json (texts are keyed by sha256-12; rows of hashes; `<TEMP>` and `<ROOT>` replace the temp folders and nothing else)
- A copy taken before any other change: C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\scratchpad\bot-files.golden.63a8fcc.json

**How it was made:**
- Generated with `git diff 63a8fcc -- settings-app/lib discord-bot.ps1` empty at that moment.
- 9 tests pass. The golden is still byte-equal to the 63a8fcc copy after all my changes (checked with `cmp`).
- Green under TZ=America/New_York and TZ=Asia/Bangkok; the test sets TZ=UTC while it measures, then restores it.
- Green when run after people, roles, workspaces-w1, progress-files, workspace, server-routes and permissions tests in the same process.
- One run takes about 11–15 s.

**What it covers:**
- **guard.json** (writeGuardPolicy), 1428 cells: list / no list × the 14 fixture models + claude-made-up-9 + (missing) + '' × bot effort (each level, (missing), ultra) × director.progress.effort (inherit and each level).
- **.claude/settings.json** (writeBotSettings): list / no list × fresh file or one already holding advisorModel/env/outputStyle × advisor off, sonnet, opus, fable, `opus 5!`, (missing).
- **progress-settings.json and progress-recorder.md** (writeSettingsFiles): list / no list × bot opus, sonnet, claude-fable-5-2 × round inherit, haiku, sonnet, opus, fable, (missing) × no tools or Read+Grep × the round efforts.
- **bot.config.json** as the store writes it: once with no model, effort or round keys, once with every key.
- **launch-args**, really run in safe mode, 8 cases: two store-written configs, a file with no keys, `opus` with effort '', `default` with `high`, a model with no levels, a full id, and no list.
- **"real PC"**: opus / medium / advisor fable / round fable at medium, tools left at default []. Covers bot.config.json after the service saves director.progress.waitHours=12 with the gate on (the save succeeds today), plus guard.json, settings.json, the progress file (subagent general-purpose opus, effort medium), no agent file, and launch-args (`--model opus --effort medium`).

**Cases allowed to change** (marked in the test):
- **DECISION_1** (no-key defaults):
  - guard.json cells where the model or the effort is (missing).
  - Round files where the round model is (missing).
  - `bot.config.json | the store wrote a config with no model, effort or round key`.
  - `launch-args | the store wrote a config with no model or effort key`.
- **DECISION_3**: every guard.json cell with "no list". In write mode the test also checks that the only change is the removed `efforts` key.

**Changed cases: none yet.**

**Write mode:** `GOLDEN_WRITE=1 bun test tests/settings/bot-files-golden.test.ts`. It refuses while any unmarked case differs. I proved this by swapping the "real PC | guard.json" hash: the normal run fails naming that case, write mode refuses, and the golden was restored and `cmp`'d. The accepting path for DECISION_3 is not exercised.

## CHANGED

**New adapter files:**
- settings-app/lib/sources/claude-code/models.ts (pure; exports below).
- settings-app/lib/sources/claude-code/info.ts (the kept file .local/claude-info.json, now `{at, models, advisors}`).
- settings-app/lib/sources/anthropic-prices/prices.ts.
- settings-app/lib/claude-models.ts is deleted.

**Lib files:**
- settings-app/lib/contract/models.ts: MODEL_NAME, EFFORT_NAME, PRICES, PRICES_READ, LONG_PROMPT, NEWEST, priceOf, inputPrice and costRatio are removed. GUARD_MODELS, isGuardModel, costWords (Thai, for the settings agent), ADVISOR_MODELS and isAdvisor are left.
- settings-app/lib/contract/app.ts:
  - ClaudeInfo now declares `models` (array of {value, resolved, name, about, effort, levels}) and `advisors` ({state: known|absent|unknown, names}).
  - Usage.byModel gains `name: z.string()`.
- settings-app/lib/account.ts:
  - The ClaudeInfo type gains `advisors`.
  - infoFrom adds `advisors: answered ? advisorsFrom(raw.advisor, models) : unknownAdvisors()`.
  - claudeInfo calls `rememberModels(i.models, now, i.advisors)`.
- settings-app/lib/usage.ts:
  - Prices come from prices.ts; the cache multipliers are WRITE_5M and WRITE_1H.
  - `costOf(t, aliases = knownModels())`.
  - One `knownModels()` per report.
  - byModel rows gain `name: nameOf(model, list)` and keep `model`.
- Import re-points only: project.ts (inputPrice from prices.ts), progress-app.ts, progress-files.ts, store.ts, settings/service.ts, settings/live-options.ts (costRatio from prices.ts), settings/schema/bot.ts (name rules from sources).
- settings/schema/director.ts: `PROGRESS_MODELS` is no longer exported. Knip flagged it once models.test.ts stopped importing it.

**discord-bot.ps1:**
- Get-ClaudeInit's `$r` gains `advisor = $null`.
- If `$answer.commands -is [array]`: when the entry named exactly `advisor` is there, `{command:$true; hint:(Get-PlainLine argumentHint 200)}`; otherwise `{command:$false; hint:''}`.
- Get-ClaudeInfo emits `advisor`.
- Comments only in Get-LaunchSpec. '' or a missing effort already sends no `--effort`; the golden pins it.
- Two stale path comments fixed.
- stdin is still exactly the one INIT line (that test is green).

**Tests:**
- tests/settings/models.test.ts: the guard.ts source-text tests are removed (the old lines 35–42 and the guardPattern block); imports re-pointed.
- tests/settings/claude-code-source.test.ts is new, with 15 tests on the adapter.
- tests/settings/usage.test.ts:
  - New price rule. claude-fable-5-3 is now **$10** (fable = Fable 5.1 on the fixture), was $8.
  - No list or no alias means not priced.
  - Names per row.
- tests/settings/account.test.ts: the advisors expectation, and one new advisor test.
- tests/settings/account-script.test.ts:
  - The fake Claude Code gains `commands`, with modes ok (measured), absent, placeholder `[model|off]`, weird (an address in the hint) and old (no commands).
  - `advisor: null` is expected on the timeout, garbage, refused and failed outputs.
- tests/claude-models-fixture.ts:
  - ADVISOR_COMMAND (as measured) and KEPT_ADVISORS (`{state:'known', names:['fable','opus','sonnet']}`).
  - infoFileText seeds the advisors; standInText carries `advisor`.
- tests/look/pages.look.ts: the claude-info stub carries models and advisors. **Not run.**

**Gates and lists:**
- tests/arch/baseline.literals.json: owners are claude-code/models.ts, claude-code/info.ts and contract/models.ts (temporary), plus prices.ts for model-names.
- tests/arch/baseline.knip.json: claude-models.ts:infoFile and :standInFile removed (both are now internal).
- tests/reads.json: a row for the golden test.
- Mutation lists:
  - prices.json: the NEWEST mutant re-made, plus one new.
  - claude-models.json: source moved; the empty-list mutant moved to claude-code-info.json.
  - claude-models-refresh.json: re-made for info.ts.
  - account.json: two entries re-made, one new.
  - claude-info.json: 4 new.
  - New lists: claude-code-facts.json (13), claude-code-info.json (4), usage-cost.json (2).

## Adapter exports, for the settings and web agents

**settings-app/lib/sources/claude-code/models.ts** (pure)
- `type ClaudeModel = {value, resolved, name, about, effort: boolean, levels: string[]}`
- `MODEL_NAME`, `EFFORT_NAME`
- `DEFAULT_MODEL = 'default'` (code.claude.com/docs/en/model-config, read 2026-11-16)
- The cost-unit alias `'sonnet'` is internal; use costUnit.
- `modelsFrom(raw: unknown): ClaudeModel[]`
- `type AdvisorFacts = {state: 'known'|'absent'|'unknown'; names: string[]}`
- `unknownAdvisors(): AdvisorFacts`
- `advisorsFrom(raw: unknown, models: readonly ClaudeModel[]): AdvisorFacts`: raw is the script's `{command, hint}` or null; names never include 'off'; at most 10.
- `advisorsKept(raw: unknown, models): AdvisorFacts`
- `helperAliases(list: readonly ClaudeModel[] | null): ClaudeModel[]`: value matches /^[a-z]+$/ and resolved starts with `claude-<value>-`; on the fixture: opus, sonnet, haiku, fable, in list order.
- `levelsOf(model: ClaudeModel | undefined): string[]`
- `levelUnion(list): string[]`: an order-preserving merge, so Opus 4.6 first still gives low, medium, high, xhigh, max.
- `nameOf(id: string, list): string`: claude-opus-5-5 gives "Opus 5.5", not "Default (recommended)"; an id not in the list is returned unchanged.
- `costUnit(list): {id, name} | undefined`: on the fixture `{id:'claude-sonnet-5-5', name:'Sonnet 5.5'}`.

**settings-app/lib/sources/claude-code/info.ts**
- `standInAnswer()`
- `knownModels(): ClaudeModel[] | null`
- `knownAdvisors(): AdvisorFacts`: unknown with no list, or for an old file without advisors.
- `modelsVersion()`: the hash covers models and advisors.
- `rememberModels(models, at, advisors?): boolean`: true only when the model list is new; an advisor-only change is written and returns false; an omitted advisors argument keeps the stored facts; an empty list replaces nothing.
- `forgetModels()`, `modelOf(value)`

**settings-app/lib/sources/anthropic-prices/prices.ts**
- `type Price`, `PRICES_READ`, `LONG_PROMPT`, `WRITE_5M = 1.25`, `WRITE_1H = 2`, `PRICES`
- `type Aliases = readonly {value, resolved}[] | null`
- `priceOf(model: string, aliases: Aliases)`: the aliases argument is required.
- `inputPrice(id)`, `costRatio(id, ref)`

## RAN

- **Typecheck:** `bun run typecheck` clean.
- **Lint:** eslint on all changed files clean.
- **Targeted tests** (models, account, usage, s3, progress-files, progress-app, service, settings-fields, permissions, web-contract, config-dir, web-settings, director-ready, schema, server-routes, overview-checks, notices, system-dm, golden, claude-code-source): 548 pass, 0 fail.
- **account-script:** 31 pass.
- **tests/tools:** 142 pass.
- **tests/arch:** 73 pass, 2 fail. Both failures are guard.ts literal counts (model-names 4→0, effort-sets 1→0) from the guard agent's G1 work. Those baseline lines are left for the guard or settle agent.
- **Knip:** `bun tests/arch/knip-lib.ts` matches the baseline.
- **Mutation lists:**
  - `bun scripts/mutate.ts --check`: 84 lists, all "from" found once.
  - Mutate on prices, claude-models, claude-models-refresh, claude-code-facts, claude-code-info, usage-cost, account and claude-info: all noticed. Two misses were fixed by adding tests.
- **checks.ps1 -Gate ps1:** exit 0.
- **One real `discord-bot.ps1 claude-info`** in the worktree, to check the script change: answered, 2.1.302, 14 models, advisor `{"command":true,"hint":"[fable|opus|sonnet|off]"}`.

## NOT DONE (other agents, or not verified)

**Left to the settings, guard or web agents:**
- Deleting GUARD_MODELS, ADVISOR_MODELS, EFFORTS and EFFORT_ORDER; new schema defaults; live options by kind; the advisor and helper fields; effort-words.ts. The Thai costWords is still in settings-app/lib/contract/models.ts.
- Remove contract/models.ts from the literals owners once it is emptied.
- The usage page still renders `m.model` (usage-page.html:63); `name` is in the data only.
- The persona card removal and docs/ANKIDUN.md:9.
- Docs still cite lib/claude-models.ts.
- guard.ts:363 (guard agent's comment) cites lib/contract/models.ts for EFFORT_NAME, which now lives in sources/claude-code/models.ts.

**Not run by me:** the whole suite, flow, look, the web build, the guard gate, `bun run quick` (it would run all 102 files, because reads.json changed).

**Not verified:** the decision-3 accept path in write mode.

## DECISIONS YOU MAY OVERRULE

1. **Script output shape.** The script emits the raw hint as `advisor: {command, hint} | null`; the bracket rule lives once, in TS.
2. **`[model|off]`** reads as known with no names (only "off" is offered).
3. **An unreadable hint** (for example one holding an address) is unknown. A new good answer always replaces the stored advisor facts, so a known list can become unknown or absent.
4. **The fixture seeds advisors as known** for every settings test.
5. **`helperAliases` and `levelUnion` do not apply the guard's caps** (/^[a-z]{2,20}$/ ≤50, /^[a-z]{2,12}$/ ≤10). The guard.json writer must filter by those.
6. **`rememberModels` reads the kept file first.** A file already holding the same list now returns false even before memory was loaded.

## CONFLICTS FOR THE MAIN SESSION

- **Unmarked guard.json cells with bot effort `ultra`** (and an unlisted level in general) pin today's fallback: such a value counts as medium, giving `low, medium`. S3 forbids a fixed level and Claude Code gives no default. The settings agent can neither keep these bytes without a literal nor change them without a mark. Decide: keep a fallback (where it lives), or mark these cells under a decision.
- **Deliberately not pinned:**
  - Advisor `haiku`: off today; it would be written once reads check shape only (decision 2).
  - Bot effort `''` with the key present in guard.json: today it counts as medium.
