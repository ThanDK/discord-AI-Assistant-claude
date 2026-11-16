// W2 (ROADMAP 1.4): the workspace in use, the switch state machine (journal, quiet notices,
// rollback, single flight, hourly limit, interrupted operations), the move out of the repo, the
// resume choice and the transcript reader it uses. The bot is a fake executor: nothing here
// starts a process. Runs on the throwaway data folder of setup.ts (safe mode).
import './setup'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL, ROOT, seed } from './setup'
import {
  QUIET_FILE, WORKSPACES_ROOT, botDir, discordClientId, guardPolicyFile, lockdownState, quietActive, readConfig, workspaceProfiles,
} from '../../settings-app/lib/store'
import { writeJson } from '../../settings-app/lib/infra/json-file'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { createWorkspace } from '../../settings-app/lib/workspaces'
import {
  JOURNAL_FILE, LAUNCH_FILE, LIMIT_PER_HOUR, botctlStatus, dryRunExecutor, manual, realExecutor, recoverJournal, requestMove, requestSwitch, resolveInterrupted,
  resumeCandidate, timing, useExecutor, type BotState, type Executor,
} from '../../settings-app/lib/botctl'
import { lastTurn, latestTranscript, projectDirOf, projectsDir } from '../../settings-app/lib/transcripts'
import { useStandIn } from './stand-in'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const OWNER = '100000000000000001'
function fresh(extra: Record<string, unknown> = {}) {
  seed({
    config: { $schemaVersion: 5, owners: [OWNER], workspace: 'bot', workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...extra },
    roles: { users: {} },
  })
  writeFileSync(join(ROOT, 'bot', 'CLAUDE.md'), '# Coordinator\n')
  writeJson(join(ROOT, 'bot', '.claude', 'settings.json'), { permissions: { allow: [], ask: [], deny: [] } })
}

// A bot that only records what it was asked, and what the quiet window said at that moment.
type Call = { what: 'stop' | 'start'; quiet: boolean; active: string; stopQuiet?: boolean; launch?: any }
function fakeBot(o: { running?: boolean; failStart?: string[]; failStop?: boolean; neverUp?: boolean } = {}) {
  const calls: Call[] = []
  let running = o.running ?? false
  const exec: Executor = {
    name: 'fake',
    async stop(quiet) {
      calls.push({ what: 'stop', quiet: quietActive(), active: workspaceProfiles().active, stopQuiet: quiet })
      if (o.failStop) throw new Error('stop failed')
      running = false
    },
    async start() {
      const active = workspaceProfiles().active
      calls.push({ what: 'start', quiet: quietActive(), active, launch: existsSync(LAUNCH_FILE) ? JSON.parse(readFileSync(LAUNCH_FILE, 'utf8')) : null })
      if ((o.failStart ?? []).includes(active)) throw new Error(`start failed in ${active}`)
      running = true
    },
    async state(): Promise<BotState> { return { running, serverUp: running && !o.neverUp } },
  }
  useExecutor(exec)
  return { calls, isRunning: () => running }
}

async function settled() {
  for (let i = 0; i < 500 && botctlStatus().busy; i++) await Bun.sleep(5)
  expect(botctlStatus().busy).toBe(false)
  return botctlStatus().current!
}
const stepsOf = (op: { steps: { step: string }[] }) => op.steps.map(s => s.step)
const status = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as HttpError).status } return 200 }

beforeEach(() => { timing.pollMs = 5; timing.verifyMs = 200; timing.idleMs = 20_000 })
afterEach(async () => { for (let i = 0; i < 500 && botctlStatus().busy; i++) await Bun.sleep(5) })

