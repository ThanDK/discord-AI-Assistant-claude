import { frag, html, $ } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { ago, avatar, clock, empty, loading, notice } from '../core/ui.js'
import { ACTIONS, app, botStatus } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { saveNow } from '../forms/save.js'
import { botButtons, statusPill } from './common.js'
import { remoteStatusCard } from './access.js'
import { accountWarning, settingsChecks } from './overview-checks.js'

const EXPENSIVE_MODELS = ['opus', 'fable']
const EXPENSIVE_EFFORTS = ['xhigh', 'max']
// The notice about the Claude account from the last check: null = fine, undefined = no answer yet.
let account

export function warnings() {
  const S = app.S
  const w = []
  const st = botStatus()
  if (st.cls === 'off') w.push(['danger', 'บอตออฟไลน์อยู่ ตอนนี้ไม่มีใครคุยกับบอตใน Discord ได้', html`<button class="btn sm primary" data-action="bot" data-cmd="start">${icon('play')}เปิดบอต</button>`])
  if (st.cls === 'mid') w.push(['warn', 'บอตเปิดอยู่แต่ยังไม่เชื่อม Discord ถ้าค้างนานกว่า 1 นาที ให้ดูหน้าต่างบอตบนคอม'])
  const W = S.workspaces
  const wsBad = W && W.profiles[W.active] && !W.profiles[W.active].valid
  if (wsBad) w.push(['danger', 'โฟลเดอร์ workspace ที่ตั้งไว้ไม่ถูกต้อง: บอตเปิดไม่ได้จนกว่าจะแก้ workspace ใน bot.config.json (ระหว่างนี้แอปแก้ไฟล์ใน bot/)', html`<a class="btn sm" href="#/bot">ดู</a>`])
  if (S.pending.length) w.push(['info', `มีคำขอจับคู่รออนุมัติ ${S.pending.length} รายการ`, html`<a class="btn sm" href="#/people">ไปดู</a>`])
  if (S.dmPolicy === 'pairing') w.push(['warn', 'นโยบาย DM ยังเป็น "เปิดรับคำขอจับคู่" ใครในเซิร์ฟเวอร์ก็ขอรหัสได้ ควรเปลี่ยนเป็น "เฉพาะรายชื่อ" เมื่อเพิ่มคนครบ', html`<button class="btn sm" data-action="set-dm-policy" data-policy="allowlist">เปลี่ยนเลย</button>`])
  if (S.dmPolicy === 'disabled') w.push(['danger', 'นโยบาย DM เป็น "ปิดรับข้อความ" บอตไม่รับข้อความใหม่ แต่ปุ่มอนุมัติสิทธิ์ยังใช้ได้ · ถ้าต้องการหยุดจริงให้ปิดบอต', html`<button class="btn sm" data-action="set-dm-policy" data-policy="allowlist">เปิดกลับ</button>`])
  for (const c of S.channels.filter(c => c.enabled && !c.missing && !c.allowFrom.length)) {
    const loud = c.mode === 'listen'
    w.push([loud ? 'danger' : 'warn', loud
      ? `ห้อง #${c.name} ฟังทุกข้อความของทุกคนในห้อง ทุกข้อความจะไปถึง Claude บนคอมคุณและกินโควตา`
      : `ห้อง #${c.name} เปิดให้ทุกคนในห้องสั่งบอตได้ ข้อความของทุกคนจะไปถึง Claude บนคอมคุณ`, html`<button class="btn sm" data-action="edit-channel" data-id="${c.id}">แก้ไข</button>`])
  }
  for (const c of S.channels.filter(c => c.activeUntil && c.activeUntil > Date.now())) {
    w.push(['info', `ห้อง #${c.name} กำลังฟังทุกข้อความถึง ${clock(c.activeUntil)}`, html`<button class="btn sm" data-action="stop-listen" data-id="${c.id}">หยุดฟัง</button>`])
  }
  for (const c of S.channels.filter(c => c.pollFailing)) {
    w.push(['warn', `แอปอ่านคำสั่ง /active ในห้อง #${c.name} ไม่ได้ ตรวจว่าบอตมีสิทธิ์ดูห้องและอ่านประวัติข้อความ`])
  }
  for (const c of S.channels.filter(c => c.enabled && c.missing)) {
    w.push(['warn', `ห้อง ${c.id} ไม่มีในเซิร์ฟเวอร์แล้ว แต่ยังเปิดใช้อยู่`, html`<button class="btn sm" data-action="delete-channel" data-id="${c.id}">ลบออก</button>`])
  }
  if (account) w.push(account)
  if (!Object.values(S.lockdown).every(Boolean)) w.push(['danger', 'การล็อกความปลอดภัยของบอตไม่ครบ ให้ปิดแล้วเปิดแอปตั้งค่าใหม่บนคอม (แอปใส่ค่าล็อกให้ตอนเริ่ม) แล้วรีสตาร์ตบอต'])
  if (S.config.permissionMode === 'auto') w.push(['warn', 'โหมดอนุมัติเป็น "ให้ AI ตัดสินเอง" แนะนำ "ถามก่อนทุกครั้ง" สำหรับบอตที่รับคำสั่งจาก Discord', html`<a class="btn sm" href="#/bot">เปลี่ยน</a>`])
  // The plugin sends its Allow/Deny buttons to everyone on the DM allowlist, not only owners.
  const approvers = S.users.filter(u => u.dm && !u.owner)
  if (approvers.length && S.config.permissionMode !== 'dontAsk') {
    w.push(['danger', `${approvers.map(u => u.name || u.id).join(', ')} ไม่ใช่ owner แต่เปิด DM อยู่ จึงได้ปุ่มอนุมัติคำสั่งของบอตด้วย (กดให้บอตใช้เครื่องมือบนคอมคุณได้) · ปิด DM ของคนนั้น หรือใช้โหมด "ทำเฉพาะที่อนุญาต"`, html`<button class="btn sm" data-action="edit-user" data-id="${approvers[0].id}">แก้ไข</button>`])
  }
  for (const u of S.users.filter(u => u.unset)) w.push(['warn', `${u.name || u.id} ยังไม่มีบทบาทใน roles.json บอตจะไม่ทำตามคำขอของคนนี้ กดบันทึกผู้ใช้ครั้งหนึ่งเพื่อกำหนดบทบาท`, html`<button class="btn sm" data-action="edit-user" data-id="${u.id}">ตั้งบทบาท</button>`])
  const short = S.triggers.keywords.filter(k => k.length < 4)
  if (short.length) w.push(['warn', `คำเรียกบอต "${short.join('", "')}" สั้นและอาจอยู่ในคำอื่น (เช่น "นาย" อยู่ใน "ทนาย", "เจ้านาย") บอตจะตื่นบ่อยและกินโควตา`, html`<a class="btn sm" href="#/channels">แก้</a>`])
  if (EXPENSIVE_MODELS.includes(S.config.model) && EXPENSIVE_EFFORTS.includes(S.config.effort)) w.push(['warn', `บอตใช้ ${S.config.model} ระดับความคิด ${S.config.effort} ซึ่งกินโควตามากที่สุด`, html`<a class="btn sm" href="#/bot">เปลี่ยน</a>`])
  // Computed by the server over both lists (audit R-24).
  const broad = S.permissions.broad ?? []
  if (broad.length) w.push(['danger', `กฎกว้างเกินไป: ${broad.map(b => `${b.rule} (${b.list === 'allow' ? 'อนุญาต' : 'ถามก่อน'})`).join(', ')} · ใครที่สั่งบอตหรือกดปุ่มอนุมัติได้ก็ใช้สิทธิ์นี้ได้`, html`<a class="btn sm" href="#/permissions">ตรวจ</a>`])
  const N = S.notifyEffective
  if (N && ((S.notify.online && !N.online) || (S.notify.offline && !N.offline))) w.push(['warn', 'เปิดแจ้งเตือนบอตออนไลน์/ออฟไลน์ไว้ แต่ hook "แจ้ง owner" ปิดอยู่ จึงไม่มี DM ส่งไป', html`<a class="btn sm" href="#/permissions">เปิด hook</a>`])
  if (store.loaded) w.push(...settingsChecks(store))
  if (S.owners.length === 1) w.push(['info', 'มี owner คนเดียว ถ้าเข้าบัญชี Discord นี้ไม่ได้ จะเข้าแอปนี้จากภายนอกไม่ได้ แนะนำให้มี owner สำรองอีกคน'])
  if (S.remote.enabled && S.remote.status === 'error') w.push(['danger', `เข้าถึงจากทุกที่มีปัญหา: ${S.remote.error ?? 'ไม่ทราบสาเหตุ'}`])
  return w
}

