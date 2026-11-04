'use strict'
// Owner dashboard for the Discord coordinator bot. Plain JS, no build step.
// All markup goes through html``, which escapes every interpolated value unless that value is
// itself html`` output, so Discord names and channel names can never inject markup.

const RAW = Symbol('raw')
const raw = s => ({ [RAW]: String(s) })
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
function frag(v) {
  if (v == null || v === false) return ''
  if (Array.isArray(v)) return v.map(frag).join('')
  if (typeof v === 'object' && RAW in v) return v[RAW]
  return esc(v)
}
function html(strings, ...vals) {
  let out = strings[0]
  for (let i = 0; i < vals.length; i++) out += frag(vals[i]) + strings[i + 1]
  return raw(out)
}
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const attr = (name, on) => (on ? raw(` ${name}`) : '')

// ---------- icons ----------

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4.5"/><circle cx="12" cy="3.5" r="1"/><path d="M9 13.5v1M15 13.5v1"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.6a6.5 6.5 0 0 1 3.5 5.4"/>',
  hash: '<path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18"/>',
  shield: '<path d="M12 3 4.5 6v6c0 4.4 3.2 8.2 7.5 9 4.3-.8 7.5-4.6 7.5-9V6z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  logout: '<path d="M9 21H5V3h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  check: '<path d="M5 12.5 10 17 19 7"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14.5 8.5l2 2"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v6H4V6h6"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/>',
  device: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7.5 15h9"/>',
}
const icon = (name, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ''}</svg>`)

// ---------- labels ----------

const NAV = [
  { id: 'overview', label: 'ภาพรวม', icon: 'home' },
  { id: 'bot', label: 'บอต', icon: 'bot' },
  { id: 'people', label: 'ผู้ใช้', icon: 'users', badge: () => S.pending.length },
  { id: 'channels', label: 'ห้อง', icon: 'hash' },
  { id: 'permissions', label: 'สิทธิ์', icon: 'shield' },
  { id: 'access', label: 'การเข้าถึง', icon: 'globe' },
  { id: 'logs', label: 'บันทึก', icon: 'list' },
]
const ROLE_LABEL = { owner: 'Owner', dev: 'Dev', viewer: 'Viewer' }
const ROLE_DESC = {
  owner: 'เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง ได้ปุ่มอนุมัติคำสั่งของบอตใน DM',
  dev: 'ใช้คำสั่งทำงานของทีมได้ เช่น /progress-record, /next · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
  viewer: 'คุยถามตอบและดูสถานะได้อย่างเดียว · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
}
// Relative cost per token from the API list prices (2026-10): subscription quota is used up
// in roughly the same proportion.
const MODELS = [
  ['sonnet', 'Sonnet', 'สมดุลระหว่างความเร็วกับความฉลาด · กินโควตา 1× (แนะนำ)'],
  ['haiku', 'Haiku', 'เร็วและประหยัดที่สุด · ประมาณ 1/20 ของ Sonnet'],
  ['opus', 'Opus', 'ฉลาดกว่า เหมาะกับงานวางแผนและวิเคราะห์ · ประมาณ 2× ของ Sonnet'],
  ['fable', 'Fable', 'รุ่นสูงสุด คิดตลอดเวลาปิดไม่ได้ · ประมาณ 5× ของ Sonnet'],
]
const EXPENSIVE_MODELS = ['opus', 'fable']
const EXPENSIVE_EFFORTS = ['xhigh', 'max']
// Allow rules this broad let anyone who can steer the bot use them without asking.
const BROAD_RULE = /^(Bash|PowerShell|Edit|Write|Read|WebFetch)(\((\*|\*\*|\*:\*)?\))?$/
const EFFORTS = [['low', 'ต่ำ'], ['medium', 'กลาง'], ['high', 'สูง'], ['xhigh', 'สูงมาก'], ['max', 'สูงสุด']]
const MODES = [
  ['manual', 'ถามก่อนทุกครั้ง', 'อะไรที่ไม่ได้อนุญาตไว้ บอตจะส่งปุ่มอนุญาต/ปฏิเสธไปที่ DM ของทุกคนที่คุยกับบอตทาง DM ได้ (ไม่ใช่แค่ owner) · คำสั่ง shell นอกกฎถูก hook กันไว้เสมอแม้มีคนกดอนุญาต', true],
  ['dontAsk', 'ทำเฉพาะที่อนุญาต', 'ไม่ถามเลย อะไรนอกรายการอนุญาตถูกปฏิเสธทันที เหมาะตอนไม่มีใครคอยกด'],
  ['auto', 'ให้ AI ตัดสินเอง', 'ตัวจัดประเภทของ Claude ตัดสินว่าคำสั่งไหนเสี่ยง ไม่แนะนำสำหรับบอตที่รับคำสั่งจาก Discord'],
]
const MODE_LABEL = Object.fromEntries(MODES.map(([v, l]) => [v, l]))
const DM_POLICIES = [['allowlist', 'เฉพาะรายชื่อ'], ['pairing', 'เปิดรับคำขอจับคู่'], ['disabled', 'ปิดทั้งหมด']]
const DM_POLICY_DESC = {
  allowlist: 'คุยได้เฉพาะคนในรายชื่อด้านล่าง คนอื่นที่ DM มาบอตจะเงียบใส่ (แนะนำ)',
  pairing: 'ใครที่อยู่เซิร์ฟเวอร์เดียวกันก็ DM ขอรหัสจับคู่ได้ ใช้ชั่วคราวตอนเพิ่มคน แล้วกลับไปเป็น "เฉพาะรายชื่อ"',
  disabled: 'สวิตช์ฉุกเฉิน: บอตทิ้งทุกข้อความ ทั้ง DM และในห้อง จนกว่าจะเปลี่ยนกลับ',
}
const CHANNEL_MODES = [
  ['mention', 'เรียกก่อนเท่านั้น', 'บอตตอบเมื่อถูก @mention, ตอบกลับข้อความบอต หรือใช้คำสั่ง/คำเรียกที่เปิดไว้ · เหมาะกับห้องคุยรวม ประหยัดโควตาที่สุด', 'lock'],
  ['activatable', 'เรียกก่อน + เปิดฟังชั่วคราว', 'ปกติต้องเรียกก่อน แต่พิมพ์ /active ให้บอตฟังทุกข้อความชั่วคราวได้ แล้วกลับเองเมื่อหมดเวลา · เหมาะตอนประชุมหรือระดมความคิด', 'clock'],
  ['listen', 'ฟังทุกข้อความ', 'บอตเห็นทุกข้อความของคนที่ได้รับอนุญาต ไม่ต้องเรียก · เหมาะกับห้องทำงานเฉพาะทีม ใช้โควตามากที่สุด', 'volume'],
]
const MODE_SHORT = { mention: 'เรียกก่อน', activatable: 'เรียกก่อน + /active', listen: 'ฟังทุกข้อความ' }
const USE_CASES = [
  ['ห้องทำงานของทีม เช่น #progress', 'ฟังทุกข้อความ + เฉพาะสมาชิกทีม'],
  ['ห้องคุยรวมของเซิร์ฟเวอร์', 'เรียกก่อนเท่านั้น + เฉพาะคนที่เลือก'],
  ['ประชุมหรือระดมความคิด', 'เรียกก่อน + เปิดฟังชั่วคราว แล้วพิมพ์ /active 30 ตอนเริ่ม'],
  ['สั่งงานเป็นคำสั่ง', 'เปิด "คำสั่งขึ้นต้นด้วย /" แล้วพิมพ์ /progress-record ได้เลยโดยไม่ต้อง @mention'],
  ['คุยส่วนตัวกับบอต', 'DM ได้เลยทุกข้อความ ไม่ต้องเรียก (เฉพาะคนในรายชื่อ DM)'],
]
const SLASH_RE = '^\\s*/\\S'
const BANG_RE = '^\\s*!\\S'
const ACTIVE_RE = /^\s*[/!](?:active|ฟัง)(?:\s+(\d{1,4}))?\s*$/i
const QUIET_RE = /^\s*[/!](?:quiet|inactive|เงียบ)\s*$/i
const clock = ms => new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
const LOCK_ITEMS = [
  ['chromeBlocked', 'บอตเข้าถึง Chrome ที่คุณล็อกอินบัญชีไว้ไม่ได้'],
  ['connectorsBlocked', 'ไม่มี connector จาก claude.ai (เช่น Claude Docs)'],
  ['syncedPluginsBlocked', 'ไม่มีปลั๊กอินที่ sync จาก claude.ai (Gmail, Calendar, Slack, Notion …)'],
  ['syncedSkillsBlocked', 'ไม่มี skills ที่ sync จาก claude.ai'],
  ['readsConfined', 'อ่านไฟล์ได้เฉพาะในโฟลเดอร์ของบอตและไฟล์แนบจาก Discord'],
  ['tokenDenied', 'อ่านไฟล์ Bot Token ไม่ได้'],
  ['guardHook', 'hook กันทุกเครื่องมือ: ไม่ออกนอกโฟลเดอร์บอต ไม่แก้ตั้งค่าตัวเอง shell ทำได้เฉพาะตามกฎ'],
]

// ---------- state ----------

let S = null
let ME = null
let needsRestart = false
let logsTab = 'audit'
let logFilter = ''
let pollTimer = null

const route = () => {
  const r = location.hash.replace(/^#\/?/, '')
  return NAV.some(n => n.id === r) ? r : 'overview'
}

async function api(method, path, body) {
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-requested-with': 'settings-app' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (r.status === 401 && path.startsWith('/api/')) {
    showLogin()
    throw Object.assign(new Error('กรุณาเข้าสู่ระบบ'), { status: 401, silent: true })
  }
  if (!r.ok) throw Object.assign(new Error(data.error || `เกิดข้อผิดพลาด (${r.status})`), { status: r.status, data })
  return data
}

async function reload() {
  S = await api('GET', '/api/state')
  ME = S.me
  renderApp()
}

// ---------- small renderers ----------

function toast(msg, kind = '') {
  const t = document.createElement('div')
  t.className = `toast ${kind}`
  t.textContent = msg
  $('#toasts').append(t)
  setTimeout(() => t.remove(), kind === 'danger' ? 6500 : 3500)
}

const avatar = (url, name, cls = '') => url
  ? html`<img class="avatar ${cls}" src="${url}" alt="" referrerpolicy="no-referrer" loading="lazy">`
  : html`<span class="avatar ${cls}">${(name || '?').trim().charAt(0).toUpperCase() || '?'}</span>`
const NOTICE_ICON = { ok: 'check', warn: 'alert', danger: 'alert', info: 'info' }
const notice = (kind, text, action = '') => html`<div class="notice ${kind}">${icon(NOTICE_ICON[kind])}<div class="grow">${text}</div>${action}</div>`
const empty = text => html`<div class="empty">${text}</div>`
const loading = () => html`<div class="loading-row"><span class="spinner"></span>กำลังโหลด…</div>`
const toggle = ({ id = '', change = '', on = false, disabled = false, dataId = '' }) => html`<span class="switch"><input type="checkbox"${id ? raw(` id="${esc(id)}"`) : ''}${change ? raw(` data-change="${esc(change)}"`) : ''}${dataId ? raw(` data-id="${esc(dataId)}"`) : ''}${attr('checked', on)}${attr('disabled', disabled)}><span class="track"></span></span>`
const seg = (name, opts, cur, change = '') => html`<div class="seg" role="radiogroup">${opts.map(([v, l]) => html`<label><input type="radio" name="${name}" value="${v}"${attr('checked', v === cur)}${change ? raw(` data-change="${esc(change)}"`) : ''}><span>${l}</span></label>`)}</div>`
const listItem = v => html`<div class="list-item"><span class="mono grow">${v}</span><button type="button" class="icon-btn" data-action="remove-item" title="ลบ" aria-label="ลบ">${icon('x')}</button></div>`

function ago(ts) {
  const t = typeof ts === 'number' ? ts : Date.parse(ts)
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 45) return 'เมื่อสักครู่'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} นาทีที่แล้ว`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ชม.ที่แล้ว`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} วันที่แล้ว`
  return new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
}
const fullTime = ts => new Date(ts).toLocaleString('th-TH')

function device(ua = '') {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'อุปกรณ์อื่น'
  const br = /Discord/i.test(ua) ? 'แอป Discord' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'เบราว์เซอร์'
  return `${br} · ${os}`
}

const userOf = id => S.users.find(u => u.id === id)
const nameOf = id => userOf(id)?.name || S.pending.find(p => p.senderId === id)?.name || id
const channelName = id => S.channels.find(c => c.id === id)?.name ?? id

function botStatus(st = S?.status) {
  if (st?.running && st?.serverUp) return { cls: 'on', text: 'ออนไลน์' }
  if (st?.running) return { cls: 'mid', text: 'กำลังเริ่ม' }
  return { cls: 'off', text: 'ออฟไลน์' }
}
const statusPill = () => { const b = botStatus(); return html`<span class="pill ${b.cls}" data-status-pill>${b.text}</span>` }

