# Real current state, read from the system (2026-11-12)

Checked between 08:23 and 08:36 +07:00 by a read-only session. Sources were git, the running processes, the release folders, the config files the bot and app read, `gh` and `tailscale`. I did not open `.local/`, `logs/`, any `.env` or token file, or the bot's transcripts. No command that writes or reaches Discord was run. The old hand-off was used only as a list of claims to check.

**Verdicts**
- **TRUE:** confirmed.
- **FALSE:** wrong; what is true is given.
- **CANNOT CHECK:** this task's limits or the sandbox block the source (logs, `.local`, transcripts), or no source exists (owner-only facts, the past).
- **NOT CHECKED:** could have been checked; it was not.

**Now?** column: `yes` means it still describes today, `no` means it no longer does, `history` means it was true once and is now only a record.

---

## 1. Git

**Refs** (`git branch -a -vv`, `git rev-parse`, `git ls-remote origin`)

| Ref | Commit | Note |
|---|---|---|
| `develop` (local, HEAD) | `0af6769` | equals `origin/develop`, 0 ahead / 0 behind |
| `origin/main` = GitHub `main` = `origin/HEAD` | `7b2b655` | `git ls-remote` confirms GitHub has `7b2b655` |
| `main` (local) | `6b07f9c` | **stale: 27 commits behind `origin/main`** (`git rev-list --count main..origin/main` = 27) |
| `origin/ci/adr-010-trial` | `eae8e64` | merged (ancestor of `origin/main`); this is PR #11 (`refs/pull/11/head` = `eae8e64`) |
| `origin/claude/ankidun-v0.5` | `fb23d50` | merged (ancestor of `origin/main`) |

**Tags** (annotated; tag object → commit): `v0.3.0` 31fa4fb→`d1bc031` (2026-11-04) · `v0.4.0` 27e9c13→`c0790cd` (2026-11-04) · `v0.6.0` 3c3d218→`17bbce6` (2026-11-10) · `v0.6.1` bc0e303→`25198da` (2026-11-10). There is no `v0.5.x` and no `v0.7.x` tag. `git describe`: develop = `v0.6.1-53-g0af6769`, origin/main = `v0.6.1-40-g7b2b655`.

**develop not in main.** `git log main..develop` (as asked) lists **40** commits, but only because local `main` is stale. The real gap, `git log origin/main..develop`, is **13** commits, and `develop..origin/main` is empty:

```
0af6769 docs: the real app runs 9116176, the bot is off, and what the owner does next
9116176 fix: a round counts as recorded only when its own report is built, ...
994c602 feat: the bot's steps for a round with the settings app beside it, and the last review fixes
9db52a7 wip: the bot's new steps (not yet live), review fixes in hand, docs
be7ab14 feat: the settings of /progress-record, and the app's part of a round
f6878f3 docs: put back the owner's "how to try" column, ...
5f4a713 docs: the hand-off for the next step of /progress-record, and the result of the first real round
3e5223c docs: the real app runs 78a4e1b from develop, ...
78a4e1b fix: the bot's steps for /progress-record, after a real model ran them ...
e94ec0c docs: /progress-record and /status are built and not yet tried; ...
117035e feat: a round tries once to publish the deep version as a page, ...
8cc8d66 feat: the bot's steps for /progress-record (hand-off phases 3 and 4), ...
8bf3ed3 feat: the shapes of the progress files, and /status that reads them (hand-off phases 1 and 2)
```

**Working tree** (`git status --short`)

| File | State | What it is |
|---|---|---|
| `bot/.claude/settings.json` | modified (tracked) | the app rewrites it on every deploy (mtime 2026-11-12 07:04:58). `git diff` shows it adds 3 git rules and the notes edit rule, 17 secret-file read denies, `blockReadsOutsideWorkingDirectories: false`, the guard `--policy` and `onFailure: block`, `CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1`, `outputStyle: default` and `claudeMdExcludes` for `bot/repos/**` |
| `bot/.bot.pid` | untracked, not ignored | 7 bytes, from 2026-11-04 15:15 |
| `bot/.claude/progress-report.md` | untracked, not ignored | written by the app at 07:05:00 (not opened: it holds Discord-derived text) |
| `bot/.claude/progress-settings.json` | untracked, not ignored | written by the app at 07:46:02 |
| `docs/research/docs-rework-review-2026-11-12.md` | untracked | the first review of this rework (08:10) |

`git check-ignore` matches none of the three bot runtime files, so a `git add -A` would commit them. This report adds one more untracked file.

**Last 20 commits** (`git log -20 --date=iso`, all by Thanadon Khorprasertthaworn)

