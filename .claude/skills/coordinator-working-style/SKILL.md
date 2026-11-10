---
name: coordinator-working-style
description: How to work on the Discord coordinator bot project (repo ThanDK/discord-AI-Assistant-claude) the way its owner requires. Test safely before acting, find the root cause instead of a band-aid, prefer vetted ready-made systems over hand-written code, keep free things free, verify and pin every dependency, never spam Discord, and record every version and gap. Use this skill for ANY work in this project, even a small fix and even when the owner doesn't name it: the settings app, discord-bot.ps1, the guard/hooks, the bot workspace, the tunnel/login, coordinator commands, installs, deploys, reviews and investigations. Also use it whenever the owner says best practice, ultracode, audit, deploy, rework, release, or "ทำต่อ".
---

# Working style for the coordinator bot

**The owner.** Two developers share one Claude subscription, and both speak Thai.
- Every wasted turn burns their Claude Max quota. Max has no extra usage: when the quota runs out, work stops until the limit resets.
- They want security first, honesty about what was and wasn't verified, and no surprises on Discord.
- Reply in Thai. Code, identifiers, commit messages and skill text stay in English.

## The loop for every change

1. **Start from the recorded state, not memory.**
   - Read `docs/HANDOFF.md` first, then what its §0 lists (`docs/ROADMAP.md`, `docs/FEATURES.md`, `docs/PROGRESS.md`, `docs/GAPS.md`), and `git log -5`.
   - Explore code through the Graphify graph in `graphify-out/` (rebuild it with the command below) and targeted Grep. Don't read whole files: the graph is cheaper on quota.
2. **Find the root cause before changing anything.**
   - Say in one sentence why it fails.
   - If a fix only hides the symptom, it's a band-aid. Examples: a special case, a retry, a sleep, skipping a test, widening a regex until it passes.
   - Fix the underlying mechanism instead. If that isn't possible now, ship the band-aid *and* record it in `docs/GAPS.md`.
3. **Prefer vetted, maintained, free building blocks over hand-written code.** This matters most for security: auth, OAuth, sessions, cookies, CSRF and parsing. Hand-write only glue.
   - Current picks: `oauth4webapi` (Arctic is deprecated), Hono + zod, Tailscale Funnel (Cloudflare is off), Anthropic's bundled `/code-review` for the release audit.
4. **Test on the safe staging copy first, deploy once, then verify.** Never iterate on production. The test commands are listed under "Finishing a version".
5. **Commit each coherent step and update the docs.** Then a quota cut-off loses nothing. Push only when the owner says yes (HANDOFF rule 12).

## Rules, and why they exist

- **No Discord side effects while testing.** These all reach real people:
  - Restarting the bot DMs every owner (offline, then online).
  - A new tunnel URL DMs every owner.
  - `/on` and `/off`, and a room's time running out, post in that room.
  - `discord-bot.ps1 dm-clean -Apply` and the app's DM sweep delete messages in real DMs.

  The owner was annoyed by DM spam. Restart only the settings app when possible (`tests\restart-check.ps1`). Ask before anything that DMs or posts.
- **Free must stay free.** Before choosing a model, effort level, tool mode or service, check what it costs. Flag anything that can turn into money: Claude API / Agent SDK per-token billing, LLM-backed modes such as Graphify docs extraction, paid domains, metered APIs. Default to the cheaper choice: sonnet/medium, and Graphify `--code-only` with `GRAPHIFY_BACKEND=none`.
- **Dependencies are a supply chain, so check them.**
  - Confirm the official repo and package name. Look-alikes exist: the real package is `graphifyy`, not `graphify`.
  - Check advisories on OSV (`api.osv.dev`). Prefer a release at least 14 days old unless a security fix needs a newer one.
  - **Also read the upstream repo's Security advisories page and the release notes since the pinned version.** OSV can lag by days: Hono 4.13.13 was "OSV clean" while the repo had already published fixes in 4.13.16 (2026-11-04).
  - Pin the exact version and keep a lockfile. Install isolated (venv, project `package.json`).
  - Audit after installing (`pip-audit`, OSV), then record what was chosen and why.
