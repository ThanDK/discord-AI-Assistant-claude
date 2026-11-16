// The app's own connection to Discord's gateway, only to receive slash commands (docs/ADR-004).
// Interactions reach an app either over the gateway or over one webhook URL, never both, and a
// webhook URL would stop the plugin's Allow/Deny buttons (plugin server.ts:747). So the app opens a
// second connection on the bot's token with no intents: it receives interactions and nothing else,
// no messages and no member events. The plugin drops every interaction that is not a button
// (server.ts:748), and lib/slash.ts drops every interaction that is not a command.
//
// One exception, and only when the owner switched it on ("รับคำขอคุยจากคนใหม่", access.requests): the
// connection then asks for DIRECT_MESSAGES, so the app learns that someone who is not on the list
// wrote to the bot and can answer them itself (lib/pairing.ts). With that intent Discord sends every
// DM of the bot here, so directMessageOf() below lets exactly two ids out of a message, who wrote and
// in which DM, and nothing else of it is read, kept or logged.
//
// Every IDENTIFY counts against a limit for the whole token: 1000 in 24 hours, and past it Discord
// ends all sessions and resets the token, which would take the bot down. So this connection has
// its own ceiling far below that, kept in a file so a restart does not forget it, and it waits
// longer after each IDENTIFY that did not last. RESUME does not count and is not limited here.
import { WebSocketManager, WebSocketShardEvents } from '@discordjs/ws'
import { readCache, writeJson } from './infra/json-file'
import { devlog } from './infra/devlog'

export const LIMITS = {
  // Our own IDENTIFYs per 24 hours: a tenth of Discord's limit, because the plugin's count too.
  ceiling: 100,
  // Stop when Discord says fewer than this are left for the token, whoever used them.
  reserve: 200,
  windowMs: 24 * 3600_000,
  // Discord allows one IDENTIFY per 5 s for a bot of this size (max_concurrency 1).
  baseDelayMs: 5_000,
  maxDelayMs: 15 * 60_000,
  // A session that lived this long counts as healthy: the next IDENTIFY starts from the base delay.
  stableMs: 5 * 60_000,
  // Between connection attempts that never reached READY or RESUMED.
  connectBaseMs: 2_000,
  connectMaxMs: 5 * 60_000,
}
export type Limits = typeof LIMITS

export type IdentifyVerdict =
  | { action: 'go' }
  | { action: 'wait'; ms: number }
  | { action: 'stop'; reason: string; retryMs: number }

const inWindow = (stamps: number[], now: number, l: Limits) => stamps.filter(t => t > now - l.windowMs)

// May this connection send an IDENTIFY now? Pure: `stamps` come from the file, `remaining` and
// `resetAfter` from Discord's session_start_limit (null when GET /gateway/bot could not answer).
export function identifyVerdict(stamps: number[], now: number, o: { failures: number; remaining: number | null; resetAfter?: number }, l: Limits = LIMITS): IdentifyVerdict {
  const recent = inWindow(stamps, now, l)
  if (recent.length >= l.ceiling) {
    return { action: 'stop', reason: `เชื่อมต่อใหม่ครบเพดาน ${l.ceiling} ครั้งใน 24 ชั่วโมงแล้ว จึงหยุดเชื่อมต่อเพื่อไม่ให้ Discord รีเซ็ต token`, retryMs: Math.max(60_000, Math.min(...recent) + l.windowMs - now) }
  }
  if (o.remaining !== null && o.remaining < l.reserve) {
    return { action: 'stop', reason: `Discord บอกว่าเหลือโควตาเชื่อมต่อของ token นี้อีก ${o.remaining} ครั้ง จึงหยุดเชื่อมต่อเพื่อไม่ให้ token ถูกรีเซ็ต`, retryMs: Math.max(60_000, o.resetAfter ?? 3600_000) }
  }
  const spacing = Math.min(l.maxDelayMs, l.baseDelayMs * 2 ** o.failures)
  const last = recent.length ? Math.max(...recent) : 0
  return last && now - last < spacing ? { action: 'wait', ms: spacing - (now - last) } : { action: 'go' }
}