function botButtons(compact) {
  const running = S.status?.running
  const lbl = text => html`<span class="label">${text}</span>`
  if (!running) return html`<button class="btn ${compact ? 'sm' : ''} primary" data-action="bot" data-cmd="start">${icon('play')}${lbl('เปิดบอต')}</button>`
  return html`<button class="btn ${compact ? 'sm' : ''}" data-action="bot" data-cmd="restart">${icon('refresh')}${lbl('รีสตาร์ต')}</button><button class="btn ${compact ? 'sm' : ''} danger" data-action="bot" data-cmd="stop">${icon('stop')}${lbl('ปิดบอต')}</button>`
}

// ---------- modal ----------

function modal({ title, body, foot }) {
  const d = $('#modal')
  d.innerHTML = frag(html`<div class="modal-head"><span class="grow">${title}</span><button type="button" class="icon-btn" data-action="close-modal" aria-label="ปิด">${icon('x')}</button></div><div class="modal-body">${body}</div><div class="modal-foot">${foot}</div>`)
  if (!d.open) d.showModal()
  return d
}
function closeModal() { const d = $('#modal'); if (d.open) d.close() }

function confirmDialog({ title, text, okLabel = 'ยืนยัน', danger = false }) {
  return new Promise(resolve => {
    // Its own <dialog>, stacked on top: answering never wipes the form a confirmation came from.
    const d = document.createElement('dialog')
    d.innerHTML = frag(html`<div class="modal-head"><span class="grow">${title}</span><button type="button" class="icon-btn" data-action="close-modal" aria-label="ปิด">${icon('x')}</button></div><div class="modal-body"><p class="confirm-text">${text}</p></div><div class="modal-foot"><button type="button" class="btn" data-confirm="no">ยกเลิก</button><button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" data-confirm="yes">${okLabel}</button></div>`)
    document.body.append(d)
    d.showModal()
    let settled = false
    const done = v => {
      if (settled) return
      settled = true
      d.removeEventListener('click', onClick)
      d.removeEventListener('close', onClose)
      if (d.open) d.close()
      d.remove()
      resolve(v)
    }
    const onClick = e => {
      const b = e.target.closest('[data-confirm]')
      if (b) { e.stopPropagation(); done(b.dataset.confirm === 'yes') }
      else if (e.target.closest('[data-action="close-modal"]')) { e.stopPropagation(); done(false) }
    }
    const onClose = () => done(false)
    d.addEventListener('click', onClick)
    d.addEventListener('close', onClose)
  })
}

// Retries a request with confirmCutoff after the user agrees, for actions that cut off the
// connection they are using (turning remote access off from the internet, rotating the URL).
async function withCutoffConfirm(method, path, body, prompt) {
  try {
    return await api(method, path, body)
  } catch (e) {
    if (!e.data?.needsConfirm) throw e
    if (!(await confirmDialog({ title: prompt, text: e.message, okLabel: 'ทำต่อ', danger: true }))) return null
    return api(method, path, { ...body, confirmCutoff: true })
  }
}

// ---------- shell ----------

function renderApp() {
  if (!S) return
  const r = route()
  const nav = NAV.find(n => n.id === r)
  $('#app').innerHTML = frag(html`
  <div class="app" id="shell">
    <aside class="sidebar">
      <div class="brand">${avatar(S.bot?.avatar, S.bot?.name)}<div class="grow"><b>${S.bot?.name ?? 'บอต'}</b><span class="hint">แผงควบคุมของ owner</span></div></div>
      <nav>${NAV.map(n => {
        const count = n.badge?.() ?? 0
        return html`<a href="#/${n.id}" class="nav-item ${n.id === r ? 'active' : ''}" data-action="nav">${icon(n.icon)}<span>${n.label}</span>${count ? html`<span class="count">${count}</span>` : ''}</a>`
      })}</nav>
      <div class="me">${avatar(ME.avatar, ME.name, 'sm')}<div class="grow"><b>${ME.name}</b><span class="hint">${ME.local ? 'บนคอมที่รันบอต' : 'ผ่านอินเทอร์เน็ต'}</span></div>
        <button class="icon-btn" data-action="theme" title="สลับโหมดสี" aria-label="สลับโหมดสี">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
        <button class="icon-btn" data-action="logout" title="ออกจากระบบ" aria-label="ออกจากระบบ">${icon('logout')}</button></div>
    </aside>
    <div class="scrim" data-action="close-nav"></div>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn menu" data-action="open-nav" aria-label="เมนู">${icon('menu')}</button>
        <h1>${nav.label}</h1>
        <span class="grow"></span>
        ${statusPill()}
        <div class="top-actions" data-bot-actions>${botButtons(true)}</div>
      </header>
      <div class="content">
        ${S.safe ? html`<div class="banner">${icon('flask')}<span class="grow">โหมดทดสอบ: แอปตัวนี้ไม่ส่งอะไรเข้า Discord ไม่เปิด/ปิดบอต และไม่เปิด tunnel</span></div>` : ''}
        ${needsRestart || S.needsRestart ? html`<div class="banner">${icon('info')}<span class="grow">มีการตั้งค่าที่จะมีผลหลังรีสตาร์ตบอต</span><button class="btn sm primary" data-action="bot" data-cmd="restart">รีสตาร์ตเลย</button></div>` : ''}
        ${PAGES[r]()}
      </div>
    </div>
  </div>`)
  document.title = `${nav.label} · ${S.bot?.name ?? 'บอต'}`
  MOUNTS[r]?.()
}

// ---------- pages ----------

// Read-only for now: switching the bot's main session between projects (e.g. coordinator ↔
// Blender) arrives together with the / commands. Profiles live in bot.config.json `workspaces`.
function workspaceCard() {
  const W = S.workspaces
  if (!W) return ''
  return html`<div class="card"><div class="card-head"><h2>Workspace (session หลักของบอต)</h2><span class="badge">เร็ว ๆ นี้</span></div><div class="card-body">
    <p class="hint" style="margin:0 0 4px">บอตทำงานในโฟลเดอร์ของ workspace ที่เลือก (CLAUDE.md, สิทธิ์ และ MCP แยกกัน) · การสลับจะมาพร้อมคำสั่ง / ตอนนี้ดูได้อย่างเดียว</p>
    ${Object.entries(W.profiles).map(([id, p]) => html`<div class="row">${icon(id === W.active ? 'check' : 'folder', id === W.active ? 'ok' : '')}<div class="main-text"><div class="title">${p.label}</div><div class="sub mono">${p.home}${p.model ? ` · ${p.model}` : ''}${p.effort ? ` · ${p.effort}` : ''}</div></div>
      ${!p.valid ? html`<span class="badge danger">โฟลเดอร์ไม่ถูกต้อง</span>` : id === W.active ? html`<span class="badge dev">ใช้อยู่</span>` : ''}</div>`)}
  </div></div>`
}

function warnings() {
  const w = []
  const st = botStatus()
  if (st.cls === 'off') w.push(['danger', 'บอตออฟไลน์อยู่ ตอนนี้ไม่มีใครคุยกับบอตใน Discord ได้', html`<button class="btn sm primary" data-action="bot" data-cmd="start">${icon('play')}เปิดบอต</button>`])
  if (st.cls === 'mid') w.push(['warn', 'บอตเปิดอยู่แต่ยังไม่เชื่อม Discord ถ้าค้างนานกว่า 1 นาที ให้ดูหน้าต่างบอตบนคอม'])
  if (S.pending.length) w.push(['info', `มีคำขอจับคู่รออนุมัติ ${S.pending.length} รายการ`, html`<a class="btn sm" href="#/people">ไปดู</a>`])
  if (S.dmPolicy === 'pairing') w.push(['warn', 'นโยบาย DM ยังเป็น "เปิดรับคำขอจับคู่" ใครในเซิร์ฟเวอร์ก็ขอรหัสได้ ควรเปลี่ยนเป็น "เฉพาะรายชื่อ" เมื่อเพิ่มคนครบ', html`<button class="btn sm" data-action="set-dm-policy" data-policy="allowlist">เปลี่ยนเลย</button>`])
  if (S.dmPolicy === 'disabled') w.push(['danger', 'นโยบาย DM เป็น "ปิดทั้งหมด" บอตทิ้งทุกข้อความ ทั้ง DM และในห้อง', html`<button class="btn sm" data-action="set-dm-policy" data-policy="allowlist">เปิดกลับ</button>`])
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
  const broad = S.permissions.custom.allow.filter(r => BROAD_RULE.test(r))
  if (broad.length) w.push(['danger', `กฎ "อนุญาต" กว้างเกินไป: ${broad.join(', ')}`, html`<a class="btn sm" href="#/permissions">ตรวจ</a>`])
  if (S.owners.length === 1) w.push(['info', 'มี owner คนเดียว ถ้าเข้าบัญชี Discord นี้ไม่ได้ จะเข้าแอปนี้จากภายนอกไม่ได้ แนะนำให้มี owner สำรองอีกคน'])
  if (S.remote.enabled && S.remote.status === 'error') w.push(['danger', `เข้าถึงจากทุกที่มีปัญหา: ${S.remote.error ?? 'ไม่ทราบสาเหตุ'}`])
  return w
}

const stat = (label, value, ic, href) => html`<a class="card stat" href="${href}"><span class="stat-icon">${icon(ic)}</span><div><div class="label">${label}</div><div class="value">${value}</div></div></a>`

function botCard() {
  return html`<div class="card"><div class="card-head"><h2>สถานะบอต</h2></div><div class="card-body">
    <div class="hero">${avatar(S.bot?.avatar, S.bot?.name, 'lg')}<div class="grow"><div class="title-lg">${S.bot?.name ?? 'บอต'}</div><div class="hint">${S.status?.since ? `เปิดเมื่อ ${ago(S.status.since)}` : 'ยังไม่ได้เปิด'}</div></div>${statusPill()}</div>
    <div class="chips"><span class="chip">${icon('bot')}${S.config.model}</span><span class="chip">effort ${S.config.effort}</span><span class="chip">${icon('lock')}${MODE_LABEL[S.config.permissionMode] ?? S.config.permissionMode}</span></div>
    <div class="btn-row" data-bot-actions-card>${botButtons(false)}</div>
  </div></div>`
}

function remoteCard(full) {
  const R = S.remote
  // Switched off but the tunnel still answers (stopping it failed): say so, never "off".
  const [cls, text] = !R.enabled ? (R.status === 'on' ? ['mid', 'ยังปิดไม่สำเร็จ'] : ['off', 'ปิดอยู่']) : R.status === 'on' ? ['on', 'ใช้งานได้'] : R.status === 'starting' ? ['mid', 'กำลังเปิด…'] : ['off', 'มีปัญหา']
  return html`<div class="card"><div class="card-head"><h2>เข้าถึงจากทุกที่</h2><span class="grow"></span><span class="pill ${cls}">${text}</span></div><div class="card-body">
    <label class="switch-row"><span><b>ให้ owner เข้าแอปนี้ผ่านอินเทอร์เน็ต</b><span class="hint">ผ่าน Cloudflare Tunnel (HTTPS) ไม่ต้องเปิดพอร์ตเราเตอร์ เข้าสู่ระบบด้วยลิงก์ใช้ครั้งเดียวจาก DM Discord</span></span>${toggle({ change: 'remote', on: R.enabled, disabled: !R.installed && !R.enabled })}</label>
    ${R.enabled && R.url ? html`<div class="url-box"><span class="mono grow">${R.url}</span><button class="icon-btn" data-action="copy" data-text="${R.url}" title="คัดลอก" aria-label="คัดลอก">${icon('copy')}</button><a class="icon-btn" href="${R.url}" target="_blank" rel="noopener noreferrer" title="เปิด" aria-label="เปิด">${icon('external')}</a></div>` : ''}
    ${R.enabled && R.status === 'error' ? html`<div class="stack" style="margin-top:12px">${notice('danger', R.error ?? 'เปิดไม่สำเร็จ')}</div>` : ''}
    ${!R.installed ? html`<div class="stack" style="margin-top:12px">${notice('warn', 'ยังไม่ได้ติดตั้ง cloudflared (winget install Cloudflare.cloudflared)')}</div>` : ''}
    ${full && R.enabled ? html`<p class="hint" style="margin:12px 0 0">ที่อยู่นี้คงเดิมแม้แอปตั้งค่ารีสตาร์ต และจะเปลี่ยนเฉพาะเมื่อ tunnel เริ่มใหม่ (รีบูตคอม, tunnel หลุด หรือกดขอที่อยู่ใหม่) ซึ่งตอนนั้นบอตจะส่งที่อยู่ใหม่ทาง DM ให้ owner · Quick Tunnel ฟรีและไม่ต้องมีบัญชี แต่ Cloudflare ไม่รับประกันว่าจะใช้ได้ตลอด</p>
      <div class="btn-row"><button class="btn" data-action="rotate-url">${icon('refresh')}ขอที่อยู่ใหม่</button></div>` : ''}
    ${full ? html`<div class="field" style="margin-top:16px"><span class="field-label">ด่านยืนยันอีเมลของ Cloudflare ${R.emails?.length ? html`<span class="badge dev">เปิดอยู่</span>` : html`<span class="badge">ปิดอยู่</span>`}</span>
      <span class="hint">ระบบสำเร็จรูปของ Cloudflare (ฟรี ไม่ต้องมีบัญชี): ก่อนถึงหน้าแอป ต้องกรอกรหัสที่ Cloudflare ส่งไปอีเมลเหล่านี้ เป็นด่านที่สองนอกจากลิงก์ทาง DM · ใช้ได้กับเบราว์เซอร์ · บันทึกแล้วที่อยู่จะเปลี่ยนหนึ่งครั้ง · ถ้าอีเมลผิดจะเข้าจากข้างนอกไม่ได้จนกว่าจะแก้บนคอม · เว้นว่าง = ปิดด่าน</span>
      <div class="input-row"><input type="text" id="remote-emails" value="${(R.emails ?? []).join(', ')}" placeholder="owner@example.com, คนที่สอง@example.com" autocomplete="off" spellcheck="false"><button type="button" class="btn" data-action="save-remote-emails">${icon('check')}บันทึก</button></div>
    </div>` : ''}
  </div></div>`
}

