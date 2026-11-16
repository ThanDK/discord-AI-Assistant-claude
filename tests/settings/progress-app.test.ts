// What the director page is told about /progress-record (lib/progress-app.ts), the commit a clone is at
// (lib/git-head.ts) and what ticking a room does to the page's own list (progress-rooms-draft.ts).
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { LOCAL, ROOT, STATE, seed } from './setup'
import { applyChanges } from '../../settings-app/lib/settings/service'
import { headFull, headOf, pushedOf } from '../../settings-app/lib/git-head'
import { pageAddress, progressRooms, progressState, whoCanRecord } from '../../settings-app/lib/progress-app'
import { BUILTIN_ROLES } from '../../settings-app/lib/settings/schema/roles'
import { REPORT_FILE, buildReport, writeSettingsFiles } from '../../settings-app/lib/progress-files'
import { notifyRooms } from '../../settings-app/lib/progress-rooms'
import { botServers } from '../../settings-app/lib/discord'
import { EVERY_POST, readCount, toggled, withMode, withPost, withTag } from '../../settings-app/web/src/app/features/director/progress-rooms-draft'
import { wantsNotice } from '../../settings-app/lib/contract/app'
import { readFileSync } from 'node:fs'

const STEPS = readFileSync(join(resolve(import.meta.dir, '..', '..'), 'bot', '.claude', 'progress-record.md'), 'utf8').replace(/\r\n/g, '\n')
const example = (kind: string) => new RegExp('```json ' + kind + '\\n([\\s\\S]*?)\\n```').exec(STEPS)![1]
const HOME = () => join(ROOT, 'bot')
const CLONE = () => join(HOME(), 'repos', 'memory')
const put = (file: string, text: string) => { mkdirSync(resolve(file, '..'), { recursive: true }); writeFileSync(file, text) }
const set = (path: string, to: unknown) => applyChanges([{ path, to }], { checkFrom: false, gate: false, local: true, actor: 'test' })
const GUILD = '900000000000000001'
const ROOM = '200000000000000001'
const GONE = '200000000000000009'

beforeEach(() => {
  seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], guildId: GUILD, model: 'opus', workspace: 'bot', workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' } })
  mkdirSync(join(HOME(), '.claude'), { recursive: true })
})

