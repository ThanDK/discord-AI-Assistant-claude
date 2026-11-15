// What the app writes beside the bot for /progress-record (lib/progress-files.ts): the settings of a
// round, the report built from the round's data files, and the project's own subagent while tools are
// listed. Against real files in a throwaway workspace; the bot's side is the dry run.
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ROOT, seed } from './setup'
import { applyChanges } from '../../settings-app/lib/settings/service'
import { AGENT_FILE, REPORT_FILE, SETTINGS_FILE, agentFileOf, buildReport, resetTick, settingsFileOf, tick, workerModel, writeSettingsFiles, type ProgressSettingsFile } from '../../settings-app/lib/progress-files'
import { builtRound } from '../../settings-app/lib/progress-report'
import { ROOMS_FILE, roomsText } from '../../settings-app/lib/progress-rooms'
import { writeLedger } from '../../settings-app/lib/asset-ledger'

const STEPS = readFileSync(join(resolve(import.meta.dir, '..', '..'), 'bot', '.claude', 'progress-record.md'), 'utf8').replace(/\r\n/g, '\n')
const example = (kind: string) => new RegExp('```json ' + kind + '\\n([\\s\\S]*?)\\n```').exec(STEPS)![1]
const HOME = () => join(ROOT, 'bot')
const CLONE = () => join(HOME(), 'repos', 'memory')
const note = (rel: string) => join(CLONE(), 'notes', ...rel.split('/'))
const put = (file: string, text: string) => { mkdirSync(resolve(file, '..'), { recursive: true }); writeFileSync(file, text) }
const read = (rel: string) => { try { return readFileSync(join(HOME(), ...rel.split('/')), 'utf8') } catch { return null } }
const config = (extra: Record<string, unknown> = {}) => ({
  $schemaVersion: 6, owners: ['100000000000000001'], workspace: 'bot', model: 'opus',
  workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...extra,
})
const set = (path: string, to: unknown) => applyChanges([{ path, to }], { checkFrom: false, gate: false, local: true, actor: 'test' })
const HISTORY = JSON.stringify({ v: 1, rounds: [{ round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: { monster: 0 } }, { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 1 } }] })
function round(): void {
  put(note('progress/status.json'), example('status'))
  put(note('progress/history.json'), HISTORY)
  put(note('progress/cursor.json'), example('cursor'))
  put(note('progress/stages.json'), example('stages'))
  put(note('assets/assets.json'), example('assets'))
}

beforeEach(() => {
  seed({ config: config() })
  mkdirSync(join(CLONE(), '.git'), { recursive: true })
  mkdirSync(join(HOME(), '.claude'), { recursive: true })
  resetTick()
})

const NOW = Date.parse('2026-11-10T20:00:00+07:00')
const base = { model: 'sonnet', tools: [] as string[], waitHours: 24, roundsPerDay: 5, channels: [] as string[], repos: [] as { folder: string; commit: string | null }[], botModel: 'opus', history: null as string | null, questions: null as string | null, now: NOW }

describe('the model of a round', () => {
  test('what the setting names, never dearer than the bot itself (the guard would refuse it and end the round)', () => {
    expect(workerModel('sonnet', 'opus')).toBe('sonnet')
    expect(workerModel('haiku', 'opus')).toBe('haiku')
    expect(workerModel('opus', 'opus')).toBe('opus')
    expect(workerModel('opus', 'sonnet')).toBe('sonnet')
    expect(workerModel('sonnet', 'haiku')).toBe('haiku')
    expect(workerModel('opus', 'fable')).toBe('opus')
    expect(workerModel('opus', undefined)).toBe('sonnet')
  })
  test('inherit means the bot does the round itself', () => {
    expect(workerModel('inherit', 'opus')).toBe(null)
    expect(settingsFileOf({ ...base, model: 'inherit' }).subagent).toBe(null)
  })
  test('a model: the built-in worker with that model. Tools listed: the project\'s own worker, model in its file', () => {
    expect(settingsFileOf(base).subagent).toEqual({ type: 'general-purpose', model: 'sonnet' })
    expect(settingsFileOf({ ...base, tools: ['Read'] }).subagent).toEqual({ type: 'progress-recorder' })
  })
  // The bot tells people to choose "ตามบอต" when a worker could not run (its steps, step "Lead and worker"):
  // that must take the worker away, tools listed or not (audit of 2026-11-14, M5).
  test('inherit takes the worker away even with tools listed, and the subagent file is not written', () => {
    expect(settingsFileOf({ ...base, model: 'inherit', tools: ['Read'] }).subagent).toBe(null)
    set('director.progress.tools', ['Read'])
    set('director.progress.model', 'inherit')
    writeSettingsFiles(HOME(), NOW)
    expect(JSON.parse(read(SETTINGS_FILE)!).subagent).toBe(null)
    expect(existsSync(join(HOME(), ...AGENT_FILE.split('/')))).toBe(false)
  })
})

