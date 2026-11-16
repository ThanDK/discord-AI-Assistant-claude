// What a person sees when they ask to talk to the bot (owner, 2026-11-10). The official plugin answers
// a stranger's DM itself, in English, with an instruction for Claude Code ("run /discord:access pair
// <code>") that means nothing to them, and later with "Paired! Say hi to Claude.". Its wording cannot
// be set. So the app speaks instead: as soon as the plugin records a request, the person gets a card
// in Thai with their code, the plugin's own line is taken down, and the owners hear that someone is
// waiting. On approval the card comes from here too, and the plugin is never told to speak
// (server.ts approvePairing). A request that ends with no approval has its cards cleared.
//
// While the plugin takes the requests (DM policy "pairing") its line still shows for a moment before
// it is taken down: it sends it before anyone else can act. So the app can take the request itself
// (strangerWrote below, when "รับคำขอคุยจากคนใหม่" is on and the DM policy is "เฉพาะรายชื่อ"): the plugin
// then says nothing to that person, and the first thing they see is the app's card.
import { randomBytes } from 'node:crypto'
import { watch } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { approvedCard, requestCard, roomOnlyCard } from './notices'
import { SNOWFLAKE, readAccess, readConfig, readRoles, writeAccess } from './store'
import { ACCESS_FILE, LOCAL_DIR, SAFE } from './infra/paths'
import { readJson, writeJson } from './infra/json-file'
import { settings } from './settings/service'
import { botToken, botUser, discord, sendToChannel, userInfo } from './discord'
import { clearRemovedDm, isPairingPrompt } from './system-dm'
import { devlog } from './infra/devlog'

// Everything this file reaches outside itself, in one place: tests/settings/pairing-flow.test.ts
// swaps these for a made-up Discord and a made-up clock and runs the whole flow, so nobody has to
// write to the real bot to know it works.
const io = {
  safe: SAFE,
  now: () => Date.now(),
  code: () => randomBytes(3).toString('hex'),
  requests: () => settings().access.requests,
  // Someone the owner already put in the app: they hold a role, or a room names them.
  known: (id: string): boolean => Object.hasOwn(readRoles().users, id) || Object.values(readConfig().roomAccess ?? {}).some(r => r.allowFrom.includes(id)),
  botId: async (): Promise<string | null> => (botToken() ? (await botUser())?.id ?? null : null),
  rest: (path: string, init?: RequestInit): Promise<any> => discord(path, init),
  send: (channelId: string, message: Parameters<typeof sendToChannel>[1]): Promise<void> => sendToChannel(channelId, message),
  who: async (id: string): Promise<string> => {
    const u = await userInfo(id).catch(() => null)
    return `${u?.name ?? 'ไม่ทราบชื่อ'}${u?.username ? ` (@${u.username})` : ''} · ID ${id}`
  },
  clear: (userId: string): Promise<void> => clearRemovedDm(userId),
  later: (work: () => void, ms: number): void => { setTimeout(work, ms) },
}
// For tests only: returns the way back.
export function pairingIoForTests(over: Partial<typeof io>): () => void {
  const before = { ...io }
  Object.assign(io, over)
  return () => { Object.assign(io, before) }
}

type Pending = Record<string, { senderId?: unknown; chatId?: unknown; replies?: unknown; expiresAt?: unknown }>
// What has been answered already, by code: who asked, and how many of the plugin's replies were replaced.
export type Handled = Record<string, { senderId: string; replies: number }>
export type Step = { code: string; senderId: string; chatId: string; kind: 'new' | 'again' }

// What to do about the plugin's pending list, given what was done before. Pure.
// gone: people whose request is no longer pending and who were not approved (denied, or expired).
export function pairingSteps(pending: Pending, handled: Handled, allowFrom: readonly string[]): { steps: Step[]; gone: string[]; next: Handled } {
  const steps: Step[] = []
  const next: Handled = {}
  for (const [code, p] of Object.entries(pending ?? {})) {
    if (!/^[0-9a-f]{6}$/.test(code) || typeof p?.senderId !== 'string' || !SNOWFLAKE.test(p.senderId) || typeof p.chatId !== 'string' || !SNOWFLAKE.test(p.chatId)) continue
    const replies = typeof p.replies === 'number' && p.replies >= 1 ? Math.floor(p.replies) : 1
    const before = Object.hasOwn(handled, code) ? handled[code] : undefined
    if (!before) steps.push({ code, senderId: p.senderId, chatId: p.chatId, kind: 'new' })
    else if (replies > before.replies) steps.push({ code, senderId: p.senderId, chatId: p.chatId, kind: 'again' })
    next[code] = { senderId: p.senderId, replies }
  }
  const still = new Set(Object.values(next).map(h => h.senderId))
  const gone = [...new Set(Object.entries(handled).filter(([code]) => !Object.hasOwn(next, code)).map(([, h]) => h.senderId))]
    .filter(id => !allowFrom.includes(id) && !still.has(id))
  return { steps, gone, next }
}

