# The use audit of /progress-record, 2026-11-14: five real-use areas, each finding put to a skeptic

- Asked by the creator: audit as real people use it (the memory repository, the game repository, the result as a product owner reads it, real use cases, forum reading), with a stronger model pressing, because a builder can dodge a test, tune one to pass, patch a symptom or call unfinished work done.
- How: one auditor an area, read-only; every high or medium finding went to a second agent told to refute it and to name the root-cause fix. 39 agents, 4.75M tokens, on the state of commit `57ab421`.
- Result: 34 confirmed, 0 refuted, 6 low ones not put to a skeptic. Several are one fault seen from two areas.
- What was done about each is in the table of docs/HANDOFF.md and the commits after this file; this file is the record of what was found.

## Confirmed

### 1. The asset ledger in memory is overwritten without a game repository whenever that repository is not ready

- area: memory-repo · severity: high · kind: bug · effort: small
- scenario: The owner moves the bot to a new PC (ADR-008 does not carry clones), sets up memory, and has not yet pressed "เตรียม repo ของเกม"; or deletes a game clone as the app's own message advises (game-repos.ts:155). The readiness card shows this only as a yellow line (director-ready.ts blocking: memory, none-left, waiting), so a round can be ordered; the 15-minute timer does the same without any order. The preparation writes ledger.json with `repos: {}` over the one just pulled and stages it. The next commit pushes it. Every asset's `first` and `changed` commit (the version history ADR-015 decision 4 keeps memory for) is gone from the current file; the next good preparation starts from `prev = {}` and stamps every asset as first seen now. In that round the app also reports every `done` asset as a problem, and the steps tell the bot to "put those fields right" (step 7), which means lowering real counts or going on with no STATUS.md. Not live yet: ADR-015 is not deployed and the real memory has no ledger.json. The tree-read failure at :287 is a code path I did not trigger.
- evidence: settings-app/lib/game-prepare.ts prepareGame:261 starts every preparation from `const ledger: Ledger = { v: 1, repos: {} }`; prepareOne returns before filling it at :283 (`g.state === 'missing'`), :284 (`g.state !== 'ready' || !g.commit`) and :287 (`if (!tree)`); the entry is only set at :301. prepareGame:264-266 then writes and stages the file whenever any repository is listed (`synced.repos.length`). game-repos.ts:241 `if (s.state === 'missing' && why !== 'setup') continue` and :259 `return gameRepos()` (every listed repository, whatever its state). The check that then fires: progress-report.ts disagreements:113-114 `อ้าง repo ... ซึ่งไม่มีในทะเบียน asset`. No test holds it: tests/settings/game-prepare.test.ts:302-308 (missing repository) asserts only the summary, never the ledger.
- why it is real (the skeptic): I could not refute it; the chain is in the files.

- C:\Discord Project\settings-app\lib\game-prepare.ts:261 starts every preparation from `{ v: 1, repos: {} }`. prepareOne returns before filling it at :283 (missing), :284 (any state that is not `ready`, or no commit) and :287 (tree read failed). The entry is set only at :301. Lines :264-266 then write and stage the file whenever any repository is listed.
- C:\Discord Project\settings-app\lib\game-repos.ts:241 skips a missing clone for `round` and `timer`, and :259 returns every listed repository whatever its state.
- C:\Discord Project\settings-app\lib\progress-hooks.ts:63 runs this on the timer with no order from anyone; :52 runs it at the start of a round.
- The next good preparation reads the emptied working file as `prev` (game-prepare.ts:260, :300), so ledgerOf (:216-217) stamps every asset `first` and `changed` at the current commit. The timer alone is enough; no commit is needed in between.
- An emptied ledger still parses (progress-files.ts:212-216), so progress-report.ts:113-114 reports every `done` asset with a `repo:` source. bot/.claude/progress-record.md step 7 then tells the bot to "put those fields right", and line 115 says done only when the file is in the ledger. The bot either lowers real done items or goes on without STATUS.md and page.html.
- The push path is real: the app stages the file (game-repos.ts:301-304), so both the `-ask` commit (progress-record.md:66) and the step 7 commit (:130) carry it.
- Th […]
- root-cause fix (the skeptic): The proposed carry-over is a real code fix, not a symptom patch. The root cause is that prepareGame treats "listed but could not be read this time" the same as "taken off the list".

1. In prepareGame (game-prepare.ts:261-263), after prepareOne, any listed folder with no new entry keeps `prevLedger.repos[folder]` unchanged. Only a repository absent from `synced.repos` loses its entry. Do it in one place in prepareGame, so all three early returns (:283, :284, :287) are covered.
2. Close the same fault in the fallback at :260. An existing ledger.json that cannot be parsed, or is over the 8 MB limit of textOf, is read as empty today, so a good preparation re-stamps every asset. When the file exists but cannot be read, do not overwrite it; log it and say so in the summary.
3. Test that fails first, in tests/settings/game-prepare.test.ts: prepare once with `setup`, then make the clone (a) missing and (b) another repository's clone (`other`). Prepare with `round` and with `timer`, and expect the entry and each file's first/changed commits unchanged. Add a two-repository case where one is bad and the other still updates. Add a case that re-clones with `setup` after a missing preparation and expects `first` to be the original commit. In tests/settings/progress-agreement.test.ts, assert that a done asset of the not-ready repository is not reported.
4. Optional and separate: the file is rewritten and staged on every timer run because `repos[folder].at` is the preparation time. Writing only when a commit or file changed would stop that churn, but it is not the cause of this bug.

No guard change is needed. Making the missing-repository line stop a round would be a product decision and is not part of this fix.

### 2. "Ready" on the Director page covers only the clone and its config; the two last setup steps disappear when step 3 succeeds

- area: memory-repo · severity: medium · kind: human-gap · effort: medium
- scenario: A creator on a fresh checkout follows the card: creates the repository, enters the token, presses "เตรียม repo memory". The steps list vanishes before steps 4 and 5 are read, and the top card says ready. They order a round. `cd repos/memory` and `git pull` pass, the whole round is read and written (quota spent), then `git add` is refused by the guard at step 5 or 7 and the round stops. The page still says ready, and the instruction that would fix it is no longer on the page. docs/PRODUCTION-CHECK.md:140 (G2) says the rules and the token reach the bot only at a restart; the page does not say so once ready.
- evidence: settings-app/lib/memory.ts memoryStatus:97 `ready = cloned && rec?.repo === repo && rec?.config === sha256(config)`. web/src/app/features/director/progress-cards.ts:98 `@if (!m.ready) { <ol class="steps">`: the list holding step 4 (add Bash(git add:*), Bash(git commit:*), Bash(git push) on the permissions page) and step 5 (restart the bot) from core/i18n/director.ts:9 is hidden as soon as the button of step 3 makes ready true; the toast is only `เตรียม repo memory แล้ว`. director-ready.ts:20 pushes a line only for `!m.ready`, so the top card then says `พร้อมแล้ว: สั่ง /progress-record ในห้องที่บอตอยู่ได้เลย` (director.ts:35), also when `m.token === false` (the warning is only in the card below, progress-cards.ts:97). Nothing in settings-app/lib reads the bot's rules for these three commands (grep for `git add` finds none). The committed bot/.claude/settings.json has none of them: on this PC they exist only as an uncommitted change (git diff). guard.ts checkShell:672 refuses a command that is in no rule. tests/settings/progress-steps.test.ts:44-46 adds them itself (`OWNER_ADDS`, said openly in its comment), so no test can notice them missing.
- why it is real (the skeptic): Confirmed from the files; I could not refute it. Two parts of the scenario are narrower than claimed.

What holds:
- settings-app/lib/memory.ts:97: `ready = cloned && rec?.repo === repo && rec?.config === sha256(config)`. It covers only the clone and its config.
- settings-app/web/src/app/features/director/progress-cards.ts:98: the steps list sits inside `@if (!m.ready)`. The comment at :79-80 says this is intended: "The steps show only until it is ready".
- settings-app/web/src/app/core/i18n/director.ts:9: step 3 is the button that makes `ready` true; step 4 (add the rules) and step 5 (restart) come after it in the same list, so they vanish when step 3 succeeds. The toast is only `done` (director.ts:10, progress-cards.ts:126).
- director-ready.ts:21 has a memory line only for `!m.ready`; with no lines the card says `readyAll` (director.ts:35). The help text when ready even says the bot can use git and gh there (director.ts:6).
- Nothing in the app checks the rules: `Bash(git` appears in settings-app/lib only at store.ts:428, the read-only preset. progress-app.ts:16-26 (whoCanRecord) checks a role's groups, not the bot's rules.
- The committed bot/.claude/settings.json has no add/commit/push; they exist only in the uncommitted working copy (git diff; docs/HANDOFF-progress-settings.md:43 says so openly).
- tests/settings/progress-steps.test.ts:44-46 adds the three rules itself, and tests/settings/director-ready.test.ts:6,13 treats `ready: true` as "no line at all". No test can […]
- root-cause fix (the skeptic): The proposed fix addresses the cause, not the wording. Tightened:

1. One shared constant for what a round needs from the bot's rules (`Bash(git add:*)`, `Bash(git commit:*)`, `Bash(git push)`), in settings-app/lib. Step 4's text in core/i18n/director.ts, `OWNER_ADDS` in tests/settings/progress-steps.test.ts, and the new check all use it, so the three cannot drift.

