// Every settings group no other page shows (security, system, and any group a later schema
// adds), plus the invariants that stay hard-coded.
import { html } from '../core/html.js'
import { notice } from '../core/ui.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup, renderLocked } from '../forms/render.js'
import { groupsOnPage } from '../forms/placement.js'

export function render() {
  const groups = groupsOnPage('system', store.groups())
  const fileBad = store.fileInvalid()
  return html`
  ${fileBad.length ? notice('danger', html`อ่านไฟล์ตั้งค่าบางส่วนไม่ได้: ${fileBad.map(i => i.message).join(' · ')}`) : ''}
  ${groups.map(id => renderGroup(store, id))}
  ${renderLocked(store.info?.locked)}`
}
