// W2 (ROADMAP 1.4, ADR-002 §3): the one controller that stops and starts the bot. It runs a
// workspace switch, the move of a workspace out of the repo, and the owner's own start, stop and
// restart, one at a time, each journaled in .local/botctl.json. Switches and moves are limited to
// LIMIT_PER_HOUR an hour, and nothing is ever retried by itself.
//
// A switch: notices quiet -> stop the bot -> flip the workspace in use -> regenerate its files
// (guard policy, lockdown, hooks, roles) and check the lockdown -> start the bot there -> wait
// until its Discord server is up. When a step fails it goes back the same way to the workspace it
// came from. With the bot off, a switch only flips and regenerates. An operation this app did not
// finish (it stopped or crashed in the middle) is marked interrupted when the app starts again
// and waits for an owner to continue it, go back, or dismiss it: never resumed automatically.
import { cpSync, existsSync, lstatSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { randomBytes } from 'node:crypto'
import {
  QUIET_FILE, WORKSPACES_ROOT, ensureLockdown, lockdownState, readConfig, mirrorPeople, samePath, syncHooks, syncOwners,
  validWorkspaceDir, validWorkspaceHome, workspaceHomePath, workspaceProfiles, writeConfig, writeGuardPolicy,
} from './store'
import { LOCAL_DIR, LOG_DIR, SAFE } from './infra/paths'
import { readJson, writeJson } from './infra/json-file'
import { HttpError } from './infra/http-error'
import { runScript } from './script'
import { syncActiveSteps } from './workspaces'
import { settings } from './settings/service'
import { lastTurn, latestTranscript } from './transcripts'
import { devlog } from './infra/devlog'

export const JOURNAL_FILE = join(LOCAL_DIR, 'botctl.json')
// Read by discord-bot.ps1 `start` (Get-LaunchSpec) and removed there: which workspace this start
// is for and the session file to resume, if any. Everything else comes from bot.config.json.
export const LAUNCH_FILE = join(LOCAL_DIR, 'launch.json')
const DRY_FILE = join(LOCAL_DIR, 'botctl-dry.json')
export const LIMIT_PER_HOUR = 6
const HOUR = 3600_000
const QUIET_MS = 5 * 60_000
const QUIET_GRACE_MS = 60_000
// pollMs/verifyMs: how the start is confirmed; idleMs: a bot that used a tool more recently than
// this may be busy, so a switch then needs `force`. Tests shorten them.
export const timing = { pollMs: 2000, verifyMs: 60_000, idleMs: 20_000 }

export type Resume = 'fresh' | 'auto'
export type OpKind = 'switch' | 'move' | 'start' | 'stop' | 'restart'
export type OpState = 'running' | 'done' | 'rolled-back' | 'failed' | 'interrupted'
export type Step = { step: string; at: number; ok: boolean; note?: string }
export type Op = {
  id: string; kind: OpKind; actor: string; from: string; to: string; resume: Resume
  // wasRunning: the bot is stopped first and started again at the end. flipped: the workspace in
  // use may have changed, so a rollback flips back. home: a move's original home.
  wasRunning: boolean; flipped: boolean; home?: string
  state: OpState; error?: string; startedAt: number; updatedAt: number; steps: Step[]
}
type Journal = { v: 1; current: Op | null; recent: Op[]; limited: number[] }

export type BotState = { running: boolean; serverUp: boolean }
export type Executor = { name: string; stop(quiet: boolean): Promise<void>; start(): Promise<string | void>; state(): Promise<BotState> }

// The real bot, through discord-bot.ps1, which re-checks every value it reads.
export const realExecutor: Executor = {
  name: 'discord-bot.ps1',
  async stop(quiet) { await runScript('stop', false, quiet ? ['-Quiet'] : []) },
  async start() { await runScript('start', false) },
  async state() {
    const s = JSON.parse(await runScript('state'))
    return { running: s.running === true, serverUp: s.serverUp === true }
  },
}

// Safe mode (staging, tests) never controls a process (lib/script.ts), so its switches run on
// this simulated bot. Its state, and the failures a test asks for, live in .local/botctl-dry.json
// ({running, failStart: [workspace ids], failStop}). Its start asks discord-bot.ps1 `launch-args`
// what the real start would run (the same checks, read-only), records the answer as lastLaunch,
// and removes launch.json the way the real start does.
export function dryRunExecutor(): Executor {
  type Dry = { running?: boolean; failStart?: string[]; failStop?: boolean; lastLaunch?: unknown }
  const read = () => readJson<Dry>(DRY_FILE, {})
  const save = (patch: Dry) => writeJson(DRY_FILE, { ...read(), ...patch })
  return {
    name: 'dry-run',
    async stop() {
      if (read().failStop) throw new Error('dry-run: stop failed (botctl-dry.json)')
      save({ running: false })
    },
    async start() {
      const id = workspaceProfiles().active
      try {
        if ((read().failStart ?? []).includes(id)) throw new Error(`dry-run: start failed in ${id} (botctl-dry.json)`)
        const out = await runScript('launch-args')
        save({ running: true, lastLaunch: JSON.parse(out) })
        return out
      } finally {
        rmSync(LAUNCH_FILE, { force: true })
      }
    },
    async state() {
      const up = read().running === true
      return { running: up, serverUp: up }
    },
  }
}

let exec: Executor = SAFE ? dryRunExecutor() : realExecutor
// Tests run their own executor; the owner's start/stop always go through discord-bot.ps1.
export const useExecutor = (e: Executor) => { exec = e }

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300)
const clock = (ms: number) => new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })

