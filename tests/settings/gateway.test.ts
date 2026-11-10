// The app's gateway connection (lib/gateway.ts) against a fake gateway on this PC: the real
// @discordjs/ws client, nothing reaches Discord. It must ask for no intents, stay invisible, count
// every IDENTIFY across restarts, back off, and stop at its own ceiling far below Discord's limit.
import './setup'
import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP, seed } from './setup'
import { LIMITS, connectDelay, createGateway, identifyVerdict } from '../../settings-app/lib/gateway'

const DAY = 24 * 3600_000
const NOW = 1_800_000_000_000
const verdict = (stamps: number[], o: Partial<{ failures: number; remaining: number | null; resetAfter: number }> = {}) =>
  identifyVerdict(stamps, NOW, { failures: 0, remaining: 1000, ...o })

describe('when an IDENTIFY may go', () => {
  test('nothing used yet: go', () => expect(verdict([])).toEqual({ action: 'go' }))

  test('the ceiling is far below the 1000 that would reset the token', () => {
    expect(LIMITS.ceiling).toBeLessThanOrEqual(100)
    expect(LIMITS.reserve).toBeGreaterThanOrEqual(100)
  })

  test('at the ceiling it stops, and says when there is room again', () => {
    const stamps = Array.from({ length: LIMITS.ceiling }, (_, i) => NOW - i * 1000 - 3600_000)
    const v = verdict(stamps)
    expect(v.action).toBe('stop')
    if (v.action === 'stop') {
      expect(v.reason).toContain(String(LIMITS.ceiling))
      expect(v.retryMs).toBeGreaterThan(20 * 3600_000)
    }
  })

  test('one below the ceiling still goes; stamps older than 24 hours no longer count', () => {
    const old = Array.from({ length: LIMITS.ceiling }, (_, i) => NOW - DAY - 1000 - i)
    expect(verdict(old).action).toBe('go')
    const almost = Array.from({ length: LIMITS.ceiling - 1 }, (_, i) => NOW - 3600_000 - i)
    expect(verdict(almost).action).toBe('go')
  })

  test('Discord\'s own count stops it too: the plugin uses the same token', () => {
    const v = verdict([], { remaining: LIMITS.reserve - 1, resetAfter: 7 * 3600_000 })
    expect(v.action).toBe('stop')
    if (v.action === 'stop') expect(v.retryMs).toBe(7 * 3600_000)
    expect(verdict([], { remaining: LIMITS.reserve }).action).toBe('go')
    expect(verdict([], { remaining: null }).action).toBe('go')
  })

  test('each IDENTIFY in a row waits twice as long, up to the most', () => {
    const just = [NOW - 1000]
    expect(verdict(just, { failures: 0 })).toEqual({ action: 'wait', ms: 4000 })
    expect(verdict(just, { failures: 1 })).toEqual({ action: 'wait', ms: 9000 })
    expect(verdict(just, { failures: 3 })).toEqual({ action: 'wait', ms: 39000 })
    expect(verdict(just, { failures: 30 })).toEqual({ action: 'wait', ms: LIMITS.maxDelayMs - 1000 })
    expect(verdict([NOW - LIMITS.maxDelayMs], { failures: 30 })).toEqual({ action: 'go' })
  })

  test('failed connection attempts back off too, and the first one does not wait', () => {
    expect(connectDelay(0)).toBe(0)
    expect(connectDelay(1)).toBe(LIMITS.connectBaseMs)
    expect(connectDelay(2)).toBe(LIMITS.connectBaseMs * 2)
    expect(connectDelay(40)).toBe(LIMITS.connectMaxMs)
  })
})

// A fake gateway: HELLO on open, READY on IDENTIFY, unless a test wants otherwise.
type Fake = { url: string; identifies: any[]; resumes: any[]; opens: number; send(payload: unknown): void; closeAll(code: number): void; stop(): void; ready: boolean }
function fakeGateway(): Fake {
  const sockets = new Set<any>()
  const fake: Fake = {
    url: '', identifies: [], resumes: [], opens: 0, ready: true,
    send(p) { for (const s of sockets) s.send(JSON.stringify(p)) },
    closeAll(code) { for (const s of sockets) s.close(code) },
    stop() { server.stop(true) },
  }
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch(req, srv) { return srv.upgrade(req) ? undefined : new Response('no', { status: 400 }) },
    websocket: {
      open(ws) { fake.opens++; sockets.add(ws); ws.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 45000 } })) },
      close(ws) { sockets.delete(ws) },
      message(ws, raw) {
        const m = JSON.parse(String(raw))
        if (m.op === 2) {
          fake.identifies.push(m.d)
          if (fake.ready) ws.send(JSON.stringify({ op: 0, t: 'READY', s: 1, d: { v: 10, session_id: `s${fake.identifies.length}`, resume_gateway_url: fake.url, user: { id: '1' }, guilds: [], application: { id: '1', flags: 0 } } }))
        }
        if (m.op === 6) {
          fake.resumes.push(m.d)
          ws.send(JSON.stringify({ op: 0, t: 'RESUMED', s: 2, d: {} }))
        }
        if (m.op === 1) ws.send(JSON.stringify({ op: 11 }))
      },
    },
  })
  fake.url = `ws://127.0.0.1:${server.port}`
  return fake
}

