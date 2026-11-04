// Timed "listen to everything" windows for channels in 'activatable' mode.
// The official plugin re-reads access.json on every message, so flipping a channel's
// requireMention is enough to switch modes. Commands are read over REST (no second gateway
// connection) and only people already allowed in that channel can use them; the bot itself
// never gets to change its own access.
import { join } from 'node:path'
import { LOCAL_DIR, SAFE, channelModeOf, readAccess, readConfig, readCache, wantsRequireMention, writeAccess, writeJson } from './store'
import { discord } from './discord'
import { adminLog } from './logs'
import { settings } from './settings/service'
import { devlog } from './devlog'

const STATE_FILE = join(LOCAL_DIR, 'listen.json')

export type ListenWindow = { until: number; by: string }
let windows: Record<string, ListenWindow> = readCache(STATE_FILE, {})
// Where each channel was read up to, and when that read happened.
const cursors = new Map<string, { id: string; at: number }>()
// Commands count only while the reading keeps up. After a longer gap (the emergency switch, a
// channel in backoff, a PC asleep) the reader starts again from "now", so nothing that came in
// meanwhile is acted on (audit v0.5.0 cost-truth-1). Longer than a few missed reads at the
// slowest poll setting (30 s).
const STALE_MS = 2 * 60_000
const failures = new Map<string, number>()
let ticks = 0
let started = false

const save = () => writeJson(STATE_FILE, windows)
export const listenWindows = () => ({ ...windows })

export const ACTIVE_CMD = /^\s*[/!](?:active|ฟัง)(?:\s+(\d{1,4}))?\s*$/i
export const QUIET_CMD = /^\s*[/!](?:quiet|inactive|เงียบ)\s*$/i

function setRequireMention(channelId: string, value: boolean): void {
  const a = readAccess()
  const g = a.groups[channelId]
  if (!g || g.requireMention === value) return
  g.requireMention = value
  writeAccess(a)
}

export function startWindow(channelId: string, minutes: number, by: string): number {
  const until = Date.now() + minutes * 60_000
  windows[channelId] = { until, by }
  save()
  setRequireMention(channelId, false)
  devlog.info('listen.window', { actor: by, result: 'open', channel: channelId, minutes })
  return until
}

// Ends a window and puts the channel back to what its mode says. access.json goes first: if
// that write fails the window is still recorded, so the next tick retries instead of leaving
// the channel listening to everything with nothing left to end it.
export function endWindow(channelId: string, reason = 'ended'): boolean {
  const had = !!windows[channelId]
  setRequireMention(channelId, wantsRequireMention(channelId, false))
  delete windows[channelId]
  save()
  if (had) devlog.info('listen.window', { result: 'close', channel: channelId, reason })
  return had
}

// Before the app stops (POST /internal/shutdown from discord-bot.ps1 settings-stop): an open
// window with no app left to close it would keep the channel hearing every message (audit R-5).
// The windows stay saved, so the next start re-opens those not yet over (reconcile below).
export function suspendWindows(): number {
  const ids = Object.keys(windows)
  for (const id of ids) setRequireMention(id, wantsRequireMention(id, false))
  if (ids.length) devlog.info('listen.window', { result: 'suspend', channels: ids })
  return ids.length
}

// The app is the only writer of requireMention; anything else that changed it (the plugin's
// own /discord:access, a stale write) is put back to what mode + window say.
function reconcile(): void {
  const a = readAccess()
  let changed = false
  for (const [id, g] of Object.entries(a.groups)) {
    const want = wantsRequireMention(id, !!(windows[id] && windows[id].until > Date.now()))
    if (g.requireMention !== want) { g.requireMention = want; changed = true }
  }
  if (changed) writeAccess(a)
}

// "/active 0" or no number means the channel's default; the simulator in app.js uses the same rule.
export const windowMinutes = (asked: number, m: { activeDefault: number; activeMax: number }) =>
  Math.max(1, Math.min(m.activeMax, asked > 0 ? asked : m.activeDefault))

export async function postToChannel(channelId: string, content: string, replyTo?: string): Promise<void> {
  if (SAFE) { console.log(`[safe mode] post to ${channelId} not sent: ${content.split('\n')[0]}`); return }
  await discord(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      content,
      allowed_mentions: { parse: [] },
      ...(replyTo ? { message_reference: { message_id: replyTo, fail_if_not_exists: false } } : {}),
    }),
  })
}

export const clock = (ms: number) => new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })

// Owners always; otherwise the channel's own list, or the DM allowlist when the channel is
// open to everyone (so an open channel can't be flipped to listen-all by anybody).
function canControl(channelId: string, userId: string): boolean {
  if (readConfig().owners.includes(userId)) return true
  const a = readAccess()
  const g = a.groups[channelId]
  if (!g) return false
  return g.allowFrom.length ? g.allowFrom.includes(userId) : a.allowFrom.includes(userId)
}