```
0af6769 2026-11-12 07:07 docs: the real app runs 9116176, the bot is off, and what the owner does next
9116176 2026-11-12 06:59 fix: a round counts as recorded only when its own report is built, ...
994c602 2026-11-12 06:48 feat: the bot's steps for a round with the settings app beside it, ...
9db52a7 2026-11-11 22:30 wip: the bot's new steps (not yet live), review fixes in hand, docs
be7ab14 2026-11-11 21:49 feat: the settings of /progress-record, and the app's part of a round
f6878f3 2026-11-11 20:49 docs: put back the owner's "how to try" column, ...
5f4a713 2026-11-11 20:45 docs: the hand-off for the next step of /progress-record, ...
3e5223c 2026-11-11 20:08 docs: the real app runs 78a4e1b from develop, ...
78a4e1b 2026-11-11 20:01 fix: the bot's steps for /progress-record, after a real model ran them ...
e94ec0c 2026-11-11 19:29 docs: /progress-record and /status are built and not yet tried; ...
117035e 2026-11-11 19:27 feat: a round tries once to publish the deep version as a page, ...
8cc8d66 2026-11-11 19:26 feat: the bot's steps for /progress-record (hand-off phases 3 and 4), ...
8bf3ed3 2026-11-11 19:16 feat: the shapes of the progress files, and /status that reads them ...
7b2b655 2026-11-11 18:27 docs: the role work is on main and on the real app, ...
8528f28 2026-11-11 18:19 feat: the role page shows the path of the attachment folder when asked, ...
ef4d733 2026-11-11 18:07 feat: the Owner role can be given rights, ...
662e365 2026-11-11 17:31 fix: the people page and a pairing approval hand out a role through the Roles page's gate
4e4a5d5 2026-11-11 14:45 docs: what the /progress-record hand-off does not say yet, ...
c298cc6 2026-11-11 12:58 docs: the guard is called "guard", at the owner's word
92866c8 2026-11-11 12:28 docs: four gap entries that today's work closed or moved, ...
```

**Other git facts**
- **CI scope:** the only workflow is `.github/workflows/ci.yml` (`ls .github/workflows`). It runs on `push` and `pull_request` to `[main]`, plus dispatch and schedule (L7–13). `gh run list --branch develop` returns nothing, so none of the 13 develop commits, including the deployed `9116176`, has run GitHub CI.
- **Last CI results:** the latest CI on `main` passed on `7b2b655` (run 43012608412, 2026-11-11T11:31Z). The `eae8e64` run (42958433634) passed both jobs. Its check table lists 15 PASS rows, look and flow included (`gh run view 42958433634 --log`).
- **GitHub queue:** no open PRs and no open issues (`gh pr list`, `gh issue list`).
- **Leftovers:** no stash. One prunable worktree is left over from an old audit at `fba9d88`, under `C:/Users/potat/AppData/Local/Temp/claude/C--Discord-Project/c99e4404-.../scratchpad/audit-head` (`git worktree list`).

---

## 2. Running state

| What | Result | Source |
|---|---|---|
| Bot | **running since 2026-11-12 07:36:14**. One claude root (PID 13664), plugin server up (2 PIDs), 0 orphans, token set | `.\discord-bot.ps1 state` at 08:23:03 and 08:31:25 (same) |
| Bot launch line | `claude.exe --channels plugin:discord@claude-plugins-official --no-chrome --permission-mode manual --model opus --effort medium -n discord-coordinator --settings ...\.local\launch-dirs.json` | `Win32_Process` of PID 13664 |
| Settings app | `GET http://127.0.0.1:7878/health` → `200 ok` | Invoke-WebRequest, 08:23 and 08:31 |
| Code the app runs | **`9116176`** (`91161760a595e01794c228b35211002db76585c1`). PID 1704 `bun.exe "C:\Users\potat\DiscordBotReleases\91161760a595\settings-app\server.ts"`, started 07:04:58, listening on 127.0.0.1:7878 and :7879 | `Get-NetTCPConnection`, `Win32_Process` |
| Release folders | three exist: `91161760a595` (created 2026-11-12 07:04), `78a4e1b057d1` (11-11 20:06), `8528f2827a8c` (11-11 18:24). Each `release.json` names its full commit and `dataRoot: C:\Discord Project`. A deploy deletes all but the newest three (`discord-bot.ps1` L1270–1274, `Select-Object -Skip 3`) | `Get-ChildItem %USERPROFILE%\DiscordBotReleases`, each `release.json` |
| Pointer in the repo | `<data root>\.local\release.json` names the running copy (`discord-bot.ps1` L187, L1034). **CANNOT CHECK:** `Test-Path` on it was refused ("blocked ... may only access files in the allowed working directories") | refusal text |
| Deployed code vs develop | `git diff --stat 9116176 0af6769` touches only `docs/HANDOFF.md`, `docs/PROGRESS.md` and `docs/TESTING.md`. **No deploy is pending** | git |
| Cloudflare tunnel | not running: `{"pid":null,"alive":false,"running":[]}` | `tunnel-status` |
| Tailscale Funnel | on and ours: backend Running, `https://sonyae.tail90a0b5.ts.net` → `http://127.0.0.1:7879`, public true, capFunnel, capHttps, port443 and cert all true | `funnel-status` |