const isListening = c => !!(c.activeUntil && c.activeUntil > Date.now())

function triggersCard() {
  const T = S.triggers
  const always = (title, sub) => html`<div class="row">${icon('check', 'ok')}<div class="main-text"><div class="title">${title}</div><div class="sub">${sub}</div></div><span class="badge">เปิดเสมอ</span></div>`
  return html`<div class="card"><div class="card-head"><h2>วิธีเรียกบอตในห้อง</h2><span class="badge dev">มีผลทันที · ใช้กับทุกห้อง</span></div><div class="card-body">
    <p class="hint" style="margin:0 0 4px">ใช้กับห้องที่อยู่ในโหมด "เรียกก่อน" ส่วนใน DM คนที่อยู่ในรายชื่อพิมพ์อะไรบอตก็รับเลย ไม่ต้องเรียก</p>
    ${always('@mention บอต', 'พิมพ์ @ แล้วเลือกชื่อบอต · @ยศของบอต, @everyone และ @here ก็ปลุกบอตด้วย')}
    ${always('ตอบกลับ (Reply) ข้อความของบอต', 'คุยต่อเนื่องได้โดยไม่ต้อง @mention ซ้ำ')}
    <label class="switch-row"><span><b>คำสั่งขึ้นต้นด้วย /</b><span class="hint">เช่น <span class="mono">/progress-record</span> <span class="mono">/status</span> · ถ้า Discord เด้งเมนูคำสั่งขึ้นมา พิมพ์ต่อแล้วกด Enter ได้เลย หรือใช้ ! แทน</span></span>${toggle({ id: 'tr-slash', on: T.slash })}</label>
    <label class="switch-row"><span><b>คำสั่งขึ้นต้นด้วย !</b><span class="hint">เช่น <span class="mono">!progress-record</span> · ไม่ชนกับเมนูคำสั่งของ Discord</span></span>${toggle({ id: 'tr-bang', on: T.bang })}</label>
    <div class="field" style="margin-top:12px"><span class="field-label">คำเรียกบอต</span>
      <span class="hint">ข้อความที่มีคำนี้อยู่ตรงไหนก็ได้จะปลุกบอต (ไม่สนตัวพิมพ์เล็ก/ใหญ่) เช่น claude, บอท · คำที่ใช้บ่อยจะทำให้บอตตื่นบ่อยและกินโควตา</span>
      <div class="list-edit" id="tr-keywords">${T.keywords.map(listItem)}</div>
      <div class="input-row"><input type="text" id="new-keyword" placeholder="เช่น claude" maxlength="80" data-enter="add-keyword"><button type="button" class="btn" data-action="add-keyword">${icon('plus')}เพิ่ม</button></div>
    </div>
    <details class="advanced"${attr('open', T.custom.length > 0)}><summary>ขั้นสูง: เขียนรูปแบบ (regex) เอง</summary>
      <div class="field" style="margin-top:10px"><span class="hint">ตรวจแบบไม่สนตัวพิมพ์เล็ก/ใหญ่ เช่น <span class="mono">^(ช่วย|help)</span> = ข้อความที่ขึ้นต้นด้วย "ช่วย" หรือ "help"</span>
        <div class="list-edit" id="tr-custom">${T.custom.map(listItem)}</div>
        <div class="input-row"><input type="text" id="new-custom" placeholder="^(ช่วย|help)" maxlength="80" data-enter="add-custom"><button type="button" class="btn" data-action="add-custom">${icon('plus')}เพิ่ม</button></div>
      </div>
    </details>
  </div><div class="card-foot"><button class="btn primary" data-action="save-triggers">${icon('check')}บันทึก</button></div></div>`
}

function simulatorCard() {
  const rooms = S.channels.filter(c => c.enabled && !c.missing)
  return html`<div class="card"><div class="card-head"><h2>${icon('flask')} ทดลองข้อความ</h2><span class="hint">ดูว่าถ้ามีคนพิมพ์แบบนี้ บอตจะรับไหม (ใช้ค่าที่บันทึกแล้ว)</span></div><div class="card-body">
    ${rooms.length ? html`<div class="grid cols-2 tight">
        <div class="field"><label for="sim-channel">ห้อง</label><select id="sim-channel" data-change="simulate">${rooms.map(c => html`<option value="${c.id}">#${c.name}</option>`)}</select></div>
        <div class="field"><label for="sim-user">ผู้ส่ง</label><select id="sim-user" data-change="simulate">${S.users.map(u => html`<option value="${u.id}">${u.name || u.id}</option>`)}<option value="stranger">คนอื่นในเซิร์ฟเวอร์</option></select></div>
      </div>
      <div class="field"><label for="sim-text">ข้อความ</label><input type="text" id="sim-text" placeholder="เช่น /progress-record · ช่วยสรุปหน่อย · /active 30" data-input="simulate"></div>
      <div class="chips"><label class="check"><input type="checkbox" id="sim-mention" data-change="simulate">มี @mention บอต</label><label class="check"><input type="checkbox" id="sim-reply" data-change="simulate">ตอบกลับข้อความของบอต</label></div>
      <div id="sim-result" style="margin-top:12px"></div>`
    : empty('ยังไม่มีห้องที่เปิดใช้ เปิดห้องก่อนแล้วค่อยทดลอง')}
  </div></div>`
}

function useCasesCard() {
  return html`<div class="card"><details class="advanced card-details"><summary><b>ตัวอย่างการตั้งค่าตามการใช้งาน</b></summary>
    <div class="usecases">${USE_CASES.map(([title, how]) => html`<div class="usecase"><b>${title}</b><span>${how}</span></div>`)}</div>
  </details></div>`
}

// Mirrors the plugin's gate (server.ts gate()/isMentioned()) plus the app's /active handling.
function decide(c, sender, text, mentioned, replied) {
  if (S.dmPolicy === 'disabled') return [false, 'นโยบาย DM เป็น "ปิดทั้งหมด" บอตทิ้งทุกข้อความ รวมถึงในห้อง']
  if (!c) return [false, 'เลือกห้องก่อน']
  // The app's /active handling (listen.ts canControl/windowMinutes) runs before the plugin's gate.
  const act = text.match(ACTIVE_RE)
  if (c.mode === 'activatable' && (act || QUIET_RE.test(text))) {
    const can = S.owners.includes(sender) || (c.allowFrom.length ? c.allowFrom.includes(sender) : S.users.some(u => u.id === sender && u.dm))
    if (can) {
    const asked = Number(act?.[1] ?? 0)
    const mins = Math.max(1, Math.min(c.activeMax, asked > 0 ? asked : c.activeDefault))
    return ['app', act ? `แอปเปิดโหมดฟังทุกข้อความ ${mins} นาที แล้วตอบยืนยันในห้อง` : 'แอปหยุดโหมดฟัง แล้วตอบยืนยันในห้อง']
    }
    // Not allowed to control listening: the app ignores it and it goes on to the normal checks below.
  }
  if (c.allowFrom.length && !c.allowFrom.includes(sender)) return [false, sender === 'stranger' ? 'คนอื่นในเซิร์ฟเวอร์ไม่ได้รับอนุญาตในห้องนี้' : 'คนนี้ไม่ได้รับอนุญาตในห้องนี้']
  if (c.mode === 'listen') return [true, 'ห้องนี้ตั้งเป็น "ฟังทุกข้อความ"']
  if (isListening(c)) return [true, `ห้องนี้อยู่ในโหมดฟังชั่วคราวถึง ${clock(c.activeUntil)}`]
  if (mentioned) return [true, 'มี @mention บอต']
  if (replied) return [true, 'เป็นการตอบกลับข้อความของบอต']
  for (const p of S.triggers.patterns) {
    let re
    try { re = new RegExp(p, 'i') } catch { continue }
    if (re.test(text)) return [true, p === SLASH_RE ? 'ขึ้นต้นด้วย / (คำสั่ง)' : p === BANG_RE ? 'ขึ้นต้นด้วย ! (คำสั่ง)' : `ตรงกับคำเรียก "${p}"`]
  }
  return [false, 'ห้องนี้ต้องเรียกบอตก่อน: @mention, ตอบกลับข้อความบอต หรือใช้คำสั่ง/คำเรียกที่เปิดไว้ในการ์ด "วิธีเรียกบอต"']
}

function simulate() {
  const out = $('#sim-result')
  if (!out) return
  const c = S.channels.find(x => x.id === $('#sim-channel').value)
  const [ok, why] = decide(c, $('#sim-user').value, $('#sim-text').value, $('#sim-mention').checked, $('#sim-reply').checked)
  const [kind, head] = ok === true ? ['ok', 'บอตรับข้อความนี้'] : ok === 'app' ? ['info', 'แอปจัดการคำสั่งนี้เอง'] : ['warn', 'บอตไม่รับข้อความนี้']
  out.innerHTML = frag(notice(kind, html`<b>${head}</b> · ${why}`))
}

const adminRow = r => html`<div class="row"><div class="main-text"><div class="title">${r.action}</div><div class="sub">${r.actorName} · ${ago(r.ts)}${r.detail ? html` · <span class="mono">${r.detail}</span>` : ''}</div></div></div>`
const toolName = t => String(t).replace(/^mcp__plugin_discord_discord__/, 'discord · ')
const auditRow = r => html`<div class="row"><div class="main-text"><div class="title">${toolName(r.tool)}</div><div class="sub">${ago(r.ts)} · <span class="mono">${String(r.input).slice(0, 120)}</span></div></div></div>`

