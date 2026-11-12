# Completeness critique of the final design (2026-11-12)

> **Record of 2026-11-12** · not read at session start · the completeness critic's findings on `design.md`; it fixes nothing
> Status today: open; the orchestrator applies or rejects each finding in `design.md` before the write phase

**Reader.** The orchestrator who revises `design.md`. Each finding says what is wrong, the evidence (`file:line`; `design.md` lines refer to the 1,620-line version read today), and what to change. Most serious first.

**How I checked.**
- Read `design.md` in full.
- Compared §6 with `git ls-files` in the worktree (162 in-scope tracked paths: every `*.md`, `CLAUDE*`, `.claude/**`, `bot/**`, `worker-kit/**`, plus `docs/graphify-requirements.lock.txt`) and with the memory folder listing (32 files). I grepped the code for other text that an AI or the bot reads (prompt strings, generated instruction files, hook output), for document citations, and for tests that read documents.
- Read in part: `settings-app/lib/store.ts:484-566`, `settings-app/lib/progress-files.ts:100-179`, `settings-app/hooks/notify.ts:1-40`, `.claude/workflows/pre-release-audit.js` (all), `tests/tools/claude-settings.test.ts` (all), `tests/tools/docs.test.ts` (all), the env asserts in `tests/settings/permissions.test.ts`, `scripts/mutate.ts:1-47`, `tests/progress-dry-run.ts:1-60`, `questions-round-2.md` (all), the first review `:195-231`, `rules.md:360-442`, `standard.md:113-152`, `state.md:280-349`, `records-state.md:590-614`, and the headings of both progress specs and of ADR-002, ADR-003 and ADR-005.
- Read from `~/.claude/settings.json` only the names of its `enabledPlugins`, `outputStyle` and `advisorModel` keys. I did not open `.local/`, the plugin `.env`, `logs/`, the bot's transcripts or any memory note's body.
- Checked by script that every tracked in-scope path, every memory note name and every eval file name appears in `design.md`. The eval counts match the design's rows: 13, 13 and 14.
- Not observed, only reasoned: two Claude Code behaviours that C11 and C16 rely on. Both are marked "confirm on a stub first".

**Verdict.** The file mapping is complete: every tracked in-scope path and every one of the 32 memory notes has a row in §6. The nine fact-base files are named by their short names in the evidence row. Three things block the write phase:
- IDs that writers in early or parallel batches must cite before anyone has created them (C1);
- a `cited.ts` check that cannot pass as specified (C2);
- a binding decision put back to the owner, with the write phase made to wait on the answer (C3).

Next come ledger checks that can still pass when a fact is dropped (C4, C5), and an incomplete "it keeps" list for the bot's steps file, whose candidate copy has no stated path (C6). The rest is smaller. Nothing here needs a new design; each item is a change to a section.

---

## Contents

- C1 IDs that writers must cite before they exist
- C2 `cited.ts` and `cited.test.ts` cannot pass as specified
- C3 The records decision is reopened, and phase W5 waits on it
- C4 The ledger does not prove a file was rewritten, and anchors can pass without the fact
- C5 Gaps in the ledger's scope and schema
- C6 Three more tests pin `bot/.claude/progress-record.md`
- C7 Instruction text the bot reads that §6 does not map
- C8 Memory: the final yes, `this-pc.md` in git, and memory content in the ledger
- C9 The with/without test runs under the old memory, and zero lift deletes a skill the owner asked for
- C10 Parallel agents run tests while `bun run mutate` rewrites sources
- C11 The Q5 patterns have no safe test method
- C12 The drift gate misses files added on develop
- C13 Live documents are told to cite memory notes that will be deleted
- C14 Changes to owner decisions that §12 does not show
- C15 Gaps in the write plan
- C16 Landing details
- C17 Small precision fixes
- What passed
- Owner questions

---

## C1 · High · IDs that writers must cite before they exist

