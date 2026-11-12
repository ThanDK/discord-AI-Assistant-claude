# Records and state documents: what each one means for the rework (2026-11-12)

Reader: the team building the fact base for the documentation rework. Scope: `docs/HANDOFF.md`, `docs/PROGRESS.md`, `docs/ROADMAP.md`, `docs/VISION.md`, `docs/FEATURES.md`, `docs/VERSIONS.md`, `docs/ANKIDUN.md`, `docs/GAPS.md` and all 11 files in `docs/gaps/`, `docs/HANDOFF-progress-record.md`, `docs/HANDOFF-progress-settings.md`, `docs/GLOSSARY.md`, `docs/INDEX.md`, `README.md`. Every file was read in full. The existing skills were not used as guidance. Where a skill file is cited, it is cited as evidence of what the system does today.

The owner's complaint that started the rework: "ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้ เช่น หลักการคิด quality of life หรือหลักการออกแบบ case ที่ user จริงใช้ไม่เคยคิดได้ เลยไม่เคยมีแผน และทำให้งานออกมาต้องสั่งใหม่จนเปลืองโควต้า". That complaint bears directly on these files. ROADMAP, FEATURES and HANDOFF record what was built and when. None of them is a plan written around what people will get.

## 1. Live checks made for this report

| Check | Command | Output (2026-11-12, about 08:24 +07:00) |
|---|---|---|
| Bot and app | `.\discord-bot.ps1 state` | `{"running":true,"serverUp":true,"claudePids":[13664],...,"since":"2026-11-12T07:36:14.6221920+07:00","tokenSet":true}` |
| Commit the real app runs | newest folder in `%USERPROFILE%\DiscordBotReleases` | `91161760a595` written 2026-11-12 07:04:24 (then `78a4e1b057d1` 11-11 20:06, `8528f2827a8c` 11-11 18:24). `curl http://127.0.0.1:7878/health` answers only `ok`, so this is the newest release copy, not a confirmed running commit |
| Branches | `git branch -a -v`, `git log origin/main..develop` | `origin/main` = `7b2b655` (2026-11-11 18:27). `develop` = `origin/develop` = `0af6769`. `origin/main..develop` = **13 commits** (`8bf3ed3` … `0af6769`: `/progress-record`, `/status`, their settings). The **local `main` ref is stale** at `6b07f9c` ("behind 27"), so `git log main..develop` gives a wrong answer on this PC |
| Tags | `git tag -l` | `v0.3.0`, `v0.4.0`, `v0.6.0` (→`17bbce6`), `v0.6.1` (→`25198da`). No `v0.5.6` tag. `git describe --tags develop` = `v0.6.1-53-g0af6769` |
| CI | `gh run list --branch main --limit 5` | latest `7b2b655 push completed success`, `8528f28 ... success`. `--branch develop` returned **no runs** |
| Memory clone | `git -C bot/repos/memory log -6` (subjects only) | `22709fc 2026-11-11 20:25 progress-0001`, `7779588 20:22 progress-0001-ask`, `db6a3bf 17:09 template`. No `progress-0002`. Working copy: ` M notes/progress/STATUS.md`, ` M notes/progress/page.html` |
| Game repo clone | `Get-ChildItem bot\repos -Directory` | only `memory` |
| Git version | `git --version` | `git version 2.56.0.windows.4` |
| Doc commit time | `git log -1 --format=%ci 0af6769` | `2026-11-12 07:07:28 +0700`. "Bot off at 07:00" was true when written. The bot started 29 minutes later |

## 2. Claims of the first review, checked

`docs/research/docs-rework-review-2026-11-12.md` was treated as a claim, not as truth.

| Review claim | Result | Evidence |
|---|---|---|
| HANDOFF and PROGRESS say the bot is off, but it runs since 07:36 | **Confirmed** | `HANDOFF.md:135`, `PROGRESS.md:14,27` vs `state` above |
| PROGRESS duplicates HANDOFF almost entirely | **Confirmed, and worse:** it also holds a false line | `PROGRESS.md:8` "v0.6.1 อยู่ใน `main` และ `develop` (commit เดียวกัน)" vs 13 commits in `origin/main..develop` |
| ROADMAP rows are history, not a plan of what people get | **Mostly confirmed** | Stage 0, 1 and 2.1–2.3 are status cells (`ROADMAP.md:13-40`). Only 2.4, 2.5, Stage 3 and the hand-over table are forward-looking (`:41-66`), and none of them says who gets what |
| VISION has a goal and no people | **Confirmed** | `VISION.md` names roles (director, workers, owners, `:21-24`) and pages, not who uses the bot or how. The only people-shaped line is the sketch's "มือถือ / PC" (`:63`) |
| FEATURES: "not read, do later" | **Read now:** its counts and several rows are false (§4.5) | |
| README: "ไม่แตะ" (not opened) | **Wrong:** README has false statements (§4.1) | `README.md:94-99,193` |
| GAPS: "keep" (header only) | **Too light:** stale items, closed items left in place, and IDs that are not unique (§6) | |
| HANDOFF-progress-record: "ไม่แตะ" | **Partly right:** keep the creator's locked words. Its own status line is false (§4.11) | `HANDOFF-progress-record.md:4` |
| HANDOFF §2 rule 12 says "work on `main`", but work is on `develop` | **Confirmed** | `HANDOFF.md:102` vs `README.md:166` "ทำงานบน `develop`" |
| Rule 14 still says an 8-agent audit workflow | **Confirmed** | `HANDOFF.md:113`. The memory index line "No multi-agent audits — owner 2026-11-10: audit alone in the main session" says the opposite |
| Rule 10's example says Claude cannot run `restart-check.ps1` | **Confirmed contradiction** | `HANDOFF.md:100` vs `HANDOFF.md:12` "deploy ด้วย `tests\detached.ps1 tests\restart-check.ps1`" |
| HANDOFF is 67 KB | **Confirmed** | `wc -c`: 67,664 bytes |
| LOCAL-RUN and PRODUCTION-CHECK are ANKIDUN's | **Supported, not proven** | both created by a git author other than the creator's (`9e4a512`, `5b0d682`, author `DeepTutorAi`, 2026-11-05). Later edits are mixed. Nothing in the repo states that this git name is ANKIDUN (UNVERIFIED) |
| ANKIDUN.md is ANKIDUN's | **Not his words** | Created by the creator's side on 2026-11-11 (`6d6d66c`, 4 of 4 commits). Its own first line says it moved from HANDOFF's "ถึง ANKIDUN" section. It is a letter to him |

## 3. Structural findings across the set

These explain why the files drift. Each one constrains the new design.

1. **One status fact is written in five documents plus memory at every session end.** The current stop routine (`.claude/skills/project-handoff/SKILL.md:45-47`, cited as evidence) says to update HANDOFF ("ตอนนี้", §5, §6, §10), then PROGRESS, VERSIONS, GAPS and FEATURES "where something changed", then the memory notes. That is why "the real app runs X" appears in at least nine places with six different commits (§5, fact A).
2. **PROGRESS is written at every stop but never read at start.** The start step reads `docs/HANDOFF.md` "from the top through §2, then §5 and §6" (`SKILL.md:14`). Yet `INDEX.md:10` lists PROGRESS under "อ่านทุก session".
3. **Live state is written as prose and goes stale within the hour.** `HANDOFF.md:21` tells the reader to check live state. Lines 135 and `PROGRESS.md:14,27` state "บอตปิดอยู่" as fact anyway, and it stopped being true 29 minutes after the commit (§1).
4. **Section pointers rot and nothing catches it.** `tests/tools/docs.test.ts:20-50` checks that linked *files* exist, not sections. Dead section pointers found:
   - FEATURES `:30-31` → "HANDOFF §6 งานส่งต่อให้ผู้สร้าง". That list moved to `archive/` (`ROADMAP.md:60`).
   - VISION `:33` → "ROADMAP 'Decisions to review'". That section exists only in `archive/` (`grep`: archive files, ADR-002, PRODUCTION-CHECK, VISION).
   - ROADMAP `:26,29,39` → "Production check list below". That list moved to `archive/ROADMAP-autonomous-run-2026-11-04.md` (`ROADMAP.md:72`).
   - `gaps/security.md:5` → "HANDOFF §4 'DM แจ้งเตือน'". §4 is now a one-line pointer (`HANDOFF.md:121-123`).
   - `gaps/security.md:21` → `server.ts:933`. `server.ts` has 793 lines (`wc -l`).
   - `VERSIONS.md:14` → "ตัวเลขใน HANDOFF แถว v0.6.1". There is no such row.
5. **Code and tests cite document numbers, so renumbering breaks them silently.**
   - About 40 comments cite "ROADMAP 1.1 / 1.2 / 1.3 / 1.4 / 1.5 / 2.1 / 2.2 / 2.3", for example `discord-bot.ps1` (10 lines, `grep -c ROADMAP`), `tests/settings/schema.test.ts`, `tests/release-test.ps1` and `settings-app/server.ts`.
   - Others cite "HANDOFF rule 4" (`tests/guard-test.ts:290`, `tests/http-test.ps1:121`) and "HANDOFF section 9" (`tests/memory-test.ps1:30`, which moved to TRAPS).
   - "HANDOFF-progress-record 10.1 / 10.3 / section 11 / 13" is cited from `tests/settings/progress-report.test.ts:2`, `slash.test.ts:581`, `progress-steps.test.ts:169` and `progress.test.ts:1`.
   - `.claude/hooks/session-start.txt:6` says "docs/HANDOFF.md §2 gives each one's reason".
   - So the old ROADMAP numbering must stay findable (archive it verbatim), and HANDOFF-progress-record's section numbers must not change.