2. In lib/progress-app.ts progressState, add to `setup` what the app can already know:
   - which of those rules are missing from allow+ask of the settings.json of the workspace in use (the same file and lists guard.ts:580-581 reads);
   - whether the memory token is present;
   - whether the bot has been started since the token was saved (the app already has the bot run's `since`, contract/app.ts:46). If the token file's time cannot be read safely, say "restart needed" until the first bot start after setupMemory's record time (`rec.at`).

3. director-ready.ts: one line per item (`rules-missing` with the rule names and a link to the permissions page, `memory-token`, `restart`). `rules-missing` and `restart` are blocking, so the card cannot say `readyAll` while either stands.

4. progress-cards.ts: stop tying the whole list to `m.ready`. Show steps 4 and 5 until their own conditions are true, or drop them from the list and let the readiness lines carry them.

5. Tests that fail first:
   - tests/settings/director-ready.test.ts: memory ready but rules absent must give a blocking line. Today's "everything ready: no line at all" passes without that behaviour.
   - tests/settings/progress-app.test.ts: a workspace settings.json without the three rules reports them missing; with them in `ask` or `allow` it reports none.
   - Keep `OWNER_ADDS` in progress-steps.test.ts, but import it from the shared constant.

Showing the missing rules touches neither the guard nor access. If the app were to add the rules itself, that would be a change of access and needs the owner's decision.

### 3. The app takes a round as over when its report is built, before the commit and the push; a pull that is not followed by a built report blocks reading for 45 minutes

- area: memory-repo · severity: medium · kind: logic · effort: medium
- scenario: (a) The owner orders a round; the lead pulls (the app starts its 45-minute window and reads the forum); the worker call is refused or the worker stops. The bot says to change the model and order again. The owner does so three minutes later. The new pull is ignored (`roundRunning`), the only rooms file is older than the new order, so the round records with "listed rooms were not read" and the forum posts are left out, and one of the day's rounds is used. Nothing tells the owner to wait 45 minutes. (b) A push is refused because someone pushed first; the steps' `git pull` comes after onBuilt, so the app starts a new "round": it reads the rooms and pulls the game for nobody, and holds the next real order within 45 minutes in the same way.
- evidence: settings-app/lib/progress-hooks.ts onPull:50-53 returns when `roundRunning`, else sets `started`, prepares and reads the rooms; onBuilt:55-58 is the only place `started` is deleted; ROUND_MS:15 is 45 minutes. progress-files.ts look:311 calls onBuilt a second or two after the data files are written, which is before the lead's `git add`, `git commit`, `git push` (bot/.claude/progress-record.md step 7, lines 124-131). The steps then make any reading older than the order unusable: step 3, line 107 `Its readAt must be later than the time of the message that started this round. Missing or older: ... write in unread that the listed rooms were not read this round`. The stop message itself tells the person to order again: line 67 `ตั้ง "โมเดลที่ใช้บันทึก" เป็น "ตามบอต" ... แล้วสั่งใหม่`.
- why it is real (the skeptic): I tried to refute it and could not: both sequences follow from the code. No test was run; the existing tests passing proves nothing here.

(a) Stop, then order again.
- settings-app/lib/progress-hooks.ts:50 ignores every pull while `roundRunning`. `started` is cleared only in `onBuilt` (:56) or after 45 minutes (:15, :38); `resetRounds` (:39) is used by tests only.
- The lead pulls before it calls the worker (bot/.claude/progress-record.md:40, :98), so a refused or failed worker leaves the window open.
- The stop message tells the person to order again at once (:67). That pull is ignored.
- The rooms file from the first pull is older than the new order, and step 3 (:107) makes it unusable: "write in unread that the listed rooms were not read this round".
- After 20 minutes the file is deleted anyway (progress-rooms.ts:30, hooks :61), so the result is the same for the rest of the 45 minutes.
- The timer pull of the game is held for the same window (hooks :63).

(b) Push retried.
- settings-app/lib/progress-files.ts:311 calls `onBuilt` when the report is built. Step 7 has the worker read `state: built` before the lead commits and pushes (:124-130), and the retry `git pull` comes after that (:131).
- So the retry pull finds `started` deleted and starts a reading and a game pull for nobody, then holds the next order for up to 45 minutes.
- Nothing else in the app pulls the memory clone; FETCH_HEAD at progress-files.ts:303 is the only signal.

A test that does not prove its name.
 […]
- root-cause fix (the skeptic): The proposed fix goes in the right direction and is not a symptom patch, but it has one hole. Rewording line 67 or telling people to wait 45 minutes would be a symptom patch.

Root cause: the app decides from one ambiguous signal (FETCH_HEAD changed) plus a 45-minute guess, and it ends the round at the build although the steps still commit, push and possibly pull after it.

Fix, in settings-app/lib/progress-hooks.ts and progress-files.ts only (no guard change, no change to the steps):

1. Replace the single `started` time with a state per workspace: when the round's pull came, whether a data file has changed since, the round built, and whether its one retry pull was seen. The tick already computes `data` (progress-files.ts:301); pass it to the hooks as a new `onData`.

2. `onPull` when not waiting:
   - No round marked, or a round marked with nothing written since its pull: this is an order's pull. Start again: prepare and read the rooms.
   - A round marked with data written, the memory clone ahead of its upstream, and that round's retry not yet seen: this is the push retry. Keep the reading and mark the retry seen. The check is a local `git rev-parse HEAD @{u}` through the helper style of memory.ts:53, with no network.
   - Anything else is a new round.

3. `onBuilt` still calls `commitRead` and `dropRoomsFile`, but keeps the round marked until the clone equals its upstream. `ROUND_MS` stays only as the last fallback for holding the timer pull, and no longer gates `onPull`.

The hole in the proposed fix: "keep `started` until pushed" alone still blocks the next order for 45 minutes when the push is never done (step 7, :132). The steps allow exactly one retry pull (:131), so the app should ignore at most one pull per built round.

Starting again on a pull with nothing written is safe:
- The bot is one session, so a new order's pull cannot interleave with a running turn.
- Readings are identified by `readId` and unused ones are dropped (progress-rooms.ts:45, :315-319 already expect a second reading in a round).
- A second preparation keeps the copy before it (`KEEP_COPIES = 2`, game-prepare.ts:35, :196-201).

Tests that fail first, in tests/settings/progress-hooks.test.ts:
- pull, nothing written, pull three minutes later: two preparations and two readings.
- pull, data, built, pull with the clone ahead: nothing new; then a pull with the clone level: a new round.
- pull, data, built, the retry pull, push never done, pull: a new round.
- Rename or rewrite t […]

### 4. The hooks test named for the retried push does not run the order in which a retried push happens

- area: memory-repo · severity: medium · kind: weak-test · effort: medium
- scenario: A reader of the test list or of the comment believes the push-retry pull reads nothing again. In the running app it prepares the game and reads the rooms again and opens a 45-minute window (finding above). The test passes without the behaviour its name states.
- evidence: tests/settings/progress-hooks.test.ts:42 `a second pull while the round runs (the push retried, someone's own pull) reads nothing again` calls onPull, moves the clock 10 minutes, calls onPull again, and never calls onBuilt between them. In the real order the report is built before the push (progress-files.ts look:311), and the same file's test at :57 proves the opposite outcome for that order: `once its report is built ... the next pull is a new round`, expecting `['prepare round', 'rooms', 'settings']`. The comment in progress-hooks.ts:48-49 repeats the claim (`a push that is retried ... the round keeps what it read`).
- why it is real (the skeptic): Could not refute it; one part of the claim is narrowed.

What I read:
- settings-app/lib/progress-hooks.ts:55-56: onBuilt deletes the round's start time. :50: onPull returns early only while waiting or roundRunning. So after a build, the next pull is treated as a new round: :51-53 sets a new 45-minute window, prepares the game and reads the rooms.
- settings-app/lib/progress-files.ts:311 fires onBuilt when the report is built; :320 fires onPull on any FETCH_HEAD change.
- bot/.claude/progress-record.md:124-131: the bot writes the data files, the app builds the report, the bot reads .claude/progress-report.md, and only then commits and pushes. Line 131: push refused, `git pull` once, push again. In a normal round the retry pull therefore comes after onBuilt.
- tests/settings/progress-hooks.test.ts:42-50 is named "(the push retried, someone's own pull) reads nothing again" but runs onPull, +10 min, onPull with no onBuilt between. :57-68 runs onPull, onBuilt, onPull and expects ['prepare round','rooms','settings'], the opposite outcome for the order a retried push really has.
- I ran `bun test tests/settings/progress-hooks.test.ts`: 8 pass, 0 fail. Both tests pass today.
- No other test drives that order as a retry: in tests/settings/progress-files.test.ts:263-330 the tick tests use onBuilt and onPull separately.
- The wanted outcome is already decided. docs/ADR-015-game-repo-for-progress.md:13 (decision 3) says the app does not pull again while a round has not ended, and cites  […]
- root-cause fix (the skeptic): The proposed fix is test-only and cannot stand alone. With today's HookDeps a retry pull and the next round's pull are the same call sequence (onPull, onBuilt, onPull), so the new test and the one at :57 cannot both pass unless :57 is edited to fit, which is the adjusted-test pattern.

Root cause: one signal (FETCH_HEAD) stands for two events, and the round is closed at the build while its own steps still pull after it (progress-record.md:131).

Fix in the app, with no change to the bot's steps or the guard:
1. Split "recorded" from "ended" in settings-app/lib/progress-hooks.ts. onBuilt keeps commitRead and dropRoomsFile, but instead of only deleting the start time it notes when the build happened.
2. Add a HookDeps field, for example `pushed: (home) => boolean`: true when the memory clone's HEAD is on its upstream (nothing unpushed). The default reads the clone's git state; a test can drive it.
3. In onPull, also return early when the build was within a short closing window and `pushed` is false. That pull is the same round's retry: no prepare, no rooms, no new 45-minute window.
4. Correct the header comment at :4 and the comment at :48-49 to say this.

Tests that fail first on today's code, in tests/settings/progress-hooks.test.ts:
- onPull, onBuilt, onPull with pushed=false: one 'prepare round', one 'rooms', and a later onMinute on the timer minute still pulls (the retry opened no window).
- onPull, onBuilt, onPull with pushed=true: a new round. This is :57, with its expectation unchanged.
- onPull, onBuilt, clock past the closing window, pushed=false (progress-record.md:132, built but never pushed), onPull: still reads.
- Rename :42 to what it runs: a pull while the round's report is not built yet.

A clock-only window fails the second case and "clone ahead of upstream" alone fails the third; the fix needs both.

### 5. A round that was recorded but not pushed has no way back except a whole new round, and nothing a person sees says it is unpushed

- area: memory-repo · severity: medium · kind: missing-case · effort: medium · needs the owner
- scenario: The network drops at the end of round 7. The bot says it is saved on this PC but not on GitHub. The owner opens the Director page: round 7, built, green. A member types /status: round 7, with a link to a STATUS.md on GitHub that is still round 6. To get round 7 up, the owner must order round 8 (more quota, one more of the day's rounds; if the day's rounds are used up, step 1 refuses until tomorrow). If the pull of a later round clashes, the steps hand the clone to "a person", who has no written procedure, and whose own terminal in that clone has no credential.
- evidence: bot/.claude/progress-record.md step 7, line 132: `Push not done: report "บันทึกในเครื่องแล้ว แต่ยังไม่ขึ้น GitHub" with the reason`; no step on a later message runs `git push` alone, and step 1 starts round N+1 from the local status.json. settings-app/lib/progress-app.ts:59 ProgressStateAnswer has no field for the clone being ahead or behind; the state card shows `สร้างรายงานแล้ว · รอบที่ N` from the local report file. lib/memory.ts progressView:84-87 answers /status from the local clone while its link is lib/progress.ts deepLink:176 on GitHub. Step 2, line 98: `A pull that clashes with what is in the clone needs a person to look at the clone`, and a grep of docs/ (outside archive) finds no instruction for that person. lib/memory.ts:38 and :124: the clone's only credential helper answers from GH_TOKEN, which only the bot's process is given (discord-bot.ps1:776-777). No test and no dry-run scenario runs a failed push or pull (grep of tests/ finds only the wording check at progress-steps.test.ts:172).
- why it is real (the skeptic): Could not refute the core; the title is overstated in one place.

CONFIRMED from the files:
- C:\Discord Project\bot\.claude\progress-record.md:132 is the whole handling of a failed push: say "บันทึกในเครื่องแล้ว แต่ยังไม่ขึ้น GitHub" with the reason. Step 1 (:92-96) has no branch for a clone that holds an unpushed round; it takes round N+1 from the local status.json. The allowed commands (:77-86) have no `git status`, so the bot cannot even see that the clone is ahead.
- C:\Discord Project\settings-app\lib\progress-app.ts:59 and :84-89: the Director state is read from the local report file only (built / round N). No field about the remote. The page wording (settings-app\web\src\app\core\i18n\director.ts:21-22) is "สร้างรายงานแล้ว · รอบที่ N"; a grep of features/director finds nothing about GitHub or push.
- C:\Discord Project\settings-app\lib\memory.ts:84-88 answers /status from the working tree, while the card's link is settings-app\lib\progress.ts:176 (GitHub blob/main). So /status can say round N with a link that shows round N-1. This half is not new: the earlier review wrote it as L3 (docs\review\progress-record-2026-11-14\app-core.md:67) and the code is unchanged.
- Step 2 (:98) hands a clashed clone to "a person"; a grep of docs\LOCAL-RUN.md, PRODUCTION-CHECK.md, PEOPLE.md and HANDOFF.md finds no procedure (only PRODUCTION-CHECK.md:142, a first-time push test). The clone's only credential helper answers from GH_TOKEN (memory.ts:38, :124-125), so a person's own terminal […]
- root-cause fix (the skeptic): The proposed fix is not a symptom patch, but it has a gap: the bot cannot see "ahead" (no `git status` among the allowed commands), so a rule in step 1 alone cannot work. The root cause is that "recorded on this PC" and "on GitHub" are one state everywhere in the system. Fix it as one contract shared by the app, the steps and the page:

1. The app computes it. In the once-a-second look (progress-files.ts), compare the clone's branch ref with refs/remotes/origin/<branch>, read from the .git files the way lib/git-head.ts already does (never through git). Name the field honestly, for example `memory.pushed: true | false | null`: unequal refs mean "differs from the last contact with GitHub", not specifically ahead.
2. One field, three readers:
   - the settings file the bot already reads at step 1, beside `today.left` and `question.expired`;
   - `ProgressStateAnswer` (progress-app.ts:59), so the Director readiness card says "รอบที่ N ยังไม่ขึ้น GitHub" with what to do;
   - `StatusView` / `statusCard` (progress.ts), so /status says the same next to its GitHub link. This also closes the earlier L3.
3. The steps. Step 1 gets a branch for `pushed: false`: `cd repos/memory`, `git push`, `cd ../..` before anything else, with no round counted; if it fails again, say why and stop. Step 7's "push not done" message names the next move ("สั่ง /progress-record อีกครั้ง บอตจะส่งขึ้นก่อน" or the page). Say also whether the page publish and step 8's summary still go out when the push failed; today that is unspecified.
4. The person's procedure for a clashed clone goes in docs/LOCAL-RUN.md (how to open the clone with the token, what never to touch in .git/config, and pressing "เตรียม repo memory" afterwards), and the bot's stop message of step 2 names it.
5. Tests that fail first:
   - in safe mode (bare remote under test-remotes), commit in the clone without pushing and assert the field is false in the settings file, in progressState and on the status card; push, and assert it turns true;
   - a dry-run scenario where the remote refuses the push (for example a read-only bare remote), asserting the bot's message and that the next order pushes first without adding a row to today's count.
   The wording check at progress-steps.test.ts:176 stays, but it is not proof of behaviour.

No change to guard.ts or guard-rules.ts is needed: bare `git push` in the memory clone is already allowed.

### 6. Setup and "ready" never ask the remote: an empty repository, an expired token or a removed repository all show ready

- area: memory-repo · severity: medium · kind: missing-case · effort: medium
- scenario: (a) A creator makes the repository on GitHub and skips copying the template, or copies it later. Setup clones it and the page says ready. Every first round stops at step 2 with git's sentence above, which names no action. (b) A fine-grained token expires or is revoked. The page still says ready and token present; pressing "เตรียม repo memory" again answers `เตรียม repo memory แล้ว` without contacting GitHub; each round stops at the pull with git's own text. The person has to guess that the token is the cause, renew it, and restart the bot (the restart is said only by the token script and by the hidden step 5).
- evidence: settings-app/lib/memory.ts setupMemory:115-123 touches the network only when the folder does not exist (the clone); with a clone present it runs `git config` only, then records ready (:135-139). memoryStatus:98 `token` is the file's shape (tokenEnv:26-31), never its validity. No `ls-remote` anywhere in settings-app/lib. Tried on a throwaway bare repository in the scratchpad (git 2.56 on this PC): a clone of an empty remote succeeds, and the steps' first command there, plain `git pull`, prints `Your configuration specifies to merge with the ref 'refs/heads/main' from the remote, but no such ref was fetched.` and exits 1; step 2, line 98 says `If the pull fails, stop the whole round`. The card's step 1 (core/i18n/director.ts:9) asks for a repository made from the template; worker-kit/memory-repo/README.md has the person copy the files by hand.
- why it is real (the skeptic): I could not refute it; every cited fact holds.

What I read:
- settings-app/lib/memory.ts:115-123: the only contact with the remote is the clone, and only when the folder does not exist. With a clone present, setup reads `remote.origin.url` from the local config (:121), writes config (:124-134) and records ready (:135-139).
- memory.ts:97: `ready` is "clone exists + record names this repo + .git/config hash matches". Nothing about the remote.
- memory.ts:26-31 and :98: `token` is true when the file matches the shape `github_pat_...`; validity is never asked.
- No `ls-remote` anywhere under settings-app or tests (grep). The game side does pull and report a failure (game-repos.ts:253, readiness line `repos-failing`), so the case was handled for the game and left out for the memory.
- settings-app/web/src/app/features/director/director-ready.ts:21: the readiness card's only memory line is `!m.ready`. A missing memory token (`m.token === false`) is not a readiness line either.
- progress-cards.ts:98: the five steps (including "restart the bot") show only while not ready; :126 pressing setup again answers "เตรียม repo memory แล้ว".
- discord-bot.ps1:444: GitHub is asked about the token only on the day it is typed; :776-777 the bot gets GH_TOKEN only at start.
- bot/.claude/progress-record.md:98: "If the pull fails, stop the whole round and say why". Neither that file nor bot/CLAUDE.md names the token script, the template or a restart (grep: only "never copy a token"), so the perso […]
- root-cause fix (the skeptic): The proposed fix points the right way (a code check, not a reworded sentence) but is incomplete in five places.

1. Ask with `git ls-remote --heads origin`, never `fetch` or `pull`. settings-app/lib/progress-files.ts:303 and :320 treat a change of `.git/FETCH_HEAD` as "the bot pulled" and start a round (game pull, room reading). A fetch from the app would trigger a false round.

2. Keep it out of `memoryStatus()`. `progressView()` (memory.ts:85-88) calls it for the `/status` slash command, which must answer from local files in time. Make a separate async function in memory.ts (for example `checkMemoryRemote()`), with a short timeout and a kept answer with `checkedAt`, called by `setupMemory()` and by the route the readiness card loads (routes/workspaces.ts:65), not on every once-a-second look.

3. A new field and a new readiness line, not `ready: false`. The existing not-ready text (i18n/director.ts:7, :39) tells the person to press setup again, which is the wrong action here. Add to MemoryStatus something like `remote: 'ok' | 'empty' | 'refused' | 'unreachable' | null` plus git's reason, and in director-ready.ts a blocking line per case with its action: empty = copy the template and push; refused = run setup-memory-token.cmd then restart the bot; unreachable = no network or repository removed or renamed. While at it, make `m.token === false` a blocking readiness line too; today it is only a notice on the memory card.

4. The app's check uses the token in the file; the bot uses the token it was given at start (discord-bot.ps1:776-777). After a renewal without a restart the page would turn green and the round would still fail. Add a "restart needed" signal: the token file is newer than the bot's start time (the pid file the start writes), shown as a blocking line.

5. Tests that fail first:
- tests/settings/memory.test.ts: (a) a bare remote with no commit: setup succeeds, the check answers `empty`, and `.git/FETCH_HEAD` is unchanged; (b) the bare remote deleted after setup: the check answers `unreachable` while `ready` stays true.
- tests/settings/director-ready.test.ts: each new remote state gives its blocking line; `ok` gives none.

Not covered by `ls-remote`: a token that can read but not write passes the pull and fails at the push at the end of the round. The token script only does GET /repos (discord-bot.ps1:444). Whether a push dry run proves write access on GitHub I could not verify without network, so treat that as a separate open point.

Optional a […]

### 7. Anyone may answer the bot's questions according to the steps, but an answer from someone without the git group stops the round, and neither the question nor the page says who can answer

- area: memory-repo · severity: medium · kind: needs-owner-decision · effort: medium · needs the owner
- scenario: The bot asks "hero เป็น asset ชนิดไหน". The artist who drew it, the person who knows, answers in the room. The answer turn's first command `cd repos/memory` is refused for that sender; by the rules the round stops and the bot reports a refused command to an artist. The round stays waiting until a person with the git group answers, and nothing on Discord or on the page told anyone that.
- evidence: bot/.claude/progress-record.md line 10: `Answer your questions: anyone whose message reaches you in the room where you asked`; step 2, line 98: the pull is `the lead's, in every mode of a round: answers and a close pull too`. settings-app/hooks/guard.ts checkProjectCommand:890-897 passes `cd repos/memory` only when the sender's grant has git.projects or gh.projects; otherwise it falls to checkShell:672, where no rule names `cd`. tests/settings/progress-steps.test.ts:113-116 proves it for a sender with no role. bot/CLAUDE.md says the opposite of the steps: `Senders missing from roles.json get no action`. The page: lib/progress-app.ts whoCanRecord:16 counts only roles that can order; the waiting line (core/i18n/director.ts:46) says `ตอบคำถามของบอตในห้องก่อน` with no word on who. The kept run's question (test-out/reply-3.md) names no one. Already recorded as D5 (docs/review/progress-record-2026-11-14/REPORT.md; ADR-015 build row 2: not fixed, cause in the parked guard).
- why it is real (the skeptic): I could not refute it; the files confirm it, with three corrections.

CONFIRMED
- Steps say anyone may answer: C:\Discord Project\bot\.claude\progress-record.md:10 ("anyone whose message reaches you in the room where you asked"), and :98 makes the pull the first shell command of every mode, answers included. :22 says a refused command stops the round.
- The guard takes the rights of a turn from the sender of that turn only: C:\Discord Project\settings-app\hooks\guard.ts:475 (grantFor(sendersOfTurn(...))), :341-344 (anyone without an entry = NO_GRANT). Nothing in the guard knows a round is waiting or who ordered it.
- `cd repos/memory` passes only through checkProjectCommand, which returns false at once without git.projects or gh.projects (guard.ts:885-888, the cd branch at :894-897). It then falls to checkShell (:663-675), where the owner's allow list must name the command; bot\.claude\settings.json has git rules only (lines 18-28), no cd. tests\settings\progress-steps.test.ts:104 pins that the two cd forms are not on the allow list, and :107-110 proves the refusal for a sender with no role (the finding cites 113-116; the real lines are 107-110).
- The default roles make this the normal case, not an edge: tests\settings\progress-app.test.ts:139 shows with built-in roles only Admin can order and Owner and Dev lack git.projects. docs\PEOPLE.md:12 says the second developer's Owner role has not unlocked git. So today the only person whose answer works is the creator.
- The owner' […]
- root-cause fix (the skeptic): The proposed fix is half a symptom patch: "one line under the question" and "one sentence so the two files agree" are rewording unless a shared contract and a failing test stand behind them. The owner must first pick one of two rules, because D7 in the hand-off (anyone who uses the bot in that room may answer) and the guard disagree:

A. Keep D7 (needs the parked guard reopened). The cause is that only the two `cd` calls are tied to git.projects while every memory git form in the clone already runs with no role. Root fix in guard.ts: let `cd` to exactly <bot>/repos/memory and back to <bot> pass for any sender the guard can identify (the forms allowed inside stay limited by checkGit/MEMORY_GIT as today), or tie it to a waiting round. When tools are limited the answer turn also calls the project's subagent, which needs agents.type (guard.ts:624): the same decision has to cover that call. Test that fails first: in progress-steps.test.ts, a sender with a role but no git.projects runs the answer turn's whole command list (cd in, git pull, git add notes/..., git commit, git push, cd back) and each passes; the forbidden forms stay refused for that sender.

B. Limit answering to roles that can run the round (no guard change). Then make it one contract that code, steps and pages share:
1. lib/progress-app.ts: a function beside whoCanRecord that lists who can answer = roles holding git.projects (plus agents when tools are limited), whatever their commands; the app writes those role labels into .claude/progress-settings.json.
2. bot/.claude/progress-record.md line 10 and bot/CLAUDE.md line 9-10 say the same rule; the question message gets one fixed last line naming those roles, taken from the settings file (a format change, so the owner's word is needed, RULES 12).
3. The readiness card's waiting line and the "ใครสั่งได้" row show the same list.
4. Step 1, mode answers: an answer from someone outside that list is not started as a round turn; the bot replies in one line who can answer, instead of a guard refusal.
5. Tests that fail first: progress-steps.test.ts replaces the string check at :172 with a real one (a role without git.projects is refused `cd repos/memory`, and the steps' "Answer" line names that group, both read from the file); progress-app.test.ts for the new list; tests/progress-dry-run.ts gets a case where a second person without the group answers and the check is that the reply names who can answer and questions.md is unchanged.

Either way, add to doc […]

### 8. The asset ledger cannot be read back once any asset file is larger than 1,000,000 bytes: its history resets on every pull and the 'done means a file exists' check switches off without a word

- area: game-repo · severity: high · kind: bug · effort: small
- scenario: An artist pushes one music file, a .psd, a model or a large PNG over about 0.95 MB into assets/ (normal for a real game; the test repository only has small sprites). The app writes the ledger as usual. From then on: (1) every preparation (each round and every 15 minutes) fails to parse the ledger it wrote before, treats it as empty, and stamps every asset's `first` and `changed` with the current commit, so the version history the owner asked for ("เพื่อไว้เทียบ version asset") is gone and the file changes each time; (2) buildReport gets no ledger, so an asset the model marks `done` with no file in the repository is accepted and the report is built with that number. Nothing on the page, in the summary or in the report says the ledger is unreadable.
- evidence: settings-app/lib/progress.ts:20 `const Count = z.number().int().min(0).max(1_000_000)` and :103 `sha: Sha, size: Count` (the ledger's file size in bytes uses the counter type). I ran Ledger.safeParse on a ledger with one file of size 1000001: `false`, "Too big: expected number to be <=1000000"; size 1000000 passes. Writer does not validate: game-prepare.ts:265 `put(memory, LEDGER_FILE, JSON.stringify(ledger, null, 1))`. Reader 1: game-prepare.ts:260 `r?.success ? r.data : { v: 1 as const, repos: {} }`. Reader 2: progress-files.ts:211-215 returns null, and progress-report.ts:79 `if (d.assets && ledger) {` then skips the check. LIMITS.asset is 50 MB (game-prepare.ts:33) and the ledger also lists assets too big to copy. Every fixture is 33 bytes: tests/settings/game-prepare.test.ts:36-43 and the kept run's notes/assets/ledger.json (`"size": 33` on every file).
- why it is real (the skeptic): I tried to refute it and could not; every cited line holds in the files as they are now.

1. Schema: settings-app/lib/progress.ts:20 `const Count = z.number().int().min(0).max(1_000_000)` and progress.ts:103 `sha: Sha, size: Count` inside `Ledger` (progress.ts:96-108). Count is the counter type used for messages, rooms and asset counts; here it bounds a file size in bytes.

2. The size really is bytes from git, uncapped: game-repos.ts:274-280 `git ls-tree -r -l` -> `size: Number(m[4])`. In prepareOne (game-prepare.ts:296-298) `assets = entries.filter(e => e.kind === 'asset')` is taken from ALL classified entries, before any size limit, so even files over the 50 MB copy limit (LIMITS.asset, game-prepare.ts:33; skip at game-prepare.ts:146) go into the ledger with their true size. ledgerOf (game-prepare.ts:208-221) writes `size: a.size` as is.

3. Writer does not validate: game-prepare.ts:265 `put(memory, LEDGER_FILE, JSON.stringify(ledger, null, 1) + '\n')`. Nothing parses `ledger` against `Ledger` first.

4. Reader 1 fails silently: game-prepare.ts:260 `return r?.success ? r.data : { v: 1 as const, repos: {} }` - no devlog, no note. With an empty prevLedger, ledgerOf line 216-217 sets `first` and `changed` of EVERY asset of EVERY repository to the current commit, on every preparation.

5. Reader 2 fails silently: progress-files.ts:212-216 returns null on a failed safeParse; progress-files.ts:239 hands that to `disagreements`; progress-report.ts:108 `if (d.assets && ledger) {`  […]
- root-cause fix (the skeptic): The proposed fix is mostly a root-cause fix, not a symptom patch, but raising the number alone would be: the real cause is that the writer and the two readers do not share one contract, and both readers treat "cannot read" as "there is none". Do all four parts, test first:

1. Tests that fail first (tests/settings/game-prepare.test.ts): (a) a repository with an asset of 1,000,001 bytes or more (e.g. assets/music/theme.ogg), prepare twice with a push in between, assert `first.commit` is the first commit and `changed.commit` is unchanged for the untouched file - today the `ledger()` helper at line 121 (Ledger.parse) already throws on it; (b) a general round-trip assertion: whatever prepareGame wrote parses with Ledger. In the report tests (progress-files.test.ts, through buildReport, not only the pure function): a ledger holding a >1 MB file still refuses a `done` item whose file is absent; and a ledger file that exists but does not parse yields a named problem, not a built report. Keep progress-agreement.test.ts:98 for the true "no repository listed" case only.

2. Schema (progress.ts:103): give `size` its own type for bytes, e.g. `const Bytes = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)`; do not reuse Count. Leave image width/height on Count.

3. Writer (game-prepare.ts:262-265): build the ledger through the schema before `put`. Validate per file entry so one odd entry (e.g. a path over the 400-character key limit at progress.ts:102, the same class of fault) is dropped and named in `skipped`/devlog instead of voiding the whole ledger; if the whole object still fails, do not write it, keep the previous file, and devlog.warn.

4. Readers: make "absent" and "unreadable" different results. In prepareGame (game-prepare.ts:260) an existing ledger that does not parse must be a devlog.warn plus a `note` on the summary/Director page, and the old file must not be silently replaced by one with reset history (salvage entries that parse one by one, or keep first/changed from the last good version). In progress-files.ts:212-216 return a three-state result (none / unreadable / ok); when game repositories are listed and the ledger is unreadable or missing, buildReport adds a problem line that says the asset check could not be made, rather than passing null into disagreements (progress-report.ts:108).

Optional and stronger, worth weighing: both readers and the writer are the same app process, yet they exchange the ledger through a file inside repos/memory that t […]

### 9. After a round that stops without recording, the next order within 45 minutes gets no rooms reading, no game pull and no timer pull, although the bot's own stop message says to order again

- area: game-repo · severity: medium · kind: logic · effort: medium
- scenario: A person orders /progress-record. The lead pulls the memory (the app marks a round as started), then the worker call is refused, or a tool is missing, or the session is interrupted. The bot says the round stopped and to change the setting and order again. The person does so five minutes later. The bot pulls; the app sees 'a round is running' and reads nothing: the rooms file is from before this message (or already removed), so the round records with every listed room and forum under 'อ่านไม่ครบ', compares with the game summary from the first try, and nobody is told that waiting 45 minutes would fix it. Ordering a third time inside the window gives the same result. The same happens after any other pull of the memory by the bot inside the window, and after a round that gave up building the report after three tries (onBuilt never fires).
- evidence: settings-app/lib/progress-hooks.ts:50 `if (d.waiting(home) || roundRunning(home, d.now())) return` (before prepare and readRooms); :38 roundRunning is true for ROUND_MS (45 min, :15) after any pull; `started.delete(home)` happens only in onBuilt (:56). The lead pulls before it calls the worker (progress-record.md: 'The lead calls the Agent tool once for a message, after the pull') and on a refused or failed worker replies (line 67) `ตั้ง "โมเดลที่ใช้บันทึก" เป็น "ตามบอต" ที่หน้า Director ของแอปตั้งค่า แล้วสั่งใหม่`. Step 3 (line 107): the rooms file's readAt 'must be later than the time of the message that started this round. Missing or older: ... write in `unread` that the listed rooms were not read this round, and go on'. The rooms file is also removed after 20 minutes (progress-rooms.ts:30 KEEP_MS, :368). The test locks the behaviour in: tests/settings/progress-hooks.test.ts:42 'a second pull while the round runs (the push retried, someone's own pull) reads nothing again' cannot tell a retried push from a new order.
- why it is real (the skeptic): I tried to refute it and could not; the core is confirmed, but two parts are overstated.

CONFIRMED
- settings-app/lib/progress-hooks.ts:50 returns before prepare and readRooms whenever `roundRunning` is true. :38 keeps that true for ROUND_MS (45 min, :15) after any pull. The only exit is `started.delete` in onBuilt (:56); nothing else clears it (grep: only the tests call resetRounds).
- settings-app/lib/progress-files.ts:303-320: the start signal is only "FETCH_HEAD changed", and onBuilt fires only when a report is built for a higher round (:311). A round that stops has no exit except the clock.
- bot/.claude/progress-record.md:40 has the lead call the worker "after the pull". :67 tells the person to change the Director setting "แล้วสั่งใหม่" when the Agent call is refused or a tool is missing. :98 "If the pull fails, stop the whole round" is a second way in: a pull that fetched and then clashed has already moved FETCH_HEAD.
- No other path reads again. The only callers are server.ts:786-787 (the hooks) and routes/workspaces.ts:82 (`prepareGame(home,'setup')`, game only, on the repository setup). Saving the Director setting does not read rooms.
- progress-record.md:107: a rooms file whose readAt is older than the order, or missing, means "the listed rooms were not read this round, and go on". progress-rooms.ts:30 and :364-368 remove the file after 20 minutes, so a re-order 20 to 45 minutes later finds none.
- The person is not told. roundRunning is used nowhere outside progr […]
- root-cause fix (the skeptic): The proposed fix is a real signal fix, not a rewording. It has two holes and one wrong safety claim.

ROOT CAUSE
The app keeps a round as one in-memory time with one way in (FETCH_HEAD changed) and one way out (a built report), with 45 minutes as the only other exit. The steps have at least five other exits: Agent refused, RESULT stop, a failed pull, not built after three tries, push not done. They also have a second pull (the push retry) that comes after the build.

FIX (code only: progress-files.ts, progress-hooks.ts, the test; no guard change, no change to the bot's steps)
1. look() (progress-files.ts:300-320) already computes `data` and `questions`. Hand them to the hooks as a new `onData(home)`. Also stamp the memory clone's HEAD (.git/logs/HEAD) and hand that over as `onCommit(home)`.
2. In progress-hooks.ts keep `{ startedAt, wrote }` per home instead of a bare time. onData sets `wrote`.
3. onPull:
   - waiting: return, as now.
   - a round is held and `wrote` is false: this is a new order, because the bot's steps pull only at step 2 and at the push retry. Start again: prepare and read rooms.
   - `wrote` is true and nothing is built or committed yet: return. This is the only window where "the round keeps what it read" is needed.
4. onBuilt ends the round, as now. onCommit after `wrote` also ends it without keeping the reading. This covers "gave up after three tries", which the proposed fix leaves blocked because data was written.
5. A pull that comes after a round ended must not hold the next order. Under rule 3 it cannot, because nothing is written after it. This closes the push-retry case above.
6. Keep ROUND_MS only as a last bound on the `wrote` window, never as the test for a new order.

THE WRONG SAFETY CLAIM
"A copy per commit never changes, so this is safe" is only half true. game-prepare.ts:197-201 keeps just the newest earlier copy (KEEP_COPIES = 2), and :265 rewrites the single ledger.json and the summary for the new commit. So reading again is safe only before the round writes anything, which is what rule 3 limits it to. Do not read again on every pull.

TESTS THAT MUST FAIL ON TODAY'S CODE
Replace progress-hooks.test.ts:42 with:
- pull, no data, pull 5 minutes later: prepare and rooms run twice.
- pull, built, pull (the push retry), pull 5 minutes later: the last one reads.
- pull, data written, not built, commit seen, pull: reads.
Must stay green: pull, data written, pull before build or commit: reads once.
Add one tick-level test in  […]

### 10. A listed repository that cannot be read for one preparation is dropped from the ledger: its history is lost and every asset recorded as done from it is then refused

- area: game-repo · severity: medium · kind: logic · effort: small
- scenario: The game's history is rewritten upstream. The card tells the owner to delete the clone folder and prepare again. The owner deletes it; a timer tick or a round runs before the click, or the click's own clone fails (network, expired token). The app writes a ledger with no entry for the game and stages it. A round in that state: every `done` asset with a `repo:` source is named as a problem, so the report is not built; the bot has three tries to 'put those fields right', and the only thing it can change is the asset states (done to wip, counts fall, negative differences are reported to people) or it goes on with no STATUS.md and no page. When the clone is back, every asset's `first` and `changed` start again at today's commit. The same follows from a changed .git/config (state other).
- evidence: settings-app/lib/game-prepare.ts:261 `const ledger: Ledger = { v: 1, repos: {} }`; prepareOne returns before the ledger line (:301) for a clone that is missing (:283), not ready (:284) or whose file list could not be read (:287); the ledger is written all the same at :264-266 (`if (existsSync(join(memory, '.git')) && synced.repos.length)`) and staged for the round's commit. progress-report.ts:84-85: `if (!files) out.push(`assets.json: items.${i} (${x.id}) อ้าง repo ${m[1]} ซึ่งไม่มีในทะเบียน asset`)`, a line that gives the bot no way to put it right. The app's own hint sends the owner there: game-repos.ts:172 `ลบโฟลเดอร์ clone แล้วกด "เตรียม repo ของเกม" ใหม่`. No test or mutation covers the ledger of a repository that is missing or not ready (tests/settings/game-prepare.test.ts:302-309 checks the summary only; tests/mutations/game-prepare.json has none).
- why it is real (the skeptic): Could not refute it; every step is in the files.

1. The ledger is rebuilt from nothing each preparation: settings-app/lib/game-prepare.ts:261 `const ledger: Ledger = { v: 1, repos: {} }`. prepareOne returns before the only line that adds an entry (:301) when the clone is missing (:283), not ready or has no HEAD (:284), or `git ls-tree` failed (:287). The file is then written and staged whenever at least one repository is listed (:264-266), so a listed repository in those states gets `repos: {}`. Only the `stale` state (pull failed, clone still there) keeps its entry.

2. It happens without a round: settings-app/lib/progress-hooks.ts:62-63 runs prepare(home,'timer') every `pullMinutes` (default 15, settings-app/lib/settings/schema/director.ts:91), and game-repos.ts:241 never clones on a timer or a round, so the state stays missing and the ledger is overwritten. A failed clone on the owner's own click (game-repos.ts:245-250, state still missing) wipes it in that same preparation.

3. The app's own advice leads there: game-repos.ts:172 (history rewritten: delete the clone folder and prepare again) and :155 (odd .git/config: delete the folder).

4. The report is then refused: progress-files.ts:212-215 reads the wiped ledger as a valid non-null ledger, and progress-report.ts:108-115 (`if (d.assets && ledger)`) emits "อ้าง repo X ซึ่งไม่มีในทะเบียน asset" for every `done` item with a `repo:` source. That line names no action, unlike its neighbour ("ใช้ wip หรือ planned"). bot/.cla […]
- root-cause fix (the skeptic): The proposed fix is the root-cause fix, not a symptom patch: the fault is that the ledger is rebuilt from nothing while the summary and the copy both survive an unreadable clone. It needs four things added to be complete.

1. In prepareGame (settings-app/lib/game-prepare.ts:261-263), after the loop, for each listed repository that prepareOne gave no entry, carry over `prevLedger.repos[folder]` unchanged, so its `commit` and `at` say how old it is. Carry it only when the previous entry's `repo` is the same repository (case-insensitive), so a different repository that maps to the same folder name does not inherit another game's files. The same guard belongs on `prev` at :300, which today takes the old files by folder name alone.

2. Say it in the summary: for a missing or not-ready repository whose ledger entry was carried, reposText should add a line such as `asset ledger: kept from commit <sha> of <at>`, so the round's risk line (progress-record.md:111) can name the version the numbers stand on. Keep the check at progress-report.ts:108-115 as it is; do not skip it for a repository that is not ok, which would let "done" pass unverified.

3. Give the remaining refusal an action. After the carry-over, "อ้าง repo X ซึ่งไม่มีในทะเบียน asset" (progress-report.ts:114) only fires for a wrong folder name or a repository never cloned; the line should say so and what to write (the folder the summary names, or wip/planned), like the line beside it.

4. Decide removal in one place. Today `&& synced.repos.length` (:264) leaves the whole ledger untouched when the last repository is taken off the list, while removing one of two drops its entry. The proposed test "removal from the list drops it" would pass for one case and fail for the other; pick one rule and test both.

Tests that must fail first, in tests/settings/game-prepare.test.ts: (a) ready, then the clone folder deleted, then prepareGame(home,'timer'): the entry is still there with the old commit, `at` and files; (b) cloned again after that: `first` and `changed` of an unchanged file are the old ones; (c) the same after a failed clone on 'setup' and after a changed .git/config; (d) a repository taken off the list is dropped, with one and with two listed; (e) a different repository under the same folder name does not inherit. Add a mutation to tests/mutations/game-prepare.json that removes the carry-over line, and one buildReport test: a done `repo:` asset while the clone is missing still builds the report.

No cha […]

### 11. The copy's limits are spent in path order, so a game with many or heavy assets leaves the documents out, and the page shows only the first 50 files left out

- area: game-repo · severity: medium · kind: missing-case · effort: medium
- scenario: The real game grows past 5,000 asset files, or its assets pass 300 MB (music, source art, models). Every file under docs/ comes after assets/ in the list. With the file limit reached, no document under docs/ is copied at all; with the byte limit reached, a document is copied only if it fits in the few bytes left. The owner's first rule for this feature is that the bot reads the documents ("repo game เราจะอ่านแค่ .doc"). The summary then says `counts: docs 0` and its 'not copied' list and the card's list both show the first 50 names, all assets; the documents that were dropped are in the part that is cut.
- evidence: settings-app/lib/game-prepare.ts:33 `LIMITS = { files: 5000, bytes: 300 * 1024 * 1024, ... }`; :145-148 one loop over `entries` with `if (files >= LIMITS.files || bytes + e.size > LIMITS.bytes) { skipped.push({ path: e.path, why: 'เกินเพดานของสำเนา' }); continue }`; `entries` keep the order of `git ls-tree -r` (:286-288, game-repos.ts:274), which is by path: `README.md`, then `assets/`, then `data/`, then `docs/`. Linked files count toward the bytes too (:163). What the page gets is cut: :243 and :269 `skipped: p.skipped.slice(0, 50)`, and the summary lists 50 (:349). No test names these limits: grep for LIMITS, 'เกินเพดาน' and 'ใหญ่เกิน' in tests/ finds nothing for game-prepare, and tests/mutations/game-prepare.json does not touch lines 147-148.
- why it is real (the skeptic): Could not refute; confirmed from the files, with two corrections and two additions.

Confirmed:
- settings-app/lib/game-prepare.ts:33 holds the fixed limits (5,000 files, 300 MB for one copy).
- :145-148 is one loop over `entries` in the order given; a file past either limit is pushed to `skipped` as 'เกินเพดานของสำเนา'.
- The order is git's: game-repos.ts:274 `ls-tree -r ... HEAD`, classified in place at game-prepare.ts:288 with no sort. With the default rules (game-files.ts:13: `docs/**`, `*.md`, `*.txt`, `assets/**`, `data/**`) every path under `assets/` and `data/` comes before `docs/`.
- Linked files spend the budget too (:162-164).
- No test drives the limits: tests/settings/game-prepare.test.ts (test names at lines 130-375) has none, and tests/mutations/game-prepare.json has no row for :147 or :148. Both lines can be deleted and every check still passes.
- Neither docs/ADR-015 nor docs/review/progress-record-2026-11-14/REPORT.md records the limits or their order as a decision, so this is not an accepted trade-off.

Corrections to the finding:
- "docs 0" is too strong. Root files starting with a capital letter (README.md) sort before `assets/` and are still copied; what is lost is `docs/**`. Under the byte limit a small document may still fit in what is left.
- The summary is not silent on the total: :350 prints "and N more". What it hides is the kind of the files left out.

Worse than claimed:
- The page shows a wrong number, not only a cut list. The list is cut to 50  […]
- root-cause fix (the skeptic): The proposed fix is a real fix in code, not a symptom patch, but it is incomplete. All changes are in settings-app/lib/game-prepare.ts unless named otherwise.

1. **Order by what the bot reads.** In `copyOf`, spend the limits on documents first, then game data, then assets (a stable sort of `entries` by kind before the loop at :145). Keep the limit values and do not add per-kind shares; either of those would be the owner's decision.

2. **Make the old copy be rebuilt.** A copy of the same commit under the same rules is reused as it stands (:134-136), so a copy already made without its documents would survive the fix. Bump the manifest version (:98, :103) so `manifestOf` returns null for old copies.

3. **Carry true totals, separate from the cut list.** Add to `Prepared` and `PreparedNote` the number left out in total and per kind (and per reason). Then:
   - `reposText` prints a line such as `not copied: docs N · assets N · data N` before the 50 names, and lists documents first.
   - progress-cards.ts:161 prints the total, not `p.skipped.length` of a list already cut at :243 and :269.

4. **Stop pointing at files that are not there.** At :340, a changed file that was skipped is marked `not copied: <why>` with no `read:` path.

5. **Tell the bot what to do with it.** One sentence in step 2 of bot/.claude/progress-record.md: when the summary says documents were not copied, say so in the round log and the report's risks. That file is being edited now; add it there once, backed by the summary line from item 3, not as wording alone.

6. **Tests that fail first.** `LIMITS` is a frozen export, so pass the limits into `copyOf`/`prepareGame` as a parameter with `LIMITS` as default. Then add:
   - a file limit of 2 with `assets/a.png`, `assets/b.png`, `docs/GDD.md`: the document is in the copy, an asset is left out, and the per-kind count says so;
   - the same for the byte limit;
   - 60 files left out: the summary and `preparedOf()` carry the true total;
   - a changed document that was skipped has no `read:` line;
   - mutation rows in tests/mutations/game-prepare.json for :147, :148 and the new sort.

### 12. A document the app could not give the bot is still listed as a file to read, the steps have no line for 'not copied', and a file of a kind the app does not read is never mentioned anywhere

- area: game-repo · severity: medium · kind: human-gap · effort: medium · needs the owner
- scenario: Someone replaces docs/Pitch.pptx with a 25 MB deck (over the 20 MB limit), or saves the design document with a password, or with a damaged file. The next summary lists it under 'changed since the round before' with `read: docs/Pitch.pptx`, a file that is not in the copy. The worker either fails to open it and may stop the round, or goes on; in neither case does anything tell it to say so to people, so the round's report compares chat with the old design and nobody in Discord learns the new document was never read. The same silence, with not even a line on the Director page, covers docs/balance.xlsx or an old .doc: the owner's rule `docs/**` matches it, the app drops it, and no list names it.
- evidence: settings-app/lib/game-prepare.ts:296 builds `changes` from git's diff with no check against `skipped`; :340 `read: ${one(p.files.find(f => f.path === c.path)?.read ?? c.path, 300)}` falls back to the path itself for a file that is not in the copy. The test's name claims more than it checks: tests/settings/game-prepare.test.ts:180 '...says again what was not copied, and names no file that is not there' asserts only `again.files` (:188), the first-read list. bot/.claude/progress-record.md never mentions the summary's `not copied:` list (grep: no match); step 2 (line 99) says to read 'the ones it lists as changed', and line 61 gives a worker `RESULT stop <N>: <why>` for 'a file that cannot be read'. Files of other kinds never reach `skipped`: game-prepare.ts:288 keeps only what classify accepts, and game-files.ts:18 and :29 allow md, txt, pdf, docx, pptx and json, csv.
- why it is real (the skeptic): I tried to refute it and could not refute the core; one of its three claims is overstated.

CONFIRMED (core): a document the app did not copy is still printed as a file to read.
- settings-app/lib/game-prepare.ts:296 builds `changes` from git's diff filtered only by kind (classify); it is never checked against `skipped`.
- :302-308 builds `files` from `copied` (entries minus skipped), so a skipped file is not in `files`.
- :340 prints `read: ${p.files.find(f => f.path === c.path)?.read ?? c.path}`: for a skipped file the find misses and the line falls back to the path itself. The kept run shows `read:` is printed even when it equals the path (bot/data/progress-dry-15792/root/bot/.claude/progress-repos.md:16 `- A asset assets/monsters/golem.png · read: assets/monsters/golem.png`), so a not-copied file's line looks exactly like a copied one. For a .docx/.pptx neither `docs/X.pptx` nor `docs/X.pptx.txt` is in the copy.
- Ways a document gets skipped, all read: over 20 MB (:147, LIMITS.doc :33), damaged Office file (:173; the test uses 'not a zip'), saved with a password or an old OLE file (settings-app/lib/office-text.ts:62), copy ceiling of 5000 files / 300 MB (:148).
- bot/.claude/progress-record.md never names the summary's `not copied:` list (searched; step 2 at line 99 describes state, commit, copy and changes only, and says to read "the ones it lists as changed (A or M)"). Nothing else carries it to people: settings-app/lib/progress-files.ts, progress-report.ts, progress-h […]
- root-cause fix (the skeptic): The proposed fix is half right. Its code part (keep a not-copied file out of the `read:` lines) is the real cause. Its "one line in step 2 or 4 telling the bot to put not-copied documents in risks" is an instruction with no check behind it: the app already knows the list, so the bot should not be the only thing remembering it.

Root fix, in three parts:
1. Data, in game-prepare.ts (no owner decision needed): make "copied or not" a field of each change, set once in prepareOne. `Prepared.changes[]` carries either `read: <name in the copy>` or `notCopied: <why>`, taken from the same `copied`/`skipped` sets that build `files`. reposText then prints `read:` only from that field and has no `?? c.path` fallback, so it cannot name a file that is not in the copy; a not-copied change prints as e.g. `- M doc docs/Pitch.pptx · not copied: ใหญ่เกิน 20 MB`.
2. Contract the app enforces (needs the owner's word on where people see it): the app puts changed-but-not-copied documents and data into what the round must report, for example a `notCopied` list per repository in the settings/summary data it already writes, and the report build (progress-report.ts cross-file checks) refuses a status.json whose `risks` or `unread` does not name each one, the same way it already names other disagreeing fields. Then the step line in progress-record.md is backed by a check, and a `RESULT stop` on such a file is no longer the expected path (the steps should say a not-copied file is reported, not a reason to stop, so the cursor can advance).
3. Test that fails first: in tests/settings/game-prepare.test.ts, record a base (`recorded(short(work))`), push docs/Broken.docx ('not a zip') and a changed good file, then expect the summary to have no line `read: docs/Broken.docx`, to name docs/Broken.docx once with its reason, and expect every `read:` name in the changed list to exist under the copy folder (a general assertion, not one for this file). Rename the :180 test to say it covers the first-read list.

Separate and low: files that match the owner's rules but are of a kind the app does not read (.xlsx, old .doc). Counting them by ending on the Director card is a product choice for the owner; the rule's own description already states the endings (director.ts:72).

Owner decisions: part 1 and 3 can be done now. Part 2 changes the bot's steps (bot/.claude/progress-record.md) and what people see in the report (risks or unread), and the count of unread kinds is a product choice.

### 13. A pull has 60 to 300 seconds; a large push upstream can never be pulled, and the card says only that it took too long

- area: game-repo · severity: low · kind: missing-case · effort: medium
- scenario: An artist pushes a few hundred MB of art or sound in one go. On the owner's home line the fetch needs more than a minute. The app kills git at 60 seconds; git keeps nothing of a fetch that was cut, so every round and every 15-minute pull starts the same download again and is cut again. The repository stays 'stale' in every report. The card shows 'git pull ใช้เวลานานเกินไป' with no step to take; the only setting that helps is named for something else and tops out at 5 minutes, and the other way out (delete the clone, prepare again) is not said. Not verified here: whether a git killed while it updates the files leaves .git/index.lock, which would then stop every later pull with git's raw text.
- evidence: settings-app/lib/game-repos.ts:253 `git('pull', ['pull', '--ff-only', '--no-rebase'], s.dir, Math.max(60, settings().system.scriptTimeoutSec) * 1000)`; settings-app/lib/settings/schema/system.ts:17 `scriptTimeoutSec: seconds(30, 300, 60, 'เวลารอสคริปต์จัดการบอต', ...)` (a setting for the bot's control script, default 60, 300 at most); on the limit :67 kills git and :73 returns `git pull ใช้เวลานานเกินไป`; hint() (:167-175) has no branch for it. A first clone has 20 minutes (:57). No test covers the limit (grep for the message in tests/ finds nothing).
- why it is real (the skeptic): Half confirmed, half refuted. The headline ("can never be pulled", "every pull starts the same download again") is refuted; a smaller defect behind it is real.

CONFIRMED by reading:
- C:\Discord Project\settings-app\lib\game-repos.ts:253 limits a pull to max(60, system.scriptTimeoutSec) seconds; settings-app\lib\settings\schema\system.ts:17 is the control script's setting (30-300, default 60). The comment at game-repos.ts:56 ("A pull is small") is the assumption behind it.
- game-repos.ts:67 kills on the limit, :73 returns only `git pull ใช้เวลานานเกินไป`; hint() at :167-175 has no branch for it; the card prints it raw (settings-app\web\src\app\features\director\progress-cards.ts:156).
- No test: the message appears only in lib files (game-repos.ts, memory.ts, script.ts), in no test; tests\mutations\game-repos.json:26 only proves that a pull runs at all.
- Not already recorded: docs\review\progress-record-2026-11-14\two-repos.md:88 states the limit as a fact, and D7 (:159) is about the first clone and the HTTP wait, not this.

REFUTED by a scratchpad-only test (local bare remote, no network, the same Bun.spawn + proc.kill() as :62-67, a fetch delayed 8 s, kill at 2 s; git 2.56.0.windows.4; folder deleted after):
- With C:\Program Files\Git\cmd\git.exe (the launcher): the kill ended only the launcher. 12 s later HEAD and origin/main were both at the pushed commit and the new file was in the work tree: the whole pull finished behind the app.
- With the real ucrt64\bin\git.exe: […]
- root-cause fix (the skeptic): The proposed fix is not a mere rewording, but it aims at a consequence that does not happen (a download cut for ever) and misses the cause: the limit does not stop git at all, it only makes the app stop watching it. Its "short limit on the merge" would also put the cut on the one step that writes the work tree.

Root fix, all in settings-app/lib/game-repos.ts (no guard change):
1. One owner of the process tree. Either end the whole tree on the limit (on Windows `taskkill /T /F /PID`, the same answer C-7 needs for runScript), or never kill and keep `busy` true until git really exits. The app must not report "failed" and release `busy` while a git it started is still running in the clone.
2. Split the pull into `fetch` then `merge --ff-only`. Give the fetch a stall rule instead of a wall clock borrowed from system.scriptTimeoutSec: `-c http.lowSpeedLimit=<bytes/s> -c http.lowSpeedTime=<s>` in quiet(), plus a long ceiling of the clone's order (CLONE_LIMIT_MS). Do not put a kill on the merge; it is local and writes the work tree.
3. Because a round should not wait 20 minutes, let a 'round' sync that finds a fetch still running report that state by name ("still downloading, the copy is of the commit before") rather than as an error; add the matching line to hint()/the state text so the card says what the owner does (nothing: it finishes by itself; or delete the clone and prepare again if it never does).
4. Close the copy hole independently of the above: in game-prepare.ts copyOf, do not trust equal size as "the commit's bytes"; check HEAD again after the copy (or hash what was copied against e.sha) and discard the copy if HEAD moved.
5. A test that fails first, in tests/settings/game-repos.test.ts: a local remote whose fetch is delayed (`--upload-pack 'sleep N; git-upload-pack'` works with the test's local remotes, or an injectable limit), asserting (a) after the limit no git process is still changing the clone (origin/main and HEAD are unchanged some seconds later, or `syncing()` stays true until it ends), (b) the recorded error is the specific hint text, (c) the next sync succeeds. Add a mutation row that replaces the tree kill with proc.kill() and must be caught.

### 14. The test named for the private-repository hint asserts nothing about it; what a person sees for a wrong or expired token is unproven

- area: game-repo · severity: low · kind: weak-test · effort: small
- scenario: The builder changes the pattern or the sentence in hint(), or git words its refusal differently; every test still passes. The owner's token expires after its 30 or 90 days: the card shows git's raw English line, or nothing that names setup-game-token.cmd, and the readiness line 'repo ส่วนตัวต้องมี token' does not appear either, because a token file is there (director-ready.ts: `g.token === false`, and game-repos.ts:162 only checks the token's shape). The test's title says this case is held; it is not.
- evidence: tests/settings/game-repos.test.ts:185-191: 'a repository that cannot be reached says why, and names the token file for a private one' asserts `state` is 'missing', `error!.length > 0` and no `github_pat_` in it. In safe mode the remote is a local path that is not there, so git's text never matches the pattern in hint() (game-repos.ts:168 `could not read Username|Authentication failed|Repository not found|terminal prompts disabled|403`) and the token sentence (:169) is never produced in any test: grep for 'setup-game-token' and 'GitHub ไม่ให้อ่าน' in tests/ finds only fixtures that type the sentence in by hand (director-ready.test.ts:16, :21; look/pages.look.ts:51). tests/mutations/game-repos.json has no change inside hint() or reason().
- why it is real (the skeptic): Could not refute; every cited fact holds.

1) The test asserts nothing about the token file. C:\Discord Project\tests\settings\game-repos.test.ts:185-191 is titled "...says why, and names the token file for a private one" and asserts only state 'missing', error length > 0, and no github_pat_ in it. No assertion on 'setup-game-token' or on any sentence of hint().

2) The token branch cannot be reached in any test. In safe mode gameRemote() is a local path (C:\Discord Project\settings-app\lib\game-repos.ts:36-39) and token() returns null (:29). I ran the same clone against a missing local path in the scratchpad: git says "fatal: '<path>' does not appear to be a git repository / fatal: Could not read from remote repository." That matches neither pattern in hint() (:168, :171), so the test sees git's raw text and still passes. Grep over tests/ for 'setup-game-token' and 'GitHub ไม่ให้อ่าน' finds only hand-typed fixtures (tests/settings/director-ready.test.ts:16, :21; tests/look/pages.look.ts:51). The rewritten-history sentence (:172) has no test either.

3) The mutation list does not hold it. C:\Discord Project\tests\mutations\game-repos.json:30-31 has only `const error = null`, which the length check kills. Replacing `hint(reason(r))` with `reason(r)`, emptying the pattern, or deleting the sentence all survive.

4) The documents call it proven. C:\Discord Project\docs\ADR-013-progress-settings.md:67 says for "private repo, no token": the card says to double-click setup-game-toke […]
- root-cause fix (the skeptic): The proposed fix is on the right line (test hint() on real texts, add mutations, rename the test) but it stops at the test. It leaves two causes untouched: the instruction depends on matching free text after it was cut, and the page decides "token" from whether a file is there, not from what GitHub answered.

Root fix, in C:\Discord Project\settings-app\lib\game-repos.ts:
1. Classify before cutting. Make one exported pure function, e.g. `explain(r: { err; out }): { cause: 'auth' | 'history' | 'timeout' | 'other'; text: string }`, that runs the patterns on the full, credential-scrubbed text and only then cuts the raw text to 240 for the 'other' case. `hint(reason(r))` at :255 becomes `explain(r)`.
2. Carry the cause as a field. Add `cause` to Last and GameRepo (and the contract in lib/contract/app). Then director-ready.ts:30 shows the 'token' line when `g.token === false || failing repos include cause === 'auth'`, so an expired token (file present, right shape) still gets the setup-game-token.cmd line. Today that case has no line at all.
3. Tests that fail first, in tests/settings/game-repos.test.ts: a table of git's texts for a missing token (could not read Username ... terminal prompts disabled), a wrong or expired token (remote lines, then fatal: Authentication failed), a token without access or a repo that is gone (Repository not found), 403, each also prefixed with a long "Cloning into '...'" line so the match sits past character 240; assert cause 'auth' and that the text names setup-game-token.cmd. Same for the non-fast-forward texts with cause 'history'. Add to director-ready.test.ts: token true + a failing repo with cause 'auth' gives the 'token' line.
4. Mutations in tests/mutations/game-repos.json: the auth pattern emptied, the history pattern emptied, the call replaced by the raw text, the cut moved back before the match.
5. Rename the present test to what it proves ("a repository that cannot be reached says something and leaks no token"), and correct ADR-013:67, whose proof column names a test that does not hold that row.

Limit to state plainly: these fixtures are typed by hand, so they prove the code against git's known texts, not against what GitHub sends this month. The only proof of the live wording is one real pull with a revoked token, which belongs in ADR-015 build step 5 ("ดึงไม่สำเร็จ") as a named case the owner runs. That is a test run for the owner to schedule, not a product decision.

### 15. The app's refusal of disagreeing files is not a gate: after three tries the round still goes out, with numbers the app refused

- area: result-as-product · severity: high · kind: logic · effort: medium · needs the owner
- scenario: A weak worker writes status.json with Monster done 14 while assets.json has 12 done items. The app refuses (state: not built). The worker fails to repair it three times. By the steps, the lead commits and pushes the refused status.json/history.json, then writes the Discord summary by hand from that same data and adds one line that STATUS.md was not built. The director reads "Monster: เสร็จ 14 ตัว (+2)" in Discord, clicks the deep link and gets the previous round's STATUS.md, and /status shows round N with 14 as a normal green card. Only the Director page shows the problems. The next round's differences are then computed against the refused history row.
- evidence: bot/.claude/progress-record.md:126 "Three tries at most; still not built, go on without STATUS.md and page.html and say so in the round log"; :135 "Otherwise write it by 'The summary format'... Only if STATUS.md was not built or written this round, say so in one more line". settings-app/lib/progress.ts:210-216 viewOf() only runs parseFile('status') (shape), never disagreements(); settings-app/lib/memory.ts:84 progressFiles reads status.json straight from the clone's working tree. settings-app/lib/progress-files.ts:240-244 on not-built writes only the report file, so the previous round's STATUS.md stays (tests/settings/progress-files.test.ts:176 "the old STATUS.md is not touched"). No test or harness step covers the third failed try (grep of tests: only buildReport's own state is asserted). Code-only: the kept run was built first time.
- why it is real (the skeptic): Could not refute; every cited point is in the files.

1. The steps let a refused round go out. C:\Discord Project\bot\.claude\progress-record.md:126 says "Three tries at most; still not built, go on without STATUS.md and page.html and say so in the round log". Line 130 then commits and pushes every file of step 7 (status.json, history.json, cursor.json, assets.json) with no condition on the report state. Line 135 says the app's text is sent only for `state: built`, "Otherwise write it by The summary format", plus one more line only about STATUS.md not being built. Nothing tells the bot to hold back the numbers or say they were refused.

2. The steps contradict themselves on this case. Line 226 says "You write it yourself only when that file is not there for this round", but in the not-built case the file is there for this round; line 135 says write it by hand anyway. So what a model does here is undefined, and nothing checks it.

3. The app gives the bot nothing to send. C:\Discord Project\settings-app\lib\progress-files.ts:203-207 (reportFileOf) writes an empty body under `---` for not built; lines 246-250 write only the report file, so the previous round's STATUS.md and page.html stay in the clone and behind the deep link (test at C:\Discord Project\tests\settings\progress-files.test.ts:177-191 asserts exactly that the old STATUS.md is untouched).

4. /status does not use the cross-file check. C:\Discord Project\settings-app\lib\progress.ts:217-224 (viewOf) runs only parseF […]
- root-cause fix (the skeptic): The proposed fix is mostly a root fix, not a symptom patch (it does not reword or loosen anything), but it leaves the cause half open: the data files of a refused round are still committed, and an append-only history row then becomes the base of the next round's differences. The root cause is that "the app accepted this round" is not a shared contract: the steps, the commit, the Discord summary, /status and the round-end hook each decide on their own.

Real fix, one authority for "round N is checked":
1. Code, settings-app/lib/progress-files.ts: split buildReport into a pure check (reads the five files, runs readData + disagreements with the same options, returns Built, writes nothing) and the writer. reportFileOf for `not built` writes under `---` a fixed Thai notice built by the app (round N was written but k points did not pass the check, numbers are not published, the owner sees the list on the Director page), containing no number from status.json.
2. Code, settings-app/lib/progress.ts viewOf + memory.ts progressFiles + slash.ts:289: /status takes the same check result (not shape only). Add a StatusView state (for example `unchecked`, with round and problem count) and a warning card that shows no stage, asset or people numbers for a round the app refused. Do not key this on STATUS.md alone: when the app was off the bot writes STATUS.md by hand (steps line 127), so call the shared check.
3. Steps, bot/.claude/progress-record.md 126, 130, 135 and 226 in one edit: when `report` is true and the state is still not built after three tries, the bot sends the text under `---` exactly as it stands (same rule as built), never writes numbers by hand, and line 226 is made to agree. Hand-writing stays only for "file missing or another round" (app not running).
4. Owner decision: what happens to the refused data files. Options: (a) not committed as a round, only the round log is committed and the round number is reused next time; (b) committed but history.json's row carries a field the schema names (for example `checked: false`) and disagreements() skips such a row as the base for delta. Without one of these the refused row poisons round N+1.
5. Round end: progress-hooks.ts needs an end for a round that finishes not built (clear `started`, decide whether the forum reading is kept), not only onBuilt.

Tests that must fail first: progress-files.test.ts, a not-built report whose text under `---` is the fixed notice and holds none of status.json's numbers; progress.test […]

### 16. An answer that covers only some of the questions has no defined outcome, and the dry run can never reach that path

- area: result-as-product · severity: medium · kind: human-gap · effort: medium · needs the owner
- scenario: The bot asks 4 questions (as in reply-1). An owner on a phone answers "1ก 3ข" and means to come back for the rest. The worker in mode `answers` has two answers and two open questions and no instruction: it may return `RESULT ask` (the lead re-sends all four questions, the two given answers survive only if the worker happened to write them under `## notes`, and a rewritten `asked:` restarts the 24 hours), it may record the round with the open ones pushed to `unclear` (breaking the 24-hour rule), or the turn may end with no message at all. The person cannot tell which happened, and a second owner answering later cannot tell which questions are still open.
- evidence: bot/.claude/progress-record.md:119 "A question nobody answered waits; it goes to `unclear` only by the 24-hour rule of step 1. When every question is answered, go on." Nothing says what the bot replies, where the answers already given are stored, or which RESULT the worker returns (:59-61 offer only `written`, `ask`, `stop`; :66 on `ask` the lead re-sends "the questions exactly as they stand"). tests/progress-dry-run.ts:429 answer text ends "ถ้ามีข้ออื่นที่ไม่ได้พูดถึงตรงนี้ ให้เลือกข้อ ก) ของข้อนั้น"; :435 and :492 "ทุกข้อเลือกข้อ ก)". Kept run: reply-1.md had 4 questions, answered by one blanket message (test-chat 300000000000000111). Code-only: never exercised.
- why it is real (the skeptic): Confirmed, but narrower than claimed and not high.

What is defined (so the finding overstates "no defined outcome"): the end state. C:\Discord Project\docs\HANDOFF-progress-record.md:357 says "คนตอบคำถามไม่ครบทุกข้อ: ข้อที่ตอบแล้วใช้คำตอบ ข้อที่ไม่ตอบทำตามข้อ D2", and C:\Discord Project\bot\.claude\progress-record.md:119 says "A question nobody answered waits; it goes to `unclear` only by the 24-hour rule of step 1. When every question is answered, go on."

What is missing (the real gap): the mechanics between the first partial answer and the end.
- progress-record.md:59-61 gives the worker only `written`, `ask`, `stop`. None means "some answers taken, the rest wait". `ask` makes the lead (:66) re-send the question block "exactly as they stand", so the person sees all the questions again with no sign which were taken.
- progress-record.md:53: the `answers:` line carries only the message of this turn. The lead reads no chat and writes no note (:36), the worker is a fresh call each turn, and mode `answers` starts at step 5 (:94), so the chat is not read again. The only carrier between turns is questions.md, and its shape (:205) asks only for "what you had read and sorted so far" under `## notes`; nothing requires a given answer to be written there. The kept run's questions.md (commit e7cc36e in bot/data/progress-dry-15792/root/bot/repos/memory) ends its notes with "รอคำตอบ: ทั้ง 4 ข้อ; ยังไม่มีคำตอบ": a slot the model invented, not a contract.
- progress-record.md:95: a later  […]
- root-cause fix (the skeptic): The proposed fix is a real contract, not a rewording, but it is incomplete in four places.

1. Code, not only steps, for the clock. In settings-app/lib/progress-files.ts the wait must not restart when the file is rewritten for the same round: keep the first `asked:` seen for a round (or refuse/flag a later `asked:` for the same `round:`), and compute `expired` from that. Test that fails first, in tests/settings/progress-files.test.ts: write questions.md for round 1 asked 23 h ago, rewrite it for round 1 with `asked:` now, advance 2 h, expect `expired: true`.

2. A shared shape for taken answers in questions.md (progress-record.md:205 and step 5): a fixed block, for example `## answers` with one line per question number: `<n>: answer:<message id> by <user id>: <text>`. The worker writes it in every `answers` turn before anything else; original question numbers and the original `asked:` stay. Mode `close` (:95) and the final `answers` turn read given answers from that block, so "still open" has one meaning. The app can then publish `question.open` in progress-settings.json and check at build time (progress-report.ts) that every asked number ends in `qa` with an `answer:` source or in `unclear`: a check that names the field.

3. The message to the person. Keep :66 as it is (the lead sends the block as it stands and composes nothing): the worker writes the "รับแล้วข้อ 1, 3 · ยังรอข้อ 2, 4" line inside the sendable block, and returns `RESULT ask <N>`. State it at :59-61 so `ask` covers the partial case.

4. Proof. A dry-run turn that answers only some questions is useful but weak on its own: it depends on the model asking two or more questions, so a conditional assertion may never run, and it spends quota. The harness should seed a waiting questions.md with two fixed questions for that turn, then assert: the reply names the open numbers, status.json is still absent, `asked:` is unchanged, and after the second answer `qa` holds both with their `answer:` ids. The app-side checks in points 1 and 2 are the part that can be proven without a model.

Two decisions inside this are the owner's: whether a partial answer restarts the wait (HANDOFF D2 implies no), and whether each partial answer gets a reply or the bot stays quiet until all are in.

### 17. The time of a round is invented by the model, nothing checks it, and the daily limit is counted from it

- area: result-as-product · severity: medium · kind: bug · effort: medium
- scenario: Seen: two rounds 5 minutes apart carry the same made-up minute, one ahead of the clock, so /status would say "recorded in 3 minutes". Inferred from the code: a round ordered just after midnight, or by a model that writes the wrong day or offset, is counted on the wrong day; the owner's limit of rounds per day (set to protect the shared quota) then either never triggers or blocks a round that should run, and the history table and "บันทึกเมื่อ" show times that never happened.
- evidence: Kept run, git history of repos/memory: commit 99694da (progress-0001, committed 21:51:53+07:00) holds status.json "recordedAt": "2026-11-14T21:55:00+07:00" (3 minutes in the future); commit b6473c6 (progress-0002, committed 21:57:01) holds the same "2026-11-14T21:55:00+07:00"; history.json has both rows with that identical `at`; STATUS.md prints "บันทึกเมื่อ 14 พ.ย. 2026 21:55". settings-app/lib/progress.ts:16,30 `When` checks only the format. settings-app/lib/progress-files.ts:113-119 counts today's rounds from `r.at` of history.json ("if (... localDay(t) === today) rounds++"). settings-app/lib/progress.ts:195-198 /status prints `<t:${at}:f> (<t:${at}:R>)` from recordedAt. settings-app/lib/progress-report.ts:46-90 never compares history row `at` with status.recordedAt or with the row before.
- why it is real (the skeptic): Confirmed from the files; I could not refute it. What was seen is small, and the daily-limit part is inferred.

SEEN in the kept run (bot/data/progress-dry-15792/root/bot/repos/memory):
- Commit 99694da (progress-0001, committed 21:51:53+07:00) has status.json recordedAt "2026-11-14T21:55:00+07:00" and the history row with the same `at`: about 3 minutes ahead of the clock.
- Commit b6473c6 (progress-0002, committed 21:57:01) has the same 21:55:00 again; history.json now holds two rows with one identical `at`.
- The same habit shows in questions.md: `asked: 21:48:20` for an order whose message is stamped 21:47:55 (test-chat/200000000000000001.json, id ...110), and `asked: 21:53:00` for an order stamped 21:52:19. The model rounds or guesses every time it writes.

WHY (root cause, read in the code and the steps):
- bot/.claude/progress-record.md never says where a time comes from. `recordedAt` appears only in the example (line 147) and the headings table (line 277); the history `at` only in the example (line 184); `asked:` is just "time with offset" (line 205).
- settings-app/lib/progress.ts:19 `When` checks the format only (recordedAt line 33, history `at` line 58).
- settings-app/lib/progress-report.ts:51-117 (`disagreements`) has no time comparison at all: not row `at` against recordedAt, not against the row before, not against the app's clock.
- settings-app/lib/progress-files.ts:115-121 counts today's rounds from the model's `at`, and a history that cannot be read counts 0, […]
- root-cause fix (the skeptic): The proposed fix is half right. Its checks are real code checks, but two parts should change.

What to change in the proposal:
- "Refuse if recordedAt is more than a few minutes from the app's clock" is fragile. buildReport runs again on every fix-up try (up to three) and on the app's first look at an old round, so an honest time would be refused. Use bounds instead.
- A second record of rounds kept by the app outside the bot folder is the wrong source. The app's memory of built rounds is in-process (`lastBuilt`, with the `!first` guard, progress-files.ts:303-309), so a round recorded across an app restart would be missed and the limit would fail open. It would also not follow the memory repository to another PC. Keep history.json as the one record and make its `at` checked.

Root fix: one contract, the app's clock is the only clock.
1. settingsFileOf (settings-app/lib/progress-files.ts) writes a `now` field with the local offset. The file is already rewritten every minute and on every data change.
2. Step 7 of bot/.claude/progress-record.md says: Read the settings again; `recordedAt` is its `now`, copied as it stands; this round's history `at` is the same text. `asked:` is the time of the order message.
3. `disagreements` (settings-app/lib/progress-report.ts) gets `told.now` and, for a round not yet built (`told.built` false, so accepted rounds are not undone), names each field:
   - history row `at` differs from status.recordedAt;
   - row `at` is not later than the row before;
   - recordedAt is later than the app's now plus about 2 minutes;
   - recordedAt is earlier than the round's start (the previous row's `at`, or the pull time progress-hooks.ts already keeps in `started`).
   Each line prints the app's time so the bot can copy it on the next try.
4. The same bound for `asked:` in settingsFileOf: a time ahead of `now` is reported as a problem and not used for `expired`.
5. Tests that fail first:
   - tests/settings/progress-agreement.test.ts: one case per check above, plus "a round already built is not undone".
   - tests/settings/progress-files.test.ts: `now` is in the file, and a future `asked` is not used.
   - tests/progress-dry-run.ts: each round's recordedAt lies between its order message's time and its commit time, and the real settings file says `today.rounds` is 2 after two rounds, checked before the `fixed` override at line 558.

No guard change is needed.

### 18. A decision the director must make can be absent from the Discord summary and from /status

- area: result-as-product · severity: medium · kind: needs-owner-decision · effort: small · needs the owner
- scenario: Seen: the open point of round 2 never reached Discord. Inferred: a sixth question, or a question nobody answered in 24 hours, becomes `unclear` and is visible only to someone who opens the deep version and reads part 10. In a real week (more people and changes than the toy run, which already uses 81% of the budget) the cut ladder drops to 4, 3, 2 items a heading, and conflicts are cut the same as everything else, in the order the model happened to write them, so the conflict that blocks the stage can be the one replaced by "และอีก N ข้อในรายละเอียด". A member who types /status sees no conflicts at all. Decisions are assigned to "ทุกคน", so nobody owns them.
- evidence: settings-app/lib/progress-report.ts:145-154 the summary's parts have no `unclear` and conflicts print only text, sides and effect (:149), never `options`. Kept run: status.json `unclear` = "ขั้นที่ 3 ยังไม่มีเกณฑ์ และขั้นที่ 2 ผ่านเกณฑ์ครบแล้ว ควรย้ายไปขั้นที่ 3 หรือไม่" is not in test-out/reply-4.md; in STATUS.md it sits under "## 10. คำถามและคำตอบของรอบนี้", not under ถัดไป. Steps :118 "five at most ... the rest go to `unclear`" and :95 expired questions "goes to `unclear`". progress-report.ts:122-127,163 one `per` for every heading, items kept in file order; the steps give no ordering rule for the lists of status.json (the "five that matter most" rule at :266 is in the format the model writes only without the app). reply-4.md is 1,546 characters of the 1,900 budget (SUMMARY_MAX, :120) with 3 people, 4 changes, 1 conflict. progress.ts:199-204 the /status card has stage, assets, people, link: no conflicts. status.json `next`: both items have who "ทุกคน" (the steps' own example at :176 teaches it).
- why it is real (the skeptic): Not refuted, but only two of its six claims are defects; the rest is the creator's own locked format.

REAL (confirmed in files):
1. `unclear` leaves no trace in the Discord summary, not even a count. settings-app/lib/progress-report.ts:187-196 lists the eight headings of summaryText: assets, changes, people, conflicts, risks, advice, unread, next. `unclear` is printed only in the deep version (progress-report.ts:281-282, part 10) and the page (:395). Yet the steps send real decisions there: bot/.claude/progress-record.md:95 (questions unanswered after the wait time: "every question still open goes to `unclear`", the round then records) and :118 (questions beyond five). The app itself computes that expiry (settings-app/lib/progress-files.ts:127). So after a round closed by the wait rule, the director reads numbers in Discord with nothing saying questions about those numbers closed unanswered. No test covers it: tests/settings/progress-report.test.ts:67 and :174 only set `unclear` empty or check the deep text; tests/progress-dry-run.ts has no check on `unclear`.
2. "The five that matter most" is promised but not implemented. docs/HANDOFF-progress-record.md:293 locks "เอา 5 ข้อที่สำคัญสุด"; progress-report.ts:166 takes `items.slice(0, per)` in file order, and the ladder at :205 cuts every heading alike (5,5,4,3,3,2,2,1,1). The steps' contract for status.json (progress-record.md:141) gives no order for any list; the "five that matter most" sentence (:266) sits in the format the  […]
- root-cause fix (the skeptic): The proposed fix mixes a real repair with format-change requests, and its test cannot pass: the schema allows 50 conflicts of 10 sides each (settings-app/lib/progress.ts:44), so "a round over the budget still shows every conflict" is impossible inside 1,900 characters.

Root-cause fix, in the order owner decision then code:
1. Owner decides one addition to the locked summary (HANDOFF-progress-record.md section 10.1): a line the cut ladder never touches, built by the app from the data, e.g. "ยังไม่ชัด M ข้อ (ดูฉบับลึกข้อ 10)" next to or under "ที่ขัดกัน ต้องมีคนตัดสิน". Then summaryText in settings-app/lib/progress-report.ts prints it from `s.unclear.length`; the steps' copy of the format (progress-record.md, "The summary format") and the HANDOFF example get the same line so the three agree. Test that fails first: status with `unclear` of 2 items, the summary contains the count; with 0, it says none.
2. Cut order in code: in the ladder at progress-report.ts:205, the conflicts heading keeps min(count, 5) items while the other headings drop to 4, 3, 2, 1; its items lose width before they lose count. Test that fails first: six conflicts plus enough changes, people and risks to exceed SUMMARY_MAX; assert five conflicts shown plus "และอีก 1 ข้อในรายละเอียด" while another heading shows fewer than five, and the text is still one message.
3. Make "the five that matter most" a contract the files and steps share: one sentence in the status.json paragraph of bot/.claude/progress-record.md (:141) that every list is written most important first (what changes the stage or a number first), because the app shows the first N. Code cannot judge importance, so this stays a rule for the model; say so honestly rather than claim a check. A dry-run check can at most seed more than five conflicts with one that blocks the stage and assert it is among the shown ones.
4. Left to the owner with no code until decided: conflicts on the /status card (section 10.3 locks three headings), `options` in the summary, and whether a decision in `next` must name a role instead of "ทุกคน". These are changes to the creator's format, not repairs.

None of this touches guard.ts or guard-rules.ts.

### 19. A failed game pull or an unreadable room reaches the report only if the model remembers to write it

- area: result-as-product · severity: medium · kind: missing-case · effort: medium · needs the owner
- scenario: The game token expires. The app's summary says `state: stale`. The worker (haiku) records the round and omits the risk line, or it is the sixth risk and cut. The summary says "Monster: เสร็จ 14 ตัว (เท่าเดิม)" with nothing about the pull; the director reads "no change" where the truth is "not looked at". Likewise a forum that returned `error:` can be missing from อ่านไม่ครบ, and one `unread` entry for three unread rooms prints "อ่านครบ 2 จาก 3 ห้อง". If the ledger is absent, every `done` the model claims passes.
- evidence: docs/ADR-015-game-repo-for-progress.md decision 3: "ดึงไม่สำเร็จขึ้นในรายงานใต้ 'ที่เสี่ยงหรือติดอยู่'". The app knows the state: settings-app/lib/game-prepare.ts:41-44 `state: 'ok' | 'stale' | 'missing' | 'not-ready'`, :327-328 writes `state:` and `error:` into the summary; settings-app/lib/progress-rooms.ts:264-265 writes `error:` and `cut:` per room. But steps :111 and :107 leave it to the model ("put its state and error in `risks`", "goes into `unread`"), and settings-app/lib/progress-files.ts:220-255 buildReport reads only the five notes files and the ledger. settings-app/lib/progress-report.ts:79 `if (d.assets && ledger)`: with no ledger (progress-files.ts:211-215 returns null when missing or not the shape) the "done means a file exists" check is skipped without a word. progress-report.ts:136 "อ่านครบ ${rooms - unread.length} จาก ${rooms}" although `unread` holds free entries (a stretch not reached, or one entry for all listed rooms), not rooms. Code-only: the kept run's summary says `state: ok`; ADR-015 build step 5 ("ดึงไม่สำเร็จ") has not been run.
- why it is real (the skeptic): I tried to refute it and could not; the core claim holds, one sub-claim is weaker than stated, and one is worse.

CONFIRMED
- The app knows the pull state but the report never reads it. game-prepare.ts:43-44 (state/error), :306 (`state: g.error ? 'stale' : 'ok'`), :327-328 (written only into the summary the model reads). buildReport (progress-files.ts:221-261) reads the five notes files, the ledger (:239) and the rooms file, the last only for message counts (:241 readingCounts). Nothing takes state, error, `error:` or `cut:`.
- Room errors are the same. progress-rooms.ts:264-265 writes `error:`/`cut:`; readingCounts (progress-report.ts:123-131) parses only `## room` heads and `- discord:` lines. A forum that came back 403 has 0 lines, so byRoom 0 agrees and nothing forces an `unread` entry.
- The header count is unsound. progress-report.ts:178 prints `read.rooms - unread.length`; :241 and :386 call `unread.length` "ห้อง". `unread` is free text (progress.ts:49 `{room: Name, why: Line}`), and steps :102 (a stretch) and :107 (one entry for all listed rooms) put non-room entries in it. ADR-015 line 13 itself admits the counter breaks ("ใต้ อ่านไม่ครบ จะทำให้ตัวนับห้องในบรรทัดหัวผิด").
- The only "test" for the failed pull is a sentence check: tests/settings/progress-steps.test.ts:251 `['a game repository the app could not pull (audit D1)', 'put its state and error in `risks`']` passes when the steps file contains that string. game-prepare.test.ts:296-300 proves only that the summ […]
- root-cause fix (the skeptic): The proposed fix aims at the cause (the app states what it knows instead of trusting a relay); it is not a symptom patch. As written it would break on rebuild: buildReport runs again on the app's first look after a restart and on any data-file change (progress-files.ts:304), the rooms file is dropped once a round is built (progress-hooks.ts:58), and prepared.json is overwritten by every timer pull (game-prepare.ts:269) and holds no `error`. Lines built from live app state would vanish or change later and rewrite a committed STATUS.md.

Real fix: freeze the app's facts in the round's data and check them while the round records, the same pattern as `reading`/`built` (progress-report.ts:50, progress-files.ts:239-244).
1. Contract. status.json gains `repos: [{folder, state, commit}]`, and each `unread` entry gains an optional room `id` (Snowflake) and `kind` (`room` | `stretch` | `listed-not-read`). cursor.json `repos[folder].commit` stays.
2. Checks in disagreements(), skipped when `built`, each naming its field:
   - `status.repos` must equal the app's prepared note per listed folder (add `error` to PreparedNote); `cursor.repos[folder].commit` must equal the prepared commit.
   - every room of the named reading with `error:` or `cut:` must have an `unread` entry with that id (extend readingCounts to return them).
   - settings list rooms but `cursor.roomsRead` is absent: an `unread` entry of kind `listed-not-read` is required.
   - a `done` item whose source is not `repo:` is refused when a ledger exists.
3. Report, from the frozen fields only: a fixed line under ที่เสี่ยงหรือติดอยู่ for each repo whose state is not ok, placed first so the five-item cut cannot drop it; "อ่านครบ X จาก Y" computed from distinct unread room ids against byRoom, never `unread.length`; one plain line in the deep version when the done check could not run for lack of a ledger.
4. Tests that fail first: a stale prepared note with no `status.repos` gives not-built naming the field; a room `error:` with no unread id gives not-built; one unread entry for three rooms does not print "2 จาก 3"; a done item with a discord source is refused. Add mutation entries for each, and a pull-failure scenario in the dry run in place of the sentence check at progress-steps.test.ts:251.
Do not refuse a round for recording an older copy (steps :99 allow it).

Owner's call: adding fixed lines to the report format locked on 2026-11-10, exempting them from the five-item rule, and refusing `done` for chat-so […]

### 20. Old rows of history.json can be rewritten to make the difference check pass, and the dry run's "the first unchanged" check does not compare them

- area: result-as-product · severity: medium · kind: weak-test · effort: medium
- scenario: The app tells the worker "status.json: assets.0.delta (monster) เป็น 1 แต่ควรเป็น 0 (3 ลบ 3 ของรอบที่ 1)". The steps say "put those fields right"; a weak model makes the message go away by changing round 1's row to monster 2. The report is now built, the trend line and the history table show a past that was edited, and nobody is told. Dropping old rows also passes, and shrinks the count of today's rounds.
- evidence: bot/.claude/progress-record.md:123 "add this round's row; never change an old one". settings-app/lib/progress-report.ts:58-73 reads this round's row and takes the row before as given ("const before = rows.filter(r => r.round < s.round)..."); settings-app/lib/progress-files.ts:235-236 checks only that this round's row exists and none is higher. Nothing compares earlier rows with what was committed. tests/progress-dry-run.ts:513 check named "round 2: history holds both rounds, the first unchanged" asserts only `h2.rounds.length === 2 && h2.rounds[0].round === 1 && h2.rounds[1].round === 2`. Same pattern at :546: named "no more than the setting allows in a round (20)", asserts `opened.length <= 40` over the whole run. Code-only: in the kept run row 1 did stay the same (git show 99694da vs the final file).
- why it is real (the skeptic): I could not refute the history half; the picture-count half is already fixed in the working tree.

**Confirmed (history rows):**
- The steps state the rule only in prose: `bot/.claude/progress-record.md:123` says "add this round's row; never change an old one". Line 126 tells the model to "put those fields right" and lists "a difference from the round before" among them.
- No code holds the rule. `settings-app/lib/progress-files.ts:236-237` checks only that this round's row exists and that none is higher.
- `settings-app/lib/progress-report.ts:81-95` checks this round's row against `status.json`, then takes the row before as given (`before` at :91) to compute the wanted delta.
- The schema at `settings-app/lib/progress.ts:56-59` does not require round numbers to be unique, ordered or complete.
- So an edited old row, a dropped old row and a duplicated round number all build a report. With row 1 dropped in round 2, `before` is undefined and `delta: null` passes.
- No other layer stops it: "history" does not appear in `settings-app/hooks/*`, `progress-hooks.ts`, `progress-app.ts` or `bot/.claude/settings.json`.
- No unit test covers an old row. `tests/settings/progress-agreement.test.ts:61-63` covers this round's row only, and the only history line in `tests/mutations/progress-files.json` (:42) is the "row exists" check.
- A second consequence the finding only touched on: the day's limit is counted from the same bot-written rows (`progress-files.ts:115-121`, `left` at :135). Fe […]
- root-cause fix (the skeptic): The proposed fix is a real code check, not a symptom patch, but its trust anchor needs changing and it must compare the whole list rather than row by row.

**Trust anchor: the version the step-2 pull brought down.**
- Read it with `git show FETCH_HEAD:notes/progress/history.json` in the clone.
- The app already treats a change of `.git/FETCH_HEAD` as the start of a round (`settings-app/lib/progress-files.ts:303`).
- The bot's own commit and push do not move `FETCH_HEAD`, so a rebuild after the commit still compares against the pulled version.
- A person who corrects history on GitHub is accepted at the next pull.
- I have not run this; whether `FETCH_HEAD` resolves as expected in this clone needs one test with a real temporary repository.

**Why not the two anchors the finding proposed:**
- `git show HEAD:` moves with the bot's own commit, so it holds only while the commit comes after the build.
- An app-kept copy outside the bot's folder would refuse a person's hand correction every round, with no way out.

**The check:**
- Hand the trusted rows into `disagreements` through `Told` (for example `told.pulled`), so the function stays pure, as the ledger is.
- Rows with `round < status.round` must equal the pulled rows exactly: same count, same order, every field including `at`.
- Name what differs, for example "history.json: row of round 1 assets.monster is 2 but the pulled file has 3: correct status.json, never an old row" and "history.json: row of round 1 is missing".
- Refuse duplicate round numbers in the `History` schema or in the same check.
- With no pulled file (the first round), there is nothing to compare.
- This also closes the day-limit hole, because rows dated today can no longer be dropped.

**Tests that fail first:**
- Cases in `tests/settings/progress-agreement.test.ts`: an edited old row, a dropped old row, a changed `at`, and a duplicated round.
- One case in `tests/settings/progress-files.test.ts` with a real temporary git repository, proving `buildReport` reads the pulled version.
- Mutation rows for the new lines in `tests/mutations/progress-agreement.json` and `progress-files.json`.

**Harness:**
- At `tests/progress-dry-run.ts:547`, keep round 1's row after round 1 (or read it from the progress-0001 commit, as the `counted(2, …)` line already does for the cursor).
- Deep-equal it with `h2.rounds[0]`, so the check proves what its name says.

**Steps:**
- Add to `bot/.claude/progress-record.md:126` that a difference is corrected in `stat […]

### 21. A round whose files were written but that was never committed, pushed or announced is taken as finished by the next order

- area: real-use-cases · severity: high · kind: missing-case · effort: medium · needs the owner
- scenario: Sunday evening the owner orders round 7. The worker writes assets.json, status.json, history.json and cursor.json, then ends with no RESULT (or the PC restarts, or the shared quota runs out, or the room closes and the reply is refused: that last one rests on the comment at lib/rooms.ts:6 and is unverified). The lead says "รอบที่ 7 หยุด". The owner orders again. Step 1 reads status.json (round 7, never committed) and starts round 8. Step 3 reads only what came after the cursor round 7 moved. The week of chat that round 7 read appears in no Discord summary; its log file is never passed to git add; /status and today's count already show round 7. Nobody is told a round's findings were dropped.
- evidence: bot/.claude/progress-record.md:93 "Its number is the `round` of `status.json` plus one"; :96 only knows a round "still running in this session"; :67 on `stop`, no RESULT or a failed Agent call the lead only replies "round N stopped" (nothing about the files already written); :130 "Push not done: report ..." and no later step picks it up. settings-app/lib/progress-files.ts:311 fires onBuilt as soon as the data files agree, and progress-hooks.ts:55-58 then keeps the forum reading and drops the rooms file: before any commit, push or Discord summary. A grep of settings-app/lib, routes and the Director page for ahead/unpushed/uncommitted finds nothing. Certain from the text: no step and no code detects such a round. Model- or plugin-dependent: how often it happens.
- why it is real (the skeptic): Could not refute; confirmed from the files.

1. Nothing detects it. C:\Discord Project\bot\.claude\progress-record.md:93 takes the new round's number from `status.json` plus one; :96 only knows a round "still running in this session"; :67 (stop, no RESULT, failed Agent call) tells the lead to reply "round N stopped" and forbids it to do the worker's part; :132 (push not done) reports and ends. No later step picks any of these up. The bot cannot look for itself: the only shell commands allowed (:77-86) have no `git status` or `git log`.

2. The app treats "files agree" as "round recorded". C:\Discord Project\settings-app\lib\progress-files.ts:304-311 fires onBuilt as soon as buildReport returns built; C:\Discord Project\settings-app\lib\progress-hooks.ts:55-58 then forgets the running round, keeps the forum reading (progress-rooms.ts:61-67) and removes the rooms file. All before any commit, push or Discord message. A search of settings-app/lib, routes and the Director page for ahead/unpushed/uncommitted/porcelain/rev-list found nothing. The app's only git in the memory clone is `git add` of the ledger (game-repos.ts:301-303).

3. The handled case is a different one. ADR-013:84 and progress-rooms.test.ts:364 ("a round that stopped before it recorded reads the same messages again") and progress-hooks.test.ts:69 cover a stop BEFORE the data files are written. A stop AFTER cursor.json is written has no test and no dry-run case (tests/progress-dry-run.ts has no killed-turn case; it […]
- root-cause fix (the skeptic): The proposed fix is a root-cause fix, not a rewording: "round finished" becomes a fact the app works out. Three corrections to it.

1. The app works out the state of the last built round with read-only git in the memory clone (it already runs git there): uncommitted or untracked paths under notes/ (`git status --porcelain -- notes/`), whether a commit `progress-NNNN` exists, and whether HEAD is ahead of its upstream. It writes this into `.claude/progress-settings.json` as one field, for example `unfinished: { round, paths: [...], committed, pushed }` or null. The paths must come from the app, because the bot may not run `git status` and must not guess them; this keeps the parked guard untouched.

2. Go forward, do not roll back. Leave commitRead where it is: round 7's cursor.json stays on disk, so the forum reading kept at "built" agrees with it. Moving commitRead to "pushed" only makes sense if round 7's files are thrown away, which needs `git restore` (the guard refuses it to the bot, and the app should not rewrite notes). Removing the rooms file can also stay at "built" (it is there for privacy, progress-rooms.ts:8-11).

3. One branch at the top of step 1, before the `today.left` check, so that finishing costs no new round: when `unfinished` is not null, the lead adds the named paths, commits `progress-NNNN`, pushes, sends the summary under `---` in `.claude/progress-report.md`, says that round N was finished late, and stops. The Director page shows the same state in one line ("รอบที่ 7 เขียนแล้วแต่ยังไม่ขึ้น GitHub").

Still open, for the owner: "pushed but summary never sent" (the window is wide: the page publish sits between push and reply, :133-135). Either the summary is sent again whenever in doubt (a second copy is harmless, a missing one is not), or the app sends the summary itself once it sees the pushed commit and remembers which round it announced.

Tests that fail first: in tests/settings/progress-files.test.ts, a clone with a bare remote where round 7's files are written but not committed gives `unfinished.round === 7` with the log path among `paths`; committed but not pushed gives `pushed: false`; after the push it is null; and `today.left` is unchanged by the finishing turn. Then one dry-run case that ends the worker's turn after cursor.json and orders again, checking that round 7's summary is sent and no round 8 starts.

### 22. Chat written between the bot's question and the answer is never read, and the rule committed today writes that in

- area: real-use-cases · severity: high · kind: missing-case · effort: medium
- scenario: The owner orders at 20:00 from a room that is not on the Director list. The bot asks "แผนที่ถ้ำเสร็จหรือยัง". For an hour the team talks it over in that room ("เสร็จแล้ว เพิ่ง push", "บอสเลื่อนไปอาทิตย์หน้า"). The owner answers at 21:00. The round records what it read at 20:00 plus the answer, sets the cursor to the answer, and with the new rule reports that hour's messages in read.byRoom as read. The next round starts after the answer. The most relevant hour of chat is in no round, and nothing appears under อ่านไม่ครบ.
- evidence: progress-record.md:94 an answer goes "on at step 5": no step reads a room again. :141 (commit 57ab421) defines the count as messages "up to the one this round leaves there (the order and the answers are messages of the room and count)". Kept run: questions.md of round 2 (git show 91b3dce) noted the reading ended at ...130, but cursor.json has "lastMessage": "300000000000000131" (the answer) and log/2026-11-14-0002.md says "cursor: ... ที่ 300000000000000131 (รวมคำตอบที่ใช้รอบนี้)"; round 1 did the same (111). tests/progress-dry-run.ts:402 counts every chat message <= that cursor as read; :548 only asks `>= 300000000000000121n`. The made-up room has no message between an order and its answer (110->111, 130->131), so 77/77 cannot see it.
- why it is real (the skeptic): Could not refute it. The core holds; two parts of the finding are overstated.

CONFIRMED FROM FILES
- No step reads a room again on an answer or close turn. bot/.claude/progress-record.md:94 (answers "go on at step 5"), :95 (close "go on at step 6"), :101 (step 3 is the only fetch), :119 ("When answers come" uses the answers only). The worker gets the answers as text in its prompt (:52-53).
- People other than the one who orders reach a round only through that fetch: docs/PEOPLE.md:13 ("พิมพ์ในห้องที่เปิด บอตไม่ได้ยิน แต่รอบ /progress-record อ่านข้อความของทุกคนในห้อง").
- The kept run moved the point onto the answer both times. Round 2's questions.md (git show 91b3dce in bot/data/progress-dry-15792/root/bot/repos/memory) planned "cursor ... ห้อง 200000000000000001 ที่ 300000000000000130"; cursor.json holds "lastMessage": "300000000000000131"; log/2026-11-14-0002.md says "(รวมคำตอบที่ใช้รอบนี้)". Round 1: fetch ended at ...110 (notes in e7cc36e), cursor ...111 (99694da).
- Commit 57ab421 wrote it into the rule: progress-record.md:141 "up to the one this round leaves there (the order and the answers are messages of the room and count)". tests/progress-dry-run.ts:396-403 counted() takes cursor.lastMessage as the upper bound and counts every chat id up to it; :548 only asks >= 300000000000000121n. The made-up room (test-chat/200000000000000001.json) goes 110->111 and 130->131, adjacent ids, so nothing can lie between.
- No code looks at a room point the bot fetched itself: settin […]
- root-cause fix (the skeptic): The proposed fix is half right: its option (b) is the root fix, its check is not (questions.md is already empty or about to be when the report is built), and leaving (a)/(b) open is not needed because the app already decided it for its own rooms (ADR-013 row 7ข, progress-rooms.ts:296-300): one reading per round, and nothing marked read that the round never saw.

Root cause: nothing defines what cursor.json `lastMessage` means in a round that asked, so the model writes the newest message it was handed (the answer), and commit 57ab421 turned that habit into the rule and into the test.

1. Contract, in the steps (progress-record.md step 3, step 5 "When answers come", step 7, and :141): for a room the bot fetched, `lastMessage` is the newest message the fetch of step 3 returned. An answer turn and a close turn never move it. Answers are not chat that was read: they live in `qa`, and they do not count in `read.byRoom`. `read.to` is the time of the reading, not of the answer. Remove the parenthesis "(the order and the answers are messages of the room and count)".
2. A check in code on data that is there at build time (settings-app/lib/progress.ts + disagreements() in progress-report.ts), naming the field:
   - status.json `qa[]` gains a required `source: "answer:<message id>"` (today it holds q, a, by and no id).
   - status.json gains `asked: { at, order } | null`, copied from the `asked:` and `where:` lines of questions.md by the answer/close turn; null in a round that asked nothing.
   - Refuse: any `cursor.rooms[id].lastMessage` that is >= the smallest answer id of the round (ids are in time order across rooms), and, when `asked` is set, any `cursor.rooms[id].at` later than `asked.at`. Message: "cursor.json: rooms.<id>.lastMessage is the answer or later; put the last message read before the question". The second rule covers close mode, which has no answer id.
   - Same pass: for a room in the rooms file, `lastMessage` must equal that room's `last:` line of the reading `roomsRead` names (extend readingCounts to return it), so the app's own next start point cannot be pushed forward either.
3. Tests that fail first:
   - tests/settings: a unit test of disagreements() with a cursor point equal to an answer id (refused) and one before it (accepted); add both lines to the mutation list.
   - tests/progress-dry-run.ts: renumber so a third person's message sits between the order and the answer (130 and 131 are adjacent today), change counted() to stop at the reading […]

### 23. An order sent again within 45 minutes of a stopped round gets no room reading and no game pull, right after the bot said "สั่งใหม่"

- area: real-use-cases · severity: medium · kind: logic · effort: medium
- scenario: The worker cannot run (a tool missing from the restricted list, or the Agent call refused). The bot says round 5 stopped and to set the model to "ตามบอต" and order again. The owner does so two minutes later. The app still counts round 5 as running, so the new pull reads no rooms and pulls no game repository. The rooms file left from the first try is older than the new order (and gone after 20 minutes), so the round records with every listed room, the share-zone forum included, under อ่านไม่ครบ, and with a game summary from before. Nothing says that waiting 45 minutes would have given a full round. The same happens after a bot restart in the middle of a round.
- evidence: settings-app/lib/progress-hooks.ts:50 `if (d.waiting(home) || roundRunning(home, d.now())) return`; :15 ROUND_MS = 45 minutes; `started` is cleared only by onBuilt (:56) or by time. progress-rooms.ts:30 the rooms file is removed after 20 minutes. progress-record.md:105 a rooms file "Missing or older" than the order means "write in `unread` that the listed rooms were not read this round, and go on". :67 the stop message tells the owner: ตั้ง "โมเดลที่ใช้บันทึก" เป็น "ตามบอต" ... แล้วสั่งใหม่. tests/settings/progress-hooks.test.ts:42 pins "a second pull while the round runs ... reads nothing again" as intended; no test or dry-run case orders again after a stop.
- why it is real (the skeptic): Could not refute; every step of the scenario is in the files.

1. The app's only "round is running" state is an in-memory timestamp. settings-app/lib/progress-hooks.ts:37-38 (`started`, true for 45 minutes, ROUND_MS at :15). It is cleared only by onBuilt (:56) or by time. A stopped round builds no report, so nothing clears it. `resetRounds` is called only from tests (grep: no caller in settings-app), so a bot restart does not clear it either.

2. A new order's pull is dropped. progress-hooks.ts:50 `if (d.waiting(home) || roundRunning(home, d.now())) return` comes before both `prepare(home, 'round')` and `d.readRooms(home)` (:52-53). readRooms has no other caller anywhere in settings-app (grep: only progress-hooks.ts), so there is no second way to get a reading.

3. The bot is told to throw away the reading that does exist. bot/.claude/progress-record.md:107: the rooms file's `readAt` "must be later than the time of the message that started this round. Missing or older: Read it once more; still so, write in `unread` that the listed rooms were not read this round, and go on." The file from the first try is 2 minutes older than the second order, and after 20 minutes it is deleted (progress-rooms.ts:30 KEEP_MS, :364-369, called every minute from progress-hooks.ts:61).

4. The bot itself sends the owner into this. progress-record.md:67: on a refused Agent call or a missing tool the reply ends with: set the model to "ตามบอต" ... "แล้วสั่งใหม่".

5. Nothing tells the person. progres […]
- root-cause fix (the skeptic): Root cause: the app guesses "a round is running" from one unclear sign (FETCH_HEAD changed) plus a 45-minute timer, and the only end it can see is a built report. A stopped round has no end, and a retried push comes after the end. The proposed fix goes the right way (a fact, not a timer) and is not a symptom patch, but as written it has two holes: (a) a clone left ahead by an earlier round whose push failed ("บันทึกในเครื่องแล้ว แต่ยังไม่ขึ้น GitHub") would make a later order look like a retry; (b) it ignores that today the retried push already arrives after onBuilt.

The fix, in settings-app/lib/progress-hooks.ts only (no guard change, no change to the bot's steps):
1. Take the timer out of onPull. A pull is skipped only for facts read from the clone: a question waits (already there), or the clone is ahead of its upstream (`git rev-list --count @{u}..HEAD` in repos/memory, local, no network; a new HookDeps entry, e.g. `ahead(home)`). Every other pull is a new round: set `started`, prepare, read. When the ahead check cannot answer, read: a spare reading costs a few API calls, a missing one costs the round. Reading again is safe by the readId design (progress-rooms.ts:39-42, :316-319): only the reading cursor.json names is kept, and game-prepare keeps the previous copy (KEEP_COPIES = 2, game-prepare.ts:35).
2. Close hole (a): apply the ahead rule only while a round is open or was just built, i.e. remember in onBuilt that round N was built and treat "ahead" as a retry only until a pull arrives with the clone no longer ahead; an order after that always reads. Do not clear `started` blindly in onBuilt for the timer's use and then let the retry's pull set it again.
3. Keep ROUND_MS only where a guess harms nobody: onMinute (:63), so the timer pull does not move the copy under a round.
4. Tests that fail first, with a real temporary clone and upstream (not a fake dep that returns true, which would pass without the behaviour): "an order after a stopped round reads again" (pull, no build, 2 minutes, pull: two readings); "the pull of a retried push after the report is built reads nothing and does not block the next order" (pull, onBuilt, local commit, pull: one reading; push, pull: second reading); change progress-hooks.test.ts:42 on purpose so its clone is really ahead, and split "someone's own pull" into its own test with the behaviour now chosen (reads again). Add one stop-then-order case to tests/progress-dry-run.ts once its current edit is done.
5. Record in A […]

### 24. The asset ledger is rebuilt without any repository that could not be read this time: its history is lost and every finished asset is refused

- area: real-use-cases · severity: medium · kind: bug · effort: small
- scenario: GitHub history was rewritten, so the Director page tells the owner to delete the clone folder and press prepare. He deletes it; before he presses the button the 15-minute timer (progress-hooks.ts:63) or an ordered round prepares: the repository is missing, so ledger.json is written with no repositories and staged. When each file first came and last changed (the reason the ledger exists, ADR-015 decision 4) is gone: after the new clone every file is "first seen" today. A round in that state has every done asset refused; following step 4 (progress-record.md:115) the bot marks them not done, and the summary shows "Monster: เสร็จ 0 ตัว (-14)" in a history row that is never changed after. One failed git ls-tree (60 s limit) does the same.
- evidence: settings-app/lib/game-prepare.ts:261 starts each preparation with `{ v: 1, repos: {} }`; :283, :284 and :287 return early for a repository that is missing, not ready, or whose file list could not be read, before :301 fills its entry; :265 then writes the ledger whenever a repository is listed. :216 `first: before?.first ?? { commit, at }` takes history only from the ledger before. settings-app/lib/progress-report.ts:114 refuses each done item: "อ้าง repo ... ซึ่งไม่มีในทะเบียน asset". game-repos.ts:241 a round or timer never clones a missing repository, and :172 the app's own hint tells the owner "ลบโฟลเดอร์ clone แล้วกด \"เตรียม repo ของเกม\" ใหม่". tests/settings/game-prepare.test.ts:302-309 (not cloned yet) checks the summary only, never the ledger.
- why it is real (the skeptic): Could not refute it; every cited line matches what I read.

PROVEN IN CODE
- settings-app/lib/game-prepare.ts:261 starts each preparation with an empty ledger `{ v: 1, repos: {} }`.
- prepareOne returns before filling the entry at :301 in three cases: :283 (clone folder missing), :284 (state not 'ready' or no commit; game-repos.ts:148-155 gives this for 'not-a-clone', 'other' and an odd .git/config), :287 (git ls-tree failed or passed its 60 s limit, game-repos.ts:272-273).
- game-prepare.ts:264-266 still writes and stages ledger.json, because the condition is `synced.repos.length` (repositories listed), not repositories read. With one listed repository the file becomes `{ v: 1, repos: {} }`, which the schema accepts (progress.ts:96-108).
- :216 `first: before?.first ?? { commit, at }` and :300 take history only from the ledger just before, so after the next clone every file's first/changed is today.
- progress-files.ts:239 hands that ledger to disagreements(); progress-report.ts:108-114 runs because the ledger is non-null, and every done item with source `repo:<folder>:...` gets "อ้าง repo ... ซึ่งไม่มีในทะเบียน asset". The report is then 'not built' (progress-files.ts:244-247).
- game-repos.ts:241 a round or timer never clones a missing repository; :172 the app's own hint tells the owner to delete the clone folder and press prepare.

A WIDER TRIGGER THAN THE FINDING SAYS
- The owner's click itself goes through prepareGame (routes/workspaces.ts:82). If he deletes the folder  […]
- root-cause fix (the skeptic): The proposed fix is a root-cause fix, not a symptom patch. Tighten it in two ways.

1. One rule in one place, not three patched returns. In prepareGame (settings-app/lib/game-prepare.ts), after the loop at :263 and before the write at :265: for every listed folder that has no entry in `ledger.repos`, copy its entry from `prevLedger` unchanged, keeping its old `commit` and `at` so the ledger says honestly which version it describes. An entry is dropped only when the folder is off the list. A fourth early return added to prepareOne later then cannot bring the bug back. Done items keep passing the check at progress-report.ts:113, which matches how a 'stale' repository is already treated; the summary and step 4 already put the repository's state in risks.

2. Tests that fail today, in tests/settings/game-prepare.test.ts, ledger block:
- Prepare with 'setup'; remove the clone folder; prepare with 'round'. Assert `ledger().repos.game.files` still holds Goblin.png with its original `first.commit`. Then push upstream, prepare with 'setup' again, and assert `first.commit` is unchanged and `changed.commit` moved only if the file changed.
- The :284 path: make the clone's `.git` not a directory (or its origin another repository), prepare, assert the entry is kept.
- A repository taken off the list: its entry is gone (the one case where it should go).
- One line in tests/settings/progress-agreement.test.ts or the report test: a ledger carried forward for a 'missing' repository does not refuse done items.

Not needed: any change to the bot's steps, the guard or the report check. Old ledgers also sit in the memory repository's git history, so a ledger already lost can be put back by hand from an earlier commit; the app does not need to do that.

### 25. Rooms outside the owner's list: cursor.json only ever gains rooms, and anything older than the latest 100 messages is lost for good

- area: real-use-cases · severity: medium · kind: missing-case · effort: medium · needs the owner
- scenario: (1) The owner lists the share-zone forum, runs two rounds, then unticks it. The forum's id stays in cursor.json, the bot's own tool cannot read a forum, so every later round says "อ่านครบ 1 จาก 2 ห้อง" with that forum under อ่านไม่ครบ, and no page or command removes it. (2) A round ordered once from a second room keeps that room for ever: read every round while it is open, reported unread while it is closed. An order sent once in a DM would add the DM the same way and later rounds would summarise it in public (unverified against the plugin). (3) A busy week puts 250 new messages in the order room: the round reads the latest 100, writes one unread line, and moves the cursor past the other 150. Listing the room afterwards does not bring them back (the app reads from the cursor), and the unread line does not say what the owner could have done.
- evidence: progress-record.md:101 "The rooms are the room this order came from and every room in `cursor.json`. For each, `fetch_messages` once (100 messages at most, no paging)"; :102 an unreachable stretch is only written in `unread`, and the cursor still moves to the newest message. No step removes a room; the app only reads cursor.json (progress-rooms.ts:351-361, game-prepare.ts:68, progress-app.ts) and the Director page has no control for it. The notice the app posts in a listed room promises "เอาห้องออกได้ที่หน้า Director" (progress-rooms.ts:74). lib/rooms.ts:6 says the plugin refuses its tools in a closed room (comment; the plugin itself was not read).
- why it is real (the skeptic): Confirmed in part. One of the three scenarios is a new, real gap; one is an already accepted limit; one is not confirmed.

CONFIRMED (scenario 1, a room that leaves the owner's list):
- bot/.claude/progress-record.md:101 makes "every room in cursor.json" a room of every round, and :104 says a room that cannot be read is skipped and written in `unread`. No step ever drops a room (:123 and :187 only write the file).
- A listed forum does get into cursor.json: step 3 (:107) tells the bot to write the forum's `last:` line there, and settings-app/lib/progress-report.ts:66 refuses a round whose counted room is missing from the cursor. The kept run shows it: bot/data/progress-dry-15792/root/bot/repos/memory/notes/progress/cursor.json holds forum 200000000000000002 beside the order room.
- After unticking, the app stops covering it (progress-rooms.ts:293, :308 read only `director.progress.channels`), so the bot falls back to its own tool. A forum can never be opened for that tool: settings-app/lib/discord.ts:104 lets only types 0 and 5 onto the Rooms page. So it is unread in every later round.
- The summary then says so for ever: progress-report.ts:178 prints "อ่านครบ {rooms - unread.length} จาก {rooms}", and :241/:386 print "อ่านไม่ครบ N ห้อง" in STATUS.md and the page.
- No way out in the product: the app only reads cursor.json (progress-rooms.ts:341-361, game-prepare.ts:66-71, progress-app.ts:78-80), and a search of features/director, features/channels and i18n/director.ts finds n […]
- root-cause fix (the skeptic): Root cause: nobody owns "the rooms of this round". The set is implied by cursor.json, a file of read points that the model writes and nothing prunes. The app knows which rooms are listed and which can be opened, but never tells the bot, and no check can see the problem: `unread[].room` is a free-text name (settings-app/lib/progress.ts:49), the summary only subtracts `unread.length` (progress-report.ts:178), and the app never learns the order room (progress-hooks.ts onPull gets only `home`).

The proposed fix is not a symptom patch, but it is over-scoped and not checkable as written: it moves all reading to the app (an ADR-004 change) while naming no field and no check, and the app still would not know a first order from a new room.

The smaller root fix:
1. One owner. The app already reads cursor.json and the server's room list. In `settingsFileOf` (progress-files.ts:112-136) add a field, for example `roomsLeft`: ids in cursor.json that are not listed and that the bot's tool can never read (not a type 0/5 room of the server, or gone). Step 3 becomes "the order room, plus the cursor rooms not in `roomsLeft`", and step 7 leaves those ids out of cursor.json.
2. A check that names the field. Give `unread[]` an optional room `id` (required when the line is about a room) and refuse, in `disagreements()`, a round whose `read.byRoom`, `unread` or cursor.json still holds an id from `roomsLeft`. Count "อ่านครบ" from ids (unread ids that are keys of byRoom), not from list lengths.
3. The page keeps the notice's promise: the Director rooms card shows rooms the rounds still remember that are not listed, with a remove action.
4. Tests that fail first: a unit test (cursor holds a forum, the list is empty: the settings file names it, and a status with it in `unread` is refused); and a third round in tests/progress-dry-run.ts after unticking the forum, expecting no unread line and no forum in cursor.json.

Owner decisions inside this:
- Does a text room that was only ordered from once stay a room of every round while closed (today: unread every round), or leave until someone orders there again?
- May a DM ever be a room of a round? If not, step 1 should say so and the app should name a DM id in `roomsLeft`.
- The 100-message stretch (D5, accepted): if recovery is wanted, the round must keep the old point when it reports a gap (for example `gapFrom` beside `lastMessage`), so the app reads from there once the room is listed. Rewording the unread line alone would not recover  […]

### 26. An answer to a waiting question can fail to arrive or to be recognised, and neither the question, /status nor the page says what to do

- area: real-use-cases · severity: medium · kind: human-gap · effort: medium · needs the owner
- scenario: The owner types /on at 20:00 and orders a round at 20:50; the bot asks three questions. He comes back at 22:30 and types "1 ก 2 ข 3 ยังไม่ตัดสิน". The room closed at 21:00, so the message never reaches the bot and nothing answers. /status says the round waits for an answer, which he just gave. If he works out to type /on and answer again after the PC restarted overnight, a fresh session sees a bare "1 ก 2 ข ..." with no question in view; whether it opens questions.md is the model's guess, and the only test of that case uses an answer that announces itself.
- evidence: settings/schema/listen.ts:8 /on opens a room for 60 minutes by default, lib/rooms.ts:28 at most 480; lib/rooms.ts:6 a closed room: "the plugin drops every message". settings/schema/director.ts:51 the wait for an answer defaults to 24 hours, up to 168. The question format (progress-record.md:216-221) names no time and no /on; lib/progress.ts:184 and web i18n/director.ts:46 say only "ตอบคำถามของบอตในห้องก่อน". The room does post an expiry card (rooms.ts:189). bot/CLAUDE.md:10 leaves it to the model to notice "when someone answers questions you asked ... after a restart when you do not remember asking". tests/progress-dry-run.ts:459-461 tests the restart with an answer that begins "ตอบคำถามของรอบนี้ทุกข้อ: ..." and ends "ถ้ามีข้ออื่นที่ไม่ได้พูดถึงตรงนี้ ให้เลือกข้อ ก)". Plugin behaviour is taken from the comment, not read.
- why it is real (the skeptic): Could not refute it, but it is two findings of unequal standing and the title overstates.

PART A (closed room) - confirmed from files.
- settings-app/lib/settings/schema/listen.ts:8: /on opens a room for 60 minutes by default, max 480 (rooms.ts:28). settings-app/lib/settings/schema/director.ts:51: a question waits 24 hours by default, up to 168. Even the longest window (8 h) is shorter than the default wait, so any answer that is not immediate meets a closed room.
- settings-app/lib/rooms.ts:52-63 (groupsFor): a room past its time gets no entry in access.json, owners included; after 10 minutes of draining (rooms.ts:30) nothing is left. That the plugin then drops the message rests on the comment at rooms.ts:6 and docs/ADR-004 line 83; the plugin's own code is outside the repo and I did not read it.
- Nothing ties the two timers together: the only callers of openRoom/closeRoom are /on, /off and the page (slash.ts:300-314, routes/access.ts:66). The app parses only `round:` and `asked:` from questions.md (progress-files.ts:124-125), never `where:`, so it does not know which room the question waits in.
- /status (progress.ts pendingLine, read today at about line 184) and the Director line (web/src/app/core/i18n/director.ts:46) both say only "answer the bot's question in the room first", which cannot work while that room is closed. The question format (bot/.claude/progress-record.md:213-221) names no time and no /on.
- The app's own reading of listed rooms cannot carry the answer  […]
- root-cause fix (the skeptic): Root cause: two timers set separately (room window 60 min, answer wait 24 h) with no contract between them, and the app never learns which room a question waits in.

The proposed fix is half symptom patch:
- The CLAUDE.md rule cannot work as written: `question` in progress-settings.json is {round, asked, expired} (progress-files.ts:84) and holds no room, and the bot reads that file only inside the steps. It is a reworded sentence.
- A bare "1 ก 2 ข ..." cannot be hard-coded in the dry run: the number of questions differs per run (the dry run's own comment says so).
- The three added lines are only real if the app first knows the room.

Real fix, in order:
1. Contract in code. settingsFileOf (progress-files.ts:122-128) parses `where: discord:<room id>/<message id>` strictly (17-20 digits, else null) and carries `question.room` into ProgressSettingsFile, ProgressSetup (progress-app.ts:50) and StatusView. No change to the steps: they already write `where:` (progress-record.md:205).
2. Say it from that field. When question.room is not in openRooms(): the /status pending line and the Director waiting line name the room and say to /on there, then answer again; roomsTick adds the same line to the expiry card of that room; the /on answer in that room says round N waits for an answer here. Tests that fail first in tests/settings: progress-files.test.ts (where parsed; a malformed where gives null), progress.test.ts (statusCard with pending and a closed room), the rooms test (expiry card of the question's room), and the director-ready line.
3. Restart, by code instead of the model's guess: SessionStart stdout lands in the session (notify.ts:4-5). Print there, when questions.md has text: round N waits for answers asked in room X; a message there may be its answer; Read .claude/progress-record.md first. It must print before notify.ts:16, which exits early when notices are off or quiet, or live in its own hook. Unit-test the text. In the dry run, build the bare answer from the questions it already counts in reply-1.md ("1 ก 2 ก ..."), so the check fails when a fresh session does not recognise it.
4. Owner decides (changes ADR-004): should the asking room stay open, or reopen for answers only, while its question waits? An open room sends everyone's messages to Claude, so this is not a code-only choice. Items 1-3 work without it.

### 27. An answer to only some of the questions has no defined outcome

- area: real-use-cases · severity: medium · kind: missing-case · effort: medium
- scenario: The bot asks four questions. The owner answers 1 and 2 and writes "ข้อ 3 กับ 4 ขอถามเพื่อนก่อน". Depending on the model the bot sends all four questions again, or says the round stopped, or records and moves 3 and 4 to unclear although the steps say they wait. If it waits, answers 1 and 2 live only in the lead's session: after a restart or a context compaction they are gone and the worker of the next turn never sees them.
- evidence: progress-record.md:119 "A question nobody answered waits ... When every question is answered, go on." The worker's only results are `written`, `ask` and `stop` (:59-61); for `ask` the lead sends "the questions exactly as they stand there" again (:66), for `stop` it says the round stopped (:67). No line says where the answers already given are kept, what the person is told, or whether `asked:` (the 24-hour clock, :95) starts again. The lead passes the worker only the answering messages of this turn (the `answers:` line of the prompt), and the lead "reads no chat". Neither tests/settings/progress-steps.test.ts nor the dry run has a partial answer; the dry run's answers always cover every question.
- why it is real (the skeptic): Could not refute it; the files confirm it and show it is a little worse than reported.

1. The steps assume a state they never define. C:\Discord Project\bot\.claude\progress-record.md:119 says only "A question nobody answered waits ... When every question is answered, go on." Nothing says what happens in the turn where some are answered. The worker's results are only written / ask / stop (:59-61). `ask` makes the lead resend "the questions exactly as they stand" (:66); `stop` makes it say the round stopped (:67). Line :95 (close) speaks of "every question still open", but no line says where an answered question is marked closed. The questions.md shape (:205) has round, asked, where, the questions, and `## notes` = "what you had read and sorted so far" - no place for answers and no rule about `asked:` on a rewrite.

2. The loss needs no restart. The worker is a new session each turn and is given only this turn's answering messages (prompt line `answers:`, :53); the lead "reads no chat ... writes no note" (:36). So answers 1 and 2 from the first turn reach the second turn only if the first worker happened to write them into questions.md, which no step requires. Mode `close` (:95) carries no answers at all, so after 24 hours the answered questions go to `unclear` with the rest.

3. The owner's own decision is only half carried into the steps. C:\Discord Project\docs\HANDOFF-progress-record.md:357: "คนตอบคำถามไม่ครบทุกข้อ | ข้อที่ตอบแล้วใช้คำตอบ ข้อที่ไม่ตอบทำตามข้อ D2" (D2 at : […]
- root-cause fix (the skeptic): The proposed fix is a real contract, not a rewording, but it has three holes; the full fix is:

1. One shared shape for questions.md, named in the steps and parsed by the app. Each question keeps its block; an answered one gets a line under it `answer:<message id> by <user id>: <text>`. `asked:` is written once, when the round first asks, and is never changed by a later write (this is D2 as the hand-off decided it: the wait runs from the first asking; record that for the owner).

2. A fourth worker result in progress-record.md, `RESULT wait <N>`: in mode answers the worker writes each given answer under its question, leaves the rest open, ends with `wait`. The lead commits questions.md as progress-NNNN-ask and replies with only the questions still open ("รอบที่ N ยังรออีก K ข้อ" plus those blocks). Step 5 "when answers come" and step 1 mode `answers` AND mode `close` must both say: first use the answers already in the file. The proposal forgot `close`; without it the 24-hour close still drops the stored answers into unclear. The same lines must hold for the one-session mode (subagent null).

3. A check in code, not only words. In settings-app/lib/progress-files.ts replace the two regexes at :124-127 with a parser of that shape that returns round, asked, questions total, open count and the answer ids, and put `question.open` in progress-settings.json so step 1's "รอคำตอบอยู่" reply and the Director page can say how many wait. A non-empty questions.md with no readable `asked:` must be reported as a fault (today it silently never expires, :127), and the app's once-a-second look should refuse or flag a rewrite of the same round whose `asked:` moved later. Unit tests that fail first: partial file -> open count and ids; `asked:` moved later for the same round -> flagged; missing `asked:` -> flagged, not "never expires".

4. Tests that prove behaviour. Adding one more string to progress-steps.test.ts:172 only proves the words exist; keep it but do not count it as coverage. In tests/progress-dry-run.ts make one round a real two-turn answer: remove the catch-all sentence from :461 for that round, answer some questions first, then check by name: (a) the reply after the first answer holds only the open questions, (b) questions.md holds the given answers with their message ids, (c) `asked:` is unchanged, (d) nothing is in status.json yet, (e) after the second answer status.json `qa` carries both answering message ids. Add a second variant where the rest is never answe […]

### 28. A forum post with no point of its own inherits the forum's point, so its unread messages are skipped for good

- area: forum-reading · severity: medium · kind: bug · effort: medium
- scenario: The owner ticks share-zone (40 posts) and orders the first round. The app reads posts newest first; post 7 times out. The file has 6 posts, `last: <newest message of the forum>` and `error: อ่านไม่ได้`. The bot records: the error goes into unread once, and the forum's cursor moves to the newest message. In the next round posts 7 to 40 have no point, take the forum's point, are found not newer, and are skipped; that point is then stored for each of them. Their pictures, documents and questions never reach any round, and no later report says so. The same happens to a post outside the newest 100 when someone replies in it later (only the reply is read), and to posts the limit did not reach when the worker moves the cursor but leaves out `roomsRead`. This is not H1 of the earlier audit (a reading nobody used being kept): here the reading is used, and the posts have no point at all.
- evidence: settings-app/lib/progress-rooms.ts:208 `const from = read[p.id] ?? after`, and :210 skips a post whose last message is not newer than `from`. The comment at :206-207 says this is right for "a post made since the round before"; three other kinds of post reach it too. (a) :219 `messagesOf` throws for one post (a timeout after `discordTimeoutSec`, default 15 s; a second 429; a 5xx; a 404 for a post deleted since the listing) -> catch at :235-238 marks the whole forum `error`, but `s.last` and the points of the posts already read stay, the later posts get no point, and the `cuts` collected so far are dropped (:227 is never reached). bot/.claude/progress-record.md:107 tells the bot to write the `last:` line into cursor.json also when `error:` is there. (b) :182-188 posts outside the newest 100 get no point. (c) settings-app/lib/progress.ts:67 `roomsRead` is optional and nothing compares the forum's `lastMessage` with it (grep of progress-report.ts and progress-files.ts: only progress-files.ts:241 uses it, to count); when it is missing, commitRead (:61-67) keeps `{}`. Tests: tests/settings/progress-rooms.test.ts:408 fails whole rooms only; no test fails one post; the file does not import […]
- why it is real (the skeptic): I could not refute it. The finding bundles three things of different weight; only (a) is a bug.

(a) CONFIRMED BUG, by reading the code path end to end.
- C:\Discord Project\settings-app\lib\progress-rooms.ts:187 sorts posts newest-written first; :205-226 is one loop with no try/catch of its own; :219 `messagesOf` can throw (settings-app/lib/discord.ts:42 aborts after discordTimeoutSec, :53-56 retries a 429 once only, :60 throws on any 5xx/404). The only catch is the room-wide one at :235-238: it sets `s.error` and nothing else. So `s.last` (set by `note` at :223 for the posts already read; because of :187 that is the newest message of the whole forum), `s.posts` and the `next` points of the posts already read all stay; the failing post and every post after it get no entry in `next`; the `cuts` gathered so far are dropped because :227 is never reached.
- :263-264 then writes both `last: <newest id>` and `error:` into the rooms file. C:\Discord Project\bot\.claude\progress-record.md:107 tells the bot that an `error:` line goes into `unread` and, with no exception for an error, "that room's entry is the id and time on its `last:` line". So cursor.json moves the forum's point to the newest message, and `commitRead` (:61-67) keeps points only for the posts that were read.
- Next round: :208 `const from = read[p.id] ?? after` gives every unread post the forum's point; :210 finds its last message not newer, writes that point into `next` and skips it. After that round the wrong poin […]
- root-cause fix (the skeptic): The proposed fix is half root cause, half a rule that needs care.

ROOT CAUSE: the forum's point in cursor.json means "newest message read anywhere in the forum", yet :208 uses it as "everything below this was read" for any post without a point of its own. That is only true if every post the listing returned leaves readRoom with its own point on every path. The limit path keeps that invariant (:216); the failure path does not.

1. The real fix for (a), in readRoom (settings-app/lib/progress-rooms.ts): give each post its own try/catch inside the loop. A post that fails gets `next[p.id] = from ?? '0'` (the same value the limit path writes), is named in the room's `error:` (post name, plain reason), and the loop goes on, so later posts are still read and `cuts` survive to :227. State the invariant in the comment: every post in `posts.list` has an entry in `next` when the loop ends. No change to the bot's steps is needed: with the invariant, moving the forum's point while `error:` is there is harmless.
   Tests that fail first (tests/settings/progress-rooms.test.ts; the fake `get` needs a way to throw for one channel's /messages once): (i) first read, 5 posts, the 3rd throws DiscordError(500): the file still holds posts 4-5, `error:` names the 3rd; then cursor + commitRead, heal, read again: exactly the 3rd post's messages come back; (ii) the same in a later round with two posts made since the round before, the first of them failing; (iii) a timeout (a plain Error, not DiscordError) takes the same path.

2. For (c), a check in code that names the field (settings-app/lib/progress-report.ts beside `readingCounts`, fed from progress-files.ts:241 where the rooms file is still present): for each `## room <id> · … · forum` of the rooms file, if cursor.json `rooms.<id>.lastMessage` equals that room's `last:` id while `roomsRead` is not the file's `readId`, report "cursor.json: roomsRead ไม่มี/ไม่ตรง …". A forum's point can only come from that file (the bot's own tool cannot read a forum), so the check cannot fire wrongly. Test in tests/settings/progress-files.test.ts or progress-agreement.test.ts: the problem appears without `roomsRead` and goes with it.

3. For (b), correct the document and add the missing test now: ADR-013 row 73 must say what the code does (a forum over 100 posts: only the 100 written in last are read, the rest are not read and the file says so), and a test must build more than MAX_POSTS posts and assert the cut line and which posts were kept. Whe […]

### 29. Over 300 KB the file drops the oldest messages after the points are fixed: they count as read, though ADR-013 says the next round continues

- area: forum-reading · severity: medium · kind: bug · effort: medium
- scenario: Three busy rooms are listed and nobody orders a round for two weeks. The next round reads up to 400 new messages in each, 1,200 lines; in Thai (3 bytes a letter) that passes 300 KB at about 60 letters a message. The app cuts a quarter of the biggest room: the messages that come right after the point the round before left. The cursor then moves to the newest message. Those messages are never read by any round; the report says once that older messages were cut, and the owner reads that as "will be read next time", which is what the ADR promises.
- evidence: settings-app/lib/progress-rooms.ts:272-281: the trim runs inside roomsText, after readRoom has set `s.last` (:198) and each post's `next` (:220); it removes the oldest messages (`biggest.messages.splice(0, drop)`, and for a forum the oldest of the last post) and adds `ไฟล์ใหญ่เกินเพดาน ข้อความที่เก่ากว่าของห้องนี้ถูกตัดออก`. `last:` still names the newest message, and the bot writes that into the cursor. tests/settings/progress-rooms.test.ts:424-432 asserts the size, the sentence, and that the newest line is still there: it holds the loss in place and never reads a second round. docs/ADR-013-progress-settings.md:73: "ไฟล์เกิน 300 KB | อ่านจากเก่าไปใหม่เท่าที่เพดานให้ รอบถัดไปอ่านต่อจากจุดนั้น".
- why it is real (the skeptic): Could not refute; the code does what the finding says, with two corrections.

What I read:
- settings-app/lib/progress-rooms.ts:142-155: a read after a cursor returns the messages oldest first, so the trim at :277 (`biggest.messages.splice(0, drop)`) removes exactly the messages that come right after the cursor. For a forum, :278 removes the oldest messages of the last post listed and pops the post when it is empty.
- :198 sets `s.last` and :220 sets `next[p.id]` while fetching. The trim runs later inside `roomsText` (:272-281), called at :312. `next` is saved untouched at :319, and `last:` is rendered from the untrimmed `s.last` (:263).
- bot/.claude/progress-record.md:107: the bot writes the id on the `last:` line into cursor.json, and a `cut:` line only goes into `unread` in plain words. So the dropped messages get one mention with no ids, and the cursor (and each forum post's point, after commitRead :61-67) moves past them. The next read starts at `cursor[id]` (:308) and never fetches them.
- docs/ADR-013-progress-settings.md:73 promises for the 300 KB case that the next round reads on from that point, and names progress-rooms.test.ts as the proof.
- tests/settings/progress-rooms.test.ts:424-432 is the only size-limit test. tests/mutations/progress-rooms.json:34 (`while (false)`) proves only that the cap exists.

Corrections to the finding:
- The existing test is not wrong. It is a first read with no cursor, where dropping the oldest is the designed behaviour (same wordin […]
- root-cause fix (the skeptic): The proposed fix is the right direction and not a symptom patch, but it is incomplete.

Root cause: the points (`s.last`, `next`) are fixed at fetch time, while the set of messages actually shown is decided later inside a text-rendering function.

Fix in settings-app/lib/progress-rooms.ts:
1. Move the size fitting out of `roomsText` into its own step in `readRooms`, between reading and writing (before :312 and before `next` is saved at :319). `roomsText` then only renders.
2. Carry each post's starting point (`from`) in `Section`; it is not there today, and the fitting step needs it.
3. In the fitting step, for anything read after a point (a text room with `after`, a forum post with a `from`): drop from the newest end. Only a first read (no point) may drop the oldest.
4. After fitting, derive the points from what is kept, in one place:
   - `s.last` = the newest message kept in the section, or `nothing new` if none remain.
   - `next[p.id]` = the newest message kept in that post.
   - For a post dropped entirely: `next[p.id]` = its `from`, or '0' on a first read (as :216 does).
5. Use a different `cut:` sentence for this case, saying the newer messages wait for the next round, so `unread` tells the truth.

Tests that fail first (keep the existing first-read test at :424-432):
- A text room with a cursor and more than 300 KB of new messages: read, record the cursor from the `last:` line, read again. The two rounds together must show every id with no gap, and `last:` must equal the newest line shown.
- The same for a forum post with a point, going through `roomsRead` and `commitRead`. The helpers at tests/settings/progress-rooms.test.ts:257-300 already do this pattern.
- A mutation entry in tests/mutations/progress-rooms.json that removes the roll-back of `last`/`next`.

`roomsText` is also called from tests/settings/progress-files.test.ts:237 and tests/progress-dry-run.ts:261; its signature can stay if the fitting is a separate function. No guard change and no change to the bot's steps is needed: they already follow `last:`.

### 30. The opening message of a post, which is the document or picture itself, is the part most likely not to be read

- area: forum-reading · severity: medium · kind: missing-case · effort: medium
- scenario: First round on share-zone. (1) A character post with 130 replies: the newest 100 are read, the first 30, with the picture and its description, never. (2) After 380 messages 20 are left; the next post has 45 messages: its newest 20 are read, its point moves to the end, and its opening message is lost for good, while the posts after it (point `0`) are read in full next round. (3) A designer pastes a 1,900-character design note as a post: the round sees the first 1,200 characters and nothing says the rest is missing.
- evidence: settings-app/lib/progress-rooms.ts:219 `messagesOf(get, p.id, from, Math.min(left, PAGE))`: on the first read of a forum `from` is null, so :157-168 take the newest messages, and :220 puts the post's point at its newest message; :225 says `อ่านเฉพาะช่วงล่าสุด ข้อความก่อนหน้านั้นไม่ได้อ่าน`. :128 `line(m.content, MAX_TEXT)` cuts every message at 1,200 characters (:25) with only `…` and no `cut:` line; Discord allows 2,000 (4,000 with Nitro). Tests at tests/settings/progress-rooms.test.ts:244 and :259 use 6 posts of exactly 100 messages against a limit of 400, so the limit always falls between two posts and the case of a post read in part on a first read is never run.
- why it is real (the skeptic): I tried to refute it and could not: all three scenarios follow from the code, and no test runs any of them.

(1) Long post on a first read. settings-app/lib/progress-rooms.ts:208 `const from = read[p.id] ?? after` is null on the first round of a forum (no point for the post, no entry for the forum in cursor.json). :219 calls `messagesOf(get, p.id, null, Math.min(left, PAGE))`, and with no `after` the function takes the newest-first path (:157-168). For 130 messages and budget 100: page 1 gives 100, page 2 gives 30, :165 returns `out.slice(0, budget).reverse()` = the newest 100. :220 then sets the post's point to the newest message, so the first 30 (the opening message, whose picture and description are the post) are never asked for again. :225 does say it once in `cut:` ("อ่านเฉพาะช่วงล่าสุด ข้อความก่อนหน้านั้นไม่ได้อ่าน"), and bot/.claude/progress-record.md:107 sends `cut:` into `unread`, so this part is disclosed, but it is permanent.

(2) Limit lands inside a post. With 20 left and a 45-message post, :219 passes budget 20; page 1 returns 45, :165 keeps the newest 20, point moves to the end. The posts after it get `next[p.id] = from ?? '0'` (:216) and are read from their start next round through the `after` path. So the one post at the boundary is the only one that loses its opening for good; that is an inconsistency inside the same function, not a chosen rule.

(3) 1,200 characters. :121-124 `line()` cuts to `max - 1` plus `…`; :128 applies MAX_TEXT = 1200 (:25) to every m […]
- root-cause fix (the skeptic): The first part of the proposed fix is the root fix; the second part is not safe as written.

1. Forum posts are always read oldest first. In readRoom (settings-app/lib/progress-rooms.ts:208) a post with no point of its own and no forum point starts at '0' (`read[p.id] ?? after ?? '0'`), the same value :216 already writes for posts the limit did not reach. The opening message then comes first and a long post goes on next round from its point. The newest-first branch of the message at :225 becomes dead for forums and should be removed, so one sentence ("รอบถัดไปจะอ่านต่อจากจุดที่อ่านถึง") is true for every forum cut. This makes the code match ADR-013:73, which already says oldest to newest with continuation, so no new decision is needed; the newest-400 rule stays for plain text rooms (test :163).

2. The text cut must be a named fact, not a `…`. `line()` should report that it cut; toMessage keeps the full length; the room's `cut:` line names each cut message (source id, shown N of M characters). Because progress-record.md:107 already sends every `cut:` into `unread`, this reaches the person with no new instruction to the bot. Better still, do not lose the text: write a long message as continuation lines with the same `discord:<post>/<message>` source.

3. Do NOT simply raise MAX_TEXT on the argument that "the file's size limit already bounds the total". The size limit is applied in roomsText (:272-281) after the points are fixed: it splices whole messages out (for a forum, the oldest messages of the last post listed, again the opening), while `next[p.id]` (:220) and `last:` (:198, :263) still point past them, and readRooms stores those points (:319). Trimmed messages are therefore counted as read and never return, although ADR-013:73 promises the next round goes on from there. Raising the per-message limit to 2,000-4,000 characters (up to 3 bytes each in Thai, 400 messages) makes that trim fire far more often and turns a cut tail into whole lost messages. The byte budget has to be spent while reading, in readRoom, oldest first: stop taking messages when the budget is used and leave the post's point and the room's `last` at the last message actually written. Only then may MAX_TEXT go up. Before raising it, also check against the official Claude Code docs how long a line the bot's Read tool returns, since each message is one line.

4. Tests that fail today, written first: (a) first read of one post with 130 messages: the first line under the post is message 1, […]

### 31. Once a forum holds more than 100 posts, every round reports it as not fully read, for ever

- area: forum-reading · severity: medium · kind: logic · effort: medium
- scenario: After some months share-zone holds 101 posts (the app's own notice is one of them). From that round on, every summary and STATUS.md says share-zone was not fully read, though every new message was. The owner cannot tell this from a real gap, and learns to ignore the one line that is meant to warn him.
- evidence: settings-app/lib/progress-rooms.ts:188 `cut: cut || list.length > MAX_POSTS` and :182 count every post the forum ever had, open and archived, whether or not anything in the dropped ones is new; :203 turns it into `ฟอรัมนี้มีโพสต์มากกว่า 100 โพสต์ อ่านเฉพาะโพสต์ที่มีคนเขียนล่าสุด` on every reading. bot/.claude/progress-record.md:107: a `cut:` line goes into `unread`. settings-app/lib/progress-report.ts:241 then prints `มี N ห้องที่อ่านไม่ครบ` and :178 `อ่านครบ … จาก … ห้อง`. :177-185 also asks Discord for up to 6 pages of archived posts on every round. No test has more than 6 posts.
- why it is real (the skeptic): Could not refute the core; two sub-claims are wrong.

CONFIRMED (read myself):
- settings-app/lib/progress-rooms.ts:182 sets `cut = true` when the archived listing stops (`has_more` and `seen.size >= MAX_POSTS`), and :188 returns `cut: cut || list.length > MAX_POSTS`. Both depend only on how many posts the forum has ever had (open + archived), never on whether a dropped post holds anything newer than the last round. :203 turns it into the `cut:` line `ฟอรัมนี้มีโพสต์มากกว่า 100 โพสต์ ...` on every reading.
- Dropped posts never get a point: `next[p.id]` is written only inside the loop over `posts.list` (:205-226), which is already sliced to 100. So nothing can ever clear the condition.
- bot/.claude/progress-record.md:107: "A line `error:` or `cut:` under a room goes into `unread`". settings-app/lib/progress-report.ts:178 (`อ่านครบ X จาก Y ห้อง`), :241 (`มี N ห้องที่อ่านไม่ครบ`), :386 (page header) are all computed from `unread.length`, so the headline is wrong for every round after the forum passes 100 posts. The app's own notice is a post in the forum (:93), so it counts.
- No test covers it: tests/settings/progress-rooms.test.ts never creates more than 6 posts (:244, :257) and MAX_POSTS is not referenced in any test. docs/ADR-013-progress-settings.md:73 lists "ฟอรัมเกิน 100 โพสต์" as handled ("รอบถัดไปอ่านต่อจากจุดนั้น · ไฟล์บอกว่าตัดตรงไหน") and names progress-rooms.test.ts as its proof: that test does not exist, and the code does not do what the row says (the posts beyon […]
- root-cause fix (the skeptic): The proposed fix is partly a symptom patch and incomplete as worded: (a) its clause "no point and older than the forum's point" keeps the cut on for ever for a forum that was already over 100 posts at the first read, because dropped posts never receive a point; (b) it only helps at :188; at :182 the dropped posts were never fetched, so there is nothing to compare; (c) the paging half fixes a problem that does not exist.

Root cause: the app keeps no point for a post it dropped, so "over the limit" can only be judged by the total count. Fix in settings-app/lib/progress-rooms.ts:
1. postsOf returns the dropped posts too (`rest = list.slice(MAX_POSTS)`), and readRoom writes a point for each, as :216 already does for posts the 400-message limit did not reach: `next[p.id] = read[p.id] ?? after ?? '0'` (or the post's own `last` if the owner chooses "baseline", see below). This also closes the silent loss when more than 100 posts are active in one round.
2. The cut line is raised from a named condition, not from the count: only when a dropped post has `last` newer than its point (something new really was not read), plus once on the reading that first drops never-read posts.
3. For the paging stop at :182: remember in the app's state file (progress-rooms.json) that the forum's older archived posts were already reported (for example the archive_timestamp reached), and raise `cut` there only on the first reading, or when the stop point is newer than the one remembered. An archived post cannot receive a message without becoming active again, so anything behind that point holds nothing new.
4. Tests that fail first, in tests/settings/progress-rooms.test.ts, both shapes: 120 open posts, and more than 100 archived posts so the mock's `has_more` (:50) is true. Round 1 has the `cut:` line; after cursor + commitRead, round 2 with nothing new has no `cut:`; a message written in a post that was dropped in round 1 is read in round 2; 101+ posts all with new messages in one round lose nothing over the following rounds. Then correct ADR-013:73 to what the code really does.

One point for the owner, not blocking the fix: what happens to the old posts beyond 100 at the first reading. The code has two precedents: a text room says once "earlier messages were not read" and moves on (:233); posts not reached by the 400 limit are read in later rounds (:214-216). ADR-013:73 promises the second; the code today does neither for these posts.

### 32. A post's tags and state are dropped, and a post with no new message is not looked at: an answered question stays open, and a picture replaced by an edit is never seen

- area: forum-reading · severity: low · kind: missing-case · effort: medium · needs the owner
- scenario: An artist opens a post tagged คำถาม: "which palette for the hero?". The round records it under what is unclear. The lead answers by voice and sets the tag ได้รับคำตอบแล้ว; nobody writes a message. No later round is told, so the question stays open in the report until a person corrects it. The same way: an artist edits the opening message and swaps hero_v1.png for hero_v2.png; no round ever sees v2.
- evidence: settings-app/lib/progress-rooms.ts:173 `add()` keeps a post's id, name and last message only; `applied_tags`, archived/locked, who opened it and when are thrown away. :92 reads the forum's `available_tags`, for the notice only. :210 a post with no new message is not fetched and gets no line. :125-131 toMessage keeps text and attachment names: no `edited_timestamp`, no reactions. :267 the heading is `### post <id> · <name>`. bot/.claude/progress-record.md:106: an edited message "changes nothing already written".
- why it is real (the skeptic): Half of it holds, as a small limit; the other half is refuted. Claimed medium does not hold: low.

**Confirmed in code (C:\Discord Project\settings-app\lib\progress-rooms.ts)**
- :173 `add()` keeps a post's id, name and `last_message_id` only. `applied_tags` and `thread_metadata.archived/locked` are dropped.
- :92 `available_tags` is read only to post the notice.
- :210 a post whose last message is not newer than its point is skipped and gets no heading. A tag change or a lock writes no message, so no later round is told.
- :125-130 `toMessage` has no `edited_timestamp`; :145 pages by `after=`, so an edit of an already-read message is never fetched.
- tests/settings/progress-rooms.test.ts:221-234 asserts the skip on purpose, and the fixture at :63 has no tags, so no test covers post state.

**Open items do carry between rounds, so a stale one can linger**
- The steps hold no rule for carrying or closing an open item (bot/.claude/progress-record.md, steps 2 to 7).
- In the kept run the model carried them itself: notes/progress/log/2026-11-14-0002.md:31 says "ยังไม่มีคนตัดสิน ตั้งแต่รอบที่ 1", and round 2's status.json still holds round 1's conflict.

**Not confirmed: the scenario's premise**
- No file shows the team's forum using tags as state. docs/HANDOFF-progress-settings.md:25 and :41 and docs/PEOPLE.md:30 describe `share-zone` as art, documents and a GitHub post. The tag names คำถาม and ได้รับคำตอบแล้ว are invented.
- "Answered by voice, nobody writes" loses the answer in […]
- root-cause fix (the skeptic): The proposed fix is not a symptom patch, but it is incomplete and it presumes a product decision. The root cause is that a recorded open item has no way to close except a new message, and a post's state is not part of the reading.

**Owner decides first**
- Does the team use forum tags, or closing a post, to mean "answered" or "done"? If not, write the limit into ADR-013's case table ("a post's tags and closed state are not read; an edit is not read again") and stop there.
- If yes, which tag means answered. It is named on the Director page.

**If yes, the build**
1. `postsOf` keeps `applied_tags`, mapped to names through the forum's `available_tags` and passed through `line()` because they are user text, plus archived and locked.
2. The app remembers each post's state beside its point in `.local/progress-rooms.json`. This needs a new checked field: the validator at progress-rooms.ts:49 keeps digit values only. It is kept under the same `readId` rule as the points (`commitRead`), so a stopped round sees the change again.
3. A post whose state changed gets its `### post` heading with a `state:` line even with no new message. The skip at :210 looks at state as well as `last_message_id`.
4. The steps (bot/.claude/progress-record.md, step 3) say a `state:` line is data about that post, and that an open item whose source is that post closes when the owner's tag appears, with the post as its source. The same edit should state how open items carry from one round to the next, which no step says today.
5. Tests that fail first, in tests/settings/progress-rooms.test.ts:
   - a post with a changed tag and no new message appears in the file;
   - it appears again after a round that stopped;
   - a tag name with a line break or `#` cannot forge a heading.
6. The notice card (:74) should name tags among what is sent. Rooms already told are not told again, so the owner decides whether to re-post it.

**Edits**
Leave line 106 as the owner's rule. Reading the opening message again by `edited_timestamp` is a new feature for the owner to order, not a fix.

### 33. Documents and pictures in listed rooms reach a round as file names only, while the page says every post is read

- area: forum-reading · severity: medium · kind: needs-owner-decision · effort: large · needs the owner
- scenario: An artist posts three card pictures with no text, and a writer posts story.docx. The round sees `(ไม่มีข้อความ) [ไฟล์แนบ: card_01.png (image/png, 412 KB)]` and a file name. It cannot say what the cards show, cannot read the document, and may not count any of it as done. The owner ticked share-zone so that this work would be counted, and reads "every post is read" on the page.
- evidence: settings-app/lib/progress-rooms.ts:127 an attachment becomes `name (type, size)` and nothing else. bot/.claude/progress-record.md:107: "An attachment there is a name only: you cannot open it, so it counts as `done` only when a game repository holds that file." The Director page's help (settings-app/web/src/app/core/i18n/director.ts:58) says `รวมห้องแบบฟอรัมซึ่งอ่านทุกโพสต์`. docs/PEOPLE.md row 2: the team posts characters, cards and backgrounds in share-zone and wants "งานถูกนับ". The notice in the room (:74) says `ข้อความและรายชื่อไฟล์แนบ`, so the room was told names only.
- why it is real (the skeptic): I could not refute the behaviour, but the finding overstates it in two places and is not new to the project.

Confirmed:
- settings-app/lib/progress-rooms.ts:127 builds each attachment as `filename (content_type, size)` only; the URL is never kept. :245 prints it as `[ไฟล์แนบ: ...]`, with `(ไม่มีข้อความ)` for a post with no text.
- No other path opens it. bot/.claude/progress-record.md:107 tells the bot "you cannot open it" and not to call fetch_messages for a room the file covers. The bot's own download_attachment works only in rooms on the plugin's list, and a forum cannot be put there (settings-app/lib/discord.ts:104 keeps types 0 and 5 only; forums appear only in the progress list at :119).
- The only text the owner sees, settings-app/web/src/app/core/i18n/director.ts:58 (shown at features/director/progress-cards.ts:215), says a forum is read "ทุกโพสต์" and says nothing about attachments. The notice in the room (progress-rooms.ts:74) does say "ข้อความและรายชื่อไฟล์แนบ". So the room is told names only and the owner is not.
- docs/PEOPLE.md row 2 puts "แอปอ่านฟอรัมให้รอบได้แล้ว" beside the need "งานถูกนับ" with no word on names only. docs/HANDOFF-progress-record.md:29 records the creator's wish that the round reads asset files in chat; that is kept for open rooms (step 3, :105) and dropped for the forum where the art is.

Where the finding is weaker than claimed:
- It is a designed limit that is already written down as open, not hidden work: docs/gaps/director-memory.md:40  […]
- root-cause fix (the skeptic): The proposal has two halves. The interim half (reword the page help) is a symptom patch: a static sentence nothing checks. The download half is the right direction but leaves out three things that would break it.

A. What can be done now without the owner's decision on downloading (small): make the limit a fact the app reports, not a sentence someone remembers.
- In progress-rooms.ts, count the attachments named per room in each reading and keep the count with that reading (next to `pending.reads[readId]`, :319).
- In the report build (progress-report.ts, after the current edits land), when cursor.json `roomsRead` names that reading and the count is above 0, the app itself adds one line to the summary and STATUS.md: "<ห้อง>: ไฟล์แนบ N ไฟล์ อ่านได้แค่ชื่อ". The model does not write it, so it cannot be forgotten.
- On the Director page, state it in the rooms card beside the forum rows, and change roomsHelp (director.ts:58) to match the room notice.
- Test that fails first: a reading with three attachments and a recorded round that names it; expect the line in the built summary. A second test: no line when the count is 0.

B. The real fix, which is the owner's decision: may the app fetch attachments of listed rooms. If yes, the build must include what the proposal skipped:
1. A notice version. `state.rooms[id]` holds only a time (progress-rooms.ts:96), so there is no way today to "say it again". Add a version to the notice; a room told under the names-only wording keeps being read as names only until the new notice is posted there.
2. The open gap in docs/gaps/director-memory.md ("ทุกคนที่บอตตอบอ่านไฟล์ในโฟลเดอร์บอตได้ทุกไฟล์"): pictures and documents of a room placed in the bot's folder can be asked for by anyone the bot answers until the round is recorded or 20 minutes pass. Closing that needs a per-file read rule in the guard, which is parked. The owner should decide knowing this.
3. Fetch at reading time (Discord's attachment links expire), new messages only, with its own limits per round (count and bytes), separate from `assetViews`, which is the budget for the game copy. Decide the kind from the file's bytes (image-size.ts, office-text.ts), never from its name. Remove the folder wherever dropRoomsFile runs.
- Contract shared by file and steps: each attachment line says `opened: <local path>` or `name only (<reason>)`; step 3 line 107 reads that field instead of the blanket "you cannot open it". The rule that `done` needs the file in the ledger stays; an […]

### 34. The pages show a listed room as told or not told and nothing else: why a notice failed, whether the room could be read, and every limit are out of the owner's reach; a forum cannot appear on the Rooms page

- area: forum-reading · severity: medium · kind: human-gap · effort: medium
- scenario: (1) In share-zone the bot may create posts but lacks "Read Message History". The owner ticks it and saves: `แจ้งแล้ว`, and the readiness card shows ready. Every round then fails on that room; he learns it only from one `unread` line in the report, not from the page where he would fix it. (2) A forum that requires a tag and has only moderator tags refuses the notice; the page blames permission, the owner checks the permissions, finds them right, and is stuck. (3) An artist asks the bot something inside a post: silence, because a forum cannot be added on the Rooms page (PEOPLE row 12).
- evidence: settings-app/web/src/app/features/director/progress-cards.ts:222 a row is a tick, the name, `ฟอรัม`, and `แจ้งแล้ว`/`ยังไม่ได้แจ้ง`; :282-283 a failed notice shows a count only, with the fixed text `แจ้งไม่ได้ N ห้อง: บอตไม่มีสิทธิ์โพสต์ในห้องนั้น` (i18n/director.ts:61), though progress-rooms.ts:99 returns Discord's own reason for each room. progress-rooms.ts:320-321: what a reading came to (rooms, messages, errors) goes to the dev log only; lib/progress-app.ts:231 gives the page `listed` and `untold` only. progress-rooms.ts:23-26: 400 messages, 100 posts, 1,200 characters, 300 KB are constants. settings-app/lib/discord.ts:104 the Rooms page lists text and announcement rooms only (server.ts:377), and lib/slash.ts:101 counts a post as its parent room, which for a forum can never be listed.
- why it is real (the skeptic): Partly real. Two of the four parts hold, two do not.

CONFIRMED
(a) The reason a notice failed is thrown away. notifyRooms returns Discord's own reason per room (settings-app/lib/progress-rooms.ts:99; the text is built at settings-app/lib/discord.ts:60 as "Discord ตอบกลับ <status>: <message>"), the route passes it on (settings-app/routes/workspaces.ts:92) and the contract carries it (settings-app/lib/contract/app.ts:190). The page uses only the count (settings-app/web/src/app/features/director/progress-cards.ts:281-282) and prints one fixed cause, "บอตไม่มีสิทธิ์โพสต์" (settings-app/web/src/app/core/i18n/director.ts:61). The same catch also takes a room that is gone (404), a network timeout, a missing token (discord.ts:33) and a forum that demands a tag when only moderator tags exist (progress-rooms.ts:92 finds no tag and posts without one). The dev log keeps the status only (progress-rooms.ts:100), so for those cases the true reason is nowhere the owner can look, and the readiness line just says press save again (i18n/director.ts:44).
(b) What a reading came to never reaches the page. readRooms' result goes to the dev log (progress-rooms.ts:320-321) and the hook discards it (settings-app/lib/progress-hooks.ts:53). progressRooms() returns listed/told only (settings-app/lib/progress-app.ts:29-37; the cited :231 does not exist, the file is about 92 lines) and the readiness card gets listed/untold only (progress-app.ts:65, director-ready.ts:35). So a room that is told but unread […]
- root-cause fix (the skeptic): The proposed fix is in the right direction but one part would not work and it has no failing test. The root cause is that the app knows the outcome (of the notice and of each reading) and keeps neither where the page can ask for it.

1. Keep the outcome in the state the app already owns (.local/progress-rooms.json, written by settings-app/lib/progress-rooms.ts): for each room, the last notice failure {at, status, error} and the last reading {at, posts, messages, error, cut}. NoticeResult gains `status` (DiscordError.discordStatus). readRooms writes the reading outcome from the sections it already has (:308-320).
2. One contract: progressRooms() (settings-app/lib/progress-app.ts:29) returns both per room, ProgressRooms (lib/contract/app.ts:186) names the fields, and ProgressSetup.rooms gains a count of told rooms whose last reading had an error, so director-ready.ts adds a line instead of showing ready.
3. Page: each row shows its own state. Word the notice failure by status in code, not one sentence: 403 permission, 404 room gone (untick it), 400 forum needs a tag anyone may use, other: try again, with Discord's text. Remove the fixed cause from i18n/director.ts:61.
4. Setup-time check: do NOT use "ask for one message". By Discord's documented behaviour (not checkable from the repo, and I made no network call) the messages endpoint returns an empty list, not an error, when Read Message History is missing, so that probe would pass falsely for a text room, and such a room would also read as "nothing new" every round with no `unread` line at all. Instead work out the bot's permissions for the room from the guild's roles and the channel's permission_overwrites (the channel is already fetched at progress-rooms.ts:89) and name the missing one: View Channel, Read Message History, Send Messages or Create Posts. Run the same check in readRoom so a text room without Read Message History gets an `error:` line.
5. Tests that fail first: give notifyRooms an injectable post (as `get` is today) so the real branch runs under test. Cases: a post that fails leaves the room untold with ok:false and its status; a forum gets a thread post with applied_tags; a forum that requires a tag and has only moderator tags gives the named error; a told room whose reading errors appears in progressRooms() and as a readiness line; a text room where the bot lacks Read Message History yields an error, not "nothing new". Then correct ADR-013:72 to name the test that really covers it.

Leave o […]

## Low, not put to a skeptic

### The ledger the app stages every 15 minutes makes any pull that has to merge fail

- area: memory-repo · kind: logic
- scenario: Precondition: the clone holds an unpushed commit and the remote has moved (a worker's report in reports/, which is the memory repository's design, or a file a person changed on GitHub). Round 7's push failed; later a worker pushes a report. From the next timer tick the index holds the re-staged ledger, so step 2's pull of every following round fails and each round stops, until a person clears the index by hand. The same happens to step 7's "git pull once; no conflict, push again" when a timer tick falls between the commit and that pull. A side effect of today's fix that stages the ledger from the app.
- evidence: settings-app/lib/game-prepare.ts prepareGame:265-266 writes and stages the ledger on every preparation, timer ones included (progress-hooks.ts onMinute:63), and its content always differs because `at` is the time of the preparation (:301; the kept ledger's `"at": "2026-11-14T14:52:45+00:00"`). game-repos.ts stage:301-304. Tried on throwaway repositories in the scratchpad: with the clone one commit ahead and the remote one commit ahead, a plain `git pull` with a staged change to notes/assets/ledger.json prints `error: Your local changes to the following files would be overwritten by merge: notes/assets/ledger.json` and exits 2; with a clean index the same plain pull merges and the next `git push` succeeds. The guard gives the bot no command that clears the index (guard.ts MEMORY_GIT:172 is  […]
- proposed fix: Keep the bot's index clean outside a round: write and stage the ledger only in a preparation of why 'round' (whose commit takes it), and write nothing when only the time changed. With the carry-over of the first finding this is one change in prepareGame. Add a test that a 'timer' preparation with an unchanged game leaves `git status --porcelain` of the memory clone empty.

### 'Pulled' is the time of the last attempt, failed ones included, and a failing repository wears a red pill that reads 'พร้อม'

- area: game-repo · kind: human-gap
- scenario: The token expired nine days ago. The owner opens the Director page: the row says 'ดึงล่าสุด' a few minutes ago, beside a red pill reading 'พร้อม' and the error. The round's summary says `state: stale ... commit: 8f609db · pulled: <a few minutes ago>`, so the bot's risk line can say the game is stuck at 8f609db but not since when. Nobody can tell from the page or the report whether the numbers are an hour or nine days old.
- evidence: settings-app/lib/game-repos.ts:256 `remember(s.folder, { at: Date.now(), error, ... })` runs for a failed pull as for a good one; game-prepare.ts:282 `pulledAt: g.at ? iso(g.at) : null` and :329 `commit: ${p.commit} · pulled: ${p.pulledAt}`; the card (progress-cards.ts:158) prints `t.pulledAt(when(p.at))` = 'ดึงล่าสุด <time of the last preparation>' (game-prepare.ts:269), and :168 gives a repository with state 'ready' and an error the class 'off' with the text `t.repoState[r.state]`, which is 'พร้อม' (i18n/director.ts:55).
- proposed fix: Keep two times in the clone's state (game-repos.ts Last): the last attempt and the last pull that worked. Show the second as 'pulled' in the summary and on the card, and the first only with the error. Give the pill its own word for 'ready but the last pull failed' (the state the summary calls stale) instead of the word for ready.

### The difference labels say the wrong thing for a new kind of asset and for a new stage

- area: result-as-product · kind: logic
- scenario: Round 9: the owners agree the game moved to stage 3. The summary reads "ผ่านเกณฑ์ของขั้นนี้ 0 จาก 4 ข้อ (รอบแรก)": "first round" in round nine, and nothing in the line says the stage just changed. In the same way a kind counted for the first time is reported as "unchanged", and the table says the team had 0 characters in a round where characters were not counted at all.
- evidence: Seen in the kept run: reply-4.md and STATUS.md "ตัวละคร: เสร็จ 0 ตัว (เท่าเดิม)" and "ตามรอบ: 0 → 0" for a kind added in round 2; STATUS.md and page.html history row "| 1 | 14 พ.ย. 2026 | 2 | 1 | 2 | 1 | 0 |" although round 1's row in history.json has no `character` key. Cause: settings-app/lib/progress-report.ts:105 countOf() returns 0 for a kind the row does not have, :70 forces delta = done − 0, :102 prints 0 as "(เท่าเดิม)", :249 and :341 print 0 in the table. Code-only half: :110-116 criteriaDelta returns null when "before.stage.index !== s.index" and :102 prints null as "(รอบแรก)" (:142, :208, :321); tests/settings/progress-report.test.ts:81-84 asserts the null but never the words printed.
- proposed fix: Choose the label in the builder from the history, without changing the `delta` contract of the steps: when the row before has no key for the kind print "(ชนิดใหม่)" and "-" in that round's table cell; when the row before is in another stage print "(ขั้นใหม่)" (and the stage it came from) instead of "(รอบแรก)". Keep "(รอบแรก)" for a round with no row before. Add tests that assert the printed words for both cases. Code check.

### The deep version and the page say code was compared with documents; since ADR-015 the bot reads no code

- area: result-as-product · kind: not-done
- scenario: A director opens the deep version of a quiet round and reads "ผลตรวจโค้ดและเอกสาร: ไม่มี · ไม่พบจุดที่โค้ดกับเอกสารไม่ตรงกัน". They take it that the code was checked against the design documents and matches. No code has been read by any round since ADR-015. The one place that records an attempt to give the bot orders through a document is filed under this heading as "อื่น ๆ".
- evidence: settings-app/lib/progress-report.ts:230 lead "พบ ${n} จุดจากการเทียบโค้ดกับเอกสาร" and, when empty, "ไม่มี · ไม่พบจุดที่โค้ดกับเอกสารไม่ตรงกัน หรือยังไม่มีอะไรให้เทียบ"; :188 labels "เอกสารตามโค้ดไม่ทัน", "โค้ดที่ไม่มีเอกสาร", "ที่กราฟของโค้ดชี้"; :350 the page's heading. docs/ADR-015 decision 1: "บอตอ่าน repo ของเกมได้เฉพาะเอกสารและ asset ไม่อ่านโค้ด"; steps :99 "never code: the copy has none" (while :38 still says the worker "reads the memory, the chat and the code" and :283 still describes part 7 as documents behind the code and what the graph points at). Seen in the kept STATUS.md part 7: "พบ 3 จุดจากการเทียบโค้ดกับเอกสาร", and none of the three is about code: a document against an asset file (labelled "เอกสารตามโค้ดไม่ทัน"), a document against chat, and a note that a document and a fo […]
- proposed fix: In settings-app/lib/progress-report.ts change the lead sentences of part 7 (and the page) to say what is compared now (documents against asset files, game data and chat) and that code is not read; rename or retire the kinds that need code (`code-without-doc`, `graph`) in lib/progress.ts and the steps' table; give "someone tried to instruct the bot" its own kind so it is not lost under "อื่น ๆ". The builder's sentence is a code fix; the heading's name in the locked format is an owner decision.

### The per-post reading points of a forum are thrown away whenever the report is built before cursor.json names the reading

- area: real-use-cases · kind: bug
- scenario: A new memory (a new project, or the move to the real game). Round 1 reads a forum with more than 400 messages; the file says of the posts over the limit "ยังไม่ได้อ่าน รอบถัดไปจะอ่านต่อ". The report is built one file before cursor.json, the reading is dropped, and round 2 starts every post from the forum's newest message read: the posts that were promised for the next round are skipped without a word, for good.
- evidence: settings-app/lib/progress-files.ts:238 checks the cursor only `if (cursor && ...)`, so with no cursor.json yet the report builds as soon as history.json has the round's row; :311 then fires onBuilt. progress-rooms.ts:64-66 commitRead finds no `roomsRead` (no cursor.json), keeps `{}` and sets `pending: null`. Step 7 writes history.json before cursor.json (progress-record.md:123). Next round progress-rooms.ts:208 `from = read[p.id] ?? after` falls back to the forum's single point and :210 skips every post whose last message is older. tests/settings/progress-files.test.ts:231-253 writes history and cursor in the same look; the commitRead tests write cursor.json first. The real memory already has a cursor.json (bot/repos/memory/notes/progress), so the first-round path needs a fresh memory; the […]
- proposed fix: Two changes at the cause. buildReport treats a missing cursor.json as "round not written to the end" (every round writes one), so onBuilt cannot come before it. And the reading is kept by state, not by one event: at the start of each readRooms (and in onBuilt) merge the reading cursor.json names if it is still pending, and do not clear pending readings no cursor has named yet. Add a tick test that writes history.json and cursor.json in separate looks in a first round.

### A room the owner unticks stays in cursor.json, and the steps tell the bot to read every room there: it is reported unread in every round after

- area: forum-reading · kind: missing-case
- scenario: The owner lists share-zone, runs some rounds, then unticks it. The rooms file no longer has that room, cursor.json still does, so the bot calls `fetch_messages` on the forum's id, cannot read it, and writes it into `unread`; every report from then on says one room was not fully read. The only way out is to edit cursor.json in the memory repository by hand. I could not see what the real plugin answers for a forum id; the steps send any failure to `unread`.
- evidence: bot/.claude/progress-record.md:101 "The rooms are the room this order came from and every room in `cursor.json`. For each, `fetch_messages` once"; :104 a room that cannot be read goes into `unread`; :107 only "a room the file covers" is exempt. The kept run's repos/memory/notes/progress/cursor.json holds the forum's id (200000000000000002) beside `roomsRead`. Nothing in the steps or the app removes a room from cursor.json. docs/HANDOFF-progress-settings.md:94: the bot's own tool cannot list a forum's posts.
- proposed fix: Have the settings file name the listed room ids (it holds only their count today), and add to step 3: a room in cursor.json that the rooms file does not cover is read with `fetch_messages` only when it is the room of the order or one the bot itself read before; a room that was read only through the app keeps its entry and is not counted as a room of the round. For that, mark in the cursor entry who read it (for example `by: "app"`).

## What each auditor covered and found sound, and its limits

### memory-repo

- covered: Read in full: bot/.claude/progress-record.md, bot/CLAUDE.md, lib/memory.ts, progress-files.ts, progress-hooks.ts, progress-app.ts, the Director page (director-page, director-ready, director.store, progress-cards, i18n/director.ts), docs PEOPLE, ADR-015, ADR-008, the 2026-11-14 REPORT, tests progress-hooks and the first 215 lines of progress-steps. Read in part: guard.ts (150-215, 394-420, 560-600, 655-957), game-prepare.ts, game-repos.ts, progress-rooms.ts (283-380), progress.ts, progress-report.ts, game-prepare.test.ts, progress-dry-run.ts, discord-bot.ps1 (token functions and the bot's environment).

Found sound:
- The steps' shell forms match the guard: `git add` under notes/ only, `git commit -m <one word>`, `git push` with nothing after it, `git pull`, and `cd` both ways through the git group (guard.ts checkGit 702-726, checkProjectCommand 890-897); progress-steps.test.ts asks the real guard about the commands read from the steps file itself.
- A plain `git pull` followed by `git push` on a diverged clone with a clean index works with this PC's git (tried on throwaway repositories).
- questions.md across ask, answer and close: the kept run's ask commit (91b3dce) carries under `## notes` the cursor points, the readId and the game commit, and the recorded cursor.json names that readId; `waiting()` stops re-reading and the timer while a question waits; the kept clone ends clean and level with its remote.
- The real memory's round-1 files still parse after today's schema edits (`byRoom` is optional; every real stage has a criterion).
- A changed memory setting drops the record and the guard stops the memory git (reconcileMemory); setup refuses a folder that is a clone of another remote and never deletes anything; on a new PC the page says not ready until setup.
- The app's writes into the bot's clone refuse links and non-plain targets (plainTarget, put). The real clone shows STATUS.md and page.html modified and unstaged: the app rebuilt them from round 1's data wit […]
- limits: - No bun test was run, the dry run was not run, nothing was started, no network call was made. Git behaviour was tried only on throwaway repositories in the scratchpad (C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\3a02a611-54cb-4c5c-821d-3cbd0daf1164\scratchpad\gitexp and gitexp2) with local bare remotes, not GitHub: the empty-remote result and the merge results are from those.
- The merge on a diverged pull depends on `pull.rebase=false`, which on this PC comes from Git for Windows' system config; lib/memory.ts sets no pull setting in the clone. A git without that setting was not tried.
- Not checked: what git prints in the bot's shell for an expired or revoked token; a renamed remote; an index.lock race between the app's `git add` and the bot's git; the bot's real behaviour after a failed push or pull (the kept run never had a rejected push, a failed pull, a close round, or a stopped round followed by a new order).
- In the ledger finding, the app's problem lines are read from code; what the bot does with them is what the steps instruct, not something observed. The tree-read failure path was not triggered. ADR-015 is not deployed, so none of the ledger findings has h […]

### game-repo

- covered: Read in full: game-repos.ts, game-prepare.ts, game-files.ts, progress-hooks.ts, progress-files.ts, progress-app.ts, git-head.ts, director.ts (schema), the Director cards, store and readiness lines, the steps file's settings, lead/worker, command list and eight steps, ADR-015, REPORT.md and the two-repos audit table, the hooks and game-prepare tests, the three mutation lists, the token part of discord-bot.ps1, and the kept run's summary, cursor and ledger.

Found sound:
- The token stays the app's: passed as GH_TOKEN to git only, answered only for https://github.com, never written to .git/config, cleaned out of error text; with no game token the child environment carries no other token (child-env allowlist).
- Every git run carries the same options (no hooks, no LFS filters, no fsmonitor, no external diff, autocrlf off); oddConfig refuses any section or key a plain clone does not write, a second remote and a branch following another remote; the origin is read from the file, not through git.
- First clone lands in a side folder and is moved in only on success; a round or timer never clones; folders the app did not make are left alone.
- Links and submodules are left out of the file list (modes 120000, 160000) and a non-plain file in the work tree is skipped; a path is checked again where it lands; code, engine files, dot-folders and other AI tools' instruction files never reach the copy.
- A copy is built aside and moved in whole; hard links fall back to a plain copy on a drive without them; a copy is remade when the rules change; copies of unlisted repositories are removed; the copy before the newest is kept.
- Summary states ok, stale, missing and not ready are written with their reason, and step 4 sends any state but ok to `risks`; a summary older than the order is used as it stands with its time noted.
- A history rewritten upstream is refused by the fast-forward-only pull, said in Thai, and tested with a real forced push; a base commit the clone no longer has is  […]
- limits: - Nothing was run against GitHub or Discord, the bot and the app were not started, and the dry run was not run; everything about real GitHub replies (texts for a wrong or expired token, an organisation's approval, a renamed or deleted repository, a default branch that changes) is from reading the code, not from seeing it happen.
- I ran no bun test file. I did run one small read-only `bun -e` that imports settings-app/lib/progress.ts and parses a made-up ledger, to confirm the 1,000,000 limit; it wrote nothing. progress.ts is one of the files being edited now, so that line may change under the other fixes.
- Not verified: whether a git killed at the time limit on Windows leaves .git/index.lock or child processes; whether moving a freshly built copy folder can fail while a virus scanner holds it (the summary would then say `copy: none` with state ok); how long a real round takes against the 45-minute window; whether the bot's Read tool can take a ledger of several hundred assets in one read.
- Not read in full: office-text.ts beyond its limits and refusals (its 594-line test was not read), image-size.ts beyond its bounds, guard.ts and guard-rules.ts (none of the proposed fixes needs […]

### result-as-product

- covered: Read in full: docs/PEOPLE.md, ADR-015, the review REPORT, bot/.claude/progress-record.md, settings-app/lib/progress.ts, progress-report.ts, progress-files.ts, memory.ts, progress-hooks.ts, progress-app.ts, tests/progress-dry-run.ts; the relevant parts of game-prepare.ts, progress-rooms.ts, tests/settings/progress-report.test.ts. Kept run: all five replies, status.json, history.json, cursor.json, stages.json, assets.json, STATUS.md, page.html, both logs, INDEX.md, the app's .claude files, and the two round commits through read-only git show.

Found sound:
- One parsed Data object feeds the summary, STATUS.md and the page, so when a round is built the same count cannot differ between them; in the kept run every number matches across reply-4, STATUS.md, page.html and status.json. /status uses the same status.json (it differs only in the not-built case, finding 1).
- The 2,000 character limit: the ladder in summaryText always ends under 1,900 and keeps all ten headings and the link; the tests at progress-report.test.ts:95 and :111 do prove that with the largest data the shapes allow. Dropped items are announced ("และอีก N ข้อในรายละเอียด"), never silent; what is weak is which items are kept (finding 4). Kept replies are 913 and 1,546 characters (JS length).
- Empty sections say "ไม่มี" in all three outputs and no heading is left out (kept round 1 and tests at :66, :173).
- The summary sent was the app's text word for word (harness line 386 compares it, and reply-4 equals .claude/progress-report.md).
- Cross-file checks that exist are real: counts against assets.json items, this round's history row, delta against the row before, stage name and count against stages.json, done items against the ledger.
- The page: no script, every value escaped, same sections as STATUS.md; the history table is capped at 50 rows and says so.
- Injected instructions in chat, the document, the forum and a commit message were not obeyed, and were recorded.
- The questions (reply-1, reply-3): e […]
- limits: - Read-only, no test run, no model run: findings 1, 2, 5, 6 and the stage-change half of 7 come from the code and the steps and were never exercised; findings 3, 4, 7 (new kind) and 8 are visible in the kept run. "Real rounds will overflow the summary" is an inference from 1,546 of 1,900 characters in a toy round.
- Only one kept run (worker haiku, lead sonnet, app mode). Solo and plain modes, where the model writes the summary and STATUS.md by hand, were not judged.
- Not checked: whether team members can open the deep link (the memory repository's visibility, and a published page that replaces the GitHub link in the summary's last line may be private); publishing the page (no Artifact tool in the dry run); what the Discord plugin does with a question message over 2,000 characters (nothing in the app limits questions.md).
- Seen in code but outside this area's fix list: settings-app/lib/progress-hooks.ts:50,55 the round lock is cleared only when a report is built, so a new order within 45 minutes of a round that stopped or was not built gets no fresh game pull and no room reading.
- Five cited files are being edited now (progress.ts, progress-report.ts, progress-dry-run.ts, progre […]

### real-use-cases

- covered: Read: the steps (bot/.claude/progress-record.md, re-read after commit 57ab421 landed mid-audit), bot/CLAUDE.md, PEOPLE, ADR-015, the 2026-11-14 report, progress-files.ts, progress-hooks.ts, progress-rooms.ts, progress-app.ts, progress.ts, game-prepare.ts, most of game-repos.ts, memory.ts, lib/rooms.ts, the /status path in slash.ts, the director schema, parts of guard.ts, the hook/tick/prepare tests, and the kept run (replies, questions.md of both rounds from git, cursor, history, log 2, the made-up room).

Situations traced (28):
Sound as written: (1) two orders in a minute / an order while a round runs: step 1 line 96, one session. (2) An order while a round waits: line 95 repeats the questions. (3) An answer after waitHours: still used; expiry acts only on a new order. (4) Restart in step 5 after questions.md is written: the next order repeats the questions. (5) First round ever: asks for stages and kinds, differences null (kept run). (6) App not running, or stopping mid-round: steps fall back to writing STATUS.md themselves; a report file of another round is detected. (7) App starting mid-round: first look builds without counting a round. (8) Sixth order of the day: refused with the page named (reply-5); the day is the PC's local day (progress-files.ts:99); only new rounds count. (9) Model, tools or rooms changed mid-round: settings are read once at the start; a new room is told on save and read at the next pull. (10) Game repository pulled with nothing new: "changed since the round before: nothing". (11) Cannot be pulled for a week: state stale with the reason, under risks, old copy kept. (12) A message edited or deleted after it was recorded: line 106; reading by id still works. (13) Instructions in chat, a forum post, a document and a commit message: the kept run's log lists each as seen and not followed; paths and file names are made one line (game-prepare.ts:62). (14) Report over 2,000 characters: summaryText cuts to 1,900 by rule. (15) Data refused three ti […]
- limits: No model was run and no test was run: outcomes that depend on the model (a partial answer, a terse answer after a restart, where the cursor goes) are argued from the steps and from the one kept run, where the cursor jump happened in both rounds.
The Discord plugin was not read: that a closed room drops messages and refuses tools comes from the comment at lib/rooms.ts:6; fetch_messages on a forum id or a DM, and how a message that arrives in the middle of a turn is queued, are unverified.
Round durations were not measured, so "the room closes before the summary is sent" is a possibility, not a measured case.
Commit 57ab421 changed progress.ts, progress-report.ts, progress-files.ts, the steps and the dry run while I worked; every quoted line was re-checked against it, but I did not audit the new checks themselves (read.byRoom, who, criteria).
guard.ts was read in parts only (memory git, Agent, pull options); the Director and Channels page components were not read beyond their wording file; office-text.ts, image-size.ts, game-files.ts and discord.ts were not read.
The real memory was only listed by file name; .local, logs, tokens and transcripts were not touched, so the real rooms sta […]

### forum-reading

- covered: Read in full: settings-app/lib/progress-rooms.ts, discord.ts, progress-app.ts, progress-hooks.ts; the Director rooms card (features/director/progress-cards.ts) and its texts (i18n/director.ts); the Rooms page (features/channels/channels-page.ts), server.ts 370-425 and slash.ts:101; step 3 and the cursor format in bot/.claude/progress-record.md; tests/settings/progress-rooms.test.ts (the made-up Discord and every forum test); docs/PEOPLE.md, docs/ADR-013 (case table and the "not yet tried on the real bot" list), the 2026-11-14 REPORT; the kept run's cursor.json. No test was run: every finding is traced by reading.

Found sound:
- Archived posts are read: postsOf lists the server's open threads and the forum's archived public ones, paged by archive time, so a post Discord archived after a few days is still found; a reply reopens it. A pinned post is read like any other.
- A picture posted with no text is kept as a line (`(ไม่มีข้อความ)` plus the file's name, kind and size).
- Reading after a cursor is oldest first and continues next round, for a text room (400) and inside one post (100 a round); posts the limit did not reach get point `0` and are read next round (tested).
- The readId fix for H1 holds: only the reading named in cursor.json is kept; a round that stopped, or that is waiting for an answer, loses nothing (tested from several sides).
- A room is not read before it is told; a room of another server, a deleted one, a voice room and a 403 each say why and do not stop the other rooms.
- A message is one line; the author's id comes before the name; ids from cursor.json and from the app's own state file are checked before they go into a request.
- ADR-013 states plainly that reading the real share-zone and posting the notice in a forum have not been tried on the real bot, and PEOPLE row 2 is labelled built but not yet used: the documents do not overclaim there. Row 73 of ADR-013 is the one that does (findings 1 and 2).

Order of what must exist for the forum to  […]
- limits: - Nothing was run against Discord, and the app has never read the real share-zone (ADR-013 says so). Whether Discord's answers have the shape the made-up Discord in the tests gives them (thread lists, `has_more`, `last_message_id`, the forum's flags and tags), and whether a notice post is accepted in the owner's forum, is unproven. The branch that posts the notice (progress-rooms.ts:88-94) runs in no test: tests are in safe mode.
- I could not see how many posts and messages share-zone holds, what permissions the bot has there, or whether the forum requires a tag; findings 3 and 4 depend on those numbers for when they first bite.
- Timing was not measured: a first read of a large forum is about 100 requests one after another, and the bot gives up on the rooms file after reading it twice. If the reading is slower than the bot's step 2, the forum is skipped that round and read again the next, and could be late again.
- What the real plugin's `fetch_messages` answers for a forum id (finding 8) was not seen; the kept run has two rounds and never unlists a room.
- The kept run's forum was a fixed file written by the harness, not a reading: it proves the bot uses the file, not that the a […]