export async function pollChannel(channelId: string, now = Date.now()): Promise<void> {
  const mode = channelModeOf(channelId)
  const c = cursors.get(channelId)
  const cursor = c && now - c.at < STALE_MS ? c.id : undefined
  const msgs: any[] = await discord(cursor ? `/channels/${channelId}/messages?after=${cursor}&limit=50` : `/channels/${channelId}/messages?limit=1`)
  msgs.sort((x, y) => (BigInt(x.id) < BigInt(y.id) ? -1 : 1))
  // An empty channel still gets a "now" cursor (a snowflake made from the clock), or its very
  // first message, even an /active, would only become the cursor and never be acted on. An empty
  // read keeps the cursor and counts as keeping up.
  const newest = msgs.length ? msgs[msgs.length - 1].id : (cursor ?? String((BigInt(now) - 1420070400000n) << 22n))
  cursors.set(channelId, { id: newest, at: now })
  if (!cursor) return // the first read only finds where "now" is; history is never acted on

  for (const m of msgs) {
    if (m.author?.bot) continue
    const text = String(m.content ?? '')
    const active = text.match(ACTIVE_CMD)
    if (!active && !QUIET_CMD.test(text)) continue
    if (!canControl(channelId, m.author.id)) continue // silently ignored, like the plugin does
    if (active) {
      const asked = Number(active[1] ?? 0)
      const minutes = windowMinutes(asked, mode)
      const until = startWindow(channelId, minutes, m.author.id)
      adminLog(m.author.id, 'เปิดโหมดฟังทุกข้อความ (คำสั่งใน Discord)', `${channelId} · ${minutes} นาที`)
      const capped = asked > mode.activeMax ? ` (ตั้งได้สูงสุด ${mode.activeMax} นาที)` : ''
      // A failed confirmation must not stop the loop: a /quiet later in this batch still counts.
      await postToChannel(channelId, `👂 บอตจะฟังทุกข้อความในห้องนี้ ${minutes} นาที ถึง ${clock(until)}${capped}\nไม่ต้อง @mention ระหว่างนี้ · พิมพ์ /quiet เพื่อหยุดก่อนเวลา`, m.id).catch(() => {})
    } else {
      const had = endWindow(channelId, 'quiet command')
      if (had) adminLog(m.author.id, 'หยุดโหมดฟัง (คำสั่งใน Discord)', channelId)
      await postToChannel(channelId, had ? '🔇 หยุดฟังแล้ว กลับไปโหมดต้องเรียกบอตก่อน' : 'ตอนนี้บอตไม่ได้อยู่ในโหมดฟังทุกข้อความ', m.id).catch(() => {})
    }
  }
}

async function tick(): Promise<void> {
  ticks++
  const now = Date.now()
  for (const [id, w] of Object.entries(windows)) {
    if (w.until > now) continue
    endWindow(id, 'expired')
    adminLog('system', 'หมดเวลาโหมดฟัง', id)
    await postToChannel(id, '⏱️ หมดเวลาฟังทุกข้อความ กลับไปโหมดต้องเรียกบอตก่อน').catch(() => {})
  }
  if (ticks % 10 === 0) reconcile()

  // The emergency switch (DM policy "disabled") also stops /active handling.
  if (readAccess().dmPolicy === 'disabled') return
  const groups = readAccess().groups
  const targets = Object.entries(readConfig().channelModes).filter(([id, m]) => m.mode === 'activatable' && groups[id]).map(([id]) => id)
  for (const id of cursors.keys()) if (!targets.includes(id)) cursors.delete(id)
  for (const id of targets) {
    const fails = failures.get(id) ?? 0
    if (fails >= 3 && ticks % 10 !== 0) continue // back off from a channel that keeps failing
    try {
      await pollChannel(id)
      failures.delete(id)
    } catch (e) {
      failures.set(id, fails + 1)
      if (fails === 2) console.error(`listen: channel ${id}: ${(e as Error).message}`)
    }
  }
}

export function startListening(): void {
  if (started || SAFE) return
  started = true
  // A restart mid-window keeps the channel open until the saved end time; windows that ended
  // while the app was down are closed by the first tick.
  reconcile()
  const loop = async () => {
    try { await tick() } catch (e) { console.error(`listen: ${(e as Error).message}`) }
    setTimeout(loop, settings().listen.pollSeconds * 1000) // read every tick: a change applies at once
  }
  void loop()
}

export const pollFailures = () => Object.fromEntries(failures)
