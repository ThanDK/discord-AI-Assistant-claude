// ROADMAP 2.2: the director's clone of the memory repository (lib/memory.ts), against a bare
// repository on this PC (safe mode maps owner/name to <ROOT>/test-remotes/<owner>/<name>.git).
// Set up = cloned into the workspace in use, the clone's credential helper and identity written,
// the hash of its .git/config recorded and put into the guard policy. Never a folder overwritten.
import './setup'
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, TMP, seed, settled, tracked } from './setup'
import { keptFolders } from './temp'
import { HttpError, guardPolicyFile, memoryRecordFile, writeJson } from '../../settings-app/lib/store'
import { CREDENTIAL_HELPER, memoryDir, memoryRemote, memoryStatus, reconcileMemory, setupMemory } from '../../settings-app/lib/memory'
import { heavy } from '../pool'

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

beforeAll(() => {
  seed({ config: config() })
  for (const repo of ['ThanDK/memory', 'ThanDK/other']) kept.keep(repo, [build(repo)])
})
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

  test('a folder that is not a clone, or a clone of another repository, is left alone (409)', async () => {
    bareRepo('ThanDK/memory')
    const dir = memoryDir(HOME())
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'notes.md'), 'mine\n')
    expect(await status(setup())).toBe(409)
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe('mine\n')

    seed({ config: config() })
    const other = bareRepo('ThanDK/other')
    git(['clone', '-q', other, memoryDir(HOME())], ROOT)
    bareRepo('ThanDK/memory')
    expect(await status(setup())).toBe(409)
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

  test('the remote: GitHub outside safe mode, a bare repository of the data folder in it', () => {
    expect(memoryRemote('ThanDK/memory')).toBe(join(ROOT, 'test-remotes', 'ThanDK', 'memory.git'))
  })
})
