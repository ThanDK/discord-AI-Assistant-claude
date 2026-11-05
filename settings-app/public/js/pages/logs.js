import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { ago, empty, fullTime, loading, seg, toast } from '../core/ui.js'
import { ACTIONS, CHANGES, app, renderApp } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderField } from '../forms/render.js'
import { toolName } from './overview.js'
import { LEVEL_TABS, devlogView } from './devlog-view.js'

const TABS = [['audit', 'บอตใช้เครื่องมือ'], ['admin', 'การแก้ไขในแอป'], ['devlog', 'devlog ของแอป']]

function filters() {
  if (app.logsTab === 'audit') return html`<input type="text" id="log-filter" class="filter" placeholder="กรองชื่อเครื่องมือ" aria-label="กรองชื่อเครื่องมือ" value="${app.logFilter}" data-enter="filter-logs">`
  if (app.logsTab === 'devlog') return html`${seg('devlog-level', LEVEL_TABS, app.devlogLevel, { change: 'devlog-level', label: 'ระดับขั้นต่ำ' })}
    <input type="text" id="devlog-filter" class="filter" placeholder="กรอง เช่น auth, /api/settings" aria-label="กรองข้อความใน devlog" value="${app.devlogFilter}" data-enter="filter-devlog">`
  return ''
}

export function render() {
  return html`<div class="card"><div class="card-head">${seg('logs-tab', TABS, app.logsTab, { change: 'logs-tab', label: 'ชนิดของบันทึก' })}<span class="grow"></span>
    ${filters()}
    <button class="btn sm" data-action="refresh-logs">${icon('refresh')}รีเฟรช</button></div>
    ${app.logsTab === 'devlog' ? html`<div class="card-body logs-debug"><div class="sfields">${renderField(store, store.leaf('logs.debug'))}</div></div>` : ''}
    <div class="card-body" id="logs-body">${loading()}</div></div>`
}

export async function mount() {
  const body = $('#logs-body')
  if (!body) return
  if (app.logsTab === 'devlog') {
    const q = `/api/devlog?limit=300&level=${encodeURIComponent(app.devlogLevel)}${app.devlogFilter ? `&q=${encodeURIComponent(app.devlogFilter)}` : ''}`
    const r = await api('GET', q).catch(e => { toast(e.message, 'danger'); return null })
    body.innerHTML = frag(r ? devlogView(r) : empty('อ่าน devlog ไม่ได้'))
    return
  }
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
  async 'filter-devlog'() { app.devlogFilter = $('#devlog-filter').value.trim(); await mount() },
})
Object.assign(CHANGES, {
  'logs-tab'(el) { app.logsTab = el.value; renderApp() },
  async 'devlog-level'(el) { app.devlogLevel = el.value; await mount() },
})