describe('the workspace in use', () => {
  test('activeWorkspace decides when it names a valid workspace; otherwise the legacy folder', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    expect(workspaceProfiles().active).toBe('coordinator')
    writeJson(join(ROOT, 'bot.config.json'), { ...readConfig(), activeWorkspace: 'art' })
    expect(workspaceProfiles().active).toBe('art')
    expect(botDir()).toBe(join(WORKSPACES_ROOT, 'art'))
    // A home outside the rule (here a hand edit) is never used: back to the legacy folder.
    const cfg = readConfig() as any
    writeJson(join(ROOT, 'bot.config.json'), { ...cfg, workspaces: { ...cfg.workspaces, art: { ...cfg.workspaces.art, home: 'C:\\Windows' } } })
    expect(workspaceProfiles().active).toBe('coordinator')
    expect(botDir()).toBe(join(ROOT, 'bot'))
    // Unknown id, or not a string: the legacy folder too.
    writeJson(join(ROOT, 'bot.config.json'), { ...cfg, activeWorkspace: 'nope' })
    expect(workspaceProfiles().active).toBe('coordinator')
    writeJson(join(ROOT, 'bot.config.json'), { ...cfg, activeWorkspace: 5 })
    expect(workspaceProfiles().active).toBe('coordinator')
  })

  test('a relative home is not valid, even when it names the right folder', () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const cfg = readConfig() as any
    writeJson(join(ROOT, 'bot.config.json'), { ...cfg, activeWorkspace: 'art', workspaces: { ...cfg.workspaces, art: { ...cfg.workspaces.art, home: 'workspaces\\art' } } })
    expect(workspaceProfiles().profiles.art.valid).toBe(false)
    expect(workspaceProfiles().active).toBe('coordinator')
  })
})

