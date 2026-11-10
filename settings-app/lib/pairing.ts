// What a person sees when they ask to talk to the bot (owner, 2026-11-10). The official plugin answers
// a stranger's DM itself, in English, with an instruction for Claude Code ("run /discord:access pair
// <code>") that means nothing to them, and later with "Paired! Say hi to Claude.". Its wording cannot
// be set. So the app speaks instead: as soon as the plugin records a request, the person gets a card
// in Thai with their code, the plugin's own line is taken down, and the owners hear that someone is
// waiting. On approval the card comes from here too, and the plugin is never told to speak
// (server.ts approvePairing). A request that ends with no approval has its cards cleared.
//
// The plugin's line still shows for a moment before it is taken down: it sends it before anyone else
// can act. Only taking the whole request away from the plugin would prevent that (docs/GAPS.md).
import { watch } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { approvedCard, requestCard } from './notices'
import { ACCESS_FILE, LOCAL_DIR, SAFE, SNOWFLAKE, readAccess, readJson, writeJson } from './store'
import { botToken, botUser, discord, sendToChannel, userInfo } from './discord'
import { clearRemovedDm, isPairingPrompt } from './system-dm'
import { devlog } from './devlog'

type Pending = Record<string, { senderId?: unknown; chatId?: unknown; replies?: unknown }>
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

const HANDLED_FILE = join(LOCAL_DIR, 'pairing-handled.json')
const readHandled = (): Handled => {
  const raw = readJson<Record<string, any>>(HANDLED_FILE, {})
  const out: Handled = {}
  for (const [code, h] of Object.entries(raw ?? {})) if (typeof h?.senderId === 'string' && typeof h.replies === 'number') out[code] = { senderId: h.senderId, replies: h.replies }
  return out
}

// The owners are told about a new request, a few times an hour at most: a stranger must not be able
// to make the bot DM them without end (the plugin holds three requests at a time as well).
const OWNER_NOTICES_PER_HOUR = 3
const told: number[] = []
function mayTellOwners(now: number): boolean {
  while (told.length && told[0] <= now - 3600_000) told.shift()
  if (told.length >= OWNER_NOTICES_PER_HOUR) return false
  told.push(now)
  return true
}

// The plugin's English line, in that one DM. It writes the request to its file before it sends the
// line, so this looks twice: soon, and once more a little later.
async function clearPrompts(chatId: string, botId: string): Promise<number> {
  const msgs: any[] = await discord(`/channels/${chatId}/messages?limit=20`)
  let n = 0
  for (const m of msgs) {
    if (m?.author?.id !== botId || m.embeds?.length || !isPairingPrompt(m.content)) continue
    await discord(`/channels/${chatId}/messages/${m.id}`, { method: 'DELETE' }).then(() => { n++ }).catch(() => {})
  }
  return n
}

// How the owners are told: server.ts gives this, so the notice goes the one way every notice goes
// (notifyOwners). This file sends only to the person who asked.
let tellOwners: (who: string) => Promise<number> = async () => 0

async function handle(step: Step, botId: string): Promise<void> {
  const now = Date.now()
  await sendToChannel(step.chatId, requestCard(step.code, step.kind === 'again', now))
  for (const wait of [1500, 6000]) setTimeout(() => void clearPrompts(step.chatId, botId).catch(() => {}), wait)
  let owners = 0
  if (step.kind === 'new' && mayTellOwners(now)) {
    const u = await userInfo(step.senderId).catch(() => null)
    const who = `${u?.name ?? 'ไม่ทราบชื่อ'}${u?.username ? ` (@${u.username})` : ''} · ID ${step.senderId}`
    owners = await tellOwners(who).catch(() => 0)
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
      const access = readAccess()
      const { steps, gone, next } = pairingSteps(access.pending as Pending, readHandled(), access.allowFrom)
      if (!steps.length && !gone.length) { if (JSON.stringify(next) !== JSON.stringify(readHandled())) writeJson(HANDLED_FILE, next); continue }
      const botId = botToken() ? (await botUser())?.id : null
      if (!botId) return
      // Recorded before anything is sent: a card sent twice is worse than one not sent.
      writeJson(HANDLED_FILE, next)
      for (const step of steps) await handle(step, botId).catch(e => devlog.warn('pairing.request', { result: 'failed', target: step.senderId, error: (e as Error).message }))
      for (const id of gone) void clearRemovedDm(id)
    } while (again)
  } catch (e) {
    devlog.warn('pairing.request', { result: 'failed', error: (e as Error).message })
  } finally {
    running = false
  }
}

// On approval (server.ts): the person hears it from the app, in the DM their request came from.
export const tellApproved = (chatId: string): Promise<void> =>
  sendToChannel(chatId, approvedCard(Date.now())).catch(e => { devlog.warn('pairing.request', { result: 'approved card failed', error: (e as Error).message }) })

let started = false
export function startPairingWatch(ownersNotice: (who: string) => Promise<number>): void {
  if (started || SAFE) return
  started = true
  tellOwners = ownersNotice
  let timer: ReturnType<typeof setTimeout> | null = null
  const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void syncPairing(), 400) }
  // The plugin replaces the file, so the folder is watched, not the file. A check every minute covers
  // a change the watch misses.
  try { watch(dirname(ACCESS_FILE), (_event, name) => { if (!name || basename(String(name)) === basename(ACCESS_FILE)) soon() }) } catch (e) { devlog.warn('pairing.request', { result: 'watch failed', error: (e as Error).message }) }
  setInterval(soon, 60_000)
  soon()
}
