// The key that settings.cmd puts in the address (web/src/app/core/state/address.ts): it must leave the
// address before the router starts, and be handed over once. A browser's `window` and `history` are stood
// in for here; the look check opens the real thing with a key in the address.
import { afterEach, expect, test } from 'bun:test'
import { pendingKey, takeKeyFromAddress } from '../../settings-app/web/src/app/core/state/address'

const g = globalThis as { window?: unknown; history?: unknown }
const before = { window: g.window, history: g.history }
function browser(hash: string) {
  const replaced: string[] = []
  g.window = { location: { hash, pathname: '/app/', search: '?tab=admin' } }
  g.history = { replaceState: (_s: unknown, _t: string, url: string) => replaced.push(url) }
  return replaced
}
afterEach(() => Object.assign(g, before))

test('the key leaves the address, and what else the address held stays', () => {
  const replaced = browser('#k=0123456789abcdef')
  takeKeyFromAddress()
  expect(replaced).toEqual(['/app/?tab=admin'])
  expect(pendingKey()).toBe('0123456789abcdef')
})

test('the key is handed over once', () => {
  browser('#k=abc123')
  takeKeyFromAddress()
  expect(pendingKey()).toBe('abc123')
  expect(pendingKey()).toBeNull()
})

test('an address with no key is left alone, and so is one whose key is not hex', () => {
  for (const hash of ['', '#', '#section', '#k=', '#k=XYZ']) {
    const replaced = browser(hash)
    takeKeyFromAddress()
    expect([hash, replaced, pendingKey()]).toEqual([hash, [], null])
  }
})
