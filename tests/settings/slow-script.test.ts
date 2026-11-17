// A page's /api/status waits for the bot script as long as the app itself does. Bun closes a connection that carried
// nothing for 10 seconds, also while a handler is still working, and the page then sees a reset in place
// of the app's answer. GitHub's machine showed it on 2026-11-10: `discord-bot.ps1 state` took over 10
// seconds there. Here a stand-in for PowerShell that answers after 13 seconds does the same on any PC.
// The 13 seconds are the test: it must wait past the 10 of Bun's own limit to prove the answer still comes,
// so this file cannot be made shorter. Two of its tests wait for a whole run: the status's own, and an older run
// that ends after a newer one; with the waits of CACHE_SEC between runs the file took 33 seconds on 2026-11-17
// (16 before those tests). In a parallel run it costs one worker, and no time of the whole run as long as another
// file is longer.
// First: the app's code reads its folders when it is first loaded, and they must be a test's own (lib/infra/paths.ts).
import './setup'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { delimiter, join, relative } from 'node:path'
import * as C from '../../settings-app/lib/contract/app'
import { writeFileAtomic, writeJson } from '../../settings-app/lib/infra/json-file'
import { ROOT } from '../../settings-app/lib/infra/paths'
import { socketWaitSec } from '../../settings-app/lib/script'
import { LEAF, getAt, setAt } from '../../settings-app/lib/settings/leaves'
import { RESTART_FILE } from '../../settings-app/lib/store'
import { testPort } from '../port'
import { startFixture } from '../web-fixture'
import { standInBuilt, type Answer } from './stand-in-build'

const SLOW_MS = 13_000
const PORT = testPort(1)
let app: ReturnType<typeof startFixture> | null = null
let cookie = ''

// How long the app reuses one answer of the script, set to the least the schema allows, so the test of a page
// that opens while the app asks again waits as little as the app itself lets it. Read from the schema, where
// the setting is kept too (its `at`), as lib/settings/service.ts bounds() reads a number setting's limits.
const CACHE = LEAF.get('system.statusCacheSec')!
const CACHE_SEC: number = (() => {
  let s: any = CACHE.schema
  while (typeof s?.minValue !== 'number' && typeof s?.unwrap === 'function') s = s.unwrap()
  return s.minValue
})()
const CONFIG: Record<string, any> = {}
setAt(CONFIG, CACHE.meta.at!, CACHE_SEC)
// The limit of a test that may wait for the script on code that waits for it: two whole waits and the reuse
// time, so such a test fails on its own assertion and not on bun's clock.
const LIMIT_MS = 2 * SLOW_MS + CACHE_SEC * 1000
const signedIn = () => ({ 'x-requested-with': 'settings-app', cookie })
// The step of a loop that looks again until something is there.
const POLL_MS = 100
// How many times the app has started the script's `state`: the stand-in writes one line as it starts, before
// its wait (./stand-in-build.ts).
function stateRuns(): number {
  try {
    return readFileSync(join(app!.root, 'stand-in.calls'), 'utf8').split('\n').filter(l => l.trim() && JSON.parse(l).command === 'state').length
  } catch { return 0 }
}
// A page that opens: how long it waited, and the bot's status it was given.
async function openPage(): Promise<{ ms: number; status: any }> {
  const t0 = performance.now()
  const r = await fetch(`${app!.base}/api/state`, { headers: signedIn() })
  expect(r.status).toBe(200)
  return { ms: performance.now() - t0, status: (await r.json()).status }
}

