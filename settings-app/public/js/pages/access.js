import { $, attr, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api, withCutoffConfirm } from '../core/api.js'
import { ago, confirmDialog, device, notice, toast, toggle, avatar } from '../core/ui.js'
import { ACTIONS, CHANGES, app, reload, userOf } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'
import { rerenderField } from '../forms/save.js'

// The Cloudflare tunnel's live state (the switch itself is the remote.enabled setting below).
export function remoteStatusCard(full) {
  const R = app.S.remote
  // Switched off but the tunnel still answers (stopping it failed): say so, never "off".
  const [cls, text] = !R.enabled ? (R.status === 'on' ? ['mid', 'ยังปิดไม่สำเร็จ'] : ['off', 'ปิดอยู่']) : R.status === 'on' ? ['on', 'ใช้งานได้'] : R.status === 'starting' ? ['mid', 'กำลังเปิด…'] : ['off', 'มีปัญหา']
  return html`<div class="card"><div class="card-head"><h2>เข้าถึงจากทุกที่ (Cloudflare)</h2><span class="grow"></span><span class="pill ${cls}">${text}</span></div><div class="card-body">
    <p class="hint card-lead">ผ่าน Cloudflare Tunnel (HTTPS) ไม่ต้องเปิดพอร์ตเราเตอร์ เข้าสู่ระบบด้วยลิงก์ใช้ครั้งเดียวจาก DM Discord${full ? '' : html` · เปิด/ปิดได้ที่หน้า <a href="#/access">การเข้าถึง</a>`}</p>
    ${R.enabled && R.url ? html`<div class="url-box"><span class="mono grow">${R.url}</span><button class="icon-btn" data-action="copy" data-text="${R.url}" title="คัดลอก" aria-label="คัดลอก">${icon('copy')}</button><a class="icon-btn" href="${R.url}" target="_blank" rel="noopener noreferrer" title="เปิด" aria-label="เปิด">${icon('external')}</a></div>` : ''}
    ${R.enabled && R.status === 'error' ? html`<div class="stack" style="margin-top:12px">${notice('danger', R.error ?? 'เปิดไม่สำเร็จ')}</div>` : ''}
    ${!R.installed ? html`<div class="stack" style="margin-top:12px">${notice('warn', 'ยังไม่ได้ติดตั้ง cloudflared (winget install Cloudflare.cloudflared)')}</div>` : ''}
    ${full && R.enabled ? html`<p class="hint" style="margin:12px 0 0">ที่อยู่นี้คงเดิมแม้แอปตั้งค่ารีสตาร์ต · Quick Tunnel ฟรีและไม่ต้องมีบัญชี แต่ Cloudflare ไม่รับประกันว่าจะใช้ได้ตลอด</p>
      <div class="btn-row"><button class="btn" data-action="rotate-url">${icon('refresh')}ขอที่อยู่ใหม่</button></div>` : ''}
  </div></div>`
}

// The last Funnel status this page read: while Funnel serves this app, its address is the only
// value the public listener can answer, so the free-text field is locked (audit R-12, D-3).
let funnel = null
const funnelOn = () => !!(funnel?.ours && funnel?.public)