6. **Gap IDs are not unique, yet each gaps file says "เลขข้อเดิมคงไว้" (keep the old numbers):**
   - `gaps/security.md` numbers 1,2,3,4,5,6,**5,6**,7,8.
   - `gaps/operations.md` numbers 1,2,3,**5**,4,**5**.
   - `gaps/roles-and-web.md` has no numbers.
   - `gaps/testing.md` uses 1,1a–1f,2–7.
   - HANDOFF §5 restarts at 5 (`HANDOFF.md:144-148`).
   - A reference such as "security 5" is ambiguous today.
7. **Open decisions are scattered as asides.** "ผู้สร้างยังไม่ได้ตรวจ" (the creator has not reviewed it) appears at least 9 times across the set: FEATURES 5, HANDOFF 1, VERSIONS 1, `gaps/merge` 1, `gaps/ui` 1 (`grep -c`). The same is said in English at `ROADMAP.md:40,65`. All of them concern ANKIDUN's 2026-11-05 decisions. No one place lists the decisions waiting for the creator.
8. **The same document contradicts itself.**
   - `HANDOFF.md:13` says the usage graph was checked with real data on the real app, but `HANDOFF.md:129` (§5.1) still asks the owner to do exactly that.
   - `VERSIONS.md:15`, in one row, says both "ตรวจหน้าการใช้งานกับแอปจริงและตัวเลขจริงแล้ว" and "ยังไม่ได้ทำ: ดูหน้ากราฟด้วยข้อมูลจริง".
   - `FEATURES.md:31` says bot persona is "ของ ANKIDUN ตั้งแต่ 2026-11-10" and, in the same row, "ANKIDUN ตัดสินใจยกของจริงให้ผู้สร้างทำต่อ".
9. **Version history has a hole.** `VERSIONS.md` has no row for two pieces of deployed work. `grep -c "8528f28\|role Owner\|progress-record" docs/VERSIONS.md` returns 0.
   - The Owner-role work (`662e365`…`8528f28`, in `origin/main`, release copy 2026-11-11 18:24).
   - `/progress-record`, `/status` and their settings (`8bf3ed3`…`9116176`, release copies 11-11 20:06 and 11-12 07:04).

## 4. File by file

Each subsection covers the file's purpose, what in it is current fact, history, plan and rule, what is now false (with evidence), and what it means for the new documents. Line numbers are as read on 2026-11-12 at `0af6769`.

### 4.1 `README.md` (214 lines, for a human opening the repo)

- **Purpose:** a front page for people. It covers what the bot does, its parts, setup, commands, pages, who may do what, security, the developer's commands, limits and a document table.
- **Current fact, still true:**
  - The architecture table and diagram (`:38-58`).
  - The setup minimums (`:62-73`).
  - The three permission layers (`:122-133`). This is the clearest statement of the permission model anywhere in this set.
  - The security bullets (`:135-142`).
  - "ทำงานบน `develop`" (`:166`).
- **Plan:** "ยังไม่ได้สร้าง" (`:174-178`).
- **Rule:** `:164-170`, a short subset of HANDOFF §2.
- **Now false:**
  - `:94-99`: the command table lists 4 commands. `settings-app/lib/slash.ts:42-57` defines 5 on `develop` (`/status` at `:56`). This is the branch the real app runs (release copy `91161760a595`).
  - `:193`: "HANDOFF-progress-record … (ออกแบบแล้ว ยังไม่ได้สร้าง)". It is built, and round 1 passed (memory clone `22709fc`).
  - `:175`: "คำสั่งของ director … ยังไม่ได้สร้าง". `/progress-record` exists.
  - `:77-86`: the double-click table lacks `setup-game-token.cmd`, which exists (`ls *.cmd`) and which HANDOFF §5.6 tells the owner to run.
  - `:157`: "ชุดตรวจ 13 ขั้น". HANDOFF `:14` and PROGRESS `:11` say 15. Which is right is UNVERIFIED: some steps in `scripts/ci/checks.ps1` are added only when the machine has a tool (`:62`, `:84-96`).
  - `:203-215`: the ADR table stops at ADR-008. ADR-009 to ADR-013 exist.
- **For the rework:** keep README as the human front page. Correct the six points above. Point it at the new plan and hand-off. It is the one file that already describes the system by what people can do (`:24-34`), so it can model the plan document's tone.

### 4.2 `docs/INDEX.md` (65 lines)

- **Purpose:** one table of every doc and when to open it. `tests/tools/docs.test.ts:45-50` enforces that every file and folder in `docs/` has a row.
- **Current fact:** the rows themselves.
- **Now false or misleading:**
  - `:10`: PROGRESS is under "อ่านทุก session", but nothing reads it at start (§3.2).
  - `:36`: LOCAL-RUN "ยังไม่เคยรันจริง". This may be partly stale (`gaps/slash-and-dm.md:5` shows some real use). UNVERIFIED.
  - ADR-013 is listed above ADR-012 (`:56-57`). This is cosmetic.
- **For the rework:** keep it, regenerate it last, and let the test keep it honest. Consider extending the test to section anchors (§3.4).

### 4.3 `docs/GLOSSARY.md` (46 lines)

- **Purpose:** one meaning per word.
- **Current fact:** the people, system and environment tables (`:5-34`). The guard decision (`:19`, "ผู้สร้างตัดสินเมื่อ 2026-11-11 ให้เรียกว่า guard").
- **Open decision:** proposal 1 (`:44`): use "ผู้สร้าง" for the creator and "owner" for everyone in `owners`.
- **Still open in code:** the UI still uses "การ์ด" for the guard. Examples: `settings-app/web/src/app/core/i18n/roles.ts:10,14,17,33` and `people.ts:18`.
- **Missing terms the progress work introduced:** round, cursor, clone of `memory`, game repo, `share-zone`, round report and deep version, "ผู้ช่วยย่อย" (the worker subagent), advisor. They are defined only in `HANDOFF-progress-record.md:52-63` and ADR-013.
- **For the rework:** keep it, add those terms, and ask proposal 1 again.

### 4.4 `docs/HANDOFF.md` (246 lines, 67,664 bytes)

- **Purpose, as written:** "สมองที่ส่งต่อ". It is read first by every session (`:3-4`).
- **Its own warning:** sections 1–3 and 6–11 were moved verbatim on 2026-11-10 and "ยังไม่ได้ตรวจใหม่ทีละบรรทัด" (not re-checked line by line, `:5`).
- **Current fact (true today):**
  - `:12` the real app runs `9116176` from 07:04. This matches the release folder.
  - `:12` how to deploy: `tests\detached.ps1 tests\restart-check.ps1`, and detaching HEAD to a merged commit when needed.
  - `:21` check the bot live.
  - `:26-32` who does what: the creator does `/progress-record`, ANKIDUN does persona, the guard is parked.
  - §5.6 `:134-140` the owner steps of the progress work: game repo, `share-zone`, artifact sharing, real slash command.
  - §5 `:144-148` the older owner steps (2FA, ACL R-1, GitHub settings, Max check, `aperture`, secret scan on branches).
  - §6 `:156-162` how to add a setting.
  - §8 `:188-213` Graphify, codegraph and log-reading tips.
  - §10 Q7–Q9 `:231-233`.
- **History, which is most of the "ตอนนี้" table:**
  - Rows `:13-20` are dated narratives with commit hashes.
  - Row `:20` says so itself: "แถวนี้คือสภาพก่อนสร้าง เก็บไว้เป็นประวัติ".
  - Also: §1 `:59-62` (2026-11-04 owner changes), §2 rule 10's 2026-11-05 incident list (`:100`), §10 Q2 (`:224`, the app stopping at 13:24 on 2026-11-04) and §11's artifact of v0.5 (`:243`).
- **Plan:** "งานถัดไป" (`:30`) and "ยังไม่ได้ทำของรุ่นนี้" (`:34-38`). The real plan is pushed to ROADMAP (§6, `:152`).
- **Rule:**
  - §2's 14 hard rules (`:76-113`).
  - §6's setting procedure (`:156-162`).
  - Workspace rules "3 places must change together" (`:168`).
  - "Grep before Read", "never `graphify install`" (`:198, 206`).