export const connectDelay = (failures: number, l: Limits = LIMITS) => (failures > 0 ? Math.min(l.connectMaxMs, l.connectBaseMs * 2 ** (failures - 1)) : 0)

export type GatewayState = 'connecting' | 'ready' | 'stopped'
export type GatewayStatus = { state: GatewayState; reason: string | null; since: number; identifies: number; ceiling: number }

export type GatewayOptions = {
  token: string
  // Only GET /gateway/bot goes through this: the app's own REST helper, not a second client.
  rest: { get(route: string): Promise<any> }
  // Where the IDENTIFY times are kept across restarts.
  file: string
  onInteraction: (interaction: any) => void
  // Given: the connection asks for DIRECT_MESSAGES and reports who wrote to the bot in a DM.
  onDirectMessage?: (m: DirectMessage) => void
  onReady?: () => void
  limits?: Partial<Limits>
}

export const DIRECT_MESSAGES = 1 << 12
export type DirectMessage = { authorId: string; channelId: string }
// All that leaves a MESSAGE_CREATE: a person (never a bot, so never the bot's own lines) and the DM
// they wrote in. A message in a server has a guild_id and is not one.
export function directMessageOf(d: any): DirectMessage | null {
  if (!d || d.guild_id != null || d.author?.bot === true || d.webhook_id != null) return null
  const authorId = d.author?.id
  const channelId = d.channel_id
  return typeof authorId === 'string' && /^\d{17,20}$/.test(authorId) && typeof channelId === 'string' && /^\d{17,20}$/.test(channelId) ? { authorId, channelId } : null
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

export function createGateway(o: GatewayOptions) {
  const l: Limits = { ...LIMITS, ...o.limits }
  const readStamps = () => {
    const list = readCache<{ identifies?: unknown }>(o.file, {}).identifies
    return Array.isArray(list) ? list.filter((t): t is number => typeof t === 'number' && Number.isFinite(t)) : []
  }
  let state: GatewayState = 'connecting'
  let reason: string | null = null
  let since = Date.now()
  const setState = (next: GatewayState, why: string | null = null) => {
    if (next === state && why === reason) return
    state = next
    reason = why
    since = Date.now()
    devlog[next === 'stopped' ? 'warn' : 'info']('gateway.state', { result: next, ...(why ? { error: why } : {}) })
  }

  let session: any = null
  let failures = 0 // IDENTIFYs in a row that did not last
  let readyAt = 0
  let socketUp = false // HELLO seen on this connection
  let attempting = false
  let established = false // READY or RESUMED on this connection
  let connectFailures = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  // No presence of its own: while the bot is off the app is still connected, and the bot must not
  // look online because of it. LOCAL-RUN checks this next to the plugin's connection on Discord.
  const manager = new WebSocketManager({
    token: o.token,
    intents: o.onDirectMessage ? DIRECT_MESSAGES : 0,
    rest: o.rest as any,
    shardCount: 1,
    shardIds: [0],
    initialPresence: { status: 'invisible' as any, since: null, activities: [], afk: false },
    buildIdentifyThrottler: () => ({ waitForIdentify: (_shard: number, signal: AbortSignal) => gate(signal) }),
    // Called right before each connection attempt (and, once connected, for every event: those never
    // wait). The one hook the library has there: without it a network failure retries every 500 ms.
    retrieveSessionInfo: async () => {
      if (!socketUp) {
        attempting = true
        const ms = connectDelay(connectFailures, l)
        if (ms) await sleep(ms)
      }
      return session
    },
    updateSessionInfo: (_shard: number, info: any) => { session = info },
  })

  const scheduleStart = (ms: number) => {
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = setTimeout(() => { retryTimer = null; void start() }, ms)
  }

  // Inside `await waitForIdentify` the connection is open and nothing is waiting on a timer, so
  // destroying it here ends it cleanly. The close aborts `signal`, which ends this wait.
  async function stopAt(reasonText: string, retryMs: number, signal: AbortSignal): Promise<never> {
    setState('stopped', reasonText)
    scheduleStart(retryMs)
    void Promise.resolve(manager.destroy({ reason: 'identify ceiling' })).catch(() => {})
    await new Promise<void>(r => (signal.aborted ? r() : signal.addEventListener('abort', () => r(), { once: true })))
    throw new Error('stopped')
  }

  async function gate(signal: AbortSignal): Promise<void> {
    for (;;) {
      if (signal.aborted) throw new Error('closed')
      const now = Date.now()
      if (readyAt && now - readyAt >= l.stableMs) failures = 0
      const stamps = readStamps()
      // Discord's own count covers the plugin too. No answer: wait rather than IDENTIFY blind.
      let limit: { remaining?: unknown; reset_after?: unknown } | null
      try { limit = (await o.rest.get('/gateway/bot'))?.session_start_limit ?? null } catch { limit = null }
      const remaining = typeof limit?.remaining === 'number' ? limit.remaining : null
      if (remaining === null && inWindow(stamps, now, l).length) {
        await sleep(Math.min(l.maxDelayMs, l.baseDelayMs * 2 ** failures))
        continue
      }
      const v = identifyVerdict(stamps, now, { failures, remaining, resetAfter: typeof limit?.reset_after === 'number' ? limit.reset_after : undefined }, l)
      if (v.action === 'stop') return stopAt(v.reason, v.retryMs, signal)
      if (v.action === 'wait') { await sleep(v.ms); continue }
      // Written before it is sent: an IDENTIFY that was sent must never go uncounted.
      writeJson(o.file, { identifies: [...inWindow(stamps, now, l), now] })
      failures++
      readyAt = 0
      return
    }
  }

  manager.on(WebSocketShardEvents.Hello, () => { socketUp = true })
  manager.on(WebSocketShardEvents.Ready, () => {
    established = true
    connectFailures = 0
    readyAt = Date.now()
    setState('ready')
    o.onReady?.()
  })
  manager.on(WebSocketShardEvents.Resumed, () => {
    established = true
    connectFailures = 0
    setState('ready')
  })
  manager.on(WebSocketShardEvents.Closed, () => {
    if (attempting && !established) connectFailures++
    socketUp = false
    attempting = false
    established = false
    if (state !== 'stopped') setState('connecting')
  })
  // Only the close codes that will not get better by themselves come here (a bad token, intents),
  // and the library does not reconnect after them: stays down until the app starts again.
  manager.on(WebSocketShardEvents.Error, (e: Error) => setState('stopped', `Discord ไม่รับการเชื่อมต่อ: ${e.message}`))
  manager.on(WebSocketShardEvents.SocketError, () => {})
  manager.on(WebSocketShardEvents.Dispatch, (p: any) => {
    if (p?.t === 'MESSAGE_CREATE' && o.onDirectMessage) {
      const m = directMessageOf(p.d)
      if (m) { try { o.onDirectMessage(m) } catch (e) { devlog.warn('pairing.request', { result: 'failed', error: (e as Error).message }) } }
      return
    }
    if (p?.t !== 'INTERACTION_CREATE') return
    try { o.onInteraction(p.d) } catch (e) { devlog.warn('slash.interaction', { result: 'failed', error: (e as Error).message }) }
  })

  async function start(): Promise<void> {
    if (state !== 'ready') setState('connecting')
    try {
      await manager.connect()
    } catch (e) {
      // GET /gateway/bot failed before any connection, or a fatal close already said why.
      if (state === 'stopped') return
      connectFailures++
      devlog.warn('gateway.connect', { result: 'failed', error: (e as Error).message })
      scheduleStart(connectDelay(connectFailures, l))
    }
  }

  return {
    start,
    status: (): GatewayStatus => ({ state, reason, since, identifies: inWindow(readStamps(), Date.now(), l).length, ceiling: l.ceiling }),
    // For tests and a stopping app: the connection and any planned retry.
    async destroy() {
      if (retryTimer) clearTimeout(retryTimer)
      setState('stopped', 'ปิดแล้ว')
      await Promise.resolve(manager.destroy({ reason: 'closing' })).catch(() => {})
    },
  }
}
