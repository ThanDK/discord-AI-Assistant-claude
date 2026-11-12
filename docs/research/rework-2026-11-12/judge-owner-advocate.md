# Judgment of the three rework designs, from the owner's side (2026-11-12)

**Role.** I judge as the owner's advocate. Technical elegance counts only where it reaches the owner. "Fatal" means one of three things if the design is built as written: it breaks a binding owner decision, it loses information, or it reaches people or production. Writer-level slips that a test run would catch are noted in the scores, not listed as fatal.

**What I read.**
- **In full:**
  - the three designs: `design-session-first.md` (1,598 lines), `design-people-first.md` (1,191) and `design-maintenance-first.md` (1,245);
  - `owner-voice.md`, `critic.md`, `questions-round-2.md`;
  - `docs/research/docs-rework-review-2026-11-12.md`.
- **In part:**
  - `standard.md` 113-144 (what loads where);
  - `rules.md` 371-412 (the 13 bridge rules), plus grep hits;
  - `users.md`, grep for phone use only.
- **Not opened:** `state.md`, `features.md`, `records-adr.md`, `records-ref.md`, `records-state.md`, `records-history.md`. Where a design cites them, I took the citation as given, except for the checks below.
- **Checked against the code (read-only):**
  - `tests/restart-check.ps1` and `docs/TESTING.md:46`: does the deploy restart the bot?
  - `tests/settings/permissions.test.ts`: the `env` assertions.

---

## Scores

| Design | (a) root causes | (b) owner decisions and words | (c) owner can follow | (d) keeps every fact | (e) quota per session | Total |
|---|---|---|---|---|---|---|
| session-first | 8 | 8 | 7 | 9 | 9 | **41** |
| people-first | 9 | 7 | 8 | 7 | 7 | **38** |
| maintenance-first | 7 | 5 | 6 | 10 | 6 | **34** |

## Verdict

**Winner: session-first, by 3 points over people-first.** The margin is real but not wide, and it holds only on two conditions.

1. **The history records.** Session-first reopens the owner's decided "แก้ทุกอย่างเลย" for `research/`, `review/` and `archive/`: header plus body kept, recommended "ใช่" (`design-session-first.md:1577-1585`). The owner already answered this, so it should go to him once, as a cost trade-off, not as a fresh question. If he says no, the design's own fallback must run: four rewrite batches, per-fact ledger rows, and the `ids` and `cited` checks (`:1581-1585`). I deduct for the re-ask on (b) and do not call it fatal, because the design asks openly and its fallback works. Maintenance-first does the same thing and gets the same deduction.
2. **The grafts listed below.** People-first's three answer/plan/go modes, the corrections log in git with praise recorded, the owner reading the Thai documents before landing, and the people walk-through. Maintenance-first's pinned ledger subset and its memory re-snapshot at landing. Session-first wins on fidelity, cost and care with approvals. People-first is closer to what the owner actually complained about. The best result is session-first's skeleton carrying people-first's habits.

---

## session-first

### (a) The five root causes: 8

| Root cause | How the design answers it |
|---|---|
| 1. Rigid procedures for thinking work | `design-talk` has no fixed form, no character cap and no "OpenClaw first" (`:743-780`). The old rules are kept in RULES.md under "considered and not made", with reasons (`:196-202`). The bridge rules stay exact and separate (`:510-521`). |
| 2. No real people or use cases | It writes PEOPLE.md: every line tagged `[E]`, `[I]` or `[? Qn]`, four ordinary days and 20 scenarios (`:400-444`). The start text says "Start from the real people" (`:525`). `design-talk` step 5 names people and scenarios (`:761`). The people habit stops there: it does not reach `root-cause`, the audit or the web conventions. |
| 3. No plan step | The always-on line asks for numbered rounds with "ใช่" and "พอ ทำเลย" (`:524`). The output style reads the owner's mode words (`:589-592`). `design-talk` covers the rest (`:766-770`). |
| 4. Corrections turned into narrow rules | It sets a bar: a real failure, a fit with a principle, not already covered (`:921-936`). It adds a corrections log and a rejected-rules list. Weak spot: the log `corrections.md` lives in memory, outside git (`:908-917`), so ANKIDUN's sessions never see it, as the design admits (`:917`). |
| 5. History-filled start context | HANDOFF becomes one screen, printed by the hook above a marker, at most 3,500 characters with a test (`:105-133`, `:636-639`). History goes to VERSIONS. Lines marked `(สด)` must be re-checked live (`:109-110`). |