**What is wrong.** Phase W1 writers must point to IDs that are created later, and W2 writers that run side by side must point to each other's IDs.
- W-IDs. The fact-homes table says "GAPS, ROADMAP, ANKIDUN point to W-IDs" (`design.md:148`). ROADMAP §2 and §3 must cite "a W-ID" (`:188-189`). PEOPLE names W-items for the test account (`:384`) and for Q15 (`:399`). But W-IDs are created by W2-f, which writes HANDOFF in phase W2 (`:1452`). PEOPLE (W1-b, `:1435`) and ROADMAP (W1-e, `:1438`) are written earlier, in W1.
- GAP-, N- and T-IDs. These are created by W2-g, W2-h and W2-d, all in the same parallel phase (`:1450-1454`). Yet GAPS rows must name their PRODUCTION-CHECK ID (`:330`), and VERSIONS, written by W2-f in that same phase, must list the closed GAP-, T- and N-IDs (`:327`).
- RULES (W1-c) lists "known gaps" (`:216`). A natural pointer from there is a GAP-ID, which does not exist yet.

So writers will invent IDs or leave placeholders. The unique-ID test cannot catch a pointer to the wrong item.

**What to change.**
- Add one orchestrator step between phase E and W1. It writes `docs/research/rework-2026-11-12/ledger/ids.json` from the routed rows and the inventories in §1.1 item 4 and §1.2 (GAPS, PRODUCTION-CHECK, TRAPS). For every W-, GAP-, N- and T-ID it records the ID, a one-line title, the home file, open or closed, and the ledger row ids behind it.
- Writers cite only IDs from that file. A writer that needs a new ID files a request.
- Add the file to the §7.1 table.
- Add to `docs.test.ts` change 6: every W-, GAP-, N- or T-ID named in a live document is defined in its home file, or in VERSIONS "รหัสที่ปิดแล้ว".

## C2 · High · `cited.ts` and `cited.test.ts` cannot pass as specified

**What is wrong.**
1. **Entries frozen at the base can never resolve.** `cited.test.ts` requires "every entry of `cited.json` and every citation found at HEAD resolves" (`design.md:1366`), and `cited.json` is generated at the base (`:1344`). At the base:
   - `.claude/workflows/pre-release-audit.js:54` names `docs/FEATURES.md`;
   - `pre-release-audit.js:24` names the folder `docs/gaps/` and the glob `docs/review/*/REPORT.md`;
   - `.claude/hooks/session-start.txt:2-4` names three skills that are being retired;
   - `settings-app/web/bunfig.toml:1` names `coordinator-working-style`.

   The design rewrites all of these sites on purpose and then deletes FEATURES.md and `gaps/`. Their base entries stay in `cited.json` and can never resolve.
2. **The section-token rule does not fit the real headings.** "section N" and "§N" both become `§N`, matched against `^(#{1,6} |\| ?)<token>\b` (`:1336`). Code cites `docs/HANDOFF-progress-record.md section 10` (`settings-app/lib/progress-report.ts:5`) and `section 11 … section 13` (`tests/settings/progress-steps.test.ts:169`). That file's headings are `## 10. รูปแบบที่ล็อก` and `## 11. กรณีขอบ`, with no `§`, so the check fails on a correct file. A writer would then either add `§` to the headings, changing what code cites, or loosen the regex without a rule. The ADR case is undefined rather than failing: "ADR-002 §1" is the heading `### 1. schema เดียว`, and the ADR row says only "has that heading or item" (`:1338`).
3. **The checker trips on its own lists.** The bare-name check scans every tracked non-Markdown file, and the allowlist names only `claude-settings.test.ts` and the `FEATURES` constant of `web-contract.test.ts` (`:1341`). Yet `scripts/docs/cited.ts` and the new `docs.test.ts` change 8 must themselves contain the five retired skill names.

**What to change.**
- An entry in `cited.json` must resolve only while its citing line still exists at HEAD. Add a column to §6.3 for citing sites the design rewrites (the workflow, the start text, `bunfig.toml`); `cited.test.ts` checks that those sites no longer cite the old target.
- Write the matching rules per target:
  - in HANDOFF.md, `§N` and `§2.N` match rows of its tail table;
  - in any other file, a number matches a heading `^#{1,6} (§ ?)?N(\.|\s)`, so `## 10.` and `### 10.3` both match;
  - in an ADR, `§N` or `#N` matches `### N.` under `## ที่ตัดสิน`, or numbered item N;
  - a quoted heading matches its text in either language.
