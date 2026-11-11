// The Cloudflare tunnel's switch (lib/tunnel.ts) on a test instance: it must never start cloudflared, and
// must say so. Starting, adopting and replacing a real tunnel need cloudflared and a running app; those are
// in tests\staging-test.ps1, run by hand. Before 2026-11-11 no unit test loaded this file (docs/ADR-010).
import { seed } from './setup'
import { beforeEach, expect, test } from 'bun:test'
import { disableTunnel, enableTunnel, publicHost, publicOrigin, rotateTunnel, tunnelState } from '../../settings-app/lib/tunnel'

beforeEach(async () => {
  seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } })
  await disableTunnel()
})

test('off: no address, and nothing is accepted as the public host', () => {
  expect(tunnelState()).toMatchObject({ status: 'off', url: null, error: null, since: null })
  expect(typeof tunnelState().installed).toBe('boolean')
  expect(publicOrigin()).toBeNull()
  expect(publicHost()).toBeNull()
})

test('switched on, a test instance refuses to open a tunnel and tells nobody an address', async () => {
  let told = 0
  enableTunnel(async () => { told++; return true })
  await Bun.sleep(20)
  expect(tunnelState()).toMatchObject({ status: 'error', url: null })
  expect(tunnelState().error).toContain('โหมดทดสอบ')
  expect(publicOrigin()).toBeNull()
  expect(told).toBe(0)
  await disableTunnel()
  expect(tunnelState().status).toBe('off')
})

test('"new address" on a test instance is refused the same way', async () => {
  enableTunnel(async () => true)
  await Bun.sleep(20)
  await rotateTunnel()
  expect(tunnelState()).toMatchObject({ status: 'error', url: null })
  await disableTunnel()
  // Switched off, asking for a new address does nothing at all.
  await rotateTunnel()
  expect(tunnelState().status).toBe('off')
})
