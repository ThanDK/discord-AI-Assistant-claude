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
    <div class="card"><div class="card-head"><h2>เตรียม repo memory</h2></div>
    <div class="card-body" id="memory-body">${loading()}</div></div>`
}

function view(m) {
  const state = m.ready ? notice('ok', html`พร้อม: บอตใช้ git และ gh ได้ใน <span class="mono">${m.dir}</span> เท่านั้น`)
    : m.cloned ? notice('warn', 'มี clone แล้ว แต่ยังไม่ได้เตรียมกับ repo นี้ หรือ .git/config ของมันเปลี่ยนไป: ด่านตรวจของแอปจึงยังไม่ยอมให้ push หรือสร้าง Issue · กดเตรียมอีกครั้ง')
      : notice('info', 'ยังไม่ได้ clone: ทำตามขั้นตอนด้านล่าง')
  // The token comes first: preparing refuses without it (lib/memory.ts setupMemory). The restart
  // comes last and only once: the bot gets both the token and the new rules when it starts.
  return frag(html`${state}
    ${m.safe ? notice('info', 'โหมดทดสอบ: ใช้ bare repo ในโฟลเดอร์ข้อมูลของสำเนานี้ ไม่ใช่ GitHub') : ''}
    ${m.token === false ? notice('warn', 'ยังไม่มี token ของ repo memory: ทำขั้นที่ 2 ก่อน') : ''}
    ${m.ready ? '' : html`<ol class="steps">
      <li>สร้าง repo <span class="mono">${m.repo}</span> บน GitHub จากแม่แบบในโฟลเดอร์ <span class="mono">worker-kit/memory-repo</span></li>
      <li>บนคอมที่รันบอต ดับเบิลคลิก <span class="mono">setup-memory-token.cmd</span> เพื่อใส่ token ที่ใช้ได้เฉพาะ repo นี้</li>
      <li>กด "เตรียม repo memory" ด้านล่าง แอปจะ clone repo ลงในโฟลเดอร์ของ workspace ที่ใช้อยู่</li>
      <li>ที่หน้า <a href="#/permissions">สิทธิ์</a> เพิ่มกฎถามก่อนหรืออนุญาต บอตจึงจะใช้ git และ gh ใน repo นี้ได้: <span class="mono">Bash(gh issue:*)</span>, <span class="mono">Bash(git add:*)</span>, <span class="mono">Bash(git commit:*)</span>, <span class="mono">Bash(git push)</span></li>
      <li>รีสตาร์ตบอตหนึ่งครั้งเมื่อทำครบแล้ว บอตได้ token และกฎใหม่ตอนเริ่มเท่านั้น</li>
    </ol>`}
    <div class="row wrap"><div class="main-text grow"><div class="title">workspace ที่ใช้อยู่</div><div class="sub mono">${m.workspace} · ${m.dir || 'โฟลเดอร์ไม่ถูกต้อง'}</div></div>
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