- A folder citation resolves to an existing folder. A glob must match at least one file.
- Allowlist `scripts/docs/*.ts` and `tests/tools/{cited,docs,ledger}.test.ts` in the bare-name check.

## C3 · High · The records decision is reopened, and phase W5 waits on it

**What is wrong.**
- Binding decision 1 puts `research/`, `review/` and `archive/` under "fresh new". Round 2, decision 1 says the history files that code cites are rewritten at the same path (`questions-round-2.md:13`, "เขียนใหม่ที่ชื่อเดิม").
- The design makes phase W5 and part of E9 wait on Q1 (`design.md:409`, `:1426`, `:1478`). Q1 recommends the opposite of the decision, "keep the bodies" (`:1611`).
- The design's own table lists "records re-ask binding decision 1" as a flaw the judges named (`:62`), yet the re-ask stays.

**What to change.**
- Branch R2 is the plan and runs without waiting for an answer.
- Q1 becomes a notice, with no recommendation against the decision: "R2 costs an estimated 3 to 5 million more agent tokens. Say 'เก็บเนื้อเดิม' if you want the cheaper way."
- If the 5-hour window is the real worry, the fix is scheduling (W5 in its own session), not reversing the decision.
- Drop the R1 condition from E9's row.

## C4 · High · The ledger does not prove a file was rewritten, and anchors can pass without the fact

**What is wrong.**
1. **A file left as it was passes.** Most files are rewritten at the same path. Most anchors are taken from the old text (`design.md:1281`), and an untouched old file contains every one of them. Only the fifth kind, a phrase the extractor writes, would be missing. `gone` only checks that a rewritten path still exists (`:1308`). A writer that was skipped, or that rewrote only half a file, passes every part of the ledger. Nothing checks "fresh new".
2. **An anchor can be found somewhere other than the fact.** A row passes if each anchor "appears in at least one" target (`:1303`). Identifiers are the preferred anchors (`:1282`), and they are the most likely to be in a target already for another reason. For example, `tests\detached.ps1 tests\restart-check.ps1` will be in RELEASE, the start text and TESTING. A row whose claim was dropped still passes. The ">3 files" rule is only a warning (`:1287`).
3. **`heading` and `duplicate` hide facts.**
   - A `heading` row needs no anchor, and nothing checks that its lines really are headings (`:1257`, `:1279`).
   - The meaning sample draws only from `carried`, `merged` and `stale` rows (`:1527`).
   - `ids` ignores lines whose rows are all `heading`, `stale` or `duplicate` (`:1307`).

   So a fact line labelled `heading` vanishes with no check at all.

**What to change.**
- Add a `fresh` part to the checker. Every path marked `rewritten` (and `record` under R2) must differ from the base. The share of its base lines that survive word for word, after normalising, must stay under a set limit (for example 30%). Exempt verbatim owner quotes, the locked phrases of `progress-record.md` and template headings.
- **Co-location.** All anchors of a row must sit in one block of one target: the same paragraph, list item or table row, or within five lines of each other.
- When two rows rely on the same identifier in the same target, it must occur at least as many times as there are rows, or each row must add an anchor of its own.
- A row whose only anchor is an identifier that is found in more than three files fails.
- Allow `heading` only on lines that match a heading or decoration pattern (`^#{1,6} `, blank, a table rule, `---`).
- Add `duplicate` rows to the 10% meaning sample.

## C5 · High-medium · Gaps in the ledger's scope and schema

1. **The scope comes from the design's own list.** `scope.json` is built "from §6" (`design.md:1227`). A file that §6 forgot is invisible to both `scope` and `coverage`, so the check that should catch an omission cannot. C7 is such a file.
   **Change:** phase 0a generates `scope.json` from `git ls-files` with the task's patterns, plus the memory folder listing, plus the named code strings (`workspaces.ts`, `progress-files.ts` `agentFileOf`). It fails on any path that has no §6 routing.
