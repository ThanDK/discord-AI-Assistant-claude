// Owner dashboard for the Discord coordinator bot: ES modules, no build step (the CSP stays
// script-src 'self'). Settings come from GET /api/schema and are edited through one store with
// one save bar (forms/); actions such as start/stop, users, channels, pairing, Funnel and
// sessions stay hand-written cards (pages/).
import { $, $$, frag, html } from './core/html.js'
import { icon } from './core/icons.js'
import { api, setUnauthorizedHandler } from './core/api.js'
import { avatar, closeModal, notice, timeLeft, toast } from './core/ui.js'
import { ACTIONS, CHANGES, NAV, app, reload, route, setRender } from './core/state.js'
import { settingsStore as store } from './forms/store.js'
import { loadSettings, renderSaveBar } from './forms/save.js'
import { botButtons, doorLabel, statusPill } from './pages/common.js'
import { showLinkConfirm, showLogin, setStopPolling } from './login.js'
import { slashChecks } from './pages/overview-checks.js'
import * as overview from './pages/overview.js'
import * as bot from './pages/bot.js'
import * as people from './pages/people.js'
import * as channels from './pages/channels.js'
import * as permissions from './pages/permissions.js'
import * as access from './pages/access.js'
import * as logs from './pages/logs.js'
import * as workspaces from './pages/workspaces.js'
import * as usage from './pages/usage.js'
import * as director from './pages/director.js'
import * as workers from './pages/workers.js'

const PAGES = { overview, bot, workspaces, usage, people, channels, permissions, access, logs, director, workers }

function renderShell() {
  const S = app.S
  const ME = app.ME
  if (!S) return
  const r = route()
  const nav = NAV.find(n => n.id === r)
  const dark = document.documentElement.dataset.theme === 'dark'
  $('#app').innerHTML = frag(html`
  <div class="app" id="shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand">${avatar(S.bot?.avatar, S.bot?.name)}<div class="grow"><b>${S.bot?.name ?? 'บอต'}</b><span class="hint">แผงควบคุมของ owner</span></div></div>
      <nav aria-label="เมนูหลัก">${NAV.map(n => {
        const count = n.badge?.() ?? 0
        return html`${n.section ? html`<div class="nav-section">${n.section}</div>` : ''}<a href="#/${n.id}" class="nav-item ${n.id === r ? 'active' : ''}" data-action="nav"${n.id === r ? html` aria-current="page"` : ''}>${icon(n.icon)}<span>${n.label}</span>${count ? html`<span class="count">${count}</span>` : ''}</a>`
      })}<a href="/app/roles" class="nav-item">Roles</a></nav>
      <div class="me">${avatar(ME.avatar, ME.name, 'sm')}<div class="grow"><b>${ME.name}</b><span class="hint">${doorLabel(ME)}</span></div>
        <button class="icon-btn" data-action="theme" title="สลับโหมดสี" aria-label="สลับโหมดสี">${icon(dark ? 'sun' : 'moon')}</button>
        <button class="icon-btn" data-action="logout" title="ออกจากระบบ" aria-label="ออกจากระบบ">${icon('logout')}</button></div>
    </aside>
    <div class="scrim" data-action="close-nav"></div>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn menu" data-action="open-nav" aria-label="เมนู" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
        <h1>${nav.label}</h1>
        <span class="grow"></span>
        ${statusPill()}
        <div class="top-actions" data-bot-actions>${botButtons(true)}</div>
      </header>
      <div class="content">
        ${S.safe ? html`<div class="banner">${icon('flask')}<span class="grow">โหมดทดสอบ: แอปตัวนี้ไม่ส่งอะไรเข้า Discord ไม่เปิด/ปิดบอต และไม่เปิด tunnel</span></div>` : ''}
        ${S.needsRestart && S.status?.running ? html`<div class="banner">${icon('info')}<span class="grow">มีการตั้งค่าที่จะมีผลหลังรีสตาร์ตบอต</span><button class="btn sm primary" data-action="bot" data-cmd="restart">รีสตาร์ตเลย</button></div>` : ''}
        <p class="page-lead">${nav.lead}</p>
        ${store.loaded ? PAGES[r].render() : notice('warn', 'โหลดรายการตั้งค่าไม่สำเร็จ ลองรีเฟรชหน้า')}
      </div>
      <div class="savebar" id="savebar" hidden></div>
    </div>
  </div>`)
  document.title = `${nav.label} · ${S.bot?.name ?? 'บอต'}`
  renderSaveBar()
  PAGES[r].mount?.()
}

