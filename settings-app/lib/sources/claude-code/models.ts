// What Claude Code says of its models and of its advisor, and the questions the app asks of that (docs/ADR-021,
// docs/ADR-022 stage S3). This folder is the one place a Claude Code name or rule is written (rule R2 of
// docs/review/architecture-2026-11-16/PLAN.md): the list itself is never written here, it is what Claude Code
// answered (`discord-bot.ps1 claude-info`, kept by ./info.ts). Pure: no file, no environment.

// One model as the app keeps it from Claude Code's answer (the initialize answer's `models`, the list `/model`
// shows; Agent SDK reference, type ModelInfo, code.claude.com/docs/en/agent-sdk/typescript, read 2026-11-16).
export type ClaudeModel = {
  value: string // what --model takes: an alias ("opus"), "default", or a full id ("claude-fable-5-2")
  resolved: string // the model it means today ("claude-opus-5-5"), or '' when Claude Code did not say
  name: string // Claude Code's own name for it ("Opus 5.5")
  about: string // Claude Code's own line about it
  effort: boolean // it takes an effort level
  levels: string[] // the levels it takes, lowest first, as Claude Code orders them
}

// One rule for a model's name and one for an effort's, here, in discord-bot.ps1 ($ModelNameRule, $EffortNameRule)
// and in the schema of the bot's settings: tests/settings/models.test.ts holds the script's to these. Letters,
// digits and . _ - [ ] (a context tag such as "opus[1m]"), nothing a command line could read another way.
export const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._[\]-]{0,79}$/
export const EFFORT_NAME = /^[a-z]{2,12}$/

// Claude Code's documented value for "no model of my own": "default", a special value that "clears any model
// override and reverts to the runtime default for your account", not itself an alias
// (code.claude.com/docs/en/model-config, read 2026-11-16). Claude Code lists it as "Default (recommended)". A new
// PC's bot starts on it (the owner's decision 1 of 2026-11-16, ADR-022, the owner's decisions, item 5).
export const DEFAULT_MODEL = 'default'

// The model the pages state a cost against: the one Claude Code calls "sonnet" (an alias of
// code.claude.com/docs/en/model-config), the owner's choice of the unit (docs/ADR-021, point 2a). What it means
// today, and its name, come from Claude Code's list (costUnit below).
const COST_UNIT_ALIAS = 'sonnet'

// One plain line, cut to `max`, with no control character; dropped when it holds an address.
// The two Unicode line separators are built from their numbers: written out, a tool turned them into the characters.
const BREAKS = new RegExp('[\\x00-\\x1f\\x7f-\\x9f' + String.fromCharCode(0x2028, 0x2029) + ']', 'g')
const line = (v: unknown, max: number) => { if (typeof v !== 'string') return ''; const t = v.replace(BREAKS, ' ').trim().slice(0, max); return /[^\s@]+@[^\s@]+/.test(t) ? '' : t }

// What is kept of the script's answer: each field again by the script's own rules, at most 50 models of 10 levels.
export function modelsFrom(raw: unknown): ClaudeModel[] {
  if (!Array.isArray(raw)) return []
  const out: ClaudeModel[] = []
  for (const x of raw.slice(0, 50)) {
    const value = typeof x?.value === 'string' && MODEL_NAME.test(x.value) ? x.value : ''
    if (!value || out.some(m => m.value === value)) continue
    const levels: string[] = Array.isArray(x?.levels) ? [...new Set<string>(x.levels.filter((l: unknown): l is string => typeof l === 'string' && EFFORT_NAME.test(l)))].slice(0, 10) : []
    out.push({
      value,
      resolved: typeof x?.resolved === 'string' && MODEL_NAME.test(x.resolved) ? x.resolved : '',
      name: line(x?.name, 60) || value,
      about: line(x?.about, 200),
      effort: x?.effort === true && levels.length > 0,
      levels: x?.effort === true ? levels : [],
    })
  }
  return out
}

// ---------- the advisor (docs: code.claude.com/docs/en/advisor, read 2026-11-16) ----------

// What Claude Code says of its advisor, in three states (the owner's decision 2 of 2026-11-16):
//   known    its /advisor command is there; `names` are the models it takes, as the command's hint names them
//   absent   Claude Code listed its commands and /advisor was not one (the off switch
//            CLAUDE_CODE_DISABLE_ADVISOR_TOOL, the feature flag not fetched, a provider without it)
//   unknown  never asked, an answer from before the app kept it, or a hint the app cannot read
// "off" is the app's own switch, never one of the names. Absent or unknown changes nothing stored: the bot's
// advisor setting is checked against `names` only when someone saves it.
export type AdvisorFacts = { state: 'known' | 'absent' | 'unknown'; names: string[] }
export const unknownAdvisors = (): AdvisorFacts => ({ state: 'unknown', names: [] })
const MAX_ADVISORS = 10

