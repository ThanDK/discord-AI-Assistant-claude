// What the app asks git about the bot's clone of the memory repository (lib/memory-git.ts), against a real
// clone with a bare remote on this PC. The use audit of 2026-11-14: a round whose files were written and that
// was never committed, pushed or announced was taken as finished by the next order (finding 21), and the rows
// of earlier rounds could be rewritten to make a check pass (finding 20). Held here: what git says of each
// state a round can be left in, the version a pull brought, and that the report is built against that version.
import './setup'
import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ROOT, TMP, seed } from './setup'
import { keptFolders } from './temp'
import { RUN_LIMIT_MS, heavy } from '../pool'
import { cloneState, pulledFile, unfinishedOf, type CloneState } from '../../settings-app/lib/memory-git'
import { SETTINGS_FILE, buildReport, resetTick, writeSettingsFiles, type ProgressSettingsFile } from '../../settings-app/lib/progress-files'

// This file starts git one command after another inside its tests: it holds one of the PC's places meanwhile.
heavy()

const STEPS = readFileSync(join(resolve(import.meta.dir, '..', '..'), 'bot', '.claude', 'progress-record.md'), 'utf8').replace(/\r\n/g, '\n')
const example = (kind: string) => new RegExp('```json ' + kind + '\\n([\\s\\S]*?)\\n```').exec(STEPS)![1]
const HOME = () => join(ROOT, 'bot')
const CLONE = () => join(HOME(), 'repos', 'memory')
const REMOTE = () => join(TMP, 'memory.git')
const config = () => ({
  $schemaVersion: 6, owners: ['100000000000000001'], workspace: 'bot', model: 'opus',
  workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator',
})
function git(args: string[], cwd: string): string {
  const p = Bun.spawnSync(['git', '-c', 'user.name=Director', '-c', 'user.email=director@invalid', ...args], { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
  if (p.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${p.stderr.toString()}`)
  return p.stdout.toString().trim()
}
const put = (rel: string, text: string) => { const file = join(CLONE(), ...rel.split('/')); mkdirSync(resolve(file, '..'), { recursive: true }); writeFileSync(file, text) }
const ROW11 = { round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: { monster: 0 } }
const ROW12 = { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 1 } }
const history = (...rows: unknown[]) => JSON.stringify({ v: 1, rounds: rows })
// The files of round 12 as the steps show them, written and not committed.
function writeRound(rows: unknown[] = [ROW11, ROW12]): void {
  put('notes/assets/assets.json', example('assets'))
  put('notes/progress/stages.json', example('stages'))
  put('notes/progress/status.json', example('status'))
  put('notes/progress/history.json', history(...rows))
  put('notes/progress/cursor.json', example('cursor'))
  put('notes/progress/log/2026-11-10-0012.md', 'log\n')
  put('notes/INDEX.md', 'index\n')
}
const ROUND_PATHS = ['notes/INDEX.md', 'notes/assets/assets.json', 'notes/progress/cursor.json', 'notes/progress/history.json', 'notes/progress/log/2026-11-10-0012.md', 'notes/progress/stages.json', 'notes/progress/status.json']
const commitRound = (name = 'progress-0012') => { git(['add', ...ROUND_PATHS], CLONE()); git(['commit', '-q', '-m', name], CLONE()) }
const unfinished = (waiting = false) => unfinishedOf(12, waiting, cloneState(CLONE()))

// A memory repository on its remote with round 11 recorded, and the bot's clone of it. Built with git once and
// copied for each test.
const kept = keptFolders('progress-git-')
// git builds the repositories one program after another, which took longer than bun's 5 s for a hook on GitHub's
// slower machine (run 44008004221): a hook that waits for programs has the pool's limit (tests/pool.ts).
beforeAll(() => {
  seed({ config: config() })
  const work = join(TMP, 'work')
  mkdirSync(join(work, 'notes', 'progress'), { recursive: true })
  git(['init', '-q', '-b', 'main'], work)
  writeFileSync(join(work, 'README.md'), '# memory\n')
  writeFileSync(join(work, 'notes', 'progress', 'history.json'), history(ROW11))
  git(['add', '-A'], work)
  git(['commit', '-q', '-m', 'progress-0011'], work)
  git(['clone', '-q', '--bare', work, REMOTE()], TMP)
  mkdirSync(join(HOME(), 'repos'), { recursive: true })
  git(['clone', '-q', REMOTE(), CLONE()], TMP)
  kept.keep('memory', [REMOTE(), CLONE()])
}, RUN_LIMIT_MS)
beforeEach(() => {
  seed({ config: config() })
  kept.restore('memory')
  mkdirSync(join(HOME(), '.claude'), { recursive: true })
  resetTick()
})

describe('a round that is written and not on GitHub (finding 21)', () => {
  test('nothing written and nothing waiting: no round is unfinished', () => {
    expect(cloneState(CLONE())).toEqual({ dirty: [], unpushed: [] })
    expect(unfinished()).toBe(null)
  })
  // The scenario of the finding: the worker wrote its files and ended with no result.
  test('its files written and never committed: the round, and every path to add, the log among them', () => {
    writeRound()
    expect(unfinished()).toEqual({ round: 12, paths: ROUND_PATHS, committed: false })
  })
  test('committed and never pushed: only the push is left', () => {
    writeRound()
    commitRound()
    expect(cloneState(CLONE())).toEqual({ dirty: [], unpushed: ['progress-0012'] })
    expect(unfinished()).toEqual({ round: 12, paths: [], committed: true })
  })
  test('committed with a file left out, and never pushed: the file is named, to go with the push', () => {
    writeRound()
    git(['add', ...ROUND_PATHS.filter(p => !p.includes('/log/'))], CLONE())
    git(['commit', '-q', '-m', 'progress-0012'], CLONE())
    expect(unfinished()).toEqual({ round: 12, paths: ['notes/progress/log/2026-11-10-0012.md'], committed: true })
  })
  test('pushed: the round is finished', () => {
    writeRound()
    commitRound()
    git(['push', '-q', 'origin', 'main'], CLONE())
    expect(cloneState(CLONE())).toEqual({ dirty: [], unpushed: [] })
    expect(unfinished()).toBe(null)
  })
  test('the page\'s commit of a round, not pushed, is that round not on GitHub', () => {
    writeRound()
    commitRound()
    git(['push', '-q', 'origin', 'main'], CLONE())
    put('notes/INDEX.md', 'index with the page\n')
    git(['add', 'notes/INDEX.md'], CLONE())
    git(['commit', '-q', '-m', 'progress-0012-page'], CLONE())
    expect(unfinished()).toEqual({ round: 12, paths: [], committed: true })
  })
  // What is written and not committed between rounds, and is no round: the ledger the app stages after a pull
  // of the game, and a report the app built again from the same data.
  test('the ledger the app staged, and a report built again, are not a round', () => {
    writeRound()
    commitRound()
    git(['push', '-q', 'origin', 'main'], CLONE())
    put('notes/assets/ledger.json', '{"v":1,"repos":{}}\n')
    git(['add', 'notes/assets/ledger.json'], CLONE())
    put('notes/progress/STATUS.md', 'built again\n')
    expect(cloneState(CLONE())!.dirty.sort()).toEqual(['notes/assets/ledger.json', 'notes/progress/STATUS.md'])
    expect(unfinished()).toBe(null)
  })
  test('a round that waits for an answer is not unfinished, with its questions committed and not pushed', () => {
    writeRound()
    commitRound()
    git(['push', '-q', 'origin', 'main'], CLONE())
    put('notes/progress/questions.md', 'round: 13\n')
    git(['add', 'notes/progress/questions.md'], CLONE())
    git(['commit', '-q', '-m', 'progress-0013-ask'], CLONE())
    expect(unfinished(true)).toBe(null)
    // And the questions of round 13 are no commit of round 12, whatever the questions file says now.
    expect(unfinished(false)).toBe(null)
  })
  test('a file whose name `git add` would not take in the steps\' form is not handed to the bot', () => {
    writeRound()
    put('notes/progress/log/two words.md', 'x\n')
    put('notes/progress/log/a;b.md', 'x\n')
    expect(unfinished()!.paths).toEqual(ROUND_PATHS)
  })
  test('only files under notes/ are looked at', () => {
    writeFileSync(join(CLONE(), 'README.md'), 'changed\n')
    writeFileSync(join(CLONE(), 'stray.txt'), 'x\n')
    expect(cloneState(CLONE())).toEqual({ dirty: [], unpushed: [] })
  })
  test('the settings file names it, and names none once the round is pushed', () => {
    writeRound()
    writeSettingsFiles(HOME())
    const file = () => JSON.parse(readFileSync(join(HOME(), ...SETTINGS_FILE.split('/')), 'utf8')) as ProgressSettingsFile
    expect(file().unfinished).toEqual({ round: 12, paths: ROUND_PATHS, committed: false })
    // Finishing it is no round: the count of today is taken from the history, which the finishing turn does not touch.
    const today = file().today
    commitRound()
    git(['push', '-q', 'origin', 'main'], CLONE())
    writeSettingsFiles(HOME())
    expect(file().unfinished).toBe(null)
    expect(file().today).toEqual(today)
  })
  // A plain `git status` writes the index when a file's time changed and its content did not, and takes the
  // index lock to do it: the bot's own `git add` in that second would fail. Asked with --no-optional-locks.
  test('asking changes nothing in the clone: no file staged, and the index not written', () => {
    writeRound()
    const earlier = new Date(Date.now() - 3_600_000)
    utimesSync(join(CLONE(), 'README.md'), earlier, earlier)
    put('notes/progress/history.json', history(ROW11))
    utimesSync(join(CLONE(), 'notes', 'progress', 'history.json'), earlier, earlier)
    const index = join(CLONE(), '.git', 'index')
    const before = `${statSync(index).mtimeMs}:${statSync(index).size}`
    cloneState(CLONE())
    pulledFile(CLONE(), 'notes/progress/history.json')
    expect(`${statSync(index).mtimeMs}:${statSync(index).size}`).toBe(before)
    expect(git(['diff', '--cached', '--name-only'], CLONE())).toBe('')
  })
})

describe('what a round is unfinished by, from what git said', () => {
  const state = (dirty: string[], unpushed: string[] | null = []): CloneState => ({ dirty, unpushed })
  test('no round recorded, git that could not say, or a waiting round: none', () => {
    expect(unfinishedOf(null, false, state(['notes/progress/status.json']))).toBe(null)
    expect(unfinishedOf(7, false, null)).toBe(null)
    expect(unfinishedOf(7, true, state(['notes/progress/status.json']))).toBe(null)
  })
  test('the round\'s own file decides, and the commit named for that round', () => {
    expect(unfinishedOf(7, false, state(['notes/assets/assets.json']))).toBe(null)
    expect(unfinishedOf(7, false, state(['notes/progress/status.json', 'notes/assets/assets.json']))).toEqual({ round: 7, paths: ['notes/assets/assets.json', 'notes/progress/status.json'], committed: false })
    expect(unfinishedOf(7, false, state([], ['progress-0007']))).toEqual({ round: 7, paths: [], committed: true })
    expect(unfinishedOf(7, false, state([], ['progress-0007-page']))).toEqual({ round: 7, paths: [], committed: true })
    // Another round's commit, a person's own commit, and a branch that follows nothing are not this round.
    for (const other of [['progress-0006'], ['progress-0008-ask'], ['progress-00070'], ['a commit by hand'], null]) expect(unfinishedOf(7, false, state([], other))).toBe(null)
  })
  test('a path that climbs or carries a space is never handed on', () => {
    expect(unfinishedOf(7, false, state(['notes/progress/status.json', 'notes/../CLAUDE.md', 'notes/a b.md', 'README.md']))!.paths).toEqual(['notes/progress/status.json'])
  })
})

describe('the version a pull brought (finding 20)', () => {
  test('before any pull there is none; after a pull it is the remote\'s, and the bot\'s own commit does not move it', () => {
    expect(pulledFile(CLONE(), 'notes/progress/history.json')).toEqual({ known: false })
    git(['pull', '-q'], CLONE())
    expect(pulledFile(CLONE(), 'notes/progress/history.json')).toEqual({ known: true, text: history(ROW11) })
    writeRound([{ ...ROW11, assets: { monster: 5 } }, ROW12])
    expect(pulledFile(CLONE(), 'notes/progress/history.json')).toEqual({ known: true, text: history(ROW11) })
    commitRound()
    expect(pulledFile(CLONE(), 'notes/progress/history.json')).toEqual({ known: true, text: history(ROW11) })
  })
  test('a file the pulled version does not have is known not to be there: a first round has no earlier row', () => {
    git(['pull', '-q'], CLONE())
    expect(pulledFile(CLONE(), 'notes/progress/cursor.json')).toEqual({ known: true, text: null })
  })
  test('a folder that is no repository, and a path that climbs, are not asked of git', () => {
    mkdirSync(join(ROOT, 'fake', '.git'), { recursive: true })
    writeFileSync(join(ROOT, 'fake', '.git', 'FETCH_HEAD'), 'x')
    expect(pulledFile(join(ROOT, 'fake'), 'notes/progress/history.json')).toEqual({ known: false })
    expect(cloneState(join(ROOT, 'fake'))).toBe(null)
    git(['pull', '-q'], CLONE())
    expect(pulledFile(CLONE(), '../memory.git/HEAD')).toEqual({ known: false })
  })
  // The scenario of the finding, end to end: the app says a difference is wrong, and the model makes the
  // message go away by changing the row of round 11.
  test('the report is built against it: an old row edited to make a difference pass is refused, and put back it is built', () => {
    git(['pull', '-q'], CLONE())
    writeRound([{ ...ROW11, assets: { monster: 1 } }, ROW12])
    const s = JSON.parse(example('status'))
    s.assets[0].delta = 0
    put('notes/progress/status.json', JSON.stringify(s))
    const edited = buildReport(HOME())
    expect(edited).toMatchObject({ state: 'not-built', round: 12 })
    if (edited.state === 'not-built') expect(edited.problems).toEqual(['history.json: แถวของรอบที่ 11 assets.monster เป็น 1 แต่รุ่นที่ดึงมาเป็น 0: แก้ที่ status.json อย่าแก้แถวของรอบก่อน'])
    writeRound()
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
    // Committed and pushed, the same files are still the pulled rows plus this round's.
    commitRound()
    git(['push', '-q', 'origin', 'main'], CLONE())
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
  })
})
