import { $, $$, attr, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { avatar, clock, closeModal, confirmDialog, empty, modal, notice, timeLeft, toast } from '../core/ui.js'
import { ACTIONS, CHANGES, app, channelName, isOpen, nameOf, reload } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { slashChecks } from './overview-checks.js'

// One room on the list: who may use it and whether it is open now. It is opened with /on in the room,
// where people see it, so the only switch here is the one that closes.
function roomRow(c) {
  const open = isOpen(c)
  const who = c.allowFrom.length ? c.allowFrom.map(nameOf).join(', ') : 'ทุกคนในห้อง'
  const state = open
    ? `เปิดอยู่ถึง ${clock(c.openUntil)}${c.openBy ? ` · เปิดโดย ${nameOf(c.openBy)}` : ''} · บอตอ่านทุกข้อความของคนที่ใช้ได้`
    : c.draining
      ? 'เพิ่งปิด: บอตส่งงานที่ค้างอยู่ได้อีกไม่นาน แต่ไม่มีใครเรียกบอตได้แล้ว'
      : 'ปิดอยู่: บอตไม่เห็นข้อความในห้องนี้ · สั่ง /on ในห้องเพื่อเปิด'
  return html`<div class="row">
    <span class="ch-icon ${open ? 'on' : ''}">${icon('hash')}</span>
    <div class="main-text"><div class="title">${c.missing ? c.id : c.name}</div><div class="sub">ใช้ได้: ${who}</div><div class="sub">${c.missing ? 'ห้องนี้ไม่มีใน Discord แล้ว' : state}</div></div>
    <div class="tags">${open
      ? html`<span class="badge dev">${icon('clock')}<span data-until="${c.openUntil}">${timeLeft(c.openUntil)}</span></span>`
      : html`<span class="badge">${c.draining ? 'กำลังปิด' : 'ปิดอยู่'}</span>`}${c.allowFrom.length ? '' : html`<span class="badge warn">ทุกคน</span>`}</div>
    <div class="actions">${open ? html`<button class="btn sm primary" data-action="close-room" data-id="${c.id}">ปิดตอนนี้</button>` : ''}${c.missing
      ? html`<button class="btn sm danger" data-action="delete-channel" data-id="${c.id}">${icon('trash')}ลบ</button>`
      : html`<button class="btn sm" data-action="edit-channel" data-id="${c.id}">แก้ไข</button>`}</div>
  </div>`
}

function commandsCard() {
  const minutes = store.value('listen.defaultMinutes')
  const commands = [
    ['/on', `เปิดให้บอตอ่านทุกข้อความในห้องนี้โดยไม่ต้องเรียก และปิดเองเมื่อครบเวลา · ปกติ ${minutes} นาที หรือเลือก minutes เองได้ 1-480 นาที · คนในห้องเห็นข้อความว่าบอตเปิดอยู่ และบอตบอกอีกครั้งเมื่อหมดเวลา`],
    ['/off', 'ปิดบอตในห้องนี้ทันที · งานที่บอตทำค้างอยู่ยังตอบกลับได้อีกไม่เกิน 10 นาที แต่ไม่มีใครเรียกบอตได้แล้ว'],
    ['/clear', 'ลบข้อความของบอตใน 20 ข้อความล่าสุดของห้อง โดยนับข้อความของทุกคนรวมกัน · owner เลือก all เพื่อลบทั้ง 20 ข้อความได้ · ไม่แตะข้อความที่ pin และบอตไม่ลืมสิ่งที่คุยไว้ · ใน DM ลบได้เฉพาะข้อความของบอต'],
    ['/help', 'ดูว่าแต่ละคำสั่งทำอะไร คุณใช้คำสั่งไหนได้บ้าง และห้องนี้เปิดอยู่หรือไม่ · ทุกคนเรียกได้ทั้งในห้องและใน DM และเห็นคำตอบคนเดียว'],
  ]
  return html`<div class="card"><div class="card-head"><h2>คำสั่งในห้อง</h2></div><div class="card-body">
    <p class="hint card-lead">พิมพ์ / ในห้องของ Discord แล้วเลือกคำสั่งของบอตจากรายการ</p>
    <div class="usecases">${commands.map(([name, what]) => html`<div class="usecase"><b class="mono">${name}</b><span>${what}</span></div>`)}</div>
    <p class="hint">/on /off และ /clear สั่งได้เฉพาะ owner และคนที่ใช้ห้องนั้นได้ · ห้องที่ตั้งให้ทุกคนใช้ได้: เฉพาะ owner และคนที่คุย DM กับบอตได้ · คนอื่นจะเห็นคำตอบคนเดียวว่าไม่มีสิทธิ์</p>
    <p class="hint">ตอนห้องปิด บอตไม่เห็นข้อความในห้องนั้นเลย @mention ก็เรียกไม่ได้ · ถ้าบอตปิดอยู่ /on จะบอกว่าเปิดไม่ได้และห้องจะไม่เปิด · ถ้าปิดแอปตั้งค่า ทุกห้องจะปิด และห้องที่ยังไม่หมดเวลาจะเปิดกลับเองเมื่อแอปกลับมา</p>
  </div></div>`
}

export function render() {
  const S = app.S
  const listed = S.channels.filter(c => c.enabled)
  const others = S.channels.filter(c => !c.enabled)
  const groups = Object.create(null)
  for (const c of others) (groups[c.category || 'ไม่มีหมวด'] ??= []).push(c)
  return html`
  ${S.channelError ? notice('danger', `อ่านรายชื่อห้องไม่สำเร็จ: ${S.channelError}`) : ''}
  ${slashChecks(S.slash).map(([kind, text]) => notice(kind, text))}
  <div class="card"><div class="card-head"><h2>ห้องที่ใช้บอตได้</h2><span class="badge">${listed.length}</span></div><div class="card-body">
    <p class="hint card-lead">ห้องในรายการนี้เปิดได้ด้วยคำสั่ง /on ในห้องนั้น แต่เปิดจากหน้านี้ไม่ได้ เพราะคนในห้องควรเห็นว่าบอตกำลังอ่าน · ระหว่างเปิด บอตรับข้อความจากคนที่ใช้ได้ (รวม thread ในห้องนั้น) และถ้ามีคนสั่งให้อ่านย้อนหลัง บอตอ่านได้ 100 ข้อความล่าสุดของ<b>ทุกคน</b>ในห้อง</p>
    ${listed.length ? listed.map(roomRow) : empty('ยังไม่มีห้องในรายการ เพิ่มจากรายชื่อห้องด้านล่าง')}
  </div></div>
  ${commandsCard()}
  <div class="card"><details class="advanced card-details"${attr('open', !listed.length)}><summary><b>เพิ่มห้องอื่นในเซิร์ฟเวอร์</b> <span class="badge">${others.length}</span></summary>
    ${Object.entries(groups).map(([cat, list]) => html`<div class="group-label">${cat}</div>${list.map(c => html`<div class="row">
      <span class="ch-icon">${icon('hash')}</span>
      <div class="main-text"><div class="title">${c.name}</div></div>
      <div class="actions"><button class="btn sm" data-action="edit-channel" data-id="${c.id}">เพิ่มห้องนี้</button></div>
    </div>`)}`)}
    ${!S.channels.length && !S.channelError ? empty('ไม่พบห้องข้อความในเซิร์ฟเวอร์') : ''}
  </details></div>`
}

function channelModal(c) {
  const S = app.S
  const everyone = c.enabled && !c.allowFrom.length
  const selected = new Set(c.enabled ? c.allowFrom : S.owners)
  modal({
    title: html`#${c.name}`,
    body: html`
      <div class="field"><span class="field-label" id="c-aud-label">ใครใช้ห้องนี้ได้</span>
        <div class="choices two" role="radiogroup" aria-labelledby="c-aud-label">
          <label class="choice"><input type="radio" name="c-aud" value="some" data-change="channel-aud"${attr('checked', !everyone)}><b>เฉพาะคนที่เลือก <span class="badge dev">แนะนำ</span></b><span>ระหว่างห้องเปิด บอตอ่านเฉพาะข้อความของคนเหล่านี้กับ owner และคนเหล่านี้สั่ง /on /off /clear ได้ · แต่ถ้าสั่งให้อ่านย้อนหลัง ข้อความของคนอื่นก็ไปถึง Claude ได้</span></label>
          <label class="choice danger"><input type="radio" name="c-aud" value="everyone" data-change="channel-aud"${attr('checked', everyone)}><b>ทุกคนในห้อง</b><span>ระหว่างห้องเปิด ข้อความของทุกคนจะไปถึง Claude บนคอมคุณ · สั่ง /on /off /clear ได้เฉพาะ owner และคนที่คุย DM กับบอตได้</span></label>
        </div>
        <div class="user-picks" id="c-users"${attr('hidden', everyone)}>${S.users.map(u => html`<label class="check"><input type="checkbox" value="${u.id}"${attr('checked', selected.has(u.id))}>${avatar(u.avatar, u.name, 'sm')}<span>${u.name || u.id}</span></label>`)}</div>
        ${!S.users.length ? empty('ยังไม่มีผู้ใช้ เพิ่มที่หน้า "ผู้ใช้" ก่อน') : ''}
      </div>`,
    foot: html`${c.enabled ? html`<button type="button" class="btn danger left" data-action="delete-channel" data-id="${c.id}">เอาออกจากรายการ</button>` : ''}
      <button type="button" class="btn" data-action="close-modal">ยกเลิก</button>
      <button type="button" class="btn primary" data-action="save-channel" data-id="${c.id}">${icon('check')}${c.enabled ? 'บันทึก' : 'เพิ่มห้องนี้'}</button>`,
  })
}

Object.assign(ACTIONS, {
  'edit-channel'(el) { const c = app.S.channels.find(x => x.id === el.dataset.id); if (c) channelModal(c) },

  async 'save-channel'(el) {
    const everyone = $('input[name="c-aud"]:checked')?.value === 'everyone'
    const allowFrom = everyone ? [] : $$('#c-users input:checked').map(x => x.value)
    if (!everyone && !allowFrom.length) throw new Error('เลือกอย่างน้อย 1 คน หรือเลือก "ทุกคนในห้อง"')
    const c = app.S.channels.find(x => x.id === el.dataset.id)
    if (everyone && !(await confirmDialog({
      title: `ให้ทุกคนใน #${c?.name} ใช้บอตได้?`,
      text: 'เมื่อเปิดห้องด้วย /on ทุกข้อความของทุกคนในห้องนี้จะไปถึง Claude บนคอมคุณโดยไม่ต้องเรียก รวมถึงคนที่อาจแฝงคำสั่งมา และจะกินโควตามาก',
      okLabel: 'ให้ทุกคนใช้ได้',
      danger: true,
    }))) return
    await api('PUT', `/api/channels/${el.dataset.id}`, { everyone, allowFrom })
    closeModal()
    toast('บันทึกห้องแล้ว มีผลทันที', 'ok')
    await reload()
  },

  async 'delete-channel'(el) {
    const name = channelName(el.dataset.id)
    if (!(await confirmDialog({ title: `เอา #${name} ออกจากรายการ?`, text: 'ถ้าห้องเปิดอยู่จะปิดทันที และสั่ง /on ในห้องนี้ไม่ได้จนกว่าจะเพิ่มกลับ', okLabel: 'เอาออก', danger: true }))) return
    await api('DELETE', `/api/channels/${el.dataset.id}`)
    closeModal()
    toast('เอาห้องออกจากรายการแล้ว', 'ok')
    await reload()
  },

  // For when /off cannot arrive: the connection for commands is down, or nobody is in the room.
  async 'close-room'(el) {
    const r = await api('DELETE', `/api/channels/${el.dataset.id}/open`)
    toast(`ปิดห้องแล้ว${r.posted ? ' · แจ้งในห้องแล้ว' : ''}`, 'ok')
    await reload()
  },
})

Object.assign(CHANGES, {
  'channel-aud'(el) { $('#c-users').hidden = el.value === 'everyone' },
})
