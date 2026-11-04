// Reads and writes settings through the schema (docs/ADR-002 §1). The "document" groups every
// setting by section whichever file holds it (bot.config.json or the plugin's access.json);
// only the settings that really changed are written back, into the file and key they came from.
import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { z } from 'zod'
import { ACCESS_FILE, CONFIG_FILE, HttpError, assertConfigWritable, readJson, writeJson } from '../store'
import { GROUPS, LOCKED, Root, type Settings } from './schema'
import { LEAF, LEAVES, defaults, deleteAt, getAt, leafFor, setAt, skeleton, type Leaf } from './leaves'
import { SCHEMA_VERSION, maxRisk, type OptionMeta, type Restart, type Store } from './meta'

z.config(z.locales.th())

type Stores = Record<Store, Record<string, any>>
const FILES: Record<Store, string> = { config: CONFIG_FILE, access: ACCESS_FILE }
const readStores = (): Stores => ({ config: readJson<any>(CONFIG_FILE, {}), access: readJson<any>(ACCESS_FILE, {}) })

export type Invalid = { path: string; message: string }
type Read = { values: Settings; input: Record<string, any>; explicit: string[]; invalid: Invalid[]; readOnly: boolean }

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

// A hand-edited or old value that no longer validates falls back to its default (and is
// reported), so one bad value never takes every other setting, or the app, down with it.
function parseRepaired(raw: Record<string, any>): { values: Settings; input: Record<string, any>; invalid: Invalid[] } {
  const input = structuredClone(raw)
  const invalid: Invalid[] = []
  for (let round = 0; round < 25; round++) {
    const r = Root.safeParse(input)
    if (r.success) return { values: r.data, input, invalid }
    let fixed = false
    for (const issue of r.error.issues) {
      const leaf = leafFor(issue.path)
      if (leaf && getAt(input, leaf.path) !== undefined) {
        deleteAt(input, leaf.path)
        invalid.push({ path: leaf.path, message: issue.message })
        fixed = true
        continue
      }
      // A rule across fields that points at a setting still on its default: drop the other
      // values set in that section instead.
      const section = issue.path.slice(0, -1).map(String).join('.')
      for (const l of LEAVES) {
        if (!section || !l.path.startsWith(section + '.') || getAt(input, l.path) === undefined) continue
        deleteAt(input, l.path)
        invalid.push({ path: l.path, message: issue.message })
        fixed = true
      }
    }
    if (!fixed) break
  }
  return { values: defaults(), input: skeleton(), invalid: [...invalid, { path: '', message: 'อ่านค่าตั้งไม่ได้ ใช้ค่าเริ่มต้นทั้งหมด' }] }
}

function read(stores: Stores): Read {
  const { input, explicit } = inputOf(stores)
  const r = parseRepaired(input)
  return { ...r, explicit, readOnly: Number(stores.config.$schemaVersion) > SCHEMA_VERSION }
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
    // limits that call this, rather than failing them; the next call reads again.
    console.error(`settings: ${(e as Error).message}`)
    if (cache) return cache.read
    return { values: defaults(), input: skeleton(), explicit: [], invalid: [], readOnly: false }
  }
}

// The current settings, defaults filled in. Cheap: every request may call it. Never mutate.
export const settings = (): Settings => load().values

const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)

export function readSettings() {
  const r = load()
  return { values: r.values, explicit: r.explicit, invalid: r.invalid, readOnly: r.readOnly, version: hash(r.values) }
}

// Everything the page needs to render a form: JSON Schema (with the x-* metadata), defaults,
// groups and the locked invariants. Fixed for the life of the process.
let schemaCache: Record<string, unknown> | null = null
export function schemaInfo(): Record<string, unknown> {
  if (schemaCache) return schemaCache
  const body = {
    schemaVersion: SCHEMA_VERSION,
    jsonSchema: z.toJSONSchema(Root, { io: 'input', unrepresentable: 'any' }),
    defaults: defaults(),
    groups: GROUPS,
    locked: LOCKED,
  }
  return (schemaCache = { ...body, hash: hash(body) })
}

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
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// Validates the whole document with the changes applied, then writes only what changed.
// `to: null` puts a setting back to its default.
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
  const stores = readStores() // not the cache: a write must start from what is on disk now
  assertConfigWritable(stores.config)
  const cur = read(stores)

  if (opts.checkFrom) {
    const conflicts = changes.filter(c => !same(c.from, getAt(cur.values, c.path))).map(c => ({ path: c.path, current: getAt(cur.values, c.path) }))
    if (conflicts.length) throw new HttpError(409, 'มีคนแก้ค่าเหล่านี้ไปก่อนแล้ว โหลดค่าล่าสุดแล้วลองใหม่', { conflicts })
  }

  const next = structuredClone(cur.input)
  for (const c of changes) {
    if (c.to === null) deleteAt(next, c.path)
    else setAt(next, c.path, structuredClone(c.to))
  }
  const parsed = Root.safeParse(next)
  if (!parsed.success) {
    const issues = parsed.error.issues.map(i => ({ path: leafFor(i.path)?.path ?? i.path.join('.'), message: i.message }))
    const title = LEAF.get(issues[0].path)?.meta.title
    throw new HttpError(400, title ? `${title}: ${issues[0].message}` : issues[0].message, { issues })
  }

  const applied = changes
    .map(c => ({ path: c.path, from: getAt(cur.values, c.path), to: getAt(parsed.data, c.path), leaf: LEAF.get(c.path)! }))
    .filter(a => !same(a.from, a.to))
  riskGate(applied, opts)
  if (!applied.length) return []

  // Re-read just before writing: the plugin may have changed access.json in the meantime.
  const fresh = readStores()
  assertConfigWritable(fresh.config)
  const touched = new Set<Store>()
  for (const a of applied) {
    const { store, at, legacy, emptyUnset } = a.leaf.meta
    const reset = changes.find(c => c.path === a.path)!.to === null
    if ((emptyUnset && a.to === '') || (reset && !legacy)) deleteAt(fresh[store], at!)
    else setAt(fresh[store], at!, structuredClone(a.to))
    touched.add(store)
  }
  for (const s of touched) writeJson(FILES[s], fresh[s])
  cache = null
  return applied
}

// The risk of a change is the setting's own or that of the value chosen (e.g. model = fable).
// critical: only from this PC, always. high (or a change that cuts off the caller's own door):
// the owner confirms first, unless the gate is off (tests and internal writes only).
export function riskGate(applied: Applied[], opts: Pick<ApplyOptions, 'gate' | 'local' | 'confirm' | 'cutoff'>): void {
  const need: { path: string; title: string; text: string }[] = []
  for (const a of applied) {
    const option = a.leaf.meta.options?.[String(a.to)]
    // A cheaper value than before (fable → opus, max → xhigh) is not the risk its option names.
    const rankOf = (o?: OptionMeta) => o?.rank ?? o?.cost
    const was = rankOf(a.leaf.meta.options?.[String(a.from)])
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