// What the script's `state` says: the made-up bot is off, unless a test says otherwise.
const stateOut = (bot: Record<string, unknown> = {}) => JSON.stringify({ running: false, serverUp: false, claudePids: [], serverPids: [], orphans: 0, since: null, tokenSet: false, ...bot })
// Whatever the app asks the script, the answer comes after 13 seconds.
const SLOW: Answer = { waitMs: SLOW_MS, out: stateOut() }
// A bot that runs, started when this file did: what `state` says at once in the last two tests.
const STARTED = new Date().toISOString()
const RUNNING = stateOut({ running: true, serverUp: true, since: STARTED })
// Sets what `state` answers, and every other command as slow as at the start. The stand-in reads this file as it
// starts, so a run that is going keeps the answer it read. Written whole and then put in place, as the app writes
// its own files: a stand-in that starts at that moment reads the old answer or the new one, never half a file.
function answerState(state: Answer): void {
  const slow = Object.fromEntries(['state', 'tunnel-status', 'funnel-status', 'launch-args', 'auth-status'].map(command => [command, SLOW]))
  writeFileAtomic(join(app!.root, 'stand-in.json'), JSON.stringify({ ...slow, state }))
}

// The app starts `powershell.exe` by name, so a program of that name earlier on the path stands in: the one
// every test file uses, built once for the PC by a hook of its own (./stand-in-build.ts). The hook below is
// for starting the app.
const standIn = standInBuilt()
beforeAll(async () => {
  const pathKey = Object.keys(process.env).find(k => k.toLowerCase() === 'path') ?? 'Path'
  app = startFixture(PORT, 'ignore', CONFIG, { [pathKey]: standIn() + delimiter + (process.env[pathKey] ?? '') })
  // Whatever the app asks the script, the answer comes after 13 seconds. Written before the app has started
  // its first program: the app is a process that has only just been asked to start.
  answerState(SLOW)
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${app.base}/health`)).ok) break
    } catch { /* not up yet */ }
    await Bun.sleep(POLL_MS)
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
  // First, on an app that has just started and has no answer yet: the page waits for no script (GitHub's machine
  // took over 5 seconds to show the menu, tests/flow/pages.flow.ts). It is told the app is checking, with no
  // `running` at all, so no page can take it for a bot that is off; the first answer is on its way.
  // Two pages open at the same moment, as two tabs do when the browser starts again: between them they start one
  // run of the script, not one each. The test after this counts them, once every run has long written its line.
  test('two pages of an app that has just started open at once and are told the app is checking', async () => {
    for (const page of await Promise.all([openPage(), openPage()])) {
      expect(page.ms).toBeLessThan(SLOW_MS / 2)
      expect(page.status.checking).toBe(true)
      expect(Object.hasOwn(page.status, 'running')).toBe(false)
    }
  }, LIMIT_MS)

  // /api/status still waits for the script. It asks once the pages' run is older than CACHE_SEC, so it always starts
  // a run of its own and waits for the whole of it: longer than Bun's 10 seconds.
  test('the page still gets the app\'s answer', async () => {
    await Bun.sleep(CACHE_SEC * 1000)
    const t0 = performance.now()
    const r = await fetch(`${app!.base}/api/status`, { headers: { 'x-requested-with': 'settings-app', cookie } })
    expect(r.status).toBe(200)
    // Proof that the wait really was longer than Bun's 10 seconds, so the row cannot pass by being fast.
    expect(performance.now() - t0).toBeGreaterThan(10_500)
    // Worked out from the same answer, so a page that opened while the app was checking learns it here.
    expect(typeof (await r.json()).needsRestart).toBe('boolean')
    // Both runs have answered, so each wrote its line long ago: the one of the two pages, and this one. Pages that
    // each set a run going of their own would have made three.
    expect(stateRuns()).toBe(2)
  }, 45_000)

  test('someone not signed in is still answered at once', async () => {
    const t0 = performance.now()
    const r = await fetch(`${app!.base}/api/status`)
    expect(r.status).toBe(401)
    expect(performance.now() - t0).toBeLessThan(5_000)
  })

  // Then, once an answer has come and is older than the app may reuse it: a page that opens takes it at once and
  // the app asks the script again; a second page that opens while that run is still going also takes it at once.
  // The second page is the one that waited for the whole script before (5.9 seconds measured).
  test('a page opened while the app asks the script again takes the last answer at once', async () => {
    const values = (await (await fetch(`${app!.base}/api/settings`, { headers: signedIn() })).json()).values
    expect(getAt(values, CACHE.path)).toBe(CACHE_SEC)
    // The last answer came with the test before, so after this it is older than CACHE_SEC.
    await Bun.sleep(CACHE_SEC * 1000)
    const before = stateRuns()
    const first = await openPage()
    expect(first.ms).toBeLessThan(SLOW_MS / 2)
    expect(first.status.checking).toBeUndefined()
    expect(typeof first.status.running).toBe('boolean')
    const second = await openPage()
    expect(second.ms).toBeLessThan(SLOW_MS / 2)
    expect(second.status).toEqual(first.status)
    // ...and the first page did set the fresh run going: the stand-in has been started once more.
    for (const end = performance.now() + SLOW_MS / 2; stateRuns() === before && performance.now() < end;) await Bun.sleep(POLL_MS)
    expect(stateRuns()).toBeGreaterThan(before)
  }, LIMIT_MS)

  // A run that started earlier and ends later must not put its older answer back over a newer one: with a script as
  // slow as on GitHub's machine, a page would show the bot as off again some seconds after it had shown it running.
  test('an older run that ends after a newer one does not put its older answer back', async () => {
    // The run of the test before is older than CACHE_SEC after this, so a status asked now starts a run of its own.
    await Bun.sleep(CACHE_SEC * 1000)
    const before = stateRuns()
    let ended = false
    const older = fetch(`${app!.base}/api/status`, { headers: signedIn() })
      .then(async r => { expect(r.status).toBe(200); return (await r.json()).bot })
      .finally(() => { ended = true })
    // Its stand-in has started, and so has read its slow answer, before the answer changes (./stand-in-build.ts).
    for (const end = performance.now() + SLOW_MS / 2; stateRuns() === before && performance.now() < end;) await Bun.sleep(POLL_MS)
    expect(stateRuns()).toBeGreaterThan(before)
    // Every run from now on is told at once that the bot runs. Once that run is older than CACHE_SEC, a page that
    // opens starts a newer one.
    answerState({ out: RUNNING })
    await Bun.sleep(CACHE_SEC * 1000)
    let running = false
    while (!running && !ended) {
      running = (await openPage()).status.running === true
      if (!running) await Bun.sleep(POLL_MS)
    }
    // The newer run answered while the older one was still going: the case this test is about, so it cannot pass
    // by having missed it.
    expect(running).toBe(true)
    expect(ended).toBe(false)
    // No page opens while the older run ends: it could set yet another run going, whose answer would cover the
    // one the older run put back. The status that waited for the older run gets that run's own answer...
    expect((await older).running).toBe(false)
    // ...and a page that opens once it has ended is still told the newer one.
    expect((await openPage()).status.running).toBe(true)
  }, LIMIT_MS)

  // Whether the bot needs a restart: the time of the last change that only reaches the bot when it starts again
  // (lib/store.ts markRestartNeeded) against the time it started, worked out from the answer the status carries.
  test('the status says the bot needs a restart only when a change came after the bot started', async () => {
    // The same answer as in the test before: whichever run this status takes, the bot runs since STARTED.
    answerState({ out: RUNNING })
    // The app keeps the mark in its own folder. This process's RESTART_FILE is in the test's own folder (./setup).
    const mark = join(app!.root, relative(ROOT, RESTART_FILE))
    const needsRestart = async (): Promise<unknown> => {
      const r = await fetch(`${app!.base}/api/status`, { headers: signedIn() })
      expect(r.status).toBe(200)
      const body = await r.json()
      expect(body.bot.running).toBe(true)
      expect(body.bot.since).toBe(STARTED)
      return body.needsRestart
    }
    // A change one reuse time after the bot started, and one that long before it: any distance would do.
    writeJson(mark, { changedAt: Date.parse(STARTED) + CACHE_SEC * 1000 })
    expect(await needsRestart()).toBe(true)
    writeJson(mark, { changedAt: Date.parse(STARTED) - CACHE_SEC * 1000 })
    expect(await needsRestart()).toBe(false)
  }, LIMIT_MS)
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