// The plugin's own rules for a request (its server.ts gate()), kept when the app takes one itself: a
// code is good for an hour, a person is answered twice at most, and three may wait at a time. Pure.
const REQUEST_MS = 3600_000
const MAX_WAITING = 3
const MAX_ANSWERS = 2
export function takeRequest(pending: Pending, senderId: string, chatId: string, now: number, newCode: () => string): { pending: Record<string, any>; step: Step | null } {
  const live: Record<string, any> = {}
  for (const [code, p] of Object.entries(pending ?? {})) if (!(typeof p?.expiresAt === 'number' && p.expiresAt < now)) live[code] = p
  for (const [code, p] of Object.entries(live)) {
    if (p?.senderId !== senderId) continue
    const replies = typeof p.replies === 'number' && p.replies >= 1 ? Math.floor(p.replies) : 1
    if (replies >= MAX_ANSWERS) return { pending: live, step: null }
    live[code] = { ...p, replies: replies + 1 }
    return { pending: live, step: { code, senderId, chatId, kind: 'again' } }
  }
  if (Object.keys(live).length >= MAX_WAITING) return { pending: live, step: null }
  let code = newCode()
  for (let i = 0; i < 5 && Object.hasOwn(live, code); i++) code = newCode()
  if (!/^[0-9a-f]{6}$/.test(code) || Object.hasOwn(live, code)) return { pending: live, step: null }
  live[code] = { senderId, chatId, createdAt: now, expiresAt: now + REQUEST_MS, replies: 1 }
  return { pending: live, step: { code, senderId, chatId, kind: 'new' } }
}

// Whether the app takes a request from this DM itself. Pure. It does when the owner switched that on
// and the plugin is set to say nothing to strangers ("allowlist"); with "pairing" the plugin takes the
// request, and with "disabled" nobody is answered. Not for someone on the list (the plugin's to
// answer), and not for someone an owner refused within the last day.
export type Asked = { requests: boolean; dmPolicy: string; allowFrom: readonly string[]; denied: Record<string, number>; pending: Pending }
export function requestDecision(a: Asked, authorId: string, channelId: string, now: number, newCode: () => string): { pending: Record<string, any>; step: Step } | null {
  if (!a.requests || a.dmPolicy !== 'allowlist' || !SNOWFLAKE.test(authorId) || !SNOWFLAKE.test(channelId)) return null
  if (a.allowFrom.includes(authorId) || (a.denied[authorId] ?? 0) > now) return null
  const r = takeRequest(a.pending, authorId, channelId, now, newCode)
  return r.step ? { pending: r.pending, step: r.step } : null
}

// Someone the owner already put in the app, with DM off, writes to the bot in a DM (owner, 2026-11-10:
// the page advises "DM off, use a room" for a person who should not hold the approve buttons, and then
// each DM from that person became a new request and a notice to every owner). They are no stranger:
// no code, no place on the waiting list, no notice. They are told once an hour where the bot answers
// them. null: not this case, the request rules above decide. Pure.
export const ROOM_NOTE_MS = 3600_000
export function knownAsks(a: Pick<Asked, 'requests' | 'dmPolicy' | 'allowFrom'>, authorId: string, known: boolean, toldAt: number | undefined, now: number): 'tell' | 'quiet' | null {
  if (!a.requests || a.dmPolicy !== 'allowlist' || !known || a.allowFrom.includes(authorId)) return null
  return (toldAt ?? 0) > now - ROOM_NOTE_MS ? 'quiet' : 'tell'
}

// The owners are told about a new request a few times an hour and a few times a day at most: a
// stranger, or several, must not be able to make the bot DM them without end. Pure.
export const OWNER_NOTICES = { perHour: 3, perDay: 8 }
export function mayTell(told: readonly number[], now: number): { ok: boolean; told: number[] } {
  const day = told.filter(t => t > now - 86_400_000 && t <= now)
  const ok = day.length < OWNER_NOTICES.perDay && day.filter(t => t > now - 3600_000).length < OWNER_NOTICES.perHour
  return { ok, told: ok ? [...day, now] : day }
}

