// Pieces several pages share: the bot buttons and status pill.
import { html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { app, botStatus } from '../core/state.js'

export const statusPill = () => { const b = botStatus(); return html`<span class="pill ${b.cls}" data-status-pill>${b.text}</span>` }

export function botButtons(compact) {
  const running = app.S.status?.running
  const lbl = text => html`<span class="label">${text}</span>`
  if (!running) return html`<button class="btn ${compact ? 'sm' : ''} primary" data-action="bot" data-cmd="start">${icon('play')}${lbl('เปิดบอต')}</button>`
  return html`<button class="btn ${compact ? 'sm' : ''}" data-action="bot" data-cmd="restart">${icon('refresh')}${lbl('รีสตาร์ต')}</button><button class="btn ${compact ? 'sm' : ''} danger" data-action="bot" data-cmd="stop">${icon('stop')}${lbl('ปิดบอต')}</button>`
}

// Where this session came in (state.me.door): local, funnel or cloudflare.
export const doorLabel = me => (me.local ? 'บนคอมที่รันบอต' : me.door === 'funnel' ? 'ผ่าน Funnel' : 'ผ่าน Cloudflare')