const PAGES = {
  overview() {
    const w = warnings()
    return html`
    <div class="grid cols-4">
      ${stat('คุยกับบอตทาง DM ได้', S.users.filter(u => u.dm).length, 'users', '#/people')}
      ${stat('Owner', S.owners.length, 'shield', '#/people')}
      ${stat('ห้องที่เปิดใช้', S.channels.filter(c => c.enabled).length, 'hash', '#/channels')}
      ${stat('คำขอจับคู่', S.pending.length, 'message', '#/people')}
    </div>
    <div class="grid cols-2">${botCard()}${remoteCard(false)}</div>
    <div class="card"><div class="card-head"><h2>สิ่งที่ควรตรวจ</h2>${w.length ? html`<span class="badge warn">${w.length}</span>` : ''}</div><div class="card-body stack">
      ${w.length ? w.map(([k, t, a]) => notice(k, t, a)) : notice('ok', 'ทุกอย่างเรียบร้อย ไม่มีอะไรต้องแก้')}
    </div></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>การแก้ไขล่าสุด</h2><span class="grow"></span><button class="btn sm" data-action="goto-logs" data-tab="admin">ดูทั้งหมด</button></div><div class="card-body" id="recent-admin">${loading()}</div></div>
      <div class="card"><div class="card-head"><h2>บอตใช้เครื่องมือล่าสุด</h2><span class="grow"></span><button class="btn sm" data-action="goto-logs" data-tab="audit">ดูทั้งหมด</button></div><div class="card-body" id="recent-audit">${loading()}</div></div>
    </div>`
  },

  bot() {
    const c = S.config
    return html`
    <div class="card"><div class="card-head"><h2>โมเดล</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
      <div class="choices">${MODELS.map(([v, l, d]) => html`<label class="choice"><input type="radio" name="model" value="${v}"${attr('checked', c.model === v)}><b>${l}</b><span>${d}</span></label>`)}</div>
    </div></div>
    <div class="card"><div class="card-head"><h2>ระดับความคิด</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
      ${seg('effort', EFFORTS, c.effort)}
      <p class="hint" style="margin:10px 0 0">ยิ่งสูงยิ่งคิดลึก แต่ตอบช้าลงและใช้โควตามากขึ้น · บอตใช้โควตาก้อนเดียวกับบัญชี Claude ของคุณ</p>
    </div></div>
    <div class="card"><div class="card-head"><h2>โหมดอนุมัติ</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
      <div class="choices">${MODES.map(([v, l, d, rec]) => html`<label class="choice"><input type="radio" name="mode" value="${v}"${attr('checked', c.permissionMode === v)}><b>${l}${rec ? html` <span class="badge dev">แนะนำ</span>` : ''}</b><span>${d}</span></label>`)}</div>
    </div></div>
    <div class="card"><div class="card-head"><h2>อื่น ๆ</h2></div><div class="card-body">
      <div class="field"><label for="session-name">ชื่อเซสชัน</label><input type="text" id="session-name" value="${c.sessionName}" maxlength="40"><span class="hint">ใช้ A-Z, 0-9, . _ - · แสดงเป็นชื่อหน้าต่างบอต</span></div>
    </div><div class="card-foot"><button class="btn primary" data-action="save-bot">${icon('check')}บันทึก</button></div></div>
    ${workspaceCard()}`
  },

  people() {
    const users = [...S.users].sort((a, b) => (b.owner - a.owner) || (b.dm - a.dm) || String(a.name).localeCompare(String(b.name)))
    return html`
    ${S.pending.length ? html`<div class="card attention"><div class="card-head"><h2>คำขอจับคู่รออนุมัติ</h2><span class="badge warn">${S.pending.length}</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 6px">ใครก็สร้างคำขอได้แค่ส่ง DM หาบอต ตรวจชื่อและรหัสให้ตรงกับที่บอตตอบในแชทของคนนั้นก่อนอนุมัติ</p>
      ${S.pending.map(p => html`<div class="row">${avatar(p.avatar, p.name)}<div class="main-text"><div class="title">${p.name || 'ไม่พบชื่อ'}</div><div class="sub"><span class="mono">${p.senderId}</span> · รหัส <b class="mono">${p.code}</b> · ${p.ageMin} นาทีที่แล้ว</div></div>
        <div class="actions"><button class="btn sm danger" data-action="deny" data-code="${p.code}">ปฏิเสธ</button><button class="btn sm primary" data-action="approve" data-code="${p.code}" data-name="${p.name || p.senderId}">อนุมัติ</button></div></div>`)}
    </div></div>` : ''}
    <div class="card"><div class="card-head"><h2>นโยบาย DM</h2><span class="badge dev">มีผลทันที</span></div><div class="card-body">
      ${seg('dm-policy', DM_POLICIES, S.dmPolicy, 'dm-policy')}
      <p class="hint" style="margin:10px 0 0">${DM_POLICY_DESC[S.dmPolicy]}</p>
    </div></div>
    <div class="card"><div class="card-head"><h2>ผู้ใช้</h2><span class="badge">${users.length}</span><span class="grow"></span><button class="btn sm primary" data-action="add-user">${icon('plus')}เพิ่มผู้ใช้</button></div><div class="card-body">
      ${users.length ? users.map(u => html`<div class="row">
        ${avatar(u.avatar, u.name)}
        <div class="main-text"><div class="title">${u.name || 'ไม่พบชื่อ'}${u.id === ME.id ? html`<span class="badge">คุณ</span>` : ''}</div><div class="sub">${u.username ? `@${u.username} · ` : ''}<span class="mono">${u.id}</span></div></div>
        <div class="tags">${u.unset ? html`<span class="badge warn">ยังไม่ตั้งบทบาท</span>` : html`<span class="badge ${u.role}">${ROLE_LABEL[u.role]}</span>`}${u.dm && !u.owner ? html`<span class="badge warn">กดอนุมัติได้</span>` : ''}${u.dm ? html`<span class="badge">DM ได้</span>` : html`<span class="badge danger">ปิด DM</span>`}${u.channels.length ? html`<span class="badge">${u.channels.length} ห้อง</span>` : ''}${u.topics.length ? html`<span class="badge">${u.topics.length} หัวข้อ</span>` : ''}</div>
        <div class="actions"><button class="icon-btn" data-action="edit-user" data-id="${u.id}" title="แก้ไข" aria-label="แก้ไข">${icon('edit')}</button><button class="icon-btn danger" data-action="delete-user" data-id="${u.id}" title="ลบ" aria-label="ลบ">${icon('trash')}</button></div>
      </div>`) : empty('ยังไม่มีผู้ใช้ กด "เพิ่มผู้ใช้" หรือให้คนนั้น DM หาบอตเพื่อขอจับคู่')}
    </div></div>`
  },

  channels() {
    const groups = Object.create(null)
    for (const c of S.channels) (groups[c.missing ? 'ห้องที่ไม่มีแล้วใน Discord' : c.category || 'ไม่มีหมวด'] ??= []).push(c)
    const D = S.delivery
    return html`
    ${S.channelError ? notice('danger', `อ่านรายชื่อห้องไม่สำเร็จ: ${S.channelError}`) : ''}
    <div class="card"><div class="card-head"><h2>ห้องในเซิร์ฟเวอร์</h2><span class="badge dev">มีผลทันที</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 4px">ห้องที่เปิด บอตจะเห็นข้อความจากคนที่ได้รับอนุญาต และอ่านย้อนหลังได้สูงสุด 100 ข้อความ</p>
      ${Object.entries(groups).map(([cat, list]) => html`<div class="group-label">${cat}</div>${list.map(c => {
        const who = c.allowFrom.length ? c.allowFrom.map(nameOf).join(', ') : 'ทุกคนในห้อง'
        return html`<div class="row">
          <span class="ch-icon ${c.enabled ? 'on' : ''}">${icon('hash')}</span>
          <div class="main-text"><div class="title">${c.missing ? c.id : c.name}</div><div class="sub">${c.enabled ? `${MODE_SHORT[c.mode]} · ${who}` : 'ปิดอยู่ บอตไม่เห็นข้อความในห้องนี้'}</div></div>
          <div class="tags">${isListening(c) ? html`<span class="badge dev">${icon('volume')}ฟังถึง ${clock(c.activeUntil)}</span>` : ''}${c.enabled ? (c.allowFrom.length ? html`<span class="badge dev">เปิด</span>` : html`<span class="badge warn">เปิดให้ทุกคน</span>`) : html`<span class="badge">ปิด</span>`}</div>
          <div class="actions">${c.missing
            ? html`<button class="btn sm danger" data-action="delete-channel" data-id="${c.id}">${icon('trash')}ลบ</button>`
            : html`<button class="btn sm ${c.enabled ? '' : 'primary'}" data-action="edit-channel" data-id="${c.id}">${c.enabled ? 'แก้ไข' : 'เปิดใช้'}</button>`}</div>
        </div>`
      })}`)}
      ${!S.channels.length && !S.channelError ? empty('ไม่พบห้องข้อความในเซิร์ฟเวอร์') : ''}
    </div></div>
    ${triggersCard()}
    ${simulatorCard()}
    ${useCasesCard()}
    <div class="card"><div class="card-head"><h2>การส่งข้อความ</h2><span class="badge dev">มีผลทันที</span></div><div class="card-body">
      <div class="grid cols-2 tight">
        <div class="field"><label for="ack">อีโมจิรับทราบ</label><input type="text" id="ack" value="${D.ackReaction}" placeholder="เช่น 👀 · เว้นว่าง = ไม่ใช้" maxlength="64"><span class="hint">บอตกดอีโมจินี้ใต้ข้อความทันทีที่ได้รับ</span></div>
        <div class="field"><label for="chunk-limit">ความยาวสูงสุดต่อข้อความ</label><input type="number" id="chunk-limit" min="200" max="2000" step="100" value="${D.textChunkLimit}"><span class="hint">Discord รับได้ไม่เกิน 2000 ตัวอักษร ยาวกว่านั้นบอตจะแบ่งส่ง</span></div>
      </div>
      <div class="field"><span class="field-label">ตอบแบบอ้างอิงข้อความเดิม</span>${seg('reply-mode', [['first', 'เฉพาะข้อความแรก'], ['all', 'ทุกข้อความที่แบ่งส่ง'], ['off', 'ไม่อ้างอิง']], D.replyToMode)}</div>
      <div class="field"><span class="field-label">วิธีแบ่งข้อความยาว</span>${seg('chunk-mode', [['length', 'ตามความยาว'], ['newline', 'ตามย่อหน้า']], D.chunkMode)}</div>
    </div><div class="card-foot"><button class="btn primary" data-action="save-delivery">${icon('check')}บันทึก</button></div></div>`
  },

  permissions() {
    const P = S.permissions
    return html`
    <div class="card"><div class="card-head"><h2>ชุดสิทธิ์สำเร็จรูป</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
      ${Object.entries(P.presets).map(([k, p]) => html`<div class="row wrap"><div class="main-text"><div class="title">${p.label}</div><div class="sub mono">${p.rules.join('   ')}</div></div>${seg(`preset-${k}`, [['allow', 'อนุญาต'], ['ask', 'ถามก่อน'], ['deny', 'ห้าม']], p.mode)}</div>`)}
    </div></div>
    <div class="card"><div class="card-head"><h2>กฎเพิ่มเติม</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 12px">รูปแบบเดียวกับ permission ของ Claude Code เช่น <span class="mono">Bash(npm test:*)</span> · <span class="mono">Read(./docs/**)</span> · <span class="mono">WebFetch(domain:github.com)</span> · กฎ "ห้าม" ชนะทุกกฎ</p>
      <div class="grid cols-3 tight">${[['allow', 'อนุญาต', 'ทำได้ทันทีโดยไม่ถาม'], ['ask', 'ถามก่อน', S.config.permissionMode === 'dontAsk' ? 'โหมด "ทำเฉพาะที่อนุญาต" อยู่: กฎนี้ถูกปฏิเสธเหมือน "ห้าม"' : 'ส่งปุ่มอนุมัติไปที่ DM ของทุกคนที่คุย DM ได้'], ['deny', 'ห้าม', 'ปฏิเสธเสมอ']].map(([k, l, d]) => html`<div class="rule-col">
        <div class="rule-head ${k}"><b>${l}</b><span class="hint">${d}</span></div>
        <div class="list-edit" id="rules-${k}">${P.custom[k].map(listItem)}</div>
        <div class="input-row"><input type="text" placeholder="เพิ่มกฎ" data-enter="add-rule" data-list="${k}"><button type="button" class="btn" data-action="add-rule" data-list="${k}" aria-label="เพิ่ม">${icon('plus')}</button></div>
      </div>`)}</div>
    </div><div class="card-foot"><button class="btn primary" data-action="save-permissions">${icon('check')}บันทึกสิทธิ์</button></div></div>
    <div class="card"><div class="card-head"><h2>Hooks</h2><span class="badge owner">มีผลหลังรีสตาร์ต</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 4px">สคริปต์ที่ Claude Code รันเองทุกครั้ง ไม่ขึ้นกับว่า AI ตัดสินใจอย่างไร</p>
      ${Object.entries(S.hooks).map(([k, h]) => html`<label class="switch-row"><span><b>${h.label}</b></span>${toggle({ id: `hook-${k}`, on: h.on || k === 'guard', disabled: k === 'guard' })}</label>`)}
    </div><div class="card-foot"><button class="btn primary" data-action="save-hooks">${icon('check')}บันทึก hooks</button></div></div>
    <div class="card"><div class="card-head"><h2>การล็อกความปลอดภัย</h2><span class="badge owner">ล็อกถาวร</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 4px">บอตรับข้อความจาก Discord จึงถูกล็อกเหล่านี้ไว้เสมอ แอปใส่ค่าซ้ำทุกครั้งที่บันทึก แก้จากหน้านี้ไม่ได้โดยตั้งใจ</p>
      ${LOCK_ITEMS.map(([k, l]) => html`<div class="row">${icon(S.lockdown[k] ? 'check' : 'alert', S.lockdown[k] ? 'ok' : 'danger')}<div class="main-text"><div class="title">${l}</div></div><span class="badge ${S.lockdown[k] ? 'dev' : 'danger'}">${S.lockdown[k] ? 'ล็อกแล้ว' : 'ยังไม่ล็อก'}</span></div>`)}
    </div></div>`
  },

  access() {
    const N = S.notify
    const O = S.oauth
    return html`
    ${remoteCard(true)}
    <div class="card"><div class="card-head"><h2>เข้าสู่ระบบด้วย Discord</h2><span class="grow"></span>${O.clientId && O.secretSet ? html`<span class="pill on">พร้อมใช้</span>` : html`<span class="pill off">ยังไม่ได้ตั้งค่า</span>`}</div><div class="card-body stack">
      <p class="hint" style="margin:0">ปุ่ม "เข้าสู่ระบบด้วย Discord" ใช้ OAuth2 ของ Discord (PKCE) แทนการพิมพ์ชื่อแล้วรอลิงก์ทาง DM · ต้องลงทะเบียนที่อยู่ด้านล่างใน Discord Developer Portal → แอป → OAuth2 → Redirects ให้ตรงทุกตัวอักษร</p>
      ${notice(O.secretSet ? 'ok' : 'warn', O.secretSet ? 'ตั้ง Client Secret แล้ว (เก็บในเครื่องนี้ ไม่ขึ้น git)' : 'ยังไม่มี Client Secret: ดับเบิลคลิก setup-discord-login.cmd บนคอมที่รันบอต แล้ววาง Client Secret จาก Developer Portal → OAuth2')}
      <div class="field"><span class="field-label">Redirect ที่ต้องลงทะเบียน</span>${O.redirectUris.map(u => html`<div class="url-box"><span class="mono grow">${u}</span><button class="icon-btn" data-action="copy" data-text="${u}" title="คัดลอก" aria-label="คัดลอก">${icon('copy')}</button></div>`)}</div>
      <div class="field"><label for="oauth-base">ที่อยู่ถาวรสำหรับเข้าจากข้างนอก</label><span class="hint">เช่น https://my-pc.tail1234.ts.net (Tailscale Funnel) · ที่อยู่ Quick Tunnel เปลี่ยนทุกครั้งจึงใช้ไม่ได้ · เว้นว่าง = ใช้ได้เฉพาะบนคอมนี้</span>
        <div class="input-row"><input type="url" id="oauth-base" value="${O.baseUrl ?? ''}" placeholder="https://..." autocomplete="off" spellcheck="false"><button type="button" class="btn" data-action="save-oauth-base">${icon('check')}บันทึก</button></div></div>
      <div class="field"><span class="field-label">Tailscale Funnel (ที่อยู่ถาวรฟรี)</span>
        ${O.publicError ? notice('danger', `ทางเข้าสาธารณะเปิดไม่ได้: ${O.publicError}`) : ''}
        <div id="funnel-box"><span class="hint">กำลังตรวจ Tailscale…</span></div></div>
    </div></div>
    <div class="card"><div class="card-head"><h2>การแจ้งเตือนทาง DM</h2><span class="badge dev">มีผลทันที</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 4px">ส่งถึง owner ทุกคน · ลิงก์เข้าสู่ระบบที่กดขอเองจะส่งเสมอ</p>
      <label class="switch-row"><span><b>บอตออนไลน์</b><span class="hint">พร้อมลิงก์เข้าแอป ส่งทุกครั้งที่บอตเริ่มหรือรีสตาร์ต</span></span>${toggle({ change: 'notify', id: 'n-online', on: N.online })}</label>
      <label class="switch-row"><span><b>บอตออฟไลน์</b><span class="hint">ส่งเมื่อสั่งปิดหรือรีสตาร์ตบอต</span></span>${toggle({ change: 'notify', id: 'n-offline', on: N.offline })}</label>
      <label class="switch-row"><span><b>ที่อยู่สาธารณะเปลี่ยน</b><span class="hint">เกิดเมื่อ tunnel เริ่มใหม่ เช่น หลังรีบูตคอม · ถ้าปิด คุณจะไม่รู้ที่อยู่ใหม่จนกว่าจะเปิดแอปบนคอม</span></span>${toggle({ change: 'notify', id: 'n-url', on: N.url })}</label>
    </div></div>
    <div class="card"><div class="card-head"><h2>เริ่มอัตโนมัติเมื่อเปิดคอม</h2></div><div class="card-body">
      <label class="switch-row"><span><b>เปิดแอปตั้งค่าเมื่อล็อกอิน Windows</b><span class="hint">ถ้าคอมรีสตาร์ต แอปจะกลับมาเอง และส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "เข้าถึงจากทุกที่" ไว้</span></span>${toggle({ change: 'autostart', on: S.autostart })}</label>
      <label class="switch-row"><span><b>เปิดบอตพร้อมกันด้วย</b><span class="hint">${S.autostart ? 'บอตจะออนไลน์เองหลังล็อกอิน Windows' : 'ต้องเปิดตัวเลือกด้านบนก่อน'}</span></span>${toggle({ change: 'autostart-bot', on: S.config.autoStartBot, disabled: !S.autostart })}</label>
    </div></div>
    <div class="card"><div class="card-head"><h2>อุปกรณ์ที่เข้าสู่ระบบ</h2><span class="badge">${S.sessions.length}</span><span class="grow"></span>${S.sessions.length > 1 ? html`<button class="btn sm danger" data-action="revoke-others">ออกจากทุกอุปกรณ์อื่น</button>` : ''}</div><div class="card-body">
      ${S.sessions.map(s => html`<div class="row">
        <span class="dev-icon">${icon(/Android|iPhone|iPad/i.test(s.ua) ? 'device' : 'monitor')}</span>
        <div class="main-text"><div class="title">${s.name}${s.current ? html`<span class="badge dev">อุปกรณ์นี้</span>` : ''}</div><div class="sub">${device(s.ua)} · ${s.via === 'local' ? 'บนคอมที่รันบอต' : `IP ${s.ip}`} · ใช้ล่าสุด ${ago(s.lastSeen)}</div></div>
        <button class="btn sm ${s.current ? '' : 'danger'}" data-action="revoke" data-id="${s.id}" data-current="${s.current ? '1' : ''}">${s.current ? 'ออกจากระบบ' : 'ถอนสิทธิ์'}</button>
      </div>`)}
    </div></div>
    <div class="card"><div class="card-head"><h2>Owner</h2><span class="badge owner">${S.owners.length}</span></div><div class="card-body">
      <p class="hint" style="margin:0 0 4px">owner เข้าแอปนี้ได้จากทุกที่ด้วยลิงก์จาก DM · ตั้งหรือถอด owner ได้ที่หน้า "ผู้ใช้" · ต้องมีอย่างน้อย 1 คน</p>
      ${S.owners.map(id => { const u = userOf(id); return html`<div class="row">${avatar(u?.avatar, u?.name)}<div class="main-text"><div class="title">${u?.name || id}${id === ME.id ? html`<span class="badge">คุณ</span>` : ''}</div><div class="sub mono">${id}</div></div><button class="btn sm" data-action="edit-user" data-id="${id}">แก้ไข</button></div>` })}
    </div></div>
    <div class="card"><div class="card-head"><h2>key ของคอมนี้</h2></div><div class="card-body">
      <p class="hint" style="margin:0 0 12px">ใช้ตอนเปิดแอปด้วย settings.cmd บนคอมที่รันบอตเท่านั้น ใช้ผ่านอินเทอร์เน็ตไม่ได้ ถ้าเปลี่ยน key ต้องเปิดแอปบนคอมใหม่ผ่าน settings.cmd</p>
      <button class="btn" data-action="rotate-key">${icon('key')}เปลี่ยน key</button>
    </div></div>`
  },

  logs() {
    return html`<div class="card"><div class="card-head">${seg('logs-tab', [['audit', 'บอตใช้เครื่องมือ'], ['admin', 'การแก้ไขในแอป']], logsTab, 'logs-tab')}<span class="grow"></span>
      ${logsTab === 'audit' ? html`<input type="text" id="log-filter" class="filter" placeholder="กรองชื่อเครื่องมือ" value="${logFilter}" data-enter="filter-logs">` : ''}
      <button class="btn sm" data-action="refresh-logs">${icon('refresh')}รีเฟรช</button></div>
      <div class="card-body" id="logs-body">${loading()}</div></div>`
  },
}

