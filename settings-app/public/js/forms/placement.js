// Where each settings group is shown, and what a save tells the owner. Pure: tested under Bun.

// The page that shows each group with a field. A new group needs a line here and its page has to
// render it: renderer.test.ts fails until both are there. Groups of only internal settings have
// no page.
export const PAGE_OF_GROUP = {
  bot: 'bot',
  access: 'people',
  triggers: 'channels',
  remote: 'access',
  notify: 'access',
  devlog: 'logs',
  director: 'director',
  workers: 'workers',
}
export const pageOfGroup = id => PAGE_OF_GROUP[id]

// The toast after PATCH /api/settings, from what the server says happened (audit R-44, R-45):
// no restart promise for a stopped bot, no DM promise when none will be sent.
export function saveMessage(r, { running = false, remoteEnabled = false } = {}) {
  const applied = r.applied ?? []
  if (!applied.length) return 'ไม่มีค่าที่เปลี่ยน'
  const restart = r.restart ?? []
  const fx = r.effects ?? {}
  const parts = ['บันทึกแล้ว']
  const dm = fx.willNotify ? ' · ลิงก์จะส่งทาง DM' : ''
  if (fx.tunnel === 'starting') parts.push(`กำลังเปิดทางเข้า Cloudflare${dm}`)
  else if (fx.tunnel === 'stopped') parts.push('ปิดทางเข้า Cloudflare แล้ว')
  else if (fx.tunnel === 'rotating') parts.push(`กำลังสร้างที่อยู่ Cloudflare ใหม่${dm}`)
  else if (applied.some(a => a.path === 'remote.emails') && !remoteEnabled) parts.push('ด่านอีเมลจะใช้เมื่อเปิด "เข้าถึงจากทุกที่"')
  if (restart.includes('bot')) parts.push(running ? 'รีสตาร์ตบอตเพื่อให้มีผล' : 'มีผลเมื่อเปิดบอตครั้งถัดไป')
  if (restart.includes('app')) parts.push('มีผลเมื่อเปิดแอปตั้งค่าใหม่')
  if (restart.length && restart.every(x => x === 'live')) parts.push('มีผลทันที')
  return parts.join(' · ')
}
