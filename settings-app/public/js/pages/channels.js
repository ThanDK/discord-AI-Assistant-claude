import { $, $$, attr, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { avatar, clock, closeModal, confirmDialog, empty, modal, notice, timeLeft, toast } from '../core/ui.js'
import { ACTIONS, CHANGES, app, channelName, isListening, isOpen, nameOf, reload } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'
import { slashChecks } from './overview-checks.js'

const CHANNEL_MODES = [
  ['mention', 'เรียกก่อนเท่านั้น', 'บอตตอบเมื่อถูก @mention, ตอบกลับข้อความบอต หรือใช้คำสั่ง/คำเรียกที่เปิดไว้ · เหมาะกับห้องคุยรวม ประหยัดโควตาที่สุด', 'lock'],
  ['activatable', 'เรียกก่อน + เปิดฟังชั่วคราว', 'ปกติต้องเรียกก่อน แต่พิมพ์ /active ให้บอตฟังทุกข้อความชั่วคราวได้ แล้วกลับเองเมื่อหมดเวลา · เหมาะตอนประชุมหรือระดมความคิด', 'clock'],
  ['listen', 'ฟังทุกข้อความ', 'บอตเห็นทุกข้อความของคนที่ได้รับอนุญาต ไม่ต้องเรียก · เหมาะกับห้องทำงานเฉพาะทีม ใช้โควตามากที่สุด', 'volume'],
]
const MODE_SHORT = { mention: 'เรียกก่อน', activatable: 'เรียกก่อน + /active', listen: 'ฟังทุกข้อความ' }
const USE_CASES = [
  ['ห้องทำงานของทีม เช่น #progress', 'ฟังทุกข้อความ + เฉพาะสมาชิกทีม'],
  ['ห้องคุยรวมของเซิร์ฟเวอร์', 'เรียกก่อนเท่านั้น + เฉพาะคนที่เลือก'],
  ['ประชุมหรือระดมความคิด', 'เรียกก่อน + เปิดฟังชั่วคราว แล้วพิมพ์ /active 30 ตอนเริ่ม'],
  ['สั่งงานเป็นคำสั่ง', '(เมื่อคำสั่งทีมพร้อม) เปิด "คำสั่งขึ้นต้นด้วย /" แล้วพิมพ์คำสั่งได้โดยไม่ต้อง @mention · ตอนนี้คำสั่งทีมยังไม่เปิดใช้'],
  ['คุยส่วนตัวกับบอต', 'DM ได้เลยทุกข้อความ ไม่ต้องเรียก (เฉพาะคนในรายชื่อ DM)'],
]
const SLASH_RE = '^\\s*/\\S'
const BANG_RE = '^\\s*!\\S'
const ACTIVE_RE = /^\s*[/!](?:active|ฟัง)(?:\s+(\d{1,4}))?\s*$/i
const QUIET_RE = /^\s*[/!](?:quiet|inactive|เงียบ)\s*$/i

// Saved triggers the plugin does not get: applyTriggers() leaves out what fails the save-time
// checks, e.g. a hand-edited regex (audit R-14, UI side).
function skippedTriggers() {
  const T = app.S.triggers
  const used = new Set(T.patterns)
  return { keywords: T.keywords.filter(k => String(k).trim().length < 2), custom: T.custom.filter(p => !used.has(p)) }
}

function simulatorCard() {
  const S = app.S
  const rooms = S.channels.filter(c => c.enabled && !c.missing)
  return html`<div class="card"><div class="card-head"><h2>${icon('flask')} ทดลองข้อความ</h2><span class="hint">ดูว่าถ้ามีคนพิมพ์แบบนี้ บอตจะรับไหม (ใช้ค่าที่บันทึกแล้ว)</span></div><div class="card-body">
    ${rooms.length ? html`<div class="grid cols-2 tight">
        <div class="field"><label for="sim-channel">ห้อง</label><select id="sim-channel" data-change="simulate">${rooms.map(c => html`<option value="${c.id}">#${c.name}</option>`)}</select></div>
        <div class="field"><label for="sim-user">ผู้ส่ง</label><select id="sim-user" data-change="simulate">${S.users.map(u => html`<option value="${u.id}">${u.name || u.id}</option>`)}<option value="stranger">คนอื่นในเซิร์ฟเวอร์</option></select></div>
      </div>
      <div class="field"><label for="sim-text">ข้อความ</label><input type="text" id="sim-text" placeholder="เช่น /status · ช่วยสรุปหน่อย · /active 30" data-input="simulate"></div>
      <div class="chips"><label class="check"><input type="checkbox" id="sim-mention" data-change="simulate">มี @mention บอต</label><label class="check"><input type="checkbox" id="sim-reply" data-change="simulate">ตอบกลับข้อความของบอต</label></div>
      <div id="sim-result" style="margin-top:12px" aria-live="polite"></div>`
    : empty('ยังไม่มีห้องที่เปิดใช้ เปิดห้องก่อนแล้วค่อยทดลอง')}
  </div></div>`
}

// The plugin's gate (server.ts gate()/isMentioned()) for one message: [received, why].
function pluginGate(c, sender, text, mentioned, replied) {
  const S = app.S
  if (c.allowFrom.length && !c.allowFrom.includes(sender)) return [false, sender === 'stranger' ? 'คนอื่นในเซิร์ฟเวอร์ไม่ได้รับอนุญาตในห้องนี้' : 'คนนี้ไม่ได้รับอนุญาตในห้องนี้']
  if (c.mode === 'listen') return [true, 'ห้องนี้ตั้งเป็น "ฟังทุกข้อความ"']
  if (isListening(c)) return [true, `ห้องนี้อยู่ในโหมดฟังชั่วคราวถึง ${clock(c.activeUntil)}`]
  if (mentioned) return [true, 'มี @mention บอต']
  if (replied) return [true, 'เป็นการตอบกลับข้อความของบอต']
  for (const p of S.triggers.patterns) {
    let re
    try { re = new RegExp(p, 'i') } catch { continue }
    if (re.test(text)) return [true, p === SLASH_RE ? 'ขึ้นต้นด้วย / (คำสั่ง)' : p === BANG_RE ? 'ขึ้นต้นด้วย ! (คำสั่ง)' : `ตรงกับคำเรียก "${p}"`]
  }
  return [false, 'ห้องนี้ต้องเรียกบอตก่อน: @mention, ตอบกลับข้อความบอต หรือใช้คำสั่ง/คำเรียกที่เปิดไว้ในการ์ด "วิธีเรียกบอต"']
}

// The app reads /active over REST every few seconds, next to the plugin, not before it: when
// a trigger also matches, the bot is woken too (one turn of quota) (audit D-7).
export function decide(c, sender, text, mentioned, replied) {
  const S = app.S
  if (S.dmPolicy === 'disabled') return ['no', 'นโยบาย DM เป็น "ปิดรับข้อความ" บอตไม่รับข้อความใหม่ รวมถึงในห้อง']
  if (!c) return ['no', 'เลือกห้องก่อน']
  const gate = pluginGate(c, sender, text, mentioned, replied)
  const act = text.match(ACTIVE_RE)
  if (c.mode === 'activatable' && (act || QUIET_RE.test(text))) {
    const can = S.owners.includes(sender) || (c.allowFrom.length ? c.allowFrom.includes(sender) : S.users.some(u => u.id === sender && u.dm))
    if (can) {
      const asked = Number(act?.[1] ?? 0)
      const mins = Math.max(1, Math.min(c.activeMax, asked > 0 ? asked : c.activeDefault))
      const what = act ? `แอปเปิดโหมดฟังทุกข้อความ ${mins} นาที แล้วตอบยืนยันในห้อง` : 'แอปหยุดโหมดฟัง แล้วตอบยืนยันในห้อง'
      return gate[0] ? ['both', `${what} · และบอตก็ได้รับข้อความนี้ด้วย (${gate[1]}) กินโควตา 1 ครั้ง`] : ['app', what]
    }
    // Not allowed to control listening: the app ignores it and only the plugin's gate applies.
  }
  return gate[0] ? ['yes', gate[1]] : ['no', gate[1]]
}

function simulate() {
  const out = $('#sim-result')
  if (!out) return
  const c = app.S.channels.find(x => x.id === $('#sim-channel').value)
  const [r, why] = decide(c, $('#sim-user').value, $('#sim-text').value, $('#sim-mention').checked, $('#sim-reply').checked)
  const [kind, head] = r === 'yes' ? ['ok', 'บอตรับข้อความนี้'] : r === 'app' ? ['info', 'แอปจัดการคำสั่งนี้เอง'] : r === 'both' ? ['warn', 'แอปจัดการคำสั่งนี้เอง'] : ['warn', 'บอตไม่รับข้อความนี้']
  out.innerHTML = frag(notice(kind, html`<b>${head}</b> · ${why}`))
}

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
  ]
  return html`<div class="card"><div class="card-head"><h2>คำสั่งในห้อง</h2></div><div class="card-body">
    <p class="hint card-lead">พิมพ์ / ในห้องของ Discord แล้วเลือกคำสั่งของบอตจากรายการ</p>
    <div class="usecases">${commands.map(([name, what]) => html`<div class="usecase"><b class="mono">${name}</b><span>${what}</span></div>`)}</div>
    <p class="hint">สั่งได้เฉพาะ owner และคนที่ใช้ห้องนั้นได้ · ห้องที่ตั้งให้ทุกคนใช้ได้: เฉพาะ owner และคนที่คุย DM กับบอตได้ · คนอื่นจะเห็นคำตอบคนเดียวว่าไม่มีสิทธิ์</p>
    <p class="hint">ตอนห้องปิด บอตไม่เห็นข้อความในห้องนั้นเลย @mention ก็เรียกไม่ได้ · ถ้าบอตปิดอยู่ /on จะบอกว่าเปิดไม่ได้และห้องจะไม่เปิด · ถ้าปิดแอปตั้งค่า ทุกห้องจะปิด และห้องที่ยังไม่หมดเวลาจะเปิดกลับเองเมื่อแอปกลับมา</p>
  </div></div>`
}