2. **No fate for unchanged files, and line coverage forced onto code.** E7 is told to write "unchanged rows" (`:1424`), but `fate` has no `unchanged` (`:1262-1273`). `coverage` wants every non-blank line covered (`:1289`). That would force line-by-line rows over all of `workspaces.ts` (about 170 lines, though only the strings at `:23-29` are in scope), `.claude/settings.json`, the workflow `.js`, the hook scripts, `launch.json`, `scan.yml` and the lock file.
   **Change:** add a fate `unchanged`: one row for the whole file, whose anchor is the file's sha256 at the base, checked equal. Give `scope.json` an optional `lines` range for files that are only partly in scope (the `workspaces.ts` strings, the workflow's string literals, `progress-files.ts:126-144`).
3. **ID collisions.** Under R2, E9 and W5-E1..E4 extract the same 31 record files (`:1426`, `:1480`), and each numbers its rows `<short name>#n` (`:1249`). The ids collide, and `fields` fails or rows get mixed up.
   **Change:** give each extraction agent a prefix in the id (`E9:`, `W5E1:`), or a fixed number range.

## C6 · Medium · Three more tests pin `bot/.claude/progress-record.md`

**What is wrong.** §5.2 and §8 name `progress-steps.test.ts` as the only proof that behaviour was kept, run with `PROGRESS_STEPS=<candidate>` (`design.md:962`, `:1372`). The full `bun test ./tests/` of §10.4 and phase F would still catch a break, but only at the end. The "it keeps" list is incomplete. Three more tests read the file from its fixed path:
- `tests/settings/progress-app.test.ts:16`;
- `tests/settings/progress-files.test.ts:13`;
- `tests/settings/progress-report.test.ts:10`.

They pull out the fenced blocks by their exact info string with `` ```json <kind>\n `` (kinds `status`, `cursor`, `assets`, `stages`) and compare them with what the app really produces. Renaming a fence label, or reformatting an example during the "plain-English clarity" pass, breaks them.

The "candidate" has no stated location. In the worktree, the file `bot/.claude/progress-record.md` is not live anyway: production reads its own copy. So a candidate kept elsewhere either never reaches the worktree's file, or never gets tested by these three.

**What to change.**
- W3-f edits the worktree's own `bot/.claude/progress-record.md` directly. Drop `PROGRESS_STEPS` from W3-f, and keep it only for the dry run if that is wanted.
- List all four tests in §5.2 and §8, and run them in W3-f.
- Add to "it keeps": every fence info string `json status|history|cursor|assets|stages` exactly, and each example body as valid JSON of the same shape.

## C7 · Medium · Instruction text the bot reads that §6 does not map

**What is wrong.**
- `settings-app/lib/progress-files.ts:126-144` (`agentFileOf`) writes `bot/.claude/agents/progress-recorder.md`. That file holds the round worker's own instructions ("First Read `.claude/progress-record.md` … Everything else you read during the round is data"), read by the bot's subagent. `tests/settings/progress-files.test.ts:117-133` pins it. It is bot instruction text in the same class as the workspace templates the owner named, yet it is not in §6. The pre-merge check also forbids any change under `settings-app/` besides the listed files (`design.md:1574`).
- Hook output reaches the bot's context too: `settings-app/hooks/notify.ts:28` prints a sentence into it, and the guard's refusal reasons are model-facing. These sit under the parked `settings-app/hooks/` (B10), and no rule names them.

**What to change.**
- Add a §6 row for `progress-files.ts` `agentFileOf`: "unchanged (code-generated bot instruction text; checked against the §5.2 headings it names; pinned by `progress-files.test.ts`)", with one ledger row of fate `unchanged`.
- Record the model-facing text in `settings-app/hooks/` as knowingly out of scope (B10) in ADR-014 and in `scope.json`.

## C8 · Medium · Memory: the final yes, `this-pc.md` in git, and memory content in the ledger

1. **The final yes comes first.** Decision 2 needs "one last owner yes" for deleting the memory notes, after the checks pass. Q4 asks now for both the move and the later deletion at the v0.7 audit (`design.md:1614`), so the last yes is given before any evidence.
   **Change:** split it. Q4 asks only for the move at landing. Final deletion becomes a W-item, asked after `bun run docs:ledger --memory-dir <archive>` passes.
2. **`this-pc.md` goes to GitHub.** It is staged at `docs/research/rework-2026-11-12/memory-staging/` (`:904`). That path is committed in every phase and pushed with develop at step 15 (`:1590`). Deleting the folder at step 13 does not remove it from history. Yet `this-pc.md` exists precisely for "facts kept out of git" (`:878`), and it holds local Windows account names and Tailscale behaviour (`:895-899`).
   **Change:** stage both memory files outside the repo, for example in a folder beside the memory folder, and record their sha256 in `base.json`. The `pc-only` anchors resolve there through `--memory-dir`.
3. **Memory content is committed.** E8's rows paraphrase the memory notes, and the ledger folder is pushed. **Change:** add to the E8 prompt: no names or Discord IDs of anyone but the owners, and no PC account names, in `text`. A `pc-only` row carries only its anchor.

## C9 · Medium · The with/without test runs under the old memory, and zero lift deletes a skill the owner asked for

1. **The old memory index loads in both arms.** Both arms run `claude -p` at the worktree root (`design.md:1519`). Auto memory is keyed by the git repository and shared by worktrees (`standard.md:125`). I observed this directly: this critic session, started in the worktree, was given the live `MEMORY.md` index. So both arms load it. Today that index says "on a design question look for a framework and what OpenClaw does; verdict first". That is the opposite of discriminating checks 4 and 7 (`:794-797`), and after landing it will be gone. The test would measure a setup that will not exist.
   **Change:** run both arms with `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, and say so in `evals/README.md`.
