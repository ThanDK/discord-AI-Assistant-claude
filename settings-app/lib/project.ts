// S3 projectors (ROADMAP 1.2, ADR-002 §2): what the bot's generated files must say, as pure
// functions of the settings and the folders involved. lib/store.ts writes them and is their only
// writer; tests/settings/s3.test.ts holds them to golden values.
import type { GuardPerson } from './roles/compile'
import type { ClaudeModel } from './claude-models'
import { GUARD_MODELS, inputPrice } from './contract/models'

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
// has always been.
export type GuardPolicy = { v: 1; home: string; logs: string; tools: string[]; models: string[]; memory?: { config: string }; configDir?: string; people?: Record<string, GuardPerson>; efforts?: string[] }
export function guardPolicy(home: string, logs: string, tools: string[] = [], models: string[] = [], memory?: { config: string }, configDir = '', people: Record<string, GuardPerson> = {}, efforts: string[] = []): GuardPolicy {
  return { v: 1, home, logs, tools: [...new Set(tools)].sort(), models: [...new Set(models)].sort(), ...(memory ? { memory } : {}), ...(configDir ? { configDir } : {}), ...(Object.keys(people).length ? { people } : {}), ...(efforts.length ? { efforts: EFFORT_ORDER.filter(e => efforts.includes(e)) } : {}) }
}

// Lowest first (settings schema bot.ts EFFORTS). The efforts a subagent call may name: every level up to
// the bot's own, or up to the one the owner set for a /progress-record round when that is higher (the
// creator reopened the guard for this, 2026-11-14). A value that is no level counts as the default, never
// as every level.
const EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max']
export function subagentEfforts(botEffort: unknown, roundEffort: unknown): string[] {
  const rank = (e: unknown) => (typeof e === 'string' ? EFFORT_ORDER.indexOf(e) : -1)
  const bot = rank(botEffort) < 0 ? EFFORT_ORDER.indexOf('medium') : rank(botEffort)
  return EFFORT_ORDER.slice(0, Math.max(bot, rank(roundEffort)) + 1)
}

// The models a subagent may use when the bot runs on `model` (audit v0.5.0 security-4), ADR-021: the guard's names
// (it takes no other, and Claude Code's Agent tool takes an alias only) whose model today, by Claude Code's list,
// costs no more than the bot's own by the price table. A bot model whose price the table does not know allows the
// cheapest only. With no list at all, none: a subagent then runs on the bot's own model. A name is never let
// through on a guess. `list`: Claude Code's last list (lib/claude-models.ts knownModels), handed in, so this file
// stays free of files.
export function subagentModels(model: unknown, list: ClaudeModel[] | null): string[] {
  if (!list) return []
  const priceOf = (v: unknown) => { const m = list.find(x => x.value === v); return m ? inputPrice(m.resolved || m.value) : undefined }
  const usable = GUARD_MODELS.filter(a => priceOf(a) !== undefined)
  if (!usable.length) return []
  const cap = priceOf(model)
  const limit = cap ?? Math.min(...usable.map(a => priceOf(a)!))
  return usable.filter(a => priceOf(a)! <= limit)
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
