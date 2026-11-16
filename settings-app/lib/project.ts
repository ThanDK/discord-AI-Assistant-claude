// S3 projectors (ROADMAP 1.2, ADR-002 §2): what the bot's generated files must say, as pure
// functions of the settings and the folders involved. lib/store.ts writes them and is their only
// writer; tests/settings/s3.test.ts holds them to golden values.
import type { GuardPerson } from './roles/compile'
import { helperAliases, levelUnion, type ClaudeModel } from './sources/claude-code/models'
import { inputPrice } from './sources/anthropic-prices/prices'
import { MAX_SUBAGENT_ALIASES, MAX_SUBAGENT_LEVELS, SUBAGENT_ALIAS, SUBAGENT_LEVEL } from './contract/guard-shapes'

// The guard's view of one workspace (hooks/guard.ts --policy, stored at
// .local/workspaces/<id>/guard.json): the bot's home folder, the log folder its refusals go to,
// and the MCP tools allowed in that workspace on top of the guard's own list (none until W2 adds
// per-workspace MCP servers). The attachment inbox is always the plugin's own. `models`: the
// subagent models the bot may ask for, the configured bot model and cheaper ones (audit v0.5.0
// security-4); a subagent without a model uses the session's own. `memory` (ROADMAP 2.2, only once
// the app has set up the clone): the hash of <home>/repos/memory/.git/config as the app wrote it;
// the guard runs git push and gh issue there only while the file still has that hash. `configDir`
// (docs/LOCAL-RUN.md, only when set): the bot's own Claude Code folder, which holds its credentials,
// so no workspace home may overlap it. `people` (ADR-005, only when someone unlocks something): what
// each Discord id unlocks, as lib/roles/compile.ts works it out. Without a value the file is what it
// has always been. `models` and `efforts` keep only what the guard takes (lib/contract/guard-shapes.ts): one name of
// another shape would make the guard stop every tool. The models are sorted by name, the efforts stay in the order
// given (Claude Code's, lowest first).
export type GuardPolicy = { v: 1; home: string; logs: string; tools: string[]; models: string[]; memory?: { config: string }; configDir?: string; people?: Record<string, GuardPerson>; efforts?: string[] }
export function guardPolicy(home: string, logs: string, tools: string[] = [], models: string[] = [], memory?: { config: string }, configDir = '', people: Record<string, GuardPerson> = {}, efforts: string[] = []): GuardPolicy {
  const levels = guardLevels(efforts)
  return { v: 1, home, logs, tools: [...new Set(tools)].sort(), models: guardAliases([...models].sort()), ...(memory ? { memory } : {}), ...(configDir ? { configDir } : {}), ...(Object.keys(people).length ? { people } : {}), ...(levels.length ? { efforts: levels } : {}) }
}

// What the guard takes of a list of model aliases and of effort levels (hooks/guard.ts readPolicy, ADR-022 G1): each
// of its shape, once, no more than its limit, the first ones kept.
const guardAliases = (names: readonly string[]): string[] => [...new Set(names)].filter(n => SUBAGENT_ALIAS.test(n)).slice(0, MAX_SUBAGENT_ALIASES)
const guardLevels = (levels: readonly string[]): string[] => [...new Set(levels)].filter(l => SUBAGENT_LEVEL.test(l)).slice(0, MAX_SUBAGENT_LEVELS)
// The levels a subagent call may ever name: every level Claude Code lists, as the guard takes them, lowest first.
const callLevels = (list: readonly ClaudeModel[] | null): string[] => guardLevels(levelUnion(list))

// The efforts a subagent call may name: every level Claude Code lists, lowest first, up to the bot's own or up to
// the one the owner set for a /progress-record round when that is higher (the creator reopened the guard for this,
// 2026-11-14). A value that is no level Claude Code lists ('', none set: Claude Code chooses) adds nothing: nothing
// is guessed for it, and never every level. With no list from Claude Code, no level at all (the owner's decision 3
// of 2026-11-16, ADR-022). `list`: Claude Code's last list (lib/sources/claude-code/info.ts knownModels), handed in.
export function subagentEfforts(botEffort: unknown, roundEffort: unknown, list: readonly ClaudeModel[] | null): string[] {
  const levels = callLevels(list)
  const rank = (e: unknown) => (typeof e === 'string' ? levels.indexOf(e) : -1)
  return levels.slice(0, Math.max(rank(botEffort), rank(roundEffort)) + 1)
}

