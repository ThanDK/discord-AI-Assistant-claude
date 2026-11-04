# ROADMAP (agreed 2026-11-04)

The goal is [VISION.md](VISION.md): a software house whose director is Claude. Each stage ends with every suite green, one deploy (`tests\restart-check.ps1`, no DM), commits, and HANDOFF updated. A new stage starts in a fresh session ("อ่าน docs/HANDOFF.md แล้วทำต่อ"), per the token budget in the `coordinator-working-style` skill.

**Tests and audits (owner, 2026-11-04):** during feature work, write the feature's own tests and run the existing automated suites once before commit or deploy; no multi-agent reviews. The full audit happens once per version, at the release step (1.6), with the preset skill `pre-release-audit` and a moderate number of subagents; the owner runs `/code-review ultra` himself (1.7).

## Stage 0: finish what is running now

| # | Work | Who | Done when | Status (2026-11-04) |
|---|---|---|---|---|
| 0.1 | Delta audit of everything changed since fba9d88 (`docs/review/v0.5-delta/`) | coordinator workflow | REPORT.md written | **done** `331e9ef` (0 high, 6 medium) |
| 0.2 | Fix the delta audit's "must fix before the next bot start" items (REPORT §4: SETTINGS-3/4/5, FRONTEND-1, OPS-1, overstated doc claims) | coordinator | tests green, one deploy, committed | **done** `3f7ea79` (deployed once, all suites green) |
| 0.3 | Owner looks at the new admin UI (S2) and reports problems | **owner** | OK or a list of fixes | waiting (`http://localhost:7878`, Ctrl+F5) |
| 0.4 | Push to GitHub, then check the first CI run | **owner says yes** → coordinator | Actions green | pushed: GitHub has up to `5408433`; `e608f44` and `d47949d` are pushed today · first CI result still to check |

The owner's `/code-review ultra` stays at 1.7 (v0.5 close), after 0.4 has pushed the commits it reviews.

## Stage 1: close v0.5 (safety and the base the director needs)