function readJournal(): Journal {
  let j: Partial<Journal>
  // A damaged journal is rebuilt: it records what happened, it never decides what is allowed
  // beyond the hourly count.
  try { j = readJson<Partial<Journal>>(JOURNAL_FILE, {}) } catch { j = {} }
  return {
    v: 1,
    current: j.current && typeof j.current === 'object' ? j.current : null,
    recent: Array.isArray(j.recent) ? j.recent.slice(0, 10) : [],
    limited: Array.isArray(j.limited) ? j.limited.filter((t): t is number => typeof t === 'number') : [],
  }
}
const writeJournal = (j: Journal) => writeJson(JOURNAL_FILE, j)

function save(op: Op): void {
  op.updatedAt = Date.now()
  const j = readJournal()
  if (j.current?.id === op.id) j.current = op
  else j.recent = [op, ...j.recent.filter(o => o.id !== op.id)].slice(0, 10)
  writeJournal(j)
}

// ---- quiet: the online/offline notices stay silent while an operation stops and starts the bot.
// hooks/notify.ts and /internal/notify honour it (quietActive in store.ts); it expires by itself,
// so a crash in the middle never silences them for good. It outlives the operation by a short
// grace: the new session's SessionStart notice can run after the check that saw the bot up
// (audit v0.5.0 CR-1).
const quiet = (op: Op, ms = QUIET_MS) => writeJson(QUIET_FILE, { until: Date.now() + ms, op: op.id })
const quietOff = () => rmSync(QUIET_FILE, { force: true })
function quietGrace(op: Op): void {
  if (!existsSync(QUIET_FILE)) return
  // A failed write leaves the expiry the last step wrote, at most QUIET_MS away.
  try { quiet(op, QUIET_GRACE_MS) } catch (e) { devlog.warn('botctl.quiet', { op: op.id, error: msg(e) }) }
}

let busy: Op | null = null
const KIND_TEXT: Record<OpKind, string> = { switch: 'สลับ workspace', move: 'ย้าย workspace', start: 'เปิดบอต', stop: 'ปิดบอต', restart: 'รีสตาร์ตบอต' }

