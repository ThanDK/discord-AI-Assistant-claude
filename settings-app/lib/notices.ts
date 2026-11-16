// The messages the app sends on its own, and which of them the switches control. Pure, so tests can
// check every case. Each text is written once, here: lib/system-dm.ts recognises them from these same
// templates, so what is sent and what is later cleaned up cannot drift apart.
// A notice never carries a login token: it would sit in Discord DMs, which the bot can read, for
// nothing (audit E-5). The page signs in through Discord, or mints a DM link when an owner asks.

export type NoticeKind = 'online' | 'offline' | 'paired' | 'url' | 'request'
// Where an owner can open the app from outside: the Funnel address (Login with Discord) or the
// Cloudflare tunnel (DM link on request). null = only on this PC.
export type Door = { url: string; via: 'funnel' | 'cloudflare' } | null

export const HOW = {
  funnel: 'แล้วกด "เข้าสู่ระบบด้วย Discord"',
  cloudflare: 'แล้วเปิด "หรือขอลิงก์เข้าสู่ระบบทาง DM" และใส่ชื่อ Discord ของคุณ',
}

// One look for everything the app says on Discord: an embed with a colour by kind, a short title, the
// time and a fixed footer. `content` says the gist in one line with no URL, for phones and for people
// who switched embeds off. Discord previews URLs in the text of a message, not those in an embed, so
// an address in the card is not fetched.
export type Field = { name: string; value: string }
export type CardMessage = {
  content: string
  embeds: [{ title: string; description?: string; fields?: Field[]; color: number; timestamp: string; footer: { text: string } }]
  allowed_mentions: { parse: string[] }
}
export const COLOR = { good: 0x57f287, off: 0xed4245, info: 0x5865f2, warn: 0xfee75c }
// lib/system-dm.ts knows a notice by its footer, word for word: each kind has its own.
export const FOOTER = {
  online: 'แจ้งเตือนอัตโนมัติ · บอตออนไลน์',
  offline: 'แจ้งเตือนอัตโนมัติ · บอตออฟไลน์',
  url: 'แจ้งเตือนอัตโนมัติ · ที่อยู่แอปตั้งค่า',
  paired: 'แจ้งเตือนอัตโนมัติ · owner ใหม่',
  request: 'แจ้งเตือนอัตโนมัติ · คำขอคุยกับบอต',
  room: 'สถานะห้อง',
  command: 'คำตอบคำสั่ง',
  help: 'วิธีใช้คำสั่ง',
  // Posted once in a room the owner added to the rooms /progress-record reads (lib/progress-rooms.ts).
  progress: 'บันทึกความคืบหน้า',
}

export function card(o: { content: string; title: string; description?: string; fields?: Field[]; color: keyof typeof COLOR; footer: keyof typeof FOOTER; now: number }): CardMessage {
  return {
    content: o.content,
    embeds: [{
      title: o.title,
      ...(o.description ? { description: o.description } : {}),
      ...(o.fields?.length ? { fields: o.fields } : {}),
      color: COLOR[o.color],
      timestamp: new Date(o.now).toISOString(),
      footer: { text: FOOTER[o.footer] },
    }],
    allowed_mentions: { parse: [] },
  }
}

// The line each notice opens with: its title, and all of it that shows with embeds off.
export const NOTICE: Record<NoticeKind, { content: string; color: keyof typeof COLOR }> = {
  online: { content: '🟢 บอตออนไลน์แล้ว', color: 'good' },
  offline: { content: '🔴 บอตออฟไลน์แล้ว', color: 'off' },
  url: { content: '🌐 แอปตั้งค่ามีที่อยู่ใหม่', color: 'info' },
  request: { content: '📨 มีคนขอคุยกับบอต', color: 'info' },
  paired: { content: '👑 คุณเป็น owner ของบอตนี้แล้ว', color: 'info' },
}

const notice = (kind: NoticeKind, now: number, body: { description?: string; fields?: Field[] } = {}) =>
  card({ content: NOTICE[kind].content, title: NOTICE[kind].content, color: NOTICE[kind].color, footer: kind, now, ...body })

