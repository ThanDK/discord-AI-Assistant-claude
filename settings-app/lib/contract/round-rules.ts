// What a round of /progress-record needs from the bot's own rules (bot/.claude/settings.json, the lists the
// permissions page shows): the commands its steps run in the memory clone. The guard refuses a shell command
// that is in no rule, so with one of these missing a round reads and writes everything, spending its quota,
// and stops at its commit (the use audit of 2026-11-14, finding 2: the page said "ready" all the same).
//
// In one place, because three things must name the same rules: the step of the memory card that tells the
// owner to add them, the check the readiness card is drawn from, and the test that asks the real guard
// (tests/settings/progress-steps.test.ts). Pure, and in contract/ because the pages import it.

// The rules the owner adds on the permissions page (as "ask first" or "allow"), each with a command of a round
// it has to cover, typed as the steps type it.
export const ROUND_RULES = [
  { rule: 'Bash(git add:*)', command: 'git add notes/progress/status.json' },
  { rule: 'Bash(git commit:*)', command: 'git commit -m progress-0001' },
  { rule: 'Bash(git push)', command: 'git push' },
] as const
export const ROUND_RULE_NAMES: readonly string[] = ROUND_RULES.map(r => r.rule)

// Whether a rule covers a command, read as the guard reads a rule (hooks/guard.ts ruleWords and checkShell,
// which nothing of the app may import): the words of the rule are the first words of the command; with
// `:*` or ` *` at its end more words may follow, without it none.
export function ruleCovers(rule: string, command: string): boolean {
  const m = /^Bash\((.+?)(:\*| \*)?\)$/.exec(rule)
  if (!m) return false
  const words = m[1].trim().split(/\s+/)
  const cmd = command.trim().split(/\s+/).filter(Boolean)
  if (m[2] ? cmd.length < words.length : cmd.length !== words.length) return false
  return words.every((w, i) => w === cmd[i])
}

// The rules of ROUND_RULES that nothing in the given lists (allow and ask together) covers.
export const missingRoundRules = (rules: readonly string[]): string[] => ROUND_RULES.filter(need => !rules.some(r => ruleCovers(r, need.command))).map(need => need.rule)