const MOUNTS = {
  channels() { simulate() },
  async access() {
    const box = $('#funnel-box')
    if (!box) return
    const f = await api('GET', '/api/funnel').catch(e => ({ error: e.message }))
    const O = S.oauth
    box.innerHTML = frag(
      f.error ? notice('warn', `อ่านสถานะ Tailscale ไม่ได้: ${f.error}`)
      : !f.installed ? notice('info', 'ยังไม่ได้ติดตั้ง Tailscale บนคอมนี้ (winget install Tailscale.Tailscale)')
      : f.backend !== 'Running' ? notice('warn', `Tailscale ยังไม่เชื่อมต่อ (${f.backend}) · ลงชื่อเข้าใช้จากไอคอน Tailscale ที่ taskbar`)
      : f.proxy && !f.ours ? notice('warn', `พอร์ต 443 ของ ${f.dnsName} ใช้กับ ${f.proxy} อยู่แล้ว แอปจะไม่แก้ทับ`)
      : html`<div class="row"><div class="main-text"><div class="title mono">${f.url}</div><div class="sub">${f.ours && f.public ? 'เปิดอยู่ · เข้าจากข้างนอกได้ด้วย "เข้าสู่ระบบด้วย Discord" เท่านั้น' : 'ปิดอยู่'}${O.baseUrl && O.baseUrl !== f.url ? ` · ที่อยู่ที่บันทึกไว้ (${O.baseUrl}) ไม่ตรงกับเครื่องนี้` : ''}</div></div>
        <div class="actions">${f.ours && f.public
          ? html`<button class="btn sm danger" data-action="funnel" data-on="0">ปิด Funnel</button>`
          : html`<button class="btn sm primary" data-action="funnel" data-on="1"${attr('disabled', !O.secretSet)} title="${O.secretSet ? '' : 'ตั้ง Client Secret ก่อน'}">เปิด Funnel</button>`}</div></div>`)
  },
  async overview() {
    const [admin, audit] = await Promise.all([
      api('GET', '/api/logs?kind=admin&limit=6').catch(() => []),
      api('GET', '/api/logs?kind=audit&limit=6').catch(() => []),
    ])
    const a = $('#recent-admin')
    const b = $('#recent-audit')
    if (a) a.innerHTML = frag(admin.length ? admin.map(adminRow) : empty('ยังไม่มีการแก้ไข'))
    if (b) b.innerHTML = frag(audit.length ? audit.map(auditRow) : empty('บอตยังไม่ได้ใช้เครื่องมือ'))
  },
  async logs() {
    const body = $('#logs-body')
    if (!body) return
    const q = logsTab === 'admin' ? '/api/logs?kind=admin&limit=200' : `/api/logs?kind=audit&limit=200${logFilter ? `&tool=${encodeURIComponent(logFilter)}` : ''}`
    const rows = await api('GET', q).catch(e => { toast(e.message, 'danger'); return [] })
    if (!rows.length) { body.innerHTML = frag(empty('ยังไม่มีบันทึก')); return }
    body.innerHTML = frag(html`<div class="table-wrap"><table class="table">${logsTab === 'admin'
      ? html`<tr><th>เวลา</th><th>โดย</th><th>การกระทำ</th><th>รายละเอียด</th></tr>${rows.map(r => html`<tr><td class="when" title="${fullTime(r.ts)}">${ago(r.ts)}</td><td>${r.actorName}</td><td>${r.action}</td><td class="mono">${r.detail ?? ''}</td></tr>`)}`
      : html`<tr><th>เวลา</th><th>เครื่องมือ</th><th>ข้อมูลที่ส่งเข้า</th><th>ผลลัพธ์</th></tr>${rows.map(r => html`<tr><td class="when" title="${fullTime(r.ts)}">${ago(r.ts)}</td><td>${toolName(r.tool)}</td><td class="mono">${r.input}</td><td class="when">${Number(r.resultChars ?? 0).toLocaleString('th-TH')} ตัวอักษร</td></tr>`)}`
    }</table></div>`)
  },
}

// ---------- modals ----------

