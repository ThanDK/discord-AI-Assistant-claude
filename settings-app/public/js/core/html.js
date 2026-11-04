// All markup goes through html``, which escapes every interpolated value unless that value is
// itself html`` output, so Discord names and channel names can never inject markup.
// Pure: no DOM access at import time, so the renderer tests can import it under Bun.

const RAW = Symbol('raw')
export const raw = s => ({ [RAW]: String(s) })
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export function frag(v) {
  if (v == null || v === false) return ''
  if (Array.isArray(v)) return v.map(frag).join('')
  if (typeof v === 'object' && RAW in v) return v[RAW]
  return esc(v)
}
export function html(strings, ...vals) {
  let out = strings[0]
  for (let i = 0; i < vals.length; i++) out += frag(vals[i]) + strings[i + 1]
  return raw(out)
}
export const $ = (s, el = document) => el.querySelector(s)
export const $$ = (s, el = document) => [...el.querySelectorAll(s)]
export const attr = (name, on) => (on ? raw(` ${name}`) : '')
// An attribute with a value only when the value is set: attrIf('aria-label', label).
export const attrIf = (name, v) => (v == null || v === '' ? '' : raw(` ${name}="${esc(v)}"`))