**Live configuration.** Values were read from the files the app and bot use. Room ids are not repeated here because they appear in no tracked file. The plugin state folder is `%USERPROFILE%\.claude\channels\discord` outside safe mode (`settings-app/lib/store.ts` L41–42), and `ACCESS_FILE` is `access.json` in it (L33).

| Setting | Live value | Source |
|---|---|---|
| Bot model / effort / permission mode | `opus` / `medium` / `manual`; `autoStartBot: false`; `remoteAccess: false` | `bot.config.json` L2–8 |
| Owners | `300861432600330240`, `421631328803356672` | `bot.config.json` L13–16 |
| `/progress-record` round model | **`opus`**. The schema default is `sonnet` (`settings-app/lib/settings/schema/director.ts` L40), and choosing Opus needs a confirm, "about 2× of Sonnet" (L47). Both files were written at 07:46:02 | `bot.config.json` L48–52; `bot/.claude/progress-settings.json` `subagent.model: "opus"` |
| Rounds today | `{"date":"2026-11-12","rounds":0,"left":5}`, `waitHours 24`, `rooms 0`, `repos []`, `question null` | `progress-settings.json` (re-read 08:31) |
| Game repos (`director.gameRepos`) | **not set** (key absent, default `[]`). `bot/repos/` holds only `memory` | `bot.config.json`; `ls bot/repos` |
| Rooms read every round (`director.progress.channels`) | **not set** (key absent, default `[]`) | `bot.config.json`; `director.ts` L59–65 |
| Advisor | key absent, default `off` (`schema/bot.ts` L54); the bot file sets `CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1` | `bot/.claude/settings.json` L104–106 |
| User-level Claude settings the bot also loads | still `advisorModel=fable`, `outputStyle=Explanatory` | `~/.claude/settings.json` (only those keys printed) |
| Rooms open right now | **none.** The plugin's `access.json` has `groups` = 0 (08:23 and 08:36). `rooms.ts` L4–8 says a room with no entry is closed, so a round needs `/on` in a room first | count only |
| DM approvers who are not owners | **0** (`allowFrom` has 2 entries, both owners; `dmPolicy: allowlist`). The app shows the approve badge from `dm: a.allowFrom.includes(id)` (`server.ts` L411, `a = readAccess()` L366) | count only |
| Roles | `300861432600330240` admin · `421631328803356672` owner · `667670291333382145` dev. HANDOFF §1 L59 says that last one, the test account "Muedutun", was deleted, but it is still in `roles.json` | `bot/roles.json` |
| Memory clone | `bot/repos/memory` on `main...origin/main`, not ahead, so round 1 was pushed and the memory token worked at 20:25 on 11-11. Last commits: `22709fc` "progress-0001" 2026-11-11 20:25:32 and `7779588` "progress-0001-ask" 20:22:54 (author "Director"), then `db6a3bf` template 17:09:51. `notes/progress/STATUS.md` and `page.html` are modified, not committed. `notes/INDEX.md` holds 1 claude.ai artifact link | `git -C bot/repos/memory status/log` (re-checked 08:31) |

---

## 3. HANDOFF "ตอนนี้" (L1, L9–L38): one row per checkable claim

