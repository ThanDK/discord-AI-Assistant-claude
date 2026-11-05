# VISION: Discord super director (from the owner, 2026-11-04)

## The goal, in the owner's words

> "ตัวกลาง discord ai agent super director and can do almost anything like order other ai one dev b a to hand off work document find analysis audit etc and more"

**A Discord AI agent that acts as the central super director.** It can do almost anything:
- order the other AIs (the Claude Code sessions of dev A and dev B);
- hand off work;
- write documents;
- search and analyse;
- audit;
- and more.

Every phase and feature should move toward this goal, built on this project's existing rules: security, cost and working style ([HANDOFF.md](HANDOFF.md) §2, skill `coordinator-working-style`).

## Confirmed by the owner (2026-11-04)

> "ถูกต้อง … ต้องเข้าถึง mcp และ tools ได้ เอกสาร artifact หรือ ความจำจะ push ลง repo ที่ชื่อ memory … หาก dev ต้องการ สั่งงานผ่าน director จะตรวจสอบและส่งงานต่อ เช่น ทำ blender หรือ code ต่อ และส่งรูปกลับมา … software house with director of ai claude"

The model is **a software house whose director is Claude**:
- **Director:** the Discord bot on the owner's PC, on the Claude Max subscription.
- **Workers:** the Claude Code sessions of dev A and dev B on their own PCs.
- **Owners:** approve risky actions.

Requirements for the director commands (next stage after v0.5):

1. **Uses MCP servers and tools.**
   - Each MCP server is vetted like any dependency, then enabled per workspace (ADR-002 W1/W2).
   - The guard's tool allowlist (audit R-8, S3) must land first, so a new MCP tool is blocked until it is explicitly allowed.
2. **Pushes documents, artifacts and memory to a separate GitHub repo named `memory`.** It is the studio's long-term knowledge, not this control-panel repo. Constraints:
   - a fine-grained token scoped to that one repo (contents write), entered by the owner through a local setup script;
   - the token is never in the bot's environment beyond the git credential path (not true yet: since ROADMAP 2.2 it is in the bot's environment with the known ways out closed; see ROADMAP "Decisions to review" and GAPS, and the creator decides whether that is acceptable);
   - the guard allows `git push` only to that repo;
   - the memory repo gets its own secret scanning (gitleaks), like `scripts/ci/scan.ts`.
3. **Directs the dev sessions.** It hands off work, asks for and collects reports, and relays requests between devs. Example flow:
   1. A dev asks the director in Discord to continue a Blender task or code task.
   2. The director checks it (role, conflicts, current task state) and dispatches it to the right worker.
   3. The worker does the work.
   4. The results, including images such as renders or screenshots, come back to Discord and the memory repo.
   - The plugin limits attachments to 25 MiB and 10 files per reply.
   - How the director talks to workers securely is open and needs an ADR (GitHub Issues in `memory` as the task queue, a Discord channel per worker, or the tailnet).

### The admin app must support the director (owner, 2026-11-04)

> "rework ui ให้รองรับ … แชท director จะมาแสดงที่ไหน … สลับ session … สลับ รหัส claude ได้ง่ายๆ ผ่าน app … ตั้งค่า director เชิงลึก หรือ mcp ที่ต้องการ"

| Page in the app | What it does | Feasibility notes | Phase |
|---|---|---|---|
| **Director activity** | Read-only view of what the director is doing: recent turns, tool calls, approvals, reports | Data comes from the bot's transcript (`~/.claude/projects/<bot folder>/*.jsonl`, an internal format, so it needs a parser self-test) and the audit log. Chat with the director stays in Discord. | C1 (usage) + new |
| **Workspaces** | Switch the director's main session (coordinator ↔ Blender …), resume or fresh start | Already designed | W1/W2 |
| **Claude account** | Show which account and plan the bot uses; switch accounts easily | Login is browser OAuth, so it always happens on this PC by the owner, and the app never sees credentials. Design: one `CLAUDE_CONFIG_DIR` per account profile, each logged in once locally; the app picks the profile at the next bot start. The plugin and the channel state must exist in each profile (to verify). | new ADR |
| **Director settings (in depth)** | Who may command the director, routing rules A/B, model/effort per task kind, approval rules, budgets | Extends the S1 schema: new groups in `lib/settings/schema/` | S1 schema + C1–C3 |
| **MCP catalog** | Vetted MCP list; enable per workspace on the director; for work that runs on a dev PC (e.g. Blender), the director hands that worker the install/setup instructions | MCP runs on the machine where the tool is: Blender MCP on the PC that runs Blender. Every MCP is vetted and blocked by the guard until allowed (R-8). | W1/W2 + S3 |
| **Workers** | Status of dev A and dev B sessions, their current task, last report | Depends on the worker channel ADR | ADR-003 |

## Reference sketch (not binding)

The owner also shared a sketch drafted by another AI (ChatGPT). The owner said not to hold to it closely ("บอทตัวอื่นทำ อย่ายึดมาก"). Use it for vocabulary and shape only. **Its "Claude API + Agent SDK" backend in particular is not the plan** (see below).