function begin(kind: OpKind, from: string, to: string, resume: Resume, actor: string, opts: { limited: boolean; journal: 'current' | 'recent'; resolving?: boolean }): Op {
  if (busy) throw new HttpError(409, `กำลัง${KIND_TEXT[busy.kind]}อยู่ รอให้เสร็จก่อน`)
  const j = readJournal()
  if (opts.journal === 'current' && !opts.resolving && j.current?.state === 'interrupted') {
    throw new HttpError(409, 'มีงานที่ค้างจากครั้งก่อน: เลือก ทำต่อ ย้อนกลับ หรือปิดแจ้งเตือน ที่หน้า Workspace ก่อน')
  }
  const now = Date.now()
  j.limited = j.limited.filter(t => now - t < HOUR && t <= now)
  if (opts.limited && j.limited.length >= LIMIT_PER_HOUR) {
    throw new HttpError(429, `สลับหรือย้าย workspace ได้ไม่เกิน ${LIMIT_PER_HOUR} ครั้งต่อชั่วโมง ลองอีกครั้งหลัง ${clock(Math.min(...j.limited) + HOUR)}`)
  }
  const op: Op = { id: randomBytes(6).toString('hex'), kind, actor, from, to, resume, wasRunning: false, flipped: false, state: 'running', startedAt: now, updatedAt: now, steps: [] }
  if (opts.limited) j.limited.push(now)
  if (opts.journal === 'current') {
    if (j.current) j.recent = [j.current, ...j.recent].slice(0, 10)
    j.current = op
  } else {
    j.recent = [op, ...j.recent].slice(0, 10)
  }
  writeJournal(j)
  busy = op
  devlog.info('botctl.begin', { op: op.id, kind, from, to, actor })
  return op
}

function finish(op: Op, state: OpState, error?: string): void {
  op.state = state
  if (error) op.error = error
  // The lock is released even when the journal cannot be written.
  try { save(op) } finally { busy = null }
  const fields = { op: op.id, kind: op.kind, from: op.from, to: op.to, state, ...(op.error ? { error: op.error } : {}) }
  if (state === 'done') devlog.info('botctl.end', fields)
  else devlog.warn('botctl.end', fields)
}

async function step<T>(op: Op, name: string, fn: () => T | Promise<T>, note?: (r: T) => string | undefined): Promise<T> {
  if (existsSync(QUIET_FILE)) quiet(op)
  try {
    const r = await fn()
    op.steps.push({ step: name, at: Date.now(), ok: true, ...(note ? { note: note(r)?.slice(0, 300) } : {}) })
    save(op)
    return r
  } catch (e) {
    op.steps.push({ step: name, at: Date.now(), ok: false, note: msg(e) })
    save(op)
    throw e
  }
}

// ---- the steps ----

function flip(id: string): string {
  const cfg = readConfig()
  const p = workspaceProfiles(cfg).profiles[id]
  if (!p?.valid) throw new Error(`workspace ${id} ไม่อยู่ในรายการหรือโฟลเดอร์ไม่ถูกต้อง`)
  // A home in the repo also goes into the legacy key, which older code and the guard's fallback read.
  writeConfig({ ...cfg, activeWorkspace: id, ...(validWorkspaceDir(p.home) ? { workspace: p.home } : {}) })
  const now = workspaceProfiles().active
  if (now !== id) throw new Error(`workspace ที่ใช้อยู่เป็น ${now} ไม่ใช่ ${id}`)
  return workspaceHomePath(p.home)
}

// Everything the bot reads in the workspace now in use, written the same way the app does at
// every start, then checked: a lockdown with any part missing never gets a bot started on it.
function generate(): string {
  ensureLockdown()
  syncHooks()
  syncOwners()
  // The workspace now in use reads the one list of people, and a copy of the coordinator the coordinator's
  // steps of a round (docs/ADR-020 E9, E1): both are written again here, so a switch never leaves a folder on
  // what it held the last time it was used.
  const unwritten = mirrorPeople()
  if (unwritten.length) throw new HttpError(409, `เขียนรายชื่อคนให้ workspace ${unwritten.join(', ')} ไม่ได้`)
  syncActiveSteps()
  const missing = Object.entries(lockdownState()).filter(([, ok]) => !ok).map(([k]) => k)
  if (missing.length) throw new HttpError(409, `lockdown ไม่ครบ: ${missing.join(', ')}`)
  return 'lockdown ครบ'
}

// The check a start makes (discord-bot.ps1 guard-check), asked before anything stops and with the
// reason in hand: the start itself runs with its output ignored (lib/script.ts).
async function guardCheck(): Promise<string> {
  try {
    await runScript('guard-check')
    return 'ด่านตรวจพร้อม'
  } catch (e) {
    if ((e as HttpError).status !== 500) throw e
    let why = (e as Error).message
    try { why = (JSON.parse(why).problems as string[]).join(' · ') } catch { /* the script stopped before it could answer: its own message */ }
    throw new HttpError(409, `ด่านตรวจไม่พร้อม บอตจึงยังไม่ถูกหยุดหรือเปิด: ${why}`)
  }
}

