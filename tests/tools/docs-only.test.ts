// What a push of "only documentation" is (scripts/ci/docs-only.ts). The pre-push hook and CI skip the builds,
// the browser checks and the whole test suite for such a push, so a file wrongly taken for a document would go
// out unchecked: the rule is narrow, and these are the files that must stay outside it.
import { beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DOC_TESTS, docsOnly, isDoc } from '../../scripts/ci/docs-only'
import { RUN_LIMIT_MS, pool, run } from '../pool'
import { tempDir } from '../settings/temp'

const ROOT = resolve(import.meta.dir, '..', '..')
const TOOL = join(ROOT, 'scripts', 'ci', 'docs-only.ts')

describe('which file is documentation', () => {
  test('docs/** and a .md file at the repo root', () => {
    for (const p of ['docs/TESTING.md', 'docs/research/test-speed.md', 'docs/review/a/b.png', 'docs\\HANDOFF.md', 'README.md', 'CHANGELOG.md']) expect(`${p}: ${isDoc(p)}`).toBe(`${p}: true`)
  })
  test('nothing the bot loads, a test reads or a session is told, whatever it is called', () => {
    const code = [
      'bot/CLAUDE.md', 'bot/.claude/progress-record.md', 'bot/roles.md', 'worker-kit/README.md',
      '.claude/skills/root-cause/SKILL.md', '.claude/hooks/session-start.txt', '.github/workflows/ci.yml',
      'tests/notes.md', 'tests/mutations/auth.json', 'settings-app/README.md', 'scripts/ci/checks.ps1', 'package.json',
      // an instruction file at the root is loaded by every session: not a document
      'CLAUDE.md', 'AGENTS.md', 'claude.md', 'CLAUDE.local.md',
      // near misses of the folder's name
      'docs', 'docs/', 'Docs/a.md', 'docsx/a.md', 'documents/a.md', 'a/docs/b.md', 'README.txt', 'README.md.ps1',
    ]
    for (const p of code) expect(`${p}: ${isDoc(p)}`).toBe(`${p}: false`)
  })
  test('a push is documentation only when every file of it is, and an empty one is not', () => {
    expect(docsOnly(['docs/a.md', 'README.md'])).toBe(true)
    expect(docsOnly(['docs/a.md', 'settings-app/lib/slash.ts'])).toBe(false)
    expect(docsOnly(['docs/a.md', 'bot/CLAUDE.md'])).toBe(false)
    expect(docsOnly([])).toBe(false)
  })
  test('the tests named for a push of documents are there', () => {
    expect(DOC_TESTS.length).toBeGreaterThan(0)
    for (const t of DOC_TESTS) expect(`${t}: ${existsSync(join(ROOT, t))}`).toBe(`${t}: true`)
  })
})

// The real command on a made-up repository: what differs between two commits.
const jobs = pool()
const real = jobs.add(async () => {
  const repo = tempDir('docs-only-')
  const put = (path: string, text: string) => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text) }
  const git = async (...args: string[]) => {
    const r = await run(['git', '-C', repo, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { limitMs: 30_000 })
    if (r.code !== 0) throw new Error(`git ${args.join(' ')}: ${r.err}`)
    return r.out.trim()
  }
  const commit = async (message: string) => { await git('add', '-A'); await git('commit', '-q', '-m', message); return git('rev-parse', 'HEAD') }
  await git('init', '-q')
  put('bot/steps.md', 'steps the bot follows\n')
  put('docs/a.md', 'a document\n')
  put('src/x.ts', 'export const x = 1\n')
  const first = await commit('first')
  put('docs/a.md', 'a document, changed\n')
  put('README.md', 'read me\n')
  const documents = await commit('documents')
  await git('mv', 'bot/steps.md', 'docs/steps.md')
  const moved = await commit('a file the bot loads, moved into docs')
  put('docs/a.md', 'a document, changed again\n')
  put('src/x.ts', 'export const x = 2\n')
  const mixed = await commit('a document and code')
  const ask = async (...args: string[]) => (await run([process.execPath, TOOL, ...args], { cwd: repo, limitMs: 30_000 })).code
  return {
    documents: await ask(first, documents),
    moved: await ask(documents, moved),
    mixed: await ask(moved, mixed),
    span: await ask(first, mixed),
    same: await ask(first, first),
    unknown: await ask('0000000000000000000000000000000000000000', mixed),
    option: await ask('--output=x', mixed),
    tests: await run([process.execPath, TOOL, '--tests'], { cwd: repo, limitMs: 30_000 }),
  }
})
beforeAll(jobs.run, RUN_LIMIT_MS)

describe('the command, between two commits', () => {
  test('documents only: exit 0', () => { expect(real().documents).toBe(0) })
  test('a file moved out of bot/ into docs/ is not documents only: the place it left counts', () => { expect(real().moved).toBe(1) })
  test('a document and a code file together are not documents only, in one commit or over several', () => {
    expect(real().mixed).toBe(1)
    expect(real().span).toBe(1)
  })
  test('no difference, a commit git does not have, or an option in place of a commit: no answer, and everything runs', () => {
    expect(real().same).toBe(2)
    expect(real().unknown).toBe(2)
    expect(real().option).toBe(2)
  })
  test('--tests prints the test files, one a line', () => {
    expect(real().tests.code).toBe(0)
    expect(real().tests.out.trim().split(/\r?\n/)).toEqual(DOC_TESTS)
  })
})
