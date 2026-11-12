# Judgment: the three rework designs, from the engineering skeptic's seat (2026-11-12)

**Reader:** the orchestrator choosing a design, and whoever merges the grafts. I read the three designs in full. Nothing in the repo changed except this file.

**What I checked against code, not just against the designs.** All reads were in the worktree, and no command reached Discord.

- `tests/restart-check.ps1:1-4,21-27,67` and `discord-bot.ps1:1287` (`Invoke-Deploy`). The deploy restarts **only the settings app**. The comment says "It never starts the bot", and the script asserts `'no new DM to any owner'`.
- `settings-app/lib/store.ts:494-540` (`applyLockdown`).
- `tests/settings/permissions.test.ts:99,113,150,157`. These pin `saved.env` with `toEqual`, four times.
- `tests/settings/server-routes.test.ts:193-198`. These use `toBe` on single keys.
- `bot/.claude/settings.json:47-53`. A SessionStart `startup` hook runs `notify.ts online`.
- `settings-app/hooks/notify.ts:8-16`. It imports `../lib/store`, and it sends DMs unless the online notice is switched off. `features.md:30` says that notice is off today.
- A grep of every `docs/...` path that non-Markdown files cite. It found:
  - `pre-release-audit.js:24` cites `docs/gaps/` in prose;
  - `pre-release-audit.js:54` cites `docs/FEATURES.md`;
  - `schema/workspace.ts:1` and `store.ts:269` cite `HANDOFF §6D`;
  - `toolchain.json:2` and `dependabot.yml:2` cite `§2 rule 7`;
  - `eslint.config.mjs:27` cites HANDOFF for "the guard is paused";
  - `bunfig.toml:1` names `coordinator-working-style`;
  - fixture strings such as `docs/plan.md` and `docs/CLAUDE.local.md` appear in 5 test files.
- `tests/settings/workspaces-w1.test.ts:57`. It pins `# Workspace`.
- `tests/mutations/bot-settings.json` exists.
- Sizes: the old records are 853 KB (`research/` 159 KB, `review/` 485 KB, `archive/` 209 KB), and the memory folder is 184 KB across 32 files.
- `standard.md:118,125`. After compaction, both the project-root CLAUDE.md and auto memory are "Re-injected from disk".

**What I took from the designs and the fact base without re-checking:** everything else, including the Graphify `cli.py` behaviour and the `if` hook field.

---

## Scoreboard

Each criterion is scored 1-10. The total is the sum of the six.

| Criterion | session-first | people-first | maintenance-first |
|---|---|---|---|
| (a) Bot never exposed; nothing reaches Discord before the creator's restart | **8** | 5 | 5 |
| (b) Cited paths and numbers valid; every pinned test handled | **9** | 6 | 8 |
| (c) The ledger and checker really prove nothing was lost, memory included | 7 | 4 | **8** |
| (d) Drift cannot come back | 6 | 4 | **9** |
| (e) Agents can carry out the write plan in batches without conflicts | **7** | 4 | **7** |
| (f) The verification can actually fail | **7** | 6 | **7** |
| **Total** | **44** | **29** | **44** |

**Winner: session-first**, on a tie broken by (a).
- The bot is live production, and (a) is the only criterion where a mistake reaches real people.
- session-first is the one design whose author got every production mechanic right:
  - the deploy restarts the app only;
  - the four `env` pins in `permissions.test.ts`;
  - `store.ts` goes live through `notify.ts` at the merge;
  - the CRLF `sed` marker.
- maintenance-first misread the deploy script, at the most delicate step of its landing.
- maintenance-first's drift and proof tooling is additive, so session-first can take it whole (see Grafts).

---

## A risk all three share: compaction re-injects from disk

