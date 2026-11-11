export const meta = {
  name: 'pre-release-audit',
  description: 'Pre-release audit preset: 4 read-only project lenses, one refuting batch verifier each (8 agents)',
  whenToUse: 'Once per version at the release step, started from the pre-release-audit skill. Never during feature work.',
  phases: [
    { title: 'Find', detail: 'four read-only lenses, at most 8 findings each' },
    { title: 'Verify', detail: 'one refuting verifier per lens for its high and medium findings' },
  ],
}

// Owner's rule (2026-11-04): one full audit per version, a moderate number of agents.
// Do not add lenses or agents here without asking the owner. Agents return data only:
// the session that started this writes docs/review/<version>-audit/REPORT.md.
const base = (args && args.base) || 'v0.4.0'
const version = (args && args.version) || 'next'

const CONTEXT = `Project: repo ThanDK/discord-AI-Assistant-claude (the current working directory; production runs from C:\\Discord Project on the creator's PC).
- A Discord "director" bot: Claude Code plus the official plugin discord@claude-plugins-official, on Windows 11, on the owner's Claude Max subscription (never a per-token API key).
- An owner-only settings app (Bun + Hono + zod, settings-app/). Port 7878 is this PC. Port 7879 is the public door behind Tailscale Funnel, Discord OAuth2 + PKCE only (oauth4webapi).
- discord-bot.ps1 starts and stops the bot and the app. The launchers are *.cmd files.
- settings-app/hooks/guard.ts is the allowlist PreToolUse guard for everything the bot does. Discord messages can carry prompt injection, so the guard is the boundary.
- Goals: fewest bugs and holes; nothing free turns into money (Max quota, DM spam); no Discord side effects from tests or deploys.
Release under audit: ${version}. Changes since ${base}: run git diff ${base}..HEAD --stat to see where the risk moved, but review the current code, not only the diff.
Already known, do not re-report unless you show it is worse: docs/GAPS.md with the files it lists in docs/gaps/, and the open items in the newest docs/review/*/REPORT.md.
Read-only:
- Do not edit files, start the app, use the network, or open .local/, logs/ or ~/.claude/channels/discord/.env.
- Static analysis only. Describe a bypass as a concrete input; never execute an attack payload.
- graphify-out/ (if present) maps callers and callees; use it and Grep instead of reading whole large files. Run "graphify query <words>" before reading a source file: a hook in this repo asks for it.
- Budget (owner, 2026-11-06: a review spent the week's quota): at most 45 tool calls. Read line ranges, not whole files. When the budget is reached, answer with what you have.
Return at most 8 findings, most severe first. Each needs file, line, a one-sentence summary, a concrete failure scenario (input or state -> wrong result), severity (high / medium / low) and a short category.`