// The names a list of candidates keeps: each a model Claude Code lists (its `value`), once, at most ten.
const listed = (candidates: unknown[], models: readonly ClaudeModel[]): string[] =>
  [...new Set(candidates.filter((n): n is string => typeof n === 'string' && MODEL_NAME.test(n) && models.some(m => m.value === n)))].slice(0, MAX_ADVISORS)

// The script's report of the advisor command (discord-bot.ps1 Get-ClaudeInit): null when the answer held no list
// of commands, { command: false } when the list had no /advisor, { command: true, hint } with the command's
// argumentHint as one plain line. Measured on Claude Code 2.1.302 (2026-11-16, ADR-022): "[fable|opus|sonnet|off]".
// The hint's form is not documented (the commands page writes "/advisor [model|off]"), so the rule reads only the
// bracketed alternatives and keeps a member only when it is a model in the same answer's list.
export function advisorsFrom(raw: unknown, models: readonly ClaudeModel[]): AdvisorFacts {
  if (!raw || typeof raw !== 'object') return unknownAdvisors()
  const r = raw as { command?: unknown; hint?: unknown }
  if (r.command === false) return { state: 'absent', names: [] }
  if (r.command !== true || typeof r.hint !== 'string') return unknownAdvisors()
  const alternatives = /^\[([^[\]]*)\]$/.exec(r.hint.trim())
  if (!alternatives) return unknownAdvisors()
  return { state: 'known', names: listed(alternatives[1].split('|').map(n => n.trim()), models) }
}
// The same facts as the app kept them (./info.ts), checked again against the list kept with them.
export function advisorsKept(raw: unknown, models: readonly ClaudeModel[]): AdvisorFacts {
  const r = raw as { state?: unknown; names?: unknown } | null
  if (r?.state === 'absent') return { state: 'absent', names: [] }
  if (r?.state !== 'known' || !Array.isArray(r.names)) return unknownAdvisors()
  return { state: 'known', names: listed(r.names, models) }
}

// ---------- questions asked of a list ----------

// A family alias: a value that is one lower-case word and means today a model of that family, the way
// Claude Code's ids name it (claude-<family>-...): on 2026-11-16 opus, sonnet, haiku and fable. Not "default",
// not a full id, not "opus[1m]".
const isFamilyAlias = (m: ClaudeModel) => /^[a-z]+$/.test(m.value) && m.resolved.startsWith(`claude-${m.value}-`)

// The models a subagent can be asked for by name: Claude Code's Agent tool takes "a model alias, not a full model
// ID or inherit" (code.claude.com/docs/en/sub-agents, read 2026-11-16; the Agent SDK's AgentInput.model). In
// Claude Code's order. The guard's own limits on a name are not applied here: they are the guard's.
export const helperAliases = (list: readonly ClaudeModel[] | null): ClaudeModel[] => (list ?? []).filter(isFamilyAlias)

// The levels a model takes, lowest first, as Claude Code orders them; none for a model that takes none.
export const levelsOf = (model: ClaudeModel | undefined): string[] => (model?.effort ? [...model.levels] : [])

// Every level any model of the list takes, lowest first. Each model's own order is kept: a level one model has
// and an earlier one lacks goes right after the level it follows there (Opus 4.6 has no "xhigh"; listed first, a
// plain union would put "xhigh" after "max").
export function levelUnion(list: readonly ClaudeModel[] | null): string[] {
  const out: string[] = []
  for (const m of list ?? []) {
    const levels = levelsOf(m)
    levels.forEach((level, i) => {
      if (out.includes(level)) return
      if (i > 0) { out.splice(out.indexOf(levels[i - 1]) + 1, 0, level); return }
      const next = levels.slice(1).find(l => out.includes(l))
      out.splice(next === undefined ? out.length : out.indexOf(next), 0, level)
    })
  }
  return out
}

// The name a page shows for a model id (a session file's "claude-opus-5-5", a value's `resolved`): Claude Code's
// own, from the entry whose value is that id, else from the family alias that means it today ("Opus 5.5", never
// "Default (recommended)", which means the same model). An id the list does not hold stays as it is.
export function nameOf(id: string, list: readonly ClaudeModel[] | null): string {
  const all = list ?? []
  return all.find(m => m.value === id)?.name ?? all.find(m => isFamilyAlias(m) && m.resolved === id)?.name ?? id
}

// The model the pages state a cost against, today: its full id and its name in Claude Code's list
// ("claude-sonnet-5-5", "Sonnet 5.5"). Undefined when the list has no such alias.
export function costUnit(list: readonly ClaudeModel[] | null): { id: string; name: string } | undefined {
  const unit = (list ?? []).find(m => m.value === COST_UNIT_ALIAS)
  if (!unit) return undefined
  const id = unit.resolved || unit.value
  return { id, name: nameOf(id, list) }
}
