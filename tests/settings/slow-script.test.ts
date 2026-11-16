// A page waits for the bot script as long as the app itself does. Bun closes a connection that carried
// nothing for 10 seconds, also while a handler is still working, and the page then sees a reset in place
// of the app's answer. GitHub's machine showed it on 2026-11-10: `discord-bot.ps1 state` took over 10
// seconds there. Here a stand-in for PowerShell that answers after 13 seconds does the same on any PC.
// The 13 seconds are the test: it must wait past the 10 of Bun's own limit to prove the answer still comes,
// so this file cannot be made shorter. In a parallel run it costs one worker, and no time of the whole run
// as long as another file is longer.
// First: the app's code reads its folders when it is first loaded, and they must be a test's own (lib/infra/paths.ts).
import './setup'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import * as C from '../../settings-app/lib/contract/app'
import { socketWaitSec } from '../../settings-app/lib/script'
import { testPort } from '../port'
import { startFixture } from '../web-fixture'
import { standInBuilt, type Answer } from './stand-in-build'

const SLOW_MS = 13_000
const PORT = testPort(1)
let app: ReturnType<typeof startFixture> | null = null
let cookie = ''

// The app starts `powershell.exe` by name, so a program of that name earlier on the path stands in: the one
// every test file uses, built once for the PC by a hook of its own (./stand-in-build.ts). The hook below is
// for starting the app.
const standIn = standInBuilt()
beforeAll(async () => {
  const pathKey = Object.keys(process.env).find(k => k.toLowerCase() === 'path') ?? 'Path'
  app = startFixture(PORT, 'ignore', {}, { [pathKey]: standIn() + delimiter + (process.env[pathKey] ?? '') })
  // Whatever the app asks the script, the answer comes after 13 seconds. Written before the app has started
  // its first program: the app is a process that has only just been asked to start.
  const slow: Answer = { waitMs: SLOW_MS, out: JSON.stringify({ running: false, serverUp: false, claudePids: [], serverPids: [], orphans: 0, since: null, tokenSet: false }) }
  writeFileSync(join(app.root, 'stand-in.json'), JSON.stringify(Object.fromEntries(['state', 'tunnel-status', 'funnel-status', 'launch-args', 'auth-status'].map(command => [command, slow]))))
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${app.base}/health`)).ok) break
    } catch { /* not up yet */ }
    await Bun.sleep(100)
  }
  const r = await fetch(app.base + C.AUTH.key, {
    method: 'POST',
    headers: { 'x-requested-with': 'settings-app', 'content-type': 'application/json', origin: app.base },
    body: JSON.stringify({ key: app.key }),
  })
  expect(r.status).toBe(200)
  cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
}, 60_000)
// The app is gone before its folder is removed. A stand-in that is still waiting to answer holds nothing in it.
afterAll(async () => { await app?.stop() })

describe('a script slower than 10 seconds', () => {
  test('the page still gets the app\'s answer', async () => {
    const t0 = performance.now()
    const r = await fetch(`${app!.base}/api/status`, { headers: { 'x-requested-with': 'settings-app', cookie } })
    expect(r.status).toBe(200)
    // Proof that the wait really was longer than Bun's 10 seconds, so the row cannot pass by being fast.
    expect(performance.now() - t0).toBeGreaterThan(10_500)
  }, 45_000)

  test('someone not signed in is still answered at once', async () => {
    const t0 = performance.now()
    const r = await fetch(`${app!.base}/api/status`)
    expect(r.status).toBe(401)
    expect(performance.now() - t0).toBeLessThan(5_000)
  })
})

describe('how long a connection may wait for the app', () => {
  test('the script limit and a little more', () => {
    expect(socketWaitSec(60)).toBe(75)
    expect(socketWaitSec(30)).toBe(45)
    expect(socketWaitSec(240)).toBe(255)
  })
  test('over Bun\'s ceiling of 255 seconds the connection waits for the handler, which has its own limit', () => {
    expect(socketWaitSec(241)).toBe(0)
    expect(socketWaitSec(300)).toBe(0)
  })
})
