SETTINGS AGENT REPORT: S3+G1 settings and domain. Worktree C:\Users\potat\DiscordBotRework, branch rework/structure, based on 63a8fcc.

**Summary.** The five fields (bot.model, bot.effort, bot.advisor, director.progress.model, director.progress.effort) now get every choice from Claude Code's answer. The owner's four decisions are in place, the required real-PC test is green, and the golden test is green.

**What I did not do:**
- I committed and pushed nothing, and sent nothing to Discord or GitHub.
- I did not start or stop the bot or the settings app, and I did not run `claude`.
- I opened no .local, .env, token, audit log or transcript.
- These are untouched: bot/CLAUDE.md, bot/.claude/*, worker-kit/, hooks/guard.ts. settings-app/hooks/guard-rules.ts is still byte-equal to 63a8fcc (I checked with git diff).

Every file I edited kept its line endings: all CRLF, no mixed file. I made new files CRLF, as the facts agent's are. The only test-time folder, bot/data/guard-shapes-<pid>, is removed after its run.

## The one open conflict (please decide)

The task's rule "an unknown or '' bot level contributes nothing (no 'medium' guess)" changes 32 guard.json cells that no owner decision covers.

- **Which cells:** with a list, every bot model × effort 'ultra' × round 'inherit' or 'low'.
- **Before:** ['low','medium'].
- **Now:** none for round 'inherit', ['low'] for round 'low'.
- **How I let them change:** I added a third mark to tests/settings/bot-files-golden.test.ts, `S3_UNLISTED_LEVEL`. It is labelled "S3 task rule (not an owner decision)". Its check, `onlyEffortsFewer`, accepts only the same guard.json with fewer efforts, which must be the first ones of the old list.
- **What this contradicts:** "make the golden show exactly the two deliberate changes".
- **If you overrule:** keeping the old bytes needs a fallback level somewhere, which "no fixed values" forbids. Otherwise mark these cells under an owner decision.

## CHANGED

### lib (domain)

**settings-app/lib/project.ts**
- New `subagentChoice(setting, botModel, list) -> { allowed, runsOn, capped }`, the one rule for the round.
  - `allowed`: Claude Code's family aliases (adapter `helperAliases`) that fit the guard's shape and have a known price, priced at or below the bot's model. A bot model of unknown price allows the cheapest only. With no list, none. The order is Claude Code's list order (before, it was haiku, sonnet, opus, fable).
  - `runsOn`: the setting if it is allowed, else the allowed alias that resolves to the bot's model, else null.
  - `capped`: true when the setting is not 'inherit' and is not run as asked.
- `subagentEfforts(bot, round, list)`: the ordered `levelUnion(list)`, filtered by the guard's level shape and cut to 10, then sliced up to the higher rank of the bot's level and the round's. An unknown or '' level adds nothing. No list gives [].
- `guardPolicy()`: models are filtered by the alias shape (deduped, sorted, cut to 50); efforts are filtered by the level shape (deduped, kept in the given order, cut to 10).
- Deleted: `subagentModels`, `EFFORT_ORDER`, and the import of `GUARD_MODELS`.

**settings-app/lib/contract/guard-shapes.ts** (new)
- Holds `SUBAGENT_ALIAS` (/^[a-z]{2,20}$/), `MAX_SUBAGENT_ALIASES` (50), `SUBAGENT_LEVEL` (/^[a-z]{2,12}$/) and `MAX_SUBAGENT_LEVELS` (10).
- It imports nothing.

**settings-app/lib/contract/models.ts**: deleted. GUARD_MODELS, isGuardModel, GuardModel, costWords, ADVISOR_MODELS, AdvisorId and isAdvisor are gone, none moved; costWords was rewritten in live-options.ts.

**settings-app/lib/store.ts**
- `writeGuardPolicy` reads the config once and writes models from `subagentChoice(round.model, config.model, list).allowed` and efforts from `subagentEfforts(config.effort, round.effort, list)`.
- `advisorOf` checks shape only: a string, not 'off', matching MODEL_NAME. So 'haiku' or a full id is now written as advisorModel, and a bad shape is off.
- The CONFIG_DEFAULTS comment is updated. Its values follow the schema.

**settings-app/lib/progress-files.ts**
- `workerModel` is deleted. settingsFileOf and agentFileOf use `subagentChoice(...).runsOn`.
- `ProgressSettingsFile.subagent.model` is now a string.

**settings-app/lib/progress-app.ts**
- `cappedOf` is kept as presentation over `subagentChoice` (names through the adapter's `nameOf`).
- New `workerName` in the answer: Claude Code's name for the alias the last round's general-purpose worker ran on, else null.

**settings-app/lib/contract/app.ts**: `ProgressState.workerName: text` (string, nullable, optional).

**settings-app/lib/notices.ts**: the online card's description is `${model} · effort ${effort} · โหมด ${mode}` exactly as today when an effort is set, and `${model} · โหมด ${mode}` when the effort is ''.
- I checked system-dm.ts first. Cards are judged by footer and content only (judgeCard).
- TEXT.online (system-dm.ts:38) is used only to recognise old plain DMs and was not changed. Line :58 is the OLD list, also not changed.

**settings-app/lib/account.ts**: one comment updated.

**settings-app/lib/sources/claude-code/info.ts**: removed the `modelOf` export, which became unused (knip flagged it).

### lib/settings

**meta.ts**
- `live?: LiveMeta`, where LiveMeta is `{ kind:'model', use:'all'|'helper'|'advisor' } | { kind:'effort', of: <path> }`.
- `visibleWhen?: { path, differsFrom }`.
- `OptionMeta.means?: string`.

**effort-words.ts** (new owner file): `effortWords(level)` over a private EFFORT_WORDS table, which holds the same Thai words as before.

**live-options.ts** (rewritten)
- `liveOptions(leaf)` is keyed by meta.live, not LIVE_PATHS (deleted).
- `liveIssues(changed, values: Settings)` is generic by kind.
- `costWords(ratio, unitName)` gives 'ประมาณ 2× ของ Sonnet 5.5', 'กินโควตาเท่า …' or 'ยังไม่รู้ราคา'.
- Confirm texts are per kind. The advisor confirm states the rule and a general usage-credit note, and names no model.
- Reasons are 'แพงกว่าโมเดลของบอต (<name of the model the bot's value means>)', or an unknown-price reason.

**schema/bot.ts**
- `model`: shape MODEL_NAME, `.default(DEFAULT_MODEL)`, live {model, all}.
- `effort`: '' or EFFORT_NAME, default '', live {effort, of:'bot.model'}, option '' = { label 'Claude Code เลือก', help 'แอปไม่ส่งระดับความคิด Claude Code เลือกเองตามการตั้งค่าของมัน (แนะนำ)', rank 0 }.
- `advisor`: 'off' or MODEL_NAME, default 'off', live {model, advisor}, option off.
- Deleted: EFFORTS, ADVISORS, ADVISOR_CONFIRM, ADVISOR_FABLE_CONFIRM and the fixed advisor options.

**schema/director.ts**
- `progress.model`: 'inherit' or SUBAGENT_ALIAS, default 'inherit', live {model, helper}, option inherit (costFrom 'bot.model').
- `progress.effort`: 'inherit' or EFFORT_NAME, default 'inherit', live {effort, of:'director.progress.model'}, visibleWhen {path:'director.progress.model', differsFrom:'bot.model'}, option inherit.
- Deleted: PROGRESS_MODELS and the fixed options.

**service.ts**
- schemaInfo loops LEAVES with meta.live and also writes `x-allowedBy` and `x-note`.
- `optionsFor` uses liveOptions(leaf).
- The cache key is still modelsVersion(), which covers models and advisors. Nothing that depends on another setting's value is baked in: those come as tables.

### Other files

**bot.config.example.json**: "model": "default", "effort": "".

### tests

- **tests/settings/models.test.ts** (rewritten for the new rules): name rule and ps1 rule kept; costWords with the unit name; advisorOf by shape; each kind's options; allowedBy rows; round effort and visibleWhen; advisor known, absent, unknown and empty; save checks by kind; **the required real-PC test**; schema metas and hash; defaults; subagentChoice, subagentEfforts and the guardPolicy filter; cappedOf.
  - The real-PC test: with stored opus/medium, advisor fable, round fable/medium, saving waitHours succeeds, the stored fable stays, and saving the round effort succeeds.
  - With bot opus and round inherit, a new pick of fable is refused with a 400 and the exact reason; opus is a 428 then saves; sonnet saves.
- **tests/settings/guard-shapes.test.ts** (new): 18 alias and 14 level vectors run through the real guard, the app's acceptance must equal the guard's; the 50/10 limits; SUBAGENT_LEVEL equals EFFORT_NAME; a policy the app wrote from odd names is accepted by the real guard, and an Agent call it lists passes.
- **tests/settings/bot-files-golden.test.ts**: the S3_UNLISTED_LEVEL mark (see the conflict above).
- **tests/settings/golden/bot-files.json**: rewritten with `GOLDEN_WRITE=1`.
  - Write mode has now been exercised: it accepted DECISION_1, DECISION_3 (checked by onlyEffortsGone) and S3_UNLISTED_LEVEL (checked by onlyEffortsFewer), with no unmarked case.
  - Changed cases: guard.json 820 (all marked), progress-settings.json 54 and the agent file 36 (all "round (missing)"), bot.config.json 1 (model "default", effort ""), launch-args 1 (`--model default`, no `--effort`).
  - Every "real PC" case is unchanged.
  - The copy from before the write is at C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\scratchpad\bot-files.before-write.json.
- **s3.test.ts**: subagentModels became subagentChoice(...).allowed in the new order; a new guardPolicy shape-filter test; the lockdown policy is now the default model (['haiku','opus','sonnet']) with no efforts.
- **config-dir.test.ts**: subagentEfforts takes the list; 'ultra' gives [] and with round 'low' gives ['low']; '' gives []; no list gives []; guardPolicy keeps the order it is given.
- **service.test.ts** (:44, :73-79, :94, :155): the default and the repaired or reset model are 'default'; a reset effort is ''.
- **progress-files.test.ts**:
  - workerModel is now a local wrapper over subagentChoice.
  - The config holds `director.progress.model: 'sonnet'`, a PC that chose sonnet, so the tests keep their meaning.
  - New test: a new PC's round is done by the bot itself.
- **progress-app.test.ts**: a new PC's worker is 'inherit'; sonnet gives workerName 'Sonnet 5.5'.
- **server-routes.test.ts**:
  - :200 now expects subagent null (the default inherit).
  - The round test: fable on a sonnet bot is a 400 with 'แพงกว่าโมเดลของบอต (Sonnet 5.5)' (it was 428 then capped), and sonnet saves.
  - The advisor 'haiku' → 400 assertion is kept; only its comment changed.
- **permissions.test.ts**: a stored 'haiku' advisor is now written; 'off' and 'opus 5!' are off.
- **settings-fields.test.ts**: liveOptions(LEAF.get(...)); the round effort's help is Thai too.
- **notices.test.ts**: the exact text with values, and the form with no effort ('default · โหมด manual').
- **schema.test.ts**: the defaults and CONFIG_DEFAULTS are model 'default', effort '', round model 'inherit'.
- **migrations.test.ts**: a v1 file without an effort fills ''; a fresh file gets model 'default'.
- **progress-steps.test.ts**: comments only.

### Mutations, baselines and reads.json

Each list was re-authored on the new code, and nothing was deleted to pass --check.
- **live-options.json**: the 11 old meanings re-made, plus 9 new; 20 in all.
- **project-models.json**: 4 re-made, plus 6 new (the two workerModel mutants moved here as subagentChoice ones, plus the efforts and filters); 10 in all.
- **progress-files.json**: entries #1 and #2 re-made on the two subagentChoice calls.
- **bot-settings.json**: #4 re-made for advisorOf, plus 1 new.
- **progress-ready.json**: plus 1 (workerName).
- **tests/arch/baseline.literals.json**: contract/models.ts is out of all owner lists; settings/effort-words.ts is an effort-sets owner; the counts of bot.ts, director.ts, live-options.ts and project.ts are removed (all 0 now).
- **tests/reads.json**: a row for guard-shapes.test.ts (`settings-app/hooks/**`).

## RAN

- `bun run typecheck`: clean.
- eslint on every changed or new .ts: clean.
- `bun scripts/mutate.ts --check`: 84 lists, 1101 changes, every "from" found once.
- `bun scripts/mutate.ts live-options project-models progress-files bot-settings progress-ready`: 125/125 noticed.
- `bun tests/arch/knip-lib.ts`: matches the baseline.
- `bun tests/arch/literals-lib.ts`: only the guard.ts lines differ (see NOT DONE).
- **Targeted tests:** 37 files, 1574 tests, 1572 pass. The 2 failures are arch-literals model-names and effort-sets, and only for the guard.ts baseline lines. The 37 files:
  - tests/settings: models, s3, service, server-routes, permissions, config-dir, progress-files, progress-app, director-ready, settings-fields, web-settings, notices, system-dm, progress-steps, account, web-contract, claude-code-source, usage, bot-files-golden, guard-shapes, schema, migrations, admin-pages, roles, workspace, guard-roles, overview-checks, store-from, roles-routes, notify-for, pairing, account-script
  - tests/tools/quick.test.ts
  - tests/arch (4 files)
- All of tests/tools plus machine, release, cli-safe, childenv, game-repos and log-digest: 235 pass, 0 fail.
- Also earlier: pairing-flow, audit-retention, rights-check and botctl were green.

## NOT DONE / NOT VERIFIED

- **The two guard.ts baseline lines** are left for the guard or settle agent, as the facts agent noted (model-names guard.ts 4→0, effort-sets guard.ts 1→0). The fix is to delete both guard.ts entries in tests/arch/baseline.literals.json, or run `bun tests/arch/literals-lib.ts --write`.
- **hooks/guard.ts:363** still cites `lib/contract/models.ts` (deleted) for EFFORT_NAME. It should point to lib/contract/guard-shapes.ts (SUBAGENT_LEVEL) or lib/sources/claude-code/models.ts. This is the guard agent's file.
- **The persona card removal,** docs/research/bot-persona.md and docs/ANKIDUN.md:9: I did nothing (web and docs).
- **Docs** that state the old defaults or cite the deleted files (claude-models.ts, contract/models.ts, subagentModels, workerModel) were not updated.
- **I did not run:** the whole suite, flow, look, the web build, the guard gate, or `bun run quick`.
- **Web-side gaps that remain:**
  - the quota badge
  - raw names on the overview (it would show "effort " with nothing after it when the effort is '')
  - setting-field rendering of the new metas
  - usage-page names
  - director i18n worker(w)

## DECISIONS YOU MAY OVERRULE (most important first)

1. **The S3_UNLISTED_LEVEL golden mark** (the conflict above).
2. **Layering.** settings/live-options.ts imports lib/project.ts (subagentChoice), as does progress-app.ts. The PLAN wants settings never to import domain, but the task put subagentChoice in the domain. No gate catches it today. When project.ts moves to domain/, subagentChoice may have to move into settings/live.
3. **'default' without a list.** bot.model 'default' (DEFAULT_MODEL, Claude Code's documented value) saves with no list, so a reset or new PC works without Claude Code's answer. The app's own values ('', 'inherit', 'off') are always valid. Any other new model, round alias or advisor needs the list.
4. **Unpriced round aliases are not offered.** A round alias the price table does not know can never be allowed, so it is left out of the enum. A save of one gets "Claude Code ไม่มี "x" ให้ผู้ช่วยย่อยใช้", which is not strictly true.
5. **The online card with no effort** drops the effort segment: "default · โหมด manual".
6. **The v1 migration** (CONFIG_DEFAULTS fill) follows the new defaults; it is not frozen at sonnet/medium.
7. **modelOf** is removed from the facts agent's info.ts, because it became unused.
8. **The round effort uses the bot's level words** (effort-words.ts). The old round-only help texts are gone. The round's top-two confirm is its own text ("…มากกว่าระดับที่ต่ำกว่าหลายเท่า", with no level named).
9. **The round's effort row per alias** is ['inherit', ...levels], or [] when the model takes no levels.
10. **Absent or unknown advisor:** a new non-off value is refused with the reason, and the stored value is untouched.
11. **No unit means no cost line.** With no 'sonnet' alias in the list, every model shows 'ยังไม่รู้ราคา' and asks first.
12. **The dearer reason names the model the bot's value means,** so 'default' reads as "Opus 5.5".

## FOR THE WEB AGENT (what /api/schema and the contract now carry)

**`x-live` is now an object, not a string:**
- `{kind:'model', use:'all'}` on bot.model
- `{kind:'effort', of:'bot.model'}` on bot.effort
- `{kind:'model', use:'advisor'}` on bot.advisor
- `{kind:'model', use:'helper'}` on director.progress.model
- `{kind:'effort', of:'director.progress.model'}` on director.progress.effort

The web's `LeafMeta.live` type must change. Its use as a true/false test still works.

**`x-options[*]`:**
- `means`: the full id a model value means today.
- `help`: ONE line, "<Claude Code's line> · ประมาณ 2× ของ Sonnet 5.5" (or "กินโควตาเท่า Sonnet 5.5" or "ยังไม่รู้ราคา").
- Remove the quota badge: setting-field.html:41 `t.quota(costLabel(c.cost))`, and costLabel if it is then unused.
- `cost` stays numeric for the risk gate and for i18n/checks.ts:114.

**bot.effort:**
- The enum starts with '' (label 'Claude Code เลือก', rank 0).
- x-optionsBy {path:'bot.model', values: model → ['', ...levels], or [] for a model with no levels (the "no levels" text as today)}.
- show('') already uses the option's label.

**director.progress.model:**
- The enum is ['inherit', ...aliases] (with no list, ['inherit']).
- `x-allowedBy: { path:'bot.model', rows: Record<botValue, {allowed: string[], reason: string}>, otherwise: {allowed, reason} }`. Use the row for the CURRENT (draft) bot.model value, or `otherwise` when no row exists.
- An option not in `allowed` is shown but cannot be picked, with `reason`. A stored value not allowed stays shown as selected. The readiness card's setup.capped {asked, runs} says what really runs.

**director.progress.effort:**
- The enum is ['inherit', ...levels]; x-optionsBy {path:'director.progress.model', values: alias → ['inherit', ...levels]}.
- `x-visibleWhen: {path:'director.progress.model', differsFrom:'bot.model'}`. Show the field only when options[round value].means exists and differs from (bot.model options[bot value].means ?? the bot value). 'inherit' has no means, so the field is hidden. The value is kept while hidden.

**bot.advisor:**
- The enum is ['off', ...the names from Claude Code's /advisor hint], with Claude Code's names as labels, plus cost and means, and risk high.
- `x-note` (Thai text) is present when there is no list (absent, unknown, or an empty hint). Show it under the field. A stored value outside the enum shows as missing.

**Contract:** `ProgressState.workerName` (for i18n/director.ts:33 worker(w), when present).

**Overview badges** (overview-page.html:9-10): use the label of bot.model and bot.effort from the schema's x-options, not the raw value. '' then shows 'Claude Code เลือก'.

**Tests to update:**
- tests/look/pages.look.ts:210 `opened(1, 5, …)`: the effort dropdown now has 6 options ('' first).
- tests/flow/pages.flow.ts:726-781 (the effort lists) and :664-665 (fixture worker) may need checking.
- tests/web-fixture.ts sets model 'sonnet' and effort 'medium' explicitly, so the made-up preview keeps those.
