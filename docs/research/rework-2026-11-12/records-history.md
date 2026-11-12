# History folders: what each record holds, who points to it, what must be lifted (2026-11-12)

Reader: one session of the docs-rework team, read-only. Scope: every file in `docs/research/` (except `docs-rework-review-2026-11-12.md` and `rework-2026-11-12/`), `docs/review/` with its subfolders, and `docs/archive/`. That is 31 files, about 950 KB.

## How this was done, and its limits

- **Inventory:** `find docs/research docs/review docs/archive -type f` with line and byte counts. Each file's last commit comes from `git log -1 --format='%ad %h' --date=short -- <file>`.
- **References by name:** `git grep -n -F <name>` over tracked files, excluding `graphify-out/` and `logs/`. Sub-reports were searched by `folder/name`, and bare names were checked too. Untracked `bot/.claude/progress-report.md` and `progress-settings.json` hold no reference. The auto-memory notes in `C:\Users\potat\.claude\projects\C--Discord-Project\memory\` were grepped as well, because every session loads them.
- **References by finding ID:** `git grep -o -E` for `R-nn`, `SERVER|SETTINGS|FRONTEND|OPS-nn`, `security|ops|contracts|cost-truth|CR-n` and single-letter `A-n`…`F-n`, outside the three folders. Code and live docs cite the audit sub-reports this way, not by file name.
- **Read fully:** all of `research/` except the skims named below; `review/2026-11-10-audit/REPORT.md`, `ANGLES.md`, `FIXED-SO-FAR.md`, `v0.5.0-audit/REPORT.md` and `v0.5-delta/REPORT.md`; `v0.5-audit/REPORT.md` lines 1-60 and 121-417; the archive headers, sections, rules and decision tables.
- **Skimmed (body not read line by line):**
  - `v0.5-audit/REPORT.md` lines 60-120 (summary rows) and 136-300 (group 1 and 2 detail);
  - the ten sub-reports: Summary, Answers and "Checked and fine" were read, the per-finding bodies only skimmed;
  - `settings-catalogue.md` B1 and B3;
  - `panel-architecture.md` lines 120-261;
  - the archive HANDOFF commit list (lines 304-334) and its older test numbers (402-415).

  A "no" in the "unique live fact" column for these parts means none was found in what was read. It does not mean none exists.
- **Live checks, read-only:**
  - `icacls "C:\Discord Project"` and `Get-LocalUser`, to see whether audit item R-1 is still open;
  - a listing of the plugin cache folder names (no file contents);
  - `git diff --stat -- bot/.claude/settings.json`.
- **Side note:** two scratch files were written to the session scratchpad (`refs.sh`, `refs.txt`), outside the repo, to hold the grep. Nothing else was written.
- **No guidance from the repo's skills was used:** the skill texts were read only where they cite a history file.

## Headline findings

1. **The first review's blanket "ไม่แตะ" holds for most files but not all.** `docs-rework-review-2026-11-12.md:176-180` marks every file in the three folders "ไม่แตะ", but it read only file headers ("หัวไฟล์"). Five files act as live documents, not records:
   - `review/ANGLES.md` is the audit procedure that `pre-release-audit` points to (`.claude/skills/pre-release-audit/SKILL.md:20`, `:45`). It is stale:
     - it names `public/js/**` (`ANGLES.md:24`), but `settings-app/public` no longer exists (`ls` fails);
     - it orders an 8-agent workflow (`ANGLES.md:3`), which the owner stopped on 2026-11-10 (`review/2026-11-10-audit/REPORT.md:9`).
   - `research/claude-code-settings.md`, `research/settings-catalogue.md` and `research/panel-architecture.md`: `HANDOFF.md:177` tells every session to read them instead of researching again ("อ่านไฟล์ ไม่ต้องสั่งใหม่"). The first two were edited after they were written (both last changed 2026-11-10 in `80d74ae`), so they are references kept up to date by hand, not frozen records.
   - `research/director-architecture-2026-11-05.md`: `.claude/skills/best-practice-first/SKILL.md:26` tells sessions to check its table "What the real guard says today" before saying something works. That table is dated 2026-11-05 and is now wrong in at least two rows (see that file's entry below).
2. **"Keep untouched" also has to mean "keep the path and the section names".**
   - Code comments cite seven history files by path:
     - `settings-app/hooks/guard.ts:360` cites `panel-architecture.md` "Guard policy per workspace";
     - `guard.ts:504`, `settings-app/lib/store.ts:534` and `discord-bot.ps1:823` cite `attachment-inbox-2026-11-10.md`;
     - `discord-bot.ps1:623`, `store.ts:446`, `:632`, `lib/project.ts:37`, `toolchain.json:41` and `tests/tools/hook-failure.test.ts:2` cite `hook-failure-2026-11-05.md`;
     - `lib/usage.ts:13` cites `claude-usage-data.md`;
     - `web/src/app/features/bot/bot-page.ts:7` cites `bot-persona.md`;
     - `lib/settings/schema/access.ts:15` cites `settings-catalogue.md`;
     - `tests/bundle-attack-test.ps1:4` and `tests/guard-attack-vectors.ts:1` cite `2026-11-10-audit/REPORT.md`.
   - Code and live docs cite finding IDs from all five audits: 237 matches of the ID patterns outside the three folders, a few of which may be unrelated `A-1`-style labels; R-numbers alone appear in 46 tracked files (per-ID list below).
   - `guard.ts` edits are parked ("ห้ามแก้ระหว่างนี้", `HANDOFF.md:32`), so the two paths that guard.ts cites cannot be renamed by fixing the comment.
   - `tests/tools/docs.test.ts:13-16` exempts the three folders from link checks ("records of their day"). It still fails if a live doc links to a file that has moved (`:20-31`), and `docs/INDEX.md` must keep naming the three folders (`:44-49`).
3. **Facts that a working session needs and that live only in a record** (details under "Facts to lift"):
   - the exact R-1 lock command (`v0.5-audit/REPORT.md:304-311`). R-1 is still open: `icacls` shows `NT AUTHORITY\Authenticated Users:(I)(OI)(CI)(IO)(M)` on `C:\Discord Project`;
   - `fetch_messages` reads every person's messages in a room, not just people allowed there (`settings-catalogue.md:35`);
   - the owner's permission rules live only in the untracked part of `bot/.claude/settings.json`, so restoring or untracking that file loses them (`archive/ROADMAP-autonomous-run-2026-11-04.md:79`);
   - the official plugin auto-updates under the bot with no pin (audit R-27/F-4), which no live doc tracks;
   - the audit cost numbers behind the owner's "no multi-agent audit" rule (`archive/HANDOFF-2026-11-05-to-11-10.md:74`);
   - the hook on/off measurement showing that advice injected by a hook was not followed (`claude-tooling-2026-11.md:135-152`). It is directly relevant to the rework's "skills are not really used".
4. **Audit IDs collide between audits.** `A-1`…`A-3`, `C-1`…`C-7` and `S-`/`T-`/`O-` in `2026-11-10-audit/REPORT.md` reuse letters from `v0.5-audit/A-*.md` and `C-*.md`. `ops-1` (v0.5.0) and `OPS-1` (v0.5-delta) both appear in `discord-bot.ps1` (`:752` "audit v0.5.0 ops-1" and `:275` "audit OPS-1"). A bare ID in a comment, such as `tests/http-test.ps1:104` "audit A-2", names its audit only by context.
5. **Folder names do not sort by date.** `.claude/workflows/pre-release-audit.js:24` says "the open items in the newest docs/review/*/REPORT.md". By name the last folder is `v0.5.0-audit`; by date the newest is `2026-11-10-audit`.

## Per-file entries

Dates: the content date is what the file says about itself, and the commit date comes from `git log`.

### docs/research/

