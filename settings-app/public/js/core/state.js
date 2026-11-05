// The page's shared state: the last GET /api/state (S), who is signed in (ME), the router and
// the action registries the pages fill in. The shell (main.js) sets the render function.
import { api } from './api.js'

export const app = { S: null, ME: null, logsTab: 'audit', logFilter: '', devlogLevel: 'info', devlogFilter: '' }

// data-action="name" (click / Enter) and data-change="name" (change / input) handlers.
export const ACTIONS = {}
export const CHANGES = {}

// `lead`: what the page does and when to come here, the first thing on the page.
export const NAV = [
  { id: 'overview', label: 'ภาพรวม', icon: 'home', lead: 'ดูสถานะของบอตและสิ่งที่ควรตรวจในที่เดียว มาหน้านี้ก่อนเมื่อสงสัยว่าบอตทำงานปกติหรือไม่' },
  { id: 'bot', label: 'บอต', icon: 'bot', lead: 'เลือกโมเดล ระดับความคิด และวิธีขออนุญาตของบอต มาแก้เมื่ออยากให้บอตคิดดีขึ้น ประหยัดโควตาขึ้น หรือถามก่อนทำต่างจากเดิม' },
  { id: 'workspaces', label: 'Workspace', icon: 'folder', lead: 'Workspace คือโฟลเดอร์ที่บอตใช้ทำงาน แต่ละโฟลเดอร์มีคำสั่งประจำและสิทธิ์ของตัวเอง มาหน้านี้เมื่อจะเริ่มงานเรื่องใหม่หรือสลับบอตไปทำงานอีกเรื่อง' },
  { id: 'usage', label: 'การใช้งาน', icon: 'clock', lead: 'ดูว่าบอตตอบกี่ครั้งและใช้ token ไปเท่าไรในแต่ละวัน มาดูเมื่ออยากรู้ว่าโควตาหมดไปกับอะไร' },
  { id: 'people', label: 'ผู้ใช้', icon: 'users', badge: () => app.S?.pending.length ?? 0, lead: 'กำหนดว่าใครคุยกับบอตได้และมีบทบาทอะไร มาหน้านี้เมื่อเพิ่มคน เปลี่ยนบทบาท หรือมีคำขอจับคู่รออยู่' },
  { id: 'channels', label: 'ห้อง', icon: 'hash', lead: 'ดูว่าบอตใช้ห้องไหนได้ ใครใช้ได้ และห้องไหนเปิดอยู่ · เปิดหรือปิดห้องด้วยคำสั่ง /on และ /off ในห้องนั้น มาหน้านี้เมื่อเพิ่มห้อง เปลี่ยนคน หรือต้องปิดห้องที่ยังเปิดอยู่' },
  { id: 'permissions', label: 'สิทธิ์', icon: 'shield', lead: 'กำหนดว่าบอตทำอะไรบนคอมได้เอง อะไรต้องถามก่อน และอะไรห้ามทำ มาแก้เมื่อบอตติดสิทธิ์จนทำงานไม่ได้ หรืออยากให้เข้มขึ้น' },
  { id: 'access', label: 'การเข้าถึง', icon: 'globe', lead: 'ตั้งทางเข้าแอปจากนอกบ้าน การแจ้งเตือนทาง DM และดูอุปกรณ์ที่เข้าสู่ระบบอยู่ มาแก้เมื่อจะใช้แอปจากข้างนอก หรือเห็นอุปกรณ์ที่ไม่รู้จัก' },
  { id: 'logs', label: 'บันทึก', icon: 'list', lead: 'ดูย้อนหลังว่าเกิดอะไรขึ้น · บอตใช้เครื่องมือ: บอตทำอะไรบนคอม ใช้ตอนตรวจงานของบอต · การแก้ไขในแอป: ใครแก้ค่าอะไร ใช้ตอนหาว่าค่าเปลี่ยนเพราะใคร · devlog ของแอป: การทำงานของแอปเอง ใช้ตอนแอปดับหรือทำงานผิด' },
  // The director's pages, one entry each, under a heading (`section`).
  { id: 'director', label: 'ตั้งค่า director', icon: 'message', section: 'Director', lead: 'Director คือบอตตัวหลักที่แจกงานให้ worker ส่วน repo memory คือ repo บน GitHub ที่เก็บคิวงานและรายงานของทุกคน ตั้งครั้งเดียวตอนเริ่มใช้ หรือเมื่อเปลี่ยน repo' },
  { id: 'workers', label: 'Workers', icon: 'device', lead: 'Worker คือคนที่รับงานจาก director ผ่าน Issue ใน repo memory แล้วทำบนเครื่องตัวเอง มาเพิ่มชื่อเมื่อมีคนใหม่มารับงาน' },
]
export const route = () => {
  const r = location.hash.replace(/^#\/?/, '')
  return NAV.some(n => n.id === r) ? r : 'overview'
}

let render = () => {}
export const setRender = fn => { render = fn }
export const renderApp = () => render()

export async function reload() {
  app.S = await api('GET', '/api/state')
  app.ME = app.S.me
  renderApp()
}

export const userOf = id => app.S.users.find(u => u.id === id)
export const nameOf = id => userOf(id)?.name || app.S.pending.find(p => p.senderId === id)?.name || id
export const channelName = id => app.S.channels.find(c => c.id === id)?.name ?? id
export const isListening = c => !!(c.activeUntil && c.activeUntil > Date.now())
export const isOpen = c => !!(c.openUntil && c.openUntil > Date.now())

export function botStatus(st = app.S?.status) {
  if (st?.running && st?.serverUp) return { cls: 'on', text: 'ออนไลน์' }
  if (st?.running) return { cls: 'mid', text: 'กำลังเริ่ม' }
  return { cls: 'off', text: 'ออฟไลน์' }
}
