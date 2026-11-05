import { api } from '../core/api.js'
import { html } from '../core/html.js'
import { confirmDialog, notice, toast } from '../core/ui.js'
import { ACTIONS, app, renderApp } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

// A preview of who the bot could be (docs/ADR-004, docs/research/bot-persona.md). It is connected to
// nothing: every box is disabled, and it has no field, action, request or stored value. It sits outside
// the group's card, so the save bar never counts it. Building it for real is the creator's (ROADMAP).
const box = (id, label, example, rows) => html`<div class="field"><label for="${id}">${label}</label>${rows
  ? html`<textarea id="${id}" rows="${rows}" placeholder="${example}" disabled></textarea>`
  : html`<input type="text" id="${id}" placeholder="${example}" disabled>`}</div>`

export function personaPreview() {
  const me = app.ME
  // The key on this PC is nobody's Discord account. A Discord login from this PC has its own id.
  const keyLogin = me.id === 'local'
  return html`<div class="card"><details class="advanced card-details"><summary><b>ตัวตนและบุคลิกของบอต</b> <span class="badge warn">พรีวิว</span></summary>
    ${notice('warn', 'พรีวิวเท่านั้น · ยังไม่ได้เชื่อมกับบอต Discord จริง · ค่าในส่วนนี้ไม่ถูกบันทึกและไม่มีผลกับบอต')}

    <p class="field-label">ตั้งค่ากลาง (owner · มีผลกับทุกคน)</p>
    ${box('pv-name', 'ชื่อบอต', 'ตัวอย่าง: ผู้ช่วยทีมเกม')}
    ${box('pv-role', 'บทบาท', 'ตัวอย่าง: ผู้ประสานงานของทีมพัฒนาเกมสองคน')}
    ${box('pv-persona', 'บุคลิก', 'ตัวอย่าง: ร่าเริง ตรงไปตรงมา บอกตรง ๆ เมื่อไม่แน่ใจ')}
    ${box('pv-style', 'สไตล์การพูด', 'ตัวอย่าง: ประโยคสั้น ภาษาไทยเป็นกันเอง ใช้ศัพท์เทคนิคเท่าที่จำเป็น')}
    ${box('pv-dialogue', 'ตัวอย่างบทสนทนา', 'ตัวอย่าง:\n{{user}}: งานวันนี้เหลืออะไร\nบอต: เหลือสองอย่าง อยากเริ่มจากอันไหนก่อน', 4)}
    ${box('pv-greeting', 'ข้อความตอนเปิดห้อง', 'ตัวอย่าง: สวัสดีทุกคน วันนี้ให้ช่วยอะไรดี')}
    <p class="hint">ข้อความส่วนนี้จะถูกส่งไปกับบอตทุกรอบ ยิ่งยาวยิ่งใช้โควตา</p>
    <p class="hint">ตอนทำจริงอาจใช้ตัวแปร {{user}} แทนชื่อที่แต่ละคนอยากให้เรียก</p>
    <p class="hint">วันนี้แก้คำสั่งประจำของบอตได้จริงที่หน้า Workspace ปุ่ม CLAUDE.md</p>

    <p class="field-label">ของฉัน (คนที่ login · มีผลเฉพาะตัวเอง)</p>
    <p class="hint">${keyLogin
      ? 'คุณ login ด้วย key บนเครื่องนี้ ระบบจึงยังไม่รู้ว่าเป็น Discord คนไหน · ตอนทำจริงต้องมีตัวเลือกว่าจะตั้งให้ใคร'
      : html`ตั้งค่าของ: <b>${me.name}</b>`}</p>
    ${box('pv-call', 'ให้บอตเรียกฉันว่า', 'ตัวอย่าง: พี่เอ')}
    ${box('pv-speech', 'สรรพนามและระดับภาษา', 'ตัวอย่าง: เรียกแทนตัวว่าเรา ภาษากันเอง')}
    ${box('pv-about', 'เกี่ยวกับฉัน', 'ตัวอย่าง: ดูแลงานฝั่งโปรแกรม ชอบคำอธิบายแบบเล่าเรื่องมากกว่าตาราง', 2)}
    ${box('pv-length', 'ความยาวคำตอบที่ชอบ', 'ตัวอย่าง: สั้น ๆ ตอบตรงประเด็นก่อน')}
    <p class="hint">ตอนนี้มีเฉพาะ owner ที่ login ได้ · คนบทบาท dev และ viewer ต้องมีวิธีอื่น ซึ่งยังไม่ได้ออกแบบ</p>

    <p class="field-label">กฎความปลอดภัย (อ่านอย่างเดียว)</p>
    <p class="hint">กฎความปลอดภัยและการตรวจของระบบชนะการตั้งค่าด้านบนเสมอ</p>
  </details></div>`
}

export function render() {
  const S = app.S
  // Starting the bot with Windows needs the app to start with Windows first.
  const disabled = !S.autostart && !store.value('bot.autoStartBot') ? { 'bot.autoStartBot': 'เปิด "เปิดแอปตั้งค่าเมื่อล็อกอิน Windows" ที่หน้าการเข้าถึงก่อน' } : {}
  return html`${renderGroup(store, 'bot', { disabled })}${personaPreview()}`
}

Object.assign(ACTIONS, {
  async bot(el) {
    const cmd = el.dataset.cmd
    if (cmd === 'stop' && !(await confirmDialog({ title: 'ปิดบอต?', text: 'บอตจะออฟไลน์ใน Discord จนกว่าจะกดเปิดอีกครั้ง', okLabel: 'ปิดบอต', danger: true }))) return
    toast({ start: 'กำลังเปิดบอต…', stop: 'กำลังปิดบอต…', restart: 'กำลังรีสตาร์ตบอต…' }[cmd])
    const r = await api('POST', `/api/bot/${cmd}`, {})
    app.S.status = r.bot
    app.S.needsRestart = false
    toast(cmd === 'stop' ? 'ปิดบอตแล้ว' : 'สั่งเปิดบอตแล้ว รอเชื่อม Discord สักครู่', 'ok')
    renderApp()
  },
})
