// docs/ADR-021, ADR-022 stage S3: the settings whose choices are Claude Code's own (meta.live). Their schema holds only
// the shape of a value and the app's own values ('' or 'inherit' for "none set", 'off'); the choices are made here
// from Claude Code's last answer (lib/sources/claude-code) each time it changes, and one function gives them both to
// the page (service.ts schemaInfo) and to the check that asks before a risky value (service.ts riskGate), so the two
// never differ. A value is checked against them only when it is saved as a new value (liveIssues): a stored "opus"
// stays valid when the list is missing or changes, and the page labels it instead. No model, family or level is
// named here: the levels' Thai words are ./effort-words.ts, the prices lib/sources/anthropic-prices.
import { knownAdvisors, knownModels } from '../sources/claude-code/info'
import { DEFAULT_MODEL, costUnit, helperAliases, levelUnion, levelsOf, nameOf, type ClaudeModel } from '../sources/claude-code/models'
import { costRatio, inputPrice } from '../sources/anthropic-prices/prices'
import { subagentChoice } from '../project'
import { SUBAGENT_ALIAS } from '../contract/guard-shapes'
import type { Settings } from './schema'
import { LEAVES, getAt, type Leaf } from './leaves'
import { effortWords } from './effort-words'
import type { LiveMeta, OptionMeta } from './meta'

export const COST_CONFIRM = 'ค่านี้กินโควตามากกว่าปกติหลายเท่า ทุกข้อความที่ปลุกบอตจะใช้ค่านี้ ยืนยันหรือไม่'
const UNKNOWN_PRICE_CONFIRM = 'ตารางราคาของแอปยังไม่มีรุ่นนี้ จึงไม่รู้ว่ากินโควตาเท่าไร ทุกข้อความที่ปลุกบอตจะใช้รุ่นนี้ ยืนยันหรือไม่'
const UNKNOWN_EFFORT_CONFIRM = 'แอปไม่รู้จักระดับนี้ (Claude Code เพิ่มมาใหม่) จึงไม่รู้ว่ากินโควตาเท่าไร ยืนยันหรือไม่'
const ROUND_COST_CONFIRM = 'ทุกรอบของ /progress-record จะใช้โมเดลนี้ ซึ่งกินโควตามากกว่าปกติหลายเท่า ยืนยันหรือไม่'
const ROUND_LEVEL_CONFIRM = 'ทุกรอบของ /progress-record จะคิดที่ระดับนี้ ซึ่งกินโควตามากกว่าระดับที่ต่ำกว่าหลายเท่า ยืนยันหรือไม่'
// The advisor (code.claude.com/docs/en/advisor, read 2026-11-16): one setting for the whole session, attached only
// when it ranks at or above the model that calls it, by a table of Claude Code's own that changes with its version
// and is not in its answer, so the app says the rule and leaves the pairing to Claude Code. On some plans a model as
// the advisor bills to usage credits, and Claude Code does not attach it until someone accepts that once with /model.
const ADVISOR_CONFIRM = 'ที่ปรึกษาเป็นฟีเจอร์ทดลองของ Claude Code และกินโควตาเพิ่มทุกครั้งที่บอตถาม มีผลกับทุกข้อความ ไม่ใช่เฉพาะ /progress-record · Claude Code ใช้ที่ปรึกษาเฉพาะเมื่อรุ่นนั้นไม่ต่ำกว่าโมเดลที่ถาม · ถ้าแพ็กเกจคิดค่ารุ่นนี้จาก usage credits แยกต่างหาก Claude Code จะยังไม่ใช้เป็นที่ปรึกษาจนกว่าจะมีคนยืนยันครั้งหนึ่งด้วย /model ตามด้วยชื่อรุ่นนี้บนคอมที่รันบอต ยืนยันหรือไม่'
const NO_LIST = 'ยังไม่ได้รายการโมเดลจาก Claude Code: กด "ตรวจใหม่" ที่การ์ดบัญชีในหน้าบอต แล้วลองอีกครั้ง'
// A subagent alias whose price the table does not know: offered, never to be picked, and said why (the owner,
// 2026-11-16, ADR-022 S3 review: shown with its reason rather than left out).
const UNPRICED_HELPER = 'แอปยังไม่รู้ราคาของรุ่นนี้ จึงเทียบกับโมเดลของบอตไม่ได้'
// Why the advisor offers nothing but off, by what Claude Code said of its /advisor (lib/sources/claude-code/models.ts
// AdvisorFacts). The stored value stays in every case: nothing is switched off for want of a list.
const ADVISOR_NONE = {
  unknown: 'ยังไม่ได้รายชื่อที่ปรึกษาจาก Claude Code: กด "ตรวจใหม่" ที่การ์ดบัญชีในหน้าบอต',
  absent: 'Claude Code บนคอมที่รันบอตไม่มีคำสั่ง /advisor ตอนนี้ (ปิดไว้ หรือยังไม่เปิดให้บัญชีนี้) จึงเลือกที่ปรึกษาไม่ได้',
  empty: 'Claude Code ไม่ได้บอกว่ารุ่นไหนเป็นที่ปรึกษาได้ จึงเลือกได้แค่ปิด',
}
const KEPT = 'ค่าเดิมในไฟล์ยังอยู่ ไม่ถูกปิดเอง'

