// The texts of the DMs the app sends owners on its own. Pure, so tests can check every case.
// A notice never carries a login token: it would sit in Discord DMs, which the bot can read, for
// nothing (audit E-5). The page signs in through Discord, or mints a DM link when an owner asks.

export type NoticeKind = 'online' | 'offline' | 'paired' | 'url'
// Where an owner can open the app from outside: the Funnel address (Login with Discord) or the
// Cloudflare tunnel (DM link on request). null = only on this PC.
export type Door = { url: string; via: 'funnel' | 'cloudflare' } | null

const HOW = {
  funnel: 'แล้วกด "เข้าสู่ระบบด้วย Discord"',
  cloudflare: 'แล้วเปิด "หรือขอลิงก์เข้าสู่ระบบทาง DM" และใส่ชื่อ Discord ของคุณ',
}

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
  const app = door ? `⚙️ เข้าแอปตั้งค่าจากที่ไหนก็ได้: <${door.url}> ${HOW[door.via]}` : '⚙️ เข้าแอปตั้งค่าได้บนคอมที่รันบอต (ดับเบิลคลิก settings.cmd)'
  return {
    online: `🟢 บอตออนไลน์แล้ว · ${bot.model} · effort ${bot.effort} · โหมด ${bot.permissionMode}\n${app}`,
    offline: '🔴 บอตออฟไลน์แล้ว',
    paired: `👑 คุณเป็น owner ของบอตนี้แล้ว\n${app}`,
    url: `🌐 แอปตั้งค่ามีที่อยู่ใหม่ (ที่อยู่เดิมใช้ไม่ได้แล้ว)\n${app}`,
  }[kind]
}