function loginCard() {
  const O = app.S.oauth
  return html`<div class="card"><div class="card-head"><h2>เข้าสู่ระบบด้วย Discord</h2><span class="grow"></span>${O.clientId && O.secretSet ? html`<span class="pill on">พร้อมใช้</span>` : html`<span class="pill off">ยังไม่ได้ตั้งค่า</span>`}</div><div class="card-body stack">
    <p class="hint" style="margin:0">ปุ่ม "เข้าสู่ระบบด้วย Discord" ใช้ OAuth2 ของ Discord (PKCE) แทนการพิมพ์ชื่อแล้วรอลิงก์ทาง DM · ต้องลงทะเบียนที่อยู่ด้านล่างใน Discord Developer Portal → แอป → OAuth2 → Redirects ให้ตรงทุกตัวอักษร</p>
    ${notice(O.secretSet ? 'ok' : 'warn', O.secretSet ? 'ตั้ง Client Secret แล้ว (เก็บในเครื่องนี้ ไม่ขึ้น git)' : 'ยังไม่มี Client Secret: ดับเบิลคลิก setup-discord-login.cmd บนคอมที่รันบอต แล้ววาง Client Secret จาก Developer Portal → OAuth2')}
    <div class="field"><span class="field-label">Redirect ที่ต้องลงทะเบียน</span>${O.redirectUris.map(u => html`<div class="url-box"><span class="mono grow">${u}</span><button class="icon-btn" data-action="copy" data-text="${u}" title="คัดลอก" aria-label="คัดลอก">${icon('copy')}</button></div>`)}</div>
    <div class="field"><span class="field-label">Tailscale Funnel (ที่อยู่ถาวรฟรี)</span>
      ${O.publicError ? notice('danger', `ทางเข้าสาธารณะเปิดไม่ได้: ${O.publicError}`) : ''}
      <div id="funnel-box"><span class="hint">กำลังตรวจ Tailscale…</span></div></div>
  </div></div>`
}

const remoteDisabled = () => (funnelOn() ? { 'remote.oauthBaseUrl': 'Funnel เปิดอยู่: ที่อยู่นี้คือที่อยู่ของ Funnel แอปตั้งให้เอง · ปิด Funnel ก่อนถ้าจะเปลี่ยน' } : {})

export function render() {
  const S = app.S
  const ME = app.ME
  const N = S.notifyEffective
  const hookOff = N && !(S.hooks.notify?.on)
  return html`
  ${remoteStatusCard(true)}
  ${renderGroup(store, 'remote', { disabled: remoteDisabled() })}
  ${loginCard()}
  ${renderGroup(store, 'notify', {
    description: 'ส่งถึง owner ทุกคน · ลิงก์เข้าสู่ระบบที่กดขอเองจะส่งเสมอ',
    note: hookOff ? notice('warn', html`hook "แจ้ง owner" ปิดอยู่ ตอนนี้จึงไม่มี DM บอตออนไลน์/ออฟไลน์ แม้เปิดสวิตช์ไว้ · <a href="#/permissions">เปิด hook ที่หน้าสิทธิ์</a>`) : '',
  })}
  <div class="card"><div class="card-head"><h2>เริ่มอัตโนมัติเมื่อเปิดคอม</h2></div><div class="card-body">
    <label class="switch-row"><span><b>เปิดแอปตั้งค่าเมื่อล็อกอิน Windows</b><span class="hint">ถ้าคอมรีสตาร์ต แอปจะกลับมาเอง และส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "เข้าถึงจากทุกที่" และ "แจ้งเมื่อที่อยู่สาธารณะเปลี่ยน" ไว้ · เปิดบอตพร้อมกันได้ที่หน้าบอต</span></span>${toggle({ change: 'autostart', on: S.autostart, label: 'เปิดแอปตั้งค่าเมื่อล็อกอิน Windows' })}</label>
  </div></div>
  <div class="card"><div class="card-head"><h2>อุปกรณ์ที่เข้าสู่ระบบ</h2><span class="badge">${S.sessions.length}</span><span class="grow"></span>${S.sessions.length > 1 ? html`<button class="btn sm danger" data-action="revoke-others">ออกจากทุกอุปกรณ์อื่น</button>` : ''}</div><div class="card-body">
    ${S.sessions.map(s => html`<div class="row">
      <span class="dev-icon">${icon(/Android|iPhone|iPad/i.test(s.ua) ? 'device' : 'monitor')}</span>
      <div class="main-text"><div class="title">${s.name}${s.current ? html`<span class="badge dev">อุปกรณ์นี้</span>` : ''}</div><div class="sub">${device(s.ua)} · ${s.via === 'local' ? 'บนคอมที่รันบอต' : `IP ${s.ip}`} · ใช้ล่าสุด ${ago(s.lastSeen)}</div></div>
      <button class="btn sm ${s.current ? '' : 'danger'}" data-action="revoke" data-id="${s.id}" data-current="${s.current ? '1' : ''}">${s.current ? 'ออกจากระบบ' : 'ถอนสิทธิ์'}</button>
    </div>`)}
  </div></div>
  <div class="card"><div class="card-head"><h2>Owner</h2><span class="badge owner">${S.owners.length}</span></div><div class="card-body">
    <p class="hint card-lead">owner เข้าแอปจากข้างนอกได้ด้วย "เข้าสู่ระบบด้วย Discord" (Funnel) หรือลิงก์จาก DM (Cloudflare) · ตั้งหรือถอด owner ได้ที่หน้า "ผู้ใช้" · ต้องมีอย่างน้อย 1 คน</p>
    ${S.owners.map(id => { const u = userOf(id); return html`<div class="row">${avatar(u?.avatar, u?.name)}<div class="main-text"><div class="title">${u?.name || id}${id === ME.id ? html`<span class="badge">คุณ</span>` : ''}</div><div class="sub mono">${id}</div></div><button class="btn sm" data-action="edit-user" data-id="${id}">แก้ไข</button></div>` })}
  </div></div>
  <div class="card"><div class="card-head"><h2>key ของคอมนี้</h2></div><div class="card-body">
    <p class="hint card-lead">ใช้ตอนเปิดแอปด้วย settings.cmd บนคอมที่รันบอตเท่านั้น ใช้ผ่านอินเทอร์เน็ตไม่ได้ ถ้าเปลี่ยน key ต้องเปิดแอปบนคอมใหม่ผ่าน settings.cmd</p>
    <button class="btn" data-action="rotate-key">${icon('key')}เปลี่ยน key</button>
  </div></div>`
}