The design loses one point because its ledger test keeps every anchor until the v0.7 audit (`:1330-1333`). That freezes field wording for weeks, which is the complaint about rigid documents in another form. People-first saw this risk (`design-people-first.md:991`).

### (b) Owner decisions and words: 8

**What it honours:**
- **All 12 first-review decisions and all 9 of round 2.** The with/without test runs at exactly the approved scale: 3 past prompts × 2 = 6 runs, plus the owner's blind read (`:789-801`).
- **Owner words:** the old HANDOFF §2 rules are kept verbatim, with rules 10, 12 and 14 updated per decision 6 (`:192-195`).
- **Approvals:** it asks before spending quota the approvals did not cover, the one dry run (`:967`, `:1592-1596`).
- **The bot:** `bot/CLAUDE.md` and the round steps keep their behaviour exactly, and the existing tests are the proof (`:948`). Style stays word for word because it is ANKIDUN's area (`:956`).
- **One small behaviour change:** the workspace templates gain bridge lines (`:991-992`), with new test asserts (`:1358`). This is not fatal, because it affects only workspaces created later, and none exist besides `coordinator` (`:998`). People-first makes the same change (`design-people-first.md:614`). Maintenance-first records the gap instead of changing the templates (`design-maintenance-first.md:671`).
- **The open questions:** answers are not invented. The bot text "a two-developer game project" becomes neutral, tagged `[? Q10]` (`:963`). Phone use stays `[? Q13]` (`:415`).
- **Language:** Thai for every document the owner reads, including PRODUCTION-CHECK, LOCAL-RUN, ADRs and both progress specs (`:79`, `:310-331`).
- **Folder `CLAUDE.md` files:** they are allowed under round-2 decision 5. A nested `CLAUDE.md` in a developer-only folder never reaches the bot (`standard.md:120`).

**Deduction:** the records re-ask (Verdict, condition 1).

### (c) The owner can follow it: 7

**What helps:**
- The documents the owner reads are in Thai and kept short. HANDOFF has one line per person and stable `W-nn` IDs (`:118-121`).
- ROADMAP opens with "ใครทำอะไรได้วันนี้" (`:147`). FEATURES folds in, so there is one less document to read.
- The ledger has a Thai summary mode (`:1316`).

**What hurts:**
- No step has the owner read the new Thai documents before landing.
- The owner questions are written in technical English ("skillOverrides", "v0.7 release audit"; `:1573-1598`), so the orchestrator must translate them.
- The table of numbers that code cites sits at the foot of HANDOFF, an owner document. It is below the print marker, so sessions are not charged for it.

### (d) Keeps every fact: 9

**What the ledger holds:**
- Line coverage of every old file, against the base commit (`:1311`).
- Anchors, with a weak-anchor stoplist (`:1297`).
- An `ids` check: finding IDs, commit hashes and owner quotes per file must survive (`:1313`).
- A `cited` check (`:1314`) and memory sha256 hashes (`:1230`).
- `snapshot` and `pc-only` fates (`:1269-1270`).
- Record bodies kept word for word (`:450-461`).
- A meaning audit of 60 sampled rows (`:1500`).

**Gaps:**
- Repository files edited on develop during the rework are merged, not re-extracted (`:1535`).
- A memory note created after the base snapshot has no explicit path.

### (e) Quota per session: 9

It has the smallest always-on load of the three. The four skill descriptions total 1,434 characters (`:741`). Printing HANDOFF saves a tool call, and the tail that code cites is not printed. The full numbers are in the load table below.

---

## people-first

### (a) The five root causes: 9

