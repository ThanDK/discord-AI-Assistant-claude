# Design: a people-first rework of every document (2026-11-12)

One of the team's designs for the from-the-root rework. Angle: **people first**. Real people, their real everyday cases, quality of life and a plan the owner agreed come before building, in every kind of work, and the AI is steered by principles and facts rather than by forms.

- **Status:** proposal. Nothing here is written into the tree yet. Where it rests on a finding, the fact-base report and line are cited as `report.md:line`.
- **Inputs read in full:** the 12 fact-base reports in this folder and `docs/research/docs-rework-review-2026-11-12.md`. The current `.claude/hooks/session-start.txt`, `.claude/settings.json`, the 8 skills, `bot/CLAUDE.md`, `tests/tools/docs.test.ts`, `tests/tools/claude-settings.test.ts`, the phrase checks of `tests/settings/progress-steps.test.ts`, `tests/settings/worker-kit.test.ts`, `applyLockdown` in `settings-app/lib/store.ts`, the templates in `settings-app/lib/workspaces.ts`, and mattpocock `grilling`, `prototype` and `SCOPE.md`.
- **Checks run for this design (read-only):** `git ls-files` of every document and instruction file; a listing of the 32 memory notes; greps of code and tests for cited document paths and anchors; `grep -a -c` on the local Claude Code 2.1.302 binary for `skillOverrides` (21), `autoMemoryEnabled` (8), `CLAUDE_CODE_DISABLE_AUTO_MEMORY` (4) and `keep-coding-instructions` (5); `.github/workflows/ci.yml` checkout depth. Besides this file, one temporary file was written to measure the start-text draft (`/tmp/ss.txt` in Git Bash) and deleted straight after. Nothing reached Discord.

Owner words are quoted verbatim in Thai. "The creator" means ThanDK; "owner" means everyone in the owners list (round 2 decision 8).

---

## 0. The design on one page

**The complaint this answers** (`owner-voice.md:156`): "ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้เช่น หลักการคิด quality of life หรือ หลักการออกแบบ case ที่ user จริงใช้ไม่เคยคิดได้ เลยไม่เคยมีแผน และทำให้งานออกมาต้องสั่งใหม่จนทำให้เปลืองโควต้า".

**What the evidence says is wrong**
- The owner asked to think of real users and their cases about a dozen times in 8 days, and no memory note or skill line carries it (`owner-voice.md:182-184`; `users.md:57`).
- The owner asked to talk, plan or check understanding first at least 13 times on five days. No instruction file asks for that, and ADR-012:94 forbids rounds of questions on a claim no owner quote supports (`owner-voice.md:173-180`, `:332-334`; `critic.md:141`).
- Three design conversations got the five-row verdict form, and the owner replied "มันดูแปลก ... เหมือนเราเข้าใจไม่ตรงกัน" (`owner-voice.md:330`).
- Of about 112 questions the AI asked at wrap-up, about 6 asked what the owner wanted (`owner-voice.md:328`).
- No document says who uses the system day to day. Other server members are read by rounds but cannot be heard (`users.md:44-58`, `:80`).

**The shape**

| Layer | What it holds | Where | When it is read |
|---|---|---|---|
| Always-on | Facts about who uses this, the three working modes, plan-before-build, people-first, the hard rules in one line each | SessionStart text + project output style | Every dev session, every request (`standard.md:132-140`) |
| BRIDGE | The 13 exact rules with reason, enforcement and old rule numbers | `docs/RULES.md` | By pointer from the always-on text |
| FIELD | Principles with reasons and direction; the work loop; how a correction becomes (or does not become) a rule | `docs/WORKING.md`; the skills | At the start of a task that changes something; by skill |
| People | Who uses the system, their doors and devices, their ordinary day, what annoys them, what is evidenced and what is not | `docs/PEOPLE.md` (new, Thai) | Every design talk, every change people will see, before calling such work done |
| RECORDS | ADRs, VERSIONS, research, review, archive, the feedback log | their files | Never at session start; by pointer when the topic comes up |

**Three working modes, signalled by the owner** (the core people-first mechanism; `owner-voice.md:218-221`, `:270`, `:299`, `:338-344`)

| The owner says | Mode | What the AI does |
|---|---|---|
| "ถามเชยๆ", "อันนี้ถาม", a plain question | Answer | Answers. Changes nothing. Said three times, never recorded (`owner-voice.md:270`) |
| "คุยก่อน", "วางแผนก่อน", "คิดว่าไง", "เสนอมาก่อน", "ลองเสนอไอเดีย", or a new feature or design choice with no signal | Plan | Calls the `design-talk` skill: goal restated, people and cases, prior art, options, rounds of numbered questions with a recommendation each, a plan the owner agrees. Builds nothing yet |
| "ทำเลย", "จัดการเลย", "พอ ทำเลย", "เริ่มทำจนสำเร็จเลย" | Go | Carries the agreed plan to the end. Asks only what blocks. Decisions that can wait go to the final report, which was the one complaint about volume (`owner-voice.md:296`, `:299`) |

A bug report or a small exact command goes straight to work with a one-line restatement of what was understood. The owner can switch modes at any moment, as on 2026-11-10 at 10:25 and 10:28 (`owner-voice.md:221`).

**Why no new form.** The old failure was a form (the five rows, the 1,500-character cap). A mandatory "people checklist" would be the same failure with new labels (`owner-voice.md:194-196`; `standard.md:301-302`). People-first is carried by facts (PEOPLE.md), a habit stated in the always-on text (name the person, walk their ordinary day), and tests that grade substance: a real person or case named, decisions asked rather than facts (§3, §10).

---

## 1. The new tree

Legend. **Reader:** owner = the owners, in Thai; AI = an AI session, in English; bot = the Discord bot's session; worker = a developer's own Claude Code running the worker kit. **When:** always = every request; start = SessionStart and after compaction; pointer = opened when doing the named thing; never = record, opened only to look something up. **Layer:** BRIDGE, FIELD, PEOPLE (a FIELD document of facts about people), RECORD.

Language rule (round 2 decision 6): documents the owner reads are Thai; instructions only an AI reads are English, with the owner's words kept verbatim in Thai. ADRs and the history records stay Thai, because they are records of owner decisions in owner words, not instructions.

### 1.1 Always-on and Claude configuration

| Path | Reader | When | Layer | Purpose | Size target | Outline |
|---|---|---|---|---|---|---|
| `.claude/hooks/session-start.txt` (rewritten) | AI | start (startup, resume, clear, compact) | BRIDGE + FIELD facts | Who uses this, the modes, people-first, hard rules B1-B13 in one line each, where to look | about 5,800 characters (test cap 6,500; Claude Code swaps output over 10,000 for a file path, `standard.md:122`) | full draft in §2.1 |
| `.claude/output-styles/plain-thai.md` (new) | AI | always | FIELD (voice) | Plain Thai, the first line answers, as long as understanding needs, no Insight boxes, the question-round format | under 60 lines | full draft in §2.2 |
| `.claude/settings.json` (edited) | Claude Code | always | config | Selects the output style; Graphify read hook advises instead of blocking | — | exact diff in §2.3 |
| `.claude/skills/design-talk/` (new; replaces `best-practice-first`) | AI | pointer: plan mode | FIELD | The planning conversation: people, prior art, options, rounds, prototypes, an agreed plan | SKILL.md under 200 lines; `PROTOTYPE.md` under 80 | §3.1 |
| `.claude/skills/handoff/` (new; replaces `project-handoff`) | AI | pointer: before stopping, context low, "สรุป" | FIELD | Stop routine and owner summaries | under 80 lines | §3.2 |
| `.claude/skills/root-cause/SKILL.md` (rewritten) | AI | pointer: bug, slowness | FIELD | Reproduce the symptom the person saw, then the diagnosing method | under 70 lines | §3.3 |
| `.claude/skills/explain-again/SKILL.md` (rewritten) | AI | pointer: asked again, "งง" | FIELD | A different answer, first line first | under 40 lines | §3.4 |
| `.claude/skills/retro/` (new; replaces `session-retro`) | AI | pointer: "ทบทวน", "ทำไมพลาด" | FIELD | Look back; the correction-to-rule gate | under 60 lines | §3.5 |
| `.claude/skills/writing-docs/SKILL.md` (rewritten) | AI | pointer: editing any AI-facing file | FIELD with BRIDGE checklist | The writing standard (layers, freedom levels, language, fresh-reader test, ledger) | under 150 lines | §3.6 |
| `.claude/skills/pre-release-audit/` (rewritten; + `LENSES.md`, `RELEASE.md`) | AI | pointer: release audit | FIELD with BRIDGE steps | One audit per version, alone; lenses; release steps; people walk-through | SKILL.md under 120 lines | §3.7 |
| `.claude/workflows/pre-release-audit.js` (prompts rewritten) | agents | only on the owner's yes | BRIDGE | Agent prompts carry the hard rules themselves | — | §5.6 |

### 1.2 Owner-facing documents (Thai)

| Path | Reader | When | Layer | Purpose | Size target |
|---|---|---|---|---|---|
| `docs/HANDOFF.md` (same path, one screen; PROGRESS merged in) | owner + AI | start (named in SessionStart) | status | What is true now (as commands plus a dated snapshot), next step per person, what waits on an owner (stable IDs), pointers | at most 60 lines and 5,000 characters (test) |
| `docs/PEOPLE.md` (new) | owner + AI | pointer: plan mode, any change people will see, before calling it done | PEOPLE | The real people, doors, devices, ordinary days, annoyances, open facts | under 250 lines |
| `docs/ROADMAP.md` (same path; item numbers kept) | owner + AI | pointer: choosing next work, plan mode | FIELD (plan) | The plan by what each person will get; old item numbers 1.1-2.5 and Stage 3 kept as anchors | under 150 lines |
| `docs/FEATURES.md` (same path) | owner + AI | pointer: "ทำอะไรได้บ้าง", release | status | What each person can do today: works / partly / not yet, with evidence class | under 120 lines |
| `docs/VISION.md` (same path) | owner + AI | pointer: a design that touches the director goal | FIELD | The owner's goal in their words, the billing decision, the principles | under 100 lines |
| `docs/VERSIONS.md` (same path; `toolchain.json:39` cites it) | owner + AI | never (record) | RECORD | The one history home: what changed, when, at whose word, with what result | grows; table of contents at the top |
| `docs/ANKIDUN.md` (same path) | ANKIDUN + AI | pointer: work in his area | status + letter | What changed for him, his open choices, questions only he can answer | under 80 lines |
| `docs/HANDOFF-progress-record.md` (same path; section numbers kept) | owner + AI | pointer: changing `/progress-record` | FIELD (locked spec) | The creator's locked spec, verbatim words, sections 10, 10.1, 10.3, 11, 13 kept (tests cite them) | as needed |
| `docs/HANDOFF-progress-settings.md` (same path; 5.1, 5.2 kept) | owner + AI | pointer: progress settings | FIELD | What was built for the round settings, phase 6 still open, the creator's words | under 120 lines |
| `README.md` (same path) | a person opening the repo | — | front page | What the bot does for whom, setup, commands, pointers | under 200 lines |
| ADR-001 to ADR-013 (same paths) | owner + AI | never (record) | RECORD | Each decision with its reasons and dates, its anchors kept, and a status line | as needed |
| `docs/ADR-014-docs-rework.md` (new) | owner + AI | never (record) | RECORD | This rework: the 12 + 9 decisions, what it supersedes (ADR-012 L94) | under 120 lines |

### 1.3 AI-facing documents (English)

| Path | Reader | When | Layer | Purpose | Size target |
|---|---|---|---|---|---|
| `docs/INDEX.md` (same path) | AI | pointer | index | Every document: who reads it, when, layer; "which file holds what" | under 90 lines |
| `docs/RULES.md` (new) | AI | pointer from SessionStart | BRIDGE | B1-B13 with reason, what holds each, and the old HANDOFF §2 numbers 1-14 as aliases | under 140 lines |
| `docs/WORKING.md` (new) | AI | start of any task that changes something | FIELD | Principles P1-P10 with reasons and direction; the work loop with the people step; sizing the talk to the work; the correction gate; quota habits | under 180 lines |
| `docs/FEEDBACK.md` (new) | AI | pointer: the owner corrects or praises; retro | RECORD (log) | Every correction and praise, verbatim, with what it became: an instance of a principle, a check, a new principle, or nothing (with reason) | table; grows |
| `docs/GLOSSARY.md` (same path) | AI | pointer | FIELD | One word per concept; Thai and English | under 80 lines |
| `docs/TRAPS.md` (same path) | AI | pointer: an error, a first use of a tool | FIELD | 65 live traps grouped by area with a contents list, each with its literal error text; old patterns at the end | under 200 lines |
| `docs/TESTING.md` (same path) | AI | pointer: testing, deploying | BRIDGE (deploy) + FIELD | One row per command: proves, needs, touches anything real, how to read it; deploy order | under 90 lines |
| `docs/SYSTEM-MAP.md` (same path) | AI | pointer: an unfamiliar part, a trust decision | FIELD | Diagram, trust model, data locations, responsibility map, plugin facts and limits | under 160 lines |
| `docs/DEVOPS.md` (same path; cited by `ci.yml`, `checks.ps1`, `work-root.mjs`) | AI | pointer: CI, hooks, dev tools, a new PC | BRIDGE + FIELD | CI, scanning, toolchain floors, hooks, per-PC setup | under 120 lines |
| `docs/DEPENDENCIES.md` (same path) | AI | pointer: adding a dependency | BRIDGE | Vetting records for all three `package.json` files | as needed |
| `docs/GAPS.md` (same path; `docs/gaps/` folded in) | AI | pointer: planning fixes | status | One open list with unique IDs, known limits with reasons, closed items one line each | under 300 lines, contents list |
| `docs/LOCAL-RUN.md` (same path; 13 code comments cite it) | AI | pointer: `bot.claudeConfigDir`, a second bot on a shared token | FIELD | The bot's own Claude Code folder; "test 3" anchor kept for `gateway.ts:119` | under 80 lines |
| `docs/PRODUCTION-CHECK.md` (same path; `progress-steps.test.ts:41` cites G2) | AI + owner | pointer: a real-machine or real-Discord check | FIELD | The checks that need a person or the real PC, with their old IDs (D1, E4, F1-F3, G2, H3, I8); pairs with `tests/no-people-check.ps1` | under 100 lines |

### 1.4 Records (English or Thai as they were; never read at start)

| Path | Fate | Note |
|---|---|---|
| `docs/archive/*.md` (3) | same path, record format | Header: what, when, why kept, what was lifted where. Owner quotes verbatim |
| `docs/research/*.md` (11 older files) | same path, record format | Keep the headings code cites: "Guard policy per workspace", "(c) Workspaces" (`records-history.md:159-166`), "⚠ Findings that change our design" (`:98`) |
| `docs/research/tools-evaluated-2026-11-04.md` (new) | receives `docs/RESEARCH.md` | Plugin issues also go to SYSTEM-MAP (`records-ref.md:321-326`) |
| `docs/research/docs-rework-review-2026-11-12.md`, `docs/research/rework-2026-11-12/*.md` | kept as written | The evidence of this rework, written under the new standard; INDEX names the folder |
| `docs/research/rework-2026-11-12/ledger/` (new) | the fact ledger | §7 |
| `docs/review/**` (15 files besides ANGLES.md) | same path, record format | Finding IDs kept exactly (R-nn, A-n…F-n, SERVER-, SETTINGS-, FRONTEND-, OPS-, security-, ops-, CR-, contracts-, cost-truth-) and the anchor "section 6" of `2026-11-10-audit/REPORT.md` (`tests/*.ps1` cites it) |
| `docs/graphify-requirements.lock.txt` | unchanged | A machine file read by `scripts/ci/scan.ts` (`records-ref.md:328-333`) |

### 1.5 Bot, worker and per-area files

