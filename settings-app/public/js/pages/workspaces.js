import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { closeModal, confirmDialog, empty, loading, modal, notice, toast } from '../core/ui.js'
import { ACTIONS } from '../core/state.js'

// W1 (ROADMAP 1.3): prepare the folders the bot can work in, each with its own CLAUDE.md,
// locked settings.json and guard policy. Switching the bot to one arrives with W2 (1.4).
const TEMPLATES = [['blank', 'ว่าง'], ['coordinator', 'สำเนาของ coordinator (คำสั่ง บทบาท และสิทธิ์)'], ['blender', 'งาน Blender (ยังไม่มีเครื่องมือ Blender)']]
const TEMPLATE_LABEL = Object.fromEntries(TEMPLATES)
let W = null // the last GET /api/workspaces
let md = null // the CLAUDE.md being edited: { id, hash }

export function render() {
  return html`<div class="card"><div class="card-head"><h2>Workspace</h2><span class="badge">สลับได้ในเฟส W2</span></div>
    <div class="card-body" id="ws-body">${loading()}</div></div>
  <div class="card"><div class="card-head"><h2>สร้าง workspace ใหม่</h2></div><div class="card-body">
    <p class="hint card-lead">แอปสร้างโฟลเดอร์ใหม่เอง (ไม่มีการพิมพ์ path) พร้อม CLAUDE.md, settings.json ที่ล็อกครบ และ guard ของ workspace นั้น · บอตยังทำงานที่เดิมจนกว่าจะสลับ</p>
    <div class="grid cols-3 tight">
      <div class="field"><label for="ws-id">ชื่อ (a-z, 0-9, -)</label><input type="text" id="ws-id" maxlength="32" placeholder="เช่น blender" autocomplete="off"></div>
      <div class="field"><label for="ws-label">ชื่อที่แสดง</label><input type="text" id="ws-label" maxlength="40" placeholder="เช่น งาน Blender"></div>
      <div class="field"><label for="ws-template">แบบเริ่มต้น</label><select id="ws-template">${TEMPLATES.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select></div>
    </div>
    <div class="row"><span class="grow"></span><button class="btn primary" data-action="ws-create">${icon('plus')}สร้าง</button></div>
  </div></div>`
}

function badges(w) {
  if (!w.valid) return html`<span class="badge danger">โฟลเดอร์ไม่ถูกต้อง</span>`
  if (!w.exists) return html`<span class="badge danger">ไม่พบโฟลเดอร์</span>`
  return html`${w.active ? html`<span class="badge dev">ใช้อยู่</span>` : ''}${w.legacy ? html`<span class="badge">อยู่ใน repo</span>` : ''}`
}

function row(w) {
  const canRemove = !w.active && !w.legacy
  return html`<div class="row wrap">${icon(!w.valid || !w.exists ? 'alert' : w.active ? 'check' : 'folder', !w.valid || !w.exists ? 'danger' : w.active ? 'ok' : '')}
    <div class="main-text"><div class="title">${w.label} <span class="sub mono">${w.id}</span></div>
      <div class="sub mono">${w.path}${w.template ? ` · ${TEMPLATE_LABEL[w.template] ?? w.template}` : ''}</div></div>
    ${badges(w)}
    <button class="btn sm" data-action="ws-claude" data-id="${w.id}">${icon('list')}CLAUDE.md</button>
    <button class="btn sm" data-action="ws-preflight" data-id="${w.id}">${icon('check')}ตรวจความพร้อม</button>
    <button class="btn sm" data-action="ws-rename" data-id="${w.id}">${icon('edit')}เปลี่ยนชื่อ</button>
    <button class="btn sm" disabled title="สลับได้ในเฟส W2">${icon('refresh')}สลับไปใช้</button>
    ${canRemove ? html`<button class="btn sm danger" data-action="ws-remove" data-id="${w.id}">${icon('trash')}เอาออก</button>` : ''}</div>`
}

export async function mount() {
  const body = $('#ws-body')
  if (!body) return
  W = await api('GET', '/api/workspaces').catch(e => { toast(e.message, 'danger'); return null })
  if (!W) { body.innerHTML = frag(empty('อ่านรายการ workspace ไม่ได้')); return }
  body.innerHTML = frag(html`<p class="hint card-lead">workspace ใหม่อยู่ใน <span class="mono">${W.root}</span></p>${W.workspaces.map(row)}`)
}