`standard.md:118` cites the context-window page: "Project-root CLAUDE.md … Re-injected from disk". `standard.md:125` says the same of auto memory. That is documented; it has not been observed on this bot.
- For the bot, `bot/CLAUDE.md` *is* its project-root CLAUDE.md.
- In all three designs, the merge puts the new `bot/CLAUDE.md` into production while the bot is running.
- So the new file can take effect at the bot's **next compaction**, before the creator's restart. Round 2 decision 2 assumed it waits for the restart.
- **How much it matters depends on how much the file changes:**
  - session-first: low. It keeps the Style section word for word and behaviour exactly.
  - maintenance-first: low. Its rewrite is editorial only.
  - people-first: **high**. It rewrites Style (refusal text, the game-card wording, phone layout), so changed replies can reach Discord users before the restart.
- The same path applies to memory. A memory folder changed while the bot still loads auto memory reaches the bot at its next compaction.
- **Graft for every design:** do the merge inside the stopped window. The creator stops the bot, the session merges and deploys, and the creator starts the bot. people-first already stops and starts around the deploy; the merge must move inside that window too.

---

## session-first: 44

**(a) 8.**
- **What it gets right:**
  - The isolation is done with keys only (`autoMemoryEnabled`, a derived `skillOverrides`), with no env switch. It says why: the `toEqual` pins (design L682).
  - `skillsAboveBot()` derives the list at write time, so a new skill cannot fail open.
  - The deploy is modelled correctly as app-only with no DM (L1546), and that matches `restart-check.ps1:22,67`.
  - The creator restarts the bot as a separate step and checks `/memory` and `/context` in the bot window (L1547-1552).
  - The memory notes are staged in the worktree and installed only after that restart and check (L1553-1557).
  - The pre-merge diff check refuses any path under `settings-app/hooks/`, `bot/.claude/settings.json` and `bot/roles.json` (L1531).
  - It spots that `store.ts` goes live at the merge through `notify.ts` (L1545).
  - Every agent's preamble forbids Discord and names the only live command allowed (L1384).
- **Gaps:**
  - `skillOverrides` does not cover `.claude/workflows/*.js`. On 2026-11-11 a hidden `pre-release-audit` skill was replaced in the listing by the workflow of the same name (`records-adr.md:493`). So the bot may still see that workflow's description.
  - Nothing observes the isolation before the creator's start: the only check is his eye after the restart.
  - It adds three nested `CLAUDE.md` files (`docs/`, `settings-app/`, `tests/`). By `standard.md:120` they are safe, because only folders under the session's cwd load, and the bot's reads stay inside `bot/`. No test holds that, though.
  - It merges with "the bot may stay on" (L1536), which is the shared compaction risk.

**(b) 9.**
- **What it gets right:**
  - The table of cited things (§6.3) is the most complete of the three. It covers "section 9", "rule 4", "§2 rule 7", "§6D" and the guard-paused line in a HANDOFF tail, and it keeps ADR numbers and research headings.
  - Its `cited` mode is regenerated from a grep of code and tests and runs in every environment.
  - The finding-ID set check covers R-n, A-n and the other families.
  - It is the only design that keeps the existing `permissions.test.ts` `env` asserts untouched on purpose, and it names `workspaces-w1.test.ts:57`.
  - `progress-steps` and `worker-kit` are run unchanged, with `PROGRESS_STEPS=<candidate>`.
- **Misses:**
  - `pre-release-audit.js:54` cites `docs/FEATURES.md`, which session-first deletes. Its own `cited` scan would flag this, so the miss corrects itself.
  - The fixture strings (`docs/plan.md` and the like) would trip `cited`, because there is no allowlist.
  - `bunfig.toml:1` would keep naming a deleted skill.

**(c) 7.**
- **Strong:**
  - Anchors are chosen by the **extractor before writing**, and the writer must place them, so the check can fail on a forgotten fact (L1295).
  - Weak anchors fail: under 6 characters, or a word on the stoplist.
  - Line coverage is checked against `git show 10af44e`.
  - The **per-file ID-set check** is the strongest check that does not depend on the author. Finding IDs, commit hashes (with at least one letter a-f), W/R/G2 IDs and quoted Thai must all appear in that file's own targets (L1313).
  - Memory notes are hashed in `base.json`.
  - A 60-row meaning sample, with a threshold of more than 3 failures (L1500).