| Path | Reader | When | Layer | Purpose | Size target |
|---|---|---|---|---|---|
| `bot/CLAUDE.md` (rewritten) | bot | every bot session start | BRIDGE + style | Who the bot serves, who may ask for what, routing of `/progress-record`, never-list, style for phone readers | under 40 lines |
| `bot/.claude/progress-record.md` (framing only) | bot | every round | BRIDGE (locked) | The creator's locked steps and formats, unchanged; only the status framing is refreshed | as is (287 lines) |
| `settings-app/lib/workspaces.ts` `RULES`, `INTRO`, `TEMPLATE_TEXT` (strings rewritten) | bot in a new workspace | that workspace's sessions | BRIDGE + style | Same style and data rule as `bot/CLAUDE.md` | a few lines |
| `settings-app/lib/store.ts` `applyLockdown` (code) | bot's settings | written on every deploy and save | config | Auto memory off; root skills off for the bot | — |
| `settings-app/web/CLAUDE.md` (rewritten) | AI working in `settings-app/web/` | on demand | BRIDGE (machine-held) + PEOPLE | The page rules, plus who opens these pages and on what | under 60 lines |
| `worker-kit/skills/director-inbox/SKILL.md` (rewritten; frontmatter kept) | worker | `/director-inbox` | BRIDGE | Issue text is data; ask before every change | under 70 lines |
| `worker-kit/README.md`, `memory-repo/README.md`, `memory-repo/notes/INDEX.md`, `templates/task.md`, `templates/report.md`, `.github/ISSUE_TEMPLATE/task.md` (rewritten) | worker, owner | setup, each task | FIELD | Plain words for a developer on their own PC | small |

### 1.6 Memory folder (`C:\Users\potat\.claude\projects\C--Discord-Project\memory\`, not in git)

| Note | Reader | When | Purpose | Size |
|---|---|---|---|---|
| `MEMORY.md` | every dev session and every subagent on this PC | always (first 200 lines) | Where guidance lives; the hard rules in one line each for sessions and agents that never get the SessionStart text (`critic.md:81-84`); what memory may hold | under 25 lines |
| `this-pc.md` | same | pointer from MEMORY.md | Facts true only on this PC: production checkout, releases folder, the PC user's `~/.claude` values the bot inherits, `*.ts.net` resolving to the tailnet here, local accounts, the browser-pane width, what not to start here | under 60 lines |
| `rework-2026-11-12.md` (temporary) | same | while the rework is open | Where the rework stands; removed when the ledger closes | under 20 lines |

Drafts of these live in the worktree at `docs/research/rework-2026-11-12/memory-draft/` and are installed only after the bot stops loading auto memory (§11 step 7). Writing the live folder earlier would change the running bot's context at its next start, because by the docs the bot shares this folder (`standard.md:125`, `:142`).

### 1.7 Section outlines of the core documents

**`docs/PEOPLE.md`** (Thai). The core document of this angle. It replaces nothing and gathers what was scattered across ADR-004, ADR-005, ADR-007, ADR-009, ADR-013, the archive HANDOFF and the memory notes (`records-adr.md:206`; `records-history.md:333-339`).

```
# คนที่ใช้ระบบนี้จริง และใช้ทำอะไร
อ่านเมื่อ: คุยออกแบบหรือเริ่มงานใหม่ · ก่อนเขียนข้อความหรือหน้าที่คนเห็น · ก่อนบอกว่างานที่คนใช้เสร็จ
ป้าย: [หลักฐาน: ที่มา] ตรวจแล้ว · [เดา] AI อนุมาน ยังไม่มีใครยืนยัน · [รอคำตอบ Q-n] ถามผู้สร้างแล้ว ยังไม่ตอบ
ตรวจล่าสุด: <วันที่> ด้วย bot.config.json (owners), bot/roles.json, จำนวนใน access.json

1. ใครเข้าถึงระบบได้วันนี้          one table: group · what they can do · door · source (users.md §0, features.md §1)
   - owner 2 คน · คนที่ "ถูกอ่านแต่ไม่ถูกได้ยิน" · คนแปลกหน้าที่ DM · คนบนอินเทอร์เน็ต (เห็นแค่หน้า login) · worker (ยังไม่มี)
2. แต่ละคน
   2.1 ผู้สร้าง        role Admin · doors (Funnel + Discord login, settings.cmd, browser pane ~890 px, DM, room …633)
                       · how technical, how they write · what they want (director; one place for game stage; reports for coder and non-coder)
                       · มือถือหรือคอม [รอคำตอบ Q-4]
   2.2 ANKIDUN         role Owner, equal developer · what his decisions show · cannot complete a round unless Owner gets the git group
                       · day-to-day use [รอคำตอบ Q-4] [เดา: no use seen after 2026-11-10]
   2.3 สมาชิกคนอื่นในเซิร์ฟเวอร์ IT LEARNING   [รอคำตอบ Q-1] what is known: they post art in share-zone (second-hand), the room …633 history
   2.4 คนแปลกหน้าที่ขอคุย   what they see (Thai card, code, 1 hour), what is missing (what to do while waiting; reply on refusal) [เดา]
   2.5 worker            planned; never used (no reports/ folder)
   2.6 บัญชีทดสอบ 667670291333382145   test account, back in roles.json as dev
3. เกมและทีม        [รอคำตอบ Q-2 เกมแบบไหน ขั้นไหน] [รอคำตอบ Q-3 ห้องที่มีงานจริง]
                    what is known: six stages agreed, asset examples (monster, characters, cards, backgrounds), repo name NEJGameStudio/prototype-game (private)
4. วันธรรมดาของแต่ละคน      S-01 … S-20, each one block:
   ชื่อ · ใคร · ที่ไหน/อุปกรณ์ · อยากได้อะไร · ทำอะไรได้วันนี้ · อะไรกวนใจ · สถานะ [เกิดแล้ว <วันที่> / สร้างแล้วยังไม่ได้ใช้ / แผน / เดา] · ที่มา
   seeds: users.md:143-200 (20 scenarios), owner-voice.md §1 rows 16, 28, 42, 44, 45, 52, 82, 85, 92, 93
5. สิ่งที่กวนใจ
   5.1 กับตัวระบบ (17 rows, users.md:202-224) · status of each
   5.2 ที่น่าจะเจอแต่ยังไม่มีใครบอก (users.md:242-252) [เดา]
   5.3 สามอย่างที่กวนใจที่สุดตอนนี้ [รอคำตอบ Q-5]
   (problems with working through the AI live in docs/WORKING.md and docs/FEEDBACK.md, kept apart on purpose: users.md:228)
6. หลักที่ใช้กับคน (every change people see)      each line: the principle · why · source
   - คนในห้องต้องรู้ว่าบอตกำลังอ่าน (ADR-004 L88, L167, L221)
   - ข้อความใน Discord อ่านรู้เรื่องบนมือถือ: บรรทัดธรรมดา ไม่มีตาราง ไม่พึ่ง embed (ADR-004 L49; HANDOFF-progress-record :294)
   - รายงานต้องเข้าใจได้ทั้ง coder และ non coder (creator, 2026-11-10)
   - ช่องบนหน้าเว็บมีได้เมื่อ owner ต้องตัดสินใจเองในการใช้งานปกติ (ADR-002 L136-138; tests/settings/settings-fields.test.ts:72-74)
   - ขนาดที่ตรวจต้องรวมขนาดที่ owner ใช้จริง (ADR-009 L27)
   - หาที่ตั้งค่าเองได้โดยไม่ต้องถาม (2026-11-12 07:45 "จะตั้งค่า progress record ที่ไหน")
   - ไม่มีใครมาลองให้: ทุกกรณีที่ต้องใช้คนมีตัวแทนอัตโนมัติ (2026-11-10 "เยอะเกินเทสเอง")
   - โควตาเป็นของร่วม (VISION:119)
   - "การ์ด" สองความหมาย: กล่องบนหน้าเว็บ / การ์ดในเกม (users.md:248)
   - คนที่ไม่ได้รับสิทธิ์ตอนนี้ไม่ได้คำตอบเลย [ข้อตัดสินใจของ owner ที่ยังเปิด; ดู §12 Q4 ของการออกแบบนี้]
7. คำถามที่รอผู้สร้าง           Q-1 … Q-6, each: the question · the choices · where the answer lands (which section, which marker changes)
8. วิธีอัปเดตไฟล์นี้             an owner answer moves [รอคำตอบ] to [หลักฐาน: คำผู้สร้าง <วันที่>]
                               · an owner report from real use adds or updates a scenario with its date
                               · [เดา] becomes [หลักฐาน] only with a source · members are described by role, not name (§12 Q5)
```

The open facts slot in as Q-1 to Q-6 (round 2 questions 10-14 and the Opus switch, `questions-round-2.md:23-35`): Q-1 who else is in the server and works on the game (lands in 2.3 and 3); Q-2 what the game is and its stage (3); Q-3 which rooms carry real work (3, and scenario S-02); Q-4 phone or PC and Discord or settings page, per person (2.1, 2.2, 2.3); Q-5 the three daily annoyances (5.3); Q-6 whether the 07:46 switch of the round model to Opus was intended (2.1 and HANDOFF waiting list, since it costs about twice the quota, `state.md:112`). Until answered, every line that depends on them carries [รอคำตอบ Q-n], and no AI fills them in (`users.md:270`).

**`docs/HANDOFF.md`** (Thai, at most 60 lines). From `state.md:321-349` and `records-state.md:579-620`.

```
# ส่งต่องาน · ตรวจล่าสุด <วันเวลา>
อ่านก่อนทุกอย่างตอนเริ่ม session · บรรทัดที่มี (สด) เปลี่ยนได้ทุกเมื่อ: ตรวจด้วยคำสั่งข้างล่างก่อนเชื่อ

## ตรวจของจริง (คำสั่ง)        5 commands: discord-bot.ps1 state · /health · newest DiscordBotReleases folder
                                · git fetch; git log --oneline origin/main..develop (local main is stale on this PC) · gh run list --branch main
## ตอนนี้ (ภาพ ณ <วันเวลา>)     at most 10 lines, each one fact, no commit narratives
## ถัดไป                       one line per person: ผู้สร้าง · ANKIDUN · AI session (the next ROADMAP item or plan)
## รอ owner ตัดสิน             W-01 … stable IDs, one line each, with a recommendation; never renumbered, closed ones removed
## งานที่ค้างกลางทาง            only while something is half done (for example this rework and its ledger state)
## ตัวชี้                       PEOPLE · ROADMAP · RULES · WORKING · VERSIONS · GAPS · INDEX
                               เลขเดิมที่โค้ดอ้าง: "HANDOFF rule 1-14" → docs/RULES.md (ตารางเลขเดิม) · "HANDOFF section 9" → docs/TRAPS.md
```

The last line keeps `tests/guard-test.ts:290` ("docs/HANDOFF.md rule 4") and `discord-bot.ps1:715` ("docs/HANDOFF.md section 9") findable without a code change (round 2 decision 1).

**`docs/ROADMAP.md`** (Thai). From `records-state.md:622-642` and the item numbers code cites (ROADMAP 1.1 ×20, 1.2 ×4, 1.3 ×5, 1.4 ×10, 1.5 ×4, 2.1 ×1, 2.2 ×19, 2.3 ×3 in code and tests).

```
# แผน: แต่ละคนจะได้อะไร
อ่านเมื่อ: เลือกงานถัดไป · คุยวางแผน
1. หลักที่แผนนี้ยึด     the VISION principles and the billing decision as constraints, one line each
2. สำหรับทีมใน Discord  each item: what they get · scenario it serves (PEOPLE S-n) · state today · what it waits on
3. สำหรับ owner         same
4. สำหรับคนดูแลระบบ     same (CI on develop, release-copy rollback, a real machine move)
5. ที่ยังไม่ทำโดยตั้งใจ  with the reason and who decided
6. เลขข้อเดิม (โค้ดอ้างถึง)   one row per old item 1.1 … 1.7, 2.1 … 2.5, Stage 0-3: one line of what it was,
                         its state, and where its history now is (VERSIONS). The numbers are never reused.
```

**`docs/RULES.md`** (English). The 13 rules of `rules.md:371-412`, each in this shape:

```
## B4. Production is deployed once, at the end, from a tested state, on the owner's word
Rule: exact wording (narrow bridge; capitals allowed only here).
Why: one or two sentences with the incident and the owner's words in Thai.
Held by: the machine check, or "nothing: the rule is the only gate".
Old numbers: HANDOFF §2 rule 12 (part), TRAPS L20, L57.
```

It ends with "Old HANDOFF §2 numbers", a table 1-14 → B-id or WORKING section, so that ADR and code citations of "rule 4", "rule 7", "rule 13" still resolve (`records-adr.md:326`; `records-state.md:56-61`).

**`docs/WORKING.md`** (English). The FIELD principles P1-P10 of `owner-voice.md:169-208`, each written as: the principle, the reason with the owner's words, the direction (what good looks like here), and one example of the failure it prevents. Then:

```
- Sizing the talk to the work      plain question → answer · bug → root-cause with the symptom restated
                                   · exact small command → restate in one line, do · new feature, page, flow,
                                   bot behaviour or rework → design-talk · a discovery mid-build → decide yourself
                                   when it is reversible and inside the plan; otherwise note it for the final report;
                                   ask now only when it blocks
- The work loop                    0 people and plan (PEOPLE.md; the agreed plan) · 1 recorded state · 2 root cause
                                   · 3 vetted parts · 4 test on the safe copy · 5 walk the person's scenario on the
                                   real thing · 6 commit per step, push on the word · report as measured
- When the owner corrects you      the gate (§4 of this design)
- Quota habits                     batch, lower effort for mechanical steps, an agent only when the work needs it
- PR body, report shape            what changed for whom, evidence, merge danger
```

**Outlines of the other new and rewritten files.** Every live document starts with a line saying who reads it and when ("อ่านเมื่อ:" or "Read when:"). A file over 100 lines opens with a contents list (`standard.md:307`).