const stat = (label, value, ic, href) => html`<a class="card stat" href="${href}"><span class="stat-icon">${icon(ic)}</span><div><div class="label">${label}</div><div class="value">${value}</div></div></a>`
const MODE_LABEL = { manual: 'ถามก่อนทุกครั้ง', dontAsk: 'ทำเฉพาะที่อนุญาต', auto: 'ให้ AI ตัดสินเอง' }

function botCard() {
  const S = app.S
  return html`<div class="card"><div class="card-head"><h2>สถานะบอต</h2></div><div class="card-body">
    <div class="hero">${avatar(S.bot?.avatar, S.bot?.name, 'lg')}<div class="grow"><div class="title-lg">${S.bot?.name ?? 'บอต'}</div><div class="hint">${S.status?.since ? `เปิดเมื่อ ${ago(S.status.since)}` : 'ยังไม่ได้เปิด'}</div></div>${statusPill()}</div>
    <div class="chips"><span class="chip">${icon('bot')}${S.config.model}</span><span class="chip">effort ${S.config.effort}</span><span class="chip">${icon('lock')}${MODE_LABEL[S.config.permissionMode] ?? S.config.permissionMode}</span></div>
    <div class="btn-row" data-bot-actions-card>${botButtons(false)}</div>
  </div></div>`
}

