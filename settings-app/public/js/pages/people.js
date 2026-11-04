import { $, $$, attr, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { avatar, closeModal, confirmDialog, empty, loading, modal, notice, toast, toggle } from '../core/ui.js'
import { ACTIONS, CHANGES, app, channelName, reload, userOf } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

const ROLE_LABEL = { owner: 'Owner', dev: 'Dev', viewer: 'Viewer' }
// Roles are instructions the bot follows, not limits the code enforces (audit R-22, D-4).
export const ROLE_DESC = {
  owner: 'เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง ได้ปุ่มอนุมัติคำสั่งของบอตใน DM',
  dev: 'บอตถูกสั่งให้ทำตามคำสั่งของทีมที่อนุญาต (คุมด้วย AI ไม่ใช่โค้ด) · คำสั่งทีม เช่น /progress-record ยังไม่เปิดใช้ · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
  viewer: 'บอตถูกสั่งให้แค่คุยถามตอบและดูสถานะ (คุมด้วย AI: ข้อความแฝงคำสั่งอาจทำให้หลุดได้ สิ่งที่ล็อกจริงคือสิทธิ์และ hook) · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
}

export function render() {
  const S = app.S
  const ME = app.ME
  const users = [...S.users].sort((a, b) => (b.owner - a.owner) || (b.dm - a.dm) || String(a.name).localeCompare(String(b.name)))
  return html`
  ${S.pending.length ? html`<div class="card attention"><div class="card-head"><h2>คำขอจับคู่รออนุมัติ</h2><span class="badge warn">${S.pending.length}</span></div><div class="card-body">
    <p class="hint card-lead">ใครก็สร้างคำขอได้แค่ส่ง DM หาบอต · ให้เจ้าตัวบอกรหัสที่บอตตอบเขาทางช่องทางอื่น แล้วตรวจว่าตรงกับรหัสและ ID ที่นี่ (ชื่อที่แสดงตั้งซ้ำกับคนอื่นได้) · คำขอหมดอายุใน 1 ชม.</p>
    ${S.pending.map(p => html`<div class="row">${avatar(p.avatar, p.name)}<div class="main-text"><div class="title">${p.name || 'ไม่พบชื่อ'}</div><div class="sub"><span class="mono">${p.senderId}</span> · รหัส <b class="mono">${p.code}</b> · ${p.ageMin} นาทีที่แล้ว</div></div>
      <div class="actions"><button class="btn sm danger" data-action="deny" data-code="${p.code}">ปฏิเสธ</button><button class="btn sm primary" data-action="approve" data-code="${p.code}">อนุมัติ</button></div></div>`)}
  </div></div>` : ''}
  ${renderGroup(store, 'access')}
  <div class="card"><div class="card-head"><h2>ผู้ใช้</h2><span class="badge">${users.length}</span><span class="grow"></span><button class="btn sm primary" data-action="add-user">${icon('plus')}เพิ่มผู้ใช้</button></div><div class="card-body">
    ${users.length ? users.map(u => html`<div class="row">
      ${avatar(u.avatar, u.name)}
      <div class="main-text"><div class="title">${u.name || 'ไม่พบชื่อ'}${u.id === ME.id ? html`<span class="badge">คุณ</span>` : ''}</div><div class="sub">${u.username ? `@${u.username} · ` : ''}<span class="mono">${u.id}</span></div></div>
      <div class="tags">${u.unset ? html`<span class="badge warn">ยังไม่ตั้งบทบาท</span>` : html`<span class="badge ${u.role}">${ROLE_LABEL[u.role]}</span>`}${u.dm && !u.owner ? html`<span class="badge warn">กดอนุมัติได้</span>` : ''}${u.dm ? html`<span class="badge">DM ได้</span>` : html`<span class="badge danger">ปิด DM</span>`}${u.channels.length ? html`<span class="badge">${u.channels.length} ห้อง</span>` : ''}${u.topics.length ? html`<span class="badge">${u.topics.length} หัวข้อ</span>` : ''}</div>
      <div class="actions"><button class="icon-btn" data-action="edit-user" data-id="${u.id}" title="แก้ไข" aria-label="แก้ไข ${u.name || u.id}">${icon('edit')}</button><button class="icon-btn danger" data-action="delete-user" data-id="${u.id}" title="ลบ" aria-label="ลบ ${u.name || u.id}">${icon('trash')}</button></div>
    </div>`) : empty('ยังไม่มีผู้ใช้ กด "เพิ่มผู้ใช้" หรือให้คนนั้น DM หาบอตเพื่อขอจับคู่')}
  </div></div>`
}

function userModal(u) {
  const S = app.S
  const isNew = !u
  // DM off for someone new: the DM allowlist also gets the Allow buttons (audit R-4).
  u = u || { id: '', role: 'dev', dm: false, commands: null, topics: [], name: '' }
  const custom = u.role !== 'owner' && u.commands !== null
  const defaults = S.roleDefaults[u.role] ?? []
  const picked = custom ? u.commands : defaults
  const planned = new Set(S.commandsPlanned ?? [])
  modal({
    title: isNew ? 'เพิ่มผู้ใช้' : `แก้ไข ${u.name || u.id}`,
    body: html`
      ${isNew
        ? html`<div class="field"><label for="u-id">Discord User ID</label><div class="input-row"><input type="text" id="u-id" inputmode="numeric" placeholder="เช่น 123456789012345678" data-enter="lookup-user"><button type="button" class="btn" data-action="lookup-user">ตรวจ</button></div>
            <span class="hint">เปิด Developer Mode ใน Discord (User Settings → Advanced) แล้วคลิกขวาที่ชื่อ → Copy User ID</span><div id="u-preview"></div></div>`
        : html`<div class="hero">${avatar(u.avatar, u.name)}<div class="grow"><b>${u.name || 'ไม่พบชื่อ'}</b><div class="mono muted">${u.id}</div></div></div>`}
      <div class="field"><span class="field-label" id="u-role-label">บทบาท</span><div class="choices" role="radiogroup" aria-labelledby="u-role-label">${['owner', 'dev', 'viewer'].map(r => html`<label class="choice"><input type="radio" name="u-role" value="${r}" data-change="user-role"${attr('checked', u.role === r)}><b>${ROLE_LABEL[r]}</b><span>${ROLE_DESC[r]}</span></label>`)}</div></div>
      <label class="switch-row"><span><b>คุยกับบอตทาง DM ได้</b><span class="hint">ได้ปุ่มอนุมัติคำสั่งของบอตด้วย (กดให้บอตใช้เครื่องมือบนคอมคุณได้) · เปิดให้เฉพาะคนที่ไว้ใจเท่า owner · owner เปิดไว้เสมอ</span></span>${toggle({ id: 'u-dm', on: u.dm || u.role === 'owner', disabled: u.role === 'owner', label: 'คุยกับบอตทาง DM ได้' })}</label>
      <div id="u-commands-field"${attr('hidden', u.role === 'owner')}>
        <label class="switch-row"><span><b>ใช้คำสั่งตามค่าเริ่มต้นของบทบาท</b><span class="hint">ปิดเพื่อเลือกคำสั่งเอง · บอตตรวจตามนี้เอง (คุมด้วย AI ไม่ใช่โค้ด)</span></span>${toggle({ id: 'u-cmd-default', change: 'user-cmd-default', on: !custom, label: 'ใช้คำสั่งตามค่าเริ่มต้นของบทบาท' })}</label>
        <div class="cmd-grid" id="u-cmds"${attr('hidden', !custom)}>${S.commands.map(cmd => html`<label class="check"><input type="checkbox" value="${cmd}"${attr('checked', picked.includes(cmd) || picked.includes('*'))}><span class="mono">${cmd}</span>${planned.has(cmd) ? html`<span class="badge">ยังไม่เปิดใช้</span>` : ''}</label>`)}</div>
      </div>
      <div class="field" style="margin-top:14px"><label for="u-topics">หัวข้อที่คุยได้</label><input type="text" id="u-topics" value="${u.topics.join(', ')}"><span class="hint">คั่นด้วยจุลภาค · เว้นว่าง = ทุกเรื่อง · บอตจำกัดหัวข้อเอง (คุมด้วย AI)</span></div>`,
    foot: html`${isNew ? '' : html`<button type="button" class="btn danger left" data-action="delete-user" data-id="${u.id}">${icon('trash')}ลบผู้ใช้</button>`}
      <button type="button" class="btn" data-action="close-modal">ยกเลิก</button>
      <button type="button" class="btn primary" data-action="save-user" data-id="${u.id}" data-new="${isNew ? '1' : ''}">${icon('check')}บันทึก</button>`,
  })
}

function readUserForm(el) {
  const isNew = el.dataset.new === '1'
  const id = isNew ? $('#u-id').value.trim() : el.dataset.id
  if (!/^\d{17,20}$/.test(id)) throw new Error('User ID ต้องเป็นตัวเลข 17-20 หลัก')
  if (isNew && userOf(id)) throw new Error('มีผู้ใช้นี้อยู่แล้ว กดแก้ไขจากรายชื่อแทน')
  const role = $('input[name="u-role"]:checked').value
  return {
    id,
    role,
    dm: role === 'owner' ? true : $('#u-dm').checked,
    commands: role === 'owner' || $('#u-cmd-default').checked ? null : $$('#u-cmds input:checked').map(x => x.value),
    topics: $('#u-topics').value.split(',').map(s => s.trim()).filter(Boolean),
  }
}

Object.assign(ACTIONS, {
  async approve(el) {
    // The server writes this text from the real state: who it is, and that the DM allowlist gets
    // the Allow/Deny buttons for the bot's tools when the approval mode asks (audit R-4).
    const c = app.S.pending.find(p => p.code === el.dataset.code)?.confirm
      ?? { title: 'อนุมัติการจับคู่?', text: `รหัส ${el.dataset.code}: คนนี้จะได้ปุ่มอนุมัติเครื่องมือเหมือน owner`, danger: true }
    if (!(await confirmDialog({ title: c.title, text: `${c.text} · รหัส ${el.dataset.code}`, okLabel: 'อนุมัติ', danger: c.danger }))) return
    const r = await api('POST', `/api/pairing/${encodeURIComponent(el.dataset.code)}/approve`, { role: 'viewer' })
    toast(r.owner ? 'อนุมัติแล้ว และตั้งเป็น owner คนแรก' : (app.S.status?.running ? 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันให้คนนั้นภายในไม่กี่วินาที' : 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันเมื่อบอตออนไลน์'), 'ok')
    await reload()
  },
  async deny(el) {
    await api('POST', `/api/pairing/${encodeURIComponent(el.dataset.code)}/deny`, {})
    toast('ปฏิเสธแล้ว')
    await reload()
  },

  'add-user'() { userModal(null) },
  'edit-user'(el) { const u = userOf(el.dataset.id); if (u) userModal(u); else toast('ไม่พบผู้ใช้นี้') },

  async 'lookup-user'() {
    const id = $('#u-id')?.value.trim()
    const box = $('#u-preview')
    if (!/^\d{17,20}$/.test(id ?? '')) { box.innerHTML = frag(html`<div style="margin-top:8px">${notice('warn', 'User ID ต้องเป็นตัวเลข 17-20 หลัก')}</div>`); return }
    box.innerHTML = frag(loading())
    try {
      const u = await api('GET', `/api/lookup/${id}`)
      box.innerHTML = frag(html`<div class="hero" style="margin:10px 0 0">${avatar(u.avatar, u.name)}<div class="grow"><b>${u.name}</b><div class="hint">@${u.username}</div></div><span class="badge dev">พบผู้ใช้</span></div>`)
    } catch (e) {
      box.innerHTML = frag(html`<div style="margin-top:8px">${notice('danger', e.message)}</div>`)
    }
  },

  async 'save-user'(el) {
    const f = readUserForm(el)
    const prev = userOf(f.id)
    const selfDemote = f.id === app.ME.id && prev?.role === 'owner' && f.role !== 'owner'
    if (f.role === 'owner' && prev?.role !== 'owner' && !(await confirmDialog({ title: 'ตั้งเป็น owner?', text: 'owner เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง รวมถึงถอด owner คนอื่น ตั้งเฉพาะบัญชีที่ไว้ใจเต็มที่', okLabel: 'ตั้งเป็น owner' }))) return
    if (selfDemote && !(await confirmDialog({ title: 'ถอดสิทธิ์ owner ของตัวเอง?', text: 'คุณจะออกจากระบบทันทีและเข้าแอปนี้ไม่ได้อีก จนกว่า owner คนอื่นจะตั้งคืนให้', okLabel: 'ถอดสิทธิ์', danger: true }))) return
    await api('PUT', `/api/users/${f.id}`, { role: f.role, dm: f.dm, commands: f.commands, topics: f.topics })
    closeModal()
    toast('บันทึกแล้ว', 'ok')
    await reload()
  },

  async 'delete-user'(el) {
    const u = userOf(el.dataset.id)
    if (!u) return
    const self = u.id === app.ME.id
    const rooms = u.channels.map(id => `#${channelName(id)}`)
    const text = `ลบ ${u.name || u.id} ออกจากรายชื่อ DM${rooms.length ? ` และห้อง ${rooms.join(', ')}` : ''}${u.owner ? ' รวมถึงสิทธิ์ owner' : ''} · ห้องที่ไม่เหลือใครจะถูกปิดอัตโนมัติ${self ? ' · คุณจะออกจากระบบทันที' : ''}`
    if (!(await confirmDialog({ title: 'ลบผู้ใช้?', text, okLabel: 'ลบ', danger: true }))) return
    const r = await api('DELETE', `/api/users/${u.id}`)
    closeModal()
    if (r.closedChannels?.length) toast(`ปิดห้องที่ไม่เหลือใครแล้ว ${r.closedChannels.length} ห้อง`)
    toast('ลบผู้ใช้แล้ว', 'ok')
    await reload()
  },
})

Object.assign(CHANGES, {
  'user-role'(el) {
    const owner = el.value === 'owner'
    const dm = $('#u-dm')
    // Leaving owner: DM was forced on, and DM means approval buttons, so it starts off.
    if (!owner && dm.disabled) dm.checked = false
    dm.disabled = owner
    if (owner) dm.checked = true
    $('#u-commands-field').hidden = owner
    const defaults = app.S.roleDefaults[el.value] ?? []
    if ($('#u-cmd-default').checked) for (const cb of $$('#u-cmds input')) cb.checked = defaults.includes(cb.value) || defaults.includes('*')
  },
  'user-cmd-default'(el) { $('#u-cmds').hidden = el.checked },
})
