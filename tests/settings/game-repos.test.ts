// The game's repositories (lib/game-repos.ts), against bare repositories on this PC (safe mode maps
// owner/name to <ROOT>/test-remotes/<owner>/<name>.git). The app clones on the owner's click and pulls
// when a round starts; it never removes or overwrites a folder, and it leaves the clone's .git/config
// as plain as a clone's own, because the real guard closes a project repository with more in it.
import './setup'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ROOT, TMP, seed, settled, tracked } from './setup'
import { keptFolders, tempDir } from './temp'
import { applyChanges } from '../../settings-app/lib/settings/service'
import { repoFolder } from '../../settings-app/lib/settings/schema/director'
import { CLONE_LIMIT_MS, PULL_LIMIT_MS, explain, gameRemote, gameRepos, git as runGit, instructionFiles, oddConfig, syncGameRepos as syncNow } from '../../settings-app/lib/game-repos'
import { RUN_LIMIT_MS, heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const REPO = resolve(import.meta.dir, '..', '..')
// The app's own clones, outside every bot folder (docs/ADR-015 decision 1).
const CLONES = () => join(ROOT, 'game-clones')
const CLONE = (folder: string) => join(CLONES(), folder)
const config = (extra: Record<string, unknown> = {}) => ({
  $schemaVersion: 6, owners: ['100000000000000001'], workspace: 'bot',
  workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...extra,
})
const set = (path: string, to: unknown) => applyChanges([{ path, to }], { checkFrom: false, gate: false, local: true, actor: 'test' })
function git(args: string[], cwd: string): string {
  const p = Bun.spawnSync(['git', ...args], { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
  if (p.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${p.stderr.toString()}`)
  return p.stdout.toString().trim()
}
const ident = ['-c', 'user.name=test', '-c', 'user.email=test@invalid']
// Every sync a test starts is one the next test waits for (tracked and settled, ./setup.ts).
const syncGameRepos = (why: Parameters<typeof syncNow>[0]) => tracked(syncNow(why))
// A bare repository with one commit where the safe-mode remote of owner/name points, and its work folder. Built
// with git once for the file and copied for each test (beforeAll): each build is five starts of git, and the
// tests asked for twelve.
const workOf = (repo: string) => join(TMP, `work-${repo.replace('/', '-')}`)
const kept = keptFolders('game-repos-')
function remote(repo: string): string {
  kept.restore(repo)
  return workOf(repo)
}
function build(repo: string): string {
  const work = workOf(repo)
  mkdirSync(join(work, 'assets'), { recursive: true })
  git(['init', '-q', '-b', 'main'], work)
  writeFileSync(join(work, 'assets', 'slime.png'), 'png')
  git(['add', '-A'], work)
  git([...ident, 'commit', '-q', '-m', 'first'], work)
  const bare = gameRemote(repo)
  mkdirSync(join(bare, '..'), { recursive: true })
  git(['clone', '-q', '--bare', work, bare], ROOT)
  git(['remote', 'add', 'origin', bare], work)
  return work
}

// git builds the repositories one program after another, which took longer than bun's 5 s for a hook on GitHub's
// slower machine (run 44008004221): a hook that waits for programs has the pool's limit (tests/pool.ts).
beforeAll(() => {
  seed({ config: config() })
  for (const repo of ['acme/game', 'acme/other']) kept.keep(repo, [build(repo), gameRemote(repo)])
}, RUN_LIMIT_MS)
beforeEach(() => { seed({ config: config() }) })
afterEach(settled)

describe('the setting', () => {
  test('owner/name only, five at most, no two the same and none that would land in the folder memory', () => {
    for (const bad of [['prototype-game'], ['a/b', 'a/b'], ['ThanDK/memory'], ['ThanDK/Memory'], ['a/game', 'b/game'], ['a/..'], ['a/b c'], ['a/---'], Array.from({ length: 6 }, (_, i) => `a/g${i}`)]) expect(() => set('director.gameRepos', bad)).toThrow()
    expect(() => set('director.gameRepos', ['NEJGameStudio/prototype-game', 'ThanDK/Other.Game_2'])).not.toThrow()
  })
  test('the folder is the repository\'s name in the letters cursor.json takes', () => {
    expect(repoFolder('NEJGameStudio/prototype-game')).toBe('prototype-game')
    expect(repoFolder('a/My_Game.v2')).toBe('my-game-v2')
    expect(repoFolder('a/.github')).toBe('github')
  })
})

describe('clone and pull', () => {
  test('a round never clones: only the owner\'s click brings a repository into the bot\'s folder', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    expect((await syncGameRepos('round')).repos[0].state).toBe('missing')
    expect(existsSync(CLONE('game'))).toBe(false)
  })
  test('the click clones it; the state names the commit; a second click changes nothing', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const s = await syncGameRepos('setup')
    expect(s.repos).toHaveLength(1)
    expect(s.repos[0]).toMatchObject({ repo: 'acme/game', folder: 'game', state: 'ready', error: null, commit: git(['rev-parse', '--short=7', 'HEAD'], work) })
    expect(readFileSync(join(CLONE('game'), 'assets', 'slime.png'), 'utf8')).toBe('png')
    expect((await syncGameRepos('setup')).repos[0]).toMatchObject({ state: 'ready', error: null })
  })
  test('a round pulls what was pushed since', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await syncGameRepos('setup')
    writeFileSync(join(work, 'assets', 'golem.png'), 'png')
    git(['add', '-A'], work)
    git([...ident, 'commit', '-q', '-m', 'golem'], work)
    git(['push', '-q', 'origin', 'main'], work)
    const s = await syncGameRepos('round')
    expect(s.repos[0]).toMatchObject({ state: 'ready', error: null, commit: git(['rev-parse', '--short=7', 'HEAD'], work) })
    expect(existsSync(join(CLONE('game'), 'assets', 'golem.png'))).toBe(true)
  })
  test('a folder that is there and is another repository, or no clone at all, is reported and left as it is', async () => {
    remote('acme/game')
    remote('acme/other')
    mkdirSync(CLONES(), { recursive: true })
    git(['clone', '-q', gameRemote('acme/other'), CLONE('game')], ROOT)
    mkdirSync(CLONE('tool'), { recursive: true })
    writeFileSync(join(CLONE('tool'), 'mine.txt'), 'ของ owner')
    set('director.gameRepos', ['acme/game', 'acme/tool'])
    const s = await syncGameRepos('setup')
    expect(s.repos.map(r => r.state)).toEqual(['other', 'not-a-clone'])
    expect(s.repos[0].error).toContain('เป็น clone ของ repo อื่น')
    expect(s.repos[1].error).toContain('ไม่ใช่ clone ของ repo')
    expect(readFileSync(join(CLONE('tool'), 'mine.txt'), 'utf8')).toBe('ของ owner')
  })
  test('a folder whose .git is a file (a link to a repository somewhere else) is no clone of ours', async () => {
    remote('acme/game')
    mkdirSync(CLONE('game'), { recursive: true })
    writeFileSync(join(CLONE('game'), '.git'), `gitdir: ${gameRemote('acme/game')}\n`)
    set('director.gameRepos', ['acme/game'])
    const s = await syncGameRepos('setup')
    expect(s.repos[0].state).toBe('not-a-clone')
    expect(s.repos[0].commit).toBe(null)
  })
  // The app's git carries the game token. A clone whose config holds anything a plain clone's does not
  // could send that git anywhere, so it is not run there at all (review of 2026-11-11, finding 3).
  test('a clone whose .git/config was changed is not pulled, whatever the change, and the page says which setting', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await syncGameRepos('setup')
    const config = join(CLONE('game'), '.git', 'config')
    const plain = readFileSync(config, 'utf8')
    writeFileSync(join(work, 'assets', 'new.png'), 'png')
    git(['add', '-A'], work)
    git([...ident, 'commit', '-q', '-m', 'new'], work)
    git(['push', '-q', 'origin', 'main'], work)
    for (const [extra, says] of [
      ['[url "ext::cmd /c calc "]\n\tinsteadOf = https://github.com/\n', 'url.insteadof'],
      ['[protocol "ext"]\n\tallow = always\n', 'protocol.allow'],
      ['[core]\n\taskPass = C:/x.exe\n', 'core.askpass'],
      ['[core]\n\tsshCommand = C:/x.exe\n', 'core.sshcommand'],
      ['[http]\n\tproxy = http://127.0.0.1:9\n', 'http.proxy'],
      ['[include]\n\tpath = ../evil\n', 'include.path'],
      ['[credential]\n\thelper = store\n', 'credential.helper'],
    ] as [string, string][]) {
      writeFileSync(config, plain + extra)
      const s = await syncGameRepos('round')
      expect(`${says}: ${s.repos[0].state}`).toBe(`${says}: other`)
      expect(s.repos[0].error).toContain(says)
      expect(existsSync(join(CLONE('game'), 'assets', 'new.png'))).toBe(false)
    }
    // A second remote: two addresses in one config is already not the clone the app made.
    writeFileSync(config, plain + '[remote "other"]' + String.fromCharCode(10) + '  url = https://example.invalid/x.git' + String.fromCharCode(10))
    expect((await syncGameRepos('round')).repos[0]).toMatchObject({ state: 'other' })
    expect(oddConfig(CLONE('game'))).toBe('มี remote อื่นนอกจาก origin')
    expect(existsSync(join(CLONE('game'), 'assets', 'new.png'))).toBe(false)
    // A branch made to follow another place, with the address of origin left as it was.
    writeFileSync(config, plain.replace(/(\[branch "main"\][^[]*?)remote = origin/, '$1remote = https://example.invalid/x.git'))
    expect((await syncGameRepos('round')).repos[0]).toMatchObject({ state: 'other' })
    expect(oddConfig(CLONE('game'))).toBe('มี branch ที่ตามที่อื่นนอกจาก origin')
    // Put back as the clone wrote it: pulled again.
    writeFileSync(config, plain)
    expect(oddConfig(CLONE('game'))).toBe(null)
    expect((await syncGameRepos('round')).repos[0]).toMatchObject({ state: 'ready', error: null })
    expect(existsSync(join(CLONE('game'), 'assets', 'new.png'))).toBe(true)
  })
  test('a clone that fails leaves no folder behind, so the next try starts clean; a leftover of a run that was cut short is cleared', async () => {
    mkdirSync(join(CLONES(), 'nowhere.cloning-123', '.git'), { recursive: true })
    writeFileSync(join(CLONES(), 'nowhere.cloning-123', '.git', 'config'), '[remote "origin"]\n\turl = x\n')
    mkdirSync(join(CLONES(), 'nowhere-else'), { recursive: true })
    set('director.gameRepos', ['acme/nowhere'])
    const s = await syncGameRepos('setup')
    expect(s.repos[0].state).toBe('missing')
    expect(readdirSync(CLONES(), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()).toEqual(['nowhere-else'])
  })
  test('instruction files a game repository carries are counted and said on the page; the files themselves are left alone', async () => {
    const work = remote('acme/game')
    // What a package brought along under node_modules is not the repository's own, and is not counted.
    for (const f of ['CLAUDE.md', 'docs/claude.local.md', 'src/AGENTS.md', '.claude/rules/style.md', 'tools/.claude/settings.json', '.agents/skills/x/SKILL.md', 'README.md', 'node_modules/some-package/CLAUDE.md']) {
      mkdirSync(join(work, f, '..'), { recursive: true })
      writeFileSync(join(work, f), 'x')
    }
    git(['add', '-A'], work)
    git([...ident, 'commit', '-q', '-m', 'instructions'], work)
    git(['push', '-q', 'origin', 'main'], work)
    set('director.gameRepos', ['acme/game'])
    const s = await syncGameRepos('setup')
    expect(s.repos[0]).toMatchObject({ state: 'ready', error: null })
    expect(s.repos[0].note).toContain('ไฟล์คำสั่งของ AI 6 จุด')
    expect(instructionFiles(CLONE('game'))).toBe(6)
    expect(existsSync(join(CLONE('game'), 'CLAUDE.md'))).toBe(true)
    // The look has a limit of its own: a huge tree is not walked to its end.
    expect(instructionFiles(CLONE('game'), 1)).toBeLessThan(6)
  })
  test('a repository with none of them says nothing', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    expect((await syncGameRepos('setup')).repos[0].note).toBe(null)
  })
  // Was named "... and names the token file for a private one", and asserted nothing about it: in safe mode the
  // remote is a path on this PC, so git never says what GitHub says of a token (the use audit of 2026-11-14,
  // finding 14). What it proves is in its name now; the token's words are held below, on git's own texts.
  test('a repository that cannot be reached says what git said, with its cause, and leaks no token', async () => {
    set('director.gameRepos', ['acme/nowhere'])
    const s = await syncGameRepos('setup')
    expect(s.repos[0].state).toBe('missing')
    expect(s.repos[0].error).toContain('does not appear to be a git repository')
    expect(s.repos[0].cause).toBe('gone')
    expect(s.repos[0].error).not.toMatch(/github_pat_/)
  })
  test('a repository that is fine has no cause, and one that was pulled again after a failure loses it', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    expect((await syncGameRepos('setup')).repos[0]).toMatchObject({ error: null, cause: null })
    git([...ident, 'commit', '-q', '--amend', '-m', 'rewritten'], work)
    git(['push', '-q', '--force', 'origin', 'main'], work)
    expect((await syncGameRepos('round')).repos[0]).toMatchObject({ cause: 'history' })
    expect(gameRepos().repos[0].cause).toBe('history')
  })
  // The use audit, finding 13: a pull had the control script's 60 seconds, and at the limit only the launcher
  // of git was ended, so the app said "failed" while git went on in the clone behind it.
  test('a git that passes its limit is ended with everything it started, and the app says so only then', async () => {
    const dir = tempDir('game-repos-limit-')
    const marker = join(dir, 'still-running')
    const started = Date.now()
    // git starts a shell, which waits and then writes a file: what is left of it after the limit shows in that file.
    const r = await runGit('wait', ['-c', 'alias.wait=!sleep 3; echo late > still-running', 'wait'], dir, 400)
    expect(r).toMatchObject({ code: 124, timedOut: true })
    expect(Date.now() - started).toBeLessThan(2500)
    await Bun.sleep(3200)
    expect(existsSync(marker)).toBe(false)
    // The same command with time enough ends by itself: the limit is what ended the first.
    expect((await runGit('wait', ['-c', 'alias.wait=!echo done > still-running', 'wait'], dir, 10_000)).code).toBe(0)
    expect(existsSync(marker)).toBe(true)
  }, 15_000)
  // A pull cut at its limit is not run here end to end: a pull of a repository on this PC cannot be made slow
  // without a setting in the clone's config, and the app pulls no clone whose config holds one. Held instead:
  // the limit's value, that the limit ends everything git started (above), and the words (below).
  test('a pull has the limit of a clone, not the 60 seconds of the bot\'s control script', () => {
    expect(PULL_LIMIT_MS).toBe(CLONE_LIMIT_MS)
    expect(PULL_LIMIT_MS).toBe(20 * 60_000)
  })
  // Finding 14: the words a person sees for each cause, from what git prints for it. The text before the
  // cause is longer than what is shown, so the cause is found in the whole text and not in the cut one.
  test('what the page says for each cause: a refused token names the token file, a rewritten history and a lock say what to do, anything else is git\'s own text', () => {
    const noise = `Cloning into '${'x'.repeat(260)}'...\n`
    const ran = (err: string) => ({ code: 128, out: '', err })
    for (const err of ["fatal: could not read Username for 'https://github.com': terminal prompts disabled", "remote: Invalid username or token.\nfatal: Authentication failed for 'https://github.com/acme/game.git/'", 'remote: Repository not found.', "fatal: unable to access 'https://github.com/acme/game.git/': The requested URL returned error: 403"]) {
      const e = explain(ran(noise + err))
      expect(e.cause).toBe('auth')
      expect(e.text).toContain('setup-game-token.cmd')
      expect(e.text).toContain('GitHub ไม่ให้อ่าน repo นี้')
    }
    const history = explain(ran(`${noise}fatal: Not possible to fast-forward, aborting.`))
    expect(history).toMatchObject({ cause: 'history' })
    expect(history.text).toContain('ประวัติบน GitHub ถูกเขียนใหม่')
    const locked = explain(ran("fatal: Unable to create 'C:/x/.git/index.lock': File exists."))
    expect(locked.cause).toBe('locked')
    expect(locked.text).toContain('ไฟล์ล็อก')
    // Anything else: what git said, one line, cut, and with no credential in it.
    const other = explain(ran(`error: something new\nfrom https://someone:github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz@github.com/a/b ${'y'.repeat(400)}`))
    expect(other.cause).toBe('other')
    expect(other.text).toStartWith('error: something new from https://github.com/a/b')
    expect(other.text).toHaveLength(240)
    expect(other.text).not.toMatch(/github_pat_|someone/)
    // A limit that was passed says how long it was and where the clone is.
    const late = explain({ code: 124, out: '', err: '', timedOut: true }, { what: 'pull', limitMs: 20 * 60_000, dir: 'C:/x/game-clones/game' })
    expect(late.cause).toBe('timeout')
    expect(late.text).toContain('git pull ใช้เวลาเกิน 20 นาที')
    expect(late.text).toContain('C:/x/game-clones/game')
  })
  test('nothing listed: nothing to do, and the page gets an empty list', async () => {
    expect((await syncGameRepos('setup')).repos).toEqual([])
    expect(gameRepos()).toMatchObject({ safe: true, token: null, repos: [] })
  })
})

// The app's clone keeps the config a plain clone has, as the real guard counts it (hooks/guard.ts
// repoRunsItsOwn, whose list oddConfig repeats): the clone is outside the bot's folder now (ADR-015), but
// the app's git still runs only on a config the guard would call plain. The guard refuses a home under
// the temp folder, so the clone's config is copied into a home under bot/data and asked about there.
describe('what the guard says of the clone\'s config', () => {
  const PROBE = join(REPO, 'bot', 'data', `game-repos-${process.pid}`)
  const LOGS = tempDir('game-repos-')
  mkdirSync(join(LOGS, 'logs'))
  afterAll(() => { rmSync(PROBE, { recursive: true, force: true }) })
  const WHO = '100000000000000021'
  let last = ''
  function guard(command: string, cwd: string): boolean {
    const policy = join(LOGS, 'policy.json')
    writeFileSync(policy, JSON.stringify({ v: 1, home: PROBE, logs: join(LOGS, 'logs'), tools: [], models: ['sonnet'], people: { [WHO]: { role: 'owner', rules: ['git.projects'], tools: [], read: [], write: [], auto: false } } }))
    const session = join(LOGS, 'session.jsonl')
    writeFileSync(session, JSON.stringify({
      type: 'user', promptId: 'p', isMeta: true, origin: { kind: 'channel', server: 'plugin:discord:discord' }, promptSource: 'system', turnOrigin: 'peer',
      turnPosition: { promptIndex: 0, turnIndex: 1 }, message: { role: 'user', content: `<channel source="discord" chat_id="1" message_id="2" user="x" user_id="${WHO}" ts="t">/progress-record</channel>` },
    }) + '\n')
    const p = Bun.spawnSync(['bun', `--config=${join(REPO, 'settings-app', 'hooks', 'bunfig.toml')}`, '--no-env-file', join(REPO, 'settings-app', 'hooks', 'guard.ts'), '--policy', policy], {
      stdin: Buffer.from(JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd, transcript_path: session, prompt_id: 'p' })),
      cwd, env: { ...process.env, GUARD_NO_LOG: '1' }, timeout: 15_000,
    })
    if (p.exitCode !== 0 && p.exitCode !== 2) throw new Error(`the guard did not answer (exit ${p.exitCode}): ${p.stderr.toString().slice(0, 300)}`)
    last = p.stderr.toString()
    return p.exitCode === 0
  }
  test('a person with the project-git group may go in and read its commit: the app left the config plain', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await syncGameRepos('setup')
    await syncGameRepos('round')
    const config = readFileSync(join(CLONE('game'), '.git', 'config'), 'utf8')
    expect(config).not.toMatch(/credential|hooksPath|filter|fsmonitor/i)
    mkdirSync(join(PROBE, 'repos', 'game', '.git'), { recursive: true })
    mkdirSync(join(PROBE, '.claude'), { recursive: true })
    writeFileSync(join(PROBE, '.claude', 'settings.json'), '{}')
    // As GitHub would have it: the guard reads what the file says, not where the remote is.
    const asOnGitHub = config.replace(/url = .*/, 'url = https://github.com/acme/game.git')
    writeFileSync(join(PROBE, 'repos', 'game', '.git', 'config'), asOnGitHub)
    cpSync(join(CLONE('game'), '.git', 'HEAD'), join(PROBE, 'repos', 'game', '.git', 'HEAD'))
    expect(guard('cd repos/game', PROBE)).toBe(true)
    expect(guard('git log --oneline -n 1', join(PROBE, 'repos', 'game'))).toBe(true)
    // And the check can fail: the same clone with a hooks path in its config is closed.
    writeFileSync(join(PROBE, 'repos', 'game', '.git', 'config'), asOnGitHub + '[core]\n\thooksPath = .husky\n')
    expect(guard('git log --oneline -n 1', join(PROBE, 'repos', 'game'))).toBe(false)
    expect(last).toContain('core.hookspath')
  })
})