// hooks/notify.ts sends these two when the settings app is not there to send noticeCard.
export const offlineCard = (now: number) => notice('offline', now)
export const onlineFallbackCard = (now: number) => notice('online', now, { description: 'แอปตั้งค่าไม่ได้เปิดอยู่ ดับเบิลคลิก settings.cmd บนคอมเพื่อเปิด' })

// detail: for a request to talk to the bot, who is asking, as Discord names them.
// The online card names the effort only when the settings set one: with none ('', the default since ADR-022 S3) the
// bot starts without --effort and Claude Code chooses, so the card says the model and the mode alone. A card is told
// apart by its footer and its line of text (lib/system-dm.ts judgeCard), never by this description.
export function noticeCard(kind: NoticeKind, bot: { model: string; effort: string; permissionMode: string }, door: Door, now: number, detail?: string): CardMessage {
  if (kind === 'offline') return offlineCard(now)
  const way = { name: '⚙️ เข้าแอปตั้งค่า', value: door ? `${door.url}\n${HOW[door.via]}` : 'บนคอมที่รันบอต (ดับเบิลคลิก settings.cmd)' }
  if (kind === 'online') return notice(kind, now, { description: bot.effort ? `${bot.model} · effort ${bot.effort} · โหมด ${bot.permissionMode}` : `${bot.model} · โหมด ${bot.permissionMode}`, fields: [way] })
  if (kind === 'url') return notice(kind, now, { description: 'ที่อยู่เดิมใช้ไม่ได้แล้ว', fields: [way] })
  if (kind === 'request') return notice(kind, now, { description: `${detail ?? 'ไม่ทราบชื่อ'}\nอนุมัติหรือปฏิเสธที่หน้า "ผู้ใช้" · อนุมัติเฉพาะเมื่อเจ้าตัวแจ้งรหัสกับคุณผ่านช่องทางอื่น`, fields: [way] })
  return notice(kind, now, { fields: [way] })
}

// The plain forms sent before the cards: DMs still hold them, and lib/system-dm.ts recognises them from
// here. The login link is plain on purpose, also today (lib/discord.ts sendDM).
export const TEXT = {
  appAnywhere: '⚙️ เข้าแอปตั้งค่าจากที่ไหนก็ได้: <{url}> {how}',
  appLocal: '⚙️ เข้าแอปตั้งค่าได้บนคอมที่รันบอต (ดับเบิลคลิก settings.cmd)',
  online: '🟢 บอตออนไลน์แล้ว · {model} · effort {effort} · โหมด {mode}\n{app}',
  onlinePlain: '🟢 บอตออนไลน์แล้ว (แอปตั้งค่าไม่ได้เปิดอยู่ ดับเบิลคลิก settings.cmd บนคอมเพื่อเปิด)',
  offline: '🔴 บอตออฟไลน์แล้ว',
  url: '🌐 แอปตั้งค่ามีที่อยู่ใหม่ (ที่อยู่เดิมใช้ไม่ได้แล้ว)\n{app}',
  login: '🔐 มีคำขอเข้าสู่ระบบแอปตั้งค่าบอต {from}\nกดเพื่อเข้าสู่ระบบ (ใช้ได้ครั้งเดียว ภายใน {minutes} นาที): <{link}>\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร ลิงก์จะหมดอายุเอง',
}

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, k) => String(values[k]))

// The one rule for the switches (docs/ADR-004): an owner who turned one off gets no such DM, on any
// path. server.ts and hooks/notify.ts both ask here. "paired" has no switch: it goes once, to the
// first owner, and says what just happened to them. "request" has none either: someone is waiting
// for an owner's answer, and it is held to a few an hour where it is sent (lib/pairing.ts).
export const noticeAllowed = (kind: NoticeKind, notify: Partial<Record<'online' | 'offline' | 'url', boolean>>): boolean =>
  kind === 'paired' || kind === 'request' || notify[kind] !== false