// "about 2× Sonnet 5.5", "about 1/20 of Sonnet 5.5": a cost as the pages say it, next to the model Claude Code calls
// "sonnet" today, by its full name (the owner's unit, ADR-021 point 2a; decision 4 of 2026-11-16, ADR-022).
export function costWords(ratio: number | undefined, unit: string | undefined): string {
  if (ratio === undefined || !unit) return 'ยังไม่รู้ราคา'
  if (ratio === 1) return `กินโควตาเท่า ${unit}`
  return ratio > 1 ? `ประมาณ ${ratio}× ของ ${unit}` : `ประมาณ 1/${Math.round(1 / ratio)} ของ ${unit}`
}

const idOf = (m: ClaudeModel) => m.resolved || m.value
// What a model costs next to the unit, and the one line that says it.
function priced(m: ClaudeModel, list: readonly ClaudeModel[]): { ratio: number | undefined; words: string } {
  const unit = costUnit(list)
  const ratio = costRatio(idOf(m), unit?.id)
  return { ratio, words: costWords(ratio, unit?.name) }
}

// One model as a choice: Claude Code's name and line, what it costs, the model it means, and the words that ask
// first: twice the unit or more, or a price the table does not know.
function modelOption(m: ClaudeModel, list: readonly ClaudeModel[], confirm: { cost: string; unknown: string }): OptionMeta {
  const { ratio, words } = priced(m, list)
  return {
    label: m.name,
    help: [m.about, words].filter(Boolean).join(' · '),
    ...(ratio !== undefined ? { cost: ratio } : {}),
    means: idOf(m),
    ...(ratio === undefined ? { risk: 'high', confirm: confirm.unknown } : ratio >= 2 ? { risk: 'high', confirm: confirm.cost } : {}),
  }
}

// `reasons`: a reason of a choice's own, for one that may never be picked (a subagent alias of no known price).
type Allowed = { allowed: string[]; reason: string; reasons?: Record<string, string> }
export type Live = {
  enum: string[]
  options: Record<string, OptionMeta>
  // The choices that fit the value of another setting: each model's levels (none for a model with no levels).
  optionsBy?: { path: string; values: Record<string, string[]> }
  // The choices that may be picked while another setting holds a value (the round's models next to each model of the
  // bot), and why the others may not; `otherwise` for a value no row names. The others are offered, not to be picked.
  allowedBy?: { path: string; rows: Record<string, Allowed>; otherwise: Allowed }
  // Why there is nothing to choose from but the app's own values (the advisor while Claude Code lists none).
  note?: string
}

// The app's own values of a setting (its schema's options: '' or 'inherit' for none set, 'off'): always offered and
// always valid, list or not.
const ownValues = (leaf: Pick<Leaf, 'meta'>): string[] => Object.keys(leaf.meta.options ?? {})
const ownOptions = (leaf: Pick<Leaf, 'meta'>): Record<string, OptionMeta> => ({ ...(leaf.meta.options ?? {}) })
const liveOf = (path: string): LiveMeta | undefined => LEAVES.find(l => l.path === path)?.meta.live
// The bot's own model setting: the model setting of use `all`.
const botModelPath = (): string | undefined => LEAVES.find(l => l.meta.live?.kind === 'model' && l.meta.live.use === 'all')?.path

// The family aliases the guard takes for a subagent, in Claude Code's order: those the round's field shows.
const helperShown = (list: readonly ClaudeModel[]): ClaudeModel[] => helperAliases(list).filter(m => SUBAGENT_ALIAS.test(m.value))
const priceKnown = (m: ClaudeModel): boolean => inputPrice(idOf(m)) !== undefined