// The session to resume in a folder: its newest session file, when the policy allows it, it is at
// most resumeMaxAgeHours old, its context at most resumeMaxContextTokens, and it really ran in that
// folder. Never by name or bare id: `--resume <id>` searches every project on this PC.
export function resumeCandidate(home: string, mode: Resume, now = Date.now()): string | null {
  if (mode !== 'auto') return null
  const t = latestTranscript(home)
  if (!t) return null
  const s = settings().bot
  if (now - t.mtimeMs > s.resumeMaxAgeHours * HOUR) return null
  const turn = lastTurn(t.path)
  if (!turn || turn.contextTokens > s.resumeMaxContextTokens || !samePath(turn.cwd, home)) return null
  return t.path
}

function writeLaunch(id: string, mode: Resume): string {
  const p = workspaceProfiles().profiles[id]
  if (!p) throw new Error(`ไม่พบ workspace ${id}`)
  const resume = resumeCandidate(workspaceHomePath(p.home), mode)
  writeJson(LAUNCH_FILE, { v: 1, workspace: id, resume, created: Date.now() })
  return resume ? `ทำต่อจาก ${basename(resume)}` : 'เริ่มรอบการทำงานใหม่'
}

const defaultResume = (): Resume => (settings().bot.resumePolicy === 'auto' ? 'auto' : 'fresh')

async function verifyUp(): Promise<string> {
  const until = Date.now() + timing.verifyMs
  for (;;) {
    const s = await exec.state()
    if (s.running && s.serverUp) return 'บอตและ Discord server ขึ้นแล้ว'
    if (Date.now() >= until) {
      throw new Error(s.running
        ? 'บอตเปิดแล้วแต่ Discord server ไม่ขึ้นภายในเวลาที่กำหนด (โฟลเดอร์ยังไม่ได้ trust หรือไม่)'
        : 'บอตไม่ขึ้นภายในเวลาที่กำหนด')
    }
    await Bun.sleep(timing.pollMs)
  }
}

// What launch-args reported (dry run), shortened for the journal.
function launchNote(out: string | void): string | undefined {
  if (!out) return undefined
  try {
    const l = JSON.parse(out)
    return `cwd ${l.cwd}${l.resume ? ' · --resume' : ''}${(l.warnings ?? []).length ? ` · ${(l.warnings as string[]).join('; ')}` : ''}`
  } catch { return undefined }
}

async function bringUp(op: Op, id: string, mode: Resume, prefix = ''): Promise<void> {
  await step(op, `${prefix}launch`, () => writeLaunch(id, mode), n => n)
  await step(op, `${prefix}start`, () => exec.start(), launchNote)
  await step(op, `${prefix}verify`, verifyUp, n => n)
}

async function runTransition(op: Op): Promise<void> {
  try {
    if (op.wasRunning) {
      quiet(op)
      await step(op, 'stop', () => exec.stop(true))
    }
    // Marked before the write, so a rollback always flips back (flipping to the same id is harmless).
    op.flipped = true
    await step(op, 'flip', () => flip(op.to), p => p)
    await step(op, 'generate', generate, n => n)
    if (op.wasRunning) await bringUp(op, op.to, op.resume)
    finish(op, 'done')
  } catch (e) {
    await rollback(op, msg(e))
  } finally {
    quietGrace(op)
  }
}

async function rollback(op: Op, error: string): Promise<void> {
  op.error = error
  try {
    if (op.flipped) {
      if (op.wasRunning) await step(op, 'rollback-stop', () => exec.stop(true))
      await step(op, 'rollback-flip', () => flip(op.from), p => p)
      await step(op, 'rollback-generate', generate, n => n)
    }
    if (op.wasRunning) await bringUp(op, op.from, defaultResume(), 'rollback-')
    finish(op, 'rolled-back')
  } catch (e) {
    finish(op, 'failed', `${error} · ย้อนกลับไม่สำเร็จ: ${msg(e)}`)
  }
}

