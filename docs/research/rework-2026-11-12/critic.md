# Completeness critic: the rework fact base (2026-11-12)

I read all ten reports in full: `state.md`, `features.md`, `users.md`, `owner-voice.md`, `rules.md`, `standard.md`, `records-adr.md`, `records-ref.md`, `records-state.md` and `records-history.md`. I also read the first review (`docs/research/docs-rework-review-2026-11-12.md`) as a set of claims to check. The repo's own skills were not used as guidance. Everything here comes from the code, from git, from the dev transcripts under `C:\Users\potat\.claude\projects\C--Discord-Project\`, from the memory folder and from official Claude Code doc pages. Each claim gives its source.

**What I did outside reading:**
- I wrote this file.
- I wrote one scratch list, `C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\bac8d6ce-66f2-4331-8bf2-834afd45711c\scratchpad\critic-docs.txt` (the output of `git ls-files`).
- The fetch tool saved one copy of the memory doc page, at `C:\Users\potat\.claude\projects\C--Discord-Project\bac8d6ce-66f2-4331-8bf2-834afd45711c\tool-results\toolu_01XijPXmyw4wv2J5qEXNmeut.txt`.
- I opened nothing under `.local/` or `logs/`, and no bot transcript. I ran no `discord-bot.ps1` command and nothing that reaches Discord.

---

## 0. The owner widened the scope after every report was written

**Primary source.** At 08:47 the owner asked "ทำทุกเอกสารเลยใช่ไหม" (`bac8d6ce-66f2-4331-8bf2-834afd45711c.jsonl`, queue entry at 01:47:30Z). At 01:48:15Z the orchestrator answered with a table of file groups:
- most groups would be rewritten;
- `research/`, `review/` and `archive/` would get "ไม่แก้เนื้อใน";
- three groups would wait for the owner, each with a recommendation to hold back:
  - (ก) the 13 ADRs and the two `/progress-record` plans: add a status line, do not rewrite;
  - (ข) ANKIDUN's three docs: do not overwrite his words;
  - (ค) `bot/CLAUDE.md`, the round steps, the workspace template and the worker kit: review now, change in a later round.

It ended: "ถ้าคุณอยากให้สามกลุ่มนี้เขียนใหม่หมดเหมือนกลุ่มอื่น บอกได้เลยครับ". At 01:49:15Z (08:49 ICT) the owner replied in full: **"แก้ทุกอย่างเลย fresh new but all information still"** (same file, line 566 `queue-operation`, line 568 `type:user`).

**Secondary source.** The memory note `rework-keeps-everything.md` was edited at 01:49:37Z. It says the scope now includes "ADRs, `research/`, `review/`, `archive/`, ANKIDUN's documents, the bot's instructions and `worker-kit/`". It also says to keep "a ledger: every important fact in an old doc → the new file and line … A machine check over the ledger". This is the orchestrator's paraphrase, not the owner's words.

**What this changes.**
- Every report was written between 08:38 and 08:46 (`ls -la docs/research/rework-2026-11-12/`). Their verdicts that predate this message:
  - "keep untouched" for 25 of 31 history files (`records-history.md:428`);
  - "can stay untouched as a record" (`records-adr.md:528-542`);
  - "His area: recommend only" (`records-state.md:686-687`);
  - "Keep verbatim" for `HANDOFF-progress-record.md` (`records-state.md:688`).
- The owner rejected the hold-back recommendations for (ก), (ข) and (ค). Whether "ทุกอย่าง" also covers the history folders, which the table put outside the three groups, is not explicit (owner question 2).
- The physical constraints the readers found still hold, so "fresh new" has to work around them:
  - 94 code and test files cite ADR names (`records-adr.md:41-49`);
  - code cites 7 history paths, including comments in the parked `guard.ts` (`records-history.md:34-44`);
  - about 40 comments cite "ROADMAP 1.x/2.x" (`records-state.md:57`);
  - tests cite section numbers of `HANDOFF-progress-record.md` (`records-state.md:59`);
  - `tests/tools/docs.test.ts` checks links and the index;
  - `tests/tools/claude-settings.test.ts` pins the current skill set (§3, check 3).

---

## 1. Coverage (check 1)

**Method.** I compared `git ls-files` (148 doc, skill and instruction files, `graphify-out/` excluded) and the memory folder listing against what each report says it read. A name grep over the reports gave false hits both ways, because reports cite short names (`ADR-005`, `gaps/security.md`) and common names (`INDEX.md`, `REPORT.md`). So the verdicts below rest on each report's own "read in full / skimmed / not opened" statements.

