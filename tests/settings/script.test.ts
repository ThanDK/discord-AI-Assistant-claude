// What the app refuses to hand to discord-bot.ps1 (lib/script.ts). The run itself, its timeout and what a
// slow script does to a waiting page are tested on the real app: slow-script.test.ts and web-contract.test.ts.
import './setup'
import { expect, test } from 'bun:test'
import { runScript, socketWaitSec } from '../../settings-app/lib/script'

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
