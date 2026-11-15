// discord-bot.ps1 guard-check: what a bot start checks about the guard, on throwaway data folders in
// safe mode. The guard's own rules are in tests/guard-test.ts, and what Claude Code does with the
// hook entry in hook-failure.test.ts. Starts nothing and contacts nothing.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { tempDir } from '../settings/temp'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const REPO = resolve(import.meta.dir, '..', '..')
const REAL_HOOKS = join(REPO, 'settings-app', 'hooks')
const HAS_CLAUDE = !!Bun.which('claude')
const fwd = (p: string) => p.replace(/\\/g, '/')
// The guard refuses a home under AppData, where the temp folder is.
const TOP = tempDir('.guard-check-test-', { under: homedir() })
let counter = 0

const policyFile = (root: string) => join(root, '.local', 'workspaces', 'current', 'guard.json')
const settingsFile = (root: string) => join(root, 'bot', '.claude', 'settings.json')
const command = (root: string, hooks = REAL_HOOKS) => `bun --config="${fwd(hooks)}/bunfig.toml" --no-env-file "${fwd(hooks)}/guard.ts" --policy "${fwd(policyFile(root))}"`
const entry = (root: string, hooks = REAL_HOOKS) => ({ command: command(root, hooks), onFailure: 'block' })
function settings(root: string, hook: Record<string, unknown> = entry(root), extra: Record<string, unknown> = { disableAllHooks: false }) {
  writeFileSync(settingsFile(root), JSON.stringify({ ...extra, hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', ...hook }] }] } }))
}
// A folder of hooks of the test's own, holding the config the command names.
function ownHooks(root: string, guard?: string): string {
  const hooks = join(root, 'settings-app', 'hooks')
  mkdirSync(hooks, { recursive: true })
  copyFileSync(join(REAL_HOOKS, 'bunfig.toml'), join(hooks, 'bunfig.toml'))
  if (guard !== undefined) writeFileSync(join(hooks, 'guard.ts'), guard)
  return hooks
}

// Each start of the script is PowerShell, which a CI runner starts slowly: a start gets the 60 seconds a
// test of this file had when it ran the script itself.
const START_LIMIT_MS = 60_000
async function guardCheck(root: string, script = join(REPO, 'discord-bot.ps1')) {
  const ps = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const r = await run([ps, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, 'guard-check'], {
    env: { ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state') }, limitMs: START_LIMIT_MS,
  })
  const json = JSON.parse(r.out) as { ok: boolean; cwd: string; problems: string[] }
  return { exit: r.code, root, ...json }
}
// Where Claude Code is not installed (CI) its version is a problem of its own, not the one under test.
const others = (r: { problems: string[] }) => r.problems.filter(p => HAS_CLAUDE || !p.includes('Claude Code version'))
const WRONG_ENTRY = 'the guard hook in settings.json is not the entry the settings app writes, with onFailure: block'
const WRONG_COMMAND = 'the guard hook in settings.json is not the command the settings app writes'
const OFF = 'disableAllHooks switches the hooks off'
const NO_HOOK = 'settings.json has no guard hook for every tool'

function dataFolder(name = `case-${counter++}`): string {
  const root = join(TOP, name)
  mkdirSync(join(root, 'bot', '.claude'), { recursive: true })
  mkdirSync(join(root, 'logs'), { recursive: true })
  mkdirSync(join(root, '.local', 'workspaces', 'current'), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ workspace: 'bot', owners: [] }))
  writeFileSync(policyFile(root), JSON.stringify({ v: 1, home: join(root, 'bot'), logs: join(root, 'logs'), tools: [], models: [] }))
  settings(root)
  return root
}
// One start of the script on a data folder of its own, which `arrange` changes first. The 30 starts are
// declared while the file loads and run several at a time before the tests (tests/pool.ts): one after another
// they took 19 seconds. No start sees another's folder, and each test asserts on its own starts.
const jobs = pool()
beforeAll(jobs.run, RUN_LIMIT_MS)
const start = (arrange: (root: string) => void = () => {}, name?: string) => jobs.add(async () => {
  const root = dataFolder(name)
  arrange(root)
  return guardCheck(root)
})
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
  // A test that is skipped where Claude Code is not installed declares no start there.
  const working = HAS_CLAUDE ? start() : null
  test.skipIf(!HAS_CLAUDE)('a working guard with the setting passes, and exit 0', () => {
    const r = working!()
    expect(r.problems).toEqual([])
    expect(r.ok).toBe(true)
    expect(r.exit).toBe(0)
    expect(r.cwd.toLowerCase()).toBe(join(r.root, 'bot').toLowerCase())
  })
  const quiet = start()
  test('the probes leave nothing in the audit log and write nothing', () => {
    const r = quiet()
    expect(others(r)).toEqual([])
    expect(readdirSync(join(r.root, 'logs'))).toEqual([])
    expect(readdirSync(join(r.root, 'bot'))).toEqual(['.claude'])
  })
  const noBlock = start(root => settings(root, { command: command(root) }))
  test('a hook entry without onFailure: block fails, with exit 1', () => {
    const r = noBlock()
    expect(r.ok).toBe(false)
    expect(r.exit).toBe(1)
    expect(others(r)).toEqual([WRONG_ENTRY])
  })
  const beside = [{ async: true }, { if: 'Bash(git *)' }, { timeout: 5 }].map(extra => start(root => settings(root, { ...entry(root), ...extra })))
  test('an entry with anything beside what the app writes fails: async or if would leave a guard that stops nothing', () => {
    for (const r of beside) {
      expect(others(r())).toEqual([WRONG_ENTRY])
    }
  })
  const good = (root: string) => ({ hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', ...entry(root) }] }] } })
  const otherCase = start(root => settings(root, { command: command(root), OnFailure: 'block' }))
  const otherType = start(root => settings(root, { command: command(root), onFailure: ['block'] }))
  const offOtherCase = start(root => writeFileSync(settingsFile(root), JSON.stringify({ ...good(root), DisableAllHooks: false })))
  const offAsText = start(root => writeFileSync(settingsFile(root), JSON.stringify({ ...good(root), disableAllHooks: 'false' })))
  const hooksOtherCase = start(root => writeFileSync(settingsFile(root), JSON.stringify({ disableAllHooks: false, Hooks: good(root).hooks })))
  test('a key PowerShell would find but Claude Code would not fails: another case, or another type', () => {
    expect(others(otherCase())).toEqual([WRONG_ENTRY])
    expect(others(otherType())).toEqual([WRONG_ENTRY])
    expect(others(offOtherCase())).toEqual([OFF])
    expect(others(offAsText())).toEqual([OFF])
    expect(others(hooksOtherCase())).toEqual([NO_HOOK])
  })
  const offInSettings = start(root => settings(root, undefined, { disableAllHooks: true }))
  const offInLocal = start(root => {
    settings(root)
    writeFileSync(join(root, 'bot', '.claude', 'settings.local.json'), JSON.stringify({ disableAllHooks: true }))
  })
  test('settings with hooks switched off fail, in settings.json or in settings.local.json, which outranks it', () => {
    expect(others(offInSettings())).toEqual([OFF])
    expect(others(offInLocal())).toEqual([OFF])
  })
  const notJson = start(root => writeFileSync(settingsFile(root), '{ not json'))
  const missing = start(root => rmSync(settingsFile(root)))
  test('settings that are not JSON, or missing, fail', () => {
    expect(others(notJson())).toEqual(['.claude\\settings.json is missing or not JSON'])
    expect(others(missing())).toEqual(['.claude\\settings.json is missing or not JSON'])
  })
  const noHook = start(root => writeFileSync(settingsFile(root), JSON.stringify({ disableAllHooks: false, hooks: {} })))
  const someTools = start(root => writeFileSync(settingsFile(root), JSON.stringify({ disableAllHooks: false, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', ...entry(root) }] }] } })))
  test('settings with no guard hook, or one for only some tools, fail', () => {
    expect(others(noHook())).toEqual([NO_HOOK])
    expect(others(someTools())).toEqual([NO_HOOK])
  })
  const guard = fwd(join(REAL_HOOKS, 'guard.ts'))
  const config = fwd(join(REAL_HOOKS, 'bunfig.toml'))
  const policy = (root: string) => `--policy "${fwd(policyFile(root))}"`
  const forms = [
    () => `bun --config="${config}" --no-env-file "${guard}"`,
    (root: string) => `bun "${guard}" ${policy(root)}`,
    (root: string) => `bun --config="${config}" "${guard}" ${policy(root)}`,
    (root: string) => `bun --config="${fwd(join(root, 'bot'))}/bunfig.toml" --no-env-file "${guard}" ${policy(root)}`,
  ].map(form => start(root => settings(root, { command: form(root), onFailure: 'block' })))
  test('a command in any other form fails: no policy named, Bun free to read the bot\'s folder, or a config elsewhere', () => {
    for (const r of forms) {
      expect(others(r())).toEqual([WRONG_COMMAND])
    }
  })
  const planted = jobs.add(async () => {
    const root = dataFolder()
    writeFileSync(join(root, 'p.ts'), 'process.exit(0)\n')
    writeFileSync(join(root, 'bot', 'bunfig.toml'), `preload = ["${fwd(join(root, 'p.ts'))}"]\n`)
    writeFileSync(join(root, 'bot', '.env'), 'DISCORD_STATE_DIR=C:/planted\n')
    const check = await guardCheck(root)
    // The same command, as the guard's hook would run: the unknown tool is still refused.
    const hook = await run(['bun', `--config=${fwd(join(REAL_HOOKS, 'bunfig.toml'))}`, '--no-env-file', join(REAL_HOOKS, 'guard.ts'), '--policy', policyFile(root)], {
      cwd: join(root, 'bot'), stdin: JSON.stringify({ tool_name: 'GuardCheckUnknownTool', tool_input: {}, cwd: join(root, 'bot') }), limitMs: START_LIMIT_MS,
    })
    return { check, hook }
  })
  test('a Bun config and .env planted in the bot\'s folder change nothing, for the probes or the guard', () => {
    const r = planted()
    expect(others(r.check)).toEqual([])
    expect(r.hook.code).toBe(2)
    expect(r.hook.err).toContain('Blocked by guard hook')
  })
  const noGuard = start(root => settings(root, entry(root, ownHooks(root))))
  test('a guard file that is missing fails, on all three questions, and says why', () => {
    const r = others(noGuard())
    expect(r).toHaveLength(3)
    expect(r[0]).toStartWith('the guard answers a write inside its folder with exit 1, not 0: ')
    expect(r[1]).toStartWith('the guard answers a write outside its folder with exit 1, not 2: ')
    expect(r[2]).toStartWith('the guard answers a tool it does not know with exit 1, not 2: ')
  })
  const brokenGuard = start(root => settings(root, entry(root, ownHooks(root, 'this is not ( valid typescript\n'))))
  test('a guard file with a syntax error fails', () => {
    expect(others(brokenGuard())).toHaveLength(3)
  })
  const noConfig = start(root => {
    const hooks = ownHooks(root, readFileSync(join(REAL_HOOKS, 'guard.ts'), 'utf8'))
    settings(root, entry(root, hooks))
    rmSync(join(hooks, 'bunfig.toml'))
  })
  test('the Bun config the command names being missing fails', () => {
    const r = others(noConfig())
    expect(r).toHaveLength(3)
    expect(r[0]).toContain('reading config')
  })
  const emptied = start(root => settings(root, entry(root, ownHooks(root, ''))))
  test('a guard file that was emptied fails: it exits 0, which onFailure cannot catch', () => {
    expect(others(emptied())).toEqual(['the guard answers a write outside its folder with exit 0, not 2', 'the guard answers a tool it does not know with exit 0, not 2'])
  })
  const noPolicy = start(root => rmSync(policyFile(root)))
  test('a policy file that is missing fails: the guard refuses everything, reply included', () => {
    const r = others(noPolicy())
    expect(r).toHaveLength(1)
    expect(r[0]).toStartWith('the guard answers a write inside its folder with exit 2, not 0: Blocked by guard hook: guard policy')
  })
  const otherHome = start(root => {
    const other = join(root, 'other')
    mkdirSync(other)
    writeFileSync(policyFile(root), JSON.stringify({ v: 1, home: other, logs: join(root, 'logs'), tools: [], models: [] }))
  })
  test('a policy for another folder fails, where the real guard would enforce that other folder', () => {
    const r = others(otherHome())
    expect(r).toHaveLength(1)
    expect(r[0]).toStartWith('the guard answers a write inside its folder with exit 2, not 0: Blocked by guard hook: writing outside the bot folder')
  })
  const thaiName = start(undefined, `ด่าน能-${counter++}`)
  test('a folder name outside ASCII passes: the probe sends UTF-8, as Claude Code does, whatever the code page', () => {
    expect(others(thaiName())).toEqual([])
  })
  const belowFloor = HAS_CLAUDE ? jobs.add(async () => {
    const root = dataFolder()
    // A copy of the script with a floor no version reaches; the script reads toolchain.json next to itself.
    const copy = join(root, 'script')
    mkdirSync(join(copy, 'settings-app', 'lib'), { recursive: true })
    copyFileSync(join(REPO, 'discord-bot.ps1'), join(copy, 'discord-bot.ps1'))
    copyFileSync(join(REPO, 'settings-app', 'lib', 'child-env.json'), join(copy, 'settings-app', 'lib', 'child-env.json'))
    const chain = JSON.parse(readFileSync(join(REPO, 'toolchain.json'), 'utf8'))
    chain.local.claude.min = '99.0.0'
    writeFileSync(join(copy, 'toolchain.json'), JSON.stringify(chain))
    return guardCheck(root, join(copy, 'discord-bot.ps1'))
  }) : null
  test.skipIf(!HAS_CLAUDE)('Claude Code below the floor in toolchain.json fails', () => {
    const r = belowFloor!()
    expect(r.ok).toBe(false)
    expect(r.problems).toHaveLength(1)
    expect(r.problems[0]).toMatch(/^Claude Code \d+\.\d+\.\d+ is older than 99\.0\.0/)
  })
})