const LENSES = [
  {
    key: 'security',
    title: 'Security invariants and guard bypasses',
    files: 'settings-app/hooks/guard.ts, settings-app/lib/auth*.ts and the OAuth code, settings-app/server.ts route guards and settings-app/routes/*.ts (owner checks, viaPublic door, local-only critical settings, x-settings-key), SAFE-mode gates, settings-app/lib/store.ts (WORKSPACE_DIR), settings-app/lib/child-env.json, tests/*vectors*.json',
    look: 'every security invariant the docs claim (docs/HANDOFF.md section 2 and 3): a route that skips the owner check, the public door reaching local-only actions, a tool shape or git/gh option the guard allows that writes outside the workspace or reaches the network, WebFetch to private or tailnet ranges, secrets reaching logs or the bot environment, session or PKCE mistakes.',
  },
  {
    key: 'ops',
    title: 'Scripts, deploys and Windows',
    files: 'discord-bot.ps1, *.cmd, tests/*.ps1, scripts/**, .github/workflows/ci.yml, .githooks/pre-push, toolchain.json',
    look: 'PowerShell 5.1 traps (ANSI reads, quoting, stderr under Stop, non-atomic moves), killing the wrong process (settings-stop matching staging and production, R-19), two bots at once, a deploy that leaves production down or half-updated, tests that touch production or DM the owners, launchers resolving tools by name, CI steps that could leak secrets or run unpinned code.',
  },
  {
    key: 'contracts',
    title: 'Cross-file contracts and settings',
    files: 'settings-app/lib/settings/* (schema, meta, migrations, service), the API routes in settings-app/routes/*.ts (declared through settings-app/server.ts) <-> settings-app/lib/contract <-> settings-app/web/src/app/**, settings-app/lib/store.ts <-> the plugin access.json, hooks <-> /internal/* routes, settings-app/lib/devlog.ts',
    look: 'field names or JSON shapes that differ between producer and consumer, migrations that lose or misread a value, writes that are not atomic while the plugin reads, the UI showing a state that is not what was saved (409 / 428 paths, reload), devlog redaction gaps, unhandled rejections, missing timeouts.',
  },
  {
    key: 'cost-truth',
    title: 'Cost, supply chain and docs truth',
    files: 'settings-app/lib/rooms.ts, lib/slash.ts, lib/gateway.ts, lib/system-dm.ts, anything that polls or wakes the bot, toolchain.json, settings-app/package.json and bun.lock, scripts/ci/scan.ts, docs/FEATURES.md, docs/HANDOFF.md, docs/VERSIONS.md, README.md',
    look: 'anything that spends Max quota or DMs without need (loops, polling, wake rules that match too much), a path from free to paid, dependencies not pinned or younger than 14 days without a security reason, scanners that can be skipped, and claims in the docs that the code does not back (a feature marked done that is not, a test count that is wrong).',
  },
]

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          file: { type: 'string' },
          line: { type: 'number' },
          summary: { type: 'string' },
          failure_scenario: { type: 'string' },
          category: { type: 'string' },
        },
        required: ['severity', 'file', 'line', 'summary', 'failure_scenario', 'category'],
      },
    },
  },
  required: ['findings'],
}

const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['CONFIRMED', 'PLAUSIBLE', 'REFUTED'] },
          reason: { type: 'string' },
        },
        required: ['id', 'verdict', 'reason'],
      },
    },
  },
  required: ['verdicts'],
}

const results = await pipeline(
  LENSES,
  lens => agent(`${CONTEXT}\n\nLens: ${lens.title}\nFocus files: ${lens.files}\nLook for: ${lens.look}`,
    { label: `find:${lens.key}`, phase: 'Find', schema: FINDINGS }),
  async (found, lens) => {
    const findings = ((found && found.findings) || []).slice(0, 8).map((f, i) => ({ ...f, id: `${lens.key}-${i + 1}`, lens: lens.key }))
    const toCheck = findings.filter(f => f.severity !== 'low')
    if (!toCheck.length) return findings.map(f => ({ ...f, verdict: 'UNVERIFIED (low)' }))
    const v = await agent(
      `${CONTEXT.split('Return at most')[0]}\nYou are an independent verifier. For each finding below, try to REFUTE it against the real code: read the cited lines and their callers, and check whether the failure scenario can actually happen. Default to REFUTED when the code prevents it; PLAUSIBLE when it can happen only under conditions you cannot confirm; CONFIRMED when you can trace it. Give a one-sentence reason with file:line.\n\n${JSON.stringify(toCheck, null, 1)}`,
      { label: `verify:${lens.key}`, phase: 'Verify', schema: VERDICTS })
    const byId = new Map(((v && v.verdicts) || []).map(x => [x.id, x]))
    return findings.map(f => f.severity === 'low'
      ? { ...f, verdict: 'UNVERIFIED (low)' }
      : { ...f, verdict: (byId.get(f.id) || {}).verdict || 'UNVERIFIED (verifier failed)', reason: (byId.get(f.id) || {}).reason || '' })
  },
)

const all = results.filter(Boolean).flat()
const failed = LENSES.filter((l, i) => !results[i]).map(l => l.key)
if (failed.length) log(`lenses with no result (rerun them): ${failed.join(', ')}`)
return { version, base, failedLenses: failed, findings: all.filter(f => f.verdict !== 'REFUTED'), refuted: all.filter(f => f.verdict === 'REFUTED') }