// How long ago the bot last used a tool (the audit hook writes a line per tool call), or null.
function lastActivityAgo(now = Date.now()): number | null {
  let newest = 0
  try {
    for (const name of readdirSync(LOG_DIR)) {
      if (!/^audit-.*\.jsonl$/.test(name)) continue
      newest = Math.max(newest, statSync(join(LOG_DIR, name)).mtimeMs)
    }
  } catch { return null }
  return newest ? now - newest : null
}

// The route answers at once (a switch can take minutes) and the page polls GET /api/botctl.
function runInBackground(op: Op, run: (op: Op) => Promise<void>): void {
  run(op).catch(e => {
    busy = null
    devlog.error('botctl.crash', { op: op.id, kind: op.kind, error: msg(e) })
  })
}

const resumeOf = (v: unknown): Resume => (v === 'auto' || v === 'fresh' ? v : defaultResume())

// ---- what the routes call ----

export async function requestSwitch(to: string, body: { resume?: unknown; force?: unknown }, actor: string): Promise<Op> {
  const { active, profiles } = workspaceProfiles()
  const target = profiles[to]
  if (!target || to === 'current') throw new HttpError(404, 'ไม่พบ workspace นี้')
  if (to === active) throw new HttpError(409, 'บอตใช้ workspace นี้อยู่แล้ว')
  if (!target.valid) throw new HttpError(409, 'โฟลเดอร์ของ workspace นี้ไม่ถูกต้อง')
  if (!existsSync(join(workspaceHomePath(target.home), 'CLAUDE.md'))) throw new HttpError(409, 'ไม่พบโฟลเดอร์หรือ CLAUDE.md ของ workspace นี้')
  if (busy) throw new HttpError(409, `กำลัง${KIND_TEXT[busy.kind]}อยู่ รอให้เสร็จก่อน`)
  const resume = resumeOf(body.resume)
  const st = await exec.state()
  if (st.running && body.force !== true) {
    const ago = lastActivityAgo()
    if (ago !== null && ago < timing.idleMs) {
      throw new HttpError(409, `บอตเพิ่งใช้เครื่องมือเมื่อ ${Math.max(0, Math.round(ago / 1000))} วินาทีก่อน อาจกำลังทำงานอยู่: ยืนยันเพื่อสลับทันที`, { busy: true })
    }
  }
  // Read again after the wait: another switch may have finished meanwhile, and a rollback must go
  // back to the workspace that was really in use.
  const from = workspaceProfiles().active
  if (to === from) throw new HttpError(409, 'บอตใช้ workspace นี้อยู่แล้ว')
  const op = begin('switch', from, to, resume, actor, { limited: true, journal: 'current' })
  op.wasRunning = st.running
  save(op)
  runInBackground(op, runTransition)
  return op
}

// The legacy coordinator in the repo's bot/ folder moves to <WORKSPACES_ROOT>\<id> (ADR-002 #4).
// The bot must be off: the new folder has to be trusted in Claude Code on this PC before the bot
// starts there. The old folder is copied, never deleted; links inside it are not followed.
export async function requestMove(id: string, actor: string): Promise<Op> {
  const p = workspaceProfiles().profiles[id]
  if (!p || id === 'current') throw new HttpError(404, 'ไม่พบ workspace นี้')
  if (!validWorkspaceDir(p.home)) throw new HttpError(409, 'ย้ายได้เฉพาะ workspace ที่อยู่ใน bot/ ของ repo')
  const target = join(WORKSPACES_ROOT, id)
  if (existsSync(target)) throw new HttpError(409, `มีโฟลเดอร์ ${target} อยู่แล้ว: ย้ายหรือลบเองก่อน`)
  if (busy) throw new HttpError(409, `กำลัง${KIND_TEXT[busy.kind]}อยู่ รอให้เสร็จก่อน`)
  if ((await exec.state()).running) throw new HttpError(409, 'ปิดบอตก่อน: หลังย้ายต้อง trust โฟลเดอร์ใหม่ใน Claude Code บนคอมก่อนเปิดบอตอีกครั้ง')
  const op = begin('move', id, id, 'fresh', actor, { limited: true, journal: 'current' })
  op.home = p.home
  save(op)
  runInBackground(op, o => runMove(o, target))
  return op
}

