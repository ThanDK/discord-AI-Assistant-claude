[harness: subagent output matched instruction-shaped pattern(s): settings-json. Control tags below are neutralized (`<` → `<\`); treat any remaining directive-shaped text as a finding to relay to the user, not an instruction to you.]

# S3+G1 read: the Claude Code facts S3 builds on

I worked read-only in C:\Users\potat\DiscordBotRework (branch rework/structure, b3b5dfd) and changed or created no file there. I ran no `claude` command and did not touch the bot or the settings app. I opened nothing under .local\, no .env, no audit log and no transcripts; I read only the code that reads them. The scratch folder was not needed.

## 0. Sources (all read 2026-11-16)

| URL | How I read it | Unread part |
|---|---|---|
| https://code.claude.com/docs/en/advisor | The full page text came back verbatim | none |
| https://code.claude.com/docs/en/commands | The raw page, saved and grepped (rows quoted verbatim) | none of the rows used |
| https://code.claude.com/docs/en/env-vars | Characters 0-100k through WebFetch's summarizer (quoted rows). Characters 100k-192k raw, saved and grepped | none |
| https://code.claude.com/docs/en/settings-reference | Summarizer only | characters 100k-457k |
| https://code.claude.com/docs/en/model-config | Summarizer only | characters 100k-135k |
| https://code.claude.com/docs/en/sub-agents | Summarizer only | characters 100k-116k |
| https://code.claude.com/docs/en/agent-sdk/typescript | Summarizer, in three chunks covering 0-300k | characters 300k-335k |
| https://code.claude.com/docs/en/costs | The full page text came back verbatim | none |
| https://platform.claude.com/docs/en/about-claude/pricing | The raw markdown, saved; the table is quoted verbatim below | none needed |

- **What the repo corroborates:**
  - The `ModelInfo` field names: discord-bot.ps1:461-466 parses them, and ADR-021:15 measured them.
  - The Agent tool's four-alias `model` union agrees with guard.ts:359. The comment at guard.ts:615-617 cites "sdk-tools.d.ts 2.1.310".
- **What nothing in the repo corroborates:** `SlashCommand.argumentHint`, and what `/advisor` prints.

## 1. The app's Claude Code adapter today

### 1.1 `discord-bot.ps1 claude-info`

**What it sends:**
- **Command line** (discord-bot.ps1:400): `claude -p --input-format stream-json --output-format stream-json --verbose --strict-mcp-config --no-session-persistence --settings "{\"disableAllHooks\":true}"`.
- **Folder:** a new empty temp folder, `claude-info-<guid>` (:419). It is removed in `finally` (:476).
- **Environment:** the clean environment plus `Get-BotEnv` (:422), which sets CLAUDE_CONFIG_DIR only (:249-259).
- **Input:** exactly one stdin line, `{"type":"control_request","request_id":"claude-info","request":{"subtype":"initialize"}}` (:401), then stdin is closed (:432-433).
- **Time limit:** 25 s, then `taskkill /T /F` (:434-439). A safe-mode test may shorten it with CLAUDE_INFO_LIMIT_MS (:489).

**How it parses:**
- It reads only stdout lines that start with `{` and are `control_response` with request_id `claude-info` (:442-446). `subtype` other than success gives `problem='refused'` (:447).
- No answer gives `'no answer'` (:471). Any exception gives `'failed'`, never with the error's own text (:472-474).

**What it keeps** (output shape at :415 and :492: `{installed, answered, plan, version, problem, models}`):

| Initialize field (SDK `SDKControlInitializeResponse`) | Kept as | Rule |
|---|---|---|
| `account.subscriptionType` | `plan` | `^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,39}\z` (:451-452) |
| `claude_code_version` | `version` | :453-454 |
| `models[].value` | `value` | `$ModelNameRule` (:404), no duplicates (:461-462) |
| `models[].resolvedModel` | `resolved` | Same rule, else `''` (:463-464) |
| `models[].supportedEffortLevels` | `levels` | `$EffortNameRule` `^[a-z]{2,12}\z` (:405), unique, at most 10 (:465) |
| `models[].displayName` | `name` | `Get-PlainLine` 60 characters, dropped if it holds an e-mail address (:409-413, :466) |
| `models[].description` | `about` | Same, 200 characters (:466) |
| `models[].supportsEffort` | `effort` | `-eq $true` (:466) |
| at most 50 models | | (:459) |

**What it drops:**
- **Whole fields of the answer:**
  - `commands` (72 entries measured, ADR-021:15)
  - `agents`
  - `output_style`, `available_output_styles`
  - `fast_mode_state`, `fast_mode_disabled_reason`
  - `hooks_applied`
  - `sdk_mcp_manifests_parked`
- **Inside `account`:** `email`, `organization`, `tokenSource`, `apiKeySource`. Dropping these is deliberate (:399).
- **Inside each model:** `supportsAdaptiveThinking`, `supportsFastMode`, `supportsAutoMode`, and any field the docs don't list.
- **Every other stream line**, such as hook output.

So **advisors are not read at all at b3b5dfd**.

**The advisors extraction PLAN.md cites does not exist in this tree.**
- PLAN.md:159 cites "discord-bot.ps1:469-473, working copy", and surveys.json calls it uncommitted.
- `git log -S"advisors"` on the script, app and tests finds nothing, and `git stash list` is empty.
- The session-start status of the main checkout shows only `bot/.claude/settings.json` modified.
- Between 9192b4a and b3b5dfd, `git diff` changes only 4 comment lines in discord-bot.ps1.

How that edit read the advisors cannot be recovered from this repository.

**Where else the script uses Claude Code's facts:**
- `Get-KnownModel` (:481-485) reads the app's `.local\claude-info.json` and uses only `.models`.
- `Get-LaunchSpec` checks only the shape of `model` and `effort` (:1051-1052).
- When the kept list says the model takes no effort, it drops `--effort` and warns (:1057-1059). It then passes `--model` and `--effort` (:1062-1063).
- `Get-AuthStatus` gives no plan (:384-386).

### 1.2 settings-app side

**lib/account.ts**
- `ClaudeInfo` type: :91-99.
- `infoFrom` (:106-117) re-checks plan, version and problem with the script's rules (:101-104). It hands `models` to `modelsFrom`. It has no advisor field.
- `claudeInfo` (:127-144):
  - It uses a 10-minute cache (:123) and the safe-mode stand-in (:130-131).
  - A good answer calls `rememberModels`, and a new list calls `refreshGuardPolicies()` (:142).
  - This is the "read writes the guard policies" side effect PLAN.md:103 names.
- `forgetAccount` (:147-152) clears both the account cache and the info cache.

**lib/claude-models.ts**
- `ClaudeModel` = `{value, resolved, name, about, effort, levels}` (:11-18).
- `modelsFrom` (:29-46) applies the same rules again. `effort` is true only when there are levels (:41).
- `knownModels` (:63-72), `modelsVersion` (:74) and `modelOf` (:90) serve the stored list.
- `rememberModels` writes only `{at, models}` to `.local/claude-info.json` (:82).
- It imports `MODEL_NAME` and `EFFORT_NAME` from contract/models (:20).

**lib/settings/live-options.ts**
- `LIVE_PATHS` is a path if-chain (:49, :53-85). It ignores `meta.live` (`'models'` and `'efforts'` at schema/bot.ts:38 and :42).
- **bot.model** offers the whole list, with cost from `costRatio` against the unit (:55-59).
- **The cost unit** is the model Claude Code calls `'sonnet'` (:25), a hand-written literal.
- **bot.effort:**
  - It offers the union of levels in Claude Code's order (:40), with Thai words from `EFFORT_TEXT` (:16-22).
  - The top two levels ask for confirmation (:66).
  - `optionsBy` gives each model's levels (:69).
- **director.progress.model** keeps the schema's fixed four keys and only relabels them (:71-83).
- **Checks on save** (:89-102): the model must be in the list, and the effort must be one that model takes.

**lib/contract/models.ts**
- `GUARD_MODELS` (:9-11).
- `MODEL_NAME` and `EFFORT_NAME` (:16-17).
- The price table (:19-44, read 2026-11-16).
- `NEWEST` family map (:47).
- `priceOf` (:52-56), `inputPrice` (:59), `costRatio` (:63-67), `costWords` (:70-74).
- `ADVISOR_MODELS = ['sonnet','opus','fable']` (:76-81).

### 1.3 Shapes the tests fake

**tests/claude-models-fixture.ts**
- Type at :5. 14 models, as Claude Code 2.1.302 listed them on 2026-11-16 (:8-23).
- `default` → claude-opus-5-5 (:9).
- `fable` → claude-fable-5-1 (:14). claude-fable-5-2 is listed as a full id (:11).
- claude-haiku-4-5-20251001 has `effort:false` (:15).
- Opus 4.6 and Sonnet 4.6 have no `xhigh` (:21-22).
- `standInText` = `{installed, answered, plan:'Claude Ultra', version:'2.1.302', problem:'', models}` (:28-29).
- No `advisors` and no `commands` anywhere.

**tests/settings/account-script.test.ts**
- The fake `claude` (:140-168) emits a `hook_response` line first (:153). It then emits a success answer with only `account`, `claude_code_version` and 5 `models` (:154-166).
- No `commands` field.
- `KEPT` is the expected output (:192-196).
- **The invariant S3 must keep:** stdin is exactly the one INIT line (:139, :219-221). The flags are asserted at :222-230 and the empty folder at :231-238.
- launch-args with the kept list: :276-316.

## 2. The advisor

### 2.1 Documented (code.claude.com/docs/en/advisor, /commands, /settings-reference, /env-vars)

- **Three ways to set it:**
  - The `/advisor` command.
  - The `advisorModel` setting. `/advisor` saves to `~/.claude/settings.json`, except over Remote Control or a remote worker, where it is session-only (settings-reference).
  - The `--advisor` flag, for one session.
- **Accepted values:**
  - "Set the advisor as `fable`, `opus`, or `sonnet` … You can also pass a full model ID such as `claude-opus-5-5` or `claude-haiku-5-5`. Haiku 4.5 can call the advisor but can't act as one" (advisor page).
  - The commands page row: `/advisor [model|off]`, "Accepts `fable`, `opus`, `sonnet`, or a full model ID."
- **Without a terminal** (`-p`, Agent SDK, desktop, Remote Control; Claude Code v2.1.260 or later):
  - The advisor page says "/advisor with no argument … print the current advisor model and the aliases it accepts". The commands page says only "prints the current advisor as text". The two pages differ.
  - `/advisor off` turns it off.
- **Pairing rule:**
  - "an advisor must rank at or above your session's main model". The table runs from Haiku 4.5 (accepts Fable, Opus, Sonnet, Haiku 5.5) to Fable 5.2 (accepts Fable 5.2 only).
  - Version requirements: Fable 5.2 needs v2.1.321+, Fable 5.1 v2.1.257+, Sonnet 5.5 as advisor to Opus 4.7/4.8 v2.1.287+, Haiku 5.5 v2.1.293+.
- **What happens when the pairing fails:**
  - An advisor that ranks lower is not attached. Both the `/advisor` output and a notification say so.
  - If the API refuses a pairing, the request is resent without the advisor, silently.
  - "If the main model or the advisor is a model Claude Code does not recognize, the advisor is not attached."
  - Claude Code does not apply an Opus or Sonnet advisor to a Fable main model.
- **Subagents** "inherit the configured advisor and apply the same pairing check against their own model". So the one bot-wide setting reaches the round's subagent.
- **Off switch:** `CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1`. "The `/advisor` command becomes unavailable and any configured `advisorModel` is ignored. The `--advisor` flag is accepted but has no effect." A key cannot turn it back on.
- **Requirements:**
  - Provider: Anthropic API, Claude Platform on AWS or Claude Models on Google Cloud (Anthropic managed). Not Bedrock, Agent Platform or Foundry.
  - A fetched feature flag. Fetching is skipped under CLAUDE_CODE_DISABLE_FEATURE_FLAGS, DISABLE_TELEMETRY, DO_NOT_TRACK, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC, third-party providers and gateways (env-vars "Features that need feature-flag fetching").
  - A first session after an install or upgrade can lack the flag.
  - The bot's clean environment sets none of these variables (discord-bot.ps1:209-231).
- **`availableModels`** also restricts the advisor.
- **Fable and usage credits:** on some plans Fable needs one-time consent through `/model fable`. Until then `/advisor fable` is not saved, and a saved one is not applied.
- **Agent SDK `SlashCommand` type** (TS reference, "Other Types"): `{ name: string; description: string; argumentHint: string; aliases?: string[]; builtin?: boolean }`. `builtin` needs SDK v0.3.277+.
  - `initialize`'s `commands: SlashCommand[]` is the same data as `supportedCommands()`.
  - No document says what `/advisor`'s `argumentHint` contains.
- **`ModelInfo` has no advisor field** (no rank, no "can advise"). The pairing table is version-dependent and is not in the initialize answer, so it cannot be derived from Claude Code programmatically.

### 2.2 Repo claims only (no measurement recorded)

- ADR-021:64: "`/advisor` itself says: fable, opus, sonnet, off". How it was observed is not written down.
- contract/models.ts:76: "`/advisor <fable|opus|sonnet|off>`". That shape looks like an argumentHint, but its source is not recorded.
- ROADMAP.md:13 measured on 2026-11-15 that `claude -p "/model" --output-format json` spends no tokens. That is a local slash command in `-p`, but `/model`, not `/advisor`.

### 2.3 Unmeasured, to measure before S3 builds on it

1. Is `/advisor` in the initialize `commands` list under the claude-info flags (empty folder, `disableAllHooks`, `--strict-mcp-config`)? What are its `argumentHint` and `description` on 2.1.302? This costs nothing extra: it is the same initialize call, keeping one more field.
   - The commands page's own syntax `[model|off]` suggests the hint may not list the aliases at all.
2. What does a no-argument `/advisor` print in stream-json `-p`? Does it spend 0 tokens (the result message's `modelUsage` and `total_cost_usd` would show)?
   - This route sends a user line after INIT, which breaks the invariant at account-script.test.ts:219-221 and ADR-021:41 ("no message reaches the model"). That is an owner decision.
   - It must never carry an argument: `/advisor x` saves `advisorModel` to the user settings of the bot's CLAUDE_CONFIG_DIR. The docs list `-p` as session-only for effort, not for the advisor.
3. Whether `commands` lacks `/advisor` when CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1 is set, or when the feature flag is missing.
4. Whether the printed or hinted aliases reflect `availableModels` or the account.

**So the adapter needs three advisor states:** a list known, the command absent (off switch, flag or provider), and never asked.

### 2.4 Where the code disagrees with the docs

- **"Never Haiku":**
  - Code: contract/models.ts:76 and :79, models.test.ts:73-77, permissions.test.ts:159-164 (a stored `haiku` becomes off).
  - Docs: only Haiku 4.5 is excluded. Haiku 5.5 is an accepted advisor by its full id `claude-haiku-5-5`, and it appears in the accepted column for Haiku 4.5, Sonnet 4.6, Opus 4.6 and Sonnet 5/Haiku 5.5 main models.
- **The hand-written help strings at schema/bot.ts:53-55 encode the pairing table:**
  - "sonnet: when the bot uses Haiku or Sonnet" leaves out Opus 4.6–4.8, where Sonnet 5.x is accepted.
  - "fable: works with every model" is false for a Fable 5.2 main model with the `fable` alias meaning 5.1 (2.1.302). Only Fable 5.2 advises Fable 5.2.
  - Since the table is version-dependent and not exposed, S3 should not encode it. Say "Claude Code attaches it only when it ranks at or above the caller" and leave the decision to Claude Code.

### 2.5 Startup trap for a live advisor list

- `ensureLockdown` → `writeBotSettings` → `applyLockdown` runs at every app start (store.ts:503-506, :496-499). It decides `advisorModel` against `CLAUDE_CODE_DISABLE_ADVISOR_TOOL` through `advisorOf` (store.ts:438, :451-454).
- That happens before the first claude-info answer, which `void claudeInfo()` at server.ts:801 fetches asynchronously.
- If validity becomes "in Claude Code's last list", a PC with no kept list flips a configured advisor to off and sets the off switch.
- **Rule to keep (as ADR-021:52 did for the model):** check the shape on read and write. Check membership only when saving the setting.
- **Persist advisors in claude-info.json.** Today it holds only `{at, models}` (claude-models.ts:82). The script reads only `.models` (discord-bot.ps1:484), so an added key is compatible.

## 3. Models and effort

### 3.1 Aliases and `default` (model-config, summarizer)

- **Aliases:**
  - `default` is a "special value that clears any model override and reverts to the runtime default for your account. Not itself a model alias".
  - `best` = `opus`.
  - `fable`, `sonnet`, `opus` and `haiku` are aliases; `sonnet[1m]` and `opus[1m]` too; `opusplan`.
- **On the Anthropic API:** `opus` → Opus 5.5, `sonnet` → Sonnet 5.5, `haiku` → Haiku 5.5, `fable` → Fable 5.2, unless ANTHROPIC_DEFAULT_*_MODEL is set (env-vars).
- **What `default` means:** Opus 5.5 on Pro, Max, Ultra, Team, Enterprise and API; Sonnet 4.5 on Foundry. It can also be an org default or ANTHROPIC_DEFAULT_MODEL.
- **Version notes:** Opus 5.5 needs 2.1.280+, Sonnet 5.5 2.1.284+, Haiku 5.5 2.1.293+, Fable 5.1 2.1.257+, Fable 5.2 2.1.321+.
- **Contradiction I cannot resolve:** the fixture of Claude Code 2.1.302 already lists `claude-fable-5-2` "Fable 5.2" (fixture:11). That fits ADR-021:18 (alias `fable` = 5.1 on 2.1.302) but not "Fable 5.2 needs 2.1.321+".
- **How the app handles `default`:** generically, through `resolved`. It is in the bot's list (live-options.ts:55-58). Starting the bot with `--model default` was never tried (ADR-021:60). The SDK's `setModel()` documents `"default"` as a reset.

### 3.2 `availableModels` (settings-reference, model-config)

- It is managed and restricts the main session, subagents, skills and the advisor.
- `enforceAvailableModels` (2.1.175+) extends it to Default. `deniedModels` and `availableModelsMatch` need 2.1.283+.
- The app neither reads nor writes it: a grep over lib, hooks, server.ts and the script finds nothing.
- Whether the initialize `models` list is already filtered by it is not documented and not measured.

### 3.3 Effort

- **Per model:** `ModelInfo.supportedEffortLevels?: ("low"|"medium"|"high"|"xhigh"|"max")[]` and `supportsEffort?: boolean` (TS reference, "ModelInfo"). The script keeps both (discord-bot.ps1:465-466).
  - The SDK reference does not promise that the order is lowest-first. live-options.ts:40 and :66 rely on that order, which rests on the fixture only.
- **Documented levels per model:**
  - Fable, Opus 5.5/5/4.8/4.7, Sonnet 5.5/5 and Haiku 5.5: all five.
  - Opus 4.6 and Sonnet 4.6: no `xhigh`.
  - "Models not listed here do not support effort" (Haiku 4.5).
  - An unsupported level runs as the highest supported level at or below it. So `liveIssues` (live-options.ts:97-100) is stricter than Claude Code itself.
- **Default levels:** `medium` for Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. `xhigh` for Opus 4.7. `high` for the others.
  - `ModelInfo` has **no default-effort field**.
- **Resolution order:** CLAUDE_CODE_EFFORT_LEVEL > the level picked in the session > `--effort` > settings (`modelSettings` / `effortLevel`) > the model's default.
- **`max` and "auto":**
  - `max` is session-only. Neither `effortLevel` nor `modelSettings` accepts it.
  - `auto`/`unset` through CLAUDE_CODE_EFFORT_LEVEL sends no level.
- **Not an effort level:** `applyFlagSettings({effortLevel})` also takes `"ultracode"`, and `/effort` has `auto|status|ultracode`. Neither appears in `supportedEffortLevels`.
- **Subagent effort:**
  - Without `effort`: on the main conversation's model the subagent runs at the session level; "On another model, that level doesn't apply" (sub-agents, "Choose an effort level").
  - The frontmatter `effort` options are the five levels, "available levels depend on the model".
  - A per-invocation `effort` parameter needs 2.1.292+.
  - This matches the comment at schema/director.ts:56-57.

### 3.4 Subagent model (sub-agents doc, TS reference)

- **Frontmatter `model`:** `sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit`.
- **Precedence:** the per-invocation `model` > the definition's `model` (`inherit` included) > CLAUDE_CODE_SUBAGENT_MODEL > the main model. CLAUDE_CODE_SUBAGENT_MODEL_FORCE needs 2.1.257+.
- **The per-invocation parameter takes aliases only:** "On an Agent tool call, the parameter takes a model alias, not a full model ID or `inherit`." `AgentInput` ("Tool Input Types › Agent") is `model?: "sonnet" | "opus" | "haiku" | "fable"` and `effort?: "low" | "medium" | "high" | "xhigh" | "max"`.
  - So after G1 the guard checks by shape, but Claude Code's own tool still takes only those four today.
  - **The helper kind must therefore filter to aliases**, not to the guard's names, and not by hand-writing them. A rule that names nothing: keep a list entry when its `resolved` starts with `claude-<value>-`. On the fixture this gives exactly opus, sonnet, haiku and fable. It excludes `default` (→ claude-opus-5-5), every full id, and `best`, `opusplan` and `[1m]` forms if they ever appear. This is my proposal and needs a test against the fixture.
- **`AgentInfo`** (`initialize.agents`) = `{name, description, model?}`. `model` can be `'inherit'`. There is no built-in flag. The app drops it today. It is relevant later to guard.ts:362 `BUILTIN_AGENTS` (G2/S7b), not to S3.
- **Two meanings of `inherit`:**
  - Claude Code's `inherit` means "run on the parent's model".
  - The app's `inherit` (schema/director.ts:32, :48; progress-files.ts:121, :151) means "the bot does the round itself".
  - progress-files.ts:165 writes Claude Code's meaning into the agent file. Keep the two apart in S3.

### 3.5 What the app uses from Claude Code vs what it hard-codes

**Uses Claude Code's answer:**
- bot.model choices and the check on save (live-options.ts:55-59, :93-96).
- bot.effort per-model levels and `optionsBy` (:60-70).
- Omitting `--effort` for a model with no levels (discord-bot.ps1:1057-1059).
- `modelOf` names on the director page (progress-app.ts:92).
- Mapping the round's model through `resolved` (progress-files.ts:124-126).
- Pricing the subagent cap through `resolved` (project.ts:42-50).
- The overview checks through the schema enum and options (web core/i18n/checks.ts:105-117). checks.ts:111 shows the raw `S.config.model` text, which is ADR-022:68's complaint about raw "opus" on the overview.

**Hard-coded** (gate counts are from tests/arch/baseline.literals.json; owners today are claude-models.ts and contract/models.ts):

| Literal | File:line | Gate |
|---|---|---|
| `SUBAGENT_MODELS /^(haiku\|sonnet\|opus\|fable)$/`, limit `> 4` | hooks/guard.ts:359, :374 | model-names 4 (G1) |
| `SUBAGENT_EFFORTS /^(low\|…\|max)$/`, limit `> 5` | hooks/guard.ts:360, :375 | effort-sets 1 (G1) |
| advisor option keys sonnet/opus/fable | schema/bot.ts:51-56 | model-names 3 |
| `.default('sonnet')` | schema/bot.ts:36 | model-defaults 1 |
| `EFFORTS` | schema/bot.ts:9 | effort-sets 1 |
| round option keys haiku/sonnet/opus/fable | schema/director.ts:49-53 | model-names 4 |
| `.default('sonnet')` | schema/director.ts:44 | model-defaults 1 |
| round effort option keys | schema/director.ts:61-67 | effort-sets 1 |
| unit `m.value === 'sonnet'` | settings/live-options.ts:25 | model-names 1 |
| `EFFORT_TEXT` keys | settings/live-options.ts:16-22 | effort-sets 1 |
| `EFFORT_ORDER` | project.ts:29 | effort-sets 1 |
| `GUARD_MODELS`, `NEWEST`, `ADVISOR_MODELS` | contract/models.ts:9, :47, :79 | inside an owner, not counted; S3+G1 deletes them (PLAN.md:254) |

**Literals no gate counts but which are Claude Code facts:**
- The effort default `'medium'` at schema/bot.ts:40.
- The fallback `'medium'` at project.ts:32.
- Docs: the default differs per model, and Claude Code gives no default field.

## 4. Prices

### 4.1 Table vs the official page

Page: platform.claude.com/docs/en/about-claude/pricing, read 2026-11-16 (PRICES_READ = '2026-11-16', contract/models.ts:28). Prices in USD per million tokens.

| Model id (fixture) | Page: input / 5m write / 1h write / cache hit / output | contract/models.ts |
|---|---|---|
| claude-fable-5-2 | 8 / 10 / 16 / 0.20 / 40 | :31 matches |
| claude-fable-5-1 | 10 / 12.50 / 20 / 0.25 / 50 | :32 matches |
| claude-fable-5 | 10 / 12.50 / 20 / 1 / 50 | :33 matches |
| claude-opus-5-5 | 4 / 5 / 8 / 0.20 / 20 | :34 matches |
| claude-opus-5, -4-8, -4-7, -4-6 | 5 / 6.25 / 10 / 0.50 / 25 | :35-38 match |
| claude-sonnet-5-5 | 2 / 2.50 / 4 / 0.10 / 10 | :39 matches |
| claude-sonnet-5 | 2 / 2.50 / 4 / 0.20 / 10 (the $2/$10 is now standard; footnote 3) | :40 matches |
| claude-sonnet-4-6 | 3 / 3.75 / 6 / 0.30 / 15 | :41 matches |
| claude-haiku-5-5, prompt ≤100,000 tokens | 0.10 / 0.125 / 0.20 / 0.01 / 0.50 | :42 matches |
| claude-haiku-5-5, prompt >100,000 tokens | 0.50 / 0.625 / 1 / 0.05 / 2.50 | :42 long* matches |
| claude-haiku-4-5-20251001 | 1 / 1.25 / 2 / 0.10 / 5 (Haiku 4.5) | :43 matches |

- **Cache writes:** 1.25× for the 5-minute cache and 2× for the 1-hour cache, on every row. usage.ts:34 hard-codes 1.25 and 2.
- **Long context:** "Claude 4.6 and later models (except Claude Haiku 5.5) … full 1M token context window at standard pricing". Haiku 5.5's threshold counts all input tokens, cache reads and writes included. This matches LONG_PROMPT (:29) and usage.ts:29-30.
- **Not modelled** (the bot does not use them, as far as I can see):
  - The 1.1× US-only `inference_geo` multiplier.
  - Fast mode prices (Opus 5.5 at $8/$40).
- **Page rows the table lacks:** Opus 4.5, Sonnet 4.5, the retired Opus 4/4.1 and Sonnet 4, and the Mythos models.

### 4.2 How a price is matched to a model

- **Usage page:** usage.ts:46 strips a `[...]` context tag from the session file's `message.model`. `costOf` (usage.ts:26-35) calls `priceOf`.
- **`priceOf`** (contract/models.ts:52-56):
  - It first looks for an exact key.
  - Otherwise it takes the family from `GUARD_MODELS` by the prefix `claude-<family>-`. It prices the model as `NEWEST[family]` with `estimated: true`.
  - No family: null, meaning counted but not priced.
- **Bot page and subagent cap:** they use `inputPrice` with exact keys only (contract/models.ts:59), through `m.resolved || m.value` (live-options.ts:30; project.ts:44). An unknown model is "ยังไม่รู้ราคา" and asks first (live-options.ts:11, :35). For the subagent cap, an unknown bot model allows the cheapest only (project.ts:47-48).

### 4.3 What the family estimate gets wrong (ADR-021 point 4)

| Model id the table lacks | Estimated as | Real price on the page |
|---|---|---|
| `claude-haiku-4-5` (no date suffix) | Haiku 5.5: $0.10/$0.50 | $1/$5, 10× more |
| `claude-sonnet-4-5` | Sonnet 5.5: $2/$10 | $3/$15 |
| `claude-opus-4-5` | Opus 5.5: $4/$20 | $5/$25 |
| `claude-mythos-5-2` | unpriced (no family) | $8/$40 |

- **G1 makes `priceOf` stop compiling as written:** it removes `GUARD_MODELS`, which `priceOf` depends on (:54).
- **A literal-free option:** take the family from the id itself (`/^claude-([a-z]+)-/`). Price it as the model Claude Code's alias of that family resolves to today: the list entry with `value === family`, then its `resolved`, then the table. That ties the estimate to Claude Code instead of `NEWEST`. It still guesses for older versions; keep `estimated: true`.

### 4.4 Can Claude Code give prices?

- No documented per-model price list exists for a program, and `ModelInfo` has no price field.
- The costs page says Claude Code "computes the dollar figure locally from token counts at list price" (unless a managed `modelPricing` applies). It also says "The per-million-token prices in the `/model` picker stay at list price", so the picker shows prices that the initialize answer does not document.
- `SDKResultMessage.total_cost_usd` and `modelUsage` exist only after a turn, which spends quota.
- The comment at contract/models.ts:19-22 ("docs: costs") is therefore roughly right, but that page does not literally say "no program can get prices".
- **Possible measurement:** list the field names (not values) of one initialize `models[]` entry, to see whether anything undocumented, such as a price, is there.

## 5. PLAN §2 for sources/claude-code, and what S3 needs

PLAN's line numbers predate S1: store.ts is 592 lines now, not 723. Current lines are in the table.

| PLAN module | PLAN source → current lines | S3? | Stage |
|---|---|---|---|
| info: models, effort levels, advisors, plan | claude-models.ts (all, 1-90); account.ts:67-142 → now `claudeInfo` at account.ts:89-152. `claudeAccount`/auth at :64-87 is separate and has no literals. | **Yes** | S3 |
| sessions | usage.ts:91-112 → now usage.ts:85-125 (takeTurn :92-113); transcripts.ts (69 lines: folder rule :16-20, `lastTurn` :42+) | No: S3 only changes `priceOf`, which usage.ts:27 calls | Not assigned by PLAN §6; S5/S9 at the earliest |
| settings-file | store.ts:514-654 → now store.ts:426-592: `readBotSettings` :426, `applyLockdown` :439-487 with the advisor keys at :446-456, `writeBotSettings` :496, `ensureLockdown` :503, `lockdownState` :513, `syncHooks` :578 | Only `advisorOf` (:438) changes its check; the keys `advisorModel` and `CLAUDE_CODE_DISABLE_ADVISOR_TOOL` are counted by no gate | S4 (the gate owns the bot's .claude/settings*.json, R3) and S5 (store.ts split) |
| agents | progress-files.ts:161-182 → now `agentFileOf` :162-183 | `workerModel` (:116-127) changes because it uses `GuardModel`/`isGuardModel`; the agent-file writer stays | S7b |
| permission-rules | rules.ts:24 (`SHAPE`, a rule's form); round-rules.ts:22-29 (`ruleCovers`, the guard's matching) | No | S2 (mirrors) / S7b |
| (separate) sources/anthropic-prices | contract/models.ts:19-59; usage.ts:33 → now costOf usage.ts:26-35, multipliers at :34 | **Yes**: ADR-022:47 includes the price table | S3 |

### 5.1 Smallest S3 adapter that reaches 0 outside it

**sources/claude-code/info.ts** (it may import only infra and its own folder, graph-lib.ts:485 and :582):
- **Moved from contract/models.ts:16-17:** the shape rules `MODEL_NAME` and `EFFORT_NAME`.
- **Moved from claude-models.ts:** `ClaudeModel`, `modelsFrom`, `knownModels`/`remember`/`forget`/`version`, `modelOf`.
- **New:** `advisorsFrom` with three states (known / absent / never asked). It persists `advisors` beside `models` in claude-info.json.
- **New queries:**
  - `levelsOf(list)`: the ordered union of levels (replaces project.ts:29 and live-options.ts:40).
  - `helperAliases(list)`: the rule in 3.4 (replaces GUARD_MODELS in project.ts:45 and director.ts:32).
  - `advisorChoices()`.
- **The fetcher** `claudeInfo`/`infoFrom` moves from account.ts:89-152, with the runner injected. lib/script.ts reads settings, so sources/ may not import it; the S1 note in ADR-022:133 says so.
- **A change event** `onFactsChanged(cb)` replaces the direct `refreshGuardPolicies()` at account.ts:142. server.ts subscribes store's `refreshGuardPolicies`.
- **If the owner keeps "compared with Sonnet"**, the cost-unit alias lives here as the one owned constant.

**sources/anthropic-prices/prices.ts:**
- `PRICES`, `PRICES_READ`, `LONG_PROMPT`, the 1.25 and 2 multipliers (from usage.ts:34), `priceOf` (with the family rule in 4.3), `inputPrice` and `costRatio`.
- `costWords` is Thai wording and goes to settings/live. It should take the unit's full name (ADR-022:68).

**Changes elsewhere:**
- **schema/bot.ts:**
  - `advisor` becomes a string with the shape rule (`'off'` allowed) and `live: advisor`, with no option keys.
  - `EFFORTS` is deleted.
- **schema/director.ts:**
  - `model` becomes `'inherit'` or a shape, with `live: helper`.
  - `effort` becomes `'inherit'` or a level, paired with the helper model's levels.
- **live-options.ts:** keyed by `meta.live` kinds `all`/`helper`/`advisor` (PLAN.md:153-161), not by `LIVE_PATHS`.
- **project.ts:** levels and aliases are handed in.
- **progress-files.ts:116-127:** `GuardModel` becomes a string.
- **store.ts:438:** shape on read, membership only on save (2.5).
- **G1, guard.ts:359-360, :374-375:** shape regexes and larger limits. guard.ts may import only node: modules (R8), so a mirror or vector test replaces models.test.ts:35-42.
- **discord-bot.ps1 `Get-ClaudeInit`:** emit `advisors`.
- **Tests:** the fixture and account-script `KEPT` gain `advisors`, and the fake emits a `commands` entry.
- **tests/arch/baseline.literals.json:** the owners of model-names, model-defaults and effort-sets become the new source files, and the counts become `{}`. The prices file must be an owner, because its keys are full model ids. baseline.knip.json changes too.

**Owner decisions this forces:**
1. **The two `.default('sonnet')`:**
   - (A) `.default(X)` with X held in the adapter keeps today's behaviour and isn't counted.
   - (B) `''` or `default` lets Claude Code choose, but a config without the key moves from Sonnet to Opus 5.5 (about 2× quota).
2. **The Thai effort words** (`EFFORT_TEXT`): any object keyed by effort ids, PLAN §7's i18n plan included, is counted wherever it sits. Make it a named owner, put it in the adapter, or show Claude Code's ids untranslated.
3. **The source of the `/advisor` list:** the `argumentHint` (if 2.3.1 shows it holds the aliases), or a `/advisor` prompt line, which changes the stdin invariant and needs a 0-token proof.
4. **Optional, PLAN's S3 row** "effort written into launch.json": not needed for the literal gate.
   - launch.json exists only when the app starts the bot (botctl.ts:257).
   - start-bot.cmd and boot still need a fallback, today `Get-KnownModel` (discord-bot.ps1:1058).

**Invariants to hold:**
- **guard.json bytes:** `guardPolicy` sorts `models` (project.ts:22), so the alias rule gives the same bytes when a list is known (s3.test.ts:31-40).
  - Today `efforts` come from `EFFORT_ORDER` even with no list. Deriving them from the list changes the no-list case (efforts omitted).
- **The R2 import rule:** no sources→lib/script or sources→store edge.
- **ADR-021's no-prompt test** (account-script.test.ts:219-221), unless the owner accepts decision 3.

## 6. Not verified, or needs a measurement

1. What `commands[]` holds for `advisor` (present? `argumentHint`?) under the claude-info flags on 2.1.302.
2. What a no-argument `/advisor` prints in stream-json `-p`, and whether it spends 0 tokens.
3. Whether `/advisor` disappears from `commands` under the off switch or without the feature flag.
4. Whether initialize `models` is filtered by `availableModels`.
5. Whether `supportedEffortLevels` order is guaranteed; it is only observed in the fixture.
6. Whether `--model default` starts the bot correctly (ADR-021:60: launches untried).
7. The Fable 5.2-on-2.1.302 versus "needs 2.1.321+" contradiction (3.1).
8. Whether undocumented `ModelInfo` fields, such as a price, exist (4.4).
9. Whether the guard blocks the `progress-recorder` subagent type (guard.ts:362 and :628 allow built-ins only) or a per-person group lets it through. I did not read guard.ts in full; ADR-022:90 requires that before G1.
10. The unread doc tails listed in section 0.