describe('switch', () => {
  test('bot running: quiet stop, flip, files, launch, start, verify, in that order', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const bot = fakeBot({ running: true })
    const op = await requestSwitch('art', { resume: 'fresh' }, OWNER)
    expect(op.state).toBe('running')
    const done = await settled()
    expect(done.state).toBe('done')
    expect(stepsOf(done)).toEqual(['stop', 'flip', 'generate', 'launch', 'start', 'verify'])
    expect(done.wasRunning).toBe(true)
    expect(workspaceProfiles().active).toBe('art')
    expect(readConfig().activeWorkspace).toBe('art')
    // The legacy key keeps the repo folder: only a home in the repo goes there.
    expect(readConfig().workspace).toBe('bot')
    expect(bot.calls.map(c => c.what)).toEqual(['stop', 'start'])
    expect(bot.calls.every(c => c.quiet)).toBe(true)
    expect(bot.calls[0].stopQuiet).toBe(true)
    expect(bot.calls[1].active).toBe('art')
    expect(bot.calls[1].launch).toMatchObject({ v: 1, workspace: 'art', resume: null })
    // Quiet outlives the switch by a short grace only (the new session's notice can come after
    // the check that saw it up); the target's files were regenerated for it.
    const q = JSON.parse(readFileSync(QUIET_FILE, 'utf8'))
    expect(q.op).toBe(op.id)
    expect(q.until - Date.now()).toBeLessThanOrEqual(60_000)
    expect(quietActive()).toBe(true)
    expect(quietActive(Date.now() + 60_001)).toBe(false)
    const s = JSON.parse(readFileSync(join(WORKSPACES_ROOT, 'art', '.claude', 'settings.json'), 'utf8'))
    expect(JSON.stringify(s.hooks.PreToolUse)).toContain('/.local/workspaces/art/guard.json')
    expect(JSON.parse(readFileSync(guardPolicyFile('art'), 'utf8')).home.toLowerCase()).toBe(join(WORKSPACES_ROOT, 'art').toLowerCase())
    expect(existsSync(join(WORKSPACES_ROOT, 'art', 'roles.json'))).toBe(true)
  })

  test('bot off: flip and files only, nothing started', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const bot = fakeBot({ running: false })
    await requestSwitch('art', {}, OWNER)
    const done = await settled()
    expect(done.state).toBe('done')
    expect(stepsOf(done)).toEqual(['flip', 'generate'])
    expect(bot.calls).toEqual([])
    expect(workspaceProfiles().active).toBe('art')
    // Nothing was stopped, so nothing was made quiet.
    expect(existsSync(QUIET_FILE)).toBe(false)
  })

  test('a start that fails goes back to the workspace it came from', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const bot = fakeBot({ running: true, failStart: ['art'] })
    await requestSwitch('art', {}, OWNER)
    const done = await settled()
    expect(done.state).toBe('rolled-back')
    expect(done.error).toContain('start failed in art')
    expect(stepsOf(done)).toEqual(['stop', 'flip', 'generate', 'launch', 'start', 'rollback-stop', 'rollback-flip', 'rollback-generate', 'rollback-launch', 'rollback-start', 'rollback-verify'])
    expect(workspaceProfiles().active).toBe('coordinator')
    expect(bot.isRunning()).toBe(true)
    expect(bot.calls.at(-1)).toMatchObject({ what: 'start', active: 'coordinator', quiet: true })
    expect(quietActive(Date.now() + 60_001)).toBe(false)
  })

  test('a bot whose Discord server never comes up is stopped and the switch goes back', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    fakeBot({ running: true, neverUp: true })
    await requestSwitch('art', {}, OWNER)
    const done = await settled()
    // The way back cannot verify either: then it is a failure for an owner to look at.
    expect(done.state).toBe('failed')
    expect(done.error).toContain('Discord server')
    expect(workspaceProfiles().active).toBe('coordinator')
    expect(botctlStatus().busy).toBe(false)
  })

  test('a stop that fails changes nothing and keeps the bot where it was', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    fakeBot({ running: true, failStop: true })
    await requestSwitch('art', {}, OWNER)
    const done = await settled()
    expect(done.state).toBe('rolled-back')
    expect(stepsOf(done)).toEqual(['stop', 'rollback-launch', 'rollback-start', 'rollback-verify'])
    expect(workspaceProfiles().active).toBe('coordinator')
  })

  test('refused: the workspace in use, an unknown one, a broken one', async () => {
    fresh()
    fakeBot()
    expect(await status(requestSwitch('coordinator', {}, OWNER))).toBe(409)
    expect(await status(requestSwitch('nope', {}, OWNER))).toBe(404)
    expect(await status(requestSwitch('current', {}, OWNER))).toBe(404)
    createWorkspace({ id: 'art', template: 'blank' })
    writeFileSync(join(WORKSPACES_ROOT, 'art', 'CLAUDE.md'), '')
    const cfg = readConfig() as any
    writeJson(join(ROOT, 'bot.config.json'), { ...cfg, workspaces: { ...cfg.workspaces, art: { ...cfg.workspaces.art, home: 'D:\\elsewhere' } } })
    expect(await status(requestSwitch('art', {}, OWNER))).toBe(409)
  })

  test('one at a time', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    createWorkspace({ id: 'music', template: 'blank' })
    timing.verifyMs = 300
    fakeBot({ running: true, neverUp: true })
    await requestSwitch('art', {}, OWNER)
    expect(await status(requestSwitch('music', {}, OWNER))).toBe(409)
    await settled()
  })

  test(`at most ${LIMIT_PER_HOUR} switches an hour`, async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    fakeBot()
    const now = Date.now()
    writeJson(JOURNAL_FILE, { v: 1, current: null, recent: [], limited: Array.from({ length: LIMIT_PER_HOUR }, (_, i) => now - i * 60_000) })
    expect(await status(requestSwitch('art', {}, OWNER))).toBe(429)
    // Older than an hour no longer counts.
    writeJson(JOURNAL_FILE, { v: 1, current: null, recent: [], limited: Array.from({ length: LIMIT_PER_HOUR }, () => now - 3_700_000) })
    await requestSwitch('art', {}, OWNER)
    expect((await settled()).state).toBe('done')
    expect(botctlStatus().limit.used).toBe(1)
  })

  test('a bot that used a tool a moment ago needs force', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    fakeBot({ running: true })
    mkdirSync(join(ROOT, 'logs'), { recursive: true })
    writeFileSync(join(ROOT, 'logs', 'audit-2026-11-04.jsonl'), '{}\n')
    let err: HttpError | null = null
    try { await requestSwitch('art', {}, OWNER) } catch (e) { err = e as HttpError }
    expect(err?.status).toBe(409)
    expect(err?.extra).toMatchObject({ busy: true })
    await requestSwitch('art', { force: true }, OWNER)
    expect((await settled()).state).toBe('done')
  })
})

