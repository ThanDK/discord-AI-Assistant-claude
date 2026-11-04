import { $, $$, attr, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { avatar, clock, closeModal, confirmDialog, empty, modal, notice, toast } from '../core/ui.js'
import { ACTIONS, CHANGES, app, channelName, isListening, nameOf, reload } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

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
  return [...T.keywords.filter(k => String(k).trim().length < 2), ...T.custom.filter(p => !used.has(p))]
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

export function render() {
  const S = app.S
  const groups = Object.create(null)
  for (const c of S.channels) (groups[c.missing ? 'ห้องที่ไม่มีแล้วใน Discord' : c.category || 'ไม่มีหมวด'] ??= []).push(c)
  const skipped = skippedTriggers()
  return html`
  ${S.channelError ? notice('danger', `อ่านรายชื่อห้องไม่สำเร็จ: ${S.channelError}`) : ''}
  <div class="card"><div class="card-head"><h2>ห้องในเซิร์ฟเวอร์</h2><span class="badge dev">มีผลทันที</span></div><div class="card-body">
    <p class="hint card-lead">ห้องที่เปิด บอตรับข้อความจากคนที่ได้รับอนุญาต (รวม thread ในห้องนั้น) · ถ้ามีคนสั่งให้อ่านย้อนหลัง บอตอ่านได้ 100 ข้อความล่าสุดของ<b>ทุกคน</b>ในห้อง</p>
    ${Object.entries(groups).map(([cat, list]) => html`<div class="group-label">${cat}</div>${list.map(c => {
      const who = c.allowFrom.length ? c.allowFrom.map(nameOf).join(', ') : 'ทุกคนในห้อง'
      return html`<div class="row">
        <span class="ch-icon ${c.enabled ? 'on' : ''}">${icon('hash')}</span>
        <div class="main-text"><div class="title">${c.missing ? c.id : c.name}</div><div class="sub">${c.enabled ? `${MODE_SHORT[c.mode]} · ${who}` : 'ปิดอยู่ บอตไม่เห็นข้อความในห้องนี้'}</div></div>
        <div class="tags">${isListening(c) ? html`<span class="badge dev">${icon('volume')}ฟังถึง ${clock(c.activeUntil)}</span>` : ''}${c.enabled ? (c.allowFrom.length ? html`<span class="badge dev">เปิด</span>` : html`<span class="badge warn">เปิดให้ทุกคน</span>`) : html`<span class="badge">ปิด</span>`}</div>
        <div class="actions">${c.missing
          ? html`<button class="btn sm danger" data-action="delete-channel" data-id="${c.id}">${icon('trash')}ลบ</button>`
          : html`<button class="btn sm ${c.enabled ? '' : 'primary'}" data-action="edit-channel" data-id="${c.id}">${c.enabled ? 'แก้ไข' : 'เปิดใช้'}</button>`}</div>
      </div>`
    })}`)}
    ${!S.channels.length && !S.channelError ? empty('ไม่พบห้องข้อความในเซิร์ฟเวอร์') : ''}
  </div></div>
  ${renderGroup(store, 'triggers', {
    note: html`<p class="hint">ใช้กับห้องที่อยู่ในโหมด "เรียกก่อน" · @mention บอต (รวม @ยศของบอต, @everyone, @here) และการตอบกลับข้อความของบอตปลุกบอตได้เสมอ · ใน DM คนที่อยู่ในรายชื่อพิมพ์อะไรบอตก็รับ</p>
      ${skipped.length ? notice('warn', html`ค่าเหล่านี้ไม่ผ่านการตรวจ จึงไม่ได้ใช้ปลุกบอต: <span class="mono">${skipped.join('   ')}</span> · ลบออกหรือแก้แล้วบันทึก`) : ''}`,
  })}
  ${simulatorCard()}
  <div class="card"><details class="advanced card-details"><summary><b>ตัวอย่างการตั้งค่าตามการใช้งาน</b></summary>
    <div class="usecases">${USE_CASES.map(([title, how]) => html`<div class="usecase"><b>${title}</b><span>${how}</span></div>`)}</div>
  </details></div>
  ${renderGroup(store, 'listen')}
  ${renderGroup(store, 'delivery')}`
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
        <div class="grid cols-2 tight">
          <div class="field"><label for="c-active-default">/active ฟังนานเริ่มต้น (นาที)</label><input type="number" id="c-active-default" min="1" max="480" step="1" value="${c.activeDefault}"></div>
          <div class="field"><label for="c-active-max">ฟังได้นานสุด (นาที)</label><input type="number" id="c-active-max" min="1" max="480" step="1" value="${c.activeMax}"></div>
        </div>
        <p class="hint" style="margin:-6px 0 12px">พิมพ์ <span class="mono">/active</span> หรือ <span class="mono">/active 30</span> ในห้องเพื่อให้บอตฟังทุกข้อความ · <span class="mono">/quiet</span> เพื่อหยุด · ภาษาไทยใช้ <span class="mono">/ฟัง</span> และ <span class="mono">/เงียบ</span> ได้ · ใช้ได้เฉพาะ owner และคนที่ได้รับอนุญาตในห้องนี้ (ห้องที่เปิดให้ทุกคน: เฉพาะคนที่คุย DM กับบอตได้) · ถ้าเปิดคำสั่ง / หรือ ! ไว้ ข้อความนี้ปลุกบอตด้วย 1 ครั้ง</p>
      </div>
      ${c.enabled && c.mode !== 'listen' ? html`<div class="notice ${activeNow ? 'ok' : 'info'}" style="margin-bottom:14px">${icon(activeNow ? 'volume' : 'clock')}<div class="grow">${activeNow ? `ตอนนี้บอตฟังทุกข้อความถึง ${clock(c.activeUntil)}` : 'สั่งให้บอตฟังทุกข้อความชั่วคราวจากแอปได้เลย โดยไม่ต้องพิมพ์ใน Discord'}</div>${activeNow
        ? html`<button type="button" class="btn sm" data-action="stop-listen" data-id="${c.id}">หยุดฟัง</button>`
        : html`<button type="button" class="btn sm" data-action="start-listen" data-id="${c.id}">ฟัง ${c.activeDefault} นาที</button>`}</div>` : ''}
      <div class="field"><span class="field-label" id="c-aud-label">ใครสั่งบอตในห้องนี้ได้</span>
        <div class="choices two" role="radiogroup" aria-labelledby="c-aud-label">
          <label class="choice"><input type="radio" name="c-aud" value="some" data-change="channel-aud"${attr('checked', !everyone)}><b>เฉพาะคนที่เลือก <span class="badge dev">แนะนำ</span></b><span>คนอื่นปลุกบอตไม่ได้ แต่ถ้าคนที่เลือกสั่งให้อ่านย้อนหลัง ข้อความของคนอื่นก็ไปถึง Claude ได้</span></label>
          <label class="choice danger"><input type="radio" name="c-aud" value="everyone" data-change="channel-aud"${attr('checked', everyone)}><b>ทุกคนในห้อง</b><span>ข้อความของทุกคนจะไปถึง Claude บนคอมคุณ</span></label>
        </div>
        <div class="user-picks" id="c-users"${attr('hidden', everyone)}>${S.users.map(u => html`<label class="check"><input type="checkbox" value="${u.id}"${attr('checked', selected.has(u.id))}>${avatar(u.avatar, u.name, 'sm')}<span>${u.name || u.id}</span></label>`)}</div>
        ${!S.users.length ? empty('ยังไม่มีผู้ใช้ เพิ่มที่หน้า "ผู้ใช้" ก่อน') : ''}
      </div>`,
    foot: html`${c.enabled ? html`<button type="button" class="btn danger left" data-action="delete-channel" data-id="${c.id}">ปิดห้องนี้</button>` : ''}
      <button type="button" class="btn" data-action="close-modal">ยกเลิก</button>
      <button type="button" class="btn primary" data-action="save-channel" data-id="${c.id}">${icon('check')}${c.enabled ? 'บันทึก' : 'เปิดใช้ห้องนี้'}</button>`,
  })
}

Object.assign(ACTIONS, {
  'edit-channel'(el) { const c = app.S.channels.find(x => x.id === el.dataset.id); if (c) channelModal(c) },

  async 'save-channel'(el) {
    const everyone = $('input[name="c-aud"]:checked')?.value === 'everyone'
    const allowFrom = everyone ? [] : $$('#c-users input:checked').map(x => x.value)
    if (!everyone && !allowFrom.length) throw new Error('เลือกอย่างน้อย 1 คน หรือเลือก "ทุกคนในห้อง"')
    const mode = $('input[name="c-mode"]:checked')?.value ?? 'mention'
    // Empty stays empty: the server answers with its own rule instead of a silent 15/120.
    const num = sel => { const v = $(sel)?.value; return v === '' || v == null ? undefined : Number(v) }
    const activeDefault = num('#c-active-default')
    const activeMax = num('#c-active-max')
    if (mode === 'activatable' && activeDefault != null && activeMax != null && activeDefault > activeMax) throw new Error('เวลาฟังเริ่มต้นต้องไม่เกินเวลาสูงสุด')
    const c = app.S.channels.find(x => x.id === el.dataset.id)
    if (everyone && !(await confirmDialog({
      title: `เปิด #${c?.name} ให้ทุกคน?`,
      text: mode === 'listen'
        ? 'ทุกข้อความของทุกคนในห้องนี้จะไปถึง Claude บนคอมคุณโดยไม่ต้องเรียก รวมถึงคนที่อาจแฝงคำสั่งมา และจะกินโควตามาก'
        : 'ทุกคนในห้องนี้จะเรียกบอตได้ และข้อความของทุกคนที่เรียกบอตจะไปถึง Claude บนคอมคุณ รวมถึงคนที่อาจแฝงคำสั่งมา',
      okLabel: 'เปิดให้ทุกคน',
      danger: true,
    }))) return
    await api('PUT', `/api/channels/${el.dataset.id}`, { everyone, allowFrom, mode, activeDefault, activeMax })
    closeModal()
    toast('บันทึกห้องแล้ว มีผลทันที', 'ok')
    await reload()
  },

  async 'delete-channel'(el) {
    const name = channelName(el.dataset.id)
    if (!(await confirmDialog({ title: `ปิด #${name}?`, text: 'บอตจะไม่เห็นข้อความในห้องนี้อีก จนกว่าจะเปิดใหม่', okLabel: 'ปิดห้อง', danger: true }))) return
    await api('DELETE', `/api/channels/${el.dataset.id}`)
    closeModal()
    toast('ปิดห้องแล้ว', 'ok')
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
