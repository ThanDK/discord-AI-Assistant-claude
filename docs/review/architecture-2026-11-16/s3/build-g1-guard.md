G1 (guard) is done in the worktree C:\Users\potat\DiscordBotRework (rework/structure at 63a8fcc). Nothing is committed, as the brief asked. Only my three files are modified: `git status` shows those three and nothing else. All three still use CRLF on every line (guard.ts has 988 lines, none without CR).

CHANGED

C:\Users\potat\DiscordBotRework\settings-app\hooks\guard.ts (+30/-9):

- **Deleted** `SUBAGENT_MODELS = /^(haiku|sonnet|opus|fable)$/` and `SUBAGENT_EFFORTS = /^(low|medium|high|xhigh|max)$/`.
- **Added** these constants, with a comment citing code.claude.com/docs/en/sub-agents (read 2026-11-16) and ADR-022 G1:
  - `MODEL_ALIAS = /^[a-z]{2,20}$/`
  - `EFFORT_LEVEL = /^[a-z]{2,12}$/`
  - `MAX_MODELS = 50`
  - `MAX_EFFORTS = 10`
  - `shownValue(v)`: a string is cut to 40 characters, then JSON-encoded. A non-string is first turned into its JSON text, then cut to 40, then JSON-encoded again.
- **readPolicy:**
  - The models cap went from `> 4` to `> MAX_MODELS`. Each entry must be a string (`typeof` check kept) that matches MODEL_ALIAS.
  - The efforts cap went from `> 5` to `> MAX_EFFORTS`. Each entry must be a string that matches EFFORT_LEVEL.
  - A bad entry still makes the whole policy invalid: `deny()`, every tool, fail closed, as before.
- **Task/Agent `model`:**
  - First, if it is not a string matching MODEL_ALIAS: `deny("subagent model <shownValue> is not a model alias")`. This refusal cannot be unlocked, so it stops Admin and the `agents` group too.
  - Then, if the policy list does not contain it exactly (case-sensitive `includes`): `block('agents.model', …)` with the old message unchanged byte for byte. Roles can still unlock this part.
- **Task/Agent `effort`:**
  - Same order: `deny("subagent effort <shownValue> is not an effort level")`, then `block('agents.model', …)` with the old message unchanged.
- **Not changed:**
  - No rule id was added. `git diff --exit-code 63a8fcc -- settings-app/hooks/guard-rules.ts` is clean.
  - Imports are unchanged (node: modules and the type only).
  - guard.ts no longer contains any model name or effort level (grep finds none).

C:\Users\potat\DiscordBotRework\tests\guard-test.ts:

- **Helper added:** `names(n, len)` returns n distinct lowercase names of len letters each.
- **Removed:**
  - 'Agent, policy with a made-up effort' (efforts ['low','ultra'], call 'low', block). I reused its policy file name `effort6` for the first new case below.
  - 'policy models unknown name' (['gpt'], block).
- **Added, efforts** (each a WebSearch call to prove the whole policy is refused, unless marked Agent):
  - 'Agent, a level the policy adds': efforts ['low','ultra'], call 'ultra' → allow
  - 'policy efforts in capitals' ['Low'] → block
  - 'policy efforts: 13 characters' → block
  - 'policy efforts: one letter' ['x'] → block
  - 'policy efforts: empty name' [''] → block
  - 'policy efforts: a space inside' ['very high'] → block
  - 'policy efforts: newline at the end' ['low\n'] → block
  - 'policy efforts: a list inside' [['low']] → block
  - 'policy efforts: 11 levels' → block
  - 'policy efforts: 10 of 12 letters' → allow
- **Added, models** (WebSearch unless marked Agent):
  - 'policy models: a fifth family' [fable, haiku, opus, quill, sonnet] → allow
  - 'Agent, a fifth family it lists' (call 'quill') → allow
  - 'policy models: 50 of 20 letters' → allow
  - 'policy models: 51 aliases' → block
  - 'policy models: 21 letters' → block
  - 'policy models: one letter' ['o'] → block
  - 'policy models in capitals' ['Opus'] → block
  - 'policy models: the [1m] form' ['opus[1m]'] → block
  - 'policy models: a full id' ['claude-opus-5-5'] → block
  - 'policy models: empty name' [''] → block
  - 'policy models: a space inside' ['op us'] → block
  - 'policy models: a NUL' ['opus\u0000'] → block
  - 'policy models: newline at the end' ['opus\n'] → block
  - 'policy models: a list inside' [['opus']] → block
  - 'policy models: fullwidth letters' (ｏｐｕｓ) → block
- **Kept:** every other model and effort case, including ':420 policy models not a list' and ':400 efforts not a list'.
- **Comment changed:** "497 lines nobody reads" now reads "a line per case nobody reads".
- **Case count:** 497 before, 520 after (+25 added, -2 removed).

C:\Users\potat\DiscordBotRework\tests\settings\guard-roles.test.ts, in "subagents and other tools" (policy models ['sonnet'], no efforts):

- **New checks:**
  - 'dearer model, no group' → block
  - 'an effort the policy does not list, group' (max, as agents) → allow
  - 'an effort the policy does not list, no group' → block
