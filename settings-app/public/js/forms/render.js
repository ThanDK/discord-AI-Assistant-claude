// Turns schema leaves into form fields. Every field shows its badges (restart, risk, scope), a
// reset-to-default button, a dirty marker, the error of the last save, a value the file holds
// that failed validation and a value someone saved while the edit was open. Pure: returns
// html`` fragments; DOM work is in save.js.
import { attr, attrIf, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { notice, seg, toggle } from '../core/ui.js'
import { badgesOf, show, widgetOf } from './schema.js'

export const fieldId = path => `f-${path.replace(/[^A-Za-z0-9_-]/g, '-')}`
const cost = c => (c >= 1 ? `${c}×` : `1/${Math.round(1 / c)}×`)

// One widget per kind. `ctx` = { id, path, value, leaf, disabled }.
export const WIDGET_RENDER = {
  toggle: ({ id, path, value, leaf, disabled }) => toggle({ id, field: path, on: !!value, disabled, label: leaf.meta.title }),

  choice: ({ id, path, value, leaf, disabled }) => html`<div class="choices" role="radiogroup" aria-label="${leaf.meta.title}">${(leaf.node.enum ?? []).map(v => {
    const o = leaf.meta.options?.[v] ?? {}
    return html`<label class="choice${o.risk === 'high' || o.risk === 'critical' ? ' risky' : ''}"><input type="radio" name="${id}" value="${v}" data-field="${path}"${attr('checked', v === value)}${attr('disabled', disabled)}>
      <b>${o.label ?? v}${typeof o.cost === 'number' ? html` <span class="badge">โควตา ~${cost(o.cost)}</span>` : ''}${o.risk === 'high' || o.risk === 'critical' ? html` <span class="badge warn">ต้องยืนยัน</span>` : ''}</b>${o.help ? html`<span>${o.help}</span>` : ''}</label>`
  })}</div>`,

  seg: ({ id, path, value, leaf, disabled }) => seg(id, (leaf.node.enum ?? []).map(v => [v, leaf.meta.options?.[v]?.label ?? v]), value, { field: path, label: leaf.meta.title, disabled }),

  number: ({ id, path, value, leaf, disabled }) => {
    const n = leaf.node
    const min = n.minimum ?? (n.exclusiveMinimum != null ? n.exclusiveMinimum + 1 : undefined)
    const max = n.maximum ?? (n.exclusiveMaximum != null ? n.exclusiveMaximum - 1 : undefined)
    return html`<div class="input-row num"><input type="number" id="${id}" data-field="${path}" value="${value ?? ''}" step="${n.type === 'integer' ? 1 : 'any'}" inputmode="numeric"${attrIf('min', min)}${attrIf('max', max)}${attr('disabled', disabled)}>${leaf.meta.unit ? html`<span class="unit">${leaf.meta.unit}</span>` : ''}</div>
      ${min != null || max != null ? html`<span class="hint">${min ?? '…'}–${max ?? '…'}${leaf.meta.unit ? ` ${leaf.meta.unit}` : ''}${leaf.meta.tightenOnly ? ' · ปรับได้แค่ให้เข้มขึ้น' : ''}</span>` : ''}`
  },

  text: ({ id, path, value, leaf, disabled }) => html`<input type="text" id="${id}" data-field="${path}" value="${value ?? ''}" autocomplete="off" spellcheck="false"${attrIf('maxlength', leaf.node.maxLength)}${attr('disabled', disabled)}>`,

  list: ({ id, path, value, leaf, disabled }) => {
    const items = Array.isArray(value) ? value : []
    const max = leaf.node.maxItems
    const full = max != null && items.length >= max
    return html`<div class="list-edit" data-list-for="${path}">${items.map((v, i) => html`<div class="list-item"><span class="mono grow">${v}</span>${disabled ? '' : html`<button type="button" class="icon-btn" data-action="field-remove" data-path="${path}" data-index="${i}" title="ลบ" aria-label="ลบ ${v}">${icon('x')}</button>`}</div>`)}</div>
      ${disabled ? '' : html`<div class="input-row"><input type="text" id="${id}" data-enter="field-add" data-path="${path}" aria-label="เพิ่มใน ${leaf.meta.title}"${attrIf('maxlength', leaf.node.items?.maxLength)}${attr('disabled', full)} placeholder="${full ? `ครบ ${max} รายการแล้ว` : 'พิมพ์แล้วกด เพิ่ม'}" autocomplete="off" spellcheck="false"><button type="button" class="btn" data-action="field-add" data-path="${path}"${attr('disabled', full)}>${icon('plus')}เพิ่ม</button></div>`}
      ${max != null ? html`<span class="hint">${items.length}/${max} รายการ${leaf.node.items?.minLength > 1 ? ` · อย่างน้อย ${leaf.node.items.minLength} ตัวอักษร` : ''}</span>` : ''}`
  },

  json: ({ id, path, value, disabled }) => html`<textarea id="${id}" data-field="${path}" data-json rows="5" spellcheck="false"${attr('disabled', disabled)}>${JSON.stringify(value ?? null, null, 2)}</textarea><span class="hint">ค่านี้ยังไม่มีช่องกรอกเฉพาะ แก้เป็น JSON ได้</span>`,

  // A record of small objects (x-widget "records", e.g. director.workers): one row per key and
  // a row of inputs to add one, columns from the JSON Schema (propertyNames, additionalProperties).
  records: ({ id, path, value, leaf, disabled }) => {
    const rows = Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
    const item = leaf.node.additionalProperties ?? {}
    const props = Object.entries(item.properties ?? {})
    const keyTitle = leaf.node.propertyNames?.title ?? 'id'
    const optional = name => !(item.required ?? []).includes(name)
    return html`<div class="records">
      ${rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>${keyTitle}</th>${props.map(([, p]) => html`<th>${p.title ?? ''}</th>`)}${disabled ? '' : html`<th></th>`}</tr></thead><tbody>
        ${rows.map(([k, v]) => html`<tr><td class="mono">${k}</td>${props.map(([name]) => html`<td>${v?.[name] ?? '—'}</td>`)}${disabled ? '' : html`<td><button type="button" class="icon-btn" data-action="records-remove" data-path="${path}" data-key="${k}" title="ลบ" aria-label="ลบ ${k}">${icon('x')}</button></td>`}</tr>`)}
      </tbody></table></div>` : html`<span class="hint">ยังไม่มีรายการ</span>`}
      ${disabled ? '' : html`<div class="input-row records-add">
        <input type="text" id="${id}" data-record-key data-enter="records-add" data-path="${path}" aria-label="${keyTitle}" placeholder="${keyTitle}" autocomplete="off" spellcheck="false"${attrIf('maxlength', leaf.node.propertyNames?.maxLength)}>
        ${props.map(([name, p]) => html`<input type="text" data-record-prop="${name}" data-enter="records-add" data-path="${path}" aria-label="${p.title ?? name}" placeholder="${p.title ?? name}${optional(name) ? ' (ไม่บังคับ)' : ''}" autocomplete="off" spellcheck="false"${attrIf('maxlength', p.maxLength)}>`)}
        <button type="button" class="btn" data-action="records-add" data-path="${path}">${icon('plus')}เพิ่ม</button></div>`}
    </div>`
  },

  locked: ({ value, leaf }) => html`<div class="locked-value">${icon('lock')}<span class="mono grow">${show(value, leaf)}</span></div><span class="hint">ล็อกไว้: ${leaf.meta.locked}</span>`,
}
WIDGET_RENDER['regex-list'] = WIDGET_RENDER.list

// `opts.disabled` = a Thai reason the field can't be edited right now (shown under it).
export function renderField(store, leaf, opts = {}) {
  const { path, meta } = leaf
  const kind = widgetOf(leaf)
  const id = fieldId(path)
  const value = store.value(path)
  const dirty = store.isDirty(path)
  const canReset = store.canReset(path)
  const locked = kind === 'locked'
  const disabled = !!opts.disabled || store.readOnly
  const widget = (WIDGET_RENDER[kind] ?? WIDGET_RENDER.json)({ id, path, value, leaf, disabled })
  const inline = kind === 'toggle'
  const label = inline || kind === 'text' || kind === 'number' || kind === 'json' ? html`<label class="sfield-title" for="${id}">${meta.title}</label>` : html`<span class="sfield-title">${meta.title}</span>`
  const err = store.errorOf(path)
  const bad = store.invalidOf(path)
  const meanwhile = store.savedMeanwhile(path)
  return html`<div class="sfield w-${kind}${dirty ? ' dirty' : ''}${locked ? ' locked' : ''}${err ? ' has-error' : ''}" data-field-wrap="${path}">
    <div class="sfield-head">${label}<span class="dirty-mark"${attr('hidden', !dirty)}>ยังไม่บันทึก</span><span class="grow"></span>${inline ? widget : ''}</div>
    <div class="fbadges">${badgesOf(meta).map(([t, c]) => html`<span class="badge ${c}">${t}</span>`)}</div>
    ${meta.description ? html`<p class="hint sfield-desc">${meta.description}</p>` : ''}
    ${inline ? '' : widget}
    ${opts.disabled ? html`<span class="hint field-why">${icon('info')}${opts.disabled}</span>` : ''}
    ${err ? html`<div class="field-error" role="alert">${err}</div>` : ''}
    ${bad ? notice('warn', html`ค่าในไฟล์ไม่ถูกต้อง แอปใช้ค่าเริ่มต้นแทน: ${bad}`) : ''}
    ${meanwhile ? html`<div data-stale>${notice('warn', html`มีคนบันทึกค่านี้เป็น <span class="mono">${show(store.saved(path), leaf)}</span> ระหว่างที่แก้อยู่ ตอนบันทึกจะให้เลือกว่าจะใช้ค่าไหน`)}</div>` : ''}
    ${locked || disabled ? '' : html`<div class="sfield-foot">
      <button type="button" class="link-btn" data-action="field-discard" data-path="${path}"${attr('hidden', !dirty)}>${icon('undo')}ยกเลิกการแก้</button>
      <button type="button" class="link-btn" data-action="field-reset" data-path="${path}"${attr('hidden', !canReset)}>${icon('refresh')}คืนค่าเริ่มต้น (${show(store.defaultOf(path), leaf)})</button>
    </div>`}
  </div>`
}

// One card per group. opts: { title, description, only, skip, note, disabled: { path: reason }, foot }
export function renderGroup(store, groupId, opts = {}) {
  const g = store.groups().find(x => x.id === groupId) ?? { id: groupId, title: groupId, description: '' }
  const leaves = store.leavesIn(groupId).filter(l => (!opts.only || opts.only.includes(l.path)) && !(opts.skip ?? []).includes(l.path))
  if (!leaves.length) return ''
  return html`<div class="card" data-group="${groupId}"${attrIf('data-disabled', opts.disabled && Object.keys(opts.disabled).length ? JSON.stringify(opts.disabled) : '')}><div class="card-head"><h2>${opts.title ?? g.title}</h2></div><div class="card-body">
    ${g.description || opts.description ? html`<p class="hint card-lead">${opts.description ?? g.description}</p>` : ''}
    ${store.readOnly ? notice('warn', 'ไฟล์ตั้งค่ามาจากแอปเวอร์ชันใหม่กว่า จึงแสดงอย่างเดียว') : ''}
    ${opts.note ?? ''}
    <div class="sfields">${leaves.map(l => renderField(store, l, { disabled: opts.disabled?.[l.path] }))}</div>
  </div>${opts.foot ?? ''}</div>`
}

// The invariants that stay hard-coded (GET /api/schema `locked`), shown read-only with why.
export function renderLocked(locked = []) {
  if (!locked.length) return ''
  return html`<div class="card"><div class="card-head"><h2>${icon('lock')} ค่าที่ล็อกไว้ในโค้ด</h2><span class="badge owner">แก้จากแอปไม่ได้</span></div><div class="card-body">
    <p class="hint card-lead">บอตรับข้อความจาก Discord ค่าเหล่านี้จึงตั้งไว้ในโค้ดและตรวจซ้ำทั้งในแอปและสคริปต์ ไม่มีหน้าไหนเปลี่ยนได้</p>
    ${locked.map(l => html`<div class="row"><div class="main-text"><div class="title">${l.title}</div><div class="sub mono">${Array.isArray(l.value) ? l.value.join(' · ') : String(l.value)}</div><div class="sub">${l.reason}</div></div>${icon('lock', 'ok')}</div>`)}
  </div></div>`
}