// The second half of that rule: per owner (the creator, 2026-11-10: each owner wants different notices).
// An owner's own switch only ever takes a notice away from that owner: the switch for everyone is asked
// first, and off there means nobody gets it. Only "off" is kept for a person, so an owner who never
// touched their switches gets everything the switches for everyone allow. "paired" has no switch.
export const PERSONAL_KINDS = ['online', 'offline', 'url', 'request'] as const
export type PersonalKind = (typeof PERSONAL_KINDS)[number]
export type NotifyFor = Record<string, Partial<Record<PersonalKind, boolean>>>
export function noticeRecipients(kind: NoticeKind, owners: readonly string[], notify: Partial<Record<'online' | 'offline' | 'url', boolean>>, notifyFor: NotifyFor | undefined): string[] {
  if (!noticeAllowed(kind, notify)) return []
  if (kind === 'paired') return [...owners]
  return owners.filter(id => !(notifyFor && Object.hasOwn(notifyFor, id) && notifyFor[id][kind] === false))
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

// The one-time link an owner asked for. `from`: where the request came from, as the DM says it.
export const loginFrom = (local: boolean, ip: string) => (local ? 'จากคอมที่รันบอต' : `จาก IP ${ip}`)
export const loginLinkText = (from: string, minutes: number, link: string) => fill(TEXT.login, { from, minutes, link })

// What a person who asks to talk to the bot hears, and what the owners hear about it (lib/pairing.ts).
// The code is in the line of text too, for someone who switched embeds off. lib/system-dm.ts knows
// these by the footer and by PAIR_LINE, and takes them down after an hour like the plugin's own lines.
export const PAIR = {
  request: '📨 รับคำขอคุยกับบอตแล้ว รอเจ้าของอนุมัติ',
  again: '⏳ คำขอของคุณยังรอเจ้าของอนุมัติ',
  approved: '✅ เจ้าของบอตอนุมัติแล้ว',
  room: '💬 บัญชีนี้ใช้บอตได้ในห้อง ไม่ใช่ทาง DM',
}
export const PAIR_LINE = new RegExp(`^(?:(?:${PAIR.request}|${PAIR.again}) · รหัสของคุณ [0-9a-f]{6}|${PAIR.approved}|${PAIR.room}|${NOTICE.request.content})$`)
export function requestCard(code: string, again: boolean, now: number): CardMessage {
  const title = again ? PAIR.again : PAIR.request
  return card({
    content: `${title} · รหัสของคุณ ${code}`, title, color: 'info', footer: 'request', now,
    description: 'บอตนี้คุยได้เฉพาะคนที่เจ้าของอนุมัติ',
    fields: [
      { name: 'รหัสของคุณ', value: `\`${code}\`` },
      { name: 'ต้องทำอะไรต่อ', value: 'แจ้งรหัสนี้กับเจ้าของบอตเพื่อยืนยันว่าเป็นคุณ แล้วรอการอนุมัติ · คำขอหมดอายุใน 1 ชั่วโมง' },
    ],
  })
}
// To someone the owner already put in the app with DM off (owner, 2026-11-10): they are no stranger, so
// they get no code and the owners get no notice. The card says where the bot does answer them.
export const roomOnlyCard = (now: number): CardMessage =>
  card({
    content: PAIR.room, title: PAIR.room, color: 'info', footer: 'request', now,
    description: 'เจ้าของบอตเปิดให้บัญชีนี้ใช้บอตในห้องของเซิร์ฟเวอร์',
    fields: [
      { name: 'ต้องทำอะไรต่อ', value: 'ไปที่ห้องที่เจ้าของเพิ่มคุณไว้ แล้วสั่ง /on เพื่อเริ่มคุยกับบอต' },
      { name: 'อยากคุยทาง DM', value: 'แจ้งเจ้าของบอตให้เปิด DM ของบัญชีนี้' },
    ],
  })
export const approvedCard = (now: number): CardMessage =>
  card({ content: PAIR.approved, title: PAIR.approved, description: 'พิมพ์ข้อความถึงบอตในแชตนี้ได้เลย', color: 'good', footer: 'request', now })
