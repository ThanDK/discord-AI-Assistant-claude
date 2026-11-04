// The DOM side of the settings store: field events, the save bar, 409/428 handling and the
// beforeunload warning (GAPS UI #1, #2) for the fields generated from the schema (on any page).
// Not covered yet: the hand-written cards on the สิทธิ์ page (permission presets, custom rules,
// hooks) keep their edits in the DOM only, so they have no save-bar entry or beforeunload, and a
// reload() re-render drops them (v0.5-delta FRONTEND-2, scheduled for S3).
import { $, $$, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api, confirmRisk } from '../core/api.js'
import { stackedDialog, toast } from '../core/ui.js'
import { ACTIONS, app, reload } from '../core/state.js'
import { settingsStore as store } from './store.js'
import { show, widgetOf } from './schema.js'
import { fieldId, renderField } from './render.js'
import { pageOfGroup, saveMessage } from './placement.js'

export async function loadSettings() {
  const [info, values] = await Promise.all([
    store.info ? null : api('GET', '/api/schema'),
    api('GET', '/api/settings'),
  ])
  if (info) store.setSchema(info)
  store.setValues(values)
}

// A single field re-rendered the way its group card rendered it (data-disabled holds the
// disabled reasons the page passed).
export function rerenderField(path) {
  const wrap = $(`[data-field-wrap="${CSS.escape(path)}"]`)
  const leaf = store.leaf(path)
  if (!wrap || !leaf) return
  const group = wrap.closest('[data-group]')
  const disabled = group?.dataset.disabled ? JSON.parse(group.dataset.disabled)[path] : undefined
  wrap.outerHTML = frag(renderField(store, leaf, { disabled }))
}
export const rerenderFields = () => { for (const w of $$('[data-field-wrap]')) rerenderField(w.dataset.fieldWrap) }

// Only the markers change while typing, so the input keeps its focus and caret.
function refreshChrome(path) {
  const wrap = $(`[data-field-wrap="${CSS.escape(path)}"]`)
  if (!wrap) return
  const dirty = store.isDirty(path)
  wrap.classList.toggle('dirty', dirty)
  wrap.classList.remove('has-error')
  wrap.querySelector('.field-error')?.remove()
  const mark = wrap.querySelector('.dirty-mark')
  if (mark) mark.hidden = !dirty
  const discard = wrap.querySelector('[data-action="field-discard"]')
  if (discard) discard.hidden = !dirty
  const reset = wrap.querySelector('[data-action="field-reset"]')
  if (reset) reset.hidden = !store.canReset(path)
  if (!store.savedMeanwhile(path)) wrap.querySelector('[data-stale]')?.remove()
}

export function renderSaveBar() {
  const bar = $('#savebar')
  if (!bar) return
  const paths = store.dirtyPaths()
  bar.hidden = !paths.length
  if (!paths.length) { bar.innerHTML = ''; return }
  const items = paths.map(p => {
    const leaf = store.leaf(p)
    return html`<a href="#/${pageOfGroup(leaf?.group)}" class="savebar-item">${leaf?.meta.title ?? p}</a>`
  })
  bar.innerHTML = frag(html`<div class="savebar-inner">${icon('edit')}<div class="grow"><b>ยังไม่บันทึก ${paths.length} รายการ</b><div class="savebar-items">${items}</div></div>
    <button type="button" class="btn" data-action="settings-discard">ยกเลิกทั้งหมด</button>
    <button type="button" class="btn primary" data-action="settings-save">${icon('check')}บันทึก</button></div>`)
}

store.subscribe(path => {
  if (path) refreshChrome(path)
  renderSaveBar()
})

function readField(el, leaf) {
  const kind = widgetOf(leaf)
  if (kind === 'toggle') return { ok: true, v: el.checked }
  if (kind === 'choice' || kind === 'seg') return el.checked ? { ok: true, v: el.value } : { ok: false }
  if (kind === 'number') return { ok: true, v: el.value === '' ? '' : Number(el.value) }
  if (kind === 'json') { try { return { ok: true, v: JSON.parse(el.value) } } catch { return { ok: false, error: 'JSON ไม่ถูกต้อง' } } }
  return { ok: true, v: el.value }
}

function onField(el, committed) {
  const path = el.dataset.field
  const leaf = store.leaf(path)
  if (!leaf) return
  const r = readField(el, leaf)
  if (r.error && committed) { store.setErrors([{ path, message: r.error }]); rerenderField(path); return }
  if (r.ok) store.set(path, r.v)
}
document.addEventListener('input', e => {
  const el = e.target.closest?.('[data-field]')
  if (el && el.type !== 'radio' && el.type !== 'checkbox') onField(el, false)
})
document.addEventListener('change', e => {
  const el = e.target.closest?.('[data-field]')
  if (el) onField(el, true)
})
window.addEventListener('beforeunload', e => {
  if (!store.dirtyCount()) return
  e.preventDefault()
  e.returnValue = ''
})

// A 409: per field, keep my edit or take the value saved meanwhile. null = cancelled (the
// edits stay, rebased on the new values, so nothing typed is lost).
async function conflictDialog(conflicts) {
  const d = await stackedDialog({
    title: 'มีคนแก้ค่าเหล่านี้ไปก่อนแล้ว',
    body: html`<p class="confirm-text">เลือกว่าจะใช้ค่าไหนในแต่ละช่อง แล้วบันทึกอีกครั้ง</p>${conflicts.map((c, i) => {
      const leaf = store.leaf(c.path)
      return html`<fieldset class="conflict"><legend>${leaf?.meta.title ?? c.path}</legend>
        <label class="check"><input type="radio" name="cf-${i}" value="theirs" checked>ใช้ค่าล่าสุด: <span class="mono">${show(c.current, leaf)}</span></label>
        <label class="check"><input type="radio" name="cf-${i}" value="mine">ใช้ค่าของฉัน: <span class="mono">${show(store.value(c.path), leaf)}</span></label></fieldset>`
    })}`,
    okLabel: 'ใช้ตามที่เลือก',
  })
  if (!d) return null
  return new Set(conflicts.filter((c, i) => d.querySelector(`input[name="cf-${i}"]:checked`)?.value === 'mine').map(c => c.path))
}