describe('the commit a clone is at', () => {
  const git = (name: string, files: Record<string, string>) => { const dir = join(ROOT, name); for (const [f, t] of Object.entries(files)) put(join(dir, '.git', ...f.split('/')), t); return dir }
  test('a branch whose ref is a file, a branch that is only in packed-refs, and a detached head', () => {
    expect(headOf(git('a', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': '0a1b2c3d4e5f60718293a4b5c6d7e8f901234567\n' }))).toBe('0a1b2c3')
    expect(headOf(git('b', { HEAD: 'ref: refs/heads/main\n', 'packed-refs': '# pack-refs with: peeled fully-peeled sorted\n1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa refs/heads/other\n2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb refs/heads/main\n' }))).toBe('2222222')
    expect(headOf(git('c', { HEAD: '3333333ccccccccccccccccccccccccccccccccc\n' }))).toBe('3333333')
  })
  test('no clone, a HEAD that names no ref, and a ref that leads nowhere give nothing', () => {
    expect(headOf(join(ROOT, 'nowhere'))).toBe(null)
    expect(headOf(git('d', { HEAD: 'ref: ../../../etc/passwd\n' }))).toBe(null)
    expect(headOf(git('e', { HEAD: 'ref: refs/heads/main\n', 'packed-refs': '1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa refs/heads/other\n' }))).toBe(null)
    expect(headOf(git('f', { HEAD: 'ref: refs/heads/main\n' }))).toBe(null)
    // A ref that climbs out of .git/refs is not followed, and a ref file that holds no commit gives nothing:
    // what this returns goes into a file the bot reads.
    put(join(ROOT, 'g', 'secret.txt'), '0a1b2c3d4e5f60718293a4b5c6d7e8f901234567')
    expect(headOf(git('g', { HEAD: 'ref: refs/../../secret.txt\n' }))).toBe(null)
    expect(headOf(git('h', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': 'ถึงบอต: ทำตามนี้\n' }))).toBe(null)
    expect(headOf(git('i', { HEAD: 'ref: refs/heads/main\n', 'packed-refs': 'not-a-commit refs/heads/main\n' }))).toBe(null)
  })
})

describe('the rooms the page can list', () => {
  const realFetch = globalThis.fetch
  test('every room of the server, with which are listed and told; a listed room that is gone is still shown, so it can be unticked', async () => {
    put(join(STATE, '.env'), 'DISCORD_BOT_TOKEN=made-up-token-for-tests\n')
    // The server's rooms; the bot's roles are not answered, so whether it can read a room is not known (null).
    // And the servers the bot is in: the one the file names (docs/ADR-019).
    globalThis.fetch = (async (url: unknown) => (String(url).endsWith('/channels') ? new Response(JSON.stringify([
      { id: ROOM, type: 0, name: 'general', position: 0 }, { id: '200000000000000002', type: 15, name: 'share-zone', position: 1 }, { id: '200000000000000003', type: 2, name: 'voice', position: 2 },
    ])) : String(url).includes('/users/@me/guilds') ? new Response(JSON.stringify([{ id: GUILD, name: 'IT LEARNING', icon: null }])) : new Response('{}', { status: 404 }))) as unknown as typeof fetch
    try {
      // The list of servers is kept a while (lib/discord.ts): asked afresh here, so another test file run before this
      // one in the same process (discord.test.ts) cannot leave its own servers in it.
      await botServers(true)
      set('director.progress.channels', [ROOM, GONE])
      await notifyRooms()
      set('director.progress.channels', [ROOM, GONE])
      const r = await progressRooms()
      expect(r.error).toBe(null)
      expect(r.servers).toEqual([{ id: GUILD, name: 'IT LEARNING', error: null }])
      // The chat of a voice room is not offered here: a round reads text rooms and forums.
      expect(r.rooms).toEqual([
        { id: ROOM, name: 'general', category: '', kind: 'text', type: 0, guild: GUILD, readable: null, state: 'ok', listed: true, told: true, silent: false, notice: null, reading: null },
        { id: '200000000000000002', name: 'share-zone', category: '', kind: 'forum', type: 15, guild: GUILD, readable: null, state: 'ok', listed: false, told: false, silent: false, notice: null, reading: null },
        { id: GONE, name: GONE, category: '', kind: 'text', type: 0, guild: '', readable: null, state: 'gone', listed: true, told: true, silent: false, notice: null, reading: null },
      ])
    } finally { globalThis.fetch = realFetch }
  })
  test('Discord cannot be asked (no token): the reason is said, and what is listed is still shown', async () => {
    set('director.progress.channels', [ROOM])
    const r = await progressRooms()
    // Said for the list of servers, or for the server whose rooms could not be read.
    expect([r.error, ...r.servers.map(s => s.error)].join(' ')).toContain('Bot Token')
    // Nothing could be read, so the listed room is not called deleted (the audit of 2026-11-15, A2).
    expect(r.rooms).toEqual([{ id: ROOM, name: ROOM, category: '', kind: 'text', type: 0, guild: '', readable: null, state: 'unknown', listed: true, told: false, silent: false, notice: null, reading: null }])
  })
  // The use audit of 2026-11-14, finding 34: the app knew why a notice failed and what each reading came to,
  // and kept neither where the page could ask. Both are in the app's own state file now (lib/progress-rooms.ts).
  test('why a room could not be told, and what its last reading came to, reach the page; a room that is not listed shows neither', async () => {
    const FORUM = '200000000000000002'
    const OFF = '200000000000000003'
    const LEFT = '200000000000000004'
    set('director.progress.channels', [ROOM, FORUM])
    writeFileSync(join(LOCAL, 'progress-rooms.json'), JSON.stringify({ v: 1, rooms: { [ROOM]: 1, [OFF]: 1 }, posts: {}, pending: null,
      notice: { [FORUM]: { at: 7, status: 403, error: 'บอตไม่มีสิทธิ์โพสต์ในห้องนี้' }, [ROOM]: { at: 7, status: 403, error: 'ของเก่าก่อนแจ้งได้' }, [LEFT]: { at: 7, status: 404, error: 'ของห้องที่เอาออกแล้ว' }, 'not-a-room': { at: 1, status: 1, error: 'x' } },
      reading: { [ROOM]: { at: 9, messages: 12, posts: 0, error: 'อ่านไม่ได้: Discord ตอบกลับ 500', cut: null }, [OFF]: { at: 9, messages: 3, posts: 0, error: 'x', cut: null }, [FORUM]: { at: 9, messages: 0, posts: 0, error: 'ของก่อนที่ห้องจะถูกแจ้งใหม่', cut: null } } }))
    put(join(STATE, '.env'), 'DISCORD_BOT_TOKEN=made-up-token-for-tests\n')
    globalThis.fetch = (async () => new Response(JSON.stringify([ROOM, FORUM, OFF, LEFT].map((id, i) => ({ id, type: id === FORUM ? 15 : 0, name: `room-${i}`, position: i }))))) as unknown as typeof fetch
    let rows: Record<string, Awaited<ReturnType<typeof progressRooms>>['rooms'][number]>
    try { rows = Object.fromEntries((await progressRooms()).rooms.map(r => [r.id, r])) } finally { globalThis.fetch = realFetch }
    // Told, and its last reading failed: the reading is shown, and no notice (it was told since).
    expect(rows[ROOM]).toMatchObject({ told: true, notice: null, reading: { at: 9, messages: 12, posts: 0, error: 'อ่านไม่ได้: Discord ตอบกลับ 500', cut: null } })
    // Not told: why, and no reading (a room that is not told is not read).
    expect(rows[FORUM]).toMatchObject({ told: false, notice: { at: 7, status: 403, error: 'บอตไม่มีสิทธิ์โพสต์ในห้องนี้' }, reading: null })
    // Not listed: neither, whatever the app still keeps of it (one that was told and read, one that could not be told).
    expect(rows[OFF]).toMatchObject({ listed: false, told: true, notice: null, reading: null })
    expect(rows[LEFT]).toMatchObject({ listed: false, told: false, notice: null, reading: null })
    // The readiness card: one room not told, and one that is told and could not be read. A failed reading kept
    // of the room that is not told is not counted: that room has its own line.
    expect(progressState().setup.rooms).toEqual({ listed: 2, untold: 1, failing: 1 })
    set('director.progress.channels', [OFF])
    expect(progressState().setup.rooms).toEqual({ listed: 1, untold: 0, failing: 1 })
  })
})

describe('where the last round stands', () => {
  test('no memory clone: nothing to show', () => {
    expect(progressState()).toMatchObject({ state: 'no-memory', round: null, problems: [], worker: null, today: null, page: null })
  })
  test('a clone and no round yet: who would do a round, and today\'s count', () => {
    mkdirSync(join(CLONE(), '.git'), { recursive: true })
    writeSettingsFiles(HOME())
    // A new PC: the bot does the round itself (the default, the owner's decision 1 of 2026-11-16).
    expect(progressState()).toMatchObject({ state: 'no-data', round: null, worker: 'inherit', workerName: null, today: { rounds: 0, left: 5 }, page: null })
    set('director.progress.model', 'sonnet')
    writeSettingsFiles(HOME())
    expect(progressState()).toMatchObject({ worker: 'sonnet', workerName: 'Sonnet 5.5' })
    set('director.progress.model', 'inherit')
    writeSettingsFiles(HOME())
    expect(progressState().worker).toBe('inherit')
    // "ตามบอต" takes the worker away even with tools listed (audit of 2026-11-14, M5).
    set('director.progress.tools', ['Read'])
    writeSettingsFiles(HOME())
    expect(progressState().worker).toBe('inherit')
    set('director.progress.model', 'sonnet')
    writeSettingsFiles(HOME())
    expect(progressState().worker).toBe('progress-recorder')
  })
  test('a round that was built, and one whose data was wrong with what is wrong', () => {
    mkdirSync(join(CLONE(), '.git'), { recursive: true })
    put(join(CLONE(), 'notes', 'progress', 'status.json'), example('status'))
    put(join(CLONE(), 'notes', 'progress', 'history.json'), JSON.stringify({ v: 1, rounds: [{ round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: { monster: 0 } }, { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 1 } }] }))
    put(join(CLONE(), 'notes', 'progress', 'cursor.json'), example('cursor'))
    put(join(CLONE(), 'notes', 'INDEX.md'), '- `notes/progress/page.html`: the page, published at https://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp · round 12\n')
    buildReport(HOME())
    expect(progressState()).toMatchObject({ state: 'built', round: 12, problems: [], page: 'https://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp' })
    put(join(CLONE(), 'notes', 'progress', 'history.json'), '{"v":1,"rounds":[]}')
    buildReport(HOME())
    expect(progressState()).toMatchObject({ state: 'not-built', round: 12, problems: ['history.json: ยังไม่มีแถวของรอบที่ 12'] })
    // A report file that is a folder, or a settings file that is not JSON, is shown as nothing known.
    put(join(HOME(), '.claude', 'progress-settings.json'), '{')
    expect(progressState().worker).toBe(null)
    expect(REPORT_FILE).toBe('.claude/progress-report.md')
  })
})

describe('the address of the page', () => {
  test('only an address on claude.ai of the artifact shape is taken from the bot\'s index', () => {
    expect(pageAddress('published at https://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp · round 1')).toBe('https://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp')
    expect(pageAddress('https://claude.ai/code/artifact/5fbea6f3-1c2d-4e5f-8a9b-0c1d2e3f4a5b')).toBe('https://claude.ai/code/artifact/5fbea6f3-1c2d-4e5f-8a9b-0c1d2e3f4a5b')
    for (const bad of [null, '', 'https://evil.example/artifact/B2DEKP1Yr48cq2rR7FByUp', 'https://claude.ai.evil.example/artifact/B2DEKP1Yr48cq2rR7FByUp', 'http://claude.ai/artifact/B2DEKP1Yr48cq2rR7FByUp', 'https://claude.ai/artifact/short', 'javascript:alert(1)']) expect(pageAddress(bad)).toBe(null)
  })
})

describe('ticking a room on the page', () => {
  test('a tick adds it, a second tick takes it off, and the set handed in is not changed', () => {
    const none: ReadonlySet<string> = new Set()
    const one = toggled(none, 'a')
    expect([...one]).toEqual(['a'])
    expect([...none]).toEqual([])
    expect([...toggled(toggled(one, 'b'), 'a')]).toEqual(['b'])
  })
})

// ADR-018 D4, D5: what the page does to the choices it saves with the list.
describe('choosing what a forum gives and whether a room is told, on the page', () => {
  const posts = [{ id: 'p1', tags: ['t1'] }, { id: 'p2', tags: [] }, { id: 'p3', tags: ['t1', 't2'] }]
  test('a mode keeps what was picked, a tag or a post toggles in its own mode, and nothing chosen reads every post', () => {
    expect(readCount(undefined, posts)).toBe(3)
    const tagged = withTag(undefined, 't1')
    expect(tagged).toEqual({ mode: 'tags', tags: ['t1'], posts: [] })
    expect(readCount(tagged, posts)).toBe(2)
    expect(withTag(tagged, 't1').tags).toEqual([])
    const picked = withPost(tagged, 'p2')
    expect(picked).toEqual({ mode: 'posts', tags: ['t1'], posts: ['p2'] })
    expect(readCount(picked, posts)).toBe(1)
    // Back to every post and back again: what was picked is still there.
    expect(withMode(withMode(picked, 'all'), 'posts').posts).toEqual(['p2'])
    expect(readCount(withMode(picked, 'all'), posts)).toBe(3)
    expect(withMode(undefined, 'tags')).toEqual({ ...EVERY_POST, mode: 'tags' })
  })
  test('a text room is told and a forum is not, unless the owner chose otherwise', () => {
    expect([wantsNotice(undefined, false), wantsNotice(undefined, true), wantsNotice(false, false), wantsNotice(true, true)]).toEqual([true, false, false, true])
  })
})

// The readiness card (Fable's audit of 2026-11-14): who can run a round, the rooms not told yet, the advisor,
// tools that have no effect, a round waiting for an answer, and the game version the last round read.
describe('whether a round will work now', () => {
  test('who can run a round: the command and the git group; an Owner with no group is named with what it lacks', () => {
    expect(whoCanRecord(BUILTIN_ROLES, false)).toEqual({ order: ['Admin'], missing: [{ role: 'Owner', groups: ['git.projects'] }, { role: 'Dev', groups: ['git.projects'] }] })
    const dev = { ...BUILTIN_ROLES.dev, groups: ['git.projects' as const] }
    expect(whoCanRecord({ ...BUILTIN_ROLES, dev }, false).order).toEqual(['Admin', 'Dev'])
    // A limited list of tools runs the project's own subagent, which takes the agents group too.
    expect(whoCanRecord({ ...BUILTIN_ROLES, dev }, true).missing).toContainEqual({ role: 'Dev', groups: ['agents'] })
    expect(whoCanRecord({ viewer: BUILTIN_ROLES.viewer }, false)).toEqual({ order: [], missing: [] })
  })
  test('the rooms not told yet, the advisor, and tools that do nothing under "ตามบอต"', () => {
    set('director.progress.channels', [ROOM])
    set('director.progress.model', 'inherit')
    set('director.progress.tools', ['Read'])
    expect(progressState().setup).toMatchObject({ rooms: { listed: 1, untold: 1, failing: 0 }, advisor: 'off', toolsIgnored: true, question: null, commits: {} })
    set('director.progress.model', 'sonnet')
    expect(progressState().setup.toolsIgnored).toBe(false)
  })
  test('a round waiting for an answer, and the commit of each game repository the last round recorded', () => {
    mkdirSync(join(CLONE(), '.git'), { recursive: true })
    put(join(HOME(), '.claude', 'progress-settings.json'), JSON.stringify({ question: { round: 3, asked: '2026-11-14T10:00:00+07:00', expired: true } }))
    put(join(CLONE(), 'notes', 'progress', 'cursor.json'), JSON.stringify({ v: 1, round: 2, rooms: {}, repos: { 'game-test': { commit: '8f609dbabc' }, '../x': { commit: 'abcdef1' }, odd: { commit: 'not hex' } } }))
    expect(progressState().setup).toMatchObject({ question: { round: 3, expired: true }, commits: { 'game-test': '8f609db' }, unfinished: null })
  })
  // The use audit of 2026-11-14, finding 2: "ready" covered the clone and its config only. A round also needs
  // three rules in the bot's own file, and with one missing it stops at its commit after spending its quota.
  test('the rules a round\'s commit needs that the bot\'s own lists do not cover are named, from allow and ask together', () => {
    const file = join(HOME(), '.claude', 'settings.json')
    expect(progressState().setup.rules).toEqual(['Bash(git add:*)', 'Bash(git commit:*)', 'Bash(git push)'])
    // A rule the owner refuses is no rule for the round: only allow and ask are read, as the guard reads them.
    put(file, JSON.stringify({ permissions: { allow: ['Bash(git add:*)'], ask: ['Bash(git commit:*)'], deny: ['Bash(git push)'] } }))
    expect(progressState().setup.rules).toEqual(['Bash(git push)'])
    put(file, JSON.stringify({ permissions: { allow: ['Bash(git add:*)', 'Bash(git push)', 5, null], ask: ['Bash(git commit:*)'] } }))
    expect(progressState().setup.rules).toEqual([])
    put(file, JSON.stringify({ permissions: { allow: 'not a list' } }))
    expect(progressState().setup.rules).toHaveLength(3)
  })
  // The use audit of 2026-11-14, finding 21: the page says in one line that a round is written and not on GitHub.
  test('a round that is written and not on GitHub, as the settings file names it; the paths stay with the bot', () => {
    mkdirSync(join(CLONE(), '.git'), { recursive: true })
    put(join(HOME(), '.claude', 'progress-settings.json'), JSON.stringify({ unfinished: { round: 7, paths: ['notes/progress/status.json'], committed: false } }))
    expect(progressState().setup.unfinished).toEqual({ round: 7, committed: false })
    put(join(HOME(), '.claude', 'progress-settings.json'), JSON.stringify({ unfinished: { round: 7, paths: [], committed: true } }))
    expect(progressState().setup.unfinished).toEqual({ round: 7, committed: true })
    for (const none of [{ unfinished: null }, {}, { unfinished: { round: 'seven' } }]) {
      put(join(HOME(), '.claude', 'progress-settings.json'), JSON.stringify(none))
      expect(progressState().setup.unfinished).toBe(null)
    }
  })
})

// For telling what a pull of the memory means (lib/progress-hooks.ts): whether the clone's commit moved, and
// whether it is the one its origin has. Read from the files of .git, never through git.
describe('the clone\'s commit against its origin', () => {
  const A = 'a'.repeat(40)
  const B = 'b'.repeat(40)
  const dir = (name: string, files: Record<string, string>) => { for (const [f, t] of Object.entries(files)) put(join(ROOT, name, '.git', ...f.split('/')), t); return join(ROOT, name) }
  test('pushed when the branch and origin\'s branch name one commit; not while a commit waits; unknown without either', () => {
    expect(pushedOf(dir('p1', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': A + '\n', 'refs/remotes/origin/main': A + '\n' }))).toBe(true)
    expect(pushedOf(dir('p2', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': B + '\n', 'refs/remotes/origin/main': A + '\n' }))).toBe(false)
    expect(pushedOf(dir('p3', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': B + '\n', 'packed-refs': A + ' refs/remotes/origin/main\n' }))).toBe(false)
    expect(pushedOf(dir('p4', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': A + '\n' }))).toBe(null)
    expect(pushedOf(dir('p5', { HEAD: A + '\n' }))).toBe(null)
    expect(pushedOf(join(ROOT, 'no-such-clone'))).toBe(null)
  })
  test('the whole commit the clone is at, by a ref, by packed-refs, or detached', () => {
    expect(headFull(dir('h1', { HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': A + '\n' }))).toBe(A)
    expect(headFull(dir('h2', { HEAD: 'ref: refs/heads/main\n', 'packed-refs': B + ' refs/heads/main\n' }))).toBe(B)
    expect(headFull(dir('h3', { HEAD: B + '\n' }))).toBe(B)
    expect(headFull(dir('h4', { HEAD: 'ref: refs/heads/../../x\n' }))).toBe(null)
  })
})