| Root cause | How the design answers it |
|---|---|
| 1. Rigid procedures for thinking work | "Why no new form": it explicitly refuses a mandatory people checklist (`:44`). `design-talk` gives "one default per step, no fixed output form" (`:445`). |
| 2. No real people or use cases | The strongest of the three. The start text says to name the person and walk their day before building and again before calling work done (`:302`). PEOPLE §6 states people principles with sources (`:171-181`). `root-cause` reproduces the symptom as the person saw it (`:499`). The release audit adds a people walk-through (`:519`). `settings-app/web/CLAUDE.md` says who opens the pages (`:274`). |
| 3. No plan step | A three-mode table, answer / plan / go, built from the owner's own words, "ถามเชยๆ" included (`:34-42`). It is repeated in the always-on text (`:301`). Go mode keeps non-blocking decisions for the final report, which answers the one complaint about the number of questions (`:40`). |
| 4. Corrections turned into narrow rules | `docs/FEEDBACK.md`, in git, seeded with the 97 owner rows and S1-S8 (`:254`). Praise is logged as "keep doing" (`:562`). A four-way gate decides what each row becomes (`:565-570`). It sets a measured target: no new feedback memory notes (`:575`). |
| 5. History-filled start context | One-screen HANDOFF that lists the live-check commands and a dated snapshot (`:190-206`). |

**Risks:**
- The habit "walk one ordinary day" before every build could become a ritual on tiny changes.
- `handoff` stays a model-invoked skill (`:481-495`), so the stop routine still depends on triggering.
- `explain-again` repeats the output style (`:501-503`, `:353`).

### (b) Owner decisions and words: 7

**What it honours:**
- It is the only design that carries out the records decision as given: "body rewritten fresh with every fact, ID and cited heading kept" (`:273`).
- It asks before the dry run and the quiet check (`:598`, `:1188`).
- The owner reads the Thai documents before landing (`:1146`).

**Deductions:**
- **The test plan exceeds first-review decision 10**, which approved three past questions, once. People-first runs 5 cases × 2 = 10 runs with a blind comparator (`:1073-1084`), and adds a trigger check of 10 + 10 prompts across all seven skills (`:430-431`, `:1086-1092`).
- **It invents answers to open questions in text that is always on** (brief item 5):
  - the output style says the owners read "sometimes on a phone, often between other work" (`:343`), while `users.md:198,298` marks phone use unverified;
  - the start text and `bot/CLAUDE.md` call the team "small" (`:296`, `:590`), and team size is open question 10.
- **It changes the bot's Style section** (no tables, refusal wording, "การ์ดในเกม"; `:594`). That is new behaviour reaching Discord members, with no design talk for it, in ANKIDUN's persona area.
- **PRODUCTION-CHECK, the list of checks a person must do, is written in English** (`:103`), against round-2 decision 6.

### (c) The owner can follow it: 8

**What helps:**
- The owner reviews HANDOFF, PEOPLE, ROADMAP and FEATURES in Thai before landing (`:1146`).
- A three-line "What the creator does" list (`:1169-1174`).
- Owner questions are concrete and about people, each with "➡️ แนะนำ" (`:1186-1190`). Examples: whether people who are not allowed get a reply, and naming members by role.
- PEOPLE tags are in Thai.

**What hurts:**
- PRODUCTION-CHECK is in English.
- One more owner document than session-first, because FEATURES stays separate.

### (d) Keeps every fact: 7

**What helps:**
- Line coverage of every old file.
- Owner-words rows can never be dropped, and the checker enforces it (`:911`).
- Auto-extracted tokens: quotes, IDs, hashes, paths, ROADMAP numbers. The rework folder is excluded from the search, so the check cannot pass vacuously (`:932-945`).
- A drift gate for documents and memory changed during the rework (`:1041`).
- FEEDBACK keeps every incident as evidence.

**What hurts:**
- It rewrites about 950 KB of records in fresh prose, where loss is most likely.
- It has no sampled check of meaning: §10.4 checks presence only (`:1094-1096`, `:1124`).
- It gives no cost estimate for the record rewrite.

### (e) Quota per session: 7

