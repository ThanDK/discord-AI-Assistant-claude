// What still stands between the owner and a round of /progress-record (the director page's readiness card,
// web/src/app/features/director/director-ready.ts): a line only for what needs doing now.
import { describe, expect, test } from 'bun:test'
import { blocking, countSkipped, memoryNeeds, readyLines } from '../../settings-app/web/src/app/features/director/director-ready'

const memory = (ready = true, o: Record<string, unknown> = {}) => ({ ready, cloned: ready, token: true, repo: 'ThanDK/memory', dir: 'x', workspace: 'coordinator', remote: ready ? { state: 'ok', at: 100, error: null } : null, tokenAt: 50, ...o })
const repo = (o: Record<string, unknown> = {}) => ({ repo: 'ThanDK/game-test', folder: 'game-test', state: 'ready' as const, commit: '8f609db', error: null, note: null, ...o })
const setup = (o: Record<string, unknown> = {}) => ({ question: null, rooms: { listed: 1, untold: 0, failing: 0 }, rules: [], who: { order: ['Admin'], missing: [] }, advisor: 'off', toolsIgnored: false, commits: {}, ...o })
const state = (o: Record<string, unknown> = {}, s: Record<string, unknown> = {}) => ({ state: 'built' as const, round: 2, problems: [], worker: 'sonnet', today: { rounds: 1, left: 4 }, page: null, setup: setup(s), ...o })
// The bot, started after the token was saved (tokenAt 50) and with no restart owed.
const bot = (o: Record<string, unknown> = {}) => ({ running: true, since: 200, needsRestart: false, ...o })

describe('the readiness card', () => {
  test('everything ready: no line at all', () => {
    expect(readyLines(memory(), { repos: [repo()], token: true }, state(), bot())).toEqual([])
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
    const s = state({ today: { rounds: 5, left: 0 } }, { rooms: { listed: 2, untold: 1, failing: 0 }, who: { order: ['Admin'], missing: [{ role: 'Owner', groups: ['git.projects'] }] }, question: { round: 3, expired: true }, toolsIgnored: true })
    const lines = readyLines(memory(), { repos: [], token: true }, s)
    expect(lines).toEqual([{ id: 'rooms-untold', n: 1 }, { id: 'who', role: 'Owner', groups: ['git.projects'] }, { id: 'waiting', round: 3, expired: true }, { id: 'tools-ignored' }, { id: 'none-left' }])
    expect(lines.filter(blocking).map(l => l.id)).toEqual(['waiting', 'none-left'])
  })
  // ADR-018 case 5: the round's model dearer than the bot's ran as the bot's, and only the setting's help said so.
  test('a round model dearer than the bot\'s is a line that names both, and does not stop a round', () => {
    const lines = readyLines(memory(), { repos: [], token: true }, state({}, { capped: { asked: 'fable', runs: 'sonnet' } }))
    expect(lines).toEqual([{ id: 'model-capped', asked: 'fable', runs: 'sonnet' }])
    expect(lines.filter(blocking)).toEqual([])
    expect(readyLines(memory(), { repos: [], token: true }, state({}, { capped: null }))).toEqual([])
  })
  // The use audit of 2026-11-14, finding 21: the next order only finishes that round, so it stops a new one.
  test('a round that is written and not on GitHub is a line that stops a new round', () => {
    const lines = readyLines(memory(), { repos: [], token: true }, state({}, { unfinished: { round: 7, committed: false } }))
    expect(lines).toEqual([{ id: 'unfinished', round: 7, committed: false }])
    expect(lines.filter(blocking)).toHaveLength(1)
    expect(readyLines(memory(), { repos: [], token: true }, state({}, { unfinished: null }))).toEqual([])
  })
  // Finding 34: a room that is told and cannot be read was "told" on the page and nothing more.
  test('rooms that are told and could not be read at the last reading are a line of their own, which stops nothing', () => {
    const lines = readyLines(memory(), { repos: [], token: true }, state({}, { rooms: { listed: 3, untold: 1, failing: 2 } }))
    expect(lines).toEqual([{ id: 'rooms-untold', n: 1 }, { id: 'rooms-failing', n: 2 }])
    expect(lines.filter(blocking)).toEqual([])
  })
  test('nothing loaded yet: nothing said', () => {
    expect(readyLines(null, null, null)).toEqual([])
    expect(memoryNeeds(null, null)).toEqual([])
  })
})