export async function mount() {
  const box = $('#funnel-box')
  if (!box) return
  const f = await api('GET', '/api/funnel').catch(e => ({ error: e.message }))
  const was = funnelOn()
  funnel = f.error ? null : f
  const O = app.S.oauth
  if (!$('#funnel-box')) return
  $('#funnel-box').innerHTML = frag(
    f.error ? notice('warn', `อ่านสถานะ Tailscale ไม่ได้: ${f.error}`)
    : !f.installed ? notice('info', 'ยังไม่ได้ติดตั้ง Tailscale บนคอมนี้ (winget install Tailscale.Tailscale)')
    : f.backend !== 'Running' ? notice('warn', `Tailscale ยังไม่เชื่อมต่อ (${f.backend}) · ลงชื่อเข้าใช้จากไอคอน Tailscale ที่ taskbar`)
    : f.proxy && !f.ours ? notice('warn', `พอร์ต 443 ของ ${f.dnsName} ใช้กับ ${f.proxy} อยู่แล้ว แอปจะไม่แก้ทับ`)
    : html`<div class="row"><div class="main-text"><div class="title mono">${f.url}</div><div class="sub">${f.ours && f.public ? 'เปิดอยู่ · เข้าจากข้างนอกได้ด้วย "เข้าสู่ระบบด้วย Discord" เท่านั้น' : 'ปิดอยู่'}${O.baseUrl && O.baseUrl !== f.url ? ` · ที่อยู่ที่บันทึกไว้ (${O.baseUrl}) ไม่ตรงกับเครื่องนี้` : ''}</div></div>
      <div class="actions">${f.ours && f.public
        ? html`<button class="btn sm danger" data-action="funnel" data-on="0">ปิด Funnel</button>`
        : html`<button class="btn sm primary" data-action="funnel" data-on="1" data-url="${f.url}"${attr('disabled', !O.secretSet)} title="${O.secretSet ? '' : 'ตั้ง Client Secret ก่อน'}">เปิด Funnel</button>`}</div></div>`)
  // The address field follows the Funnel state just read.
  if (was !== funnelOn()) {
    const card = $('[data-group="remote"]')
    if (card) card.dataset.disabled = JSON.stringify(remoteDisabled())
    rerenderField('remote.oauthBaseUrl')
  }
}