export function render() {
  const S = app.S
  const listed = S.channels.filter(c => c.enabled)
  const others = S.channels.filter(c => !c.enabled)
  const groups = Object.create(null)
  for (const c of others) (groups[c.category || 'ไม่มีหมวด'] ??= []).push(c)
  const skipped = skippedTriggers()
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
  </details></div>
  ${renderGroup(store, 'triggers', {
    note: html`<p class="hint">ใช้กับห้องที่อยู่ในโหมด "เรียกก่อน" · @mention บอต (รวม @ยศของบอต, @everyone, @here) และการตอบกลับข้อความของบอตปลุกบอตได้เสมอ · ใน DM คนที่อยู่ในรายชื่อพิมพ์อะไรบอตก็รับ</p>
      ${skipped.keywords.length ? notice('warn', html`คำเรียกเหล่านี้สั้นเกินไป จึงไม่ได้ใช้ปลุกบอต: <span class="mono">${skipped.keywords.join('   ')}</span> · ลบออกหรือแก้แล้วบันทึก`) : ''}
      ${skipped.custom.length ? notice('warn', html`regex เหล่านี้ไม่ผ่านการตรวจ จึงไม่ได้ใช้ปลุกบอต: <span class="mono">${skipped.custom.join('   ')}</span> · แก้ได้ที่ <span class="mono">triggers.custom</span> ใน bot.config.json บนคอม`) : ''}`,
  })}
  ${simulatorCard()}
  <div class="card"><details class="advanced card-details"><summary><b>ตัวอย่างการตั้งค่าตามการใช้งาน</b></summary>
    <div class="usecases">${USE_CASES.map(([title, how]) => html`<div class="usecase"><b>${title}</b><span>${how}</span></div>`)}</div>
  </details></div>`
}

export function mount() { simulate() }

function channelModal(c) {
  const S = app.S
  const everyone = c.enabled && !c.allowFrom.length
  const selected = new Set(c.enabled ? c.allowFrom : S.owners)
  const activeNow = isListening(c)
  modal({
    title: html`#${c.name}`,
    body: html`
      <div class="field"><span class="field-label" id="c-mode-label">โหมดของห้อง</span>
        <div class="choices" role="radiogroup" aria-labelledby="c-mode-label">${CHANNEL_MODES.map(([v, l, d, ic]) => html`<label class="choice"><input type="radio" name="c-mode" value="${v}" data-change="channel-mode"${attr('checked', c.mode === v)}><b>${icon(ic)}${l}</b><span>${d}</span></label>`)}</div>
      </div>
      <div id="c-active-opts"${attr('hidden', c.mode !== 'activatable')}>
        <p class="hint" style="margin:0 0 12px">พิมพ์ <span class="mono">/active</span> หรือ <span class="mono">/active 30</span> ในห้องเพื่อให้บอตฟังทุกข้อความ · <span class="mono">/quiet</span> เพื่อหยุด · ภาษาไทยใช้ <span class="mono">/ฟัง</span> และ <span class="mono">/เงียบ</span> ได้ · ใช้ได้เฉพาะ owner และคนที่ได้รับอนุญาตในห้องนี้ (ห้องที่เปิดให้ทุกคน: เฉพาะคนที่คุย DM กับบอตได้) · ถ้าเปิดคำสั่ง / หรือ ! ไว้ ข้อความนี้ปลุกบอตด้วย 1 ครั้ง</p>
      </div>
      ${c.enabled && c.mode !== 'listen' ? html`<div class="notice ${activeNow ? 'ok' : 'info'}" style="margin-bottom:14px">${icon(activeNow ? 'volume' : 'clock')}<div class="grow">${activeNow ? `ตอนนี้บอตฟังทุกข้อความถึง ${clock(c.activeUntil)}` : 'สั่งให้บอตฟังทุกข้อความชั่วคราวจากแอปได้เลย โดยไม่ต้องพิมพ์ใน Discord'}</div>${activeNow
        ? html`<button type="button" class="btn sm" data-action="stop-listen" data-id="${c.id}">หยุดฟัง</button>`
        : html`<button type="button" class="btn sm" data-action="start-listen" data-id="${c.id}">ฟัง ${c.activeDefault} นาที</button>`}</div>` : ''}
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
    const mode = $('input[name="c-mode"]:checked')?.value ?? 'mention'
    const c = app.S.channels.find(x => x.id === el.dataset.id)
    if (everyone && !(await confirmDialog({
      title: `ให้ทุกคนใน #${c?.name} ใช้บอตได้?`,
      text: 'เมื่อเปิดห้องด้วย /on ทุกข้อความของทุกคนในห้องนี้จะไปถึง Claude บนคอมคุณโดยไม่ต้องเรียก รวมถึงคนที่อาจแฝงคำสั่งมา และจะกินโควตามาก',
      okLabel: 'ให้ทุกคนใช้ได้',
      danger: true,
    }))) return
    // The room's listen times are not sent: the server keeps what the room has.
    await api('PUT', `/api/channels/${el.dataset.id}`, { everyone, allowFrom, mode })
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

  async 'start-listen'(el) {
    const c = app.S.channels.find(x => x.id === el.dataset.id)
    const r = await api('POST', `/api/channels/${el.dataset.id}/active`, {})
    closeModal()
    toast(`บอตฟังทุกข้อความใน #${c?.name ?? ''} ถึง ${clock(r.until)} แล้ว${r.posted ? ' · แจ้งในห้องแล้ว' : ''}`, 'ok')
    await reload()
  },
  async 'stop-listen'(el) {
    const r = await api('DELETE', `/api/channels/${el.dataset.id}/active`)
    closeModal()
    toast(`หยุดโหมดฟังแล้ว${r.posted ? ' · แจ้งในห้องแล้ว' : ''}`, 'ok')
    await reload()
  },
})

Object.assign(CHANGES, {
  'channel-aud'(el) { $('#c-users').hidden = el.value === 'everyone' },
  'channel-mode'(el) { $('#c-active-opts').hidden = el.value !== 'activatable' },
  simulate() { simulate() },
})
