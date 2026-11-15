// What still stands between the owner and a round of /progress-record (the director page's readiness card,
// web/src/app/features/director/director-ready.ts): a line only for what needs doing now.
import { describe, expect, test } from 'bun:test'
import { blocking, countSkipped, readyLines } from '../../settings-app/web/src/app/features/director/director-ready'

const memory = (ready = true) => ({ ready, cloned: ready, token: true, repo: 'ThanDK/memory', dir: 'x', workspace: 'coordinator' })
const repo = (o: Record<string, unknown> = {}) => ({ repo: 'ThanDK/game-test', folder: 'game-test', state: 'ready' as const, commit: '8f609db', error: null, note: null, ...o })
const setup = (o: Record<string, unknown> = {}) => ({ question: null, rooms: { listed: 1, untold: 0 }, who: { order: ['Admin'], missing: [] }, advisor: 'off', toolsIgnored: false, commits: {}, ...o })
const state = (o: Record<string, unknown> = {}, s: Record<string, unknown> = {}) => ({ state: 'built' as const, round: 2, problems: [], worker: 'sonnet', today: { rounds: 1, left: 4 }, page: null, setup: setup(s), ...o })

describe('the readiness card', () => {
  test('everything ready: no line at all', () => {
    expect(readyLines(memory(), { repos: [repo()], token: true }, state())).toEqual([])
  })
  test('the memory not ready, a repository not pulled, one that failed, and no token: each said once', () => {
    const lines = readyLines(memory(false), { token: false, repos: [repo({ repo: 'a/one', state: 'missing', commit: null }), repo({ repo: 'a/two', error: 'GitHub ไม่ให้อ่าน' })] }, state())
    expect(lines).toEqual([{ id: 'memory' }, { id: 'repos-missing', repos: ['a/one'] }, { id: 'repos-failing', repos: ['a/two'] }, { id: 'token', refused: false }])
    expect(lines.filter(blocking).map(l => l.id)).toEqual(['memory'])
  })
  test('a repository that was never cloned because GitHub refused it is a failure, not a click to make', () => {
    expect(readyLines(memory(), { token: false, repos: [repo({ state: 'missing', commit: null, error: 'GitHub ไม่ให้อ่าน' })] }, state())).toEqual([{ id: 'repos-failing', repos: ['ThanDK/game-test'] }, { id: 'token', refused: false }])
  })
  // The use audit of 2026-11-14, finding 14: a token that expired is still a token file, so no line said to
  // enter a new one. The app now says why a pull failed (`cause`), and a refusal by GitHub is that line.
  test('a token that is there and that GitHub refused is said, with the line that asks for a new one', () => {
    const refused = repo({ error: 'GitHub ไม่ให้อ่าน repo นี้', cause: 'auth' })
    expect(readyLines(memory(), { token: true, repos: [refused] }, state())).toEqual([{ id: 'repos-failing', repos: ['ThanDK/game-test'] }, { id: 'token', refused: true }])
    // A pull that failed for another reason says nothing of the token, and neither does a cause left from a pull that now works.
    expect(readyLines(memory(), { token: true, repos: [repo({ error: 'ประวัติบน GitHub ถูกเขียนใหม่', cause: 'history' })] }, state())).toEqual([{ id: 'repos-failing', repos: ['ThanDK/game-test'] }])
    expect(readyLines(memory(), { token: true, repos: [repo({ error: null, cause: 'auth' })] }, state())).toEqual([])
  })
  test('the files a copy left out are counted by kind: from the list when the app sent no count', () => {
    expect(countSkipped([{ kind: 'doc' }, { kind: 'doc' }, { kind: 'data' }, { kind: 'asset' }, {}])).toEqual({ doc: 2, data: 1, asset: 2 })
    expect(countSkipped([])).toEqual({ doc: 0, data: 0, asset: 0 })
  })
  test('a public repository needs no token: nothing is said of one while all are ready', () => {
    expect(readyLines(memory(), { token: false, repos: [repo()] }, state())).toEqual([])
  })
  test('while the app prepares, that is the only line about the repositories', () => {
    expect(readyLines(memory(), { preparing: true, token: false, repos: [repo({ state: 'missing' })] }, state())).toEqual([{ id: 'preparing' }])
  })
  test('rooms not told, a role that has the command but not its groups, a round waiting, tools that do nothing, no round left', () => {
    const s = state({ today: { rounds: 5, left: 0 } }, { rooms: { listed: 2, untold: 1 }, who: { order: ['Admin'], missing: [{ role: 'Owner', groups: ['git.projects'] }] }, question: { round: 3, expired: true }, toolsIgnored: true })
    const lines = readyLines(memory(), { repos: [], token: true }, s)
    expect(lines).toEqual([{ id: 'rooms-untold', n: 1 }, { id: 'who', role: 'Owner', groups: ['git.projects'] }, { id: 'waiting', round: 3, expired: true }, { id: 'tools-ignored' }, { id: 'none-left' }])
    expect(lines.filter(blocking).map(l => l.id)).toEqual(['waiting', 'none-left'])
  })
  // The use audit of 2026-11-14, finding 21: the next order only finishes that round, so it stops a new one.
  test('a round that is written and not on GitHub is a line that stops a new round', () => {
    const lines = readyLines(memory(), { repos: [], token: true }, state({}, { unfinished: { round: 7, committed: false } }))
    expect(lines).toEqual([{ id: 'unfinished', round: 7, committed: false }])
    expect(lines.filter(blocking)).toHaveLength(1)
    expect(readyLines(memory(), { repos: [], token: true }, state({}, { unfinished: null }))).toEqual([])
  })
  test('nothing loaded yet: nothing said', () => {
    expect(readyLines(null, null, null)).toEqual([])
  })
})
