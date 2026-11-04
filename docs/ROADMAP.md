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
| 1.1 | **Do first in Stage 1:** production runs from a release copy, not the dev working tree; the app logs its own stdout/stderr to `logs/` so a crash leaves a trace; a deploy whose new copy does not come up rolls back to the previous copy; `settings-stop` stops only the instance it targets (R-19); a supervisor restarts it | DevOps | **Log part done 2026-11-04 (deployed):** devlog `logs/app-<day>.jsonl` (lib/devlog.ts, owner debug mode in the schema, devlog tab), stdout/stderr captured by `discord-bot.ps1`, `app.previous-run` says how the last run ended. **Left, in this order:** (1) release copy, plus rollback when the new copy does not come up (also stops "a deploy picks up another session's unfinished files"); (2) R-19: `settings-stop` targets one instance by pid file or port, not a command-line pattern, so it no longer kills staging copies; (3) supervisor, lower priority (no crash evidence yet). Production was found down twice on 2026-11-04 (13:24 and again before the 3f7ea79 deploy). Checked 2026-11-04: no stop or crash since the devlog began (production up since 15:48, pid 22572), no bun crash in the Windows Application log for 2 days, no reboot or sleep today, and the app runs hidden. The most likely cause is that something stopped it: the owner's own test clicks (owner: "บางครั้งที่แอปดับเกิดจาก owner กดทดสอบเอง"), deploys (`tests\restart-check.ps1` calls `settings-stop`), or `settings-stop` killing every settings-app bun (R-19). Past events cannot be proven (no log then). Every stop is now logged (`app.stop` with a reason, `app.killed` with the caller). Login autostart (Startup-folder shortcut, `autostart-on`) exists and is on, so no Task Scheduler is needed |
| 1.2 | Guard: tool allowlist (R-8), `onFailure: block` (R-35), `disableAllHooks:false`, projectors, fsync (R-17) | S3 | Needs one bot restart, so **ask the owner** first |
| 1.3 | Workspace storage and API, `workspacesRoot` = `%USERPROFILE%\DiscordBotWorkspaces` | W1 | |
| 1.4 | Switch flow (botctl), resume policy, move the coordinator out of the repo | W2 | Bot restart + owner trusts the new folder |
| 1.5 | Usage dashboard | C1 | Also the data for the "Director activity" page |
| 1.6 | Release v0.5.0 | — | **The one full audit** with the preset skill `pre-release-audit` (`.claude/skills/pre-release-audit/SKILL.md`: suites, `/code-review high`, the 8-agent workflow `.claude/workflows/pre-release-audit.js`; no larger agent fleets), then LOW/INFO items (REPORT group 4), leftover UI texts, toolchain table, tag, artifact, **clickable code map** (Graphify) |
| 1.7 | Independent review | **owner runs `/code-review ultra`** (billed) | Covers the guard attack pass the classifier stopped (until then an empty bypass list means "not tested"); needs 0.4 pushed |

## Stage 2: director foundation (v0.6)

| # | Work | Notes |
|---|---|---|
| 2.1 | ADR-003 | Covers: the `memory` repo, the director ↔ worker channel (GitHub Issues / Discord channel per worker / tailnet), Claude account profiles, the MCP catalog |
| 2.2 | `memory` repo | **Owner:** create a private repo + a fine-grained token for that repo only, entered through a local script. Guard allows `git push` only there; gitleaks in that repo |
| 2.3 | Admin pages | Claude account, Director settings (new schema groups), MCP catalog, Workers |
| 2.4 | Cost controls | C2/C3: caps, budgets, idle reset, after about a week of C1 data |
| 2.5 | Adopt OpenClaw's ideas inside our stack ([research/openclaw.md](research/openclaw.md), owner: "หลักของเราคล้าย openclaw") | More chat apps through official channel plugins; scheduled jobs/reports; long-term memory in the `memory` repo; multi-agent routing (one session per worker); skills we write ourselves, never a marketplace. Not OpenClaw itself (subscription terms, skills supply chain) |

## Stage 3: director commands (v0.7)

`/progress-record`, `/progress-next`, `/conflicts`. Handoff and reports. Dispatch a dev's request to the right worker (Blender or code), get the results and images back to Discord and `memory`. The "Director activity" page.

## Owner checklist (any time, the sooner the better)

1. Confirm the plan is Max: `claude auth status` still prints "Claude Pro account" after the switch; check with `/status` in Claude Code or the claude.ai billing page (nothing to set for extra usage: Max has no such option)
2. 2FA on the Discord accounts of both owners and on the Tailscale login
3. `winget upgrade Git.Git`
4. ~~`core.hooksPath .githooks`~~ done by the owner (checked 2026-11-04: the hook ran checks 6/6 before pushing `9f45de2`)
5. GitHub settings from [DEVOPS.md](DEVOPS.md) (no card or $0 Actions budget, Dependabot alerts, allowed actions)
6. Remove the `aperture` machine from the tailnet if unused
7. Lock the repo folder permissions (audit R-1, command in `docs/review/v0.5-audit/REPORT.md` group 3)