describe('today and the waiting question', () => {
  // Rounds are counted on this PC's own calendar day, whatever offset a time was written with.
  const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const at = (t: number) => new Date(t).toISOString().replace(/\.\d{3}Z$/, '+00:00')
  test('rounds recorded today are counted, yesterday\'s are not, and what is left never goes below zero', () => {
    const history = JSON.stringify({ v: 1, rounds: [{ round: 1, at: at(NOW - 26 * 3_600_000) }, { round: 2, at: at(NOW - 60_000) }, { round: 3, at: at(NOW - 1000) }] })
    const f = settingsFileOf({ ...base, history, roundsPerDay: 2 })
    expect(f.today).toEqual({ date: day(NOW), rounds: day(NOW - 60_000) === day(NOW) ? 2 : 1, left: day(NOW - 60_000) === day(NOW) ? 0 : 1 })
    expect(settingsFileOf({ ...base, history, roundsPerDay: 1 }).today.left).toBe(0)
  })
  test('a history that cannot be read counts nothing', () => {
    expect(settingsFileOf({ ...base, history: '{' }).today.rounds).toBe(0)
    expect(settingsFileOf({ ...base, history: '{"rounds":[{"at":5},{"at":"not a time"},null]}' }).today.rounds).toBe(0)
  })
  test('no question waits when the file is missing or empty', () => {
    expect(settingsFileOf(base).question).toBe(null)
    expect(settingsFileOf({ ...base, questions: ' \n' }).question).toBe(null)
  })
  test('a question waits; it has waited too long only after the hours the setting gives', () => {
    const q = (hoursAgo: number) => `round: 13\nasked: ${at(NOW - hoursAgo * 3_600_000)}\nwhere: discord:1/2\n\nข้อ 1`
    expect(settingsFileOf({ ...base, questions: q(23) }).question).toEqual({ round: 13, asked: at(NOW - 23 * 3_600_000), expired: false })
    expect(settingsFileOf({ ...base, questions: q(25) }).question?.expired).toBe(true)
    expect(settingsFileOf({ ...base, questions: q(25), waitHours: 48 }).question?.expired).toBe(false)
    expect(settingsFileOf({ ...base, questions: q(2), waitHours: 1 }).question?.expired).toBe(true)
  })
  test('a question file with no time that can be read waits and never expires by itself', () => {
    expect(settingsFileOf({ ...base, questions: 'ถามอะไรสักอย่าง' }).question).toEqual({ round: null, asked: null, expired: false })
    expect(settingsFileOf({ ...base, questions: 'round: 3\nasked: เมื่อวาน' }).question).toEqual({ round: 3, asked: null, expired: false })
  })
})

