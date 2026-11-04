import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { ago, empty, fullTime, loading, notice } from '../core/ui.js'
import { ACTIONS } from '../core/state.js'
import { toolName } from './overview.js'

// ROADMAP 2.3: what the director (the bot's main session) has been doing, read-only. The newest
// session of each workspace (GET /api/activity), today's counts (GET /api/usage?days=1) and the
// latest tool calls from the audit log, with its work in the memory repository picked out.
export function render() {
  return html`<div class="card"><div class="card-head"><h2>กิจกรรมของ director</h2><button class="btn sm" data-action="activity-refresh">${icon('refresh')}โหลดใหม่</button></div>
    <div class="card-body" id="activity-body">${loading()}</div></div>`
}

const n0 = v => Math.round(v).toLocaleString('th-TH')
const compact = v => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : n0(v))
// The audit log keeps a tool's input as JSON text (lib/logs.ts); these Bash commands are the
// director's writes to the memory repository (the guard allows them only in its clone).
const MEMORY_WORK = /"command":"(gh issue (create|comment|edit|close|reopen)|git (add|commit|push))\b/
const table = (head, rows) => html`<div class="table-wrap"><table class="table"><thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`
const tile = (label, value, sub, ic) => html`<div class="card stat"><span class="stat-icon">${icon(ic)}</span><div><div class="label">${label}</div><div class="value">${value}</div>${sub ? html`<div class="hint">${sub}</div>` : ''}</div></div>`
const calls = rows => table(['เวลา', 'เครื่องมือ', 'ข้อมูลที่ส่งเข้า'], rows.map(r => html`<tr><td class="when" title="${fullTime(r.ts)}">${ago(r.ts)}</td><td>${toolName(r.tool)}${r.blocked ? html` <span class="badge danger">ถูกกัน</span>` : ''}</td><td class="mono">${r.input}</td></tr>`))

function view(ws, today, audit) {
  const out = []
  out.push(html`<h3 class="section-title">session ล่าสุดของแต่ละ workspace</h3>`)
  out.push(ws ? table(['workspace', 'session', 'เขียนล่าสุด', 'context ตอนตอบล่าสุด'], ws.map(w => html`<tr>
      <td>${w.label}${w.active ? html` <span class="badge dev">ใช้อยู่</span>` : ''}</td>
      <td class="mono">${w.session ? w.session.id.slice(0, 8) : '—'}</td>
      <td class="when"${w.session ? html` title="${fullTime(w.session.lastWrite)}"` : ''}>${w.session ? ago(w.session.lastWrite) : 'ยังไม่มี session'}</td>
      <td>${w.session?.contextTokens != null ? `${compact(w.session.contextTokens)} token` : '—'}</td></tr>`))
    : notice('warn', 'อ่าน session ของ workspace ไม่ได้'))
  if (today) {
    const t = today.totals
    out.push(html`<h3 class="section-title">วันนี้</h3><div class="grid cols-4 tight">
      ${tile('คำตอบ', n0(t.turns), t.subagentTurns ? `+ subagent ${n0(t.subagentTurns)}` : '', 'message')}
      ${tile('session', n0(t.sessions), '', 'bot')}
      ${tile('เครื่องมือ', n0(today.perDay.at(-1)?.tools ?? 0), '', 'list')}
      ${tile('ถูก guard กัน', n0(today.perDay.at(-1)?.blocked ?? 0), '', 'shield')}
    </div>`)
  } else out.push(notice('warn', 'อ่านตัวเลขของวันนี้ไม่ได้'))
  if (audit) {
    const memory = audit.filter(r => r.tool === 'Bash' && !r.blocked && MEMORY_WORK.test(String(r.input ?? '')))
    out.push(html`<h3 class="section-title">งานใน repo memory</h3>`)
    out.push(memory.length ? calls(memory.slice(0, 10)) : empty('ยังไม่มี Issue หรือ push ไปที่ repo memory ในบันทึกช่วงนี้'))
    out.push(html`<h3 class="section-title">เครื่องมือที่ใช้ล่าสุด</h3>`)
    out.push(audit.length ? calls(audit.slice(0, 10)) : empty('ยังไม่มีการใช้เครื่องมือ'))
    out.push(html`<p class="hint">ทั้งหมดอยู่ที่หน้า <a href="#/logs">บันทึก</a></p>`)
  } else out.push(notice('warn', 'อ่านบันทึกการใช้เครื่องมือไม่ได้'))
  return frag(html`${out}`)
}

export async function mount() {
  if (!$('#activity-body')) return
  const quiet = p => p.catch(() => null)
  const [ws, today, audit] = await Promise.all([
    quiet(api('GET', '/api/activity')),
    quiet(api('GET', '/api/usage?days=1')),
    quiet(api('GET', '/api/logs?kind=audit&limit=200')),
  ])
  const body = $('#activity-body')
  if (body) body.innerHTML = view(ws, today, audit)
}

Object.assign(ACTIONS, {
  'activity-refresh'() {
    const body = $('#activity-body')
    if (body) body.innerHTML = frag(loading())
    return mount()
  },
})