export const adminRow = r => html`<div class="row"><div class="main-text"><div class="title">${r.action}</div><div class="sub">${r.actorName} · ${ago(r.ts)}${r.detail ? html` · <span class="mono">${r.detail}</span>` : ''}</div></div></div>`
export const toolName = t => String(t).replace(/^mcp__plugin_discord_discord__/, 'discord · ')
const auditRow = r => html`<div class="row"><div class="main-text"><div class="title">${toolName(r.tool)}</div><div class="sub">${ago(r.ts)} · <span class="mono">${String(r.input).slice(0, 120)}</span></div></div></div>`

// "เรียบร้อย" only once the Claude account check has answered too.
function checksCard() {
  const w = warnings()
  return html`<div class="card" id="checks-card"><div class="card-head"><h2>สิ่งที่ควรตรวจ</h2>${w.length ? html`<span class="badge warn">${w.length}</span>` : ''}</div><div class="card-body stack">
    ${w.length ? w.map(([k, t, a]) => notice(k, t, a)) : account === undefined ? loading() : notice('ok', 'ทุกอย่างเรียบร้อย ไม่มีอะไรต้องแก้')}
  </div></div>`
}

export function render() {
  const S = app.S
  return html`
  <div class="grid cols-4">
    ${stat('คุยกับบอตทาง DM ได้', S.users.filter(u => u.dm).length, 'users', '#/people')}
    ${stat('Owner', S.owners.length, 'shield', '#/people')}
    ${stat('ห้องที่เปิดใช้', S.channels.filter(c => c.enabled).length, 'hash', '#/channels')}
    ${stat('คำขอจับคู่', S.pending.length, 'message', '#/people')}
  </div>
  <div class="grid cols-2">${botCard()}${remoteStatusCard(false)}</div>
  ${checksCard()}
  <div class="grid cols-2">
    <div class="card"><div class="card-head"><h2>การแก้ไขล่าสุด</h2><span class="grow"></span><button class="btn sm" data-action="goto-logs" data-tab="admin">ดูทั้งหมด</button></div><div class="card-body" id="recent-admin">${loading()}</div></div>
    <div class="card"><div class="card-head"><h2>บอตใช้เครื่องมือล่าสุด</h2><span class="grow"></span><button class="btn sm" data-action="goto-logs" data-tab="audit">ดูทั้งหมด</button></div><div class="card-body" id="recent-audit">${loading()}</div></div>
  </div>`
}

// Apart from the logs below: the check starts PowerShell and the CLI, so it answers last.
async function checkAccount() {
  const next = await api('GET', '/api/claude-account').then(a => accountWarning(a), e => accountWarning(null, e.message))
  const changed = JSON.stringify(next) !== JSON.stringify(account)
  account = next
  const card = $('#checks-card')
  if (card && changed) card.outerHTML = frag(checksCard())
}

export async function mount() {
  checkAccount()
  const [admin, audit] = await Promise.all([
    api('GET', '/api/logs?kind=admin&limit=6').catch(() => []),
    api('GET', '/api/logs?kind=audit&limit=6').catch(() => []),
  ])
  const a = $('#recent-admin')
  const b = $('#recent-audit')
  if (a) a.innerHTML = frag(admin.length ? admin.map(adminRow) : empty('ยังไม่มีการแก้ไข'))
  if (b) b.innerHTML = frag(audit.length ? audit.map(auditRow) : empty('บอตยังไม่ได้ใช้เครื่องมือ'))
}

Object.assign(ACTIONS, {
  // Through the same save path as the form, so a risky value still asks first.
  async 'set-dm-policy'(el) { await saveNow('access.dmPolicy', el.dataset.policy) },
  'goto-logs'(el) { app.logsTab = el.dataset.tab; location.hash = '#/logs' },
})
