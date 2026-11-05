import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { clock, closeModal, confirmDialog, empty, loading, modal, notice, stackedDialog, toast } from '../core/ui.js'
import { ACTIONS } from '../core/state.js'

// W1 (ROADMAP 1.3): prepare the folders the bot can work in, each with its own CLAUDE.md,
// locked settings.json and guard policy. W2 (1.4): switch the bot to one, or move the coordinator
// out of the repo; the app runs it in the background (lib/botctl.ts) and this page follows it.
const TEMPLATES = [['blank', 'ว่าง'], ['coordinator', 'สำเนาของ coordinator (คำสั่ง บทบาท และสิทธิ์)'], ['blender', 'งาน Blender (ยังไม่มีเครื่องมือ Blender)']]
const TEMPLATE_LABEL = Object.fromEntries(TEMPLATES)
const KIND_TEXT = { switch: 'สลับ workspace', move: 'ย้าย workspace ออกจาก repo', start: 'เปิดบอต', stop: 'ปิดบอต', restart: 'รีสตาร์ตบอต' }
const STATE_TEXT = { running: 'กำลังทำ', done: 'สำเร็จ', 'rolled-back': 'ไม่สำเร็จ จึงย้อนกลับแล้ว', failed: 'ไม่สำเร็จ และย้อนกลับไม่ได้: ตรวจบนคอม', interrupted: 'ค้างอยู่ (แอปหยุดระหว่างทำ)' }
const STATE_KIND = { running: 'info', done: 'ok', 'rolled-back': 'warn', failed: 'danger', interrupted: 'warn' }
const STEP_TEXT = {
  stop: 'หยุดบอต (ไม่แจ้ง owner)', flip: 'เปลี่ยน workspace ที่ใช้', generate: 'สร้างไฟล์ของบอตและตรวจ lockdown', 'guard-check': 'ตรวจว่าด่านตรวจทำงาน', launch: 'เตรียมการเปิด',
  start: 'เปิดบอต', verify: 'รอ Discord server ของบอตขึ้น', copy: 'คัดลอกโฟลเดอร์', check: 'ตรวจโฟลเดอร์ใหม่', 'remove-copy': 'ลบสำเนาที่คัดลอกไว้',
}
const stepText = s => (s.startsWith('rollback-') ? `ย้อนกลับ: ${STEP_TEXT[s.slice(9)] ?? s.slice(9)}` : STEP_TEXT[s] ?? s)
const RECENT_MS = 30 * 60_000
let W = null // the last GET /api/workspaces
let md = null // the CLAUDE.md being edited: { id, hash }
let pollTimer = null