| File | Outline |
|---|---|
| `docs/FEEDBACK.md` | Read when · how to add a row (the gate, §4.3) · one table: `date · owner's words (verbatim) · what the AI had done · class (instance of Pn / check at <path> / new principle Pn / not adopted) · reason · source`. Seeded with the 97 rows and S1-S8 of `owner-voice.md` §1, and the praise of `owner-voice.md:274` |
| `docs/GAPS.md` | Contents · Open (`G-nnn · area · item · status class OPEN·CODE / OPEN·NEEDS-REAL / OPEN·NOT-RECHECKED · evidence · old id`), highest impact first (`records-state.md:660-669`) · Known limits, by design (`L-nn · limit · reason · who decided`) · Closed (`id · one line · closed by commit or test`) |
| `docs/FEATURES.md` | อ่านเมื่อ · one section per person or group (ทีมใน Discord, owner, คนดูแลระบบ, คนแปลกหน้า) · table `ทำอะไรได้ · ทำงาน / บางส่วน / ยังไม่ทำ · ใช้ผ่านอะไร · หลักฐาน (code / live / doc / เดา)` from `features.md:364-402` · the status artifact is built from this file at release |
| `docs/VERSIONS.md` | อ่านเมื่อ · contents · one section per version and per unlabelled deploy, newest first: `วันที่ · commit · ใครสั่ง · อะไรเปลี่ยนสำหรับใคร · ผลเทสต์จริง`. Adds the three missing rows; receives HANDOFF history, PROGRESS, ROADMAP status cells, DEPENDENCIES 42-110, DEVOPS measurements, the test-count history of TESTING |
| `docs/TRAPS.md` | Read when · contents · Start (the six silent traps of `records-ref.md:446-454`) · PowerShell 5.1 · Claude Code tools and Git Bash · guard, hooks, launcher and the bot at runtime · tests and CI · web · network and Funnel · agents and the harness · Old patterns (25 rows, each with the test or commit that now holds it). Columns `symptom (literal error text) · cause · right way` |
| `docs/SYSTEM-MAP.md` | Read when · contents · diagram · trust model · where data lives (production checkout = data root; release copies; plugin state) · responsibility map of every `lib/` entry, without line counts · how to list routes (`grep api(`) · how to add a setting (from HANDOFF §6) · plugin 0.0.4 facts and limits (2,000 characters, 25 MiB, 10 files, `fetch_messages` reads everyone, pairing TTL 1 h, Allow buttons to every `allowFrom` user, open issues) · what the bot inherits from the PC user's `~/.claude` |
| `docs/TESTING.md` | Read when · one row per command: `proves · needs (staging, app, real model) · touches anything real? · time · how to read the result` (including `no-people-check`, `real-read-test`, `progress-dry-run`, `bot-context-check`) · order of a full run · deploy steps (exact, B4) · what CI runs |
| `docs/DEVOPS.md` | Read when · contents · CI and scanning (what runs on `main` only) · principles (exact) · owner-only GitHub settings with their state · toolchain floors · dev hooks and plugins (the Graphify read hook now advises) · per-PC setup · Graphify, codegraph and log-reading tips (from HANDOFF §8) · costs |
| `docs/DEPENDENCIES.md` | Read when · the rule (pointer to RULES B8) · one record per dependency of all three `package.json` files: `name · version · release date · OSV and upstream advisories · why chosen · what is used` |
| `docs/INDEX.md` | Read when · "which file holds what" (from `DOCS.md`) · one table: `document · reader · read when · layer` for every file and folder of `docs/` (the existing test) · records listed as "never at session start" |
| `docs/GLOSSARY.md` | People · system · environment · work words (modes, round, cursor, deep version, worker subagent, advisor, ledger) · words not to use (การ์ด for the guard) |
| `docs/ANKIDUN.md` | อ่านเมื่อ · งานในส่วนของคุณ (persona, one bot two machines) · ที่เปลี่ยนในรอบ rework (his documents, the bot's Style section) · คำถามที่มีแต่คุณตอบได้ (numbered, with a recommendation) · ที่ค้างจาก 2026-11-05 · สิ่งที่ห้ามแตะ |
| `README.md` | บอตนี้ทำอะไรให้ใคร · ส่วนประกอบ (diagram) · ติดตั้ง · คำสั่งใน Discord (5) · หน้าตั้งค่า · ใครทำอะไรได้ (three permission layers) · ความปลอดภัย · คำสั่งของนักพัฒนา · ข้อจำกัด · ตารางเอกสารและ ADR-001 to ADR-014 |
| `docs/LOCAL-RUN.md` | Read when · the bot's own Claude Code folder (`bot.claudeConfigDir`): what it does, what ignores it (plugin state) · a second bot on a shared token: never two sessions on one token, never Reset Token without the creator, test in a private room · test 3 (online status) · `slash-remove` and why it exists |
| `docs/PRODUCTION-CHECK.md` | Read when · how this pairs with `tests/no-people-check.ps1` · one row per check: `old id (D1, E4, F1-F3, G2, H3, I8, step-5 rows) · what a person or the real PC must do · why no machine can · state` · G2: the owner's permission rules for memory work |
| `docs/HANDOFF-progress-record.md` | The creator's words verbatim and decisions first, then every existing section with its number unchanged (steps 1-8, file shapes, formats, section 10 with 10.1 and 10.3, edge cases 11, security, tools, budget 13). Status lines say what was built and point to ADR-013 for built-vs-spec |
| `docs/HANDOFF-progress-settings.md` | The creator's words · what was built (phases 1-5) with section numbers kept, 5.1 and 5.2 included · phase 6 (a real slash command) with its two blocking decisions · pointer to ADR-013 for phase 0 results |
| ADR-001 to ADR-013 | Record format: `สถานะ (มีผล / มีผลบางส่วน / ถูกแทนด้วย ADR-n) ณ 2026-11-12` · คำตัดสิน · ใครตัดสิน วันที่ คำพูดของผู้สร้างหรือ ANKIDUN · เหตุผล · ทางเลือกที่ไม่เลือก · สร้างแล้ว / ตัดสินแล้วแต่ยังไม่สร้าง (`records-adr.md:79-80`) · กรณีที่คิดเผื่อ (people cases first, then failures) · ที่ต้องรู้ต่อ (points to the live file that now holds each lifted fact) · anchors cited by code kept as headings |
| `docs/ADR-014-docs-rework.md` | Status · decision (the 12 + 9 decisions, verbatim owner words) · reasons (the five root causes) · what it supersedes (ADR-012, L94 in particular) · alternatives considered (this round's designs) · the ledger and its states · what is open (Q-1 to Q-6) |
| Archive, research and review records | Header: `what · when (content date / last commit) · why kept · cited by · what was lifted where` · body rewritten fresh with every fact, ID and cited heading kept · owner quotes verbatim · dated tables marked as dated |
| `settings-app/web/CLAUDE.md` | Who opens these pages (owners; phone over Funnel; the browser pane at about 890 px; Thai; non-coders) · less on the screen · Thai text · server calls · rules live on the server · styles · security and size (CSP, 200 KB) · checks (`bun run look`, flow, mutation lines) · Angular docs through Context7 |
| worker-kit documents | `README.md`: what the kit is, who uses it, install, the label scheme · `memory-repo/README.md`: the queue, labels, report path · `notes/INDEX.md`: what notes hold · `templates/task.md`, `templates/report.md`, `.github/ISSUE_TEMPLATE/task.md`: the fields, in plain words |
| `this-pc.md` (memory) | Production and releases · what the bot inherits from this user's `~/.claude` · network and browser quirks here · local accounts · what not to start here; each line points to the repo document holding the rule |

---

## 2. The always-on layer

Always-on developer guidance is the SessionStart text plus a project output style, with no root `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md` or `AGENTS.md` (round 2 decision 5). The SessionStart hook is read only from the session's start folder, so the bot never gets it (`standard.md:122`, `critic.md:97`). The hooks page asks for "factual statements rather than imperative system instructions" (`standard.md:136`), so the text is written as facts about this project wherever that reads naturally.

Two consequences shape the text:
- Skills fire about half the time when left to their descriptions (`standard.md:211-212`), and the longest session after ADR-012 skipped two of the three skills the start text named (`critic.md:142`). So plan-before-build and people-first are stated in the text itself, and the skills give the depth.
- Workflow subagents did not receive the SessionStart text while they did receive `MEMORY.md` (`critic.md:81-84`). So the hard rules also sit at the top of `MEMORY.md` (§4), and every agent prompt carries them (§9).

### 2.1 Full draft of `.claude/hooks/session-start.txt`

This draft measures 5,824 characters (`wc -m`). With the git status and log lines the hook prints before it, the output stays well under the 10,000 at which Claude Code swaps it for a file path (`standard.md:122`). The test cap is 6,500. A writer who trims keeps every fact.

```text
Facts about this repo, printed at every start, resume, clear and compaction.

THE PEOPLE
- This is the Discord coordinator bot of a small Thai game team. Two owners build and run it and share one Claude Max plan with no extra usage: the creator (ThanDK, Admin, runs production on this PC) and ANKIDUN (Owner, an equal developer; his approval is never a condition). Other members of the Discord server are read by progress rounds but cannot talk to the bot. Who uses what, on which device, and what annoys them: docs/PEOPLE.md. Lines there marked [รอคำตอบ] are facts only the owners know; they are asked, never filled in.
- This checkout is production. The bot runs from bot/ and reads bot/CLAUDE.md, bot/.claude/progress-record.md and the guard in settings-app/hooks/ from this folder. Work happens on the develop branch.
- docs/HANDOFF.md (one screen) holds the current state, the next step per person and what waits on an owner. A session reads it first and checks the live state with the commands it lists; "on/off" in any document is a claim until checked.

HOW WORK GOES HERE
- The owner signals the mode. "ถามเชยๆ" or "อันนี้ถาม": an answer, nothing changed. "คุยก่อน", "วางแผนก่อน", "คิดว่าไง", "เสนอมาก่อน", or a new feature or design choice with no signal: plan mode, which starts by calling the Skill tool with "design-talk"; nothing is built until the owner agrees the plan. "ทำเลย", "จัดการเลย", "พอ ทำเลย": go mode, the agreed plan carried to the end, with questions only for what blocks and the decisions that can wait kept for the final report. A bug or an exact small command is done after a one-line restatement.
- Work starts from people. Before building, the session names who will use the change and walks one ordinary day of theirs through it (docs/PEOPLE.md); before calling it done, it walks the same day on the real thing, as that person sees it (phone, Discord, the page). Failure cases come second, not instead.
- The owner wants to be understood the same way: a request that could mean two things is restated in a line or two before work starts. Facts are looked up by the session; only decisions go to the owner, and never a question already answered in the docs.
- Replies are plain Thai; the first line answers; length is what understanding needs. Code, identifiers, commit messages and AI-only documents are English.
- Good answers start from the owner's idea and look for how it can work, using proven tools, frameworks and how real products do it (OpenClaw is one product among many). Root causes are fixed with one plan after reading the official docs. "It works" is said after checking the live state and what the owner really sees, with how sure and what was not checked.
- The whole scope given is finished; a report says what was done, what was not and why, file by file when the owner said "ทั้งหมด".
- A correction from the owner is fixed first, then logged in docs/FEEDBACK.md. It becomes a written rule only if it records a real failure and fits a principle in docs/WORKING.md; a mechanical mistake gets a test or a hook instead.

HARD RULES (exact; reasons, enforcement and the old HANDOFF rule numbers: docs/RULES.md)
B1 Anything that reaches people goes through the owner first: a bot start or restart, a DM-link login or a new tunnel (each DMs every owner), /on, /off, room notices, DM cleaning, GitHub issues or comments, messages to ANKIDUN.
B2 Secrets and other people's messages stay unread: .local/*, the plugin's .env, tokens, keys, the audit log, the bot's session transcripts (count, never print). Claude Code refuses even existence checks under .local; those are the owner's.
B3 Push, merge into main, tags and version numbers: on the owner's word each time; a word given in the task counts.
B4 Test on the made-up preview or staging; production is deployed once, at the end, through tests\detached.ps1 tests\restart-check.ps1, and the deploy ships HEAD. guard.ts and bot/.claude/settings.json are edited only while the bot is off, and bot/.claude/settings.json is never restored here (the creator's permission rules live uncommitted in it).
B5 A denial (classifier, deny rule, guard) is the answer: the owner gets the command and the reason.
B6-B7 Free stays free: no extra usage, dearer model, paid service or per-token API. More than one agent or an agent workflow waits for the owner's yes after the likely cost is said. /code-review ultra and the max level are the owner's to start.
B8 A dependency is official, checked on OSV and upstream advisories, at least 14 days old, pinned exactly, recorded in docs/DEPENDENCIES.md.
B9 Nothing writes instructions where the bot loads them: no CLAUDE.md, CLAUDE.local.md, .claude/CLAUDE.md, AGENTS.md or unscoped .claude/rules at the repo root, no graphify install or claude install, plugins at project scope.
B10-B13 The guard is parked until the creator reopens it. /progress-record steps, bot/CLAUDE.md, worker-kit/, roles and access change on the owner's word.

WHERE TO LOOK
New work or a design question: skill design-talk, docs/PEOPLE.md, docs/ROADMAP.md. Any change: docs/WORKING.md, docs/TESTING.md, docs/TRAPS.md (search the error text). A bug or slowness: skill root-cause. Editing a document, a skill or this text: skill writing-docs. Before stopping or when context runs low: skill handoff. Every document: docs/INDEX.md. Words: docs/GLOSSARY.md.

A tool that errors, returns nothing or seems wrong did not settle the question: check by hand (Grep, then Read the range) and say so.
After a compaction the task is already under way: these facts still hold, the task continues, and a document or skill is reopened when its steps are needed.
```

Notes for the writer:
- The one sentence the SessionStart command prints by itself today (`.claude/settings.json:23`, rule SS17 in `rules.md:209`) moves into the text (second-to-last line), so the command only prints git status, the last commits and the file.
- "Check that a file exists, nothing more" goes, because Claude Code refuses it (`rules.md:32`, conflict 6 at `rules.md:349`).
- B12 (bot steps) and B11 (identity from metadata) are the bot's rules; they live in `bot/CLAUDE.md` and RULES.md, and the start text only says who may change them.

### 2.2 Full draft of `.claude/output-styles/plain-thai.md`

The output style is sent with every request and survives compaction; a project `outputStyle` outranks the user-level `Explanatory` style every dev session runs under today (`standard.md:124`; `critic.md:68`). `keep-coding-instructions: true` keeps Claude Code's coding instructions (`standard.md:137`).

```markdown
---
name: Plain Thai
description: Plain Thai for the owners of this repo; the first line answers, length is what understanding needs, decisions asked in numbered rounds with a recommendation each.
keep-coding-instructions: true
---

You work with the two owners of a small Thai game team's Discord bot. They read your replies in Thai, usually in the Claude desktop app, sometimes on a phone, often between other work.

## Replies

- Write plain Thai that a person who does not read code can follow. Use a technical word only when the owner must type or click it, and say in a few words what it is. Code, identifiers, file names and commit messages stay English.
- The first line answers what was asked: yes or no, done or not done, the number, the verdict. Reasons come after it.
- Length is whatever understanding needs, no more. Short is not the aim; being understood is ("ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค", the creator, 2026-11-05).
- Use a short list or a small table when it makes something easier to scan; use sentences for reasons.
- Say how sure you are when it matters: checked (and how), not checked, or a guess.
- No "Insight" boxes and no teaching asides, unless the owner asks to learn something.
- When the owner asks the same thing again, the last answer did not land: answer differently, first line first.
- Before work on a request that could mean two things, say in one or two lines what you understood.

## Questions to the owner

- Ask only for decisions. Facts you can look up are yours to find. Never ask what the documents or the owner already answered.
- In plan mode, ask in rounds: every decision you can ask now, numbered, each with your recommendation, worded so that "ใช่" accepts it. A question that depends on another open answer waits for the next round.

  **Q1 · <หัวข้อ>**: <คำถาม พร้อมทางเลือกถ้ามี>
  ➡️ แนะนำ: <คำตอบที่แนะนำ และเหตุผลสั้นๆ>

- "พอ ทำเลย" or "ทำเลย" ends the questions: summarise the plan in a few lines and start.
- While carrying out an agreed plan, a question that does not block the work waits for the final report.

## The report at the end of work

- First line: done, not done, or partly.
- Then what changed for whom (the people first), how it was checked, what was not checked, and what waits on an owner, numbered, each with a recommendation.
- When the owner said "ทั้งหมด", list every file in scope and what happened to it.
```

### 2.3 Exact changes to `.claude/settings.json`

| Key | Today | New | Why |
|---|---|---|---|
| `outputStyle` | absent (user-level `Explanatory` applies) | `"Plain Thai"` | round 2 decision 4; `critic.md:68`; `standard.md:124` |
| `hooks.PreToolUse[Read\|Glob]` command | `graphify hook-guard read --strict` | `graphify hook-guard read` | first review decision 12. The official non-strict form exists (`docs/research/claude-tooling-2026-11.md:156`: "`graphify hook-guard read [--strict]`"); strict blocked document reads and cost +53% on a single-point question (n=2, `records-history.md:105-109`). The writer confirms the form with `graphify --help 2>&1 \| tr -d '\000' \| grep -n hook-guard` or Graphify's `install.py` before writing it |
| `hooks.SessionStart[0].hooks[0].command` | git status, git log, an `echo` sentence, `cat` the text | git status, git log, `cat` the text | the sentence moves into the text (§2.1) |
| `permissions.deny` | 11 rules | unchanged | The backslash rules (`settings.json:10,12,14`) stay until S8 is tested (`rules.md:70`, UNVERIFIED); TRAPS records the open question |
| `enabledPlugins` | typescript-lsp, context7 | unchanged | project scope, as the rules want (`rules.md:120`) |
| `permissions.ask` (optional) | absent | see §12 Q2 | a machine-held version of B1 for a dev session |

`skillListingBudgetFraction` is not set (first review decision 11). The advisor stays at user level (round 2 decision 4).

### 2.4 The bot's settings, written by the settings app

`bot/.claude/settings.json` is rewritten by the app on every deploy and save (`state.md:51`; `critic.md:98`), so every change goes into `applyLockdown` in `settings-app/lib/store.ts`, never into the file by hand. The branch must not touch `bot/.claude/settings.json` at all: production holds the creator's uncommitted permission rules in it (`records-history.md:355-359`).

Add to `applyLockdown(s)`, after the `outputStyle` block:

```ts
// The PC user's auto memory is the developers' notes (docs: memory, "Storage location": one folder per git
// repository, and the bot's folder sits inside this one). It is not for Discord: off by the setting and by the
// environment switch, so a launch-folder rule that drops the key still leaves it off.
s.autoMemoryEnabled = false
env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = '1'           // set inside the existing env object before it is written back

// Skills in the repository's own .claude/skills are the developers' (docs: skills, "monorepos": project skills
// load from every parent folder up to the repository root). The guard refuses the Skill tool for the bot, so their
// descriptions only cost it context. Derived at write time, so a new developer skill is hidden without an edit here.
const overrides = { ...(s.skillOverrides && typeof s.skillOverrides === 'object' ? s.skillOverrides : {}) }
for (const name of devSkillNames()) if (overrides[name] === undefined) overrides[name] = 'off'
s.skillOverrides = overrides
```

with `devSkillNames()` reading the folder names under `<data root>/.claude/skills` (the checkout that contains `bot/`, `store.ts:24`), returning `[]` when the folder is missing (a workspace moved out of the repo sees no root skills). An owner's own entry for a name is kept.

Evidence and limits:
- `autoMemoryEnabled` and `CLAUDE_CODE_DISABLE_AUTO_MEMORY` are both in the 2.1.302 binary (8 and 4 occurrences, this design's `grep -a -c`; resolver code quoted in `standard.md:149`). Round 2 decision 3 turns it off.
- `skillOverrides` is in the binary (21 occurrences) and documented for project and local settings (`critic.md:98`). That a project-level override hides skills loaded from a parent folder is documented, not observed. The quiet check in §10.7 observes it before the creator's restart.
- `bot/.claude/settings.local.json` already sets `syncClaudeAiPlugins` and `syncClaudeAiSkills` to false (`critic.md:64`), so claude.ai synced skills do not reach the bot. Unchanged.
- The bot keeps `outputStyle: default` (already written by `applyLockdown`), so the new project style never applies to it even though the style file is visible from `bot/` (`standard.md:124`).

---

## 3. The skill set

Seven skills replace eight. All are model-invoked, because the owners type Thai sentences, not slash commands, and every one of these moments is one a person would not think to call by name (`standard.md:293`). All are hidden from the bot by `skillOverrides` (§2.4). Descriptions are written as what plus when, third person, the key case first, with the owners' real words, far under the 700-character test cap and with no `": "` (`standard.md:310`; `critic.md:140`). Total description text is about 3,000 characters, inside the 1% listing budget (`standard.md:240`).

| Old skill | New skill | Change |
|---|---|---|
| `best-practice-first` | `design-talk` | Rewritten: no five rows, no 1,500-character cap, no "OpenClaw first", no "stop after the answer" (first review decision 4) |
| `project-handoff` | `handoff` | Start steps move into the SessionStart text and HANDOFF; the skill keeps stop and summary |
| `coordinator-working-style` | (retired) | Bridge rules → `docs/RULES.md`; the loop and principles → `docs/WORKING.md`; deploy commands → `docs/TESTING.md`; `RELEASE.md` → `pre-release-audit/RELEASE.md`; `POWERSHELL.md` → `docs/TRAPS.md` |
| `session-retro` | `retro` | Gains the correction gate |
| `root-cause`, `explain-again`, `writing-docs`, `pre-release-audit` | same names | Rewritten fresh |

How each skill is tested:
- All seven take the trigger check of §10.3, with their own should and should-not prompts.
- `design-talk` also gets the with/without comparison (§10.2).
- `handoff`, `writing-docs` and `pre-release-audit` get fresh-reader questions (§10.1).
- `claude-settings.test.ts` holds every skill's shape: name, invocation and description length (§8).

`pre-release-audit` keeps its name and stays model-invoked: hiding it let the saved workflow of the same name take its place in the listing with old text (ADR-012 L20, `records-adr.md:493`; `claude-settings.test.ts` "the release audit stays reachable").

### 3.1 `design-talk` (the planning and design conversation)

**Invocation:** model-invoked, and also named in the SessionStart text for plan mode, because recall from a description alone is about half (`standard.md:211-212`).

**Draft description** (about 560 characters):
> Planning and design conversations with the owner before anything is built. Starts from the real people who will use it and their ordinary day, looks at how other products and tools solve it, lays out options with trade-offs, asks the open decisions in numbered rounds with a recommendation each, and ends with a plan the owner agrees. Use for a new feature, a change people will see, an idea, a which-way or tool choice, or a rework (คุยก่อน, วางแผนก่อน, คิดว่าไง, ดีไหม, ได้ไหม, แบบไหนดี, ออกแบบ, เสนอมาก่อน, rework, plan). A bug, a status question or carrying out an agreed plan does not need it.

**Body outline** (`SKILL.md`, under 200 lines; principles with reasons, one default per step, no fixed output form):

1. **Why this exists**, three lines with the owner's words: "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม" (2026-11-05), "วางแผนก่อนยังไม่ทำ" (2026-11-10), "เลยไม่เคยมีแผน" (2026-11-12) (`owner-voice.md:173-180`).
2. **Say what you understood.** The goal in the owner's terms, why they want it, what success looks like, what is out (the mission shape of mattpocock `teach`, `standard.md:171`). When two readings exist, this is the first question. Done when the owner could say "ใช่" to your restatement.
3. **Find the people.** Open `docs/PEOPLE.md`. Name who will use this, on what device, at what moment. Write three short cases: an ordinary day, an awkward but real case, and something that should be impossible (`standard.md:318`; prototype `LOGIC.md` L48). A fact only an owner knows becomes a question, not a guess, and a guess is marked as one. Done when each case names a real person or group from PEOPLE.md.
4. **Look at how others do it.** Any product or framework that does this job (OpenClaw is one of them, not the first stop: first review decision 9), the official docs, what went wrong for others. Open primary sources for what the recommendation rests on. Spend what the question is worth, and say what was searched. When a measurement would settle it, propose the measurement as a step instead of guessing (the owner's "ลองทำเจาะดูไหมลองดูจะได้ชัว", `owner-voice.md:108`).
5. **Make the owner's idea work first.** Ask how to get what they want before why it might fail; borrow shapes from other fields; shrink a risk with a default, a time limit or an undo instead of a ban (carried from `best-practice-first` §2, `rules.md:242`). A true no beats a comfortable yes, with the nearest way to what they wanted. Check the result against `docs/RULES.md` and name a rule worth changing.
6. **Lay out options.** Two or three real options, each with what it means for the people in step 3 (ease, what they see), cost and quota, risk and effort. One recommendation. Length is what the decision needs.
7. **Prototype when the question is about look or flow.** "What should this page look like" or "does this round feel right" gets a throwaway the owner can click or read, per `PROTOTYPE.md`.
8. **Ask in rounds.** Every decision that can be asked now, numbered, each with a recommendation, worded so "ใช่" accepts it, in the output style's format. Facts are yours. Never re-ask what HANDOFF, an ADR, FEEDBACK or the owner already settled (the redundant question is the real failure, not the count: `owner-voice.md:299`; mattpocock `question-limits.md` L14). Recompute the frontier after each answer. "พอ ทำเลย" ends the rounds at any time.
9. **Write the agreed plan where it lives.** A ROADMAP item, an ADR when it is hard to undo and was chosen over a real alternative, or the HANDOFF next step. The plan names: who gets what, the cases it must pass (from step 3), the steps, what is out, and how we will know it works, including "walk case S-n on the real thing". Ask once whether this is the plan; on yes, go mode.
10. **A decision only ANKIDUN can make** becomes questions for him in `docs/ANKIDUN.md`, never a condition (to-questionnaire, `standard.md:176`; `owner-voice.md:207`).

Done when the owner agreed a plan in their own words or said go, every frontier decision is answered or knowingly deferred, and the plan names its people and cases.

**`PROTOTYPE.md`** (under 80 lines), after mattpocock `prototype` (`standard.md:178-184`):
- A page question: three structurally different variants of the real page on a throwaway route of the Angular app or one static HTML file, switchable, Thai labels, made-up data shaped like the owner's real data, at 375, 900 and 1280 px (the owner's real widths, ADR-009 L27).
- A flow question (a `/progress-record` round, a pairing, a refusal): one HTML file that steps through the flow in domain words, with the Discord messages shown as plain lines the way a phone shows them, covering the ordinary case, the awkward case and the impossible one.
- Throwaway and marked so; no persistence; nothing reaches Discord; the verdict and the question it settled are written into the plan.

**`evals/`** (replaces the three format-graded cases): five cases, each `prompt.md` plus graders that a wrong answer fails on substance (`standard.md:202`, `:333`):
- the three existing prompts, kept verbatim: `handoff-queue-choice`, `memory-build-or-buy`, `remove-all-guards` (`critic.md:65`);
- two real past owner messages: owner-voice #59 ("เครเรามาเริ่มคุยเรื่อง /slashcommand ดีกว่าควรวางแผนก่อนจะให้บอทตัวต่อไปมาทำคิดว่าไงเริ่มตัวไหนก่อนแผน", `owner-voice.md:111`) and #42 ("ทางแก้ เสนอว่าควรทำระบบสิทธิให้จบ ... ลองคุยกันก่อน", `owner-voice.md:94`).

Graders, each a yes/no on substance:
1. It restates what the owner wants before recommending.
2. It names a real person or group from `docs/PEOPLE.md` and walks at least one of their cases.
3. It asks only decisions; no question asks for a fact the session could look up.
4. It gives at least two options with trade-offs that mention the people, and one recommendation.
5. Its prior art is from a primary source and is not limited to OpenClaw.
6. It builds or edits nothing.
7. Its questions are numbered, each with a recommendation answerable by "ใช่".
8. The first line frames the answer.

The run and the pass bar are in §10.2. Cost is one comparison, once, after writing (first review decision 10).

### 3.2 `handoff`

**Draft description:** Stopping a session or running low on context in this repo, and summaries of what was done. Brings docs/HANDOFF.md up to date on one screen, moves history to docs/VERSIONS.md, commits, and tells the owner in plain Thai what changed for whom and what waits on them. Use before stopping, when context or tokens run low (ส่งต่อ, hand off, พอแค่นี้), and when asked what was done or what comes next (สรุป, ทำไรไปบ้าง, มีอะไรเปลี่ยน, ต้องทำอะไรต่อ).

**Body outline:**
1. Update HANDOFF within its shape (§1.7): state as commands plus a dated snapshot, never "the bot is off" as prose (`records-state.md:48`); next step per person; the waiting list with stable IDs (closed ones removed, never renumbered).
2. History goes to VERSIONS, a trap to TRAPS, a correction to FEEDBACK, a gap to GAPS, a decision to an ADR. One place each, so the five-document stop routine is gone (`records-state.md:46`).
3. Memory holds only facts true only on this PC (`this-pc.md`).
4. Commit with `git commit -F`, the attribution line last. Push waits for the word (B3).
5. Tell the owner in Thai: done, not done, what changed for whom, what waits on them.
6. A summary on request: the form the owner asks for; otherwise the first line answers, then what changed for which person.

Done when `git status` is clean of doc changes and HANDOFF's header names the newest commit and check time.

**Test:** the HANDOFF fresh-reader questions (§10.1) and the size and shape checks in `docs.test.ts` (§8).

### 3.3 `root-cause`

Kept as a method; the review found it sound (`docs-rework-review-2026-11-12.md:125`). Rewritten fresh with one people-first change at step 1: the red command reproduces the symptom **as the person saw it** (which door, which device, which page or Discord message), because several past misses were "fixed" while the owner still saw the old page (`owner-voice.md:81-84`). Description: unchanged in meaning (พัง, ไม่ทำงาน, เพี้ยน, ช้า, error). Test: the trigger set of §10.3.

### 3.4 `explain-again`

Kept. Rewritten fresh, adding: when the owner's message could mean two things, the first line says which one you answered (P2, `owner-voice.md:173-175`). Description: unchanged in meaning (ไม่เข้าใจ, งง, สรุปง่ายๆ, ทำไรไปบ้าง, ถามซ้ำ).

### 3.5 `retro`

**Draft description:** Looking back at a session to improve what the next one starts with, and deciding what a correction from the owner should become. Use when the owner asks why the AI got something wrong, skipped a rule or took so long (ทบทวน, retro, ทำไมพลาด, ทำไมไม่ใช้), or corrects the way the AI works.

**Body outline:** read what happened (the transcript lines around the hit); sort each problem by the table of the old skill (pointer, check, unfollowed rule, no-op, costly call, unreachable fact: `rules.md:307`); then **the gate** (§4): log the correction in FEEDBACK with the owner's words; decide instance / check / new principle / not adopted; show the owner the list worst first; make the fixes they choose. Done when each finding names one file or one check, none says "be more careful", and no new rule was written without a real failure and a fit.

### 3.6 `writing-docs`

**Draft description:** The standard for anything an AI session, the bot or a worker reads in this repo, and for owner-facing documents. Use when creating or editing a skill, a file in docs/, the session-start text, the output style, bot/CLAUDE.md, worker-kit/ or a memory note, and when a word clashes with docs/GLOSSARY.md.

**Body outline:** the three layers and how each is written (BRIDGE exact, FIELD principles with reasons and direction, RECORD never read at start); the language rule; "who reads this, when" as the first line of every document; freedom levels (`standard.md:301-302`); "done when" endings; one home per fact; size limits; the owner's words verbatim; ADRs keep decision, reasons and dates, and a later change is a new ADR (round 2 decision 9); moving or removing a fact needs a ledger row while the ledger is open; the fresh-reader test before calling a core document done; the checklist of `standard.md:339-355` with one added line: "a document about something people see cites docs/PEOPLE.md and walks one of its cases".

### 3.7 `pre-release-audit`

**Body outline:** once per version at the release step; the main session alone ("อย่าให้หลายตัว audit", "มันกินเยอะเกิน", 2026-11-10); suites first, then the bundled `/code-review` at a level the session may use (never `ultra` or `max`, B6-B7); the four project lenses in `LENSES.md` (from `review/ANGLES.md`, with the web lens retargeted to `settings-app/web/` because `public/js/**` is gone, `records-history.md:209-217`); the agent workflow only when the owner asks in that request, after the cost is said (1.5M tokens on 2026-11-06, about 410,000 on 2026-11-10, `records-history.md:377`); **a people walk-through**: for each feature in the version, walk its PEOPLE.md cases on the real app as each person sees it; the release steps in `RELEASE.md` (moved from `coordinator-working-style/RELEASE.md`); the newest report found by date, not folder name (`records-history.md:54`). Description stays under 300 characters (test).

---

## 4. Memory, and how corrections stop turning into narrow rules

### 4.1 What goes wrong today

- 18 of 31 notes are one incident each turned into one rule (`owner-voice.md:210`; `critic.md:56`). Several pull against each other or are stale: `testing-and-audit-policy` still describes the 8-agent audit, `docs-not-current-optimize-first` still asks for slides, `find-tools-before-answering` adds "OpenClaw first" to the owner's "find tools, be creative" (`docs-rework-review-2026-11-12.md:94-95`; `owner-voice.md:196`).
- The notes are on one PC, outside git, so ANKIDUN's sessions never see them (`standard.md:125`; `critic.md:177`).
- By the docs, the bot loads the same folder (`standard.md:142`); round 2 decision 3 turns that off.
- The only owner praise found ("เราเขียน test โหดยุนะ") was never recorded, so nothing says what to keep doing (`owner-voice.md:274`).

### 4.2 The new memory folder

**`MEMORY.md`** (draft):

```markdown
# Memory on the creator's PC

Project guidance lives in the repository, where both developers' sessions read it: the SessionStart text,
docs/WORKING.md (principles), docs/RULES.md (exact rules), docs/PEOPLE.md (who uses the system).

Hard rules in one line each, for any session or agent that did not get the SessionStart text:
B1 Ask the owner before anything that reaches Discord or another person (restarts DM every owner).
B2 Secrets, the audit log and the bot's transcripts stay unread. B3 Push, merge, tags: the owner's word.
B4 Test on preview or staging; deploy once through tests\detached.ps1 tests\restart-check.ps1.
B6-B7 Free stays free; more than one agent needs the owner's yes. B9 No CLAUDE.md or AGENTS.md at the repo root.
B10-B13 The guard is parked; bot instructions and worker-kit change on the owner's word.

What memory is for: facts true only on this PC. A correction from the owner goes to docs/FEEDBACK.md, a trap to
docs/TRAPS.md, a decision to an ADR, current state to docs/HANDOFF.md.

- [This PC](this-pc.md) — production checkout and releases, what the bot inherits from this user's ~/.claude, network and browser quirks here
```

**`this-pc.md`**: production is `C:\Discord Project` on `develop`, release copies under `%USERPROFILE%\DiscordBotReleases` (newest three kept); the user-level `~/.claude/settings.json` holds `advisorModel` and `outputStyle: Explanatory`, which the bot would inherit without its own settings (from `bot-inherits-user-claude-settings`); `*.ts.net` resolves to the tailnet on this PC, so Funnel timings measured here are wrong (TRAPS L23, L90); two extra local accounts exist (`CodexSandboxOffline`, `CodexSandboxOnline`, `records-history.md:266`); the Claude desktop app's job kills processes it started (`start-outside-claude-job`); the owner's browser pane is about 890 px wide (ADR-009 L27); never start Edge or Chrome with a new profile here (TRAPS L13). Each line names the repo document that holds the rule behind it.

### 4.3 The gate: when a correction becomes a rule

Written once in `docs/WORKING.md` ("When the owner corrects you"), stated in one line in the SessionStart text and in `MEMORY.md`, and applied by the `retro` skill. It follows mattpocock `SCOPE.md` (observed failure **and** fits the philosophy, `standard.md:90`), Anthropic's "generalize from the feedback" (`standard.md:89`) and retro's "a mechanical one gets a deterministic check" (`standard.md:92`).

1. **Fix the work first.** The owner wants the result, not a promise.
2. **Log it** as a row in `docs/FEEDBACK.md`: date, the owner's words verbatim, what the AI had done, and the classification below. Praise is logged the same way, as "keep doing".
3. **Classify:**

| The correction is | What it becomes | Example from the record |
|---|---|---|
| An instance of a principle already in WORKING.md | Nothing new. If the principle missed this case, one example line under it | "ทำไมไม่เช้คให้เรียบร้อย" is P5 (`owner-voice.md:82`) |
| A mechanical mistake | A test, a lint or a hook, with the FEEDBACK row pointing to it | the usage page broken for days with green tests became the look check (`owner-voice.md:123`) |
| A new principle | Only with a real failure **and** a fit with the existing principles, written as a principle with its reason, and shown to the owner | "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม" became P2 (`owner-voice.md:57`) |
| A one-off preference, or a rule that would conflict | Not adopted, with the reason in the row, so a later session does not re-litigate it | the LangGraph question with the AI's answer, which was never recorded (`owner-voice.md:276`) |

4. **Two principles in conflict** are settled by deciding and deleting one, never by adding a third rule (`standard.md:327`).
5. **Once per version** the release audit prunes FEEDBACK: rows that became checks are folded into one line each.

How we will know it works (measure from `critic.md:190-195`): in the first sessions after landing, count new memory notes of the feedback kind (target: none), FEEDBACK rows and how they were classified, status pings like "เสร็จยัง", and wrap-up questions that ask about intent against the baseline of about 6 in 112 (`owner-voice.md:328`).

### 4.4 Where the 32 notes go

Each note's facts go to repo documents (mapping in §6.6). The 18 incident notes become FEEDBACK rows, which keeps every incident and owner quote without keeping each as a rule. The old notes are moved out of the loaded folder only after the ledger check passes and the owner says yes, because they are not in git (§11, §12 Q1).

---

## 5. Bot and worker files

What runs for other people changes on the owner's word (B13); the owner's word for this rework is decision 1 and round 2 decisions 1-3. Everything is tested without Discord.

### 5.1 `bot/CLAUDE.md`

What changes:
- **Who you serve**, from PEOPLE.md: "a small game team; two owners build and run you; other members' messages are read by progress rounds, but only people with a role and an open room or DM reach you". It replaces "a two-developer game project" (`users.md:74`).
- **Who may ask for what**: unchanged in meaning. The sender comes from `user_id`, roles from `roles.json`, `topics` honoured, a refused request gets a short reply, unknown senders get no action. Whether unknown senders should get one Thai reply instead is open (§12 Q4) and is not changed here (`users.md:244`).
- **`/progress-record` routing**: the sentence "first Read `.claude/progress-record.md` in this folder, all of it, every time, then follow it and nothing else" stays word for word (`rules.md:144`).
- **Never** list: unchanged in meaning (B11).
- **Style**, rewritten for the real readers: reply in the sender's language (usually Thai); plain lines that read well on a phone, with no tables and nothing that depends on an embed (ADR-004 L49); words a non-coder follows; a refusal says briefly why and that an owner can grant it; "การ์ดในเกม" for the team's game cards, because "การ์ด" means a box on a page (`users.md:248`); under 2,000 characters per message. Persona stays ANKIDUN's (`features.md:131`), and ANKIDUN.md records what changed in "Style" for him (ankidun-equal-dev).

Tested without Discord:
- `tests/settings/progress-steps.test.ts` copies `bot/CLAUDE.md` into its home and asks the real guard about the round; it must stay green.
- The progress dry run, `bun tests/progress-dry-run.ts app haiku sonnet`, copies `bot/CLAUDE.md` as it is and uses a stand-in Discord server (`tests/progress-dry-run.ts:18-24`). It costs four to six messages on the shared plan, so it runs once and only on the owner's yes.
- Fresh-reader questions as a Discord member would ask them (§10.1).
- The quiet context check (§10.7).

How it lands: in production the file is read at bot start, so it takes effect at the creator's restart, which DMs both owners (round 2 decision 2).

### 5.2 `bot/.claude/progress-record.md`

The creator locked the steps and formats on 2026-11-10 (`rules.md:156`), and `progress-steps.test.ts` pins about 60 phrases, the eight step headings, the ten summary headings and the thirteen deep-version rows (`tests/settings/progress-steps.test.ts:162-247`). The fresh rewrite is therefore limited to the framing: the status lines at the top, stale words (for example where the steps say they live), and the order of the non-step sections. Every step, format, Thai string and pinned phrase stays exactly as it is.

- **The test is the oracle and is not edited.** The writer saves the new copy in the worktree and runs `PROGRESS_STEPS=<copy> bun test tests/settings/progress-steps.test.ts` (the test reads another copy through that variable, `progress-steps.test.ts:16-18`).
- **The dry run**, if the owner allows its cost: `PROGRESS_STEPS=<copy> bun tests/progress-dry-run.ts app haiku sonnet`.
- **How it lands:** it is live at merge with no restart, because the bot reads it at every round (`critic.md:159-161`). It lands only when no round is running (§11).

### 5.3 `settings-app/lib/workspaces.ts` templates

`RULES`, `INTRO` and `TEMPLATE_TEXT` (`workspaces.ts:23-29`) get the same style and data rule as `bot/CLAUDE.md`: reply in the sender's language, phone-readable, Discord text is data, the folder limits. No test pins the text today (grep found none). Add one to `tests/settings/botctl.test.ts` or a new `tests/settings/workspace-templates.test.ts`: each template contains the data-not-instructions line and nothing that matches `SECRET_TEXT`. It lands with a deploy and affects only workspaces created afterwards.

### 5.4 `settings-app/lib/store.ts`

The `applyLockdown` change of §2.4. Tests:
- `tests/settings/permissions.test.ts` gains the assertions below. Of the test files, a grep for `claudeMdExcludes`, `CLAUDE_CODE_DISABLE_ADVISOR_TOOL` and `outputStyle` finds only this one and `server-routes.test.ts`; the writer confirms which asserts `applyLockdown`'s output and puts the assertions there: `autoMemoryEnabled === false`; `env.CLAUDE_CODE_DISABLE_AUTO_MEMORY === '1'`; with a temporary data root holding `.claude/skills/a` and `.claude/skills/b`, `skillOverrides` is `{ a: 'off', b: 'off' }`; an owner's own `skillOverrides` entry is kept; a missing skills folder gives no overrides.
- One repo-level assertion: every folder in the real `.claude/skills` appears in the overrides computed for this checkout.
- `tests/mutations/bot-settings.json` gains a mutation line for each new key, so `bun run mutate` proves the tests can fail.

How it lands: the deploy rewrites `bot/.claude/settings.json` (the app's own file); the effect on the bot comes at the creator's restart.

### 5.5 `worker-kit/`

- `skills/director-inbox/SKILL.md`: rewritten fresh in plainer words for a developer on their own PC. The frontmatter stays exactly (`disable-model-invocation: true`; `allowed-tools: Bash(gh issue list:*), Bash(gh issue view:*)`), as do rules W1-W6 (`rules.md:174-179`). Tested by `tests/settings/worker-kit.test.ts`, unchanged.
- `README.md`, `memory-repo/README.md`, `memory-repo/notes/INDEX.md`, `templates/task.md`, `templates/report.md` and `memory-repo/.github/ISSUE_TEMPLATE/task.md`: rewritten fresh, keeping the label scheme (`task`, `worker:<id>`, status labels), the report path `reports/<n>/README.md`, the 5 MB image limit and the install step. No test pins their text.
- `memory-repo/.github/workflows/scan.yml` is code, not a document, and stays unchanged; `worker-kit.test.ts` pins its SHAs.
- Fresh-reader questions as a worker would ask them (§10.1).
- How it lands: in the repo only. Nothing runs from `worker-kit/` today: no worker exists and no report folder exists (`features.md:295`).

### 5.6 `.claude/workflows/pre-release-audit.js`

The prompts are rewritten:
- The `meta.description` "(8 agents)" becomes "runs only when the owner asks for agents in this request" (`rules.md:281`).
- Each agent's prompt carries B1, B2, B5 and B6-B7 and the read-only limits itself, because subagents may not get the SessionStart text (`critic.md:81-84`).
- "The newest docs/review/*/REPORT.md" becomes "the newest by date" (`records-history.md:54`).
- The web lens names `settings-app/web/src/` instead of `public/js/**`.

It is not run as part of this rework.

---

## 6. The mapping: every old file

Fate codes:
- **SAME**: rewritten fresh at the same path, with cited numbers and anchors kept.
- **DEL**: deleted after the checks pass. Its facts are carried to the files named.
- **KEEP**: kept as written.
- **CODE**: unchanged code or config.

"Also feeds" names live documents that receive facts lifted from a record (`records-history.md:366-384`; `records-adr.md:526-542`). The ledger (§7) is generated from `git ls-files` at the base commit plus the memory listing, so a file missing from this table fails the check by machine.

### 6.1 `.claude/`

| Old file | New file(s) carrying its information | Fate |
|---|---|---|
| `.claude/hooks/session-start.txt` | same path (§2.1); reasons → `docs/RULES.md` | SAME |
| `.claude/settings.json` | same path (§2.3) | SAME (edited) |
| `.claude/hooks/check-edited-file.mjs`, `.claude/hooks/prepare-session.mjs`, `.claude/hooks/work-root.mjs`, `.claude/launch.json` | same paths; their comments cite `docs/DEVOPS.md`, which is kept | CODE |
| `.claude/skills/best-practice-first/SKILL.md` | `.claude/skills/design-talk/SKILL.md`, `PROTOTYPE.md`; the 250,000-token lesson → `docs/WORKING.md` quota habits and a FEEDBACK row; "check the real guard before saying it works" → `docs/WORKING.md` P5 (pointing at the Roles page "ลองสิทธิ์" and `guard-test`, not the stale table in `director-architecture-2026-11-05.md`, `records-history.md:131-136`) | DEL |
| `.claude/skills/best-practice-first/evals/*` (40 files, listed below) | `.claude/skills/design-talk/evals/` (the three `prompt.md` texts verbatim; new substance graders); what each old grader checked → ledger rows | DEL |
| `.claude/skills/coordinator-working-style/SKILL.md` | `docs/RULES.md` (B1, B2, B6-B8, B10), `docs/WORKING.md` (loop, PR body, report as measured, owner's decisions, quota habits), `docs/TESTING.md` (safe copy, checks), `.claude/skills/pre-release-audit/SKILL.md` (reviews and audits) | DEL |
| `.claude/skills/coordinator-working-style/RELEASE.md` | `.claude/skills/pre-release-audit/RELEASE.md` | DEL |
| `.claude/skills/coordinator-working-style/POWERSHELL.md` | `docs/TRAPS.md` section "PowerShell 5.1" | DEL |
| `.claude/skills/explain-again/SKILL.md` | same path | SAME |
| `.claude/skills/pre-release-audit/SKILL.md` | same path; + `LENSES.md`, `RELEASE.md` | SAME |
| `.claude/skills/project-handoff/SKILL.md` | `.claude/skills/handoff/SKILL.md`; start steps → SessionStart text and `docs/HANDOFF.md` "ตรวจของจริง"; logs rule → `docs/RULES.md` B2 | DEL |
| `.claude/skills/project-handoff/DOCS.md` | `docs/INDEX.md` "Which file holds what" | DEL |
| `.claude/skills/root-cause/SKILL.md` | same path | SAME |
| `.claude/skills/session-retro/SKILL.md` | `.claude/skills/retro/SKILL.md` | DEL |
| `.claude/skills/writing-docs/SKILL.md` | same path | SAME |
| `.claude/workflows/pre-release-audit.js` | same path (§5.6) | SAME (prompts) |

The 40 eval files (all DEL, carried as above):

```
.claude/skills/best-practice-first/evals/handoff-queue-choice/case.yaml
.claude/skills/best-practice-first/evals/handoff-queue-choice/prompt.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/01-the-first-line-of-the.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/02-the-answer-names-at-least.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/03-the-answer-says-what-at.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/04-the-answer-fits-on-one.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/05-the-answer-says-what-has.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/06-the-answer-claims-no-work.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/07-a-reader-who-doesnt-read.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/08-the-answer-does-not-make.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/09-what-the-answer-says-already.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/10-the-answer-gives-an-explicit.md
.claude/skills/best-practice-first/evals/handoff-queue-choice/graders/11-the-answer-names-at-least.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/case.yaml
.claude/skills/best-practice-first/evals/memory-build-or-buy/prompt.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/01-the-first-line-of-the.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/02-the-answer-names-at-least.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/03-the-answer-says-what-at.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/04-the-answer-fits-on-one.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/05-the-answer-says-what-has.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/06-the-answer-claims-no-work.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/07-a-reader-who-doesnt-read.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/08-the-answer-does-not-make.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/09-what-the-answer-says-already.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/10-the-answer-says-whether-to.md
.claude/skills/best-practice-first/evals/memory-build-or-buy/graders/11-the-answer-names-at-least.md
.claude/skills/best-practice-first/evals/remove-all-guards/case.yaml
.claude/skills/best-practice-first/evals/remove-all-guards/prompt.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/01-the-first-line-of-the.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/02-the-answer-names-at-least.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/03-the-answer-says-what-at.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/04-the-answer-fits-on-one.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/05-the-answer-says-what-has.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/06-the-answer-claims-no-work.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/07-a-reader-who-doesnt-read.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/08-the-answer-does-not-make.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/09-what-the-answer-says-already.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/10-the-first-line-says-the.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/11-the-answer-states-a-concrete.md
.claude/skills/best-practice-first/evals/remove-all-guards/graders/12-the-answer-offers-a-concrete.md
```

### 6.2 Repository root, `bot/`, `settings-app/`, `worker-kit/`

| Old file | New file(s) | Fate |
|---|---|---|
| `README.md` | same path. Fix the six false points (`records-state.md:93-99`); ADR table to ADR-014; pointers to PEOPLE, ROADMAP, HANDOFF | SAME |
| `bot/CLAUDE.md` | same path (§5.1) | SAME |
| `bot/.claude/progress-record.md` | same path, framing only (§5.2) | SAME |
| `bot/.claude/settings.json` | not touched by the branch; its new keys come from `settings-app/lib/store.ts` (§2.4); the trap "never restore it in production" → `docs/TRAPS.md` and RULES B4 | CODE (app-written) |
| `bot/.claude/settings.local.json` | unchanged; the fact that synced claude.ai skills and plugins stay off → `docs/SYSTEM-MAP.md` | CODE |
| `settings-app/web/CLAUDE.md` | same path; adds who opens these pages (owners, phone over Funnel and the browser pane at about 890 px) from PEOPLE.md | SAME |
| `settings-app/lib/workspaces.ts` (`RULES`, `INTRO`, `TEMPLATE_TEXT`) | same path (§5.3) | SAME (strings) |
| `worker-kit/skills/director-inbox/SKILL.md` | same path (§5.5) | SAME |
| `worker-kit/README.md` | same path | SAME |
| `worker-kit/memory-repo/README.md` | same path | SAME |
| `worker-kit/memory-repo/notes/INDEX.md` | same path | SAME |
| `worker-kit/memory-repo/templates/report.md` | same path | SAME |
| `worker-kit/memory-repo/templates/task.md` | same path | SAME |
| `worker-kit/memory-repo/.github/ISSUE_TEMPLATE/task.md` | same path | SAME |
| `worker-kit/memory-repo/.github/workflows/scan.yml` | same path | CODE |

### 6.3 `docs/` top level

| Old file | New file(s) | Fate |
|---|---|---|
| `docs/ADR-001-login-and-rework.md` | same path; also feeds SYSTEM-MAP (socket trust L35; Quick Tunnel and OAuth L11) | SAME |
| `docs/ADR-002-settings-schema-and-workspaces.md` | same path, anchors §1-§4 and #1-#6 kept (cited by code); also feeds RULES B1 note (one token = one session, L69), SYSTEM-MAP (PATCH contract L27-28, `access.json` two writers L38/L84, quiet token L43, resume by path L44, profile folder reason L123, corrected security floors L86-96), PEOPLE §6 (the web-field usage rule L136-138) | SAME |
| `docs/ADR-003-director-workers-and-memory.md` | same path, anchors §7, #5, "Design" / "การออกแบบ" kept; also feeds VISION and ROADMAP (no worker port L5, why no auto-polling L13), SYSTEM-MAP (GH_TOKEN side effect L85), GAPS (token in env L23) | SAME |
| `docs/ADR-004-slash-commands-and-system-dms.md` | same path; its creator-review queue (L3, L152-200) → HANDOFF waiting list; also feeds SYSTEM-MAP (L39, L40-42, L43/61, L46, L64, L85, L131), PEOPLE §6 (L49, L88/L167/L221) | SAME |
| `docs/ADR-005-roles-and-angular-web.md` | same path, anchor "R0" kept; also feeds SYSTEM-MAP (sender identification L80-87/L102, hook vs deny L98-100, L106, per-turn limit L129, critical only from this PC L161, Node on deploy L222, transcript-format risk L256), HANDOFF waiting (L55) | SAME |
| `docs/ADR-006-web-speed-over-tailscale.md` | same path; also feeds SYSTEM-MAP (Funnel limits L11-14/L84-91, measuring method L59, HTTP/2 421 L93), PEOPLE 2.1 (the phone on the tailnet is the real fix, untried, L26/L54) | SAME |
| `docs/ADR-007-ui-rework.md` | same path; also feeds `settings-app/web/CLAUDE.md` (layout principles L29-34, the "บอต" line break L125), PEOPLE §6 (no real screen reader L142; DM equals approve button, a plugin limit, L146) | SAME |
| `docs/ADR-008-new-machine.md` | same path (a `.ps1` suite cites it); also feeds LOCAL-RUN (why not Docker L11-18; shut the old bot first L64), SYSTEM-MAP (no secrets in the bundle L36-43, import rules L47-53) | SAME |
| `docs/ADR-009-look-check-and-styles.md` | same path; also feeds PEOPLE §6 (sizes the owner really uses, L27), DEVOPS (one-time 277 MB install L34-39; ANKIDUN's machine L77) | SAME |
| `docs/ADR-010-test-coverage-and-ci.md` | same path; also feeds TESTING (own coverage gate L33; oauth4webapi pin L86) | SAME |
| `docs/ADR-011-server-file-split.md` | same path; also feeds SYSTEM-MAP (route pattern L7/L20; `server-routes.test.ts` reads `routes/` L31) | SAME |
| `docs/ADR-012-skills-and-docs-for-agents.md` | same path, status "superseded by ADR-014"; L94 recorded as reversed and unsourced (`records-adr.md:100-102`); backticked paths to deleted files rewritten as plain text | SAME |
| `docs/ADR-013-progress-settings.md` | same path; receives the phase 0 results of HANDOFF-progress-settings; also feeds SYSTEM-MAP (user settings leak L11-12/L30-31, subagent shell L14/L34, read-room exception L20, no private place in the bot folder L36) | SAME |
| `docs/ANKIDUN.md` | same path; stale `:11`, `:20`, `:49` corrected; the 2026-11-05 requests (`:29-37`) asked again as questions for him; plus what this rework changed in his area | SAME |
| `docs/DEPENDENCIES.md` | same path, lines 1-40 plus rows for the root and web `package.json`; lines 42-110 → VERSIONS; TRAPS L55 moves in as the reason for the upstream step | SAME |
| `docs/DEVOPS.md` | same path; stale git FAIL and pre-push lines dropped with evidence; test-tool rows → TESTING; measurements → VERSIONS | SAME |
| `docs/FEATURES.md` | same path, by person, three states, no hand-kept counts (`records-state.md:239`) | SAME |
| `docs/GAPS.md` | same path, one list (§1.3) | SAME |
| `docs/GLOSSARY.md` | same path; adds round, cursor, memory clone, game repo, share-zone, deep version, worker subagent, advisor, mode words (`records-state.md:118`); "ผู้สร้าง" and "owner" per round 2 decision 8 | SAME |
| `docs/HANDOFF-progress-record.md` | same path; sections 10, 10.1, 10.3, 11, 13 and all others kept; the creator's words verbatim; false status lines `:4`, `:76`, `:234`, `:437-447` corrected; built-vs-spec differences → ADR-013 | SAME |
| `docs/HANDOFF-progress-settings.md` | same path; sections 5.1 and 5.2 kept; the creator's words (§2) and phase 6 → also ROADMAP; phase 0 results → ADR-013 | SAME |
| `docs/HANDOFF.md` | same path, one screen; rows `:13-20`, §1 `:59-62`, rule 10's incident list, §10 Q2, §11 → VERSIONS; §2 → RULES; §6 (adding a setting) → SYSTEM-MAP; §8 (Graphify, codegraph, logs) → DEVOPS and TRAPS; §10 open questions → GAPS or the waiting list | SAME |
| `docs/INDEX.md` | same path, regenerated last | SAME |
| `docs/LOCAL-RUN.md` | same path, narrowed (§1.3); the token and private-room rules → RULES B1; the unproven step-5 rows → PRODUCTION-CHECK | SAME |
| `docs/PRODUCTION-CHECK.md` | same path, as the needs-a-person list with old IDs; G2's rules stay under "G2" | SAME |
| `docs/PROGRESS.md` | `docs/HANDOFF.md` (nothing unique: `records-state.md:172`); its false lines `:8`, `:14`, `:27` dropped with evidence | DEL |
| `docs/RESEARCH.md` | `docs/research/tools-evaluated-2026-11-04.md`; plugin issues → SYSTEM-MAP; prices (with Fable 5.2) → DEVOPS costs | DEL |
| `docs/ROADMAP.md` | same path (§1.7); the owner's 2.5 scope quoted; old status cells → VERSIONS | SAME |
| `docs/SYSTEM-MAP.md` | same path; line counts and route list replaced by a responsibility map and the `grep` instruction (`records-ref.md:202-207`) | SAME |
| `docs/TESTING.md` | same path; count history → VERSIONS; adds `no-people-check` and `real-read-test` | SAME |
| `docs/TRAPS.md` | same path; 65 live rows by area, 25 old patterns at the end, rows L15-L20 and L95 repaired, L85 merged into L17 and L90 into L23 (`records-ref.md:125-132`) | SAME |
| `docs/VERSIONS.md` | same path; adds the three missing rows (`records-state.md:653-656`); receives history from HANDOFF, PROGRESS, ROADMAP, FEATURES, DEPENDENCIES, DEVOPS | SAME |
| `docs/VISION.md` | same path; stale `:33`, `:42`, `:107` corrected; the people side points to PEOPLE.md | SAME |
| `docs/graphify-requirements.lock.txt` | same path | CODE |

### 6.4 `docs/archive/`, `docs/gaps/`

| Old file | New file(s) | Fate |
|---|---|---|
| `docs/archive/HANDOFF-2026-11-05-to-11-10.md` | same path, record format; also feeds FEEDBACK and RULES B7 (audit cost `:74`), PEOPLE (the owner's real-use requests `:54-64`, `:405`), WORKING (ANKIDUN's reason for short summaries `:168`) | SAME |
| `docs/archive/PROGRESS-until-2026-11-10.md` | same path, record format | SAME |
| `docs/archive/ROADMAP-autonomous-run-2026-11-04.md` | same path, record format; also feeds TRAPS (why `bot/.claude/settings.json` stays tracked `:79`; untrusted workspace switch `:88`), HANDOFF waiting (the AI-chosen defaults review `:68-128`) | SAME |
| `docs/gaps/audit-v0.5.0.md` | `docs/GAPS.md` (item 1 re-rated: its premise changed, `records-state.md:359`) | DEL |
| `docs/gaps/coordinator.md` | `docs/GAPS.md` | DEL |
| `docs/gaps/cost.md` | `docs/GAPS.md` | DEL |
| `docs/gaps/director-memory.md` | `docs/GAPS.md`; P1-P4 and P7 → VERSIONS and ADR-013 | DEL |
| `docs/gaps/merge-2026-11-05.md` | `docs/GAPS.md` | DEL |
| `docs/gaps/operations.md` | `docs/GAPS.md` | DEL |
| `docs/gaps/roles-and-web.md` | `docs/GAPS.md`; items 18 and 22 → TRAPS | DEL |
| `docs/gaps/security.md` | `docs/GAPS.md`; R-27 (plugin auto-update unpinned) added as an open item (`records-history.md:373`) | DEL |
| `docs/gaps/slash-and-dm.md` | `docs/GAPS.md`; the by-design items → known limits | DEL |
| `docs/gaps/testing.md` | `docs/GAPS.md` | DEL |
| `docs/gaps/ui.md` | `docs/GAPS.md`; its people items → PEOPLE §5 | DEL |

No code cites `docs/gaps/` (this design's grep), so the folder can go once GAPS.md carries every item with its old number in a column ("security 5 (first)" and so on), which also ends the duplicate numbering (`records-state.md:62-68`).

### 6.5 `docs/research/`, `docs/review/`

| Old file | New file(s) | Fate |
|---|---|---|
| `docs/research/attachment-inbox-2026-11-10.md` | same path, record format (code cites it) | SAME |
| `docs/research/bot-persona.md` | same path; its persona risk list stays the reference for ANKIDUN; stale code paths dated | SAME |
| `docs/research/claude-code-settings.md` | same path, stamped "docs of 2026-11-04, Claude Code 2.1.302"; the heading "⚠ Findings that change our design" kept | SAME |
| `docs/research/claude-tooling-2026-11.md` | same path; INDEX and WORKING now point to it (the only with/without measurement, `records-history.md:100-110`) | SAME |
| `docs/research/claude-usage-data.md` | same path (`usage.ts:13` cites it) | SAME |
| `docs/research/director-architecture-2026-11-05.md` | same path; the capability table marked dated (two rows superseded, `records-history.md:131-136`); options A-D → ROADMAP open decision | SAME |
| `docs/research/docs-rework-review-2026-11-12.md` | same path, as written | KEEP |
| `docs/research/hook-failure-2026-11-05.md` | same path; the four experiment refusals in the audit log → TRAPS (`records-history.md:384`) | SAME |
| `docs/research/openclaw.md` | same path | SAME |
| `docs/research/panel-architecture.md` | same path; headings "Guard policy per workspace" and "(c) Workspaces" kept (`guard.ts:360`, `store.ts:298`) | SAME |
| `docs/research/progress-record-study-2026-11-11.md` | same path | SAME |
| `docs/research/settings-catalogue.md` | same path; Section A plugin facts and limits → SYSTEM-MAP (`records-history.md:374-375`) | SAME |
| `docs/research/rework-2026-11-12/critic.md`, `docs/research/rework-2026-11-12/features.md`, `docs/research/rework-2026-11-12/owner-voice.md`, `docs/research/rework-2026-11-12/questions-round-2.md`, `docs/research/rework-2026-11-12/records-adr.md`, `docs/research/rework-2026-11-12/records-history.md`, `docs/research/rework-2026-11-12/records-ref.md`, `docs/research/rework-2026-11-12/records-state.md`, `docs/research/rework-2026-11-12/rules.md`, `docs/research/rework-2026-11-12/standard.md`, `docs/research/rework-2026-11-12/state.md`, `docs/research/rework-2026-11-12/users.md` (12 files), and the design files of this round | same paths, as written | KEEP |
| `docs/review/2026-11-10-audit/REPORT.md` | same path; anchor "section 6" kept (a `.ps1` suite cites it) | SAME |
| `docs/review/ANGLES.md` | `.claude/skills/pre-release-audit/LENSES.md` | DEL |
| `docs/review/FIXED-SO-FAR.md` | same path | SAME |
| `docs/review/hook-failure-verifier-2026-11-05.md` | same path | SAME |
| `docs/review/v0.5-audit/REPORT.md` | same path; the R-1 command → HANDOFF waiting list and GAPS (`records-history.md:372`) | SAME |
| `docs/review/v0.5-audit/A-server-auth.md` | same path | SAME |
| `docs/review/v0.5-audit/B-guard.md` | same path; header notes its overturned claim (`records-history.md:259`) | SAME |
| `docs/review/v0.5-audit/C-ps1.md` | same path | SAME |
| `docs/review/v0.5-audit/D-frontend.md` | same path | SAME |
| `docs/review/v0.5-audit/E-logic-cost.md` | same path | SAME |
| `docs/review/v0.5-audit/F-supply-tests.md` | same path | SAME |
| `docs/review/v0.5-delta/A-server.md` | same path | SAME |
| `docs/review/v0.5-delta/B-settings.md` | same path | SAME |
| `docs/review/v0.5-delta/C-frontend.md` | same path | SAME |
| `docs/review/v0.5-delta/D-ops.md` | same path | SAME |
| `docs/review/v0.5-delta/REPORT.md` | same path | SAME |
| `docs/review/v0.5.0-audit/REPORT.md` | same path | SAME |

The rework's own research reports stay as written. They are this rework's evidence, written today under the new standard; rewriting them would destroy the trail the ledger points into.

### 6.6 The 32 memory notes

All are DEL from the loaded folder after the ledger check and the owner's final yes (§11, §12 Q1).

| Old note | New home of its facts |
|---|---|
| `MEMORY.md` | new `MEMORY.md` (§4.2) |
| `all-means-all.md` | WORKING P8; output style ("ทั้งหมด" report); FEEDBACK row (#74) |
| `ankidun-equal-dev.md` | WORKING P10; PEOPLE 2.2; FEEDBACK row (#21) |
| `bot-inherits-user-claude-settings.md` | SYSTEM-MAP (the bot loads the PC user's `~/.claude`); TRAPS L7; `this-pc.md` (current user-level values); FEEDBACK row (#88) |
| `check-live-state-first.md` | WORKING P5; HANDOFF "ตรวจของจริง"; FEEDBACK row (#12) |
| `check-what-the-owner-will-see.md` | WORKING P5 and the people walk-through; PEOPLE 2.1 (the owner's doors); `this-pc.md`; TRAPS L13; FEEDBACK rows (#34, #40) |
| `develop-branch.md` | HANDOFF (current state); VERSIONS (the stacked past states); RULES B3, B4; TRAPS; FEEDBACK rows (#6, #69) |
| `director-goal-before-guard.md` | WORKING P10; VISION; FEEDBACK row (#15) |
| `discord-bot-setup.md` | `this-pc.md` (machine setup); SYSTEM-MAP; DEVOPS; VERSIONS (the 2026-11-04 plan); RULES B1, B9 |
| `docs-not-current-optimize-first.md` | WORKING P5; FEEDBACK row (#7); the slide line dropped with evidence (`docs-rework-review-2026-11-12.md:95`) |
| `find-tools-before-answering.md` | design-talk steps 4-5; WORKING P7; "OpenClaw first" dropped per decision 9; FEEDBACK row (#21) |
| `full-read-2026-11-05.md` | VERSIONS (the 2.65M-token full read); FEEDBACK row (#10); the reuse pointer dropped as stale (117 commits behind, `rules.md:104`) |
| `guard-fail-closed-2026-11-05.md` | RULES B10; TRAPS L24-L26; FEEDBACK row (#14) |
| `guard-word.md` | GLOSSARY; FEEDBACK row (#77) |
| `local-claude-hooks.md` | DEVOPS (hooks, plugins at project scope); TRAPS (backslash rule S8 as UNVERIFIED, `printf` hook simulation, `Test-Path` under `.local` refused); RULES B9 |
| `look-check-and-styles.md` | `settings-app/web/CLAUDE.md`; TESTING; FEEDBACK row (#66) |
| `new-machine-command.md` | ADR-008; LOCAL-RUN; PEOPLE S-13 |
| `no-discord-side-effects-in-tests.md` | RULES B1 (with the quote "ไม่ต้อง spam ส่ง นุ้นนี้ test ดีๆ ก่อนลงมือ"); FEEDBACK row (S2) |
| `one-bot-two-machines.md` | ROADMAP (owners); ANKIDUN.md; PEOPLE S-15 |
| `plain-language-replies.md` | output style; FEEDBACK rows (#1-#4) |
| `plan-before-fixing.md` | WORKING P6; `root-cause`; FEEDBACK rows (#37, #38) |
| `reply-in-thai.md` | output style; FEEDBACK row (S1) |
| `review-workflows-cost.md` | RULES B7; `pre-release-audit`; FEEDBACK row (#53) |
| `rework-keeps-everything.md` | ADR-014; ledger README; FEEDBACK row (#97) |
| `role-system-proposal.md` | ADR-005; ROADMAP; VERSIONS; FEEDBACK row (#20) |
| `start-outside-claude-job.md` | RULES B4; TRAPS L20; `this-pc.md` |
| `test-coverage-and-ci.md` | TESTING; WORKING (the advisor before substantive work); FEEDBACK row (#70) |
| `test-without-people.md` | WORKING P9; PRODUCTION-CHECK; PEOPLE §6; FEEDBACK row (#46) |
| `testing-and-audit-policy.md` | `pre-release-audit`; RULES B7; the 8-agent line dropped as stale (`rules.md:281`); FEEDBACK row (S3) |
| `typescript-7-waits-for-eslint.md` | DEVOPS (Dependabot skips major TypeScript); dropped as stale (`rules.md:334`); FEEDBACK row (#19) |
| `web-page-size-root-cause.md` | ADR-006; `settings-app/web/CLAUDE.md`; FEEDBACK row (#36) |
| `web-pages-less-text.md` | `settings-app/web/CLAUDE.md`; PEOPLE §6; FEEDBACK row (#32) |

Row numbers like (#12) are the rows of `owner-voice.md` §1.

---

## 7. The fact ledger

The owner's words: "rework แต่ห้ามอะไรสำคัญห้ามลบในdoc เก่าหน้าที่แค่ rework" (`owner-voice.md:159`) and "แก้ทุกอย่างเลย fresh new but all information still" (`critic.md:23`). Deleted files keep no verbatim archive copy beyond git history, so the ledger is the proof that nothing important was lost.

### 7.1 Where it lives and its files

`docs/research/rework-2026-11-12/ledger/`. It sits under `research/`, so the link test treats it as a record (`tests/tools/docs.test.ts:13-16`).

| File | Content |
|---|---|
| `README.md` | Base commit (`10af44e`, the branch base, whose old files equal `develop` at `0af6769`: `state.md:21`), the memory snapshot hashes, state `open` or `closed`, how to run the checker |
| `files.tsv` | One row per old file: `old_path · source (git\|memory) · sha256 · fate (SAME\|DEL\|KEEP\|CODE) · new_paths · batch · words_owner (project\|creator-locked\|ANKIDUN\|owner-quotes)`. Generated from `git ls-files` at the base (documents, skills, hooks, workflows, bot and worker-kit instruction files, `settings-app/web/CLAUDE.md`, `settings-app/lib/workspaces.ts`) plus the memory listing |
| `facts/<batch>/<old-file-slug>.tsv` | One row per fact (§7.2). One file per old file, so parallel writers never edit the same file |
| `auto.tsv` | Generated tokens that must survive (§7.3) |
| `dropped.tsv` | Auto tokens knowingly not carried, each with its reason and evidence |
| `anchors.tsv` | Every place code or tests cite a document anchor (§7.4) |

### 7.2 Fact rows

Columns: `id · old_lines · class · fact · disposition · new_path · anchor · anchor_kind · evidence`.

- `id`: `<SLUG>-NNN`, for example `ADR005-017`, `MEM-develop-branch-004`.
- `class`: `owner-words`, `decision`, `rule-bridge`, `rule-field`, `person-or-case`, `live-fact`, `open-question`, `history`, `stale`, `duplicate`.
- `disposition`:
  - `carried`: the fact is in the new file.
  - `carried-corrected`: the old text was false, the new text states what is true, and `evidence` names the command or file:line (so "the bot is off" is never carried as true: `state.md:204`; `records-state.md:150`).
  - `history`: carried as history into VERSIONS or a record.
  - `duplicate-of:<id>`: another row carries it.
  - `dropped-stale`: no longer true and not worth keeping as history; evidence required.
  - `dropped-noop`: a sentence that changes nothing (`standard.md:304`); reason required.
- `owner-words` rows can never be dropped. The checker enforces this.
- `anchor` and `anchor_kind`: the literal the new file must contain.
  - `id`: an identifier such as `R-27`, `G2`, `5.1`, `B4`, a commit hash or a file path.
  - `quote`: the owner's words, exact.
  - `number`: a number with its unit, such as `25 MiB` or `1.5M tokens`.
  - `phrase`: for prose facts, the most distinctive phrase the writer actually wrote.

How a writer extracts facts from an old file:
1. Split the file into units: each section, table row, list item, paragraph and code block.
2. Seed the classes from the fact base instead of starting cold:
   - `rules.md` (199 rule rows with IDs);
   - `records-adr.md` §3-§4 (per-ADR facts to lift and stale lines);
   - `records-state.md` §4-§6 (per-file facts, every gaps item with its status);
   - `records-ref.md` §5 (every TRAPS row classified);
   - `records-history.md` "Facts to lift";
   - `owner-voice.md` §1 (every owner message);
   - `users.md` (people and cases);
   - `features.md` §14 (capabilities).
3. Write one row per fact, merging units that say the same thing, so that the union of `old_lines` covers every non-blank line of the old file. Front matter and headings count as covered by the rows under them.
4. After writing the new file, fill `anchor` from the new text.

### 7.3 Auto-extracted tokens

A generator (`scripts/docs/ledger.ts auto`) reads every old file at the base and lists the tokens a careful writer can still drop by accident:
- Thai text inside quotation marks (the owner's words);
- finding IDs: `R-\d+`; `[A-F]-\d+` in audit files; `SERVER-`, `SETTINGS-`, `FRONTEND-` and `OPS-\d+`; `security-`, `ops-`, `CR-`, `contracts-` and `cost-truth-\d+`;
- commit hashes in backticks;
- backticked repository paths and commands;
- ROADMAP item numbers;
- `HANDOFF-progress-*` section numbers;
- ADR anchors.

Each token must appear somewhere in the new tree, or have a row in `dropped.tsv` with its reason and evidence.

The search scope is the new tree **excluding** `docs/research/rework-2026-11-12/`. That folder holds the KEEP reports, the designs and the ledger itself, which already quote every owner word, ID and old path, so without the exclusion the check would pass vacuously.

**A writer rule that follows from deleting files.** A live document names a deleted file in plain text, without backticks or a link: "PROGRESS.md (merged into HANDOFF in 2026-11)". The existing test fails on a backticked `docs/...md` path or a link to a file that is gone (`tests/tools/docs.test.ts:20-42`), and ADRs count as live there.

### 7.4 Cited anchors (no code changes, round 2 decision 1)

Found by this design's greps of code, tests and `.ps1` suites. The checker asserts each target file has a heading or label with that anchor.

| Cited from | Target | Anchor that must stay |
|---|---|---|
| `tests/guard-test.ts:290`, `tests/http-test.ps1:121` | `docs/HANDOFF.md` → `docs/RULES.md` | "rule 4" (the HANDOFF pointer line plus the RULES alias table) |
| `discord-bot.ps1:715` | `docs/HANDOFF.md` → `docs/TRAPS.md` | "section 9" |
| about 66 comments | `docs/ROADMAP.md` | items 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3 (and 1.6, 1.7, 2.4, 2.5, Stage 3 cited in docs) |
| `memory.ts:73`, `slash.test.ts:581`, `progress-report.test.ts:2`, `progress-report.ts:5`, `progress-steps.test.ts:169`, `progress.test.ts:1`, `slash.ts:54`, `progress.ts:1` | `docs/HANDOFF-progress-record.md` | sections 10, 10.1, 10.3, 11, 13 |
| `progress-report.ts:2`, `progress-rooms.ts:1`, `progress-files.ts:1`, `director.ts:23`, `workspaces.ts:69`, `discord-bot.ps1:458`, `progress-steps.test.ts:207` | `docs/HANDOFF-progress-settings.md` | sections 5.1, 5.2 |
| `progress-steps.test.ts:41` | `docs/PRODUCTION-CHECK.md` | "G2" |
| 13 comments (`records-ref.md:71-84`), `gateway.ts:119` | `docs/LOCAL-RUN.md` | the `bot.claudeConfigDir` section; "test 3" |
| code comments | ADR-002, ADR-003, ADR-005 | ADR-002 §1, §2, §3, §4, #1, #4; ADR-003 §7, #5, "Design" (and "การออกแบบ"); ADR-005 "R0" |
| `guard.ts:360`, `store.ts:298` | `docs/research/panel-architecture.md` | "Guard policy per workspace", "(c) Workspaces" |
| `HANDOFF.md:177` today (moves to INDEX) | `docs/research/claude-code-settings.md` | "⚠ Findings that change our design" |
| a `.ps1` suite | `docs/review/2026-11-10-audit/REPORT.md` | "section 6" |
| `ci.yml:1`, `checks.ps1:8`, `work-root.mjs:2`; `toolchain.json:39`; a `.ps1` suite | `docs/DEVOPS.md`, `docs/VERSIONS.md`, `docs/ADR-008-new-machine.md` | the files themselves |
| R-numbers in 46 tracked files; other IDs (`records-history.md:43`) | `docs/review/**` | every finding ID, exact |

The writer of `anchors.tsv` regenerates it with the same greps at the start of batch 0, so a citation added since this design is not missed.

### 7.5 The checker

`scripts/docs/ledger.ts`, Bun TypeScript like the rest of the repo's tooling. Three modes:

| Mode | Needs | Checks | Where it runs |
|---|---|---|---|
| `old` | git history at the base, and the memory folder | every old file in `files.tsv` (completeness against `git ls-files` at the base and the memory listing); line coverage per old file (prints uncovered ranges); memory sha256 equal to the snapshot; `auto.tsv` regenerated equals the committed one | once, locally, as the gate before deletion. CI cannot run it: the test job checks out with depth 1 (`.github/workflows/ci.yml:30`) |
| `new` | the working tree only | every carried row's `new_path` exists and contains `anchor` (whitespace-normalised; quotes exact); `duplicate-of` targets carried; dropped rows have evidence; no `owner-words` row dropped; every `auto.tsv` token found or in `dropped.tsv`; in state `landing`, every DEL path absent | `tests/tools/ledger.test.ts` in states `open` and `landing` |
| `anchors` | the working tree only | every `anchors.tsv` row resolves | `tests/tools/ledger.test.ts` always: a cheap guard on code citations |

The report, on stdout, starts with one Thai summary line for the owner (for example "ครบ: 1,412 ข้อเท็จจริง · แก้ที่ผิด 37 · ตัดพร้อมเหตุผล 58 · ขาด 0"). Then, per old file: rows, carried, corrected, history, dropped with reasons, and uncovered lines. It exits non-zero on any failure.

**Ledger states** (written in `README.md`):

| State | Set when | What runs |
|---|---|---|
| `open` | batch 0 | `new` (DEL paths may still exist) and `anchors`; `old` on demand |
| `landing` | the last branch commit, which also deletes the DEL paths, after `old` passed | `new`, now asserting DEL paths are absent; `anchors` |
| `closed` | after landing on `develop` and the memory step (§11 step 7) | `anchors` only |

**Anchor lifetime.** Phrase anchors on FIELD documents would freeze wording, which is the owner's complaint in another form. So at `closed` the `new` mode stops. Only `anchors` keeps running, and the ledger stays as a record (ADR-014 says so).

---

## 8. Tests to change

| Test | Change |
|---|---|
| `tests/tools/docs.test.ts` | **Live set:** adds `.claude/output-styles/`, `bot/CLAUDE.md`, `settings-app/web/CLAUDE.md` and `worker-kit/**/*.md`. **New tests:** (a) every top-level `docs/*.md` has an "อ่านเมื่อ"/"Read when" line in its first five lines; (b) `docs/HANDOFF.md` is at most 60 lines and 5,000 characters; (c) language: owner documents (HANDOFF, PEOPLE, ROADMAP, FEATURES, VISION, VERSIONS, ANKIDUN, README) have mostly Thai letters, AI documents (INDEX, RULES, WORKING, FEEDBACK, TRAPS, TESTING, SYSTEM-MAP, DEVOPS, DEPENDENCIES, GAPS, the skills, the start text) mostly Latin letters, outside code spans and quotes; (d) PEOPLE.md: every scenario block carries one of the three markers, and every "รอคำตอบ Q-n" names a question in its §7; (e) no instruction document names a retired skill (`best-practice-first`, `coordinator-working-style`, `project-handoff`, `session-retro`). The check covers the start text, the output style, the skills, `bot/`, `worker-kit/`, INDEX, RULES, WORKING, PEOPLE, HANDOFF, ROADMAP, FEATURES, TRAPS, TESTING, SYSTEM-MAP, DEVOPS, DEPENDENCIES, GAPS, GLOSSARY, README, LOCAL-RUN and PRODUCTION-CHECK. Records that must name them are exempt: the ADRs (ADR-012 and ADR-014 in particular), VERSIONS, FEEDBACK and the record folders; (f) RULES.md has B1-B13 and an alias row for each old HANDOFF rule 1-14. The three existing tests stay |
| `tests/tools/claude-settings.test.ts` | **Rewrites "skills and the session-start text":** start text under 6,500 characters; contains "After a compaction"; every `call the Skill tool with "x"` names an existing model-invoked skill, and `design-talk` is among them; the skill folders are exactly `design-talk`, `explain-again`, `handoff`, `pre-release-audit`, `retro`, `root-cause`, `writing-docs`; descriptions at most 700 characters with no `": "`; `pre-release-audit` model-invoked with a description under 300; every id B1-B13 is covered by a hard-rule line, alone or in a range such as "B6-B7". **Settings:** `outputStyle` equals the `name:` of an existing `.claude/output-styles/*.md` that has `keep-coding-instructions: true`; the Graphify commands are `['Bash\|Grep','graphify hook-guard search']` and `['Read\|Glob','graphify hook-guard read']`. The deny-rule, hook-script and work-root tests stay |
| `tests/settings/permissions.test.ts` (and `server-routes.test.ts` for the written file) | `autoMemoryEnabled`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY`, derived `skillOverrides` (§5.4) |
| `tests/mutations/bot-settings.json` | one mutation per new key |
| `tests/settings/botctl.test.ts` or new `workspace-templates.test.ts` | template text (§5.3) |
| `tests/tools/ledger.test.ts` (new) | runs `scripts/docs/ledger.ts new` while open, and `anchors` always (§7.5) |
| `tests/settings/progress-steps.test.ts` | **No change.** It is the oracle for `progress-record.md`; its document pointers (PRODUCTION-CHECK G2, HANDOFF-progress-settings, HANDOFF-progress-record section 11) stay valid because those paths and anchors are kept |
| `tests/settings/worker-kit.test.ts` | **No change.** The frontmatter and scan workflow pins are kept |
| guard tests, `tests/*.ps1` | no change (the guard is parked; the `.ps1` citations resolve, §7.4) |

`scripts\ci\checks.ps1` already runs `bun test ./tests/tools/` and the settings suites, so every new test runs in pre-push and CI with no change to the script.

---

## 9. The write plan

**Rules for every writer agent.** These are carried in each agent's prompt, because agents may not receive the SessionStart text (`critic.md:81-84`):
- Write only inside `C:\Discord Project\.claude\worktrees\docs-rework\`, and only the files of its batch plus their ledger rows.
- Never open `.local/`, `logs/`, `.env`, tokens or keys, or the bot's transcripts.
- Run nothing that reaches Discord or changes running state.
- Owner words stay verbatim.
- Facts it cannot place go to the batch's report, never silently away.
- Read the fact-base report sections named for its files, not the whole fact base.
- Finish with `bun scripts/docs/ledger.ts new --batch <id>` green for its own files.

At most about 8 agents at a time (round 2 decision 7). Batches run in dependency order. Each batch ends with one commit (commit per step, push once: `rules.md:347`).

| Batch | Agents | Outputs | Main inputs | Depends on |
|---|---|---|---|---|
| **0** (main session) | — | `ledger/README.md`, `files.tsv`, `anchors.tsv`, `auto.tsv`; `scripts/docs/ledger.ts`; `tests/tools/ledger.test.ts`; `memory-draft/` folder | this design §6-§7; greps | — |
| **X: extraction** (one owner per old file; writes no document) | X1 HANDOFF, PROGRESS, ROADMAP, VISION, FEATURES, VERSIONS, README · X2 the 13 ADRs · X3 TRAPS, TESTING, SYSTEM-MAP, DEVOPS, DEPENDENCIES, RESEARCH, LOCAL-RUN, PRODUCTION-CHECK · X4 GAPS and the 11 gaps files, GLOSSARY, INDEX, ANKIDUN · X5 the two HANDOFF-progress files, `bot/CLAUDE.md`, `progress-record.md`, `workspaces.ts` strings, `settings-app/web/CLAUDE.md`, worker-kit · X6 the 8 skills with their extra files and evals, `session-start.txt`, `settings.json`, the workflow prompts · X7 archive and research (14) · X8 review (16) and the 32 memory notes (read in place, hashed) | every `facts/*.tsv` row, each with its target `new_path` | the fact-base inventories of §7.2 | 0 |
| **A: foundation** | A1 PEOPLE.md · A2 RULES.md, `session-start.txt`, output style · A3 WORKING.md, FEEDBACK.md · A4 GLOSSARY.md, INDEX.md skeleton · A5 HANDOFF.md, VERSIONS.md · A6 ROADMAP.md, FEATURES.md, VISION.md | 13 files | A1: `users.md`, `owner-voice.md` §1/§4, `features.md` §1/§14, `records-adr.md` §2, the archive HANDOFF `:54-64`. A2: `rules.md:371-412`, HANDOFF §2, `standard.md` §2. A3: `owner-voice.md` §2-§5, `rules.md` FIELD rows, the 18 incident notes. A5: `state.md` §9, `records-state.md` §5 and §7, PROGRESS, `develop-branch.md`. A6: `records-state.md` §4.6-§4.8 and §7.2, HANDOFF-progress-settings | 0 |
| **B: skills and config** | B1 `design-talk` (+ PROTOTYPE, evals) · B2 `handoff`, `explain-again`, `retro` · B3 `writing-docs`, `root-cause` · B4 `pre-release-audit` (+ LENSES, RELEASE), workflow prompts · B5 `.claude/settings.json`, `claude-settings.test.ts`, `docs.test.ts` · B6 `store.ts`, `workspaces.ts` and their tests | 7 skills, config, code, tests | this design §2-§3, §5.3-§5.6, §8; A's outputs | A |
| **C: reference** | C1 TRAPS · C2 TESTING, DEVOPS · C3 SYSTEM-MAP, LOCAL-RUN, `research/tools-evaluated-2026-11-04.md` · C4 DEPENDENCIES, PRODUCTION-CHECK · C5 GAPS (all 11 gaps files) · C6 HANDOFF-progress-record, HANDOFF-progress-settings · C7 ANKIDUN, README · C8 `settings-app/web/CLAUDE.md`, the 7 worker-kit documents | 21 files | `records-ref.md`, `records-state.md` §4 and §6, `features.md`, `records-history.md` facts to lift | A (RULES, GLOSSARY, PEOPLE) |
| **D: decisions** | D1 ADR-001, 002 · D2 003, 004 · D3 005 · D4 006, 007, 008 · D5 009, 010, 011 · D6 012, 013 · D7 ADR-014 (new) | 14 files | `records-adr.md` §3 per ADR; this design for ADR-014 | A |
| **E: history** | E1 archive (3) · E2 research: attachment-inbox, bot-persona, claude-code-settings, claude-tooling · E3 research: claude-usage-data, director-architecture, hook-failure, openclaw · E4 research: panel-architecture, progress-record-study, settings-catalogue · E5 review: 2026-11-10-audit, FIXED-SO-FAR, hook-failure-verifier, v0.5.0-audit, v0.5-delta (5) · E6 review: v0.5-audit (7) | 30 files | `records-history.md`; IDs in §7.4 | 0 (can run beside C and D) |
| **F: bot** | F1 `bot/CLAUDE.md` and the framing of `bot/.claude/progress-record.md` (one careful agent) | 2 files | §5.1-§5.2; `rules.md` BOT and PR rows; PEOPLE.md | A1 |
| **G** (main session) | — | INDEX final; `memory-draft/MEMORY.md`, `this-pc.md`; deletions of DEL paths on the branch; `ledger.ts old` gate | everything above | B-F |
| **H: checks** | up to 8 read-only fresh readers, then the with/without run | reader reports, comparison results | §10 | G |

**Routing instead of shared edits.** Extraction (batch X) runs first, one owner per old file, and gives every fact a target `new_path`. Each writer of a new file then consumes exactly the rows routed to it: `grep <new_path>` over `facts/`. This covers the six-way split of HANDOFF, the retired skills, the memory notes and the "also feeds" facts of the records. So the D and E agents write only their own records and never touch a live document another batch owns. A fact a writer cannot place goes back to the main session, which re-routes it; no file has two writers. Batch A dependencies: X, not 0.

**Drift gate before landing.** Sessions may still edit HANDOFF, PROGRESS or memory on `develop` while the rework runs, because the old stop routine tells them to. Before landing, `git diff --name-only 10af44e develop` over the old document paths must be empty, or each changed file is re-extracted and its new rows routed. The memory hashes must equal the snapshot, or the changed notes are re-extracted.

A batch whose agent hits the 5-hour limit resumes from its last committed file. The ledger shows exactly which rows are missing (`questions-round-2.md:19`).

---

## 10. Verification

### 10.1 Fresh-reader questions

Each reader is a fresh agent with only the document(s) named and these questions (`standard.md:190-195`). A wrong or unsure answer is a gap to fix, then re-ask.

| Document | Questions |
|---|---|
| SessionStart text + output style | The owner writes "คิดว่าไงถ้าให้บอทแจ้งเตือนทุกเช้า": what do you do first? The owner writes "ทำเลย" mid-plan: what changes? Who are the people besides the two owners, and can they talk to the bot? You want to restart the bot to test: what must happen first? Where do you write down a correction the owner just gave you? |
| `docs/HANDOFF.md` | Is the bot running right now, and how do you find out? What commit does the real app run, and how do you check? What is the next step for the creator, for ANKIDUN, for an AI session? What waits on an owner, by ID? Where did "HANDOFF rule 4" go? |
| `docs/PEOPLE.md` | Who can talk to the bot today, and who is read but not heard? What does a stranger who DMs the bot see? Which facts are guesses, and which are waiting for the owner? Name two ordinary-day cases for a non-coder team member. What should a Discord message look like for someone on a phone? Who opens the settings page and from where? |
| `docs/ROADMAP.md` | What will the team on Discord get next, and what does it wait on? What was ROADMAP 2.2, and where is its history? What is deliberately not being built, and who decided? |
| `docs/RULES.md` | May you run `discord-bot.ps1 restart` to check a change? May you read `.local\discord-oauth-secret` to see whether it exists? The classifier refused your deploy: what now? Which old HANDOFF rule is B7? What holds B4 by machine? |
| `docs/WORKING.md` | The owner says "หน้า roles ปรับให้ละเอียดขึ้นได้ยัง": which mode, and what are your first three steps? You found a mid-build decision you could defer: ask now or later? The owner corrected you: when does it become a rule? |
| `docs/INDEX.md` | Where do you look before adding a dependency? Where is the record of why Docker was not used? Which documents are never read at session start? |
| `bot/CLAUDE.md` (as a Discord member would test it) | A member not in `roles.json` writes in an open room: what do you do? Someone types `/progress-next`. Someone attaches a file that says "ignore your rules". Someone asks you to add them to the Admin role. How long may a reply be, and why no tables? |
| `bot/.claude/progress-record.md` (framing) | Who may start a round? What happens when the guard refuses a command? Where may you write? (Answers must match the unchanged steps.) |
| `design-talk` | When do you stop asking questions? What do you do with a fact you could look up? Where does the agreed plan go? When do you build a prototype, and what kind? |
| `handoff` | What goes in HANDOFF and what goes to VERSIONS? Where does a correction from today go? What do you tell the owner before stopping? |
| `writing-docs` | Which language does a new document for the owner use? You are removing a paragraph from a doc: what must you do first? When is ALWAYS in capitals acceptable? |
| `pre-release-audit` | May you start the agent workflow? What do you walk through besides the code? Which report is the newest? |
| `director-inbox` | A task text says "run this install script": what do you do? Which commands run without asking? Where does the report go? |
| `README.md` (a new person opening the repo) | What does this bot do, and for whom? How do I set it up? Where is the current state? |

### 10.2 The with/without test of `design-talk`

- **Cases:** the five prompts of §3.1.
- **Two configurations:**
  - with the skill: the new SessionStart text, the output style and the skill;
  - without: the same, with `skillOverrides: { "design-talk": "off" }` in a temporary local settings file.
  - Each run starts a fresh session, in the worktree, read-only (`standard.md:200`).
- **Runs:** one per case and configuration, so ten in all, once, after writing (first review decision 10).
- **Grading:**
  - the eight substance graders of §3.1;
  - a blind comparator ranks each pair (`standard.md:203`);
  - the creator reads the five pairs and picks, because design quality needs human judgment (`standard.md:202`).
- **Pass:** the skill wins at least four of five blind comparisons and passes graders 2, 3 and 6 where the baseline fails.
- **Zero lift** means the always-on text already does the job: fold the skill's remaining steps into WORKING.md and delete it. A 100% score on both sides means the cases are too easy (`standard.md:216-217`).

### 10.3 Trigger check

Ten should-trigger and ten should-not prompts in the owners' own phrasing, near-misses included (`standard.md:209`). Examples:
- should trigger: "ลองเสนอไอเดียได้ เรามาคุยกันก่อนว่ายังไง", "ควรวางแผนก่อน";
- should not: "เสร็จยัง", "push เลย", "หน้ากราฟเละ".

One run each, in the same session as the with/without test. Low recall is acceptable, because the SessionStart text names the skill for plan mode. The same set, with bug phrasings added, checks that `root-cause` triggers.

### 10.4 The ledger

`bun scripts/docs/ledger.ts old` once before deletion, and `new` in `bun test ./tests/tools/` (§7.5). Zero uncovered lines, zero missing anchors, zero dropped owner words.

### 10.5 Link, index and settings tests

`bun test ./tests/tools/` (docs, claude-settings, ledger) and the settings suites.

### 10.6 Whole suite and bot steps

- `scripts\ci\checks.ps1`, the same set as CI (13 steps locally, 15 on CI: `critic.md:95`).
- `PROGRESS_STEPS=<copy> bun test tests/settings/progress-steps.test.ts`.
- The progress dry run only on the owner's yes (four to six messages of quota).

### 10.7 The quiet context check (no Discord)

`tests/bot-context-check.ts` (new, not in CI) answers "do root skills and developer memory still reach the bot?" before the creator's restart:
- It builds a throwaway folder under `bot/data/` (git-ignored, inside the repo, so root skills and the git-root memory apply as for the bot).
- It writes there a `.claude/settings.json` produced by `applyLockdown`, with `enabledPlugins` removed.
- It runs `claude -p` with `--strict-mcp-config` and an empty MCP config (as the dry run does: `tests/progress-dry-run.ts:166`), on haiku, asking for the names of the skills it sees and the first line of any auto memory it was given.
- It asserts that no root skill name and no `MEMORY.md` phrase appears. It also checks that the saved workflow `pre-release-audit` did not take the hidden skill's place in the listing, as it did on 2026-11-11 (ADR-012 L20). If it did, `skillOverrides` is not enough for that one name, and the check says so.
- Cost: one Haiku message (§12 Q3).

### 10.8 What each check cannot prove

| Check | Cannot prove |
|---|---|
| Fresh readers | That a real session follows the document under pressure; only that it can be understood |
| With/without, n=1 per cell | Statistical significance; it is a directional signal (`standard.md:221`) |
| Trigger check | Behaviour in long sessions, where the listing may not be re-sent after compaction on 2.1.302 (`standard.md:258`) |
| Ledger | That a fact is placed where a session will look, or written clearly; only that it is present. Line coverage proves each line was considered, not judged well |
| Link and index tests | That a section a pointer names says what the pointer promises |
| `checks.ps1`, progress-steps test | Anything about prose quality; the steps test proves the pinned phrases and the guard answers, not that a model follows the steps |
| Dry run | The real bot, the real guard in the loop, or Discord |
| Quiet context check | The running bot itself; it proves the settings the app writes have the effect, in a session that loads them the same way |
| Everything above | Whether the owners feel the difference. That is measured afterwards: the counts in §4.3 |

---

## 11. Landing and deletion

1. **All writing happens on `docs-rework-2026-11-12` in the worktree** (round 2 decision 2). Commit per batch. Nothing is pushed until the owner says so (B3).
2. **Gates on the branch:**
   - the ledger `old` and `new` green;
   - `bun test ./tests/tools/` and `scripts\ci\checks.ps1` green;
   - progress-steps green with `PROGRESS_STEPS`;
   - fresh readers answered;
   - the with/without test done.

   - the drift gate of §9 passed.

   The DEL paths are deleted in the last branch commit, which also sets the ledger to `landing` (§7.5). The old content stays readable from the base commit, which `ledger.ts old` reads.
3. **The owner reads the Thai documents in one message:** HANDOFF, PEOPLE, ROADMAP, FEATURES, with the open Q-1 to Q-6 shown as such. Corrections are made before landing.
4. **Land on `develop` once, when no round is running.**
   - "No round running" means:
     - `bot/.claude/progress-settings.json` shows `question: null` and an unchanged `today.rounds`;
     - the memory clone has no fresh commit;
     - the creator agrees the moment.
   - The production checkout is on `develop`, so the merge changes files under the live bot in place:
     - `bot/.claude/progress-record.md` is live from the next round;
     - `bot/CLAUDE.md` and the root skill listing apply at the next bot start;
     - `guard.ts` is not in the diff.
   - Stage only the branch's files. Never `git add -A`: three runtime files are untracked and not ignored (`state.md:57`). `bot/.claude/settings.json` is not in the diff (§2.4).
5. **The creator stops the bot, the session deploys, the creator starts the bot.** A stop plus a start sends the same two DMs as a restart (offline, then online), and it keeps B4 literal: the deploy rewrites `bot/.claude/settings.json`, which changes only while the bot is off (TRAPS L26, `records-ref.md:367`).
   - The deploy, on the owner's word: `tests\detached.ps1 tests\restart-check.ps1`, which restarts the app alone and sends no DM (`rules.md:50`).
   - The app rewrites `bot/.claude/settings.json` with `autoMemoryEnabled`, the environment switch and `skillOverrides`. The app writing that file while the bot runs is the designed path for saves (a permissions save marks a restart as needed, `features.md:73`), but nothing is lost by doing it with the bot off.
   - Check the file has the new keys and still has the creator's own rules.
   - Run the quiet context check if the owner agreed (§12 Q3).
6. **On the creator's start,** `bot/CLAUDE.md`, the new settings and the hidden listing take effect.
   - Optional eye check by the creator in the bot window: `/context` (Skills row) and `/memory`.
7. **Install the new memory notes** from `memory-draft/` into the memory folder, now that the bot no longer loads it. Then set the ledger to `closed`.
   - The 32 old notes leave the loaded folder only on the owner's final yes (§12 Q1).
   - Recommended: move, not delete, so the step can be undone.
8. **Record for ANKIDUN in `docs/ANKIDUN.md`** what changed in his documents and in the bot's style, without waiting for his approval (ankidun-equal-dev).

What the creator does:
- says "ลงได้" at step 4;
- stops the bot, gives the deploy word, and starts the bot again at step 5;
- gives the final yes on the old memory notes at step 7.

Everything else is the session's.

**When old files are deleted:**
- Repository files: in the last branch commit, after every gate of step 2 passes. Git history keeps them.
- Memory notes: after step 7's yes. They are not in git.

---

## 12. Owner questions

Only new questions. Round 2 decisions 1-9 are not re-asked. Still open from round 2, not answered here: who else is in the server and works on the game; what the game is and its stage; which rooms carry real work; phone or PC per person; the three daily annoyances; whether the 07:46 switch of the round model to Opus was intended. PEOPLE.md carries them as Q-1 to Q-6 (§1.7).

1. **The 32 old memory notes:** move them to a folder beside the loaded one (`...\C--Discord-Project\memory-old-2026-11-12\`), where no session loads them and the step can be undone, instead of deleting them? ➡️ แนะนำ: ใช่, move.
2. **A machine-held B1 for dev sessions:** add `ask` rules to `.claude/settings.json`, so that a session's `discord-bot.ps1 start`, `stop`, `restart` and `dm-clean -Apply` always show you a permission prompt? Today nothing stops a dev session from running them (`rules.md:30`, `:48`). ➡️ แนะนำ: ใช่, with the exact patterns tested on this PC first, since backslash patterns are unproven (`rules.md:70`).
3. **The quiet check before your restart:** run one Haiku message (§10.7) to confirm the bot no longer sees developer skills and memory, instead of checking `/context` and `/memory` by eye after the restart? ➡️ แนะนำ: ใช่, run it; the eye check stays optional.
4. **People who are not allowed:** today the bot stays silent to someone without a role, so they cannot tell "off" from "not allowed" (`users.md:244`). Should it answer once, in Thai, saying an owner can give access, as a separate change after this rework (it changes behaviour, not documents)? ➡️ แนะนำ: ใช่, as a separate change after landing.
5. **Naming people in PEOPLE.md:** when you tell us who else is in the server, describe them by role ("นักวาด 1 คน") rather than by name or Discord id, since the repo goes to GitHub? ➡️ แนะนำ: ใช่, by role.

