import { api } from '../core/api.js'
import { confirmDialog, toast } from '../core/ui.js'
import { ACTIONS, app, renderApp } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

export function render() {
  const S = app.S
  // Starting the bot with Windows needs the app to start with Windows first.
  const disabled = !S.autostart && !store.value('bot.autoStartBot') ? { 'bot.autoStartBot': 'เปิด "เปิดแอปตั้งค่าเมื่อล็อกอิน Windows" ที่หน้าการเข้าถึงก่อน' } : {}
  return renderGroup(store, 'bot', { disabled })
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