describe('the settings file in the bot\'s folder', () => {
  test('it carries the settings as saved, and is written again when one changes', () => {
    writeSettingsFiles(HOME(), NOW)
    const f = JSON.parse(read(SETTINGS_FILE)!) as ProgressSettingsFile
    expect(f).toMatchObject({ v: 1, subagent: { type: 'general-purpose', model: 'sonnet' }, waitHours: 24, roundsPerDay: 5, report: true, rooms: 0, repos: [], question: null })
    set('director.progress.model', 'haiku')
    set('director.progress.waitHours', 48)
    set('director.progress.roundsPerDay', 2)
    set('director.gameRepos', ['NEJGameStudio/Prototype_Game'])
    set('director.progress.channels', ['200000000000000001', '200000000000000002'])
    writeSettingsFiles(HOME(), NOW)
    expect(JSON.parse(read(SETTINGS_FILE)!)).toMatchObject({ subagent: { type: 'general-purpose', model: 'haiku' }, waitHours: 48, roundsPerDay: 2, rooms: 2, repos: [{ folder: 'prototype-game', commit: null }] })
  })
  // The round's effort (the owner, 2026-11-14): a worker on another model than the bot's does not get the
  // bot's level (Claude Code docs, sub-agents "Choose an effort level"), so the setting names one.
  test('the effort of a round: named for the worker when the owner set one, left out otherwise', () => {
    expect(settingsFileOf({ ...base, model: 'sonnet' }).subagent).toEqual({ type: 'general-purpose', model: 'sonnet' })
    expect(settingsFileOf({ ...base, model: 'sonnet', effort: 'high' }).subagent).toEqual({ type: 'general-purpose', model: 'sonnet', effort: 'high' })
    expect(settingsFileOf({ ...base, model: 'sonnet', effort: 'inherit' }).subagent).toEqual({ type: 'general-purpose', model: 'sonnet' })
    // The bot doing the round itself has no worker to give a level to.
    expect(settingsFileOf({ ...base, model: 'inherit', effort: 'high' }).subagent).toBe(null)
    // The project's own subagent carries it in its file: the call names no level.
    expect(settingsFileOf({ ...base, model: 'sonnet', tools: ['Read'], effort: 'high' }).subagent).toEqual({ type: 'progress-recorder' })
    expect(agentFileOf({ tools: ['Read'], model: 'sonnet', botModel: 'opus', effort: 'high' })).toContain('\neffort: high\n')
    expect(agentFileOf({ tools: ['Read'], model: 'sonnet', botModel: 'opus', effort: 'inherit' })).not.toContain('effort:')
    expect(agentFileOf({ tools: ['Read'], model: 'sonnet', botModel: 'opus' })).not.toContain('effort:')
  })
  // ADR-015 and the audit of 2026-11-14 (M1): where the summary of the game repositories is, how many
  // pictures a round may open, and when the app wrote the file, so that the file of an app that has
  // stopped is not taken for the settings of today.
  test('it names the summary, the pictures a round may open, and when it was written', () => {
    set('director.progress.assetViews', 7)
    writeSettingsFiles(HOME(), NOW)
    expect(JSON.parse(read(SETTINGS_FILE)!)).toMatchObject({ summary: '.claude/progress-repos.md', assetViews: 7, writtenAt: new Date(NOW).toISOString().replace(/\.\d{3}Z$/, '+00:00') })
  })
  test('the bot on a cheaper model than the setting: the file names the bot\'s model', () => {
    seed({ config: config({ model: 'haiku' }) })
    mkdirSync(join(HOME(), '.claude'), { recursive: true })
    writeSettingsFiles(HOME(), NOW)
    expect(JSON.parse(read(SETTINGS_FILE)!).subagent).toEqual({ type: 'general-purpose', model: 'haiku' })
  })
  test('tools listed: the subagent file is written, and says a restart is needed; cleared: the file goes', () => {
    expect(writeSettingsFiles(HOME(), NOW)).toBe(false)
    expect(existsSync(join(HOME(), ...AGENT_FILE.split('/')))).toBe(false)
    set('director.progress.tools', ['Read', 'Write', 'mcp__plugin_discord_discord__*'])
    expect(writeSettingsFiles(HOME(), NOW)).toBe(true)
    const text = read(AGENT_FILE)!
    expect(text.startsWith('---\nname: progress-recorder\n')).toBe(true)
    expect(text).toContain('\nmodel: sonnet\n')
    expect(text).toContain('\ntools: Read, Write, mcp__plugin_discord_discord__*\n')
    expect(JSON.parse(read(SETTINGS_FILE)!).subagent).toEqual({ type: 'progress-recorder' })
    expect(writeSettingsFiles(HOME(), NOW)).toBe(false)
    set('director.progress.tools', [])
    expect(writeSettingsFiles(HOME(), NOW)).toBe(true)
    expect(existsSync(join(HOME(), ...AGENT_FILE.split('/')))).toBe(false)
  })
  test('a subagent file of that name the owner made by hand is left alone', () => {
    put(join(HOME(), ...AGENT_FILE.split('/')), '---\nname: progress-recorder\n---\nของ owner เอง\n')
    writeSettingsFiles(HOME(), NOW)
    expect(read(AGENT_FILE)).toContain('ของ owner เอง')
  })
  test('the subagent file names inherit when the setting is inherit', () => {
    expect(agentFileOf({ tools: ['Read'], model: 'inherit', botModel: 'opus' })).toContain('\nmodel: inherit\n')
  })
  test('a tool name that is not a tool name is refused by the setting itself', () => {
    for (const bad of ['read', 'Read, Write', 'Bash(git push)', 'mcp__', 'mcp__x__* ', '../x', 'Read\nmodel: fable']) expect(() => set('director.progress.tools', [bad])).toThrow()
    expect(() => set('director.progress.tools', ['Read', 'Read'])).toThrow()
    for (const ok of ['Read', 'WebSearch', 'mcp__plugin_discord_discord__fetch_messages', 'mcp__github__*']) expect(() => set('director.progress.tools', [ok])).not.toThrow()
  })
})

