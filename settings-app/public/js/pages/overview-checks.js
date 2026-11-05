// What the overview's "สิ่งที่ควรตรวจ" says about the settings files, the Claude account, the rooms
// and the connection for commands. Pure: no DOM work, so the renderer tests import it under Bun.
import { html } from '../core/html.js'
import { clock, timeLeft } from '../core/ui.js'
import { pageOfGroup } from '../forms/placement.js'

// Reconnecting takes seconds: only a connection that stays down is worth saying.
const CONNECT_GRACE_MS = 60_000

// The connection that brings /on, /off and /clear (lib/slash.ts). What is down is said along with what
// still works, and a state this code does not know is said too, never read as fine.
export function slashChecks(slash, now = Date.now()) {
  const w = []
  const g = slash?.gateway
  const still = 'ห้องที่เปิดอยู่ยังปิดเองเมื่อครบเวลา และกด "ปิดตอนนี้" ที่หน้าห้องได้'
  if (g?.state === 'safe') w.push(['info', 'โหมดทดสอบไม่เชื่อมต่อ Discord: คำสั่ง /on /off /clear /help จึงใช้ไม่ได้ในแอปตัวนี้'])
  else if (g?.state === 'no-token') w.push(['warn', 'ยังไม่มี token ของบอตบนเครื่องนี้ แอปจึงรับคำสั่ง /on /off /clear /help ไม่ได้ · ใส่ด้วย setup-token.cmd แล้วเปิดแอปใหม่'])
  else if (g?.state === 'stopped') w.push(['danger', `การเชื่อมต่อคำสั่งหยุดอยู่: ${g.reason ?? 'ไม่ทราบสาเหตุ'} · /on /off /clear /help ใช้ไม่ได้ตอนนี้ · ${still}`])
  else if (g?.state === 'connecting') { if (now - g.since > CONNECT_GRACE_MS) w.push(['warn', `การเชื่อมต่อคำสั่งล่ม แอปกำลังต่อใหม่ · /on /off /clear /help ใช้ไม่ได้ตอนนี้ · ${still}`]) }
  else if (g?.state !== 'ready') w.push(['warn', 'อ่านสถานะการเชื่อมต่อคำสั่งไม่ได้ จึงยังไม่รู้ว่า /on /off /clear /help ใช้ได้หรือไม่'])
  if (slash?.commands?.registered === false) w.push(['warn', `คำสั่ง /on /off /clear /help ยังไม่ถูกลงทะเบียนกับ Discord: ${slash.commands.error ?? 'ไม่ทราบสาเหตุ'} · คนในห้องจะยังไม่เห็นคำสั่งเหล่านี้`])
  return w
}

// What is open now and who it reads, and what a /on would open to everyone.
export function roomChecks(channels, now = Date.now()) {
  const w = []
  for (const c of channels) {
    if (!c.enabled) continue
    const close = html`<button class="btn sm" data-action="close-room" data-id="${c.id}">ปิดตอนนี้</button>`
    const left = c.openUntil > now ? `${timeLeft(c.openUntil, now)} (ถึง ${clock(c.openUntil)})` : ''
    if (left && !c.allowFrom.length) w.push(['danger', `ห้อง #${c.name} เปิดอยู่ ${left} และเปิดให้ทุกคน: ทุกข้อความของทุกคนในห้องไปถึง Claude บนคอมคุณและกินโควตา`, close])
    else if (left) w.push(['info', `ห้อง #${c.name} เปิดอยู่ ${left}: บอตอ่านทุกข้อความของคนที่ได้รับอนุญาต`, close])
    if (c.missing) w.push(['warn', `ห้อง ${c.id} ไม่มีในเซิร์ฟเวอร์แล้ว แต่ยังอยู่ในรายการ`, html`<button class="btn sm" data-action="delete-channel" data-id="${c.id}">ลบออก</button>`])
    else if (!left && !c.allowFrom.length) w.push(['warn', `ห้อง #${c.name} ตั้งให้ทุกคนในห้องใช้บอตได้: เมื่อเปิดด้วย /on ทุกข้อความของทุกคนจะไปถึง Claude บนคอมคุณ`, html`<button class="btn sm" data-action="edit-channel" data-id="${c.id}">แก้ไข</button>`])
  }
  return w
}