// Safe mode refuses the real scripts (lib/script.ts), so nothing is started here and each operation
// ends at the first one. The script's own check is in tests/tools/guard-check.test.ts.
describe("the owner's own start, stop and restart", () => {
  test('a start writes the bot\'s files first: a guard hook taken out of settings.json comes back', async () => {
    fresh()
    expect(lockdownState().guardHook).toBe(false)
    expect(await status(manual('start', 'owner'))).toBe(409)
    expect(lockdownState().guardHook).toBe(true)
    expect(stepsOf(botctlStatus().recent[0]!)).toEqual(['generate', 'guard-check'])
  })
  test('a restart writes them and asks the guard check before it stops the bot', async () => {
    fresh()
    expect(await status(manual('restart', 'owner'))).toBe(409)
    expect(lockdownState().guardHook).toBe(true)
    expect(stepsOf(botctlStatus().recent[0]!)).toEqual(['generate', 'guard-check'])
  })
  test('a lockdown that cannot be completed never reaches the stop', async () => {
    fresh()
    // A folder where settings.local.json should be: the lockdown cannot be written.
    mkdirSync(join(ROOT, 'bot', '.claude', 'settings.local.json'), { recursive: true })
    await manual('restart', 'owner').then(() => { throw new Error('the restart went through') }, () => {})
    expect(stepsOf(botctlStatus().recent[0]!)).toEqual(['generate'])
  })
  test('a stop writes nothing', async () => {
    fresh()
    expect(await status(manual('stop', 'owner'))).toBe(409)
    expect(lockdownState().guardHook).toBe(false)
    expect(stepsOf(botctlStatus().recent[0]!)).toEqual(['stop'])
  })
})

describe('an operation the app did not finish', () => {
  test('is marked interrupted at the next start, blocks new switches, and waits for an owner', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    fakeBot({ running: false })
    const cut = { id: 'abc', kind: 'switch', actor: OWNER, from: 'coordinator', to: 'art', resume: 'fresh', wasRunning: true, flipped: true, state: 'running', startedAt: Date.now(), updatedAt: Date.now(), steps: [] }
    writeJson(JOURNAL_FILE, { v: 1, current: cut, recent: [], limited: [] })
    writeJson(QUIET_FILE, { until: Date.now() + 60_000, op: 'abc' })
    recoverJournal()
    expect(botctlStatus().current?.state).toBe('interrupted')
    expect(existsSync(QUIET_FILE)).toBe(false)
    expect(await status(requestSwitch('art', {}, OWNER))).toBe(409)
    expect(await status(resolveInterrupted('sideways', OWNER))).toBe(400)
    // Going back: a new switch to where it came from, which starts the bot again (it was running).
    const back = await resolveInterrupted('rollback', OWNER)
    expect(back?.to).toBe('coordinator')
    const done = await settled()
    expect(done.state).toBe('done')
    expect(stepsOf(done)).toEqual(['stop', 'flip', 'generate', 'launch', 'start', 'verify'])
    expect(botctlStatus().recent[0].state).toBe('interrupted')
  })

  test('dismissed: nothing runs, switching works again', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    fakeBot()
    writeJson(JOURNAL_FILE, { v: 1, current: { id: 'abc', kind: 'switch', actor: OWNER, from: 'coordinator', to: 'art', resume: 'fresh', wasRunning: false, flipped: false, state: 'interrupted', startedAt: 1, updatedAt: 1, steps: [] }, recent: [], limited: [] })
    expect(await resolveInterrupted('dismiss', OWNER)).toBeNull()
    expect(botctlStatus().current?.state).toBe('failed')
    expect(await status(resolveInterrupted('dismiss', OWNER))).toBe(409)
    await requestSwitch('art', {}, OWNER)
    expect((await settled()).state).toBe('done')
  })
})