| # | Work | Phase | Notes |
|---|---|---|---|
| 1.1 | **Do first in Stage 1:** production runs from a release copy, not the dev working tree; the app logs its own stdout/stderr to `logs/` so a crash leaves a trace; a deploy whose new copy does not come up rolls back to the previous copy; `settings-stop` stops only the instance it targets (R-19); a supervisor restarts it | DevOps | **Log part done 2026-11-04 (deployed):** devlog `logs/app-<day>.jsonl` (lib/devlog.ts, owner debug mode in the schema, devlog tab), stdout/stderr captured by `discord-bot.ps1`, `app.previous-run` says how the last run ended. **Rest done 2026-11-04 on `claude/ankidun-v0.5` (autonomous run; tested on the dev PC, not yet deployed):** (1) `discord-bot.ps1 deploy`: release copy of HEAD (`git archive`, so another session's unfinished files never ship), rollback when the new copy is not up in 30 s; (2) R-19: `settings-stop` stops only its own folder's app (key, supervisor launcher, port + `settings.pid`), never staging; (3) supervisor: restarts after an exit other than 0 once the app had been up 30 s, at most 3 times in 30 minutes. `tests\release-test.ps1` 31/31. Production steps: "Production check list" below. Production was found down twice on 2026-11-04 (13:24 and again before the 3f7ea79 deploy). Checked 2026-11-04: no stop or crash since the devlog began (production up since 15:48, pid 22572), no bun crash in the Windows Application log for 2 days, no reboot or sleep today, and the app runs hidden. The most likely cause is that something stopped it: the owner's own test clicks (owner: "บางครั้งที่แอปดับเกิดจาก owner กดทดสอบเอง"), deploys (`tests\restart-check.ps1` calls `settings-stop`), or `settings-stop` killing every settings-app bun (R-19). Past events cannot be proven (no log then). Every stop is now logged (`app.stop` with a reason, `app.killed` with the caller). Login autostart (Startup-folder shortcut, `autostart-on`) exists and is on, so no Task Scheduler is needed |
| 1.2 | Guard: tool allowlist (R-8), `onFailure: block` (R-35, not added: Claude Code has no such field), `disableAllHooks:false`, projectors, fsync (R-17) | S3 | **Done 2026-11-04 on `claude/ankidun-v0.5`** (`10b250e`, not deployed): see the decisions below for what was left out |
| 1.3 | Workspace storage and API, `workspacesRoot` = `%USERPROFILE%\DiscordBotWorkspaces` | W1 | **Done 2026-11-04 on `claude/ankidun-v0.5`** (not deployed): `lib/workspaces.ts` + `/api/workspaces` (list, create from a template, rename, take off the list, CLAUDE.md editor, read-only preflight) and the Workspace page; switching stays off until W2. `tests\workspaces-test.ps1` 20/20, unit 12 |
| 1.4 | Switch flow (botctl), resume policy, move the coordinator out of the repo | W2 | **Done 2026-11-04 on `claude/ankidun-v0.5`** (not deployed): `lib/botctl.ts` runs switches, the move out of the repo and the owner's start/stop/restart one at a time, journaled in `.local/botctl.json`, quiet notices, rollback, 6 switches or moves an hour, interrupted operations wait for an owner; `activeWorkspace` decides the folder in use for the app and `discord-bot.ps1` alike; resume policy (`fresh` by default); "สลับไปใช้" and "ย้ายออกจาก repo" on the Workspace page. `tests\switch-test.ps1` 46/46 (dry-run bot on staging + launch-args vectors), unit 21. The real switch, the move and the folder trust are production steps (check list below) |
| 1.5 | Usage dashboard | C1 | **Done 2026-11-04 on `claude/ankidun-v0.5`** (not deployed): `lib/usage.ts` adds up, per local day, the bot's answers (once per response), subagent answers, tokens and an API-equivalent cost from every listed workspace's Claude Code session files, and tool and blocked calls from the audit log; read incrementally, counts only. `GET /api/usage?days=1..90` and the new "การใช้งาน" page (inline SVG chart, tables). `tests\usage-test.ps1` 14/14, unit 11. The "Director activity" page (2.3) can read the same session files through `lib/transcripts.ts` and `lib/usage.ts` |
| 1.6 | Release v0.5.0 | — | **The one full audit** with the preset skill `pre-release-audit` (`.claude/skills/pre-release-audit/SKILL.md`: suites, `/code-review high`, the 8-agent workflow `.claude/workflows/pre-release-audit.js`; no larger agent fleets), then LOW/INFO items (REPORT group 4), leftover UI texts, toolchain table, tag, artifact, **clickable code map** (Graphify). **Steps 0-5 done 2026-11-05 on `claude/ankidun-v0.5`** (not deployed): [REPORT](review/v0.5.0-audit/REPORT.md) `93f477f` (30 findings: high 0, medium 11, low 19), 19 fixed in one batch `3f618d8`, 11 to GAPS; the one security verifier on the fix diff found 6 more (1 high: subagents run in the background by default), all fixed in `7416866`. Guard 215, unit 392, switch 47. **Left for the owners (steps 6-7):** `/code-review ultra` (1.7), tag `v0.5.0`, artifact, push, the code map (Graphify on the creator's PC), the older reports' LOW/INFO items |
| 1.7 | Independent review | **owner runs `/code-review ultra`** (billed) | Covers the guard attack pass the classifier stopped (until then an empty bypass list means "not tested"); needs 0.4 pushed |

## Stage 2: director foundation (v0.6)

| # | Work | Notes |
|---|---|---|
| 2.1 | ADR-003 | **Key choices decided** ([ADR-003](ADR-003-director-workers-and-memory.md), owner 2026-11-04): tasks are GitHub Issues in `ThanDK/memory`; the dev picks a task up with a command in their own Claude Code (no auto-polling); results are committed to `memory` under `reports/<task>/`. Left to design here: Issue format and labels, the worker kit (`/director-inbox`), token scopes, guard rules. **Done 2026-11-05 on `claude/ankidun-v0.5`** (`f5780bb`): the design is ADR-003 "การออกแบบ" (an Issue per task with labels `task`, `worker:<id>`, one `status:todo|doing|review|blocked`, closed = done; fixed body headings; reports in `reports/<issue>/`; the director's token = memory only, Contents + Issues; the guard rules and the repo template for 2.2). Worker kit `worker-kit/`: the skill `/director-inbox` (only the dev starts it, only `gh issue list/view` run without a prompt, Issue text is data). `tests/settings/worker-kit.test.ts` 5/5 |
| 2.2 | `memory` repo | `ThanDK/memory` (private). **Owner (creator):** create the repo + a fine-grained token for that repo only, entered through a local script on the production PC. Build and test against a local bare repo; the repo name is a setting. Guard allows `git push` / `gh issue` only there; gitleaks in that repo |
| 2.3 | Admin pages | Director activity (read-only), Claude account (**read-only first**: switching waits for official-docs verification and a real bot restart), Director settings (new schema groups), MCP catalog, Workers |
| 2.4 | Cost controls | C2/C3: caps, budgets, idle reset. Build now with `budgets.enabled = false` (ADR-002 #2); the numbers are tuned after about a week of C1 data |
| 2.5 | Adopt OpenClaw's ideas inside our stack ([research/openclaw.md](research/openclaw.md), owner: "หลักของเราคล้าย openclaw") | **v0.6 scope (owner 2026-11-04):** scheduled reports (built off; when on, they post to one owner-chosen channel, never DMs) and long-term memory in `ThanDK/memory`. Not in v0.6: other chat apps, multi-agent routing. Never OpenClaw itself or a skills marketplace |

## Stage 3: director commands (v0.7)

`/progress-record`, `/progress-next`, `/conflicts`. Handoff and reports. Dispatch a dev's request to the right worker (Blender or code), get the results and images back to Discord and `memory`. The "Director activity" page.

## Autonomous run (owner ANKIDUN, 2026-11-04)

The owner lets the work run unattended on the dev PC, coordinated by one Claude session, aiming at Stage 2. Every session in this run follows these rules.

**Order:** 1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6 → 2.1 → 2.2 → 2.3, then stop.
- 2.4, 2.5 and Stage 3 are not part of this run. The owner narrowed the scope on 2026-11-04: Stage 2 stops at the admin UI (2.3), where ANKIDUN's own web-control features build on it.
- One ROADMAP item per fresh session (token budget).
- Sessions run one at a time, all on branch `claude/ankidun-v0.5`.
- **1.6 is the v0.5 audit.** It uses the creator's `pre-release-audit` skill (owner, 2026-11-04: "use his skills"). It runs steps 0–5 there. Instead of the deploy in step 5, the steps for production go on the check list below. Steps 6 and 7 wait for the owners: `/code-review ultra`, the tag, the artifact and the push.
- **Stage 2's audit (v0.6) is not part of this run.** The owners will add Stage 2 features of their own (agreed by ANKIDUN and the creator, controlled by ANKIDUN). The v0.6 audit runs once, after those features, before the single PR.
- **Every session loads the creator's skills.** `project-handoff` covers the start and the end of the session. `coordinator-working-style` covers the work.

**Stage 2 boundary:**
- Build only what this file and ADR-003 describe. Do not invent extra features.
- Keep the new parts easy to extend, such as new schema groups and one entry per admin page, so the owners' features fit in later.

**Each item:**
1. Read HANDOFF, this file and the ADRs it touches.
2. Write the feature's own tests.
3. Run `scripts\ci\checks.ps1` and the staging suites once (HANDOFF §7).
4. Commit on the branch.
5. Update HANDOFF, PROGRESS and FEATURES.
6. Report what was done and what was not verified.

**What the dev PC can and cannot check:**
- It has no production data and no bot token, so it never starts the bot.
- A step that needs a real bot restart (the S3 hook change in 1.2, a real switch in 1.4, enabling C2 caps) is built and tested on staging only.
- Such a step is added to the **production check list** below, for the creator to run once after merging.

**Defaults the coordinator chose (reversible; the owner may change them):**

| Item | Default |
|---|---|
| 1.1 | Release copies in `%USERPROFILE%\DiscordBotReleases\<commit>`, keeping the last 3. They are private by default, like `workspacesRoot` (audit C-1) |
| 2.4 | Built with budgets off |
| 1.6 | Base `v0.4.0`, version `v0.5.0`. The report goes in `docs/review/v0.5.0-audit/` and the fixes are committed on the branch. There is no tag yet |

**Never during the run:**
- push or open the PR. The PR waits until ANKIDUN has reviewed the night's work.
- start or restart the bot, or send any DM or post
- turn on anything that costs money
- run `/code-review ultra`
- use multi-agent reviews outside 1.6
- add a dependency that does not fully pass HANDOFF rule 7. A dependency that passes is recorded in `docs/VERSIONS.md`.

**Quota** (owner, 2026-11-04). The production bot shares this Max quota.

The 5-hour window is watched by the coordinator only. The working session never stops for it by itself.
- **Normal:** the coordinator checks about every 20 minutes. From 80% it checks more often.
- **At about 92%:** the coordinator tells the working session to commit its current work and keep HANDOFF's "next step" exact.
- **At about 98%:** the coordinator stops the working session after it commits. It records how to resume, waits for the reset, then sends the resume message. The last 2% is kept for the coordinator to do this.
- **When the owner is back:** the owner decides instead.

The weekly limit: at 60%, no new item starts.

**A question only an owner can answer:**
1. Take the safest reversible option.
2. Record it under "Decisions to review" below.
3. Go on to the next part. Do not stop the run.

**An item that is blocked** (failing for a reason outside the item, or an owner step it cannot do without):
1. Record the blocker and what was tried in "Decisions to review".
2. Commit what is done and tested.
3. Start the next item, unless the next item depends on this one. The goal is to stall as little as possible.

### Decisions to review (filled during the run)

| When | Item | Question | What was chosen and why |
|---|---|---|---|
| 2026-11-04 | 1.1 | Where do the bot's hooks (guard, audit, notify) run from once the app runs from a release copy? | **From the data folder's checkout, as before.** `bot/.claude/settings.json` keeps the same hook paths, so no bot restart and no "restart needed" badge. guard.ts finds bot.config.json and bot/ next to its own folder; pointing the hooks at a copy needs a new hook path and a bot restart, which S3 (1.2) brings anyway. Reversible: `hooksDir()` in `store.ts` |
| 2026-11-04 | 1.1 | Supervisor: on or off, and its limits | **On** for every start through `discord-bot.ps1` (boot, settings, settings-start, deploy); staging is not supervised. It restarts the app only after an exit code other than 0 from an app that had been up 30 s or more, at most 3 times in 30 minutes (waits 5, 15, 45 s). A clean stop and a failed start are left alone, so it cannot loop. Small on purpose: the owner ranked it lowest, and no crash has been seen |
| 2026-11-04 | 1.2 | R-35: add `onFailure: "block"` to the guard hook? | **Not added.** The official hooks reference (checked 2026-11-04) documents no such field and says any exit code other than 0 or 2 is fail-open; an unknown key could make Claude Code reject the bot's settings file. Done instead: `disableAllHooks: false` in the lockdown (documented; a project setting beats the user's file), and the guard already exits 2 on every error it can catch. Left fail-open: bun missing, guard.ts unreadable, a hook timeout |
| 2026-11-04 | 1.2 | Which tools does the guard let through now that it is an allowlist (R-8)? | Modeled tools as before, plus Claude Code's bookkeeping (`ToolSearch`, `Task*` list tools, `TodoWrite`, `BashOutput`, `KillShell`) and the Discord plugin's 5 known tools. `Task`/`Agent` (subagents) pass, but not with `isolation` (Claude Code would create a git worktree outside the bot folder). **Refused:** `Skill`, `SlashCommand` (they read instructions from outside the bot folder), MCP resources, `AskUserQuestion` and plan mode (nobody is at the bot's console), `SendMessage`, `Monitor`, `Cron*`, `EnterWorktree`, any other MCP tool unless the workspace policy lists it (W2; never a Discord tool, which keeps its own checks). A needed tool that gets refused shows up in the audit log as `BLOCKED` |
| 2026-11-04 | 1.2 | Guard policy file: what may it change? | Only the bot's home, the log folder and extra MCP tools of other servers (`.local/workspaces/<id>/guard.json`, written by the app). The inbox is always the plugin's own. A named policy that is missing, malformed, given as `--policy=` or a relative path, or whose home is a drive root, the profile root, `~/.claude`, Windows, Program Files, AppData, the checkout (except `bot/`) or the policy's own folder, blocks every tool. Hook paths containing `$`, a backtick, `"`, `%` or `!` are refused by the app (a shell would mangle the guard path, and bun's exit 1 would let every call through). Found by the one focused verifier on the guard diff; all 5 of its findings are fixed and covered in `tests/guard-test.ts` |
| 2026-11-04 | 1.2 | Stop tracking `bot/.claude/settings.json` in git (ADR-002 S3)? | **Not in this run.** A commit that untracks it deletes the file from the production checkout on merge, and the owner's permission rules live only in that file. First move permissions and hooks into bot.config.json (FRONTEND-2/SETTINGS-1), then untrack |
| 2026-11-04 | 1.2 | Restart badge by file hash (`.local/launched.json`, ADR-002 S3) | **Not done; the time-based badge stays.** It needs the bot start in `discord-bot.ps1` to record a hash, which cannot be exercised on the dev PC. The S3 change itself raises the badge once (new guard command) |
| 2026-11-04 | 1.2 | SETTINGS-1, FRONTEND-2, SERVER-1/2/3 (moved to S3 by the delta audit) | **Left for the v0.5 audit (1.6)** to rank with everything else; fixed here: SETTINGS-2 (a hand-edited trigger of the wrong type no longer stops the app) and R-17's missing fsync |
| 2026-11-04 | 1.2 | Run the bot's hooks from the release copy? | **Not yet.** The guard now gets its folders from the policy file, so it no longer needs to sit next to the data. But `notify.ts` imports app modules, and a pruned copy would leave the bot with a missing guard file, which is fail-open. They stay in the data folder's checkout |
| 2026-11-04 | 1.3 | Where may a workspace live? | **Only where the app puts it:** the repo's `bot/` folder (the existing coordinator) or exactly `%USERPROFILE%\DiscordBotWorkspaces\<id>`, a folder the app creates (refused when it already exists or is a junction). Nobody types a path, so the long list of path rules collapses into one exact match; the guard re-checks the home from its policy anyway. A safe-mode test instance keeps its workspaces inside its own data copy |
| 2026-11-04 | 1.3 | Templates and what a new workspace starts with | `blank`, `coordinator` (copies the coordinator's CLAUDE.md, roles.json and permission rules) and `blender` (CLAUDE.md only: no Blender tools until the Blender MCP is vetted in W2, ADR-002 #5). Each gets its own locked settings.json, hooks naming its own guard policy, and `progress/ data/ repos/` |
| 2026-11-04 | 1.4 | What does `.local/launch.json` hold? | **Only the one-shot launch request:** the workspace it is for and the session file to resume, written by the app right before it starts the bot and removed by `discord-bot.ps1 start`. The folder comes from `activeWorkspace` (the script repeats the app's rule in `Get-ActiveHome`), model, effort and mode from bot.config.json as before. The design (research/panel-architecture.md) had launch.json carry everything; a full copy goes stale when the bot is started outside the app (start-bot.cmd, sign-in) |
| 2026-11-04 | 1.4 | Resume policy default | **`fresh`, as today:** every start is a new session. `auto` (per the owners' choice, or per switch) resumes the workspace's newest session only when it is at most 24 h old, its context at most 60,000 tokens, it ran in that very folder, and only by the file's path. Not the default because a resumed context costs quota on every message, the online DM is only sent on `startup` (a resumed start sends none), and whether a resumed session re-reads an edited CLAUDE.md is unverified. Starts outside the app are always fresh |
| 2026-11-04 | 1.4 | Hourly limit and the owner's own start/stop | Switches and moves: 6 an hour (ADR-002 §3). The owner's start/stop/restart on the bot card go through the same controller (never during a switch) but do not count and are not quiet, so the offline/online DMs work as before |
| 2026-11-04 | 1.4 | Trust of a new folder | **Not checked by the app:** Claude Code keeps it in its own files, which the app does not read. A switch waits up to 60 s for the bot's Discord server; an untrusted folder shows its prompt in the bot window, the server does not come up, and the switch goes back by itself. The owner trusts each new folder once by hand (check list) |
| 2026-11-04 | 1.4 | Moving the coordinator out of the repo (ADR-002 #4) | Built as a button, not done here: it needs the bot off, then a trust of the new folder and a start, all on the production PC. The move copies `bot/` (links not followed, the pid file left out) to `%USERPROFILE%\DiscordBotWorkspaces\coordinator` and keeps the old folder. Afterwards the coordinator's CLAUDE.md is edited in the app and no longer follows `bot/CLAUDE.md` in git |
| 2026-11-04 | 1.4 | A switch while the bot may be working | Refused with a question when the bot used a tool less than 20 s ago (the newest audit log write); the owner can confirm. Messages sent during the 15-60 s gap are not seen by the bot (shown on the page) |
| 2026-11-04 | 1.4 | The Discord application id | Moved to `.local/discord-app.json` (written by `discord-bot.ps1 check`/`invite`); the script no longer writes bot.config.json, which the app owns. Read through `discordClientId()`, which falls back to the old key. This touches the login code (`lib/oauth.ts` reads the id there): no deploy happens before the 1.6 audit, which covers it |
| 2026-11-04 | 1.4 | Blender MCP vetting (ADR-002 #5, planned for W2) | **Deferred:** no MCP server is added to the bot in this run. It would be a new dependency, and `execute_blender_code` runs code as the owner. The `blender` template stays without tools (its CLAUDE.md says so); the vetting goes with the MCP catalog (2.3) and needs the owners to pick the package |
| 2026-11-04 | 1.4 | Per-workspace model and effort | **Not built:** every workspace uses the bot settings (model, effort, mode). ROADMAP 1.4 does not ask for it; the schema keeps `scope: workspace` on those fields for later |
| 2026-11-04 | 1.5 | Where does the money estimate come from? | **Claude API list prices** from Anthropic's `claude-api` skill bundled with Claude Code (table cached 2026-10-06; `docs/research/claude-usage-data.md`), cache writes at 1.25x/2x input. Shown everywhere as "ค่าประมาณเทียบราคา Claude API": the bot runs on the Max subscription and the app cannot see its quota. Haiku 5.5's cache read price is not listed there, so 0.1x input is assumed. A model not in the table is counted and marked "ไม่มีราคา" instead of guessed |
| 2026-11-04 | 1.5 | Stored counters or computed on request? | **Computed on request** from the files themselves, read incrementally (each file from where the last read stopped, kept in memory). The design's `logs/usage-YYYY-MM.jsonl` is not written: a second copy of numbers that the files already hold would need its own repair when they disagree. Window: 1 to 90 days, 14 by default, local calendar days |
| 2026-11-04 | 1.5 | What counts as one answer | One API response (`message.id`): Claude Code writes a line per content block, each repeating the usage (checked on this PC: 269 lines = 105 responses). Subagent answers (`isSidechain`) are shown apart but priced. Claude Code's own placeholder answers (model `<synthetic>`) are not counted. Only workspaces on the list are read; a workspace taken off the list drops out of the numbers |
| 2026-11-04 | 1.3 | Editing CLAUDE.md and removing workspaces | CLAUDE.md is editable in the app for app-made workspaces only (20 KB, secret-shaped text refused, a stale edit is a 409). The coordinator's `bot/CLAUDE.md` is tracked in git, so it stays read-only in the app. "Remove" takes a workspace off the list and deletes its guard policy, but keeps the folder for the owner to delete; the one in use and `bot/` cannot be removed |
| 2026-11-05 | 2.1 | Where does a report go? | **`reports/<issue number>/`**: the number is unique, so nobody names anything. ADR-003 said `reports/<task>/` |
| 2026-11-05 | 2.1 | Status of a task | **Labels** `status:todo`, `status:doing`, `status:review`, `status:blocked`, one at a time; closing the Issue = done, by the director or an owner. Labels work with `gh` and the free plan; a GitHub Project would need another token permission |
| 2026-11-05 | 2.1 | Form of the worker kit | **A user-level Claude Code skill** (`%USERPROFILE%\.claude\skills\director-inbox`; custom commands are merged into skills): `disable-model-invocation: true`, so only the dev starts it; `allowed-tools` pre-approves only `gh issue list` and `gh issue view` (a test keeps it so). The repository is an argument with `ThanDK/memory` as the default, because the app's setting does not reach the devs' PCs |
| 2026-11-05 | 2.1 | gh for the bot from 2.2 on | **An allowlist of gh subcommands everywhere:** in the memory clone the Issue commands that write (list, view, create, comment, edit, close, reopen); in a project repo only the read commands the coordinator's ask rules already name (`gh pr list/view/diff`, `gh issue list/view`, `gh repo view` without a repository name); everything else refused everywhere (`gh auth token` would print the token, `gh api`, `gh issue transfer`). Closes the audit's security-3. Once the bot has the memory GH_TOKEN, gh cannot read a private project repo until that repo gets its own read access (GAPS Coordinator 3); none is cloned today |
| 2026-11-04 | 1.1 | What does a deploy ship? | **HEAD of the checkout only** (`git archive`), never uncommitted edits: that is the fix for "a deploy picks up another session's unfinished files". `tests\restart-check.ps1` now deploys through it. Copies: `%USERPROFILE%\DiscordBotReleases\<first 12 hex>`, 3 newest kept plus the current and previous |
| 2026-11-04 | 1.6 | Graphify graph for the audit agents | **Not rebuilt:** Graphify is not installed on the dev PC, and installing it is a new tool on that machine. The agents used Grep and Read. The clickable code map (release step) needs the graph: build it on the creator's PC |
| 2026-11-04 | 1.6 | Which subagent models may the bot ask for (finding security-4)? | **The bot's own model and every cheaper one** (haiku < sonnet < opus < fable, by the relative prices in the settings schema), written into each workspace's guard policy and rewritten when `bot.model` changes, matched exactly. Without `model`, `general-purpose` runs on the session's model. Reversible in `lib/project.ts subagentModels` |
| 2026-11-05 | 1.6 | Subagents after the verifier's H1/M1/L1 (background by default, `effort`, agent definitions) | **Kept, but only in the foreground and only built-in:** the bot starts with `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` (Claude Code docs: disables all background tasks, including the subagent parameter) and the guard refuses Task/Agent when the hook's environment lacks it. Only the keys `description`, `prompt`, `subagent_type`, `model`, `run_in_background` pass (AgentInput of the installed CLI 2.1.310); `effort`, `mode` (it accepts `bypassPermissions`), teams and `isolation` are refused; `subagent_type` only `general-purpose`, `Explore`, `Plan`. Also turns off background Bash commands for the bot. The coordinator's CLAUDE.md asks for no subagents. Safer alternative if the real-bot check fails: refuse Task/Agent outright |
| 2026-11-04 | 1.6 | How long the notices stay quiet after a switch (finding CR-1) | **60 s after the operation ends** (`QUIET_GRACE_MS` in `lib/botctl.ts`), then they work again by themselves. The owner's own start/stop on the bot card ends the grace at once, so its offline/online DMs work as before |
| 2026-11-04 | 1.6 | `/active` and `/quiet` typed while the app was not reading (finding cost-truth-1) | **Not acted on:** after more than 2 minutes without a good read of a channel (emergency DM switch, a failing channel, a sleeping PC) the reader starts again from "now". Whoever typed the command types it again. Reversible: `STALE_MS` in `lib/listen.ts` |
| 2026-11-04 | 1.6 | Secret scan of pushes to the work branch (finding cost-truth-5) | **Left to the owners** (GAPS, testing 6): CI scans `main`, PRs, manual runs and weekly; a push of `claude/ankidun-v0.5` is not scanned. Either scan every push in CI (more Actions minutes) or run `scan.ts` in the pre-push hook (needs gitleaks on each PC). Until then every commit of this run had its staged diff checked for token shapes |

### Production check list (for the creator, after merging the PR)

| Item | Check on the production PC |
|---|---|
| 1.1 | With nothing uncommitted that should ship, run `tests\restart-check.ps1` once: it now runs `discord-bot.ps1 deploy`. Every line must be True, including "deploy: HEAD runs from its release copy" and "deploy: the supervisor runs", and no DM. If the new copy does not come up, deploy goes back to the app that ran before and prints why |
| 1.1 | After that deploy: the app shows no "restart needed" badge for the bot (hook paths unchanged), and the devlog tab shows `app.deploy` and an `app.start` with `release: true` |
| 1.1 | Sign out of Windows and back in once: the Startup shortcut (`boot`) must start the current release copy (devlog `app.start` with `release: true`), not the checkout |
| 1.2 | After the deploy the app shows "restart needed" once: the guard command now names its policy file and the lockdown adds `disableAllHooks: false`. With the owners' OK, restart the bot once (it DMs both owners). Then `Test-Path .local\workspaces\coordinator\guard.json` must be True |
| 1.2 | Use the bot normally for a day, then look in the audit log for `BLOCKED: tool ... is not covered by the guard`. A tool the bot really needs goes into the guard's `SAFE_TOOLS` (R-8) with a test case |
| 1.3 | Open the new Workspace page, create a `blank` workspace, check that `%USERPROFILE%\DiscordBotWorkspaces\<id>` appeared with CLAUDE.md and `.claude\settings.json`, run "ตรวจความพร้อม", then remove it (the folder stays; delete it by hand). Nothing here touches the running bot |
| 1.4 | After the deploy, the Workspace page shows the coordinator in use, and `GET /api/botctl` answers executor `discord-bot.ps1` with no operation pending. `discord-bot.ps1 launch-args` prints the coordinator's folder and the same arguments the bot started with before |
| 1.4 | Real switch, with the owners' OK (ADR-002 W2): create a `blank` workspace, trust its folder once (`cd %USERPROFILE%\DiscordBotWorkspaces\blank`, run `claude`, accept the trust prompt, `/exit`), then with the bot running switch coordinator → blank → coordinator on the Workspace page. Expected: no DM at all (quiet), the bot window opens in the new folder, each switch ends "สำเร็จ", the bot answers in Discord in each workspace |
| 1.4 | Move the coordinator out of the repo (ADR-002 #4): stop the bot, Workspace page → coordinator → "ย้ายออกจาก repo", trust `%USERPROFILE%\DiscordBotWorkspaces\coordinator` once (as above), start the bot, check that it answers. `bot/` stays in the checkout as a copy (delete by hand later). From then on, edit the coordinator's CLAUDE.md in the app |
| 1.4 | Run `discord-bot.ps1 check` once: it writes `.local\discord-app.json`, and Login with Discord keeps working (it reads the id there, else from bot.config.json) |
| 1.4 | Only if the owners want resume `auto`: check on the real bot that a resumed start (`--resume <file>` with `--channels`) answers in Discord and note whether the online DM comes (the notify hook matches `startup` only) before turning it on |
| 1.5 | After a day of normal use, open "การใช้งาน": today's answers should match roughly what the bot did, no warning that a session file cannot be read, and the model shown is the one in the bot settings. If the warning appears, Claude Code changed its file format: note the CLI version and see `docs/research/claude-usage-data.md` |
| 1.2 | R-36: ask the bot to run a subagent (Task) that reads a file outside its folder. The audit log must show the guard blocking the subagent's Read. If it does not, remove `Task` and `Agent` from `SAFE_TOOLS` |
| 1.6 | After the 1.2 restart: `.local\workspaces\coordinator\guard.json` lists `models` (the bot model and the cheaper ones), and `discord-bot.ps1 env-check` lists `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS`. Ask the bot for a subagent: it must run in the foreground (the bot's turn waits for it, no "running in the background" line). Ask for one on a dearer model or with `effort: max`: the audit log shows `BLOCKED: subagent ...`. If a subagent still runs in the background, refuse Task and Agent in the guard (ROADMAP decision 1.6, 2026-11-05) |
| 1.6 | The bot starts from the app (bot card) and from `start-bot.cmd` with the subscription check passing in the coordinator's folder (no "API key" refusal), including once right after `claude auth login`. With the bot started by `discord-bot.ps1 run` (foreground), the bot card's stop works while it runs |
| 1.6 | The owner runs `/code-review ultra` (ROADMAP 1.7, billed) before the tag; until then an empty list of guard bypasses means "not tested" |

## Owner checklist (any time, the sooner the better)

1. Confirm the plan is Max: `claude auth status` still prints "Claude Pro account" after the switch; check with `/status` in Claude Code or the claude.ai billing page (nothing to set for extra usage: Max has no such option)
2. 2FA on the Discord accounts of both owners and on the Tailscale login
3. `winget upgrade Git.Git`
4. ~~`core.hooksPath .githooks`~~ done by the owner (checked 2026-11-04: the hook ran checks 6/6 before pushing `9f45de2`)
5. GitHub settings from [DEVOPS.md](DEVOPS.md) (no card or $0 Actions budget, Dependabot alerts, allowed actions)
6. Remove the `aperture` machine from the tailnet if unused
7. Lock the repo folder permissions (audit R-1, command in `docs/review/v0.5-audit/REPORT.md` group 3)
