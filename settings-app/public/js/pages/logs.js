import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { ago, empty, fullTime, loading, seg, toast } from '../core/ui.js'
import { ACTIONS, CHANGES, app, renderApp } from '../core/state.js'
import { toolName } from './overview.js'

export function render() {
  return html`<div class="card"><div class="card-head">${seg('logs-tab', [['audit', 'บอตใช้เครื่องมือ'], ['admin', 'การแก้ไขในแอป']], app.logsTab, { change: 'logs-tab', label: 'ชนิดของบันทึก' })}<span class="grow"></span>
    ${app.logsTab === 'audit' ? html`<input type="text" id="log-filter" class="filter" placeholder="กรองชื่อเครื่องมือ" aria-label="กรองชื่อเครื่องมือ" value="${app.logFilter}" data-enter="filter-logs">` : ''}
    <button class="btn sm" data-action="refresh-logs">${icon('refresh')}รีเฟรช</button></div>
    <div class="card-body" id="logs-body">${loading()}</div></div>`
}

export async function mount() {
  const body = $('#logs-body')
  if (!body) return
  const q = app.logsTab === 'admin' ? '/api/logs?kind=admin&limit=200' : `/api/logs?kind=audit&limit=200${app.logFilter ? `&tool=${encodeURIComponent(app.logFilter)}` : ''}`
  const rows = await api('GET', q).catch(e => { toast(e.message, 'danger'); return [] })
  if (!rows.length) { body.innerHTML = frag(empty('ยังไม่มีบันทึก')); return }
  body.innerHTML = frag(html`<div class="table-wrap"><table class="table">${app.logsTab === 'admin'
    ? html`<tr><th>เวลา</th><th>โดย</th><th>การกระทำ</th><th>รายละเอียด</th></tr>${rows.map(r => html`<tr><td class="when" title="${fullTime(r.ts)}">${ago(r.ts)}</td><td>${r.actorName}</td><td>${r.action}</td><td class="mono">${r.detail ?? ''}</td></tr>`)}`
    : html`<tr><th>เวลา</th><th>เครื่องมือ</th><th>ข้อมูลที่ส่งเข้า</th><th>ผลลัพธ์</th></tr>${rows.map(r => html`<tr><td class="when" title="${fullTime(r.ts)}">${ago(r.ts)}</td><td>${toolName(r.tool)}</td><td class="mono">${r.input}</td><td class="when">${Number(r.resultChars ?? 0).toLocaleString('th-TH')} ตัวอักษร</td></tr>`)}`
  }</table></div>`)
}

Object.assign(ACTIONS, {
  async 'refresh-logs'() { await mount() },
  async 'filter-logs'() { app.logFilter = $('#log-filter').value.trim(); await mount() },
})
Object.assign(CHANGES, {
  'logs-tab'(el) { app.logsTab = el.value; renderApp() },
})