export function render() {
  return html`<div class="card"><div class="card-head"><h2>Workspace</h2></div>
    <div class="card-body"><div id="ws-op"></div><div id="ws-body">${loading()}</div></div></div>
  <div class="card"><div class="card-head"><h2>สร้าง workspace ใหม่</h2></div><div class="card-body">
    <p class="hint card-lead">แอปสร้างโฟลเดอร์ใหม่เอง (ไม่มีการพิมพ์ path) พร้อม CLAUDE.md, settings.json ที่ล็อกครบ และด่านตรวจของ workspace นั้น · บอตยังทำงานที่เดิมจนกว่าจะสลับ</p>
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

function row(w, busy) {
  const canRemove = !w.active && !w.legacy
  const canSwitch = W.switchable && !w.active && w.valid && w.exists
  return html`<div class="row wrap">${icon(!w.valid || !w.exists ? 'alert' : w.active ? 'check' : 'folder', !w.valid || !w.exists ? 'danger' : w.active ? 'ok' : '')}
    <div class="main-text"><div class="title">${w.label} <span class="sub mono">${w.id}</span></div>
      <div class="sub mono">${w.path}${w.template ? ` · ${TEMPLATE_LABEL[w.template] ?? w.template}` : ''}</div></div>
    ${badges(w)}
    <button class="btn sm" data-action="ws-claude" data-id="${w.id}">${icon('list')}CLAUDE.md</button>
    <button class="btn sm" data-action="ws-preflight" data-id="${w.id}">${icon('check')}ตรวจความพร้อม</button>
    <button class="btn sm" data-action="ws-rename" data-id="${w.id}">${icon('edit')}เปลี่ยนชื่อ</button>
    ${canSwitch ? html`<button class="btn sm primary" data-action="ws-switch" data-id="${w.id}"${busy ? ' disabled' : ''}>${icon('refresh')}สลับไปใช้</button>` : ''}
    ${w.legacy && w.valid ? html`<button class="btn sm" data-action="ws-move" data-id="${w.id}"${busy ? ' disabled' : ''}>${icon('external')}ย้ายออกจาก repo</button>` : ''}
    ${canRemove ? html`<button class="btn sm danger" data-action="ws-remove" data-id="${w.id}">${icon('trash')}เอาออก</button>` : ''}</div>`
}

// The switch or move in progress, or the last one (for a while), with its steps.
function opView(ctl) {
  const op = ctl.current
  if (!op || (op.state !== 'running' && op.state !== 'interrupted' && Date.now() - op.updatedAt > RECENT_MS)) return ''
  const what = op.kind === 'switch' ? `${KIND_TEXT.switch} ${op.from} → ${op.to}` : `${KIND_TEXT[op.kind] ?? op.kind} ${op.to}`
  const head = html`${what}: ${STATE_TEXT[op.state] ?? op.state} · ${clock(op.updatedAt)}${op.error ? html`<div class="sub">${op.error}</div>` : ''}`
  const choices = op.state === 'interrupted' ? html`${op.kind === 'switch' ? html`<button class="btn sm primary" data-action="ws-resolve" data-choice="continue">ทำต่อ (ไป ${op.to})</button>` : ''}
    <button class="btn sm" data-action="ws-resolve" data-choice="rollback">ย้อนกลับ${op.kind === 'switch' ? ` (ไป ${op.from})` : ''}</button>
    <button class="btn sm" data-action="ws-resolve" data-choice="dismiss">ปิดแจ้งเตือน</button>` : ''
  const steps = op.steps.map(s => html`<div class="row">${icon(s.ok ? 'check' : 'alert', s.ok ? 'ok' : 'danger')}<div class="main-text">${stepText(s.step)}${s.note ? html`<div class="sub mono">${s.note}</div>` : ''}</div><span class="sub">${clock(s.at)}</span></div>`)
  return html`${notice(STATE_KIND[op.state] ?? 'info', head, choices)}${steps.length ? html`<details${op.state === 'running' ? ' open' : ''}><summary>ขั้นตอน (${steps.length})</summary>${steps}</details>` : ''}
    <p class="hint">สลับหรือย้ายได้อีก ${Math.max(0, ctl.limit.max - ctl.limit.used)} จาก ${ctl.limit.max} ครั้งในชั่วโมงนี้</p>`
}

export async function mount() {
  const body = $('#ws-body')
  if (!body) return
  clearTimeout(pollTimer)
  const [list, ctl] = await Promise.all([
    api('GET', '/api/workspaces').catch(e => { toast(e.message, 'danger'); return null }),
    api('GET', '/api/botctl').catch(() => null),
  ])
  W = list
  if (!W) { body.innerHTML = frag(empty('อ่านรายการ workspace ไม่ได้')); return }
  const running = ctl?.current?.state === 'running' || ctl?.busy === true
  const op = $('#ws-op')
  if (op) op.innerHTML = ctl ? frag(opView(ctl)) : ''
  body.innerHTML = frag(html`<p class="hint card-lead">workspace ใหม่อยู่ใน <span class="mono">${W.root}</span> · ข้อความที่ส่งมาระหว่างสลับ (ราว 15-60 วินาที) บอตจะไม่เห็น</p>${W.workspaces.map(w => row(w, running))}`)
  // While a switch runs the page follows it, then shows the result.
  if (running) pollTimer = setTimeout(() => { if ($('#ws-body')) mount() }, 2000)
}

const byId = el => W?.workspaces.find(w => w.id === el.dataset.id)

async function activate(w, body) {
  try {
    return await api('POST', `/api/workspaces/${w.id}/activate`, body)
  } catch (e) {
    // The bot used a tool a moment ago: it may be in the middle of an answer.
    if (e.status === 409 && e.data?.busy && !body.force) {
      if (!(await confirmDialog({ title: 'บอตอาจกำลังทำงานอยู่', text: `${e.message} · ถ้าสลับตอนนี้ งานที่ทำค้างอยู่จะหยุดกลางคัน`, okLabel: 'สลับทันที', danger: true }))) return null
      return activate(w, { ...body, force: true })
    }
    toast(e.message, 'danger')
    return null
  }
}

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
  async 'ws-switch'(el) {
    const w = byId(el)
    if (!w) return
    const d = await stackedDialog({
      title: `สลับบอตไปใช้ ${w.label}?`,
      body: html`<p class="confirm-text">ถ้าบอตเปิดอยู่: แอปจะหยุดบอต (ไม่ส่ง DM แจ้ง owner) เปลี่ยนไปใช้โฟลเดอร์ <span class="mono">${w.path}</span> สร้างไฟล์ของบอตใหม่ แล้วเปิดบอตอีกครั้ง ถ้าขั้นไหนไม่สำเร็จจะย้อนกลับไปที่เดิมเอง · ถ้าบอตปิดอยู่: เปลี่ยน workspace อย่างเดียว ใช้ครั้งถัดไปที่เปิดบอต</p>
        ${w.legacy ? '' : notice('info', 'ครั้งแรกที่บอตใช้โฟลเดอร์นี้ Claude Code ต้อง trust ก่อน: บนคอม เปิด claude ในโฟลเดอร์นี้หนึ่งครั้งแล้วกดยอมรับ ไม่อย่างนั้นบอตจะไม่ขึ้นและการสลับย้อนกลับเอง')}
        <label class="row"><input type="checkbox" id="ws-resume"> ทำต่อจากรอบการทำงานล่าสุดของ workspace นี้ (ถ้ายังใหม่และไม่ใหญ่เกินไป)</label>`,
      okLabel: 'สลับ',
    })
    if (!d) return
    const r = await activate(w, { resume: d.querySelector('#ws-resume')?.checked ? 'auto' : 'fresh' })
    if (!r) return
    toast(`เริ่มสลับไป ${w.id} แล้ว`, 'ok')
    await mount()
  },
  async 'ws-move'(el) {
    const w = byId(el)
    if (!w) return
    if (!(await confirmDialog({ title: `ย้าย ${w.label} ออกจาก repo?`, text: `ปิดบอตก่อน · แอปคัดลอกโฟลเดอร์ ${w.path} ทั้งหมดไปที่ ${W.root}\\${w.id} แล้วให้ workspace นี้ใช้โฟลเดอร์ใหม่ (โฟลเดอร์เดิมยังอยู่ ไม่ถูกลบ) · ก่อนเปิดบอตครั้งถัดไป ต้อง trust โฟลเดอร์ใหม่ใน Claude Code บนคอม · หลังย้าย CLAUDE.md ของ workspace นี้แก้ได้ในแอป และไม่ตาม bot/CLAUDE.md ใน git อีก`, okLabel: 'ย้าย' }))) return
    const r = await api('POST', `/api/workspaces/${w.id}/move`, {}).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    toast(`เริ่มย้าย ${w.id} แล้ว`, 'ok')
    await mount()
  },
  async 'ws-resolve'(el) {
    const choice = el.dataset.choice
    const r = await api('POST', '/api/botctl/resolve', { action: choice }).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    toast(choice === 'dismiss' ? 'ปิดแจ้งเตือนแล้ว' : 'เริ่มแก้งานที่ค้างแล้ว', 'ok')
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
    toast('บันทึก CLAUDE.md แล้ว (มีผลกับบอตเมื่อเริ่มรอบการทำงานใหม่ใน workspace นี้)', 'ok')
    closeModal()
  },
  async 'ws-preflight'(el) {
    const w = byId(el)
    const r = await api('GET', `/api/workspaces/${w.id}/preflight`).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    const mark = c => (c.ok === true ? icon('check', 'ok') : c.ok === false ? icon('alert', 'danger') : icon('info'))
    modal({
      title: `ความพร้อม · ${w.label}`,
      body: html`${r.ready ? notice('ok', 'พร้อมสำหรับการสลับ (ข้อที่มีเครื่องหมาย i แอปตรวจเองไม่ได้)') : notice('danger', 'ยังไม่พร้อม: ดูข้อที่มีเครื่องหมายเตือน')}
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
    if (!(await confirmDialog({ title: `เอา ${w.label} ออกจากรายการ?`, text: `โฟลเดอร์ ${w.path} และไฟล์ข้างในยังอยู่ (ลบเองได้ภายหลัง) · กฎของด่านตรวจของ workspace นี้ถูกลบ`, okLabel: 'เอาออก', danger: true }))) return
    const r = await api('DELETE', `/api/workspaces/${w.id}`).catch(e => { toast(e.message, 'danger'); return null })
    if (!r) return
    toast(`เอา ${w.id} ออกแล้ว · โฟลเดอร์ยังอยู่ที่ ${r.path}`, 'ok')
    await mount()
  },
})