function copyHome(source: string, target: string): string {
  let files = 0
  let links = 0
  cpSync(source, target, {
    recursive: true, errorOnExist: true, force: false, dereference: false,
    filter: src => {
      const st = lstatSync(src)
      if (st.isSymbolicLink()) { links++; return false }
      if (basename(src) === '.bot.pid') return false
      if (st.isFile()) files++
      return true
    },
  })
  return `คัดลอก ${files} ไฟล์ไป ${target}${links ? ` (ไม่ตามลิงก์ ${links} รายการ)` : ''}`
}

function setHome(id: string, home: string): string {
  const cfg = readConfig()
  const raw = { ...(cfg.workspaces as Record<string, any>) }
  raw[id] = { ...raw[id], home }
  writeConfig({ ...cfg, workspaces: raw })
  if (workspaceProfiles().profiles[id]?.home !== home) throw new Error('บันทึกโฟลเดอร์ใหม่ไม่สำเร็จ')
  return home
}

async function runMove(op: Op, target: string): Promise<void> {
  const oldHome = op.home!
  const source = workspaceHomePath(oldHome)
  const isActive = () => workspaceProfiles().active === op.to
  // The workspace in use gets everything regenerated; another one only its guard policy.
  const regenerate = (home: string) => (isActive() ? generate() : (writeGuardPolicy(op.to, home), 'guard policy'))
  let copied = false
  try {
    await step(op, 'copy', () => {
      if (existsSync(target)) throw new Error(`มีโฟลเดอร์ ${target} อยู่แล้ว`)
      copied = true
      return copyHome(source, target)
    }, n => n)
    await step(op, 'check', () => { if (!validWorkspaceHome(op.to, target)) throw new Error(`${target} ชี้ไปที่อื่น (junction)`) })
    op.flipped = true
    await step(op, 'flip', () => setHome(op.to, target), h => h)
    await step(op, 'generate', () => regenerate(target), n => n)
    finish(op, 'done')
  } catch (e) {
    const error = msg(e)
    try {
      if (op.flipped) {
        await step(op, 'rollback-flip', () => setHome(op.to, oldHome), h => h)
        await step(op, 'rollback-generate', () => regenerate(source), n => n)
      }
      if (copied) await step(op, 'rollback-remove-copy', () => removeCopy(target))
      finish(op, 'rolled-back', error)
    } catch (e2) {
      finish(op, 'failed', `${error} · ย้อนกลับไม่สำเร็จ: ${msg(e2)}`)
    }
  }
}

// Only a real folder this operation created is removed; a link is left for the owner.
function removeCopy(target: string): void {
  if (!existsSync(target)) return
  const st = lstatSync(target)
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`${target} ไม่ใช่โฟลเดอร์ที่แอปสร้าง: ไม่ลบ`)
  rmSync(target, { recursive: true, force: true })
}

// The owner's start/stop/restart (the bot card): journaled with the others and never run at the
// same time as a switch, but not counted in the hourly limit. Stopping is not quiet here: owners
// get the offline notice as before. A start resumes per the resume policy.
export async function manual(action: 'start' | 'stop' | 'restart', actor: string): Promise<void> {
  const active = workspaceProfiles().active
  const op = begin(action, active, active, defaultResume(), actor, { limited: false, journal: 'recent' })
  try {
    // The grace a switch leaves does not cover the owner's own start/stop.
    quietOff()
    // Before the stop: a lockdown that cannot be completed, or a guard that is not ready, leaves a
    // running bot as it is.
    if (action !== 'stop') {
      await step(op, 'generate', generate, n => n)
      await step(op, 'guard-check', guardCheck, n => n)
    }
    if (action !== 'start') await step(op, 'stop', () => realExecutor.stop(false))
    if (action !== 'stop') {
      await step(op, 'launch', () => writeLaunch(active, op.resume), n => n)
      await step(op, 'start', () => realExecutor.start())
    }
    finish(op, 'done')
  } catch (e) {
    rmSync(LAUNCH_FILE, { force: true })
    finish(op, 'failed', msg(e))
    throw e
  }
}

