import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { empty, loading, notice } from '../core/ui.js'

// ROADMAP 2.3: the MCP catalog, read-only (GET /api/mcp, lib/mcp.ts). Per workspace, the servers
// its folder declares in .mcp.json (names and transport only) and the MCP tools its guard policy
// lets through. Adding a server is not done here: each one needs the owners' vetting first.
const TRANSPORT = { stdio: 'คำสั่งบนเครื่อง (stdio)', http: 'HTTP', sse: 'SSE', unknown: 'ไม่ทราบ' }

export function render() {
  return html`<div class="card"><div class="card-head"><h2>คลัง MCP</h2></div>
    <div class="card-body">
      ${notice('info', html`เครื่องมือ Discord ของ plugin ใช้ได้ทุก workspace · server อื่นใน <span class="mono">.mcp.json</span> ของ workspace ใช้ได้เมื่อ guard ยอมชื่อเครื่องมือของมันเท่านั้น และต้องให้ owner ตรวจ server นั้นก่อนเพิ่ม (ADR-002 ข้อ 5)`)}
      <div id="mcp-body">${loading()}</div>
    </div></div>`
}

function view(list) {
  if (!list.length) return frag(empty('ยังไม่มี workspace'))
  return frag(html`${list.map(w => html`<div class="row wrap"><div class="main-text grow">
    <div class="title">${w.label}${w.active ? html` <span class="badge dev">ใช้อยู่</span>` : ''}</div>
    ${w.error ? html`<div class="sub">${icon('alert')} ${w.error}</div>` : ''}
    <div class="sub">server ใน .mcp.json: ${w.servers.length ? w.servers.map(s => html`<span class="badge">${s.name} · ${TRANSPORT[s.transport] ?? s.transport}</span> `) : 'ไม่มี'}</div>
    <div class="sub">เครื่องมือ MCP ที่ guard ยอมเพิ่ม: ${w.allowedTools.length ? html`<span class="mono">${w.allowedTools.join(', ')}</span>` : 'ไม่มี (เฉพาะของ Discord)'}</div>
  </div></div>`)}`)
}

export async function mount() {
  if (!$('#mcp-body')) return
  const list = await api('GET', '/api/mcp').catch(() => null)
  const body = $('#mcp-body')
  if (body) body.innerHTML = list ? view(list) : frag(notice('warn', 'อ่านรายการ MCP ไม่ได้'))
}