// The answer of GET /api/claude-account as a [kind, text] notice: null only when the account is
// known to be fine. A check that could not be made is said as such, never read as fine.
export function accountWarning(a, error) {
  if (!a) return ['warn', `ตรวจบัญชี Claude ของบอตไม่ได้: ${error || 'ไม่ทราบสาเหตุ'} · ยังไม่รู้ว่าบอตจะเริ่มได้หรือไม่`]
  if (!a.installed) return ['warn', 'ไม่พบคำสั่ง claude บนเครื่องนี้: บอตเริ่มไม่ได้จนกว่าจะติดตั้ง Claude Code']
  if (!a.readable) return ['warn', 'อ่านผลจาก claude auth status ไม่ออก: Claude Code อาจเก่าหรือใหม่กว่าที่แอปรู้จัก ยังไม่รู้ว่าบอตจะเริ่มได้หรือไม่']
  if (!a.loggedIn) return ['warn', html`Claude Code ยังไม่ได้ login: เปิด <span class="mono">start-bot.cmd</span> บนเครื่องนี้หนึ่งครั้งเพื่อ login`]
  if (!a.subscription) return ['danger', html`บัญชี Claude ใช้วิธี <span class="mono">${a.authMethod || '?'}</span> ไม่ใช่ subscription: บอตจะไม่เริ่ม เพราะแบบอื่นคิดเงินต่อ token`]
  return null
}

// An internal setting has no field on the page: it is edited in the file that stores it.
const FILE = { config: 'bot.config.json', access: 'access.json ของ plugin' }
const filesOf = list => [...new Set(list.map(l => FILE[l.meta.store] ?? FILE.config))].join(' หรือ ')
const named = list => list.map(l => `${l.meta.title} (${l.meta.at ?? l.path})`).join(', ')
// Set by the app itself when Funnel opens, so differing from the default says nothing to review.
const SET_BY_APP = new Set(['remote.oauthBaseUrl'])

export function settingsChecks(store) {
  const w = []
  // The settings could not be read at all, or a value belongs to no setting.
  const fileBad = store.fileInvalid()
  if (fileBad.length) w.push(['danger', `อ่านไฟล์ตั้งค่าบางส่วนไม่ได้: ${fileBad.map(i => i.message).join(' · ')}`])
  const bad = store.leaves().filter(l => store.invalidOf(l.path))
  const badField = bad.filter(l => !l.meta.internal)
  const badInternal = bad.filter(l => l.meta.internal)
  if (badField.length) w.push(['warn', `ค่าในไฟล์ตั้งค่าไม่ถูกต้อง ${badField.length} ค่า แอปใช้ค่าเริ่มต้นแทน: ${badField.map(l => l.meta.title).join(', ')}`, html`<a class="btn sm" href="#/${pageOfGroup(badField[0].group)}">ดู</a>`])
  if (badInternal.length) w.push(['warn', `ค่าในไฟล์ตั้งค่าไม่ถูกต้อง ${badInternal.length} ค่า แอปใช้ค่าเริ่มต้นแทน: ${named(badInternal)} · แก้ได้ใน ${filesOf(badInternal)} บนคอม`])
  // A value someone set before the field left the page, or by hand, still applies: say so. A
  // locked one is the app's own record (the workspaces, the port), not a choice to review.
  const changed = store.leaves().filter(l => l.meta.internal && !l.meta.locked && !SET_BY_APP.has(l.path) && !store.invalidOf(l.path) && !store.isDefault(l.path))
  if (changed.length) w.push(['info', `ค่าที่ไม่ได้แสดงบนเว็บ ${changed.length} ค่าถูกตั้งต่างจากค่าเริ่มต้น และยังมีผลอยู่: ${named(changed)} · แก้ได้ใน ${filesOf(changed)} บนคอม`])
  return w
}