describe('move out of the repo', () => {
  test('copies the coordinator (no links, no pid file), switches its home, keeps the old folder', async () => {
    fresh()
    fakeBot({ running: false })
    mkdirSync(join(ROOT, 'bot', 'progress'), { recursive: true })
    writeFileSync(join(ROOT, 'bot', 'progress', 'notes.md'), 'n\n')
    writeFileSync(join(ROOT, 'bot', '.bot.pid'), '42')
    mkdirSync(join(ROOT, 'outside'))
    symlinkSync(join(ROOT, 'outside'), join(ROOT, 'bot', 'link'), 'junction')
    await requestMove('coordinator', OWNER)
    const done = await settled()
    expect(done.state).toBe('done')
    expect(stepsOf(done)).toEqual(['copy', 'check', 'flip', 'generate'])
    const target = join(WORKSPACES_ROOT, 'coordinator')
    expect(readFileSync(join(target, 'progress', 'notes.md'), 'utf8')).toBe('n\n')
    expect(existsSync(join(target, 'CLAUDE.md'))).toBe(true)
    expect(existsSync(join(target, '.bot.pid'))).toBe(false)
    expect(existsSync(join(target, 'link'))).toBe(false)
    expect(existsSync(join(ROOT, 'bot', 'CLAUDE.md'))).toBe(true)
    expect(workspaceProfiles().active).toBe('coordinator')
    expect(botDir()).toBe(target)
    expect(JSON.parse(readFileSync(guardPolicyFile('coordinator'), 'utf8')).home.toLowerCase()).toBe(target.toLowerCase())
  })

  test('refused while the bot runs, for a workspace outside the repo, or when the folder exists', async () => {
    fresh()
    fakeBot({ running: true })
    expect(await status(requestMove('coordinator', OWNER))).toBe(409)
    fakeBot({ running: false })
    createWorkspace({ id: 'art', template: 'blank' })
    expect(await status(requestMove('art', OWNER))).toBe(409)
    mkdirSync(join(WORKSPACES_ROOT, 'coordinator'), { recursive: true })
    expect(await status(requestMove('coordinator', OWNER))).toBe(409)
    expect(botDir()).toBe(join(ROOT, 'bot'))
  })
})

describe('resume', () => {
  const session = (home: string, name: string, line: object, ageMs = 0) => {
    const dir = projectDirOf(home)
    mkdirSync(dir, { recursive: true })
    const file = join(dir, name)
    writeFileSync(file, `{"type":"user","cwd":"x"}\n${JSON.stringify(line)}\n`)
    const t = (Date.now() - ageMs) / 1000
    utimesSync(file, t, t)
    return file
  }
  const turn = (cwd: string, tokens: number, extra: object = {}) => ({ type: 'assistant', cwd, message: { usage: { input_tokens: 2, cache_read_input_tokens: tokens, cache_creation_input_tokens: 10, output_tokens: 5 } }, ...extra })

  test('the folder name: every character other than A-Z a-z 0-9 becomes -', () => {
    fresh()
    expect(projectsDir()).toBe(join(ROOT, 'claude-projects'))
    expect(projectDirOf('C:\\Discord Project\\bot')).toBe(join(projectsDir(), 'C--Discord-Project-bot'))
    expect(projectDirOf('C:\\Users\\a.b_c\\x')).toBe(join(projectsDir(), 'C--Users-a-b-c-x'))
  })

  test('the newest session file of the folder, and its last main-thread turn', () => {
    fresh()
    const home = join(ROOT, 'bot')
    expect(latestTranscript(home)).toBeNull()
    session(home, '11111111-1111-1111-1111-111111111111.jsonl', turn(home, 100), 60_000)
    const newer = session(home, '22222222-2222-2222-2222-222222222222.jsonl', turn(home, 5000))
    writeFileSync(join(projectDirOf(home), 'notes.txt'), 'x')
    expect(latestTranscript(home)?.path).toBe(newer)
    expect(lastTurn(newer)).toEqual({ contextTokens: 5012, cwd: home })
    // A subagent's (sidechain) turn after it does not count.
    writeFileSync(newer, `${JSON.stringify(turn(home, 5000))}\n${JSON.stringify(turn(home, 99999, { isSidechain: true }))}\n{"broken`)
    expect(lastTurn(newer)?.contextTokens).toBe(5012)
    writeFileSync(newer, 'not json\n')
    expect(lastTurn(newer)).toBeNull()
  })

  test('auto resumes only a recent, small session that ran in that folder; fresh never does', () => {
    fresh()
    const home = join(ROOT, 'bot')
    const file = session(home, '33333333-3333-3333-3333-333333333333.jsonl', turn(home, 20_000))
    expect(resumeCandidate(home, 'fresh')).toBeNull()
    expect(resumeCandidate(home, 'auto')).toBe(file)
    session(home, '33333333-3333-3333-3333-333333333333.jsonl', turn(home, 20_000), 25 * 3600_000)
    expect(resumeCandidate(home, 'auto')).toBeNull()
    session(home, '33333333-3333-3333-3333-333333333333.jsonl', turn(home, 70_000))
    expect(resumeCandidate(home, 'auto')).toBeNull()
    // Another folder whose name maps to the same project folder: not this workspace's session.
    session(home, '33333333-3333-3333-3333-333333333333.jsonl', turn(join(ROOT, 'bot2'), 20_000))
    expect(resumeCandidate(home, 'auto')).toBeNull()
  })

  test('a switch with resume auto writes the session path into launch.json', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    const home = join(WORKSPACES_ROOT, 'art')
    const file = session(home, '44444444-4444-4444-4444-444444444444.jsonl', turn(home, 1000))
    const bot = fakeBot({ running: true })
    await requestSwitch('art', { resume: 'auto' }, OWNER)
    expect((await settled()).state).toBe('done')
    expect(bot.calls[1].launch).toMatchObject({ workspace: 'art', resume: file })
  })
})