It has more skills than session-first (seven, about 3,000 characters of descriptions; `:420`). `MEMORY.md` repeats the hard rules (`:542-547`), although that pays its way for subagents, which get `MEMORY.md` but not the start text. HANDOFF is read at start. The people walk-throughs add work to each change.

---

## maintenance-first

### (a) The five root causes: 7

| Root cause | How the design answers it |
|---|---|
| 1. Rigid procedures for thinking work | `design-talk` has no fixed form (`:466-484`). But the design brings a new layer of rules for writing: a header comment on every document (`:72-88`), a live-state regex, a count guard and mirror tests (`:1003-1009`). The live-state regex (`บอต(ปิด\|เปิด)อยู่`, "bot is on/off") also runs over PEOPLE and README. It could fail an honest scenario line that says "บอตปิดอยู่", which pushes writers into awkward wording. |
| 2. No real people or use cases | PEOPLE.md is present (`:110-118`), but the people principle is one line in the start text (P3, `:331`). Outside `design-talk` step 3 (`:476`), people appear nowhere else. |
| 3. No plan step | P2 and "HOW WORK GOES" (`:306`, `:330`). The output style handles "ถามเชยๆ" (`:394`). |
| 4. Corrections turned into narrow rules | A clear routing: mechanical mistakes become a test, judgment mistakes sharpen a P-line, and rejected rules are listed (`:638-647`). Memory holds no rules (`:594`). |
| 5. History-filled start context | The strongest answer: state comes from a command, `bun run status` (`:426-445`), and HANDOFF holds one dated snapshot line. |

### (b) Owner decisions and words: 5

**What it honours:**
- The B-rules carry the owner's words verbatim, including "Bot Token และ Client ID" and "ห้ามข้ามระบบความปลอดภัย" (`:314-326`).
- ADRs are rewritten with dates frozen (`:220-234`).

**Deductions:**
- **The same records re-ask as session-first** (`:31`, `:1241`).
- **Owner-read documents in English:**
  - PRODUCTION-CHECK is declared "Reader: AI and owner, English" (`:135`), which breaks round-2 decision 6;
  - HANDOFF-progress-settings is weaker evidence: it is declared AI-only, but it frames the creator's §2 words in English (`:160`).
- **The landing breaks round-2 decision 2**: there is no bot restart triggered by the creator (Fatal flaws, item 1).
- **It runs the progress dry run without asking** (`:665`, `:1123`). Session-first and people-first both ask first.
- **It keeps "a two-developer game project" in `bot/CLAUDE.md`** (`:657`). That claim may be false while open question 10 is unanswered.

### (c) The owner can follow it: 6

**What helps:**
- A Thai ledger `REPORT.md` that the owner reads before deletion (`:888`).
- Clear owner questions (`:1241-1244`).

**What hurts:**
- HANDOFF, the owner's main page, carries a raw `<!-- doc … -->` header and a table of about 17 rows of `§2.N` tokens that code cites (`:108`). That is clutter against the owner's "less text" wish.
- `bun run status` serves sessions, not the owner.
- Several documents the owner uses are in English.

### (d) Keeps every fact: 10

The best of the three.
- **Inputs:** all 183 are enumerated, with a row per file (`:695`).
- **Records:** a subsequence test proves record bodies did not change (`:919`).
- **Memory:** a snapshot and manifest, and notes changed or added after the snapshot are re-extracted at landing (`:921`, `:1211`).
- **Citations:** `cited.ts` finds every citation (`:972-988`), and `retired.json` maps every gone path (`:887`).
- **After landing:** a pinned subset stays under test: quotes, B-rules, decisions, IDs and cited anchors (`:969`).
- **Meaning:** a 10% sample, at least 150 rows (`:1176`).

### (e) Quota per session: 6

It has the largest always-on load. The start text is 7,723 characters, measured, against an 8,000 cap. Together with git output that is about 9,000 characters, close to the 10,000 limit at which Claude Code replaces the whole output with a 2,000-character preview (`:340`). HANDOFF can reach 8 KB and holds its table of cited numbers inside the part read at start. Every edit adds work: the header, the index regeneration, pinned rows and the regex guards. Against that, the status command removes the cost of acting on a stale "the bot is off".

