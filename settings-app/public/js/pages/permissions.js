import { $, $$, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { withConfirm } from '../core/api.js'
import { listItem, seg, toast, toggle } from '../core/ui.js'
import { ACTIONS, app, reload } from '../core/state.js'

const LOCK_ITEMS = [
  ['chromeBlocked', 'บอตเข้าถึง Chrome ที่คุณล็อกอินบัญชีไว้ไม่ได้'],
  ['connectorsBlocked', 'ไม่มี connector จาก claude.ai (เช่น Claude Docs)'],
  ['syncedPluginsBlocked', 'ไม่มีปลั๊กอินที่ sync จาก claude.ai (Gmail, Calendar, Slack, Notion …)'],
  ['syncedSkillsBlocked', 'ไม่มี skills ที่ sync จาก claude.ai'],
  ['readsConfined', 'อ่านไฟล์ได้เฉพาะในโฟลเดอร์ของบอตและไฟล์แนบจาก Discord'],
  ['tokenDenied', 'อ่านไฟล์ Bot Token ไม่ได้'],
  ['guardHook', 'hook กันทุกเครื่องมือ: ไม่ออกนอกโฟลเดอร์บอต ไม่แก้ตั้งค่าตัวเอง shell ทำได้เฉพาะตามกฎ'],
  ['hooksOn', 'ปิด hook ทั้งหมดจากไฟล์ตั้งค่าของผู้ใช้ไม่ได้ (disableAllHooks: false)'],
]
const LISTS = [['allow', 'อนุญาต'], ['ask', 'ถามก่อน'], ['deny', 'ห้าม']]

const restartText = () => (app.S.status?.running ? 'รีสตาร์ตบอตเพื่อให้มีผล' : 'มีผลเมื่อเปิดบอตครั้งถัดไป')

export function render() {
  const S = app.S
  const P = S.permissions
  const broad = new Set((P.broad ?? []).map(b => `${b.list}:${b.rule}`))
  const askHint = S.config.permissionMode === 'dontAsk' ? 'โหมด "ทำเฉพาะที่อนุญาต" อยู่: กฎนี้ถูกปฏิเสธเหมือน "ห้าม"' : 'ส่งปุ่มอนุมัติไปที่ DM ของทุกคนที่คุย DM ได้ (กดครั้งเดียว = ทำได้เหมือน "อนุญาต")'
  return html`
  <div class="card"><div class="card-head"><h2>ชุดสิทธิ์สำเร็จรูป</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
    ${Object.entries(P.presets).map(([k, p]) => html`<div class="row wrap"><div class="main-text"><div class="title">${p.label}</div><div class="sub mono">${p.rules.join('   ')}</div></div>${seg(`preset-${k}`, [['allow', 'อนุญาต'], ['ask', 'ถามก่อน'], ['deny', 'ห้าม']], p.mode, { label: p.label })}</div>`)}
  </div></div>
  <div class="card"><div class="card-head"><h2>กฎเพิ่มเติม</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
    <p class="hint card-lead">รูปแบบเดียวกับ permission ของ Claude Code เช่น <span class="mono">Bash(npm test:*)</span> · <span class="mono">Read(./docs/**)</span> · <span class="mono">WebFetch(domain:github.com)</span> · กฎ "ห้าม" ชนะทุกกฎ · กฎที่ให้รันโค้ดอะไรก็ได้ (เช่น <span class="mono">Bash(npm:*)</span>) แอปจะถามก่อนบันทึก</p>
    <div class="grid cols-3 tight">${[['allow', 'อนุญาต', 'ทำได้ทันทีโดยไม่ถาม'], ['ask', 'ถามก่อน', askHint], ['deny', 'ห้าม', 'ปฏิเสธเสมอ']].map(([k, l, d]) => html`<div class="rule-col">
      <div class="rule-head ${k}"><b>${l}</b><span class="hint">${d}</span></div>
      <div class="list-edit" id="rules-${k}">${P.custom[k].map(r => broad.has(`${k}:${r}`) ? html`<div class="list-item broad"><span class="mono grow">${r}</span><span class="badge danger">กว้างเกินไป</span><button type="button" class="icon-btn" data-action="remove-item" title="ลบ" aria-label="ลบ ${r}">${icon('x')}</button></div>` : listItem(r))}</div>
      <div class="input-row"><input type="text" placeholder="เพิ่มกฎ" aria-label="เพิ่มกฎ ${l}" data-enter="add-rule" data-list="${k}"><button type="button" class="btn" data-action="add-rule" data-list="${k}" aria-label="เพิ่มกฎ ${l}">${icon('plus')}</button></div>
    </div>`)}</div>
  </div><div class="card-foot"><button class="btn primary" data-action="save-permissions">${icon('check')}บันทึกสิทธิ์</button></div></div>
  <div class="card"><div class="card-head"><h2>Hooks</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
    <p class="hint card-lead">สคริปต์ที่ Claude Code รันเองทุกครั้ง ไม่ขึ้นกับว่า AI ตัดสินใจอย่างไร</p>
    ${Object.entries(S.hooks).map(([k, h]) => {
      // The real state (audit R-46, D-10): a missing guard shows as missing, and saving reinstalls it.
      const guardOff = k === 'guard' && !h.on
      return html`<label class="switch-row"><span><b>${h.label}</b>${guardOff ? html`<span class="hint danger-text">${icon('alert', 'danger')}ยังไม่ได้ติดตั้ง · กดบันทึก hooks เพื่อติดตั้งคืน</span>` : ''}</span>${guardOff ? html`<span class="badge danger">ปิดอยู่</span>` : ''}${toggle({ id: `hook-${k}`, on: h.on, disabled: k === 'guard', label: h.label })}</label>`
    })}
  </div><div class="card-foot"><button class="btn primary" data-action="save-hooks">${icon('check')}บันทึก hooks</button></div></div>
  <div class="card"><div class="card-head"><h2>การล็อกความปลอดภัย</h2><span class="badge owner">ล็อกถาวร</span></div><div class="card-body">
    <p class="hint card-lead">บอตรับข้อความจาก Discord จึงถูกล็อกเหล่านี้ไว้เสมอ แอปใส่ค่าซ้ำทุกครั้งที่บันทึก แก้จากหน้านี้ไม่ได้โดยตั้งใจ</p>
    ${LOCK_ITEMS.map(([k, l]) => html`<div class="row">${icon(S.lockdown[k] ? 'check' : 'alert', S.lockdown[k] ? 'ok' : 'danger')}<div class="main-text"><div class="title">${l}</div></div><span class="badge ${S.lockdown[k] ? 'dev' : 'danger'}">${S.lockdown[k] ? 'ล็อกแล้ว' : 'ยังไม่ล็อก'}</span></div>`)}
  </div></div>`
}

const listValues = sel => $$(`${sel} .list-item .mono`).map(x => x.textContent)

Object.assign(ACTIONS, {
  'add-rule'(el) {
    const list = el.dataset.list
    const input = el.tagName === 'INPUT' ? el : el.closest('.input-row').querySelector('input')
    const v = input.value.trim()
    if (!v) return
    if (listValues(`#rules-${list}`).includes(v)) { toast('มีรายการนี้อยู่แล้ว'); return }
    $(`#rules-${list}`).insertAdjacentHTML('beforeend', frag(listItem(v)))
    input.value = ''
    input.focus()
  },
  'remove-item'(el) { el.closest('.list-item')?.remove() },

  async 'save-permissions'() {
    const presets = {}
    for (const k of Object.keys(app.S.permissions.presets)) presets[k] = $(`input[name="preset-${k}"]:checked`)?.value
    const custom = Object.fromEntries(LISTS.map(([k]) => [k, listValues(`#rules-${k}`)]))
    // The server decides what is too broad and asks through a 428 (audit R-24).
    const r = await withConfirm('PUT', '/api/permissions', { presets, custom })
    if (!r) return
    toast(r.restart ? `บันทึกสิทธิ์แล้ว ${restartText()}` : 'บันทึกแล้ว ไม่มีกฎที่เปลี่ยน', 'ok')
    await reload()
  },

  async 'save-hooks'() {
    const body = {}
    for (const k of Object.keys(app.S.hooks)) body[k] = $(`#hook-${k}`).checked
    const r = await withConfirm('PUT', '/api/hooks', body)
    if (!r) return
    toast(r.restart ? `บันทึก hooks แล้ว ${restartText()}` : 'บันทึกแล้ว ไม่มี hook ที่เปลี่ยน', 'ok')
    await reload()
  },
})