describe('the report of a round', () => {
  test('no status.json: nothing is built and nothing is written', () => {
    expect(buildReport(HOME())).toEqual({ state: 'no-data' })
    expect(read(REPORT_FILE)).toBe(null)
  })
  test('a round written to the end: the summary, STATUS.md and page.html are built from it', () => {
    round()
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
    const report = read(REPORT_FILE)!
    expect(report.startsWith('round: 12\nstate: built\n---\n**บันทึกความคืบหน้า รอบที่ 12** · 10 พ.ย. 2026\n')).toBe(true)
    expect(report).toContain('ฉบับลึก (ทุกข้อพร้อมที่มา และส่วนของ coder): https://github.com/ThanDK/memory/blob/main/notes/progress/STATUS.md')
    expect(builtRound(readFileSync(note('progress/STATUS.md'), 'utf8'))).toBe(12)
    expect(readFileSync(note('progress/page.html'), 'utf8')).toContain('<title>ความคืบหน้าของเกม</title>')
  })
  test('a data file that is not the shape: the report names the field, and the old STATUS.md is not touched', () => {
    round()
    put(note('progress/STATUS.md'), 'ของรอบก่อน')
    const s = JSON.parse(example('status'))
    s.stage.index = 9
    delete s.next
    put(note('progress/status.json'), JSON.stringify(s))
    const b = buildReport(HOME())
    expect(b.state).toBe('not-built')
    const report = read(REPORT_FILE)!
    expect(report.startsWith('round: 12\nstate: not built\nproblems:\n')).toBe(true)
    expect(report).toContain('- status.json: stage.index: ต้องไม่เกินจำนวนขั้นทั้งหมด (of)')
    expect(report).toMatch(/- status\.json: next: /)
    expect(report.trimEnd().endsWith('---')).toBe(true)
    expect(readFileSync(note('progress/STATUS.md'), 'utf8')).toBe('ของรอบก่อน')
  })
  test('the files of one round must agree: no row in the history, or a cursor of another round, is said', () => {
    round()
    put(note('progress/history.json'), JSON.stringify({ v: 1, rounds: [{ round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: {} }] }))
    put(note('progress/cursor.json'), example('cursor').replace('"round": 12', '"round": 11'))
    const b = buildReport(HOME())
    expect(b).toMatchObject({ state: 'not-built', round: 12 })
    if (b.state === 'not-built') expect(b.problems).toEqual(['history.json: ยังไม่มีแถวของรอบที่ 12', 'cursor.json: round เป็น 11 แต่ status.json เป็นรอบที่ 12'])
  })
  test('a folder where STATUS.md should be is not written over, and the report says so', () => {
    round()
    mkdirSync(note('progress/STATUS.md'), { recursive: true })
    const b = buildReport(HOME())
    expect(b.state).toBe('not-built')
    expect(read(REPORT_FILE)).toContain('ไม่ใช่ไฟล์ธรรมดา')
  })
  // A file over the limit is not read, and is said (audit D6): taken for missing, the bot would not know why.
  test('a status.json over the size limit is not read, and the report says it is too big', () => {
    round()
    put(note('progress/status.json'), ' '.repeat(600 * 1024))
    expect(buildReport(HOME())).toEqual({ state: 'not-built', round: null, problems: ['status.json: ใหญ่เกิน 512 KB แอปจึงไม่อ่าน: ย่อรายการ (เช่นรวม asset ที่เป็นชุดเดียวกันเป็นชิ้นเดียว)'] })
  })
  test('an assets.json over the size limit is said, not taken for a round with no assets file', () => {
    round()
    put(note('assets/assets.json'), ' '.repeat(600 * 1024))
    expect(buildReport(HOME())).toEqual({ state: 'not-built', round: 12, problems: ['assets.json: ใหญ่เกิน 512 KB แอปจึงไม่อ่าน: ย่อรายการ (เช่นรวม asset ที่เป็นชุดเดียวกันเป็นชิ้นเดียว)'] })
  })
  // The count of messages in the summary's head (the dry run of 2026-11-14 wrote 19 where 7 were new).
  test('a round with no tally of messages by room is not built; one the app built before that rule stays built', () => {
    round()
    const s = JSON.parse(example('status'))
    delete s.read.byRoom
    put(note('progress/status.json'), JSON.stringify(s))
    const fresh = buildReport(HOME())
    expect(fresh.state).toBe('not-built')
    if (fresh.state === 'not-built') expect(fresh.problems[0]).toStartWith('status.json: read.byRoom ยังไม่มี')
    // The same files in a clone whose STATUS.md the app built for this very round, under the rules of that day.
    put(note('progress/status.json'), example('status'))
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
    put(note('progress/status.json'), JSON.stringify(s))
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
  })
  test('a room the app read itself is counted as its own file has it, when the round names that reading', () => {
    round()
    const msg = (id: string) => ({ id, at: '2026-11-10T13:00:00+00:00', who: 'C', whoId: '100000000000000003', bot: false, text: 'x', files: [] })
    put(join(HOME(), ...ROOMS_FILE.split('/')), roomsText([{ id: '200000000000000002', name: 'share-zone', kind: 'forum', after: null, last: { id: '300000000000000019', at: '2026-11-10T13:40:00+00:00' }, messages: [], cut: null, error: null, posts: [{ id: '400000000000000001', name: 'ตัวละคร', messages: [msg('300000000000000018'), msg('300000000000000019')] }] }], '2026-11-10T13:50:00+00:00', [], 'r-test1'))
    const cursor = JSON.parse(example('cursor'))
    put(note('progress/cursor.json'), JSON.stringify({ ...cursor, roomsRead: 'r-test1' }))
    const b = buildReport(HOME())
    expect(b).toMatchObject({ state: 'not-built', round: 12 })
    if (b.state === 'not-built') expect(b.problems).toEqual(['status.json: read.byRoom.200000000000000002 เป็น 40 แต่ไฟล์ห้องที่แอปอ่านมี 2 ข้อความ'])
    // Another reading than the one the round names says nothing about this round.
    put(note('progress/cursor.json'), JSON.stringify({ ...cursor, roomsRead: 'r-other' }))
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
  })
  // The use audit of 2026-11-14: "done" was checked against the ledger in the memory, which the bot can write.
  test('an asset is done only by the app\'s own ledger: the copy in the memory, which the bot can write, is not asked', () => {
    round()
    set('director.gameRepos', ['acme/game'])
    const seen = { commit: '0a1b2c3', at: '2026-11-10T13:00:00+00:00' }
    const entry = { sha: 'a'.repeat(40), size: 2_000_000, image: null, first: seen, changed: seen }
    // The app never saw slime.png, and the memory's copy says it did.
    writeLedger({ v: 1, repos: { game: { repo: 'acme/game', commit: '0a1b2c3', at: seen.at, files: { 'assets/monsters/other.png': entry } } } })
    put(note('assets/ledger.json'), JSON.stringify({ v: 1, repos: { game: { repo: 'acme/game', commit: '0a1b2c3', at: seen.at, files: { 'assets/monsters/slime.png': entry } } } }))
    const refused = buildReport(HOME())
    expect(refused).toMatchObject({ state: 'not-built', round: 12 })
    if (refused.state === 'not-built') expect(refused.problems).toEqual(['assets.json: items.0 (monster-slime) state เป็น done แต่ไฟล์ assets/monsters/slime.png ไม่มีใน repo game รุ่นที่อ่าน: ใช้ wip หรือ planned'])
    // With the file in the app's own ledger (of a size over a million bytes), the round is built.
    writeLedger({ v: 1, repos: { game: { repo: 'acme/game', commit: '0a1b2c3', at: seen.at, files: { 'assets/monsters/slime.png': entry } } } })
    expect(buildReport(HOME())).toEqual({ state: 'built', round: 12 })
    // A repository listed that the app has never read: nothing from it can be done yet.
    writeLedger({ v: 1, repos: {} })
    const none = buildReport(HOME())
    if (none.state === 'not-built') expect(none.problems).toEqual(['assets.json: items.0 (monster-slime) อ้าง repo game ซึ่งไม่มีในทะเบียน asset'])
    expect(none.state).toBe('not-built')
  })
  test('numbers that disagree between the files are a problem of the round', () => {
    round()
    const s = JSON.parse(example('status'))
    s.assets[0].delta = 5
    put(note('progress/status.json'), JSON.stringify(s))
    const b = buildReport(HOME())
    expect(b).toMatchObject({ state: 'not-built', round: 12 })
    if (b.state === 'not-built') expect(b.problems).toEqual(['status.json: assets.0.delta (monster) เป็น 5 แต่ควรเป็น 1 (1 ลบ 0 ของรอบที่ 11)'])
  })
})