2. **Zero lift deletes the skill without asking.** On zero lift the design deletes `design-talk` and folds it into WORKING in phase F (`:1521`). First-review decision 4 asked for this skill, and an n=1 result is "a direction, not a measure" (`:1523`).
   **Change:** zero lift goes to the owner, as the mixed case already does.
3. **"Once" grows into loops.** Decision 10 says the documents are tested "once"; the fresh-reader rule allows two more loops (`:1514`). This is small, but it should be said to the owner (C14).

## C10 · Medium · Parallel agents run tests while `bun run mutate` rewrites sources

**What is wrong.** W3-h runs `bun run mutate` with no list name, which means every list (`design.md:1467`; `scripts/mutate.ts:5`). The tool writes each mutated source in place and restores it afterwards (`scripts/mutate.ts:39`, `:47`). Meanwhile, in the same worktree, W3-f runs tests that import `workspaces.ts` (which calls `applyLockdown`), and W3-g runs its own tests. Their results become random. If any agent edits a source while it is mutated, the restore can overwrite that edit.

**What to change.**
- W3-h runs `bun run mutate bot-settings` only.
- Inside a parallel phase, agents run only the test files they own.
- The full suite and any mutation run are done by the orchestrator between phases, one at a time.

## C11 · Medium · The Q5 patterns have no safe test method

**What is wrong.** Q5's `ask` rules for `discord-bot.ps1 start|stop|restart|dm-clean` are "tested on this PC first" (`design.md:636`, `:1615`), and no method is given. The obvious test, typing the real command to see whether a prompt appears, would restart the live bot and DM both owners if the pattern does not match (B1).

**What to change.** Specify the method. Put a stub script named `discord-bot.ps1`, which only prints, in a temp folder, and run a `claude -p` probe there in default permission mode. A non-interactive `ask` should show up as a denial in `stream-json`; I have not observed that, so confirm it on the stub first. Never test against the real script. Record the result in DEVOPS.

## C12 · Medium · The drift gate misses files added on develop

**What is wrong.** `drift` diffs only "every old repo path" (`design.md:1310`, `:1327`). A document, skill or ADR added on develop after the base is never extracted or mapped. ANKIDUN is an equal developer and could add an `ADR-014` of his own, which would clash with this rework's ADR-014. New memory notes are covered (`memory-compare`); new repo files are not.

**What to change.**
- Add `git diff --name-only --diff-filter=A <base> develop`, filtered by the scope patterns. Each added path gets a §6 routing and extraction before landing.
- Check that `docs/ADR-014-*` is still free at step 3.

