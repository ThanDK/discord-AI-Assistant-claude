// The guard's rule catalog (docs/ADR-005-roles-and-angular-web.md). Every refusal a role can unlock
// has a name here, and roles pick them by group. guard.ts only imports the RuleId type from this file,
// so at run time it still imports nothing beyond node: modules; the settings app uses the values.
// tests/settings/guard-roles.test.ts holds guard.ts and this list to each other.
//
// `critical` means the group is as strong as Admin: the guard can no longer tell what a call reaches,
// or the call can rewrite the files that say who holds which rights. files.write is one too: a role
// that writes anywhere can plant a shell profile or a git config that runs a program later. A folder
// list in the role is the narrow way to give either files right.
export const GUARD_GROUPS = {
  'files.read': { risk: 'high', rules: ['read.outside'] },
  'files.write': { risk: 'critical', rules: ['write.outside'] },
  'files.protected': { risk: 'critical', rules: ['read.protected', 'read.climb', 'write.protected', 'path.odd'] },
  'discord.attach': { risk: 'high', rules: ['attach.outside'] },
  'web.private': { risk: 'high', rules: ['web.private'] },
  agents: { risk: 'medium', rules: ['agents.option', 'agents.background', 'agents.type', 'agents.model'] },
  'tools.other': { risk: 'high', rules: ['tools.unknown'] },
  'git.projects': { risk: 'high', rules: ['git.projects'] },
  'gh.projects': { risk: 'high', rules: ['gh.projects'] },
  'shell.any': { risk: 'critical', rules: ['shell.any', 'agents.mode'] },
} as const

export type GroupId = keyof typeof GUARD_GROUPS
export type RuleId = (typeof GUARD_GROUPS)[GroupId]['rules'][number]

export const GROUP_IDS = Object.keys(GUARD_GROUPS) as GroupId[]
export const RULE_IDS = GROUP_IDS.flatMap(g => [...GUARD_GROUPS[g].rules]) as RuleId[]