---

## Per-session load (criterion e only)

| Item | session-first | people-first | maintenance-first |
|---|---|---|---|
| Start text | 5,575 chars, measured (`:498`) | 5,824 measured (`:290`) | 7,723 measured (`:340`) |
| HANDOFF read at start | printed above the marker, ≤ 3,500, target with test (`:101`) | read by the session, ≤ 5,000 / 60 lines, target (`:74`) | read at start, ≤ 60 lines plus its old-numbers table, ≤ 8 KB, target (`:102`) |
| Code-cited numbers table | HANDOFF tail below the print marker, not printed | one line in HANDOFF; alias table in RULES (pointer) | inside HANDOFF, read at start |
| Output style | 2,217 measured (`:566`) | about 2,400, my estimate from the draft | about 1,800, my estimate from the draft |
| Skill descriptions | 4 skills, 1,434 measured (`:741`) | 7 skills, about 3,000 (`:420`) | 6 skills, about 2,100, my estimate |
| `MEMORY.md` | ≤ 12 lines, about 600 | < 25 lines, hard rules repeated, about 1,200 | about 700 |
| **Rough total, characters** | **≈ 12,700** | **≈ 17,400** | **≈ 20,300** |

One-off costs are judged under (b), not here: the record rewrite, the extra eval runs and an unasked dry run.

---

## Cross-checks

- **The deploy does not restart the bot.**
  - `tests/restart-check.ps1:21-23`: "It never starts the bot (boot would, when autoStartBot is on, and DM the owners)". At `:67` it asserts "no new DM to any owner".
  - `docs/TESTING.md:46` says the same.
  - Session-first (`:1546-1547`) and people-first (`:1157-1158`) get this right. Maintenance-first (`:1212`) gets it wrong.
- **Bridge rule coverage** (`rules.md:375-412`):
  - **Session-first** has R1-R11 in the start text. Rules 11 and 12 bind the bot and live in its files, and R11 (`:521`) still makes those files change on the owner's word.
  - **People-first** folds rules into ranges ("B6-B7", "B10-B13", `:315`, `:318`). B10 is compressed, and its parts survive only partly, in B4. Every reason lives in RULES.md.
  - **Maintenance-first** has all of B1-B13 with a "Why" each, and adds B13, "bot files land between rounds", as a new standing rule (`:326`). The design flags that extension itself (`:1237`).
- **The `env` key slip.** People-first (`:397-398`) and maintenance-first (`:420`) add `CLAUDE_CODE_DISABLE_AUTO_MEMORY` to `env`. That breaks `permissions.test.ts:99,113,157`, which assert `env` with `toEqual`, and neither plans that test change. Session-first noticed this and used only the settings key (`:682`). A test run would catch it; it is not fatal.
- **Graphify.** All three stop blocking document reads, per decision 12. People-first's plain non-strict hook (`:379`) is the simplest. The other two keep strict mode for code with `if` filters. Whether those match paths in subfolders is unverified, and session-first says so (`:673`).

---

## Best ideas to graft into the winner

**From people-first:**
1. The three-mode table (answer / plan / go), with go mode keeping non-blocking decisions for the final report, in the always-on text (`:34-42`, `:301`).
2. `docs/FEEDBACK.md` in git, seeded with the owner-voice rows, with praise logged as "keep doing" (`:254`, `:557-575`). It replaces session-first's off-git `corrections.md`.
3. The hard rules, one line each, in `MEMORY.md` for subagents, which get `MEMORY.md` but not the start text (`:542-547`; `critic.md:82-84`).
4. Walk the person's case "on the real thing, as that person sees it" in three places: the work loop, `root-cause` step 1 and the release audit (`:302`, `:499`, `:519`).
5. The owner reads the Thai HANDOFF, PEOPLE and ROADMAP in one message before landing, plus a three-line "What the creator does" list (`:1146`, `:1169-1174`).
6. A drift gate for old documents edited on develop during the rework (`:1041`), and the zero-lift rule for `design-talk` (`:1084`).
7. Owner questions 2 and 5 (`:1187`, `:1190`). Question 2: ask rules so a session's `discord-bot.ps1 start`, `stop` and `restart` always prompt the owner. Question 5: describe members by role in PEOPLE.md.
8. `settings-app/web/CLAUDE.md` names who opens these pages and on what (`:274`).