```
            ┌──────────── Discord Director Interface ────────────┐
            │   มือถือ / PC / คำสั่ง / Approval / Reports          │
            └──────────────────────────┬──────────────────────────┘
                                       ▼
            ┌──────────────── Director Backend ──────────────────┐
            │   (picture: "Claude API + Agent SDK")                │
            │   Planner · Context Manager · MCP · Dispatcher ·     │
            │   Conflict Checker                                   │
            └──────────────────────────┬──────────────────────────┘
                          Secure Worker Communication
          ┌───────────────────────────┴───────────────────────────┐
   Machine A (Online)                                      Machine B (Online)
   Claude Code Session A                                   Claude Code Session B
   Local Worker A: MCP · Blender · Roblox · Git            Local Worker B: MCP · Blender · Roblox · Git
          └───────────────────────────┬───────────────────────────┘
            ┌──── Shared Knowledge & Project Database ─────────────┐
            │ Documents · Skills · Task State · Handoff · Git ·     │
            │ Asset Registry                                        │
            └──────────────────────────────────────────────────────┘
   "เพราะ Worker เป็นตัวแทนที่อยู่บนเครื่องของ Developer แต่ละคน"
```

## ⚠️ Decision needed before building the backend: API billing

**"Claude API + Agent SDK" is paid per token** (Console API key). It is NOT covered by the Claude Max subscription. The owner has already said API billing is dangerous ("ถ้าเป็นแบบ api ค่อนข้างอันตรายเสียเงิน").

**Recommendation:** keep the Director Backend on **Claude Code + the official Discord channel plugin**, running on the Claude Max subscription. This is how it works today: no API key is set (`claude auth status` still prints "Claude Pro account"; that label is unverified, and the owner confirms Max with `/status`). Build the Planner, Context Manager, Dispatcher and Conflict Checker inside Claude Code as:
- skills and slash commands (`/progress-record`, `/progress-next`, `/conflicts`);
- MCP tools;
- hooks.

Claude Code already provides MCP, the context/session management, and permissions, plus the guard we built.

**If the API is ever used** (e.g. a small always-on dispatcher), it needs:
- a separate API key used only by that component;
- a hard monthly spend limit in the Console;
- the cheapest model that works;
- per-request token caps;
- an owner decision recorded in an ADR first.

## Mapping to this repo (2026-11-04)

| Part of the picture | What exists now | Planned | Gap / note |
|---|---|---|---|
| **Discord Director Interface** (phone, PC, commands, approval, reports) | Discord bot ClaudeAI; approvals = the plugin's Allow/Deny DM buttons; settings app reachable from the phone through Tailscale Funnel with Login with Discord | Reports and the `/` commands | Approval buttons go to everyone in the DM allowlist (plugin limit #6535); audit D-1 |
| **Director Backend** | Claude Code session (the bot) on the owner's PC, Claude Max subscription, guard hook, audit log | Planner = `/progress-next`; Context Manager = session/idle-reset/handoff files (ADR-002 C3); MCP = vetted MCP per workspace (ADR-002 W1/W2); Dispatcher; Conflict Checker = `/conflicts` | None of the commands built yet. The coordinator moves out of the repo after W2 |
| **Secure Worker Communication** | — | Options (ADR needed): (a) GitHub Issues/PRs as the task queue: async, audited, free; (b) Tailscale tailnet: workers join the tailnet, tailnet ACLs allow only director↔worker ports, Tailscale identity instead of passwords; (c) Discord channels per worker | One bot token can't safely run two gateway connections, so workers should not share the Discord bot. Never expose a worker port to the internet (no Funnel on dev machines) |
| **Machine A / B: Claude Code Session + Local Worker** (MCP, Blender, Roblox, Git) | Outside this repo; same Claude account as the director (shared quota) | A worker package/skill set the director generates (handoff, skills, task state). Workers only accept tasks from the director's identity; risky actions still need the dev's local approval | Dev machines are not under this repo's control; Blender/Roblox MCP must be vetted like any dependency (`execute_blender_code` = arbitrary code → off by default) |
| **Shared Knowledge & Project Database** (Documents, Skills, Task State, Handoff, Git, Asset Registry) | Pattern proven in this repo: HANDOFF.md + skills + docs/research + Graphify; test game repo NEJGameStudio/prototype-game (not cloned yet) | Docs (Project Bible, GDD, specs) in the game repo; Task State in GitHub Issues/Projects (free); Asset Registry = manifest in the repo (+ Git LFS if needed) | The director clones only into its workspace `repos/`, with a read-only, repo-scoped GitHub token |

## Principles that follow

1. **No surprise bills.** Subscription first. Any API use needs an ADR, a spend limit and caps. There is no extra usage to switch off: the owner's Max plan has no such option, so a spent quota just waits for the reset (owner, 2026-11-04).
2. **The director coordinates; workers build.** The director stays read-mostly. Changes to the game repo go through PRs, never direct pushes from a Discord-steered session.
3. **Workers trust only the director.** Communication must be authenticated (Tailscale identity or GitHub), never an open port. Every task and result is logged.
4. **One source of truth per kind of knowledge:** docs in the repo, tasks in Issues/Projects, assets in the registry. The director writes summaries and handoffs, not private copies that drift.
5. **Automation is free and safe by default.** CI and scanning on free tiers with spending blocked, no self-hosted runners on production or dev machines, no secrets in repos (see [DEVOPS.md](DEVOPS.md)).
6. **Shared quota is a shared budget.** Model and effort caps, budgets and idle-reset (ADR-002 C1–C3) protect the devs' own Claude usage from the director.
