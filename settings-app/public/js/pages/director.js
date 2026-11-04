import { $, frag, html } from '../core/html.js'
import { icon } from '../core/icons.js'
import { api } from '../core/api.js'
import { loading, notice, toast } from '../core/ui.js'
import { ACTIONS } from '../core/state.js'
import { settingsStore as store } from '../forms/store.js'
import { renderGroup } from '../forms/render.js'

// ROADMAP 2.3: the director's settings (schema group `director`, ADR-003 §7) and the memory
// repository's clone in the workspace in use (GET /api/memory, POST /api/memory/setup, ROADMAP 2.2).
export function render() {
  return html`${renderGroup(store, 'director')}
    <div class="card"><div class="card-head"><h2>repo memory ใน workspace ที่ใช้อยู่</h2></div>
    <div class="card-body" id="memory-body">${loading()}</div></div>`
}

function view(m) {
  const state = m.ready ? notice('ok', html`พร้อม: บอตใช้ git และ gh ได้ใน <span class="mono">${m.dir}</span> เท่านั้น`)
    : m.cloned ? notice('warn', 'มี clone แล้ว แต่ยังไม่ได้เตรียมกับ repo นี้ หรือ .git/config ของมันเปลี่ยนไป: guard จึงยังไม่ยอมให้ push หรือสร้าง Issue · กดเตรียมอีกครั้ง')
      : notice('info', 'ยังไม่ได้ clone: กดเตรียมเพื่อ clone ลงในโฟลเดอร์ของ workspace ที่ใช้อยู่')
  return frag(html`${state}
    ${m.safe ? notice('info', 'โหมดทดสอบ: ใช้ bare repo ในโฟลเดอร์ข้อมูลของสำเนานี้ ไม่ใช่ GitHub') : ''}
    ${m.token === false ? notice('warn', html`ยังไม่มี token ของ repo memory: ดับเบิลคลิก <span class="mono">setup-memory-token.cmd</span> บนคอมที่รันบอต แล้วรีสตาร์ตบอต (บอตได้ token ตอนเริ่มเท่านั้น)`) : ''}
    <div class="row"><div class="main-text grow"><div class="title">repo</div><div class="sub mono">${m.repo}</div></div></div>
    <div class="row"><div class="main-text grow"><div class="title">workspace</div><div class="sub mono">${m.workspace} · ${m.dir || 'โฟลเดอร์ไม่ถูกต้อง'}</div></div></div>
    <div class="row"><span class="grow hint">บอตจะใช้คำสั่งเหล่านี้ได้เมื่อ owner เพิ่มกฎสิทธิ์ที่หน้า สิทธิ์ ด้วย (ถามหรืออนุญาต): <span class="mono">Bash(gh issue:*)</span>, <span class="mono">Bash(git add:*)</span>, <span class="mono">Bash(git commit:*)</span>, <span class="mono">Bash(git push)</span></span>
      <button class="btn primary" data-action="memory-setup">${icon('refresh')}เตรียม repo memory</button></div>`)
}

export async function mount() {
  if (!$('#memory-body')) return
  let m = null
  let err = ''
  try { m = await api('GET', '/api/memory') } catch (e) { err = e.message }
  const body = $('#memory-body')
  if (body) body.innerHTML = m ? view(m) : frag(notice('warn', `อ่านสถานะ repo memory ไม่ได้: ${err}`))
}

Object.assign(ACTIONS, {
  async 'memory-setup'(el) {
    el.disabled = true
    try {
      const r = await api('POST', '/api/memory/setup')
      toast(r.ready ? 'เตรียม repo memory แล้ว' : 'clone แล้ว แต่ยังไม่พร้อม', r.ready ? 'ok' : '')
    } finally {
      await mount()
    }
  },
})
