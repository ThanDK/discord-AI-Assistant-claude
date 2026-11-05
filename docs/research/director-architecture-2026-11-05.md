# How to let the director work, safely: options and what others do (2026-11-05)

**Status: a proposal. The owner has not decided.** Nothing here is built.

**Why it was asked:** after a day of guard fixes the owner restated the goal (VISION: a software house with Claude as director, handing off work, updating project docs on GitHub, using subagents and specialists) and asked what real users do, and which way is best and safe, before more work.

## What the real guard says today

Asked directly on 2026-11-05 with the bot's own hook arguments (`GUARD_NO_LOG=1`, nothing ran).

| Director task | Today | Why |
|---|---|---|
| Talk, reply, attach, web search | yes | |
| Read and write in its folder, including anything cloned into `bot/repos/` | yes | outside `progress/` and `data/` a write needs Allow |
| Built-in subagents | yes | |
| Read outside its folder | no | on purpose |
| Any git command from the session's folder | no | `cd` and `git -C` are refused, so the session never reaches `bot/repos/` |
| commit, push, `gh pr create` in a project repo | no | |
| Hand off through `memory` (ROADMAP 2.2) | no | repo and token missing, and the same `cd` problem: **the route built in 2.2 cannot run on a real session** |
| `Skill` | no | refused since 1.2 |
| MCP tools (image, Blender, GitHub) | no | the policy's `tools` list is always empty (`writeGuardPolicy`), with no setting |
| Custom subagents | no | built-in types only |
| `CronCreate`, `SendMessage`, `claude -p` | no | |

The cause of "fixing the guard all day": on native Windows the guard is the main wall, and most of it reads shell strings. Each new capability needs new parsing, and each parser has new holes.

## What others do

