// What the app refuses to hand to discord-bot.ps1 (lib/script.ts), and what it does around a call that
// goes through. What a slow script does to a waiting page is tested on a running app: slow-script.test.ts.
import { ROOT, seed } from './setup'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import CHILD_ENV from '../../settings-app/lib/child-env.json'
import { runScript, socketWaitSec } from '../../settings-app/lib/script'
import { standIn } from './stand-in'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

test('a test instance runs only the commands that read', async () => {
  for (const command of ['start', 'stop', 'restart', 'deploy', 'tunnel-start', 'funnel-on', 'settings-stop', 'dm-clean', 'slash-remove', '']) {
    await expect(runScript(command)).rejects.toMatchObject({ status: 409 })
  }
})

test('no switch reaches the script except the one the app knows', async () => {
  // A command that reads, so the refusal comes from the switch and not from the test mode.
  for (const flags of [['-Apply'], ['-Quiet', '-Force'], ['; calc'], ['']]) {
    await expect(runScript('state', true, flags)).rejects.toMatchObject({ status: 500 })
  }
})

test('a signed-in request may wait as long as a script may run, and a little more', () => {
  expect(socketWaitSec(60)).toBe(75)
  expect(socketWaitSec(240)).toBe(255)
  // Past Bun's ceiling the connection's own limit is switched off; the script limit still ends the handler.
  expect(socketWaitSec(241)).toBe(0)
})

// From here the app really starts a program, as it does for the owner: a stand-in for PowerShell that
// answers what each test tells it to (tests/settings/stand-in.ts). The real script is never run.
describe('a call that reaches the script', () => {
  let ps: ReturnType<typeof standIn>
  beforeAll(() => { ps = standIn() })
  afterAll(() => ps.restore())
  beforeEach(() => seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } }))

  test('the caller gets what the script printed, and the script gets the command and nothing of the caller\'s own', async () => {
    ps.answers({ state: { out: '{"running":false}' } })
    process.env.LEAK_FOR_THIS_TEST = 'a key or a setting of the shell that started the app'
    try {
      expect(await runScript('state')).toBe('{"running":false}')
    } finally { delete process.env.LEAK_FOR_THIS_TEST }
    const call = ps.calls().at(-1)!
    expect(call).toMatchObject({ command: 'state', flags: [] })
    const allowed = [...CHILD_ENV.windows, ...CHILD_ENV.tools, ...CHILD_ENV.app, 'Path', 'DISCORD_BOT_NONINTERACTIVE'].map(n => n.toLowerCase())
    expect(call.names.filter(n => !allowed.includes(n.toLowerCase()))).toEqual([])
    // The two the script cannot do without: where its data is, and that nobody is at a keyboard.
    expect(call.names.map(n => n.toLowerCase())).toEqual(expect.arrayContaining(['settings_root', 'settings_safe', 'discord_bot_noninteractive']))
  })

  test('the one switch the app knows reaches the script as it is', async () => {
    ps.answers({ state: { out: 'ok' } })
    await runScript('state', true, ['-Quiet'])
    expect(ps.calls().at(-1)).toMatchObject({ command: 'state', flags: ['-Quiet'] })
  })

  test('a script that fails: the caller gets what it wrote as its error, no more than 500 characters', async () => {
    ps.answers({ state: { err: `the reason ${'x'.repeat(900)}`, out: 'not this', exit: 3 } })
    const failed = await runScript('state').catch(e => e)
    expect(failed).toMatchObject({ status: 500 })
    expect(failed.message.startsWith('the reason xxx')).toBe(true)
    expect(failed.message.length).toBe(500)
    // Nothing on its error output: what it printed is the reason.
    ps.answers({ state: { out: '  only this  ', exit: 1 } })
    expect((await runScript('state').catch(e => e)).message).toBe('only this')
  })

  test('a command whose output is not read: an empty answer, and a failure names its exit code', async () => {
    ps.answers({ state: { out: 'never read' } })
    expect(await runScript('state', false)).toBe('')
    ps.answers({ state: { exit: 2 } })
    const failed = await runScript('state', false).catch(e => e)
    expect(failed).toMatchObject({ status: 500 })
    expect(failed.message).toContain('code 2')
  })

  test('a script that hangs is ended at the limit, and does not finish later behind the owner\'s back', async () => {
    const mark = join(ROOT, 'ended-by-itself')
    ps.answers({ state: { waitMs: 1500, out: 'late', mark } })
    const t0 = Date.now()
    await expect(runScript('state', true, [], 300)).rejects.toMatchObject({ status: 504 })
    expect(Date.now() - t0).toBeLessThan(1400)
    await Bun.sleep(1600)
    expect(existsSync(mark)).toBe(false)
  })
})
