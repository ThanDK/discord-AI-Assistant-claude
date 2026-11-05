import { html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { empty } from '../core/ui.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

// ROADMAP 2.3, ADR-003 §7: the workers who take tasks from the director. The list is the setting
// `director.workers` (edited with the generic records widget, saved by the save bar); the second
// card tells each dev how to start, from the saved list only.
export function render() {
  const workers = Object.entries(store.saved('director.workers') ?? {})
  const repo = store.saved('director.memoryRepo') ?? ''
  return html`${renderGroup(store, 'workers')}
    <div class="card"><div class="card-head"><h2>ให้ worker เริ่มรับงาน</h2></div><div class="card-body">
      <p class="hint card-lead">งานคือ Issue ใน repo <span class="mono">${repo}</span> ที่มี label <span class="mono">worker:&lt;id&gt;</span> · dev ติดตั้ง worker kit จากโฟลเดอร์ <span class="mono">worker-kit</span> ของ repo นี้ บัญชี GitHub ของ dev ต้องเป็น collaborator ที่เขียน repo memory ได้ และ label ของแต่ละ worker ต้องสร้างใน repo memory ก่อน (คำสั่งอยู่ใน README ของ repo memory)</p>
      ${workers.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>worker</th><th>GitHub</th><th>label</th><th>คำสั่งที่ dev พิมพ์ใน Claude Code</th></tr></thead><tbody>
        ${workers.map(([id, w]) => {
          const cmd = `/director-inbox ${id} ${repo}`
          return html`<tr><td>${w.label}</td><td class="mono">${w.github || '—'}</td><td class="mono">worker:${id}</td>
            <td><span class="mono">${cmd}</span> <button class="icon-btn" data-action="copy" data-text="${cmd}" title="คัดลอก" aria-label="คัดลอกคำสั่งของ ${w.label}">${icon('copy')}</button></td></tr>`
        })}</tbody></table></div>` : empty('ยังไม่มี worker: เพิ่มในการ์ดด้านบนแล้วกดบันทึก')}
    </div></div>`
}