// The use audit of 2026-11-14, findings 2 and 6: "ready" covered only the clone and its config, the two last
// steps of the memory card went away when step 3 succeeded, and nothing asked GitHub. A round then read and
// wrote everything and stopped at its commit, under a page that said ready.
describe('a memory that is set up, and what a round still needs of it', () => {
  const none = { repos: [], token: true }
  test('the rules of the commit missing from the bot\'s own lists: named, and a round is stopped', () => {
    const lines = readyLines(memory(), none, state({}, { rules: ['Bash(git add:*)', 'Bash(git push)'] }), bot())
    expect(lines).toEqual([{ id: 'rules-missing', rules: ['Bash(git add:*)', 'Bash(git push)'] }])
    expect(lines.every(blocking)).toBe(true)
  })
  test('no token for the memory, and what GitHub answered at the last set-up: each said, each stops a round', () => {
    expect(readyLines(memory(true, { token: false }), none, state(), bot())).toEqual([{ id: 'memory-token' }])
    expect(blocking({ id: 'memory-token' })).toBe(true)
    for (const s of ['empty', 'refused', 'unreachable', 'recheck']) {
      const lines = readyLines(memory(true, { remote: { state: s, at: 100, error: s === 'recheck' ? null : 'เหตุ' } }), none, state(), bot())
      expect(lines).toEqual([{ id: 'memory-remote', state: s, error: s === 'recheck' ? null : 'เหตุ', at: 100 }])
      expect(lines.every(blocking)).toBe(true)
    }
    // An answer that it is fine, and a memory that has never asked (set up before the app asked), say nothing.
    expect(readyLines(memory(true, { remote: null }), none, state(), bot())).toEqual([])
  })
  test('the bot runs since before the token was saved, or a restart is owed for a changed rule: one line, and none while the bot is off', () => {
    expect(readyLines(memory(true, { tokenAt: 300 }), none, state(), bot({ since: 200 }))).toEqual([{ id: 'restart' }])
    // The start time as the app sends it, a date in text.
    expect(readyLines(memory(true, { tokenAt: Date.parse('2026-11-15T10:00:00Z') }), none, state(), bot({ since: '2026-11-15T09:00:00Z' }))).toEqual([{ id: 'restart' }])
    expect(readyLines(memory(true, { tokenAt: Date.parse('2026-11-15T10:00:00Z') }), none, state(), bot({ since: '2026-11-15T11:00:00Z' }))).toEqual([])
    expect(readyLines(memory(), none, state(), bot({ needsRestart: true }))).toEqual([{ id: 'restart' }])
    expect(readyLines(memory(true, { tokenAt: 300 }), none, state(), bot({ since: 200, running: false, needsRestart: true }))).toEqual([])
    // With no start time known and nothing owed, nothing is claimed.
    expect(readyLines(memory(true, { tokenAt: 300 }), none, state(), bot({ since: null }))).toEqual([])
    expect(readyLines(memory(true, { tokenAt: null }), none, state(), bot())).toEqual([])
    expect(blocking({ id: 'restart' })).toBe(true)
  })
  // A freshly started app has no answer from the bot's script yet: its status says checking and nothing of running
  // (lib/contract/app.ts BotRun), and the store passes that on as it is. No line then claims a restart is owed.
  test('while the app is still checking the bot, no line claims anything of it', () => {
    const checking = { running: undefined, since: undefined, needsRestart: false }
    expect(readyLines(memory(true, { tokenAt: 300 }), none, state(), checking)).toEqual([])
    expect(readyLines(memory(true, { tokenAt: 300 }), none, state(), { ...checking, since: 200, needsRestart: true })).toEqual([])
    expect(memoryNeeds(memory(true, { tokenAt: 300 }), state(), { ...checking, since: 200, needsRestart: true })).toEqual([])
  })
  // One thing said once: while the clone is not set up, the card's own five steps say all of this.
  test('while the memory is not set up, only that is said: its card\'s steps cover the token, the rules and the restart', () => {
    const lines = readyLines(memory(false, { token: false, tokenAt: 300, remote: { state: 'refused', at: 1, error: 'x' } }), none, state({}, { rules: ['Bash(git push)'] }), bot({ since: 200, needsRestart: true }))
    expect(lines).toEqual([{ id: 'memory' }])
    expect(memoryNeeds(memory(false, { token: false }), state({}, { rules: ['Bash(git push)'] }), bot())).toEqual([])
  })
  test('the memory card is drawn from these same lines, in the order of its steps', () => {
    const m = memory(true, { token: false, tokenAt: 300, remote: { state: 'empty', at: 9, error: 'ว่าง' } })
    const needs = memoryNeeds(m, state({}, { rules: ['Bash(git commit:*)'] }), bot({ since: 200 }))
    expect(needs).toEqual([{ id: 'memory-token' }, { id: 'memory-remote', state: 'empty', error: 'ว่าง', at: 9 }, { id: 'rules-missing', rules: ['Bash(git commit:*)'] }, { id: 'restart' }])
    expect(readyLines(m, null, state({}, { rules: ['Bash(git commit:*)'] }), bot({ since: 200 }))).toEqual(needs)
  })
})
