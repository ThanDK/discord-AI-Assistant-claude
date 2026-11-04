// What the overview's "สิ่งที่ควรตรวจ" says about the settings files. Pure: no DOM work, so the
// renderer tests import it under Bun.
import { html } from '../core/html.js'
import { pageOfGroup } from '../forms/placement.js'

// An internal setting has no field on the page: it is edited in the file that stores it.
const FILE = { config: 'bot.config.json', access: 'access.json ของ plugin' }
const filesOf = list => [...new Set(list.map(l => FILE[l.meta.store] ?? FILE.config))].join(' หรือ ')
const named = list => list.map(l => `${l.meta.title} (${l.meta.at ?? l.path})`).join(', ')

export function settingsChecks(store) {
  const w = []
  // The settings could not be read at all, or a value belongs to no setting.
  const fileBad = store.fileInvalid()
  if (fileBad.length) w.push(['danger', `อ่านไฟล์ตั้งค่าบางส่วนไม่ได้: ${fileBad.map(i => i.message).join(' · ')}`])
  const bad = store.leaves().filter(l => store.invalidOf(l.path))
  const badField = bad.filter(l => !l.meta.internal)
  const badInternal = bad.filter(l => l.meta.internal)
  if (badField.length) w.push(['warn', `ค่าในไฟล์ตั้งค่าไม่ถูกต้อง ${badField.length} ค่า แอปใช้ค่าเริ่มต้นแทน: ${badField.map(l => l.meta.title).join(', ')}`, html`<a class="btn sm" href="#/${pageOfGroup(badField[0].group)}">ดู</a>`])
  if (badInternal.length) w.push(['warn', `ค่าในไฟล์ตั้งค่าไม่ถูกต้อง ${badInternal.length} ค่า แอปใช้ค่าเริ่มต้นแทน: ${named(badInternal)} · แก้ได้ใน ${filesOf(badInternal)} บนคอม`])
  // A value someone set before the field left the page, or by hand, still applies: say so. A
  // locked one is the app's own record (the workspaces, the port), not a choice to review.
  const changed = store.leaves().filter(l => l.meta.internal && !l.meta.locked && !store.invalidOf(l.path) && !store.isDefault(l.path))
  if (changed.length) w.push(['info', `ค่าที่ไม่ได้แสดงบนเว็บ ${changed.length} ค่าถูกตั้งต่างจากค่าเริ่มต้น และยังมีผลอยู่: ${named(changed)} · แก้ได้ใน ${filesOf(changed)} บนคอม`])
  return w
}