// The models a model setting offers to be picked: every model Claude Code lists for the bot's own; for a subagent
// the family aliases the guard takes whose price the table knows (one it cannot price is never allowed,
// lib/project.ts, and is shown blocked); for the advisor what Claude Code's /advisor names.
function modelsFor(use: 'all' | 'helper' | 'advisor', list: readonly ClaudeModel[]): ClaudeModel[] {
  if (use === 'all') return [...list]
  if (use === 'helper') return helperShown(list).filter(priceKnown)
  const advisors = knownAdvisors()
  return advisors.state === 'known' ? advisors.names.flatMap(n => list.filter(m => m.value === n)) : []
}

// Why a subagent may not run on a model while the bot runs on `botModel`, the bot's model named as the model it
// means ("default" is "Opus 5.5" on the list of 2026-11-16).
function notAllowed(botModel: string, list: readonly ClaudeModel[]): string {
  const bot = list.find(m => m.value === botModel)
  const name = bot ? ` (${nameOf(idOf(bot), list)})` : ''
  if (bot && inputPrice(idOf(bot)) !== undefined) return `แพงกว่าโมเดลของบอต${name}`
  return `แอปไม่รู้ราคาของโมเดลของบอต${name} จึงให้ผู้ช่วยย่อยใช้ได้แค่รุ่นที่ถูกที่สุด`
}

// The choices of a live setting now, or null for any other setting.
export function liveOptions(leaf: Pick<Leaf, 'path' | 'meta'>): Live | null {
  const live = leaf.meta.live
  if (!live) return null
  const list = knownModels()
  const own = ownValues(leaf)
  const none = (): Live => ({ enum: own, options: ownOptions(leaf) })

  if (live.kind === 'model' && live.use === 'all') {
    if (!list) return none()
    const models = modelsFor('all', list)
    return { enum: [...own, ...models.map(m => m.value)], options: { ...ownOptions(leaf), ...Object.fromEntries(models.map(m => [m.value, modelOption(m, list, { cost: COST_CONFIRM, unknown: UNKNOWN_PRICE_CONFIRM })])) } }
  }

  if (live.kind === 'model' && live.use === 'helper') {
    if (!list) return none()
    const shown = helperShown(list)
    // One of no known price says what it is (its name, "ยังไม่รู้ราคา") and asks nothing: it is never picked.
    const optionOf = (m: ClaudeModel): OptionMeta => (priceKnown(m)
      ? modelOption(m, list, { cost: ROUND_COST_CONFIRM, unknown: ROUND_COST_CONFIRM })
      : { label: m.name, help: [m.about, priced(m, list).words].filter(Boolean).join(' · '), means: idOf(m) })
    const options = { ...ownOptions(leaf), ...Object.fromEntries(shown.map(m => [m.value, optionOf(m)])) }
    const unpriced = shown.filter(m => !priceKnown(m))
    const reasons = Object.fromEntries(unpriced.map(m => [m.value, UNPRICED_HELPER]))
    // Which may be picked next to each model of the bot: lib/project.ts subagentChoice, the rule the guard's policy
    // and the round's files follow. A bot model the list does not hold has no known price.
    const botPath = botModelPath()
    const row = (botModel: string): Allowed => ({ allowed: [...own, ...subagentChoice(own[0], botModel, list).allowed], reason: notAllowed(botModel, list), ...(unpriced.length ? { reasons } : {}) })
    return {
      enum: [...own, ...shown.map(m => m.value)], options,
      ...(botPath ? { allowedBy: { path: botPath, rows: Object.fromEntries(list.map(m => [m.value, row(m.value)])), otherwise: row('') } } : {}),
    }
  }

  if (live.kind === 'model' && live.use === 'advisor') {
    const facts = knownAdvisors()
    const models = list ? modelsFor('advisor', list) : []
    const options: Record<string, OptionMeta> = ownOptions(leaf)
    for (const m of models) {
      const { ratio, words } = priced(m, list!)
      // Every advisor asks first; one cheaper than before does not (its cost is its rank, lib/settings/service.ts).
      options[m.value] = { label: nameOf(m.value, list), help: [m.about, words].filter(Boolean).join(' · '), ...(ratio !== undefined ? { cost: ratio } : {}), means: idOf(m), risk: 'high', confirm: ADVISOR_CONFIRM }
    }
    const why = facts.state === 'known' ? (models.length ? '' : ADVISOR_NONE.empty) : ADVISOR_NONE[facts.state]
    return { enum: [...own, ...models.map(m => m.value)], options, ...(why ? { note: `${why} · ${KEPT}` } : {}) }
  }

  if (live.kind === 'effort') {
    // The levels of the models the paired setting offers, in Claude Code's order; each model's own as its row.
    const pair = liveOf(live.of)
    const use = pair?.kind === 'model' ? pair.use : 'all'
    const models = list ? modelsFor(use, list) : []
    const levels = levelUnion(models)
    const options: Record<string, OptionMeta> = ownOptions(leaf)
    levels.forEach((l, i) => {
      const words = effortWords(l)
      // The two highest levels ask first, as xhigh and max always did; rank is the place in Claude Code's order.
      const risky = !words || i >= levels.length - 2
      const confirm = !words ? UNKNOWN_EFFORT_CONFIRM : use === 'helper' ? ROUND_LEVEL_CONFIRM : COST_CONFIRM
      options[l] = { label: words?.label ?? l, ...(words ? { help: words.help } : {}), rank: i + 1, ...(risky ? { risk: 'high', confirm } : {}) }
    })
    // A model with no levels has no choice at all (the page says it takes none); any other, the app's own values
    // first, then its levels.
    const values = Object.fromEntries(models.map(m => [m.value, levelsOf(m).length ? [...own, ...levelsOf(m)] : []]))
    return { enum: [...own, ...levels], options, optionsBy: { path: live.of, values } }
  }
  return null
}

