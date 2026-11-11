// The game's repositories (lib/game-repos.ts), against bare repositories on this PC (safe mode maps
// owner/name to <ROOT>/test-remotes/<owner>/<name>.git). The app clones on the owner's click and pulls
// when a round starts; it never removes or overwrites a folder, and it leaves the clone's .git/config
// as plain as a clone's own, because the real guard closes a project repository with more in it.
import './setup'
import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ROOT, TMP, seed } from './setup'
import { applyChanges } from '../../settings-app/lib/settings/service'
import { repoFolder } from '../../settings-app/lib/settings/schema/director'
import { gameRemote, gameRepos, syncGameRepos } from '../../settings-app/lib/game-repos'

const REPO = resolve(import.meta.dir, '..', '..')
const HOME = () => join(ROOT, 'bot')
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
// A bare repository with one commit where the safe-mode remote of owner/name points, and its work folder.
function remote(repo: string): string {
  const work = join(TMP, `work-${repo.replace('/', '-')}`)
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

beforeEach(() => { seed({ config: config() }) })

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
    expect(existsSync(join(HOME(), 'repos', 'game'))).toBe(false)
  })
  test('the click clones it; the state names the commit; a second click changes nothing', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const s = await syncGameRepos('setup')
    expect(s.repos).toHaveLength(1)
    expect(s.repos[0]).toMatchObject({ repo: 'acme/game', folder: 'game', state: 'ready', error: null, commit: git(['rev-parse', '--short=7', 'HEAD'], work) })
    expect(readFileSync(join(HOME(), 'repos', 'game', 'assets', 'slime.png'), 'utf8')).toBe('png')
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
    expect(existsSync(join(HOME(), 'repos', 'game', 'assets', 'golem.png'))).toBe(true)
  })
  test('a folder that is there and is another repository, or no clone at all, is reported and left as it is', async () => {
    remote('acme/game')
    remote('acme/other')
    mkdirSync(join(HOME(), 'repos'), { recursive: true })
    git(['clone', '-q', gameRemote('acme/other'), join(HOME(), 'repos', 'game')], ROOT)
    mkdirSync(join(HOME(), 'repos', 'tool'), { recursive: true })
    writeFileSync(join(HOME(), 'repos', 'tool', 'mine.txt'), 'ของ owner')
    set('director.gameRepos', ['acme/game', 'acme/tool'])
    const s = await syncGameRepos('setup')
    expect(s.repos.map(r => r.state)).toEqual(['other', 'not-a-clone'])
    expect(s.repos[0].error).toContain('เป็น clone ของ repo อื่น')
    expect(s.repos[1].error).toContain('ไม่ใช่ clone ของ repo')
    expect(readFileSync(join(HOME(), 'repos', 'tool', 'mine.txt'), 'utf8')).toBe('ของ owner')
  })
  test('a folder whose .git is a file (a link to a repository somewhere else) is no clone of ours', async () => {
    remote('acme/game')
    mkdirSync(join(HOME(), 'repos', 'game'), { recursive: true })
    writeFileSync(join(HOME(), 'repos', 'game', '.git'), `gitdir: ${gameRemote('acme/game')}\n`)
    set('director.gameRepos', ['acme/game'])
    const s = await syncGameRepos('setup')
    expect(s.repos[0].state).toBe('not-a-clone')
    expect(s.repos[0].commit).toBe(null)
  })
  test('a repository that cannot be reached says why, and names the token file for a private one', async () => {
    set('director.gameRepos', ['acme/nowhere'])
    const s = await syncGameRepos('setup')
    expect(s.repos[0].state).toBe('missing')
    expect(s.repos[0].error!.length).toBeGreaterThan(0)
    expect(s.repos[0].error).not.toMatch(/github_pat_/)
  })
  test('nothing listed: nothing to do, and the page gets an empty list', async () => {
    expect((await syncGameRepos('setup')).repos).toEqual([])
    expect(gameRepos()).toMatchObject({ safe: true, token: null, repos: [] })
  })
})

// The real guard on the clone the app made: its config must be a plain clone's, or the guard closes the
// whole repository to the person who orders a round (hooks/guard.ts repoRunsItsOwn). The guard refuses
// a home under the temp folder, so the clone's config is copied into a home under bot/data.
describe('what the guard says of the clone', () => {
  const PROBE = join(REPO, 'bot', 'data', `game-repos-${process.pid}`)
  const LOGS = mkdtempSync(join(tmpdir(), 'game-repos-'))
  mkdirSync(join(LOGS, 'logs'))
  afterAll(() => { rmSync(PROBE, { recursive: true, force: true }); rmSync(LOGS, { recursive: true, force: true }) })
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
    const config = readFileSync(join(HOME(), 'repos', 'game', '.git', 'config'), 'utf8')
    expect(config).not.toMatch(/credential|hooksPath|filter|fsmonitor/i)
    mkdirSync(join(PROBE, 'repos', 'game', '.git'), { recursive: true })
    mkdirSync(join(PROBE, '.claude'), { recursive: true })
    writeFileSync(join(PROBE, '.claude', 'settings.json'), '{}')
    // As GitHub would have it: the guard reads what the file says, not where the remote is.
    const asOnGitHub = config.replace(/url = .*/, 'url = https://github.com/acme/game.git')
    writeFileSync(join(PROBE, 'repos', 'game', '.git', 'config'), asOnGitHub)
    cpSync(join(HOME(), 'repos', 'game', '.git', 'HEAD'), join(PROBE, 'repos', 'game', '.git', 'HEAD'))
    expect(guard('cd repos/game', PROBE)).toBe(true)
    expect(guard('git log --oneline -n 1', join(PROBE, 'repos', 'game'))).toBe(true)
    // And the check can fail: the same clone with a hooks path in its config is closed.
    writeFileSync(join(PROBE, 'repos', 'game', '.git', 'config'), asOnGitHub + '[core]\n\thooksPath = .husky\n')
    expect(guard('git log --oneline -n 1', join(PROBE, 'repos', 'game'))).toBe(false)
    expect(last).toContain('core.hookspath')
  })
})
