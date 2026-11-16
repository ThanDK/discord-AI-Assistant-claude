// What every setting carries next to its zod type (docs/ADR-002-settings-schema-and-workspaces.md).
// `m()` turns it into JSON Schema keywords: title/description plus `x-*` extensions, which
// z.toJSONSchema copies as they are, so the page can render a form from the schema alone.
// Pure module: no file or network access, so store.ts and the tests can import it freely.

// The bot.config.json layout this code writes. A file with a higher number came from a newer
// app: it is read, never written (lib/store.ts writeConfig, lib/settings/service.ts).
export const SCHEMA_VERSION = 6
// The one rule for "a newer app wrote this file", for the readers, the writers and the migrations
// alike: any $schemaVersion that reads as a number above SCHEMA_VERSION, a string "6" included.
export const newerLayout = (v: unknown): boolean => Number(v) > SCHEMA_VERSION

export const SCOPES = ['app', 'workspace', 'user', 'channel'] as const
// live = read at use · bot = on the next bot start · app = on the next app start ·
// tunnel = the public URL changes (owners get a DM with the new one)
export const RESTARTS = ['live', 'bot', 'app', 'tunnel'] as const
// high = the API asks for confirmation (428) · critical = also only from this PC
export const RISKS = ['low', 'medium', 'high', 'critical'] as const
export const STORES = ['config', 'access'] as const

export type Scope = (typeof SCOPES)[number]
export type Restart = (typeof RESTARTS)[number]
export type Risk = (typeof RISKS)[number]
export type Store = (typeof STORES)[number]

// rank (or cost when rank is not given) orders values by how much quota they use: an option's own
// risk asks for confirmation only when the rank goes up, never on a downgrade (audit D-14).
// costFrom: this option costs what the value of that other setting costs now (the round's "as the bot": the
// bot's own model). The page looks it up; a fixed number here stood at 3x whatever the bot's model was.
// means: for a model, the full id it means today by Claude Code's list ("opus" means "claude-opus-5-5"), so the page
// can tell two names of one model apart from two models (visibleWhen below).
export type OptionMeta = { label: string; help?: string; cost?: number; costFrom?: string; rank?: number; risk?: Risk; confirm?: string; means?: string }

// ADR-021, ADR-022 S3: a setting whose choices are Claude Code's own (lib/settings/live-options.ts). A model setting
// is of one use: `all` the bot's own model (every model Claude Code lists), `helper` a command's subagent (the family
// aliases the guard takes, never dearer than the bot's model), `advisor` the advisor (what Claude Code's /advisor
// takes). An effort setting is paired with the model setting at `of`: the levels that model takes. The schema holds
// only the shape of a value and the app's own values (an option of `options`, such as 'inherit' or 'off').
export type LiveMeta = { kind: 'model'; use: 'all' | 'helper' | 'advisor' } | { kind: 'effort'; of: string }

export type Meta = {
  title: string // Thai
  description: string // Thai
  group?: string // defaults to the top-level section
  scope: Scope
  restart: Restart
  risk: Risk
  store: Store
  at?: string // dotted path inside the store; defaults to the setting's own path
  legacy?: boolean // read by discord-bot.ps1: never removed from the file, a reset writes the default
  emptyUnset?: boolean // '' means "not set" and removes the key, as the plugin and the old code expect
  widget?: string
  unit?: string
  options?: Record<string, OptionMeta> // one entry per enum value
  confirm?: string // Thai text shown before a high-risk change
  tightenOnly?: boolean // the maximum is today's value: it can only be made stricter
  locked?: string // shown read-only here; the reason, in Thai
  // No field on the page (ADR-002, owner ANKIDUN 2026-11-05: only what an owner decides in normal
  // use). Its default, validation, the API and the file it is stored in work like any setting's.
  internal?: boolean
  // ADR-021: the choices are Claude Code's own, made when the schema is asked (lib/settings/live-options.ts).
  live?: LiveMeta
  // Shown only while the model the setting at `path` names differs from the one the setting at `differsFrom` names
  // (by each option's `means`; a value with no `means`, such as 'inherit', names none): the round's effort, which
  // Claude Code gives a subagent on another model only (ADR-021 point 2c), or while it holds a value other than its
  // default: a value set is used (the round's call names it), so the page never hides it (the S3+G1 review).
  visibleWhen?: { path: string; differsFrom: string }
  since: string
}

export function m(meta: Meta): Record<string, unknown> {
  const { title, description, ...rest } = meta
  const out: Record<string, unknown> = { title, description }
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) out[`x-${k}`] = v
  return out
}

// The inverse of m(), for code that reads a schema node's metadata back.
export function readMeta(raw: Record<string, unknown> | undefined): Meta | null {
  if (!raw || typeof raw.title !== 'string') return null
  const meta: Record<string, unknown> = { title: raw.title, description: raw.description }
  for (const [k, v] of Object.entries(raw)) if (k.startsWith('x-')) meta[k.slice(2)] = v
  return meta as Meta
}

const RISK_ORDER: Record<Risk, number> = { low: 0, medium: 1, high: 2, critical: 3 }
export const maxRisk = (...risks: (Risk | undefined)[]): Risk =>
  risks.reduce<Risk>((a, b) => (b && RISK_ORDER[b] > RISK_ORDER[a] ? b : a), 'low')
