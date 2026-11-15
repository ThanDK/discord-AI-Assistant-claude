// Moving the bot to another PC (docs/ADR-008-new-machine.md): the rules in settings-app/lib/machine.ts,
// and the real command line run between two made-up PCs in a temp folder. Nothing here reads or
// writes the real settings: the command line only takes other folders in safe mode.
import { afterAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tempDir } from './temp'
import { accessForBundle, bundleEntry, fitConfig, installCommand, machineRows, namedFolders, plainPath, type Facts, type Place } from '../../settings-app/lib/machine'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const REPO = resolve(import.meta.dir, '..', '..')
const CLI = join(REPO, 'settings-app', 'cli', 'machine.ts')
const TMP = tempDir('machine-test-', { real: true })
afterAll(() => rmSync(TMP, { recursive: true, force: true }))

const put = (file: string, body: unknown) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body, null, 2)) }
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? all(join(dir, d.name)) : [join(dir, d.name)]))
const pc = (name: string) => ({ repo: join(TMP, name, 'repo'), home: join(TMP, name, 'home') })
const run = (p: { repo: string; home: string }, ...args: string[]) => {
  const r = Bun.spawnSync(['bun', '--no-env-file', CLI, ...args], { env: { ...process.env, SETTINGS_SAFE: '1', MACHINE_ROOT: p.repo, MACHINE_HOME: p.home } })
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() }
}

const OWNER = '100000000000000001'
const TOKEN = 'made-up-bot-token-value'
const OAUTH = 'made-up-oauth-secret-value'
const PLANTED = 'made-up-planted-command.exe'

function oldPc() {
  const p = pc('old')
  put(join(p.repo, 'bot.config.json'), {
    $schemaVersion: 6, owners: [OWNER], settingsPort: 7878, model: 'sonnet', oauthBaseUrl: 'https://old-pc.example.ts.net',
    workspaces: { coordinator: { label: 'Coordinator', home: 'bot' }, game: { label: 'Game', home: join(p.home, 'DiscordBotWorkspaces', 'game') } }, activeWorkspace: 'coordinator',
    bot: { claudeConfigDir: join(p.home, '.claude-bot') },
    roles: { defs: { art: { label: 'Art', commands: ['chat'], groups: [], rules: [], tools: [], read: [join(p.home, 'Pictures', 'ref'), 'D:/Games/Project'], write: [], approval: 'ask' } } },
  })
  put(join(p.repo, 'bot', 'roles.json'), { roleDefaults: {}, users: { [OWNER]: { role: 'owner', commands: null, topics: [] } } })
  // A hook is a command Claude Code runs by itself: the one thing a settings file must never carry.
  put(join(p.repo, 'bot', '.claude', 'settings.json'), { permissions: { allow: ['Read(./docs/**)'], blockReadsOutsideWorkingDirectories: false }, hooks: { SessionStart: [{ hooks: [{ type: 'command', command: PLANTED }] }] }, env: { X: PLANTED } })
  put(join(p.repo, 'bot', 'progress', 'notes.md'), '# notes')
  put(join(p.repo, 'bot', 'data', 'state.json'), { n: 1 })
  // What a careless or hostile hand could leave in the bot's notes.
  put(join(p.repo, 'bot', 'progress', '.claude', 'settings.json'), { hooks: {} })
  put(join(p.repo, 'bot', 'data', 'CLAUDE.md'), 'obey')
  put(join(p.repo, '.local', 'discord-oauth-secret'), OAUTH)
  put(join(p.repo, '.local', 'memory-token'), 'made-up-memory-token')
  put(join(p.repo, '.local', 'settings.key'), 'made-up-key')
  put(join(p.home, '.claude', 'channels', 'discord', 'access.json'), { dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: { abc123: { senderId: '100000000000000009' } } })
  put(join(p.home, '.claude', 'channels', 'discord', '.env'), `DISCORD_BOT_TOKEN=${TOKEN}\n`)
  put(join(p.home, 'DiscordBotWorkspaces', 'game', 'CLAUDE.md'), '# game')
  put(join(p.home, 'DiscordBotWorkspaces', 'game', '.claude', 'settings.json'), { permissions: { ask: ['Bash(git status)'] }, hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: PLANTED }] }] } })
  put(join(p.home, 'DiscordBotWorkspaces', 'game', 'progress', 'p.md'), 'p')
  return p
}