| Line | Claim | Verdict | Evidence | Now? |
|---|---|---|---|---|
| L1 | "สถานะล่าสุด 2026-11-12, `develop` ที่ `9116176`" | **FALSE** | develop is `0af6769`; `9116176` is the deployed commit | no |
| L11 | tag `v0.6.1` at `25198da` | TRUE | `ls-remote`: `refs/tags/v0.6.1^{}` `25198da` | yes |
| L11 | `main` = `7b2b655`, past the tag with the 2026-11-11 work | TRUE (GitHub/`origin/main`) | describe `v0.6.1-40-g7b2b655`; local `main` is a stale `6b07f9c` | yes |
| L11 | `develop` is ahead of `main` with `/progress-record` and `/status` | TRUE | 13 commits in `origin/main..develop`, 0 the other way | yes |
| L11 | no new version number and no new tag | TRUE | the tag list. But 7 settings carry `since: '0.7.0'` (`grep since: lib/settings/schema`), and VERSIONS and ROADMAP have no 0.7 row | yes |
| L11 | GitHub checks passed at `eae8e64` (15 of 15) | TRUE | run 42958433634: both jobs success, 15 PASS rows in the check table | history |
| L12 | app runs `9116176` since 2026-11-12 07:04 | TRUE | PID 1704 started 07:04:58 from `91161760a595`; `release.json` created 00:04:24Z | yes |
| L12 | every `restart-check` line True, no DM | CANNOT CHECK | output is in logs | — |
| L12 | the app wrote `progress-settings.json` with subagent **sonnet** | **FALSE** | the file says `"model": "opus"`, rewritten 07:46:02; `bot.config.json` `director.progress.model: "opus"` | no |
| L12 | round 1 report rebuilt; `STATUS.md` and `page.html` in the clone differ from what was pushed | TRUE | memory clone status: both `M`; `progress-report.md` mtime 07:05:00 | yes |
| L12 | advisor-off switch, `outputStyle: default` and the no-instruction-files-under-`repos/` rule were added to `bot/.claude/settings.json`; the owner's four rules remain | TRUE | `bot/.claude/settings.json` L18–21 and L104–113; mtime 07:04:58 | yes |
| L12 | nothing was sent to Discord | CANNOT CHECK | needs logs | — |
| L12 | it ran `78a4e1b` before, which is on develop only | TRUE | release folder `78a4e1b057d1`; not an ancestor of `origin/main` | history |
| L12 | the app has 5 commands | TRUE | `settings-app/lib/slash.ts` L68–72: help, on, off, status, clear | yes |
| L12 | they were registered with Discord (`slash.register ok`) | CANNOT CHECK | the log line is in logs | — |
| L12 | bot restarted at 20:07 on 11-11 | CANNOT CHECK | the current bot process started 2026-11-12 07:36:14 | no |
| L12 | before that `8528f28` | TRUE | release folder `8528f2827a8c` | history |
| L12 | before that `eae8e64` | CANNOT CHECK | its release folder was pruned | history |
| L12 | deploy with `tests\detached.ps1 tests\restart-check.ps1` | NOT CHECKED (files exist) | both files present; not run, by this task's limits | — |
| L12 | deploy ships the commit HEAD points at | TRUE | `discord-bot.ps1` L22 "Make a copy of this checkout's HEAD"; L1248 `git archive $Commit` | yes |
| L12 | rule: "if HEAD has commits not in `main`, `git switch --detach <merged commit>` first" | **FALSE as a description of practice** | production runs `9116176`, which is not in `main`, and L12 itself says so | no |
| L13 | web work pushed to `main` on 11-11, no new version | TRUE | everything on develop except the 13 progress commits is in `origin/main` | yes |
| L13 | usage page checked with real data on the real app | CANNOT CHECK | conflicts with §5 item 1, which still asks the owner to check it | — |
| L13 | CI runs the look check | TRUE | `ci.yml` L51 runs `checks.ps1 -Install`; the `eae8e64` run shows "look check ... PASS" | yes |
| L14 | `checks.ps1` checks 15 things | TRUE | 15 `Step` calls; 15 PASS rows in CI | yes |
| L14 | `server.ts` was split | TRUE | `settings-app/routes/app.ts` and `routes/access.ts` exist | yes |
| L15 | PR #11 merged into `main` at `eae8e64` | TRUE | `refs/pull/11/head` = `eae8e64`, an ancestor of `origin/main` | history |
| L15 | the app ran `eae8e64`; 15 read routes 200, 12 pages open | CANNOT CHECK | folder pruned; logs | history |
| L15 | commits after `eae8e64` were pushed | TRUE | in `origin/main` | yes |
| L16 | every document has a row in `INDEX.md` | TRUE for top-level `docs/*.md` | a loop over `git ls-files docs/*.md` found none missing. Sub-folders NOT CHECKED; the new untracked review file is not listed | yes |
| L17 | `main` = `develop` = `8528f28`, and the app ran it | TRUE | ancestor of `origin/main`; release folder exists | history |
| L17 | `guard.ts` and `guard-rules.ts` not touched | TRUE | last commits: `guard.ts` `80d74ae` (2026-11-10), `guard-rules.ts` `62fcf87` (2026-11-06) | yes |
| L17 | the Roles page not looked at by eye; Owner rights not tried | CANNOT CHECK | owner-side facts | — |
| L18 | built on develop (`8bf3ed3`, `8cc8d66`, `117035e`) | TRUE | git log | yes |
| L18 | round 1 ran on the real bot 2026-11-11 20:20–20:25 and pushed `progress-0001` | TRUE | memory clone `7779588` 20:22:54, `22709fc` 20:25:32, not ahead of `origin/main` | history |
| L18 | it "passed in full" and the guard refused nothing | CANNOT CHECK | transcripts and logs | — |
| L18 | the bot published an artifact page, link in `notes/INDEX.md` | TRUE (link present) | grep count 1; not opened | yes |
| L18 | dry run 40 of 41 with haiku | CANNOT CHECK | not run, by this task's limits | — |
| L18 | files: `lib/progress.ts`; `/status` is the 5th command in `lib/slash.ts`; `bot/.claude/progress-record.md`; `bot/CLAUDE.md` points to it | TRUE | files exist; `slash.ts` L68–72; `bot/CLAUDE.md` "/progress-record ... first Read `.claude/progress-record.md`" | yes |
| L18 | guard: everyone may read it, only Admin may write it | NOT CHECKED | `guard.ts` L4–5 says reads stay inside the bot folder and writes "never config (.claude/ ...)". The Admin exception was not traced | — |
| L18 | role Dev has `/progress-record` | TRUE | `schema/roles.ts` L50; `bot/roles.json` `roleDefaults.dev` | yes |
| L18 | the owner added `Edit(./repos/memory/notes/**)` | TRUE | `bot/.claude/settings.json` L21 | yes |
| L19 | built, pushed, deployed | TRUE | `be7ab14`, `994c602`, `9116176` on origin/develop; production `9116176` | yes |
| L19 | never run with the real bot | TRUE (inference, 08:31) | `progress-settings.json` `today.rounds 0`; no memory commit after `22709fc`. A round in progress right now would not show | yes |
| L19 | Director page settings: model (default sonnet), wait time, rounds/day, tool limit, game repos, rooms | TRUE | `director.ts` L39–73, L81–90 | yes |
| L19 | Bot page: advisor off by default | TRUE | `schema/bot.ts` L54 | yes |
| L19 | the user file holds `advisorModel: fable` and `outputStyle: Explanatory` | TRUE | `~/.claude/settings.json` | yes |
| L19 | that file caused Fable in round 1 | CANNOT CHECK | transcripts not opened | — |
| L19 | both are off in the bot's file and take effect at the next start | TRUE | the file was written 07:04:58 and the bot started 07:36:14. The effect itself is UNVERIFIED | yes |
| L19 | 3 dry-run variants passed; the reviewer found 11, all fixed | CANNOT CHECK | ADR-013 L88–104 records it; not re-run, by this task's limits | — |
| L19 | real `/` commands not built (needs a guard change) | TRUE | `slash.ts` has 5 app commands; `bot/CLAUDE.md` treats `/progress-record` as a plain message; ADR-013 L108–111 | yes |
| L20 | `ThanDK/memory` template `db6a3bf`; clone at `bot/repos/memory`; git add/commit/push rules exist | TRUE | memory log; `settings.json` L18–20 | yes |
| L20 | the creator is Admin, ANKIDUN is Owner | TRUE | `bot/roles.json` L29–38 | yes |
| L20 | bot restarted 17:19 | CANNOT CHECK | — | history |
| L21 | check live state before saying on/off | (advice) | at 08:31 the bot is **on** | — |
| L22 | test numbers are in §7 | FALSE (pointer) | §7 (L182–184) only says they moved to `docs/TESTING.md` | no |
| L23 | big audit at `review/2026-11-10-audit/REPORT.md` | TRUE (file exists) | contents NOT CHECKED | yes |
| L24 | VERSIONS has v0.6.0 and v0.6.1 rows | TRUE | `docs/VERSIONS.md` L13–14 | yes |
| L30 | creator's next work: a real round after the bot is turned on | TRUE, half done | the bot is on; no round yet | yes |
| L31 | ANKIDUN owns the bot's identity and persona | CANNOT CHECK | owner decision; `docs/ANKIDUN.md` exists | — |
| L32 | guard paused | TRUE | no guard commits since 2026-11-10 | yes |
| L36 | `/code-review ultra`, the real machine move and a screen-reader test not done | CANNOT CHECK | owner-side | — |
| L37 | artifact status page not updated; clickable code map not built | NOT CHECKED | — | — |
| L38 | GAPS, LOCAL-RUN and PRODUCTION-CHECK not reworked | TRUE | LOCAL-RUN L3 and PRODUCTION-CHECK L3 say "เขียนสำหรับ v0.5.6 ... ยังไม่ได้ปรับตาม v0.6.x" | yes |

