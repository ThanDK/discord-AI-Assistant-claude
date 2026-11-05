// discord-bot.ps1 guard-check: what a bot start checks about the guard, on throwaway data folders in
// safe mode. The guard's own rules are in tests/guard-test.ts, and what Claude Code does with the
// hook entry in hook-failure.test.ts. Starts nothing and contacts nothing.
import { afterAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

// Each test runs PowerShell, which a CI runner starts slowly, and some run it twice.
setDefaultTimeout(60_000)

const REPO = resolve(import.meta.dir, '..', '..')
const REAL_HOOKS = join(REPO, 'settings-app', 'hooks')
const HAS_CLAUDE = !!Bun.which('claude')
const fwd = (p: string) => p.replace(/\\/g, '/')
// The guard refuses a home under AppData, where the temp folder is.
const TOP = mkdtempSync(join(homedir(), '.guard-check-test-'))
let root = ''
let counter = 0

const policyFile = () => join(root, '.local', 'workspaces', 'current', 'guard.json')
const settingsFile = () => join(root, 'bot', '.claude', 'settings.json')
const command = (hooks = REAL_HOOKS) => `bun --config="${fwd(hooks)}/bunfig.toml" --no-env-file "${fwd(hooks)}/guard.ts" --policy "${fwd(policyFile())}"`
const entry = (hooks = REAL_HOOKS) => ({ command: command(hooks), onFailure: 'block' })
function settings(hook: Record<string, unknown> = entry(), extra: Record<string, unknown> = { disableAllHooks: false }) {
  writeFileSync(settingsFile(), JSON.stringify({ ...extra, hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', ...hook }] }] } }))
}
// A folder of hooks of the test's own, holding the config the command names.
function ownHooks(guard?: string): string {
  const hooks = join(root, 'settings-app', 'hooks')
  mkdirSync(hooks, { recursive: true })
  copyFileSync(join(REAL_HOOKS, 'bunfig.toml'), join(hooks, 'bunfig.toml'))
  if (guard !== undefined) writeFileSync(join(hooks, 'guard.ts'), guard)
  return hooks
}

function guardCheck(script = join(REPO, 'discord-bot.ps1')) {
  const ps = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const r = spawnSync(ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, 'guard-check'], {
    encoding: 'utf8',
    env: { ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state') },
  })
  const json = JSON.parse(r.stdout) as { ok: boolean; cwd: string; problems: string[] }
  return { exit: r.status, ...json }
}
// Where Claude Code is not installed (CI) its version is a problem of its own, not the one under test.
const others = (r: { problems: string[] }) => r.problems.filter(p => HAS_CLAUDE || !p.includes('Claude Code version'))
const WRONG_ENTRY = 'the guard hook in settings.json is not the entry the settings app writes, with onFailure: block'
const WRONG_COMMAND = 'the guard hook in settings.json is not the command the settings app writes'
const OFF = 'disableAllHooks switches the hooks off'
const NO_HOOK = 'settings.json has no guard hook for every tool'

function dataFolder(name: string): void {
  root = join(TOP, name)
  mkdirSync(join(root, 'bot', '.claude'), { recursive: true })
  mkdirSync(join(root, 'logs'), { recursive: true })
  mkdirSync(join(root, '.local', 'workspaces', 'current'), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ workspace: 'bot', owners: [] }))
  writeFileSync(policyFile(), JSON.stringify({ v: 1, home: join(root, 'bot'), logs: join(root, 'logs'), tools: [], models: [] }))
  settings()
}
beforeEach(() => dataFolder(`case-${counter++}`))
afterAll(() => { rmSync(TOP, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }) })

describe('a start', () => {
  // Safe mode never starts a bot, so the wiring of a real start is checked in the script's text.
  const text = readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')
  test('runs the check before it takes the launch request or starts anything', () => {
    const start = text.slice(text.indexOf('function Start-BotLocked'), text.indexOf('# W2 (ROADMAP 1.4): what `start` runs'))
    const check = start.indexOf('Assert-GuardReady')
    expect(check).toBeGreaterThan(-1)
    for (const later of ['Get-LaunchSpec -Consume', 'New-CleanStartInfo $claude ($spec.Args', 'Start-Clean $claude $spec.Args']) {
      expect(start.indexOf(later)).toBeGreaterThan(check)
    }
  })
  test('brings the app up before the check, because the app writes the hook entries, and a refusal stops it with the reason in the app\'s log', () => {
    const assert = text.slice(text.indexOf('function Assert-GuardReady'), text.indexOf('function Show-GuardCheck'))
    expect(assert.indexOf('Start-SettingsApp')).toBeLessThan(assert.indexOf('Get-GuardProblems'))
    expect(assert).toContain("Write-AppLogLine 'error' 'bot.start-refused'")
    expect(assert).toContain('throw "The bot was not started because the guard is not ready')
  })
  test('a restart is refused before the bot is stopped', () => {
    const line = text.split(/\r?\n/).find(l => l.trimStart().startsWith("'restart'"))!
    expect(line.indexOf('Assert-GuardReady')).toBeGreaterThan(-1)
    expect(line.indexOf('Assert-GuardReady')).toBeLessThan(line.indexOf('Stop-Bot'))
  })
})

describe('guard-check', () => {
  test.skipIf(!HAS_CLAUDE)('a working guard with the setting passes, and exit 0', () => {
    const r = guardCheck()
    expect(r.problems).toEqual([])
    expect(r.ok).toBe(true)
    expect(r.exit).toBe(0)
    expect(r.cwd.toLowerCase()).toBe(join(root, 'bot').toLowerCase())
  })
  test('the probes leave nothing in the audit log and write nothing', () => {
    expect(others(guardCheck())).toEqual([])
    expect(readdirSync(join(root, 'logs'))).toEqual([])
    expect(readdirSync(join(root, 'bot'))).toEqual(['.claude'])
  })
  test('a hook entry without onFailure: block fails, with exit 1', () => {
    settings({ command: command() })
    const r = guardCheck()
    expect(r.ok).toBe(false)
    expect(r.exit).toBe(1)
    expect(others(r)).toEqual([WRONG_ENTRY])
  })
  test('an entry with anything beside what the app writes fails: async or if would leave a guard that stops nothing', () => {
    for (const extra of [{ async: true }, { if: 'Bash(git *)' }, { timeout: 5 }]) {
      settings({ ...entry(), ...extra })
      expect(others(guardCheck())).toEqual([WRONG_ENTRY])
    }
  })
  test('a key PowerShell would find but Claude Code would not fails: another case, or another type', () => {
    settings({ command: command(), OnFailure: 'block' })
    expect(others(guardCheck())).toEqual([WRONG_ENTRY])
    settings({ command: command(), onFailure: ['block'] })
    expect(others(guardCheck())).toEqual([WRONG_ENTRY])
    const good = { hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', ...entry() }] }] } }
    writeFileSync(settingsFile(), JSON.stringify({ ...good, DisableAllHooks: false }))
    expect(others(guardCheck())).toEqual([OFF])
    writeFileSync(settingsFile(), JSON.stringify({ ...good, disableAllHooks: 'false' }))
    expect(others(guardCheck())).toEqual([OFF])
    writeFileSync(settingsFile(), JSON.stringify({ disableAllHooks: false, Hooks: good.hooks }))
    expect(others(guardCheck())).toEqual([NO_HOOK])
  })
  test('settings with hooks switched off fail, in settings.json or in settings.local.json, which outranks it', () => {
    settings(undefined, { disableAllHooks: true })
    expect(others(guardCheck())).toEqual([OFF])
    settings()
    writeFileSync(join(root, 'bot', '.claude', 'settings.local.json'), JSON.stringify({ disableAllHooks: true }))
    expect(others(guardCheck())).toEqual([OFF])
  })
  test('settings that are not JSON, or missing, fail', () => {
    writeFileSync(settingsFile(), '{ not json')
    expect(others(guardCheck())).toEqual(['.claude\\settings.json is missing or not JSON'])
    rmSync(settingsFile())
    expect(others(guardCheck())).toEqual(['.claude\\settings.json is missing or not JSON'])
  })
  test('settings with no guard hook, or one for only some tools, fail', () => {
    writeFileSync(settingsFile(), JSON.stringify({ disableAllHooks: false, hooks: {} }))
    expect(others(guardCheck())).toEqual([NO_HOOK])
    writeFileSync(settingsFile(), JSON.stringify({ disableAllHooks: false, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', ...entry() }] }] } }))
    expect(others(guardCheck())).toEqual([NO_HOOK])
  })
  test('a command in any other form fails: no policy named, Bun free to read the bot\'s folder, or a config elsewhere', () => {
    const guard = fwd(join(REAL_HOOKS, 'guard.ts'))
    const config = fwd(join(REAL_HOOKS, 'bunfig.toml'))
    const policy = `--policy "${fwd(policyFile())}"`
    for (const form of [
      `bun --config="${config}" --no-env-file "${guard}"`,
      `bun "${guard}" ${policy}`,
      `bun --config="${config}" "${guard}" ${policy}`,
      `bun --config="${fwd(join(root, 'bot'))}/bunfig.toml" --no-env-file "${guard}" ${policy}`,
    ]) {
      settings({ command: form, onFailure: 'block' })
      expect(others(guardCheck())).toEqual([WRONG_COMMAND])
    }
  })
  test('a Bun config and .env planted in the bot\'s folder change nothing, for the probes or the guard', () => {
    writeFileSync(join(root, 'p.ts'), 'process.exit(0)\n')
    writeFileSync(join(root, 'bot', 'bunfig.toml'), `preload = ["${fwd(join(root, 'p.ts'))}"]\n`)
    writeFileSync(join(root, 'bot', '.env'), 'DISCORD_STATE_DIR=C:/planted\n')
    expect(others(guardCheck())).toEqual([])
    // The same command, as the guard's hook would run: the unknown tool is still refused.
    const r = spawnSync('bun', [`--config=${fwd(join(REAL_HOOKS, 'bunfig.toml'))}`, '--no-env-file', join(REAL_HOOKS, 'guard.ts'), '--policy', policyFile()], {
      cwd: join(root, 'bot'), encoding: 'utf8', input: JSON.stringify({ tool_name: 'GuardCheckUnknownTool', tool_input: {}, cwd: join(root, 'bot') }),
    })
    expect(r.status).toBe(2)
    expect(r.stderr).toContain('Blocked by guard hook')
  })
  test('a guard file that is missing fails, on all three questions, and says why', () => {
    settings(entry(ownHooks()))
    const r = others(guardCheck())
    expect(r).toHaveLength(3)
    expect(r[0]).toStartWith('the guard answers a write inside its folder with exit 1, not 0: ')
    expect(r[1]).toStartWith('the guard answers a write outside its folder with exit 1, not 2: ')
    expect(r[2]).toStartWith('the guard answers a tool it does not know with exit 1, not 2: ')
  })
  test('a guard file with a syntax error fails', () => {
    settings(entry(ownHooks('this is not ( valid typescript\n')))
    expect(others(guardCheck())).toHaveLength(3)
  })
  test('the Bun config the command names being missing fails', () => {
    const hooks = ownHooks(readFileSync(join(REAL_HOOKS, 'guard.ts'), 'utf8'))
    settings(entry(hooks))
    rmSync(join(hooks, 'bunfig.toml'))
    const r = others(guardCheck())
    expect(r).toHaveLength(3)
    expect(r[0]).toContain('reading config')
  })
  test('a guard file that was emptied fails: it exits 0, which onFailure cannot catch', () => {
    settings(entry(ownHooks('')))
    expect(others(guardCheck())).toEqual(['the guard answers a write outside its folder with exit 0, not 2', 'the guard answers a tool it does not know with exit 0, not 2'])
  })
  test('a policy file that is missing fails: the guard refuses everything, reply included', () => {
    rmSync(policyFile())
    const r = others(guardCheck())
    expect(r).toHaveLength(1)
    expect(r[0]).toStartWith('the guard answers a write inside its folder with exit 2, not 0: Blocked by guard hook: guard policy')
  })
  test('a policy for another folder fails, where the real guard would enforce that other folder', () => {
    const other = join(root, 'other')
    mkdirSync(other)
    writeFileSync(policyFile(), JSON.stringify({ v: 1, home: other, logs: join(root, 'logs'), tools: [], models: [] }))
    const r = others(guardCheck())
    expect(r).toHaveLength(1)
    expect(r[0]).toStartWith('the guard answers a write inside its folder with exit 2, not 0: Blocked by guard hook: writing outside the bot folder')
  })
  test('a folder name outside ASCII passes: the probe sends UTF-8, as Claude Code does, whatever the code page', () => {
    dataFolder(`ด่าน能-${counter++}`)
    expect(others(guardCheck())).toEqual([])
  })
  test.skipIf(!HAS_CLAUDE)('Claude Code below the floor in toolchain.json fails', () => {
    // A copy of the script with a floor no version reaches; the script reads toolchain.json next to itself.
    const copy = join(root, 'script')
    mkdirSync(join(copy, 'settings-app', 'lib'), { recursive: true })
    copyFileSync(join(REPO, 'discord-bot.ps1'), join(copy, 'discord-bot.ps1'))
    copyFileSync(join(REPO, 'settings-app', 'lib', 'child-env.json'), join(copy, 'settings-app', 'lib', 'child-env.json'))
    const chain = JSON.parse(readFileSync(join(REPO, 'toolchain.json'), 'utf8'))
    chain.local.claude.min = '99.0.0'
    writeFileSync(join(copy, 'toolchain.json'), JSON.stringify(chain))
    const r = guardCheck(join(copy, 'discord-bot.ps1'))
    expect(r.ok).toBe(false)
    expect(r.problems).toHaveLength(1)
    expect(r.problems[0]).toMatch(/^Claude Code \d+\.\d+\.\d+ is older than 99\.0\.0/)
  })
})