- **Holes:**
  - A record kept as written gets one row with 3 strings and its IDs. That is not a verbatim check, so silent edits to 853 KB of record bodies are caught only when an ID or quote vanishes.
  - A memory note **added** after `base.json` is out of scope, and it would be moved away unledgered. Developer sessions and this rework's agents share the memory folder (`critic.md:82`).
  - Commits on develop after the base are merged into the branch (L1535), but they are never re-extracted, because the ledger base stays at `10af44e`.

**(d) 6.**
- **Holds drift:**
  - HANDOFF is printed by the hook, with a test holding it under 3,500 characters.
  - The rule lines appear twice, but a normalised-equality test holds the copies to each other (L1349).
  - A record-header test.
  - A test that nothing at the root would be loaded by the bot.
  - The ledger guards every anchor until v0.7.
- **Leaves open:**
  - Live state is still prose in HANDOFF, marked `(สด)`. That is the 29-minute "bot off" failure (D2), held only by discipline.
  - Nothing guards counts.
  - Nothing mirrors the SYSTEM-MAP code map, the README commands or the ADR table against the code.
  - INDEX is written by hand.
  - Freezing every phrase anchor until v0.7 makes the field documents rigid.

**(e) 7.**
- **Good:**
  - Each phase has clean owners, with one writer per output (§9.2).
  - Ledger rows are rarely edited after extraction, because anchors are set up front. That means the fewest races on shared ledger files.
  - The order of dependencies is correct: W1 writes the foundations, and W2's skills point to them.
- **Problems:**
  - **E8 is overloaded.** It must read the 32 memory notes (184 KB) and 31 records (853 KB) "in full" (L1399, L1410), about 1 MB for one agent.
  - Nothing says who may re-route a row in the shared `E*.jsonl` files during the W phases.
  - There is only one commit, at phase F, so no checkpoint by batch.

**(f) 7.**
- **Can fail:**
  - The extractor's anchors; the ID set; coverage; `cited`.
  - The rule-equality test.
  - The mutation lines for the new `applyLockdown` keys must show failing tests (L1357).
  - The fresh-reader questions carry expected answers, with a pass rule.
  - The 60-row sample.
  - The with/without test runs 3 cases × 2 in the real setup: fresh sessions with the skill switched on or off by `skillOverrides`, and the baseline keeps the always-on text. That run count is exactly what was approved (L789).
- **Cannot fail where it should:**
  - The with/without test has **no pass bar with a consequence**, only the owner's blind read.
  - The bot's isolation is observed only after the restart, and there is no plan if that check fails.

---

## people-first: 29

**(a) 5.**
- **Good:**
  - It stops the bot, deploys and starts the bot again, which keeps "edit with the bot off" literal (L1157).
  - The memory notes go in only after the bot stops loading memory (L1164).
  - Agent prompts forbid Discord (L1018).
  - It is the **only design that tries to observe isolation before the creator's start**: the quiet check, §10.7.
- **Serious:**
  - **The quiet check can DM the owners.**
    - It runs `claude -p` under `bot/data/`, with the settings that `applyLockdown` produces "with `enabledPlugins` removed" (L1112). That means the bot's real file, hooks included.
    - That file's SessionStart `startup` hook runs `notify.ts online` from the production path (`bot/.claude/settings.json:53`). `notify.ts` then has the app DM every owner a login link, unless the online notice is off (`notify.ts:16`).
    - The notice is off today (`features.md:30`), so the design is Discord-safe only through a switch it never mentions.
    - The guard and audit hooks would also run against production.
  - **`bot/CLAUDE.md` changes behaviour.**
    - Style is rewritten (L594): refusal text, "การ์ดในเกม", phone layout. That is in ANKIDUN's persona area (`features.md:131`).
    - With compaction re-injecting the file, that new behaviour can reach Discord before the restart.
  - `CLAUDE_CODE_DISABLE_AUTO_MEMORY` is added to `env`. That only matters for (b).

