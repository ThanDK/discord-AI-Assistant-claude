import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { fullTime, loading, notice } from '../core/ui.js'

// ROADMAP 2.3, ADR-003 #5: the Claude account the bot runs on, read-only (GET /api/claude-account,
// lib/account.ts). Switching accounts waits for the official docs and a real bot restart.
export function render() {
  return html`<div class="card"><div class="card-head"><h2>บัญชี Claude ของบอต</h2><span class="badge">อ่านอย่างเดียว</span></div>
    <div class="card-body" id="account-body">${loading()}</div></div>`
}

const kv = (k, v) => html`<div class="row"><div class="main-text grow"><div class="title">${k}</div></div><div class="mono">${v || '—'}</div></div>`

function view(a) {
  if (!a.installed) return frag(notice('warn', 'ไม่พบคำสั่ง claude บนเครื่องนี้: บอตเริ่มไม่ได้จนกว่าจะติดตั้ง Claude Code'))
  if (!a.readable) return frag(notice('warn', 'claude auth status ไม่ตอบเป็น JSON: Claude Code อาจเก่าหรือใหม่กว่าที่แอปรู้จัก'))
  const state = !a.loggedIn ? notice('warn', html`ยังไม่ได้ login: เปิด <span class="mono">start-bot.cmd</span> บนเครื่องนี้หนึ่งครั้งเพื่อ login`)
    : a.subscription ? notice('ok', 'ใช้ subscription ผ่าน claude.ai: บอตไม่คิดเงินต่อ token')
      : notice('danger', html`login ด้วย <span class="mono">${a.authMethod || '?'}</span> ไม่ใช่ subscription: บอตจะไม่เริ่ม (discord-bot.ps1 ยอมเฉพาะ claude.ai เพราะแบบอื่นคิดเงินต่อ token)`)
  return frag(html`${state}
    ${kv('login แล้ว', a.loggedIn ? 'ใช่' : 'ไม่')}
    ${kv('วิธี login', a.authMethod)}
    ${kv('แพ็กเกจ', a.subscriptionType)}
    ${kv('ผู้ให้บริการ API', a.apiProvider)}
    <p class="hint">${icon('info')} ตรวจด้วย environment เดียวกับบอต ในโฟลเดอร์ของ workspace ที่ใช้อยู่ · ไม่แสดงอีเมลและองค์กร · ตรวจเมื่อ ${fullTime(a.checkedAt)} (เก็บผลไว้ 30 วินาที) · การสลับบัญชีรอตรวจกับเอกสารทางการและรีสตาร์ตบอตจริงก่อน (ADR-003 ข้อ 5)</p>`)
}

export async function mount() {
  if (!$('#account-body')) return
  let a = null
  let err = ''
  try { a = await api('GET', '/api/claude-account') } catch (e) { err = e.message }
  const body = $('#account-body')
  if (body) body.innerHTML = a ? view(a) : frag(notice('warn', `ตรวจบัญชีไม่ได้: ${err}`))
}