describe('the once-a-second look', () => {
  const touch = (file: string, text: string) => { put(file, text); const t = new Date(Date.now() + Math.floor(Math.random() * 1e6) + 5000); utimesSync(file, t, t) }
  // What lib/progress-hooks.ts is told, so that it can tell an order from a round at work and from a commit
  // (the use audit of 2026-11-14, findings 3, 9): each sign on its own, from real files.
  test('a pull, a data file written, a commit with no pull: each is told as what it is', () => {
    round()
    const seen: string[] = []
    const hooks = { onPull: () => seen.push('pull'), onData: () => seen.push('data'), onCommit: () => seen.push('commit'), onBuilt: () => seen.push('built') }
    const git = (file: string) => join(CLONE(), '.git', ...file.split('/'))
    put(git('HEAD'), 'ref: refs/heads/main\n')
    put(git('refs/heads/main'), 'a'.repeat(40) + '\n')
    tick(hooks, NOW)
    expect(seen).toEqual([])
    // Two pulls with nothing written between them are two pulls: the second is an order sent again.
    touch(git('FETCH_HEAD'), 'one')
    tick(hooks, NOW + 1000)
    touch(git('FETCH_HEAD'), 'two')
    tick(hooks, NOW + 2000)
    expect(seen).toEqual(['pull', 'pull'])
    // The questions file counts as the round at work, as a data file does.
    touch(note('progress/questions.md'), 'round: 13\n')
    tick(hooks, NOW + 3000)
    expect(seen).toEqual(['pull', 'pull', 'data'])
    // The clone's commit moved and nothing was pulled: the bot committed.
    put(git('refs/heads/main'), 'b'.repeat(40) + '\n')
    tick(hooks, NOW + 4000)
    expect(seen).toEqual(['pull', 'pull', 'data', 'commit'])
    // A pull that moves the commit is a pull, not a commit of the bot's.
    put(git('refs/heads/main'), 'c'.repeat(40) + '\n')
    touch(git('FETCH_HEAD'), 'three')
    tick(hooks, NOW + 5000)
    expect(seen).toEqual(['pull', 'pull', 'data', 'commit', 'pull'])
  })
  test('the first look builds what is there; later looks build only when a data file changed', () => {
    round()
    const built: number[] = []
    tick({ onBuilt: (_h, r) => built.push(r) }, NOW)
    expect(read(REPORT_FILE)).toContain('state: built')
    expect(read(SETTINGS_FILE)).not.toBe(null)
    // The first look is of an old round: nothing was just recorded.
    expect(built).toEqual([])
    rmSync(join(HOME(), ...REPORT_FILE.split('/')))
    tick({ onBuilt: (_h, r) => built.push(r) }, NOW + 1000)
    expect(read(REPORT_FILE)).toBe(null)
    // Round 13 has the same monster as round 12, so its difference is 0.
    touch(note('progress/status.json'), example('status').replace('"round": 12', '"round": 13').replace('-0012.md', '-0013.md').replace('"delta": 1', '"delta": 0'))
    tick({ onBuilt: (_h, r) => built.push(r) }, NOW + 2000)
    expect(read(REPORT_FILE)).toContain('state: not built')
    expect(built).toEqual([])
    touch(note('progress/history.json'), JSON.stringify({ v: 1, rounds: [...JSON.parse(HISTORY).rounds, { round: 13, at: '2026-11-11T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 1 } }] }))
    touch(note('progress/cursor.json'), example('cursor').replace('"round": 12', '"round": 13'))
    tick({ onBuilt: (_h, r) => built.push(r) }, NOW + 3000)
    expect(read(REPORT_FILE)).toContain('round: 13\nstate: built')
    expect(built).toEqual([13])
  })
  // The bot writes assets.json first. For that moment the files still agree on the round before, and
  // that is no round recorded: what was read for the new round must not be counted as read yet.
  test('the first file of a new round does not count as a round recorded', () => {
    round()
    const built: number[] = []
    tick({ onBuilt: (_h, r) => built.push(r) }, NOW)
    touch(note('assets/assets.json'), example('assets'))
    tick({ onBuilt: (_h, r) => built.push(r) }, NOW + 1000)
    expect(read(REPORT_FILE)).toContain('round: 12\nstate: built')
    expect(built).toEqual([])
  })
  test('the bot\'s pull of the memory is told once, when FETCH_HEAD changes', () => {
    const pulls: string[] = []
    tick({ onPull: h => pulls.push(h) }, NOW)
    expect(pulls).toEqual([])
    touch(join(CLONE(), '.git', 'FETCH_HEAD'), 'x')
    tick({ onPull: h => pulls.push(h) }, NOW + 1000)
    tick({ onPull: h => pulls.push(h) }, NOW + 2000)
    expect(pulls).toEqual([HOME()])
  })
  test('a question that starts to wait, and the turn of a minute, write the settings file again', () => {
    tick({}, NOW)
    expect(JSON.parse(read(SETTINGS_FILE)!).question).toBe(null)
    touch(note('progress/questions.md'), 'round: 1\nasked: 2026-11-10T19:00:00+07:00\n')
    tick({}, NOW + 1000)
    expect(JSON.parse(read(SETTINGS_FILE)!).question).toMatchObject({ round: 1, expired: false })
    const minutes: number[] = []
    tick({ onMinute: (_h, n) => minutes.push(n) }, NOW + 2000)
    tick({ onMinute: (_h, n) => minutes.push(n) }, NOW + 25 * 3_600_000)
    expect(minutes).toEqual([NOW + 25 * 3_600_000])
    expect(JSON.parse(read(SETTINGS_FILE)!).question.expired).toBe(true)
  })
  // It runs on a timer, and an error out of a timer ends the app (review of 2026-11-11, finding 1).
  test('a bot.config.json that cannot be read for a moment does not throw out of the look, and the next look works again', () => {
    round()
    const file = join(ROOT, 'bot.config.json')
    const good = readFileSync(file, 'utf8')
    writeFileSync(file, '{ broken')
    expect(() => tick({}, NOW)).not.toThrow()
    expect(read(REPORT_FILE)).toBe(null)
    writeFileSync(file, good)
    expect(() => tick({}, NOW + 1000)).not.toThrow()
    expect(read(REPORT_FILE)).toContain('state: built')
  })
  test('a hook that throws does not throw out of the look either', () => {
    round()
    tick({}, NOW)
    touch(join(CLONE(), '.git', 'FETCH_HEAD'), 'x')
    expect(() => tick({ onPull: () => { throw new Error('no') } }, NOW + 1000)).not.toThrow()
  })
  test('no memory clone in the workspace: nothing is looked at and nothing written', () => {
    rmSync(CLONE(), { recursive: true, force: true })
    tick({}, NOW)
    expect(read(SETTINGS_FILE)).toBe(null)
  })
})