function userModal(u) {
  const isNew = !u
  // DM off for someone new: the DM allowlist also gets the Allow buttons (audit R-4).
  u = u || { id: '', role: 'dev', dm: false, commands: null, topics: [], name: '' }
  const custom = u.role !== 'owner' && u.commands !== null
  const defaults = S.roleDefaults[u.role] ?? []
  const picked = custom ? u.commands : defaults
  modal({
    title: isNew ? 'เพิ่มผู้ใช้' : `แก้ไข ${u.name || u.id}`,
    body: html`
      ${isNew
        ? html`<div class="field"><label for="u-id">Discord User ID</label><div class="input-row"><input type="text" id="u-id" inputmode="numeric" placeholder="เช่น 123456789012345678" data-enter="lookup-user"><button type="button" class="btn" data-action="lookup-user">ตรวจ</button></div>
            <span class="hint">เปิด Developer Mode ใน Discord (User Settings → Advanced) แล้วคลิกขวาที่ชื่อ → Copy User ID</span><div id="u-preview"></div></div>`
        : html`<div class="hero">${avatar(u.avatar, u.name)}<div class="grow"><b>${u.name || 'ไม่พบชื่อ'}</b><div class="mono muted">${u.id}</div></div></div>`}
      <div class="field"><span class="field-label">บทบาท</span><div class="choices">${['owner', 'dev', 'viewer'].map(r => html`<label class="choice"><input type="radio" name="u-role" value="${r}" data-change="user-role"${attr('checked', u.role === r)}><b>${ROLE_LABEL[r]}</b><span>${ROLE_DESC[r]}</span></label>`)}</div></div>
      <label class="switch-row"><span><b>คุยกับบอตทาง DM ได้</b><span class="hint">ได้ปุ่มอนุมัติคำสั่งของบอตด้วย (กดให้บอตใช้เครื่องมือบนคอมคุณได้) · เปิดให้เฉพาะคนที่ไว้ใจเท่า owner · owner เปิดไว้เสมอ</span></span>${toggle({ id: 'u-dm', on: u.dm || u.role === 'owner', disabled: u.role === 'owner' })}</label>
      <div id="u-commands-field"${attr('hidden', u.role === 'owner')}>
        <label class="switch-row"><span><b>ใช้คำสั่งตามค่าเริ่มต้นของบทบาท</b><span class="hint">ปิดเพื่อเลือกคำสั่งเอง · บอตตรวจตามนี้ (AI ช่วยคุม)</span></span>${toggle({ id: 'u-cmd-default', change: 'user-cmd-default', on: !custom })}</label>
        <div class="cmd-grid" id="u-cmds"${attr('hidden', !custom)}>${S.commands.map(cmd => html`<label class="check"><input type="checkbox" value="${cmd}"${attr('checked', picked.includes(cmd) || picked.includes('*'))}><span class="mono">${cmd}</span></label>`)}</div>
      </div>
      <div class="field" style="margin-top:14px"><label for="u-topics">หัวข้อที่คุยได้</label><input type="text" id="u-topics" value="${u.topics.join(', ')}" placeholder="คั่นด้วยจุลภาค · เว้นว่าง = ทุกเรื่อง"></div>`,
    foot: html`${isNew ? '' : html`<button type="button" class="btn danger left" data-action="delete-user" data-id="${u.id}">${icon('trash')}ลบผู้ใช้</button>`}
      <button type="button" class="btn" data-action="close-modal">ยกเลิก</button>
      <button type="button" class="btn primary" data-action="save-user" data-id="${u.id}" data-new="${isNew ? '1' : ''}">${icon('check')}บันทึก</button>`,
  })
}

function channelModal(c) {
  const everyone = c.enabled && !c.allowFrom.length
  const selected = new Set(c.enabled ? c.allowFrom : S.owners)
  const activeNow = isListening(c)
  modal({
    title: html`#${c.name}`,
    body: html`
      <div class="field"><span class="field-label">โหมดของห้อง</span>
        <div class="choices">${CHANNEL_MODES.map(([v, l, d, ic]) => html`<label class="choice"><input type="radio" name="c-mode" value="${v}" data-change="channel-mode"${attr('checked', c.mode === v)}><b>${icon(ic)}${l}</b><span>${d}</span></label>`)}</div>
      </div>
      <div id="c-active-opts"${attr('hidden', c.mode !== 'activatable')}>
        <div class="grid cols-2 tight">
          <div class="field"><label for="c-active-default">/active ฟังนานเริ่มต้น (นาที)</label><input type="number" id="c-active-default" min="1" max="480" step="1" value="${c.activeDefault}"></div>
          <div class="field"><label for="c-active-max">ฟังได้นานสุด (นาที)</label><input type="number" id="c-active-max" min="1" max="480" step="1" value="${c.activeMax}"></div>
        </div>
        <p class="hint" style="margin:-6px 0 12px">พิมพ์ <span class="mono">/active</span> หรือ <span class="mono">/active 30</span> ในห้องเพื่อให้บอตฟังทุกข้อความ · <span class="mono">/quiet</span> เพื่อหยุด · ภาษาไทยใช้ <span class="mono">/ฟัง</span> และ <span class="mono">/เงียบ</span> ได้ · ใช้ได้เฉพาะคนที่ได้รับอนุญาตในห้องนี้</p>
      </div>
      ${c.enabled && c.mode !== 'listen' ? html`<div class="notice ${activeNow ? 'ok' : 'info'}" style="margin-bottom:14px">${icon(activeNow ? 'volume' : 'clock')}<div class="grow">${activeNow ? `ตอนนี้บอตฟังทุกข้อความถึง ${clock(c.activeUntil)}` : 'สั่งให้บอตฟังทุกข้อความชั่วคราวจากแอปได้เลย โดยไม่ต้องพิมพ์ใน Discord'}</div>${activeNow
        ? html`<button type="button" class="btn sm" data-action="stop-listen" data-id="${c.id}">หยุดฟัง</button>`
        : html`<button type="button" class="btn sm" data-action="start-listen" data-id="${c.id}">ฟัง ${c.activeDefault} นาที</button>`}</div>` : ''}
      <div class="field"><span class="field-label">ใครสั่งบอตในห้องนี้ได้</span>
        <div class="choices two">
          <label class="choice"><input type="radio" name="c-aud" value="some" data-change="channel-aud"${attr('checked', !everyone)}><b>เฉพาะคนที่เลือก <span class="badge dev">แนะนำ</span></b><span>คนอื่นพิมพ์อะไร บอตก็ไม่รับ</span></label>
          <label class="choice danger"><input type="radio" name="c-aud" value="everyone" data-change="channel-aud"${attr('checked', everyone)}><b>ทุกคนในห้อง</b><span>ข้อความของทุกคนจะไปถึง Claude บนคอมคุณ</span></label>
        </div>
        <div class="user-picks" id="c-users"${attr('hidden', everyone)}>${S.users.map(u => html`<label class="check"><input type="checkbox" value="${u.id}"${attr('checked', selected.has(u.id))}>${avatar(u.avatar, u.name, 'sm')}<span>${u.name || u.id}</span></label>`)}</div>
        ${!S.users.length ? empty('ยังไม่มีผู้ใช้ เพิ่มที่หน้า "ผู้ใช้" ก่อน') : ''}
      </div>`,
    foot: html`${c.enabled ? html`<button type="button" class="btn danger left" data-action="delete-channel" data-id="${c.id}">ปิดห้องนี้</button>` : ''}
      <button type="button" class="btn" data-action="close-modal">ยกเลิก</button>
      <button type="button" class="btn primary" data-action="save-channel" data-id="${c.id}">${icon('check')}${c.enabled ? 'บันทึก' : 'เปิดใช้ห้องนี้'}</button>`,
  })
}

// ---------- login ----------

function showLogin(reason) {
  S = null
  clearInterval(pollTimer)
  closeModal()
  const msg = {
    expired: 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่ได้ด้านล่าง',
    slow: 'เข้าบ่อยเกินไป รอสักครู่แล้วลองใหม่',
    key: 'key ของคอมนี้ถูกเปลี่ยนแล้ว เปิดแอปใหม่ผ่าน settings.cmd หรือเข้าสู่ระบบด้วย Discord',
    out: 'ออกจากระบบแล้ว',
    denied: 'บัญชี Discord นี้ไม่ใช่ owner ของบอต ให้ owner เพิ่มคุณที่หน้า "ผู้ใช้" ก่อน',
    failed: 'เข้าสู่ระบบด้วย Discord ไม่สำเร็จ ลองใหม่อีกครั้ง หรือขอลิงก์ทาง DM ด้านล่าง',
  }[reason]
  document.title = 'เข้าสู่ระบบ · ตั้งค่าบอต'
  // "Login with Discord" (OAuth) when this address is registered for it; the DM link stays as
  // the fallback until OAuth is set up everywhere.
  $('#app').innerHTML = frag(html`<div class="login"><div class="card login-card">
    <div class="login-logo">${icon('bot')}</div>
    <h1>แอปตั้งค่าบอต</h1>
    <p class="muted" style="margin:0">สำหรับ owner ของบอตเท่านั้น</p>
    ${msg ? notice(reason === 'out' ? 'info' : 'warn', msg) : ''}
    <div class="login-form" id="oauth-login" hidden><a class="btn discord" href="/auth/discord/start">${icon('message')}เข้าสู่ระบบด้วย Discord</a>
      <p class="hint" style="margin:0">Discord ยืนยันว่าเป็นบัญชีของคุณ แอปตรวจแค่ว่าเป็น owner หรือไม่</p></div>
    <details class="advanced" id="dm-login"><summary>หรือขอลิงก์เข้าสู่ระบบทาง DM</summary>
      <form class="login-form" data-submit="login" style="margin-top:10px">
        <input type="text" id="login-who" placeholder="ชื่อผู้ใช้ Discord หรือ User ID" autocomplete="username" autocapitalize="off" spellcheck="false" required>
        <button type="submit" class="btn">${icon('message')}ส่งลิงก์ไปที่ DM</button>
      </form>
      <div id="login-result"></div>
      <p class="hint">บอตจะส่งลิงก์ไปที่ DM ของคุณใน Discord · ใช้ได้ครั้งเดียว ภายใน 15 นาที</p>
    </details>
  </div></div>`)
  fetch('/auth/methods').then(r => r.json()).then(m => {
    if (m.discord) $('#oauth-login').hidden = false
    if (m.dm === false) $('#dm-login').remove() // the Funnel door is Discord-only
    else if (!m.discord) $('#dm-login').open = true
  }).catch(() => { const d = $('#dm-login'); if (d) d.open = true })
}

// ---------- actions ----------

function readUserForm(el) {
  const isNew = el.dataset.new === '1'
  const id = isNew ? $('#u-id').value.trim() : el.dataset.id
  if (!/^\d{17,20}$/.test(id)) throw new Error('User ID ต้องเป็นตัวเลข 17-20 หลัก')
  if (isNew && userOf(id)) throw new Error('มีผู้ใช้นี้อยู่แล้ว กดแก้ไขจากรายชื่อแทน')
  const role = $('input[name="u-role"]:checked').value
  return {
    id,
    role,
    dm: role === 'owner' ? true : $('#u-dm').checked,
    commands: role === 'owner' || $('#u-cmd-default').checked ? null : $$('#u-cmds input:checked').map(x => x.value),
    topics: $('#u-topics').value.split(',').map(s => s.trim()).filter(Boolean),
  }
}

const listValues = sel => $$(`${sel} .list-item .mono`).map(x => x.textContent)

function addToList(listSel, input) {
  const v = input.value.trim()
  if (!v) return
  if (listValues(listSel).includes(v)) { toast('มีรายการนี้อยู่แล้ว'); return }
  $(listSel).insertAdjacentHTML('beforeend', frag(listItem(v)))
  input.value = ''
  input.focus()
}

