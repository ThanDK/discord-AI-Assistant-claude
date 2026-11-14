# Audit: `/progress-record` with a second repository (the game's) beside `memory`

Date: 2026-11-14 · Branch `develop` (HEAD `29038b3`) · Read-only: no file in the repo was changed.

How sure each claim is:
- **seen in code**: I read the line.
- **test I ran**: confirmed by a test I ran here.
- **not verified**: my reasoning or what a document says; not checked on this PC.

Nothing was run against a real game repository, a real token, Discord or the real bot.

## 0. What I read and ran

- **Read in full:**
  - `settings-app/lib/game-repos.ts`, `git-head.ts`, `memory.ts`, `progress-files.ts`, `settings/schema/director.ts`, `routes/workspaces.ts`
  - `bot/CLAUDE.md`, `bot/.claude/progress-record.md`, `bot/.claude/settings.json` (the owner's uncommitted diff included), `bot/.claude/progress-settings.json`
  - `tests/settings/game-repos.test.ts`, `setup-game-token.cmd`
- **Read in part:**
  - `progress-rooms.ts`: lines 1-60 and 270-343. Lines 60-270 (the REST readers) were not read.
  - `guard.ts`: lines 1-358, 390-410 and 455-957. Lines 359-389 (the policy reader) and 420-454 (the web address checks) were not opened.
  - `server.ts`: lines 710-794. `store.ts`: lines 488-533. `progress.ts`: lines 1-101.
  - `discord-bot.ps1`: lines 455-490 and 1706.
  - The web card in `progress-cards.ts` (lines 55-140), and `api-client.ts` searched for a timeout.
  - `tests/progress-dry-run.ts`: lines 75-134 and 264-293. `progress-steps.test.ts`: the setup and the test names.
  - The repository groups of `guard-roles.test.ts` and `guard-test.ts`.
  - `docs/HANDOFF-progress-record.md`: lines 1-240 and 345-484. Lines 241-344 (most of section 10, the report formats) were not read.
  - `ADR-013` all of it. `HANDOFF-progress-settings.md` sections 1-6. `docs/gaps/director-memory.md`.
  - `tests/settings/progress-rooms.test.ts` was run but not read.
- **Searched:** `.repos` and `cursor.repos` in `settings-app/lib`, `settings-app/routes` and `settings-app/web/src`. The only readers of `cursor.repos` are `progress-report.ts:201` and `:304`.
- **Not read:**
  - Anything under `.local\`, any `.env`, the audit log, the bot's transcripts.
  - The data files under `bot/repos/memory/notes/` (names only: `INDEX.md`, `assets/`, `progress/`).
  - `bot/.claude/progress-report.md`, which holds a summary of team chat.
- **Tests run** (from the repo root; each left nothing behind, and `git status` was unchanged afterwards):

| Command | Result |
|---|---|
| `bun test tests/settings/game-repos.test.ts` | 14 pass, 0 fail, 74 expect() calls |
| `bun test tests/settings/progress-rooms.test.ts` | 28 pass, 0 fail, 108 expect() calls |
| `bun test tests/settings/progress-steps.test.ts` | 29 pass, 0 fail, 155 expect() calls |
| `bun test tests/settings/guard-roles.test.ts` | 492 pass, 0 fail, 550 expect() calls |

`tests/guard-test.ts` was cited, not run. `tests/progress-dry-run.ts` was not run (it spends paid quota).

These runs confirm only what those tests assert. Every other claim below is marked.

---

## 1. Trace: one round with a game repository configured

Assume `director.gameRepos = ["NEJGameStudio/prototype-game"]`, the workspace `coordinator` with its home at `bot/`, and the token saved with `setup-game-token.cmd`.

### 1.1 The owner presses "เตรียม repo ของเกม"

1. **The page.** `GameReposCard.setup()` (`progress-cards.ts`) sends `POST /api/game-repos/setup` (`routes/workspaces.ts:71`). That calls `syncGameRepos('setup')` (`game-repos.ts:204`).
2. **The wait.** The request waits as long as the `/api` middleware allows: `scriptTimeoutSec + 15`, which is 75 s by default (`server.ts:721`, `script.ts:32`). The web client has no timeout of its own (`api-client.ts` uses Angular `HttpClient` without one).
3. **The state check.** For each listed repo, `stateOf` (`:128`) works out the folder `repos/<repoFolder>`, here `prototype-game` (`director.ts repoFolder`). It answers one of:
   - `missing`
   - `not-a-clone`: `.git` is missing, a file or a link
   - `other`: the origin address differs, or `oddConfig` finds something extra
   - `ready`, with `commit = headOf(dir)`
4. **The clone.** For a `missing` repo on a setup click:
   - `clearLeftovers` removes earlier `prototype-game.cloning-*` folders (`:192`).
   - Then `git clone --no-hardlinks -- https://github.com/NEJGameStudio/prototype-game.git <dir>.cloning-<pid>` runs, limited to 20 min (`:52`, `:226`).
   - The options of that git run (`:45-49`):
     - credential helper reset to `CREDENTIAL_HELPER`, which answers only for `https://github.com` (`memory.ts:38`)
     - `core.hooksPath=<.local>/no-hooks`
     - `core.fsmonitor=false`
     - every `filter.lfs.*` empty, with `required=false`
   - Its environment: `GH_TOKEN=<game token>`, `GIT_TERMINAL_PROMPT=0`, `GIT_LFS_SKIP_SMUDGE=1` (`:58`).
   - On success the folder is renamed into place (`:228`). On failure or a kill it is removed (`:231`).
5. **The page result.** `last` (an in-memory map) keeps `{at, error, note}`. The note counts instruction files (`CLAUDE.md`, `AGENTS.md`, `.claude`) up to 20,000 entries (`:163-186`). The page shows each repo's state, commit and note.
6. **What the bot is not told.** Nothing rewrites `.claude/progress-settings.json` here. Its `repos[].commit` stays `null` until the next whole-minute tick (`progress-files.ts:277-281`).

### 1.2 Step 1: the lead starts

1. The lead is the session that got the Discord message. It reads `.claude/progress-record.md`, then `.claude/progress-settings.json` "before step 1" (`progress-record.md:26`).
2. The settings carry `repos: [{folder, commit}]`, with no owner/name, error or time (`progress-files.ts:83`, `:162`). Each commit is whatever the clone's HEAD was at the last rewrite: `headOf` is called without `stateOf` (`:162`).
3. Today the real file has `"repos": []`.

### 1.3 Step 2: the memory pull, then the app's game pull

1. **The guard on the lead's three commands.**
   - `cd repos/memory` passes in `checkProjectCommand` only if the sender holds `git.projects` or `gh.projects` (`guard.ts:885-901`). Admin passes all of Bash through `shell.any` (`:577`).
   - `git pull` falls through to `checkShell`. It passes because the bot's own rules contain `Bash(git pull:*)` (`settings.json:22`) and `checkGit` allows `pull` with no arguments (`guard.ts:709-712`).
   - `cd ../..` passes the same way as the first `cd`.
2. **The app notices the pull.** Git rewrites `repos/memory/.git/FETCH_HEAD`. Within 1 s the app's tick sees its new time and size (`progress-files.ts:266`) and calls `onPull` (`:283`). Then `server.ts:786` runs:
   - `void syncGameRepos('round')`: a pull only, never a clone (`game-repos.ts:221`). It runs `git pull --ff-only --no-rebase` in each `ready` clone, limited to max(60, `scriptTimeoutSec`) s (`:234`). Errors go only to `last` and the devlog. The devlog line has no reason (`:236-237`).
   - `void readRooms(home)`, which skips while `questions.md` is not empty (`progress-rooms.ts:287`).
   - Neither call is awaited. **When the game pull ends, nothing rewrites the settings file.**
3. **The lead calls the worker at once.** It calls `Agent` with `description`, `subagent_type`, `model` and `prompt` right after `cd ../..` (`progress-record.md:40-55`). Nothing makes it wait for the game pull. Compare step 3, which has a `readAt` check for the rooms file (`progress-record.md:108`).
4. **The worker reads the memory.** It reads `notes/INDEX.md` and what it points to, plus `status.json`, `cursor.json`, `assets.json`, `stages.json`, `history.json` and at most the latest log (`:100`). The game repository is not part of step 2.

### 1.4 Step 4: what the worker reads in the game repository

- **What it is told** (`progress-record.md:110`):
  - Compare what was said with:
    - (a) `notes/docs/`, which does not exist in the real clone today
    - (b) `notes/assets/assets.json`
    - (c) "the files of each game repository under `repos/` (every folder there except `memory`)"
  - Read `graphify-out/`'s report first, where a repository has one.
  - Take the commit from the settings' `repos`. A repository whose commit is unknown is left out of `cursor.json` `repos`, and the log says so.
- **Its tools.** Read, Glob and Grep. It runs no shell (`:38`, `:54`).
- **The guard on those reads:**
  - `checkRead` returns at once for any path inside the bot folder (`guard.ts:532-541`, `readable` at `:511`).
  - `canonical`/`realOf` resolves links, so a link out of the clone becomes a read outside (`:106-116`, `:80-90`). That is a `block` (`read.outside`): Admin or a role with `files.read` passes it, and everyone else is refused. Reading inside the bot folder needs no role.
  - Claude Code's own `deny` rules in `settings.json` (`.env`, `*.key`, …) still apply in front of the hook (seen in code).
- **Sender who is Admin.** Everything above passes. Admin also passes any Bash (`shell.any`), any write and any tool. In single-session mode (`subagent: null`) Admin may `cd repos/<name>` and `git log --oneline -n 1` with no check of that repository's config.
- **Sender who holds only "git ใน repo โปรเจกต์" (`git.projects`):**
  - The worker's reads pass, exactly as for anyone.
  - The `Agent` call passes when the model is in the policy's `models` and only the four keys are used (`guard.ts:613-630`). `progress-steps.test.ts` covers this (**test I ran**).
  - In single-session mode, or for a folder not listed in the settings, the session would `cd repos/<x>`. `projectRepo` runs `repoRunsItsOwn` (`:806-855`). If that clone's config has anything beyond a plain clone's, or a non-sample hook, the result is a hard `deny`, not a `block`, and the round stops (rule at `progress-record.md:22`). In lead/worker mode the lead never enters a game repository: the steps give it no step-4 command.
- **Sender who holds no group.** The round has already stopped at step 2's `cd repos/memory` (`progress-steps.test.ts` "someone with no role…", **test I ran**).

### 1.5 What is recorded about the game repository (step 7)

- **`cursor.json`:** `repos: { <id>: { commit: <7 to 64 hex> } }` (`progress.ts:59`). The key should be the settings `folder`, but the steps never say so; every example uses `game` (`progress-record.md:188`).
- **`assets.json`:** one item per asset with one `source` string, for example `repo:game:assets/monsters/slime.png`, and `firstSeen` (`progress.ts:64`). There is no commit and no repository field apart from the text inside `source`.
- **`status.json`:** criteria, conflicts and audit entries hold `sources` such as `repo:<name>:<path>`. The `audit[].kind` values include `doc-behind-code` and `code-without-doc` (`progress.ts:40`).
- **Round log:** the part "สำหรับ coder" lists files and commits looked at (`progress-record.md:205`).
- **The app's two report files:** the deep version (`STATUS.md`) and the page print `cursor.repos` as "repo X อ่านถึง commit Y" (`progress-report.ts:201`, `:304`). **Nothing else reads `cursor.repos`.** No code and no step uses the last commit to work out what changed (grep, seen in code).

### 1.6 Answer and close turns

- **The lead pulls again.** Step 2 says the lead pulls in every mode (`progress-record.md:100`). So each answer turn runs the game pull again, with no "waiting" check like the rooms reader has (`server.ts:786` against `progress-rooms.ts:287`).
- **The answerer needs the git group.** The guard takes the rights of the senders of that turn (`guard.ts:303-351`). An answer from someone without `git.projects` is refused at `cd repos/memory` and the round stops (see D5).

---

## 2. Gaps for the owner's goal: read the game repository's documents and compare

| Question | What is there today | Gap |
|---|---|---|
| A budget or digest for a big repo, first round against later rounds | Nothing in code. The hand-off's "งบของหนึ่งรอบ" is a target, not a limit enforced by code (`HANDOFF-progress-record.md` §13). The only digest named is `graphify-out/` (`progress-record.md:110`), and nothing builds it in the clone the app manages. | **First round:** the worker reads the whole tree as it sees fit, with no ceiling and no rule on what to sample. **Later rounds:** the same as the first. **Coverage:** no field says which part of the repo was not read; `unread` is shaped for rooms (`{room, why}`, `progress.ts:44`). **Not verified:** Claude Code's Glob truncates long result lists, so on a large repo a count built from Glob could be short with no warning. |
| Does anything tell the worker what changed since the commit it read last time? | No. `cursor.repos` is shown only in the deep version and the page (`progress-report.ts:201`, `:304`). | The worker cannot run git. The lead could run `git diff --name-status <old> <new>` or `git log --name-status` under today's guard for a `git.projects` sender (`GIT_OPTIONS` diff/log, `guard.ts:145-156`), but the steps' fixed command list forbids it (`progress-record.md:71-90`). The app already runs git in the clone and could write the list itself. |
| Documents in the game repo against `notes/docs/` in memory (two places for design docs) | Step 4 compares chat with (a) `notes/docs/` and (c) "files" of the game repo. | (1) **`notes/docs/` does not exist** in the real clone today (listing: `INDEX.md`, `assets/`, `progress/`), so (a) compares against nothing. (2) The game repo's docs (`README`, `docs/`, a design document) are not named as documents; they are just files. (3) Nothing says which one wins when the two disagree, or whether the bot ever copies or summarises repo docs into `notes/docs/`. (4) Step 2 ("read the docs") reads only memory; repo docs first appear at step 4. |
| How assets are counted from files | "An asset is `done` only when its file exists" (`:113`). Only a person adds a kind (`:112`). One `assets.json` item per asset. | (1) Nothing maps folders or file types to kinds. The engine is unknown (Unity doubles every file with a `.meta`; Unreal's `.uasset` is binary; Godot adds `.import` files). (2) **LFS:** the app skips smudge, so LFS art is a ~130-byte pointer text file. It "exists", so it counts, but the worker cannot look at it. (3) Binary art the Read tool cannot open (`.psd`, `.blend`, `.fbx`) can be counted by name only. (4) **Size:** an `assets.json` over 512 KB is silently treated as missing when the report is built (D6), at roughly 3,000 items, while the schema allows 10,000. The worker also rewrites the whole file every round, which costs model output. (5) First round: every kind is "unsure", but only five questions fit a round and one goes to the proposed stages, so counts can take several rounds to appear. |
| Two game repos | Up to 5 are allowed (`director.ts`), pulled one after another (`game-repos.ts:213`), with the cursor keyed by folder. | (1) **One game token for all**, but a fine-grained token covers one resource owner (ADR-013 row 6). `Set-GameToken` loops until every listed repo accepts it, so with two owners the token can never be saved (D8). (2) The `<name>` in `repo:<name>:<path>` is not tied to the folder (D15). (3) During a long setup clone, the round's pulls are silently skipped (`busy`, `game-repos.ts:205-207`). |
| A renamed repo | The origin keeps the old address. | **Not verified:** GitHub redirects a renamed repo, so pulls on the old address keep working until the setting changes. If the owner edits the name, the folder changes too: the new one needs a click, and **the old folder stays and is still read** by step 4 (D3). An owner transfer (same name) or a change of letter case in the setting gives state `other`. The owner then has to delete the folder and clone in full again (D10). |
| A force-pushed upstream | `git pull --ff-only` refuses. (Git's documented behaviour; not run here.) | The repo stays at the old commit for good. The error is shown only on the page card and is lost when the app restarts. **The round is not told**, so chat saying "pushed X" against stale files turns into "planned or wip" (D1). The same happens after a local commit, a branch switch or a dirty file (D4). |
| A huge first clone | 20 min limit; LFS skipped. | (1) The page connection closes after ~75 s while the clone goes on; a second click gets 409 (D7). (2) A clone killed at 20 min loses everything; there is no shallow clone. **Not verified:** `--depth 1` would keep the config plain, but `--filter` (partial clone) writes `remote.origin.promisor`, which both `oddConfig` and the guard refuse. (3) Already known (gaps file): whether the Windows kill ends git's child processes. |
| A repo full of `CLAUDE.md` files | `claudeMdExcludes` in the bot's `settings.json` (`settings.json:108-113`, from `store.ts:491`). The card counts them. | Already known (ADR-013 tail, gaps file): untested on the real bot, and lowercase names on Windows. **Not verified:** a game repo's own `.claude/skills/` may be found by Claude Code's discovery of nested skills, which is not part of `claudeMdExcludes`. That matters only for Admin, because the guard refuses the Skill tool to everyone else (D14). |
| A docs folder in another format (PDF, Google Docs links) | Nothing in the steps. | PDF: the Read tool reads PDFs; this is untested here, and long ones need page ranges. Office files (`.docx`, `.xlsx`): not readable. Google Docs links: the steps use the web only for advice (step 6). WebFetch is not part of a round and private documents need a login. Nothing says to report an unreadable document, and there is no structured field for one. |

---

## 3. Defects and best-practice gaps

Severity is for the owner's goal ("read the game repository and compare").

| # | Where | Scenario | Severity | How sure | Smallest fix idea |
|---|---|---|---|---|---|
| D1 | `progress-files.ts:83`, `:162`; `game-repos.ts:80`, `:236`; `server.ts:786` | A game pull that fails is invisible to the round: upstream force-pushed, a local commit or branch, a dirty tracked file, a changed config (`other`), or a lost or revoked token. The settings file still gives a folder and a commit. The worker compares chat with stale files, marks new assets as said-but-no-file, and records the same commit round after round. The error lives only in an in-memory map shown on the page card, and is gone after an app restart. | **High** | Seen in code. Git's ff-only refusal is documented behaviour, not run here. | Add `state`, `error`, `pulledAt` and `previous` to each `repos[]` entry. Have the steps write a repository that failed or is not up to date into the round log and summary, like an unread room. |
| D2 | `server.ts:786`; `progress-files.ts:277-281`, `:162` | **Worse than the known item.** Nothing rewrites the settings file when the game pull ends; only the next whole-minute tick or a change of a data file does. The lead reads the file before its own pull. The worker reads it seconds later. So the commit recorded is usually the one from before the pull, and whether it matches the files read depends on the minute boundary. Also, `headOf` is called with no state check, so an `other` clone's HEAD (a clone of another repo, or one with a changed config) is reported as the game's commit. A `not-a-clone` folder reports null, because `headOf` cannot read a `.git` that is a file or missing. The `onPull` wiring in `server.ts` has no test; `progress-files.test.ts` only checks that `onPull` fires. | Medium | Seen in code. Timing not measured. | After `syncGameRepos`, call `writeSettingsFiles(home)`. Report a commit only for `state === 'ready'`. Add a `pulledAt` the steps check against the time of the order, as with `readAt` for rooms (`progress-record.md:108`). |
| D3 | `progress-record.md:110` against `game-repos.ts:213`, `:191-198`, `:231` | Step 4 reads "every folder under `repos/` except `memory`". The app manages only listed repos. Folders that would be read as the game: a repo removed from or renamed in the setting; a `<name>.cloning-<pid>` folder while a 20-minute clone runs, or one left behind when the app died mid-clone (cleared only on the next setup click for that name); an owner's own folder, which the app explicitly tolerates (`game-repos.test.ts:90-97`, `repos/tool/mine.txt`). | Medium | Seen in code. | Step 4: read only the folders the settings' `repos` lists. Without a settings file, keep today's rule. Remove leftovers at app start as well. |
| D4 | `guard.ts:520` (`writable`), `:182-188` (`PROJECT_GIT_WRITE`), `:709-712`; `game-repos.ts:234` | "The bot only reads" the game clone is in the steps' words only. (a) Anyone the bot answers can have it Write a file in the game clone's work tree; only Claude Code's Allow button stands in the way, and a role set to `auto` skips that. A planted `assets/monsters/x.png` counts as a done asset. (b) A `git.projects` sender can, in the game clone: `git switch -c`, `git add -A`, `git commit -m`, `git pull origin <branch>`, and `git fetch`/`git pull`, which use the Windows user's credential manager because the clone has no helper (not verified). After any of these the app's `--ff-only` pull fails: no upstream, diverged, or "local changes would be overwritten". That leads to D1. | Medium | (b) **test I ran:** `guard-roles.test.ts:381-386` passes `switch -c`, `add -A`, `commit -m` and `fetch` for `git.projects` in `repos/game` (492 pass). (a) seen in code. | When the guard is next opened: treat the folders listed in `gameRepos` as read-only (writes and `PROJECT_GIT_WRITE` refused). Until then, the app can detect drift: HEAD not on the tracked branch, `status --porcelain` not empty, ahead of upstream. It reports that rather than pulling blind. |
| D5 | `progress-record.md:10` against `:100`; `guard.ts:303-351`, `:885-901` | "Answer your questions: anyone whose message reaches you". But every answer turn's lead pulls (`cd repos/memory`), and the guard takes the rights of that turn's senders. An answer from someone without `git.projects` is refused at the first command, the round stops, and `questions.md` stays waiting. | Medium | **Test I ran:** a sender with no role is refused at `cd repos/memory` (`progress-steps.test.ts:109-111`). Seen in code: an answer turn takes the answerer's rights. `progress-steps.test.ts:174` only checks that the sentence exists. | Either say in the steps that answers must come from someone holding the group (and say so in the question message), or let an answer turn skip the pull when `questions.md` already holds the notes. |
| D6 | `progress-files.ts:38-43` (`textOf`, 512 KB), `progress-report.ts:27-33`, `progress.ts:101` | An `assets.json` over 512 KB reads as null, which counts as "file not there", so the report is built with no item table and no problem is named. For a game counted per file this happens around 3,000 items; the schema allows 10,000 (`progress.ts:64`). | Medium | Seen in code. | Treat an oversize data file as a problem ("too big"), as `/status` does with `'too-big'` (`memory.ts:80`). Also reconsider one item per file. |
| D7 | `routes/workspaces.ts:71-75`; `server.ts:721`; `script.ts:32-35`; `game-repos.ts:52` | First clone longer than ~75 s, with the default `scriptTimeoutSec` of 60. The server closes the idle request and the page shows an error. The page's `load()` shows `missing` while the clone goes on. A second click gets 409. There is no progress, and no note when the clone ends. | Low-Medium | Seen in code. Not checked in a browser. | Make the setup call start the clone and answer 202 at once. The card then polls `GET game-repos`, with a `cloning` state from `busy`. |
| D8 | `discord-bot.ps1:463-478`; `director.ts` (`gameRepos` up to 5, any owners); `game-repos.ts:26-34` | One `.local/game-token`. A fine-grained token covers one resource owner. `Set-GameToken` refuses to save until every listed repo accepts the token, then asks again with no way out. With repos of two owners the token can never be saved, and the setting accepts that combination. Classic `ghp_` tokens are refused by the shape check (`TOKEN_SHAPE`). | Low-Medium | Seen in code. Not run (it reaches GitHub). | Allow one owner per setting, or one token file per owner. At least save with a warning, naming the repos the token does not cover. |
| D9 | `server.ts:786` against `progress-rooms.ts:287` | The game pull also runs on an answer turn's pull, on step 7's push-retry pull, and on any `git pull`/`git fetch` in the memory clone by someone with the group. The commit noted when the round asked can differ from the one recorded when it is answered, and a pull can land while the worker is reading. | Low | Seen in code. | Skip the round pull while `questions.md` is not empty, as `readRooms` does, or record the commit in `questions.md`'s notes. |
| D10 | `game-repos.ts:40` (`sameRemote`, exact match), `:138` | The owner changes the setting's letter case (`nejgamestudio/Prototype-Game`), or the repo moves to another owner with the same name. The state becomes `other` and the page asks the owner to delete the folder, which means a full re-clone. | Low | Seen in code. | Compare GitHub addresses without case. Offer "point this clone at the new address" (rewrite `remote.origin.url` after the same checks). |
| D11 | `game-repos.ts:80`, `:236-237` | The pull error is kept in memory only, and the devlog line holds `result: failed` with no reason. After an app restart the card shows `ready` with no error until the next failing pull, and there is no trail to look back at. | Low | Seen in code. | Persist the last result per folder (small JSON under `.local/`). Log the cleaned `reason()`. |
| D12 | `tests/progress-dry-run.ts:99-107`, `:130`, `:278-280` | The trial round builds its game repo with `git init` in `repos/game`, with no remote, never through `syncGameRepos`. It writes the commit into the settings file synchronously, and the repo has 5 files. It does not cover the app's clone path, the real folder name (`prototype-game`), the async pull, a large repo or two repos. `HANDOFF-progress-settings.md` §6 phase 1 says that phase is done when "ตัวลองนับ asset จาก repo ที่เตรียมผ่านแอป" (the trial counts assets from a repo prepared through the app). | Low (test gap and drift) | Seen in code. | Have the trial set the repo up through `syncGameRepos('setup')` against a bare remote, then push between rounds and pull through the `onPull` path. |
| D13 | `game-repos.ts:205-207` | While a setup clone runs (up to 20 min), every round's pull returns early. Rounds in that window read stale repos without being told. | Low | Seen in code. | Folded into D1's `state`/`pulledAt`. |
| D14 | `store.ts:491` (`repoInstructions`) | **Not verified** (my reading of Claude Code's skills documentation; there is no network here): a game repo's `.claude/skills/*/SKILL.md` may be found by nested discovery when files there are read. `claudeMdExcludes` covers memory files, not skills. The guard refuses the Skill tool to non-Admins (default branch, `guard.ts:632-640`), so this matters for Admin rounds only, through the skill descriptions in context and the Skill tool. | Low | Not verified. | Check the official Claude Code documentation on nested skill discovery first. If it applies, find the documented way to keep skills under `repos/` from loading. |
| D15 | `progress-record.md:16`, `:150`, `:168`, `:188`, `:194` | The source format `repo:<name>:<path>` never says that `<name>` is the settings `folder`. Every example uses `game`, while the real folder will be `prototype-game`. A worker copying the examples may write `repo:game:` and a cursor key `game`, and the next round would not match it. | Low | Seen in text. | Say "`<name>` is the `folder` in the settings' `repos`". Use a realistic folder in the examples. |
| D16 | `HANDOFF-progress-record.md` §6 item 4; `progress-record.md:110` | Graphify: nothing builds or refreshes `graphify-out/` in the clone the app manages. If the owner builds it by hand, it is untracked and goes stale after each pull. If upstream ever commits a `graphify-out/`, the untracked one makes `--ff-only` fail ("untracked working tree files would be overwritten"), which leads to D1. | Low-Medium | Seen in code. The git effect is not run. | Either the app runs `graphify update .` after a pull that changed something (needs the binary and a time limit), or step 4 treats a graph older than the pulled commit as absent. |
| D17 | `game-repos.ts:45-49`; `oddConfig` `:86-94` | **Not verified:** if anyone (Admin, or the owner by hand) runs git-lfs in the clone, for example `git lfs pull`, LFS may write an `[lfs]` section into `.git/config` and hooks into `.git/hooks`. Then `oddConfig` refuses every later pull, which leads to D1, and the guard closes the repo to `git.projects`. | Low | Not verified. | Document "do not run LFS in the app's clone". If art is needed, have the app fetch LFS objects with its own `-c` options. |

---

## 4. Drift

1. **Step 2 reads only memory, against the creator's words.** The creator said (§2 ก) "1. อ่านเอกสาร doc ใน file github …" ("1. read the docs in the GitHub files"). §3 row 1 and §7 step 2 render this as reading `memory` only. `progress-record.md:100` follows §7. So the game repo's documents first appear at step 4, as "files". The owner's new request (step 2 brings in the game repo's documents and code) is closer to ก than §7 is. Changing it changes the locked step order (§17), and that is the owner's call.
2. **A git command at step 4.** §7 step 4 lists the tools as "Read, Grep, Glob". `progress-record.md:86-90`, `:110` adds `cd repos/<name>` and `git log --oneline -n 1` in the game repo for the no-settings or unlisted case. §5 says git in the game repo can be avoided when only reading. In lead/worker mode no one runs it, so an unlisted folder never gets a commit.
3. **Sources carry no code version.** §7 says every line has its source: a message link, a file name or a code version ("รุ่นของโค้ด"). In practice `repo:<name>:<path>` carries no version. The version exists only in `cursor.json`, and that may be the commit from before the pull (D2).
4. **A freshness promise the app does not keep.** `progress-record.md:90` says "The settings app pulls the game repositories when the memory is pulled". The app pulls asynchronously after it, gives no completion signal, and reports no failure (D1, D2). Rooms have a `readAt` handshake; repos have none.
5. **No one builds the graph any more.** §6 item 4 says the owner clones the game repo and builds the Graphify graph. Now the app owns the clone, and nothing builds or refreshes `graphify-out/` (D16).
6. **Missing edge cases.** §11 and ADR-013's cases cover setup, a missing token, a changed config, instruction files and a cut-off clone. None covers a pull that cannot fast-forward, a dirty clone, a branch switched in the clone, or a stale repo. `progress-record.md` has no line for them either.
7. **`notes/docs/` is in the design (§9) but not in the clone.** The real clone has no `notes/docs/` today, so step 4(a) is empty in practice.
8. **Answers from anyone.** `progress-record.md:10` (anyone may answer) meets the guard's need for the git group on the answer turn's pull (D5).
9. **The trial does not meet phase 1's done criterion** of `HANDOFF-progress-settings.md` §6 (D12).
10. **No `repo` in the settings.** `HANDOFF-progress-settings.md` §4 item 4 says the setting goes to "clone ที่ `repos/<name>`" (the clone at `repos/<name>`). The settings file gives only `folder`. The worker cannot build a GitHub link to a file or commit for the coder part. Minor.

---

## 5. Checked and found sound

- **The token is the app's alone.** It travels as `-c` options and `GH_TOKEN`, never in `.git/config`. The helper answers only `https://github.com`. Error text is cleaned of token shapes (`game-repos.ts:150`; test at `:183-189`, **test I ran**).
- **`oddConfig` matches the guard.** Its list equals `PLAIN_GIT_CONFIG`, and it is stricter on remotes and branch remotes. Seven hostile configs, a second remote and a branch pointed elsewhere are each refused, and the clone is pulled again once the config is put back (`game-repos.test.ts:110-149`, **test I ran**).
- **The app's git runs nothing of the repo's.** No hooks (an empty folder outside every clone), fsmonitor off, LFS filters off (`game-repos.ts:44-49`). The clone's config stays plain (test `:227-228`, **test I ran**).
- **Safe first clone.** It goes into a temporary folder and is renamed only on success. A failure removes it, and leftovers are cleared on the next click (`:188-231`; test `:150-158`, **test I ran**).
- **A round never clones** (`:221`; test `:58-63`, **test I ran**). Folders the app did not make are never removed or overwritten (test `:85-107`).
- **`headOf`** reads `.git` directly and never through git. It refuses `..` in a ref and returns 7 hex or null (`git-head.ts`).
- **The setting is checked.** At most 5 repos, unique, never folder `memory`, no two repos with the same folder (`director.ts`; test `:46-49`).
- **The guard:**
  - Read, Grep and Glob are limited to the bot folder and resolved through links.
  - `cd repos/<x>` and project git need `git.projects`, and a clone whose config runs something is a hard refusal.
  - The memory clone's add, commit and push are tied to the config hash (`guard.ts:401-410`).
  - Every step command passes for a `git.projects` sender and fails for nobody (`progress-steps.test.ts`, **test I ran**).
  - The Agent call is held to four keys and the policy's models (**test I ran**).
- **Repo contents are data.** `bot/CLAUDE.md:10` and `progress-record.md:5` treat everything under `repos/` as data. `claudeMdExcludes` is anchored on the bot folder's name (`store.ts:488-491`) and is present in the bot's `settings.json`.
- **Already known, not repeated as findings:** everyone the bot answers can read the game repo's files; `claudeMdExcludes` untested on the real bot; the Windows kill of git's child processes untested; the commit may be from before the pull (made worse by D2).

## 6. Inputs for designing "step 2 brings in the game repository"

Not a design, just what the audit says it must answer:

- **A file from the app, like the rooms file.** Per listed repo:
  - owner/name, folder, state and error
  - `pulledAt`, the commit before and after
  - the files changed since `cursor.repos.<folder>.commit`, from `git diff --name-status`, run by the app with `--no-ext-diff --no-textconv` and its `-c` options, capped
  - the documents changed
  - the asset paths changed, grouped by folder
  - a `readAt` the steps check
  
  This closes D1, D2, D13 and the "what changed" gap without touching the guard.
- **A first-round digest** (tree summary: folders, file counts by extension, documents found, LFS pointer count) with a size cap, so the first round does not walk everything.
- **Step 4 (or step 2) reads only listed folders** (D3).
- **Owner decisions** (`HANDOFF-progress-record.md` §16 D4 is still open): which documents in the game repo count as design documents and which side wins when they disagree with `notes/docs/`; which folders hold which asset kinds; whether a file, a folder or a sprite sheet is one asset.
- **The answer-turn rights question** (D5) and the read-only rule for game clones (D4); the guard part waits for the guard to be opened.