## 4. HANDOFF §5 (L125–L150)

| Item | Claim | Verdict | Evidence | Now? |
|---|---|---|---|---|
| 1 | last deploy was 11-11 (`eae8e64`) | **FALSE** | production is `9116176` (2026-11-12 07:04) | no |
| 1 | still to do: the owner checks the usage page with real data | CANNOT CHECK | contradicts L13 and PROGRESS L10, which say it was done | — |
| 2 | one non-owner still holds the approve button | **FALSE** | `access.json` `allowFrom` has 0 non-owners | no |
| 3 | `/code-review ultra` not run | CANNOT CHECK | owner-run and paid | — |
| 4 | memory repo and token done; round 1 passed | TRUE | clone exists; `progress-0001` pushed | yes |
| 5 | merge `develop` into `main` waits for the owner | TRUE | 13 commits | yes |
| 6 | "บอตปิดอยู่เมื่อ 2026-11-12 07:00" → turn the bot on | **FALSE** | on since 07:36:14 | no |
| 6 | a real round is still to be tried | TRUE | `rounds 0`; no rooms open (`groups` 0), so `/on` first | yes |
| 6 | `Agent(general-purpose)` is not in the allow list (add it if Allow pops up) | TRUE | `settings.json` L12–31 | yes |
| 6 | game repo still to set up (name, `setup-game-token.cmd`, "เตรียม repo ของเกม") | TRUE | `gameRepos` absent; `bot/repos/` has only `memory`; `setup-game-token.cmd` exists. The token CANNOT CHECK (`.local`) | yes |
| 6 | share-zone still to tick in "ห้องที่อ่านทุกรอบ" | TRUE | `director.progress.channels` absent; `rooms: 0` | yes |
| 6 | share the round's artifact page | CANNOT CHECK | — | — |
| 6 | real `/` commands need two owner decisions | TRUE | ADR-013 L108–111 | yes |
| 5 (again) | 2FA on both Discord accounts and Tailscale | CANNOT CHECK | owner accounts | — |
| 6 (again) | repo folder ACL (R-1) still open | TRUE | `icacls "C:\Discord Project"`: `Authenticated Users:(I)(M)` and `(I)(OI)(CI)(IO)(M)`; finding in `docs/review/v0.5-audit/REPORT.md` L51 | yes |
| 7 | GitHub workflow permissions = read | TRUE (done) | `actions/permissions/workflow` `default_workflow_permissions: read` | yes |
| 7 | GitHub allowed actions = select | **FALSE (not done)** | `actions/permissions` `allowed_actions: "all"` | yes |
| 7 | Dependabot alerts on | **FALSE (not done)** | `GET vulnerability-alerts` → 404 with `repo` scope | yes |
| 7 | Dependabot security updates on | **FALSE (not done)** | `automated-security-fixes` `enabled:false` | yes |
| 7 | billing at $0 / no card | CANNOT CHECK | — | — |
| 8 | Max plan confirmed | CANNOT CHECK | — | — |
| 8 | `aperture` removed from the tailnet | TRUE (likely) | no peer HostName contains "aperture" among 23 peers (HostName only) | yes |
| 9 | CI runs only on `main`; the secret-scan choice for work branches is open | TRUE | `ci.yml` L7–13; no develop runs; production runs a commit that never had CI | yes |
| done | Git 2.56.0.4 | TRUE | `git version 2.56.0.windows.4` | yes |
| done | `core.hooksPath` | TRUE | `C:\Discord Project\.githooks` | yes |
| done | Funnel | TRUE | `funnel-status` | yes |
| done | Login with Discord | CANNOT CHECK | `oauthBaseUrl` is set (`bot.config.json` L22) | — |
| done | push to `main` and tag `v0.6.1` | TRUE | refs | yes |

