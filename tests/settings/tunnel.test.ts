// The Cloudflare tunnel's switch (lib/tunnel.ts) on a test instance: it must never start cloudflared, and
// must say so; and what it does with a tunnel it finds already running. Starting and replacing a real tunnel
// need cloudflared and a running app; those are in tests\staging-test.ps1, run by hand. Before 2026-11-11 no
// unit test loaded this file (docs/ADR-010).
import { LOCAL, seed } from './setup'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { standIn, type Answer } from './stand-in'
import { disableTunnel, enableTunnel, lookingAtTunnel, publicHost, publicOrigin, rotateTunnel, tunnelState } from '../../settings-app/lib/tunnel'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

beforeEach(async () => {
  seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } })
  await disableTunnel()
})
// The last test leaves the switch on, and its timer then looked at the tunnel during the files after this one.
afterAll(async () => { await disableTunnel() })
// Waits for a state, never for a length of time: a fixed wait was too short on a busy PC (the look had not
// ended when the test read the state: docs/research/test-speed-2026-11-15.md) and too long on an idle one.
// It gives up after three seconds, while the test still has time to say that the state never came. At five it
// was the test's own time limit that ended the test: a report of "too slow", which a busy PC gives as well, and
// which the mutation tool rightly does not count as a change noticed (three changes of tunnel.json ended so).
async function until(what: () => boolean) {
  for (let i = 0; i < 150 && !what(); i++) await Bun.sleep(20)
  expect(what()).toBe(true)
}
// The look enableTunnel() started is over: whatever it was going to do to the state, it has done.
const looked = () => until(() => !lookingAtTunnel())

test('off: no address, and nothing is accepted as the public host', () => {
  expect(tunnelState()).toMatchObject({ status: 'off', url: null, error: null, since: null })
  expect(typeof tunnelState().installed).toBe('boolean')
  expect(publicOrigin()).toBeNull()
  expect(publicHost()).toBeNull()
})

test('switched on, a test instance refuses to open a tunnel and tells nobody an address', async () => {
  let told = 0
  enableTunnel(async () => { told++; return true })
  await looked()
  expect(tunnelState()).toMatchObject({ status: 'error', url: null })
  expect(tunnelState().error).toContain('โหมดทดสอบ')
  expect(publicOrigin()).toBeNull()
  expect(told).toBe(0)
  await disableTunnel()
  expect(tunnelState().status).toBe('off')
})

test('"new address" on a test instance is refused the same way', async () => {
  enableTunnel(async () => true)
  await looked()
  await rotateTunnel()
  expect(tunnelState()).toMatchObject({ status: 'error', url: null })
  await disableTunnel()
  // Switched off, asking for a new address does nothing at all.
  await rotateTunnel()
  expect(tunnelState().status).toBe('off')
})