**(b) 6.**
- **Breaks:**
  - **It loses `§6D`.** `schema/workspace.ts:1` and `store.ts:269` cite it. The HANDOFF pointer line keeps only "rule 1-14" and "section 9" (L203), and the table of cited anchors in §7.4 omits it. Regenerating the anchor list "with the same greps" would not find it either.
  - The new env key breaks all four `saved.env` `toEqual` asserts (`permissions.test.ts:99,113,150,157`). The design only "gains assertions" (L619).
  - It says "no test pins the text" of the workspace templates (L614), which is wrong: `workspaces-w1.test.ts:57` pins it.
  - It has no allowlist for the fixture strings.
- **Holds:**
  - It keeps FEATURES.md, so `pre-release-audit.js:54` stays valid.
  - Deleting `docs/gaps/` and `ANGLES.md` is safe: I verified that no code cites them.

**(c) 4.**
- **The proof is self-certifying for prose facts.**
  - "After writing the new file, fill `anchor` from the new text" (L930).
  - There is no weak-anchor rule.
  - There is **no meaning sample** (§10.4).
  - Yet it rewrites all 853 KB of records fresh, in place, so the old text survives only in git history. For the largest body of text, the machine check cannot fail on a lost prose fact.
- **The `auto.tsv` tokens help, but only globally.** Quotes, IDs, hashes and backticked paths only need to appear *anywhere* in the new tree outside the rework folder (L945), not in the file's own targets.
- **Real strengths worth keeping:**
  - `owner-words` rows can never be dropped (L911).
  - A develop drift gate: `git diff --name-only 10af44e develop` must be empty, or the changed files are re-extracted (L1041).
- **Memory:** a changed hash is caught; an added note is not.

**(d) 4.**
- **Hard rules live in three places**, with no equality test: the start text (compressed: "B10-B13 The guard is parked… change on the owner's word"), `docs/RULES.md` (exact), and a one-line copy in `MEMORY.md`, which is outside git and cannot be tested. The workflow prompts would be a fourth. That is mechanism D4 again.
- **Status sits in three places:** FEATURES capability states, ROADMAP "state today" and HANDOFF. That is D1 again.
- After landing, the ledger closes, so only the cited anchors stay checked.
- **Plus:**
  - FEEDBACK.md is in git, where ANKIDUN's sessions see it.
  - A language-ratio test, the "Read when" test, and the PEOPLE-marker test.

**(e) 4.**
- **X8 is the worst load of the three:** 16 review files (485 KB) plus 32 memory notes (184 KB), extracted fact by fact for a full rewrite (L1029).
- X7 has 368 KB of archive and research.
- Batch E rewrites 853 KB of prose with 6 agents.
- **"No file has two writers" is false for the ledger** (L893, L1039). Every writer fills anchors into the per-old-file TSV after writing. HANDOFF's rows feed at least six new files, owned by A2, A5, A6, C1, C2 and C3, so several agents edit `facts/X1/docs-HANDOFF.tsv` at once in one shared worktree.

**(f) 6.**
- **Strongest skill test of the three:**
  - an explicit pass bar: at least 4 of 5 blind wins, plus graders 2, 3 and 6 where the baseline fails;
  - a "zero lift: delete the skill" consequence (L1083-1084).
  - But it runs **5 cases (10 runs) plus a 20-prompt trigger check**. That goes beyond the approved "three real past questions, once" (first review decision 10).
- **The trigger check cannot fail**: "Low recall is acceptable" (L1092).
- The quiet check *can* fail, though it rests on the model reporting what it sees.
- The ledger cannot fail on prose loss (see (c)).
- Mutation lines are planned (L621).

---

## maintenance-first: 44

**(a) 5.**
- **The landing rests on a false premise.**
  - Step 5 (L1212) says `tests\detached.ps1 tests\restart-check.ps1` means "the bot restarts and loads the new `bot/CLAUDE.md`. **This DMs both owners**", run by "the creator (or the session on his explicit word)".
  - The script says the opposite. `Invoke-Deploy` starts the app copy only, `restart-check.ps1:22` says "It never starts the bot", and `:67` asserts no new DM.
- **So the landing has no restart step at all.**
  - `bot/CLAUDE.md`, `autoMemoryEnabled` and `skillOverrides` never take effect within the plan.
  - Step 7's `/memory` and `/context` check is run on a bot that was never restarted. It would show the failure, but the plan does not expect that.
