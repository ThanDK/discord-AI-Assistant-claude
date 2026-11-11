---
name: pre-release-audit
description: The one full audit of a version, at the release step. Use when the owner asks for the release audit (full audit, pre-release, release audit, audit ก่อน release, ตรวจก่อนออกเวอร์ชัน) or a ROADMAP release step starts.
---

# Pre-release audit (preset)

**When.** Once per version, when the owner asks for the release audit or a ROADMAP release step starts (1.6). Feature work gets tests.

**Owner's later rule (2026-11-10): "อย่าให้หลายตัว audit มันกินเยอะเกิน".** The audit runs in the main session alone: the suites first, then the bundled review. Two agent runs hit the usage limit that day. Step 3, the 8-agent workflow, runs only when the owner asks for it in this request.

**Owner's rule (2026-11-04).**
- During feature work: write the feature's own tests and run the existing automated suites once before commit or deploy. No multi-agent review.
- The full audit happens once per version, here, with a moderate number of subagents.
- Don't add steps, lenses or agents beyond this preset without asking the owner.

## Why this shape

- **Ready-made first.** Generic correctness comes from Anthropic's bundled `/code-review`. It is first-party and needs no install. Community audit plugins were not adopted: a third-party skill or plugin is a supply chain (same reason as ClawHub in `docs/research/openclaw.md`).
- **The project's own risks.** Four lenses cover what a generic review misses: the guard and the public login door, PowerShell deploys, cross-file contracts, and cost / docs truth. They come from `docs/review/ANGLES.md`, merged from 12 angles down to 4.
- **Fewer agents.** One batch verifier per lens instead of one per finding: 8 agents in total.

## Budget

| Step | Agents | Who starts it |
|---|---|---|
| 1. Automated suites and scans | 0 | Claude |
| 2. `/code-review high --max-findings all .` | the bundled skill's own reviewers | Claude |
| 3. Workflow `pre-release-audit` | 8 (4 finders + 4 verifiers) | Claude, **only when the owner asks for it** (2026-11-10) |
| 4. `/code-review ultra` (cloud, billed) | cloud | **owner only**; mention it, never launch it |

Never use the `max` level yourself.

## Steps

0. **Prepare.**
   - Start a fresh session and read `docs/HANDOFF.md`.
   - Base = the last tag (`git describe --tags --abbrev=0`, e.g. `v0.4.0`). Version = the one being released.
   - Rebuild the Graphify graph (offline, free; command in coordinator-working-style).
1. **Run the automated suites in one batch.**
   - Run the list in `.claude/skills/coordinator-working-style/RELEASE.md`, plus `scripts\ci\checks.ps1`, `bun scripts/ci/scan.ts` and `scripts\check-toolchain.ps1`.
   - Record the exact numbers.
   - A failure is fixed at its root cause before the audit goes on. It is not an audit finding.
2. **Run the bundled review:** `/code-review high --max-findings all .` (through the Skill tool, skill `code-review`).
3. **Run the preset workflow, when the owner asked for it** (otherwise go through the four lenses of `docs/review/ANGLES.md` yourself, in this session):
   - Call `Workflow({ name: 'pre-release-audit', args: { base: '<tag>', version: '<version>' } })`. The script is `.claude/workflows/pre-release-audit.js`; if the name doesn't resolve, pass `scriptPath`.
   - It returns findings with verdicts as data. Agents never write files.
   - If a lens failed, rerun only that one. In the same session, use `resumeFromRunId`.
4. **Merge and write the report.**
   - Dedupe step 2 and step 3 (same file and cause = one finding). Drop REFUTED findings.
   - Rank: high, then medium, then low.
   - Write `docs/review/<version>-audit/REPORT.md` in Thai. One row per finding: id, severity, file:line, summary, verdict, status (fix now / gap / skip with reason).
5. **Fix once.**
   - In one batch, fix every high finding and every CONFIRMED medium.
   - Low findings: fix them now only if trivial. Otherwise add them to `docs/GAPS.md`.
   - Then rerun step 1 once and deploy once (`tests\restart-check.ps1`; ask the owner before anything that DMs or posts). Commit.
   - There is no second full audit. A fix that touches security code (guard, auth, login) gets one focused verifier agent on the diff.
6. **Owner step.** Ask the owner to run `/code-review ultra`, the independent check that covers the guard attack pass. Until it has run, an empty bypass list means "not tested", not "safe".
7. **Release.**
   - Tag the version and update `docs/VERSIONS.md` with the real numbers.
   - Update `docs/FEATURES.md`, then the artifact from FEATURES (https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy).
   - Build the clickable code map.
   - Update `docs/HANDOFF.md` and `docs/PROGRESS.md`, then push once the owner says yes.

## Rules for the agents (already in the workflow prompt)

- Read only:
  - no edits, no running the app, no network;
  - never open `.local/`, `logs/` or `~/.claude/channels/discord/.env`.
- Static analysis only:
  - describe a bypass as a concrete input;
  - never execute an attack payload (the auto-mode classifier stops attack agents, and that is correct).
- At most 8 findings per lens. Each one cites file:line and gives a concrete failure scenario.
- The verifier tries to refute each finding:
  - REFUTED when the code prevents it;
  - PLAUSIBLE when it needs conditions that can't be confirmed;
  - CONFIRMED when the failure can be traced.