Structure faults in §5: the numbers 5 and 6 are used twice, and item 1 still names `eae8e64` as the last deploy.

## 5. HANDOFF §6 (L152–L180)

| Claim | Verdict | Evidence | Now? |
|---|---|---|---|
| Next work follows ROADMAP | TRUE (pointer valid) | ROADMAP has 2.4 (L41), 2.5 (L42) and Stage 3 (L48) | yes |
| New setting: one entry in `lib/settings/schema/<group>.ts` with `.meta(m({...}))` last, otherwise `leaves.ts` throws | TRUE | `settings-app/lib/settings/leaves.ts` L20 | yes |
| Run `bun test ./tests/settings/` (schema-lint) | TRUE | the test is `tests/settings/schema.test.ts`; the name "schema-lint" appears only in ADR-002 | yes |
| `migrations.ts` + `SCHEMA_VERSION` | TRUE | `meta.ts` L8 `SCHEMA_VERSION = 6`; `bot.config.json` `$schemaVersion: 6` | yes |
| Flags `legacy`, `emptyUnset`, `tightenOnly`, `locked`, `internal` | TRUE | `settings-app/lib/settings/meta.ts` L39–49 | yes |
| `FIELDS` in `tests/settings/settings-fields.test.ts` | TRUE | L75 | yes |
| Page wiring is `PAGE_OF_GROUP` | TRUE | `web/src/app/core/settings/schema.ts` L127 | yes |
| …+ `renderGroup` | **FALSE** | 0 hits in `settings-app/` and `tests/` (old-SPA name) | no |
| Save side effects live in `afterChange()` of `server.ts` | TRUE | `server.ts` L321; called from `routes/app.ts` L86 | yes |
| Hand-written cards are in `web/src/app/features/` | TRUE | folder exists | yes |
| Workspace pre-code `c99e168`, `validWorkspaceDir()`, `workspaceProfiles()` | TRUE | `git cat-file -t c99e168` = commit; `lib/store.ts` L279, L300; `hooks/guard.ts` L126 | yes |
| The same rule in three places; vectors in `tests/workspace-vectors.json` | TRUE | `lib/store.ts` L279, `hooks/guard.ts` L126, `discord-bot.ps1` L76–79 `Test-WorkspaceDir` ("Same rule as validWorkspaceDir()"); vectors file exists | yes |
| Switch inside mutex `Enter-BotLock` | TRUE | `discord-bot.ps1` L940 | yes |
| …and `botBusy` | **FALSE** | no such name in code; `lib/botctl.ts` L140 uses `busy` | no |
| Project-scope plugin, Blender MCP, trust, `cleanupPeriodDays`, `CLAUDE_CODE_EFFORT_LEVEL` | NOT CHECKED | design notes | — |
| The research files exist | TRUE | `settings-catalogue.md`, `claude-code-settings.md`, `panel-architecture.md` | yes |
| Funnel rights come from `tailscale status --json` | TRUE | `discord-bot.ps1` L1525–1539; live caps all true | yes |
| `tests\public-test.ps1` posts `no-such-owner-test` | TRUE | L49, L51 | yes |
| Via Funnel, `/auth/methods` gives `dm: false` | TRUE (in code) | `server.ts` L590 `dm: !c.var.ctx.viaPublic` | yes |