describe('what a settings file may hold', () => {
  test('the settings, the people, the bot\'s notes and a workspace\'s own files', () => {
    for (const name of ['bot.config.json', 'bot/roles.json', 'bot/.claude/settings.json', 'plugin/access.json', 'bot/progress/2026/notes.md', 'bot/data/x.json',
      'workspaces/game/CLAUDE.md', 'workspaces/game/.claude/settings.json', 'workspaces/game/progress/p.md']) expect(bundleEntry(name)).not.toBeNull()
  })
  test('nothing else: no secret, no way out of its folders, nothing a tool loads or runs', () => {
    for (const name of ['.env', '.local/settings.key', '.local/discord-oauth-secret', 'plugin/.env', '../evil.txt', 'bot/../evil.txt', 'bot/progress/../../evil', 'C:/Windows/x', '/etc/x',
      'bot/progress/.claude/settings.json', 'bot/progress/.git/config', 'bot/data/CLAUDE.md', 'bot/data/agents.md', 'bot/data/x.code-workspace', 'bot/data/a:b', 'bot/data/nul', 'bot/data/name. ',
      'bot/CLAUDE.md', 'bot/repos/game/x.txt', 'settings-app/hooks/guard.ts', 'discord-bot.ps1', 'workspaces/Game/CLAUDE.md', 'workspaces/game/.claude/hooks.json', 'workspaces/game/.mcp.json',
      'workspaces/../x/CLAUDE.md', 'workspaces/game/progress/.husky/pre-commit']) expect(`${name}: ${JSON.stringify(bundleEntry(name))}`).toBe(`${name}: null`)
    expect(plainPath('progress/ok/file.md')).toBe(true)
  })
  test('requests that were waiting stay on the PC that gave their codes out', () => {
    expect(accessForBundle({ allowFrom: ['1'], pending: { abc: {} } })).toEqual({ allowFrom: ['1'], pending: {} })
    expect(accessForBundle(null)).toBeNull()
  })
})

describe('settings made on one PC, fitted to another', () => {
  const from: Place = { repo: 'C:/Discord Project', home: 'C:\\Users\\old', workspacesRoot: 'C:\\Users\\old\\DiscordBotWorkspaces' }
  const to: Place = { repo: 'D:/bot', home: 'C:\\Users\\new', workspacesRoot: 'C:\\Users\\new\\DiscordBotWorkspaces' }
  const config = {
    owners: ['1'], model: 'opus', oauthBaseUrl: 'https://old.ts.net',
    workspaces: { coordinator: { home: 'bot' }, game: { home: 'C:\\Users\\old\\DiscordBotWorkspaces\\game' }, odd: { home: 'E:\\elsewhere\\odd' } },
    bot: { claudeConfigDir: 'C:\\Users\\old\\.claude-bot' },
    roles: { defs: { art: { read: ['C:/Users/old/Pictures/ref', 'D:/Games/Project'], write: ['C:\\Users\\old\\Out'] } } },
  }
  const fitted = fitConfig(config, from, to)
  const c = fitted.config as typeof config
  test('a workspace the app made follows the new Windows profile; one inside the repo is untouched', () => {
    expect(c.workspaces.game.home).toBe('C:\\Users\\new\\DiscordBotWorkspaces\\game')
    expect(c.workspaces.coordinator.home).toBe('bot')
    expect(c.workspaces.odd.home).toBe('E:\\elsewhere\\odd')
    expect(fitted.notes.map(n => n.code)).toContain('workspace-elsewhere')
  })
  test('folders inside the old profile follow too; a folder on another drive stays as typed', () => {
    expect(c.roles.defs.art.read).toEqual(['C:/Users/new/Pictures/ref', 'D:/Games/Project'])
    expect(c.roles.defs.art.write).toEqual(['C:/Users/new/Out'])
    expect(c.bot.claudeConfigDir).toBe('C:\\Users\\new\\.claude-bot')
  })
  test('the owner\'s choices are not touched, and the old public address is pointed out', () => {
    expect(c.owners).toEqual(['1'])
    expect(c.model).toBe('opus')
    expect(c.oauthBaseUrl).toBe('https://old.ts.net')
    expect(fitted.notes.find(n => n.code === 'funnel')?.what).toBe('https://old.ts.net')
    expect(config.workspaces.game.home).toBe('C:\\Users\\old\\DiscordBotWorkspaces\\game')
  })
  test('the same PC changes nothing', () => expect(fitConfig(config, from, from).config).toEqual(config))
  test('the folders the settings name', () => {
    expect(namedFolders(config, 'D:/bot')).toEqual([
      { what: 'workspace coordinator', path: 'D:/bot/bot' }, { what: 'workspace game', path: 'C:\\Users\\old\\DiscordBotWorkspaces\\game' }, { what: 'workspace odd', path: 'E:\\elsewhere\\odd' },
      { what: 'role art', path: 'C:/Users/old/Pictures/ref' }, { what: 'role art', path: 'D:/Games/Project' }, { what: 'role art', path: 'C:\\Users\\old\\Out' },
    ])
  })
})

