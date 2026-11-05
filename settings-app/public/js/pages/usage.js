import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { empty, loading, notice, seg, toast } from '../core/ui.js'
import { CHANGES } from '../core/state.js'

// C1 (ROADMAP 1.5): what the bot used, per day. Counted from the bot's own files (lib/usage.ts):
// Claude Code's session files of every workspace and the audit log. Money is an estimate at Claude
// API list prices; the bot runs on the Max subscription, whose quota use the app cannot see.
const RANGES = [[7, '7 วัน'], [14, '14 วัน'], [30, '30 วัน'], [90, '90 วัน']]
let days = 14

export function render() {
  return html`<div class="card"><div class="card-head"><h2>การใช้งานของบอต</h2>${seg('usage-days', RANGES, days, { change: 'usage-days', label: 'ช่วงเวลา' })}</div>
    <div class="card-body" id="usage-body">${loading()}</div></div>`
}

const n0 = v => Math.round(v).toLocaleString('th-TH')
// 1234567 -> 1.2M: token counts are large, and their exact value is in the table.
const compact = v => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : n0(v))
const usd = v => `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`
// Axis ticks are round numbers: $0, $0.1, $0.25, $2.
const usdTick = v => `$${Number(v.toPrecision(3))}`
const tokensOf = b => b.input + b.output + b.cacheRead + b.cacheWrite
const dayLabel = d => new Date(`${d}T12:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })

const tile = (label, value, sub, ic) => html`<div class="card stat"><span class="stat-icon">${icon(ic)}</span><div><div class="label">${label}</div><div class="value">${value}</div>${sub ? html`<div class="hint">${sub}</div>` : ''}</div></div>`

// One series (estimated USD per day): bars on the accent color, rounded only at the data end,
// 2px apart, a light grid, muted labels; each bar's whole column is its hover target.
function chart(perDay) {
  const W = 720, H = 210, L = 56, R = 8, T = 12, B = 28
  const pw = W - L - R, ph = H - T - B
  const max = Math.max(...perDay.map(d => d.usd), 0)
  const top = niceTop(max)
  const y = v => T + ph - (v / top) * ph
  const slot = pw / perDay.length
  const bw = Math.max(1, slot - 2)
  const ticks = [0, top / 2, top]
  // About 7 date labels, always the last day, none crowding it.
  const every = Math.ceil(perDay.length / 7)
  const last = perDay.length - 1
  const labelled = i => i === last || (i % every === 0 && last - i >= Math.ceil(every / 2))
  const bars = perDay.map((d, i) => {
    const x = L + i * slot + (slot - bw) / 2
    const h = (d.usd / top) * ph
    const r = Math.min(4, bw / 2, h)
    const base = T + ph
    const path = h > 0 ? `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + bw - r}Q${x + bw},${base - h} ${x + bw},${base - h + r}V${base}Z` : ''
    const tip = `${dayLabel(d.day)}: ${usd(d.usd)} · ตอบ ${n0(d.turns)} ครั้ง${d.subagentTurns ? ` (+ subagent ${n0(d.subagentTurns)})` : ''} · token ${compact(tokensOf(d))}`
    return html`<g class="bar"><title>${tip}</title><rect x="${L + i * slot}" y="${T}" width="${slot}" height="${ph}" fill="transparent"></rect>${path ? html`<path d="${path}"></path>` : ''}</g>`
  })
  // The last label ends at the plot's right edge, so it is never cut off.
  const labels = perDay.map((d, i) => (!labelled(i) ? ''
    : i === last ? html`<text x="${W - R}" y="${H - 8}" text-anchor="end">${dayLabel(d.day)}</text>`
      : html`<text x="${L + i * slot + slot / 2}" y="${H - 8}" text-anchor="middle">${dayLabel(d.day)}</text>`))
  return html`<div class="chart-wrap"><svg class="usage-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="ค่าประมาณต่อวัน ${perDay.length} วัน สูงสุด ${usd(max)} ดูตัวเลขทั้งหมดในตารางด้านล่าง">
    ${ticks.map(t => html`<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"></line><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${usdTick(t)}</text>`)}
    ${bars}${labels}</svg></div>`
}

// The top of the scale: the smallest 1, 2, 2.5 or 5 times a power of ten that holds the maximum.
function niceTop(max) {
  if (!(max > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= max)
}

function table(head, rows) {
  return html`<div class="table-wrap"><table class="table"><thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`
}

function view(u) {
  const t = u.totals
  const out = [notice('info', html`นับจากไฟล์ของบอตเอง: บันทึกรอบการทำงานของ Claude Code ในโฟลเดอร์ของแต่ละ workspace และ audit log · เงินเป็น<b>ค่าประมาณเทียบราคา Claude API</b> (${u.priceSource}) บอตใช้ subscription Max จึงไม่ได้จ่ายตามนี้ และแอปมองไม่เห็นโควตาที่เหลือ`)]
  if (!u.parser.ok) out.push(notice('warn', `อ่านไฟล์บันทึกรอบการทำงานของบอตไม่ออก ${u.parser.unreadable} ไฟล์ (รูปแบบไฟล์ของ Claude Code อาจเปลี่ยน) ตัวเลขด้านล่างอาจขาด`))
  if (t.unpriced) out.push(notice('info', `มี ${n0(t.unpriced)} คำตอบจากโมเดลที่ไม่มีในตารางราคา: นับ token แต่ไม่คิดเงิน`))
  if (!t.turns && !t.subagentTurns) return frag(html`${out}${empty(`ยังไม่มีการใช้งานในช่วง ${u.days} วันนี้`)}`)
  out.push(html`<div class="grid cols-4 tight">
    ${tile('คำตอบของบอต', n0(t.turns), t.subagentTurns ? `+ subagent ${n0(t.subagentTurns)}` : '', 'message')}
    ${tile('รอบการทำงาน', n0(t.sessions), '', 'bot')}
    ${tile('token รวม', compact(tokensOf(t)), `ส่ง ${compact(t.input + t.cacheWrite)} · อ่าน cache ${compact(t.cacheRead)} · ตอบ ${compact(t.output)}`, 'list')}
    ${tile('ค่าประมาณเทียบ API', usd(t.usd), `${u.from} ถึง ${u.to}`, 'clock')}
  </div>`)
  out.push(html`<h3 class="section-title">ค่าประมาณต่อวัน (USD)</h3>${chart(u.perDay)}`)
  out.push(html`<h3 class="section-title">รายวัน</h3><p class="hint card-lead">อ่าน cache: ส่วนของบทสนทนาที่ Claude จำไว้แล้วและนำมาใช้ซ้ำ ถูกกว่าส่งใหม่มาก · เขียน cache: ส่วนที่ส่งไปใหม่แล้วให้ Claude จำไว้ใช้รอบถัดไป แพงกว่าส่งปกติ</p>${table(['วันที่', 'คำตอบ', 'subagent', 'ส่งเข้า', 'อ่าน cache', 'เขียน cache', 'ตอบ', 'ค่าประมาณ', 'เครื่องมือ', 'ถูกกัน'],
    [...u.perDay].reverse().map(d => html`<tr><td>${dayLabel(d.day)}</td><td>${n0(d.turns)}</td><td>${n0(d.subagentTurns)}</td><td>${compact(d.input)}</td><td>${compact(d.cacheRead)}</td><td>${compact(d.cacheWrite)}</td><td>${compact(d.output)}</td><td>${usd(d.usd)}</td><td>${n0(d.tools)}</td><td>${n0(d.blocked)}</td></tr>`))}`)
  out.push(html`<div class="grid cols-2 tight">
    <div><h3 class="section-title">ตาม workspace</h3>${table(['workspace', 'คำตอบ', 'token', 'ค่าประมาณ'], u.byWorkspace.map(w => html`<tr><td>${w.label}</td><td>${n0(w.turns + w.subagentTurns)}</td><td>${compact(tokensOf(w))}</td><td>${usd(w.usd)}</td></tr>`))}</div>
    <div><h3 class="section-title">ตามโมเดล</h3>${table(['โมเดล', 'คำตอบ', 'token', 'ค่าประมาณ'], u.byModel.map(m => html`<tr><td class="mono">${m.model}</td><td>${n0(m.turns + m.subagentTurns)}</td><td>${compact(tokensOf(m))}</td><td>${m.priced ? usd(m.usd) : 'ไม่มีราคา'}</td></tr>`))}</div>
  </div>`)
  if (u.topTools.length) out.push(html`<h3 class="section-title">เครื่องมือที่ใช้บ่อย</h3>${table(['เครื่องมือ', 'ครั้ง'], u.topTools.map(x => html`<tr><td class="mono">${x.tool}</td><td>${n0(x.calls)}</td></tr>`))}`)
  return frag(html`${out}`)
}

export async function mount() {
  const body = $('#usage-body')
  if (!body) return
  const u = await api('GET', `/api/usage?days=${days}`).catch(e => { toast(e.message, 'danger'); return null })
  if (!$('#usage-body')) return
  body.innerHTML = u ? view(u) : frag(empty('อ่านข้อมูลการใช้งานไม่ได้'))
}

Object.assign(CHANGES, {
  'usage-days'(el) {
    days = Number(el.value) || 14
    const body = $('#usage-body')
    if (body) body.innerHTML = frag(loading())
    return mount()
  },
})
