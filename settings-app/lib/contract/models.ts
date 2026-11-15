// The Claude Code model aliases this app offers, cheapest first. Claude Code turns each alias into the newest
// model of that family itself (docs: model-config, "Model aliases"), so a new version of a model needs no new
// name here; a new family does. This is the one list the settings, the guard policy, the round and the pages
// read (ADR-018 D1). Two copies cannot import it: the check in discord-bot.ps1 and the guard's own pattern
// (hooks/guard.ts, parked). tests/settings/models.test.ts holds both to this list, and to the guard's limit of
// four. Claude Code has no way to list its models without spending quota (asked through `claude -p "/model"`
// on 2026-11-15: 43,539 tokens), so the list is written here, from its documentation.
export const MODELS = ['haiku', 'sonnet', 'opus', 'fable'] as const
export type ModelId = (typeof MODELS)[number]

// Claude API list prices, USD per million tokens: Anthropic's pricing page
// (platform.claude.com/docs/en/about-claude/pricing), read on PRICES_READ. The one table of prices in this app
// (docs/ADR-019 H1): the usage page prices answers with it, and what a model costs next to Sonnet comes from
// it. Until 2026-11-15 there were two tables, the usage page knew Fable only as 5.1 and showed every Fable 5.2
// answer as $0, and Sonnet's cache read stood at twice its price.
// Cache writes cost 1.25x the input price (5-minute cache) and 2x (1-hour cache) for every model. The `long`
// prices are for a prompt over LONG_PROMPT tokens, counting cache reads and writes (Haiku only).
export type Price = { input: number; output: number; cacheRead: number; longInput?: number; longOutput?: number; longCacheRead?: number }
export const PRICES_READ = '2026-11-15'
export const LONG_PROMPT = 100_000
export const PRICES: Readonly<Record<string, Price>> = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, cacheRead: 0.25 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, longInput: 0.5, longOutput: 2.5, longCacheRead: 0.05 },
}
// The model each alias means now: the newest of its family that the table prices.
export const NEWEST: Readonly<Record<ModelId, string>> = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5', fable: 'claude-fable-5-2' }

// The price of a model as Claude Code names it in its session files. A version the table does not know yet is
// priced as the newest known model of its family, and said to be an estimate: a new version must not show as
// $0, as Fable 5.2 did. A model of no known family has no price.
export function priceOf(model: string): { price: Price; estimated: boolean } | null {
  if (Object.hasOwn(PRICES, model)) return { price: PRICES[model], estimated: false }
  const family = MODELS.find(m => model.startsWith(`claude-${m}-`))
  return family ? { price: PRICES[NEWEST[family]], estimated: true } : null
}

// What each alias costs per token next to Sonnet, from the table above (a subscription's quota goes down in
// about the same proportion).
export const MODEL_COST: Readonly<Record<ModelId, number>> = Object.fromEntries(MODELS.map(m => [m, PRICES[NEWEST[m]].input / PRICES[NEWEST.sonnet].input])) as Record<ModelId, number>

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
