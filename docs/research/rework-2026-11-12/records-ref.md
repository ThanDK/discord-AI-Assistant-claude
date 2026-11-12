# Working reference docs: what each means for the rework (2026-11-12)

Reader: the team rebuilding every document an AI session reads. The owner's word for this round: "ใช่รอบนี้ห้ามใช้สกิลเดิม rework doc นะ ควรอิงที่ส่งเท่านั้น เพราะสกิลเดิม มันพังมาก เรา rework from root เลย ทั้ง doc เอาให้ดีจริง". So the repo's own skills were not used as guidance here. Where a recommendation leans on a principle, the source is one the owner sent (listed below).

Files covered, all read in full: `docs/TRAPS.md` (96 lines), `docs/TESTING.md` (56), `docs/SYSTEM-MAP.md` (116), `docs/DEVOPS.md` (122), `docs/DEPENDENCIES.md` (110), `docs/LOCAL-RUN.md` (170), `docs/PRODUCTION-CHECK.md` (201), `docs/RESEARCH.md` (63), `docs/graphify-requirements.lock.txt` (56). Line counts: `wc -l`.

## Contents

1. Guidance used
2. Findings that cut across all nine files
3. What constrains any move (tests, code comments, pointers)
4. One section per file
5. TRAPS.md: every row classified
6. Agreement and disagreement with the first review
7. Summary table
8. Unverified, and what this reader did outside reading
9. Questions only the owner can answer

## 1. Guidance used (owner-sent sources only)

- **Anthropic, "Skill authoring best practices"** (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices, fetched 2026-11-12). Four sections apply to these files:
  - "Avoid time-sensitive information": put superseded material in an "Old patterns" section, out of the main text.
  - "Structure longer reference files with a table of contents": the threshold is over 100 lines. None of the nine files has one.
  - "Observe how Claude navigates Skills": content a model never opens is either unneeded or badly signalled.
  - "Concise is key": add only context the model does not already have.
- **mattpocock `writing-for-agents`** (`C:\Skill\mattpocock-skills\skills\productivity\writing-for-agents\SKILL.md`):
  - Line 79: the environment (config files, the directory layout, command output) is a source of truth, and a document that restates it is a cache. Cache only what looking cannot find: the convention, the reason, the gotcha.
  - Line 43: "sprawl" is a document too long even when every line is live.
  - Line 12: a pointer's wording decides when the material is reached.
  - Line 39: progressive disclosure moves reference behind a pointer so the top stays legible.