- **It swaps memory too early.** Step 4 replaces the memory folder *before* the deploy and any restart, while the bot still loads auto memory. With compaction re-injection, the rework itself puts its new developer `MEMORY.md` in the running bot's reach.
- **Smaller issues:**
  - Batch 0.2 copies memory into `memory-old-2026-11-12\` outside the worktree (L1054). That is harmless, but it is against round 2 decision 2: "all writing happens in the worktree".
  - The agents' copy of the hard rules is "B2, B5, B9, B12, B13", which **leaves out B1**, the Discord side-effects rule (L1054).
- **Best isolation coverage of the three:** the key and the env switch together, plus `skillOverrides` for workflow names as well as skills (L420-421).
- Landing waits for an open round question (`questions.md`) through `bun run status` (L1208). That is more reliable than relying on the creator's memory.

**(b) 8.**
- **The most systematic citation tool:**
  - `cited.ts` turns "section N" into `§N`, and "rule N" or "ข้อ N" into `§2.N`.
  - It matches a heading in either Thai or English ("การออกแบบ (Design)").
  - It has a `FIXTURES` allowlist and `retired.json`.
  - It checks code for bare names of retired files and skills.
- It is the only design that catches `bunfig.toml:1` and `pre-release-audit.js:54` by name (L984, L559).
- It keeps `§6D`, `§9` and `§2.1`-`§2.14` in HANDOFF's table of old numbers.
- **Misses:**
  - It adds `CLAUDE_CODE_DISABLE_AUTO_MEMORY` but plans only "three new cases" (L1029). The four `toEqual` asserts at `permissions.test.ts:99,113,150,157` would go red, which the design did not foresee.
  - It plans no mutation lines for the new keys.

**(c) 8.**
- **Strong:**
  - A **subsequence test** for record bodies kept as written: every non-blank old line, in order, minus the corrected lines (L919). That proves 853 KB verbatim.
  - **Memory snapshot and manifest**, plus a comparison at landing that re-extracts notes that were changed *or added* before anything moves (L1211). This is the best memory handling of the three.
  - Anchors prefer, in order, identifiers, numbers, quotes and names.
  - Weak anchors fail under 4 characters and warn under 8 characters or when found in more than 3 files.
  - A meaning sample of 10%, at least 150 rows (L1176).
  - A Thai `REPORT.md` for the owner before deletion.
- **Holes:**
  - The fallback anchor is "a distinctive substring of the new sentence", copied by the writer after writing (L928). That is self-certifying for prose facts that hold no token; only the sample backs it up.
  - Live documents get no ID or quote set check independent of the author.
  - If develop moves, the branch is "rebased" (L1202) but not re-extracted.

**(d) 9.**
- **It answers each of the six drift mechanisms with a structure:**
  - the fact-homes table;
  - `bun run status`, with an allowlist of read-only subcommands;
  - a live-state guard and a count guard;
  - unique-ID tests, with a check against IDs already closed;
  - mirror tests for the slash commands, the ADR table, the code map and the suites;
  - a generated INDEX with an equality test;
  - a test of the workflow's paths;
  - `retired.json`;
  - after landing, only the `keep:true` ledger rows stay pinned, so wording does not freeze.
- **Rules have one home**, the start text, and other files cite them by ID.
- **Risks:**
  - The regex guards are heuristic (Thai phrasing).
  - HANDOFF is not printed at start; it is reached by a pointer only.

**(e) 7.**
- **Good:**
  - The load is balanced. A7's record rows are mechanical, one `carried-verbatim` row per file.
  - Owners are explicit, batch by batch.
  - One commit per batch.
  - Every agent and batch ends on a concrete "done when" command.
- **Problems:**
  - Writers "fill or adjust the anchors after writing" in per-source `.jsonl` files (L932). That is the same lost-update race as people-first.
  - D6 runs the progress dry run without asking the owner (L1123). It spends quota beyond the approved checks.
  - The landing table, carried out as written, leaves out the creator's restart.

**(f) 7.**
- **Can fail:** the subsequence test, the 150-row sample, `cited`, the drift guards, `status.test.ts` with a fake runner, and fresh-reader questions with expected answers.
- **The with/without test is flawed.** Both arms are agents given a copy of `docs/` with no skill listing and no SessionStart text or output style (L565). So it measures the skill against a bare model, not the skill's lift over the real always-on text, which already carries "HOW WORK GOES". It can pass when the skill adds nothing in the real setup.

---

## Grafts onto session-first, the winner

**From maintenance-first**
1. **The subsequence (verbatim) test** for every record kept as written. It replaces the 3-string `record` row.
2. **Memory manifest plus a check at landing.** Compare the live folder with the manifest and re-extract notes that were changed *or added* before anything moves. Keep the snapshot as hashes plus a read of the live folder, or put it in the scratchpad, so decision 2's "all writing in the worktree" still holds.
3. **`cited.ts`**: canonical tokens (`§N`, `§2.N`, `ข้อ N`), Thai or English heading match, the `FIXTURES` allowlist, `retired.json`, and the bare-name check of retired docs and skills in code. That closes `bunfig.toml:1`, `pre-release-audit.js:54` and the fixtures.
4. **The drift tooling, whole:**
   - the fact-homes table in WRITING;
   - `bun run status` in place of the `(สด)` prose (the HANDOFF line becomes a dated snapshot);
   - the live-state and count guards;
   - unique-ID tests;
   - the four mirror tests;
   - the generated INDEX;
   - the `keep:true` pinned subset after landing, instead of freezing every anchor until v0.7.
5. **`skillOverrides` for `.claude/workflows/*.js` base names** as well as skills.
6. **Land only when `questions.md` is empty**, as checked by `status`, in addition to the creator's word.
7. **The meaning sample at 10%, at least 150 rows**, in place of 60.

**From people-first**
1. **The quiet check before the restart**, but with **every hook stripped** (no notify, guard or audit) and plugins off. Then it cannot DM anyone, and isolation is observed before the creator's start.
2. **Stop, merge, deploy, start**: the merge goes inside the stopped window, which closes the shared compaction risk.
3. **The develop drift gate**: `git diff --name-only <base> develop` over the old document paths must be empty, or those files are re-extracted.
4. **More families in the per-file ID-set check**, taken from `auto.tsv`: backticked paths and commands, ROADMAP item numbers, section numbers.
5. **A pass bar with a consequence** for the with/without test: if the skill shows no lift, fold it into WORKING and delete it. Keep it to the approved 3 cases.
6. **`owner-words` rows the checker never lets drop.**
7. **The PEOPLE.md slot test**: every scenario carries a marker, and every "รอคำตอบ Q-n" names an open question. That keeps the six open owner questions honest.

---

## Fatal flaws

I count a flaw as fatal only if it breaks a binding decision or a hard limit and no graft can fix it. By that bar, **none of the three designs has a fatal flaw.** These are the most serious items; each can be fixed:

- **maintenance-first.** Landing step 5 misreads the deploy (`restart-check.ps1:22,67`; `Invoke-Deploy`), so the landing has no creator restart. The memory swap before the restart, and the missing B1 in agents' prompts, sit alongside it. Fix: take session-first's §11 steps 5-8, install memory after the restart, and add B1.
- **people-first.**
  - The ledger certifies itself for prose facts, and there is no meaning sample, while 853 KB of records are rewritten in place. That falls short of decision 2's "a machine check proves it".
  - The quiet check inherits the production `notify.ts` hook.
  - `§6D` is lost.
  - The test count goes beyond decision 10.
  - Fix: extractors set anchors before writing, add the meaning sample, strip the hooks, add `§6D`, and keep 3 cases.
- **session-first and maintenance-first.** By default, both keep record bodies verbatim, which reopens binding decision 1. Both raise it as owner question 1 with a fallback, and maintenance-first's R2 branch is fully specified. No record writing may start until the owner answers.
- **All three.** The compaction re-injection of `bot/CLAUDE.md` and auto memory (`standard.md:118,125`) is not modelled. Fix: merge with the bot stopped.