// What this file remembers between starts: which requests were answered, who was refused and until
// when, and when the owners were told.
const DENIED_MS = 86_400_000
const STATE_FILE = join(LOCAL_DIR, 'pairing-handled.json')
type State = { handled: Handled; denied: Record<string, number>; told: number[]; roomTold: Record<string, number> }
function readState(): State {
  const raw = readJson<any>(STATE_FILE, {})
  // The first version of this file was the handled list alone.
  const list = raw && typeof raw.handled === 'object' && raw.handled ? raw.handled : raw
  const handled: Handled = {}
  for (const [code, h] of Object.entries<any>(list ?? {})) if (/^[0-9a-f]{6}$/.test(code) && typeof h?.senderId === 'string' && typeof h.replies === 'number') handled[code] = { senderId: h.senderId, replies: h.replies }
  const denied: Record<string, number> = {}
  for (const [id, until] of Object.entries<any>(raw?.denied ?? {})) if (SNOWFLAKE.test(id) && typeof until === 'number') denied[id] = until
  const roomTold: Record<string, number> = {}
  for (const [id, at] of Object.entries<any>(raw?.roomTold ?? {})) if (SNOWFLAKE.test(id) && typeof at === 'number') roomTold[id] = at
  return { handled, denied, told: Array.isArray(raw?.told) ? raw.told.filter((t: unknown): t is number => typeof t === 'number') : [], roomTold }
}
const writeState = (s: State) => writeJson(STATE_FILE, s)

// An owner refused this person (server.ts): they are not asked about them again for a day.
export function noteDenied(senderId: string): void {
  if (!SNOWFLAKE.test(senderId)) return
  const s = readState()
  writeState({ ...s, denied: { ...s.denied, [senderId]: io.now() + DENIED_MS } })
}

// The plugin's English line, in that one DM. It writes the request to its file before it sends the
// line, so this looks twice: soon, and once more a little later.
async function clearPrompts(chatId: string, botId: string): Promise<number> {
  const msgs: any[] = await io.rest(`/channels/${chatId}/messages?limit=20`)
  let n = 0
  for (const m of msgs) {
    if (m?.author?.id !== botId || m.embeds?.length || !isPairingPrompt(m.content)) continue
    await io.rest(`/channels/${chatId}/messages/${m.id}`, { method: 'DELETE' }).then(() => { n++ }).catch(() => {})
  }
  return n
}

// How the owners are told: server.ts gives this, so the notice goes the one way every notice goes
// (notifyOwners). This file sends only to the person who asked.
let tellOwners: (who: string) => Promise<number> = async () => 0
// For tests, and for server.ts through startPairingWatch.
export function setOwnersNotice(fn: (who: string) => Promise<number>): void { tellOwners = fn }

// fromPlugin: the plugin recorded this request and said its own line, which is then taken down.
async function handle(step: Step, botId: string, fromPlugin = true): Promise<void> {
  const now = io.now()
  await io.send(step.chatId, requestCard(step.code, step.kind === 'again', now))
  if (fromPlugin) for (const wait of [1500, 6000]) io.later(() => void clearPrompts(step.chatId, botId).catch(() => {}), wait)
  let owners = 0
  if (step.kind === 'new') {
    const s = readState()
    const t = mayTell(s.told, now)
    writeState({ ...s, told: t.told })
    if (t.ok) {
      owners = await tellOwners(await io.who(step.senderId)).catch(() => 0)
    }
  }
  devlog.info('pairing.request', { result: step.kind, target: step.senderId, owners })
}

let running = false
let again = false
export async function syncPairing(): Promise<void> {
  if (running) { again = true; return }
  running = true
  try {
    do {
      again = false
      // Asked before the files are read: nothing below waits between reading them and writing them,
      // so a request the app takes at the same moment (strangerWrote) cannot be lost in between.
      const botId = await io.botId()
      const now = io.now()
      const access = readAccess()
      const state = readState()
      // Requests past their hour are cleared here, so the plugin finds nothing to clear when a DM
      // reaches it: its clearing writes its whole copy of the file back, which can be an older one.
      const all = Object.entries(access.pending ?? {})
      const live = Object.fromEntries(all.filter(([, p]) => !(typeof p?.expiresAt === 'number' && p.expiresAt < now)))
      if (Object.keys(live).length !== all.length) writeAccess({ ...access, pending: live as typeof access.pending })
      const { steps, gone, next } = pairingSteps(live as Pending, state.handled, access.allowFrom)
      const denied = Object.fromEntries(Object.entries(state.denied).filter(([, until]) => until > now))
      const told = state.told.filter(t => t > now - 86_400_000)
      // With no way to send, nothing is marked as answered: the next look tries again.
      if (!botId && (steps.length || gone.length)) return
      // Recorded before anything is sent: a card sent twice is worse than one not sent.
      const roomTold = Object.fromEntries(Object.entries(state.roomTold).filter(([, at]) => at > now - ROOM_NOTE_MS))
      if (JSON.stringify({ handled: next, denied, told, roomTold }) !== JSON.stringify(state)) writeState({ handled: next, denied, told, roomTold })
      if (!botId) continue
      for (const step of steps) await handle(step, botId).catch(e => devlog.warn('pairing.request', { result: 'failed', target: step.senderId, error: (e as Error).message }))
      for (const id of gone) void io.clear(id)
    } while (again)
  } catch (e) {
    devlog.warn('pairing.request', { result: 'failed', error: (e as Error).message })
  } finally {
    running = false
  }
}