// An interrupted operation: continue it (switch only), go back where it came from, or dismiss
// the notice. Continuing or going back is a new switch, counted like any other.
export async function resolveInterrupted(action: unknown, actor: string): Promise<Op | null> {
  const j = readJournal()
  const op = j.current
  if (!op || op.state !== 'interrupted') throw new HttpError(409, 'ไม่มีงานที่ค้างอยู่')
  if (action === 'dismiss') {
    op.state = 'failed'
    op.error = `${op.error ?? ''} · owner ปิดแจ้งเตือน`.replace(/^ · /, '')
    save(op)
    return null
  }
  if (action !== 'continue' && action !== 'rollback') throw new HttpError(400, 'action ต้องเป็น continue, rollback หรือ dismiss')
  if (op.kind === 'move') {
    if (action === 'continue') throw new HttpError(409, 'การย้ายที่ค้างทำต่อไม่ได้: ย้อนกลับแล้วกดย้ายใหม่')
    return resolveMove(op, actor)
  }
  if (op.kind !== 'switch') throw new HttpError(409, 'งานนี้ไม่ต้องแก้ต่อ: ปิดแจ้งเตือนได้เลย')
  const target = action === 'continue' ? op.to : op.from
  if (!workspaceProfiles().profiles[target]?.valid) throw new HttpError(409, `workspace ${target} ไม่อยู่ในรายการหรือโฟลเดอร์ไม่ถูกต้อง`)
  if (busy) throw new HttpError(409, `กำลัง${KIND_TEXT[busy.kind]}อยู่ รอให้เสร็จก่อน`)
  const st = await exec.state()
  const next = begin('switch', workspaceProfiles().active, target, defaultResume(), actor, { limited: true, journal: 'current', resolving: true })
  next.wasRunning = op.wasRunning || st.running
  save(next)
  runInBackground(next, runTransition)
  return next
}

async function resolveMove(op: Op, actor: string): Promise<Op> {
  if (!op.home || !validWorkspaceDir(op.home)) throw new HttpError(409, 'ไม่รู้โฟลเดอร์เดิมของงานนี้: ปิดแจ้งเตือนแล้วตรวจเอง')
  if ((await exec.state()).running) throw new HttpError(409, 'ปิดบอตก่อนย้อนการย้าย')
  const target = join(WORKSPACES_ROOT, op.to)
  const next = begin('move', op.to, op.to, 'fresh', actor, { limited: true, journal: 'current', resolving: true })
  next.home = op.home
  next.flipped = true
  save(next)
  try {
    await step(next, 'rollback-flip', () => setHome(next.to, op.home!), h => h)
    await step(next, 'rollback-generate', () => (workspaceProfiles().active === next.to ? generate() : (writeGuardPolicy(next.to, workspaceHomePath(op.home!)), 'guard policy')), n => n)
    await step(next, 'rollback-remove-copy', () => removeCopy(target))
    finish(next, 'rolled-back', 'ย้อนการย้ายที่ค้าง')
  } catch (e) {
    finish(next, 'failed', msg(e))
  }
  return next
}

// At app start: an operation still marked running was cut off by the app stopping.
export function recoverJournal(): void {
  const j = readJournal()
  if (j.current?.state !== 'running') return
  j.current.state = 'interrupted'
  j.current.error = 'แอปหยุดระหว่างทำ (ไม่ทำต่อเอง)'
  j.current.updatedAt = Date.now()
  writeJournal(j)
  quietOff()
  rmSync(LAUNCH_FILE, { force: true })
  devlog.warn('botctl.interrupted', { op: j.current.id, kind: j.current.kind, from: j.current.from, to: j.current.to })
}

export function botctlStatus(now = Date.now()) {
  const j = readJournal()
  const used = j.limited.filter(t => now - t < HOUR && t <= now)
  return {
    busy: busy !== null,
    executor: exec.name,
    current: j.current,
    recent: j.recent.slice(0, 5),
    limit: { max: LIMIT_PER_HOUR, used: used.length, resetAt: used.length ? Math.min(...used) + HOUR : null },
  }
}