// A tunnel that is already running when the app starts. cloudflared itself is not here: the file the
// helper script writes about it (.local/tunnel.json), its log, and a stand-in for PowerShell that answers
// "is that still our tunnel?" are (tests/settings/stand-in.ts).
describe('a tunnel left running by an earlier start of the app', () => {
  const ADDRESS = 'https://quiet-river-1234.trycloudflare.com'
  let ps: ReturnType<typeof standIn>
  beforeAll(() => { ps = standIn() })
  afterAll(() => ps.restore())

  function leftRunning(o: { ours?: Answer; mails?: string } = {}) {
    const log = join(LOCAL, 'tunnel.log')
    // As cloudflared writes it: an older address, the newest, then an error that names Cloudflare's own host.
    writeFileSync(log, `INF https://old-name-77.trycloudflare.com\nINF ${ADDRESS}\nERR failed to request quick Tunnel: https://api.trycloudflare.com/tunnel\n`)
    // This test process stands for cloudflared: a pid that is alive.
    writeFileSync(join(LOCAL, 'tunnel.json'), JSON.stringify({ pid: process.pid, log, mails: o.mails ?? '' }))
    ps.answers({ 'tunnel-status': o.ours ?? { out: JSON.stringify({ pid: process.pid, alive: true, running: [process.pid] }) } })
  }
  const asked = () => ps.calls().filter(c => c.command === 'tunnel-status').length

  test('is taken over, not replaced: the newest address in its log, and the owners are told once', async () => {
    leftRunning()
    const told: string[] = []
    enableTunnel(async url => { told.push(url); return true })
    await until(() => tunnelState().status === 'on')
    expect(tunnelState()).toMatchObject({ url: ADDRESS, error: null })
    expect(typeof tunnelState().since).toBe('number')
    expect(publicOrigin()).toBe(ADDRESS)
    expect(publicHost()).toBe('quiet-river-1234.trycloudflare.com')
    expect(told).toEqual([ADDRESS])
    // The app restarts and finds the same tunnel: the same address is not sent again.
    await disableTunnel()
    expect(publicOrigin()).toBeNull()
    enableTunnel(async url => { told.push(url); return true })
    await until(() => tunnelState().status === 'on')
    expect(told).toEqual([ADDRESS])
  })

  test('owners who could not be told the address are told at the next start', async () => {
    leftRunning()
    const told: string[] = []
    enableTunnel(async url => { told.push(url); return false })
    await until(() => told.length === 1)
    await disableTunnel()
    enableTunnel(async url => { told.push(url); return true })
    await until(() => told.length === 2)
    expect(told).toEqual([ADDRESS, ADDRESS])
  })

  test('a tunnel started for another list of e-mail addresses is not taken over', async () => {
    leftRunning({ mails: 'someone-removed@example.com' })
    let told = 0
    enableTunnel(async () => { told++; return true })
    // A test instance then refuses to start a new one, which is where this ends.
    await until(() => tunnelState().status === 'error')
    expect(asked()).toBe(0)
    expect(publicOrigin()).toBeNull()
    expect(told).toBe(0)
  })

  test('a live pid that is not our cloudflared (Windows gave the number to another program) is not taken over', async () => {
    leftRunning({ ours: { out: JSON.stringify({ pid: process.pid, alive: false, running: [] }) } })
    let told = 0
    enableTunnel(async () => { told++; return true })
    await until(() => tunnelState().status === 'error')
    expect(asked()).toBe(1)
    expect(publicOrigin()).toBeNull()
    expect(told).toBe(0)
  })

  test('when the script cannot say, nothing changes: unknown is not gone', async () => {
    leftRunning({ ours: { err: 'the script stopped', exit: 1 } })
    let told = 0
    enableTunnel(async () => { told++; return true })
    await until(() => asked() === 1)
    await looked()
    expect(tunnelState()).toMatchObject({ status: 'off', url: null, error: null })
    expect(told).toBe(0)
  })

  test('switched off while the script was still answering: the address is not opened after all', async () => {
    leftRunning({ ours: { waitMs: 500, out: JSON.stringify({ pid: process.pid, alive: true, running: [process.pid] }) } })
    let told = 0
    enableTunnel(async () => { told++; return true })
    await until(() => asked() === 1)
    await disableTunnel()
    // The script answers half a second later, and the look that asked it then ends.
    await looked()
    expect(tunnelState()).toMatchObject({ status: 'off', url: null })
    expect(publicOrigin()).toBeNull()
    expect(told).toBe(0)
  })

  // The app looks at its tunnel every 20 seconds; here each look is asked for by hand, and the next one waits
  // for it to end (a look asked for while one is under way does nothing).
  async function looks(n: number) {
    for (let i = 0; i < n; i++) { enableTunnel(async () => true); await looked() }
  }
  function addressAnswers(ok: boolean) {
    const real = globalThis.fetch
    const asked: string[] = []
    globalThis.fetch = (async (url: string) => { asked.push(String(url)); return new Response(ok ? 'ok' : 'no', { status: ok ? 200 : 502 }) }) as unknown as typeof fetch
    return { asked, restore: () => { globalThis.fetch = real } }
  }

  test('while it is on, every third look asks the address itself; one that answers needs no script, one that does not but is still ours is kept', async () => {
    leftRunning()
    enableTunnel(async () => true)
    await until(() => tunnelState().status === 'on')
    const since = tunnelState().since
    const good = addressAnswers(true)
    try { await looks(3) } finally { good.restore() }
    expect(good.asked).toEqual([`${ADDRESS}/health`])
    expect(asked()).toBe(1)
    const bad = addressAnswers(false)
    try { await looks(3) } finally { bad.restore() }
    expect(bad.asked).toEqual([`${ADDRESS}/health`])
    expect(asked()).toBe(2)
    expect(tunnelState()).toMatchObject({ status: 'on', url: ADDRESS, since })
  })

  test('an address that stopped answering, behind a pid that is no longer our cloudflared, is given up', async () => {
    leftRunning()
    enableTunnel(async () => true)
    await until(() => tunnelState().status === 'on')
    ps.answers({ 'tunnel-status': { out: JSON.stringify({ pid: process.pid, alive: false, running: [] }) } })
    const bad = addressAnswers(false)
    try { await looks(3) } finally { bad.restore() }
    expect(bad.asked).toEqual([`${ADDRESS}/health`])
    // A test instance refuses to start the replacement; the old address is no longer accepted.
    expect(tunnelState().status).toBe('error')
    expect(publicOrigin()).toBeNull()
  })

  test('a cloudflared that is gone is noticed at the next look', async () => {
    leftRunning()
    enableTunnel(async () => true)
    await until(() => tunnelState().status === 'on')
    // A pid that was real a moment ago and is not any more.
    const gone = Bun.spawnSync(['bun', '-e', '']).pid
    writeFileSync(join(LOCAL, 'tunnel.json'), JSON.stringify({ pid: gone, log: join(LOCAL, 'tunnel.log'), mails: '' }))
    await looks(1)
    expect(tunnelState().status).toBe('error')
    expect(publicOrigin()).toBeNull()
  })

  test('an address cloudflared writes a moment after the app looked is still picked up', async () => {
    leftRunning()
    writeFileSync(join(LOCAL, 'tunnel.log'), 'INF Requesting new quick Tunnel on trycloudflare.com...\n')
    const told: string[] = []
    enableTunnel(async url => { told.push(url); return true })
    await until(() => asked() === 1)
    expect(tunnelState().status).toBe('off')
    writeFileSync(join(LOCAL, 'tunnel.log'), `INF Requesting new quick Tunnel on trycloudflare.com...\nINF ${ADDRESS}\n`)
    await until(() => tunnelState().status === 'on')
    expect(told).toEqual([ADDRESS])
  })
})
