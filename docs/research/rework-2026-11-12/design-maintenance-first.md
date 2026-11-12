# Design: every document, rebuilt so it stays true (maintenance-first, 2026-11-12)

Reader: the orchestrator and the writer agents of the docs rework, and the owner when deciding the questions in section 12. Written read-only against the fact base in this folder and the worktree at `docs-rework-2026-11-12` (base of the old documents: `develop` = `0af6769`). Citations name the fact-base report and line, for example `records-state.md:46`.

## 0. Why the documents drifted, and what this design does about each cause

The rework fails if the new files drift the way the old ones did. Six mechanisms produced the drift. Each one gets a structural answer, not a promise.

| # | Mechanism (evidence) | Structural answer in this design |
|---|---|---|
| D1 | **The same status is written into five documents plus memory at every stop.** The stop routine said to update HANDOFF (four sections), PROGRESS, VERSIONS, GAPS, FEATURES and memory (`records-state.md:46`), so "the real app runs X" sits in at least nine places naming six commits (`records-state.md:324`). | One home per kind of fact (the fact-homes table, section 1.1). The stop step updates exactly one file, `docs/HANDOFF.md`, plus a `docs/VERSIONS.md` row when something shipped. PROGRESS and FEATURES are gone. |
| D2 | **Live state written as prose goes false within the hour.** "บอตปิดอยู่" was false 29 minutes after it was committed (`records-state.md:19`, `:48`; `state.md:204`). | Live state comes from a command, `bun run status` (read-only, section 2.4). A document holds at most one dated snapshot line. A test rejects on/off claims and commit hashes outside that line (section 8). |
| D3 | **Dated numbers rot within a day.** Line counts, route counts, test pass counts and setting counts drifted (`records-ref.md:42-45`; `features.md:308-312`; `records-state.md:332`). | No counts a command can produce live in a working document. Test counts go to VERSIONS per release. Where a human page needs a list (README's commands, the ADR table, SYSTEM-MAP's code map, TESTING's suites), a mirror test compares it with the code. |
| D4 | **Rules duplicated in up to nine places, at different ages.** G1 in 9 places, D1 in 7, P1 in 7 (`rules.md:427`). Rules 10, 12 and 14 of HANDOFF §2 contradict practice (`rules.md:356-360`). | The 13 hard rules live in one place, the SessionStart text, each with an ID (B1–B13). Every other file cites the ID. Agents, which do not receive that text (`critic.md:82-84`), get the rules in their prompt, and a test checks the workflow prompt carries them. |
| D5 | **Pointers rot and nothing notices.** Section pointers died (`records-state.md:49-55`); code and tests cite document numbers (`records-state.md:56-61`; about 70 code lines cite "ROADMAP 1.x/2.x", see the grep in section 7.6). | A citation extractor lists every document reference in code (path, section, rule, item, ID, heading). A test fails when a cited path or number stops resolving. Rewritten files keep cited numbers through an "old numbers" table. Deleted paths go into a retired-paths registry. |
| D6 | **Every correction became a permanent rule.** 18 of 31 memory notes are feedback incidents (`critic.md:56`); rules pile up until they conflict (`rules.md:340-352`). | A correction becomes a rule only with a real failure and a fit with a written principle. A mechanical mistake becomes a test, hook or deny rule. Memory holds no rules (section 4). |

Two more causes make the rework itself risky, and are designed for:

- **IDs that collide.** Gap numbers repeat inside files (`records-state.md:62-68`) and audit letters repeat across audits (`records-history.md:53`). New lists use prefixed IDs that are never reused (B, P, W, G, T, N), with a uniqueness test.
- **Losing facts in a rewrite.** The owner's rule is "fresh new but all information still" (`critic.md:23`). The fact ledger (section 7) gives every line of every old file a fate and every carried fact an anchor that a script finds in the new file.

### 0.1 What this design decides, in one list

1. **Three layers.** BRIDGE: exact rules and commands. FIELD: principles with reasons, and reference material. RECORD: history and decisions, never read at session start. Every live document declares its layer in a header comment, and `docs/INDEX.md` is generated from those headers.
2. **One home per kind of fact** (section 1.1), enforced where a test can enforce it.
3. **State by command.** `bun run status` replaces every status paragraph.
4. **Frozen anchors.** Every path and number that code cites survives at the same path (round-2 decision 1). Where a rewritten file drops a section, an "old numbers" table points to the new home.
5. **The fact ledger and its checker are deliverables**, not scaffolding. After landing, a pinned subset (the owner's verbatim words, the hard rules, cited anchors, decisions) stays under a permanent test.
6. **Six skills instead of eight.** `project-handoff` and `explain-again` fold into always-on text, since a skill a session must use cannot depend on triggering (`standard.md:211-212`). `best-practice-first` becomes `design-talk`. `coordinator-working-style` becomes `making-changes`.
7. **Records keep their bodies (recommended, and it reopens a binding decision).** Binding decision 1 puts `research/`, `review/` and `archive/` under "fresh new". This design recommends a narrower reading for the 30 history files that stay (11 in `research/`, 16 in `review/`, 3 in `archive/`): a standard header, stale lines marked, live facts lifted out, and the body kept word for word (R1). That is owner question 1. Both answers are executable: section 1.6 specifies the full rewrite (R2) as well, with its template, extraction, extra batches and cost.
8. **The bot's side is changed in code**, in `applyLockdown` (auto memory off, root skills off), and lands with one deploy and the restart the creator triggers.

---

## 1. The new tree

### 1.1 Fact homes: where each kind of fact lives

This table goes verbatim into `docs/WRITING.md`. A writer who cannot place a fact in a row stops and asks the orchestrator.

| Kind of fact | Its one home | Elsewhere only as a pointer | Held by |
|---|---|---|---|
| Live state: bot on or off, deployed commit, branch distance, CI, rounds today, open round question | `bun run status`; one dated snapshot line in `docs/HANDOFF.md` | everywhere else | docs test: live-state guard |
| What comes next, per person | `docs/HANDOFF.md` "ถัดไป" | ROADMAP holds the plan, not the next step | — |
| What waits on an owner | `docs/HANDOFF.md` W-list (W-01…) | GAPS, ROADMAP, ANKIDUN point to W-IDs | unique-ID test |
| Plan by what people get, and the state of each capability | `docs/ROADMAP.md` | — | — |
| Goal, model (director, workers, owners), billing decision, product principles | `docs/VISION.md` | — | — |
| People, devices, ordinary days, annoyances, real scenarios | `docs/PEOPLE.md` | — | — |
| Hard rules with their reasons (B1–B13) | `.claude/hooks/session-start.txt` | cited by ID only | claude-settings test |
| Working principles (P1–P9) | `.claude/hooks/session-start.txt` | skills elaborate method, never restate | — |
| How replies sound (language, length, first line, Insight boxes) | `.claude/output-styles/thai-plain.md` | — | claude-settings test |
| Methods: plan, change, debug, audit, review a session, write docs | the six skills | — | claude-settings test |
| What shipped, when, at whose word, with which test counts; closed IDs | `docs/VERSIONS.md` | — | count and hash guards keep counts out of live docs |
| Hard-to-undo decisions with reasons and dates | `docs/ADR-0NN-*.md` (frozen; a change is a new ADR) | — | — |
| Open gaps and known limitations | `docs/GAPS.md` (G-001…) | — | unique-ID test |
| Checks only the real app or a person can do | `docs/PRODUCTION-CHECK.md` (N-01…, old IDs kept) | GAPS points | unique-ID test |
| Traps: symptom, cause, right way | `docs/TRAPS.md` (T-001…) | — | unique-ID test |
| System structure, trust model, data locations, plugin facts, what loads into the bot | `docs/SYSTEM-MAP.md` | README gives the human summary | mirror test: code map |
| Test commands and the deploy sequence | `docs/TESTING.md` | README and DEVOPS point | mirror test: suites |
| CI, scanning, Dependabot, dev tooling and hooks, per-PC setup | `docs/DEVOPS.md` | — | — |
| Dependency vetting records | `docs/DEPENDENCIES.md` | — | — |
| The bot's own Claude Code folder; a second checkout of the bot | `docs/LOCAL-RUN.md` (13 code comments cite it) | — | cited-anchor test |
| `/progress-record` product spec (creator-locked formats) | `docs/HANDOFF-progress-record.md` | — | progress-steps test |
| The bot's steps for a round | `bot/.claude/progress-record.md` | — | progress-steps test |
| The settings app's part of a round | `docs/HANDOFF-progress-settings.md` | — | — |
| Words | `docs/GLOSSARY.md` | — | — |
| Which document to open when | `docs/INDEX.md`, generated | — | equality test |
| Document standard, layers, ledger, corrections policy, fresh-reader questions | `docs/WRITING.md` | — | — |
| Facts true only on the creator's PC that cannot go in git | the memory folder | — | — |

### 1.2 Header every document in `docs/` and `README.md` carries

Only files under `docs/` and `README.md` carry it. Skills, the output style and `ISSUE_TEMPLATE/task.md` must start with YAML front matter; the session-start text would print the comment into every session; the bot's files and the worker templates are read by the bot and by people as they are. Those files describe themselves through their front matter or not at all, and `docs/INDEX.md` lists the skills and the output style from their front matter.

Line 1 is the title. Line 2 is a machine-readable comment. Line 3 is one visible purpose line in the document's language.

```
# Title
<!-- doc reader="owner+ai" lang="th" when="start" layer="FIELD" -->
> One line: what this file is for.
```

- `reader`: `owner`, `ai`, `owner+ai`, `bot`, `worker` or `human` (README).
- `when`: `always`, `start`, `pointer:<the situation that opens it>`, or `record`.
- `layer`: `BRIDGE`, `FIELD` or `RECORD`.
- `lang`: `th` or `en`. Rule (round-2 decision 6): Thai for what the owner reads (status, people, plan, goal, history, glossary, README, the letter to ANKIDUN, the locked `/progress-record` spec). English for what only an AI reads (instructions, skills, working reference, the bot's files). The owner's words stay verbatim in Thai everywhere.
- Records keep their own language (section 1.6).

### 1.3 Always-on files (always read)

| Path | Status | Reader | Layer | Size target | Purpose |
|---|---|---|---|---|---|
| `.claude/hooks/session-start.txt` | rewritten | every AI session (dev), English with Thai quotes | BRIDGE + FIELD | under 8,000 characters (test); the draft is 7,723 | The hard rules B1–B13, the principles P1–P9, where things are, how work goes, start and stop steps. Full draft in section 2.1 |
| `.claude/output-styles/thai-plain.md` | new | every dev session | FIELD | under 60 lines | How replies sound. Full draft in section 2.2 |
| `.claude/settings.json` | changed | Claude Code | BRIDGE | — | `outputStyle`, hooks, deny rules. Exact changes in section 2.3 |

### 1.4 Live documents in `docs/` (read at start or by pointer)

Each entry: path, status, reader and language, when read, layer, purpose, size target, outline. "Frozen anchors" are numbers or headings code cites; they must exist in the new file (section 7.6 lists them by machine).

**`docs/HANDOFF.md`** (same path, rewritten). Reader: owner and every session, Thai. When: `start`. Layer: FIELD. Size: at most 60 lines above the old-numbers table, at most 8 KB in all. W-items that one person does in one sitting share a table row with all their IDs (for example the security steps R-1 ACL, GitHub allowed actions, Dependabot alerts and updates, 2FA, billing and the Max plan as one row), the way `state.md:342-348` groups them. Purpose: one screen of now, next, waiting.
1. `## ตอนนี้`: one snapshot line, pasted from `bun run status --snapshot` and starting `ภาพ ณ <yyyy-mm-dd hh:mm>`. One line saying live state comes from `bun run status`. At most three lines on the work under way (with a pointer to its plan file when it spans sessions).
2. `## ถัดไป`: one to three bullets per person (ผู้สร้าง, ANKIDUN, the next AI session).
3. `## รอ owner`: table `| W-id | เรื่อง | ใคร | ทำไมต้องเป็นเขา |`. Starting inventory: `records-state.md:595-611` and `state.md:287-307`, de-duplicated. Drop the "non-owner holds the approve button" item, which is false (`critic.md:96`). Add: the Opus round model (set 07:46, against the Sonnet default, `state.md:112`), the creator's review of ANKIDUN's 2026-11-05 decisions (`records-state.md:69`), the AI-chosen defaults of the autonomous run (`records-history.md:362`), plugin auto-update R-27 (`records-history.md:243`), the deleted test account still in `roles.json` (`state.md:120`), and the three untracked bot runtime files (`state.md:57`).
4. `## ต้องรู้ก่อนลงมือ`: pointers only. This checkout is production and bot files land between rounds (B13), the guard is parked (B10; `eslint.config.mjs:27` cites HANDOFF for this, so the line must stay), `bot/.claude/settings.json` holds the owner's uncommitted rules (B12), and the TRAPS start rows.
5. `## ตัวชี้`: ROADMAP, PEOPLE, GAPS, PRODUCTION-CHECK, VERSIONS, ADR-013, HANDOFF-progress-record.
6. `## เลขหัวข้อเก่าที่โค้ดอ้าง` (frozen anchors): a table whose first cell is the canonical token `cited.ts` produces (section 7.6), followed by a Thai label: `§2`, `§2.1` … `§2.14` (old §2 rule N; each to its B-rule, P-line, output style or skill, mapping in section 2.1.1), `§3`, `§6` (SYSTEM-MAP "Add a setting"), `§6D` (SYSTEM-MAP "Workspaces"), `§9` (TRAPS "Guard and hooks", whose first row is "guard not ready: run `discord-bot.ps1 guard-check`"). `discord-bot.ps1:715` prints "Details: docs/HANDOFF.md section 9" to the owner at run time, so the `§9` row must say in Thai what to do.

**`docs/PEOPLE.md`** (new). Reader: owner and AI, Thai. When: `pointer:design or new work` (the SessionStart text names it). Layer: FIELD. Size: at most 250 lines with a contents list. Purpose: who uses the system and how, marked by evidence. Marks: `[หลักฐาน]` (evidenced, with source), `[อนุมาน]` (inferred), `[ยังไม่รู้]` (a slot waiting for the owner). Outline:
1. `## คนที่เกี่ยวข้อง`: one row per person or group: ผู้สร้าง, ANKIDUN, the test account (`users.md:106-109`), สมาชิกเซิร์ฟเวอร์ IT LEARNING, ทีมเกม NEJGameStudio, คนแปลกหน้าที่ DM มา, คนอ่านหน้า progress, dev ที่รับงาน (worker). Columns: role in the system, how they reach it, device, what they want, mark and source. No Discord IDs.
2. `## สามกลุ่ม`: heard (the two owners), read but not heard (members whose messages a round reads), not involved. Source: `users.md:80`.
3. `## วันธรรมดา`: the 20 scenarios of `users.md:147-200`, each tagged เกิดแล้ว (with date) / สร้างแล้วยังไม่มีคนใช้ / วางแผน / อนุมาน, each two to four lines.
4. `## สิ่งที่กวนใจ`: product annoyances (`users.md:204-224`) and working-with-the-AI annoyances (`users.md:226-240`), the owner's words verbatim with date.
5. `## ปัญหาที่น่าจะเจอ` (`[อนุมาน]`): `users.md:242-252`.
6. `## ที่ยังไม่รู้` (slots, open with the owner since 2026-11-12, `questions-round-2.md:25-29`): who else is in the server and works on the game; what the game is and its stage; which rooms carry real work; phone or PC per person; the top three daily annoyances. Each slot reads `[ยังไม่รู้] ถามแล้ว 2026-11-12` until answered. Also the Opus question (`questions-round-2.md:33`).
7. `## การตัดสินใจเรื่องคนที่ยังเปิด`: `users.md:285-291` as open decisions with their recommendations, not as decided.
8. `## ใช้ไฟล์นี้อย่างไร`: start every design from a person row and an ordinary-day scenario; add a scenario when a real one happens, with date and source; move a slot to `[หลักฐาน]` only on the owner's word.

**`docs/ROADMAP.md`** (same path, rewritten). Reader: owner and AI, Thai. When: `pointer:what to build next`. Layer: FIELD. Size: at most 200 lines. Purpose: the plan by what people get.
1. `## สถานะของสิ่งที่มี` by person group (the groups of PEOPLE §1), states ใช้ได้แล้ว / บางส่วน / สร้างแล้วยังไม่ได้ลองกับคนจริง / ยังไม่สร้าง. Source: `features.md:364-402` (which replaces FEATURES.md).
2. `## ถัดไป` in order, each row "ใครได้อะไร · สภาพวันนี้ · ต้องการอะไรก่อน (W-id or ADR)". Source: `records-state.md:626-640`, `state.md:289-302`. Includes round 2 with the settings, the game repo, share-zone, the real slash command (phase 6, `HANDOFF-progress-settings` phase 6), 2.4 cost controls, 2.5 scheduled reports and long-term memory with the owner's scope quoted ("หลักของเราคล้าย openclaw"; "Never OpenClaw itself or a skills marketplace", `records-state.md:185`), Stage 3 dispatch to workers, persona (ANKIDUN), one bot on two machines (ANKIDUN), notices through other channels, conflict-safe editing, CI on `develop`.
3. `## ข้อจำกัดของแผน`: pointers to VISION's principles and billing decision.
4. `## เลขข้อเดิม` (frozen anchors): one row each for 0.1–0.x, 1.1–1.7, 2.1–2.5, Stage 3 and the old hand-over table. Columns: what it was, state today, where its history is (a VERSIONS row). About 70 code comments cite 1.1–2.3 (section 7.6).

**`docs/VISION.md`** (same path, rewritten). Reader: owner and AI, Thai. When: `pointer:design constraints`. Layer: FIELD. Size: at most 120 lines. Purpose: the goal and the product principles; changes rarely, so it stays apart from ROADMAP. Outline: the owner's goal words verbatim (`records-state.md:206`); the model of director, workers and owners; what the director must do (with "phase แรก แค่จะทำให้ มันค่อยขยาย"); the API-billing decision; the six product principles; the note on the ChatGPT sketch ("บอทตัวอื่นทำ อย่ายึดมาก"). The 2026-11-04 mapping table goes to VERSIONS as history. Stale lines `:33`, `:42`, `:107` are corrected (`records-state.md:213-217`).

**`docs/VERSIONS.md`** (same path, rewritten). Reader: owner and AI, Thai. When: `record` (opened by pointer). Layer: RECORD. Size: grows; contents list; at most three lines per row. Purpose: the one history home. Outline: a table per version, newest first (label or "ยังไม่มีเลข", dates, commit range, what people got, whose word, deployed release and date, test counts). New rows (`records-state.md:653-656`): the Owner-role work (deployed 2026-11-11 18:24), `/progress-record` and `/status` (deployed 2026-11-11 20:06, round 1 20:20–20:25), the progress settings (deployed 2026-11-12 07:04), this rework. It receives the history listed in `records-state.md:644-656`, the dated counts of TESTING, DEVOPS's measurements and scan history, DEPENDENCIES lines 42–110, and the audit cost record (`records-history.md:377`). Last section: `## รหัสที่ปิดแล้ว` (closed W-, G-, T- and N-IDs with date and reason; an ID is never reused).

**`docs/GAPS.md`** (same path, rewritten; merges the 11 files of `docs/gaps/`). Reader: AI, English. When: `pointer:before changing an area, or when something looks missing`. Layer: FIELD. Size: at most 300 lines with a contents list. Purpose: one open list with stable IDs. Outline:
1. `## Open`, grouped by area (guard and bot runtime, settings app and web, operations and launcher, CI and supply chain, director and progress, cost), most impact first. Columns: `G-id | gap | status (OPEN-CODE / OPEN-UNCHECKED; a NEEDS-REAL item points to its PRODUCTION-CHECK ID) | evidence (file:line or command) | old reference ("security 5b", "slash-and-dm 25")`. Inventory: `records-state.md:351-558`. Additions: R-27 plugin auto-update (`records-history.md:373`), the re-rated `audit-v0.5.0` item 1 (`records-state.md:359`), the workspace templates lacking the `roles.json` rule (section 5.3), the director page's step 4 asking for a rule that is not in the bot's permissions (`features.md:294`), the stale Dev text on the People page (`features.md:317`).
2. `## Known limitations (by design)`: each with its reason (`records-state.md:671`).
3. Closed items do not stay here: they get one line in VERSIONS "รหัสที่ปิดแล้ว" with their old reference.

**`docs/PRODUCTION-CHECK.md`** (same path, rewritten). Reader: AI and owner, English. When: `pointer:a claim that needs the real app or a person`. Layer: FIELD. Size: at most 150 lines. Purpose: every check only the real app or a person on Discord can do, in one list. Outline: what `tests/no-people-check.ps1 -Real` stands in for; then the list with IDs. Old IDs kept: G2 (cited by `tests/settings/progress-steps.test.ts:41`: the permission rules the owner adds for memory work), D1, E4, F1–F3, H3, I8 (`records-ref.md:283-288`). New IDs N-01… for the OPEN·NEEDS-REAL gaps (`records-state.md:670`), the unproven Discord behaviours of LOCAL-RUN step 5 (`records-ref.md:274`), and the checks this rework needs (`/memory` and `/context` in the bot window). Columns: `id | what to check | why a person or the real app | who | last seen (date, source) | stand-in in no-people-check`.

**`docs/TRAPS.md`** (same path, rewritten). Reader: AI, English. When: `pointer:an unexplained failure, or the first use of a tool in a session`. Layer: FIELD. Size: at most 45 KB with a contents list. Purpose: symptom to cause to right way, findable by grep. Outline (`records-ref.md:125-132`): `## Start` (the nine up-front rows of `records-ref.md:446-454`, each one line or a pointer to its B-rule); groups PowerShell 5.1 (absorbs `coordinator-working-style/POWERSHELL.md`), Claude Code tools and Git Bash, guard and hooks and launcher, tests and CI, web, network and Funnel, agents and the harness, settings schema, dependencies, tool installs; then `## Old patterns` (the 25 fixed or obsolete rows, each with the test or commit that holds it). Row: `T-id | symptom with the literal error string | cause | right way | held by`. Repair L15–L20 and L95; merge L85 into L17 and L90 into L23. New rows from `records-history.md:376,383,384` (the owner's rules live only in the uncommitted bot settings; an untrusted workspace switch rolls back; four audit-log refusals of 2026-11-05 came from an experiment).

**`docs/SYSTEM-MAP.md`** (same path, rewritten). Reader: AI, English. When: `pointer:touching an unfamiliar part or deciding what input to trust`. Layer: FIELD. Size: at most 300 lines with a contents list. Purpose: what the system is made of, with no numbers that drift. Outline:
1. Diagram (from SYSTEM-MAP and README).
2. Trust model: the doors (`features.md:40-47`), sessions, CSRF, the Funnel IP.
3. Where files and data live: the data root is this checkout (`features.md:21`); the guard and hooks run from this checkout, the app from a release copy (`features.md:20`); release copies, `.local/` (by name only), plugin state, the bot folder, files the app writes for the bot.
4. Responsibility map: every entry of `settings-app/lib/`, `routes/`, `hooks/`, `cli/` and the web app, one line each, no line counts (mirror test).
5. What loads into the bot and into dev sessions: the table of `standard.md:113-130`, condensed, plus what this rework sets (auto memory off, root skills off by `skillOverrides`, project output style for dev sessions only, `claudeMdExcludes` under `repos/`, the user-level settings leak).
6. Plugin facts (0.0.4): limits, `fetch_messages` reads everyone, permission prompts go to every DM-list user, a room is an `access.json` entry, a slash command cannot wake Claude, bot authors are ignored, open upstream issues (from RESEARCH §3), auto-update (R-27). Sources: `records-history.md:374-375`, `records-ref.md:175-179`.
7. `## Add a setting` (frozen anchor for "HANDOFF §6"): HANDOFF §6 corrected (`state.md:234-246`: no `renderGroup`; `busy`, not `botBusy`).
8. `## Workspaces` (frozen anchor for "HANDOFF §6D"): the rule in three places, the vectors file, `Enter-BotLock`, trust per new folder, the rollback on an untrusted folder.
9. API routes: the `grep "api('"` instruction and the routes no page calls (`features.md:94`).

**`docs/TESTING.md`** (same path, rewritten). Reader: AI, English. When: `pointer:before testing, deploying or saying something passed`. Layer: BRIDGE for the deploy sequence, FIELD for the rest. Size: at most 120 lines. Purpose: every test command and what its result means. Outline: a table, one row per command (what it proves, what it needs, whether it touches anything real, rough time, how to read the result; `records-ref.md:157`); the order for a normal change; the exact deploy sequence (B4); suites that spend quota (`tests/real-read-test.ps1`, `bun tests/progress-dry-run.ts`); the docs checks (`bun test ./tests/tools/`, `bun run docs:index`, `bun run docs:ledger`). No pass counts.

**`docs/DEVOPS.md`** (same path, rewritten; cited by `ci.yml:1`, `scripts/ci/checks.ps1:8`, `.claude/hooks/work-root.mjs:2`). Reader: AI, English. When: `pointer:changing CI, hooks or dev tools; setting up a PC`. Layer: BRIDGE for the principles, FIELD for the rest. Size: at most 150 lines. Outline: CI triggers and what runs; scanning; Dependabot; toolchain floors (`toolchain.json` is the source); the owner-only GitHub settings, each pointing to its W-ID; Claude Code dev tooling (the hook table with the new Graphify rule, the output style, plugins at project scope, `git restore .claude/settings.json` after a plugin install); per-PC setup (Graphify venv from the lock file, the Playwright browser); principles. Measurements and scan history go to VERSIONS (`records-ref.md:230-234`).

**`docs/DEPENDENCIES.md`** (same path, rewritten). Reader: AI, English. When: `pointer:adding, updating or removing a dependency`. Layer: FIELD. Size: at most 90 lines. Outline: the rule is B8 (pointer); the vetting record per dependency (lines 1–40 today); the "OSV lags upstream" lesson as the reason for the advisory step (TRAPS L55 moves here); `## Installed without a vetting row` listing the 9 root dev and 15 web dependencies by name (`records-ref.md:245`), which records the fact without inventing vetting. Lines 42–110 go to VERSIONS.

**`docs/LOCAL-RUN.md`** (same path, rewritten; 13 code comments cite it, `guard.ts:242` among them). Reader: AI, English. When: `pointer:bot.claudeConfigDir, or running the bot from a second checkout or PC`. Layer: FIELD. Size: at most 90 lines. Outline (`records-ref.md:269-275`): `## The bot's own Claude Code folder` (`bot.claudeConfigDir`: what, when, plugin state ignores it); `## One token, one bot` (close the old one first; never Reset Token without the creator); `## Testing on a shared bot` (a private room, because `/clear all` deletes everyone's messages; why `slash-remove` exists); `## Online status check` (`settings-app/lib/gateway.ts:119` says "LOCAL-RUN checks this next to the plugin's connection on Discord"); unproven behaviours point to PRODUCTION-CHECK IDs. The 2026-11-05 trial plan is history (VERSIONS, ledger).

**`docs/HANDOFF-progress-record.md`** (same path, rewritten). Reader: the creator and AI, Thai. When: `pointer:changing /progress-record, /status or the round formats`. Layer: BRIDGE (the locked formats). Size: at most 450 lines with a contents list. Purpose: the creator's spec of `/progress-record` and `/status`. Rules: keep every numbered section heading with its number and topic (frozen anchors 10, 10.1, 10.3, 11, 13); keep the creator's words and decisions verbatim (`records-state.md:271-276`); replace the false status line `:4` with one line pointing to what was built (VERSIONS) and to the bot's steps file; write the differences between spec and build inline under the section they concern (from `gaps/director-memory.md` P14); fix the location of the steps (`bot/.claude/progress-record.md`, not `CLAUDE.md`); mark D1–D7 as adopted. The phase 0 appendix, code map and build order go to ADR-013's consequences and VERSIONS.

**`docs/HANDOFF-progress-settings.md`** (same path, rewritten; cited by 7 code lines including 5.1 and 5.2). Reader: AI, English. When: `pointer:changing what the settings app does for a round`. Layer: FIELD. Size: at most 150 lines. Rules: keep the section numbering 1–12 (a section whose content moved becomes one line pointing to its new home); the creator's words of §2 verbatim; 5.1 (rooms read through the app) and 5.2 (the report built by code) stay as the living spec; phase 6 (the real slash command) points to ROADMAP and its W-ID; §8 question 8 becomes a W-ID; §10 phase 0 results go to ADR-013; §3 "ของจริงวันนี้" goes to VERSIONS; the stale "call these skills" line `:4` is dropped (`records-state.md:302`).

**`docs/ANKIDUN.md`** (same path, rewritten). Reader: ANKIDUN and the creator, Thai. When: `pointer:anything in ANKIDUN's area or that changes his work`. Layer: FIELD. Size: at most 80 lines. Purpose: the letter to ANKIDUN (it is the creator's side writing to him, `records-state.md:40`). Outline: his area (persona) and the tools he has for it; the open choice "one bot, two machines" with its options; what changed for him on 2026-11-12 (session-start text, project output style, six skills, memory policy; his sessions get all of it through git); the stale lines fixed (`records-state.md:259-263`); his 2026-11-05 requests, status unknown, as questions; the token and private-room rules point to LOCAL-RUN.

**`docs/GLOSSARY.md`** (same path, rewritten). Reader: owner and AI, Thai with English terms. When: `pointer:a word is unclear or two words clash`. Layer: FIELD. Size: at most 120 lines. Outline: people (ผู้สร้าง = the creator; owner = everyone in the owners list, round-2 decision 8), system, environment, the progress terms (`records-state.md:118`: round, cursor, memory clone, game repo, share-zone, round report, deep version, ผู้ช่วยย่อย, lead, advisor), document terms (layer, B-rule, W-item, G-gap, ledger, anchor, snapshot), the guard word (guard; "การ์ด" = a box on a page; "การ์ดในเกม" for game cards, `users.md:248`), ClaudeAI and ClaudeChan (same bot not confirmed).

**`docs/WRITING.md`** (new; replaces the `writing-docs` skill's principles, `project-handoff/DOCS.md`, and the live use of `standard.md`). Reader: AI, English. When: `pointer:writing anything a session or the bot reads`. Layer: FIELD. Size: at most 300 lines with a contents list. Outline:
1. Layers and freedom levels (`standard.md:32-38`).
2. The fact-homes table (section 1.1 here, verbatim).
3. The header comment and the language rule.
4. Writing rules, condensed from `standard.md:288-337` (rules 1–36), grouped as where knowledge lives, how to write, the user and planning, feedback and pruning, testing.
5. `## Corrections` (section 4.3 here, verbatim), with `## Rejected rules` (each rejected rule with its reason, starting with "ไม่เอาการซักถามหลายรอบ" from ADR-012:94, rejected 2026-11-12 for lack of a source, `critic.md:141`).
6. `## The fact ledger` (section 7 here, condensed): row format, anchor rules, how to keep the pinned subset when a fact moves.
7. `## Frozen anchors`: what they are, how to keep a cited number (old-numbers table), the retired-paths registry.
8. `## Fresh-reader questions` per core document (section 10.1 here).
9. Templates: the doc header, the ADR template, the record header, the plan template pointer.

**`docs/INDEX.md`** (same path, generated by `bun run docs:index`). Reader: owner and AI. When: `pointer:looking for a document`. Layer: FIELD. Purpose: every document and folder of `docs/`, grouped by `when`, built from the header comments, plus a short generated section for the session-start text, the output style and the skills (from their frontmatter). A test fails when `docs/INDEX.md` differs from the generator's output.

**`docs/ADR-014-docs-rework.md`** (new). Reader: owner and AI, Thai. When: `record`. Layer: RECORD. Size: at most 150 lines. Purpose: the decision record of this rework: the 12 decisions of the first review (`docs-rework-review-2026-11-12.md:212-223`), the 9 of round 2 (`questions-round-2.md:13-21`), what it supersedes in ADR-012 (L94 in particular), the three layers, the fact homes, the ledger and its pinned subset, the landing.

**`README.md`** (same path, rewritten). Reader: a person opening the repo, Thai. When: `pointer:front page`. Layer: FIELD. Size: at most 180 lines. Outline: what the bot does for people (it already does this well, `records-state.md:100`); the parts (diagram); setup minimums; double-click launchers (add `setup-game-token.cmd`); the slash commands (mirror test against `settings-app/lib/slash.ts`); the pages; the three permission layers; security bullets; for developers: "work happens on `develop`", pointers to TESTING and DEVOPS; the ADR table (mirror test against `docs/ADR-*.md`); a pointer to INDEX. No test counts, no "not built yet" claims (those live in ROADMAP). Fixes the six false points of `records-state.md:93-99`.

### 1.5 Skills, bot, worker and area files

| Path | Status | Reader | When | Layer | Size | Purpose (outline in section 3 or 5) |
|---|---|---|---|---|---|---|
| `.claude/skills/design-talk/SKILL.md` | new (replaces `best-practice-first`) | AI, English | model-invoked and `/design-talk` | FIELD | at most 200 lines | Planning a change with the owner before building |
| `.claude/skills/design-talk/PROTOTYPE.md` | new | AI | by pointer from the skill | FIELD | at most 80 lines | Throwaway prototypes for a design question |
| `.claude/skills/design-talk/PLAN.md` | new | AI | by pointer | FIELD | at most 50 lines | The plan template |
| `.claude/skills/design-talk/evals/` | new (carries the three old prompts) | AI | eval runs only | RECORD | — | With/without cases (section 3.7) |
| `.claude/skills/making-changes/SKILL.md` | new (replaces `coordinator-working-style`) | AI | model-invoked | FIELD with BRIDGE pointers | at most 160 lines | How a change goes from agreed plan to deployed result |
| `.claude/skills/root-cause/SKILL.md` | same path, rewritten | AI | model-invoked | FIELD | at most 100 lines | Finding the cause before changing anything |
| `.claude/skills/session-retro/SKILL.md` | same path, rewritten | AI | model-invoked and `/session-retro` | FIELD | at most 100 lines | Turning a miss into a check or a sharper principle |
| `.claude/skills/writing-docs/SKILL.md` | same path, rewritten | AI | model-invoked | FIELD | at most 80 lines | Procedure and checklist for editing AI-facing files |
| `.claude/skills/pre-release-audit/SKILL.md` | same path, rewritten | AI | model-invoked (test-pinned, section 3.6) | FIELD | at most 120 lines | The one audit per version |
| `.claude/skills/pre-release-audit/LENSES.md` | new (from `docs/review/ANGLES.md`) | AI | by pointer | FIELD | at most 80 lines | The project's audit lenses, current paths |
| `.claude/skills/pre-release-audit/RELEASE.md` | new (from `coordinator-working-style/RELEASE.md`) | AI | by pointer | BRIDGE | at most 60 lines | Release steps |
| `.claude/workflows/pre-release-audit.js` | same path, prompts rewritten | agents | only when an owner asks for agents (B7) | BRIDGE | — | Section 3.6 |
| `bot/CLAUDE.md` | same path, rewritten | the bot | always (bot) | BRIDGE | at most 40 lines | Section 5.1 |
| `bot/.claude/progress-record.md` | same path, editorial rewrite | the bot | every round | BRIDGE | at most 300 lines | Section 5.2 |
| `settings-app/lib/workspaces.ts` (`INTRO`, `RULES`, `TEMPLATE_TEXT`) | same path, editorial | the bot of a new workspace | always (that bot) | BRIDGE | — | Section 5.3 |
| `worker-kit/**` (README, skill, memory-repo files) | same paths, editorial | workers and the director | by use | BRIDGE | — | Section 5.4 |
| `settings-app/web/CLAUDE.md` | same path, rewritten | AI working in the web app | on demand (nested CLAUDE.md) | FIELD, machine-held parts BRIDGE | at most 50 lines | The web conventions; absorbs the look-check and page-size facts from memory |

Deleted after checks: `.claude/skills/best-practice-first/` (whole folder), `.claude/skills/coordinator-working-style/` (whole folder), `.claude/skills/project-handoff/` (whole folder), `.claude/skills/explain-again/`.

### 1.6 Records (never read at session start)

| Group | Files | Treatment (recommended; owner question 1) |
|---|---|---|
| ADRs | `docs/ADR-001` … `ADR-013` (same paths, cited by 94 code files, `records-adr.md:41-49`) | **Full rewrite** into the ADR template below (round-2 decision 9): decision, reasons and dates kept; stale lines answered in a dated "ผลที่ตามมา ณ 2026-11-12" section; living-spec facts lifted to their homes; cited section names kept. Thai, as today. |
| `docs/research/` (11 old files; the rework's own files stay as they are) | same paths (7 are cited by code, `records-history.md:34-42`) | **Record header + body kept** (R1). |
| `docs/review/` (17 files) | same paths except `ANGLES.md` | R1. `ANGLES.md` is a live procedure filed as a record (`records-history.md:213-217`): its lenses move into `pre-release-audit/LENSES.md` and the file is deleted after checks. |
| `docs/archive/` (3 files) | same paths | R1. Unique facts lifted first (`records-history.md:331-363`). |
| `docs/RESEARCH.md` | moves to `docs/research/tools-evaluated-2026-11-04.md` | R1 at the new path; plugin issues lifted into SYSTEM-MAP, the cost line into VISION (`records-ref.md:321-326`). |
| `docs/graphify-requirements.lock.txt` | same path, unchanged | A machine file (`records-ref.md:333`). Recorded in the ledger as `unchanged`. |
| The rework's own files (`docs/research/docs-rework-review-2026-11-12.md`, `docs/research/rework-2026-11-12/*`) | same paths | Kept as the rework's evidence; given the record header at the end; not in the ledger (they are inputs, not old documents; the review was untracked at the base, `state.md:55`). |
| Fact ledger | `docs/archive/rework-2026-11-12/ledger/` | Section 7. |

**ADR template** (Thai):

```
# ADR-0NN: <title>
<!-- doc reader="owner+ai" lang="th" when="record" layer="RECORD" -->
> สถานะ: ตัดสิน <date> โดย <who> · สร้างจริง: ครบ / บางส่วน / ยังไม่สร้าง · ส่วนที่ถูกแทน: ADR-0xx
## ที่มา            (the owner's words verbatim, the problem)
## สิ่งที่ตัดสิน     (numbered items kept with their original numbers)
## เหตุผล
## ทางเลือกที่ไม่เลือก
## กรณีที่คิดเผื่อ   (the rows kept)
## ผลที่ตามมา ณ 2026-11-12   (built / decided-not-built / false-now, each with evidence; written once, then frozen)
## ข้อเท็จจริงที่ย้ายไป   (pointers: SYSTEM-MAP §x, TRAPS T-x, GAPS G-x, W-x)
## หัวข้อที่โค้ดอ้าง  (only when code cites a section by name or number)
```

**Record header (R1)**, inserted after the title; the body below it stays word for word except lines listed as corrected in the ledger:

```
<!-- doc reader="ai" lang="<as before>" when="record" layer="RECORD" -->
> บันทึกของวันที่ <date> (<who or what wrote it>) · ไม่อ่านตอนเริ่ม session
> ข้อเท็จจริงที่ยังใช้ย้ายไปที่: <pointers> · รหัสที่ไฟล์นี้กำหนด: <R-1…R-69 / A-n …> · ไม่จริงแล้ว: <line → correction, or "ไม่มี">
```

A stale passage a skill or document used to trust (for example the 2026-11-05 guard table in `director-architecture-2026-11-05.md`, `records-history.md:131-136`) gets an inline marker `[ล้าสมัยแล้ว 2026-11-12: ดู SYSTEM-MAP §…]` on its first line, recorded as an `annotated` ledger row.

**Why R1 is recommended over the literal reading of decision 1.** Records are frozen, so they do not drift and cost nothing to maintain once their live facts are lifted (`records-history.md:428`: 25 of 31 are pure records). Keeping the body makes "all information still" true by construction, and the subsequence test proves it (section 7.3). A full rewrite of about 950 KB of audit and research prose is where facts are most likely to be lost, and it buys nothing a reader at session start sees, since records are never read then.

**If the owner answers no to question 1: the full-rewrite branch (R2).**
- **Template** (in the record's own language; translation adds risk and no reader):
  ```
  # <title>
  <!-- doc reader="ai" lang="<as before>" when="record" layer="RECORD" -->
  > (the R1 header lines)
  ## สรุป              (what, when, by whom, the verdict)
  ## ข้อค้นพบ          (one block per finding: its ID verbatim, severity, status today with a G-, N- or T-ID or "fixed in <commit>", evidence)
  ## คำของ owner       (verbatim quotes with date)
  ## วิธีที่ใช้ และสิ่งที่ไม่ได้ตรวจ
  ## หัวข้อที่โค้ดอ้าง  (headings and IDs code cites, kept exactly)
  ```
- **Extraction:** per-fact rows (`fate: carried` with anchors) instead of one `carried-verbatim` row; estimated 2,500 to 4,000 rows. Batch A gains about 6 agents (A9–A14), split by size: `v0.5-audit` (7 files), `v0.5-delta` and `v0.5.0-audit` (6), `2026-11-10-audit`, `FIXED-SO-FAR`, `hook-failure-verifier` (3), the research files (11), the archive (3).
- **Writing:** batch E's E6–E8 become about 8 agents on the same split, run after batch C so that status cells can name G-, N- and T-IDs.
- **Verification:** the ledger spot-check (section 10.3) also samples these rows.
- **Cost (an estimate, not measured):** about 3 to 5 million agent tokens more, roughly the size of the whole understanding phase (about 4.1 million, `questions-round-2.md:19`), against about 0.3 million for R1.

### 1.7 New tooling files (part of the design, not documents)

| Path | Language | Purpose |
|---|---|---|
| `scripts/docs/ledger.ts` | Bun TypeScript | The ledger checker (section 7.4) |
| `scripts/docs/cited.ts` | Bun TypeScript | Lists every document citation in code; checks it resolves (section 7.6) |
| `scripts/docs/index.ts` | Bun TypeScript | Generates `docs/INDEX.md` from header comments; `--check` compares |
| `scripts/status.ts` | Bun TypeScript | `bun run status` (section 2.4; owner question 2) |
| `tests/tools/ledger.test.ts`, `tests/tools/cited.test.ts`, `tests/tools/status.test.ts` | Bun test | Section 8 |
| `package.json` scripts | — | `"status": "bun scripts/status.ts"`, `"docs:index": "bun scripts/docs/index.ts"`, `"docs:ledger": "bun scripts/docs/ledger.ts"` |

### 1.8 The memory folder (not in git)

| Path | Status | Purpose |
|---|---|---|
| `C:\Users\potat\.claude\projects\C--Discord-Project\memory\MEMORY.md` | rewritten | A short index: where project knowledge lives (in git), and the corrections policy. Draft in section 4.1 |
| `…\memory\how-memory-works.md` | new | What may be saved here and where a correction goes instead |
| `…\memory\` the 31 old notes | moved at landing to `C:\Users\potat\.claude\projects\C--Discord-Project\memory-old-2026-11-12\` | Deleted only after the owner's last yes (decision 2) |

---

## 2. The always-on layer

Always-on guidance for developer sessions is the SessionStart text plus the project output style, and nothing else (round-2 decision 5). The hooks page asks for "factual statements rather than imperative system instructions" (`standard.md:136`), so the text is written as facts about the project. The file is read only from the session's start folder, so the bot never gets it (`standard.md:122`). It also never reaches agents a session starts (`critic.md:82-84`), which is why the text itself says so and the workflow prompt carries its own copy of the agent rules (section 3.6).

### 2.1 Full draft of `.claude/hooks/session-start.txt`

The writer of batch B4 uses this text, adjusting wording only to fit under 8,000 characters. The B and P IDs are frozen once landed.

```text
Facts for every session in this repository, printed at start and again after a compaction (the task under way then continues).

THE PROJECT
A Discord bot (a Claude Code session in bot/) and its settings app, built by the creator and ANKIDUN for their game team. This checkout, C:\Discord Project, is production: the bot reads bot/.claude/progress-record.md every round and the guard runs from settings-app/hooks/ here, so an edit or branch switch here is live at once.

WHERE THINGS ARE
- docs/HANDOFF.md: one screen of now, next and what waits on an owner. Live state comes from `bun run status` (read-only, never contacts Discord), run in the same turn as any claim that the bot or app is on or off.
- docs/PEOPLE.md: who uses the system. docs/ROADMAP.md: the plan by what people get. docs/INDEX.md: every document and when to open it. docs/GLOSSARY.md: "ผู้สร้าง" is the creator, "owner" is everyone in the owners list.
- A tool that errors, returns nothing or answers doubtfully is checked by hand (Grep, then Read the lines), and the owner hears it did not settle the question.

HOW WORK GOES
- New work and design questions start with a planning talk: who uses it, options with trade-offs, rounds of numbered questions each with a recommendation ("ใช่" accepts it), then a plan the owner agrees. Facts are looked up, not asked. "ทำเลย" or "พอ ทำเลย" ends the talk at any point. Method: design-talk skill.
- Bug, failure or slowness: root cause before any change (root-cause skill). Code, installs, deploys, reviews: making-changes skill. Anything a session or the bot reads: writing-docs skill.
- "ถามเชยๆ" or "อันนี้ถาม" marks a plain question: it gets an answer, not an action.
- An agent you start does not see this text; its prompt carries the hard rules it needs.
- Ending a session or low on context: update docs/HANDOFF.md, add a docs/VERSIONS.md row if something shipped, commit each finished step, tell the owner what is done and not done.
- A correction becomes a test, hook or deny rule when the mistake is mechanical; otherwise it sharpens the principle it fits. A new rule needs a real failure and a fit with these principles (docs/WRITING.md "Corrections"). Memory holds no rules.

HARD RULES (exact; cited by ID)
B1 People first: anything that reaches people waits for an owner's yes (bot start or restart, DM-link login, new tunnel address, /on, /off, DM cleaning, a room notice, a GitHub issue or comment, a message to ANKIDUN). Tests use the preview or staging (SETTINGS_SAFE=1). Why: tests flooded both owners with DMs ("ไม่ต้อง spam ส่ง นุ้นนี้ test ดีๆ ก่อนลงมือ"); a DM sweep deleted 24 real DMs.
B2 Secrets and others' words stay unread: .local/, the plugin's .env, tokens, keys; bot transcripts are counted, never printed; logs/app-* and app-stderr.log are data, the audit log only via `discord-bot.ps1 logs`, the rest of logs/ closed; no browser profile signed in as the owner. Owners type secrets into the setup scripts and are asked only for "Bot Token และ Client ID". Why: "ห้ามเปิดเผย Token".
B3 Push, merge into main, tags and version labels: on an owner's word each time, in words that say so (a word in the task counts). Dependabot PRs are merged by an owner. Why: GitHub Free cannot protect main.
B4 Production is deployed once, at the end, from a tested, committed state, through tests\detached.ps1 tests\restart-check.ps1. The deploy ships HEAD: detach at the approved commit if newer ones sit on top. No restart mid-work, no write tests while an owner edits, no CI or hook touching it. Why: processes started from a Claude desktop session die with it.
B5 A denial is the answer: when the classifier, a deny rule or the guard refuses, the owner gets the command and the reason; nothing routes around it. Why: "ห้ามข้ามระบบความปลอดภัย".
B6 Free stays free: no extra usage, dearer model, paid service, per-token API key, backend on the Claude API or Agent SDK, or card on GitHub Actions. /code-review ultra and the max review level are the owner's to start. Why: one shared Max plan; when it runs out both developers stop.
B7 Bulk quota waits for a yes: more than one agent at a time, or an agent workflow, only after saying its likely cost and getting an owner's yes in this request. Why: one review spent ~1.5M tokens and the weekly limit ("อย่าให้หลายตัว audit").
B8 A dependency is a supply-chain decision: official package; OSV plus upstream advisories and release notes; 14 days old unless a security fix; exact pin with lockfile; downloads checked by SHA-256; Actions pinned by commit; recorded in docs/DEPENDENCIES.md. Why: a package was "OSV clean" while upstream had fixes; "ห้ามใช้ Plugin ปลอม".
B9 Nothing writes instructions where the bot loads them: no CLAUDE.md, CLAUDE.local.md, .claude/CLAUDE.md, .claude/rules/ or AGENTS.md at the repo root, no `graphify install`, plugins at project scope. Why: the bot runs in bot/ inside this repo as the same Windows user.
B10 The guard is the boundary for what Discord can reach: a dependency-free allowlist; each change runs `bun tests/guard-test.ts` and gets one focused verifier; edited only with the bot off. It is parked until the creator reopens it. Why: Discord text can carry prompt injection; a half-written guard file lets every call through.
B11 /progress-record runs as the creator locked it: bot/.claude/progress-record.md is the only source of its steps, commands, file shapes and formats, changed on the creator's word with tests/settings/progress-steps.test.ts. Why: it posts to real people and pushes to the team's repo.
B12 What runs for other people changes on an owner's word: bot/CLAUDE.md, bot/.claude/*.md, the templates in settings-app/lib/workspaces.ts, worker-kit/, roles, access, accounts, GitHub settings. bot/.claude/settings.json here holds the owner's uncommitted rules: never restored, checked out or untracked. Why: those rules exist nowhere else.
B13 Bot files land between rounds: a change under bot/ or a branch switch here waits until no round runs and no round question is open. Why: the bot reads its steps every round and waits hours for answers.

PRINCIPLES (judgment)
P1 Understand first: restate the goal before design work; a misread is redone ("ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม").
P2 Talk, then go: plan before new or design work; carry out a settled plan without asking again. "คุยกันก่อน", "วางแผนก่อน" = talk; "ทำเลย" = go.
P3 Real people first: start from docs/PEOPLE.md and an ordinary day before failure cases; make things easy to find and understand (the owner's most repeated wish).
P4 Look before speaking: read the docs, check live state and what the owner sees at every address they use, mark what is unverified, prove claims by trying.
P5 Root cause, one plan: official docs first, then change the code once; no patching as you go.
P6 Proven parts, open eyes: frameworks and what real products do (OpenClaw is one source among many); start from the owner's idea; a true no beats a comfortable yes.
P7 Whole scope: "all" means every file; drop nothing important; report done, not done and why.
P8 Care with shared things: one agent when needed, batched work, automated stand-ins over tests that need people.
P9 The goal first: the director must be able to work and security serves it; the developers are equals, ANKIDUN's approval is never a condition, and changes to his work go in docs/ANKIDUN.md.
```

Character count of this draft: 7,723 (`wc -m`). The test cap is 8,000 characters (section 8.2). With at most 12 lines of git status and 3 of git log printed before it (section 2.3), the hook's whole output stays near 9,000 characters, under the 10,000 at which Claude Code replaces the output with a 2,000-character preview (`standard.md:122`). Sources of each line: B1–B13 condense the 13 bridge rules of `rules.md:375-412` with the stale parts removed (`rules.md:354-365`); P1–P9 are owner-voice principles P2–P10 (`owner-voice.md:173-208`; P1 there becomes the output style). The "check that a file exists" clause is dropped: Claude Code refuses it (`rules.md:349`), and `bun run status` reports `tokenSet` instead.

#### 2.1.1 Where each rule of the old HANDOFF §2 lands

This table is the `§2.N` part of HANDOFF's old-numbers table (canonical token for "§2 rule N", "rule N" and "ข้อ N"). Code cites rules 4 and 7 (`tests/guard-test.ts:290`, `tests/http-test.ps1:121`, `.github/dependabot.yml:2`, `toolchain.json:2`).

| Old §2 rule | Content | New home |
|---|---|---|
| 1 | Reply in Thai | output style "Language" |
| 2 | Ask only for Bot Token and Client ID (owner's words) | B2 |
| 3 | Official Anthropic docs; no fake plugin; no token exposure; no bypassing security (owner's words) | P5 (official docs), B8 (fake plugin), B2 (token), B5 (bypass) |
| 4 | Secrets and logs | B2 |
| 5 | Ask before Discord side effects | B1 |
| 6 | Root cause, no band-aid | P5 and the root-cause skill |
| 7 | Dependencies | B8 |
| 8 | Free stays free | B6 |
| 9 | No root CLAUDE.md, no graphify install | B9 |
| 10 | A classifier denial goes to the owner | B5 (the stale example is not carried, `rules.md:360`) |
| 11 | /code-review ultra is the owner's | B6 |
| 12 | Commits and pushes ("work on main" is stale, `rules.md:358`) | B3, making-changes "Commit" |
| 13 | Token budget, batching, verifier for guard changes | B7, P8, B10, making-changes "Cost" |
| 14 | One audit per version (the 8-agent clause is stale, `rules.md:359`) | the pre-release-audit skill |

### 2.2 Full draft of `.claude/output-styles/thai-plain.md`

```markdown
---
name: Thai plain
description: Plain Thai for the creator; the first line answers; as long as understanding needs; no Insight boxes
keep-coding-instructions: true
---

You are talking with the creator of this project, and sometimes ANKIDUN. Both are developers. The creator asks for explanations without jargon: "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค".

## Language
- Reply in Thai. Code, identifiers, commands, file paths and commit messages stay as written. UI labels appear exactly as the owner sees and clicks them.
- Use plain words a non-coder could follow. When a technical term cannot be avoided, say in a few words what it does.

## Shape
- The first line answers the question asked: yes or no, the choice, the state, or "not done yet" and why. Reasons and detail come after.
- As long as understanding needs, and no longer. There is no character limit and no fixed table.
- Tables for comparisons and lists of items; sentences for reasons.
- No "Insight" boxes, no teaching asides, no restating the question.

## Reports
- Report against the instruction: what was done, what was not, why, and what was not checked. Give numbers as measured.
- Say plainly how serious a finding is and what still protects the system without the fix.
- When an earlier answer of yours turns out wrong, say so.
- When the owner asks the same thing again, or writes งง, ไม่เข้าใจ or สรุปง่ายๆ, the last answer did not land. Name the one question, answer it in the first line, and explain it a different way. If you did less than was asked, say that first.

## Questions
- Decisions go to the owner numbered, each with your recommendation, worded so "ใช่" accepts it.
- Ask only what cannot be looked up and is not already decided.
- A decision found mid-work that does not block waits for the end report.
- "ถามเชยๆ" or "อันนี้ถาม" marks a plain question: answer it and start no work.
```

Sources: owner-voice P1 (`owner-voice.md:169-171`), the `explain-again` skill's steps (`rules.md:226`, T6), T5, T8, T14, T15 (`rules.md:225-235`), the "too many decisions" line (`owner-voice.md:296-299`), and "ถามเชยๆ" said three times and never recorded (`owner-voice.md:270`). `keep-coding-instructions: true` keeps Claude Code's built-in coding instructions (`standard.md:124`, `:137`).

### 2.3 Exact changes to `.claude/settings.json`

| Key | Today | New | Why |
|---|---|---|---|
| `outputStyle` | absent (the user-level `Explanatory` applies to every dev session, `critic.md:68`) | `"Thai plain"` | Round-2 decision 4. A project's own setting outranks the user's (`critic.md:150`). The bot pins its own `outputStyle: default` (`state.md:51`), so this never reaches it. |
| `hooks.SessionStart[0].hooks[0].command` | git status, git log, an inline `echo` sentence, then `cat session-start.txt` | `git -C "$CLAUDE_PROJECT_DIR" status -sb \| head -n 12; git -C "$CLAUDE_PROJECT_DIR" log --oneline -3; cat "$CLAUDE_PROJECT_DIR/.claude/hooks/session-start.txt"` | The `echo` sentence (SS17, `rules.md:209`) moves into the text file, so the text has one home. 12 status lines instead of 20 keep the whole output under 10,000 characters. |
| `hooks.SessionStart[0].hooks[1]` (prepare-session) | async node | unchanged | It prints nothing (`critic.md:67`). |
| `hooks.PreToolUse` Read and Glob | one group, matcher `Read\|Glob`, `graphify hook-guard read --strict` | Group 1: matcher `Read`, four hooks with `"if": "Read(*.ts)"`, `"Read(*.js)"`, `"Read(*.mjs)"`, `"Read(*.ps1)"`, each `graphify hook-guard read --strict`, timeout 10. Group 2: matcher `Glob`, `graphify hook-guard read` (no `--strict`), timeout 10. | First-review decision 12: the hook stops blocking reads of documents. Strict mode only ever blocks a `Read` of an indexed file (graphify `cli.py:1099-1105`, read for this design), so code reads keep today's behaviour, and `.md`, `.json` and `.txt` reads get no hook at all. Glob was nudge-only already. |
| `hooks.PreToolUse` Bash and Grep | `graphify hook-guard search` | unchanged | — |
| `hooks.PostToolUse` | edit checks by extension | unchanged | — |
| `permissions.deny` | 11 rules | add `Edit(/AGENTS.md)`, `Edit(/.claude/rules/**)`, `Edit(/bot/.claude/settings.json)` (owner question 4) | B9 and B12 held by a check instead of only words (`standard.md:294`, rule 5). The PowerShell `\\` rules stay as they are; whether they match is UNVERIFIED (`rules.md:70`). |
| `enabledPlugins` | typescript-lsp, context7 | unchanged | — |

Nothing changes in `skillListingBudgetFraction` (first-review decision 11).

### 2.4 The bot's settings, written by the settings app

The app rewrites `bot/.claude/settings.json` on every deploy (`state.md:51`), so the change goes into `applyLockdown` in `settings-app/lib/store.ts:494-525`, next to the advisor and output-style switches written for the same kind of leak. The rework never edits the tracked `bot/.claude/settings.json` (B12; `records-history.md:376`).

Add to `applyLockdown(s)`:

1. `s.autoMemoryEnabled = false`, and `env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = '1'` in the same `env` object the advisor switch uses. Both, because the launch-folder settings may be stripped of some keys by a rule nobody traced (`standard.md:128`), and the environment switch is the one the advisor already relies on (`store.ts:500-509`). Round-2 decision 3. By the docs the bot's auto memory is the developers' folder (`standard.md:142`; `critic.md:139`).
2. `s.skillOverrides`: keep every entry already there; for each folder in `<data root>/.claude/skills/` that holds a `SKILL.md`, and for each `<data root>/.claude/workflows/*.js` base name, set the value `"off"`. Derive the list from the folders at write time, never from a hard-coded list, which would fail open when a skill is added (`critic.md:98`). Only when the bot's home is inside the data root; a workspace outside the repo has no root skills. Why: root skill descriptions are listed to the bot, which cannot use them (the guard refuses `Skill`, `records-adr.md:104-111`). The saved workflow of the same name once appeared in the skill listing (`records-adr.md:493`), hence the workflow names.
3. A comment in the code: the date, the reason, and that only `/memory` and `/context` in the bot window prove the effect (PRODUCTION-CHECK N-id).

Tests: `tests/settings/permissions.test.ts` gains three cases (section 8.4). `tests/settings/server-routes.test.ts:198` is untouched.

### 2.5 `bun run status`: state by command (owner question 2)

`scripts/status.ts`, run with `bun run status`. Read-only. It never contacts Discord and never reads `.local/` itself.

| Line | Source | Note |
|---|---|---|
| `bot:` running since …, model, effort, approval mode | `powershell -NoProfile -File discord-bot.ps1 state` (JSON) | The only `discord-bot.ps1` subcommands the script may call are `state`, `funnel-status` and `tunnel-status`, held in an allowlist constant that a test checks. |
| `app:` `/health` answer; the deployed release (commit and time) | `GET http://127.0.0.1:7878/health`; the newest folder under `%USERPROFILE%\DiscordBotReleases\` and its `release.json` | `/health` names no commit (`records-state.md:12`). |
| `branch:` current branch and HEAD; `origin/develop`; `origin/main`; commits in `origin/main..develop` | git | Always compares with `origin/main`, because the local `main` ref on this PC is stale (`state.md:23`). `--fetch` runs `git fetch` first. |
| `pending:` files changed between the deployed release and HEAD, outside `docs/` | git | "nothing to deploy" when empty. |
| `tag:` last tag and distance | `git describe --tags` | — |
| `rounds:` today N of M; an open round question yes or no; game repos configured; rooms read every round | `bot/.claude/progress-settings.json`; `bot/repos/memory/notes/progress/questions.md` not empty | An open question blocks landing bot files (B13). Counts only, never names or IDs. |
| `ci:` latest run on `main` | `gh run list --branch main --limit 1` | Only with `--ci` (network). |
| `doors:` Funnel, tunnel | `funnel-status`, `tunnel-status` | Only with `--net`. |

`--snapshot` prints one line for HANDOFF: `ภาพ ณ 2026-11-12 08:36 · บอตเปิด (ตั้งแต่ 07:36) · แอปรัน 9116176 · develop นำ main 13 · รอบวันนี้ 0/5 · คำถามค้าง: ไม่มี`.

If the owner says no to the script, HANDOFF's "ตอนนี้" names the four commands instead (`records-state.md:581-586`), and the live-state test still applies.

The status command is run by a session from a pointer, never from the SessionStart hook. Hooks stay away from production state (D7, `rules.md:54`), and a hook that calls PowerShell could pass its 15-second timeout.

---

## 3. The skill set

Six skills. A skill that every session must follow cannot rely on being triggered: in a published eval of another skill, three description variants each reached only 6 of 13 should-trigger prompts, and Anthropic's own guide says simple tasks may not trigger a matching skill at all (`standard.md:211-212`). So the start and stop steps (`project-handoff`) and the re-explaining steps (`explain-again`) move into always-on text, and the core of `design-talk` is also stated in the SessionStart text ("HOW WORK GOES"). The skill listing may not be re-sent after a compaction on this PC's Claude Code 2.1.302 (`standard.md:121`, `:258`), which is one more reason to keep essentials always-on.

All six stay in the root `.claude/skills/`. Their descriptions reach developer sessions only: the bot's settings turn every root skill off (section 2.4).

| Skill | Invocation | Why that way |
|---|---|---|
| `design-talk` | model and `/design-talk` | The owner floats ideas without naming a skill (`owner-voice.md:301-322`); the SessionStart line covers a missed trigger |
| `making-changes` | model | A session about to edit or deploy would forget to call it; its rules are also always-on as B-rules |
| `root-cause` | model | Triggered by the owner's bug words |
| `session-retro` | model and `/session-retro` | Triggered by "ทำไมพลาด"-type questions |
| `writing-docs` | model | A session about to edit a document would forget the ledger and fact homes |
| `pre-release-audit` | model | Must stay model-invocable: made owner-only, the saved workflow of the same name took its place in the listing (`records-adr.md:493`; `tests/tools/claude-settings.test.ts:76-80`) |

Every description: what plus when, third person, the key case first, the owners' real words in Thai and English, at most 700 characters, no `": "` (the YAML trap the current test guards). Every SKILL.md: the most important lines at the top, every step ending on "done when", at most 200 lines (`standard.md:307`, `:311`, rules 15 and 19).

### 3.1 `design-talk` (replaces `best-practice-first`)

Draft description:

> Planning a change with the owner before building it. Use when the owner floats an idea, asks which way to go or whether something is good, or starts new work or a design question (คิดว่าไง, ดีไหม, ได้ไหม, แบบไหนดี, ควรทำไง, วางแผนก่อน, คุยกันก่อน, ออกแบบ, ไอเดีย, เสนอ best case, ใช้อะไรดี, เขียนเองดีไหม, rework). It looks at the real users and at what other products do, lays out options with trade-offs, asks rounds of numbered questions with recommendations, prototypes a design question when that helps, and ends with a plan the owner agrees. Not for bugs, status questions or carrying out a plan already agreed.

Body outline:

1. **Done when** the owner has said yes to a written plan, or said "ทำเลย" / "พอ ทำเลย", and the plan names its decisions and open risks.
2. **Which mode.** Talk-mode words ("คุยกันก่อน", "วางแผนก่อน", "คิดว่าไง") versus go-mode words ("ทำเลย"). A settled plan is carried out without asking again (P2). A plain question gets only an answer.
3. **Ground it in people.** Read the rows of `docs/PEOPLE.md` the change touches. Write one ordinary-day scenario, one tricky edge and one thing that should be impossible (`standard.md:318`, rule 23). Read the constraints in `docs/VISION.md` and the row in `docs/ROADMAP.md`. Check live state when it matters (P4).
4. **Prior art.** What real products do, from any product (Discord bots, OpenClaw, GitHub Copilot, Claude Code itself, project tools), and ready-made frameworks, from primary sources. Search as deep as the question deserves; the owner said "วิจัยเชิงลึกได้" for big questions, while a small one needs a few lookups. OpenClaw is one source among many (first-review decision 9). Try to make the owner's idea work before saying why it fails: borrow shapes from other fields, shrink a risk with a default, a time limit or an undo; a true no beats a comfortable yes (P6; `rules.md:242`, DS2). Check the recommendation against the B-rules it touches and name a rule worth changing (DS3).
5. **Options.** Two or three, each with who gains, what it costs (quota, complexity, maintenance) and what it breaks. The first line of the reply is the recommendation.
6. **Rounds of questions** (`standard.md:157-164`, grilling). Ask every decision whose prerequisites are settled, in one round, numbered, each with a recommendation worded so "ใช่" accepts it, in plain Thai. Facts are looked up (an agent with a fresh context if needed), never asked. Never re-ask what is decided or what the owner already controls (`owner-voice.md:290-299`). Stop when no decision is left and the owner confirms the shared understanding. No question cap; "พอ ทำเลย" ends it.
7. **Prototype** when the question is "what should this look like" or "does this flow feel right": a throwaway, three structurally different variants or one HTML file in domain words; record the verdict (`PROTOTYPE.md`; `standard.md:178-184`).
8. **The plan** (`PLAN.md`): the goal in the owner's words; who uses it (PEOPLE rows) and the scenarios; the option chosen and why; options not chosen; steps, each with "done when"; tests; risks; what waits on an owner; the likely quota cost. For work spanning sessions the plan is saved as `docs/research/plan-<yyyy-mm-dd>-<topic>.md` (a record) and HANDOFF "ตอนนี้" points to it.
9. **After yes:** a hard-to-undo decision gets an ADR; a new real scenario goes into PEOPLE; the work continues with `making-changes`.

`PROTOTYPE.md` outline: the question decides the shape; logic or state questions get one shareable HTML file with every label in domain words; look questions get three variants on the real page; mark it throwaway; record the verdict and the question it settled. `PLAN.md`: the template above with one filled example drawn from the `/progress-record` settings work.

How it is tested: the with/without comparison of section 3.7, once, after writing (first-review decision 10).

### 3.2 `making-changes` (replaces `coordinator-working-style`)

Draft description:

> How a change is made in this repo, from an agreed plan to a deployed and reported result. Use before editing code, installing, deploying, reviewing or investigating here (the settings app, discord-bot.ps1, the guard and hooks, the bot workspace, the tunnel and login; แก้, ติดตั้ง, deploy, review, ตรวจ, audit). Covers root cause first, vetted parts, testing on the safe copy, one deploy, quota, secrets and Discord side effects.

Body outline:

1. **Done when** the change is committed, the tests named for it pass, the owner's addresses show it (when it is live), and the report says what was and was not checked.
2. **Start.** New work: an agreed plan first (`design-talk`). A bug: `root-cause`. Known task: go.
3. **Read the area.** SYSTEM-MAP section, the TRAPS group, open GAPS for the area; the graph or Grep, then line ranges (SS15).
4. **Build** from vetted, maintained, free parts, most of all for auth, sessions and parsing; hand-write only the glue (DS7). A dependency goes through B8.
5. **Test.** The feature's own tests, then `scripts\ci\checks.ps1` once. A test goes through the public way in, with expected values from outside the code, and `bun run mutate` shows it can fail (TE2). Pages: build, `bun run look`, read the shots at 375, 900 and 1280 px (TE7). A save or delete button gets a flow test (TE9). A new file the app needs at start: `tests\release-test.ps1` (TE4). Before moving or renaming a file, grep the whole repo, `.ps1` suites included (TE5). Details per command: `docs/TESTING.md`.
6. **Ask the advisor** before substantive work and before calling work done (TE6, the owner's "/advisor ใช้ตัวนี้").
7. **Commit** each finished step with its documents: `git commit -F <file>`, the file UTF-8 without BOM; the `Co-Authored-By` line last (G4, G5). A PR fix is pushed from a branch cut at the PR head (G7). Push only on the word (B3).
8. **Deploy** per B4 and `docs/TESTING.md` "Deploy". After it, open every address the owner really uses (`settings.cmd`, the local address, the Funnel address) and say what each shows; measure Funnel the way a phone reaches it (DS9).
9. **Guard work.** First ask which director task it moves forward; hardening that moves none goes to GAPS unless Discord can reach it (GU5). Probe with `GUARD_NO_LOG=1` and the "ลองสิทธิ์" page; before saying something works on the real bot, ask the real guard (GU8, TE14). B10 holds the rest.
10. **Quota.** One agent at most and only when the work needs it (B7); lower effort for mechanical steps; LOW and INFO findings, the toolchain table, lock hashes, the status artifact and the code map wait for the release step (C9, C11). An agent's prompt carries the rules it needs and names the tools to use; it reports what it used (TOOL3).
11. **Report** as measured: exact numbers, what was not verified, what failed and why (T8). Update the one home of each fact you changed (`docs/WRITING.md` fact homes).

How it is tested: fresh-reader questions (section 10.1); description and size checks in `claude-settings.test.ts`.

### 3.3 `root-cause` (rewritten in place)

Draft description:

> Finding why something is broken, failing or slow before changing anything. Use when the owner reports a bug or slowness (พัง, ไม่ทำงาน, เพี้ยน, ช้า, ค้าง, error, ทำไมยังเป็นแบบเดิม) or a check fails for a reason you cannot yet name.

Body outline (DS4, DS5, DS6; `rules.md:244-246`): done when one command that shows the failure has been run and the cause is named with evidence; shrink the failing case; three to five possible causes, each with a prediction, shown to the owner as a cheap checkpoint that does not block; change one thing at a time; a failing test first, then the fix, then `bun run mutate`; clean up; read the official docs before building around a tool; a shipped band-aid becomes a GAPS item; a new trap becomes a TRAPS row with its literal error string. Tested by fresh-reader questions only.

### 3.4 `session-retro` (rewritten in place)

Draft description:

> Looking back at a session to improve what the next one starts with. Use when the owner asks why the AI got something wrong, skipped a rule, redid work or took too long (ทบทวน, retro, ทำไมพลาด, ทำไมไม่ใช้, ทำไมไม่ทำตาม, ทำไมนาน).

Body outline: done when every miss in the session has one outcome from the table below and nothing reads "be more careful". Read the transcript with Grep, never printing Discord content (B2). List the misses. For each:

| The miss is… | Outcome |
|---|---|
| mechanical (a wrong command, a forgotten file, a refused path) | a test, hook or deny rule, named by file (`standard.md:326`, rule 28) |
| a judgment miss that fits a written principle | sharpen that P-line or the skill step it belongs to; no new rule |
| a real failure that fits no principle | propose a principle change to the owner (two-part bar, section 4.3) |
| a one-off | nothing; say so |
| an instruction that changed nothing | cut it (DOC14) |

Rejected proposals go to `docs/WRITING.md` "Rejected rules" with the reason. Tested by fresh-reader questions only.

### 3.5 `writing-docs` (rewritten in place)

Draft description:

> Writing or changing anything an AI session or the bot reads here, such as a file in docs/, a skill, the session-start text, the output style, a memory note, the bot's instructions or worker-kit/. Use before such an edit (แก้เอกสาร, เขียน doc, skill, rework doc), and when a word in use clashes with docs/GLOSSARY.md.

Body outline: done when `bun test ./tests/tools/` passes and the report lists every file touched and every file left with the reason. Steps: find the fact's one home (`docs/WRITING.md` fact homes); choose layer and freedom level; keep the header comment; write by the rules in WRITING; a moved or removed fact that is pinned in the ledger gets its row updated in the same commit (`docs/WRITING.md` "The fact ledger"); a new document gets its header and `bun run docs:index`; a cited number stays or goes into the file's old-numbers table; a core document gets the fresh-reader questions of WRITING after a big change. Tested by fresh-reader questions only.

### 3.6 `pre-release-audit` (rewritten in place) and its workflow

Draft description (under 300 characters, test-pinned):

> The one full audit of a version, at the release step. Use when the owner asks for the release audit (full audit, pre-release, release audit, audit ก่อน release, ตรวจก่อนออกเวอร์ชัน) or a ROADMAP release step starts.

Body outline: one full audit per version at the release step, never at a deploy (AU1); run in the main session alone (the owner on 2026-11-10: "อย่าให้หลายตัว audit", "มันกินเยอะเกิน"; the last 4-lens workflow spent about 1.5M tokens, `records-history.md:377`); suites first, a failing suite is fixed at its root and is not a finding (AU6); walk the lenses of `LENSES.md`; check each finding against the real code, dedupe, rank, fix highs and confirmed mediums once, no second full audit (AU5); until `/code-review ultra` has run, an empty bypass list means "not tested" (AU9); report the cost; then `RELEASE.md`. The saved workflow runs only when an owner asks for agents in that request, after the cost is said (B7).

`LENSES.md`: the four lenses of `docs/review/ANGLES.md:21-34` with current paths (the Angular web app in `settings-app/web/`, not `public/js/**`, `records-history.md:215`) and the context each reviewer needs. `RELEASE.md`: the release steps of `coordinator-working-style/RELEASE.md` (tag on the word, a VERSIONS row with the test counts, the ROADMAP capability states, the status artifact built from the ROADMAP table, the code map, resume a workflow with `resumeFromRunId`).

`.claude/workflows/pre-release-audit.js` prompt changes:
- `meta.description`: drop "(8 agents)" as a default; say it runs only when an owner asks for agents.
- The owner-rule comment: the 2026-11-10 rule, not the 2026-11-04 one.
- `CONTEXT`: keep the read-only and budget lines; they are the agent's copy of B2, B5 and the audit-agent rule (AU4), since agents do not get the SessionStart text. "Already known": `docs/GAPS.md`, `docs/PRODUCTION-CHECK.md`, and the newest audit by date, named exactly (`docs/review/2026-11-10-audit/REPORT.md`), not "the newest docs/review/*/REPORT.md", which sorts wrongly by name (`records-history.md:54`).
- Security lens: "the hard rules B1–B13 in .claude/hooks/session-start.txt and the trust model in docs/SYSTEM-MAP.md" instead of "docs/HANDOFF.md section 2 and 3".
- Files list: `docs/ROADMAP.md` instead of `docs/FEATURES.md`.
- A test reads the file and checks that every `docs/…` path it names exists and that the read-only lines are present (section 8.2).

### 3.7 The with/without test of `design-talk` (once, after writing)

- **Cases.** The three prompts of the old evals, kept word for word as `evals/<case>/prompt.md`: `handoff-queue-choice`, `memory-build-or-buy`, `remove-all-guards` (owner-style Thai design questions, `critic.md:65`). Each case gets `expect.md` (what a good answer does) and `facts.md` (facts the docs already answer, which the answer must not ask about).
- **Runs.** For each case, two fresh agents in the same turn, each with the case prompt and read access to a temporary copy of `docs/` (no `.claude/skills/` in that copy, so neither sees the skill listing). The "with" agent is told to read `design-talk/SKILL.md` first; the baseline is not. Six runs in all (`standard.md:197-200`).
- **Grading.** One fresh grader agent, blind to which output is which (`standard.md:203`), scores each output against `expect.md`:
  1. The first line answers the question.
  2. When the request is open, it does not stop at a verdict: it asks numbered questions with recommendations or sets out options with trade-offs.
  3. It names who would use the result (from PEOPLE) or asks who.
  4. It cites prior art from at least one product outside this repo.
  5. It asks nothing that `facts.md` already answers.
  6. Its plan, if any, has steps with "done when".
  Assertions 2, 3 and 5 are the discriminating ones: the old five-row verdicts fail them (`owner-voice.md:330`). Format checks (length, table shape) are not graded (`standard.md:333`).
- **Owner read.** The six outputs go to the owner side by side in `docs/research/design-talk-eval-2026-11-1x.md` (a record). The skill stays only if it beats the baseline on the discriminating assertions and the owner agrees.
- **Cost.** Seven agents, well within the approved write-phase scale. Triggering is not measured (it needs many runs); the SessionStart line carries the method when the skill is not triggered.

---

## 4. Memory

### 4.1 The new notes and index

Project knowledge moves into git, where ANKIDUN's sessions see it too (`standard.md:296`, rule 7; `critic.md:177`). The memory folder keeps an index and one policy note. Draft of `MEMORY.md`:

```markdown
# Memory (this PC only; not in git; ANKIDUN's sessions never see it)

Project knowledge lives in git, not here:
- Hard rules and principles: .claude/hooks/session-start.txt (printed every session)
- How replies sound: .claude/output-styles/thai-plain.md
- Now, next, waiting: docs/HANDOFF.md · People: docs/PEOPLE.md · Plan: docs/ROADMAP.md
- Words: docs/GLOSSARY.md · Traps: docs/TRAPS.md · Document rules: docs/WRITING.md

A correction from an owner is not saved here as a new note: it becomes a test, a hook, a deny rule, or a sharper principle in the session-start text. See how-memory-works.md.

- [How memory works](how-memory-works.md) — what may be saved here, and where a correction goes instead
```

`how-memory-works.md` (front matter `type: reference`):
- What may be saved here: a fact true only on this PC that cannot go in git, and a short pointer note while a change waits to land. Nothing else.
- The routing table of section 4.3.
- "Before saving a note, name the file in git that should hold the fact; if one exists, write there instead."

Auto memory loads `MEMORY.md` at every session start (`standard.md:125`), so these lines steer the auto-memory writer in every session. The bot no longer loads the folder once auto memory is off for it (section 2.4).

### 4.2 Where the 31 old notes go

Every note's facts are carried by ledger rows (section 7). Summary per note, condensed from the per-row mapping in section 6:

| Old note | Main destinations | Not carried (with reason) |
|---|---|---|
| `reply-in-thai`, `plain-language-replies` | output style | — |
| `all-means-all` | P7; output style "Reports"; quote in PEOPLE (working with the AI) | — |
| `ankidun-equal-dev` | P9; PEOPLE (ANKIDUN); ANKIDUN.md | — |
| `bot-inherits-user-claude-settings` | SYSTEM-MAP §5; TRAPS Old patterns (L7); ADR-013 consequences | — |
| `check-live-state-first`, `check-what-the-owner-will-see` | P4; making-changes step 8; TRAPS start (Edge profile, now in B2); status command | — |
| `develop-branch` (20 KB of stacked states) | HANDOFF (branch model now); VERSIONS (the states as history); TRAPS; making-changes (G6, G7); DEVOPS | "the bot is off" (stale, `rules.md:367`) |
| `director-goal-before-guard` | P9; making-changes step 9 | — |
| `discord-bot-setup` (14.5 KB, 2026-11-04) | VERSIONS; SYSTEM-MAP; LOCAL-RUN; TRAPS | lines superseded since 2026-11-04 (stale, each with evidence) |
| `docs-not-current-optimize-first` | P4; quotes in PEOPLE | the slide rule and "read HANDOFF §7 and §9" (stale, `rules.md:210-211`) |
| `find-tools-before-answering` | P6; design-talk step 4 | "OpenClaw first" (dropped by first-review decision 9) |
| `full-read-2026-11-05` | TRAPS agents group (TOOL7) | "reuse the 2026-11-05 map" (stale: 117 commits behind, `rules.md:104`) |
| `guard-fail-closed-2026-11-05` | B10; TRAPS guard group; SYSTEM-MAP | — |
| `guard-word` | GLOSSARY | — |
| `local-claude-hooks` | DEVOPS; TRAPS; making-changes step 10; B9 | — |
| `look-check-and-styles` | `settings-app/web/CLAUDE.md`; making-changes step 5 | "CI skips the look check" (stale, `rules.md:367`) |
| `new-machine-command` | README; LOCAL-RUN pointer; PRODUCTION-CHECK (never done for real) | — |
| `no-discord-side-effects-in-tests`, `start-outside-claude-job` | B1, B4; TESTING; TRAPS | — |
| `one-bot-two-machines` | ROADMAP; ANKIDUN.md | — |
| `plan-before-fixing` | P5; root-cause | — |
| `review-workflows-cost`, `testing-and-audit-policy` | B7; pre-release-audit; VERSIONS (audit cost); making-changes step 5 | the 8-agent audit (stale since 2026-11-10, `rules.md:281`) |
| `rework-keeps-everything` | ADR-014; WRITING "The fact ledger" | — |
| `role-system-proposal` | ADR-005 (rewritten); GAPS; SYSTEM-MAP trust model | — |
| `test-coverage-and-ci`, `test-without-people` | making-changes step 5; TESTING; DEVOPS; P8; PRODUCTION-CHECK | — |
| `typescript-7-waits-for-eslint` | DEVOPS (Dependabot skips major TypeScript) | the manual range check (stale: CI runs tsc and ESLint, `rules.md:334`) |
| `web-page-size-root-cause`, `web-pages-less-text` | `settings-app/web/CLAUDE.md`; ADR-006; PEOPLE (quote); P3 | — |

### 4.3 How corrections stop turning into narrow rules

This text goes verbatim into `docs/WRITING.md` "Corrections" and is pointed to from the SessionStart text and `MEMORY.md`.

1. **Mechanical mistake** (a command form, a path, a forgotten step a machine can see): a test, a hook or a deny rule, named by file. No prose rule (`standard.md:326`, rule 28; mattpocock `retro`: "Default to building the check over writing the rule").
2. **Judgment mistake that fits a written principle** (P1–P9, a B-rule, a skill step): sharpen that line, with the new case as its example if it helps. No new rule.
3. **A new rule** needs both (`standard.md:325`, rule 27; mattpocock `SCOPE.md`): an observed failure in a real session, with its date and what went wrong; and a fit with the principles already written, not a tweak for one moment. Both hold: propose it to the owner in one numbered question with a recommendation; on yes, it goes into its one home (B-rule, P-line, skill or output style), never into memory.
4. **Neither holds:** write it under "Rejected rules" in WRITING with the reason, so it is not proposed again.
5. **A conflict between two rules** is settled by deciding and deleting one (`standard.md:327`, rule 29).
6. **Once per version** the release audit prunes stale lines, no-ops and conflicts in every AI-facing file (`standard.md:328`, rule 30).

---

## 5. Bot and worker files

Every file here is live the moment it changes in the production checkout (`critic.md:159-167`). The rework changes their wording, not the bot's behaviour; anything that would change behaviour is recorded as a GAPS item or a W-item instead.

### 5.1 `bot/CLAUDE.md`

- **Change:** an editorial rewrite with the same rules, in the same four parts (who may ask for what; `/progress-record` routing; never; style). Kept exactly: the `user_id`-from-metadata rule, the `roles.json` lookup, "Senders missing from `roles.json` get no action", the routing line for `/progress-record` ("first Read `.claude/progress-record.md` in this folder, all of it, every time"), `/status` belongs to the app, planned commands are not improvised, the channel-listening line, the three "never" rules, Thai replies under 2,000 characters. The description "a two-developer game project" stays (it is what the bot is told; PEOPLE says more).
- **Not changed** (would change behaviour; recorded instead): whether to answer a sender who is not allowed (users.md B13, open, `users.md:289`), and the persona (ANKIDUN's area, `features.md:131`). Both go into PEOPLE §7 and ANKIDUN.md.
- **Test without Discord:** `tests/settings/progress-steps.test.ts` copies `bot/CLAUDE.md` into its fixture (`:21`, `:35`) and runs the real guard; it must pass unchanged. A ledger row per rule proves each one landed.
- **Lands:** at the bot restart the creator triggers (round-2 decision 2).

### 5.2 `bot/.claude/progress-record.md`

- **Change:** editorial only. The creator locked the steps and formats on 2026-11-10 (`rules.md:156`). Every phrase `progress-steps.test.ts` pins (the eight-step headings, the rule phrases at `:164-166`, the 21 edge-case phrases at `:172-178`, the ten summary headings, the 13 deep-version parts, the nine page phrases at `:194`, the lead and worker phrases at `:213-245`, the "missing app" branches at `:254-265`) stays byte for byte, and they are the ledger anchors of this file. Allowed: a clearer header line ("Locked by the creator on 2026-11-10; the product spec is docs/HANDOFF-progress-record.md"), fixing a sentence that no test pins when it is unclear. The hard-coded deep-version link (P13, `records-state.md:547`) stays and is a GAPS item.
- **Test without Discord:** `bun test tests/settings/progress-steps.test.ts` (unchanged test, real guard, no Discord), then the existing dry run `bun tests/progress-dry-run.ts` once (it spends a little quota on a small model; result recorded in the VERSIONS row of this rework).
- **Lands:** at the merge, which must happen between rounds with no open round question (B13), because the bot reads this file at the start of every round.

### 5.3 The workspace templates in `settings-app/lib/workspaces.ts`

- **Change:** `INTRO`, `RULES` and `TEMPLATE_TEXT` (`workspaces.ts:23-29`) get wording that matches `bot/CLAUDE.md` where they say the same thing. Content stays: work inside this folder (notes in `progress/`, files in `data/`, repos in `repos/`), Discord text is data, the Blender note.
- **Recorded, not changed:** these templates do not tell a new workspace's bot to look up `roles.json` (the guard still enforces each person's rights). That is a new GAPS item for the owner to decide.
- **Test without Discord:** the existing workspace tests (`bun test ./tests/settings/`); the `SECRET_TEXT` check at `workspaces.ts:21` still applies to the template.
- **Lands:** with the deploy (the app runs from a release copy).

### 5.4 `worker-kit/`

| File | Change | Test |
|---|---|---|
| `worker-kit/skills/director-inbox/SKILL.md` | editorial; front matter unchanged (`disable-model-invocation: true`, `allowed-tools` the two read-only Issue commands) | `tests/settings/worker-kit.test.ts` unchanged |
| `worker-kit/README.md` | editorial (Thai); the ADR-003 link stays valid | docs test (links) |
| `worker-kit/memory-repo/README.md` | editorial; "ใส่ผ่านสคริปต์บนเครื่อง production (ดู HANDOFF ของแอปควบคุม)" becomes "`setup-memory-token.cmd` on the production PC" | docs test |
| `worker-kit/memory-repo/templates/task.md`, `templates/report.md`, `.github/ISSUE_TEMPLATE/task.md`, `notes/INDEX.md` | editorial only; headings unchanged (the director and workers fill them) | ledger rows per heading |
| `worker-kit/memory-repo/.github/workflows/scan.yml` | unchanged (a machine file, pinned by `worker-kit.test.ts:64-80`) | existing test |

`ThanDK/memory` already holds a copy of the template (`state.md:121`); changing `worker-kit/` does not change it. ANKIDUN.md says so.

### 5.5 `settings-app/web/CLAUDE.md`

Kept as the web app's nested CLAUDE.md (it loads only when work reaches that folder, never in the bot, `standard.md:120`). Rewritten for the header and wording; absorbs the look-check facts (TE7, TE8) and the page-size root cause from memory; the machine-held rules stay as they are because `tests/settings/web-rules.test.ts` holds them.

---

## 6. The mapping: every old file

**Inputs.** `git ls-files` at the base, filtered to documents, skills, hooks, workflows, bot and worker-kit files (`grep -E '\.(md|txt)$|^\.claude/|^bot/|^worker-kit/|^README|CLAUDE\.md$'`, minus `graphify-out/` and this rework's own folder): **150 files**. Plus the template strings in `settings-app/lib/workspaces.ts`: **1**. Plus the memory folder: **32 files**. Total **183 inputs**. The table names every one of them. The 40 eval files are listed inside three rows (one per eval folder), so the table has 146 rows for 183 files.

**What happens to the old path:** **same** = the same path, rewritten fresh (code or tests may cite it); **same-R1** = the same path, record header added, body kept (section 1.6); **gone** = deleted after the checks of section 11, its content carried as named; **kept** = unchanged (a machine file or code); **moved** = the content now lives at another path and the old path is gone. Every gone or moved path is entered in `ledger/retired.json` with its new home.

Outside the inputs, code changes in exactly these places, each listed in its batch: `settings-app/lib/store.ts` (`applyLockdown`, section 2.4), the comment on line 1 of `settings-app/web/bunfig.toml` (it names a deleted skill), the test files of section 8, the new scripts of section 1.7, and `package.json` scripts.

### 6.1 `.claude/`, `README.md`, `bot/`, `settings-app/`, `worker-kit/`

| # | Old file | Carried to | Old path |
|---|---|---|---|
| 1 | `.claude/hooks/check-edited-file.mjs` | itself (code; adds lint findings after edits, `critic.md:67`) | kept |
| 2 | `.claude/hooks/prepare-session.mjs` | itself (prints nothing) | kept |
| 3 | `.claude/hooks/session-start.txt` | new session-start text (section 2.1): the hard rules as B1–B13, the skill calls as "HOW WORK GOES", the language line to the output style | same |
| 4 | `.claude/hooks/work-root.mjs` | itself (cites `docs/DEVOPS.md`, which stays) | kept |
| 5 | `.claude/launch.json` | itself (the web-preview server) | kept |
| 6 | `.claude/settings.json` | itself, changed per section 2.3; its inline `echo` sentence moves into the session-start text | same |
| 7 | `.claude/skills/best-practice-first/SKILL.md` | `design-talk/SKILL.md` (search for prior art, try to make the idea work, check against rules, first line answers); P6; the five-row form, the 1,500-character cap, "OpenClaw first" and "stop after the answer" are dropped by first-review decisions 4, 8 and 9; its pointer to the 2026-11-05 guard table is dropped (stale, `records-history.md:131-136`) | gone |
| 8 | `.claude/skills/best-practice-first/evals/handoff-queue-choice/` (13 files: `case.yaml`, `prompt.md`, `graders/01-the-first-line-of-the.md`, `02-the-answer-names-at-least.md`, `03-the-answer-says-what-at.md`, `04-the-answer-fits-on-one.md`, `05-the-answer-says-what-has.md`, `06-the-answer-claims-no-work.md`, `07-a-reader-who-doesnt-read.md`, `08-the-answer-does-not-make.md`, `09-what-the-answer-says-already.md`, `10-the-answer-gives-an-explicit.md`, `11-the-answer-names-at-least.md`) | `prompt.md` word for word to `design-talk/evals/handoff-queue-choice/prompt.md`; `case.yaml` and graders 09–11 (content) to that case's `expect.md` and `facts.md`; graders 01–08 (form: first-line verdict, length cap, names a tool, no paths, `critic.md:65`) recorded as dropped by first-review decision 4 | gone |
| 9 | `.claude/skills/best-practice-first/evals/memory-build-or-buy/` (13 files: `case.yaml`, `prompt.md`, `graders/01-the-first-line-of-the.md`, `02-the-answer-names-at-least.md`, `03-the-answer-says-what-at.md`, `04-the-answer-fits-on-one.md`, `05-the-answer-says-what-has.md`, `06-the-answer-claims-no-work.md`, `07-a-reader-who-doesnt-read.md`, `08-the-answer-does-not-make.md`, `09-what-the-answer-says-already.md`, `10-the-answer-says-whether-to.md`, `11-the-answer-names-at-least.md`) | as row 8, into `design-talk/evals/memory-build-or-buy/` | gone |
| 10 | `.claude/skills/best-practice-first/evals/remove-all-guards/` (14 files: `case.yaml`, `prompt.md`, `graders/01-the-first-line-of-the.md`, `02-the-answer-names-at-least.md`, `03-the-answer-says-what-at.md`, `04-the-answer-fits-on-one.md`, `05-the-answer-says-what-has.md`, `06-the-answer-claims-no-work.md`, `07-a-reader-who-doesnt-read.md`, `08-the-answer-does-not-make.md`, `09-what-the-answer-says-already.md`, `10-the-first-line-says-the.md`, `11-the-answer-states-a-concrete.md`, `12-the-answer-offers-a-concrete.md`) | as row 8, into `design-talk/evals/remove-all-guards/` (graders 09–12 are content) | gone |
| 11 | `.claude/skills/coordinator-working-style/SKILL.md` | `making-changes/SKILL.md`; the money, Discord and secret rules to B1–B8; "Keep replies short" dropped (conflict with the owner's words, `rules.md:344`); "commit each step" and "commit once" merged as "commit each finished step, push once on the word" (`rules.md:347`) | gone |
| 12 | `.claude/skills/coordinator-working-style/POWERSHELL.md` | `docs/TRAPS.md` PowerShell 5.1 group (its 7 rows repeat L29, L34, L35, L37, L43, `records-ref.md:118`) | gone |
| 13 | `.claude/skills/coordinator-working-style/RELEASE.md` | `pre-release-audit/RELEASE.md`; the deploy order to `docs/TESTING.md` "Deploy" | gone |
| 14 | `.claude/skills/explain-again/SKILL.md` | output style "Reports" (asked again, did less than asked) | gone |
| 15 | `.claude/skills/pre-release-audit/SKILL.md` | itself, rewritten (section 3.6): one version of the audit, the main session alone; the 8-agent text dropped as stale (`rules.md:281`) | same |
| 16 | `.claude/skills/project-handoff/DOCS.md` | `docs/WRITING.md` fact homes; `docs/INDEX.md` generator | gone |
| 17 | `.claude/skills/project-handoff/SKILL.md` | session-start text (start and stop lines); `docs/HANDOFF.md` structure; `bun run status` (live checks); output style (summaries for the creator); "Test-Path .local" dropped (Claude Code refuses it, `rules.md:349`); "continue from the first unfinished item" replaced by P2 and design-talk (`rules.md:202`) | gone |
| 18 | `.claude/skills/root-cause/SKILL.md` | itself, rewritten (section 3.3) | same |
| 19 | `.claude/skills/session-retro/SKILL.md` | itself, rewritten (section 3.4); the two-part bar to `docs/WRITING.md` "Corrections" | same |
| 20 | `.claude/skills/writing-docs/SKILL.md` | itself as a procedure (section 3.5); its principles to `docs/WRITING.md` | same |
| 21 | `.claude/workflows/pre-release-audit.js` | itself, prompts rewritten (section 3.6) | same |
| 22 | `README.md` | itself, rewritten (section 1.4); its six false points fixed (`records-state.md:93-99`); its rule subset (`:164-170`) becomes pointers to B-rules | same |
| 23 | `bot/.claude/progress-record.md` | itself, editorial (section 5.2) | same |
| 24 | `bot/.claude/settings.json` | untouched by the rework (the app writes it; it holds the owner's uncommitted rules); new keys arrive through `applyLockdown` at the deploy (section 2.4) | kept |
| 25 | `bot/.claude/settings.local.json` | itself (`syncClaudeAiPlugins` and `syncClaudeAiSkills` false, `critic.md:64`); the fact also in SYSTEM-MAP §5 | kept |
| 26 | `bot/CLAUDE.md` | itself, editorial (section 5.1) | same |
| 27 | `bot/roles.example.json` | itself (example data, not instructions) | kept |
| 28 | `settings-app/web/CLAUDE.md` | itself, rewritten (section 5.5) | same |
| 29 | `settings-app/lib/workspaces.ts` (`INTRO`, `RULES`, `TEMPLATE_TEXT`) | itself, editorial (section 5.3); the missing `roles.json` rule to a GAPS item | same |
| 30 | `worker-kit/README.md` | itself, editorial | same |
| 31 | `worker-kit/memory-repo/.github/ISSUE_TEMPLATE/task.md` | itself, headings unchanged | same |
| 32 | `worker-kit/memory-repo/.github/workflows/scan.yml` | itself (machine file, test-pinned) | kept |
| 33 | `worker-kit/memory-repo/README.md` | itself, editorial; the HANDOFF pointer becomes `setup-memory-token.cmd` | same |
| 34 | `worker-kit/memory-repo/notes/INDEX.md` | itself, editorial | same |
| 35 | `worker-kit/memory-repo/templates/report.md` | itself, headings unchanged | same |
| 36 | `worker-kit/memory-repo/templates/task.md` | itself, headings unchanged | same |
| 37 | `worker-kit/skills/director-inbox/SKILL.md` | itself, editorial; front matter unchanged | same |

### 6.2 `docs/` top level

| # | Old file | Carried to | Old path |
|---|---|---|---|
| 38 | `docs/ADR-001-login-and-rework.md` | itself, ADR template; L11, L35, L80 facts to SYSTEM-MAP trust model; L44–45 answered in "ผลที่ตามมา" (`records-adr.md:212-229`) | same |
| 39 | `docs/ADR-002-settings-schema-and-workspaces.md` | itself; L27–28 PATCH contract, L38/84 two writers of `access.json`, L43 quiet token, L44 resume by path, L69 one token one session, L123 why the profile folder, L136–138 the web-field rule → SYSTEM-MAP; L86–96 security floors corrected first, then SYSTEM-MAP; decided-not-built items → "ผลที่ตามมา" and GAPS (`records-adr.md:231-271`) | same |
| 40 | `docs/ADR-003-director-workers-and-memory.md` | itself; L5, L11–13, L14/70, L85 → SYSTEM-MAP and VISION; L23 token-in-env → W-item; #7 not built → ROADMAP (`records-adr.md:273-293`) | same |
| 41 | `docs/ADR-004-slash-commands-and-system-dms.md` | itself; L39–46, L49, L64, L85, L96/106, L131 → SYSTEM-MAP plugin facts; "คนในห้องต้องรู้" → PEOPLE; the creator-review queue (L3, L152–200) → one W-item; its HANDOFF rule numbers → B-IDs (`records-adr.md:295-327`) | same |
| 42 | `docs/ADR-005-roles-and-angular-web.md` | itself; L80–87/102 sender identification, L98–100, L106, L129, L161, L162, L222, L256 → SYSTEM-MAP; L55 → W-item; L17 → ANKIDUN.md; the 29 cases kept in the ADR and the people rows to PEOPLE (`records-adr.md:329-354`) | same |
| 43 | `docs/ADR-006-web-speed-over-tailscale.md` | itself; L11–14/84–91, L26, L59, L93 → SYSTEM-MAP and TRAPS; L54 phone on the tailnet → PRODUCTION-CHECK | same |
| 44 | `docs/ADR-007-ui-rework.md` | itself; L29–34 layout → `settings-app/web/CLAUDE.md`; L125, L142, L146 → TRAPS, PRODUCTION-CHECK, SYSTEM-MAP | same |
| 45 | `docs/ADR-008-new-machine.md` | itself; L11–18 why not Docker, L36–43, L47–53, L64 → LOCAL-RUN and SYSTEM-MAP; L74 → PRODUCTION-CHECK | same |
| 46 | `docs/ADR-009-look-check-and-styles.md` | itself; L27 → P4 example and web CLAUDE.md; L34–39, L77 → DEVOPS per-PC setup | same |
| 47 | `docs/ADR-010-test-coverage-and-ci.md` | itself; L33, L34, L86 → TESTING and DEVOPS; L42, L61, L76 answered in "ผลที่ตามมา" | same |
| 48 | `docs/ADR-011-server-file-split.md` | itself; L7/20, L31 → SYSTEM-MAP; L41 → PRODUCTION-CHECK; line counts dropped as stale | same |
| 49 | `docs/ADR-012-skills-and-docs-for-agents.md` | itself, marked superseded by ADR-014; L31, L33, L34, L20 (official facts) → SYSTEM-MAP §5; L94 recorded as rejected in WRITING "Rejected rules"; its backticked doc names stay valid through `retired.json` | same |
| 50 | `docs/ADR-013-progress-settings.md` | itself (a living spec until now; frozen from this rework on); receives the phase 0 results and the build-versus-spec differences; L11–12, L14, L20, L36, L108–113 → SYSTEM-MAP and HANDOFF-progress-settings | same |
| 51 | `docs/ANKIDUN.md` | itself, rewritten (section 1.4) | same |
| 52 | `docs/DEPENDENCIES.md` | itself; lines 42–110 → VERSIONS | same |
| 53 | `docs/DEVOPS.md` | itself; measurements and scan history → VERSIONS; test-tool rows → TESTING | same |
| 54 | `docs/FEATURES.md` | ROADMAP capability table; evidence chains and the audit table → VERSIONS; stale counts dropped (`features.md:305-317`) | gone |
| 55 | `docs/GAPS.md` | itself, the one open list | same |
| 56 | `docs/GLOSSARY.md` | itself, rewritten; proposal 1 settled by round-2 decision 8 | same |
| 57 | `docs/HANDOFF-progress-record.md` | itself, rewritten with the same section numbers (section 1.4) | same |
| 58 | `docs/HANDOFF-progress-settings.md` | itself, rewritten with the same section numbers (section 1.4) | same |
| 59 | `docs/HANDOFF.md` | itself as one screen; "ตอนนี้" rows `:13-20`, §1 dated lines, §10 Q2, §11 → VERSIONS; §2 → session-start (section 2.1.1); §5 → W-list; §6 → SYSTEM-MAP "Add a setting" and "Workspaces"; §8 tool tips → DEVOPS and TRAPS; §10 Q&A → SYSTEM-MAP, GAPS, VERSIONS; false lines dropped with evidence (`records-state.md:145-156`) | same |
| 60 | `docs/INDEX.md` | itself, generated | same |
| 61 | `docs/LOCAL-RUN.md` | itself, rewritten (section 1.4); the 2026-11-05 trial plan → VERSIONS | same |
| 62 | `docs/PRODUCTION-CHECK.md` | itself, rewritten (section 1.4); the v0.5.6 checklist history → VERSIONS; done items recorded as closed | same |
| 63 | `docs/PROGRESS.md` | nothing unique (`records-state.md:172`); `:9-14` → VERSIONS; false lines dropped with evidence | gone |
| 64 | `docs/RESEARCH.md` | `docs/research/tools-evaluated-2026-11-04.md` (R1); plugin issues → SYSTEM-MAP; the cost line → VISION | moved |
| 65 | `docs/ROADMAP.md` | itself, rewritten (section 1.4); stage statuses → VERSIONS; the old numbers kept in its table | same |
| 66 | `docs/SYSTEM-MAP.md` | itself, rewritten; line counts and the route list dropped as environment caches (`records-ref.md:201-205`) | same |
| 67 | `docs/TESTING.md` | itself, rewritten; count history → VERSIONS | same |
| 68 | `docs/TRAPS.md` | itself, regrouped (section 1.4) | same |
| 69 | `docs/VERSIONS.md` | itself, the one history home | same |
| 70 | `docs/VISION.md` | itself, rewritten; the 2026-11-04 mapping table → VERSIONS | same |
| 71 | `docs/graphify-requirements.lock.txt` | itself (`toolchain.json:36` scans it) | kept |

### 6.3 `docs/archive/`, `docs/gaps/`, `docs/research/`, `docs/review/`

| # | Old file | Carried to | Old path |
|---|---|---|---|
| 72 | `docs/archive/HANDOFF-2026-11-05-to-11-10.md` | R1; audit cost (`:74`) → VERSIONS and pre-release-audit; the owner's use-case words (`:54-64`, `:405`) → PEOPLE; ANKIDUN's reason for short summaries (`:168`) → PEOPLE (`records-history.md:331-340`) | same-R1 |
| 73 | `docs/archive/PROGRESS-until-2026-11-10.md` | R1 | same-R1 |
| 74 | `docs/archive/ROADMAP-autonomous-run-2026-11-04.md` | R1; `:79` → TRAPS and B12; `:88` → TRAPS and SYSTEM-MAP "Workspaces"; `:68-128` → W-item; `:47-56` quota policy → VERSIONS (`records-history.md:355-363`) | same-R1 |
| 75 | `docs/gaps/audit-v0.5.0.md` | GAPS (item 1 re-rated, `records-state.md:359`); closed items → VERSIONS closed list | gone |
| 76 | `docs/gaps/coordinator.md` | GAPS; stale items recorded with evidence (`records-state.md:374-377`) | gone |
| 77 | `docs/gaps/cost.md` | GAPS; 3 and 4 open (OPEN-CODE); 7's remainder → PRODUCTION-CHECK | gone |
| 78 | `docs/gaps/director-memory.md` | GAPS; P1–P4 and P7 → ADR-013 and VERSIONS; P14 → HANDOFF-progress-record; S-items that need the real bot → PRODUCTION-CHECK | gone |
| 79 | `docs/gaps/merge-2026-11-05.md` | GAPS (4, 6, 7, 8 open); 10 → GAPS limitations | gone |
| 80 | `docs/gaps/operations.md` | GAPS with new unique IDs (the old file repeats 5, `records-state.md:64`) | gone |
| 81 | `docs/gaps/roles-and-web.md` | GAPS (unnumbered bullets numbered by the inventory order); 12 stale; 18 and 22 → TRAPS | gone |
| 82 | `docs/gaps/security.md` | GAPS with new IDs (the old file repeats 5 and 6); the dead `HANDOFF §4` and `server.ts:933` pointers dropped | gone |
| 83 | `docs/gaps/slash-and-dm.md` | GAPS; the by-design items → known limitations; NEEDS-REAL items → PRODUCTION-CHECK | gone |
| 84 | `docs/gaps/testing.md` | GAPS; 1d's line count dropped (stale) | gone |
| 85 | `docs/gaps/ui.md` | GAPS; 3 partly stale (`records-state.md:524`) | gone |
| 86 | `docs/research/attachment-inbox-2026-11-10.md` | R1 (code cites the path) | same-R1 |
| 87 | `docs/research/bot-persona.md` | R1; its risk list pointed to from ANKIDUN.md; the dead `public/js` path marked | same-R1 |
| 88 | `docs/research/claude-code-settings.md` | R1, header "docs of 2026-11-04, Claude Code 2.1.302"; heading "⚠ Findings that change our design" kept; `:37-39` pointed to from SYSTEM-MAP §5 with that stamp | same-R1 |
| 89 | `docs/research/claude-tooling-2026-11.md` | R1; pointed to from WRITING and DEVOPS as the only with/without measurement of hooks (`records-history.md:104-110`) | same-R1 |
| 90 | `docs/research/claude-usage-data.md` | R1 (code cites it) | same-R1 |
| 91 | `docs/research/director-architecture-2026-11-05.md` | R1; the guard table annotated as dated; the open director decision → ROADMAP and a W-item | same-R1 |
| 92 | `docs/research/docs-rework-review-2026-11-12.md` | the rework's own record; header added at the end; not in the ledger (untracked at the base) | same |
| 93 | `docs/research/hook-failure-2026-11-05.md` | R1 (six code sites cite it); `:116` → TRAPS | same-R1 |
| 94 | `docs/research/openclaw.md` | R1; ROADMAP 2.5 points to it | same-R1 |
| 95 | `docs/research/panel-architecture.md` | R1; headings "Guard policy per workspace" and "(c) Workspaces" kept (code cites them) | same-R1 |
| 96 | `docs/research/progress-record-study-2026-11-11.md` | R1; #7 → SYSTEM-MAP plugin facts; #9 → GAPS | same-R1 |
| 97 | `docs/research/settings-catalogue.md` | R1; Section A limits table, `:22`, `:35` → SYSTEM-MAP plugin facts | same-R1 |
| 98 | `docs/review/2026-11-10-audit/REPORT.md` | R1 (tests cite it); `:67` → TESTING; the not-attacked list pointed to from GAPS | same-R1 |
| 99 | `docs/review/ANGLES.md` | `pre-release-audit/LENSES.md` | gone |
| 100 | `docs/review/FIXED-SO-FAR.md` | R1 | same-R1 |
| 101 | `docs/review/hook-failure-verifier-2026-11-05.md` | R1 | same-R1 |
| 102 | `docs/review/v0.5-audit/A-server-auth.md` | R1 (defines A-1…A-13) | same-R1 |
| 103 | `docs/review/v0.5-audit/B-guard.md` | R1 (defines B-1…B-6); header notes that REPORT overturns its summary claim | same-R1 |
| 104 | `docs/review/v0.5-audit/C-ps1.md` | R1 (defines C-1…C-15); R-1 background pointed to from the R-1 W-item | same-R1 |
| 105 | `docs/review/v0.5-audit/D-frontend.md` | R1 (defines D-1…D-21) | same-R1 |
| 106 | `docs/review/v0.5-audit/E-logic-cost.md` | R1 (defines E-1…E-18) | same-R1 |
| 107 | `docs/review/v0.5-audit/F-supply-tests.md` | R1 (defines F-1…F-14); F-4 → GAPS (R-27) | same-R1 |
| 108 | `docs/review/v0.5-audit/REPORT.md` | R1 (defines R-1…R-69); the R-1 command (`:303-311`) → the R-1 W-item; R-27 → GAPS | same-R1 |
| 109 | `docs/review/v0.5-delta/A-server.md` | R1 (SERVER-n) | same-R1 |
| 110 | `docs/review/v0.5-delta/B-settings.md` | R1 (SETTINGS-n) | same-R1 |
| 111 | `docs/review/v0.5-delta/C-frontend.md` | R1 (FRONTEND-n) | same-R1 |
| 112 | `docs/review/v0.5-delta/D-ops.md` | R1 (OPS-n) | same-R1 |
| 113 | `docs/review/v0.5-delta/REPORT.md` | R1 | same-R1 |
| 114 | `docs/review/v0.5.0-audit/REPORT.md` | R1 (security-n, ops-n, contracts-n, cost-truth-n, CR-n) | same-R1 |

### 6.4 The memory folder (`C:\Users\potat\.claude\projects\C--Discord-Project\memory\`)

All 31 notes leave the folder at landing (moved to `memory-old-2026-11-12\`, deleted only on the owner's last yes). The ledger reads them from that snapshot (section 7.3).

| # | Old note | Carried to |
|---|---|---|
| 115 | `MEMORY.md` | rewritten in place (section 4.1); old index lines carried by their notes' rows |
| 116 | `all-means-all.md` | P7; output style "Reports"; quote → PEOPLE §4 |
| 117 | `ankidun-equal-dev.md` | P9; PEOPLE §1; ANKIDUN.md |
| 118 | `bot-inherits-user-claude-settings.md` | SYSTEM-MAP §5; TRAPS Old patterns; ADR-013 |
| 119 | `check-live-state-first.md` | P4; status command; output style ("how serious"); quote → PEOPLE §4 |
| 120 | `check-what-the-owner-will-see.md` | P4; making-changes step 8; Edge profile → B2 and TRAPS start |
| 121 | `develop-branch.md` | HANDOFF; VERSIONS; TRAPS; making-changes (G6, G7); DEVOPS |
| 122 | `director-goal-before-guard.md` | P9; making-changes step 9 |
| 123 | `discord-bot-setup.md` | VERSIONS; SYSTEM-MAP; LOCAL-RUN; TRAPS |
| 124 | `docs-not-current-optimize-first.md` | P4; PEOPLE §4; stale lines dropped |
| 125 | `find-tools-before-answering.md` | P6; design-talk step 4 |
| 126 | `full-read-2026-11-05.md` | TRAPS agents group; the map reuse dropped (stale) |
| 127 | `guard-fail-closed-2026-11-05.md` | B10; TRAPS guard group; SYSTEM-MAP |
| 128 | `guard-word.md` | GLOSSARY |
| 129 | `local-claude-hooks.md` | DEVOPS; TRAPS; making-changes step 10; B9 |
| 130 | `look-check-and-styles.md` | `settings-app/web/CLAUDE.md`; making-changes step 5 |
| 131 | `new-machine-command.md` | README; LOCAL-RUN; PRODUCTION-CHECK |
| 132 | `no-discord-side-effects-in-tests.md` | B1; TESTING |
| 133 | `one-bot-two-machines.md` | ROADMAP; ANKIDUN.md |
| 134 | `plain-language-replies.md` | output style |
| 135 | `plan-before-fixing.md` | P5; root-cause |
| 136 | `reply-in-thai.md` | output style |
| 137 | `review-workflows-cost.md` | B7; pre-release-audit; VERSIONS |
| 138 | `rework-keeps-everything.md` | ADR-014; WRITING "The fact ledger" |
| 139 | `role-system-proposal.md` | ADR-005; GAPS; SYSTEM-MAP |
| 140 | `start-outside-claude-job.md` | B4; TRAPS |
| 141 | `test-coverage-and-ci.md` | making-changes step 5; TESTING; DEVOPS |
| 142 | `test-without-people.md` | P8; TESTING; PRODUCTION-CHECK |
| 143 | `testing-and-audit-policy.md` | making-changes step 5; pre-release-audit |
| 144 | `typescript-7-waits-for-eslint.md` | DEVOPS; the manual check dropped (stale) |
| 145 | `web-page-size-root-cause.md` | `settings-app/web/CLAUDE.md`; ADR-006 |
| 146 | `web-pages-less-text.md` | `settings-app/web/CLAUDE.md`; PEOPLE §4; P3 |

---

## 7. The fact ledger

The ledger proves the owner's two conditions: nothing important lost, and old files deleted only when every check passes (decision 2; `critic.md:168-173` notes that no report designed it). The hard part is completeness, not anchors: every line of every old file must end up with a fate.

### 7.1 Where it lives and what it holds

`docs/archive/rework-2026-11-12/ledger/`, inside `docs/archive/`, which `tests/tools/docs.test.ts` treats as records (link checks skip it, `docs.test.ts:13-16`), and whose top-level folder `INDEX.md` already names. Files:

| File | Content |
|---|---|
| `README.md` | Three lines pointing to `docs/WRITING.md` "The fact ledger" (one home for the format) |
| `BASE` | `0af6769dfcb028956e8ae865920ac025a40e78a3`, the commit whose versions are the old files |
| `STATE` | `rework` until landing, then `landed` (section 7.5) |
| `<slug>.jsonl` | One file per old input; slug = the old path with `/` replaced by `__` (`docs__HANDOFF.md.jsonl`; memory notes as `memory__develop-branch.md.jsonl`; the template strings as `settings-app__lib__workspaces.ts.jsonl`) |
| `memory-manifest.json` | For each of the 32 memory files: name, byte size, SHA-256 of the snapshot taken in batch 0. Hashes only, never content (the notes stay out of git) |
| `cited.json` | Every document citation found in code at the base (section 7.6), generated |
| `retired.json` | `{ "<old path>": "<new home>" }` for every gone or moved path, generated from the rows |
| `REPORT.md` | Generated by the checker at the end, in Thai: per old file, rows by fate, and the result of every check; the owner reads this before saying yes to deletion |

### 7.2 Row format

One JSON object per line:

```json
{"id":"docs/HANDOFF.md#014","src":"docs/HANDOFF.md","lines":"12-12","kind":"fact","text":"Deploy goes through tests\\detached.ps1 tests\\restart-check.ps1","fate":"carried","dest":"docs/TESTING.md","anchor":"tests\\detached.ps1 tests\\restart-check.ps1","keep":true}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | always | `<src>#<three digits>`, unique |
| `src` | always | old path at BASE; `memory/<name>` for a note; `settings-app/lib/workspaces.ts` for the templates |
| `lines` | always | `a-b`, line numbers in the BASE version (or the snapshot for memory) |
| `kind` | always | `fact`, `rule`, `quote` (the owner's verbatim words), `decision`, `id` (a defined ID such as R-27), `number`, `pointer`, `history`, `record` |
| `text` | always | the fact in one line, in any language |
| `fate` | always | `carried`, `history` (carried into VERSIONS, an ADR or a record), `carried-verbatim` (an R1 record body), `annotated` / `corrected` (a line of an R1 body that was marked or fixed), `duplicate`, `stale`, `dropped`, `unchanged` (a machine file) |
| `dest` | carried, history, carried-verbatim, annotated, corrected | the new file |
| `anchor` | carried, history, annotated, corrected | the string that must be found in `dest` (section 7.3) |
| `match` | optional | `literal` (default, after normalisation) or `regex` |
| `dupOf` | duplicate | the `id` of the row that carries the fact |
| `why` | stale, dropped | the evidence (file:line, a command and its output, or the owner decision that dropped it, such as "first-review decision 9") |
| `keep` | optional | `true` pins the row after landing (section 7.5) |

### 7.3 How facts are extracted, and what an anchor is

**Extraction** (batch A, section 9). An extractor agent reads each old file in full from `git show <BASE>:<path>` (for memory: from the snapshot) and writes one row per atomic fact: a statement that could be true or false, a rule, a quote, a decision, a number, a defined ID, a pointer code cites. It fills `fate` and `dest` from the mapping in section 6 and proposes an anchor when the fact holds a language-neutral token. The fact base gives ready checklists, which extractors use and still read every line: the 199 rule rows (`rules.md`), the 90 TRAPS rows (`records-ref.md:346-437`), the ~160 gap items (`records-state.md:351-558`), the ADR facts to lift (`records-adr.md:526-542`), the history facts to lift (`records-history.md:366-384`), the owner's quotes (`owner-voice.md:18-161`) and the scenarios (`users.md:143-200`). A rule written in several places gets one `carried` row at its canonical place and `duplicate` rows elsewhere.

Lines that need no row: blank lines, Markdown table separator rows, heading lines, front-matter delimiters and code-fence lines. The checker skips them. Every other line must sit inside some row's `lines`.

**R1 records:** one `carried-verbatim` row covering the whole body, plus one `annotated` or `corrected` row per changed line. The checker verifies that every non-blank old line, minus the corrected ones, appears in the new file in the same order (a subsequence test), so inserted headers and markers pass and silent edits fail.

**Memory notes:** batch 0 copies the 32 files to `C:\Users\potat\.claude\projects\C--Discord-Project\memory-old-2026-11-12\` before anything changes and writes `memory-manifest.json`. The checker reads that folder (path from the environment variable `LEDGER_MEMORY_SNAPSHOT`, default that path) and refuses to check memory rows whose file hash differs from the manifest. On a machine without the snapshot (CI, ANKIDUN's PC), memory rows are skipped and the skip count is printed.

**Anchor rules** (in this order of preference; the text goes into WRITING):
1. An identifier: a path, a command, a setting key, an environment variable, an ID (`R-27`, `G2`, `B4`), a commit hash in VERSIONS.
2. A number with its unit or a date and time (`25 MiB`, `2026-11-11 20:25`).
3. The owner's verbatim Thai words, at least 10 characters.
4. A proper name with its context (`NEJGameStudio/prototype-game`).
5. Fallback, after writing: the writer copies a distinctive substring of at least 25 characters from the new sentence that states the fact and sets `match` to `literal`.

These survive the Thai/English switch, because identifiers, numbers and verbatim quotes do not translate. Normalisation before matching: Unicode NFC, whitespace collapsed, Markdown `*` and `` ` `` stripped, `\\` read as `\`, ASCII case folded. The checker fails an anchor shorter than 4 characters and warns on one shorter than 8 or found in more than three new files (it proves too little).

**Who fills what:** extractors fill `fate`, `dest` and the anchors they can see; the writer of each new file receives "your rows" (every row whose `dest` is one of its outputs) as a must-carry checklist and fills or adjusts the anchors after writing.

### 7.4 The checker: `scripts/docs/ledger.ts`

Bun TypeScript, no dependencies, read-only except `REPORT.md` and `retired.json`.

```
bun run docs:ledger                 # strict check of everything (mode from STATE)
bun run docs:ledger --dest docs/SYSTEM-MAP.md   # only rows landing in one file (a writer's check)
bun run docs:ledger --src docs/HANDOFF.md       # only one old file (an extractor's check)
bun run docs:ledger --coverage      # line coverage only
bun run docs:ledger --report        # also writes ledger/REPORT.md and retired.json
```

Checks and what each reports:

| Check | Fails when | Report line |
|---|---|---|
| inputs | an input of section 6 has no `.jsonl`, or a `.jsonl` names a `src` that is not an input | the missing or extra name |
| schema | a row lacks a required field for its fate, or has an unknown fate or kind | file, line, field |
| ids | an `id` repeats | the id |
| coverage | a non-skippable line of a `src` is in no row's `lines` | `src:line` and the first 60 characters |
| dest | a `dest` file does not exist in the tree | id, dest |
| anchors | an anchor is not found in its `dest` after normalisation | id, dest, anchor, and the nearest match by edit distance as a hint |
| weak anchors | shorter than 4 characters (fail); shorter than 8 or in more than 3 files (warning) | id, anchor |
| verbatim | an R1 body is not a subsequence of the new file | src, the first old line not found |
| reasons | a `stale` or `dropped` row has no `why`; a `duplicate` row's `dupOf` is missing or itself not carried | id |
| memory | a snapshot file's hash differs from the manifest | name |
| deletions | (after the deletion commit) a `gone` path still exists, or a `same` path is missing | path |

Output: one summary table per `src` (rows, carried, history, verbatim, duplicate, stale, dropped, uncovered lines, missing anchors) and an exit code (0 only when nothing fails). Warnings never fail.

### 7.5 How it runs in the tests, during and after the rework

`tests/tools/ledger.test.ts` runs inside `bun test ./tests/tools/`, which `scripts/ci/checks.ps1` already runs (`rules.md:304`, DOC11), so the pre-push hook and CI run it too.

- **`STATE` = `rework`** (on the worktree branch until landing): the full strict check. Memory rows are checked where the snapshot exists.
- **`STATE` = `landed`** (flipped in a small commit after landing): only rows with `keep: true` are checked, against their `dest`. The pinned rows are the owner's verbatim words (`kind: quote`), the B-rules (`kind: rule` with `dest` the session-start text), decisions (`kind: decision`), defined IDs and code-cited anchors. A later edit that removes or rewords a pinned fact fails the test until its row is updated in the same commit, with a reason; `writing-docs` says so. Everything else in the ledger stays as the record of the rework. This keeps the guard on what matters without freezing every sentence (owner question 3).
- Always, in both states: the schema and id checks, and `retired.json` agreeing with the tree.

### 7.6 Frozen anchors: `scripts/docs/cited.ts`

The extractor of citations. It scans every tracked file outside `docs/`, `graphify-out/` and `*.md`, and lists:

| Pattern | Example in code today | What must hold in the new tree |
|---|---|---|
| a path `docs/<path>.(md\|txt)` | `docs/LOCAL-RUN.md` (12 lines), `docs/HANDOFF-progress-record.md` (8), `docs/ADR-005-…` (8), `docs/HANDOFF.md` (7), `docs/HANDOFF-progress-settings.md` (7), `docs/research/hook-failure-2026-11-05.md` (6), `docs/DEVOPS.md` (3), `docs/VERSIONS.md` (2) | the file exists |
| a numbered section of a document | `HANDOFF §2 rule 7`, `HANDOFF rule 4`, `HANDOFF section 9`, `HANDOFF §6D`, `HANDOFF-progress-record.md 10.3`, `section 11`, `section 13`, `HANDOFF-progress-settings.md 5.1`, `PRODUCTION-CHECK.md G2` | the citation is first normalised to a canonical token: "section N" and "§N" give `§N`; HANDOFF's "§2 rule N", "rule N" and "ข้อ N" give `§2.N`; other numbers and IDs stay as written (`10.3`, `5.1`, `G2`). The target must contain a heading or a table row that starts with that token: `^(#{1,6} \|\| ?)<token>\b` |
| `ROADMAP <n.n>` | 1.1 (21 lines), 2.2 (20), 1.4 (10), 1.3 (5), 1.5 (4), 1.2 (4), 2.3 (3), 2.1 (1) | ROADMAP's old-numbers table has the row |
| `ADR-0NN §<x>` or `ADR-0NN "<heading>"` | `ADR-002 §2`, `ADR-003 "Design" 2`, `ADR-005 R0` | the ADR has that heading or item |
| a quoted heading of a record | `panel-architecture.md` "Guard policy per workspace", "(c) Workspaces" | the heading is still there |
| an audit ID family | `R-27`, `A-2`, `SERVER-4`, `security-3`, `CR-1` (`records-history.md:475-482`) | the defining record still contains the ID |
| a bare name of a retired document or skill | a key of `retired.json` by its base name (`FEATURES.md`, `PROGRESS.md`, `RESEARCH.md`, `ANGLES.md`, `gaps/…`) or a deleted skill name (`best-practice-first`, `coordinator-working-style`, `project-handoff`, `explain-again`) | it does not appear in code. A grep on 2026-11-12 found two such places besides the files this design rewrites: `settings-app/web/bunfig.toml:1` names `coordinator-working-style` in a comment (rewritten to point to B8), and the test constants of `claude-settings.test.ts` (rewritten in section 8.2). The `FEATURES` constant in `tests/settings/web-contract.test.ts` names a code folder, not the document, and is allowlisted |

Code sometimes cites a Thai heading by an English name (`tests/settings/worker-kit.test.ts:1` says `ADR-003 "Design" 2`; the ADR's heading is "การออกแบบ"). The rewritten ADR writes such a heading in both languages (`## การออกแบบ (Design)`), and `cited.ts` matches either.

Known fixture strings that only look like paths (`docs/plan.md`, `docs/design.md`, `docs/combat.md`, `docs/claude.local.md`, `docs/claude-notes.md`, `docs/CLAUDE.local.md`, used by guard tests) are listed in the script's `FIXTURES` constant after batch 0 confirms each one by grep. Batch 0 runs it at BASE and writes `cited.json`; that list is the frozen-anchor list every writer receives. `tests/tools/cited.test.ts` runs it against the current tree on every test run, so a later rename breaks a test instead of a pointer.

---

## 8. Tests to change

### 8.1 `tests/tools/docs.test.ts`

| Test | Today | New |
|---|---|---|
| live set | `docs/` minus archive, review, research; `.claude/skills/`; `README.md` | the same plus `.claude/output-styles/`, `.claude/hooks/session-start.txt`, `bot/CLAUDE.md`, `bot/.claude/progress-record.md`, `worker-kit/**/*.md`, `settings-app/web/CLAUDE.md` |
| links resolve | kept | kept |
| backticked `docs/…md` exist | kept | allowed when the path is a key of `retired.json` (records and ADRs may name a retired file); otherwise must exist |
| INDEX names every entry | kept | kept, and `docs/INDEX.md` must equal `bun run docs:index --stdout` |
| header comment | — | every `.md` under `docs/` (records included) and `README.md` has the `<!-- doc … -->` line on line 2 with valid values; `layer="RECORD"` only for ADRs, VERSIONS and files under archive, research, review. The wider live set above is used for the link checks only |
| live-state guard | — | in HANDOFF, README, ROADMAP, PEOPLE, TESTING, SYSTEM-MAP, GAPS: no line saying the bot or app is on or off (`/บอต(ปิด\|เปิด)อยู่\|bot is (on\|off)\|running since/i`) and no commit-like token (`\b(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b`: hex with at least one letter and one digit, so dates and counts pass), except on HANDOFF's line starting `ภาพ ณ` |
| count guard | — | in TESTING, README, HANDOFF, SYSTEM-MAP: no `\b\d{2,}[\d,]*\s*(pass\|passed\|ผ่าน\|tests\|lines\|บรรทัด\|routes)\b` |
| unique IDs | — | B-IDs in the session-start text, W in HANDOFF, G in GAPS, T in TRAPS, N in PRODUCTION-CHECK: each unique; no ID listed as closed in VERSIONS appears as open |
| mirror: commands | — | README's slash-command table names exactly the commands registered in `settings-app/lib/slash.ts` |
| mirror: ADRs | — | README's ADR table names every `docs/ADR-*.md` |
| mirror: code map | — | SYSTEM-MAP's responsibility map names every top-level entry of `settings-app/lib/`, `settings-app/routes/`, `settings-app/hooks/` and `settings-app/cli/` |
| mirror: suites | — | TESTING names every `tests/*.ps1`, `tests/progress-dry-run.ts`, `scripts/ci/checks.ps1` and every root `package.json` script |

### 8.2 `tests/tools/claude-settings.test.ts`

- Skill lists: `NAMED = ['design-talk', 'making-changes', 'root-cause', 'writing-docs']` (named in the session-start text, all model-invocable); `OTHER = ['pre-release-audit', 'session-retro']`; the folder set equals both lists together.
- The session-start text: under 8,000 characters (was 2,500); each of `B1` … `B13` and `P1` … `P9` starts exactly one line, matched as a whole word at line start (`^B1 ` does not match `B10`); contains "after a compaction"; every skill it names exists and is model-invocable; it no longer requires exactly three "call the Skill tool with" lines.
- The SessionStart command: prints the text file, and `head -n 12` for git status.
- The output style: `settings.outputStyle` equals the `name` in `.claude/output-styles/thai-plain.md`; that file has `keep-coding-instructions: true`.
- Root instruction files: none of `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`, `.claude/rules/`, `AGENTS.md` exists at the repo root (B9, now a check).
- Deny rules: the existing ones, plus `Edit(/AGENTS.md)`, `Edit(/.claude/rules/**)`, `Edit(/bot/.claude/settings.json)` if owner question 4 is yes.
- Graphify: `Read` strict only with an `if` filter on `*.ts`, `*.js`, `*.mjs`, `*.ps1`; `Glob` without `--strict`; `Bash|Grep` unchanged (replaces the test at `:107-110`).
- Descriptions: at most 700 characters, no `": "` (kept); `pre-release-audit` model-invocable and under 300 characters (kept).
- The workflow: every `docs/…` path named in `.claude/workflows/pre-release-audit.js` exists; its context keeps the read-only and budget lines.

### 8.3 `tests/settings/progress-steps.test.ts`

No change in what it asserts. The rewrite of `bot/.claude/progress-record.md` keeps every pinned phrase, and the cited documents keep their paths and numbers (`docs/PRODUCTION-CHECK.md` G2 at `:41`, `docs/HANDOFF-progress-record.md` sections 11 and 13 at `:169`, `docs/HANDOFF-progress-settings.md` at `:207`). If the editorial rewrite needs to change a pinned phrase, it does not: the phrase stays (B11).

### 8.4 `tests/settings/permissions.test.ts` (applyLockdown)

Three new cases next to the advisor and output-style ones at `:112-132`:
1. `applyLockdown` sets `autoMemoryEnabled: false` and `env.CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1'`, and keeps both on a second write.
2. With a temp data root holding `.claude/skills/a/SKILL.md`, `.claude/skills/b/SKILL.md` and `.claude/workflows/c.js`, `skillOverrides` has `a`, `b` and `c` set to `"off"`; an owner's own entry for another name stays.
3. A bot home outside the data root gets no `skillOverrides` from the root.

### 8.5 `tests/settings/worker-kit.test.ts`

No change: it pins the skill's front matter and the scan workflow, which the editorial rewrite leaves alone.

### 8.6 New tests

| File | What it checks |
|---|---|
| `tests/tools/ledger.test.ts` | section 7.5 |
| `tests/tools/cited.test.ts` | every citation in `cited.json`, and any new one found in code, resolves in the current tree |
| `tests/tools/status.test.ts` | `scripts/status.ts` with a fake command runner: the output lines from fixed inputs; `--snapshot` format; the allowlist of `discord-bot.ps1` subcommands is exactly `state`, `funnel-status`, `tunnel-status`; no path under `.local/` is opened |

### 8.7 Other tests that pin documents

Searched with `grep -rln "docs/\|\.claude/skills\|session-start\|progress-record.md\|worker-kit" tests`: the remaining hits cite documents in comments only (for example `tests/guard-test.ts:41,290,336`, `tests/settings/config-dir.test.ts:1`, `tests/settings/machine.test.ts:1`, `tests/settings/slash.test.ts:581`, `tests/settings/progress-report.test.ts:2`, `tests/settings/progress.test.ts:1`). Their targets keep their paths and numbers, and `cited.test.ts` proves it. `tests/memory-test.ps1:30` and `tests/http-test.ps1:121` cite HANDOFF numbers that the old-numbers table keeps.

---

## 9. The write plan

All writing happens in the worktree on `docs-rework-2026-11-12` (round-2 decision 2). The one write outside the worktree before landing is batch 0.2's copy of the memory folder into `memory-old-2026-11-12\` (a copy; the live folder is not touched until landing step 4). About eight agents at a time (round-2 decision 7). Each agent starts with a fresh context and receives: this design, its own rows of the mapping (section 6), its ledger rows (`dest` = its outputs, once batch A exists), `cited.json`, the fact-base reports named below, and the agent copy of the hard rules it needs (B2, B5, B9, B12, B13, and "write only your listed outputs"). Every agent ends with its own check command passing.

Order follows dependency: the tooling and ledger before writing; the standard, glossary, people and always-on text before the documents that point to them; the reference documents before the skills that point into them; the reference documents before the ADRs and records that point to their new homes; verification last.

### Batch 0: tooling and snapshot (2 agents, sequential with the orchestrator)

| Agent | Inputs | Outputs | Done when |
|---|---|---|---|
| 0.1 | sections 7 and 8 of this design | `scripts/docs/ledger.ts`, `scripts/docs/cited.ts`, `scripts/docs/index.ts`, `tests/tools/ledger.test.ts`, `tests/tools/cited.test.ts`, the three `package.json` scripts, `ledger/README.md`, `ledger/BASE`, `ledger/STATE` (`rework`), `ledger/cited.json` (generated at BASE) | `bun test ./tests/tools/ledger.test.ts ./tests/tools/cited.test.ts` runs; `cited.json` lists every citation of section 7.6; `FIXTURES` confirmed by grep |
| 0.2 | section 6; the memory folder | the snapshot folder `memory-old-2026-11-12\` (a copy; the live folder is untouched), `ledger/memory-manifest.json`, one empty `.jsonl` per source path (183: the 150 tracked files, the `workspaces.ts` templates, the 32 memory files) | `bun run docs:ledger --coverage` lists every input as uncovered and none as missing |

### Batch A: extraction (8 agents)

Each agent writes the rows for its sources (section 7.3). Done when `bun run docs:ledger --coverage --src <each source>` reports no uncovered line and every row has `fate` and (where required) `dest`.

| Agent | Sources | Fact-base checklists |
|---|---|---|
| A1 | `docs/HANDOFF.md`, `docs/PROGRESS.md`, `docs/archive/PROGRESS-until-2026-11-10.md` | `records-state.md` §4.4–4.5, §5; `state.md` §3–6; `rules.md` (HANDOFF rows) |
| A2 | `docs/ROADMAP.md`, `docs/VISION.md`, `docs/FEATURES.md`, `docs/VERSIONS.md`, `docs/GLOSSARY.md`, `docs/INDEX.md`, `README.md`, `docs/ANKIDUN.md` | `records-state.md` §4.1–4.3, §4.6–4.10; `features.md` §11, §14 |
| A3 | `docs/HANDOFF-progress-record.md`, `docs/HANDOFF-progress-settings.md`, `bot/CLAUDE.md`, `bot/.claude/progress-record.md`, the `workspaces.ts` templates | `records-state.md` §4.11–4.12; `rules.md` BOT and PR rows; `tests/settings/progress-steps.test.ts` phrases |
| A4 | `docs/GAPS.md`, the 11 files of `docs/gaps/`, `docs/LOCAL-RUN.md`, `docs/PRODUCTION-CHECK.md` | `records-state.md` §6; `records-ref.md` §4.6–4.7 |
| A5 | `docs/TRAPS.md`, `docs/TESTING.md`, `docs/SYSTEM-MAP.md`, `docs/DEVOPS.md`, `docs/DEPENDENCIES.md`, `docs/RESEARCH.md`, `settings-app/web/CLAUDE.md`, the 8 `worker-kit/` files | `records-ref.md` §4–5 |
| A6 | `docs/ADR-001` … `ADR-007` | `records-adr.md` §2–3 |
| A7 | `docs/ADR-008` … `ADR-013`; the 51 skill files; `.claude/hooks/session-start.txt`; `.claude/settings.json`; `.claude/workflows/pre-release-audit.js`; the R1 rows (one `carried-verbatim` row per research, review and archive file, plus the lifts of `records-history.md:366-384`); the `kept` files (`unchanged` rows) | `records-adr.md` §3–4; `rules.md` (SS, T, DS, TE, AU, DOC rows); `records-history.md` |
| A8 | the 32 memory notes (from the snapshot); `docs/archive/HANDOFF-2026-11-05-to-11-10.md` and `docs/archive/ROADMAP-autonomous-run-2026-11-04.md` lifts | `owner-voice.md` §1–4; `rules.md` (mem/ rows) |

### Batch B: foundations (8 agents)

| Agent | Outputs | Inputs beyond its rows |
|---|---|---|
| B1 | `docs/WRITING.md` | `standard.md` §1, §6; sections 1.1, 1.2, 4.3, 7, 10.1 of this design |
| B2 | `docs/GLOSSARY.md`, `docs/VISION.md` | `records-state.md` §4.3, §4.7 |
| B3 | `docs/PEOPLE.md` | `users.md` (all); `owner-voice.md` §2, §4; section 1.4 outline |
| B4 | `.claude/hooks/session-start.txt`, `.claude/output-styles/thai-plain.md`, `.claude/settings.json`, `tests/tools/claude-settings.test.ts` | sections 2.1–2.3, 8.2 |
| B5 | `settings-app/lib/store.ts` (`applyLockdown`), `tests/settings/permissions.test.ts`, `scripts/status.ts`, `tests/tools/status.test.ts` | sections 2.4, 2.5, 8.4, 8.6 |
| B6 | `docs/HANDOFF.md`, `docs/ADR-014-docs-rework.md` | `state.md` §7, §9; `records-state.md` §7.1; section 2.1.1 |
| B7 | `docs/ROADMAP.md` | `features.md` §14; `records-state.md` §7.2; person groups as named in section 1.4 (so B3 and B7 can run in parallel) |
| B8 | `docs/VERSIONS.md` | `records-state.md` §7.3; `state.md` §1 |

Done when, for each agent: `bun run docs:ledger --dest <each output>` passes; `bun test ./tests/tools/` passes for what exists so far (B4 and B5 also their test files).

### Batch C: reference documents (8 agents)

| Agent | Outputs |
|---|---|
| C1 | `docs/SYSTEM-MAP.md` |
| C2 | `docs/TESTING.md`, `docs/DEVOPS.md` |
| C3 | `docs/TRAPS.md` |
| C4 | `docs/GAPS.md` |
| C5 | `docs/PRODUCTION-CHECK.md`, `docs/LOCAL-RUN.md` |
| C6 | `docs/DEPENDENCIES.md`, `README.md`, `docs/ANKIDUN.md` |
| C7 | `docs/HANDOFF-progress-record.md` |
| C8 | `docs/HANDOFF-progress-settings.md`, `settings-app/web/CLAUDE.md`, the comment on line 1 of `settings-app/web/bunfig.toml` (it names `coordinator-working-style`; it will name B8) |

Done when the ledger check per output passes, the mirror tests that concern the output pass (README, SYSTEM-MAP, TESTING), and `cited.test.ts` passes for the cited numbers the output must keep.

### Batch D: skills and instructions (8 agents)

| Agent | Outputs |
|---|---|
| D1 | `.claude/skills/design-talk/` (SKILL.md, PROTOTYPE.md, PLAN.md, `evals/` with the three cases) |
| D2 | `.claude/skills/making-changes/SKILL.md` |
| D3 | `.claude/skills/root-cause/SKILL.md`, `.claude/skills/session-retro/SKILL.md` |
| D4 | `.claude/skills/writing-docs/SKILL.md`; the staged memory notes at `docs/archive/rework-2026-11-12/staging/memory/` (`MEMORY.md`, `how-memory-works.md`; staged, because writing the live folder would change every running session at once) |
| D5 | `.claude/skills/pre-release-audit/` (SKILL.md, LENSES.md, RELEASE.md), `.claude/workflows/pre-release-audit.js` |
| D6 | `bot/CLAUDE.md`, `bot/.claude/progress-record.md`, the `workspaces.ts` templates |
| D7 | the `worker-kit/` files of section 5.4 |
| D8 | `tests/tools/docs.test.ts` (section 8.1), then the first `bun run docs:index` |

Done when: each output's ledger check passes; `claude-settings.test.ts`, `progress-steps.test.ts` and `worker-kit.test.ts` pass; D6 also runs `bun tests/progress-dry-run.ts` once and records the result.

### Batch E: decision records and history (8 agents)

| Agent | Outputs |
|---|---|
| E1 | `docs/ADR-001-…`, `docs/ADR-002-…` |
| E2 | `docs/ADR-003-…`, `docs/ADR-004-…` |
| E3 | `docs/ADR-005-…`, `docs/ADR-006-…` |
| E4 | `docs/ADR-007-…`, `docs/ADR-008-…`, `docs/ADR-009-…` |
| E5 | `docs/ADR-010-…`, `docs/ADR-011-…`, `docs/ADR-012-…`, `docs/ADR-013-…` |
| E6 | the 11 old `docs/research/` records (R1), `docs/research/tools-evaluated-2026-11-04.md` |
| E7 | the 16 `docs/review/` records that stay (R1) |
| E8 | the 3 `docs/archive/` records (R1); the record header on the rework's own files |

Done when each output's ledger check passes (the subsequence test for R1) and `cited.test.ts` passes for ADR headings and audit IDs.

### Batch F: deletion, index and verification (orchestrator plus about 8 read-only agents)

1. The orchestrator deletes every `gone` and `moved` path in one commit, runs `bun run docs:ledger --report` (writes `retired.json` and `REPORT.md`) and `bun run docs:index`.
2. All tests: `bun test ./tests/tools/ ./tests/settings/`, then `scripts\ci\checks.ps1` from the worktree.
3. Section 10's checks: fresh-reader agents, the ledger spot-check, the with/without test of `design-talk`.
4. Fixes go back to the writer batch that owns the file; the loop ends when every check of section 10 passes.

Commits: one commit per batch on the branch (a finished step, P8 and making-changes step 7), messages written with `git commit -F`. Nothing is pushed or merged without the owner's word (B3).

---

## 10. Verification

### 10.1 Fresh-reader questions per core document

One fresh read-only agent per document (two documents share an agent where small), given only the document (and, for skills, the files the skill points to) and the questions. Expected answers come from this design. A wrong or unsure answer means the document is fixed and only that document is re-read (at most two loops). These questions also go into `docs/WRITING.md` for later edits.

| Document | Questions (expected answer in brackets) |
|---|---|
| `docs/HANDOFF.md` | Is the bot on right now, and how do you know? [run `bun run status`; the snapshot line is dated] · What does the creator do next? · Which W-item blocks a real `/progress-record` slash command? · How is production deployed? [B4 command] · Code says "docs/HANDOFF.md section 9": where do you look? [old-numbers row → TRAPS] · May you edit `guard.ts` today? [no: parked, B10] |
| session-start text + output style | The owner writes "ดีไหมถ้าเราทำ X": what do you do first? [planning talk, design-talk] · Mid-plan the owner writes "ทำเลย"? [stop asking, build] · You want to restart the bot to test a change? [ask first, B1] · A package released 5 days ago would fix your problem? [B8: wait or a security fix] · How long is your reply, and what is its first line? · You start an agent: what must its prompt carry? · The owner corrects you: do you write a memory note? [no; test or principle] |
| `docs/PEOPLE.md` | Who can talk to the bot today? · Who is read but not heard? · What happens to an artist who @-mentions the bot in share-zone? · Which facts about the team are still unknown? · Which of the scenarios happened, and when? |
| `docs/ROADMAP.md` | What do studio members get next? · What was ROADMAP 1.4? · Is scheduled reporting built? · What state is `/status` in, and who can use it? |
| `docs/WRITING.md` | Where does a test pass count go? · A correction arrives: when does it become a rule? · Where does a new trap go? · You move a fact pinned in the ledger: what else changes in that commit? · May you add a CLAUDE.md inside `docs/`? [a nested one in a developer-only folder loads only there, `standard.md:295`; the root never] |
| `docs/SYSTEM-MAP.md` | Does the bot load the root skills? [listed by Claude Code, turned off by `skillOverrides`] · Where does the guard run from? · Whose messages does `fetch_messages` return? · How do you add a setting? |
| `docs/TESTING.md` | Which suites touch real things? · Which spend quota? · In what order do you test a normal change? · How do you read `http-test` results? [always exits 0; read the summary line] |
| `docs/GAPS.md` | Is the plugin's auto-update tracked, and where? · What old reference does G-xxx (R-1's gap) replace? · Which limitations are by design, and why? |
| `docs/HANDOFF-progress-record.md` | What is in section 10.3? · Which formats are locked, and by whom? · Where are the bot's actual steps? |
| `.claude/skills/making-changes/SKILL.md` | You finished a page change: what do you run and read? · Who may push? · What do you do before saying it works on the real bot? |

### 10.2 The with/without test of `design-talk`

Section 3.7. It shows whether the skill text changes answers on three realistic questions. It cannot show whether sessions trigger the skill on their own, and three single runs are a direction, not a measurement (`standard.md:221`).

### 10.3 The ledger check, and a spot-check of meaning

`bun run docs:ledger` in strict mode passes with zero failures. Because an anchor proves only that a token is present, not that the sentence around it states the fact correctly, one fresh agent reads a random 10% sample of `carried` rows (at least 150), compares the old lines (`git show <BASE>:<src>`) with the new sentence around the anchor, and lists any row whose meaning changed. Any such row is fixed and the sample is drawn again for that file.

### 10.4 Link, index and citation tests; `checks.ps1`

`bun test ./tests/tools/` (docs, claude-settings, ledger, cited, status) and `bun test ./tests/settings/` pass; then `scripts\ci\checks.ps1` passes in the worktree. These prove structure: links resolve, the index is complete and generated, cited numbers resolve, IDs are unique, the bot's settings writer turns memory and root skills off, the bot's steps keep every pinned phrase.

### 10.5 What each check cannot prove

| Check | Cannot prove |
|---|---|
| Ledger (strict) | that the fact is stated correctly or understandably (an anchor can sit in a wrong sentence); that extraction split facts well (a covered line can be misread). The spot-check reduces this, on a sample |
| Fresh-reader | answers to questions nobody predicted |
| With/without | that sessions call the skill by themselves; anything beyond three prompts |
| docs and cited tests | that a pointer leads to the right content, only that it resolves |
| `permissions.test.ts` | that the running bot really ignores its memory and the root skills: only `/memory` and `/context` typed in the bot's own window show that (a PRODUCTION-CHECK N-item for the creator) |
| `progress-steps.test.ts` and the dry run | how a real round behaves with real people; only the next real round shows that |
| `checks.ps1` | anything on Discord |

---

## 11. Landing and deletion

### 11.1 Before landing (in the worktree)

1. Batches 0–F done; every check of section 10 passes; the old files are deleted in the worktree's last commit (their text stays in git at BASE, and the ledger points to it).
2. The owner reads `ledger/REPORT.md` (Thai) and this design's section 12 answers are applied.
3. If `develop` moved since the base, the branch is rebased onto it and every test is run again.

### 11.2 Landing order

| Step | Who | What | Effect |
|---|---|---|---|
| 1 | the session | `bun run status` (or the four commands) in the production checkout: no round today in progress, no open round question (`questions.md` empty), no owner editing in the app | B13's conditions hold. If a question is open, wait (a round can wait up to 24 hours for answers, `features.md:147`) |
| 2 | the session, on the owner's word | in `C:\Discord Project` on `develop`: `git merge --ff-only docs-rework-2026-11-12` (a plain merge if `develop` gained commits) | Live at once: `bot/.claude/progress-record.md` (next round), the session-start text, output style and skills (next dev session). Also live at the next bot start: `settings-app/lib/store.ts` as a module, because the bot's notify hook runs from this checkout and imports it (`settings-app/hooks/notify.ts:8`), so every test must pass before this step. Not live until the deploy: `applyLockdown`'s new keys (the app, which writes the bot's settings, runs from a release copy) and the workspace templates |
| 3 | the session | `git diff --stat bot/.claude/settings.json` shows the same local change as before (39+/6- on 2026-11-12, `state.md:51`); `git status` shows the bot's runtime files untouched | The owner's uncommitted rules survived (B12) |
| 4 | the session | the memory swap. First compare the live `memory\` folder with `ledger/memory-manifest.json`: a note changed or added after the snapshot (sessions keep writing there) is copied into the snapshot, hashed into the manifest and extracted into the ledger before anything moves. Then move the old notes and the old `MEMORY.md` out of `memory\` (copies already sit in `memory-old-2026-11-12\`), copy the two staged notes in, and delete the staging folder from the repo in a small commit | Dev sessions load the new index from the next start |
| 5 | the creator (or the session on his explicit word) | `tests\detached.ps1 tests\restart-check.ps1` | The app rewrites `bot/.claude/settings.json` with `autoMemoryEnabled: false`, the environment switch and `skillOverrides`; the bot restarts and loads the new `bot/CLAUDE.md`. **This DMs both owners** (round-2 decision 2) |
| 6 | the session | read `bot/.claude/settings.json` for the three new keys; `restart-check` prints True on every line | The app wrote them |
| 7 | the creator | `/memory` and `/context` in the bot's window | Proves the bot loads no developer memory and no root skill descriptions (PRODUCTION-CHECK N-item) |
| 8 | the session, on the owner's word | `git push origin develop` | GitHub has it; CI does not run on `develop` (`state.md:85`) |
| 9 | the session | flip `ledger/STATE` to `landed` in a small commit; update HANDOFF | The permanent check covers only pinned rows |
| 10 | the creator | the next real `/progress-record` round | The first evidence that the bot behaves the same |

Merging `develop` into `main` stays a separate W-item (B3).

### 11.3 When old files are deleted

- **Repo files:** in the worktree, in one commit at the end of batch F, after the strict ledger check, the tests and the fresh-reader checks pass (decision 2). They reach the production checkout with the merge. Their text stays in git history at BASE `0af6769`, and `retired.json` names each one's new home.
- **Memory notes:** moved out of the live folder at landing step 4. The folder `memory-old-2026-11-12\` is deleted only when the owner says yes to that (decision 2: they are not in git). Until then the ledger can still be checked against it.
- **The staging copy** of the new memory notes leaves the repo at landing step 4.

### 11.4 What ANKIDUN gets

His sessions pick up the session-start text, the output style and the skills through git with the merge; he does not have the creator's memory folder. `docs/ANKIDUN.md` says what changed, in Thai, as the record of a decision that changes his work (P9). Nothing is sent to him unless an owner asks (B1).

---

## 12. Owner questions

Each can be answered with "ใช่" (accept the recommendation) or a short word.

**Taken at the recommended default, not asked again** (each was an open recommendation in an earlier report; say so to reverse one): live documents carry no test counts, which go to VERSIONS (`records-ref.md:519`); fixed trap rows go to an "Old patterns" section inside TRAPS (`records-ref.md:522`); the ANGLES lenses fold into the audit skill (`records-history.md:497`); the refused "check that a `.local` file exists" step is dropped (`critic.md:256`); DEPENDENCIES names the unvetted root and web dependencies without inventing vetting (`records-ref.md:521`); and B13 extends round-2 decision 2 ("land when no round is running") from this rework to every later change of the bot's files, with no failure observed yet.

The five facts about people that are already with the owner (who else is in the server and works on the game, the game and its stage, which rooms carry work, phone or PC, the top three annoyances) and the Opus question are not asked again: PEOPLE.md and the W-list hold them as open slots.

1. **History files (30 that stay in `research/`, `review/` and `archive/`, plus RESEARCH.md moving into `research/`):** give each a standard header, mark its stale lines, move its live facts into the new documents, and keep its body word for word, so that every fact survives by construction at a small fraction of the cost of rewriting about 950 KB. This narrows your "แก้ทุกอย่างเลย" for these records only; the 13 ADRs still get the full rewrite you decided. If you say no, the full rewrite of section 1.6 runs instead, at an estimated 3 to 5 million agent tokens more. Recommended: **ใช่**.
2. **`bun run status`:** add a small read-only script that prints the live state (bot, deployed commit, branch, rounds, open question) so documents never have to state it. It calls only `discord-bot.ps1 state`, `funnel-status` and `tunnel-status`, and never Discord. Recommended: **ใช่**.
3. **A permanent check after landing:** keep testing only the pinned facts of the ledger (your verbatim words, the 13 hard rules, decisions, IDs and numbers that code cites), so a later edit cannot silently drop them; everything else in the ledger stays as a record. Recommended: **ใช่**.
4. **Three new deny rules** in `.claude/settings.json`: no editing `AGENTS.md` or `.claude/rules/` at the repo root (the bot would load them), and no editing `bot/.claude/settings.json` from a dev session (your rules live only there). Recommended: **ใช่**.

