// How long an answer about the Claude account is reused (lib/account.ts). The fields themselves are tested
// in admin-pages.test.ts, the masking in account-script.test.ts; this is the rule around the slow call: one
// check per 30 seconds, the last good answer at once while a fresh one is fetched, a failure never kept, a
// fresh ask when wanted, and the switch button's rules (ADR-019 A2).
import './setup'
import { describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP } from './setup'
import { accountFrom, claudeAccount, forgetAccount, openLoginWindow, switchAccount, type Starter, type SwitchDeps } from '../../settings-app/lib/account'
import { HttpError } from '../../settings-app/lib/store'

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

// ADR-019: the card's "check again", and after a switch (audit B3, B-M3).
const before = JSON.stringify({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', account: 'a***z@example.com' })
const after = JSON.stringify({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'pro', account: 'b***y@example.com' })

test('fresh skips the 30 seconds and the last good answer, and waits for the new check', async () => {
  const now = later(10 * 60_000)
  await claudeAccount(now, async () => before)
  let calls = 0
  const a = await claudeAccount(now + 1000, async () => { calls++; return after }, true)
  expect(calls).toBe(1)
  expect(a.account).toBe('b***y@example.com')
  // The fresh answer is the one reused afterwards.
  expect((await claudeAccount(now + 2000, async () => before)).account).toBe('b***y@example.com')
})

test('forgetAccount: the next ask waits for a new check, never the account from before', async () => {
  const now = later(10 * 60_000)
  await claudeAccount(now, async () => before)
  forgetAccount()
  let calls = 0
  const a = await claudeAccount(now + 1000, async () => { calls++; return after })
  expect(calls).toBe(1)
  expect(a.account).toBe('b***y@example.com')
})

test('a check started before a switch and answering after it does not bring the old account back', async () => {
  const now = later(10 * 60_000)
  let release!: (out: string) => void
  const slow = claudeAccount(now, () => new Promise<string>(resolve => { release = resolve }))
  forgetAccount()
  const fresh = await claudeAccount(now + 10, async () => after, true)
  release(before)
  await slow
  await Bun.sleep(1)
  expect(fresh.account).toBe('b***y@example.com')
  expect((await claudeAccount(now + 20, async () => before)).account).toBe('b***y@example.com')
  // Past the 30 seconds the last good answer is given at once: still the new account, not the late old one.
  expect((await claudeAccount(now + 31_000, () => new Promise<string>(() => {}))).account).toBe('b***y@example.com')
})

// ADR-019 A1: the e-mail is shown only in the script's masked shape. What is not that shape is dropped here too.
test('the account is kept only as the script masks it, and only when signed in', () => {
  const base = { installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai' }
  const shown = (account: string, o: Record<string, unknown> = {}) => accountFrom({ ...base, account, ...o }).account
  expect(shown('k***h@gmail.com')).toBe('k***h@gmail.com')
  expect(shown('k***@gmail.com')).toBe('k***@gmail.com')
  for (const bad of ['kenneth@gmail.com', 'k****h@gmail.com', 'k**h@gmail.com', '***h@gmail.com', 'k***h@', 'k***h@gmail.com extra', 'kh***h@gmail.com']) expect(`${bad} → ${shown(bad)}`).toBe(`${bad} → `)
  expect(shown('k***h@gmail.com', { loggedIn: false })).toBe('')
})

// ADR-019 A2: the switch button's rules. The opener is a stand-in: nothing real is ever started here.
describe('switchAccount', () => {
  const deps = (o: Partial<SwitchDeps> = {}) => {
    const seen = { opened: 0, asked: 0 }
    const d: SwitchDeps = { local: true, safe: false, running: async () => { seen.asked++; return false }, open: () => { seen.opened++ }, ...o }
    return { d, seen }
  }

  test('not from this PC: 403, nothing opened, the bot not even asked', async () => {
    const { d, seen } = deps({ local: false })
    await expect(switchAccount(d)).rejects.toMatchObject({ status: 403 })
    expect(seen).toEqual({ opened: 0, asked: 0 })
  })

  test('the bot running: 409, nothing opened', async () => {
    let opened = 0
    await expect(switchAccount({ local: true, safe: false, running: async () => true, open: () => { opened++ } })).rejects.toMatchObject({ status: 409 })
    expect(opened).toBe(0)
  })

  test('the bot\'s state unreadable: refused, nothing opened', async () => {
    const { d, seen } = deps({ running: async () => { throw new HttpError(502, 'no state') } })
    await expect(switchAccount(d)).rejects.toMatchObject({ status: 502 })
    expect(seen.opened).toBe(0)
  })

  test('safe mode: ok, but nothing opened and nothing forgotten', async () => {
    const now = later(10 * 60_000)
    await claudeAccount(now, async () => before)
    const { d, seen } = deps({ safe: true })
    expect(await switchAccount(d)).toEqual({ ok: true, opened: false })
    expect(seen.opened).toBe(0)
    expect((await claudeAccount(now + 1000, async () => after)).account).toBe('a***z@example.com')
  })

  test('on this PC with the bot stopped: the window opens and the account is asked afresh next time', async () => {
    const now = later(10 * 60_000)
    await claudeAccount(now, async () => before)
    const { d, seen } = deps()
    expect(await switchAccount(d)).toEqual({ ok: true, opened: true })
    expect(seen.opened).toBe(1)
    expect((await claudeAccount(now + 1000, async () => after)).account).toBe('b***y@example.com')
  })
})

// The window itself (ADR-019 A2). Nothing is started here: a stand-in takes the command line, which is the part
// that can go wrong (cmd reads the first quoted word after "start" as the window's title, and a quote or a
// percent sign in a path would end the quoting or be expanded).
describe('the login window', () => {
  const folder = join(TMP, 'a folder with a space')
  mkdirSync(folder, { recursive: true })
  const file = join(folder, 'setup-claude-login.cmd')
  writeFileSync(file, '@echo off\r\n')
  const record = () => {
    const seen: { cmd: string[]; cwd: string; verbatim: boolean; unref: number }[] = []
    const start: Starter = (cmd, opts) => { const row = { cmd, cwd: opts.cwd, verbatim: opts.windowsVerbatimArguments, unref: 0 }; seen.push(row); return { unref: () => { row.unref++ } } }
    return { seen, start }
  }

  test('a window of its own, titled, running the file from its own folder, and not waited for', () => {
    const { seen, start } = record()
    openLoginWindow(file, start)
    expect(seen.length).toBe(1)
    const [shell, line] = seen[0].cmd
    expect(shell.toLowerCase()).toContain('cmd')
    // The title comes first after "start", then cmd /c with the file in quotes: its folder has a space.
    expect(line).toBe(`/d /c start "Claude login" "${shell}" /d /c "${file}"`)
    expect(seen[0]).toMatchObject({ cwd: folder, verbatim: true, unref: 1 })
  })

  test('no file, or a path cmd would read wrongly: nothing is started, and the reason is said', () => {
    const { seen, start } = record()
    expect(() => openLoginWindow(join(folder, 'missing.cmd'), start)).toThrow(/ไม่พบ/)
    const odd = join(TMP, 'odd%name')
    mkdirSync(odd, { recursive: true })
    writeFileSync(join(odd, 'setup-claude-login.cmd'), '@echo off\r\n')
    expect(() => openLoginWindow(join(odd, 'setup-claude-login.cmd'), start)).toThrow(/%/)
    expect(seen).toEqual([])
  })
})
