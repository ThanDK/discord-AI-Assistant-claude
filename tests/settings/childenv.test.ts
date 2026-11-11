// What discord-bot.ps1 (and through it the bot) receives from the app (audit R-2), and the
// confirmation shown before approving a pairing (audit R-4).
import './setup'
import { expect, test } from 'bun:test'
import { childEnv } from '../../settings-app/lib/script'
import { pairingConfirm } from '../../settings-app/lib/notices'

test('only allowlisted variables reach discord-bot.ps1', () => {
  const env = childEnv({
    Path: 'C:\\bin', SystemRoot: 'C:\\Windows', USERPROFILE: 'C:\\Users\\x', SETTINGS_SAFE: '1',
    CLAUDECODE: '1', CLAUDE_CODE_SIMPLE: '1', CLAUDE_CODE_ENTRYPOINT: 'sdk', ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: 'https://x',
    GUARD_NO_LOG: '1', CLAUDE_CODE_EFFORT_LEVEL: 'max', NODE_OPTIONS: '--require x',
  })
  expect(env).toEqual({ Path: 'C:\\bin', SystemRoot: 'C:\\Windows', USERPROFILE: 'C:\\Users\\x', SETTINGS_SAFE: '1' })
})

// On a machine whose administrator moved PowerShell's list of which module holds which command (GitHub's CI
// machines), the script must be told where it is: without it each call read every installed module again
// and took 12 to 47 seconds (docs/ADR-010). The module folders themselves stay the machine's own.
test('PowerShell is told where its command list is kept, and nothing else of the caller\'s PowerShell', () => {
  const env = childEnv({
    Path: 'C:\\bin', PSModuleAnalysisCachePath: 'C:\\cache\\ModuleAnalysisCache',
    PSModulePath: 'C:\\planted', PSExecutionPolicyPreference: 'Bypass', POWERSHELL_TELEMETRY_OPTOUT: '1',
  })
  expect(env).toEqual({ Path: 'C:\\bin', PSModuleAnalysisCachePath: 'C:\\cache\\ModuleAnalysisCache' })
})

test('the pairing confirmation names the person and the approval buttons', () => {
  const p = { senderId: '100000000000000009', name: 'Somchai', username: 'somchai_dev' }
  const manual = pairingConfirm(p, 'manual')
  expect(manual.text).toContain('100000000000000009')
  expect(manual.text).toContain('@somchai_dev')
  expect(manual.text).toContain('ปุ่มอนุญาต/ปฏิเสธ')
  expect(manual.danger).toBe(true)
  const quiet = pairingConfirm({ ...p, username: null }, 'dontAsk')
  expect(quiet.danger).toBe(false)
  expect(quiet.text).toContain('dontAsk')
})