- **Secrets never pass through the conversation.**
  - Don't print or read tokens, keys or credentials.
  - The owner enters secrets through local prompt scripts (e.g. `setup-token.cmd`).
  - `.local/` and `logs/` stay git-ignored and ACL-locked. Scan staged files for token shapes before every commit.
- **Anything reachable from Discord is enforced by code, not by instructions to the model.**
  - The plugin sends its Allow button to every DM-allowlisted user, and Discord content can carry prompt injection.
  - So `settings-app/hooks/guard.ts` stays a dependency-free allowlist, and every change to it runs `bun tests/guard-test.ts`.
  - Never put a `CLAUDE.md` at the repo root: the bot workspace is inside the repo and would load it as instructions.
- **The owner's decisions stay the owner's.** Roles, trigger words, accounts, emails and paid choices belong to them: warn, recommend and ask, but don't change their data.
- **If the auto-mode classifier denies an action, don't work around it.** Give the owner the exact command to run themselves.
- **Windows PowerShell 5.1 has traps that already broke things here:**
  - `.ps1` files are read as ANSI, so build Thai strings from char codes in tests.
  - Native arguments mangle quotes, so commit with `git commit -F <file>`.
  - Backticks inside PS strings eat JavaScript template literals, so edit `.ts`/`.js` files with the Edit tool, never with PS string replacement.
  - .NET relative paths ignore `Set-Location`, so use absolute paths.
  - `Start-Process` can't set environment variables, so clear them right after launching.
  - `Move-Item -Force` isn't atomic, so use `[IO.File]::Replace`.
  - The Claude desktop app redirects writes into `AppData\Local`, so keep tools in `%USERPROFILE%\.venvs`.

## Tests and audits (owner, 2026-11-04)

- **During feature work: tests, no audits.**
  - Write the feature's own tests. A new guard rule gets attack vectors in its test file.
  - Run the existing automated suites once before commit or deploy (cheap; CI runs them again on push).
  - No multi-agent review, no review workflow, no full UI walk-through. A feature does not wait for an audit.
  - One exception: a change to the guard or the login code also gets **one** focused verifier agent on its diff before deploy. Production runs that code (and Discord input reaches it) long before the release audit does.
- **The full audit happens once per version, at the release step, with the `pre-release-audit` skill.**
  - It runs the suites, Anthropic's bundled `/code-review high`, and the saved 8-agent workflow `.claude/workflows/pre-release-audit.js`: four project lenses, one refuting verifier each.
  - Use a moderate number of agents. Don't grow the preset without asking the owner.
- **Check every finding against the real code before fixing it.** Rank the findings, then fix root causes first.
- **After the audit's fixes:** rerun the suites once. A fix in security code (guard, auth, login) also gets one focused verifier on its diff: v0.4.0's first guard rewrite had two bypasses that only a second look found.
- **If quota runs out mid-audit,** resume the workflow with `resumeFromRunId` in the same session. Otherwise rerun only the missing lenses.
- **`/code-review ultra` is triggered by the user and billed.** Mention it at the release step, never launch it.

## Docs and versions

| File | What it holds |
|---|---|
| `docs/HANDOFF.md` | The single hand-off: rules, state, who does what next, owner steps, tests (§7), traps. Read it first |
| `docs/HANDOFF-progress-record.md` | The whole brief for `/progress-record` and `/status`: decided, limits, locked steps, build order, open questions |
| `docs/archive/` | History moved out of HANDOFF and PROGRESS on 2026-11-10. Not the current state |
| `docs/ROADMAP.md` | The agreed task order; the next step is here |
| `docs/PROGRESS.md` | Where to resume, and the next steps |
| `docs/FEATURES.md` | Every capability: done / partial / missing, with its next ROADMAP step. The status artifact is built from it |
| `docs/VERSIONS.md` | One row per version, with real test numbers |
| `docs/GAPS.md` | What's missing; items tagged [รอ owner] wait on the owner |
| `docs/ADR-*.md` | Decisions with options, costs and owner steps |
| `docs/review/` | Findings and their status: fixed / skipped (why) / gap |

