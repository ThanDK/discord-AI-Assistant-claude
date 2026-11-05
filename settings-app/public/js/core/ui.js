// Small shared renderers, dialogs and toasts.
import { $, attr, attrIf, esc, frag, html, raw } from './html.js'
import { icon } from './icons.js'

let toastSeq = 0
// Danger toasts are announced at once (role=alert); the rest wait politely (audit D-18).
export function toast(msg, kind = '') {
  const t = document.createElement('div')
  t.className = `toast ${kind}`
  t.setAttribute('role', kind === 'danger' ? 'alert' : 'status')
  t.id = `toast-${++toastSeq}`
  t.textContent = msg
  $('#toasts').append(t)
  setTimeout(() => t.remove(), kind === 'danger' ? 6500 : 3500)
}

export const avatar = (url, name, cls = '') => url
  ? html`<img class="avatar ${cls}" src="${url}" alt="" referrerpolicy="no-referrer" loading="lazy">`
  : html`<span class="avatar ${cls}">${(name || '?').trim().charAt(0).toUpperCase() || '?'}</span>`
const NOTICE_ICON = { ok: 'check', warn: 'alert', danger: 'alert', info: 'info' }
export const notice = (kind, text, action = '') => html`<div class="notice ${kind}">${icon(NOTICE_ICON[kind])}<div class="grow">${text}</div>${action}</div>`
export const empty = text => html`<div class="empty">${text}</div>`
export const loading = () => html`<div class="loading-row"><span class="spinner"></span>กำลังโหลด…</div>`
export const toggle = ({ id = '', change = '', on = false, disabled = false, dataId = '', label = '', field = '' }) =>
  html`<span class="switch"><input type="checkbox"${attrIf('id', id)}${attrIf('data-change', change)}${attrIf('data-id', dataId)}${attrIf('data-field', field)}${attrIf('aria-label', label)}${attr('checked', on)}${attr('disabled', disabled)}><span class="track"></span></span>`
// A segmented control; `label` names the radiogroup for screen readers (audit D-18).
export const seg = (name, opts, cur, { change = '', label = '', field = '', disabled = false } = {}) =>
  html`<div class="seg" role="radiogroup"${attrIf('aria-label', label)}>${opts.map(([v, l]) => html`<label><input type="radio" name="${name}" value="${v}"${attr('checked', v === cur)}${attrIf('data-change', change)}${attrIf('data-field', field)}${attr('disabled', disabled)}><span>${l}</span></label>`)}</div>`
export const listItem = (v, { action = 'remove-item', disabled = false } = {}) =>
  html`<div class="list-item"><span class="mono grow">${v}</span>${disabled ? '' : html`<button type="button" class="icon-btn" data-action="${action}" title="ลบ" aria-label="ลบ ${v}">${icon('x')}</button>`}</div>`

export function ago(ts) {
  const t = typeof ts === 'number' ? ts : Date.parse(ts)
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 45) return 'เมื่อสักครู่'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} นาทีที่แล้ว`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ชม.ที่แล้ว`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} วันที่แล้ว`
  return new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
}
export const fullTime = ts => new Date(ts).toLocaleString('th-TH')
export const clock = ms => new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })

// How long a room stays open, for a person: never "0 minutes" while it is still open.
export function timeLeft(until, now = Date.now()) {
  const ms = until - now
  if (ms < 60_000) return 'เหลือไม่ถึง 1 นาที'
  const m = Math.ceil(ms / 60_000)
  return m < 60 ? `เหลือ ${m} นาที` : `เหลือ ${Math.floor(m / 60)} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}`
}

export function device(ua = '') {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'อุปกรณ์อื่น'
  const br = /Discord/i.test(ua) ? 'แอป Discord' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'เบราว์เซอร์'
  return `${br} · ${os}`
}

// ---------- dialogs ----------

let dialogSeq = 0
const head = (id, title) => html`<div class="modal-head"><span class="grow" id="${id}">${title}</span><button type="button" class="icon-btn" data-action="close-modal" aria-label="ปิด">${icon('x')}</button></div>`

export function modal({ title, body, foot }) {
  const d = $('#modal')
  const id = `dlg-${++dialogSeq}`
  d.setAttribute('aria-labelledby', id)
  d.innerHTML = frag(html`${head(id, title)}<div class="modal-body">${body}</div><div class="modal-foot">${foot}</div>`)
  if (!d.open) d.showModal()
  return d
}
export function closeModal() { const d = $('#modal'); if (d?.open) d.close() }

// Its own <dialog>, stacked on top: answering never wipes the form a confirmation came from.
// Resolves with the dialog (still in the DOM until resolve returns) on OK, or null.
export function stackedDialog({ title, body, okLabel = 'ยืนยัน', danger = false, cancelLabel = 'ยกเลิก' }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog')
    const id = `dlg-${++dialogSeq}`
    d.setAttribute('aria-labelledby', id)
    d.innerHTML = frag(html`${head(id, title)}<div class="modal-body">${body}</div><div class="modal-foot"><button type="button" class="btn" data-confirm="no">${cancelLabel}</button><button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" data-confirm="yes">${okLabel}</button></div>`)
    document.body.append(d)
    d.showModal()
    let settled = false
    const done = ok => {
      if (settled) return
      settled = true
      d.removeEventListener('click', onClick)
      d.removeEventListener('close', onClose)
      resolve(ok ? d : null)
      if (d.open) d.close()
      d.remove()
    }
    const onClick = e => {
      const b = e.target.closest('[data-confirm]')
      if (b) { e.stopPropagation(); done(b.dataset.confirm === 'yes') }
      else if (e.target.closest('[data-action="close-modal"]')) { e.stopPropagation(); done(false) }
    }
    const onClose = () => done(false)
    d.addEventListener('click', onClick)
    d.addEventListener('close', onClose)
  })
}

export async function confirmDialog({ title, text, okLabel = 'ยืนยัน', danger = false }) {
  return !!(await stackedDialog({ title, body: html`<p class="confirm-text">${text}</p>`, okLabel, danger }))
}

export { esc, raw }
