import { html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { confirmDialog, notice, toast } from '../core/ui.js'
import { ACTIONS, app, renderApp } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

// Read-only for now: switching the bot's main session between projects (e.g. coordinator ↔
// Blender) arrives together with the / commands. Profiles live in bot.config.json `workspaces`.
// An invalid folder is shown as what it is: the bot can't start (audit R-53, D-19).
function workspaceCard() {
  const W = app.S.workspaces
  if (!W) return ''
  const cur = W.profiles[W.active]
  return html`<div class="card"><div class="card-head"><h2>Workspace (session หลักของบอต)</h2><span class="badge">เร็ว ๆ นี้</span></div><div class="card-body">
    <p class="hint card-lead">บอตทำงานในโฟลเดอร์ของ workspace ที่เลือก (CLAUDE.md, สิทธิ์ และ MCP แยกกัน) · การสลับจะมาพร้อมคำสั่ง / ตอนนี้ดูได้อย่างเดียว</p>
    ${cur && !cur.valid ? notice('danger', html`โฟลเดอร์ <span class="mono">${cur.home}</span> ไม่ถูกต้อง: บอตเปิดไม่ได้จนกว่าจะแก้ <span class="mono">workspace</span> ใน bot.config.json · ระหว่างนี้แอปแก้ไฟล์ของบอตใน <span class="mono">bot/</span>`) : ''}
    ${Object.entries(W.profiles).map(([id, p]) => {
      const active = id === W.active
      const extra = [p.model, p.effort].filter(Boolean).join(' · ')
      return html`<div class="row">${icon(!p.valid ? 'alert' : active ? 'check' : 'folder', !p.valid ? 'danger' : active ? 'ok' : '')}<div class="main-text"><div class="title">${p.label}</div><div class="sub mono">${p.home}${extra ? ` · ${extra} (ยังไม่ใช้)` : ''}</div></div>
      ${!p.valid ? html`<span class="badge danger">${active ? 'โฟลเดอร์ไม่ถูกต้อง · บอตเปิดไม่ได้' : 'โฟลเดอร์ไม่ถูกต้อง'}</span>` : active ? html`<span class="badge dev">ใช้อยู่</span>` : ''}</div>`
    })}
  </div></div>`
}

export function render() {
  const S = app.S
  // Starting the bot with Windows needs the app to start with Windows first.
  const disabled = !S.autostart && !store.value('bot.autoStartBot') ? { 'bot.autoStartBot': 'เปิด "เปิดแอปตั้งค่าเมื่อล็อกอิน Windows" ที่หน้าการเข้าถึงก่อน' } : {}
  return html`${renderGroup(store, 'bot', { disabled })}${workspaceCard()}`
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