- **Claude Code sandboxing docs** (https://code.claude.com/docs/en/sandboxing), used to check RESEARCH.md §4.
- **Anthropic pricing page** (https://platform.claude.com/docs/en/about-claude/pricing), used to check RESEARCH.md §5.

## 2. Cross-cutting findings

1. **Four of the nine were moved on 2026-11-11 "without editing the wording".** TRAPS:3, TESTING:3, SYSTEM-MAP:3 and DEPENDENCIES:3 say so; ADR-012 lines 64 and 160–163 record the choice. They therefore still carry pointers into a HANDOFF that no longer holds those sections:
   - TESTING:44 cites "§9" and TESTING:51 cites "กฎข้อ 5".
   - TRAPS:76 and TRAPS:81 cite "§7". HANDOFF §7 is now a stub that points to TESTING (HANDOFF.md:182–186).
   - PRODUCTION-CHECK has stale pointers for a different reason: it is an old document that was never updated, not a moved one.
     - It cites HANDOFF "§5 ข้อ 3", "§6A", "§7", "§8" and "§9".
     - Its A2 cites ROADMAP "Decisions to review". `grep` finds no such heading; ROADMAP now has only "Owner checklist" at line 76.
2. **Dated numbers and restated facts drift within a day.** This is the "cache" failure of writing-for-agents:79.
   - SYSTEM-MAP's line counts were measured on 2026-11-11 (SYSTEM-MAP:62). Today 11 rows differ by more than 2% (section 4.3).
   - The route count went from 53 to 58 (SYSTEM-MAP:97 against a `grep` of `api('`).
   - TESTING carries three generations of pass counts (TESTING:5, 7, 9), and its own code-block comment says `checks.ps1` is 9/9 (TESTING:12). `scripts/ci/checks.ps1` now has 13 local steps (lines 56–140), which TESTING:5 also says.
3. **One obsolete statement appears in three files.** "check-toolchain FAILs at git until the owner updates" is in TESTING:25, DEVOPS:119–120 and PRODUCTION-CHECK B3. A run of `scripts\check-toolchain.ps1` today gave all six rows PASS, exit 0 (git 2.56.0.4 against a floor of 2.56.0.4).
4. **Two files are one-off checklists for a merge that is finished**: LOCAL-RUN and PRODUCTION-CHECK. Both carry a banner saying "written for v0.5.6, not updated for v0.6.x" (LOCAL-RUN:3, PRODUCTION-CHECK:3). Yet they are among the most-read of the nine (point 5). The likely reason: the memory index line "Read the docs first" tells sessions to read them before acting on ANKIDUN's work (MEMORY.md index, quoted in this session's context). This is an inference from the pointer, not measured.
5. **Usage evidence is thin, and the denominator is small.** Method: count Read and Grep tool calls naming each file in the dev transcripts under `C:\Users\potat\.claude\projects\C--Discord-Project\*.jsonl`.
   - **Sessions that read each file, across all 16 transcripts:** LOCAL-RUN 8, PRODUCTION-CHECK 6, DEVOPS 6, TESTING 2, SYSTEM-MAP 2, TRAPS 1, DEPENDENCIES 1, RESEARCH 1. Seven of the 16 transcripts were active since 2026-11-11.
   - **TRAPS, TESTING and SYSTEM-MAP have existed as files since 11-11.**
     - `e33dfa04` created them and `bac8d6ce` is this run, so neither counts.
     - Four sessions started on 11-10 were still being modified after 11-11 (`c2e97f9d`, `d1e03568`, `f333c900`, `ff9791dc`). They may have overlapped with the new files, and none of them read any of the three by Read or Grep.
     - That leaves one independent session that clearly could have: `53f65195`, which built `/progress-record` and is 6,494 lines long.
   - **What `53f65195` read:** TESTING 4 times, SYSTEM-MAP once, PRODUCTION-CHECK twice, TRAPS 0 times.
   - **What it wrote:** it edited TRAPS 13 times, adding the rows for traps it hit (TRAPS:8, 10, 11).
   - **Its other contact with TRAPS:** 16 shell commands mention TRAPS. The 3 I could read were `Get-Content` calls made in order to edit; the other 13 were not inspected.
   - **Hedged reading:** in the one session that counts, the trap log was written to and not consulted. This fits Anthropic's "Ignored content" signal.
6. **No file has a table of contents, though five are over 100 lines** (PRODUCTION-CHECK 201, LOCAL-RUN 170, DEVOPS 122, SYSTEM-MAP 116, DEPENDENCIES 110). TRAPS is 96 lines, but they hold 55,146 bytes in one flat table.

## 3. What constrains any move

- **`tests/tools/docs.test.ts`:**
  - Every file and folder in `docs/` must be named in `docs/INDEX.md`, and nothing gone may be named there (lines 45–51).
  - Every link from a live document must resolve (lines 20–31).
  - Every backticked `docs/...md` in a live document must exist (lines 34–42).
  - "Live" covers `docs/` minus `archive/`, `review/` and `research/`, plus `.claude/skills/` and `README.md` (line 15–16).
  - Moving a file into `docs/archive/` therefore means updating INDEX and every live link and backtick in the same change.
- **Code and config that name these files:**
  - `toolchain.json:36` feeds `docs/graphify-requirements.lock.txt` to the OSV scan, through `scripts/ci/scan.ts`.
  - `.github/workflows/ci.yml:1`, `scripts/ci/checks.ps1:8` and `.claude/hooks/work-root.mjs:2` cite `docs/DEVOPS.md`.
  - 13 code comments cite `docs/LOCAL-RUN.md`. Ten of them use it as the explanation of `bot.claudeConfigDir`:
    - `discord-bot.ps1:92`
    - `settings-app/lib/child-env.json:2`
    - `settings-app/hooks/guard.ts:242`
    - `settings-app/lib/project.ts:14`
    - `settings-app/lib/store.ts:257`
    - `settings-app/lib/transcripts.ts:8`
    - `settings-app/lib/settings/schema/bot.ts:104`
    - `tests/guard-test.ts:41,336`
    - `tests/settings/config-dir.test.ts:1`
  - The other three cite it for other reasons:
    - `discord-bot.ps1:32` and `settings-app/cli/slash-remove.ts:2` cite it for why `slash-remove` exists: commands registered by a local test on a shared bot.
    - `settings-app/lib/gateway.ts:119` cites LOCAL-RUN test 3, the online-status check.
  - `tests/settings/progress-steps.test.ts:41` cites PRODUCTION-CHECK G2.
- **Pointers in live docs** (`grep`):
  - README:162, 197–200
  - HANDOFF:38, 117, 146, 184, 217–219, 245 (line 245 is a backticked `docs/RESEARCH.md`)
  - ROADMAP:7, 74, 82
  - GLOSSARY:32, 34
  - VISION:118
  - HANDOFF-progress-settings:179, 219
  - `gaps/slash-and-dm.md:5–6`, `gaps/testing.md:14`, `gaps/merge-2026-11-05.md:17` (a backticked `docs/LOCAL-RUN.md`)
  - The skills being replaced also point here: coordinator-working-style SKILL.md:17, 36, 60; RELEASE.md:6; POWERSHELL.md:3; project-handoff SKILL.md:45; DOCS.md:9, 11; root-cause SKILL.md:17.

## 4. One section per file

### 4.1 `docs/TRAPS.md`

- **Purpose.** A log of things that broke here: symptom, cause, right way. One row each, 90 rows (lines 7–96). It was HANDOFF §9 until 2026-11-11.
- **Who and when.**
  - The intended use is to search by word on an unexplained failure, or the first time a tool is used in a session (HANDOFF:219, INDEX:31).
  - Writers: project-handoff SKILL.md:45 and root-cause SKILL.md:17 tell a session to add a row.
- **Still true.** 53 rows are still possible and 28 are fixed by code with a citation; 4 more are partly fixed. Every row is classified in section 5.
- **Now false or obsolete.** 5 rows: L45, L46, L56, L62, L96.
  - L96's technique, editing `/js/core/state.js` in the browser, targets the pre-Angular pages, which were removed in `e7032a0` ("feat: remove the old pages"). `settings-app/public/` does not exist.
  - L46 describes Funnel being off. `discord-bot.ps1 funnel-status` today shows `"backend":"Running","public":true`.
  - L62 advises on a multi-agent workflow barrier. The owner stopped multi-agent audits on 2026-11-10 (MEMORY.md "No multi-agent audits").
- **Defects in the file itself:**
  - **L20 is corrupted.** It should read `tests\detached.ps1 tests\restart-check.ps1`. `od -c` shows `testsdetached.ps1 tests` followed by a literal carriage return and then `estart-check.ps1`. The backslash-collapse trap of L19 hit the trap log itself. The correct commands are in `tests/detached.ps1:6–7`.
  - **L15–L19 have two cells instead of three**: the "right way" was merged into the cause cell (`awk -F'|'` field count).
  - **L95 contains an unescaped `||`** (`!v || rule(v)`), which splits the row into five cells. L53 and L81 escape their pipes and render correctly.
  - **L85 repeats L17.** Both are the 8.3 `RUNNER~1` TEMP path on GitHub, fixed in `tests/settings/setup.ts:11`.
  - **L23 and L90 share one cause**: on this PC `*.ts.net` resolves to the tailnet address.
- **Search vocabulary does not match how rows are written.**
  - POWERSHELL.md:3 tells a session to search "PowerShell". Only 6 of the 90 rows contain that word. Of the 16 rows this report places in the PowerShell area (section 5), only 4 contain it (L34, L73, L78, L79); the others say "PS 5.1", "PS" or name a cmdlet.
  - Rows that carry a literal error string are found by it: `ERR_BLOCKED_BY_CLIENT`, `not a valid Win32`, `being used by another process`, `must be run in a work tree`, `Pairing required`, `OAuth token revoked`, `legal form`, `ECONNRESET` and `2569` each hit exactly one row (`grep -c`).
- **Duplication.**
  - POWERSHELL.md (7 rows) repeats L29, L34, L35, L37 and L43.
  - README:167 repeats L25 as a rule.
  - The memory notes `guard-fail-closed-2026-11-05`, `bot-inherits-user-claude-settings`, `start-outside-claude-job` and `develop-branch` repeat L25, L7, L20 and L57.
  - DEPENDENCIES:37 repeats L50.
  - PRODUCTION-CHECK §6 "บอตเงียบ" repeats L24.
  - PRODUCTION-CHECK §7 repeats L70, L72, L74, L79 and L83.
- **Length against need.** 55 KB in one flat table, with no grouping and no table of contents. A session needs about 9 rows up front, about 40 when working in a given area, and the rest only by search. Section 5 says which.
- **Recommendation: trim and regroup.** Keep it as the searchable record, in four changes:
  1. Move 25 rows out of the live table: 20 fixed by code and the 5 obsolete. They go to an "Old patterns" section at the end, or to `docs/archive/`, each keeping a one-line pointer to the test or commit that now holds it (Anthropic "Avoid time-sensitive information"). L64 goes with them, with a note for anyone editing `Start-Clean`.
     - The other 8 fixed rows still carry a rule for new work, so they stay live: L7, L21, L57, L69, L70, L72, L84 and L88. The column "Meet it by" in section 5 says where each goes.
  2. Group the 65 live rows (53 still possible, 4 partly fixed, 8 fixed with a live rule) by area, under a table of contents: PowerShell 5.1; Claude Code tools and Git Bash; guard, hooks and the bot at runtime; tests and CI; web; network and Funnel; agents and the harness.
  3. Give every row its literal error string and the tool's full name, so `grep` finds it.
  4. Repair L15–L20 and L95, and merge L85 into L17.
  - The handful of up-front rows go into the one place hard rules live. They are not left for a search to find.
  - Since the skills are being replaced, the PowerShell group can replace POWERSHELL.md, reached by one pointer when writing `.ps1`.

### 4.2 `docs/TESTING.md`

- **Purpose.** Every test command, what it touches, the order it runs in, and the deploy steps (TESTING:3, 11–56).
- **Who and when.** Before running or adding tests, before a deploy, and before saying work passed (INDEX:30). It is the most-read of the new files (4 reads in `53f65195`).
- **Still true.** Spot-checked:
  - **Counts:**
    - 62 unit test files in `tests/settings/`, as TESTING:5 says.
    - 32 mutation lists in `tests/mutations/`, as TESTING:17 says.
    - 25 `test(` calls in `tests/flow/pages.flow.ts`, as TESTING:19 says.
  - **`checks.ps1`:** 13 local steps (`checks.ps1:56–140`), plus 2 install steps on CI (lines 43–47), as TESTING:5 and 7 say.
  - **Exit codes:** TESTING:49 says `http-test`, `settings-api-test` and `shutdown-test` always exit 0. True: none of the three has an `exit` statement. `staging-test.ps1` has none either and is not listed. `attack-test.ps1:177` does exit 1 on failure.
- **Now false:**
  - TESTING:12 says 9/9 and lists 9 steps; it is 13.
  - TESTING:25 says check-toolchain FAILs at git; it passes.
  - `release-test` appears twice (lines 21 and 43) with different stories.
  - TESTING:44 and 51 point at HANDOFF "§9" and "กฎข้อ 5", which moved.
- **Missing.** `tests/real-read-test.ps1` uses a real model and the quota. It is named in no doc outside `archive/` and `review/`; it runs through `tests/no-people-check.ps1:43` (`-Real`). `no-people-check.ps1` itself appears in TESTING only inside the v0.6.1 numbers line (TESTING:9), not in the command list.
- **Duplication.**
  - DEVOPS:71–77 describes `mutate`, `look`, `flow` and the coverage gate again.
  - README:144–162 repeats `checks.ps1` and the staging steps.
  - coordinator-working-style RELEASE.md repeats the deploy order.
- **Length against need.** The command block is the useful part: which suites need staging, which touch real things, the order, and the exit-0 caveat. That knowledge is not findable by looking, so it is worth caching. The three lines of dated counts and the history inside each comment are environment caches (writing-for-agents:79). They go stale daily, and they are why line 12 contradicts line 5.
- **Recommendation: trim.**
  - Keep one row per command: what it proves, what it needs, whether it touches anything real, how long it takes, and how to read its result.
  - Drop the count history from the live file. If counts are kept, put them in VERSIONS per release, or in the HANDOFF status line. This is owner question 2 (section 9).
  - Add `no-people-check` and `real-read-test` to the list.
  - Make TESTING the single home for the test-tool rows now repeated in DEVOPS:71–77.

### 4.3 `docs/SYSTEM-MAP.md`

- **Purpose.** What the system is made of: the diagram, the trust model, where files and data live, the code map, API routes, and facts about the plugin to design around.
- **Who and when.** When touching an unfamiliar part, or deciding what input can be trusted (INDEX:29).
- **Still true**, checked against code and the running system:
  - **Trust model:**
    - Session lifetime of 7 days with 72 idle hours: `settings-app/lib/settings/schema/security.ts:11,15`.
    - Cookie `HttpOnly; SameSite=Lax` plus `Secure`: `lib/auth.ts:177`.
    - CSRF header `x-requested-with` must equal `settings-app`: `server.ts:163`.
    - Funnel IP is the last `X-Forwarded-For` entry: `server.ts:130–131`.
  - **Bot hooks:** `bot/.claude/settings.json:68–97` has notify on SessionStart `startup`, guard on PreToolUse `*` with `"onFailure": "block"`, and audit on PostToolUse `*`, all launched through `--config ... --no-env-file`.
  - **Pid file:** `.local\bot.pid` (`discord-bot.ps1:86`). An untracked `bot/.bot.pid` dated 2026-11-04 is a leftover.
  - **Remote access:** Funnel is on and Cloudflare is off (`funnel-status` running; `tunnel-status` `{"pid":null,"alive":false}`).
  - **Plugin facts.** The plugin is still 0.0.4 (`plugin.json` in the plugin cache), and the cited source lines hold:
    - `server.ts:37` (state directory)
    - `283–284` (a room with no `groups` entry is dropped)
    - `747–750` (only `perm:*` buttons are handled)
    - `806` (bot authors are ignored)
- **Now false.** The line counts and the route list are both stale.

  | File | Map says | `wc -l` today |
  |---|---|---|
  | `server.ts` | 774 | 793 |
  | `routes/*.ts` | 410 | 433 |
  | `lib/people.ts` | 108 | 127 |
  | `lib/store.ts` | 614 | 649 |
  | `lib/progress-report.ts` | ~240 | 309 |
  | `lib/progress-files.ts` | ~210 | 288 |
  | `lib/progress-rooms.ts` | ~240 | 343 |
  | `lib/game-repos.ts` + `lib/git-head.ts` | ~150 | 264 |
  | `lib/discord.ts` | 153 | 166 |
  | `lib/settings/` | 1,086 | 1,165 |
  | `discord-bot.ps1` | 1,699 | 1,733 |

  - **Missing from the code map.**
    - With no row of their own (named only in passing): `botctl.ts`, `memory.ts`, `pairing.ts`, `usage.ts`, `workspaces.ts`, `roles/`.
    - Never named: `account.ts`, `project.ts`, `rules.ts`, `transcripts.ts`, `contract/`, `settings/cutoff.ts`, and `cli/machine.ts` (212 lines). `cli/machine.ts` is counted inside "cli 260" but not named.
  - **Routes.** "53 routes as of 2026-11-11" is now 58 by the map's own `grep` method. The listed routes are "as of S1" and lack the workspace, progress, game-repos, roles, botctl, memory, usage, claude-account and `notify/:id` routes.
- **Duplication.** README:38–59 gives a human-level version: a mermaid diagram and a parts table. ADR-004, ADR-011 and ADR-013 hold the reasons.
- **Length against need.** About half is the unwritten knowledge a session cannot find by looking: trust model, data locations, what the app writes into the plugin's `access.json`, plugin quirks. The other half restates the environment and drifts: line counts, routes, and per-file summaries a `grep` or the LSP answers.
- **Recommendation: trim.**
  - Keep the diagram, the trust model, the data table and the plugin facts.
  - Replace the code table with a "what lives where by responsibility" list without numbers, covering every `lib/` entry.
  - Replace the route list with the `grep api(` instruction, which is already at SYSTEM-MAP:97.
  - Add the open plugin issues from RESEARCH §3 to the plugin facts (section 4.8).
  - If `LOCAL-RUN.md` is archived, the `bot.claudeConfigDir` explanation lands here (section 4.6).

### 4.4 `docs/DEVOPS.md`

- **Purpose.** CI, scanning, Dependabot, the toolchain floors, the Claude Code dev tooling and hooks, first-time setup per PC, and costs.
- **Who and when.** When changing CI, hooks or dev tools (INDEX:32). It is cited from `ci.yml:1`, `checks.ps1:8` and `work-root.mjs:2`.
- **Still true:**
  - **CI triggers** (`.github/workflows/ci.yml:8–14`): push to `main`, PR to `main`, manual dispatch, and a weekly cron. Pushes to `develop`, where work happens (README:166), get neither CI nor scanning. DEVOPS:11–12 says this, using the stale example branch `claude/ankidun-v0.5`.
  - **Actions** are pinned by full SHA (`ci.yml:30`). `permissions: contents: read` is at `ci.yml:16–17`.
  - **Dependabot cooldown** is 14 days on all four ecosystems (`.github/dependabot.yml`).
  - **minimatch** is overridden to 11.0.4 (root `package.json`).
  - **The dev hook table** matches `.claude/settings.json:18–65`, including `graphify hook-guard read --strict` on Read and Glob.
  - **Graphify:** the venv install matches the lock file line for line (section 4.9).
- **Now false or done:**
  - "check-toolchain FAILs at git 2.55" (DEVOPS:119–120) is false: all PASS today.
  - The `pre-push` hook still needs the owner to enable it once (DEVOPS:14)? No: `git config core.hooksPath` returns `C:\Discord Project\.githooks`.
  - The scan results of 2026-11-04 and 2026-11-10 (DEVOPS:121–122) and the per-push timings (DEVOPS:34) are history.
- **Duplication.**
  - Tool rows 71–77 duplicate TESTING.
  - The principles (no hard-code, SHA pins, least privilege, no self-hosted runner, free stays free) partly repeat the session-start hard rule "Free stays free".
  - The GitHub owner settings repeat HANDOFF:146 and ROADMAP:82.
- **Length against need.** The principles and the "owner-only GitHub settings" are narrow-bridge rules with reasons, and should stay exact (Anthropic "degrees of freedom"). The setup commands for a new PC are needed once per machine. Measurements and status lines are not reference.
- **Recommendation: trim.**
  - Keep the overview table, the principles, the owner-only settings (marking the done ones, or moving open ones to the owner's list in HANDOFF), the update procedures, the hook table and the per-PC setup.
  - Move the measurements and scan history to VERSIONS or archive.
  - Remove the obsolete git FAIL and the done pre-push step.
  - Hand the test-tool rows to TESTING.
  - If the rework changes the Graphify hook (first review, decision 12), update DEVOPS:90–91 in the same change.

### 4.5 `docs/DEPENDENCIES.md`

- **Purpose.** A record of each vetted dependency: version, release date, OSV result, why chosen.
- **Who and when.** When adding, updating or removing a dependency (INDEX:33). The coordinator skill SKILL.md:36 told sessions to record here.
- **Still true:**
  - `settings-app/package.json` pins `@discordjs/ws` 2.0.4, `hono` 4.13.16, `oauth4webapi` 3.8.8 and `zod` 4.6.7, matching DEPENDENCIES:9–12.
  - The Hono notes (DEPENDENCIES:35–40: what is used and not used, why not `csrf()`) were read from installed source and are a good example of a cache worth keeping.
  - The Bun body ceiling is still `MAX_BODY * 2` (`server.ts:755`).
- **Misfiled.** Lines 42–110 are not dependency records. They are release notes of P2, S1, the audit-v0.5 fixes, the R-2/R-4/R-5 fixes and the ADR-002 approval. They were moved along with the section on 2026-11-11 (DEPENDENCIES:3; VERSIONS:24–28 now just points here).
- **Not recorded anywhere here.** The 9 root dev dependencies and the 15 web dependencies (Angular 22.2.x, Material, rxjs, the Noto font) are in `package.json` and `settings-app/web/package.json` with no vetting row.
  - `grep` for `@angular/material` or `@angular/cdk` across `docs/` finds only `docs/archive/HANDOFF-2026-11-05-to-11-10.md`; no live doc records them.
  - `@playwright/test` or `knip` appear in ADR-009, ANKIDUN.md and DEVOPS (DEVOPS:69, 77) as tools, not as vetting records.
- **Duplication.** The rule line (DEPENDENCIES:5) repeats the session-start hard rule ("official, checked on OSV and upstream, 14 days old, pinned exactly"). TRAPS L55 holds the "OSV lags upstream advisories" lesson that produced the rule.
- **Recommendation: trim and split.**
  - Keep lines 1–40.
  - Move lines 42–110 to VERSIONS or `docs/archive/`.
  - Move TRAPS L55 into this file as the reason for the "read upstream advisories" step.
  - The rework decides whether the record covers all three `package.json` files. Today it silently covers one.

### 4.6 `docs/LOCAL-RUN.md`

- **Purpose.** A plan for the first real-Discord test of ANKIDUN's slash-command work (ADR-004), from ANKIDUN's PC, sharing the one bot ClaudeChan.
- **Who and when.** Its own banner says it is not current (LOCAL-RUN:3). Its "who" section changed on 2026-11-05: the work now runs on the creator's PC (LOCAL-RUN:22). It is still the most-read of the nine, 8 sessions in total, likely because the memory index points there (an inference, section 2 point 4).
- **Still true:**
  - **Rules that protect people and the token:** never run two bots on one token (LOCAL-RUN:13); never Reset Token without the creator (LOCAL-RUN:14); test only in a private room, because `/clear all` deletes everyone's messages (LOCAL-RUN:16).
  - **The `bot.claudeConfigDir` design.** It is still in code (`schema/bot.ts:104–106`) and 10 code comments point here for it (section 3).
  - **The plugin state directory** ignores `CLAUDE_CONFIG_DIR` (plugin `server.ts:37`).
  - **The commands it uses still exist:** `slash-remove`, `invite`, `launch-args` and `env-check` are in `discord-bot.ps1:37`; `setup-token.cmd` and `start-bot.cmd` exist.
- **Now false or overtaken:**
  - **"Never run"** (LOCAL-RUN:5). Real `/progress-record` rounds ran on Discord on 2026-11-11: the bot read an open room ("อ่านห้อง: ผ่าน … 38 ข้อความ") with `/on` given as the method (HANDOFF-progress-record.md:482).
  - **Commands.** The command list lacks `/status` and `/progress-record` (`lib/slash.ts:42–57`).
  - **ANKIDUN's token.** The 2026-11-05 notes on ANKIDUN holding the token (LOCAL-RUN:30, 160) are an event, not a procedure.
- **Duplication.** `gaps/slash-and-dm.md` items 1 and 13, and `gaps/testing.md` item 4, restate what is untested. PRODUCTION-CHECK A7, E3 and I6–I9 point back here.
- **Recommendation: move to archive, after extracting three things:**
  - (a) A short "the bot's own Claude Code folder" section, into SYSTEM-MAP or the new-machine doc. Repoint the 10 comments that cite it for this, or leave them citing the archived path; `docs.test.ts` does not check code comments.
    - The `slash-remove` reason (`discord-bot.ps1:32`, `slash-remove.ts:2`) goes with the trial list in (c), or into ADR-004.
    - The online-status check (`gateway.ts:119`) goes with the trial list in (c).
  - (b) The token and private-room rules, into the hard rules and ANKIDUN.md.
  - (c) The still-unproven rows of step 5: buttons alongside commands, online status, the mobile embed preview, `/clear` without Manage Messages, `/help` rate limit. These go into the one list of "cases needing a person on Discord", next to `tests/no-people-check.ps1`.
  - Also update the memory index line that sends sessions here (blast radius in section 3). Whether (c) is still wanted is owner question 1 (section 9).

### 4.7 `docs/PRODUCTION-CHECK.md`

- **Purpose.** A checklist for taking the `claude/ankidun-v0.5` branch onto production as v0.5.6 (PRODUCTION-CHECK:5). The branch reached `main` on 2026-11-05 "before section 2 was complete" (ROADMAP:7).
- **Who and when.** Its banner says it is not current. Its live consumers are the comment at `progress-steps.test.ts:41` (G2) and ROADMAP:74, which still calls it "the live check list for production". Read in 6 sessions overall, including twice in `53f65195`.
- **Still true or still open:**
  - **Durable lessons.** The rollback cautions in §6: a deploy that rolls back to a pre-2026-11-05 build rewrites the hook. These hold, but matter only for very old builds.
  - **Open checks:**
    - D1: Funnel login refused for a non-owner.
    - E4: subagent variants blocked.
    - F1–F3: workspace switch and trust.
    - H3: Windows sign-out boot.
    - I8: an empty or wrong `guildId` fails silently, still open as `gaps/slash-and-dm.md` item 24.
  - **G2's rules** for memory work are still what the owner adds on the permissions page.
- **Now false:**
  - The test numbers (guard 327, unit 704; PRODUCTION-CHECK:16, 27) against 490 and 1,925 today (TESTING:5, 13).
  - B3 "check-toolchain FAIL at git".
  - §5 says to delete the HANDOFF heading "วิธีสรุปให้ผู้สร้าง". `grep` finds it in neither HANDOFF nor project-handoff, so the step is done.
  - A2 points at a ROADMAP heading that is gone.
  - The page list in D2 (11 pages) against FEATURES:59 (12 pages).
  - G (memory repo) is done in substance: round 1 pushed to `ThanDK/memory` (HANDOFF-progress-record.md:479–481).
- **Recommendation: move to archive.**
  - Copy the open items (D1, E4, F1–F3, H3, I8) into `gaps/` or the person-needed trial list.
  - Move G2's permission rules into the `/progress-record` hand-off and repoint `progress-steps.test.ts:41`.
  - Fix ROADMAP:74.
  - Archiving also removes the memory pointer's reason to send sessions here.

### 4.8 `docs/RESEARCH.md`

- **Purpose.** A one-day evaluation (2026-11-04) of ready-made tools: remote login options, director tooling (Graphify, GitHub MCP, Serena, OpenClaw), plugin issues, sandbox, Claude costs.
- **Who and when.** Before writing something a tool might already do (INDEX:35). One read in the post-11-11 window, by the session that created the index.
- **Still true, checked today:**
  - **§1:** Cloudflare off and Funnel with OAuth in use (`tunnel-status`, `funnel-status`).
  - **§3:**
    - The plugin is still 0.0.4.
    - Issues #6535, #6929, #1174 and #965 are all `open` (`gh api repos/anthropics/claude-plugins-official/issues/<n>`).
    - #6535 matters most for the director: permission prompts go to every paired recipient.
  - **§4:** the sandboxing page says native Windows runs commands unsandboxed; use WSL2.
  - **§5:** the four listed prices match the pricing page:
    - Haiku 5.5: $0.10 / $0.50
    - Sonnet 5.5: $2 / $10
    - Opus 5.5: $4 / $20
    - Fable 5.1: $10 / $50
- **Now incomplete.** The pricing page also lists Claude Fable 5.2 at $8 / $40, cheaper than the Fable 5.1 row. "claude auth status prints Pro" and "Max has no extra usage" are owner statements I could not check.
- **Note for the rework.** Its OpenClaw row reads "not now: take the ideas into the official stack" (RESEARCH:29). That treats OpenClaw as one idea source among many, which is what the owner asked for, unlike the "OpenClaw first" rule in the skill being replaced (first review, rule ข).
- **Recommendation: merge.**
  - Move the file into `docs/research/` as a dated record (e.g. `research/tools-evaluated-2026-11-04.md`).
  - Move the plugin-issue list into SYSTEM-MAP's plugin facts, where design decisions read it.
  - Put the cost section wherever quota guidance lands.
  - The one-line value ("use the provider's system when safer and truly free") belongs with the design principles, written as a reason rather than a rule.
  - Blast radius: INDEX:35, README:200, and the backtick at HANDOFF:245.

### 4.9 `docs/graphify-requirements.lock.txt`

- **Purpose.** The pip freeze of the Graphify venv: 56 pinned packages, `graphifyy==0.9.93`.
- **Who and when.** Nobody reads it as a document. `scripts/ci/scan.ts` scans it through `toolchain.json:36`, and DEVOPS:97 installs from it.
- **Still true.** `pip freeze` of `%USERPROFILE%\.venvs\graphify` matches it exactly: 56 against 56 lines, `Compare-Object` empty. It has no `--hash` lines; DEVOPS:61 notes audit R-62 wants them.
- **Recommendation: keep as is.** It could move next to `toolchain.json` because it is not a document. That would mean changing `toolchain.json:36`, DEVOPS:97 and INDEX:34 together, for little gain.

## 5. TRAPS.md: every row classified

How to read the last column:

- **Start:** the session must know it before acting, because the failure is silent, irreversible, or reaches people, accounts or secrets, so there is no error to search for.
- **Area: X:** load with the area reference when working in X. These are the rows a session should meet by pointer, not luck (writing-for-agents:12, 39).
- **Search "term":** the row carries a string to search for. ✓ means `grep -c` over lines 7–96 finds exactly that one row. Three terms hit more than one row: "role" (2 rows), "AppData" (2) and "restart-check" (5). "bot.config.json" hits one row, but a session meeting that symptom would not think to search for it. Those four rows need a literal error string added.
- **Archive:** fixed by code or obsolete; keep as an old pattern with its pointer.

Classes: **Still** = still possible. **Fixed** = a line of code or a test now prevents it (cited). **Part** = partly fixed. **Obsolete.**

| Line | Trap, short | Class | Evidence | Meet it by |
|---|---|---|---|---|
| L7 | Bot used Fable advisor and Explanatory style from the PC user's `~/.claude/settings.json` | Fixed | `settings-app/lib/store.ts:508–516`: advisor off unless set; `outputStyle` default | Start (principle only: the bot loads the PC user's `~/.claude`, so user-level settings and plugins reach it; DEVOPS:107 agrees) |
| L8 | Subagent `cd` does not persist; guard refuses `git -C` and chained commands | Still | Chains refused at `guard.ts:666`; options before the subcommand refused at `guard.ts:705`; `memory` excluded from `projectRepo` at `guard.ts:808`. Part of the cause changed: game repos accept `git -C` under a role (`guard.ts:907`, `tests/settings/guard-roles.test.ts:381–386`) | Area: bot steps and guard |
| L9 | `claude -p` tool list taken as the real bot's | Still | Reasoning trap; real bot published an Artifact (HANDOFF-progress-record.md:484) | Search "Artifact" ✓ |
| L10 | `cd` in `%TEMP%` silently reset (Claude Code sees `/tmp`) | Still | Same CLI version as measured: `claude --version` 2.1.302 | Area: Claude Code tools |
| L11 | Model chains commands although the steps say one per call | Still | Model behaviour; `tests/progress-dry-run.ts` logs each command | Area: bot steps |
| L12 | Page class `wide`/`narrow` clashed with shared styles | Fixed | `tests/settings/web-rules.test.ts:48` (shared list) | Archive |
| L13 | Headless Edge with a new profile signed in the owner's Microsoft account and synced | Still | Edge behaviour; `bun run look` is the safe path | Start (touches the owner's account silently) |
| L14 | Look lint reported overlaps in invisible or animating elements | Fixed | `tests/look/lint.ts:18` `checkVisibility`; `tests/look/playwright.config.ts:24` `reducedMotion` | Archive |
| L15 | `discord-bot.ps1` calls 12–47 s on GitHub | Fixed | `settings-app/lib/child-env.json:10` `PSModuleAnalysisCachePath`; row has 2 cells | Archive |
| L16 | 21st flow test locked out (20 key tries per 10 min) | Still | App limit by design; suite avoids it with `signIn` (`tests/flow/pages.flow.ts:21`); row has 2 cells | Area: tests |
| L17 | Workspace creation fails on GitHub (`RUNNER~1`) | Fixed | `tests/settings/setup.ts:11`, `tests/web-fixture.ts:21`; row has 2 cells; L85 repeats it | Archive |
| L18 | Moved code; hand-run `attack-test.ps1` lost the routes | Still | Convention: search the whole repo including `.ps1`; row has 2 cells | Area: tests and refactors |
| L19 | Bash tool collapses `\\`, heredocs break | Still | Tool behaviour; L20's own corruption shows it; row has 2 cells | Area: Claude Code tools |
| L20 | App and bot died when the Claude desktop app restarted (Windows job) | Still | Mitigated by `tests/detached.ps1:6–7`; row text corrupted (literal CR) | Start (already in `session-start.txt` hard rules) |
| L21 | Bot could not read attachments with `blockReadsOutsideWorkingDirectories` on | Fixed | `discord-bot.ps1:820, 937` pass `readDirs` via `--settings`; held by `tests/switch-test.ps1:119–121` and `tests/real-read-test.ps1` | Area: guard and launcher (keep the Claude Code fact) |
| L22 | "Pairing required" and dead links in an owner's DM | Part | Diagnosis still valid; leftover cleanup `dm-clean -Removed` (`discord-bot.ps1:1726`) | Search "Pairing required" ✓ |
| L23 | Funnel URL white in Claude's browser | Still | This PC resolves `*.ts.net` to the tailnet | Search `ERR_BLOCKED_BY_CLIENT` ✓ (merge L90) |
| L24 | Bot silent on every message: guard cannot run, fail closed | Still | By design: `bot/.claude/settings.json:86` `"onFailure": "block"`; `guard-check` exists (`discord-bot.ps1:14`) | Start (diagnose with `guard-check` before any restart, since a restart DMs owners) |
| L25 | Editing `guard.ts` or switching branch while the bot runs | Still | Hook runs the checkout file (`bot/.claude/settings.json:85`); a truncated file exits 0 | Start (not in `session-start.txt`; it is in README:167 and a memory note) |
| L26 | Editing or restoring `bot/.claude/settings.json` while the bot runs | Still | Claude Code rereads it; the app rewrites it (`git status` shows it modified now) | Start (not in `session-start.txt`) |
| L27 | A new hook calling `bun "<file>"` directly | Part | App-written hooks use `hookCommands` (`settings-app/lib/project.ts:39–44`); a hand-written hook would recur | Area: hooks |
| L28 | Testing hook behaviour without spending quota | Still | Technique valid: `tests/tools/hook-failure.test.ts` | Area: hooks |
| L29 | Commit message garbled (PS 5.1 quoting) | Still | Platform | Area: PowerShell (also HANDOFF §2) |
| L30 | Token on the dev PC; safe mode | Part | `46d5185` (safe mode never falls back; `tests/settings/cli-safe.test.ts`); rule `SETTINGS_SAFE=1` stands | Start (already: "Ask the owner before anything that reaches Discord") |
| L31 | Audit reason carried injected text | Fixed | `discord-bot.ps1:1567, 1633` `$BlockedReasons`; `tests/settings/log-digest.test.ts:266` | Archive (note for guard authors) |
| L32 | `node -e`/`sed` in Bash mangles backslashes | Still | Platform; overlaps L19 | Area: Claude Code tools |
| L33 | Staging could not switch back to coordinator | Fixed | `tests/staging.ps1:35` copies `bot\CLAUDE.md` | Archive |
| L34 | `server.ts` broken by a PowerShell string edit | Still | Platform | Area: PowerShell |
| L35 | `[IO.File]::ReadAllText` ignores `Set-Location` | Still | Platform | Area: PowerShell |
| L36 | `-like '*[x]*'` wildcard | Still | Platform | Area: PowerShell |
| L37 | PS 5.1 reads BOM-less UTF-8 as ANSI | Still | Platform | Area: PowerShell |
| L38 | Guard blocked the inbox under `~/.claude` | Fixed | `settings-app/hooks/guard.ts:240–244` | Archive |
| L39 | Tests wrote BLOCKED to the real audit log | Fixed | `guard.ts:46–47, 68` `GUARD_NO_LOG` | Archive |
| L40 | App would not start on a broken cache file | Fixed | `settings-app/lib/store.ts:91` `readCache` | Archive |
| L41 | Tunnel restart loop on email case | Fixed | `discord-bot.ps1:1470` `ToLower` and `-cmatch`; `store.ts:267` `toLowerCase`; Cloudflare off | Archive |
| L42 | "Role changed by itself" | Still | A misdiagnosis that can recur; admin log is the source | Search "role" |
| L43 | Python venv landed in MSIX AppData | Still | Environment (also POWERSHELL.md) | Area: installing tools |
| L44 | Classifier refuses `pip install` | Still | Policy | Start (already: "A classifier denial goes to the owner") |
| L45 | `taskkill /T` killed the tunnel | Obsolete | Cloudflare off (`tunnel-status` pid null); fix not located: UNVERIFIED | Archive |
| L46 | Funnel "DNS address could not be found" (2026-11-04) | Obsolete | Funnel running (`funnel-status`) | Archive |
| L47 | `icacls /T` with `(OI)(CI)` on files | Still | Platform | Area: PowerShell and Windows |
| L48 | Staging tests fail after the owner changes real values | Part | `tests/staging-test.ps1:32` sets `remoteAccess` itself; the principle stands | Area: tests |
| L49 | `writeConfig` reordered the owner's keys | Fixed | `store.ts:236` | Archive |
| L50 | Chunked oversize body: 413 but a 500 stack in the log | Fixed | `settings-app/server.ts:546, 755` | Archive (DEPENDENCIES:37 repeats) |
| L51 | Large-body test sometimes gets a reset | Still | Test technique | Area: tests |
| L52 | `bun test` cannot find `zod` from `tests/` | Still | Convention: 52 of 62 test files import `./setup`, including every file that loads `store`/`service` (`grep`); "first line" in the row means first import | Area: tests |
| L53 | Owner count wrong (`ConvertTo-Json` pipeline) | Still | Platform | Area: PowerShell |
| L54 | `·` in `.ps1` garbled | Still | Platform; `tests/public-test.ps1` still has non-ASCII (`grep -P '[^\x00-\x7F]'`) | Area: PowerShell |
| L55 | "OSV clean" yet vulnerable (Hono) | Still | Process; holds the reason for the upstream-advisory step | Area: dependencies (move into DEPENDENCIES) |
| L56 | `api.github.com` 403 rate limit | Obsolete (mostly) | `gh` 2.102.1 installed (`gh --version`); logged-in state not checked: UNVERIFIED | Archive |
| L57 | Deploy loaded uncommitted files | Fixed | Release copy from `git archive` (`discord-bot.ps1:1033, 1239`); the remaining rule is that deploy ships HEAD only | Start (one line: commit before deploy) |
| L58 | `settings-stop` killed every bun | Fixed | `discord-bot.ps1:188–189, 1151, 1178` | Archive |
| L59 | Subagent cannot write new files | Still | Harness-dependent; not reproduced here (this report is a new file written by a subagent) | Search "Subagents should return findings" ✓ |
| L60 | Attacker-role agent stopped before probing | Still | Classifier; not retested: UNVERIFIED | Search "bypass" ✓ |
| L61 | "OAuth token revoked" after a plan change | Still | Rare; recurs on a plan change | Search "OAuth token revoked" ✓ |
| L62 | Verifiers waiting on a workflow barrier | Obsolete | Owner stopped multi-agent audits on 2026-11-10 (MEMORY.md "No multi-agent audits") | Archive |
| L63 | BOM from `Set-Content -Encoding UTF8` | Still | Platform | Area: PowerShell |
| L64 | Deploy hung: `restart-check` never ended (inherited handles) | Fixed | `Start-Clean` redirects through `cmd.exe` (`discord-bot.ps1:282–285`); `tests/launcher-test.ps1` | Archive (note for anyone editing `Start-Clean`) |
| L65 | Cannot read `logs/app-stdout.log` while the app runs | Still | Technique | Search "being used by another process" ✓ |
| L66 | Dates written as 2569 (th-TH calendar) | Still | Platform; silent | Area: PowerShell |
| L67 | `2>$null` on a native exe throws under Stop | Still | Platform | Area: PowerShell |
| L68 | osv-scanner reports unused versions | Fixed | `scripts/ci/scan.ts:64–68` `--no-resolve` | Archive |
| L69 | `gh` combined short flags (`-Rowner/repo`) | Fixed | `guard.ts:789` | Area: guard authoring |
| L70 | "%1 is not a valid Win32 application" (npm bun wrapper) | Fixed | Detected by `scripts/check-toolchain.ps1:43–47` | Search "not a valid Win32" ✓ |
| L71 | `[IO.File]::Replace(..., $null)` "not of a legal form" | Still | Platform | Search "legal form" ✓ |
| L72 | `Get-NetTCPConnection -State Listen` misses Bun | Fixed | `discord-bot.ps1:1143–1147` no state filter; rule stands: check `/health` | Area: PowerShell and ops |
| L73 | A cleanup that kills by command line killed its own shell | Still | Platform | Area: PowerShell |
| L74 | Fresh clone: staging setup "copied" but empty | Fixed | `tests/staging.ps1:38` throws | Archive |
| L75 | `bot.config.json` appears at the root on a dev PC | Still | By design: `discord-bot.ps1:73` | Search "bot.config.json" |
| L76 | Background test runner never ends | Still | Staging holds handles; points at a moved "§7" | Area: tests |
| L77 | Guard rule on an argument the CLI already defaults | Still | Guard design rule | Area: guard authoring |
| L78 | PowerShell function named `Git` recursed | Still | Platform | Area: PowerShell |
| L79 | `Get-FileHash` not recognized under PS 7 `Start-Process` | Still | `discord-bot.ps1:1100` still uses it | Area: PowerShell and deploy |
| L80 | Clicks miss in a hidden browser pane | Still | Tool behaviour | Search "browser pane" ✓ |
| L81 | Runner hung at `staging.ps1 start` (pipe) | Still | Points at a moved "§7" | Area: tests |
| L82 | An old test fails after an intended change | Still | Principle | Area: tests |
| L83 | `guard-test` fails under `AppData` | Still | By design | Search "AppData" |
| L84 | `ECONNRESET` after 10 s idle (Bun) | Fixed | `server.ts:493, 721`; rule stands for new long routes outside `/api` | Search `ECONNRESET` ✓ |
| L85 | 26 unit failures on CI: junction / 8.3 names | Fixed | `setup.ts:11`; repeats L17 | Archive (merge) |
| L86 | Function named `Group` hidden by an alias | Still | Platform | Area: PowerShell |
| L87 | Edit/Write tools turn `\u2028` escapes into real characters | Still | Tool behaviour (recurred 2026-11-11) | Area: Claude Code tools |
| L88 | Pre-push from a worktree set `core.bare=true` | Fixed | `scripts/ci/checks.ps1:28` | Search "must be run in a work tree" ✓ |
| L89 | `restart-check` red when two windows run it | Still | Operator | Search "restart-check" |
| L90 | Funnel speed measured from this PC is wrong | Still | Same cause as L23 | Merge into L23 |
| L91 | Pages loaded all 63 Zod languages | Fixed | Held by `tests/settings/web-contract.test.ts:272` | Archive |
| L92 | `main-*.js` cached a year, blank page | Fixed | `server.ts:561` ETag group | Archive |
| L93 | Deploy failed without a reason | Fixed | `discord-bot.ps1:1129–1131` prints `[ERROR]` lines | Archive |
| L94 | Delete/post logic tests error in safe mode | Still | Technique by design: `rest` passed in (`settings-app/lib/system-dm.ts:126, 136`; `lib/slash.ts:343`) | Area: tests |
| L95 | Schema-lint reads `.or(z.literal(''))` as an enum | Still | Convention; row breaks the table (unescaped pipes) | Area: settings schema |
| L96 | Edit rooms on staging via `/js/core/state.js` | Obsolete | Old pages removed (`e7032a0`); no `settings-app/public/` | Archive |