#### attachment-inbox-2026-11-10.md
- **What:** the root cause of "the bot cannot read Discord attachments", measured on Claude Code 2.1.302. It covers the fix (one folder list, passed through a `--settings` file and not `--add-dir`), the guard hardening that came with it, and what is still open.
- **Dates:** content 2026-11-10; commit 2026-11-10 `80d74ae`.
- **Referenced by:**
  - code: `discord-bot.ps1:823`, `settings-app/hooks/guard.ts:504`, `settings-app/lib/store.ts:534`;
  - docs: `ADR-005:150`, `gaps/roles-and-web.md:18`, `research/claude-code-settings.md:70`, `:190`, `research/settings-catalogue.md:265`;
  - memory: `role-system-proposal.md:11`.
- **Unique live fact:** no. The core fact was copied into live docs: `ADR-005:150`, and `TRAPS.md:21` ("Claude Code 2.1.302 ไม่นับรายการนั้นถ้ามาจาก settings.json ของโฟลเดอร์ นับเฉพาะที่มาจาก `--settings` หรือ `--add-dir`"). The open list (`:98-116`) is mostly in `gaps/roles-and-web.md:13`, `:19`. Two small items appear nowhere else:
  - "The file exactly as Windows PowerShell 5.1 writes it (no BOM …) was accepted" (`:48-49`);
  - "A folder whose real path is a whole drive opens nothing … there is no test, because a test that leaves a link to `C:\` … is one careless recursive delete away from the drive" (`:79-81`).

  Both are useful only when someone edits that code.
- **Keep untouched:** yes. Keep the path, because code cites it.

#### bot-persona.md
- **What:** research on the bot's identity and persona (Thai). It covers the frame ANKIDUN approved, official and unofficial sources, limits in the code, risks, untried directions and questions for the creator.
- **Dates:** content 2026-11-05; commit 2026-11-05 `8eff0ae`.
- **Referenced by:**
  - code: `settings-app/web/src/app/features/bot/bot-page.ts:7`;
  - docs: `ANKIDUN.md:7` (as "ของที่มีอยู่"), `INDEX.md:64`, `ADR-004:27`, `gaps/slash-and-dm.md:23`; the archive HANDOFF and ROADMAP rows.
- **Unique live fact:** yes, for ANKIDUN's area. The risk list (`:48-54`) is the only written analysis of how persona text interacts with trust and privacy. One example: "ข้อมูลรายคนกลายเป็นของทุกคน: ข้อความในไฟล์ถูกส่งไปกับทุกรอบ ไม่ว่าใครเป็นคนคุย … อาจเผยในห้องที่คนอื่นอยู่" (`:52`).
  - It is also one of the few documents written from real users' point of view (dev and viewer users who cannot log in, `:42`, `:67`), which bears on the rework's "real use case" complaint.
- **Stale:** `:5` names `settings-app/public/js/pages/bot.js`, which no longer exists (the preview is now `bot-page.ts`). The line numbers in §4 (`server.ts:709` etc.) predate the server split (ADR-011).
- **Keep untouched:** yes as a dated record. Keep the path (code and ANKIDUN.md cite it). ANKIDUN.md should say the code paths in it are from 2026-11-05.

#### claude-code-settings.md
- **What:** a reference on Claude Code settings keys, flags, env vars, hooks, MCP and Windows notes for the bot. It was drawn from the official docs on 2026-11-04 and later edited with measured corrections.
- **Dates:** content 2026-11-04; commit 2026-11-10 `80d74ae` (edited after writing).
- **Referenced by:**
  - docs: `HANDOFF.md:177` (the instruction to read "⚠ Findings" first instead of re-researching), `ADR-002:216`, `HANDOFF-progress-settings.md:139`, `research/hook-failure-2026-11-05.md:9`, `review/v0.5-audit/E-logic-cost.md:304`;
  - memory: `role-system-proposal.md:38`.
- **Unique live fact:** partly.
  - Lifted already: trust, `cleanupPeriodDays` and `CLAUDE_CODE_EFFORT_LEVEL` (`HANDOFF.md:173`), `disableBypassPermissionsMode` (ADR-002), the PowerShell tool off (`child-env.json`, `discord-bot.ps1`).
  - Found nowhere else in live docs or code: "`--resume <name>` searches the current folder, then every project" (`:37`); "A resumed session reuses the saved system prompt until compaction" (`:38`); and the never-use list (`:39`), which includes `--system-prompt`, `--bare`/`--safe-mode` and `claude purge`.

  These come from the docs as of 2.1.302 and were never measured here, so the rework should point to them with that version stamp, not copy them as settled truth.
- **Keep untouched:** keep the path and the "⚠ Findings that change our design" heading (HANDOFF names it). It is not a frozen record: the rework should decide whether it stays a dated reference (then mark it "docs of 2026-11-04, Claude Code 2.1.302") or is replaced by links to the official pages.

#### claude-tooling-2026-11.md
- **What:** inventory and shortlist of Claude tooling (Thai). It covers what was on the PC, adoption numbers, OSV results, what was installed, and measured hook-on vs hook-off token runs, including the official Graphify hook.
- **Dates:** content 2026-11-05; commit 2026-11-05 `b9e31e4`.
- **Referenced by:** nothing, whether by name, in live docs, in code or in memory. The setup that came out of it is in `DEVOPS.md:79-107`.
- **Unique live fact:** yes, and it bears directly on the rework. It is the only with-vs-without measurement in the repo, the kind of eval the owner's article recommends:
  - Haiku, the same task, hooks off vs on: total tokens 409,095 vs 479,298 (+17.2%) (`:141`). The advice the hook injected was not followed: "เรียก Graphify / LSP / context7 | - | 0 / 0 / 0 | ไม่ทำตามคำแนะนำ" (`:146`).
  - "ข้อสรุป: รอบนี้ hook ไม่ได้ประหยัด token · ค่าใช้จ่ายของ hook เองราว 419 token ต่อ session" (`:148`).
  - With the official Graphify hook, a single-point question cost more: averages 88,432 vs 135,429 tokens (+53%) (`:163`). The repo still runs `graphify hook-guard read --strict` (`.claude/settings.json:45`).
  - "เอกสาร Anthropic: hook บังคับได้ ส่วนข้อความแนะนำ Claude ตัดสินใจเอง" (`:167`).
  - All runs are n=1-2 and the file says so (`:148`, `:165`).
- **Keep untouched:** yes. Live docs should point to it. Nothing points to it today.

#### claude-usage-data.md
- **What:** where the usage page's numbers come from: API list prices (from the bundled `claude-api` skill, table cached 2026-10-06), the internal transcript format, and the audit log.
- **Dates:** content 2026-11-04; commit 2026-11-04 `059ab9a`.
- **Referenced by:** code `settings-app/lib/usage.ts:13`; docs `PRODUCTION-CHECK.md:151`; the archive rows.
- **Unique live fact:** yes, for whoever edits `usage.ts`:
  - "Claude Code writes one line per content block … In a sample tail, 269 assistant lines with usage were 105 distinct `message.id` values … Usage is therefore counted once per `message.id`." (`:26`)
  - The transcript folder naming rule (`:24`).

  Both concern Claude Code's internal format and can change with an update.
- **Keep untouched:** yes. Keep the path (code cites it). The prices are a 2026-10-06 snapshot and say so (`:7`).

#### director-architecture-2026-11-05.md
- **What:** a proposal on how to let the director work safely. It covers what the real guard allowed on 2026-11-05, what others do (Rule of Two, Copilot cloud agent, Claude Code on the web, OpenClaw security), options A-D, and the recommended "Proposal D" (thin director, typed tools, isolated workers). "The owner has not decided" (`:3`).
- **Dates:** content 2026-11-05; commit 2026-11-05 `094cad0`.
- **Referenced by:**
  - skill: `.claude/skills/best-practice-first/SKILL.md:26`;
  - docs: `ADR-005:5`, `HANDOFF-progress-record.md:89`, `:473`, `gaps/director-memory.md:12`, `gaps/merge-2026-11-05.md:23`, `research/progress-record-study-2026-11-11.md:20`, `:22`, archive HANDOFF `:109`, `:366`.