Object.assign(ACTIONS, {
  async copy(el) {
    try { await navigator.clipboard.writeText(el.dataset.text); toast('คัดลอกแล้ว', 'ok') } catch { toast('คัดลอกไม่ได้ ให้เลือกข้อความแล้วคัดลอกเอง') }
  },

  // One dialog: the cut-off sentence is added here when this session came in through Cloudflare
  // (state.me.door), and the request then carries confirmCutoff (audit D-12).
  async 'rotate-url'() {
    const cloudflare = app.ME.door === 'cloudflare'
    const dm = app.S.notify.url ? ' · แอปจะส่งที่อยู่ใหม่พร้อมลิงก์เข้าสู่ระบบไปที่ DM ของ owner (ไม่เกิน 6 ครั้ง/ชม.)' : ' · การแจ้งที่อยู่ใหม่ทาง DM ปิดอยู่ ดูที่อยู่ใหม่ได้ในแอปบนคอมหรือทาง Funnel'
    if (!(await confirmDialog({ title: 'ขอที่อยู่ใหม่?', text: `ที่อยู่ปัจจุบันจะใช้ไม่ได้ทันที${cloudflare ? ' และหน้านี้จะหลุด เพราะคุณกำลังเข้าผ่าน Cloudflare' : ''}${dm}`, okLabel: 'ขอที่อยู่ใหม่', danger: cloudflare }))) return
    const r = await withCutoffConfirm('POST', '/api/remote/rotate', { confirmCutoff: cloudflare }, 'ขอที่อยู่ใหม่?')
    if (!r) return
    toast(`กำลังสร้างที่อยู่ใหม่${r.willNotify ? ' · ลิงก์จะส่งทาง DM' : ''}`, 'ok')
    setTimeout(() => reload().catch(() => {}), 7000)
  },

  async funnel(el) {
    const enabled = el.dataset.on === '1'
    if (enabled && !(await confirmDialog({ title: 'เปิด Tailscale Funnel?', text: `แอปจะเข้าได้จาก internet ที่ ${el.dataset.url || 'ที่อยู่ ts.net ของเครื่องนี้'} ผ่าน "เข้าสู่ระบบด้วย Discord" เท่านั้น · ถ้าที่อยู่ที่บันทึกไว้ไม่ตรง แอปจะถามก่อนแทนด้วยที่อยู่นี้ · อย่าลืมเพิ่ม redirect ของที่อยู่นี้ใน Discord Developer Portal`, okLabel: 'เปิด' }))) return
    const r = await withCutoffConfirm('PUT', '/api/funnel', { enabled }, enabled ? 'ใช้ที่อยู่ Funnel ใหม่?' : 'ปิด Tailscale Funnel?')
    if (!r) return
    toast(enabled ? 'เปิด Funnel แล้ว' : 'ปิด Funnel แล้ว', 'ok')
    await reload()
  },

  async revoke(el) {
    if (el.dataset.current === '1') return ACTIONS.logout()
    if (!(await confirmDialog({ title: 'ถอนสิทธิ์อุปกรณ์นี้?', text: 'อุปกรณ์นั้นต้องเข้าสู่ระบบใหม่ (ด้วย Discord หรือลิงก์จาก DM)', okLabel: 'ถอนสิทธิ์', danger: true }))) return
    await api('DELETE', `/api/sessions/${encodeURIComponent(el.dataset.id)}`)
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
    if (r.signedOut) return ACTIONS['show-login']('key')
    toast('เปลี่ยน key แล้ว', 'ok')
  },
})

Object.assign(CHANGES, {
  async autostart(el) {
    await api('PUT', '/api/autostart', { enabled: el.checked })
    toast(el.checked ? 'แอปจะเปิดเองเมื่อล็อกอิน Windows' : 'ปิดการเริ่มอัตโนมัติแล้ว', 'ok')
    await reload()
  },
})
