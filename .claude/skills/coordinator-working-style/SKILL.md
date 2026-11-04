---
name: coordinator-working-style
description: How to work on the Discord coordinator bot project (C:\Discord Project, repo ThanDK/discord-AI-Assistant-claude) the way its owner requires. Test safely before acting, find the root cause instead of a band-aid, prefer vetted ready-made systems over hand-written code, keep free things free, verify and pin every dependency, never spam Discord, and record every version and gap. Use this skill for ANY work in this project, even a small fix and even when the owner doesn't name it: the settings app, discord-bot.ps1, the guard/hooks, the bot workspace, the tunnel/login, coordinator commands, installs, deploys, reviews and investigations. Also use it whenever the owner says best practice, ultracode, audit, deploy, rework, release, or "ทำต่อ".
---

# Working style for the coordinator bot

**The owner.** Two developers share one Claude subscription, and both speak Thai.
- Every wasted turn burns their quota. If "extra usage" is on, it costs real money.
- They want security first, honesty about what was and wasn't verified, and no surprises on Discord.
- Reply in Thai. Code, identifiers, commit messages and skill text stay in English.

## The loop for every change

1. **Start from the recorded state, not memory.**
   - Read `docs/PROGRESS.md`, `docs/GAPS.md` and `git log -5`.
   - Explore code through the Graphify graph in `graphify-out/` (rebuild it with the command below) and targeted Grep. Don't read whole files: the graph is cheaper on quota.
2. **Find the root cause before changing anything.**
   - Say in one sentence why it fails.
   - If a fix only hides the symptom, it's a band-aid. Examples: a special case, a retry, a sleep, skipping a test, widening a regex until it passes.
   - Fix the underlying mechanism instead. If that isn't possible now, ship the band-aid *and* record it in `docs/GAPS.md`.
3. **Prefer vetted, maintained, free building blocks over hand-written code.** This matters most for security: auth, OAuth, sessions, cookies, CSRF and parsing. Hand-write only glue.
   - Current picks: `oauth4webapi` (Arctic is deprecated), Hono + zod for the planned rework, the Cloudflare `--allowed-mail` gate, Tailscale Funnel.
4. **Test on the safe staging copy first, deploy once, then verify.** Never iterate on production. The test commands are listed under "Finishing a version".
5. **Commit each coherent step, push, and update the docs.** Then a quota cut-off loses nothing.

## Rules, and why they exist

- **No Discord side effects while testing.** These all reach real people:
  - Restarting the bot DMs every owner (offline, then online).
  - A new tunnel URL DMs every owner.
  - `/active` posts in a channel.

  The owner was annoyed by DM spam. Restart only the settings app when possible (`tests\restart-check.ps1`). Ask before anything that DMs or posts.
- **Free must stay free.** Before choosing a model, effort level, tool mode or service, check what it costs. Flag anything that can turn into money: Claude extra usage, LLM-backed modes such as Graphify docs extraction, paid domains, metered APIs. Default to the cheaper choice: sonnet/medium, and Graphify `--code-only` with `GRAPHIFY_BACKEND=none`.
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

## Reviews ("ultracode", "full audit", "best practice")

- **Cover every angle.** One finder each for:
  - line-by-line (backend, frontend, scripts)
  - security invariants
  - cross-file contracts
  - language and platform pitfalls
  - wrappers
  - reuse
  - simplification
  - efficiency and cost
  - altitude (root cause vs band-aid)
  - CLAUDE.md conventions
- **Check every finding against the real code before fixing it.** Rank the findings, then fix root causes first.
- **Always do a second pass over the changed code.** Fixes introduce bugs: v0.4.0's first guard rewrite had two bypasses that only the second pass found.
- **If quota runs out mid-review,** save the findings to `docs/review/`, commit and push. Later, resume the stopped agents instead of starting over.
- **`/code-review ultra` is triggered by the user and billed.** Mention it, never launch it.

## Docs and versions

| File | What it holds |
|---|---|
| `docs/PROGRESS.md` | Where to resume, and the next steps |
| `docs/VERSIONS.md` | One row per version, with real test numbers |
| `docs/GAPS.md` | What's missing; items tagged [รอ owner] wait on the owner |
| `docs/ADR-*.md` | Decisions with options, costs and owner steps |
| `docs/review/` | Findings and their status: fixed / skipped (why) / gap |

Report honestly. Give test numbers exactly as measured, say what wasn't verified, and say what failed and its root cause.

## Finishing a version

1. Run the tests:
   ```
   bun tests/guard-test.ts
   tests\staging.ps1 setup
   tests\staging.ps1 start
   tests\staging-test.ps1
   tests\local-api-test.ps1                 # staging by default
   tests\restart-check.ps1                  # the deploy itself: must show no new DM
   tests\public-test.ps1 -Base <url>
   tests\local-api-test.ps1 -Production     # only when no owner is editing in the app
   ```
2. Tag the version, push, and update `docs/VERSIONS.md`, `docs/GAPS.md` and `docs/PROGRESS.md`.
3. Publish an in-depth report in Thai as an artifact.
4. When a rework finishes, build a **clickable code map** from `graphify-out/graph.json`. Every function can be opened, its callers and callees followed, and each node links to its source line. The owner can then audit any path themselves instead of trusting code written by AI.

Rebuild the graph (offline, free):
```
$env:GRAPHIFY_BACKEND='none'; & "$env:USERPROFILE\.venvs\graphify\Scripts\graphify.exe" extract . --code-only
```

## Token budget (owner, 2026-11-04: "optimize, same quality, drop or postpone what is not needed")

- Long sessions are the biggest cost. After each finished batch, update docs/HANDOFF.md and continue in a fresh session ("อ่าน docs/HANDOFF.md แล้วทำต่อ").
- Agents write their full reports to files and return at most a short summary. Never paste a large report back through the main context.
- Adversarial multi-agent verification only for security-critical code (guard, auth, login, anything a Discord message can reach). One check is enough for docs, UI text and low-risk code. Use lower effort for mechanical steps.
- Batch the work: edit everything, then run all suites once in one command, deploy once (`tests\restart-check.ps1`), commit once. No full test run after every small edit.
- Read narrowly: Grep plus line ranges, never whole large files. Don't poll other sessions; wait for their notification.
- Keep replies short. Tables over prose, no repeated recaps.
- Postpone to the release step: LOW/INFO findings (REPORT group 4), the UI text corrections (fold them into S2), the toolchain table, Graphify lock hashes, the v0.5.0 artifact and the clickable code map.- Workflows: one pipeline per item. A step never waits on unrelated work (2026-11-04: three verifiers sat idle behind a long ops review). Keep each reviewer's scope small, so its context, and the cost of every call, stays small.