// The level a round's own call names (lib/progress-files.ts): the one the owner set for the round while it is one of
// the levels above, so guard.json holds it (subagentEfforts counts it); otherwise none, and Claude Code chooses. A
// level stored before Claude Code stopped listing it would be named in the call and left out of guard.json, and the
// guard would refuse the call and end every round (the S3+G1 review, finding 1).
export function roundLevel(effort: unknown, list: readonly ClaudeModel[] | null): string | null {
  return typeof effort === 'string' && callLevels(list).includes(effort) ? effort : null
}

// Who does a /progress-record round when the bot runs on `botModel` and the round's setting names `setting`
// (audit v0.5.0 security-4, ADR-018 case 5, ADR-021). The one rule for the round's settings file and agent file
// (lib/progress-files.ts), the director page (lib/progress-app.ts), the guard's policy (lib/store.ts) and the
// round's choices and their check on save (lib/settings/live-options.ts).
//   allowed  the names a subagent may be asked for: Claude Code's family aliases (its Agent tool takes an alias
//            only) that the guard takes, whose model today, by Claude Code's list, costs no more than the bot's own
//            by the price table. A bot model whose price the table does not know allows the cheapest only. With no
//            list at all, none: a subagent then runs on the bot's own model. A name is never let through on a guess.
//   runsOn   the alias the round's worker runs on: the setting when it is allowed, else the allowed alias that means
//            the bot's own model today; null when the bot does the round itself ('inherit', or no such alias).
//   capped   the setting names a model the round does not run on (dearer than the bot's, or no longer listed).
export type SubagentChoice = { allowed: string[]; runsOn: string | null; capped: boolean }
export function subagentChoice(setting: unknown, botModel: unknown, list: readonly ClaudeModel[] | null): SubagentChoice {
  const modelOf = (v: unknown) => list?.find(m => m.value === v)
  const priceOf = (v: unknown) => { const m = modelOf(v); return m ? inputPrice(m.resolved || m.value) : undefined }
  const priced = guardAliases(helperAliases(list).map(m => m.value)).filter(a => priceOf(a) !== undefined)
  const limit = priceOf(botModel) ?? Math.min(...priced.map(a => priceOf(a)!))
  const allowed = priced.filter(a => priceOf(a)! <= limit)
  if (setting === 'inherit') return { allowed, runsOn: null, capped: false }
  if (typeof setting === 'string' && allowed.includes(setting)) return { allowed, runsOn: setting, capped: false }
  const own = modelOf(botModel)?.resolved
  return { allowed, runsOn: (own && allowed.find(a => modelOf(a)?.resolved === own)) || null, capped: true }
}

// The hook commands Claude Code runs through its shell: quoted, forward slashes. The guard gets
// the policy file of the workspace whose settings.json holds the command. A character that bash,
// PowerShell or cmd would still expand inside double quotes is refused: a mangled guard.ts path
// makes bun exit 1, and with onFailure: "block" (lib/store.ts HOOKS) that stops every tool.
// --config and --no-env-file: the hooks start in the bot's folder, where the bot can write, and Bun
// reads bunfig.toml (whose preload runs first) and .env from the folder it starts in. Both flags are
// needed (measured, docs/research/hook-failure-2026-11-05.md), and a missing config file makes bun exit 1.
const SHELL_SPECIAL = /[$`"%!\r\n]/
export function hookCommands(hooksDir: string, policyFile: string): Record<'notify' | 'guard' | 'audit', string> {
  for (const p of [hooksDir, policyFile]) {
    if (SHELL_SPECIAL.test(p)) throw new Error(`hook path ${p} contains a character a shell would expand ($ \` " % !); move the folder`)
  }
  const fwd = (p: string) => p.replace(/\\/g, '/')
  const run = (file: string, args = '') => `bun --config="${fwd(hooksDir)}/bunfig.toml" --no-env-file "${fwd(hooksDir)}/${file}"${args ? ` ${args}` : ''}`
  return { notify: run('notify.ts', 'online'), guard: run('guard.ts', `--policy "${fwd(policyFile)}"`), audit: run('audit.ts') }
}