**From maintenance-first:**
1. After landing, keep only a pinned ledger subset under test: quotes, hard rules, decisions, IDs and cited anchors (`:969`). It replaces session-first's full-ledger freeze until v0.7.
2. The subsequence test for record bodies (`:919`).
3. The memory snapshot and manifest, with re-extraction at landing of notes added or changed after the snapshot (`:921`, `:1211`).
4. `cited.ts` and `retired.json` (`:972-988`, `:887`).
5. Prefixed IDs that are never reused, `W`, `G`, `T` and `N`, with a uniqueness test (`:20`, `:1005`).
6. A meaning sample of 10%, at least 150 rows, instead of 60 (`:1176`).
7. One "Why" clause with the owner's words on each hard-rule line of the start text (`:314-326`).
8. A deny rule `Edit(/bot/.claude/settings.json)`, as an owner question (`:409`).

**Do not graft:**
- the live-state regex over PEOPLE and README;
- header comments on every document;
- the count guards.

They add strict rules to documents, which is the owner's complaint.

---

## Fatal flaws

1. **maintenance-first: the landing has no bot restart by the creator.**
   - §11.2 step 5 (`:1212`) says `tests\detached.ps1 tests\restart-check.ps1` restarts the bot, loads the new `bot/CLAUDE.md` and "DMs both owners". The script "never starts the bot" and asserts "no new DM" (`tests/restart-check.ps1:21-23`, `:67`).
   - So `bot/CLAUDE.md`, auto memory off and the hidden root skills never take effect, and step 7's `/memory` and `/context` check reads the old state.
   - Round-2 decision 2 requires a bot restart that the creator triggers. Step 5 also lets "the session on his explicit word" run it.
   - Fatal until a stop and start by the creator is added.
2. **people-first: its tests spend quota the owner did not approve.** First-review decision 10 approved three past questions, once. People-first runs 5 cases × 2 with a blind comparator (`:1073-1084`) and a 20-prompt trigger check across all seven skills (`:1086-1092`).
3. **people-first: it invents answers the owner has not given, in text every session or the bot reads.**
   - The output style says "sometimes on a phone, often between other work" (`:343`).
   - The start text and `bot/CLAUDE.md` call the team "small" (`:296`, `:590`).
   - Phone use and team size are open owner questions (brief item 5; `users.md:198,298`).
4. **people-first: it changes how the bot answers people with no design talk for that change.** It rewrites `bot/CLAUDE.md` Style with new behaviour (no tables, refusal wording, "การ์ดในเกม"; `:594`), in ANKIDUN's persona area. As built, this reaches Discord members. The fix is to keep Style word for word, as session-first does (`design-session-first.md:956`), and to take the change to a design talk.

**Not fatal, but each must be handled before building:**
- **The records re-ask, in session-first and maintenance-first.** Both put the owner's decided "แก้ทุกอย่างเลย" back to him, with an executable fallback (`design-session-first.md:1577-1585`; `design-maintenance-first.md:1241`). Ask once, as a cost trade-off, and run the fallback on a "no".
- **PRODUCTION-CHECK in English, in people-first and maintenance-first.** This is the list of checks a person, usually the owner, must do. People-first lists it among the English documents with reader "AI + owner" (`design-people-first.md:103`). Maintenance-first declares it "Reader: AI and owner, English" (`design-maintenance-first.md:135`). Both break round-2 decision 6, and a language switch fixes it. Session-first writes it in Thai (`design-session-first.md:317`).
- **Session-first's full-ledger freeze until v0.7** (`:1330-1333`). Replace it with the pinned subset.
- **The `env` key slip** in people-first and maintenance-first, covered under Cross-checks.