**Counts.**
- 53 still possible.
- 28 fixed by code with a citation: L7, L12, L14, L15, L17, L21, L31, L33, L38–L41, L49, L50, L57, L58, L64, L68–L70, L72, L74, L84, L85, L88, L91–L93.
- 4 partly fixed: L22, L27, L30, L48.
- 5 obsolete: L45, L46, L56, L62, L96.
- Split for the rework: 25 go to "Old patterns" (20 fixed, 5 obsolete); 65 stay live (53 still possible, 4 partly fixed, and 8 fixed rows whose rule still guides new work: L7, L21, L57, L69, L70, L72, L84, L88).

**Up front (Start).** Nine rows: L7, L13, L20, L24, L25, L26, L30, L44, L57.
- **Already carried by `.claude/hooks/session-start.txt` hard rules:** L20 (deploy through `tests\detached.ps1`), L30 (Discord) and L44 (classifier).
- **Not carried there:**
  - L25 and L26: guard file and bot settings only while the bot is off.
  - L24: a silent bot means run `guard-check` before anything else.
  - L57: deploy ships HEAD.
  - L13: no scripted Edge profile.
  - L7: the bot loads the PC user's `~/.claude`.
- These six fit in about four lines.

**By area.** 39 rows, meeting the "Area" groups: PowerShell 5.1 (16 rows), Claude Code tools (4), guard, hooks, launcher and the bot's steps (7), tests (9), plus single rows for the schema, dependencies and tool installs.