| Source | What it does |
|---|---|
| [Meta, Agents Rule of Two](https://simonw.substack.com/p/new-prompt-injection-papers-agents) | Prompt injection is unsolved and filtering is not reliable. In one session an agent should hold at most two of: untrusted input, sensitive access, changing state or communicating out. All three need a human in the loop |
| [GitHub Copilot cloud agent](https://docs.github.com/en/copilot/concepts/agents/cloud-agent/risks-and-mitigations) | Runs apart from the user's PC. Pushes to one `copilot/` branch only, opens draft PRs, cannot approve or merge, and the requester cannot approve. Only people with write access can trigger it. Firewall on by default |
| [Claude Code sandboxing](https://code.claude.com/docs/en/sandboxing) | OS-level limits on Bash and what it starts (macOS, Linux, WSL2; native Windows runs unsandboxed). Read, Edit, WebFetch, hooks and MCP servers stay outside it. Recommends running the whole process in a container or VM. Auto-allow removes most prompts for sandboxed commands |
| [Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web), [routines](https://code.claude.com/docs/en/routines) | An isolated VM per session. GitHub credentials never enter the VM. Pushes to `claude/` branches unless the prompt names another. Startable with `claude --cloud "task"` (present in our 2.1.302) or a routine's `/fire` token, whose payload is marked untrusted. Draws on the subscription; research preview |
| [Claude Code security](https://code.claude.com/docs/en/security) | For untrusted content: VMs, the sandbox, or a dev container |
| [Claude Code channels](https://code.claude.com/docs/en/channels-reference) | Gate on the sender, not the room. An ungated channel is an injection vector. Anyone who can reply can approve tool use if relay is on |
| [OpenClaw security](https://docs.openclaw.ai/gateway/security) | One trust boundary per gateway, ideally one OS user, host or VPS each. Tool sandbox in Docker or Podman. For agents reading untrusted content, deny `gateway`, `cron`, `sessions_spawn`, `sessions_send`. Use a read-only reader agent. Exec approvals and content guardrails are not isolation |
| Community bots ([claude-code-discord](https://github.com/zebbern/claude-code-discord), [Loop](https://pkg.go.dev/github.com/radutopala/loop), [ClaudeClaw](https://ca.unraid.net/de/apps/claudeclaw-0k7qhfg19hpsa8)) | Docker containers, often one per agent. Loop's docs flag a policy risk in driving Claude Code from bot commands on a subscription token |
| [GitHub MCP server](https://github.com/github/github-mcp-server) | Official. `--read-only`, `--toolsets` and `--tools` limit what it offers. Runs locally as a binary (`v2.1.0` on Windows is too new for the 14-day rule today). Its lockdown mode is best effort and not an authorization boundary |

**The pattern:** limit the damage with walls the system enforces (a separate machine or VM, a narrow token, a PR a person reviews), and treat filters as a second layer. None of the official sources read recommends reading commands as the main wall. **Not found:** long first-hand reports from people running such a bot, so the community row is weak evidence.

## Checked on this PC and account

- Branch protection and rulesets on our private repos: `gh api` answers "Upgrade to GitHub Pro or make this repository public" for `NEJGameStudio/prototype-game` and `ThanDK/discord-AI-Assistant-claude`. **On our free plan, GitHub itself cannot stop a push to `main`.**
- `ThanDK/memory` does not exist yet. WSL and Docker are not installed. `HypervisorPresent` is true, so WSL2 should be possible (not tried).
- `claude --cloud` exists on 2.1.302.

## Options

| | A. More guard rules | B. Whole bot in WSL2 or Docker | C. A separate machine or VPS | D. Thin director, typed tools, isolated workers |
|---|---|---|---|---|
| Do others do it | not as the main wall | yes, common | yes, common | yes: the Copilot and Claude cloud shape |
| If the bot is fooled | whatever the guard missed, on the owner's Windows account | only that environment | only that machine | what its few tools allow, and a person reviews it |
| New capability needs | a guard change each time | little guard work | little guard work | a tool name in a setting, after vetting |
| Runs shell itself | a narrow set | yes | yes | no; workers do |
| Work to get there | none now, then forever | rework of start, stop and state, a new login, plugin state | the same, plus hardware or money | small for Phase 1 |

**Recommended: D, with B kept for later if the director must run scripts itself.**

## Proposal D

```
people in Discord (allowlist, rooms by /on)
        |
   DIRECTOR on this PC: no shell, no secrets it can read
        |  typed tools only: Discord, GitHub MCP, built-in subagents
        |
        +-- a PR on the project repo --> a person reviews and merges
        +-- an Issue in memory --> dev's own Claude Code (/director-inbox), for Blender and PC work
        +-- later: a cloud session (--cloud or a routine) --> a claude/ branch and a PR
```

Rule of Two: the director reads untrusted text and can reach private repos, so whatever leaves goes through a person: Allow for web and first-time writes, review for PRs.

The guard shrinks to a list of allowed tools plus hard limits: secrets, the bot's own controls, writes outside its folder, the internal network, and no write tool aimed at the default branch. That last one reads a typed `branch` field, not a shell string. `onFailure`, the Bun flags and `guard-check` from `af0604d` stay. Adding a capability becomes one more vetted tool name in a setting.

### Phase 1 (free)

**The owner, about 10 minutes:** create `ThanDK/memory`, create a fine-grained token for `prototype-game` and `memory` (Contents, Issues, Pull requests), and enter it through a local script.

**Claude, in one batch:**
1. Vet and pin `github-mcp-server` (a version at least 14 days old), with its tools limited to reading, Issues, creating branches and files, and creating PRs. No merge or delete tools.
2. Wire the policy's `tools` list to a setting, add the default-branch rule to the guard, and turn the bot's Bash off.
3. Put commands as plain text in the bot's instructions: summarise, update a document, hand off to a dev. Slash commands cannot reach Claude through the plugin.
4. Turn the table above into a standing test of what the director must be able to do.
5. One deploy and one bot restart, which DMs the owners; ask first.

**Done when, from Discord:** the bot summarises a repo, opens a PR with a document change, opens an Issue that a dev picks up with `/director-inbox`, and cannot touch `main`.

### Later

- **Phase 2:** cloud workers for docs and code; custom subagents and vetted MCP per workspace (a list in a setting); `Skill` limited to the bot's own config folder.
- **Phase 3, only if needed:** WSL2 with the sandbox, so the director can run scripts itself.
- **If a server-side wall is wanted:** GitHub Pro or Team (paid), or a machine account with read access that works from a fork and opens PRs (free, GitHub allows one machine account; not tried on a private org repo).

## Open points

- GitHub MCP with a fine-grained token on an org repo, and alongside `--channels`, is untested here. The README mentions fine-grained tokens only for one feature.
- Cloud sessions and routines are research previews and use the subscription's limits (routines: about 100 scheduled runs and 100 API fires an hour per account; from a page summary, unverified).
- [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance): subscriptions are for ordinary use, and third parties may not route requests through subscription credentials for users. Several people using one bot on one subscription is not addressed. Ask Anthropic Support (open since the v0.5.6 summary).
- The Allow button reaches everyone on the DM allowlist, so that list stays small.
- Once this is built, ADR-003's git route (`lib/memory.ts`, the guard's git rules) is unused. Remove it only after Phase 1 works.
