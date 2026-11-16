// Reads and writes settings through the schema (docs/ADR-002 §1). The "document" groups every
// setting by section whichever file holds it (bot.config.json or the plugin's access.json);
// only the settings that really changed are written back, into the file and key they came from.
import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { z } from 'zod'
import { CONFIG_FILE, assertConfigWritable } from '../store'
import { ACCESS_FILE } from '../infra/paths'
import { readJson, writeJson } from '../infra/json-file'
import { HttpError } from '../infra/http-error'
import { GROUPS, Root, type Settings } from './schema'
import { LEAF, LEAVES, defaults, deleteAt, getAt, leafFor, setAt, skeleton, type Leaf } from './leaves'
import { SCHEMA_VERSION, maxRisk, newerLayout, type OptionMeta, type Restart, type Store } from './meta'
import { devlog } from '../infra/devlog'
import { modelsVersion } from '../sources/claude-code/info'
import { liveIssues, liveOptions } from './live-options'

z.config(z.locales.th())

type Stores = Record<Store, Record<string, any>>
const FILES: Record<Store, string> = { config: CONFIG_FILE, access: ACCESS_FILE }
const readStores = (): Stores => ({ config: readJson<any>(CONFIG_FILE, {}), access: readJson<any>(ACCESS_FILE, {}) })

export type Invalid = { path: string; message: string }
// degraded: the values are not what the files say (they could not be read or repaired, so the
// defaults or the last good read stand in). Nothing destructive may act on such a read.
type Read = { values: Settings; input: Record<string, any>; explicit: string[]; invalid: Invalid[]; readOnly: boolean; degraded: boolean }

// What the files hold, as schema input. Unset settings are left out so their defaults apply.
function inputOf(stores: Stores): { input: Record<string, any>; explicit: string[] } {
  const input = skeleton()
  const explicit: string[] = []
  for (const leaf of LEAVES) {
    const v = getAt(stores[leaf.meta.store], leaf.meta.at!)
    if (v === undefined || (leaf.meta.emptyUnset && v === '')) continue
    setAt(input, leaf.path, structuredClone(v))
    explicit.push(leaf.path)
  }
  return { input, explicit }
}

// The smallest and largest value a number setting accepts; null for any other kind.
function bounds(leaf: Leaf): { min: number; max: number } | null {
  let s: any = leaf.schema
  while (!(s instanceof z.ZodNumber) && typeof s?.unwrap === 'function') s = s.unwrap()
  return s instanceof z.ZodNumber && Number.isFinite(s.minValue) && Number.isFinite(s.maxValue) ? { min: s.minValue!, max: s.maxValue! } : null
}

// A value that is wrong on its own falls back to its default (undefined = drop it), except a
// tighten-only limit: its default is its loosest value, so it takes the stricter valid value
// instead. 30 days becomes the maximum, 0 the minimum, and a value that isn't a number the
// minimum (the owner only ever writes one of these to make it stricter). Audit SETTINGS-4.
function ownRepair(leaf: Leaf, v: unknown): unknown {
  const b = bounds(leaf)
  if (!leaf.meta.tightenOnly || !b) return undefined
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  const to = Number.isFinite(n) ? Math.min(b.max, Math.max(b.min, Math.floor(n))) : b.min
  return leaf.schema.safeParse(to).success ? to : undefined
}

// A rule across fields names the setting that has to come down (listen: start <= max,
// security: idle <= session), so that setting is lowered to the largest value the rule accepts:
// a clamp, which is also the stricter value for a tighten-only limit. No other setting is touched.
// undefined: no lower value satisfies the rule.
function lowered(input: Record<string, any>, leaf: Leaf): number | undefined {
  const b = bounds(leaf)
  const from = getAt(input, leaf.path) ?? leaf.default
  if (!b || typeof from !== 'number') return undefined
  const passes = (x: number) => {
    const t = structuredClone(input)
    setAt(t, leaf.path, x)
    const r = Root.safeParse(t)
    return r.success || !r.error.issues.some(i => leafFor(i.path) === leaf)
  }
  if (!passes(b.min)) return undefined
  let lo = b.min
  let hi = Math.ceil(from) - 1 // the rule fails at `from` and holds at `lo`
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (passes(mid)) lo = mid
    else hi = mid - 1
  }
  return lo
}