let saving = false
// Saves the given paths (default: every edit). Returns true when saved.
export async function saveSettings(paths) {
  if (saving) return false
  saving = true
  let confirm = []
  try {
    for (let round = 0; round < 5; round++) {
      const changes = store.changes(paths)
      if (!changes.length) return true
      try {
        const r = await api('PATCH', '/api/settings', { changes, confirm })
        for (const c of changes) store.discard(c.path)
        store.setValues(r)
        toast(saveMessage(r, { running: !!app.S?.status?.running, remoteEnabled: !!store.saved('remote.enabled') }), 'ok')
        if (r.effects?.tunnel === 'starting' || r.effects?.tunnel === 'rotating') setTimeout(() => reload().catch(() => {}), 8000)
        await reload()
        return true
      } catch (e) {
        if (e.status === 428 && Array.isArray(e.data?.confirm)) {
          if (!(await confirmRisk(e.data.confirm))) return false
          confirm = [...new Set([...confirm, ...e.data.confirm.map(c => c.path)])]
          continue
        }
        if (e.status === 409 && Array.isArray(e.data?.conflicts)) {
          const keep = await conflictDialog(e.data.conflicts)
          store.resolveConflicts(e.data.conflicts, keep ?? new Set(e.data.conflicts.map(c => c.path)))
          rerenderFields()
          if (keep === null) return false
          continue
        }
        if (e.status === 400 && Array.isArray(e.data?.issues)) { store.setErrors(e.data.issues); rerenderFields() }
        throw e
      }
    }
    return false
  } finally {
    saving = false
  }
}

// One setting changed and saved at once (the overview's quick fixes), through the same checks.
export async function saveNow(path, value) {
  store.set(path, value)
  return saveSettings([path])
}

Object.assign(ACTIONS, {
  async 'settings-save'() { await saveSettings() },
  'settings-discard'() { store.discard(); rerenderFields() },
  'field-reset'(el) { store.reset(el.dataset.path); rerenderField(el.dataset.path) },
  'field-discard'(el) { store.discard(el.dataset.path); rerenderField(el.dataset.path) },
  'field-add'(el) {
    const path = el.dataset.path
    const leaf = store.leaf(path)
    const input = el.tagName === 'INPUT' ? el : el.closest('.input-row')?.querySelector('input')
    const v = input?.value.trim()
    if (!leaf || !v) return
    const list = [...(store.value(path) ?? [])]
    if (list.includes(v)) { toast('มีรายการนี้อยู่แล้ว'); return }
    if (widgetOf(leaf) === 'regex-list') { try { new RegExp(v, 'i') } catch { throw new Error('รูปแบบ regex ไม่ถูกต้อง') } }
    const min = leaf.node.items?.minLength
    if (min && v.length < min) throw new Error(`${leaf.meta.title}: อย่างน้อย ${min} ตัวอักษร`)
    store.set(path, [...list, v])
    rerenderField(path)
    $(`#${CSS.escape(input.id)}`)?.focus()
  },
  'field-remove'(el) {
    const path = el.dataset.path
    const list = [...(store.value(path) ?? [])]
    list.splice(Number(el.dataset.index), 1)
    store.set(path, list)
    rerenderField(path)
  },
  // The records widget: the same checks as the schema's patterns, so a typo shows at once; the
  // server validates the whole record again on save.
  'records-add'(el) {
    const path = el.dataset.path
    const leaf = store.leaf(path)
    const row = el.closest('.records-add')
    if (!leaf || !row) return
    const keyNode = leaf.node.propertyNames ?? {}
    const itemNode = leaf.node.additionalProperties ?? {}
    const key = row.querySelector('[data-record-key]')?.value.trim() ?? ''
    if (!key) throw new Error(`ใส่ ${keyNode.title ?? 'id'} ก่อน`)
    if (keyNode.pattern && !new RegExp(keyNode.pattern).test(key)) throw new Error(`${keyNode.title ?? 'id'} "${key}" ใช้ไม่ได้: ${keyNode.description ?? 'ดูรูปแบบที่ยอมในคำอธิบายของช่อง'}`)
    const current = { ...(store.value(path) ?? {}) }
    if (Object.hasOwn(current, key)) throw new Error(`มี ${key} อยู่แล้ว`)
    const entry = {}
    for (const input of row.querySelectorAll('[data-record-prop]')) {
      const name = input.dataset.recordProp
      const p = itemNode.properties?.[name] ?? {}
      const v = input.value.trim()
      if (!v) continue
      if (p.pattern && !new RegExp(p.pattern).test(v)) throw new Error(`${p.title ?? name} "${v}" ใช้ไม่ได้`)
      entry[name] = v
    }
    const missing = (itemNode.required ?? []).find(n => !entry[n])
    if (missing) throw new Error(`ใส่ ${itemNode.properties?.[missing]?.title ?? missing} ก่อน`)
    store.set(path, { ...current, [key]: entry })
    rerenderField(path)
    $(`#${CSS.escape(fieldId(path))}`)?.focus()
  },
  'records-remove'(el) {
    const path = el.dataset.path
    const current = { ...(store.value(path) ?? {}) }
    delete current[el.dataset.key]
    store.set(path, current)
    rerenderField(path)
  },
})
