// The Claude Code model aliases this app offers, cheapest first, and what each costs per token next to Sonnet
// (Claude API list prices; a subscription's quota goes down in about the same proportion). Claude Code turns
// each alias into the newest model of that family itself (docs: model-config, "Model aliases"), so a new
// version of a model needs nothing here; a new family does. This is the one list the settings, the guard
// policy, the round and the pages read (ADR-018 D1). Two copies cannot import it: the check in
// discord-bot.ps1 and the guard's own pattern (hooks/guard.ts, parked). tests/settings/models.test.ts holds
// both to this list, and to the guard's limit of four.
export const MODELS = ['haiku', 'sonnet', 'opus', 'fable'] as const
export type ModelId = (typeof MODELS)[number]
export const MODEL_COST: Readonly<Record<ModelId, number>> = { haiku: 0.05, sonnet: 1, opus: 2, fable: 5 }

// What Claude Code's advisor takes (`/advisor <fable|opus|sonnet|off>`): never Haiku. Claude Code attaches an
// advisor only when it ranks at or above the model that calls it (docs: advisor).
export const ADVISOR_MODELS = ['sonnet', 'opus', 'fable'] as const satisfies readonly ModelId[]
export type AdvisorId = (typeof ADVISOR_MODELS)[number]

export const isModel = (v: unknown): v is ModelId => typeof v === 'string' && (MODELS as readonly string[]).includes(v)
export const isAdvisor = (v: unknown): v is AdvisorId => typeof v === 'string' && (ADVISOR_MODELS as readonly string[]).includes(v)

// The models no dearer than `model`: what the guard lets a subagent of a bot on `model` use. Anything that is
// not a model of the list counts as Sonnet, the default.
export const notDearer = (model: unknown): ModelId[] => {
  const cap = MODEL_COST[isModel(model) ? model : 'sonnet']
  return MODELS.filter(m => MODEL_COST[m] <= cap)
}

// "about 2× Sonnet", "about 1/20 of Sonnet": the cost of a model as the pages say it.
export const costWords = (m: ModelId): string => {
  const c = MODEL_COST[m]
  if (c === 1) return '1×'
  return c > 1 ? `ประมาณ ${c}× ของ Sonnet` : `ประมาณ 1/${Math.round(1 / c)} ของ Sonnet`
}

// The models whose use with a high effort the overview warns about: twice Sonnet or more.
export const EXPENSIVE: readonly ModelId[] = MODELS.filter(m => MODEL_COST[m] >= 2)