// A hand-edited or old value that no longer validates is repaired (and reported), so one bad
// value never takes every other setting, or the app, down with it. Only the setting an issue
// names is ever changed: a repair never resets the rest of its section.
function parseRepaired(raw: Record<string, any>): { values: Settings; input: Record<string, any>; invalid: Invalid[]; degraded: boolean } {
  const input = structuredClone(raw)
  const invalid: Invalid[] = []
  const report = (path: string, message: string) => { if (!invalid.some(i => i.path === path)) invalid.push({ path, message }) }
  for (let round = 0; round < 50; round++) {
    const r = Root.safeParse(input)
    if (r.success) return { values: r.data, input, invalid, degraded: false }
    const issues = r.error.issues.flatMap(i => { const leaf = leafFor(i.path); return leaf ? [{ leaf, message: i.message }] : [] })
    const wrongAlone = issues.filter(i => { const v = getAt(input, i.leaf.path); return v !== undefined && !i.leaf.schema.safeParse(v).success })
    let fixed = false
    if (wrongAlone.length) {
      // Values that are wrong on their own first, all at once; the rules across fields are
      // judged next round, on values that are each valid.
      const done = new Set<Leaf>()
      for (const { leaf, message } of wrongAlone) {
        if (done.has(leaf)) continue
        done.add(leaf)
        const to = ownRepair(leaf, getAt(input, leaf.path))
        if (to === undefined) deleteAt(input, leaf.path)
        else setAt(input, leaf.path, to)
        report(leaf.path, message)
        fixed = true
      }
    } else {
      // Then one rule across fields at a time, each on what the previous repairs left.
      for (const { leaf, message } of issues) {
        const to = lowered(input, leaf)
        if (to === undefined && getAt(input, leaf.path) === undefined) continue
        if (to === undefined) deleteAt(input, leaf.path)
        else setAt(input, leaf.path, to)
        report(leaf.path, message)
        fixed = true
        break
      }
    }
    if (!fixed) break
  }
  return { values: defaults(), input: skeleton(), invalid: [...invalid, { path: '', message: 'อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด' }], degraded: true }
}

function read(stores: Stores): Read {
  const { input, explicit } = inputOf(stores)
  const r = parseRepaired(input)
  return { ...r, explicit, readOnly: newerLayout(stores.config.$schemaVersion) }
}

// Cached until either file changes on disk (the plugin writes access.json on its own).
let cache: { stamp: string; read: Read } | null = null
const stampOf = (f: string) => { try { const s = statSync(f); return `${s.mtimeMs}:${s.size}` } catch { return '-' } }
function load(): Read {
  const stamp = `${stampOf(CONFIG_FILE)}|${stampOf(ACCESS_FILE)}`
  if (cache?.stamp === stamp) return cache.read
  try {
    cache = { stamp, read: read(readStores()) }
    return cache.read
  } catch (e) {
    // A file another program is writing right now: keep the last good read for the timers and
    // limits that call this, rather than failing them; the next call reads again. Either way the
    // read is degraded: it is not what the files say now.
    console.error(`settings: ${(e as Error).message}`)
    if (cache) return { ...cache.read, degraded: true }
    return { values: defaults(), input: skeleton(), explicit: [], invalid: [], readOnly: false, degraded: true }
  }
}

// The current settings, defaults filled in. Cheap: every request may call it. Never mutate.
export const settings = (): Settings => load().values

const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)

export function readSettings() {
  const r = load()
  return { values: r.values, explicit: r.explicit, invalid: r.invalid, readOnly: r.readOnly, degraded: r.degraded, version: hash(r.values) }
}

// Everything the page needs to render a form: JSON Schema (with the x-* metadata), defaults and
// groups. Fixed while Claude Code's answer is the same (ADR-021; its models and its advisor): the live settings
// (meta.live) get their choices from it here, so a new answer is a new schema and a new hash (the page's ETag).
// Nothing here depends on another setting's value: a choice that does (an effort by its model, a round's model by
// the bot's) comes as a table keyed by that value (x-optionsBy, x-allowedBy), so a draft on the page reads it too.
let baseSchema: unknown = null
let schemaCache: { version: string; info: Record<string, unknown> } | null = null
export function schemaInfo(): Record<string, unknown> {
  const version = modelsVersion()
  if (schemaCache?.version === version) return schemaCache.info
  baseSchema ??= z.toJSONSchema(Root, { io: 'input', unrepresentable: 'any' })
  const jsonSchema = structuredClone(baseSchema) as Record<string, any>
  for (const leaf of LEAVES) {
    let node: Record<string, any> | undefined = jsonSchema
    for (const key of leaf.path.split('.')) node = node?.properties?.[key]
    const live = node && liveOptions(leaf)
    if (!node || !live) continue
    node.enum = live.enum
    node['x-options'] = live.options
    if (live.optionsBy) node['x-optionsBy'] = live.optionsBy
    if (live.allowedBy) node['x-allowedBy'] = live.allowedBy
    if (live.note) node['x-note'] = live.note
  }
  const body = { schemaVersion: SCHEMA_VERSION, jsonSchema, defaults: defaults(), groups: GROUPS }
  schemaCache = { version, info: { ...body, hash: hash(body) } }
  return schemaCache.info
}