describe('notices and the application id', () => {
  test('quiet only until its expiry', () => {
    fresh()
    expect(quietActive()).toBe(false)
    writeJson(QUIET_FILE, { until: Date.now() + 60_000 })
    expect(quietActive()).toBe(true)
    writeJson(QUIET_FILE, { until: Date.now() - 1 })
    expect(quietActive()).toBe(false)
    writeFileSync(QUIET_FILE, 'garbage')
    expect(quietActive()).toBe(false)
  })

  test('the id discord-bot.ps1 saved in .local, else the older config key', () => {
    fresh({ clientId: '100000000000000010' })
    expect(discordClientId()).toBe('100000000000000010')
    writeJson(join(LOCAL, 'discord-app.json'), { clientId: '100000000000000020' })
    expect(discordClientId()).toBe('100000000000000020')
    writeJson(join(LOCAL, 'discord-app.json'), { clientId: 'not an id' })
    expect(discordClientId()).toBe('100000000000000010')
  })
})

describe('a move the app did not finish', () => {
  // The coordinator is moved for real, then the journal is set to what a cut-off move leaves behind.
  async function cutOffMove(home: unknown = 'bot') {
    fresh()
    const bot = fakeBot({ running: false })
    await requestMove('coordinator', OWNER)
    expect((await settled()).state).toBe('done')
    writeJson(JOURNAL_FILE, { v: 1, current: { id: 'cut', kind: 'move', actor: OWNER, from: 'coordinator', to: 'coordinator', resume: 'fresh', wasRunning: false, flipped: true, home, state: 'interrupted', startedAt: 1, updatedAt: 1, steps: [] }, recent: [], limited: [] })
    return bot
  }
  const target = () => join(WORKSPACES_ROOT, 'coordinator')

  test('cannot be continued, only taken back: the old folder is the home again and the copy is removed', async () => {
    await cutOffMove()
    expect(botDir()).toBe(target())
    expect(await status(resolveInterrupted('continue', OWNER))).toBe(409)
    const back = await resolveInterrupted('rollback', OWNER)
    expect(back).toMatchObject({ kind: 'move', state: 'rolled-back' })
    expect(stepsOf(back!)).toEqual(['rollback-flip', 'rollback-generate', 'rollback-remove-copy'])
    expect(botDir()).toBe(join(ROOT, 'bot'))
    expect(existsSync(target())).toBe(false)
    expect(existsSync(join(ROOT, 'bot', 'CLAUDE.md'))).toBe(true)
  })

  test('is not taken back while the bot runs, or when the journal does not say where it came from', async () => {
    await cutOffMove()
    fakeBot({ running: true })
    expect(await status(resolveInterrupted('rollback', OWNER))).toBe(409)
    expect(botDir()).toBe(target())
    await cutOffMove('C:\\somewhere\\else')
    expect(await status(resolveInterrupted('rollback', OWNER))).toBe(409)
    expect(botDir()).toBe(target())
  })

  test('a copy that is no longer a plain folder is left for the owner, and the journal says the way back failed', async () => {
    await cutOffMove()
    // Something replaced the copy with a file: the app only removes a folder it made.
    rmSync(target(), { recursive: true, force: true })
    writeFileSync(target(), 'not a folder')
    const back = await resolveInterrupted('rollback', OWNER)
    expect(back?.state).toBe('failed')
    expect(existsSync(target())).toBe(true)
    // The home itself did go back before that.
    expect(botDir()).toBe(join(ROOT, 'bot'))
  })
})