- **New loop**, each value checked both as "… stops the group too" (as agents) and "… stops Admin too" (as admin), all → block:
  - a full model id
  - a model in capitals
  - the [1m] form
  - a model that is not a string (['opus'])
  - a model with a newline
  - a model of 21 letters
  - an effort that is not a string
  - an effort in capitals ('High')
  - an effort of 13 letters
- **New test 'a shape refusal shows the value cut to 40 characters and encoded, and names no rule':**
  - A 107-character id shows exactly its first 40 characters, JSON-encoded.
  - `a"b\nc` arrives escaped.
  - The non-string `{level:'max'}` is shown encoded.
  - The message contains no `[guard rule`.
- **New test 'the cost rule keeps its words and its rule':** pins the exact old texts:
  - "subagent model opus is not allowed here (allowed: sonnet) [guard rule agents.model]"
  - "subagent effort max is not allowed here (allowed: none: leave it out) [guard rule agents.model]"
- **Kept:** 'dearer model, group' (opus, as agents → allow).
- **Test count:** 492 before, 515 after (+23).

tests/guard-attack-vectors.ts: not changed (not needed).

RAN

- **Before any change:**
  - `checks.ps1 -Gate guard` → pass 497/497
  - `bun test tests/settings/guard-roles.test.ts` → 492 pass, 0 fail
- **After the change (last run after my final comment-only edit):**
  - `checks.ps1 -Gate guard` → pass 520/520
  - guard-roles → 515 pass, 0 fail
- **Other files that start the real guard:** `bun test tests/settings/progress-steps.test.ts tests/settings/game-repos.test.ts tests/settings/rights-check.test.ts` → 86 pass, 0 fail.
- `bun run typecheck` → clean, both before and after the last edit.
- `node node_modules/eslint/bin/eslint.js` on my 3 files → clean.
- **Hand mutation check:** script at C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\e7f0ff2b-3c15-454d-b1b2-d0eb43544f65\scratchpad\g1-mutants.ts. All 22 mutants were killed. guard.ts was restored byte-equal (checked by buffer compare). The mutants covered:
  - the call shape check dropped, for model and for effort
  - the call `typeof` dropped
  - each cap ±1
  - each regex bound ±1
  - the `/i` flag added
  - an any-text regex
  - a space let into the level shape
  - the policy `typeof` dropped, for models and for efforts
  - a cut at 41 characters
  - no encoding in shownValue
  - the call list checks dropped
- **`bun tests/arch/literals-lib.ts`** (no --write): guard.ts went from 4 to 0 for model-names and from 1 to 0 for effort-sets. Every other rule is as the baseline holds.

NOT DONE / for the other agents

- **tests/arch/baseline.literals.json (settle agent):** remove settings-app/hooks/guard.ts from "model-names" (4→0) and "effort-sets" (1→0). I did not edit it.
- **tests/settings/models.test.ts:** now fails when the file loads, not only in single tests. Line 197 runs a regex on `const SUBAGENT_MODELS` at describe time, and the match is null. Lines 36 and 39 also read the deleted text. This is red by design; I did not edit it.
- **Comments that still name the deleted constants** (facts agent's files):
  - settings-app/lib/contract/models.ts:5 (SUBAGENT_MODELS, "parked")
  - settings-app/lib/settings/schema/bot.ts:7 (SUBAGENT_EFFORTS, "parked")
- **guard.ts comments I left as they were:** they point at "lib/project.ts subagentEfforts" (around line 356) and at "lib/contract/models.ts" EFFORT_NAME (in my new comment). Update them if the facts agent renames or moves those.
- **Stored counts still say 497:**
  - tests/reads.json:33
  - docs/TESTING.md:3 ("guard 497/497")
  - tests/coverage.json:21 (already wrong at 490)
  - the guard-test.ts comment "the 497 starts took 17 seconds". I kept it because it records a past timing.
- **No mutation list added:** no tests/mutations/*.json names hooks/guard.ts, and I added none.
- **Not run:**
  - tests/tools (hook-failure.test.ts starts the real Claude Code; guard-check.test.ts writes policies with `models: []`)
  - the whole suite
  - the test that runs the real guard against app-written policies (settle agent)

DECISIONS the main session may overrule

1. **The "11-letter level" in the brief is not a violation**, because `{2,12}` accepts 11 letters. Instead I pinned:
   - 13 characters → block, and 12 letters → allow (the length limit)
   - 11 entries → block, and 10 → allow (the cap)
   - one letter → block
2. **Any lowercase word of 2 to 20 letters passes readPolicy**, for example default, inherit, best or gpt. A role that unlocks agents.model can then call it. Keeping such words out of guard.json is the app's job; the guard writes no names.
3. **The policy-shape cases use WebSearch rather than an Agent call.** That proves fail-closed, because an Agent call would be blocked by the list check anyway.
4. **The test alias 'quill' and the test level 'ultra'** are made-up "new from Claude Code" values. They appear in tests only.
5. **A newline or quote is escaped in the new message, but brackets are not.** A value written to look like `[guard rule …]` would appear inside the quotes. lib/roles/check.ts parses that tag from stderr, but it never sends an Agent call with a model, so it is not affected.