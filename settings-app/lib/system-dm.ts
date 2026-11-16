// Cleaning up the DMs the bot sends that no AI wrote (docs/ADR-004): the second layer after the
// notify switches, which stop a DM from being sent at all. Nothing remembers message ids: every few
// minutes the latest messages of each DM are read and judged, so the plugin's own messages are
// covered and a restart loses nothing.
//
// A message goes only when ALL of these hold: the bot wrote it, it has no buttons and no attachment, it
// is not pinned, it is one of the forms below, and it is due. A form is either a card of ours (one embed
// with our exact footer and our exact line of text) or a whole text that matches, with no embed at all.
// A plain text of the app's also needs flags 4, which the app has always sent it with and the plugin's
// reply tool cannot set, so an AI repeating a notice word for word does not pass. The plugin's Allow/Deny
// prompts have buttons. If the plugin changes its wording the form stops matching and nothing is deleted.
import { FOOTER, HOW, NOTICE, PAIR_LINE, TEXT } from './notices'
import { readAccess, readConfig } from './store'
import { SAFE } from './infra/paths'
import { botToken, botUser, discord, DiscordError } from './discord'
import { devlog } from './infra/devlog'

export type DmKind = 'online' | 'offline' | 'url' | 'login' | 'pairing'
export type Judged = { kind: DmKind; minutes?: number; old?: boolean }

const PAIRING_MS = 3600_000
const DISCORD_EPOCH = 1420070400000
export const SWEEP_LOOK = 50
const SWEEP_MS = 5 * 60_000
const FIRST_SWEEP_MS = 60_000

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// The template with each {part} replaced by what may stand there.
function bodyOf(template: string, parts: Record<string, string>): string {
  return template.split(/(\{\w+\})/).map(seg => (/^\{\w+\}$/.test(seg) ? parts[seg.slice(1, -1)] : escapeRe(seg))).join('')
}
const whole = (body: string) => new RegExp(`^${body}$`)

const URL_PART = 'https?://[^\\s<>]{1,400}'
const APP = `(?:${bodyOf(TEXT.appAnywhere, { url: URL_PART, how: `(?:${Object.values(HOW).map(escapeRe).join('|')})` })}|${escapeRe(TEXT.appLocal)})`

const CURRENT: { kind: DmKind; re: RegExp }[] = [
  { kind: 'online', re: whole(bodyOf(TEXT.online, { model: '[a-z0-9._-]{1,40}', effort: '[a-z]{1,10}', mode: '[A-Za-z]{1,20}', app: APP })) },
  { kind: 'online', re: whole(escapeRe(TEXT.onlinePlain)) },
  { kind: 'offline', re: whole(escapeRe(TEXT.offline)) },
  { kind: 'url', re: whole(bodyOf(TEXT.url, { app: APP })) },
]
const LOGIN = whole(bodyOf(TEXT.login, { from: '(?:จากคอมที่รันบอต|จาก IP [^\\n]{1,64})', minutes: '(\\d{1,4})', link: URL_PART }))

// The plugin's own messages: copied from its server.ts:355 and :816-819.
const PAIRING = [
  /^Paired! Say hi to Claude\.$/,
  /^(?:Pairing required|Still pending) — run in Claude Code:\n\n\/discord:access pair [0-9a-f]{6}$/,
]

// The plugin's line to someone who asks to pair, which the app replaces with its own card (lib/pairing.ts).
export const isPairingPrompt = (content: unknown): boolean => typeof content === 'string' && PAIRING[1].test(content)

// Forms older versions of this app sent, from git history (d1bc031, before d00946a removed login
// tokens from notices). They hold links long dead, and go whenever they are found. Their "paired"
// notice stays, like the current one.
const OLD: { kind: DmKind; re: RegExp }[] = [
  { kind: 'online', re: /^🟢 บอตออนไลน์แล้ว · [a-z0-9._-]{1,40} · effort [a-z]{1,10} · โหมด [A-Za-z]{1,20}\n⚙️ เข้าแอปตั้งค่า \([^\n)]{1,80}\): <?https?:\/\/[^\s<>]{1,400}>?\nลิงก์ใช้ได้ครั้งเดียว ภายใน \d{1,4} นาที$/ },
  { kind: 'url', re: /^🌐 แอปตั้งค่ามีที่อยู่ใหม่: <https?:\/\/[^\s<>]{1,400}>\n🔐 เข้าสู่ระบบ: <?https?:\/\/[^\s<>]{1,400}>?\nลิงก์ใช้ได้ครั้งเดียว ภายใน \d{1,4} นาที \(ที่อยู่เดิมใช้ไม่ได้แล้ว\)$/ },
]

