// The last message of a round, sent by the app when the bot's never came (the use audit of 2026-11-14,
// finding 21, open decision 2; the owner accepted it on 2026-11-15). A turn that ends between the push and
// the reply leaves nothing git can see: the round is on GitHub, and nobody in the room was told.
//
// The app posts into a room people read, so every doubt ends in not posting:
//   - only for a round whose push the app saw happen, within twenty minutes of the app's own look at its files
//     (from the last data file to the push a round writes its log, and a shell command may wait on a button).
//     A round finished later (the steps, step 1: "written and not on GitHub") is answered in the room of the
//     new order, which the app does not know: not sent for.
//   - not before forty-five minutes after the last push: between its push and its reply a round may publish its
//     page, which waits on an Allow button for as long as a person takes, and push once more. A late message of
//     the app costs nothing; an early one is a second copy of a summary the bot then sends itself.
//   - the files must still come to what they came to at the push (a round built then is not announced as
//     refused because the next round has begun to write).
//   - the order `status.json` names must be there, in that room, be exactly `/progress-record`, be from
//     someone whose role has the command, and be of this round's own time: not after the round was recorded,
//     and not longer before it than a round may wait for its answers. `order` is written by the model: without this a message in a room
//     could send the summary anywhere, and a room that answers with nothing would read as "the bot said nothing".
//   - the room is read from the order on, and a message of the bot's own account that says the round's
//     heading means the bot answered. Read in full, or nothing is sent.
//   - what is sent is built from the data files at that moment (lib/progress-files.ts examine), never read
//     back from a file in the bot's folder, and says in its last line that the app sent it.
// Kept by workspace: the last round this was settled for, so a round is looked at once.
import { join } from 'node:path'
import { readRoles } from './store'
import { LOCAL_DIR } from './infra/paths'
import { readJson, writeJson } from './infra/json-file'
import { botUser, discord, sendToChannel } from './discord'
import { devlog } from './infra/devlog'
import { examine, orderOf, replyText, type Examined } from './progress-files'
import { snowflakeTime } from './progress'
import { CLOCK_SLACK_MS } from './progress-report'
import { settings } from './settings/service'

export const GRACE_MS = 45 * 60_000
export const FRESH_MS = 20 * 60_000
// Beyond the time a round may wait for its answers, an order is still taken as this round's for this long.
export const ORDER_SLACK_MS = 3_600_000
// A round recorded longer ago than this is never sent for, whatever else says to.
export const OLD_MS = 2 * 3_600_000
export const MAX_TRIES = 3
// The room is read forward from the order in pages of 100; more than this many and it is not known in full.
export const PAGES = 5
const ORDER = '/progress-record'
export const NOTE = '-# แอปตั้งค่าส่งข้อความนี้แทนบอต: รอบนี้ขึ้น GitHub แล้ว แต่ไม่พบข้อความสรุปของบอตในห้องนี้'
// The heading of a round's last message, of a built round and of a refused one alike (summaryText,
// refusedNotice). The questions of the same round say "ก่อนบันทึกรอบที่ N", which this does not match.
export const saysRound = (text: string, round: number) => new RegExp(`บันทึกความคืบหน้า รอบที่ ${round}(?!\\d)`).test(text)

export type Settled = { round: number; by: 'bot' | 'app' | 'unknown'; at: number; why?: string }
type Kept = { v: 1; homes: Record<string, Settled> }
const KEPT_FILE = join(LOCAL_DIR, 'progress-announce.json')
const kept = (): Kept => {
  // A file that does not read settles nothing: this runs under the app's timer, where an error would stop
  // the rest of that look (lib/progress-files.ts), and a round is armed by a push the app saw, not by this file.
  let k: Partial<Kept> | null = null
  try { k = readJson<Partial<Kept> | null>(KEPT_FILE, null) } catch { /* as if nothing was kept */ }
  const homes: Record<string, Settled> = {}
  for (const [home, s] of Object.entries(k?.homes && typeof k.homes === 'object' ? k.homes : {})) {
    if (s && Number.isInteger(s.round) && typeof s.at === 'number' && ['bot', 'app', 'unknown'].includes(s.by)) homes[home] = { round: s.round, by: s.by, at: s.at, ...(typeof s.why === 'string' ? { why: s.why.slice(0, 200) } : {}) }
  }
  return { v: 1, homes }
}
export const settledFor = (home: string): Settled | null => { const k = kept(); return Object.hasOwn(k.homes, home) ? k.homes[home] : null }

export type AnnounceDeps = {
  get: (path: string) => Promise<any>
  send: (room: string, text: string) => Promise<void>
  botId: () => Promise<string | null>
  examine: (home: string) => Examined
  order: typeof orderOf
  mayOrder: (userId: string) => boolean
  // How long a round may wait for its answers (the owner's setting), in milliseconds.
  waitMs: () => number
}
const DEFAULTS: AnnounceDeps = {
  get: path => discord(path),
  send: (room, text) => sendToChannel(room, text),
  botId: async () => (await botUser())?.id ?? null,
  examine: home => examine(home),
  order: orderOf,
  // As the bot's own rule reads the roles file (bot/CLAUDE.md): the user's own commands, or the role's.
  mayOrder: id => {
    const roles = readRoles()
    const u = Object.hasOwn(roles.users, id) ? roles.users[id] : null
    const commands = u ? u.commands ?? (Object.hasOwn(roles.roleDefaults, u.role) ? roles.roleDefaults[u.role] : []) : []
    return commands.includes('*') || commands.includes(ORDER)
  },
  waitMs: () => settings().director.progress.waitHours * 3_600_000,
}

