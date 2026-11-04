// Requests to the app. Errors come back as Error with { status, data } and a Thai message,
// including the ones that have no JSON body (audit R-49, D-15).
import { html } from './html.js'
import { confirmDialog, stackedDialog } from './ui.js'

const STATUS_TEXT = {
  0: 'เชื่อมต่อแอปไม่ได้ (แอปปิดอยู่ หรือเพิ่งปิดทางเข้าที่คุณใช้อยู่)',
  404: 'ไม่พบสิ่งที่ขอ',
  413: 'ข้อมูลใหญ่เกินไป',
  421: 'ที่อยู่นี้ไม่ได้ลงทะเบียนกับแอปแล้ว (ที่อยู่สำหรับ Login with Discord เปลี่ยนไป) · เปิดแอปจากที่อยู่ใหม่หรือบนคอม',
  429: 'ส่งบ่อยเกินไป รอสักครู่แล้วลองใหม่',
  500: 'เกิดข้อผิดพลาดภายในแอป',
  502: 'สคริปต์ของแอปตอบผิดรูปแบบ',
}
export const statusText = status => STATUS_TEXT[status] ?? `เกิดข้อผิดพลาด (${status})`

let onUnauthorized = () => {}
export const setUnauthorizedHandler = fn => { onUnauthorized = fn }

export async function api(method, path, body) {
  let r
  try {
    r = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'settings-app' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw Object.assign(new Error(STATUS_TEXT[0]), { status: 0, data: null })
  }
  const data = await r.json().catch(() => null)
  if (r.status === 401 && path.startsWith('/api/')) {
    onUnauthorized()
    throw Object.assign(new Error('กรุณาเข้าสู่ระบบ'), { status: 401, silent: true })
  }
  if (!r.ok) throw Object.assign(new Error(data?.error || statusText(r.status)), { status: r.status, data })
  return data ?? {}
}

// The 428 answer of PATCH /api/settings and the old endpoints: show every Thai text the server
// sent in one dialog, then send again with their paths in `confirm`. null = the owner said no.
export async function confirmRisk(items) {
  const danger = items.length > 0
  const ok = await stackedDialog({
    title: items.length === 1 ? `${items[0].title}: ยืนยันก่อนบันทึก` : 'ยืนยันก่อนบันทึก',
    body: html`<div class="stack">${items.map(c => html`<div class="confirm-item"><b>${c.title}</b><p class="confirm-text">${c.text}</p></div>`)}</div>`,
    okLabel: 'ยืนยันและบันทึก',
    danger,
  })
  return !!ok
}

export async function withConfirm(method, path, body) {
  try {
    return await api(method, path, body)
  } catch (e) {
    if (e.status !== 428 || !Array.isArray(e.data?.confirm)) throw e
    if (!(await confirmRisk(e.data.confirm))) return null
    return api(method, path, { ...body, confirm: e.data.confirm.map(c => c.path) })
  }
}

// Actions (not settings) that cut off the connection in use answer 409 needsConfirm: rotate the
// Cloudflare address, turn Funnel off or switch it to a renamed machine. The server's own title
// is used, so a rename is never shown as "turn Funnel off" (audit D-12/D-13).
export async function withCutoffConfirm(method, path, body, fallbackTitle) {
  try {
    return await api(method, path, body)
  } catch (e) {
    if (!e.data?.needsConfirm) throw e
    if (!(await confirmDialog({ title: e.data.title ?? fallbackTitle, text: e.message, okLabel: 'ทำต่อ', danger: true }))) return null
    return api(method, path, { ...body, confirmCutoff: true })
  }
}