// Which card of ours this message is, or null. Only an embed made by a bot is type "rich", and our line
// of text holds no URL, so a preview of a link in an AI's reply cannot pass for one. The card that says
// "คุณเป็น owner แล้ว" is deliberately not here: it stays, like its plain form.
export function judgeCard(m: any): Judged | null {
  if (m?.embeds?.length !== 1 || m.embeds[0]?.type !== 'rich') return null
  for (const kind of ['online', 'offline', 'url'] as const) {
    if (m.embeds[0].footer?.text === FOOTER[kind] && m.content === NOTICE[kind].content) return { kind }
  }
  // The app's own cards about a request to talk to the bot: they go like the plugin's lines they replace.
  if (m.embeds[0].footer?.text === FOOTER.request && typeof m.content === 'string' && PAIR_LINE.test(m.content)) return { kind: 'pairing' }
  return null
}

// Which system message this text is, or null. "คุณเป็น owner แล้ว" is deliberately not here: it stays.
export function judge(content: unknown): Judged | null {
  if (typeof content !== 'string') return null
  for (const f of CURRENT) if (f.re.test(content)) return { kind: f.kind }
  const login = LOGIN.exec(content)
  if (login) return { kind: 'login', minutes: Number(login[1]) }
  if (PAIRING.some(re => re.test(content))) return { kind: 'pairing' }
  for (const f of OLD) if (f.re.test(content)) return { kind: f.kind, old: true }
  return null
}

const timeOf = (id: string) => Number(BigInt(id) >> 22n) + DISCORD_EPOCH
const SUPPRESS_EMBEDS = 4

function judgeMessage(m: any): Judged | null {
  if (m.embeds?.length) return judgeCard(m)
  const j = judge(m.content)
  // The plugin sends its pairing messages itself, with no flags.
  return j && (j.kind === 'pairing' || (m.flags & SUPPRESS_EMBEDS)) ? j : null
}

// What may go now, of these messages of one DM. Pure. Online, offline and address notices keep the
// newest of each kind; a login link goes when it has expired; pairing messages after an hour.
// `everything`: the person was removed from the app, so no notice in their DM is theirs to keep.
export function pickDeletions(msgs: any[], botId: string, now: number, everything = false): { ids: string[]; byKind: Record<DmKind, number> } {
  const byKind: Record<DmKind, number> = { online: 0, offline: 0, url: 0, login: 0, pairing: 0 }
  const ids: string[] = []
  const newest = new Map<DmKind, string>()
  const judged: { id: string; j: Judged }[] = []
  for (const m of msgs) {
    if (m?.author?.id !== botId || m.components?.length || m.attachments?.length || m.pinned) continue
    const j = judgeMessage(m)
    if (!j) continue
    judged.push({ id: m.id, j })
    if (!j.old && (j.kind === 'online' || j.kind === 'offline' || j.kind === 'url')) {
      const cur = newest.get(j.kind)
      if (!cur || BigInt(m.id) > BigInt(cur)) newest.set(j.kind, m.id)
    }
  }
  for (const { id, j } of judged) {
    let due: boolean
    if (everything || j.old) due = true
    else if (j.kind === 'login') due = timeOf(id) + j.minutes! * 60_000 <= now
    else if (j.kind === 'pairing') due = timeOf(id) + PAIRING_MS <= now
    else due = newest.get(j.kind) !== id
    if (due) { ids.push(id); byKind[j.kind]++ }
  }
  return { ids, byKind }
}

export type Rest = (path: string, init?: RequestInit) => Promise<any>

async function deleteAll(channel: string, ids: string[], rest: Rest, pauseMs = 0): Promise<{ deleted: number; failed: number }> {
  let deleted = 0
  let failed = 0
  for (const id of ids) {
    try {
      await rest(`/channels/${channel}/messages/${id}`, { method: 'DELETE' })
      deleted++
    } catch (e) {
      if (e instanceof DiscordError && e.discordStatus === 404) deleted++ // already gone
      else failed++
    }
    if (pauseMs) await Bun.sleep(pauseMs)
  }
  return { deleted, failed }
}