const waitFor = async (what: string, ok: () => boolean, ms = 8000) => {
  const end = Date.now() + ms
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await Bun.sleep(20)
  }
}
// Short delays, the same rules.
const FAST = { baseDelayMs: 20, maxDelayMs: 200, connectBaseMs: 20, connectMaxMs: 100 }

describe('the connection', () => {
  const closers: (() => unknown)[] = []
  afterEach(async () => { for (const c of closers.splice(0)) await c() })

  function connect(fake: Fake, o: { file?: string; remaining?: number; limits?: Partial<typeof LIMITS>; got?: any[]; rest?: () => Promise<any> } = {}) {
    const file = o.file ?? join(TMP, `stamps-${Math.random()}.json`)
    const rest = { get: o.rest ?? (async () => ({ url: fake.url, shards: 1, session_start_limit: { total: 1000, remaining: o.remaining ?? 1000, reset_after: 3600_000, max_concurrency: 1 } })) }
    const gw = createGateway({ token: 'placeholder', rest, file, onInteraction: i => o.got?.push(i), limits: { ...FAST, ...o.limits } })
    closers.push(() => gw.destroy(), () => fake.stop())
    return { gw, file }
  }

  test('with the owner\'s switch on it asks for direct messages only, and passes on who wrote and where', async () => {
    seed({})
    const fake = fakeGateway()
    const wrote: any[] = []
    const got: any[] = []
    const rest = { get: async () => ({ url: fake.url, shards: 1, session_start_limit: { total: 1000, remaining: 1000, reset_after: 3600_000, max_concurrency: 1 } }) }
    const gw = createGateway({ token: 'placeholder', rest, file: join(TMP, `stamps-${Math.random()}.json`), onInteraction: i => got.push(i), onDirectMessage: m => wrote.push(m), limits: FAST })
    closers.push(() => gw.destroy(), () => fake.stop())
    void gw.start()
    await waitFor('READY', () => gw.status().state === 'ready')
    expect(fake.identifies[0].intents).toBe(4096)
    fake.send({ op: 0, t: 'MESSAGE_CREATE', s: 2, d: { content: 'in a server', guild_id: '300000000000000001', author: { id: '100000000000000001' }, channel_id: '200000000000000001' } })
    fake.send({ op: 0, t: 'MESSAGE_CREATE', s: 3, d: { content: 'the bot itself', author: { id: '100000000000000020', bot: true }, channel_id: '200000000000000001' } })
    fake.send({ op: 0, t: 'MESSAGE_CREATE', s: 4, d: { content: 'words that stay here', author: { id: '100000000000000001' }, channel_id: '200000000000000001' } })
    fake.send({ op: 0, t: 'INTERACTION_CREATE', s: 5, d: { id: '9', type: 2, data: { name: 'on' } } })
    await waitFor('the interaction', () => got.length === 1)
    expect(wrote).toEqual([{ authorId: '100000000000000001', channelId: '200000000000000001' }])
  })

  test('asks for no intents and no presence of its own, and delivers interactions', async () => {
    seed({})
    const fake = fakeGateway()
    const got: any[] = []
    const { gw, file } = connect(fake, { got })
    void gw.start()
    await waitFor('READY', () => gw.status().state === 'ready')
    expect(fake.identifies.length).toBe(1)
    expect(fake.identifies[0].intents).toBe(0)
    expect(fake.identifies[0].presence.status).toBe('invisible')
    expect(fake.identifies[0].shard).toEqual([0, 1])
    fake.send({ op: 0, t: 'MESSAGE_CREATE', s: 2, d: { content: 'never for this connection' } })
    fake.send({ op: 0, t: 'INTERACTION_CREATE', s: 3, d: { id: '9', type: 2, data: { name: 'on' } } })
    await waitFor('the interaction', () => got.length === 1)
    expect(got[0].id).toBe('9')
    expect(JSON.parse(readFileSync(file, 'utf8')).identifies.length).toBe(1)
    expect(gw.status().identifies).toBe(1)
  })

  test('a dropped connection resumes and does not spend an IDENTIFY', async () => {
    seed({})
    const fake = fakeGateway()
    const { gw } = connect(fake)
    void gw.start()
    await waitFor('READY', () => gw.status().state === 'ready')
    fake.closeAll(4000)
    await waitFor('RESUME', () => fake.resumes.length === 1)
    await waitFor('RESUMED', () => gw.status().state === 'ready')
    expect(fake.identifies.length).toBe(1)
    expect(fake.resumes[0].session_id).toBe('s1')
  })

  test('the count survives a restart: at the ceiling a new run never IDENTIFYs, and says so', async () => {
    seed({})
    const fake = fakeGateway()
    const file = join(TMP, 'full.json')
    writeFileSync(file, JSON.stringify({ identifies: Array.from({ length: 3 }, (_, i) => Date.now() - 1000 - i) }))
    const { gw } = connect(fake, { file, limits: { ceiling: 3 } })
    void gw.start()
    await waitFor('the stop', () => gw.status().state === 'stopped')
    expect(gw.status().reason).toContain('3 ครั้ง')
    await Bun.sleep(150)
    expect(fake.identifies.length).toBe(0)
    expect(gw.status().state).toBe('stopped')
    expect(JSON.parse(readFileSync(file, 'utf8')).identifies.length).toBe(3)
  })

  test('sessions that fail right away stop at the ceiling, with the count on disk', async () => {
    seed({})
    const fake = fakeGateway()
    fake.ready = false
    const { gw, file } = connect(fake, { limits: { ceiling: 3 } })
    void gw.start()
    await waitFor('the first IDENTIFY', () => fake.identifies.length === 1)
    for (let n = 2; n <= 3; n++) {
      await Bun.sleep(30)
      fake.send({ op: 9, d: false })
      await waitFor(`IDENTIFY ${n}`, () => fake.identifies.length === n)
    }
    await Bun.sleep(30)
    fake.send({ op: 9, d: false })
    await waitFor('the stop', () => gw.status().state === 'stopped')
    expect(fake.identifies.length).toBe(3)
    expect(JSON.parse(readFileSync(file, 'utf8')).identifies.length).toBe(3)
  })

  test('Discord says few are left for this token: no IDENTIFY', async () => {
    seed({})
    const fake = fakeGateway()
    const { gw } = connect(fake, { remaining: LIMITS.reserve - 1 })
    void gw.start()
    await waitFor('the stop', () => gw.status().state === 'stopped')
    expect(fake.identifies.length).toBe(0)
    expect(gw.status().reason).toContain(String(LIMITS.reserve - 1))
  })

  test('a token Discord refuses stays down instead of trying again', async () => {
    seed({})
    const fake = fakeGateway()
    fake.ready = false
    const { gw, file } = connect(fake)
    void gw.start()
    await waitFor('the IDENTIFY', () => fake.identifies.length === 1)
    fake.closeAll(4004)
    await waitFor('the stop', () => gw.status().state === 'stopped')
    expect(gw.status().reason).toContain('Authentication failed')
    await Bun.sleep(150)
    expect(fake.identifies.length).toBe(1)
    expect(existsSync(file)).toBe(true)
    rmSync(file)
  })

  test('nothing to connect to: it keeps trying with growing gaps and spends no IDENTIFY', async () => {
    seed({})
    const fake = fakeGateway()
    const url = fake.url
    fake.stop()
    const file = join(TMP, 'none.json')
    let calls = 0
    const gw = createGateway({
      token: 'placeholder', file, onInteraction: () => {}, limits: FAST,
      rest: { get: async () => { calls++; return { url, shards: 1, session_start_limit: { total: 1000, remaining: 1000, reset_after: 1000, max_concurrency: 1 } } } },
    })
    closers.push(() => gw.destroy())
    void gw.start()
    await Bun.sleep(300)
    expect(gw.status().state).toBe('connecting')
    expect(existsSync(file)).toBe(false)
    expect(calls).toBeGreaterThan(0)
  })

  test('GET /gateway/bot failing at the start: not connected, retried, and nothing counted', async () => {
    seed({})
    const fake = fakeGateway()
    let calls = 0
    const { gw, file } = connect(fake, { rest: async () => { calls++; throw new Error('network') } })
    void gw.start()
    await waitFor('a retry', () => calls >= 2)
    expect(gw.status().state).toBe('connecting')
    expect(fake.opens).toBe(0)
    expect(existsSync(file)).toBe(false)
  })
})