const ACTIONS = {
  nav() { $('#shell')?.classList.remove('nav-open') },
  'open-nav'() { $('#shell')?.classList.add('nav-open') },
  'close-nav'() { $('#shell')?.classList.remove('nav-open') },
  'close-modal'() { closeModal() },

  theme() {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    const next = cur === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('theme', next) } catch {}
    renderApp()
  },

  async logout() {
    await api('POST', '/auth/logout', {})
    showLogin('out')
  },

  async copy(el) {
    try { await navigator.clipboard.writeText(el.dataset.text); toast('คัดลอกแล้ว', 'ok') } catch { toast('คัดลอกไม่ได้ ให้เลือกข้อความแล้วคัดลอกเอง') }
  },

  'goto-logs'(el) { logsTab = el.dataset.tab; location.hash = '#/logs' },

  async bot(el) {
    const cmd = el.dataset.cmd
    if (cmd === 'stop' && !(await confirmDialog({ title: 'ปิดบอต?', text: 'บอตจะออฟไลน์ใน Discord จนกว่าจะกดเปิดอีกครั้ง', okLabel: 'ปิดบอต', danger: true }))) return
    toast({ start: 'กำลังเปิดบอต…', stop: 'กำลังปิดบอต…', restart: 'กำลังรีสตาร์ตบอต…' }[cmd])
    const r = await api('POST', `/api/bot/${cmd}`, {})
    S.status = r.bot
    if (cmd !== 'stop') needsRestart = false
    toast(cmd === 'stop' ? 'ปิดบอตแล้ว' : 'สั่งเปิดบอตแล้ว รอเชื่อม Discord สักครู่', 'ok')
    renderApp()
    if (cmd !== 'stop') { setTimeout(pollStatus, 9000); setTimeout(pollStatus, 18000) }
  },

  async 'save-bot'() {
    const body = {
      model: $('input[name="model"]:checked')?.value,
      effort: $('input[name="effort"]:checked')?.value,
      permissionMode: $('input[name="mode"]:checked')?.value,
      sessionName: $('#session-name').value.trim(),
    }
    if (body.permissionMode === 'auto' && S.config.permissionMode !== 'auto' && !(await confirmDialog({ title: 'ใช้โหมดให้ AI ตัดสินเอง?', text: 'บอตรับข้อความจาก Discord ถ้ามีคนแฝงคำสั่งมา AI อาจตัดสินพลาดได้ โหมด "ถามก่อนทุกครั้ง" ปลอดภัยกว่า', okLabel: 'ใช้โหมดนี้', danger: true }))) return
    const pricier = (EXPENSIVE_MODELS.includes(body.model) && body.model !== S.config.model) || (EXPENSIVE_EFFORTS.includes(body.effort) && body.effort !== S.config.effort)
    if (pricier && !(await confirmDialog({ title: 'ตั้งค่าที่กินโควตามากขึ้น?', text: `${body.model} · ระดับความคิด ${body.effort} ใช้โควตามากกว่า Sonnet ระดับกลางหลายเท่า (Opus ~2×, Fable ~5×, ความคิดสูงเพิ่มอีก) ถ้าบัญชี Claude เปิด extra usage ไว้ อาจเสียเงินจริง`, okLabel: 'ใช้ค่านี้', danger: true }))) return
    await api('PUT', '/api/config', body)
    needsRestart = true
    toast('บันทึกแล้ว รีสตาร์ตบอตเพื่อให้มีผล', 'ok')
    await reload()
  },

  async 'set-dm-policy'(el) {
    await api('PUT', '/api/dm-policy', { dmPolicy: el.dataset.policy })
    toast('เปลี่ยนนโยบาย DM แล้ว', 'ok')
    await reload()
  },

  async approve(el) {
    // The server writes this text from the real state: who it is, and that the DM allowlist gets
    // the Allow/Deny buttons for the bot's tools when the approval mode asks (audit R-4).
    const c = S.pending.find(p => p.code === el.dataset.code)?.confirm
      ?? { title: 'อนุมัติการจับคู่?', text: `รหัส ${el.dataset.code}: คนนี้จะได้ปุ่มอนุมัติเครื่องมือเหมือน owner`, danger: true }
    if (!(await confirmDialog({ title: c.title, text: `${c.text} · รหัส ${el.dataset.code}`, okLabel: 'อนุมัติ', danger: c.danger }))) return
    const r = await api('POST', `/api/pairing/${el.dataset.code}/approve`, { role: 'viewer' })
    toast(r.owner ? 'อนุมัติแล้ว และตั้งเป็น owner คนแรก' : (S.status?.running ? 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันให้คนนั้นภายในไม่กี่วินาที' : 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันเมื่อบอตออนไลน์'), 'ok')
    await reload()
  },
  async deny(el) {
    await api('POST', `/api/pairing/${el.dataset.code}/deny`, {})
    toast('ปฏิเสธแล้ว')
    await reload()
  },

  'add-user'() { userModal(null) },
  'edit-user'(el) { const u = userOf(el.dataset.id); if (u) userModal(u); else toast('ไม่พบผู้ใช้นี้') },

  async 'lookup-user'() {
    const id = $('#u-id')?.value.trim()
    const box = $('#u-preview')
    if (!/^\d{17,20}$/.test(id ?? '')) { box.innerHTML = frag(html`<div style="margin-top:8px">${notice('warn', 'User ID ต้องเป็นตัวเลข 17-20 หลัก')}</div>`); return }
    box.innerHTML = frag(loading())
    try {
      const u = await api('GET', `/api/lookup/${id}`)
      box.innerHTML = frag(html`<div class="hero" style="margin:10px 0 0">${avatar(u.avatar, u.name)}<div class="grow"><b>${u.name}</b><div class="hint">@${u.username}</div></div><span class="badge dev">พบผู้ใช้</span></div>`)
    } catch (e) {
      box.innerHTML = frag(html`<div style="margin-top:8px">${notice('danger', e.message)}</div>`)
    }
  },

  async 'save-user'(el) {
    const f = readUserForm(el)
    const prev = userOf(f.id)
    const selfDemote = f.id === ME.id && prev?.role === 'owner' && f.role !== 'owner'
    if (f.role === 'owner' && prev?.role !== 'owner' && !(await confirmDialog({ title: 'ตั้งเป็น owner?', text: 'owner เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง รวมถึงถอด owner คนอื่น ตั้งเฉพาะบัญชีที่ไว้ใจเต็มที่', okLabel: 'ตั้งเป็น owner' }))) return
    if (selfDemote && !(await confirmDialog({ title: 'ถอดสิทธิ์ owner ของตัวเอง?', text: 'คุณจะออกจากระบบทันทีและเข้าแอปนี้ไม่ได้อีก จนกว่า owner คนอื่นจะตั้งคืนให้', okLabel: 'ถอดสิทธิ์', danger: true }))) return
    await api('PUT', `/api/users/${f.id}`, { role: f.role, dm: f.dm, commands: f.commands, topics: f.topics })
    closeModal()
    toast('บันทึกแล้ว', 'ok')
    await reload()
  },

  async 'delete-user'(el) {
    const u = userOf(el.dataset.id)
    if (!u) return
    const self = u.id === ME.id
    const rooms = u.channels.map(id => `#${channelName(id)}`)
    const text = `ลบ ${u.name || u.id} ออกจากรายชื่อ DM${rooms.length ? ` และห้อง ${rooms.join(', ')}` : ''}${u.owner ? ' รวมถึงสิทธิ์ owner' : ''} · ห้องที่ไม่เหลือใครจะถูกปิดอัตโนมัติ${self ? ' · คุณจะออกจากระบบทันที' : ''}`
    if (!(await confirmDialog({ title: 'ลบผู้ใช้?', text, okLabel: 'ลบ', danger: true }))) return
    const r = await api('DELETE', `/api/users/${u.id}`)
    closeModal()
    if (r.closedChannels?.length) toast(`ปิดห้องที่ไม่เหลือใครแล้ว ${r.closedChannels.length} ห้อง`)
    toast('ลบผู้ใช้แล้ว', 'ok')
    await reload()
  },

  'edit-channel'(el) { const c = S.channels.find(x => x.id === el.dataset.id); if (c) channelModal(c) },

  async 'save-channel'(el) {
    const everyone = $('input[name="c-aud"]:checked')?.value === 'everyone'
    const allowFrom = everyone ? [] : $$('#c-users input:checked').map(x => x.value)
    if (!everyone && !allowFrom.length) throw new Error('เลือกอย่างน้อย 1 คน หรือเลือก "ทุกคนในห้อง"')
    const mode = $('input[name="c-mode"]:checked')?.value ?? 'mention'
    const activeDefault = Number($('#c-active-default')?.value || 15)
    const activeMax = Number($('#c-active-max')?.value || 120)
    if (mode === 'activatable' && activeDefault > activeMax) throw new Error('เวลาฟังเริ่มต้นต้องไม่เกินเวลาสูงสุด')
    const c = S.channels.find(x => x.id === el.dataset.id)
    if (everyone && !(await confirmDialog({
      title: `เปิด #${c?.name} ให้ทุกคน?`,
      text: mode === 'listen'
        ? 'ทุกข้อความของทุกคนในห้องนี้จะไปถึง Claude บนคอมคุณโดยไม่ต้องเรียก รวมถึงคนที่อาจแฝงคำสั่งมา และจะกินโควตามาก'
        : 'ทุกคนในห้องนี้จะเรียกบอตได้ และข้อความของทุกคนที่เรียกบอตจะไปถึง Claude บนคอมคุณ รวมถึงคนที่อาจแฝงคำสั่งมา',
      okLabel: 'เปิดให้ทุกคน',
      danger: true,
    }))) return
    await api('PUT', `/api/channels/${el.dataset.id}`, { everyone, allowFrom, mode, activeDefault, activeMax })
    closeModal()
    toast('บันทึกห้องแล้ว มีผลทันที', 'ok')
    await reload()
  },

  async 'delete-channel'(el) {
    const name = channelName(el.dataset.id)
    if (!(await confirmDialog({ title: `ปิด #${name}?`, text: 'บอตจะไม่เห็นข้อความในห้องนี้อีก จนกว่าจะเปิดใหม่', okLabel: 'ปิดห้อง', danger: true }))) return
    await api('DELETE', `/api/channels/${el.dataset.id}`)
    closeModal()
    toast('ปิดห้องแล้ว', 'ok')
    await reload()
  },

  'add-keyword'() { addToList('#tr-keywords', $('#new-keyword')) },
  'add-custom'() {
    const input = $('#new-custom')
    try { new RegExp(input.value.trim(), 'i') } catch { throw new Error('รูปแบบ regex ไม่ถูกต้อง') }
    addToList('#tr-custom', input)
  },
  'remove-item'(el) { el.closest('.list-item')?.remove() },

  async 'save-triggers'() {
    const keywords = listValues('#tr-keywords')
    const common = keywords.filter(k => k.length < 4)
    if (common.length && !(await confirmDialog({ title: 'คำเรียกสั้นมาก', text: `"${common.join('", "')}" สั้นมาก อาจไปตรงกับข้อความทั่วไป ทำให้บอตตื่นบ่อยและกินโควตา`, okLabel: 'บันทึกต่อ' }))) return
    await api('PUT', '/api/triggers', { slash: $('#tr-slash').checked, bang: $('#tr-bang').checked, keywords, custom: listValues('#tr-custom') })
    toast('บันทึกวิธีเรียกบอตแล้ว มีผลทันที', 'ok')
    await reload()
  },

  async 'start-listen'(el) {
    const c = S.channels.find(x => x.id === el.dataset.id)
    const r = await api('POST', `/api/channels/${el.dataset.id}/active`, {})
    closeModal()
    toast(`บอตฟังทุกข้อความใน #${c?.name ?? ''} ถึง ${clock(r.until)} แล้ว แจ้งในห้องให้แล้ว`, 'ok')
    await reload()
  },
  async 'stop-listen'(el) {
    await api('DELETE', `/api/channels/${el.dataset.id}/active`)
    closeModal()
    toast('หยุดโหมดฟังแล้ว', 'ok')
    await reload()
  },
  'add-rule'(el) {
    const list = el.dataset.list
    addToList(`#rules-${list}`, el.tagName === 'INPUT' ? el : el.closest('.input-row').querySelector('input'))
  },

  async 'save-delivery'() {
    await api('PUT', '/api/delivery', {
      ackReaction: $('#ack').value,
      textChunkLimit: Number($('#chunk-limit').value),
      replyToMode: $('input[name="reply-mode"]:checked')?.value,
      chunkMode: $('input[name="chunk-mode"]:checked')?.value,
    })
    toast('บันทึกแล้ว มีผลทันที', 'ok')
    await reload()
  },

  async 'save-permissions'() {
    const presets = {}
    for (const k of Object.keys(S.permissions.presets)) presets[k] = $(`input[name="preset-${k}"]:checked`)?.value
    const custom = { allow: listValues('#rules-allow'), ask: listValues('#rules-ask'), deny: listValues('#rules-deny') }
    const broad = custom.allow.filter(r => BROAD_RULE.test(r))
    if (broad.length && !(await confirmDialog({ title: 'กฎกว้างมาก', text: `${broad.join(', ')} จะให้บอตทำได้แทบทุกอย่างโดยไม่ถาม ใครที่สั่งบอตได้ก็ใช้สิทธิ์นี้ได้`, okLabel: 'บันทึกต่อ', danger: true }))) return
    await api('PUT', '/api/permissions', { presets, custom })
    needsRestart = true
    toast('บันทึกสิทธิ์แล้ว รีสตาร์ตบอตเพื่อให้มีผล', 'ok')
    await reload()
  },

  async 'save-hooks'() {
    const body = {}
    for (const k of Object.keys(S.hooks)) body[k] = $(`#hook-${k}`).checked
    if (!body.guard && !(await confirmDialog({ title: 'ปิด hook กันข้อมูลลับ?', text: 'บอตจะอ่านไฟล์ key และแก้ไฟล์ตั้งค่าของตัวเองได้ ถ้ามีคนแฝงคำสั่งมาทาง Discord', okLabel: 'ปิด', danger: true }))) return
    await api('PUT', '/api/hooks', body)
    needsRestart = true
    toast('บันทึก hooks แล้ว รีสตาร์ตบอตเพื่อให้มีผล', 'ok')
    await reload()
  },

  async 'rotate-url'() {
    if (!(await confirmDialog({ title: 'ขอที่อยู่ใหม่?', text: 'ที่อยู่ปัจจุบันจะใช้ไม่ได้ทันที บอตจะส่งที่อยู่ใหม่พร้อมลิงก์เข้าสู่ระบบไปที่ DM ของ owner ทุกคน', okLabel: 'ขอที่อยู่ใหม่' }))) return
    const r = await withCutoffConfirm('POST', '/api/remote/rotate', {}, 'คุณกำลังใช้ที่อยู่นี้อยู่')
    if (!r) return
    toast('กำลังสร้างที่อยู่ใหม่ ลิงก์จะส่งไปทาง DM', 'ok')
    setTimeout(() => reload().catch(() => {}), 7000)
  },

  async 'save-oauth-base'() {
    await api('PUT', '/api/oauth', { baseUrl: $('#oauth-base').value.trim() })
    toast('บันทึกแล้ว อย่าลืมเพิ่ม redirect ใหม่ใน Discord Developer Portal', 'ok')
    await reload()
  },

  async funnel(el) {
    const enabled = el.dataset.on === '1'
    if (enabled && !(await confirmDialog({ title: 'เปิด Tailscale Funnel?', text: `แอปจะเข้าได้จาก internet ที่ ${S.oauth.baseUrl || 'ที่อยู่ ts.net ของเครื่องนี้'} ผ่าน "เข้าสู่ระบบด้วย Discord" เท่านั้น · อย่าลืมเพิ่ม redirect ของที่อยู่นี้ใน Discord Developer Portal`, okLabel: 'เปิด' }))) return
    const r = await withCutoffConfirm('PUT', '/api/funnel', { enabled }, 'ปิด Tailscale Funnel?')
    if (!r) return
    toast(enabled ? 'เปิด Funnel แล้ว' : 'ปิด Funnel แล้ว', 'ok')
    await reload()
  },

  async 'save-remote-emails'() {
    const emails = $('#remote-emails').value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean)
    const r = await withCutoffConfirm('PUT', '/api/remote-emails', { emails }, 'เปลี่ยนด่านอีเมลของ Cloudflare?')
    if (!r) return
    toast(emails.length ? 'เปิดด่านอีเมลแล้ว กำลังสร้างที่อยู่ใหม่ ลิงก์จะส่งไปทาง DM' : 'ปิดด่านอีเมลแล้ว กำลังสร้างที่อยู่ใหม่', 'ok')
    setTimeout(() => reload().catch(() => {}), 8000)
  },

  async revoke(el) {
    if (el.dataset.current === '1') return ACTIONS.logout()
    if (!(await confirmDialog({ title: 'ถอนสิทธิ์อุปกรณ์นี้?', text: 'อุปกรณ์นั้นต้องเข้าสู่ระบบใหม่ด้วยลิงก์จาก DM', okLabel: 'ถอนสิทธิ์', danger: true }))) return
    await api('DELETE', `/api/sessions/${el.dataset.id}`)
    toast('ถอนสิทธิ์แล้ว', 'ok')
    await reload()
  },
  async 'revoke-others'() {
    if (!(await confirmDialog({ title: 'ออกจากทุกอุปกรณ์อื่น?', text: 'ทุกอุปกรณ์ยกเว้นเครื่องนี้ต้องเข้าสู่ระบบใหม่', okLabel: 'ออกจากระบบทั้งหมด', danger: true }))) return
    const r = await api('DELETE', '/api/sessions')
    toast(`ออกจากระบบแล้ว ${r.revoked} อุปกรณ์`, 'ok')
    await reload()
  },

  async 'rotate-key'() {
    if (!(await confirmDialog({ title: 'เปลี่ยน key ของคอมนี้?', text: 'key เดิมจะใช้ไม่ได้ทันที ครั้งหน้าที่เปิดแอปบนคอมให้ใช้ settings.cmd', okLabel: 'เปลี่ยน key' }))) return
    const r = await api('POST', '/api/key/rotate', {})
    if (r.signedOut) return showLogin('key')
    toast('เปลี่ยน key แล้ว', 'ok')
  },

  async 'refresh-logs'() { await MOUNTS.logs() },
  async 'filter-logs'() { logFilter = $('#log-filter').value.trim(); await MOUNTS.logs() },
}