- **Unique live fact:** yes. It is the only record of the open director decision and of the options. `ANKIDUN.md:35` asks ANKIDUN for his view but does not repeat the options.
  - "On our free plan, GitHub itself cannot stop a push to `main`" (`:45`) is also in `gaps/merge-2026-11-05.md:23`.
- **Stale table:** the table "What the real guard says today" (`:11-23`), which a skill tells sessions to trust, is now wrong in at least two rows:
  - "Any git command from the session's folder | no | `cd` and `git -C` are refused" (`:17`). Today the guard passes `cd` into a repo under `repos/` for a sender whose role holds `git.projects` or `gh.projects` (`guard.ts:884-897`).
  - "Hand off through `memory` | no | repo and token missing" (`:19`). The repo and token exist, and `/progress-record` round 1 pushed `progress-0001` on 2026-11-11 (`HANDOFF.md:18`).

  The other rows (Skill, MCP, custom subagents) were not re-checked.
- **Keep untouched:** yes as a record, path kept. But the skill's instruction to treat its table as current must go, or a dated "superseded" note must sit next to it.

#### hook-failure-2026-11-05.md
- **What:** measurements of what Claude Code does when the guard hook cannot answer. It covers fail-open before 2026-11-05, `onFailure: "block"`, Bun reading `bunfig.toml`/`.env` from the bot folder, settings.json changes mid-session, the limits of `guard-check`, and how to re-run.
- **Dates:** content 2026-11-05; commit 2026-11-05 `72689db`.
- **Referenced by:**
  - code: `discord-bot.ps1:623`, `settings-app/lib/store.ts:446`, `:632`, `settings-app/lib/project.ts:37`, `toolchain.json:41`, `tests/tools/hook-failure.test.ts:2`;
  - docs: `TRAPS.md:26`, `FEATURES.md:42`, `VERSIONS.md:19`, `gaps/security.md:16`, `gaps/audit-v0.5.0.md:20`, `research/claude-code-settings.md:27`, `:268`, `research/progress-record-study-2026-11-11.md:14`, `review/hook-failure-verifier-2026-11-05.md:20`, `:117-118`, `review/v0.5.0-audit/REPORT.md:37`, the archive rows;
  - memory: `guard-fail-closed-2026-11-05.md:11`.
- **Unique live fact:** mostly lifted (`TRAPS.md:24-27`, `PRODUCTION-CHECK.md:165-168`, `TESTING.md:14-15`). One item is not, and matters to anyone reading the audit log: "Four refusal lines in the real audit log come from this experiment, not from Discord: `Write` at 2026-11-05T07:45:32Z (2) and 07:46:30Z (2)" (`:116`). The archive HANDOFF repeats it in local time (`archive/HANDOFF-2026-11-05-to-11-10.md:114`, "14:45-14:46").
- **Keep untouched:** yes. Keep the path (six code sites cite it).

#### openclaw.md
- **What:** the 2026-11-04 answer to "should the director use OpenClaw?" Conclusion: "do not adopt it as the director now. Borrow its ideas inside the official stack" (`:3`), with re-open conditions (`:31-35`).
- **Dates:** content 2026-11-04; commit 2026-11-04 `07d6d55`.
- **Referenced by:**
  - docs: `ROADMAP.md:42` (item 2.5, with the owner's words "หลักของเราคล้าย openclaw"), `RESEARCH.md:29`;
  - skill: `.claude/skills/pre-release-audit/SKILL.md:19`;
  - archive PROGRESS `:31`;
  - memory: `discord-bot-setup.md:11`.
- **Unique live fact:** no: the conclusion is in `RESEARCH.md:29` and ROADMAP 2.5. For the rework, note that the key subscription claim rests on secondary sources only. The file marks it "Medium: secondary sources only. Check Anthropic's current terms before any decision." (`:16`). The rework's complaint about a strict "OpenClaw first" rule concerns the `best-practice-first` skill and the memory note `find-tools-before-answering.md` (the first review's rule ข, `docs-rework-review-2026-11-12.md:89`), not this file, which argues against adopting OpenClaw.
- **Keep untouched:** yes.

#### panel-architecture.md
- **What:** the Plan subagent's 2026-11-04 design: schema-driven settings, projectors, botctl, workspaces, guard policy per workspace, phases P2-H, risks, and what stays hard-coded. The basis for ADR-002.
- **Dates:** content 2026-11-04; commit 2026-11-04 `a295400`.
- **Referenced by:**
  - code: `settings-app/hooks/guard.ts:360` (section "Guard policy per workspace"), `settings-app/lib/store.ts:298` (§c);
  - docs: `HANDOFF.md:166` ("แผนหลัก"), `:177`, `ADR-002:3`, `:80` ("panel-architecture §e"), `:216`, `ADR-005:4`, archive ROADMAP `:85`.
- **Unique live fact:** no. The decisions and the hard-coded list were lifted into ADR-002 ("ค่าที่ต้อง hard-code ตลอด", `ADR-002:86-92`). Much of the module plan names code that no longer exists (`public/js/**`, `app.js`).
- **Keep untouched:** yes. Keep the path and the headings "Guard policy per workspace" and "(c) Workspaces", because code cites them. `HANDOFF.md:166` calling it the "main plan" is out of date: ADR-002 is the decision, and this file is the design record.

#### progress-record-study-2026-11-11.md
- **What:** ten findings on the `/progress-record` hand-off, checked against the code at `c298cc6` before building.
- **Dates:** content 2026-11-11; commit 2026-11-11 `4e4a5d5`.
- **Referenced by:** `HANDOFF.md:20`, which already labels that row "แถวนี้คือสภาพก่อนสร้าง เก็บไว้เป็นประวัติ".
- **Unique live fact:** no. It is superseded:
  - #1 and #2: the rules were added (`HANDOFF-progress-settings.md:43`).
  - #3 (`cd` into the clone needs `git.projects`/`gh.projects`): now in the bot's own steps (`bot/.claude/progress-record.md:9`), and confirmed in code (`guard.ts:884-897`).
  - #6: `bot/CLAUDE.md` now routes `/progress-record`.
  - #7 (`fetch_messages` reads everyone): covered by the rule in `bot/.claude/progress-record.md:5` ("from everyone in a room, people with no rights and bots included"). It is not stated as a plugin fact in the live docs; see "Facts to lift".
  - #9 still points at a live problem: `gaps/audit-v0.5.0.md:7` says the `bot/repos/` git issues "ยังเกิดไม่ได้วันนี้ เพราะไม่มีคำสั่งที่อนุญาตตั้ง cwd". That premise is no longer true (roles allow `cd`; round 1 ran git in `repos/memory`). The guard has since closed part of it: `guard.ts:779-780` (security-3) and `:805-816`, which requires a real `.git` folder for project repos (security-1/-2). Whether the memory clone is fully covered was not re-checked here (UNVERIFIED).
- **Keep untouched:** yes.

#### settings-catalogue.md
- **What:** a catalogue of the official Discord plugin v0.0.4 (env, state files, `access.json` fields, fixed limits, contract findings), of the 2026-11-04 settings app, and of the CLI flags found in the 2.1.302 binary.
- **Dates:** content 2026-11-04; commit 2026-11-10 `80d74ae` (edited after writing).
- **Referenced by:**
  - code: `settings-app/lib/settings/schema/access.ts:15`;
  - docs: `HANDOFF.md:177`, `ADR-002:9`, `:216`, `gaps/operations.md:6`, `gaps/security.md:7`, `research/claude-code-settings.md:8`, `research/progress-record-study-2026-11-11.md:19`, `review/v0.5-audit/D-frontend.md:13`, `:94`.