Report honestly. Give test numbers exactly as measured, say what wasn't verified, and say what failed and its root cause.

## Finishing a version

0. Run the `pre-release-audit` skill. It includes step 1 below, and it is the only full audit of the version.
1. Run the tests (full list with the latest numbers: `docs/HANDOFF.md` §7):
   ```
   scripts\ci\checks.ps1                    # guard, settings unit, builds, parse = same set as CI and pre-push
   tests\staging.ps1 setup
   tests\staging.ps1 start
   tests\settings-api-test.ps1              # first, on a freshly set-up staging copy
   tests\staging-test.ps1
   tests\local-api-test.ps1                 # staging by default
   tests\oauth-test.ps1; tests\funnel-test.ps1; tests\http-test.ps1
   tests\shutdown-test.ps1                  # after the suites above (it stops and starts staging itself)
   tests\attack-test.ps1                    # the very last on staging: its key guessing locks sign-in by key there for 10 minutes
   tests\staging.ps1 stop                   # before the deploy
   tests\restart-check.ps1                  # the deploy itself: must show no new DM
   tests\public-test.ps1 -Base <url>        # no DM (asks for a name that is no owner); written for the tunnel URL, adapt it for Funnel
   tests\local-api-test.ps1 -Production     # only when no owner is editing in the app
   ```
2. Tag the version, update `docs/VERSIONS.md`, `docs/FEATURES.md`, `docs/GAPS.md` and `docs/PROGRESS.md`, and push once the owner says yes.
3. Update the status artifact in Thai from `docs/FEATURES.md` (https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy, now "Coordinator Bot Audit v0.5").
4. When a rework finishes, build a **clickable code map** from `graphify-out/graph.json`. Every function can be opened, its callers and callees followed, and each node links to its source line. The owner can then audit any path themselves instead of trusting code written by AI.

Rebuild the graph (offline, free):
```
graphify update .
```

The graph keeps one edge per caller and target, so it finds who uses a symbol but not every call line. Confirm exact lines with Grep or the LSP tool.

Project tools (setup: `docs/DEVOPS.md`): `bun run lint`, `bun run typecheck`, `bun run knip`, `bun run usage`, `/usage` for what uses the quota. Before building anything around a tool, read that tool's own docs and source for its official integration.

## Token budget (owner, 2026-11-04: "optimize, same quality, drop or postpone what is not needed")

- Long sessions are the biggest cost. After each finished batch, update docs/HANDOFF.md and continue in a fresh session ("อ่าน docs/HANDOFF.md แล้วทำต่อ").
- Agents write their full reports to files and return at most a short summary. Never paste a large report back through the main context.
- No multi-agent reviews during feature work. The audit happens once, at the release step ("Tests and audits" above). Use lower effort for mechanical steps.
- Batch the work: edit everything, then run all suites once in one command, deploy once (`tests\restart-check.ps1`), commit once. No full test run after every small edit.
- Read narrowly: Grep plus line ranges, never whole large files. Don't poll other sessions; wait for their notification.
- Keep replies short. Tables over prose, no repeated recaps.
- Postpone to the release step: LOW/INFO findings (REPORT group 4), the leftover UI texts (S2 is done), the toolchain table, Graphify lock hashes, the artifact update from `docs/FEATURES.md` and the clickable code map.
- Workflows: one pipeline per item. A step never waits on unrelated work (2026-11-04: three verifiers sat idle behind a long ops review). Keep each reviewer's scope small, so its context, and the cost of every call, stays small.