// A test instance never controls a process: its start and stop run on a simulated bot whose state is a
// file, and its start asks the script (here a stand-in, tests/settings/stand-in.ts) what a real start would run.
describe('the simulated bot of a test instance', () => {
  const DRY = join(LOCAL, 'botctl-dry.json')
  const ps = useStandIn()

  test('a start records what the real start would run and uses up the launch file; a stop is remembered', async () => {
    fresh()
    const bot = dryRunExecutor()
    ps.answers({ 'launch-args': { out: JSON.stringify({ cwd: 'C:\\the\\folder', resume: null, warnings: [] }) } })
    expect(await bot.state()).toEqual({ running: false, serverUp: false })
    writeJson(LAUNCH_FILE, { v: 1, workspace: 'coordinator', resume: 'fresh', created: Date.now() })
    await bot.start()
    expect(await bot.state()).toEqual({ running: true, serverUp: true })
    expect(JSON.parse(readFileSync(DRY, 'utf8')).lastLaunch).toMatchObject({ cwd: 'C:\\the\\folder' })
    expect(existsSync(LAUNCH_FILE)).toBe(false)
    await bot.stop(true)
    expect(await bot.state()).toEqual({ running: false, serverUp: false })
  })

  test('the failures a test asks for: a start that fails still uses up the launch file, and a stop can fail', async () => {
    fresh()
    const bot = dryRunExecutor()
    ps.answers({ 'launch-args': { out: '{}' } })
    writeJson(DRY, { running: true, failStart: ['coordinator'], failStop: true })
    writeJson(LAUNCH_FILE, { v: 1, workspace: 'coordinator', resume: 'fresh', created: Date.now() })
    await expect(bot.start()).rejects.toThrow('coordinator')
    expect(existsSync(LAUNCH_FILE)).toBe(false)
    expect(ps.calls().length).toBe(0)
    await expect(bot.stop(true)).rejects.toThrow('stop failed')
    expect((await bot.state()).running).toBe(true)
  })

  test('a switch on it: the journal notes the folder the bot would start in, and what the script warned about', async () => {
    fresh()
    createWorkspace({ id: 'art', template: 'blank' })
    useExecutor(dryRunExecutor())
    writeJson(DRY, { running: true })
    ps.answers({ 'launch-args': { out: JSON.stringify({ cwd: 'C:\\art', resume: 'C:\\s.jsonl', warnings: ['a hook is missing'] }) } })
    await requestSwitch('art', { force: true }, OWNER)
    const done = await settled()
    expect(done.state).toBe('done')
    expect(done.steps.find(s => s.step === 'start')?.note).toBe('cwd C:\\art · --resume · a hook is missing')
  })

  test('the real bot is asked through the script: a state it prints is read strictly, and a test instance never starts or stops it', async () => {
    fresh()
    ps.answers({ state: { out: JSON.stringify({ running: true, serverUp: 'yes', tokenSet: true }) } })
    expect(await realExecutor.state()).toEqual({ running: true, serverUp: false })
    expect(await status(realExecutor.start() as Promise<unknown>)).toBe(409)
    expect(await status(realExecutor.stop(false))).toBe(409)
    expect(await status(realExecutor.stop(true))).toBe(409)
    expect(ps.calls().map(c => c.command)).toEqual(['state'])
  })
})