**By search.** Most of the rest have a literal string that `grep` finds today; ✓ marks those checked.

## 6. Agreement and disagreement with the first review

The first review (`docs/research/docs-rework-review-2026-11-12.md:158–166`) marked all nine "ไม่แตะ". It opened most of them only to count words, or not at all ("ไม่ได้เปิด", "นับคำห้ามเท่านั้น").

| File | First review | This read | Why |
|---|---|---|---|
| TRAPS | ไม่แตะ (55 KB, search by word) | Trim and regroup | Size claim true (55,146 bytes). But 33 of 90 rows are fixed or obsolete, six rows are malformed, one command is corrupted, and the search word a pointer recommends ("PowerShell") finds 4 of the 16 PowerShell rows |
| TESTING | ไม่แตะ (narrow bridge) | Trim | The command list is the narrow bridge and should stay exact. The dated counts contradict each other, and one line is obsolete |
| SYSTEM-MAP | ไม่แตะ (ADR-012 re-measured) | Trim | Re-measured on 11-11; 11 rows had drifted by 11-12, and routes went from 53 to 58 |
| DEVOPS | ไม่แตะ (supply chain exact) | Trim | Agree the principles are right where they are. Status lines (git FAIL, pre-push enable) are false |
| DEPENDENCIES | ไม่แตะ | Trim and split | Lines 42–110 are misfiled history. 24 web and dev dependencies have no row |
| RESEARCH | ไม่แตะ | Merge into `research/` | A dated one-day record; its plugin facts belong in SYSTEM-MAP |
| LOCAL-RUN, PRODUCTION-CHECK | ไม่แตะ (ANKIDUN's work) | Archive after extracting | Agree they carry the v0.5.6 banner. But a memory pointer makes them the most-read of the nine while they are the least current. Three durable pieces should move out first |
| graphify lock | ไม่แตะ | Keep | Agree. It is a machine file and matches the installed venv |

## 7. Summary table

| File | Lines | Who needs it, when | Verdict | What exactly |
|---|---|---|---|---|
| `docs/TRAPS.md` | 96 (55 KB) | Any session on an unexplained failure; writers after a new trap | **Trim and regroup** | Archive 25 rows (20 fixed, 5 obsolete) as old patterns with pointers. Group the 65 live rows by area under a table of contents. Literal error strings in every row. Repair L15–L20 and L95; merge L85 into L17 and L90 into L23. Six up-front rows go to the hard rules |
| `docs/TESTING.md` | 56 | Before testing, deploying or claiming a pass | **Trim** | Keep one row per command (proves, needs, touches real things, how to read the result). Drop the count history. Fix the 9/9 comment, the duplicate `release-test` and the stale § pointers. Add `no-people-check` and `real-read-test`. Absorb DEVOPS:71–77 |
| `docs/SYSTEM-MAP.md` | 116 | Touching an unfamiliar part; trust decisions | **Trim** | Keep the diagram, trust model, data table and plugin facts. Replace line counts and the route list with a responsibility map and the `grep` instruction. Add the missing lib files, the RESEARCH §3 issues and the `claudeConfigDir` section |
| `docs/DEVOPS.md` | 122 | Changing CI, hooks or dev tools; per-PC setup | **Trim** | Keep the principles, owner-only GitHub settings, update procedures, hook table and setup. Remove the git FAIL, the done pre-push step, timings and scan history. Hand the test-tool rows to TESTING |
| `docs/DEPENDENCIES.md` | 110 | Adding or updating a dependency | **Trim and split** | Keep lines 1–40. Move 42–110 to VERSIONS or archive. Take in TRAPS L55. Decide coverage of root and web dependencies |
| `docs/LOCAL-RUN.md` | 170 | Nobody current; most-read, likely because of a memory pointer | **Move to archive** after extracting | `claudeConfigDir` goes to SYSTEM-MAP; token and private-room rules go to the hard rules and ANKIDUN.md; unproven Discord rows, the `slash-remove` reason and the online-status check go to the person-needed list. Update INDEX, README, HANDOFF:38, `gaps/` links, the backtick in `gaps/merge-2026-11-05.md`, the memory index, and optionally 13 code comments |
| `docs/PRODUCTION-CHECK.md` | 201 | Nobody current; ROADMAP:74 still calls it live | **Move to archive** after extracting | Open items D1, E4, F1–F3, H3 and I8 go to `gaps/`. G2 goes to the `/progress-record` hand-off; repoint `progress-steps.test.ts:41`. Fix ROADMAP:7 and 74, INDEX and README |
| `docs/RESEARCH.md` | 63 | Before building something a tool may already do | **Merge** into `docs/research/` | Dated record. Plugin issues go to SYSTEM-MAP; costs go with quota guidance; add Fable 5.2 pricing. Fix INDEX:35, README:200 and the HANDOFF:245 backtick |
| `docs/graphify-requirements.lock.txt` | 56 | No reader; the OSV scan and per-PC setup | **Keep as is** | Matches the venv exactly. Moving it means editing `toolchain.json:36`, DEVOPS:97 and INDEX:34 together |

## 8. Unverified, and what this reader did outside reading

**UNVERIFIED:**
- Whether `/on` was literally typed in round 1. HANDOFF-progress-record.md:482 gives `/on` as the method and "อ่านห้อง: ผ่าน" as the result.
- The fix for TRAPS L45. L60's classifier behaviour today. Whether `gh` is logged in (L56); `gh auth status` was not run.
- The "46 values, 12 groups" count at SYSTEM-MAP:70. `grep` finds 53 `m(` calls across `schema/*.ts`, but that count includes things other than settings, so it does not settle the claim. Also unchecked: the `Config` type note at SYSTEM-MAP:47.
- GitHub-side facts in DEVOPS: free minutes, billing, allowed actions, per-push timings. These need the owner's GitHub UI.
- RESEARCH §5 owner statements (no extra usage on Max; the "Pro" label).
- Which PRODUCTION-CHECK items the owner did without recording them.
- Session-read counts:
  - They come from a Read/Grep regex only.
  - Of the 16 shell mentions of TRAPS in `53f65195`, 3 were inspected.
  - One independent session is too few to generalize.

**Done outside reading** (for the record):
- Created the folder `docs/research/rework-2026-11-12/` to hold this file.
- Wrote and then deleted a temporary file `%TEMP%\claude\gfreeze.txt` (the Graphify `pip freeze` output) while comparing it to the lock. This was outside the one-file limit; the file is gone (`Test-Path` False).
- One `Test-Path .local\bot.pid` was refused by the repo's deny rule; nothing under `.local/` was opened.
- Ran only read-only commands:
  - `discord-bot.ps1 state`, `funnel-status`, `tunnel-status`
  - `scripts\check-toolchain.ps1`
  - tool `--version` calls
  - `gh api` GETs on four public issues
- Fetched three public Anthropic pages: the sandboxing, best-practices and pricing pages.

## 9. Questions only the owner can answer

These are decisions, not facts to look up. Each changes where content lands.

1. **Is a real-Discord trial still wanted** for the unproven ADR-004 behaviour, or do the `/progress-record` rounds and `tests/no-people-check.ps1` cover enough? The behaviour in question: buttons alongside commands, online status, mobile embed preview, `/clear` without Manage Messages, and PRODUCTION-CHECK D1, E4, F1–F3 and H3. If wanted, a short "needs a person on Discord" list survives the archive of LOCAL-RUN and PRODUCTION-CHECK. If not, those rows go to `gaps/` as known-untested.
2. **Should live docs carry test pass counts at all?** The alternative: say only how to run each suite and what passing means, and record the counts per release in VERSIONS.
3. **Will ANKIDUN's PC ever host the bot**, or is the creator's PC the only host for now? This decides how prominent the `bot.claudeConfigDir` section and the one-token and Reset-Token rules need to be.
4. **Should DEPENDENCIES record the root dev dependencies and the web (Angular) dependencies too**, or only the settings app's runtime ones?
5. **Fixed-by-code trap rows: an "Old patterns" section inside TRAPS, or `docs/archive/`?**