- **Unique live fact:** yes, Section A (the plugin). The plugin is still 0.0.4 (the cache folder holds only `0.0.4`). Section B describes the settings app as of 2026-11-04 and is superseded.
  - `groups[].allowFrom` row: "empty = whole channel steers the bot; doesn't limit what `fetch_messages`/`download_attachment` can read" (`:35`).
  - The fixed limits table (`:43-59`): 2000-character messages, 25 MiB attachments, 10 files per reply, `fetch_messages` default 20 and cap 100, the pairing code TTL of 1 h, and "Mention detection … also @everyone/@here and roles the bot holds wake it". The last is now resolved for closed rooms (`gaps/cost.md:6`). `SYSTEM-MAP.md:116` carries only part of this list.
  - `.env`: "CRLF line doesn't match … → token silently missing; BOM breaks" (`:22`). No live doc states it; `discord-bot.ps1` writes LF.
- **Keep untouched:** keep the path. Section A should be pointed to as "plugin 0.0.4 facts". The rework may lift the limits table into a live "what the plugin can and cannot do" page.

### docs/review/

#### 2026-11-10-audit/REPORT.md
- **What:** the 2026-11-10 audit (Thai). It covers the 8-agent run cut off by quota, the main session's own second pass, and an attack run (guard 133 vectors, app door 82, zip 23 names) with what was not attacked.
- **Dates:** content 2026-11-10; commit 2026-11-10 `148927f`.
- **Referenced by:**
  - code/tests: `tests/bundle-attack-test.ps1:4`, `tests/guard-attack-vectors.ts:1`;
  - docs: `HANDOFF.md:23`, `README.md:142`, `:199`, `VERSIONS.md:13`, `:18`, archive HANDOFF `:66-68`;
  - memory: `develop-branch.md:59`, `:61`.
- **Unique live fact:** yes, for the audit method:
  - the owner's words "อย่าให้หลายตัว audit" and "มันกินเยอะเกิน" after the 5-hour quota ran out mid-run (`:9`);
  - "ชุด staging ควรรันหลังงานที่แตะ server ทุกครั้ง: ข้อ T-1 ตกอยู่ครึ่งวันโดยไม่มีใครเห็น" (`:67`);
  - the not-attacked list (`:121-126`), which `HANDOFF.md:23` points to.

  The owner's words are also in `.claude/skills/pre-release-audit/SKILL.md:10`, which the rework is replacing.
- **Keep untouched:** yes. Keep the path (tests cite it).

#### ANGLES.md
- **What:** the review lenses "for re-running" (Thai): 12 angles merged into 4 lenses, the context given to each reviewer, and the after-steps.
- **Dates:** content 2026-11-04; commit 2026-11-04 `9f45de2`.
- **Referenced by:** skill `.claude/skills/pre-release-audit/SKILL.md:20`, `:45` (as the lenses to walk "yourself, in this session"); docs `HANDOFF.md:244`.
- **Unique live fact:** it is the only written list of the project-specific audit lenses (`:21-34`). But it is a procedure, not a record, and it is stale:
  - it says "workflow `pre-release-audit` … (finder 4 + verifier 4 = 8 agent)" (`:3`), against the owner's 2026-11-10 rule;
  - the frontend lens targets `public/js/**`, `app.js`, `index.html`, `app.css` (`:24`), which are gone (Angular in `settings-app/web/`);
  - "known issues" names the v0.5 reports as the latest (`:15`).
- **Keep untouched:** no. It is a live procedure filed under records, and the link test does not look at it. The rework should either rewrite the lenses into the new audit guidance, or freeze this file as a 2026-11-04 record and stop pointing to it as current.

#### FIXED-SO-FAR.md
- **What:** what the v0.4.0 review fixed, round 1 and round 2, and what went to GAPS (Thai).
- **Dates:** content v0.4.0 (about 2026-11-03/04); commit 2026-11-04 `c0790cd`.
- **Referenced by:** `HANDOFF.md:244`, `VERSIONS.md:32`.
- **Unique live fact:** no.
- **Keep untouched:** yes.

#### hook-failure-verifier-2026-11-05.md
- **What:** one focused verifier's report on `onFailure: "block"` and `guard-check`, with a "Status after this report" table (`:183-197`).
- **Dates:** content 2026-11-05; commit 2026-11-05 `af0604d`.
- **Referenced by:** `gaps/security.md:21`; archive HANDOFF `:274`; memory `guard-fail-closed-2026-11-05.md:11`.
- **Unique live fact:** no. Its open items moved to `gaps/security.md` ("GAPS security 5"). It is also a worked example of a one-verifier review with a per-finding status table, the format the owner accepted after 2026-11-10.
- **Keep untouched:** yes.

#### v0.5-audit/REPORT.md
- **What:** the merged, re-verified v0.5 audit (Thai): 69 findings after dedup (R-1…R-69), rulings that overturn sub-reports, a fix plan in four groups, the owner's own steps (group 3), a "checked and safe" list and what was not verified.
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:**
  - by name: `FEATURES.md:88`, `ROADMAP.md:84` ("command in `docs/review/v0.5-audit/REPORT.md` group 3"), `DEPENDENCIES.md:79` (folder), archive HANDOFF `:151`, `:295`, memory `discord-bot-setup.md:20`, `:36`;
  - by ID: R-numbers in 46 tracked files, docs, code and tests (list below).
- **Unique live fact:** yes.
  - **The R-1 lock command** (`:303-311`). R-1 is still open: `FEATURES.md:48` lists it ❌ and `HANDOFF.md:145` lists it for the owner. The live ACL shows `BUILTIN\Users:(I)(OI)(CI)(RX)` and `NT AUTHORITY\Authenticated Users:(I)(OI)(CI)(IO)(M)`; `CodexSandboxOffline` and `CodexSandboxOnline` are enabled local accounts. The command, verbatim (`:307`):
    `icacls "C:\Discord Project" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*<SID ของ potat>:(OI)(CI)F"`
    `:310` adds: "ทำแบบเดียวกันกับ `%USERPROFILE%\.claude\channels\discord` (ตอนนี้ `CodexSandboxUsers` อ่านได้)".
  - **R-27** (`:77`): "plugin ทางการอัปเดตตัวเองใต้บอตโดยไม่มี pin และไม่มีใครรู้". It is an owner decision in group 3 item 6 (`:325`), and group 2 planned a fix (`:294`: the projector writes `"env": {"DISABLE_AUTOUPDATER": "1"}` and the app warns on a plugin commit other than `a7ba5b93…`). That fix was never built (`git grep DISABLE_AUTOUPDATER -- settings-app discord-bot.ps1 bot/.claude/settings.json` finds nothing). No live doc or gap tracks it: a grep for R-27, marketplace, autoupdate and DISABLE_AUTOUPDATER in `docs/*.md` and `docs/gaps` finds only unrelated lines.
  - R-67 (step-up before changing doors remotely, `:117`) and R-61 (whether Claude Code should move to the stable channel) were not found in live docs either. Both are low.
  - The rulings section (`:30-44`) is needed to read the sub-reports correctly. For example, B-guard's "shell allowlist held against `--upload-pack`" is overturned by F-1.
- **Keep untouched:** yes. Keep the path. Lift R-1's command and R-27 (see below).

#### v0.5-audit/A-server-auth.md
- **What:** angle A, the HTTP server, authentication and trust model at snapshot `fba9d88`: A-1…A-13, answers to the brief, "Checked and fine (don't redo)".
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:** IDs only: `A-2` in `tests/http-test.ps1:104` and `DEPENDENCIES.md:84`. Through the REPORT, its R-numbers (R-10 = A-1, R-67 = A-13).
- **Unique live fact:** no. Note that "Checked and fine (don't redo)" (`:306`) describes code since split (ADR-011), so "don't redo" no longer holds.
- **Keep untouched:** yes.