// A poll or another tab's change must not wipe what the owner is typing in a hand-written field
// (audit R-50, D-16): the page re-renders once focus leaves the field.
let renderPending = false
function renderWhenIdle() {
  const el = document.activeElement
  const typing = el && $('#app')?.contains(el) && el.matches('input[type=text], input[type=number], input:not([type]), textarea, select')
  if (typing) { renderPending = true; return }
  renderPending = false
  renderShell()
}
document.addEventListener('focusout', () => { if (renderPending) setTimeout(() => { if (renderPending) renderWhenIdle() }, 0) })
setRender(renderShell)

// ---------- events ----------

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
    if (e?.type === 'change' && app.S) await reload().catch(() => {})
  } finally {
    delete el.dataset.busy
  }
}

const setNav = open => {
  $('#shell')?.classList.toggle('nav-open', open)
  $('.topbar .menu')?.setAttribute('aria-expanded', String(open))
}
Object.assign(ACTIONS, {
  nav() { setNav(false) },
  'open-nav'() { setNav(true) },
  'close-nav'() { setNav(false) },
  'close-modal'() { closeModal() },
  'reload-page'() { location.reload() },
  // Only the icon changes: re-rendering the page would wipe what is being typed.
  theme(el) {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    const next = cur === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('theme', next) } catch {}
    el.innerHTML = frag(icon(next === 'dark' ? 'sun' : 'moon'))
  },
})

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
window.addEventListener('hashchange', () => {
  if (/k=/.test(location.hash)) { location.reload(); return }
  if (app.S) renderShell()
})

// ---------- polling ----------

let pollTimer = null
let lastVersion = null
async function pollStatus() {
  if (!app.S || document.hidden) return
  for (const el of $$('[data-until]')) el.textContent = timeLeft(Number(el.dataset.until))
  try {
    const r = await api('GET', '/api/status')
    const S = app.S
    // A file changed on disk (a pairing request, another owner's save): read everything again.
    if (lastVersion && r.stateVersion && r.stateVersion !== lastVersion) {
      lastVersion = r.stateVersion
      app.S = await api('GET', '/api/state')
      app.ME = app.S.me
      await loadSettings().catch(() => {})
      renderWhenIdle()
      return
    }
    lastVersion = r.stateVersion ?? lastVersion
    const changed = JSON.stringify([S.status?.running, S.status?.serverUp, S.remote.status, S.remote.url]) !== JSON.stringify([r.bot?.running, r.bot?.serverUp, r.remote.status, r.remote.url])
    // No file records the connection for commands: what the pages say about it is compared here.
    const slashChanged = JSON.stringify(slashChecks(S.slash)) !== JSON.stringify(slashChecks(r.slash))
    S.status = r.bot
    S.remote = { ...S.remote, ...r.remote }
    S.slash = r.slash
    if (slashChanged && (route() === 'overview' || route() === 'channels')) renderWhenIdle()
    if (!changed) return
    for (const p of $$('[data-status-pill]')) p.outerHTML = frag(statusPill())
    for (const box of $$('[data-bot-actions]')) box.innerHTML = frag(botButtons(true))
    for (const box of $$('[data-bot-actions-card]')) box.innerHTML = frag(botButtons(false))
    if (route() === 'overview' || route() === 'access') renderWhenIdle()
  } catch {}
}
const startPolling = () => { clearInterval(pollTimer); pollTimer = setInterval(pollStatus, 15000) }
setStopPolling(() => clearInterval(pollTimer))
setUnauthorizedHandler(() => showLogin())

// After start/restart the bot needs a few seconds to reach Discord.
const botAction = ACTIONS.bot
ACTIONS.bot = async (el, e) => {
  await botAction(el, e)
  if (el.dataset.cmd !== 'stop') { setTimeout(pollStatus, 9000); setTimeout(pollStatus, 18000) }
}

// ---------- boot ----------

export async function boot() {
  try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t } catch {}
  if (location.pathname === '/auth/link') {
    const token = new URLSearchParams(location.search).get('t')
    history.replaceState(null, '', '/') // keep the token out of the address bar and history
    if (token) showLinkConfirm(token)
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
    app.ME = await api('GET', '/api/me')
  } catch {
    showLogin(['denied', 'failed', 'slow'].includes(reason) ? reason : undefined)
    return
  }
  try {
    await loadSettings()
    await reload()
  } catch (e) {
    if (!e.silent) $('#app').innerHTML = frag(html`<div class="login"><div class="card login-card">${notice('danger', `โหลดข้อมูลไม่สำเร็จ: ${e.message}`)}<div class="btn-row" style="justify-content:center"><button class="btn" data-action="reload-page">ลองใหม่</button></div></div></div>`)
    return
  }
  startPolling()
}