const dmChannels = new Map<string, string>()
async function dmChannelOf(user: string, rest: Rest): Promise<string> {
  const known = dmChannels.get(user)
  if (known) return known
  const dm = await rest('/users/@me/channels', { method: 'POST', body: JSON.stringify({ recipient_id: user }) })
  dmChannels.set(user, dm.id)
  return dm.id
}

// One person's DM, the latest messages only.
export async function sweepDm(user: string, botId: string, rest: Rest, now = Date.now()): Promise<{ deleted: number; failed: number }> {
  const channel = await dmChannelOf(user, rest)
  const msgs: any[] = await rest(`/channels/${channel}/messages?limit=${SWEEP_LOOK}`)
  return deleteAll(channel, pickDeletions(msgs, botId, now).ids, rest)
}

export const dmPeople = (): string[] => [...new Set([...readConfig().owners, ...readAccess().allowFrom])]

// Everyone who can DM the bot, one after the other. A DM that cannot be read (the person blocked the bot,
// Discord answered with an error) is logged, and the others are still swept.
export async function sweepPeople(botId: string, rest: Rest): Promise<void> {
  for (const user of dmPeople()) {
    const r = await sweepDm(user, botId, rest).catch(e => { devlog.warn('dm.sweep', { result: 'failed', target: user, error: (e as Error).message }); return null })
    if (r?.deleted || r?.failed) devlog.info('dm.sweep', { result: r.failed ? 'partly' : 'ok', target: user, deleted: r.deleted, failed: r.failed })
  }
}

let started = false
export function startDmSweep(): void {
  if (started || SAFE) return
  started = true
  const loop = async () => {
    try {
      // No token, no bot: nothing to read with, and nothing to warn about here (the overview does).
      const botId = botToken() ? (await botUser())?.id : null
      if (botId) await sweepPeople(botId, discord)
    } catch (e) { devlog.warn('dm.sweep', { result: 'failed', error: (e as Error).message }) }
    setTimeout(loop, SWEEP_MS)
  }
  setTimeout(loop, FIRST_SWEEP_MS)
}

// `discord-bot.ps1 dm-clean`: the old messages further back than a sweep looks. Reads the whole DM a
// page at a time, up to a limit. Only counts unless `apply`.
export const CLEAN_PAGE = 100
const CLEAN_MAX_PAGES = 50
export async function cleanDm(user: string, botId: string, rest: Rest, o: { apply: boolean; everything?: boolean; now?: number; pauseMs?: number }): Promise<{ read: number; found: number; byKind: Record<DmKind, number>; deleted: number; failed: number }> {
  const channel = await dmChannelOf(user, rest)
  const all: any[] = []
  let before = ''
  for (let page = 0; page < CLEAN_MAX_PAGES; page++) {
    const msgs: any[] = await rest(`/channels/${channel}/messages?limit=${CLEAN_PAGE}${before ? `&before=${before}` : ''}`)
    all.push(...msgs)
    if (msgs.length < CLEAN_PAGE) break
    before = msgs.reduce((low, m) => (!low || BigInt(m.id) < BigInt(low) ? m.id : low), '')
  }
  const { ids, byKind } = pickDeletions(all, botId, o.now ?? Date.now(), o.everything)
  const done = o.apply ? await deleteAll(channel, ids, rest, o.pauseMs ?? 1200) : { deleted: 0, failed: 0 }
  return { read: all.length, found: ids.length, byKind, ...done }
}

// A person removed from the app drops out of dmPeople, so no sweep reads their DM again and its notices
// would stay for good, with addresses and login links that stopped working long ago. Removing them is
// the one moment to clear those: every system notice goes, what a person or an AI wrote stays.
export async function clearRemovedDm(user: string): Promise<void> {
  if (SAFE || !botToken()) return
  try {
    const botId = (await botUser())?.id
    if (!botId) return
    const r = await cleanDm(user, botId, discord, { apply: true, everything: true })
    if (r.deleted || r.failed) devlog.info('dm.sweep', { result: r.failed ? 'partly' : 'ok', why: 'removed', target: user, deleted: r.deleted, failed: r.failed })
  } catch (e) { devlog.warn('dm.sweep', { result: 'failed', why: 'removed', target: user, error: (e as Error).message }) }
}