// A setting's choices as the page sees them: Claude Code's for a live one, the schema's for any other.
export const optionsFor = (leaf: Leaf): Record<string, OptionMeta> | undefined => liveOptions(leaf)?.options ?? leaf.meta.options

export type Change = { path: string; to: unknown; from?: unknown }
export type Applied = { path: string; from: unknown; to: unknown; leaf: Leaf }
export type ApplyOptions = {
  checkFrom: boolean // reject fields whose current value is not `from` (two owners editing at once)
  gate: boolean // ask for confirmation of high-risk values (the old endpoints confirm in the page instead)
  local: boolean // the request came from this PC: required for critical settings
  confirm?: readonly string[] // paths the owner already confirmed
  // Why this change would cut off the connection the request came through (server.ts knows the
  // door); such a change needs confirmation whatever its risk.
  cutoff?: (a: Applied) => string | null
  actor?: string // who saves, for the devlog line (default: system)
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// Validates the files as the write will leave them (every section the changes touch), then
// writes only what changed. `to: null` puts a setting back to its default.
export function applyChanges(changes: Change[], opts: ApplyOptions): Applied[] {
  const seen = new Set<string>()
  for (const c of changes) {
    const leaf = LEAF.get(c.path)
    if (!leaf) throw new HttpError(400, `ไม่รู้จักค่าตั้ง ${c.path}`)
    if (leaf.meta.locked) throw new HttpError(403, `${leaf.meta.title}: ${leaf.meta.locked}`)
    if (c.to === undefined) throw new HttpError(400, `${leaf.meta.title}: ต้องระบุค่า`)
    if (seen.has(c.path)) throw new HttpError(400, `${leaf.meta.title}: อยู่ในคำขอเดียวกันสองครั้ง`)
    seen.add(c.path)
  }
  const t0 = performance.now()
  for (let attempt = 1; ; attempt++) {
    const { stores, next, applied } = prepare(changes, seen, opts)
    if (!applied.length) return []
    // Re-read just before writing: when the plugin changed a file meanwhile, prepare again from
    // what is on disk now, so its edit is kept and every check runs on the document written.
    if (attempt < 3 && !same(readStores(), stores)) continue
    const written = [...new Set(applied.map(a => a.leaf.meta.store))]
    for (const s of written) writeJson(FILES[s], next[s])
    cache = null
    // Which settings, never their values (the admin log keeps from → to for the owner).
    devlog.info('settings.write', { actor: opts.actor ?? 'system', ms: Math.round(performance.now() - t0), result: 'ok', paths: applied.map(a => a.path), stores: written, attempt })
    return applied
  }
}

function prepare(changes: Change[], seen: Set<string>, opts: ApplyOptions): { stores: Stores; next: Stores; applied: Applied[] } {
  const stores = readStores() // not the cache: a write must start from what is on disk now
  assertConfigWritable(stores.config)
  const cur = read(stores)

  if (opts.checkFrom) {
    const conflicts = changes.filter(c => !same(c.from, getAt(cur.values, c.path))).map(c => ({ path: c.path, current: getAt(cur.values, c.path) }))
    if (conflicts.length) throw new HttpError(409, 'มีคนแก้ค่าเหล่านี้ไปก่อนแล้ว โหลดค่าล่าสุดแล้วลองใหม่', { conflicts })
  }

  // The files exactly as this write will leave them: the stored keys (not the repaired view)
  // with only the changed ones replaced, each as the schema stores it (trimmed, lower-cased...).
  const next = structuredClone(stores)
  for (const c of changes) {
    const leaf = LEAF.get(c.path)!
    const { store, at, legacy, emptyUnset } = leaf.meta
    const parsed = c.to === null ? { success: true as const, data: leaf.default } : leaf.schema.safeParse(c.to)
    const to = parsed.success ? parsed.data : c.to // a bad value is refused just below, with every other issue
    if ((c.to === null && !legacy) || (emptyUnset && to === '')) deleteAt(next[store], at!)
    else setAt(next[store], at!, structuredClone(to))
  }

  // Validate what will be on disk. A value the files hold wrongly in a section this save touches
  // is refused too (and listed), so the owner fixes it in the same save instead of seeing a
  // "saved" that the next read repairs away again (audit SETTINGS-3). An internal setting has no
  // field to fix it in: its stored value never holds up a save of another setting, the next read
  // still repairs it, and the overview names it.
  const after = read(next)
  const sections = new Set(changes.map(c => c.path.split('.')[0]))
  const storedInternal = (i: Invalid) => !seen.has(i.path) && !!LEAF.get(i.path)?.meta.internal && cur.invalid.some(x => x.path === i.path)
  const issues = [...after.invalid, ...liveIssues(seen, after.values)]
    .filter(i => !i.path || (sections.has(i.path.split('.')[0]) && !storedInternal(i)))
    .sort((a, b) => Number(!seen.has(a.path)) - Number(!seen.has(b.path))) // the fields this save sets first
  if (issues.length) {
    const first = issues[0]
    const title = LEAF.get(first.path)?.meta.title
    const stored = !seen.has(first.path) && cur.invalid.some(i => i.path === first.path) // wrong before this save
    const text = !title ? first.message : stored ? `${title}: ค่าในไฟล์ไม่ถูกต้อง (${first.message}) แก้ค่านี้ในการบันทึกครั้งเดียวกัน` : `${title}: ${first.message}`
    throw new HttpError(400, text, { issues })
  }

  // A change is what moves the file. It is compared with the stored value, not with the
  // repaired one, so a reset or the default saved over an invalid stored value is written.
  const applied = changes
    .filter(c => { const { store, at } = LEAF.get(c.path)!.meta; return !same(getAt(stores[store], at!), getAt(next[store], at!)) })
    .map(c => ({ path: c.path, from: getAt(cur.values, c.path), to: getAt(after.values, c.path), leaf: LEAF.get(c.path)! }))
  riskGate(applied, opts)
  return { stores, next, applied }
}

// The risk of a change is the setting's own or that of the value chosen (e.g. model = fable).
// critical: only from this PC, always. high (or a change that cuts off the caller's own door):
// the owner confirms first, unless the gate is off (tests and internal writes only).
export function riskGate(applied: Applied[], opts: Pick<ApplyOptions, 'gate' | 'local' | 'confirm' | 'cutoff'>): void {
  const need: { path: string; title: string; text: string }[] = []
  for (const a of applied) {
    const options = optionsFor(a.leaf)
    const option = options?.[String(a.to)]
    // A cheaper value than before (fable → opus, max → xhigh) is not the risk its option names.
    const rankOf = (o?: OptionMeta) => o?.rank ?? o?.cost
    const was = rankOf(options?.[String(a.from)])
    const downgrade = rankOf(option) !== undefined && was !== undefined && rankOf(option)! <= was
    const risk = maxRisk(a.leaf.meta.risk, downgrade ? undefined : option?.risk)
    if (risk === 'critical' && !opts.local) throw new HttpError(403, `${a.leaf.meta.title}: แก้ได้เฉพาะบนคอมที่รันบอต`)
    const cut = opts.cutoff?.(a) ?? null
    const risky = opts.gate && (risk === 'high' || risk === 'critical')
    if ((risky || cut) && !opts.confirm?.includes(a.path)) {
      const text = risky ? (downgrade ? undefined : option?.confirm) ?? a.leaf.meta.confirm ?? `ยืนยันการเปลี่ยน "${a.leaf.meta.title}"` : null
      need.push({ path: a.path, title: a.leaf.meta.title, text: [cut, text].filter(Boolean).join(' · ') })
    }
  }
  if (need.length) throw new HttpError(428, 'ค่าบางอย่างต้องยืนยันก่อนบันทึก', { confirm: need })
}

export const restartsOf = (applied: Applied[]): Restart[] => [...new Set(applied.map(a => a.leaf.meta.restart))]