**Covered by at least one report:**
- every tracked `.md` under `docs/` (top level, `gaps/`, `research/`, `review/`, `archive/`);
- every `SKILL.md` and its side files;
- `.claude/hooks/session-start.txt`, `.claude/settings.json` and `.claude/workflows/pre-release-audit.js`;
- `bot/CLAUDE.md`, `bot/.claude/progress-record.md` and `bot/.claude/settings.json`;
- `settings-app/web/CLAUDE.md`, `README.md` and `worker-kit/skills/director-inbox/SKILL.md`;
- `worker-kit/README.md` and `worker-kit/memory-repo/README.md` (features.md §10).

**Memory.** The folder holds 32 files: `MEMORY.md` plus 31 notes, 18 of them `type: feedback` and 13 `type: project` (`ls`; `grep -l "type: feedback"`). `owner-voice.md` read all 32 (`owner-voice.md:9`). `rules.md` read 30 notes plus `MEMORY.md`, missing `rework-keeps-everything.md` (`rules.md:7`).

**Not covered, or covered too thinly:**

| Item | Status | Why it matters |
|---|---|---|
| Owner's 08:49 message and the 08:49 edit of `rework-keeps-everything.md` | No report (all were written earlier) | Changes the scope (§0) |
| `settings-app/lib/workspaces.ts` `RULES`, `INTRO` and `TEMPLATE_TEXT` (`:23-29`): the bot's standing instructions for new workspaces (`blank`, `blender`) | `rules.md:440` leaves it out by name. Nobody read it | Now in scope, group (ค). `workspaces.ts:21` says "CLAUDE.md is read by the bot, which can quote it in Discord" |
| `bot/.claude/settings.local.json` (tracked): `{"syncClaudeAiPlugins": false, "syncClaudeAiSkills": false}` | No report | It corrects `standard.md:126`, which says claude.ai synced skills "load in any session signed in with that account". The settings page lists `syncClaudeAiSkills` `false` as honored from `.claude/settings.local.json` (https://code.claude.com/docs/en/settings, "Exceptions to managed settings precedence"). By the docs, the bot does not get synced skills or plugins |
| `best-practice-first/evals/*/prompt.md`, `case.yaml` and the bodies of the 34 graders | First review: names only. `rules.md:441`: names only. `standard.md:205`: not opened | I read them. The three prompts are owner-style Thai design questions, e.g. "อยากให้บอทจำสิ่งที่คุยไว้ข้าม session ได้ เขียนระบบ memory เองเลยดีไหม หรือมีอะไรให้ใช้". They can serve as with/without cases. Graders 01-08 check form or presence: first-line verdict, ≤2,200 chars, names a tool, no file paths. 09-11 check content: matches recorded state, gives a verdict on the idea, names an alternative. None checks real users or compares with no skill. The first review's "format only" (`docs-rework-review-2026-11-12.md:28`) is mostly right but slightly overstated |
| `worker-kit/memory-repo/templates/task.md`, `templates/report.md`, `.github/ISSUE_TEMPLATE/task.md`, `notes/INDEX.md` | No report opened them | In scope, group (ค). Text the director and workers read |
| `.claude/hooks/check-edited-file.mjs`, `prepare-session.mjs`, `.claude/launch.json` | Not opened by any report | I read them. `prepare-session.mjs:2`: "It prints nothing, so it adds nothing to Claude's context". `check-edited-file.mjs:1` adds lint findings to context after edits. `launch.json` is the `web-preview` server. None holds instructions to rework. The SessionStart command also prints one sentence of its own, outside `session-start.txt` (`.claude/settings.json:23`). `rules.md` covers that sentence as SS17 |
| `~/.claude/settings.json` as a **developer-session** factor | `standard.md:124` and others treat it only as a leak into the bot | Every dev session runs with the user-level Explanatory style. Count of "Explanatory output style is active" per transcript: 42 to 1,100 in 15 of 16 files; the 16th has no turns. Advisor calls appear in 15 of 16. The output-styles page: "The built-in Explanatory and Learning styles produce longer responses than Default by design, which increases output tokens" (https://code.claude.com/docs/en/output-styles). That bears on the owner's complaints about wordy replies and quota |
| Skimmed ranges in `records-history.md:11-16` (v0.5-audit REPORT 60-120 and 136-300, ten sub-report bodies, parts of `settings-catalogue.md` and `panel-architecture.md`, archive HANDOFF 304-334 and 402-415) | Skimmed only | Under "keep every fact" these ranges need a ledger pass |
| What the developer skill listing really holds | Not measured (`standard.md:258`) | Observed in this subagent's own listing: 8 repo skills plus about 36 others (17 `anthropic-skills:*`, `dataviz`, `artifact-*`, `code-review`, `loop`, …). This is a workflow subagent, so a normal dev session may differ. `/context` was never run |

**Partial reads that other reports make up for.**

| Report | Read only part of | Read in full by |
|---|---|---|
| `users.md` | `ADR-007` (to L60), `HANDOFF.md` (to L80) | `records-adr.md`, `records-state.md` |
| `state.md` | HANDOFF §0-4 and §7-11 skipped | `records-state.md` |
| `owner-voice.md` | ADR-013's cases table | `records-adr.md` |
| `records-state.md` | LOCAL-RUN, PRODUCTION-CHECK (headers only) | `records-ref.md` |

**Observed once in this subagent's context.**
- **Auto memory arrives; the SessionStart text does not.** The context carried the auto-memory `MEMORY.md` and the git status. It did not carry the "Standing rules of this repo" text from `session-start.txt`.
- **The `MEMORY.md` copy was stale.** It lacks the "Rework keeps everything" line that the file on disk holds; `MEMORY.md` mtime 08:29.
- **Consequence:** hard rules that live only in the SessionStart text may not reach workflow subagents.

---

## 2. Contradictions, closures and weak sources (check 2)

### 2.1 Closed by another report or by a check

| Point | One side | Other side | Resolution |
|---|---|---|---|
| Which commit the app runs | `features.md:18` (doc only); `records-state.md:12` ("newest release copy, not a confirmed running commit") | `state.md:99` | `state.md` is the primary source: `Win32_Process` shows PID 1704 running `…\DiscordBotReleases\91161760a595\settings-app\server.ts`. **Closed: `9116176`** |
| `checks.ps1`: 13 or 15 steps | `records-state.md:98,332` (UNVERIFIED) | `state.md:153` (15 `Step` calls); `records-ref.md:143` (13 local plus 2 on CI) | Read `scripts/ci/checks.ps1:42-140`. The two install steps run only with `-Install` (CI). tsc, ESLint, look and flow run only when the tools are present. So 13 locally and 15 on CI. **Closed: README's 13 and HANDOFF's 15 are both right in context** |
| A non-owner still holds the approve button (HANDOFF §5.2) | `records-state.md:608,700` (an open owner question) | `state.md:119,200`; `users.md:69` | `access.json` `allowFrom` holds only the two owners. **Closed: the HANDOFF line is false. Drop the question** |
| Does the root `SessionStart` hook run in the bot? | `records-adr.md:494,551` (UNVERIFIED, per ADR-012 L32) | `standard.md:122` ("No") | Settings page: "Claude Code reads the shared `.claude/settings.json` from the session's primary working directory, so to use a file committed at the repository root, start Claude Code there." **Documented no. Not observed on the bot** |
| Would a project `skillOverrides` in the bot's settings hide root skills? | `records-adr.md:111,550` (UNVERIFIED) | `standard.md:129` | Skills page: "In user, project, and local settings, Claude Code matches entries against skill names only"; values `on`, `name-only`, `user-invocable-only`, `off`. **Documented yes.** Caveat no report states: the app rewrites `bot/.claude/settings.json` on every deploy (`state.md:51`), so the override has to be written by `settings-app/lib/store.ts`, not by hand |
| User-level synced skills reach the bot | `standard.md:126` | `bot/.claude/settings.local.json` | **Documented no** (§1) |
| Can DM access and the approve button be separated? | `users.md:218` and `owner-voice.md:103` (UNVERIFIED) | `records-adr.md:385` (ADR-007 L146); `features.md:197` | The plugin uses one list for DMs, buttons and who may press them. **Closed: a plugin limit, already considered** |
| Whose account is `667670291333382145`? | `users.md:276` (owner question 3) | `docs/HANDOFF.md:59` | HANDOFF:59: "`667670291333382145` "Muedutun" เป็นบัญชีทดสอบ owner ลบเองแล้ว". It is back as `dev` in `bot/roles.json` (`node` read, last 4 digits `2145` → `dev`). **Closed as a fact; only "remove it?" remains** (`state.md:304`) |
| Number of settings | `records-state.md:230,708` (UNVERIFIED "48 in 13") | `features.md:79` | `tests/settings/settings-fields.test.ts:73-86`: 55 in 14 groups, 21 web, 34 internal. **Closed** |
| Is the game repo private? | `users.md:282` (owner question 9) | `records-state.md:305` | `docs/HANDOFF.md:137`: "`NEJGameStudio/prototype-game` อ่านไม่ได้ถ้าไม่ login". **Mostly closed (doc).** The name comes from an AI's reading of a screenshot (`users.md:129`) |
| Memory note counts: "30", "31", "32" | first review `:182`; `rules.md:7` | `owner-voice.md:9` | 32 files today: 31 notes plus the index (`ls`). The difference is `rework-keeps-everything.md` (08:29) |
| Owner messages: "224" and "221" | `users.md:13` | `owner-voice.md:10` | Different filters (`isMeta`, sidechain, deduplication). Does not matter |
| ADR-005's "กรณีที่คิดเผื่อ" rows are all failures | first review `:62` | `users.md:263-265`; `records-adr.md:129-150`; `owner-voice.md:184` | The three agree once worded together. Many rows start from a person's action. Every row asks how the system stays safe, and none asks what the person wants done. The review's wording is overstated |

### 2.2 Real contradictions that remain

| Point | Report A | Report B | What I found |
|---|---|---|---|
| Can Admin read secret files? | `rules.md:63,148` (S1 and BOT8 list the guard's `SECRET_FILE` as enforcement) | `features.md:267-275` | `guard.ts:539`: `SECRET_FILE.test(p)` → `block('read.protected', …)`. `guard-rules.ts:14`: `'files.protected': { … rules: ['read.protected', …] }`. Admin holds every group (`schema/roles.ts:48`). **`features.md` is right.** The guard does not stop Admin; only Claude Code's deny list (built-in tools, named files) and the reply-text `deny()` do. `guard.ts:226` also says `SECRET_FILE` is "Only asked about outside the bot folder". rules.md's enforcement column overstates this for Admin |
| `LOCAL-RUN.md`, `PRODUCTION-CHECK.md` | `records-ref.md:269,297`: move to archive after lifting facts | `records-state.md:264-265,687`: ANKIDUN's, recommend only; first review `:163`: "ไม่แตะ" | The owner's 08:49 word puts ANKIDUN's docs in scope. The memory note `ankidun-equal-dev` says the owner can decide alone and should record the decision where ANKIDUN reads. Remaining: tell or ask ANKIDUN (owner question 15) |
| What an ADR is | `records-adr.md:34-39`: pick one model, frozen record or living spec | `records-state.md:285,306` (puts new facts into ADR-013, so living); `records-history.md` (keep records untouched) | Not settled by any report. Now also bound up with "fresh new" (owner questions 3 and 14) |
| Do history folders get rewritten? | `records-history.md:428`: 25 of 31 stay untouched; the orchestrator's 08:48 table: "ไม่แก้เนื้อใน" | the memory note's paraphrase of 08:49: history in scope | The owner's literal words are "แก้ทุกอย่างเลย". Owner question 2 |
| Skill use counts | first review `:33-37`: `ff9791dc`, `d1e03568`, `f333c900`, `c2e97f9d` called the skills in "3 of 4" | my check | `d1e03568`, `f333c900` and `ff9791dc` hold **the same three Skill `tool_use` ids**: `toolu_01DnqeDkECMvsujLqNfihhH5` (project-handoff), `toolu_01T6dtBaR5Wv6L4gVqphPvGj` (coordinator-working-style), `toolu_011C3uEoFFeQaoBxDTveeLiH` (best-practice-first). They are forks of one session. So "3 of 4" is one lineage that called them plus `c2e97f9d`, which called none: one of two. The same holds for `7fe153ff` and `c92b8d59`, which share two ids |

### 2.3 Claims with no primary source, or a weak one

- **ADR-012:94 itself.** "ไม่เอาการซักถามหลายรอบ: ผู้สร้างไม่ชอบถูกถามมาก" has no quote, date or source (spot-check 4).
- **`rules.md`, S8 and D8.** Their premises rest only on memory notes ("a real session showed"; "reasoned, not tested"). `rules.md` flags both UNVERIFIED. S8 matters most: if it is true, `settings.json:10,12,14` protect nothing.
- **`users.md:48,117`.** What `share-zone` holds is an AI's account of a screenshot. Flagged.
- **First review, `:26`.** "skill ของเรา 8 ตัว คำอธิบายรวมราว 2,800 ตัวอักษร" shows no command. `standard.md:258` repeats it.
- **`records-ref.md:48-57`.** The read counts come from a regex over Read and Grep calls, and one independent session is the whole sample. Flagged.
- **`owner-voice.md:328`.** The split of 112 wrap-up asks into types is an approximate regex. Flagged.
- **Classifier behaviour** (`rules.md:439`) comes from memory notes, not from logs.
- **Redaction is uneven, though nothing secret is exposed.**
  - The tailnet host name appears in `state.md:104`, `records-adr.md:13` and `records-ref.md`; `features.md:27` and `owner-voice.md:12` leave it out on purpose.
  - Room ids appear in `users.md:46,71`.
  - The test-account name appears in `users.md:66`.

---

## 3. Spot-checks of the most important claims

| # | Claim | Report(s) | Checked against | Verdict |
|---|---|---|---|---|
| 1 | Skills in the repo-root `.claude/skills/` are listed to the bot. The root `.claude/settings.json`, with the SessionStart hook, is not read by the bot | `rules.md:37`, `records-adr.md:104-111`, `standard.md:121-122` | **Docs only.** Skills page: "Claude Code loads project skills from `.claude/skills/` in the directory where you start it and in every parent directory up to the repository root". Settings page sentence quoted in §2.1 | **Holds as documented, not observed.** The bot starts in `C:\Discord Project\bot` inside this repo (`standard.md:107`) |
| 2 | The bot's auto memory is the developers' folder `projects/C--Discord-Project/memory` | `standard.md:142` | **Docs, plus a search for an off switch.** Memory page, "Storage location": "The `<project>` path is derived from the git repository, so all worktrees and subdirectories within the same repo share one auto memory directory." `autoMemory` appears in neither `bot/.claude/settings.json` nor `settings.local.json`. `AUTO_MEMORY`/`autoMemory` appear in none of `discord-bot.ps1`, `lib/store.ts`, `lib/child-env.json`, `lib/workspaces.ts` (grep, 0 hits). `C--Discord-Project-bot\memory` exists, is empty, and dates from 2026-11-03 11:55 (listing only) | **Holds as documented, not observed.** Nothing turns it off. A second fix no report links to this risk: `bot.claudeConfigDir` (`schema/bot.ts:104-109`, "for a PC whose ~/.claude belongs to a person"), unset today (`bot.config.json`), would give the bot its own Claude Code folder. It is untried, and the plugin state folder ignores it (`records-ref.md:262`) |
| 3 | Tests pin the current skill and doc structure, so replacing the skills means rewriting tests in the same change | `records-adr.md:53-73` | **Code.** `tests/tools/claude-settings.test.ts`: `ALWAYS` and `ON_REQUEST` lists (L39-40); start text `< 2500` chars (L47); exactly 3 `call the Skill tool with "…"` lines (L51-52); `'After a compaction'` (L62); descriptions ≤700 chars and no `": "` (L68-71); `pre-release-audit` must stay model-invoked (L76-80) | **Holds** |
| 4 | "ผู้สร้างไม่ชอบถูกถามมาก" (ADR-012:94) has no owner source | `records-adr.md:100-102`, `owner-voice.md:332-334` | **Git and transcripts.** `git log -S"ผู้สร้างไม่ชอบถูกถามมาก"` → `e102574` 2026-11-11 11:48. A grep of `docs/`, `.claude/` and memory for `ไม่ชอบถูกถาม\|ถามมาก\|ถามเยอะ` finds only ADR-012:94 and the review. A grep of owner messages (`type:user` and `enqueue` entries) in all 16 dev transcripts for `ถามเยอะ\|ถามมาก\|ถามบ่อย\|ไม่ต้องถาม\|อย่าถาม` finds nothing | **Holds** |
| 5 | Sessions do not really use the skills | first review `:31-39` | **Transcripts**: Skill `tool_use` entries per file | **Holds in direction; the sample is smaller than stated.** `53f65195` (2026-11-11 09:12 → 11-12 00:47, the longest, started under the new text) called `best-practice-first` and `root-cause`, never `project-handoff` or `coordinator-working-style`. `f8f0e1b7` (11-10, 10k+ lines) called only `pre-release-audit`. The forked-session double count is in §2.2 |
| 6 | Only an Admin can complete a `/progress-record` round. Built-in Owner unlocks nothing | `features.md:259-261` | **Code.** `schema/roles.ts:43-50`: `owner: role('Owner', ['*'])` with `NO_RIGHTS`, `admin` with all `GROUP_IDS`. `progress-steps.test.ts:109-112`: no rights → `cd repos/memory` refused. `bot/roles.json`: `…0240 admin`, `…6672 owner`, `…2145 dev`, 0 custom roles | **Holds by code; the live policy under `.local` was not read** (`features.md:345`). Since 2026-11-11 the Owner role can be given groups on the Roles page (`schema/roles.ts:43-46`), so "ANKIDUN cannot run a round" holds only while nobody has done that. This matters for the users doc and for "who records progress" |

---

## 4. Questions the rework must answer that no report answers (check 3)

1. **Where always-on guidance for developer sessions lives, without reaching the bot.** `standard.md:132-140` answers most of it: the SessionStart text plus an output style, and no root `CLAUDE.md`, unscoped rules or model-invoked root skills. Three gaps remain:
   - **The output style.** Dev sessions already run under the user-level `Explanatory` style (§1). A project `outputStyle` would override it, because "A project's own settings files take precedence over that value" (output-styles page). No report says the current style is part of the problem.
   - **Workflow subagents.** In this subagent the SessionStart text did not arrive, while `MEMORY.md` did (§1, observed once). Rules that must reach agents need a hook or the agent's prompt.
   - **Auto memory is the one channel that reaches every session and probably the bot.** Nobody proposes what it should hold after the rework.
2. **How to make "fresh new but all information still" work with paths that code cites** (§0). The options are not weighed anywhere:
   - rewrite at the same path and move the old text to `docs/archive/<name>-<date>.md`;
   - move and repoint, which fails for the comments in the parked `guard.ts:360,504`;
   - add a redirect stub.

   ROADMAP numbering and `HANDOFF-progress-record` section numbers must stay findable either way.
3. **Bot-facing files are production as soon as they change in this folder.**
   - The data root is this checkout: `store.ts:24` `ROOT = … RELEASE?.dataRoot ?? CODE_ROOT`, and `release.json` names `dataRoot: C:\Discord Project` (`state.md:100`).
   - `bot/CLAUDE.md:10` has the bot read `.claude/progress-record.md` "all of it, every time". An edit to that file therefore reaches the next real round with no deploy.
   - `bot/CLAUDE.md` and the root skill listing change at the next bot start, and a start DMs both owners.
   - A branch switch in this checkout swaps all three under the live bot.
   - `progress-steps.test.ts` pins exact phrases of the steps file (e.g. `:194` checks nine phrases about the page).
   - The creator locked those steps on 2026-11-10 (`progress-record.md:3`).

   Group (ค) is now in scope, and no report plans when and how to land it.
4. **The fact ledger** that `rework-keeps-everything.md` asks for: its format, where it lives, and what checks it by machine. Inputs exist:
   - the 199-rule ledger (`rules.md`);
   - the "facts to lift" tables (`records-adr.md` §4, `records-history.md:366-384`, `records-state.md` §7);
   - the TRAPS row classes (`records-ref.md` §5).

   No report designs the ledger.
5. **How to stop new rules from piling up again.**
   - Auto memory writes feedback notes by itself. 18 of the 31 are feedback notes today.
   - `standard.md` rules 7 and 27 say to keep guidance out of memory and to gate new rules. Nothing says how a session is steered when it is about to write a feedback note: a SessionStart line, `autoMemoryEnabled` for dev sessions, or a hook.
   - Nothing says what happens to the 31 notes, which sit on one machine outside git, so ANKIDUN never sees them (`standard.md:125`).
6. **Which facts the new hand-off must carry.** `records-state.md:577-620` and `state.md:321-349` answer most of it. Not yet on either list:
   - this checkout is production (point 3);
   - the rework's own progress against the ledger;
   - the dev-session voice settings;
   - who updates the hand-off at stop and what replaces the five-document stop routine (`records-state.md:46`).
7. **How the users doc and the plan reach a design conversation at the right moment.**
   - `standard.md` rule 21 says to keep one users doc. It does not say whether a session finds it through a SessionStart pointer, a planning skill or both.
   - Model-invoked skills have a recall ceiling (`standard.md:211-212`).
8. **The changeover itself.**
   - Until the change lands, every session, this rework included, is told to call `project-handoff`, `coordinator-working-style` and `best-practice-first` (`session-start.txt:2-4`).
   - The test above requires exactly those three.
   - No report says how session-start text, skills, tests and docs switch in one commit, or what sessions use in between.
9. **How to tell whether the rework worked.** No report defines a measure. Baselines exist:
   - owner-voice's six "เสร็จยัง"-type status pings, about 112 wrap-up asks of which about 6 ask about intent, and three design questions answered in the five-row form (`owner-voice.md:161,328-330`);
   - the skill-call counts in §2.2;
   - the hook-on/hook-off method in `docs/research/claude-tooling-2026-11.md`, as `records-history.md:104-109` reports it.

   A repeat count over the first sessions after the rework would answer it.
10. **Which language each kind of document uses.**
    - Today `HANDOFF` and the gaps files are Thai, and `ROADMAP`, `VISION` and the skills are English. `session-start.txt:5` makes skill text English.
    - No report proposes a rule for the new users doc, plan or hand-off, which the owner reads.
11. **ANKIDUN's sessions.**
    - The new standard reaches his machine only through files in git; auto memory is local to the creator's PC.
    - No report asks whether he reviews it before it binds.
    - His persona area overlaps `bot/CLAUDE.md` "Style" (`features.md:131`).

---

## 5. Merged owner questions, ordered by how many design decisions they block

Each question is written so that "ใช่" accepts the stated default. Sources are in brackets. Two questions were dropped because a report or a check already answers them (§2.1): the non-owner approve button, and whose test account `…2145` is.

**A. Questions that block the whole design**
1. Did "ใช่" at 08:19 accept all 12 decisions of the first review? These include rounds of planning questions before new work (which reverses ADR-012:94, a line no owner quote supports), no character cap with the first line still answering, OpenClaw as one source among many, the three-layer split, the users doc and a one-screen HANDOFF. Default: yes, all 12. [owner-voice, first review, rules conflicts 1-3, standard D2]
2. Does "แก้ทุกอย่างเลย" (08:49) also cover `research/`, `review/` and `archive/`? Default: those records keep their text; each gets a status header, and its live facts move into the new docs. [§0, records-history]
3. A file being rewritten whose path code or tests cite (the 13 ADRs, `HANDOFF-progress-record`, `ROADMAP` with its numbering, and history files only if Q2 says they are rewritten) is rewritten at the same path, and its old text moves whole to `docs/archive/` under a dated name. OK? Default: yes. [records-adr, records-history, records-state]
4. On the `/progress-record` steps and spec, two of your words meet:
   - the lock of 2026-11-10 ("ล็อกเลยว่าขั้นเปนไง");
   - "fresh new but all information still" of 2026-11-12, which covered groups (ก) and (ค).

   Rewrite them fresh with the same steps, formats and quoted words, and update `progress-steps.test.ts` in the same change? The false status line `HANDOFF-progress-record.md:4` would then go. Default: yes. [§0, records-state Q3, rules PR1]
5. Bot-facing files are live the moment they change here: `bot/CLAUDE.md`, the round steps, the workspace template and the worker kit. Land them in one change, outside a round, with one planned bot restart (it DMs both owners). OK? Default: yes. [§4.3]
6. Always-on guidance for developer sessions: the SessionStart text plus a project output style, with no root `CLAUDE.md` or `AGENTS.md`. OK? Default: yes. [standard D3]
7. Switch this project's developer sessions off the user-level Explanatory style (longer replies by design), through project settings, and keep the advisor you asked for on 11-11? Default: yes. [§1; owner-voice row 70]
8. Turn off the bot's auto memory with `autoMemoryEnabled: false` in the settings the app writes for `bot/`, at the next planned restart? Default: yes (rather than `bot.claudeConfigDir`). [standard D1, §3 check 2]
9. Fold the 31 memory notes into a few principles in the new docs, leaving `MEMORY.md` as short pointers and keeping old text at the end of each file? Default: yes. [first review decision 7, rules conflict 5]
10. A correction becomes a written rule only if it was a real failure and fits a principle already written. Mechanical mistakes go to a test or hook instead. OK? Default: yes. [standard rules 27-28]
11. Each ADR is rewritten into the new form, keeping its decision and reasons. A later change goes into a new ADR, never back into the old one. OK? Default: yes. [records-adr 1.1]
12. Testing spend: one fresh-reader test per rewritten core document, and one with/without run of the new design-talk skill on the three existing eval questions, once, after writing. OK? Default: yes. [standard D4, first review decision 10]
13. Agents for the rest of this rework: at most one at a time, per your 2026-11-11 rule. OK? Default: yes. [owner-voice C6]
14. Language: documents you read (users, plan, hand-off) in Thai; instructions only an AI reads (skills, session-start text) in English. OK? Default: yes. [§4.10]
15. Rewrite ANKIDUN's three documents now and record the change in `ANKIDUN.md` for him, without waiting for his review? Default: yes. [records-ref, records-state]
16. Treat ANKIDUN's 2026-11-05 decisions marked "ผู้สร้างยังไม่ได้ตรวจ" as accepted unless you name one? These are the ADR-004 design, its 21 + 15 picked values, the smaller web page set, and the log-reading rule. Default: yes. [records-adr 1.5, records-state Q2, rules conflict 9]
17. GLOSSARY proposal 1: "ผู้สร้าง" means you, and "owner" means everyone in `owners`, in every rewritten doc. Default: yes. [first review `:155`, records-state §4.3]

**B. Facts only you know (they block the users doc and the plan)**
18. Who besides you two is in the IT LEARNING server, about how many, and who works on the game on what (art, code, design, Blender, Roblox, sound)? [users A1, A2, records-state Q1]
19. What kind of game is it (one line), and roughly which of the six stages is it in? [users A4]
20. Which rooms carry real work: `share-zone`, `…633`, `…629`, others? [users A5]
21. For each of you: mostly phone or PC, and Discord or the settings page? [users A6]
22. Does ANKIDUN use the bot day to day now, and for what? [users A7]
23. What three things annoy you most in daily use now? [users A10]
24. Has either of you asked Anthropic Support about one bot that several people use on one Max plan? [users A8]
25. Is the game repo `NEJGameStudio/prototype-game`? It is recorded as private. [users A9]

**C. Product decisions the users doc needs**
26. For the next month only you two talk to the bot, and other members get `/status` and the reports. Default: yes. [users B11]
27. The bot answers someone not allowed once, in Thai, saying who to ask. Default: yes. [users B13]
28. The whole team opens the progress page through a Share link. Default: yes. [users B12]
29. A round counts characters, cards and backgrounds first. Default: yes. [users B14]
30. Progress is recorded once a day by either owner. Unless the Owner role has already been given the "git ใน repo โปรเจกต์" group on the Roles page, it needs that group, so that ANKIDUN can run a round. Default: yes. [users B15, §3 check 6]

**D. Smaller document decisions**
31. Live docs carry no test pass counts; counts go to VERSIONS per release. Default: yes. [records-ref Q2]
32. TRAPS rows fixed by code move to an "Old patterns" section inside TRAPS. Default: yes. [records-ref Q5]
33. Rewrite the lenses of `review/ANGLES.md` into the new audit guidance. Default: yes. [records-history Q2]
34. The Graphify read hook stops blocking document reads. Default: yes. [first review decision 12]
    - In one n=2 measure, a single-point question cost +53% with the official hook, while a whole-project summary cost less (`docs/research/claude-tooling-2026-11.md:162-163`; `records-history.md:107`).
35. Drop the "check that a `.local` file exists" step, which Claude Code refuses. Default: yes. [rules conflict 6]
36. DEPENDENCIES records all three `package.json` files. Default: yes. [records-ref Q4]
37. Keep the unproven real-Discord behaviours of ADR-004 as a short "needs a person" list next to `tests/no-people-check.ps1`. Default: yes. [records-ref Q1]
38. Is the ClaudeAI of the old docs the same bot as ClaudeChan? It needs the Developer Portal. [records-state Q5]
39. On 2026-11-11 you wrote "ส่วนอันนี้ถ้ามีเครื่องมือก็ลงไว้เลย". Did that allow installing that one tool only? Default: that one only. [owner-voice §4]

**E. Operations and product questions (they do not block the docs)**
40. Should the round model stay Opus (about 2× Sonnet, set at 07:46), or go back to the Sonnet default? [state 1]
41. Merge `develop` into `main` (13 commits) now, and call it v0.7.0? [state 2, 6; records-state Q6]
42. Remove the deleted test account `…2145` from `roles.json`, ignore the three bot runtime files, and prune the old worktree? Default: yes. [state 9]
43. Was the usage page really checked with real data on the real app? (HANDOFF:13 and §5.1 disagree.) [state 10]
44. For real `/` commands: open the guard topic and allow the channel flag? [state 5]
45. Is Proposal D (thin director, typed tools, isolated workers) still the way? [records-history Q1]
46. Plugin auto-update (R-27): pin it, or accept the risk? [records-history Q4]
47. The R-1 folder lock: still wanted, and what may the `CodexSandbox*` accounts reach? [records-history Q5, state 7]
48. Which of these are done: GitHub allowed actions, Dependabot alerts and updates, 2FA, $0 billing, Max plan? [state 7]
49. Scan work branches (`develop`) for secrets too, not only `main`? Production runs a `develop` commit that never had CI. Default: yes. [records-state §7.1, HANDOFF §5 item 9, rules S5]
50. The memory-repo token stays in the bot's environment (ADR-003 L23), accepted for now? Default: yes. [records-adr 1.5]
51. ADR-005 L55 says the refusal of login links, keys and tokens in replies can never be unlocked, "ผู้สร้างยังไม่ได้ยืนยันข้อนี้". Confirm it? Default: yes. [records-adr 1.5]
52. ANKIDUN reaches the web app through the Funnel and Discord login, not by sharing this PC (ADR-006 L55)? Default: yes. [records-adr 1.5]
53. Is `/code-review ultra` still wanted? [state 8]
54. Were the AI-chosen defaults of the autonomous run (`archive/ROADMAP-autonomous-run-2026-11-04.md:68-128`) accepted? [records-history Q6]
55. Did ANKIDUN do his 2026-11-05 requests (token off his PC, the 17 deleted DMs)? [records-state Q8]
56. Will ANKIDUN's PC ever host the bot? [records-ref Q3]
57. Which real-Discord checks have you seen (`/on`, `/off`, `/clear`, `/help`, Allow/Deny), and how many Allow prompts came up in round 1? [records-state Q4]
58. Set up the game repo and tick `share-zone` before round 2? [state 3, 4]

---

## 6. Unverified

- **What the bot loads.** It is documented that the bot loads the developers' `MEMORY.md` and the root skill descriptions, and that it does not get the root SessionStart text or synced skills. None of it was observed on the running bot; that needs `/memory` and `/context` in the bot window.
- **What the subagent saw.** That workflow subagents never get the SessionStart text was observed once, in this subagent only.
- **The developer skill listing.** It was seen only in this subagent. A normal dev session may list different skills.
- **"ทุกอย่าง" (08:49).** Whether the owner's word covers `research/`, `review/` and `archive/` is not stated.
- **The Explanatory style and the complaints.** Every dev session ran under it (counted from the transcripts). How much it adds to reply length here was not measured; only the docs' general statement was checked.
- **The skimmed parts.** Unique facts may sit in the ranges `records-history.md` skimmed (§1).
- **Inherited UNVERIFIED items.** These are listed in each report and were not re-checked:
  - the backslash rule S8;
  - `claude mcp list` from `bot/`;
  - about 40 gaps items marked not re-checked;
  - the advisor-off effect at the 07:36 start;
  - whether `cd repos/memory` raises an Allow button.
