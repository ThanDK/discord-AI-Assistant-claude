import { $, frag, html } from './core/html.js'
import { icon } from './core/icons.js'
import { api } from './core/api.js'
import { closeModal, notice } from './core/ui.js'
import { ACTIONS, app } from './core/state.js'

let stopPolling = () => {}
export const setStopPolling = fn => { stopPolling = fn }

const MESSAGES = {
  expired: 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่ได้ด้านล่าง',
  slow: 'เข้าบ่อยเกินไป รอสักครู่แล้วลองใหม่',
  key: 'key ของคอมนี้ถูกเปลี่ยนแล้ว เปิดแอปใหม่ผ่าน settings.cmd หรือเข้าสู่ระบบด้วย Discord',
  out: 'ออกจากระบบแล้ว',
  denied: 'บัญชี Discord นี้ไม่ใช่ owner ของบอต ให้ owner คนอื่นตั้งบทบาทของคุณเป็น Owner ที่หน้า "ผู้ใช้" ก่อน',
  failed: 'เข้าสู่ระบบด้วย Discord ไม่สำเร็จ ลองใหม่อีกครั้ง หรือขอลิงก์ทาง DM ด้านล่าง',
}

export function showLogin(reason) {
  app.S = null
  stopPolling()
  closeModal()
  const msg = MESSAGES[reason]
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
        <input type="text" id="login-who" placeholder="ชื่อผู้ใช้ Discord หรือ User ID" aria-label="ชื่อผู้ใช้ Discord หรือ User ID" autocomplete="username" autocapitalize="off" spellcheck="false" required>
        <button type="submit" class="btn">${icon('message')}ส่งลิงก์ไปที่ DM</button>
      </form>
      <div id="login-result" aria-live="polite"></div>
      <p class="hint">บอตจะส่งลิงก์ไปที่ DM ของคุณใน Discord · ใช้ได้ครั้งเดียว ภายในเวลาที่ตั้งไว้ (ค่าเริ่มต้น 15 นาที)</p>
    </details>
  </div></div>`)
  fetch('/auth/methods').then(r => r.json()).then(m => {
    if (m.discord) $('#oauth-login').hidden = false
    if (m.dm === false) $('#dm-login').remove() // the Funnel door is Discord-only
    else if (!m.discord) $('#dm-login').open = true
  }).catch(() => { const d = $('#dm-login'); if (d) d.open = true })
}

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

// Login links open this page first; the token is only spent when the owner presses the
// button, so Discord's link preview (which fetches but never clicks) can't use it up.
let linkToken = null
export function showLinkConfirm(token, error) {
  linkToken = token
  document.title = 'ยืนยันการเข้าสู่ระบบ · ตั้งค่าบอต'
  $('#app').innerHTML = frag(html`<div class="login"><div class="card login-card">
    <div class="login-logo">${icon('bot')}</div>
    <h1>ยืนยันการเข้าสู่ระบบ</h1>
    <p class="muted" style="margin:0">กดปุ่มด้านล่างเพื่อเข้าแอปตั้งค่าบอตบนอุปกรณ์นี้</p>
    ${error ? notice('warn', html`${error} · ลิงก์ยังใช้ได้ กดอีกครั้งเพื่อลองใหม่`) : ''}
    <div class="login-form"><button type="button" class="btn discord" data-action="confirm-link">${icon('check')}เข้าสู่ระบบ</button></div>
    <p class="hint">ถ้าคุณไม่ได้ขอเข้าสู่ระบบ ปิดหน้านี้ได้เลย ลิงก์จะหมดอายุเอง</p>
  </div></div>`)
}

Object.assign(ACTIONS, {
  // Only 410 means the link is spent or expired; any other failure keeps the token for a retry
  // (audit R-49, D-15).
  async 'confirm-link'() {
    const t = linkToken
    try {
      await api('POST', '/auth/link', { t })
    } catch (e) {
      if (e.status === 410) showLogin('expired')
      else if (e.status === 429) showLogin('slow')
      else showLinkConfirm(t, e.message)
      return
    }
    linkToken = null
    location.replace('/')
  },
  'show-login'(reason) { showLogin(reason) },
  async logout() {
    await api('POST', '/auth/logout', {})
    showLogin('out')
  },
})
