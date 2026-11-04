// Reads GET /api/schema into a flat list of settings ("leaves"), each with its JSON Schema node
// and its x-* metadata, and picks the widget for each. Pure: the renderer tests import it.

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))

const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype'])
export function getAt(obj, path) {
  let cur = obj
  for (const k of String(path).split('.')) {
    if (cur === null || typeof cur !== 'object' || BAD_KEY.has(k) || !Object.hasOwn(cur, k)) return undefined
    cur = cur[k]
  }
  return cur
}
export function setAt(obj, path, value) {
  const keys = String(path).split('.')
  let cur = obj
  keys.forEach((k, i) => {
    if (BAD_KEY.has(k)) throw new Error(`bad key in ${path}`)
    if (i === keys.length - 1) { cur[k] = value; return }
    if (cur[k] === null || typeof cur[k] !== 'object' || Array.isArray(cur[k])) cur[k] = {}
    cur = cur[k]
  })
}

// The node's metadata as the server wrote it with m(): title, description and every x-* key.
export function metaOf(node, path) {
  const meta = { title: node?.title ?? path, description: node?.description ?? '' }
  for (const [k, v] of Object.entries(node ?? {})) if (k.startsWith('x-')) meta[k.slice(2)] = v
  return meta
}

// A section is a plain object with properties and no metadata; anything else is a setting.
// A node the page doesn't know still becomes a leaf, so a new schema entry always renders.
export function leavesOf(info) {
  const out = []
  const walk = (node, prefix) => {
    for (const [k, child] of Object.entries(node?.properties ?? {})) {
      const path = [...prefix, k]
      const isSection = child && typeof child === 'object' && !('x-scope' in child) && child.type === 'object' && child.properties
      if (isSection) { walk(child, path); continue }
      const p = path.join('.')
      const meta = metaOf(child, p)
      out.push({ path: p, node: child ?? {}, meta, group: meta.group ?? path[0] })
    }
  }
  walk(info?.jsonSchema, [])
  return out
}

// Groups in the server's order, then any group a leaf names that the list doesn't know yet.
export function groupsOf(info, leaves) {
  const list = (info?.groups ?? []).map(g => ({ id: g.id, title: g.title, description: g.description ?? '' }))
  for (const l of leaves) if (!list.some(g => g.id === l.group)) list.push({ id: l.group, title: l.group, description: '' })
  return list
}

// x-widget if the page has it, otherwise by type (docs/research/panel-architecture.md §a3).
export const WIDGETS = ['locked', 'toggle', 'choice', 'seg', 'number', 'text', 'list', 'regex-list', 'records', 'json']
export function widgetOf(leaf) {
  const n = leaf.node ?? {}
  const m = leaf.meta ?? {}
  if (m.locked) return 'locked'
  if (m.widget && WIDGETS.includes(m.widget)) return m.widget
  if (n.type === 'boolean') return 'toggle'
  if (Array.isArray(n.enum)) return Object.values(m.options ?? {}).some(o => o?.help) ? 'choice' : 'seg'
  if (n.type === 'integer' || n.type === 'number') return 'number'
  if (n.type === 'string') return 'text'
  if (n.type === 'array' && n.items?.type === 'string') return 'list'
  return 'json'
}

export const SCOPE_LABEL = { app: 'ทั้งแอป', workspace: 'ต่อ workspace', user: 'ต่อผู้ใช้', channel: 'ต่อห้อง' }
// [label, badge class]
export const RESTART_BADGE = {
  live: ['มีผลทันที', 'dev'],
  bot: ['มีผลหลังรีสตาร์ตบอต', 'owner'],
  app: ['มีผลหลังเปิดแอปใหม่', 'owner'],
  tunnel: ['ที่อยู่สาธารณะเปลี่ยน', 'warn'],
}
export const RISK_BADGE = {
  low: ['เสี่ยงต่ำ', ''],
  medium: ['เสี่ยงปานกลาง', ''],
  high: ['ต้องยืนยันก่อนบันทึก', 'warn'],
  critical: ['แก้ได้เฉพาะบนคอม', 'danger'],
}
export function badgesOf(meta) {
  const out = []
  if (meta.locked) out.push(['ล็อกไว้', 'danger'])
  if (RESTART_BADGE[meta.restart]) out.push(RESTART_BADGE[meta.restart])
  if (RISK_BADGE[meta.risk]) out.push(RISK_BADGE[meta.risk])
  if (SCOPE_LABEL[meta.scope]) out.push([SCOPE_LABEL[meta.scope], ''])
  return out
}

// Short text for a value in dialogs and read-only fields.
export function show(v, leaf) {
  if (v === undefined || v === null) return '(ไม่ได้ตั้ง)'
  if (typeof v === 'boolean') return v ? 'เปิด' : 'ปิด'
  const opt = leaf?.meta?.options?.[String(v)]
  if (opt) return opt.label
  if (Array.isArray(v)) return v.length ? v.join(', ') : '(ว่าง)'
  if (typeof v === 'object') return Object.keys(v).length ? JSON.stringify(v) : '(ว่าง)'
  if (v === '') return '(ว่าง)'
  return `${v}${leaf?.meta?.unit ? ` ${leaf.meta.unit}` : ''}`
}