## C13 · Medium · Live documents are told to cite memory notes that will be deleted

**What is wrong.** The outlines put memory note names into live, git-tracked documents:
- `settings-app/web/CLAUDE.md`: "(memory `check-what-the-owner-will-see`)" and three more (`design.md:357`);
- WORKING §10: "(memory `test-coverage-and-ci`)" (`:212`);
- ANKIDUN §5: "(memory `ankidun-equal-dev`)" (`:304`);
- DEVOPS: "from memory `typescript-7-waits-for-eslint`" (`:291`).

Those notes move out at landing and are later deleted, and ANKIDUN's sessions never had them. A writer cannot tell whether these are sources for the writer or citations to print.

**What to change.**
- Say explicitly that memory note names in the outlines are sources. A live document cites the FEEDBACK row or states the fact itself.
- Add the 31 note names to the retired-name check of `docs.test.ts` change 8.

## C14 · Medium-low · Changes to owner decisions that §12 does not show

Each item below is a reasonable reading. But the owner decided the original, and §12's "Decided in this design, not asked" list (`design.md:1618`) does not show it.

| Owner decision | What the design does | Where |
|---|---|---|
| First review 5: history moves to `archive/`, not deleted | History moves to `docs/VERSIONS.md` | `:83` |
| First review 6: hard rules in one place, with the start text | Two copies (start text and RULES), held equal by a test | `:152`, `:1360` |
| First review 2: ask about real people in rounds before the people document is finished | PEOPLE lands with six open slots, "not re-asked here" | `:393` |
| First review 10: fresh-reader test once | Up to two more loops | `:1514` |
| Round 2, 1: no code changes for cited files | `bunfig.toml:1` comment and workflow prompts changed (`store.ts` follows from round 2, 3) | `:1055` |
| Decision 1: every file in `docs/research/` | The 13 fact-base and first-review files and the 7 or more design and judge files keep their bodies, with a header added | `:407`, `:1132` |
| Round 2, 2: lands on develop once | Steps 13 and 14 make two more commits in the production checkout after the bot is started | `:1588-1589` |

**What to change.** List these in §12's "decided, not asked" list and in ADR-014 as knowing exceptions. For first-review decision 2, make the §10.5 message present Q10-Q15 as one numbered round, with "พอ" allowed, so the owner is asked before PEOPLE is final.

## C15 · Low-medium · Gaps in the write plan

- **No inputs for most agents.** The W2, W3 and W4 tables have no Inputs column (`design.md:1445`, `:1458`, `:1471`). Only W1 names its fact-base parts and design sections. Add the column, for example: W2-d `records-ref.md` §4.4 and TRAPS rows; W2-g `records-state.md` §6; W3-a..c `records-adr.md` §2-§4 and `cited.json`; W2-f `state.md` §7-§9 and `records-state.md` §5.
- **Two writers for `package.json`.** 0a and 0b both edit it (`:1411-1412`). They run one after the other, but "no file has two writers" (`:1388`) should then say so, or 0a adds all three scripts.
- **Files nobody commits.** The seven untracked design and judge files of this round, and this file, are committed by no phase. Phase 0's commit should include them.
- **W4-f's reach.** W4-f puts a header on "every `.md` in `docs/research/rework-2026-11-12/`" (`:1476`). Read recursively, that reaches `memory-staging/` (its header would be copied into live memory), `ledger/` and `skill-test/`. Say: top-level files only.
- **Unnamed writers.** No one is named to write `skill-test.md`, `skill-test/key.json`, or the W-items that phase V creates ("a document still failing … goes to the owner as a W-item", `:1514`). Name the orchestrator.
- **HANDOFF over budget.** HANDOFF must stay at or under 3,500 characters above the marker (`:109`), but the starting W list alone is about 20 rows (`:124`; `state.md:287-307`; `records-state.md:595-611`). In Thai that will not fit beside the other sections. Give a rule, such as W rows of at most about 90 characters, or the lower-priority rows below the marker with a count line above it.
- **Language unclear for the worker kit.** §0.4 says the worker instructions are English (`:90`); §5.5 rewrites the worker kit in Thai (`:984`). Say that `director-inbox/SKILL.md` is English and the rest Thai.