const byId = el => W?.workspaces.find(w => w.id === el.dataset.id)

Object.assign(ACTIONS, {
  async 'ws-create'() {
    const body = { id: $('#ws-id').value.trim(), label: $('#ws-label').value.trim(), template: $('#ws-template').value }
    if (!body.id) { toast('ใส่ชื่อ workspace ก่อน', 'danger'); return }
    const r = await api('POST', '/api/workspaces', body).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    toast(`สร้าง workspace ${r.workspace.id} แล้ว`, 'ok')
    $('#ws-id').value = ''
    $('#ws-label').value = ''
    await mount()
  },
  async 'ws-claude'(el) {
    const w = byId(el)
    const r = await api('GET', `/api/workspaces/${w.id}/claude-md`).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    md = { id: w.id, hash: r.hash }
    modal({
      title: `CLAUDE.md · ${w.label}`,
      body: html`${r.editable ? html`<p class="hint">คำสั่งประจำของบอตใน workspace นี้ (ไม่เกิน ${r.max / 1024} KB) · ห้ามใส่ลิงก์เข้าระบบ key หรือ token: บอตอ่านไฟล์นี้และอาจยกไปตอบใน Discord</p>`
        : notice('info', 'CLAUDE.md ของ workspace ใน bot/ อยู่ใน git: แก้ผ่าน commit จึงดูได้อย่างเดียว')}
        <textarea id="ws-md" class="mono" rows="18" maxlength="${r.max}" aria-label="CLAUDE.md"${r.editable ? '' : ' readonly'}>${r.text}</textarea>`,
      foot: html`<button class="btn" data-action="close-modal">ปิด</button>${r.editable ? html`<button class="btn primary" data-action="ws-claude-save">บันทึก</button>` : ''}`,
    })
  },
  async 'ws-claude-save'() {
    if (!md) return
    const r = await api('PUT', `/api/workspaces/${md.id}/claude-md`, { text: $('#ws-md').value, from: md.hash }).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    md.hash = r.hash
    toast('บันทึก CLAUDE.md แล้ว (มีผลกับบอตเมื่อเริ่ม session ใน workspace นี้)', 'ok')
    closeModal()
  },
  async 'ws-preflight'(el) {
    const w = byId(el)
    const r = await api('GET', `/api/workspaces/${w.id}/preflight`).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    const mark = c => (c.ok === true ? icon('check', 'ok') : c.ok === false ? icon('alert', 'danger') : icon('info'))
    modal({
      title: `ความพร้อม · ${w.label}`,
      body: html`${r.ready ? notice('ok', 'พร้อมสำหรับการสลับ (ส่วนที่ตรวจได้ตอนนี้)') : notice('danger', 'ยังไม่พร้อม: ดูข้อที่มีเครื่องหมายเตือน')}
        ${r.checks.map(c => html`<div class="row">${mark(c)}<div class="main-text">${c.text}</div></div>`)}`,
      foot: html`<button class="btn" data-action="close-modal">ปิด</button>`,
    })
  },
  async 'ws-rename'(el) {
    const w = byId(el)
    modal({
      title: `เปลี่ยนชื่อที่แสดง · ${w.id}`,
      body: html`<div class="field"><label for="ws-new-label">ชื่อที่แสดง</label><input type="text" id="ws-new-label" maxlength="40" value="${w.label}"></div>`,
      foot: html`<button class="btn" data-action="close-modal">ยกเลิก</button><button class="btn primary" data-action="ws-rename-save" data-id="${w.id}">บันทึก</button>`,
    })
  },
  async 'ws-rename-save'(el) {
    const r = await api('PATCH', `/api/workspaces/${el.dataset.id}`, { label: $('#ws-new-label').value }).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    closeModal()
    await mount()
  },
  async 'ws-remove'(el) {
    const w = byId(el)
    if (!(await confirmDialog({ title: `เอา ${w.label} ออกจากรายการ?`, text: `โฟลเดอร์ ${w.path} และไฟล์ข้างในยังอยู่ (ลบเองได้ภายหลัง) · guard policy ของ workspace นี้ถูกลบ`, okLabel: 'เอาออก', danger: true }))) return
    const r = await api('DELETE', `/api/workspaces/${w.id}`).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    toast(`เอา ${w.id} ออกแล้ว · โฟลเดอร์ยังอยู่ที่ ${r.path}`, 'ok')
    await mount()
  },
})