const CHANGES = {
  async remote(el) {
    const enabled = el.checked
    const r = await withCutoffConfirm('PUT', '/api/remote', { enabled }, 'ปิดการเข้าถึงจากทุกที่?')
    if (!r) { el.checked = !enabled; return }
    toast(enabled ? 'กำลังเปิด… ลิงก์เข้าสู่ระบบจะส่งไปที่ DM ของ owner' : 'ปิดการเข้าถึงจากทุกที่แล้ว', 'ok')
    await reload()
    if (enabled) setTimeout(() => reload().catch(() => {}), 8000)
  },
  async notify(el) {
    const body = { online: $('#n-online').checked, offline: $('#n-offline').checked, url: $('#n-url').checked }
    if (!body.url && el.id === 'n-url' && S.remote.enabled && !(await confirmDialog({ title: 'ปิดการแจ้งที่อยู่ใหม่?', text: 'ถ้า tunnel เริ่มใหม่ (เช่นหลังรีบูตคอม) ที่อยู่จะเปลี่ยน และคุณจะเข้าแอปจากข้างนอกไม่ได้ จนกว่าจะเปิดแอปบนคอมเพื่อดูที่อยู่ใหม่', okLabel: 'ปิด', danger: true }))) {
      el.checked = true
      return
    }
    await api('PUT', '/api/notify', body)
    toast('บันทึกการแจ้งเตือนแล้ว', 'ok')
    S.notify = body
  },
  async autostart(el) {
    await api('PUT', '/api/autostart', { enabled: el.checked })
    toast(el.checked ? 'แอปจะเปิดเองเมื่อล็อกอิน Windows' : 'ปิดการเริ่มอัตโนมัติแล้ว', 'ok')
    await reload()
  },
  async 'autostart-bot'(el) {
    await api('PUT', '/api/config', { autoStartBot: el.checked })
    toast(el.checked ? 'บอตจะเปิดเองพร้อมแอป' : 'บอตจะไม่เปิดเองแล้ว', 'ok')
    await reload()
  },
  async 'dm-policy'(el) {
    if (el.value === 'disabled' && !(await confirmDialog({ title: 'ปิดรับข้อความทั้งหมด?', text: 'บอตจะทิ้งทุกข้อความ ทั้ง DM และในห้อง จนกว่าจะเปลี่ยนกลับ', okLabel: 'ปิดทั้งหมด', danger: true }))) {
      $(`input[name="dm-policy"][value="${S.dmPolicy}"]`).checked = true
      return
    }
    await api('PUT', '/api/dm-policy', { dmPolicy: el.value })
    toast('เปลี่ยนนโยบาย DM แล้ว มีผลทันที', 'ok')
    await reload()
  },
  'user-role'(el) {
    const owner = el.value === 'owner'
    const dm = $('#u-dm')
    // Leaving owner: DM was forced on, and DM means approval buttons, so it starts off.
    if (!owner && dm.disabled) dm.checked = false
    dm.disabled = owner
    if (owner) dm.checked = true
    $('#u-commands-field').hidden = owner
    const defaults = S.roleDefaults[el.value] ?? []
    if ($('#u-cmd-default').checked) for (const cb of $$('#u-cmds input')) cb.checked = defaults.includes(cb.value) || defaults.includes('*')
  },
  'user-cmd-default'(el) { $('#u-cmds').hidden = el.checked },
  'channel-aud'(el) { $('#c-users').hidden = el.value === 'everyone' },
  'channel-mode'(el) { $('#c-active-opts').hidden = el.value !== 'activatable' },
  simulate() { simulate() },
  async 'logs-tab'(el) { logsTab = el.value; renderApp() },
}

async function run(fn, el, e) {
  if (el.dataset.busy) {
    // The browser already flipped this switch; put it back so it never shows an unsent value.
    if (e?.type === 'change' && el.type === 'checkbox') el.checked = !el.checked
    return
  }
  el.dataset.busy = '1'
  try {
    await fn(el, e)
  } catch (err) {
    if (!err.silent) toast(err.message, 'danger')
    // A failed switch or choice must show what the server really has, not what was clicked.
    if (e?.type === 'change' && S) await reload().catch(() => {})
  } finally {
    delete el.dataset.busy
  }
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]')
  if (!el || !ACTIONS[el.dataset.action]) return
  if (el.tagName === 'BUTTON' || el.dataset.action !== 'nav') e.preventDefault()
  if (el.dataset.action === 'nav') { ACTIONS.nav(); return }
  run(ACTIONS[el.dataset.action], el, e)
})
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]')
  if (el && CHANGES[el.dataset.change]) run(CHANGES[el.dataset.change], el, e)
})
document.addEventListener('input', e => {
  const el = e.target.closest?.('[data-input]')
  if (el && CHANGES[el.dataset.input]) CHANGES[el.dataset.input](el, e)
})
document.addEventListener('keydown', e => {
  const el = e.target.closest?.('[data-enter]')
  if (e.key !== 'Enter' || !el || !ACTIONS[el.dataset.enter]) return
  e.preventDefault()
  run(ACTIONS[el.dataset.enter], el, e)
})
document.addEventListener('submit', async e => {
  const form = e.target.closest('[data-submit="login"]')
  if (!form) return
  e.preventDefault()
  const who = $('#login-who').value.trim()
  const out = $('#login-result')
  const btn = form.querySelector('button')
  btn.disabled = true
  try {
    await api('POST', '/auth/dm', { who })
    out.innerHTML = frag(html`<div class="stack" style="margin-top:4px">${notice('ok', 'ถ้าบัญชีนี้เป็น owner บอตจะส่งลิงก์ไปที่ DM ภายในไม่กี่วินาที เปิด Discord แล้วกดลิงก์นั้นได้เลย')}${notice('info', 'ไม่ได้รับ DM? ตรวจว่าพิมพ์ชื่อถูก และเปิด Direct Messages จากสมาชิกเซิร์ฟเวอร์ไว้ใน Privacy Settings')}</div>`)
  } catch (err) {
    out.innerHTML = frag(html`<div class="stack" style="margin-top:4px">${notice('danger', err.message)}</div>`)
  } finally {
    btn.disabled = false
  }
})
window.addEventListener('hashchange', () => {
  if (/k=/.test(location.hash)) { location.reload(); return }
  if (S) renderApp()
})

async function pollStatus() {
  if (!S || document.hidden) return
  try {
    const r = await api('GET', '/api/status')
    const changed = JSON.stringify([S.status?.running, S.status?.serverUp, S.remote.status, S.remote.url]) !== JSON.stringify([r.bot?.running, r.bot?.serverUp, r.remote.status, r.remote.url])
    S.status = r.bot
    S.remote = r.remote
    if (!changed) return
    for (const p of $$('[data-status-pill]')) p.outerHTML = frag(statusPill())
    for (const box of $$('[data-bot-actions]')) box.innerHTML = frag(botButtons(true))
    for (const box of $$('[data-bot-actions-card]')) box.innerHTML = frag(botButtons(false))
    if (route() === 'overview' || route() === 'access') renderApp()
  } catch {}
}

// Login links open this page first; the token is only spent when the owner presses the
// button, so Discord's link preview (which fetches but never clicks) can't use it up.
let linkToken = null
function showLinkConfirm() {
  document.title = 'ยืนยันการเข้าสู่ระบบ · ตั้งค่าบอต'
  $('#app').innerHTML = frag(html`<div class="login"><div class="card login-card">
    <div class="login-logo">${icon('bot')}</div>
    <h1>ยืนยันการเข้าสู่ระบบ</h1>
    <p class="muted" style="margin:0">กดปุ่มด้านล่างเพื่อเข้าแอปตั้งค่าบอตบนอุปกรณ์นี้</p>
    <div class="login-form"><button type="button" class="btn discord" data-action="confirm-link">${icon('check')}เข้าสู่ระบบ</button></div>
    <p class="hint">ถ้าคุณไม่ได้ขอเข้าสู่ระบบ ปิดหน้านี้ได้เลย ลิงก์จะหมดอายุเองภายใน 15 นาที</p>
  </div></div>`)
}
ACTIONS['confirm-link'] = async () => {
  const t = linkToken
  linkToken = null
  try {
    await api('POST', '/auth/link', { t })
  } catch (e) {
    showLogin(e.status === 429 ? 'slow' : 'expired')
    return
  }
  location.replace('/')
}

async function boot() {
  try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t } catch {}
  if (location.pathname === '/auth/link') {
    linkToken = new URLSearchParams(location.search).get('t')
    history.replaceState(null, '', '/') // keep the token out of the address bar and history
    if (linkToken) showLinkConfirm()
    else showLogin('expired')
    return
  }
  const keyMatch = location.hash.match(/k=([0-9a-f]+)/)
  // ?login=denied|failed|slow comes back from the Discord login callback.
  const reason = new URLSearchParams(location.search).get('login')
  if (keyMatch || reason) history.replaceState(null, '', '/') // keep the key out of the address bar and history
  if (keyMatch) {
    try { await api('POST', '/auth/key', { key: keyMatch[1] }) } catch (e) { toast(e.message, 'danger') }
  }
  try {
    ME = await api('GET', '/api/me')
  } catch {
    showLogin(['denied', 'failed', 'slow'].includes(reason) ? reason : undefined)
    return
  }
  try {
    await reload()
  } catch (e) {
    if (!e.silent) $('#app').innerHTML = frag(html`<div class="login"><div class="card login-card">${notice('danger', `โหลดข้อมูลไม่สำเร็จ: ${e.message}`)}<div class="btn-row" style="justify-content:center"><button class="btn" data-action="reload-page">ลองใหม่</button></div></div></div>`)
    return
  }
  pollTimer = setInterval(pollStatus, 15000)
}
ACTIONS['reload-page'] = () => location.reload()

boot()