- **Now false:**
  - `:72-74`: tags "v0.3.0, v0.4.0" only, and "GitHub `main` เท่ากับ `develop`". The tags now include v0.6.0 and v0.6.1, and `origin/main` (`7b2b655`) ≠ `develop` (`0af6769`).
  - `:102` rule 12: "work on `main`". Work is on `develop`: it is the current branch, 13 commits ahead of `origin/main` (§1), and the real app runs from it.
  - `:113` rule 14: the 8-agent audit (see §2).
  - `:100` rule 10's example contradicts `:12`.
  - `:135` (§5.6): "บอตปิดอยู่". It runs since 07:36.
  - `:226` (§10 Q4): "repo และ token ยังไม่มี". The memory clone has `db6a3bf` from 17:09 on 2026-11-11, and round 1 pushed through it.
  - `:129` (§5.1): asks the owner to check the usage graph, which `:13` says is done.
  - `:9`: the column header "สถานะ ณ 2026-11-11" sits over rows dated 11-12.
  - `:11`: "ชุดตรวจของ GitHub ผ่านที่ `eae8e64`". This is not false, but it is stale: newer passes exist at `8528f28` and `7b2b655` (`gh run list`).
  - `:237`: "29 ไฟล์" of memory. The MEMORY.md index now lists 30 entries.
  - `:225` (§10 Q3): "guard ยังไม่เคยโดนโจมตีแบบอิสระ". It is partly superseded by the 2026-11-10 attack run (`README.md:142`, `VERSIONS.md:13`). The paid independent review is still not run.
- **For the rework:**
  - Rewrite it as a short page holding four things: what is true now, as checkable commands plus a dated snapshot; the next action per person; what waits on an owner, de-duplicated with stable IDs; and pointers.
  - Move rows `:13-20`, §1's dated lines and §10 Q2 to `archive/` verbatim.
  - Rules: keep the reasons in one place that `session-start.txt:6` points to. If §2 moves, that line must change in the same commit.
  - §6's "how to add a setting" and §8's tool tips are reference material, not hand-off. They belong in SYSTEM-MAP, TESTING or DEVOPS.

### 4.5 `docs/PROGRESS.md` (31 lines)

