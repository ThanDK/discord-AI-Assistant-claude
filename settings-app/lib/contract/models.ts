// What this app knows about Claude's models besides Claude Code's own list. The list itself (which models there
// are, their names, what each alias means today, which effort levels each takes) is never written here: it is
// what Claude Code says (lib/claude-models.ts, ADR-021). What is left here has no source a program can ask.

// The names the guard takes for a subagent's model: its own pattern (hooks/guard.ts SUBAGENT_MODELS, parked), and
// Claude Code's Agent tool takes an alias only (docs: sub-agents). A guard policy that names anything else stops
// every tool of the bot, so the round's choices and the policy keep to these until the guard is reopened.
// tests/settings/models.test.ts holds this list to the guard's pattern and its limit of four.
export const GUARD_MODELS = ['haiku', 'sonnet', 'opus', 'fable'] as const
export type GuardModel = (typeof GUARD_MODELS)[number]
export const isGuardModel = (v: unknown): v is GuardModel => typeof v === 'string' && (GUARD_MODELS as readonly string[]).includes(v)

// One rule for a model's name and one for an effort's, here, in discord-bot.ps1 ($ModelNameRule, $EffortNameRule)
// and in the schema of the bot's settings: tests/settings/models.test.ts holds the script's to these. Letters,
// digits and . _ - [ ] (a context tag such as "opus[1m]"), nothing a command line could read another way.
export const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._[\]-]{0,79}$/
export const EFFORT_NAME = /^[a-z]{2,12}$/

// Claude API list prices, USD per million tokens: Anthropic's pricing page
// (platform.claude.com/docs/en/about-claude/pricing), read on PRICES_READ. Neither Claude Code nor Anthropic
// gives prices to a program without an API key (docs: costs), so this table is the one thing here written by
// hand, and a model it does not know is said to have no known price. The usage page prices answers with it, and
// what a model costs next to Sonnet comes from it (docs/ADR-019 H1).
// Cache writes cost 1.25x the input price (5-minute cache) and 2x (1-hour cache) for every model. The `long`
// prices are for a prompt over LONG_PROMPT tokens, counting cache reads and writes (Haiku 5.5 only: the page
// says every other model listed has its whole context at the standard price).
export type Price = { input: number; output: number; cacheRead: number; longInput?: number; longOutput?: number; longCacheRead?: number }
export const PRICES_READ = '2026-11-16'
export const LONG_PROMPT = 100_000
export const PRICES: Readonly<Record<string, Price>> = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, cacheRead: 0.25 },
  'claude-fable-5': { input: 10, output: 50, cacheRead: 1 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-opus-4-7': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-opus-4-6': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2 },
  'claude-sonnet-4-6': { input: 3, output: 15, cacheRead: 0.3 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, longInput: 0.5, longOutput: 2.5, longCacheRead: 0.05 },
  'claude-haiku-4-5-20251001': { input: 1, output: 5, cacheRead: 0.1 },
}
// For the usage page only, until it is looked at on its own (ADR-021, "the next points"): the model each family
// name meant when the table was read, to price a version of a session file the table does not know yet.
const NEWEST: Readonly<Record<GuardModel, string>> = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5', fable: 'claude-fable-5-2' }

// The price of a model as Claude Code names it in its session files. A version the table does not know yet is
// priced as the newest known model of its family, and said to be an estimate: a new version must not show as
// $0, as Fable 5.2 did. A model of no known family has no price.
export function priceOf(model: string): { price: Price; estimated: boolean } | null {
  if (Object.hasOwn(PRICES, model)) return { price: PRICES[model], estimated: false }
  const family = GUARD_MODELS.find(m => model.startsWith(`claude-${m}-`))
  return family ? { price: PRICES[NEWEST[family]], estimated: true } : null
}

// The input price of a model the table knows, by its full id, or undefined: never a guess.
export const inputPrice = (id: string | undefined): number | undefined => (id && Object.hasOwn(PRICES, id) ? PRICES[id].input : undefined)

// What a model costs per token next to another (a subscription's quota goes down in about the same proportion),
// rounded to two places; undefined when either price is unknown.
export const costRatio = (id: string | undefined, ref: string | undefined): number | undefined => {
  const a = inputPrice(id)
  const b = inputPrice(ref)
  return a === undefined || !b ? undefined : Math.round((a / b) * 100) / 100
}

// "about 2× Sonnet", "about 1/20 of Sonnet": a cost as the pages say it.
export const costWords = (ratio: number | undefined): string => {
  if (ratio === undefined) return 'ยังไม่รู้ราคา'
  if (ratio === 1) return 'กินโควตาเท่า Sonnet'
  return ratio > 1 ? `ประมาณ ${ratio}× ของ Sonnet` : `ประมาณ 1/${Math.round(1 / ratio)} ของ Sonnet`
}

// What Claude Code's advisor takes (`/advisor <fable|opus|sonnet|off>`): never Haiku. Claude Code attaches an
// advisor only when it ranks at or above the model that calls it (docs: advisor). The advisor's own point of
// ADR-021 replaces this with what Claude Code's /advisor command says.
export const ADVISOR_MODELS = ['sonnet', 'opus', 'fable'] as const satisfies readonly GuardModel[]
export type AdvisorId = (typeof ADVISOR_MODELS)[number]
export const isAdvisor = (v: unknown): v is AdvisorId => typeof v === 'string' && (ADVISOR_MODELS as readonly string[]).includes(v)