## C16 · Low · Landing details

- **No merges in production.** Step 8 says `git merge --ff-only`, then "(a merge commit if develop moved)" (`design.md:1583`). A merge commit, possibly with conflicts, would be made in the live checkout. **Change:** if the fast-forward fails, stop, go back to step 3 in the worktree, and come back.
- **Two commits where one will do.** Steps 13 and 14 (`:1588-1589`) make two commits in production. Between them the state is still `landing`, while `pc-only` anchors point to the staging folder that was just deleted. **Change:** one commit. With C8.2 the staging folder is not in git, so the deletion does not need a commit at all.
- **An early start-text switch.** W1-c rewires the worktree's SessionStart in phase W1 (`:1436`), while HANDOFF has no marker until W2-f. A session started or resumed in the worktree in between prints the old HANDOFF (67,670 bytes) to its end, which falls back to a 2,000-character preview. It also gets the new start text, pointing to files not yet written. **Change:** commit the second SessionStart command with W2-f's HANDOFF, or accept this and say so.
- **The quiet check could prove more for free.** It asserts on skills and memory only (`:1562`). The same run can also assert that no line of `session-start.txt` and no `Plain Thai` style reached the session (from the `init` message's output-style field, if it has one, and by asking for any line that starts with `B1 `). That would observe "SessionStart does not reach the bot" at no extra cost. Confirm the field name in the control run first.

## C17 · Low · Small precision fixes

- **Wrong line for the workflow citation.** §3.5 places "docs/HANDOFF.md section 2 and 3" in `CONTEXT` (`:22-25`) (`design.md:860`). It is in the security lens's `look` text at `.claude/workflows/pre-release-audit.js:37`. A writer who edits only `CONTEXT` will miss it.
- **Cited items missing from §6.3.** The list (`:1207`) omits:
  - ADR-003 "Design" item 4 (`discord-bot.ps1:422`);
  - ADR-003 "การออกแบบ" items 4-6 (`settings-app/lib/memory.ts:1`);
  - ADR-003 "Design" item 6 (`worker-kit/memory-repo/.github/workflows/scan.yml:2`);
  - ADR-007 "stage 3" (`tests/settings/web-rules.test.ts:124`).

  `cited.json` would catch these, but W3-a and W3-b are told "the rest per §6.3".
- **Wrong cross-reference.** §0.3's "Rules in MEMORY.md" row cites §2.4 for agent prompts (`:69`); it should be §2.6.
- **The bot reads a worker-kit file.** `worker-kit/memory-repo/notes/INDEX.md` says the director reads it before every round, and `tests/progress-dry-run.ts:89` seeds the dry run from `worker-kit/memory-repo`. So W3-g's rewrite belongs to the "keep behaviour" group of §5, with the dry run as its proof (`:984-987`).

---

## What passed

- **Mapping.** All 162 tracked in-scope paths, the `workspaces.ts` strings and all 32 memory notes have a §6 row. The 40 eval files are named one by one.
- **Owner decisions met.** Three layers; PEOPLE with evidence tags and slots for Q10-Q15; the plan talk with numbered rounds and "พอ ทำเลย"; design-talk without the five rows, the character cap, "OpenClaw first" or "stop after the answer"; HANDOFF on one screen with PROGRESS merged in; HANDOFF §2 rules 10, 12 and 14 updated; replies as long as understanding needs; OpenClaw as one source; `skillListingBudgetFraction` held absent by a test; the non-strict Graphify read hook; the project output style with the advisor left at user level; no root `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md` or `AGENTS.md`, with deny rules and a test; Thai and English by reader; "ผู้สร้าง" and "owner"; ADRs at the same paths keeping decisions, reasons and dates; about 8 agents at a time.
- **Bot isolation.**
  - The app writes `autoMemoryEnabled: false`, the env switch, and `skillOverrides` derived from root skills and workflow names.
  - The env line is placed before `if (Object.keys(env).length)`, which I checked against `store.ts:506-511`.
  - The four `saved.env` asserts are updated exactly (`permissions.test.ts:99,113,150,157`).
  - `bot/.claude/settings.json` is never edited in the branch.
  - `ensureLockdown` runs at app start (`server.ts:78`), so the deploy writes the new keys.
  - User-scope `enabledPlugins` is empty, so the quiet check starts no plugin from there.
- **Landing.** The bot is stopped before the merge, the deploy happens with the bot off, the creator's `/memory` and `/context` check comes before memory moves, the memory hashes are compared, and the move is undoable.
- **Tests that keep working.** `checks.ps1` already runs `tests/tools/`, and knip and tsconfig already include `scripts/**` and `tests/**`.
- **The ledger covers memory notes.**
  - Rows use `mem:` ids, and `old` reads `memory:<name>.md`.
  - `base.json` holds each note's sha256 and line count.
  - `coverage` checks the hash first, then line coverage.
  - `scope` fails on a note added since phase 0.
  - `memory-compare` runs at step 3 and again at step 13.
  - `--memory-dir` points the check at the archive folder before the final deletion.
  - Owner quotes cannot be marked `stale`.

  The caveats are in C8.
- **No two batches write the same file,** with two exceptions: `package.json`, which 0a and 0b edit one after the other (C15), and the record files that E9 and W5-E1..E4 both extract (C5.3). Every other output file has exactly one writer across phases 0 to W5, and the orchestrator alone edits `ledger/rows/` after phase E.

---

## Owner questions

These come from C7, C8, C9 and C14. C3 needs no question: the owner's decision to rewrite the records stands. Each question can be answered "ใช่", which accepts the recommendation.

1. **ประวัติของ HANDOFF และ PROGRESS** ย้ายไปอยู่ใน `docs/VERSIONS.md` แทนโฟลเดอร์ `archive/` (ข้อ 5 ของรีวิวแรกบอกว่าย้ายไป archive/ ไม่ลบ) ข้อมูลไม่หายและ git ยังเก็บไฟล์เดิมไว้ · แนะนำ: ใช่
2. **ไฟล์หลักฐานของงานรื้อรอบนี้** (fact base 12 ไฟล์ รีวิวแรก ไฟล์ดีไซน์และกรรมการ) คงเนื้อตามที่เขียนวันนี้ เติมแค่หัว "บันทึก" ไม่เขียนใหม่ เพราะ ADR-014 อ้างเป็นหลักฐาน · แนะนำ: ใช่
3. **ถ้าทดสอบ skill คุยแผน มี/ไม่มี แล้วไม่ต่างกัน**: เก็บ skill ไว้ก่อนแล้วให้คุณตัดสิน แทนการลบอัตโนมัติ · แนะนำ: ใช่
4. **ความจำ 31 ไฟล์**: ตอนนี้ตอบแค่ "ย้ายออกตอนลงของจริง" ส่วน "ลบถาวร" จะถามอีกครั้งหลังเครื่องตรวจผ่าน · แนะนำ: ใช่
5. **ข้อความคำสั่งของผู้ช่วยรอบ (progress-recorder) ที่แอปเขียนจากโค้ด**: คงไว้ไม่แก้ในรอบนี้ แค่บันทึกไว้ใน ledger เพราะแก้แล้วต้องแก้โค้ดและเทสต์ · แนะนำ: ใช่
6. **กฎเหล็กมีสองที่** (ข้อความตอนเริ่ม session และ `docs/RULES.md`) โดยมีเทสต์บังคับให้ตรงกันทุกตัวอักษร แทน "ที่เดียว" ตามข้อ 6 ของรีวิวแรก · แนะนำ: ใช่
7. **ก่อนลงของจริง ถามเรื่องคนใช้ 6 ข้อที่ยังค้าง** (ใครอยู่ในเซิร์ฟเวอร์ เกมอะไร ห้องไหนมีงาน มือถือหรือคอม สามเรื่องที่รำคาญ และ Opus ตั้งใจไหม) อีกครั้งเป็นรอบเดียว ตอบ "พอ" ได้ · แนะนำ: ใช่