- **Purpose:** "บอกแค่ว่าค้างที่ไหนและเริ่มตรงไหน" (`:4`).
- **Current fact:** `:21-23` (who does what) and `:27` (owner waits). Both duplicate HANDOFF `:26-32` and §5.
- **History:** `:9-14`, a dated changelog of 2026-11-11 and 11-12.
- **Now false:**
  - `:8`: "v0.6.1 อยู่ใน `main` และ `develop` (commit เดียวกัน)".
  - `:14,27`: "บอตปิดอยู่".
  - (`:31` "FEATURES รวม ✅ 25 · 🟡 21 · ❌ 9" is a correct count of FEATURES' marks. The rows behind it are stale, §4.8.)
- **For the rework:** retire it. Fold anything unique into the new hand-off (nothing unique was found), and archive the file. Remove it from `INDEX.md` "อ่านทุก session" and from the stop routine.

### 4.6 `docs/ROADMAP.md` (84 lines, English)

- **Purpose, as written:** "agreed 2026-11-04". It is the ordered work list toward VISION, and §6 of HANDOFF says "ทำตาม ROADMAP".
- **Current fact:** the version decisions (`:7-9`), which belong in VERSIONS. The Stage 3 paragraph (`:50-54`): what is built for `/progress-record` and what is not.
- **History:**
  - Stage 0 (`:11-20`), with "Status (2026-11-04)".
  - Stage 1 rows 1.1–1.6 (`:22-31`), each a long build log.
  - Stage 2 rows 2.1–2.3 (`:36-40`).
  - The roles paragraph (`:44-46`).
- **Plan:**
  - 2.4 cost controls (`:41`).
  - 2.5 scheduled reports and long-term memory (`:42`), with the owner's scope "หลักของเราคล้าย openclaw" and "Never OpenClaw itself or a skills marketplace".
  - Stage 3 (`:48-50`).
  - Hand-over table: `/active`, persona, notification channels (`:62-66`).
  - Owner checklist (`:76-84`).
- **Rule:** the test and audit policy (`:5`), which duplicates HANDOFF §2 rules 13 and 14. The per-stage ritual (`:3`): fresh session per stage, one deploy, HANDOFF updated.
- **Now false or stale:**
  - `:17` 0.3 "waiting" for the owner to look at the S2 admin UI. Those pages were removed in R5 (`:46`).
  - `:26,27,28,29,30,31,39,40` "not deployed". v0.5.6 was deployed and merged on 2026-11-05 (`VERSIONS.md:12`).
  - `:31` 1.6 "Release v0.5.0 … the tag (now `v0.5.6`)". By decision, v0.5.6 is never tagged (`ROADMAP.md:9`, `VERSIONS.md:3`).
  - `:39` 2.2 "Using it needs the owners' steps". They were done on 2026-11-11.
  - `:80` checklist 3 `winget upgrade Git.Git`. Git is 2.56.0.4 (`git --version`, and `gaps/roles-and-web.md` bullet 6).
  - The pointers "check list below" are dead (§3.4).
- **For the rework:**
  - Replace it with a plan written by what people will get (§7.2).
  - Archive the current file verbatim under its old name, because ~40 code comments cite "ROADMAP 1.x / 2.x" (§3.5).
  - The owner's quoted scope for 2.5, and the hand-over table's "what the creator decides" column, are the parts worth carrying forward.

### 4.7 `docs/VISION.md` (119 lines, English)

- **Purpose:** the owner's goal and the principles that follow.
- **Current fact, and the most durable text in the set:**
  - The owner's words (`:5`, `:19`, `:46`).
  - The model: director, workers, owners (`:21-24`).
  - The API-billing decision (`:84-100`).
  - The six principles (`:112-119`).
- **Plan:** the director requirements (`:26-42`) and the admin-page table (`:48-55`).
- **History:** the mapping table "Mapping to this repo (2026-11-04)" (`:102-110`).
- **Now false or stale:**
  - `:107` "None of the commands built yet". `/progress-record` and `/status` exist on `develop`.
  - `:42` "How the director talks to workers … needs an ADR". ADR-003 decided GitHub Issues (`HANDOFF.md:227`).
  - `:33` points to a section that is gone (§3.4).
  - `:88` "`claude auth status` still prints 'Claude Pro account'". UNVERIFIED today.
  - `:26` "next stage after v0.5".
- **Missing:** who the people are and what they do with the bot on a given day. The review's root cause 2 holds. VISION says "dev A and dev B" and "Owners: approve risky actions", and nothing about the studio members who post in `share-zone` (`HANDOFF-progress-settings.md:25`) or read the round report.
- **For the rework:** keep the owner's words, the billing decision and the principles. Drop or refresh the mapping table. Put real users and use cases either here or in one new document. That needs the owner (§9).

### 4.8 `docs/FEATURES.md` (90 lines)

- **Purpose:** every capability as ✅/🟡/❌ against VISION. It is also the source of the v0.5 status artifact (`:3`, last updated 2026-11-04 per `HANDOFF.md:243`).
- **Current fact:** most ✅ rows of security and admin, and the 🟡 progress rows (`:26-28`).
- **History:** the evidence column is a chain of commit hashes, and the audit table (`:83-90`) is per-version history.
- **Plan:** the "ต่อไป" column.
- **Now false or stale:**
  - `:4` "✅ 25 · 🟡 21 · ❌ 9" is a correct count of the row marks (`grep -c`: 25/21/9). The problem is the content of several rows.
  - `:59` "12 หน้า 15 ช่อง". `tests/settings/settings-fields.test.ts:75-83` asserts "exactly the 21 agreed settings": six were added, five `director.*` fields and `bot.advisor`.
  - `:58` "48 ตัว ใน 13 กลุ่ม". The schema folder has 11 group files plus `index.ts`. The exact count is UNVERIFIED.
  - `:77` "git ต่ำกว่าขั้นต่ำ". Git is 2.56.0.4.
  - `:55` "ADR-006 … รอ deploy". ADR-006 was deployed and measured through Funnel (`ADR-006-web-speed-over-tailscale.md:78`).
  - `:22` W1+W2 "เสร็จบนเครื่อง dev". They were deployed with v0.5.6.
  - `:24` memory "owner สร้าง repo, token". Done 2026-11-11.
  - `:18` "`/help` คำสั่งที่ 4". It is the 5th of 5 on `develop`.
  - `:30-31` point to a moved section.
  - `:31` contradicts itself.
  - `:78` test numbers are from v0.5.6 (guard 327, unit 707). README `:157` has guard 490 and unit 1,719.
- **For the rework:** fold the capability list into the plan document, organised by person, with three states: works, partly, not yet. Move evidence chains to VERSIONS and review reports. If a feature list stays, generate its counts from the rows or drop the counts.

### 4.9 `docs/VERSIONS.md` (85 lines)

- **Purpose:** what each version changed, with real test results. This is the right home for history.
- **Current fact:** rows v0.1.0 to v0.6.1, and the two "after v0.6.1" rows of 2026-11-11 (`:15-16`).
- **Rule:** `:26-28` points to DEPENDENCIES (rule 7).
- **Now false or missing:**
  - It has no row for the Owner-role work or the progress work (§3.9).
  - `:14` points to "HANDOFF แถว v0.6.1", which does not exist.
  - `:15` contradicts itself (§3.8).
  - The v0.4.0 and v0.3.0 sections (`:30-85`) are fine as history.
- **For the rework:** make it the single home for "what changed, when, at whose word, with what test result". It receives HANDOFF rows `:13-20`, ROADMAP's version notes (`:7-9`) and the status cells of Stages 0–2. Add the three missing rows. The version label is the creator's call (`HANDOFF.md:11`).

### 4.10 ANKIDUN's documents: `ANKIDUN.md`, `LOCAL-RUN.md`, `PRODUCTION-CHECK.md`

Treat all three as ANKIDUN's area. Recommend changes to him; do not plan to rewrite his words.

- **`ANKIDUN.md` (49 lines):** a letter *to* ANKIDUN, written by the creator's side (§2).
  - Current fact: his area is persona (`:5`), what not to touch (`:8`), the session-start change (`:9`), and the open choice "one bot, two machines" (`:14-23`). That choice is his to make, and nobody has started it.
  - Stale, to flag for him only:
    - `:11` "ยังอยู่ใน `develop` ยังไม่ deploy" about the Owner-role decision. `8528f28` is in `origin/main` and has a release copy from 18:24.
    - `:20` "repo `memory` ยังไม่ถูกสร้าง". It exists.
    - `:29-37`: the 2026-11-05 requests (delete the token from his PC, check 17 deleted DMs, read the director proposal, ask Support about the subscription). Whether he did them is unknown (§9).
    - `:49` the creator's list: "tag `v0.5.6`" (decided never), and "แจ้งเตือนรายคน … ยังไม่เริ่ม" (built 2026-11-10, `FEATURES.md:32`).
- **`LOCAL-RUN.md` and `PRODUCTION-CHECK.md`:** created by the other git author on 2026-11-05. Both carry a banner saying they were written for v0.5.6 and not updated for v0.6.x. Only their headers were read for this report; their content is out of scope.
  - Recommend: ask ANKIDUN whether to refresh them or mark them retired. Their test-on-real-Discord items are exactly the "needs a person" list the creator wants turned into `tests/no-people-check.ps1` rows (`HANDOFF-progress-record.md:424`).

### 4.11 `docs/HANDOFF-progress-record.md` (484 lines): the creator's locked specification

- **Purpose:** the agreement with the creator from 2026-11-10 for `/progress-record` and `/status` (`:3`).
- **Current fact, and the most valuable content in the set for future work:**
  - The creator's own words, verbatim (`:24-37`), with the creator's decisions (`:41-50`). For example: "ต้อง design ดีมากและล็อกเลยว่าขั้นเป็นไง", "ควร fix style คำตอบ … เข้าใจง่ายทั้ง coder non coder", "รูปแบบ artifact ไม่ใช่ห้วน ต้องลึกด้วย".
  - The 8 locked steps (`:99-122`).
  - The file shapes (`:137-234`).
  - The locked report formats (`:236-347`).
  - Edge cases (`:349-366`), security (`:368-378`) and tools (`:380-392`).
  - The examples are written from the users' side: what a round report looks like to a coder and a non-coder (`:247-287`). This is the closest thing in the repo to a user-facing design.
- **History:** the phase 0 appendix (`:475-484`), the 2026-11-10 code map (`:394-409`) and the build order (`:411-435`).
- **Now false:** the file must not be edited without the creator (`:3`, `HANDOFF-progress-settings.md:3`). These lines are false today:
  - `:4` "ยังไม่ได้สร้างอะไรเลย".
  - `:76` "`memory` และ token ยังไม่พบ".
  - `:74,388` "Artifact … guard ยังไม่อนุญาต" is superseded **only for a round an Admin orders**. The real bot published a page in round 1, which an Admin ordered (appendix `:484`). For anyone else the guard still refuses Artifact (`tests/settings/progress-steps.test.ts:144`, `gaps/director-memory.md:21`). So a round ordered by an Owner who holds only the git category gets no page.
  - `:234` steps "in `CLAUDE.md`". They are in `bot/.claude/progress-record.md`.
  - `:437-447` D1–D7 "ยังไม่ตัดสิน". The proposals were adopted (`HANDOFF.md:18`).
  - The differences are recorded elsewhere, in `gaps/director-memory.md:29`.
- **For the rework:** keep the file verbatim, because tests cite its section numbers (§3.5). Ask the creator whether the status line `:4` may be replaced by a one-line pointer to what was built (§9). Move the "built vs spec" differences into ADR-013 or the plan, not into gaps.

### 4.12 `docs/HANDOFF-progress-settings.md` (231 lines)

- **Purpose:** the plan for the progress settings. It was written and built on the night of 2026-11-11, except phase 6, the real slash command (`:1`, `:10`).
- **Current fact:**
  - The creator's words (`:16-29`). These show the frustration behind the rework: "ทำไมมีตัดสินใจเยอะมาก", "ไม่จบสักที", and "/slash ไม่ดีกว่าหรอ เพราะ progress record เปนคำสั่งที่เรากำหนดทิศทางไม่ควรสั่งปากเปล่า".
  - Phase 6's requirements and its risk (`:130-147`).
  - §8 question 8 (`:193`), still open.
  - §9 (`:195-202`).
- **History:**
  - §3 "ของจริงวันนี้" (`:31-45`) is the state at 2026-11-11 20:07: `78a4e1b`, "bot started 20:07".
  - §10 phase 0 results (`:204-217`).
  - §5.2's measured output sizes from round 1 (`:108-116`) are useful evidence for the "write once" principle.
- **Plan:** phases 1–5 are done. Phase 6 is open (`:163`).
- **Rule:** `:226-231`.
- **Now false or stale:**
  - `:4` tells the reader to call skills that are being replaced.
  - `:43` "`bot/.claude/settings.json` (ไฟล์จริง ไม่ commit)". The file is tracked (`git ls-files bot/.claude/`); the rules are local edits not committed (`git diff --stat`: 39+/6-).
  - §8 questions 1–7 were never asked; the defaults were used (`:10`).
  - Question 1 is answered by observation: the game repo is private, "อ่านไม่ได้ถ้าไม่ login" (`HANDOFF.md:137`).
- **For the rework:** carry the creator's words (§2) and phase 6 into the plan, and the phase 0 results into ADR-013. Archive the rest.

### 4.13 `docs/GAPS.md` (79 lines) and `docs/gaps/` (11 files)

- **Purpose:** what is missing. GAPS.md is now a list of categories pointing to `gaps/`.
- **Current fact:** see §6. Of the roughly 160 entries, about a fifth are closed but left in place (struck through), and many are permanent limitations or decisions, not work. `gaps/slash-and-dm.md` items 7, 10–12, 14–16, 19, 20 and 22 are behaviour by design.
- **Now false:** GAPS.md `:1-3` says it was "not reorganised" on 2026-11-10, and the per-item status was never re-checked.
- **For the rework:**
  - One open-gaps list with unique stable IDs and a status per item.
  - A separate list of known limitations, by design, each with its reason.
  - Closed items moved to `archive/`.
  - Each item marked whether code can confirm it.
  - Use §6 as the starting inventory.

## 5. The same fact written in several places

| Fact | Where it is written (file:line) | Disagreement |
|---|---|---|
| **A. Which commit the real app runs** | HANDOFF `:12` (`9116176`, plus history of `78a4e1b`, `8528f28`, `eae8e64`), `:15` (`eae8e64`), `:17` (`8528f28`), §5.1 `:129` (`eae8e64`), §5.5 `:133`. PROGRESS `:10`, `:11` (`eae8e64`), `:12` (`8528f28`), `:13` (`78a4e1b`), `:14` and `:27` (`9116176`). HANDOFF-progress-settings `:36` (`78a4e1b`). VERSIONS `:13` (`2941e61`), `:15` (`6338ee4`), `:16` (`eae8e64`). ANKIDUN `:11` ("ยังไม่ deploy") | Six commits are named as "runs from". Only `9116176` matches the newest release folder |
| **B. Branch state** | HANDOFF title `:1`, `:11`, §1 `:72-74`, §5.5 `:133`, §2 rule 12 `:102`. PROGRESS `:8`, `:27`. README `:7`, `:166`. HANDOFF-progress-settings `:35`, §9 `:199`. ANKIDUN `:11-12` | `HANDOFF:74` and `PROGRESS:8` say `main` = `develop`. That is false (13 commits apart) |
| **C. Bot on or off** | HANDOFF §5.6 `:135`. PROGRESS `:14`, `:27`. HANDOFF-progress-settings `:37` ("started 20:07"). Only HANDOFF `:21` says to check live | All of them are false now (running since 07:36) |
| **D. `/progress-record` status** | HANDOFF `:18`, `:19`, `:20`, `:30`, §1 `:70`. PROGRESS `:13`, `:14`, `:21`. ROADMAP `:54`. FEATURES `:6`, `:26`, `:27`, `:28`. VISION `:107`. README `:175`, `:193`. `gaps/coordinator.md:5`. `gaps/director-memory.md:14-47`. HANDOFF-progress-record `:4`. HANDOFF-progress-settings `:1`, `:10` | VISION, README, `gaps/coordinator` and HANDOFF-progress-record `:4` say it is not built |
| **E. Who does what next** | HANDOFF `:26-32`. PROGRESS `:19-23`. ROADMAP `:60`. ANKIDUN `:5-8`, `:49`. FEATURES `:31` | ANKIDUN `:49` and FEATURES `:31` still show persona as handed to the creator |
| **F. Owner's long-standing to-dos** (2FA, R-1 ACL, GitHub settings, Max plan, `aperture`, git upgrade, secret scan on branches) | HANDOFF §5 `:144-148`, §10 Q1 `:223`. ROADMAP checklist `:76-84`. FEATURES `:48-49`, `:77`. VISION `:88`. `gaps/testing.md:18`, `gaps/merge-2026-11-05.md:14` | Git upgrade is done (`git --version`) but still listed in ROADMAP `:80` and FEATURES `:77`. HANDOFF `:150` says done |
| **G. `/code-review ultra` not run** | HANDOFF `:36`, rule 10 `:100`, rule 11 `:101`, §5.3 `:131`, §10 Q3 `:225`. ROADMAP 1.7 `:32`, `:20`. FEATURES `:40`, `:90`. VERSIONS `:13`. README `:184`. ANKIDUN `:49` | Consistent, written in 12 places |
| **H. Test and audit policy** | HANDOFF rules 13 and 14 `:106-113`. ROADMAP `:5`, 1.6 `:31`. FEATURES `:90`. Memory index ("No multi-agent audits", "Testing and audit policy") | 8-agent workflow vs "audit alone in the main session" |
| **I. Number of checks in `checks.ps1`** | HANDOFF `:14` (15). PROGRESS `:11` (15). FEATURES `:75` (15). README `:157` (13). VERSIONS `:16` (13/13). `gaps/testing.md:5` (a list, no number) | 13 vs 15. Which is current is UNVERIFIED (§4.1) |
| **J. Slash command list** | README `:94-99` (4). FEATURES `:14-18` ("คำสั่งที่ 4"). HANDOFF-progress-record `:400`. `lib/slash.ts:42-57` (5) | README and FEATURES are out of date on `develop` |
| **K. Persona preview** | FEATURES `:31`. ROADMAP `:65`. ANKIDUN `:7`. `gaps/slash-and-dm.md:23`. README `:176`. HANDOFF `:31` | Who owns it differs (§3.8) |
| **L. develop has no CI** | `gaps/merge-2026-11-05.md:14`. `gaps/testing.md:18`. HANDOFF §5 item 9 `:148` | Consistent, written 3 times. Code confirms it (`ci.yml:8-11`, no runs on `develop`) |
| **M. Hard rules** | HANDOFF §2. `session-start.txt` (rules, with reasons pointing to §2). README `:164-170`. ROADMAP `:3-5`. VISION principles `:112-119`. HANDOFF-progress-record §17 `:449-460`. HANDOFF-progress-settings §12 `:226-231` | Subsets of different ages. Rules 10, 12 and 14 disagree with practice (§2) |
| **N. Code map not built** | HANDOFF `:37`. FEATURES `:80`. ROADMAP 1.6 `:31` | Consistent, written 3 times |
| **O. Bot loads the root skills** | HANDOFF §10 Q6 `:228-230` (and ADR-012) | Matters for the rework: whatever skills are written at the repo root also cost the bot tokens. HANDOFF says the guard refuses the Skill tool for the bot |

## 6. Every gaps item, with its status today

Status labels:

- **OPEN·CODE**: open, and the code confirms it (file:line or command given).
- **OPEN·NEEDS-REAL**: open per the file. It cannot be checked from code and needs the real bot, real Discord or an owner.
- **OPEN·NOT-RECHECKED**: open per the file. Not re-checked for this report.
- **CLOSED**: closed in the file itself (struck through or marked done).
- **STALE**: the premise or status is no longer true (evidence given).
- **BY-DESIGN**: a limitation or decision, not work to do.

### `GAPS.md` "ปิดแล้วตั้งแต่ v0.4.0" (`:7-13`)

6 entries, all CLOSED: ANKIDUN DM kept, email OTP, Graphify, nickname system removed, Login + Funnel, Hono/S1.

### `gaps/audit-v0.5.0.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | git/gh inside `bot/repos/`: a bare repo is possible, cwd walks up to the app's checkout, and `gh repo view <name>` reads other repos | **OPEN·CODE. The premise has changed; the exploit is not tested** | The item says it "cannot happen today because no allowed command sets cwd inside `bot/repos/`". Now the steps tell the bot to change into the clone and into game repos: `bot/.claude/progress-record.md:65,66,75,78` (`cd repos/memory`) and `:86` (`cd repos/<name>`). The real guard lets a caller with only the git category do so (`tests/settings/progress-steps.test.ts:85-106`; refused for nobody at `:110`). Round 1, ordered by an Admin, committed there (`bot/repos/memory` log `22709fc`). The planned fix (`GIT_CEILING_DIRECTORIES`, `safe.bareRepository=explicit`, `protocol.file.allow=never`) appears nowhere outside `docs/` (Grep, no match). Whether the memory clone's config-hash rule (`ROADMAP.md:39`) covers these paths is UNVERIFIED. Re-rate this item |
| 2 | OAuth waiting queue of 200 | OPEN·NOT-RECHECKED | |
| 3 | `staging.ps1 stop` trusts an old pid file | OPEN·CODE | `tests/staging.ps1:10-18` reads `.local\settings.pid` and never removes it |
| 4 | Launcher and app run different script copies | OPEN·NOT-RECHECKED | |
| 5 | npm `claude.cmd` not counted as the bot | OPEN·CODE | `discord-bot.ps1:594` matches `Name -eq 'claude.exe'`. `:735` starts whatever `Get-Command claude` finds |
| 6 | "Online" notice missing on resume | OPEN·CODE | `settings-app/lib/store.ts:442` `notify: { event: 'SessionStart', matcher: 'startup' }` |
| 7 | Multi-store save has no rollback | OPEN·NOT-RECHECKED | |
| 8 | Room mode change while listening | CLOSED | struck in the file |
| 9 | `botDir()` checks every workspace on each call | OPEN·CODE (low) | `store.ts:321-325` calls `workspaceProfiles()` on every call |
| 10 | Agent/Task key check | CLOSED, with a remainder OPEN·NEEDS-REAL | whether subagents really run to completion on the real bot (R-36) |

### `gaps/coordinator.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | `/progress-record`, `/progress-next`, A/B work profiles | **STALE** for `/progress-record`. Open for the rest | `slash.ts:56` (`/status`), `bot/.claude/progress-record.md`, memory clone `progress-0001` |
| 2 | Workspace profiles "not deployed" | **STALE** as worded. The real switch is still OPEN·NEEDS-REAL | v0.5.6 deployed 2026-11-05 (`VERSIONS.md:12`). `FEATURES.md:22` still lists the real switch, folder trust and move |
| 3 | Read-only GitHub MCP | OPEN·NOT-RECHECKED | |
| 4 | Clone the project repo into `bot/repos/` | **STALE premise:** the mechanism exists, and the clone is an owner step | `director.gameRepos` (`settings-fields.test.ts:77`), `setup-game-token.cmd` (`ls`). `bot/repos` holds only `memory` |

### `gaps/cost.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | extra usage = 0 | CLOSED | |
| 2 | @everyone wakes the bot | CLOSED | |
| 3 | No per-person hourly cap | OPEN·CODE (absence) | no such setting in `settings-app/lib/settings/schema/` (grep for budget or idle finds only the login `idleTtlHours`) |
| 4 | Bot session never reset, so context keeps growing | OPEN·CODE (absence) | same grep. ROADMAP 2.4 is not built |
| 5 | The app's own room posts reach the bot when someone replies | BY-DESIGN / OPEN·NOT-RECHECKED | plugin behaviour |
| 6 | Threads and the poller | CLOSED | |
| 7 | No quota page | CLOSED. Real Max quota still unreadable: OPEN·NEEDS-REAL | |

### `gaps/merge-2026-11-05.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Smart quotes bypass the option check | CLOSED | |
| 2 | Hooks silent in a worktree; remainder: the SessionStart git status uses `CLAUDE_PROJECT_DIR` | CLOSED, with the remainder OPEN·CODE | `.claude/settings.json:23` |
| 3 | `.claude/settings.json` takes effect | CLOSED (statement of fact) | |
| 4 | `develop` is not in CI | OPEN·CODE | `.github/workflows/ci.yml:8-11` (push and PR to `main` only). `gh run list --branch develop` shows no runs |
| 5 | lint and typecheck not gates | CLOSED | |
| 6 | The log-reading rule is text only, with no deny rule | OPEN·CODE | `grep -n logs .claude/settings.json` finds nothing |
| 7 | `~/.claude-bot` not covered by a deny rule | OPEN·CODE, no exposure today | no rule (grep). `Test-Path ~\.claude-bot` = False |
| 8 | Single-byte locale splits words differently | OPEN·CODE, the bot is not affected | no `LC_ALL` in `discord-bot.ps1`, and no `LANG`/`LC_` in `settings-app/lib/child-env.json` (grep count 0) |
| 9 | App autostarts at login | BY-DESIGN (creator's choice) | |
| 10 | Free GitHub cannot protect `main` | OPEN·NOT-RECHECKED | |

### `gaps/operations.md` (numbering 1,2,3,5,4,5)

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Admin log and plugin `inbox/` have no retention | OPEN·CODE (absence) | no admin retention key in the schema (grep) |
| 2 | Values declared in several places | OPEN·NOT-RECHECKED | |
| 3 | B5 inconsistencies: ps1 ignores `SETTINGS_PORT` and five more | OPEN·CODE for the first. NOT-RECHECKED for the rest | no `SETTINGS_PORT` in `discord-bot.ps1` |
| 5 (first) | devlog, supervisor and release-copy remainders | OPEN·NOT-RECHECKED (R-19 sub-item CLOSED) | |
| 4 | Hard-coded tunnel and OAuth timings | OPEN·NOT-RECHECKED | |
| 5 (second) | `Install-AppPackages` uses `Get-FileHash` | OPEN·CODE | `discord-bot.ps1:1100` |

### `gaps/roles-and-web.md` (unnumbered: bullets numbered here in order)

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Never tried for real: guard reading the sender, login on new pages, real room rows, attachments | **Partly STALE** | The guard with roles was tried on the real bot on 2026-11-10 (`FEATURES.md:41`), and round 1 ran through it. The rest is OPEN·NEEDS-REAL |
| 2 | Repos with hooks or LFS refused for `git.projects` | BY-DESIGN | |
| 3 | Machine move never done for real | OPEN·NEEDS-REAL | |
| 4 | `setup-new-pc.cmd` installs unpinned winget versions | OPEN·NOT-RECHECKED | |
| 5 | Known person with DM off counted as new | CLOSED | |
| 6 | git below the minimum | CLOSED | `git --version` 2.56.0.4 |
| 7 | Advanced role: most of the 16 command names unbuilt; an allowed tool name does not install the tool | Open; partly changed (`/status` and `/progress-record` now exist). OPEN·NOT-RECHECKED | |
| 8 | Secret-name deny blocks `.env.example`, `.key` attachments | OPEN·CODE | `store.ts:422` (`Read(//**/.env.*)` etc.), `guard.ts:228` `SECRET_FILE` |
| 9 | Machine-level `core.hooksPath` unknown to the guard | OPEN·NOT-RECHECKED | |
| 10 | Routes not split from `server.ts` | CLOSED | |
| 11 | Deploy needs Node | BY-DESIGN / OPEN·NOT-RECHECKED | |
| 12 | Web speed (ADR-006) not measured after deploy | **STALE** | `ADR-006-web-speed-over-tailscale.md:78` "ผลวัด (deploy `c02def7` วันที่ 2026-11-10 …)" measured through the public Funnel relay |
| 13 | Funnel rejects a host with `:443` | OPEN·NOT-RECHECKED | |
| 14 | Attachments and role folders unreadable without a whole-PC role (fixed). Remainder: a real Discord test without an Admin | CLOSED, with the remainder OPEN·NEEDS-REAL | |
| 15 | "Never write what tools load or run" covers known names only | BY-DESIGN, open edges | |
| 16 | `checks.ps1` flaky hook suite | CLOSED | |
| 17 | `restart-check` false negatives | CLOSED | |
| 18 | Processes started from a Claude app session die with it | Mitigated (`tests/detached.ps1`). Belongs in TRAPS, not gaps | |
| 19 | Pairing requests: limits of the mode | BY-DESIGN, partly OPEN·NEEDS-REAL | |
| 20 | ADR-006 items deliberately not done | BY-DESIGN | |
| 21 | `release-test` 31 of 34: a hung new copy is not rolled back | OPEN·NOT-RECHECKED (cause unknown) | |
| 22 | Background test holds output | Belongs in TRAPS | |
| 23 | Angular package-age exception removable since 2026-11-11 | OPEN·CODE | `settings-app/web/bunfig.toml`: `minimumReleaseAgeExcludes` still lists six Angular packages, and its comment says "Remove these once 22.2.5 is 14 days old (2026-11-11)" |
| 24 | People page grants guard-unlocking roles without asking | CLOSED (`662e365`) | |
| 25 | Custom role then owner gains Owner rights later | CLOSED | |
| 26a | Other workspaces' `roles.json` | OPEN·NOT-RECHECKED (waits for the guard topic) | |
| 26b | No test of an "internet" request through the real route | OPEN·NOT-RECHECKED | |
| 26c | Confirmation names the person, not the role | OPEN·NOT-RECHECKED | |
| 26d | `commands` not part of the risk measure | OPEN·NOT-RECHECKED | |
| 26e | People page does not rewrite the bot settings | OPEN·NOT-RECHECKED | |
| 26f | One Owner role for all non-Admin owners | BY-DESIGN today | |
| 26g | "การ์ด" still on the Roles page | OPEN·CODE | `i18n/roles.ts:10,14,17,33`, `i18n/people.ts:18` |

### `gaps/security.md` (numbering 1,2,3,4,5,6,5,6,7,8)

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Stop sending DM links through `publicOrigin()` if Cloudflare is gone | OPEN·NOT-RECHECKED; its pointer "HANDOFF §4" is dead | |
| 2 | dmPolicy `disabled` wording | CLOSED (text fixed) | |
| 3 | Plugin strips unknown keys from `access.json` | BY-DESIGN constraint | |
| 4 | Plugin state path resolved four ways | OPEN·NOT-RECHECKED | |
| 5 (first) | `ALWAYS_DENY` uses a fixed `.env` path | **STALE / mitigated** | `store.ts:421-423` keeps the fixed path but adds `Read(//**/.env)` and `Read(//**/.env.*)` for any folder. The guard uses the pattern `SECRET_FILE` (`guard.ts:228`) |
| 6 (first) | The guard parses shell commands itself | BY-DESIGN (alternatives listed) | |
| 5 (second) | Guard fails closed (R-35) | CLOSED. Remainders: a truncated `guard.ts` exits 0 and `bot/.claude/settings.json` changes are live, both OPEN·NEEDS-REAL. Stale header comment `guard.ts:17-18` and R-36 comment (now `:620-622`, not 388-389): OPEN·CODE. `bunfig.toml` and `.env` not in `isConfig` (`guard.ts:496`, no `bunfig` in the file): OPEN·CODE. "Restart needed" label at `server.ts:78/:933`: line references dead (793 lines), NOT-RECHECKED | |
| 6 (second) | Bot lives inside the repo folder; the move button exists | OPEN·NEEDS-REAL (real move not done) | |
| 7 | gh/git use the owner's credential | Partly STALE: a game-repo token path exists (`setup-game-token.cmd`) | |
| 8 | `access.json` written by both app and plugin | OPEN·NOT-RECHECKED | |

### `gaps/slash-and-dm.md` (26 items)

| # | Item | Status |
|---|---|---|
| 1 | Real Discord testing incomplete (log of 2026-11-05) | OPEN·NEEDS-REAL. Probably partly stale: round 1 was run from a real room ("วิธีสั่ง … `/on` แล้วพิมพ์ `/progress-record`", `HANDOFF.md:18`). UNVERIFIED |
| 2 | Creator has not reviewed ADR-004 | Owner decision (§9) |
| 3 | Unclean kill leaves rooms open | OPEN·NOT-RECHECKED |
| 4 | `notify.offline` not sent on crash | BY-DESIGN |
| 5 | Per-person notification switches | CLOSED. Channels other than DM: plan item |
| 6 | Sweep looks at the last 50 messages only | BY-DESIGN / OPEN·NOT-RECHECKED |
| 7 | Exact-text matching of plugin messages | BY-DESIGN |
| 8 | `/clear` on old messages: rate limit untested | OPEN·NEEDS-REAL |
| 9 | Manual `bot.claudeConfigDir` edit; NFD spelling | OPEN·NOT-RECHECKED |
| 10 | Room names come from Discord | BY-DESIGN |
| 11 | AI messages and approval buttons are not cards | BY-DESIGN (plugin) |
| 12 | Users with embeds off see no URL | BY-DESIGN (ANKIDUN) |
| 13 | Mobile notification of embeds unknown | OPEN·NEEDS-REAL (owner) |
| 14 | Changing the footer strands old cards | Maintenance note |
| 15 | Repeated sentence for embed readers | BY-DESIGN |
| 16 | Safe mode blocks only writes | Constraint (TRAPS) |
| 17 | Log summary's own reason list | OPEN·NOT-RECHECKED |
| 18 | Persona preview has no effect | Plan item (ANKIDUN) |
| 19 | The log page still exists | BY-DESIGN (ANKIDUN) |
| 20 | Pinned DMs not swept | BY-DESIGN |
| 21 | Old messages need the `flags` returned | OPEN·NEEDS-REAL |
| 22 | Refused commands always logged | BY-DESIGN (ADR-004) |
| 23 | Debug devlog stores unrouted paths | Note: treat log text as data |
| 24 | Empty `guildId` refuses everything, with no warning | OPEN·NOT-RECHECKED |
| 25 | DM sweep has no switch | OPEN·CODE: `settings-app/server.ts:776` calls `startDmSweep()` unconditionally |
| 26 | Sweep logs counts only | OPEN·NOT-RECHECKED |

### `gaps/testing.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Suites that need the running app are run by hand | OPEN (fact) | |
| 1a | Look check covers part of the UI | OPEN·NOT-RECHECKED | |
| 1b | Flow tests (21) do not cover every page | OPEN·NOT-RECHECKED | |
| 1c | Routes not in the coverage number | OPEN·NOT-RECHECKED | |
| 1d | "`server.ts` still has 774 lines" | Open, **number stale** | `wc -l settings-app/server.ts` = 793 |
| 1e | `release-test` is manual | OPEN·CODE | not among the steps in `scripts/ci/checks.ps1` (step list read) |
| 1f | CI jobs run in sequence, waiting for the creator | Owner decision | |
| 2 | Bot hooks cannot be tested without a restart, which sends a DM | Constraint | |
| 3 | Dev-machine staging status; do not run production suites by accident | Note (ANKIDUN's machine) | |
| 4 | Real Discord testing (ANKIDUN, 2026-11-05) | OPEN·NEEDS-REAL | |
| 5 | `PUT /api/delivery` writes shown defaults | OPEN·CODE (route exists) | `settings-app/routes/access.ts:71`. Behaviour NOT-RECHECKED |
| 6 | CI does not scan work branches | OPEN·CODE | `ci.yml:8-11` |
| 7 | 8.3 names in `validWorkspaceHome` | OPEN·NOT-RECHECKED | |

### `gaps/ui.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Permission card not in the store (FRONTEND-2) | OPEN·CODE | separate `api('PUT', 'permissions', …)` at `routes/access.ts:81` |
| 2 | Hand-written cards still use overwriting `PUT` | OPEN·CODE | `routes/access.ts:38` (users), `:58` (channels), `:81` (permissions) |
| 3 | No backup or import button | Partly STALE: `export-settings.cmd` and `setup-new-pc.cmd` exist (ADR-008). No in-app button | |
| 4 | `bot/.claude/settings.json` is tracked in git | OPEN·CODE | `git ls-files bot/.claude/` lists it. Working copy modified (`git diff --stat` 39+/6-). New files the app writes there (`progress-report.md`, `progress-settings.json`) are untracked and not ignored (`git status`) |
| 5 | Internal values: "32" internal (FEATURES says 33); per-person commands invisible; `remote.oauthBaseUrl` stays after Funnel off | Counts NOT-RECHECKED. The stale `oauthBaseUrl` is OPEN·CODE: `routes/remote.ts` sets it when Funnel opens (route at `:47`, set at about `:68`), and nothing clears it on close | |

### `gaps/director-memory.md`

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | The guard refuses quotes, so commit messages are one word | BY-DESIGN (round commits are `progress-0001`) | memory clone log |
| 2 | `--body-file` draft at the clone root | OPEN·NOT-RECHECKED | |
| 3 | Memory token in the bot's environment | OPEN (VISION `:33` says the same) · NOT-RECHECKED | |
| 4 | Workers page: editing means delete and re-add | OPEN·NOT-RECHECKED | |
| 5 | Claude account switching | Plan item (waits for official docs) | |
| 6 | Director activity page removed | Plan item (Stage 3) | |
| 7 | MCP catalog removed | Plan item | |
| 8 | "The 2.2 path cannot be used from a real session (`cd`, `git -C` refused)" | **STALE** | Round 1 pulled, committed and pushed in `bot/repos/memory` from the real bot (`7779588`, `22709fc`). The list "Skill, MCP, subagents, CronCreate … cannot be used" is partly stale: Artifact was used, and subagents are now part of the steps |
| P1–P4 | Phase 0 skipped; dry run 40/41; what the dry run did not prove; the `cd && git` fix | History. Belongs in ADR-013 or VERSIONS | |
| P5 | An Admin round can overwrite its own steps | BY-DESIGN risk, open | |
| P6 | Artifact publishes for Admin; sharing; round 2 URL reuse | Sharing: STALE (read from docs, `HANDOFF-progress-settings.md:209`). URL reuse: OPEN·NEEDS-REAL (no `progress-0002`) | |
| P7 | Round 1 passed; Allow-prompt count never asked | History, plus an owner question (§9) | |
| P8 | No real `/progress-record` slash command | OPEN (needs the guard topic and the flag decision) | `HANDOFF-progress-settings.md:193` |
| P9–P11 | Rooms read; over 100 messages; `/status` reads the local clone | BY-DESIGN | |
| P12 | App-created workspaces lack the steps file | OPEN·NOT-RECHECKED | |
| P13 | Deep-version link hard-codes `ThanDK/memory` | OPEN·CODE | `bot/.claude/progress-record.md:133` |
| P14 | HANDOFF-progress-record differs from what was built | Documentation debt (§4.11) | |
| S1 | Settings work never run with the real bot | OPEN·NEEDS-REAL | no `progress-0002` in the memory clone |
| S2 | Everyone the bot answers can read every file in the bot folder | OPEN (guard parked) | |
| S3 | App reads listed rooms on any pull | OPEN·NOT-RECHECKED | |
| S4 | `claudeMdExcludes` untested | OPEN·NEEDS-REAL | |
| S5 | Killed game clone after 20 minutes: child processes | OPEN·NOT-RECHECKED | |
| S6–S9 | Attachments in app-read rooms; forum notice; per-day count by machine calendar; settings file stale if the app dies | BY-DESIGN limits | |
| S10 | Allow prompts for `Agent` and `cd` | OPEN·NEEDS-REAL | |
| S11 | Subagent inherits the Fable advisor "until the bot restarts" | **Probably STALE** | bot started 07:36, after the 07:04 deploy (`state`). Whether the new setting took effect is UNVERIFIED |
| S12 | Web contract tests use fake data for the new cards | OPEN | |
| S13 | Other user-level settings still reach the bot | OPEN·NEEDS-REAL (`bot.claudeConfigDir` untried) | |

**Tally (approximate):**

| Status | Count |
|---|---|
| OPEN·CODE | about 27 |
| OPEN·NEEDS-REAL | about 20 |
| OPEN·NOT-RECHECKED | about 40 |
| CLOSED | about 28 |
| STALE | 9, plus 4 partly stale |
| BY-DESIGN or a note that belongs elsewhere | about 35 |

The not-rechecked items are listed as UNVERIFIED in the summary.

## 7. Where each kind of fact belongs

Built from the tables above, not from the first review's proposal. Each fact gets one home.

### 7.1 The new hand-off must carry these

What a new session needs in its first minute. Each item is either a command to run or a dated snapshot.

1. **How to see the live state, as commands, not prose:**
   - `.\discord-bot.ps1 state` for the bot and the app.
   - The newest folder in `%USERPROFILE%\DiscordBotReleases` for the commit the app was deployed from (`/health` does not name it).
   - `git fetch` then `git log --oneline origin/main..develop`. Warn that the local `main` ref on this PC is stale (§1).
   - `gh run list --branch main`.
   - One dated snapshot line: on 2026-11-12 08:24, the bot was running since 07:36, the newest release copy was `9116176` (07:04), `develop` was 13 commits ahead of `origin/main` (`7b2b655`), and CI passed on `7b2b655`. `/health` answers only `ok`, so it does not name the commit.
2. **Branch and deploy model:**
   - Work on `develop`. `main` moves only at the creator's word. GitHub's free plan cannot protect it, so "push only on yes" is the only gate (`gaps/merge-2026-11-05.md:23`).
   - Deploy ships the commit the working folder points to, through `tests\detached.ps1 tests\restart-check.ps1` (`HANDOFF.md:12`).
   - The real app is currently fed from `develop`.
3. **Next action per person:**
   - Creator: run round 2 of `/progress-record` with the new settings on the real bot; set up the game repo; tick `share-zone`; decide on the real slash command (HANDOFF §5.6, `:134-140`).
   - ANKIDUN: persona, and the "one bot, two machines" choice (`ANKIDUN.md:5,14-23`).
   - The guard is parked until the creator reopens it (`HANDOFF.md:32`).
4. **Waiting on an owner, de-duplicated, one stable ID each:**
   - game repo and token
   - `share-zone`
   - artifact share
   - merge `develop` into `main`
   - version label for the unlabelled work
   - `/code-review ultra`
   - 2FA
   - R-1 ACL
   - GitHub settings
   - Max plan check
   - `aperture`
   - secret scan on branches
   - the non-owner holding the approve button (HANDOFF §5.2)
   - real slash command: the flag plus the guard decision (`HANDOFF-progress-settings.md:193`)
   - GLOSSARY proposal 1
   - the creator's review of ANKIDUN's 2026-11-05 decisions (§3.7)
   - Today these sit in HANDOFF §5, ROADMAP's checklist, FEATURES and gaps.
5. **Hazards that cost real people if forgotten**, as pointers to the one rules home, not restated:
   - A restart sends DMs.
   - Edit `guard.ts` only with the bot off.
   - Never put `CLAUDE.md` at the repo root.
   - Deploy only through `detached.ps1`.
6. **Pointers:** the plan, the open gaps, VERSIONS, ADR-013 and the locked spec `HANDOFF-progress-record.md`.

It should not carry history rows, test numbers (they live in TESTING and VERSIONS), the hard rules' text (`session-start.txt` already prints it), how to add a setting, or tool tips.

### 7.2 Facts that belong in a plan organised by what people will get

Grouped by who gets it. Each item has its state today.

| For | What they will get | State today | Source |
|---|---|---|---|
| The studio team on Discord | A round report and `/status`: "where is the game, what assets exist, who is doing what" | Built; round 1 passed (ordered by an Admin); the settings version is untried on the real bot. Only an Admin's round gets the shareable page: the guard refuses Artifact for everyone else (`progress-steps.test.ts:144`) | `HANDOFF-progress-record.md:12-18`, ADR-013 |
| The studio team | `/progress-record` in Discord's command menu instead of typed text ("ไม่ควรสั่งปากเปล่า") | Not built. Needs the creator's two decisions | `HANDOFF-progress-settings.md:23,29,130-147,193` |
| The studio team | The bot reads `share-zone` (forum) and counts assets from the game repo | Built, untried. The game repo is not cloned | `HANDOFF.md:137-138`, `ls bot\repos` |
| Devs A and B | Tasks handed to their own Claude Code, with results and images back to Discord and `memory` | Designed (ADR-003, `/director-inbox` kit). Dispatch from Discord not built | `ROADMAP.md:38,50`, `FEATURES.md:25` |
| The team | `/progress-next` (what next), `/conflicts` | Not built, by the creator's decision for now | `HANDOFF-progress-record.md:50` |
| The team | Scheduled reports to one owner-chosen channel, and long-term memory | Not built (ROADMAP 2.5). Owner's scope quoted there | `ROADMAP.md:42` |
| The team | A bot persona | ANKIDUN's; preview only | `ANKIDUN.md:5-7` |
| Owners | One bot driving two machines | ANKIDUN to choose; not started | `ANKIDUN.md:14-23` |
| Owners | Cost controls: caps, budgets, idle reset (shared quota) | Not built (2.4); cost gaps 3 and 4 OPEN·CODE | `ROADMAP.md:41`, `VISION.md:119` |
| Owners | Notifications through channels other than DM | Not built; the creator decides | `ROADMAP.md:66` |
| Owners | Director activity page, MCP catalog, Claude account switching | Removed or waiting | `gaps/director-memory.md:5-7` |
| Owners | Conflict-safe editing of permissions, users and rooms; backup inside the app | Not built (ui 1, 2, 3) | §6 |
| Maintainers | CI on `develop`, a release-copy hang that rolls back, a real machine move, a clickable code map | Open | §6 |

Carry VISION's principles (`:112-119`) and the billing decision (`:84-100`) as the plan's constraints. The plan has no "who are the users" section to draw on. That must come from the owner (§9).

### 7.3 Facts that belong in version history (VERSIONS or `archive/`)

- HANDOFF "ตอนนี้" rows `:13-20`, §1's 2026-11-04 lines (`:59-62`), rule 10's incident list (`:100`), §10 Q2 (`:224`) and §11's v0.5 artifact (`:243`).
- PROGRESS `:9-14`.
- ROADMAP: the version decisions (`:7-9`), every status cell of Stages 0–2 (`:13-40`) and the roles paragraph (`:46`).
- FEATURES: the evidence chains and the audit table (`:83-90`).
- HANDOFF-progress-settings §3 and §10.
- HANDOFF-progress-record's phase 0 appendix (`:475-484`).
- `gaps/director-memory.md` P1–P4, P7.
- Three missing VERSIONS rows (§3.9):
  - The Owner-role work (on `main`, deployed 2026-11-11 18:24).
  - `/progress-record` and `/status` (`develop`, deployed 2026-11-11 20:06, round 1 at 20:20–20:25).
  - The progress settings (deployed 2026-11-12 07:04).

### 7.4 Facts that are open gaps

- The items marked OPEN·CODE in §6. Highest impact first:
  - `audit-v0.5.0` 1 (git in `bot/repos`, now that the bot works there)
  - develop without CI and secret scan (merge 4, testing 6)
  - cost 3 and 4
  - ui 1, 2, 4
  - security 5b remainders (bunfig/.env in `isConfig`, stale guard comments)
  - DM sweep without a switch
  - the hard-coded memory link
  - the Angular exception
  - "การ์ด" in the UI
- The items marked OPEN·NEEDS-REAL, which should become rows in `tests/no-people-check.ps1` or a short list for the owners' next real session.
- Kept apart from those: a "known limitations" list (the BY-DESIGN rows), each with its reason, so a reader does not mistake a decision for a bug.

## 8. Recommendations per file

| File | Keep / change / retire | What to do | Owner of the words |
|---|---|---|---|
| `README.md` | Keep (for humans) | Fix the six false points in §4.1; add ADR-009 to ADR-013; point to the new plan | Project |
| `docs/INDEX.md` | Keep, regenerate last | Drop PROGRESS from "อ่านทุก session"; reflect the new layout; consider testing section anchors | Project |
| `docs/GLOSSARY.md` | Keep | Add the progress terms (§4.3); ask proposal 1 again; track "การ์ด" in the UI as a gap | Project |
| `docs/HANDOFF.md` | Rewrite short | Keep only §7.1; history to `archive/`; rules to the one rules home and update `session-start.txt:6` in the same commit; reference parts (§6, §8) to SYSTEM-MAP, TESTING or DEVOPS | Project; §2 rules quote the owners and keep their words |
| `docs/PROGRESS.md` | Retire | Archive; remove from INDEX and from the stop routine | Project |
| `docs/ROADMAP.md` | Replace | New plan by what people get (§7.2); archive the old file verbatim so "ROADMAP 1.x" in ~40 code comments still resolves | Project; keep the owner's quoted scope (2.5) |
| `docs/VISION.md` | Keep, trim | Keep the owner's words, billing decision and principles; fix `:33,42,107`; add or link a real-users-and-use-cases section after asking the owner | Owner's words verbatim |
| `docs/FEATURES.md` | Fold into the plan, or regenerate | Capabilities by person with three states; evidence to VERSIONS; drop hand-kept counts | Project |
| `docs/VERSIONS.md` | Keep as the one history home | Add the 3 missing rows; receive the history from HANDOFF, ROADMAP and FEATURES; fix `:14,15` | Project; version labels by the creator |
| `docs/ANKIDUN.md` | His area: recommend only | Tell ANKIDUN about the stale `:11,20,49`, and ask whether the 2026-11-05 requests (`:29-37`) are done. Note that this file is the creator's letter to him, so the creator's side may update its own lines | Creator's side writes; ANKIDUN decides his parts |
| `docs/LOCAL-RUN.md`, `docs/PRODUCTION-CHECK.md` | His: recommend only | Ask ANKIDUN to refresh or retire them; offer to turn their real-Discord items into no-people rows | ANKIDUN |
| `docs/HANDOFF-progress-record.md` | Keep verbatim | Tests cite its sections. Ask the creator to allow replacing the false status line `:4` with a pointer; record "built vs spec" in ADR-013 | Creator (locked) |
| `docs/HANDOFF-progress-settings.md` | Archive after extracting | The creator's words (§2) and phase 6 go to the plan; phase 0 results go to ADR-013 | Creator's words verbatim |
| `docs/GAPS.md` + `docs/gaps/*` | Restructure | One open list with unique IDs and statuses (§6 as the start); a separate known-limitations list; closed items to `archive/`; re-check the ~40 not-rechecked items | Project |

## 9. Questions only the owners can answer

1. **Who uses the bot, and how?** Who besides you and ANKIDUN talks to the bot in Discord or reads its reports? Do they use phone or PC, and what would they want from it on an ordinary day? No document in this set says (§4.7). The plan "by what people get" depends on it.
2. **The creator's review of ANKIDUN's 2026-11-05 decisions.** Nine places in the set say "ผู้สร้างยังไม่ได้ตรวจ" (§3.7). These are the slash commands and closed rooms (ADR-004), the smaller web page set (ADR-002), the log-reading rule, `/help` and the embed cards. Should the new docs treat these as accepted, or list them as open decisions?
3. **May the false status line `HANDOFF-progress-record.md:4`** ("ยังไม่ได้สร้างอะไรเลย") be replaced by a one-line pointer to what was built, with the rest of your locked text unchanged?
4. **Which real-Discord checks have actually been seen?** For example `/on`, `/off`, `/clear`, `/help` in a room, the Allow/Deny buttons, and whether the DM sweep deleted only what it should. Also, how many times did the Allow button appear in round 1? Only the people in the server saw these.
5. **Is the ClaudeAI in the old documents the same bot as ClaudeChan?** `HANDOFF.md:56` and `GLOSSARY.md:17` both say this is unconfirmed. It needs the Developer Portal.
6. **What version label** (if any) do the Owner-role work and the `/progress-record` work get? VERSIONS has no row for either.
7. **Is the non-owner who still holds the approve button** (HANDOFF §5.2) meant to?
8. **ANKIDUN's 2026-11-05 requests** (`ANKIDUN.md:29-37`). Were they done: token removed from his PC, the 17 deleted DMs checked?

## 10. What stayed unverified

- Every gaps item marked OPEN·NOT-RECHECKED in §6, about 40 items.
- Which commit the app process is running. Only the newest release folder was seen; `/health` answers just `ok`.
- The number of checks in `scripts/ci/checks.ps1` (13 vs 15). Some steps depend on the machine.
- FEATURES' "48 settings in 13 groups" and ui 5's "32 internal values".
- Whether the git author `DeepTutorAi` is ANKIDUN.
- Whether the memory clone's config-hash rule in the guard already blocks the bare-repo and cwd-walk paths of `audit-v0.5.0` 1.
- Whether the advisor-off setting took effect at the 07:36 bot start (director-memory S11).
- Whether the plan is Max (`claude auth status` was not run).
- The bot's client id and server id (`HANDOFF.md:57-58`). Checking them needs files this report must not open.
- `gaps/slash-and-dm.md` 1: how much real Discord use happened after 2026-11-05.
- `LOCAL-RUN.md` and `PRODUCTION-CHECK.md` beyond their headers (out of scope; ANKIDUN's).
