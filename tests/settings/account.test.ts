// How long an answer about the Claude account is reused (lib/account.ts). The fields themselves are tested
// in admin-pages.test.ts; this is the rule around the slow call: one check per 30 seconds, the last good
// answer at once while a fresh one is fetched, and a failure never kept.
import './setup'
import { expect, test } from 'bun:test'
import { claudeAccount } from '../../settings-app/lib/account'

const good = JSON.stringify({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'max' })
// The module remembers across calls, as it does in the app, so each test works in a time of its own.
let clock = 1_000_000_000
const later = (ms: number) => (clock += ms)

test('one check serves every caller for 30 seconds', async () => {
  let calls = 0
  const run = async (command: string) => { calls++; expect(command).toBe('auth-status'); return good }
  const now = later(10 * 60_000)
  const a = await claudeAccount(now, run)
  expect(a).toMatchObject({ installed: true, loggedIn: true, authMethod: 'claude.ai', subscription: true })
  await claudeAccount(now + 29_000, run)
  expect(calls).toBe(1)
})

test('after 30 seconds the last good answer comes at once, and a fresh one is fetched behind it', async () => {
  const now = later(10 * 60_000)
  await claudeAccount(now, async () => good)
  let release!: (out: string) => void
  let calls = 0
  const slow = () => { calls++; return new Promise<string>(resolve => { release = resolve }) }
  const answer = await claudeAccount(now + 31_000, slow) // does not wait for the slow check
  expect(answer.subscriptionType).toBe('max')
  expect(calls).toBe(1)
  release(JSON.stringify({ installed: true, readable: true, loggedIn: false }))
  await Bun.sleep(1)
  // Inside the next 30 seconds the fresh answer is the one given.
  expect((await claudeAccount(now + 32_000, slow)).loggedIn).toBe(false)
  expect(calls).toBe(1)
})

test('a failed check is shown, not hidden behind an old answer, and is tried again next time', async () => {
  const now = later(10 * 60_000)
  await claudeAccount(now, async () => good)
  const failing = async () => { throw new Error('script failed') }
  // The first visit after the failure still gets the last good answer, while the failed check clears it.
  await claudeAccount(now + 31_000, failing)
  await Bun.sleep(1)
  let calls = 0
  await expect(claudeAccount(now + 32_000, async () => { calls++; throw new Error('still failing') })).rejects.toThrow('still failing')
  expect(calls).toBe(1) // not reused: the failure was not kept for 30 seconds
  await Bun.sleep(1)
  expect((await claudeAccount(now + 33_000, async () => good)).subscription).toBe(true)
})

test('an answer that is not JSON is an error the page can show', async () => {
  const now = later(10 * 60_000)
  const notJson = async () => 'claude: command not found'
  // The test before left a good answer behind: this visit still gets it, and the bad check clears it.
  await claudeAccount(now, notJson)
  await Bun.sleep(1)
  await expect(claudeAccount(now + 1000, notJson)).rejects.toMatchObject({ status: 502 })
})
