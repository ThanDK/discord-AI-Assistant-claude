# OpenClaw: should the director use it? (2026-11-04, owner asked)

**Conclusion: do not adopt it as the director now.** Borrow its ideas inside the official stack (Claude Code + official channel plugins), which stays on the owner's Claude Max subscription. Re-open the question only if every condition at the end holds.

## What it is

- A self-hosted gateway that connects many chat apps (Discord, Telegram, WhatsApp, Slack, Signal, WebChat …) to AI agents.
- Features: multi-agent routing (`agents.list`, `bindings`), skills from the ClawHub marketplace, memory, cron and browser control.
- Windows: an install script exists, but guides recommend WSL2.
- Discord multi-agent: one bot application and token per agent, or channels used as separate agent sessions.

## Why not now (against the project's hard rules)

| Rule | Finding | Confidence |
|---|---|---|
| Free stays free; the owner said per-token API billing is dangerous | Secondary sources agree that Anthropic stopped allowing consumer-subscription OAuth tokens in third-party tools: enforcement began January 2026, a docs clarification followed on Feb 19, 2026, and full enforcement was reported for Apr 4, 2026. OpenClaw with Claude would then need an API key, which is billed per token. Our stack is Anthropic's own Claude Code with the official Discord plugin, which runs on the subscription. | Medium: secondary sources only. **Check Anthropic's current terms before any decision.** |
| Vetted, pinned dependencies; ready-made but safe | Many 2026 advisories (gateway RCE, command injection, auth bypass; reportedly patched by 2026.2.x). ClawHub had hundreds of malicious skills (estimates from 341 to more than 1,400), including infostealers. | Medium: the counts differ between sources |
| Don't hand-write security, keep one trust model | Running OpenClaw beside our director means two gateways, two permission models and a bigger attack surface. Replacing ours throws away the v0.5 hardening (guard, approvals, owner-only panel, Funnel login, audits). | — |

## Conveniences to get inside the official stack instead

| Convenience people want from OpenClaw | Official / in-plan equivalent |
|---|---|
| Talk to the director from more apps | Official channel plugins in `claude-plugins-official` (check which exist and vet each) |
| Scheduled jobs (daily report, progress digest) | Claude Code scheduled tasks/routines, or a settings-app scheduler (ROADMAP C-phases) |
| Memory | The `memory` GitHub repo (VISION) + skills + HANDOFF pattern |
| Multi-agent (dev A/B) | Worker sessions (ADR-003): GitHub Issues queue / Discord channel per worker / tailnet |
| Browser automation, tools | MCP catalog per workspace, vetted (W1/W2), guard allowlist (S3) |
| Web chat | Director activity page (read-only) + Discord |

## Re-open only if all hold

1. Anthropic's primary terms show an allowed way to run it that is **not** per-token, or the owner accepts API billing with a hard spend cap written in an ADR.
2. No ClawHub skills, only skills we write and review. Exact pinned version, OSV/advisory check, at least 14 days old unless it is a security fix.
3. Runs isolated (WSL2/VM), no port exposed to the internet, its own Discord bot token, and never the director's token.

## Sources (secondary unless noted)

- [Anthropic Bans Claude Subscription OAuth in Third-Party Apps (WinBuzzer)](https://winbuzzer.com/2026/02/19/anthropic-bans-claude-subscription-oauth-in-third-party-apps-xcxwbn/)
- [Can You Use a Claude Subscription with OpenClaw? (PC Build Advisor)](https://www.pcbuildadvisor.com/can-you-use-a-claude-subscription-with-openclaw-heres-what-anthropic-actually-says/)
- [OpenClaw Anthropic subscription ban (BetterClaw)](https://www.betterclaw.io/blog/openclaw-anthropic-subscription-ban)
- [So your Claude OAuth got banned (AussieClaw)](https://aussieclaw.pages.dev/blog/so-your-claude-oauth-got-banned)
- [OpenClaw provider docs: anthropic (npm mirror, 2026.2.x)](https://cdn.jsdelivr.net/npm/openclaw1@2026.2.1/docs/providers/anthropic.md)
- [OpenClaw Security Guide: CVE-2026-25253, malicious skills (Bitdoze)](https://www.bitdoze.com/openclaw-security-guide/)
- [Known Vulnerabilities (clawdocs.org)](https://clawdocs.org/security/known-vulnerabilities)
- [OpenClaw Security Report: January 2026 (InsiderLLM)](https://insiderllm.com/guides/openclaw-security-report-january-2026/)
- [OpenClaw security 2026 (BetterClaw)](https://betterclaw.io/blog/openclaw-security-2026)
- [OpenClaw docs (official)](https://docs.openclaw.ai/)
- [Multi-agent setup guide (stack-junkie)](https://www.stack-junkie.com/blog/openclaw-multi-agent-setup-guide)
