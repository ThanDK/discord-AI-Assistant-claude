// docs/ADR-021: the settings whose choices are Claude Code's own. Their schema holds no list: the choices are
// made here from Claude Code's last answer (lib/claude-models.ts) each time the list changes, and one function
// gives them both to the page (service.ts schemaInfo) and to the check that asks before a risky value
// (service.ts riskGate), so the two never differ. A value is checked against the list only when it is saved:
// a stored "opus" stays valid when the list is missing or changes, and the page labels it instead.
import { knownModels, modelOf, type ClaudeModel } from '../claude-models'
import { costRatio, costWords } from '../contract/models'
import type { OptionMeta } from './meta'

export const COST_CONFIRM = 'ค่านี้กินโควตามากกว่าปกติหลายเท่า ทุกข้อความที่ปลุกบอตจะใช้ค่านี้ ยืนยันหรือไม่'
const UNKNOWN_PRICE_CONFIRM = 'ตารางราคาของแอปยังไม่มีรุ่นนี้ จึงไม่รู้ว่ากินโควตาเท่าไร ทุกข้อความที่ปลุกบอตจะใช้รุ่นนี้ ยืนยันหรือไม่'
const UNKNOWN_EFFORT_CONFIRM = 'แอปไม่รู้จักระดับนี้ (Claude Code เพิ่มมาใหม่) จึงไม่รู้ว่ากินโควตาเท่าไร ยืนยันหรือไม่'

// The Thai words for the effort levels Claude Code names today: a translation, not a list of choices. A level
// Claude Code adds later shows under its own name and asks first.
const EFFORT_TEXT: Record<string, { label: string; help: string }> = {
  low: { label: 'ต่ำ', help: 'งานสั้นและง่าย เช่น ตอบคำถามทั่วไป ประหยัดโควตาที่สุด' },
  medium: { label: 'กลาง', help: 'งานทั่วไป เช่น สรุปเรื่อง แก้โค้ดเล็ก ๆ' },
  high: { label: 'สูง', help: 'งานที่ต้องคิดหลายขั้น เช่น หาสาเหตุบั๊ก วางแผนงาน' },
  xhigh: { label: 'สูงมาก', help: 'งานยากที่พลาดไม่ได้ เช่น ออกแบบระบบ กินโควตามาก' },
  max: { label: 'สูงสุด', help: 'งานที่ยากที่สุดเท่านั้น ไม่ควรเปิดทิ้งไว้ กินโควตามากที่สุด' },
}

// The unit the pages state a cost in: what Claude Code's "sonnet" means today.
const unitOf = (list: ClaudeModel[]) => list.find(m => m.value === 'sonnet')?.resolved

// One model as a choice: Claude Code's name and line, and what it costs. Twice the unit or more, or a price the
// table does not know, asks first.
function modelOption(m: ClaudeModel, unit: string | undefined): OptionMeta {
  const ratio = costRatio(m.resolved || m.value, unit)
  return {
    label: m.name,
    help: [m.about, costWords(ratio)].filter(Boolean).join(' · '),
    ...(ratio !== undefined ? { cost: ratio } : {}),
    ...(ratio === undefined ? { risk: 'high', confirm: UNKNOWN_PRICE_CONFIRM } : ratio >= 2 ? { risk: 'high', confirm: COST_CONFIRM } : {}),
  }
}

// Every level any model takes, in Claude Code's own order (lowest first).
const levelsOf = (list: ClaudeModel[]) => [...new Set(list.flatMap(m => m.levels))]

export type Live = {
  enum: string[]
  options: Record<string, OptionMeta>
  // The choices that fit the value of another setting: each model's levels (none for a model with no levels).
  optionsBy?: { path: string; values: Record<string, string[]> }
}

export const LIVE_PATHS = ['bot.model', 'bot.effort', 'director.progress.model'] as const

// The choices of a live setting now, or null for any other setting. `fixed` is the setting's own options in the
// schema, kept for the round's model until its own point of ADR-021.
export function liveOptions(path: string, fixed: Record<string, OptionMeta> = {}): Live | null {
  const list = knownModels()
  if (path === 'bot.model') {
    if (!list) return { enum: [], options: {} }
    const unit = unitOf(list)
    return { enum: list.map(m => m.value), options: Object.fromEntries(list.map(m => [m.value, modelOption(m, unit)])) }
  }
  if (path === 'bot.effort') {
    if (!list) return { enum: [], options: {}, optionsBy: { path: 'bot.model', values: {} } }
    const levels = levelsOf(list)
    const options = Object.fromEntries(levels.map((l, i): [string, OptionMeta] => {
      const known = EFFORT_TEXT[l]
      // The two highest levels ask first, as xhigh and max always did; rank is the place in Claude Code's order.
      const risky = !known || i >= levels.length - 2
      return [l, { label: known?.label ?? l, ...(known ? { help: known.help } : {}), rank: i + 1, ...(risky ? { risk: 'high', confirm: known ? COST_CONFIRM : UNKNOWN_EFFORT_CONFIRM } : {}) }]
    }))
    return { enum: levels, options, optionsBy: { path: 'bot.model', values: Object.fromEntries(list.map(m => [m.value, m.effort ? m.levels : []])) } }
  }
  if (path === 'director.progress.model') {
    // The round keeps its own few choices (the guard's names) until its point; their names and costs are Claude
    // Code's, so this page and the bot page state the same cost for the same word (Fable is 5.1 on 2.1.302).
    if (!list) return null
    const unit = unitOf(list)
    const options = Object.fromEntries(Object.entries(fixed).map(([id, o]): [string, OptionMeta] => {
      const m = list.find(x => x.value === id)
      if (!m) return [id, o]
      const ratio = costRatio(m.resolved || m.value, unit)
      return [id, { ...o, label: m.name, help: [o.help, costWords(ratio)].filter(Boolean).join(' · '), ...(ratio !== undefined ? { cost: ratio } : {}) }]
    }))
    return { enum: Object.keys(fixed), options }
  }
  return null
}

// What is wrong with a save of these settings, by Claude Code's list: a model it does not list, or an effort level
// the model does not take. Asked only for the settings being saved (`changed`), so nothing stored is refused later.
export function liveIssues(changed: Set<string>, values: { bot: { model: string; effort: string } }): { path: string; message: string }[] {
  const out: { path: string; message: string }[] = []
  const list = knownModels()
  const { model, effort } = values.bot
  if (changed.has('bot.model')) {
    if (!list) out.push({ path: 'bot.model', message: 'ยังไม่ได้รายการโมเดลจาก Claude Code: กด "ตรวจใหม่" ที่การ์ดบัญชีในหน้านี้ แล้วลองอีกครั้ง' })
    else if (!list.some(m => m.value === model)) out.push({ path: 'bot.model', message: `Claude Code ไม่มี "${model}" ในรายการ: เลือกจากรายการ` })
  }
  if (changed.has('bot.model') || changed.has('bot.effort')) {
    const m = modelOf(model)
    if (m && m.effort && !m.levels.includes(effort)) out.push({ path: 'bot.effort', message: `${m.name} ไม่มีระดับความคิด "${EFFORT_TEXT[effort]?.label ?? effort}": เลือกระดับใหม่` })
  }
  return out
}
