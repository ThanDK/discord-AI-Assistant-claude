// The devlog tab's content (GET /api/devlog): the debug window, how full today's file is, and the
// lines. Every value goes through html``, which escapes it, like the other log views. Pure: no
// DOM work, so the renderer tests import it under Bun.
import { html } from '../core/html.js'
import { ago, empty, fullTime, notice } from '../core/ui.js'

export const LEVEL_TABS = [['debug', 'ทุกระดับ'], ['info', 'info ขึ้นไป'], ['warn', 'warn ขึ้นไป'], ['error', 'error']]
const LEVEL_CLASS = { debug: '', info: 'dev', warn: 'warn', error: 'danger' }
const COMMON = new Set(['time', 'level', 'event', 'actor', 'door', 'ms', 'result'])
const ACTOR = { local: 'บนคอมนี้', system: 'ระบบ' }
const DOOR = { local: 'คอมนี้', funnel: 'Funnel', cloudflare: 'Cloudflare', 'local port': 'พอร์ตบนคอม' }
const mb = n => `${(Number(n) / 1048576).toFixed(1)} MB`

// What is left after the common columns, as `key=value` (objects as JSON).
export function details(row) {
  return Object.entries(row).filter(([k]) => !COMMON.has(k))
    .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' · ')
}

export function devlogView(r) {
  const d = r?.debug ?? {}
  const f = r?.file ?? {}
  const rows = Array.isArray(r?.rows) ? r.rows : []
  const state = d.on
    ? notice('warn', html`โหมด debug เปิดอยู่ ถึง <b>${fullTime(d.until)}</b> แล้วปิดเอง · บันทึกทุก request, การเรียก Discord และสคริปต์ (ไม่บันทึก token, cookie, key หรือข้อความ Discord)`)
    : notice('info', html`โหมด debug ปิดอยู่: บันทึกเฉพาะ info, warn, error (เริ่ม/หยุด, แอปล้ม, ผล login, การแก้ค่า) · เปิดได้ที่หน้า <b>ระบบ → บันทึกของแอป (devlog)</b> บนคอมที่รันบอตเท่านั้น ปิดเองหลัง ${d.hours ?? '?'} ชั่วโมง`)
  const size = html`<p class="hint">ไฟล์วันนี้ ${f.file ?? '-'}: ${mb(f.bytes ?? 0)} จาก ${mb(f.maxBytes ?? 0)} ต่อวัน${f.capped ? ' · เต็มแล้ว (หยุดบันทึก debug/info ของวันนี้)' : ''}${f.dropped ? ` · ทิ้งไป ${Number(f.dropped).toLocaleString('th-TH')} บรรทัด` : ''}${f.writeErrors ? ` · เขียนไม่สำเร็จ ${f.writeErrors} ครั้ง` : ''} · เก็บ ${f.retentionDays ?? '?'} วัน</p>`
  if (!rows.length) return html`${state}${size}${empty('ไม่มีบรรทัดที่ตรงกับตัวกรอง')}`
  return html`${state}${size}<div class="table-wrap"><table class="table">
    <tr><th>เวลา</th><th>ระดับ</th><th>เหตุการณ์</th><th>ผล</th><th>โดย / ทางเข้า</th><th>ms</th><th>รายละเอียด</th></tr>
    ${rows.map(x => html`<tr><td class="when" title="${fullTime(x.time)}">${ago(x.time)}</td>
      <td><span class="badge ${LEVEL_CLASS[x.level] ?? ''}">${x.level}</span></td>
      <td class="mono">${x.event}</td><td class="mono">${x.result ?? ''}</td>
      <td>${x.actor ? ACTOR[x.actor] ?? x.actor : ''}${x.door ? html` <span class="hint">${DOOR[x.door] ?? x.door}</span>` : ''}</td>
      <td class="when">${x.ms ?? ''}</td><td class="mono">${details(x)}</td></tr>`)}
  </table></div>`
}