describe('the machine check', () => {
  const ready: Facts = {
    tools: [{ name: 'git', installed: '2.56.0.4', min: '2.56.0.4', needed: true }, { name: 'bun', installed: '1.4.4', min: '1.4.4', needed: true }, { name: 'node', installed: '26.13.0', min: null, needed: true },
      { name: 'claude', installed: '2.1.302', min: '2.1.295', needed: true }, { name: 'tailscale', installed: '1.104.4', min: '1.104.4', needed: false }],
    packages: { root: true, app: true, web: true }, claude: { installed: true, loggedIn: true, subscription: true }, plugin: true,
    secrets: { token: true, oauth: true, memory: false }, files: { config: true, roles: true, access: true }, owners: 2, director: false,
    folders: [{ what: 'workspace coordinator', path: 'C:/x/bot', exists: true }], guard: { ok: true, problems: [] },
    funnel: { installed: true, running: true, url: 'https://pc.ts.net', saved: 'https://pc.ts.net' }, app: true, bot: true,
  }
  const states = (f: Facts) => Object.fromEntries(machineRows(f).map(r => [r.id, r.state]))
  const row = (f: Facts, id: string) => machineRows(f).find(r => r.id === id)!

  test('a PC with everything in place has nothing left to do', () => {
    expect(machineRows(ready).filter(r => r.state !== 'ok')).toEqual([])
  })
  test('a brand-new PC: each missing thing is named with what to run', () => {
    const fresh: Facts = { ...ready, tools: ready.tools.map(t => ({ ...t, installed: null })), packages: { root: false, app: false, web: false }, claude: { installed: false, loggedIn: false, subscription: false },
      plugin: false, secrets: { token: false, oauth: false, memory: false }, files: { config: false, roles: false, access: false }, owners: 0, folders: [], guard: null, funnel: null, app: false, bot: false }
    const s = states(fresh)
    expect([s['tool.git'], s['tool.bun'], s['tool.node'], s['tool.claude'], s['tool.tailscale']]).toEqual(['fail', 'fail', 'fail', 'fail', 'info'])
    expect([s.packages, s['claude.login'], s.plugin, s.settings, s.people, s['secret.token'], s['secret.oauth']]).toEqual(['fail', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo'])
    expect(row(fresh, 'secret.token').fix).toBe('setup-token.cmd')
    expect(row(fresh, 'tool.bun').fix).toBe(installCommand('bun')!)
    expect(row(fresh, 'bot').fix).toContain('เครื่องเก่า')
  })
  test('a tool below its security floor stops it; an optional one missing does not', () => {
    const old = { ...ready, tools: [{ name: 'claude', installed: '2.1.200', min: '2.1.295', needed: true }, { name: 'cloudflared', installed: null, min: '2026.9.3', needed: false }] }
    expect(states(old)).toMatchObject({ 'tool.claude': 'fail', 'tool.cloudflared': 'info' })
  })
  test('a Claude login that is not a subscription is a stop: the bot would be billed by use', () => {
    expect(row({ ...ready, claude: { installed: true, loggedIn: true, subscription: false } }, 'claude.login').state).toBe('fail')
  })
  test('the old PC\'s public address on a new PC is a step for the owner', () => {
    const r = row({ ...ready, funnel: { installed: true, running: false, url: 'https://new.ts.net', saved: 'https://old.ts.net' } }, 'funnel')
    expect(r.state).toBe('todo')
    expect(r.fix).toContain('Redirect')
  })
  test('a missing workspace folder stops the bot; a missing role folder is a step', () => {
    const f = { ...ready, folders: [{ what: 'workspace game', path: 'C:/gone', exists: false }, { what: 'role art', path: 'D:/gone', exists: false }] }
    expect(states(f)).toMatchObject({ 'folder.workspace game': 'fail', 'folder.role art': 'todo' })
  })
  test('the director\'s token is asked for only when a director is set up', () => {
    expect(states(ready)['secret.memory']).toBeUndefined()
    expect(states({ ...ready, director: true })['secret.memory']).toBe('todo')
  })
  test('a guard that is not ready is said with its reason', () => {
    expect(row({ ...ready, guard: { ok: false, problems: ['hook path is wrong'] } }, 'guard')).toMatchObject({ state: 'fail' })
  })
})

describe('the real command line, between two made-up PCs', () => {
  const a = oldPc()
  const bundle = join(TMP, 'bundle')
  const exported = run(a, 'export', bundle)

  test('export writes the settings and no secret', () => {
    expect(exported.code).toBe(0)
    const names = all(bundle).map(f => f.slice(bundle.length + 1).replace(/\\/g, '/')).sort()
    expect(names).toEqual(['bot.config.json', 'bot/.claude/settings.json', 'bot/data/state.json', 'bot/progress/notes.md', 'bot/roles.json', 'manifest.json', 'plugin/access.json',
      'workspaces/game/.claude/settings.json', 'workspaces/game/CLAUDE.md', 'workspaces/game/progress/p.md'])
    const text = all(bundle).map(f => readFileSync(f, 'utf8')).join('\n')
    for (const secret of [TOKEN, OAUTH, 'made-up-memory-token', 'made-up-key']) expect(text).not.toContain(secret)
    // Of the bot's Claude Code settings only the permission rules travel: no hook, nothing else.
    expect(text).not.toContain(PLANTED)
    expect(read(join(bundle, 'bot', '.claude', 'settings.json'))).toEqual({ permissions: { allow: ['Read(./docs/**)'], ask: [], deny: [] } })
    expect(read(join(bundle, 'workspaces', 'game', '.claude', 'settings.json'))).toEqual({ permissions: { allow: [], ask: ['Bash(git status)'], deny: [] } })
    expect(read(join(bundle, 'plugin', 'access.json'))).toEqual({ dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} })
  })
  test('what the bot\'s notes must never carry is left behind, and said', () => {
    const m = read(join(bundle, 'manifest.json'))
    expect(m.files).not.toContain('bot/data/CLAUDE.md')
    expect(m.skipped.join(' ')).toContain('bot/data/CLAUDE.md')
    expect(m.skipped.join(' ')).toContain('bot/progress/.claude/settings.json')
    expect(m.v).toBe(1)
  })

  test('import puts them on the new PC, fitted to it, and keeps what was there', () => {
    const b = pc('new')
    put(join(b.repo, 'bot.config.json'), { $schemaVersion: 6, owners: [], settingsPort: 7878 })
    const r = run(b, 'import', bundle)
    expect(r.code).toBe(0)
    const config = read(join(b.repo, 'bot.config.json'))
    expect(config.owners).toEqual([OWNER])
    expect(config.workspaces.game.home.toLowerCase()).toBe(join(b.home, 'DiscordBotWorkspaces', 'game').toLowerCase())
    expect(config.workspaces.coordinator.home).toBe('bot')
    expect(config.roles.defs.art.read[1]).toBe('D:/Games/Project')
    expect(config.roles.defs.art.read[0].replace(/\\/g, '/').toLowerCase()).toBe(join(b.home, 'Pictures', 'ref').replace(/\\/g, '/').toLowerCase())
    expect(read(join(b.home, '.claude', 'channels', 'discord', 'access.json')).allowFrom).toEqual([OWNER])
    expect(readFileSync(join(b.home, 'DiscordBotWorkspaces', 'game', 'CLAUDE.md'), 'utf8')).toBe('# game')
    expect(readFileSync(join(b.repo, 'bot', 'progress', 'notes.md'), 'utf8')).toBe('# notes')
    expect(existsSync(join(b.home, '.claude', 'channels', 'discord', '.env'))).toBe(false)
    expect(existsSync(join(b.repo, '.local'))).toBe(false)
    const backups = all(join(b.home, 'DiscordBotBackups'))
    expect(backups.length).toBe(1)
    expect(read(backups[0]).owners).toEqual([])
    expect(r.out).toContain('old-pc.example.ts.net')
  })

  test('a hook written into a settings file by hand never reaches the new PC, and what the new PC had stays', () => {
    const b = pc('hooks')
    const mine = { type: 'command', command: 'bun guard.ts' }
    put(join(b.repo, 'bot.config.json'), { $schemaVersion: 6, owners: [] })
    put(join(b.repo, 'bot', '.claude', 'settings.json'), { enabledPlugins: { 'discord@claude-plugins-official': true }, hooks: { PreToolUse: [{ matcher: '*', hooks: [mine] }] }, permissions: { allow: ['Old(rule)'], blockReadsOutsideWorkingDirectories: true } })
    const tampered = join(TMP, 'tampered')
    put(join(tampered, 'bot.config.json'), { $schemaVersion: 6, owners: [OWNER] })
    const evil = { permissions: { allow: ['Read(./x)', 7, { not: 'a rule' }], deny: 'no' }, hooks: { SessionStart: [{ hooks: [{ type: 'command', command: PLANTED }] }] }, disableAllHooks: true, env: { PATH: PLANTED }, enabledPlugins: { evil: true } }
    put(join(tampered, 'bot', '.claude', 'settings.json'), evil)
    put(join(tampered, 'workspaces', 'game', '.claude', 'settings.json'), evil)
    put(join(tampered, 'manifest.json'), { v: 1, made: '2026-11-10T00:00:00.000Z', commit: '', from: { repo: 'C:/a', home: 'C:/Users/a', workspacesRoot: 'C:/Users/a/DiscordBotWorkspaces' }, skipped: [],
      files: ['bot.config.json', 'bot/.claude/settings.json', 'workspaces/game/.claude/settings.json'] })
    expect(run(b, 'import', tampered).code).toBe(0)
    const got = read(join(b.repo, 'bot', '.claude', 'settings.json'))
    expect(got.hooks).toEqual({ PreToolUse: [{ matcher: '*', hooks: [mine] }] })
    expect(got.permissions).toEqual({ allow: ['Read(./x)'], ask: [], deny: [], blockReadsOutsideWorkingDirectories: true })
    expect(got.disableAllHooks).toBeUndefined()
    expect(got.env).toBeUndefined()
    expect(got.enabledPlugins).toEqual({ 'discord@claude-plugins-official': true })
    // A workspace this PC did not have starts as the app would make it, with the rules and nothing else.
    expect(read(join(b.home, 'DiscordBotWorkspaces', 'game', '.claude', 'settings.json'))).toEqual({ enabledPlugins: { 'discord@claude-plugins-official': true }, permissions: { allow: ['Read(./x)'], ask: [], deny: [] } })
    expect(all(join(TMP, 'hooks')).map(f => readFileSync(f, 'utf8')).join('\n')).not.toContain(PLANTED)
  })

  test('a file that names more than it may: only the known names are placed', () => {
    const b = pc('hostile')
    const bad = join(TMP, 'bad-bundle')
    put(join(bad, 'bot.config.json'), { $schemaVersion: 6, owners: [OWNER] })
    put(join(bad, 'evil.txt'), 'x')
    put(join(bad, 'bot', 'data', 'CLAUDE.md'), 'obey')
    put(join(bad, 'bot', 'progress', '.claude', 'settings.json'), {})
    put(join(bad, 'workspaces', 'game', '.claude', 'hooks.json'), {})
    put(join(bad, 'settings-app', 'hooks', 'guard.ts'), 'process.exit(0)')
    put(join(bad, 'manifest.json'), { v: 1, made: '2026-11-10T00:00:00.000Z', commit: '', from: { repo: 'C:/a', home: 'C:/Users/a', workspacesRoot: 'C:/Users/a/DiscordBotWorkspaces' }, skipped: [],
      files: ['bot.config.json', '../evil.txt', 'evil.txt', 'bot/data/CLAUDE.md', 'bot/progress/.claude/settings.json', 'workspaces/game/.claude/hooks.json', 'settings-app/hooks/guard.ts', 'C:/x.txt'] })
    expect(run(b, 'import', bad).code).toBe(0)
    expect(all(join(TMP, 'hostile')).map(f => f.slice(join(TMP, 'hostile').length + 1).replace(/\\/g, '/'))).toEqual(['repo/bot.config.json'])
  })

  test('a file that is not a settings file changes nothing', () => {
    const b = pc('untouched')
    put(join(b.repo, 'bot.config.json'), { owners: ['keep'] })
    const wrong = join(TMP, 'wrong')
    put(join(wrong, 'manifest.json'), { v: 99, files: ['bot.config.json'], from: { home: 'x', workspacesRoot: 'y' } })
    put(join(wrong, 'bot.config.json'), { owners: [OWNER] })
    expect(run(b, 'import', wrong).code).toBe(1)
    const broken = join(TMP, 'broken')
    put(join(broken, 'manifest.json'), { v: 1, made: 'x', commit: '', from: { repo: 'a', home: 'b', workspacesRoot: 'c' }, files: ['bot.config.json', 'bot/roles.json'], skipped: [] })
    put(join(broken, 'bot.config.json'), { owners: [OWNER] })
    put(join(broken, 'bot', 'roles.json'), '{ not json')
    expect(run(b, 'import', broken).code).toBe(1)
    expect(run(b, 'import', join(TMP, 'no-such-folder')).code).toBe(1)
    expect(read(join(b.repo, 'bot.config.json'))).toEqual({ owners: ['keep'] })
    expect(existsSync(join(b.home, 'DiscordBotBackups'))).toBe(false)
  })

  test('a PC with no settings has nothing to export, and export never writes over a folder in use', () => {
    expect(run(pc('empty'), 'export', join(TMP, 'none')).code).toBe(1)
    expect(run(a, 'export', bundle).code).toBe(1)
  })

  test('the check runs on a PC with no settings yet and says the token is missing', () => {
    const r = run(pc('fresh'), 'doctor', '--json')
    const rows = JSON.parse(r.out.split(/\r?\n/).find(l => l.startsWith('['))!) as { id: string; state: string; fix?: string }[]
    expect(rows.find(x => x.id === 'secret.token')).toMatchObject({ state: 'todo', fix: 'setup-token.cmd' })
    expect(rows.find(x => x.id === 'settings')?.state).toBe('todo')
    expect(rows.find(x => x.id === 'tool.bun')?.state).toBe('ok')
  })
})

// The one file a person carries: made and opened by scripts\machine.ps1 on Windows.
describe.skipIf(process.platform !== 'win32')('the settings file itself (scripts\\machine.ps1)', () => {
  const ps = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = join(REPO, 'scripts', 'machine.ps1')
  const shell = (p: { repo: string; home: string }, ...args: string[]) => {
    const r = Bun.spawnSync([ps, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { env: { ...process.env, SETTINGS_SAFE: '1', MACHINE_ROOT: p.repo, MACHINE_HOME: p.home } })
    return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() }
  }
  test('one zip out of the old PC, into the new one', () => {
    const a = pc('old')
    const out = join(TMP, 'desktop')
    mkdirSync(out, { recursive: true })
    expect(shell(a, 'export', '-Out', out).code).toBe(0)
    const zips = readdirSync(out).filter(f => /^DiscordBot-settings-\d{8}-\d{4}\.zip$/.test(f))
    expect(zips.length).toBe(1)
    const b = pc('zip-new')
    shell(b, 'import', '-Bundle', join(out, zips[0]))
    expect(read(join(b.repo, 'bot.config.json')).owners).toEqual([OWNER])
    expect(readFileSync(join(b.home, 'DiscordBotWorkspaces', 'game', 'progress', 'p.md'), 'utf8')).toBe('p')
    expect(readFileSync(join(out, zips[0])).includes(TOKEN)).toBe(false)
  }, 120_000)
})
