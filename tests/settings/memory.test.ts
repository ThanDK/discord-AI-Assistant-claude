// ROADMAP 2.2: the director's clone of the memory repository (lib/memory.ts), against a bare
// repository on this PC (safe mode maps owner/name to <ROOT>/test-remotes/<owner>/<name>.git).
// Set up = cloned into the workspace in use, the clone's credential helper and identity written,
// the hash of its .git/config recorded and put into the guard policy. Never a folder overwritten.
import './setup'
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL, ROOT, TMP, seed, settled, tracked } from './setup'
import { keptFolders } from './temp'
import { guardPolicyFile, memoryRecordFile } from '../../settings-app/lib/store'
import { writeJson } from '../../settings-app/lib/infra/json-file'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { PREVIOUS_DIR, memoryDir, memoryRemote, memoryStatus, reconcileMemory, remoteOf, setupMemory } from '../../settings-app/lib/memory'
import { CREDENTIAL_HELPER } from '../../settings-app/lib/sources/git/options'
import { RUN_LIMIT_MS, heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const OWNER = '100000000000000001'
const HOME = () => join(ROOT, 'bot')
const config = (extra: Record<string, unknown> = {}) => ({
  $schemaVersion: 5, owners: [OWNER], workspace: 'bot',
  workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...extra,
})

function git(args: string[], cwd: string): string {
  const p = Bun.spawnSync(['git', ...args], { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
  if (p.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${p.stderr.toString()}`)
  return p.stdout.toString()
}
// A bare repository with one commit, where the safe-mode remote of owner/name points. Built with git once for
// the file and copied for each test (beforeAll): each build is four starts of git, and the tests asked for ten.
const kept = keptFolders('memory-')
function bareRepo(repo: string): string {
  kept.restore(repo)
  return memoryRemote(repo)
}
function build(repo: string): string {
  const work = join(TMP, `work-${repo.replace('/', '-')}`)
  mkdirSync(work, { recursive: true })
  git(['init', '-q', '-b', 'main'], work)
  writeFileSync(join(work, 'README.md'), '# memory\n')
  git(['add', 'README.md'], work)
  git(['-c', 'user.name=test', '-c', 'user.email=test@invalid', 'commit', '-q', '-m', 'first'], work)
  const bare = memoryRemote(repo)
  mkdirSync(join(bare, '..'), { recursive: true })
  git(['clone', '-q', '--bare', work, bare], ROOT)
  return bare
}
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
const status = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as HttpError).status } return 200 }
// Every set-up a test starts is one the next test waits for (tracked and settled, ./setup.ts).
const setup = () => tracked(setupMemory())

// git builds the repositories one program after another, which took longer than bun's 5 s for a hook on GitHub's
// slower machine (run 44008004221): a hook that waits for programs has the pool's limit (tests/pool.ts).
beforeAll(() => {
  seed({ config: config() })
  for (const repo of ['ThanDK/memory', 'ThanDK/other']) kept.keep(repo, [build(repo)])
}, RUN_LIMIT_MS)
beforeEach(() => {
  seed({ config: config() })
  writeFileSync(join(HOME(), 'CLAUDE.md'), '# Coordinator\n')
})
afterEach(settled)

describe('memory clone', () => {
  test('set up: cloned into <home>/repos/memory, helper and identity written, hash recorded in the guard policy', async () => {
    bareRepo('ThanDK/memory')
    expect(memoryStatus()).toMatchObject({ repo: 'ThanDK/memory', workspace: 'coordinator', cloned: false, ready: false, token: null, safe: true })
    const s = await setup()
    const dir = memoryDir(HOME())
    expect(s).toMatchObject({ cloned: true, ready: true, dir })
    expect(existsSync(join(dir, 'README.md'))).toBe(true)
    // An empty helper first drops every helper set elsewhere; then the one that reads GH_TOKEN.
    expect(git(['config', '--local', '--get-all', 'credential.helper'], dir).split('\n').slice(0, 2)).toEqual(['', CREDENTIAL_HELPER])
    expect(git(['config', '--local', 'user.name'], dir).trim()).toBe('Director')
    const hash = sha256(join(dir, '.git', 'config'))
    expect(JSON.parse(readFileSync(memoryRecordFile('coordinator'), 'utf8'))).toMatchObject({ v: 1, repo: 'ThanDK/memory', config: hash })
    expect(JSON.parse(readFileSync(guardPolicyFile('coordinator'), 'utf8')).memory).toEqual({ config: hash })
  })

  // 2.2 security verifier MEDIUM-2/3 and LOW: the token goes to https://github.com only, and a
  // .gitattributes the bot writes cannot run git-lfs (which would edit .git/config).
  test('the helper answers for https://github.com only; git-lfs never runs in the clone', async () => {
    bareRepo('ThanDK/memory')
    await setup()
    const dir = memoryDir(HOME())
    const fill = (url: string) => {
      const [protocol, host] = url.split('://')
      const p = Bun.spawnSync(['git', 'credential', 'fill'], {
        cwd: dir, stdin: Buffer.from(`protocol=${protocol}\nhost=${host}\n\n`),
        env: { ...process.env, GH_TOKEN: 'github_pat_FAKE_TEST_ONLY', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
      })
      // Only whether our fake value came back: never the output itself (a real helper could answer).
      return { ours: p.stdout.toString().split('\n').includes('password=github_pat_FAKE_TEST_ONLY'), anyPassword: /^password=/m.test(p.stdout.toString()) }
    }
    expect(fill('https://github.com')).toEqual({ ours: true, anyPassword: true })
    for (const url of ['https://attacker.example', 'https://github.com.attacker.example', 'http://github.com']) expect(fill(url)).toEqual({ ours: false, anyPassword: false })
    const hash = sha256(join(dir, '.git', 'config'))
    mkdirSync(join(dir, 'notes'), { recursive: true })
    writeFileSync(join(dir, 'notes', '.gitattributes'), '*.bin filter=lfs diff=lfs merge=lfs -text\n')
    writeFileSync(join(dir, 'notes', 'x.bin'), 'RAW')
    git(['add', 'notes/x.bin', 'notes/.gitattributes'], dir)
    git(['commit', '-q', '-m', 'x'], dir)
    expect(sha256(join(dir, '.git', 'config'))).toBe(hash)
    expect(git(['show', 'HEAD:notes/x.bin'], dir)).toBe('RAW')
    expect(memoryStatus().ready).toBe(true)
  })

  test('no git hook runs in the clone, not even one left in .git/hooks', async () => {
    bareRepo('ThanDK/memory')
    await setup()
    const dir = memoryDir(HOME())
    const marker = join(TMP, 'hook-ran')
    writeFileSync(join(dir, '.git', 'hooks', 'pre-commit'), `#!/bin/sh\necho ran > "${marker.replace(/\\/g, '/')}"\n`)
    expect(git(['config', '--local', 'core.hooksPath'], dir).trim()).toBe(join(dir, '.git', 'no-hooks').replace(/\\/g, '/'))
    mkdirSync(join(dir, 'notes'), { recursive: true })
    writeFileSync(join(dir, 'notes', 'a.md'), 'a\n')
    git(['add', 'notes/a.md'], dir)
    git(['commit', '-q', '-m', 'a'], dir)
    expect(existsSync(marker)).toBe(false)
  })

  test('set up again: the same clone, the same config, still ready', async () => {
    bareRepo('ThanDK/memory')
    await setup()
    const hash = sha256(join(memoryDir(HOME()), '.git', 'config'))
    expect(await setup()).toMatchObject({ ready: true })
    expect(sha256(join(memoryDir(HOME()), '.git', 'config'))).toBe(hash)
  })

  test('a folder that is not a clone is left alone (409)', async () => {
    bareRepo('ThanDK/memory')
    const dir = memoryDir(HOME())
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'notes.md'), 'mine\n')
    expect(await status(setup())).toBe(409)
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe('mine\n')
  })

  // ADR-018 D6: the owner named another memory repository, and the app told them to move or delete the old clone
  // by hand. It moves it out of the bot's folder itself now, never deletes it, and only when nothing would be lost.
  test('a clone of another repository with nothing left to push is moved out of the bot\'s folder, and the new one cloned', async () => {
    const other = bareRepo('ThanDK/other')
    git(['clone', '-q', other, memoryDir(HOME())], ROOT)
    bareRepo('ThanDK/memory')
    const r = await setupMemory()
    expect(r).toMatchObject({ ready: true })
    expect(r.moved!.startsWith(PREVIOUS_DIR)).toBe(true)
    expect(existsSync(join(r.moved!, '.git'))).toBe(true)
    expect(git(['config', '--get', 'remote.origin.url'], memoryDir(HOME())).trim()).toBe(memoryRemote('ThanDK/memory'))
  })
  // The audit of 2026-11-15, A1: the new repository cannot be cloned (here: it does not exist). The old clone
  // had already been moved aside, and the answer said only that the clone failed.
  test('the new repository cannot be cloned: the old clone is put back, and the answer says nothing changed', async () => {
    const other = bareRepo('ThanDK/other')
    git(['clone', '-q', other, memoryDir(HOME())], ROOT)
    const e = await setupMemory().then(() => null, x => x)
    expect(e).toBeInstanceOf(HttpError)
    expect(e.status).toBe(502)
    expect(e.message).toContain('clone ของ repo เดิมยังอยู่ที่เดิม')
    expect(git(['config', '--get', 'remote.origin.url'], memoryDir(HOME())).trim()).toBe(other)
    expect(existsSync(PREVIOUS_DIR) ? readdirSync(PREVIOUS_DIR) : []).toEqual([])
    // And once the repository is there, the same press works, and says where the old clone went.
    bareRepo('ThanDK/memory')
    expect((await setupMemory()).moved!.startsWith(PREVIOUS_DIR)).toBe(true)
  })
  test('a clone of another repository with a round not on GitHub stays where it is (409), untouched', async () => {
    const other = bareRepo('ThanDK/other')
    git(['clone', '-q', other, memoryDir(HOME())], ROOT)
    mkdirSync(join(memoryDir(HOME()), 'notes', 'progress'), { recursive: true })
    writeFileSync(join(memoryDir(HOME()), 'notes', 'progress', 'status.json'), '{}')
    bareRepo('ThanDK/memory')
    expect(await status(setup())).toBe(409)
    expect(existsSync(join(memoryDir(HOME()), 'notes', 'progress', 'status.json'))).toBe(true)
    expect(existsSync(memoryRecordFile('coordinator'))).toBe(false)
  })

  test('a changed .git/config is no longer ready', async () => {
    bareRepo('ThanDK/memory')
    await setup()
    git(['config', '--local', 'remote.origin.pushurl', 'https://example.invalid/x.git'], memoryDir(HOME()))
    expect(memoryStatus()).toMatchObject({ cloned: true, ready: false })
  })

  test('the setting names another repository: the record and the policy entry go', async () => {
    bareRepo('ThanDK/memory')
    await setup()
    writeJson(join(ROOT, 'bot.config.json'), config({ director: { memoryRepo: 'ThanDK/other' } }))
    reconcileMemory()
    expect(existsSync(memoryRecordFile('coordinator'))).toBe(false)
    expect(JSON.parse(readFileSync(guardPolicyFile('coordinator'), 'utf8')).memory).toBeUndefined()
    expect(memoryStatus()).toMatchObject({ repo: 'ThanDK/other', ready: false })
  })

  // The use audit of 2026-11-14, finding 6: set-up and "ready" never asked the remote, so an empty repository
  // and one that was removed both showed ready, and every round stopped at its first pull with git's own
  // sentence. Set-up now asks once, and keeps the answer with its time.
  test('set up asks the remote once: a repository with the branch the clone pulls is fine', async () => {
    bareRepo('ThanDK/memory')
    const before = Date.now()
    const s = await setup()
    expect(s).toMatchObject({ ready: true, remote: { state: 'ok', error: null }, tokenAt: null })
    expect(s.remote!.at).toBeGreaterThanOrEqual(before)
    // Asking again later reads the kept answer: nothing is asked of the remote by a look at the page.
    expect(memoryStatus().remote).toEqual(s.remote)
  })
  test('a repository with no commit yet: the clone is set up, and the page is told it is empty and what to do', async () => {
    const bare = memoryRemote('ThanDK/memory')
    mkdirSync(join(bare, '..'), { recursive: true })
    git(['init', '-q', '--bare', '-b', 'main', bare], ROOT)
    const s = await setup()
    expect(s).toMatchObject({ cloned: true, ready: true })
    expect(s.remote).toMatchObject({ state: 'empty' })
    expect(s.remote!.error).toContain('ยังไม่มีไฟล์: คัดลอกไฟล์จากโฟลเดอร์')
    expect(s.remote!.error).toContain('เตรียม repo memory')
    // It asked and fetched nothing: a change of FETCH_HEAD is how the app knows the bot started a round.
    expect(existsSync(join(memoryDir(HOME()), '.git', 'FETCH_HEAD'))).toBe(false)
    // The template arrives: the next press says so.
    const work = join(TMP, 'template')
    mkdirSync(work, { recursive: true })
    git(['init', '-q', '-b', 'main'], work)
    writeFileSync(join(work, 'README.md'), '# memory\n')
    git(['add', 'README.md'], work)
    git(['-c', 'user.name=test', '-c', 'user.email=test@invalid', 'commit', '-q', '-m', 'first'], work)
    git(['push', '-q', bare, 'main'], work)
    expect((await setup()).remote).toMatchObject({ state: 'ok', error: null })
    expect(existsSync(join(memoryDir(HOME()), '.git', 'FETCH_HEAD'))).toBe(false)
  })
  test('the files pushed to another branch than the one the clone pulls: not fine, and the branch is named', async () => {
    const bare = bareRepo('ThanDK/memory')
    await setup()
    git(['branch', '-m', 'main', 'trunk'], bare)
    const s = await setup()
    expect(s.remote).toMatchObject({ state: 'empty' })
    expect(s.remote!.error).toContain('ไม่มี branch main (มี: trunk)')
  })
  test('a repository that is gone after set up: still set up for the guard, and said as not reachable with what git said', async () => {
    const bare = bareRepo('ThanDK/memory')
    await setup()
    rmSync(bare, { recursive: true, force: true })
    const s = await setup()
    expect(s).toMatchObject({ ready: true })
    expect(s.remote).toMatchObject({ state: 'unreachable' })
    expect(s.remote!.error).toContain('ติดต่อ repo memory บน GitHub ไม่ได้')
    expect(s.remote!.error).toContain('does not appear to be a git repository')
  })
  test('a kept answer that is not the shape is no answer, and one of a memory that is not ready is not shown', async () => {
    bareRepo('ThanDK/memory')
    await setup()
    const file = memoryRecordFile('coordinator')
    const rec = JSON.parse(readFileSync(file, 'utf8'))
    writeJson(file, { ...rec, asked: { state: 'fine', at: 5, error: null } })
    expect(memoryStatus().remote).toBe(null)
    writeJson(file, { ...rec, asked: { state: 'refused', at: 5, error: 'x'.repeat(900) } })
    expect(memoryStatus().remote).toMatchObject({ state: 'refused', at: 5 })
    expect(memoryStatus().remote!.error).toHaveLength(500)
    // A token saved after a refusal: that refusal was of the token before, so the page is told to ask again,
    // and when the token was saved (the bot holds the one it was started with).
    writeFileSync(join(LOCAL, 'memory-token'), 'made up for the test: only its time is read')
    const now = memoryStatus()
    expect(now.remote).toEqual({ state: 'recheck', at: 5, error: null })
    expect(now.tokenAt).toBeGreaterThan(5)
    // Only a refusal is of the token: an empty repository is as empty under a new token.
    writeJson(file, { ...rec, asked: { state: 'empty', at: 5, error: 'ว่าง' } })
    expect(memoryStatus().remote).toEqual({ state: 'empty', at: 5, error: 'ว่าง' })
    // An answer from after the token was saved stands as it is.
    writeJson(file, { ...rec, asked: { state: 'refused', at: Date.now() + 60_000, error: 'ยังไม่รับ' } })
    expect(memoryStatus().remote).toMatchObject({ state: 'refused', error: 'ยังไม่รับ' })
    git(['config', '--local', 'remote.origin.pushurl', 'https://example.invalid/x.git'], memoryDir(HOME()))
    expect(memoryStatus()).toMatchObject({ ready: false, remote: null })
  })

  // GitHub refusing a token cannot be made here (the test's remote is a folder): what git prints for it is
  // sorted by lib/git-explain.ts, and this holds the step from that cause to what the page is told.
  test('what git printed when the remote could not be asked: a refused token, an unreachable GitHub, a time limit', () => {
    const ran = (err: string, timedOut = false) => ({ code: 128, out: '', err, timedOut })
    expect(remoteOf(ran("remote: Invalid username or token. Password authentication is not supported for Git operations.\nfatal: Authentication failed for 'https://github.com/ThanDK/memory.git/'"))).toBe('refused')
    // GitHub's answer for a private repository the token may not read, and for one that is gone.
    expect(remoteOf(ran("remote: Repository not found.\nfatal: repository 'https://github.com/ThanDK/memory.git/' not found"))).toBe('refused')
    expect(remoteOf(ran("fatal: unable to access 'https://github.com/ThanDK/memory.git/': Could not resolve host: github.com"))).toBe('unreachable')
    expect(remoteOf(ran("fatal: Couldn't find remote ref main"))).toBe('empty')
    // Ended at its time limit: whatever it had printed by then, GitHub was not reached.
    expect(remoteOf(ran('fatal: Authentication failed', true))).toBe('unreachable')
    expect(remoteOf(ran('fatal: something git has never said'))).toBe('unreachable')
  })

  test('the remote: GitHub outside safe mode, a bare repository of the data folder in it', () => {
    expect(memoryRemote('ThanDK/memory')).toBe(join(ROOT, 'test-remotes', 'ThanDK', 'memory.git'))
  })
})
