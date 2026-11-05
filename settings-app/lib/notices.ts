// The texts of the DMs the app sends owners on its own, and which of them the switches control.
// Pure, so tests can check every case. Each text is written once, here: lib/system-dm.ts recognises
// them from these same templates, so what is sent and what is later cleaned up cannot drift apart.
// A notice never carries a login token: it would sit in Discord DMs, which the bot can read, for
// nothing (audit E-5). The page signs in through Discord, or mints a DM link when an owner asks.

export type NoticeKind = 'online' | 'offline' | 'paired' | 'url'
// Where an owner can open the app from outside: the Funnel address (Login with Discord) or the
// Cloudflare tunnel (DM link on request). null = only on this PC.
export type Door = { url: string; via: 'funnel' | 'cloudflare' } | null

export const HOW = {
  funnel: 'แล้วกด "เข้าสู่ระบบด้วย Discord"',
  cloudflare: 'แล้วเปิด "หรือขอลิงก์เข้าสู่ระบบทาง DM" และใส่ชื่อ Discord ของคุณ',
}

export const TEXT = {
  appAnywhere: '⚙️ เข้าแอปตั้งค่าจากที่ไหนก็ได้: <{url}> {how}',
  appLocal: '⚙️ เข้าแอปตั้งค่าได้บนคอมที่รันบอต (ดับเบิลคลิก settings.cmd)',
  online: '🟢 บอตออนไลน์แล้ว · {model} · effort {effort} · โหมด {mode}\n{app}',
  // hooks/notify.ts, when the settings app is not there to send the one above.
  onlinePlain: '🟢 บอตออนไลน์แล้ว (แอปตั้งค่าไม่ได้เปิดอยู่ ดับเบิลคลิก settings.cmd บนคอมเพื่อเปิด)',
  offline: '🔴 บอตออฟไลน์แล้ว',
  paired: '👑 คุณเป็น owner ของบอตนี้แล้ว\n{app}',
  url: '🌐 แอปตั้งค่ามีที่อยู่ใหม่ (ที่อยู่เดิมใช้ไม่ได้แล้ว)\n{app}',
  login: '🔐 มีคำขอเข้าสู่ระบบแอปตั้งค่าบอต {from}\nกดเพื่อเข้าสู่ระบบ (ใช้ได้ครั้งเดียว ภายใน {minutes} นาที): <{link}>\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร ลิงก์จะหมดอายุเอง',
}

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, k) => String(values[k]))

// The one rule for the switches (docs/ADR-004): an owner who turned one off gets no such DM, on any
// path. server.ts and hooks/notify.ts both ask here. "paired" has no switch: it goes once, to the
// first owner, and says what just happened to them.
export const noticeAllowed = (kind: NoticeKind, notify: Partial<Record<'online' | 'offline' | 'url', boolean>>): boolean =>
  kind === 'paired' || notify[kind] !== false

// The confirmation before approving a pairing (audit R-4). Everyone on the DM allowlist receives
// the plugin's Allow/Deny buttons for tool use, so approving a pairing also makes that person an
// approver whenever the approval mode asks; the owner must see that, with who it really is.
export function pairingConfirm(p: { senderId: string; name: string | null; username: string | null }, permissionMode: string): { title: string; text: string; danger: boolean } {
  const who = `${p.name ?? 'ไม่ทราบชื่อ'}${p.username ? ` (@${p.username})` : ''} · ID ${p.senderId}`
  const asks = permissionMode !== 'dontAsk'
  return {
    title: 'อนุมัติการจับคู่?',
    text: `${who} จะคุยกับบอตทาง DM ได้ (บทบาท viewer) · ` +
      (asks ? `โหมดอนุมัติตอนนี้คือ ${permissionMode}: คนนี้จะได้ปุ่มอนุญาต/ปฏิเสธการใช้เครื่องมือของบอตเหมือน owner · `
        : 'โหมดอนุมัติตอนนี้คือ dontAsk จึงไม่มีปุ่มอนุมัติส่งไป แต่ถ้าเปลี่ยนโหมดภายหลัง คนนี้จะได้ปุ่มเหมือน owner · ') +
      'อนุมัติเฉพาะเมื่อเจ้าตัวแจ้งรหัสนี้กับคุณผ่านช่องทางอื่น ไม่ใช่จากข้อความในห้อง',
    danger: asks,
  }
}

export function noticeText(kind: NoticeKind, bot: { model: string; effort: string; permissionMode: string }, door: Door): string {
  // <...> also stops Discord from previewing the URL (lib/discord.ts sendDM).
  const app = door ? fill(TEXT.appAnywhere, { url: door.url, how: HOW[door.via] }) : TEXT.appLocal
  return {
    online: fill(TEXT.online, { model: bot.model, effort: bot.effort, mode: bot.permissionMode, app }),
    offline: TEXT.offline,
    paired: fill(TEXT.paired, { app }),
    url: fill(TEXT.url, { app }),
  }[kind]
}

// The one-time link an owner asked for. `from`: where the request came from, as the DM says it.
export const loginFrom = (local: boolean, ip: string) => (local ? 'จากคอมที่รันบอต' : `จาก IP ${ip}`)
export const loginLinkText = (from: string, minutes: number, link: string) => fill(TEXT.login, { from, minutes, link })
