// ADR-019 A1: discord-bot.ps1 masks the Claude account's e-mail before anything leaves it, and the full address
// never reaches the app. Run on made-up addresses only: the masking functions cut out of the script, and the
// whole `auth-status` with a fake `claude` that answers like `claude auth status`. Nothing real is signed in,
// out or started. Also the parts of Set-ClaudeLogin, Invoke-Check and the invite link that cannot be run here
// (they sign out this PC's Claude Code or read the bot's token), held by their text.
// First, before any app module: lib/infra/paths.ts fixes its folders when it is first imported (./setup.ts).
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from './temp'
import { accountFrom, infoFrom } from '../../settings-app/lib/account'
import { ADVISOR_COMMAND } from '../claude-models-fixture'
import { JOB_LIMIT_MS, RUN_LIMIT_MS, pool, run } from '../pool'

const REPO = resolve(import.meta.dir, '..', '..')
const SRC = readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')
const fn = (name: string, next: string) => SRC.slice(SRC.indexOf(`function ${name}`), SRC.indexOf(next, SRC.indexOf(`function ${name}`)))
const jobs = pool()
beforeAll(jobs.run, RUN_LIMIT_MS)
const ps = ['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass']

// The two functions alone, on a table of made-up addresses.
const MASKING = fn('Get-MaskedEmail', '# The Claude account the bot would use')
const EMAILS: [string, string][] = [
  ['kenneth@gmail.com', 'k***h@gmail.com'], ['ab@example.com', 'a***@example.com'], ['a@example.com', 'a***@example.com'],
  ['abc@example.com', 'a***c@example.com'], ['', ''], ['no-at-sign', ''], ['@example.com', ''], ['name@', ''],
]
// The functions and a few lines that call them, in a script file of their own (no quoting through a command line),
// the made-up values in a JSON file beside it.
const cut = (call: string, values: unknown) => jobs.add(() => {
  const d = tempDir('mask-')
  writeFileSync(join(d, 'v.json'), JSON.stringify(values))
  writeFileSync(join(d, 'try.ps1'), `${MASKING}\n$v = [IO.File]::ReadAllText($env:VECTORS) | ConvertFrom-Json\nConvertTo-Json -Compress @(@($v) | ForEach-Object { ${call} })\n`)
  return run([...ps, '-File', join(d, 'try.ps1')], { env: { ...process.env, VECTORS: join(d, 'v.json') } })
})
const masked = cut('Get-MaskedEmail $_', EMAILS.map(e => e[0]))
const ORGS: [string, string, string][] = [
  ["KENNETH@gmail.com's Organization", 'kenneth@gmail.com', "k***h@gmail.com's Organization"],
  ["someone.else@corp.example's Organization", '', "s***e@corp.example's Organization"],
  ['Team $1 of x', 'p$1@x.example', 'Team $1 of x'],
  ['x'.repeat(70), '', 'x'.repeat(60)],
]
const orgs = cut('Get-MaskedOrg $_[0] $_[1]', ORGS.map(o => [o[0], o[1]]))

describe('the masking functions', () => {
  test('first and last character of the name, *** between, the domain in full', () => {
    const r = masked()
    expect(r.err).toBe('')
    expect(JSON.parse(r.out)).toEqual(EMAILS.map(e => e[1]))
  })
  test('the organization: the address masked in any case, every other address too, then cut to 60', () => {
    const r = orgs()
    expect(r.err).toBe('')
    expect(JSON.parse(r.out)).toEqual(ORGS.map(o => o[2]))
  })
  test('every masked address is one the app keeps', () => {
    for (const [, m] of EMAILS.filter(e => e[1])) expect(accountFrom({ installed: true, readable: true, loggedIn: true, account: m }).account).toBe(m)
  })
})