#### v0.5-audit/B-guard.md
- **What:** angle B, the guard hook and lockdown at `fba9d88`: B-1…B-6.
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:** through R-numbers only (R-3 with F-1, R-7 = B-2, R-8 = B-4, R-35 = B-5). R-8 is cited in `guard.ts` and in 11 places in `tests/guard-test.ts`.
- **Unique live fact:** no. Its summary claim that the shell allowlist "held against every vector tried … `--upload-pack`" (`:23-30`) is wrong. `REPORT.md:32-34` overturns it (abbreviated options pass), so this file must not be read without the REPORT.
- **Keep untouched:** yes.

#### v0.5-audit/C-ps1.md
- **What:** angle C, `discord-bot.ps1`, the `.cmd` launchers and `script.ts`: C-1…C-15. Includes measured ACLs and local accounts.
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:** `C-1` in `ADR-002:123` (release copies private, "audit C-1"); R-1 = C-1, R-2 = C-2, R-21 = C-9 (R-21 is cited in `discord-bot.ps1`, `.githooks/pre-push`, `scripts/ci/checks.ps1`, `tests/detached.ps1`).
- **Unique live fact:** the measured background for R-1 (`:32-60`): "This PC has two enabled local accounts besides the owner, `CodexSandboxOffline` and `CodexSandboxOnline`" (`:38`), still true today per `Get-LocalUser`. The REPORT carries the command; this file carries the why.
- **Keep untouched:** yes.

#### v0.5-audit/D-frontend.md
- **What:** angle D, the old vanilla-JS frontend: D-1…D-21, UI text corrections, duplicated constants, "Checked and fine".
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:**
  - IDs in code: `D-3`, `D-12` (`settings-app/lib/settings/cutoff.ts:2`, `routes/remote.ts:84`, `server.ts`), `D-6` (`lib/rules.ts:2`), `D-9` (`routes/types.ts`), `D-14` (`lib/settings/meta.ts:27`), `D-16` (`server.ts`); IDs in tests (`tests/settings/settings-fields.test.ts`: D-3, D-4, D-6, D-7, D-12, D-14);
  - by name: `research/progress-record-study-2026-11-11.md:19` (D-5).
- **Unique live fact:** user-facing truths that still bear on design:
  - D-4: "Role, command and topic texts read like enforced limits, but they are AI-checked rules, …" (`:29`). This is partly changed: roles now unlock guard checks (ADR-005), but `commands` and `topics` are still AI-checked (`bot/CLAUDE.md:6-9`).
  - D-5: the room setting text "leaves out that `fetch_messages` reads everyone's messages, and that threads are included" (`:30`).

  The frontend code it reviewed is gone.
- **Keep untouched:** yes.

