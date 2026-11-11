---
name: coordinator-working-style
description: How changes are made in this repo; root cause first, vetted parts, test on the safe copy then deploy once, cost, dependencies, secrets, Discord side effects. Use before editing code, installing, deploying, reviewing or investigating here, in the settings app, discord-bot.ps1, the guard and hooks, the bot workspace or the tunnel and login (best practice, ultracode, rework, audit, deploy, release).
---

# Working style for the coordinator bot

**The owner.** Two developers share one Claude Max subscription, and both speak Thai. Max has no extra usage: when the quota runs out, work stops until the limit resets, so every wasted turn costs them. They want security first, honesty about what was and was not verified, and no surprises on Discord.

## The loop for every change

1. **Start from the recorded state.** `docs/HANDOFF.md` through §2, then `git log -5`. Find code with `graphify query` and targeted Grep: the graph is cheaper on quota than reading files.
   Done when you can say which file and function the change belongs in.
2. **Find the root cause.** For a bug or a slowness, call the Skill tool with "root-cause". Say in one sentence why it fails. A special case, a retry, a sleep, a skipped test or a widened regex hides the symptom: that is a band-aid. Fix the mechanism. When that cannot be done now, ship the band-aid and record it in its topic file under `docs/gaps/` (`docs/GAPS.md` lists them).
   Done when the one sentence names a mechanism you have seen in the code or measured.
3. **Build from vetted, maintained, free parts.** Most of all for auth, OAuth, sessions, cookies, CSRF and parsing; hand-write the glue. Current picks: `oauth4webapi` (Arctic is deprecated), Hono with zod, Tailscale Funnel (Cloudflare is off), Anthropic's bundled `/code-review` for the release audit.
4. **Test on the safe copy, deploy once, then verify.** The feature gets its own tests, and a new guard rule gets attack vectors in its test file. A test checks behaviour through the public way in (a route, an exported function, a page), with expected values that come from outside the code under test; `bun run mutate` proves it can fail. `scripts\ci\checks.ps1` runs once before a commit or a deploy (the same set as CI). The commands and their latest numbers: `docs/TESTING.md`.
   Done when the checks pass and you have said what they did not cover.
5. **Commit each coherent step with its docs.** A quota cut-off then loses nothing. Pushing waits for the owner's word. A PR body says three things: what changed, in the smallest picture that shows it; the evidence, before and after; and the merge danger, meaning whether it can be undone and what it could break. Which doc holds what: [../project-handoff/DOCS.md](../project-handoff/DOCS.md).

Report as measured: test numbers exactly, what was not verified, what failed and its root cause.

## Rules, and why they exist

- **Testing stays off Discord.** Each of these reaches real people, and the owner was annoyed by DM spam:
  - a bot restart DMs every owner (offline, then online), and so does a new tunnel address;
  - `/on`, `/off` and a room's time running out post in that room;
  - `discord-bot.ps1 dm-clean -Apply` and the app's DM sweep delete messages in real DMs.

  Restart the settings app alone (`tests\restart-check.ps1`), and ask before anything that DMs or posts.
- **Free stays free.** Before choosing a model, an effort level, a tool mode or a service, check what it costs, and flag what can turn into money: per-token API billing, LLM-backed modes such as Graphify docs extraction, paid domains, metered APIs. The default is the cheaper choice: sonnet at medium, Graphify `--code-only` with `GRAPHIFY_BACKEND=none`.
- **A dependency is a supply chain.**
  - Confirm the official repo and package name. Look-alikes exist: the real package is `graphifyy`.
  - Check OSV (`api.osv.dev`), and read the upstream repo's Security advisories and the release notes since the pinned version: Hono 4.13.13 was "OSV clean" while its repo had already published fixes in 4.13.16.
  - Take a release at least 14 days old unless a security fix needs a newer one. Pin the exact version, keep the lockfile, install isolated.
  - Audit after installing (`pip-audit`, OSV), then record what was chosen and why in `docs/DEPENDENCIES.md`.
- **Secrets stay out of the conversation.** The owner enters them through local prompt scripts (`setup-token.cmd`). `.local/` and `logs/` are git-ignored and ACL-locked. Scan staged files for token shapes before each commit.
- **What Discord can reach is enforced by code.** The plugin sends its Allow button to every DM-allowlisted user, and Discord content can carry prompt injection. So `settings-app/hooks/guard.ts` stays a dependency-free allowlist, and each change to it runs `bun tests/guard-test.ts`.
- **The owner's decisions stay the owner's:** roles, trigger words, accounts, e-mails and paid choices. Warn, recommend and ask; their data changes on their word. When several decisions wait on them, ask in one message: numbered, each with your recommendation, worded so that "yes" accepts it. Facts you can look up are yours to find.
- **Windows PowerShell 5.1** has traps that already broke things here: [POWERSHELL.md](POWERSHELL.md), read before writing or running PowerShell.

## Reviews and audits

- **During feature work: tests.** A feature does not wait for an audit, and a review workflow or a full UI walk-through belongs to the release step.
- **A change to the guard or the login code** also gets one focused verifier agent on its diff before deploy: production runs that code, and Discord input reaches it, long before the release audit.
- **The full audit is once per version, at the release step:** call the Skill tool with "pre-release-audit" when the owner asks for it. It runs in the main session alone unless the owner asks for its agents (owner, 2026-11-10). The steps of closing a version: [RELEASE.md](RELEASE.md).
- **Check each finding against the real code**, rank them, and fix root causes first.
- **`/code-review ultra` (once `/ultrareview`) is the owner's to start, and it is billed.** Mention it at the release step; a session never launches it (HANDOFF rule 11).

## Token budget (owner, 2026-11-04: "optimize, same quality, drop or postpone what is not needed")

- Long sessions cost the most. After each finished batch, update `docs/HANDOFF.md` and continue in a fresh session ("อ่าน docs/HANDOFF.md แล้วทำต่อ").
- One agent at most, and only when the work needs it (owner, 2026-11-10 and 2026-11-11). An agent writes its full report to a file and returns a short summary; a large report stays out of the main context.
- Batch: edit everything, run all the suites once in one command, deploy once, commit once. A full test run follows the batch, not each small edit.
- Use lower effort for mechanical steps. Wait for another session's notification; it arrives by itself.
- A workflow is one pipeline per item, so a step waits only on its own item (2026-11-04: three verifiers sat idle behind a long ops review). Keep each reviewer's scope small: its context, and the cost of every call, stays small.
- Keep replies short: tables over prose, one recap.
- Postponed to the release step: LOW and INFO findings, the toolchain table, Graphify lock hashes, the artifact update from `docs/FEATURES.md`, the clickable code map.

Project tools (`docs/DEVOPS.md`): `bun run lint`, `bun run typecheck`, `bun run knip`, `bun run usage`, `/usage`. Before building around a tool, read that tool's own docs and source for its official integration. Rebuild the graph (offline, free) with `graphify update .`; it keeps one edge per caller and target, so confirm exact lines with Grep or the LSP tool.