// The whole command, as the app runs it (safe mode, a throwaway data folder), with a fake `claude` on the path.
const EMAIL = 'Kenneth.Made-Up@example.com'
const authStatus = (answer: Record<string, unknown>) => jobs.add(async () => {
  const root = tempDir('auth-status-')
  for (const d of ['bot', '.local', 'state', 'fake']) mkdirSync(join(root, d), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ $schemaVersion: 6, workspace: 'bot', model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'x' }))
  writeFileSync(join(root, 'fake', 'claude.cmd'), `@echo off\r\necho ${JSON.stringify(answer)}\r\n`)
  const env: Record<string, string | undefined> = { ...process.env }
  const pathKey = Object.keys(env).find(k => k.toLowerCase() === 'path') ?? 'Path'
  const path = env[pathKey]
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k]
  return run([...ps, '-File', join(REPO, 'discord-bot.ps1'), 'auth-status'], {
    env: { ...env, Path: `${join(root, 'fake')};${path}`, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state') },
  })
})
const withEmail = authStatus({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', email: EMAIL, orgName: `${EMAIL.toUpperCase()}'s Organization`, orgId: 'org-made-up' })
const withoutEmail = authStatus({ loggedIn: false, authMethod: 'none' })

describe('auth-status, really run', () => {
  test('the account and the organization leave masked, and the full address in no case and nowhere', () => {
    const r = withEmail()
    expect(r.code).toBe(0)
    const answer = JSON.parse(r.out)
    expect(answer).toMatchObject({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', account: 'K***p@example.com', org: "K***p@example.com's Organization" })
    // Nothing of the name between its first and last character, in the output, the errors, or what the app keeps.
    const kept = JSON.stringify(accountFrom(answer))
    for (const text of [r.out, r.err, kept]) {
      expect(text.toLowerCase()).not.toContain('kenneth')
      expect(text.toLowerCase()).not.toContain('made-up@')
      expect(text).not.toContain('org-made-up')
    }
    expect(JSON.parse(kept)).toMatchObject({ account: 'K***p@example.com', org: "K***p@example.com's Organization" })
  })
  test('no e-mail: empty fields', () => {
    const r = withoutEmail()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out)).toMatchObject({ loggedIn: false, account: '', org: '' })
  })
})

describe('what cannot be run here, by its text', () => {
  const login = fn('Set-ClaudeLogin', 'function Get-BotProcesses')
  test('Set-ClaudeLogin: both steps in the bot\'s clean environment, shared folder or not (audit F8)', () => {
    expect(login).toContain("New-CleanStartInfo $claude 'auth logout' $dir $botEnv")
    expect(login).toContain("New-CleanStartInfo $claude 'auth login' $dir $botEnv")
    expect(login).not.toMatch(/&\s*\$claude\b/)
  })
  test('Set-ClaudeLogin: each step\'s exit code is read, and "not signed in" is said as such (audit F7)', () => {
    expect(login).toContain('$out.ExitCode')
    expect(login).toContain('$in.ExitCode')
    expect(login).toContain('Not signed in: run setup-claude-login.cmd again.')
    expect(login.indexOf('Not signed in')).toBeLessThan(login.indexOf('not a claude.ai subscription'))
  })
  test('Set-ClaudeLogin prints the account only masked', () => {
    expect(login).toContain('Get-MaskedEmail "$($A.email)"')
    expect(login).not.toMatch(/Write-Host[^\n]*\$(now|after)\.email/)
    expect(login).not.toMatch(/Write-Host \$(now|after)\b/)
  })
  test('the invite link lets Discord show its own server picker', () => {
    const invite = fn('Get-InviteUrl', 'function Get-GuildIds')
    expect(invite).not.toContain('guild_id=')
    expect(invite).not.toContain('disable_guild_select')
    const link = /"(https:\/\/discord\.com\/oauth2\/authorize\?[^"]+)"/.exec(invite)![1].replace('$clientId', '123456789012345678').replace('$Permissions', '274877983808')
    expect(link).toMatch(/^https:\/\/discord\.com\/oauth2\/authorize\?[\w=&%.+-]+$/)
  })
  test('check reports every listed server, and keeps the old fields for the first', () => {
    const check = fn('Invoke-Check', 'function Get-InviteUrl')
    expect(check).toContain('$ids = @(Get-GuildIds)')
    expect(check).toContain('guilds               = $servers')
    expect(check).toContain('guildId              = $firstId')
  })
})

// ADR-021: `claude-info`, really run, with a made-up `claude` that writes down what it was given and answers like
// Claude Code's initialize request. The answer holds an e-mail: none of it may leave the script. How it is asked is
// held here too, because each part keeps something from happening: no plugin server (a second Discord connection
// on the bot's token), no hook (the bot folder's hook DMs the owners "online"), no session history, and the bot's
// own Claude Code folder.
const INIT = '{"type":"control_request","request_id":"claude-info","request":{"subtype":"initialize"}}\n'
const fakeSource = (log: string, mode: string) => `
import { readdirSync, writeFileSync } from 'node:fs'
const mode = ${JSON.stringify(mode)}
const advisorCommand = ${JSON.stringify(ADVISOR_COMMAND)}
const note = (stdin: string) => writeFileSync(${JSON.stringify(log)}, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd(), entries: readdirSync(process.cwd()), configDir: process.env.CLAUDE_CONFIG_DIR ?? null, stdin, pid: process.pid }))
if (mode === 'hang') { note(''); await Bun.sleep(60_000) }
const stdin = await Bun.stdin.text()
note(stdin)
const account = { email: ${JSON.stringify(EMAIL)}, organization: ${JSON.stringify(`${EMAIL}'s Organization`)}, subscriptionType: 'Claude Ultra', apiProvider: 'firstParty' }
const say = (m: unknown) => process.stdout.write(JSON.stringify(m) + '\\n')
if (mode === 'garbage') process.stdout.write('not json ' + account.email + '\\n')
else if (mode === 'refused') say({ type: 'control_response', response: { subtype: 'error', request_id: 'claude-info', error: 'no ' + account.email } })
else {
  // What a hook would print first, as Claude Code does when one runs: not the answer, so it is passed over.
  say({ type: 'system', subtype: 'hook_response', output: account.email })
  say({ type: 'control_response', response: { subtype: 'success', request_id: 'claude-info', response: {
    account: mode === 'weird' ? { ...account, subscriptionType: '<b>' + account.email + '</b>' } : account,
    claude_code_version: mode === 'weird' ? '2.1.302; rm -rf' : '2.1.999',
    // ADR-021: the models as /model lists them. One level, none, a name that is no name, a name twice, an address
    // in a line, and a level of the wrong shape: what PowerShell 5.1 and a careless answer get wrong.
    models: [
      { value: 'opus', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'Best for everyday', supportsEffort: true, supportedEffortLevels: ['low', 'High', 'max'] },
      { value: 'one', resolvedModel: 'one', displayName: 'One Level', description: 'Only low', supportsEffort: true, supportedEffortLevels: ['low'] },
      { value: 'none', resolvedModel: 'none', displayName: 'No Levels', description: 'mail ' + account.email, supportsEffort: false },
      { value: 'bad name', displayName: 'Bad' },
      { value: 'opus', displayName: 'Twice' },
    ],
    // ADR-022 S3: the commands as the initialize answer lists them (69 on 2.1.302). Only /advisor's hint may leave the
    // script: the advisor as measured, with none, with the docs' own placeholder, with a hint that is no hint, and an
    // answer from a Claude Code that lists no commands.
    ...(mode === 'old' ? {} : { commands: [
      { name: 'model', description: 'Set the AI model for ' + account.email, argumentHint: '[model]' },
      ...(mode === 'absent' ? [] : [
        mode === 'placeholder' ? { ...advisorCommand, argumentHint: '[model|off]' }
          : mode === 'weird' ? { ...advisorCommand, argumentHint: '[opus|' + account.email + ']\u0007' } : advisorCommand,
      ]),
      { name: 'advisor-like', description: 'not the one', argumentHint: '[haiku]' },
    ] }),
  } } })
}
`
// How long the script waits for the made-up Claude Code here (CLAUDE_INFO_LIMIT_MS, safe mode only). The script
// itself then gets that wait and a whole program's time on top, for PowerShell to start and for the kill of one that
// never answers: with 5 seconds in all for a 4-second wait, a busy PC cut it off (GitHub CI on 2905fc9 and the
// pre-push run of d1f71dd, 2026-11-16).
const INFO_WAIT_MS = 4000
const claudeInfoRun = (mode: string, bot: Record<string, unknown> = {}) => jobs.add(async () => {
  const root = tempDir('claude-info-')
  for (const d of ['bot', '.local', 'state', 'fake']) mkdirSync(join(root, d), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ $schemaVersion: 6, workspace: 'bot', model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'x', bot }))
  const log = join(root, 'log.json')
  writeFileSync(join(root, 'fake', 'claude.ts'), fakeSource(log, mode))
  writeFileSync(join(root, 'fake', 'claude.cmd'), `@echo off\r\n"${process.execPath}" "${join(root, 'fake', 'claude.ts')}" %*\r\n`)
  const env: Record<string, string | undefined> = { ...process.env }
  const pathKey = Object.keys(env).find(k => k.toLowerCase() === 'path') ?? 'Path'
  const path = env[pathKey]
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k]
  const r = await run([...ps, '-File', join(REPO, 'discord-bot.ps1'), 'claude-info'], {
    env: { ...env, Path: `${join(root, 'fake')};${path}`, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state'), CLAUDE_INFO_LIMIT_MS: String(INFO_WAIT_MS) },
    limitMs: INFO_WAIT_MS + JOB_LIMIT_MS,
  })
  // What the made-up claude wrote down, and whether the folder it ran in is still there after the script.
  let seen: { argv: string[]; cwd: string; entries: string[]; configDir: string | null; stdin: string; pid: number } | null = null
  try { seen = JSON.parse(readFileSync(log, 'utf8')) } catch { /* it never started */ }
  // A process that is gone cannot be signalled; one the script failed to end still can.
  let alive = false
  if (seen) { await Bun.sleep(500); try { process.kill(seen.pid, 0); alive = true } catch { alive = false } }
  return { ...r, root, seen, folderLeft: seen ? existsSync(seen.cwd) : false, alive }
})
// What the script keeps of the models above.
const KEPT = [
  { value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: 'Best for everyday', effort: true, levels: ['low', 'max'] },
  { value: 'one', resolved: 'one', name: 'One Level', about: 'Only low', effort: true, levels: ['low'] },
  { value: 'none', resolved: 'none', name: 'No Levels', about: '', effort: false, levels: [] },
]
const answered = claudeInfoRun('ok', { claudeConfigDir: 'C:/bot-claude' })
const sharedFolder = claudeInfoRun('ok')
const hung = claudeInfoRun('hang')
const garbage = claudeInfoRun('garbage')
const refused = claudeInfoRun('refused')
const weird = claudeInfoRun('weird')
const absent = claudeInfoRun('absent')
const placeholder = claudeInfoRun('placeholder')
const old = claudeInfoRun('old')
// A wrong Claude Code folder setting: Claude Code is not asked at all, rather than asked as someone else.
const badFolder = claudeInfoRun('ok', { claudeConfigDir: 'relative' })
const leaks = (r: { out: string; err: string }) => {
  for (const text of [r.out, r.err]) {
    expect(text.toLowerCase()).not.toContain('kenneth')
    expect(text.toLowerCase()).not.toContain('made-up@')
  }
}

describe('claude-info, really run', () => {
  test('the plan and the version, and nothing else of the answer', () => {
    const r = answered()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out)).toEqual({ installed: true, answered: true, plan: 'Claude Ultra', version: '2.1.999', problem: '', models: KEPT, advisor: { command: true, hint: ADVISOR_COMMAND.argumentHint } })
    leaks(r)
  })
  test('one line on the input: the initialize request, and no prompt', () => {
    expect(answered().seen?.stdin).toBe(INIT)
  })
  test('no plugin server, no hook, no session history, in print mode with the stream format', () => {
    const argv = answered().seen!.argv
    for (const flag of ['-p', '--strict-mcp-config', '--no-session-persistence', '--verbose']) expect(argv).toContain(flag)
    expect(argv[argv.indexOf('--input-format') + 1]).toBe('stream-json')
    expect(argv[argv.indexOf('--output-format') + 1]).toBe('stream-json')
    expect(JSON.parse(argv[argv.indexOf('--settings') + 1])).toEqual({ disableAllHooks: true })
    // No --mcp-config: with --strict-mcp-config, that is no server at all.
    expect(argv.some(a => a.startsWith('--mcp-config'))).toBe(false)
  })
  test('in a new empty folder, never the bot\'s or the data folder, and the folder is removed after', () => {
    const r = answered()
    expect(r.seen!.entries).toEqual([])
    expect(r.seen!.cwd).toMatch(/[\\/]claude-info-[0-9a-f]{32}$/)
    expect(r.seen!.cwd.toLowerCase().startsWith(r.root.toLowerCase())).toBe(false)
    expect(r.seen!.cwd.toLowerCase().startsWith(REPO.toLowerCase())).toBe(false)
    expect(r.folderLeft).toBe(false)
  })
  test('the bot\'s own Claude Code folder when it has one, and none passed on when it shares the PC user\'s', () => {
    expect(answered().seen!.configDir).toBe('C:/bot-claude')
    expect(sharedFolder().seen!.configDir).toBeNull()
  })
  test('a Claude Code that never answers is ended, and said as such', () => {
    const r = hung()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out)).toEqual({ installed: true, answered: false, plan: '', version: '', problem: 'timeout', models: [], advisor: null })
    expect(r.alive).toBe(false)
    expect(r.folderLeft).toBe(false)
  })
  test('an answer that is not one: no plan, and nothing of what it printed', () => {
    const g = garbage()
    expect(JSON.parse(g.out)).toEqual({ installed: true, answered: false, plan: '', version: '', problem: 'no answer', models: [], advisor: null })
    leaks(g)
    const f = refused()
    expect(JSON.parse(f.out)).toEqual({ installed: true, answered: false, plan: '', version: '', problem: 'refused', models: [], advisor: null })
    leaks(f)
  })
  test('a wrong Claude Code folder setting: not asked, and said as a failure without the error\'s own text', () => {
    const r = badFolder()
    expect(JSON.parse(r.out)).toEqual({ installed: true, answered: false, plan: '', version: '', problem: 'failed', models: [], advisor: null })
    expect(r.seen).toBeNull()
  })
  test('a plan or a version that is not plain short text is dropped, also in the script', () => {
    const r = weird()
    expect(JSON.parse(r.out)).toMatchObject({ installed: true, answered: true, plan: '', version: '', problem: '' })
    leaks(r)
  })
  test('the models: each field by its rule, one level still a list, none an empty one, nothing of an address', () => {
    expect(JSON.parse(answered().out).models).toEqual(KEPT)
  })
  // ADR-022 decision 2: the advisor's choices are the models of /advisor's hint that the same answer lists; "off"
  // is the app's own switch. Each state as the script says it and as the app keeps it.
  test('the advisor: the hint of /advisor only, and the app keeps the models of it that Claude Code lists', () => {
    const out = JSON.parse(answered().out)
    expect(out.advisor).toEqual({ command: true, hint: '[fable|opus|sonnet|off]' })
    // The made-up answer lists opus, one and none: of fable, opus, sonnet and off only opus is a model it lists.
    expect(infoFrom(out).advisors).toEqual({ state: 'known', names: ['opus'] })
  })
  test('no /advisor among the commands: absent, said as such', () => {
    const out = JSON.parse(absent().out)
    expect(out.advisor).toEqual({ command: false, hint: '' })
    expect(infoFrom(out).advisors).toEqual({ state: 'absent', names: [] })
    leaks(absent())
  })
  test('the docs\' own placeholder "[model|off]": read, and no model of it is listed', () => {
    const out = JSON.parse(placeholder().out)
    expect(out.advisor).toEqual({ command: true, hint: '[model|off]' })
    expect(infoFrom(out).advisors).toEqual({ state: 'known', names: [] })
  })
  test('a hint that holds an address is dropped whole, and the app cannot read the rest: unknown', () => {
    const out = JSON.parse(weird().out)
    expect(out.advisor).toEqual({ command: true, hint: '' })
    expect(infoFrom({ ...out, installed: true, answered: true }).advisors).toEqual({ state: 'unknown', names: [] })
  })
  test('an answer that lists no commands says nothing of the advisor', () => {
    const out = JSON.parse(old().out)
    expect(out.answered).toBe(true)
    expect(out.advisor).toBeNull()
    expect(infoFrom(out).advisors).toEqual({ state: 'unknown', names: [] })
  })
})

// ADR-021: what `start` would run, with the list the app kept. A model Claude Code says takes no effort level gets
// no --effort; any other gets the stored one; with no list, the effort is passed as before. Safe mode, a throwaway
// data folder: nothing is started.
const launchArgs = (model: string, effort: string, list: unknown[] | null) => jobs.add(async () => {
  const root = tempDir('launch-effort-')
  for (const d of ['bot', '.local', 'state']) mkdirSync(join(root, d), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ $schemaVersion: 6, workspace: 'bot', model, effort, permissionMode: 'manual', sessionName: 'x' }))
  if (list) writeFileSync(join(root, '.local', 'claude-info.json'), JSON.stringify({ at: 1, models: list }))
  return run([...ps, '-File', join(REPO, 'discord-bot.ps1'), 'launch-args'], { env: { ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state') } })
})
const noLevels = launchArgs('none', 'xhigh', KEPT)
const withLevels = launchArgs('opus', 'max', KEPT)
const noList = launchArgs('none', 'high', null)
const fullId = launchArgs('claude-fable-5-2', 'medium', null)
const notAName = launchArgs('opus --dangerously-skip-permissions', 'medium', KEPT)
const notALevel = launchArgs('opus', 'MAX;', KEPT)
const argsOf = (r: { out: string }) => JSON.parse(r.out) as { args: string[]; warnings: string[] }

describe('launch-args with Claude Code\'s list', () => {
  test('a model with no effort levels: no --effort, and said', () => {
    const a = argsOf(noLevels())
    expect(a.args).not.toContain('--effort')
    expect(a.args.slice(a.args.indexOf('--model'), a.args.indexOf('--model') + 2)).toEqual(['--model', 'none'])
    expect(a.warnings.join(' ')).toContain('takes no effort level')
  })
  test('a model with levels, or no list at all: the stored effort, as before', () => {
    const a = argsOf(withLevels())
    expect(a.args.slice(a.args.indexOf('--effort'), a.args.indexOf('--effort') + 2)).toEqual(['--effort', 'max'])
    const b = argsOf(noList())
    expect(b.args.slice(b.args.indexOf('--effort'), b.args.indexOf('--effort') + 2)).toEqual(['--effort', 'high'])
  })
  test('a full model id starts: no list of four names any more', () => {
    const a = argsOf(fullId())
    expect(a.args.slice(a.args.indexOf('--model'), a.args.indexOf('--model') + 2)).toEqual(['--model', 'claude-fable-5-2'])
  })
  test('a model or an effort that is not a name never reaches a command line', () => {
    const a = notAName()
    expect(a.code).not.toBe(0)
    expect(a.out + a.err).toContain('is not a model name')
    const b = notALevel()
    expect(b.code).not.toBe(0)
    expect(b.out + b.err).toContain('is not an effort level')
  })
})

describe('claude-info and the login window, by their text', () => {
  test('auth-status no longer gives a plan: Claude Code\'s own answer does', () => {
    expect(fn('Get-AuthStatus', 'function Get-ClaudeInit')).not.toContain('subscriptionType')
  })
  test('the login window names the plan from Claude Code\'s answer', () => {
    const login = fn('Set-ClaudeLogin', 'function Get-BotProcesses')
    expect(login).toContain('(Get-ClaudeInit).plan')
    expect(login).not.toContain('subscriptionType')
  })
})