#### v0.5-audit/E-logic-cost.md
- **What:** angle E, business logic, state files, concurrency and cost leaks: E-1…E-18, plus a live-state observation about an owner change.
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:** IDs only: `E-2`…`E-5` and `E-8` in `DEPENDENCIES.md`; `E-5` in `settings-app/lib/notices.ts` and `tests/settings/notices.test.ts`. Nothing cites it by name; the reverse link runs from it to `claude-code-settings.md` (`:304`).
- **Unique live fact:** no. The owner-change question was answered in `REPORT.md:315` (the creator's own click; `667670291333382145` was a test account). The file contains the tailnet host name (`:39`); it is not a secret, but it is personal to this PC.
- **Keep untouched:** yes.

#### v0.5-audit/F-supply-tests.md
- **What:** angle F, the supply chain, installed tools and test coverage: F-1…F-14 and a coverage matrix.
- **Dates:** content 2026-11-04; commit 2026-11-04 `5d3e070`.
- **Referenced by:** IDs `F-2` (`DEPENDENCIES.md`), `F-6` (`toolchain.json`), `F-12`, `F-13`, `F-14` (`DEVOPS.md`).
- **Unique live fact:** F-4 (= R-27), the plugin auto-updating unpinned (`:147-168`, skimmed). See the REPORT entry.
- **Keep untouched:** yes.

#### v0.5-delta/REPORT.md
- **What:** the delta audit `fba9d88..9cf59f3`: 65 findings, 6 medium, the must-fix list (done in `3f7ea79`), regressions of R-items.
- **Dates:** content 2026-11-04; commit 2026-11-04 `331e9ef`.
- **Referenced by:** `FEATURES.md:89`; archive HANDOFF `:150`, `:295`. IDs SERVER/SETTINGS/FRONTEND/OPS in about 25 sites (below).
- **Unique live fact:** no.
- **Keep untouched:** yes.

#### v0.5-delta/A-server.md, B-settings.md, C-frontend.md, D-ops.md
- **What:** the four area reports behind the delta REPORT: SERVER-1…15, SETTINGS-1…14, FRONTEND-1…18, OPS-1…18.
- **Dates:** content 2026-11-04; commit 2026-11-04 `331e9ef`.
- **Referenced by IDs:**
  - SERVER-4: `DEPENDENCIES.md`, `gaps/slash-and-dm.md`;
  - SETTINGS-3/-4/-5: `lib/settings/service.ts`, `lib/devlog.ts`, `server.ts`, `tests/settings/service.test.ts`, `audit-retention.test.ts`, `store-from.test.ts`;
  - FRONTEND-1/-2: `tests/settings/store-from.test.ts:3`, `FEATURES.md`, `gaps/ui.md`;
  - OPS-1/-2/-5/-10/-11: `discord-bot.ps1:275`, `:1723`, `settings-app/lib/child-env.json`, `TESTING.md:44`, `gaps/audit-v0.5.0.md`.
- **Unique live fact:** no.
- **Keep untouched:** yes (all four).

#### v0.5.0-audit/REPORT.md
- **What:** the v0.5.0 pre-release audit (Thai): 30 findings, 19 fixed and 11 sent to gaps, plus a security verifier's H1/M1/L1-L3 fixes. Line 37 was corrected on 2026-11-05: CR-6 was wrong, `onFailure` exists.
- **Dates:** content 2026-11-04; commit 2026-11-05 `af0604d`.
- **Referenced by:**
  - by name: `FEATURES.md:90`, `PRODUCTION-CHECK.md:55`, `ROADMAP.md:31`, `gaps/audit-v0.5.0.md:5`, `research/progress-record-study-2026-11-11.md:21`, archive rows;
  - IDs: `security-3/-4/-5` (`guard.ts:779`, `lib/project.ts`, `tests/guard-test.ts`), `ops-1…4`, `cost-truth-4`, `CR-2` (`discord-bot.ps1`), `CR-1` (`lib/botctl.ts`, `TRAPS.md`, `tests/switch-test.ps1`), `CR-3` (`lib/usage.ts`), `contracts-3/-4/-6` (`server.ts`, `schema/bot.ts`, `migrations.ts`).
- **Unique live fact:** no; the open items are in `gaps/audit-v0.5.0.md`. But that gaps file's item 1 is now stale (see progress-record-study #9).
- **Keep untouched:** yes.

### docs/archive/

#### HANDOFF-2026-11-05-to-11-10.md
- **What:** the HANDOFF of 2026-11-05 to 2026-11-10, moved out whole on 2026-11-10 ("เนื้อหาตามเดิมทุกตัวอักษร", `:3`). It holds the update to ANKIDUN, the 11-06…11-10 daily log, the slide-summary rule, the v0.5.6 branch summary, the owner and Claude task lists of that time, and old test numbers.
- **Dates:** content 2026-11-05…10; commit 2026-11-10 `4e14022`.
- **Referenced by:**
  - docs: `HANDOFF.md:5`, `:24`, `:142` (full wording of the 2026-11-05 owner list "หัวข้อ 5"), `:154`, `ROADMAP.md:60`, `TESTING.md:9`, `research/progress-record-study-2026-11-11.md:22`;
  - skill: `.claude/skills/project-handoff/SKILL.md:57`.
- **Unique live fact:** yes, three items:
  - **Audit cost**, the evidence behind the no-multi-agent rule: "workflow ตรวจ 4 ด้านเมื่อ 11-06 ใช้ token ราว 1.5 ล้านจนโควตารายสัปดาห์หมด งานหยุดถึง 11-10 · รอบ 11-10 จำกัดเหลือ 2 ด้าน ใช้ราว 410,000" (`:74`). Otherwise only in the memory note `review-workflows-cost.md`, which is not in git.
  - **The owner's real-use requests**, exactly the kind of input the rework says has no home:
    - "(ผู้สร้างขอให้คิดถึงหลาย use case)" for the Roles page (`:54`);
    - "ไม่ใช่ขึ้นแบบนี้กับคนที่ร้องจับคู่", about the plugin's English pairing text shown to strangers (`:55`);
    - per-owner notifications because owners want different things (`:59`; paraphrased, not quoted);
    - "เอาให้สวยจริงๆ ทำใหม่หมดเลย" then "ต้อง light weight สวย clean practical ไม่สุ่มลบ" (`:62`);
    - "ทำสำเร็จรูป คล้าย ๆ docker" (`:64`);
    - "เยอะเกินเทสเอง" (`:405`).
  - **ANKIDUN's reason for short summaries to the creator** (`:168`): long detail makes the creator miss things. The slide format itself ended (`project-handoff/SKILL.md:57`), but the reason is a user fact about the creator.
  - The "one bot, two machines" options moved to `ANKIDUN.md:14-23`, so they are not unique.
- **Keep untouched:** yes. Keep the path (HANDOFF and a skill link to it).

#### PROGRESS-until-2026-11-10.md
- **What:** the PROGRESS status table before it was reorganized on 2026-11-10, moved verbatim.
- **Dates:** content 2026-11-10; commit 2026-11-10 `4e14022`.
- **Referenced by:** `PROGRESS.md:4`.
- **Unique live fact:** no.
- **Keep untouched:** yes.

#### ROADMAP-autonomous-run-2026-11-04.md
- **What:** the rules, quota policy and "Decisions to review" of ANKIDUN's unattended run (ROADMAP 1.1-2.3), moved out of ROADMAP on 2026-11-11 "โดยไม่แก้เนื้อหา" (`:3`).
- **Dates:** content 2026-11-04…05; commit 2026-11-11 `6d6d66c`.
- **Referenced by:** `ROADMAP.md:72`.
- **Unique live fact:** yes:
  - **Why `bot/.claude/settings.json` stays tracked:** "A commit that untracks it deletes the file from the production checkout on merge, and the owner's permission rules live only in that file." (`:79`)
    - This is still true: the creator's rules for `/progress-record` are in that file and "ไม่ commit" (`HANDOFF-progress-settings.md:43`), and `git diff --stat` shows 39 uncommitted insertions there today.
    - `TRAPS.md:26` warns against restore while the bot runs.
    - `LOCAL-RUN.md:164` tells a test clone to `git restore` it. Correct for a clone, but the consequence on the production checkout is spelled out only here.
  - **New workspace folders need a manual trust:** "an untrusted folder shows its prompt in the bot window, the server does not come up, and the switch goes back by itself" (`:88`). Trust is in `ADR-002:53` and `HANDOFF.md:173`; this switch behaviour is only here.
  - **The memory token in the bot's environment** (`:107`): kept there with known exits closed; the deeper fix is in GAPS.
  - **A table of AI-chosen defaults** that the creator was asked to review (`:68-128`). No live doc says whether that review happened; it is in the archive HANDOFF owner list item 13 (`archive/HANDOFF-2026-11-05-to-11-10.md:355`) and not in today's `HANDOFF.md` §5.
  - **The 2026-11-04 quota policy** (`:47-56`, coordinator watches the 5-hour window, 60% weekly stops new items). This is the only written quota policy in the repo besides memory.
- **Keep untouched:** yes.

## Facts to lift into live documents

Each fact below is still true as far as could be checked, is needed by a working session, and is absent from live docs and code. The destination names are suggestions for the rework.

| # | Fact | Source (quote there) | Why a session needs it | Suggested home |
|---|---|---|---|---|
| 1 | R-1 is open, and the exact command to lock the repo and the plugin state folder (SID-based `icacls`, then verify that no `Users`/`Authenticated Users` remain) | `review/v0.5-audit/REPORT.md:303-311`; live ACL checked 2026-11-12 | The owner's open step (`HANDOFF.md:145`, `FEATURES.md:48`) points to a record for its command | The live owner-steps list |
| 2 | The official plugin can update itself under the running bot with no pin and no detection (R-27/F-4); still an owner decision | `review/v0.5-audit/REPORT.md:77`, `:325`; `F-supply-tests.md:147-168` | Not tracked in any live gap; a plugin update can change tool names or behaviour the guard relies on | Gaps (security or operations) |
| 3 | `fetch_messages` returns every person's messages in a room, regardless of `groups[].allowFrom`; threads included | `research/settings-catalogue.md:35`; `review/v0.5-audit/D-frontend.md:30` | Any director feature that reads a room ingests text from people with no rights; `SYSTEM-MAP.md:116` omits it | System map or a plugin-facts page |
| 4 | Plugin 0.0.4 fixed limits: 2000 characters, 25 MiB, 10 files per reply, `fetch_messages` 20 by default and 100 at most, pairing TTL 1 h, permission prompts DMed to every `allowFrom` user | `research/settings-catalogue.md:43-59` | Design input for real use cases (reports, attachments, approvals) | Plugin-facts page |
| 5 | The owner's permission rules live only in the uncommitted part of `bot/.claude/settings.json` on the production checkout; `git restore`, checkout or untracking it there loses them | `archive/ROADMAP-autonomous-run-2026-11-04.md:79`; `HANDOFF-progress-settings.md:43`; `git diff --stat` | The current traps cover "while the bot runs", not "loses the owner's rules" | Traps |
| 6 | Audit cost: the 4-lens workflow (11-06) used about 1.5M tokens and exhausted the weekly quota; the 11-10 run used about 410,000 with 2 lenses; the owner then said "อย่าให้หลายตัว audit" / "มันกินเยอะเกิน" | `archive/HANDOFF-2026-11-05-to-11-10.md:74`; `review/2026-11-10-audit/REPORT.md:9` | The rule lives today in a skill that is being replaced and in a memory note outside git | Whatever replaces the audit guidance |
| 7 | Advice injected by a hook was not followed (Graphify, LSP and context7 called 0 times), the hook itself costs about 419 tokens per session, and the strict Graphify read hook cost +53% on a single-point question (n=2) | `research/claude-tooling-2026-11.md:141-148`, `:163`, `:167` | It is direct evidence for the rework's "skills/advice not really used", and bears on keeping `graphify hook-guard read --strict` | The rework's design notes; point to the file |
| 8 | The director decision is still open, with options A-D and a recommended D | `research/director-architecture-2026-11-05.md:49-96` | The goal is a director; no live doc states the options, only that a view is wanted (`ANKIDUN.md:35`) | A live "open decisions" list that points to the file |
| 9 | The 2026-11-05 guard capability table is superseded in at least two rows (git via `cd` with a role; memory hand-off works) | `research/director-architecture-2026-11-05.md:17`, `:19` vs `guard.ts:884-897`, `HANDOFF.md:18` | A skill tells sessions to trust that table (`best-practice-first/SKILL.md:26`) | Fix the pointer; a current capability check belongs in a live doc or a test |
| 10 | `gaps/audit-v0.5.0.md` item 1's premise ("no command sets cwd in `bot/repos/`") is no longer true; parts are closed in the guard | `gaps/audit-v0.5.0.md:7`; `guard.ts:779-780`, `:805-816`; `HANDOFF.md:18` | A live gap that misstates today's exposure | Re-check, then update the gap (the guard stays parked) |
| 11 | The real-use requests the owner made (Roles page use cases, strangers seeing the plugin's English text, per-owner notifications, "light weight สวย clean practical", "เยอะเกินเทสเอง") | `archive/HANDOFF-2026-11-05-to-11-10.md:54`, `:55`, `:59`, `:62`, `:405` | The rework names "no place for real users' cases" as a root cause; these are real cases already given | A users and use-cases document |
| 12 | Switching to an untrusted workspace folder fails and rolls back by itself; the owner trusts each new folder once by hand | `archive/ROADMAP-autonomous-run-2026-11-04.md:88` | Explains a failure mode on the first switch | Production check or traps |
| 13 | Four refusal lines in the audit log (2026-11-05 07:45:32Z and 07:46:30Z, `Write`) came from an experiment, not Discord | `research/hook-failure-2026-11-05.md:116` | Prevents a false alarm when someone reads the logs | Traps (one line) |

Lower priority, point rather than lift:
- the `--resume` search, system-prompt reuse and never-use flag list (`research/claude-code-settings.md:37-39`), as docs of 2.1.302;
- R-67 and R-61 (`v0.5-audit/REPORT.md:117`, `:111`);
- the transcript format notes (`research/claude-usage-data.md:24-27`).

## Files live documents should keep pointing to, and why

| File | Keep pointing because |
|---|---|
| `research/hook-failure-2026-11-05.md` | Six code sites cite it as the measurement behind `onFailure` and the Bun flags; `TRAPS.md:26` cites it; it holds the re-run recipe (`:135-140`) |
| `research/attachment-inbox-2026-11-10.md` | Three code sites cite it; it is the measured proof of why `--add-dir` is not used |
| `research/panel-architecture.md` | `guard.ts:360` and `store.ts:298` cite named sections; it is the design record behind ADR-002 (point to it as "design record", not "main plan") |
| `research/director-architecture-2026-11-05.md` | The only statement of the open director decision and its options; mark the capability table as dated |
| `research/claude-tooling-2026-11.md` | Nothing points to it today; it is the only with/without measurement of hooks and advice in the repo |
| `research/settings-catalogue.md` (Section A) | The only full description of plugin 0.0.4's behaviour and limits |
| `research/claude-code-settings.md` | Docs-derived reference; keep only with a version stamp, or replace with links to the official pages |
| `research/claude-usage-data.md` | `usage.ts:13` cites it for the counting rule |
| `research/bot-persona.md` | ANKIDUN's starting point (`ANKIDUN.md:7`) and `bot-page.ts:7` |
| `research/openclaw.md` | ROADMAP 2.5 and RESEARCH cite its conclusion and re-open conditions |
| `review/2026-11-10-audit/REPORT.md` | The newest audit; tests cite it; its not-attacked list is the open security scope |
| `review/v0.5-audit/REPORT.md` | Defines the R-numbers cited in 46 tracked files (docs, code, tests); holds the R-1 command until it is lifted |
| `review/v0.5.0-audit/REPORT.md`, `review/v0.5-delta/REPORT.md` | Define the IDs cited in code comments (security-*, ops-*, CR-*, SETTINGS-*, FRONTEND-*, OPS-*) |
| `archive/HANDOFF-2026-11-05-to-11-10.md` | `HANDOFF.md:142` sends the reader there for the full wording of the older owner list; holds the audit cost and the owner's use-case words |
| `archive/ROADMAP-autonomous-run-2026-11-04.md` | The record of AI-made decisions and the reasons behind several live constraints (tracked settings file, trust, token in env) |

`review/ANGLES.md` should not stay a pointer target as it is (see its entry).

## Dangling or stale pointers found on the way

- `docs/ADR-005-roles-and-angular-web.md:17`: "ดู [HANDOFF](HANDOFF.md) หัวข้อ "รอคุณตัดสินใจ"". HANDOFF no longer has that section (`grep -c "รอคุณตัดสิน" docs/HANDOFF.md` = 0). The content is at `ANKIDUN.md:14`.
- `.claude/skills/best-practice-first/SKILL.md:26` sends sessions to a table that is stale (see director-architecture).
- `HANDOFF.md:166` calls `panel-architecture.md` the "แผนหลัก" for workspaces; ADR-002 is the decision.
- `HANDOFF.md:244` lists `ANGLES.md` as the review lenses; they name deleted files.
- `research/bot-persona.md:5` names a deleted file.
- `gaps/audit-v0.5.0.md:7` states a premise that is no longer true.
- `.claude/workflows/pre-release-audit.js:24` says "newest docs/review/*/REPORT.md", which is ambiguous by name.
- All markdown links inside the history files themselves resolve (scripted check over all 31 files; no broken `](…)` or backticked `docs/…md` targets).

## Where the first review's verdict holds and where it fails

`docs/research/docs-rework-review-2026-11-12.md:176-180` says "ไม่แตะ" for all three folders, from headers only.

- **Holds:** 25 of 31 files (all of `archive/`, most of `research/`, every audit report and sub-report) are records whose content should stay as written. They must also keep their paths, because of code comments, ID citations and the link test.
- **Fails or needs a qualifier:**
  - `ANGLES.md` is a stale live procedure;
  - `claude-code-settings.md` and `settings-catalogue.md` are edited references that HANDOFF tells sessions to trust;
  - `director-architecture-2026-11-05.md`'s capability table is trusted by a skill but is out of date;
  - `bot-persona.md` names a deleted file;
  - `claude-tooling-2026-11.md` is unreferenced although it holds the only evidence relevant to the rework's main complaint.
- **Line 179** calls `openclaw.md` evidence for rule "ข", which the first review defines as "ค้น OpenClaw ก่อนทุกครั้ง" in `best-practice-first` and the memory note `find-tools-before-answering` (`docs-rework-review-2026-11-12.md:89`). The file itself argues against adopting OpenClaw and asks for primary-source checks (`openclaw.md:3`, `:16`). It is the background of the rule, not its source.

## Table of every file

"Content" is the date the file states; "commit" is its last commit.

| File | Content / commit | Still referenced by | Unique live fact | Keep untouched |
|---|---|---|---|---|
| research/attachment-inbox-2026-11-10.md | 11-10 / 11-10 | code (ps1:823, guard.ts:504, store.ts:534), ADR-005, gaps, 2 research files, memory | no (lifted to ADR-005:150, TRAPS:21) | yes, keep path |
| research/bot-persona.md | 11-05 / 11-05 | code (bot-page.ts:7), ANKIDUN.md, INDEX, ADR-004, gaps | yes (persona trust and privacy risks) | yes, keep path; note its stale code paths |
| research/claude-code-settings.md | 11-04 / 11-10 | HANDOFF:177, ADR-002, HANDOFF-progress-settings, research, review E, memory | partly (resume, prompt reuse, never-use flags; docs of 2.1.302) | path yes; content is an edited reference, rework decides |
| research/claude-tooling-2026-11.md | 11-05 / 11-05 | nothing | yes (hook/advice measurement) | yes; add a pointer |
| research/claude-usage-data.md | 11-04 / 11-04 | code (usage.ts:13), PRODUCTION-CHECK | yes (count once per message.id) | yes, keep path |
| research/director-architecture-2026-11-05.md | 11-05 / 11-05 | skill (best-practice-first), ADR-005, HANDOFF-progress-record, gaps, research | yes (open director decision, options) | yes as record; fix the skill pointer |
| research/hook-failure-2026-11-05.md | 11-05 / 11-05 | code (6 sites), TRAPS, FEATURES, VERSIONS, gaps, research, review, memory | mostly lifted; audit-log note unique | yes, keep path |
| research/openclaw.md | 11-04 / 11-04 | ROADMAP 2.5, RESEARCH, skill (pre-release-audit), memory | no | yes |
| research/panel-architecture.md | 11-04 / 11-04 | code (guard.ts:360, store.ts:298), HANDOFF:166/177, ADR-002, ADR-005 | no (lifted to ADR-002) | yes, keep path and headings |
| research/progress-record-study-2026-11-11.md | 11-11 / 11-11 | HANDOFF:20 (as history) | no (superseded; #9 flags a stale gap) | yes |
| research/settings-catalogue.md | 11-04 / 11-10 | code (schema/access.ts:15), HANDOFF:177, ADR-002, gaps, research, review D | yes (Section A plugin facts) | path yes; content is an edited reference |
| review/2026-11-10-audit/REPORT.md | 11-10 / 11-10 | tests (2), HANDOFF:23, README, VERSIONS, memory | yes (owner's audit words, not-attacked list) | yes, keep path |
| review/ANGLES.md | 11-04 / 11-04 | skill (pre-release-audit:20, :45), HANDOFF:244 | yes (only lens list) but stale | **no**: rewrite or freeze and stop pointing |
| review/FIXED-SO-FAR.md | v0.4.0 / 11-04 | HANDOFF:244, VERSIONS:32 | no | yes |
| review/hook-failure-verifier-2026-11-05.md | 11-05 / 11-05 | gaps/security.md:21, memory | no | yes |
| review/v0.5-audit/REPORT.md | 11-04 / 11-04 | FEATURES, ROADMAP:84, DEPENDENCIES, memory; R-IDs in 46 tracked files | yes (R-1 command; R-27 untracked) | yes, keep path |
| review/v0.5-audit/A-server-auth.md | 11-04 / 11-04 | IDs (A-2 in tests/http-test.ps1, DEPENDENCIES) | no | yes |
| review/v0.5-audit/B-guard.md | 11-04 / 11-04 | via R-IDs (R-7, R-8, R-35) | no (one claim overturned by REPORT) | yes |
| review/v0.5-audit/C-ps1.md | 11-04 / 11-04 | ID C-1 (ADR-002:123); via R-1, R-2, R-21 | background for R-1 only | yes |
| review/v0.5-audit/D-frontend.md | 11-04 / 11-04 | IDs D-3/4/6/7/9/12/14/16 in code and tests; research | no new (D-5 covered by fact 3) | yes |
| review/v0.5-audit/E-logic-cost.md | 11-04 / 11-04 | IDs E-2…E-5, E-8 (DEPENDENCIES, notices.ts) | no | yes |
| review/v0.5-audit/F-supply-tests.md | 11-04 / 11-04 | IDs F-2, F-6, F-12…F-14 (DEPENDENCIES, toolchain.json, DEVOPS) | F-4 = R-27 (fact 2) | yes |
| review/v0.5-delta/REPORT.md | 11-04 / 11-04 | FEATURES:89; delta IDs | no | yes |
| review/v0.5-delta/A-server.md | 11-04 / 11-04 | ID SERVER-4 (DEPENDENCIES, gaps) | no | yes |
| review/v0.5-delta/B-settings.md | 11-04 / 11-04 | IDs SETTINGS-3/4/5 (service.ts, devlog.ts, server.ts, tests) | no | yes |
| review/v0.5-delta/C-frontend.md | 11-04 / 11-04 | IDs FRONTEND-1/2 (store-from.test.ts, FEATURES, gaps) | no | yes |
| review/v0.5-delta/D-ops.md | 11-04 / 11-04 | IDs OPS-1/2/5/10/11 (ps1, child-env.json, TESTING, gaps) | no | yes |
| review/v0.5.0-audit/REPORT.md | 11-04 / 11-05 | FEATURES, PRODUCTION-CHECK, ROADMAP, gaps; IDs in guard.ts, ps1, botctl, usage, schema | no (gaps file holds open items, one of them stale) | yes |
| archive/HANDOFF-2026-11-05-to-11-10.md | 11-05…10 / 11-10 | HANDOFF:5/24/142/154, ROADMAP:60, TESTING:9, skill (project-handoff:57), research | yes (audit cost; owner's use-case words) | yes, keep path |
| archive/PROGRESS-until-2026-11-10.md | 11-10 / 11-10 | PROGRESS:4 | no | yes |
| archive/ROADMAP-autonomous-run-2026-11-04.md | 11-04…05 / 11-11 | ROADMAP:72 | yes (tracked settings file reason; trust rollback; unreviewed AI decisions; quota policy) | yes |

## ID citations outside the history folders (where each family is defined)

- **`R-1`…`R-69`** → `review/v0.5-audit/REPORT.md` (summary table `:45-120`).
  - Live docs: ADR-002, ADR-003, ADR-004, DEPENDENCIES, DEVOPS, FEATURES, HANDOFF, ROADMAP, SYSTEM-MAP, TESTING, TRAPS, VERSIONS, VISION, `gaps/audit-v0.5.0.md`, `gaps/operations.md`, `gaps/security.md`.
  - Code and tests: `discord-bot.ps1`, `.githooks/pre-push`, `scripts/ci/checks.ps1`, `settings-app/hooks/guard.ts`, `lib/{child-env.json,devlog,notices,people,requests,rooms,rules,script,store}`, `lib/settings/cutoff.ts`, `routes/{access,types}.ts`, `server.ts`, `.claude/workflows/pre-release-audit.js`, and 12 files under `tests/`.
- **`A-n`, `B-n`, `C-n`, `D-n`, `E-n`, `F-n`** → the six `review/v0.5-audit/*.md` sub-reports. The letters collide with `review/2026-11-10-audit/REPORT.md` IDs `A-1…3`, `C-1…7`.
- **`SERVER-n`, `SETTINGS-n`, `FRONTEND-n`, `OPS-n`** → `review/v0.5-delta/{A-server,B-settings,C-frontend,D-ops}.md`.
- **`security-n`, `ops-n`, `contracts-n`, `cost-truth-n`, `CR-n`** → `review/v0.5.0-audit/REPORT.md`. `ops-n` differs from the delta's `OPS-n` only by case.

## UNVERIFIED

- Whether the memory clone (`repos/memory`) is fully covered against the bare-repository and walk-up issues of `gaps/audit-v0.5.0.md` item 1. Only the project-repo path (`guard.ts:805-816`) and `gh repo view` (`:779-780`) were read.
- The rows of the 2026-11-05 guard table other than "git" and "memory" (Skill, MCP, custom subagents, `CronCreate`) against today's guard and roles.
- Whether the creator ever reviewed the "Decisions to review" table of the autonomous run (`archive/ROADMAP-autonomous-run-2026-11-04.md:68-128`). No live record either way.
- Whether the plugin can still update itself under the bot today (R-27). Only the cache folder (`0.0.4` only) was listed; `known_marketplaces.json` and the auto-update setting were not read.
- The docs-derived claims in `research/claude-code-settings.md` (`:37-39` and the env and flag tables) on today's Claude Code version. Not run.
- Skimmed parts (listed under "How this was done") may hold further unique facts.
- The paraphrase at `archive/HANDOFF-2026-11-05-to-11-10.md:59` ("owner แต่ละคนอยากได้เรื่องต่างกัน") is the AI's wording, not a quoted owner message.

## Questions only the owner can answer

1. **The director direction** (`research/director-architecture-2026-11-05.md`, "owner has not decided"). Is Proposal D (no shell for the director, typed tools, isolated workers) still the way, given that the `/progress-record` design kept git over the shell? Or has the decision been made in practice?
2. **`review/ANGLES.md`:** rewrite its lenses into the new audit guidance, or freeze it as a 2026-11-04 record and stop pointing to it?
3. **May history files be moved or renamed during the rework?** Code comments in the parked `guard.ts` and elsewhere cite their paths, and the link test checks live links into them. The safe default is "no".
4. **Plugin auto-update (R-27):** pin or turn off marketplace auto-update for the bot, or accept the risk? No live doc tracks it.
5. **R-1 (repo and plugin-folder ACL lock):** still wanted? And what may the `CodexSandbox*` accounts on this PC reach?
6. **The autonomous run's AI-chosen defaults** (`archive/ROADMAP-autonomous-run-2026-11-04.md:68-128`): were they reviewed and accepted, or should the rework list them as still open?