// What is wrong with a save of these settings, by Claude Code's last answer: a model it does not list, a level the
// model does not take, a subagent dearer than the bot, an advisor its /advisor does not take. Asked only for the
// settings being saved (`changed`), and for an effort when its model is saved, so nothing stored is refused later.
export function liveIssues(changed: Set<string>, values: Settings): { path: string; message: string }[] {
  const out: { path: string; message: string }[] = []
  const list = knownModels()
  for (const leaf of LEAVES) {
    const live = leaf.meta.live
    if (!live) continue
    const value = getAt(values, leaf.path)
    const own = ownValues(leaf)
    const issue = (message: string) => { out.push({ path: leaf.path, message }) }
    if (live.kind === 'effort') {
      if (!changed.has(leaf.path) && !changed.has(live.of)) continue
      const m = list?.find(x => x.value === getAt(values, live.of))
      if (m && levelsOf(m).length && typeof value === 'string' && !own.includes(value) && !m.levels.includes(value)) issue(`${m.name} ไม่มีระดับความคิด "${effortWords(value)?.label ?? value}": เลือกระดับใหม่`)
      continue
    }
    if (!changed.has(leaf.path) || typeof value !== 'string' || own.includes(value)) continue
    if (live.use === 'all') {
      // Claude Code's documented value for "no model of my own" (code.claude.com/docs/en/model-config) is taken with
      // no list: a new PC starts on it, and a reset writes it.
      if (value === DEFAULT_MODEL) continue
      if (!list) issue(NO_LIST)
      else if (!list.some(m => m.value === value)) issue(`Claude Code ไม่มี "${value}" ในรายการ: เลือกจากรายการ`)
    } else if (live.use === 'helper') {
      const botPath = botModelPath()
      const botModel = botPath ? String(getAt(values, botPath)) : ''
      if (!list) issue(NO_LIST)
      // An alias Claude Code lists for subagents whose price the table does not know: never allowed (lib/project.ts
      // subagentChoice), for that reason, not for want of the alias.
      else if (!modelsFor('helper', list).some(m => m.value === value)) issue(helperShown(list).some(m => m.value === value) ? `แอปยังไม่รู้ราคาของ ${nameOf(value, list)} จึงเทียบกับโมเดลของบอตไม่ได้ ผู้ช่วยย่อยจึงใช้รุ่นนี้ไม่ได้: เลือกรุ่นอื่น หรือ "${leaf.meta.options?.[own[0]]?.label ?? own[0]}"` : `Claude Code ไม่มี "${value}" ให้ผู้ช่วยย่อยใช้: เลือกจากรายการ`)
      else if (!subagentChoice(value, botModel, list).allowed.includes(value)) issue(`ผู้ช่วยย่อยใช้ ${nameOf(value, list)} ไม่ได้ เพราะ${notAllowed(botModel, list)}: เลือกรุ่นที่ไม่แพงกว่า หรือ "${leaf.meta.options?.[own[0]]?.label ?? own[0]}"`)
    } else {
      const facts = knownAdvisors()
      if (facts.state !== 'known') issue(ADVISOR_NONE[facts.state])
      else if (!list || !modelsFor('advisor', list).some(m => m.value === value)) issue(`Claude Code ไม่รับ "${value}" เป็นที่ปรึกษา: เลือกจากรายการ`)
    }
  }
  return out
}