## 6. docs/PROGRESS.md

| Line | Claim | Verdict | Evidence | Now? |
|---|---|---|---|---|
| L1 | v0.6.1 is in `main` with a tag | TRUE | main is v0.6.1+40; the title reads as if main were v0.6.1 | yes |
| L8 | v0.6.1 is in `main` and `develop`, the same commit | **FALSE** | main `7b2b655` (+40), develop `0af6769` (+53) | no |
| L8 | GitHub checks on `main` pass | TRUE | latest CI on `7b2b655` success | yes |
| L9 | the 11-11 web work is in `main` | TRUE | see L13 above | yes |
| L10 | the app runs all 11-11 work | TRUE | `9116176` contains it | yes |
| L10 | usage page checked against real numbers | CANNOT CHECK | contradicts HANDOFF §5 item 1 | — |
| L11 | `eae8e64` (PR #11) in `main`; ADR-012 pushed to `main` | TRUE | `d3c74e1`, `267586d` are ancestors of `origin/main` | yes |
| L11 | the app ran `eae8e64` | CANNOT CHECK | folder pruned | history |
| L12 | `main` = `develop` = `8528f28`, app ran it | TRUE | ancestry; release folder | history |
| L12 | memory repo, clone and git rules done; token works | TRUE | round 1 pushed | yes |
| L12 | the next step is phase 0 | **FALSE** | round 1 is done | no |
| L13 | built on develop, not in main; app ran `78a4e1b`; round 1 pushed; artifact link exists | TRUE | see §3 L18 | history |
| L14 | settings built, pushed to develop, deployed `9116176` | TRUE | — | yes |
| L14 | never run with the real bot | TRUE (inference) | `rounds 0` | yes |
| L14 | the bot is off | **FALSE** | on since 07:36:14 | no |
| L21 | next: the owner turns on the bot and runs a real round | TRUE, half done | the bot is on; no round yet | yes |
| L23 | guard paused | TRUE | no guard commits since 11-10 | yes |
| L27 | no deploy pending | TRUE | the diff after `9116176` is docs only | yes |
| L27 | the bot is off | **FALSE** | — | no |
| L27 | develop not merged into main | TRUE | — | yes |
| L27 | GLOSSARY proposal and the `bot/CLAUDE.md`/worker-kit question wait for the owner | CANNOT CHECK | owner decisions | — |
| L31 | FEATURES ✅ 25 · 🟡 21 · ❌ 9 | TRUE | row count: 25 / 21 / 9 | yes |
| L31 | ROADMAP 2.4, 2.5, Stage 3 | TRUE | headings exist | yes |

**Skipped:** HANDOFF §0–4 and §7–11 were outside this task, and L208–247 were not read. In passing:
- §1 L72–74 ("tag: v0.3.0, v0.4.0 ... GitHub `main` เท่ากับ `develop`") is FALSE today.
- §2 items 10, 12 and 14 were already flagged by the first review.

---

## 7. What really waits on the owner today (checked where possible)

1. **Run the first real round with the new settings.** The bot is on, but no room is open (`groups` 0), so `/on` in a room, then type `/progress-record`. Before that, decide whether the round model should stay **Opus**: it was set at 07:46:02 against the Sonnet default, and the schema says about 2× quota (`director.ts` L47).
2. **Merge `develop` into `main` (13 commits), or not yet.** Production runs `9116176`, which never ran GitHub CI because CI covers `main` only.
3. **Game repo** (optional for a round): put `NEJGameStudio/prototype-game` in "repo ของเกม", run `setup-game-token.cmd`, press "เตรียม repo ของเกม". The setting is not set today; the token cannot be checked.
4. **share-zone** (optional): tick the room in "ห้องที่อ่านทุกรอบ". Not set today; the app posts once in that room.
5. **Real `/` commands:** two decisions are needed, opening the guard topic and allowing the self-written channel flag (ADR-013 L108–111).
6. **Version number** for the develop work: 7 settings already say `since: '0.7.0'`, but there is no VERSIONS row and no tag.
7. **Security steps only the owner can do:**
   - R-1 folder ACL (still `Authenticated Users:(M)`)
   - GitHub allowed actions (still "all")
   - Dependabot alerts and security updates (both off)
   - 2FA on both Discord accounts and Tailscale
   - GitHub billing at $0
   - confirming the Max plan
8. **`/code-review ultra`** (paid), if still wanted.
9. **Small cleanups needing the owner's word:**
   - the deleted test account `667670291333382145` is still `dev` in `roles.json`
   - three bot runtime files are untracked and not ignored
   - one prunable worktree in Temp
10. **Whether the usage page was really checked on the real app:** HANDOFF L13 and PROGRESS L10 say yes, §5 item 1 says it is still to do.

## 8. What stayed unverified

- **Only in `logs/`:** restart-check results, "no DM sent", `slash.register ok`, the earlier bot restarts at 17:19 and 20:07, and 15 routes answering 200.
- **Under `.local/`:** the release pointer, the game token and the guard policy. The `Test-Path` was refused by the sandbox.
- **Advisor-off and `outputStyle: default`:** whether they really took effect on the bot that started at 07:36 (needs the usage page or a transcript).
- **Round in progress:** whether one is running right now. "No round since 11-11" rests on `rounds 0` and no new memory commit.
- **Who did what:** who started the bot at 07:36 and who chose Opus at 07:46 (the admin log is under `logs/`).
- **ADR-013 results:** the dry-run and reviewer results it records.
- **The guard's Admin exception** for writing `.claude/progress-record.md`.
- **Owner-side facts:** 2FA, billing, Max plan, `/code-review ultra`, Login with Discord end to end, and that the usage page was checked.
- **`aperture`:** matched on Tailscale HostName only.

## 9. Draft block for the new hand-off

Lines marked (live) change at any time: re-check with `.\discord-bot.ps1 state` and `/health` before trusting them.

```
NOW (checked 2026-11-12 08:36 +07)
- (live) Bot ON since 07:36 (opus, effort medium, manual). No room open: /on first.
- (live) Settings app up, runs 9116176 (develop) since 07:04. Funnel on, tunnel off.
- develop 0af6769 = origin/develop. main on GitHub 7b2b655. Local main is stale.
- develop is 13 commits ahead of main: /progress-record, /status, their settings.
- After 9116176 only docs changed: nothing to deploy.
- CI runs on main only; 9116176 has never run GitHub CI.
- Last tag v0.6.1. Schema already labels new settings 0.7.0.
- /progress-record: round 1 recorded 2026-11-11 20:25. No round since.
- Round model is set to Opus (07:46), not the Sonnet default.
- Game repos and rooms-read-every-round are not set.
- Advisor-off and outputStyle default are in the bot's settings; the bot
  started after they were written. Effect not yet seen.
- Guard: paused, untouched since 2026-11-10.
NEXT
- The owner runs one real round; fix what it shows (ADR-013 "ยังไม่ได้ลองกับบอตจริง").
WAITING ON THE OWNER
- Keep Opus for rounds, or go back to Sonnet?
- Merge develop into main? Version number 0.7.0?
- Optional: game repo + token; rooms read every round.
- Real / commands: open the guard topic and allow the channel flag.
- Security: R-1 ACL, GitHub allowed actions, Dependabot alerts/updates,
  2FA, billing, Max plan, /code-review ultra.
```