// The plugin gets the same DM, reads the same file, and when it finds a request past its hour it
// writes its copy back, which can be older than the app's write. So the app looks again right after:
// a request that vanished without being approved or refused is put back.
export function keepRequest(code: string, entry: { senderId: string; expiresAt: number }): void {
  try {
    const now = io.now()
    const access = readAccess()
    if (Object.hasOwn(access.pending, code) || access.allowFrom.includes(entry.senderId) || entry.expiresAt < now) return
    const state = readState()
    if ((state.denied[entry.senderId] ?? 0) > now || !Object.hasOwn(state.handled, code)) return
    writeAccess({ ...access, pending: { ...access.pending, [code]: entry } as typeof access.pending })
    devlog.info('pairing.request', { result: 'put back', target: entry.senderId })
  } catch { /* the next message from that person starts a new request */ }
}

// Someone wrote to the bot in a DM (lib/gateway.ts, only while access.requests is on). The bot's id is
// asked for first, then the files are read and written with nothing awaited in between. The plugin's
// file is written first: if that fails nothing is marked or sent, and the person's next message
// tries again. The request is marked as answered before the card goes out, so the watch does not
// answer it a second time.
export async function strangerWrote(authorId: string, channelId: string): Promise<void> {
  try {
    if (io.safe) return
    const botId = await io.botId()
    if (!botId) return
    const now = io.now()
    const access = readAccess()
    const state = readState()
    const known = knownAsks({ requests: io.requests(), dmPolicy: access.dmPolicy, allowFrom: access.allowFrom }, authorId,
      SNOWFLAKE.test(authorId) && SNOWFLAKE.test(channelId) && io.known(authorId), state.roomTold[authorId], now)
    if (known) {
      if (known === 'quiet') return
      // Recorded before it is sent: a card sent twice is worse than one not sent.
      writeState({ ...state, roomTold: { ...Object.fromEntries(Object.entries(state.roomTold).filter(([, at]) => at > now - ROOM_NOTE_MS)), [authorId]: now } })
      await io.send(channelId, roomOnlyCard(now))
      devlog.info('pairing.request', { result: 'room only', target: authorId })
      return
    }
    const r = requestDecision({ requests: io.requests(), dmPolicy: access.dmPolicy, allowFrom: access.allowFrom, denied: state.denied, pending: access.pending as Pending },
      authorId, channelId, now, io.code)
    if (!r) return
    const entry = r.pending[r.step.code]
    writeAccess({ ...access, pending: r.pending as typeof access.pending })
    writeState({ ...state, handled: { ...state.handled, [r.step.code]: { senderId: authorId, replies: entry.replies } } })
    // Before the watch looks (it waits 400 ms after the last change), and once more a little later.
    for (const wait of [150, 1200]) io.later(() => keepRequest(r.step.code, entry), wait)
    await handle(r.step, botId, false)
  } catch (e) {
    devlog.warn('pairing.request', { result: 'failed', target: authorId, error: (e as Error).message })
  }
}

// On approval (server.ts): the person hears it from the app, in the DM their request came from.
export const tellApproved = (chatId: string): Promise<void> =>
  io.send(chatId, approvedCard(io.now())).catch(e => { devlog.warn('pairing.request', { result: 'approved card failed', error: (e as Error).message }) })

let started = false
export function startPairingWatch(ownersNotice: (who: string) => Promise<number>): void {
  if (started || SAFE) return
  started = true
  setOwnersNotice(ownersNotice)
  let timer: ReturnType<typeof setTimeout> | null = null
  const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void syncPairing(), 400) }
  // The plugin replaces the file, so the folder is watched, not the file. A check every minute covers
  // a change the watch misses.
  try { watch(dirname(ACCESS_FILE), (_event, name) => { if (!name || basename(String(name)) === basename(ACCESS_FILE)) soon() }) } catch (e) { devlog.warn('pairing.request', { result: 'watch failed', error: (e as Error).message }) }
  setInterval(soon, 60_000)
  soon()
}
