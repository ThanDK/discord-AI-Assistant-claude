// Claude API list prices, USD per million tokens: Anthropic's pricing page
// (platform.claude.com/docs/en/about-claude/pricing), read on PRICES_READ. Neither Claude Code nor Anthropic gives
// prices to a program without an API key, and Claude Code's answer has no price field (its models carry value,
// resolvedModel, displayName, description and the support flags; measured 2026-11-16, ADR-022), so this table is
// written by hand, and a model it does not know is said to have no known price. The usage page prices answers with
// it, and what a model costs next to another comes from it (docs/ADR-019 H1). Pure: no file, no environment.
//
// Cache writes cost WRITE_5M times the input price (5-minute cache) and WRITE_1H times (1-hour cache), for every
// model. The `long` prices are for a prompt over LONG_PROMPT tokens, counting cache reads and writes (Haiku 5.5
// only: the page says every other model listed has its whole context at the standard price).
export type Price = { input: number; output: number; cacheRead: number; longInput?: number; longOutput?: number; longCacheRead?: number }
export const PRICES_READ = '2026-11-16'
export const LONG_PROMPT = 100_000
export const WRITE_5M = 1.25
export const WRITE_1H = 2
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

// What a family name means today, as Claude Code's list says it: an entry's value ("opus") and the full id it
// resolves to. Handed in by the caller, who has Claude Code's list (lib/sources/claude-code); this folder reads none.
export type Aliases = readonly { value: string; resolved: string }[] | null

// The price of a model as Claude Code names it in its session files. A version the table does not know yet is
// priced as the model Claude Code's alias of its family means today (the family from the id: claude-<family>-...),
// and said to be an estimate: a new version must not show as $0, as Fable 5.2 did. With no such alias in
// Claude Code's list, or one the table does not know either, the model has no price.
export function priceOf(model: string, aliases: Aliases): { price: Price; estimated: boolean } | null {
  if (Object.hasOwn(PRICES, model)) return { price: PRICES[model], estimated: false }
  const family = /^claude-([a-z]+)-/.exec(model)?.[1]
  const today = family ? aliases?.find(a => a.value === family)?.resolved : undefined
  return today && Object.hasOwn(PRICES, today) ? { price: PRICES[today], estimated: true } : null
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