// state: what the round's files came to when its push was seen.
type Armed = { round: number; at: number; tries: number; state: 'agreed' | 'refused' }
const armed = new Map<string, Armed>()
const looked = new Map<string, { round: number; at: number }>()
const busy = new Set<string>()
export const resetAnnounce = () => { armed.clear(); looked.clear(); busy.clear() }
export const armedFor = (home: string): Armed | null => armed.get(home) ?? null

// The app looked at a round's files just now (a data file changed and the report was built again).
export function reportSeen(home: string, round: number, now: number): void {
  looked.set(home, { round, at: now })
}

// The bot committed. In a round the commit follows the report, so a look that is still fresh stays fresh from
// here: the time allowed runs from the commit to the push, however long the round's log took to write. A
// commit long after the look is of a round finished late, and makes nothing fresh.
export function commitSeen(home: string, now: number): void {
  const seen = looked.get(home)
  if (seen && now - seen.at <= FRESH_MS) seen.at = now
}

// The memory clone's commit became the one GitHub has.
export function pushSeen(home: string, now: number, over: Partial<AnnounceDeps> = {}): void {
  const d = { ...DEFAULTS, ...over }
  const e = d.examine(home)
  if (e.state === 'no-data' || e.round === null) return
  const a = armed.get(home)
  // A later push of the same round (the page's address): the wait starts again.
  if (a && a.round === e.round) { a.at = now; return }
  if ((settledFor(home)?.round ?? 0) >= e.round) return
  const seen = looked.get(home)
  if (!seen || seen.round !== e.round || now - seen.at > FRESH_MS) return
  armed.set(home, { round: e.round, at: now, tries: 0, state: e.state })
}

function settle(home: string, s: Settled): Settled {
  armed.delete(home)
  const k = kept()
  k.homes[home] = s
  writeJson(KEPT_FILE, k)
  devlog[s.by === 'unknown' ? 'warn' : 'info']('progress.announce', { round: s.round, by: s.by, ...(s.why ? { why: s.why } : {}) })
  return s
}

// Whether the bot's own account said the round's heading in the room, from the order on. null: the room
// could not be read to its end within the pages allowed.
async function botSaid(d: AnnounceDeps, room: string, order: string, me: string, round: number): Promise<boolean | null> {
  let after = order
  for (let page = 0; page < PAGES; page++) {
    const list = await d.get(`/channels/${room}/messages?after=${after}&limit=100`)
    if (!Array.isArray(list)) throw new Error('Discord did not answer with a list of messages')
    for (const m of list) if (m?.author?.id === me && saysRound(`${String(m?.content ?? '')}\n${JSON.stringify(m?.embeds ?? [])}`, round)) return true
    if (list.length < 100) return false
    const newest = list.reduce((n: bigint, m: any) => (/^\d{17,20}$/.test(String(m?.id)) && BigInt(m.id) > n ? BigInt(m.id) : n), BigInt(after))
    if (newest === BigInt(after)) return false
    after = String(newest)
  }
  return null
}

// Once a minute. Settles the round that is armed once its wait is over: the bot answered, the app sends, or
// it cannot be told and nothing is sent. A failure to reach Discord is tried again, three times in all.
export async function announceDue(home: string, now: number, over: Partial<AnnounceDeps> = {}): Promise<Settled | null> {
  const a = armed.get(home)
  if (!a || now - a.at < GRACE_MS || busy.has(home)) return null
  const d = { ...DEFAULTS, ...over }
  busy.add(home)
  try {
    const unknown = (why: string) => settle(home, { round: a.round, by: 'unknown', at: now, why })
    const e = d.examine(home)
    if (e.state === 'no-data' || e.round !== a.round) return unknown('the files are of another round now')
    if (e.state !== a.state) return unknown('the files no longer come to what they came to at the push')
    const order = d.order(home)
    if (!order) return unknown('status.json names no order')
    if (!Number.isFinite(Date.parse(order.recordedAt)) || now - Date.parse(order.recordedAt) > OLD_MS) return unknown('the round was recorded too long ago')
    // The order is of this round: a `/progress-record` of last month, in whatever room, is not.
    const typed = snowflakeTime(order.message)
    const recorded = Date.parse(order.recordedAt)
    if (typed > recorded + CLOCK_SLACK_MS || recorded - typed > d.waitMs() + ORDER_SLACK_MS) return unknown('the order named is not of this round\'s own time')
    const me = await d.botId()
    if (!me) throw new Error('the bot\'s own account could not be asked')
    const first = await d.get(`/channels/${order.room}/messages/${order.message}`)
    if (first?.id !== order.message || String(first?.content ?? '').trim() !== ORDER || first?.author?.bot === true || !d.mayOrder(String(first?.author?.id ?? ''))) return unknown('the order named is not a /progress-record message of that room from someone who may order a round')
    const said = await botSaid(d, order.room, order.message, me, a.round)
    if (said === null) return unknown('the room has more messages since the order than were read')
    if (said) return settle(home, { round: a.round, by: 'bot', at: now })
    await d.send(order.room, `${replyText(e)}\n${NOTE}`)
    return settle(home, { round: a.round, by: 'app', at: now })
  } catch (err) {
    a.tries++
    if (a.tries >= MAX_TRIES) return settle(home, { round: a.round, by: 'unknown', at: now, why: `Discord could not be asked: ${(err as Error).message}`.slice(0, 200) })
    return null
  } finally {
    busy.delete(home)
  }
}
