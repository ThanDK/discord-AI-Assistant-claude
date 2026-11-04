// The /active and /quiet reader (lib/listen.ts pollChannel): commands are acted on only while the
// reading keeps up. After a pause (the emergency switch, a channel in backoff, a PC asleep) it
// starts again from "now" and never acts on what came in meanwhile (audit v0.5.0 cost-truth-1).
// Discord is a fake fetch here, and safe mode posts nothing.
import './setup'
import { afterAll, beforeEach, expect, test } from 'bun:test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE, seed } from './setup'
import { listenWindows, pollChannel } from '../../settings-app/lib/listen'

const OWNER = '100000000000000001'
const realFetch = globalThis.fetch
let urls: string[] = []
let reply: unknown[] = []
const msg = (id: string, content: string) => ({ id, content, author: { id: OWNER } })

// Each test reads its own channel: the reader keeps its cursors for the life of the app.
function channel(n: number): string {
  const ch = String(200000000000000000n + BigInt(n))
  seed({
    config: { $schemaVersion: 5, owners: [OWNER], channelModes: { [ch]: { mode: 'activatable', activeDefault: 10, activeMax: 60 } } },
    access: { dmPolicy: 'allowlist', allowFrom: [], groups: { [ch]: { requireMention: true, allowFrom: [] } }, pending: {} },
  })
  // A placeholder, never sent anywhere: fetch is the fake below.
  writeFileSync(join(STATE, '.env'), 'DISCORD_BOT_TOKEN=placeholder\n')
  return ch
}

beforeEach(() => {
  urls = []
  reply = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input))
    return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
})
afterAll(() => { globalThis.fetch = realFetch })

test('the first read only finds "now"; a command after it opens a window', async () => {
  const ch = channel(1)
  const t = Date.now()
  reply = [msg('1000', '/active')]
  await pollChannel(ch, t)
  expect(urls[0]).toEndWith(`/channels/${ch}/messages?limit=1`)
  expect(listenWindows()[ch]).toBeUndefined()
  reply = [msg('1001', '/active 5')]
  await pollChannel(ch, t + 3000)
  expect(urls[1]).toContain('after=1000')
  expect(listenWindows()[ch]?.by).toBe(OWNER)
})

test('after a pause the reader starts from "now": a command from meanwhile is never acted on', async () => {
  const ch = channel(2)
  const t = Date.now()
  await pollChannel(ch, t)
  // Ten minutes without a read, then the backlog holds an /active from that time.
  reply = [msg('2000', '/active')]
  await pollChannel(ch, t + 10 * 60_000)
  expect(urls[1]).toEndWith(`/channels/${ch}/messages?limit=1`)
  expect(listenWindows()[ch]).toBeUndefined()
  // From there on, new commands count again.
  reply = [msg('2001', '/active')]
  await pollChannel(ch, t + 10 * 60_000 + 3000)
  expect(urls[2]).toContain('after=2000')
  expect(listenWindows()[ch]?.by).toBe(OWNER)
})

test('a quiet channel keeps up: empty reads keep the cursor live', async () => {
  const ch = channel(3)
  const t = Date.now()
  await pollChannel(ch, t)
  for (let i = 1; i <= 5; i++) await pollChannel(ch, t + i * 60_000)
  expect(urls.slice(1).every(u => u.includes('after='))).toBe(true)
  reply = [msg('9000000000000000000', '/active')]
  await pollChannel(ch, t + 5 * 60_000 + 3000)
  expect(listenWindows()[ch]?.by).toBe(OWNER)
})
