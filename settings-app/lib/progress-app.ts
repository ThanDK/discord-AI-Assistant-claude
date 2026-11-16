// What the director page shows of /progress-record: the rooms that can be listed, and where the last
// round stands. Read-only answers put together from lib/progress-files.ts and lib/progress-rooms.ts.
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readBotSettings, roleDefs } from './store'
import { settings } from './settings/service'
import type { RoomInfo } from './discord'
import { chosenRooms, serverRows, type RoomState } from './servers'
import { roomNotes, type ForumChoice, type NoticeFailure, type RoomReading } from './progress-rooms'
import { missingRoundRules } from './contract/round-rules'
import { REPORT_FILE, SETTINGS_FILE, activeHome, type ProgressSettingsFile } from './progress-files'
import { reportHead } from './progress'
import { subagentChoice } from './project'
import { knownModels } from './sources/claude-code/info'
import { nameOf } from './sources/claude-code/models'
import { recordLacks, roundToolsLimited, type RoleDef } from './settings/schema/roles'

// Who can run a round, from the same role settings the guard reads (bot/roles.json through the app). What a
// role needs is one rule, recordLacks, which the Roles editor asks too (ADR-020 C3). Labels, as the Roles page
// shows them.
export function whoCanRecord(defs: Record<string, RoleDef>, toolsLimited: boolean): { order: string[]; missing: { role: string; groups: string[] }[] } {
  const order: string[] = []
  const missing: { role: string; groups: string[] }[] = []
  for (const def of Object.values(defs)) {
    const lacks = recordLacks(def, toolsLimited)
    if (lacks === null) continue
    if (lacks.length) missing.push({ role: def.label, groups: lacks })
    else order.push(def.label)
  }
  return { order, missing }
}

// notice: why the app could not say its notice there, the last time it tried. reading: what the last reading
// of the room came to. Both only for a listed room; null when there is nothing to say.
// silent: read without a notice, by the owner's choice (ADR-018 D5).
// state: 'ok', or what is known of a listed room that no chosen server shows: 'unknown' while a server could not
// be read (nothing is called deleted then: the audit of 2026-11-15, A2), otherwise 'gone': deleted, or in a server
// that is no longer chosen.
export type ProgressRoomRow = RoomInfo & { state: RoomState; listed: boolean; told: boolean; silent: boolean; notice: NoticeFailure | null; reading: RoomReading | null }
export type ProgressServer = { id: string; name: string; error: string | null }
// Every room of the server that can be listed, and the listed ones that are no longer there (so they can be unticked),
// with the owner's choices of notice and of forum posts, which the page edits with the list.
// The rooms come from every chosen server (ADR-019 S3), each named in `servers` so the page can group them.
export async function progressRooms(): Promise<{ rooms: ProgressRoomRow[]; servers: ProgressServer[]; error: string | null; notify: Record<string, boolean>; forums: Record<string, ForumChoice> }> {
  const { channels: listed, notify, forums } = settings().director.progress
  // Asked afresh: the page asks once when it opens, and a room made a minute ago must show.
  const [sv, found] = await Promise.all([serverRows(), chosenRooms(true)])
  const servers: ProgressServer[] = sv.servers.filter(s => s.selected).map(s => ({ id: s.id, name: s.name, error: found.failed[s.id] ?? null }))
  const unread = sv.error !== null || servers.some(s => s.error !== null)
  const notes = roomNotes()
  // The failure of a notice is shown for a room not told yet, and for one read without a notice whose notice
  // was asked for and could not be said.
  const row = (r: RoomInfo, on: boolean, state: RoomState): ProgressRoomRow => ({ ...r, state, listed: on, told: notes.told(r.id), silent: notes.silent(r.id), notice: on && (!notes.told(r.id) || notes.silent(r.id)) ? notes.notice(r.id) : null, reading: on && notes.told(r.id) ? notes.reading(r.id) : null })
  // The chat of a voice room is not offered: a round reads text rooms and forums (lib/progress-rooms.ts readRoom).
  const rows: ProgressRoomRow[] = found.rooms.filter(r => r.kind !== 'voice' || listed.includes(r.id)).map(r => row(r, listed.includes(r.id), 'ok'))
  for (const id of listed) if (!found.rooms.some(r => r.id === id)) rows.push(row({ id, name: id, category: '', kind: 'text', type: 0, guild: '', readable: null }, true, unread ? 'unknown' : 'gone'))
  return { rooms: rows, servers, error: sv.error, notify, forums }
}

const small = (file: string): string | null => {
  try { const st = lstatSync(file); return st.isFile() && st.size < 200_000 ? readFileSync(file, 'utf8') : null } catch { return null }
}
// The address of the page as the bot noted it in notes/INDEX.md. Only an address on claude.ai of that
// exact shape is taken: the file is the bot's, and what it holds came from Discord.
export const pageAddress = (index: string | null) => /https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9-]{8,80}(?![A-Za-z0-9-])/.exec(index ?? '')?.[0] ?? null

// What the page needs to say whether a round will work now (the readiness card), besides the memory and
// the game repositories, which have answers of their own. Data only: the page words it.
export type ProgressSetup = {
  question: { round: number; expired: boolean } | null
  // failing: listed rooms that are told and whose last reading could not be made.
  rooms: { listed: number; untold: number; failing: number }
  // The rules a round's commit needs that the bot's own lists (allow and ask) do not cover
  // (lib/contract/round-rules.ts): with one missing a round stops at its commit, whatever else is ready.
  rules: string[]
  who: ReturnType<typeof whoCanRecord>
  advisor: string
  // Tools listed while the model is "ตามบอต": the bot then does the round itself, with all its tools.
  toolsIgnored: boolean
  // The commit of each game repository the last round recorded (its cursor.json).
  commits: Record<string, string>
  // A round that is written and not on GitHub (lib/memory-git.ts): the next order finishes it first.
  unfinished: { round: number; committed: boolean } | null
  // The round's model is dearer than the bot's, which the guard does not let a subagent use: the round runs on
  // `runs` instead. The setting's own help said so in one line, and the page let the choice stand (ADR-018 case 5).
  capped: { asked: string; runs: string } | null
}
// What the round asks for and what it will run on, when the two differ (lib/project.ts subagentChoice), by Claude
// Code's names (ADR-021). With no name that means the bot's own model, the bot does the round itself.
export function cappedOf(setting: string, botModel: unknown): { asked: string; runs: string } | null {
  const list = knownModels()
  const { runsOn, capped } = subagentChoice(setting, botModel, list)
  if (!capped) return null
  return { asked: nameOf(setting, list), runs: runsOn === null ? `${nameOf(String(botModel), list)} (บอตทำรอบเอง)` : nameOf(runsOn, list) }
}
// worker: who did the last round, as its settings file says: 'inherit' (the bot itself), the project's own subagent
// ('progress-recorder'), or the alias of the built-in one; workerName is Claude Code's name for that alias.
export type ProgressStateAnswer ={ state: 'no-memory' | 'no-data' | 'built' | 'not-built'; round: number | null; problems: string[]; worker: string | null; workerName: string | null; today: { rounds: number; left: number } | null; page: string | null; setup: ProgressSetup }
export function progressState(): ProgressStateAnswer {
  const home = activeHome()
  const p = settings().director.progress
  const notes = roomNotes()
  const perms = (readBotSettings().permissions ?? {}) as { allow?: unknown; ask?: unknown }
  const rules = [...(Array.isArray(perms.allow) ? perms.allow : []), ...(Array.isArray(perms.ask) ? perms.ask : [])].filter((r): r is string => typeof r === 'string')
  const setup: ProgressSetup = {
    question: null,
    rooms: { listed: p.channels.length, untold: p.channels.filter(id => !notes.told(id)).length, failing: p.channels.filter(id => notes.told(id) && !!notes.reading(id)?.error).length },
    rules: missingRoundRules(rules),
    who: whoCanRecord(roleDefs(), roundToolsLimited(p)),
    advisor: settings().bot.advisor,
    toolsIgnored: p.tools.length > 0 && p.model === 'inherit',
    commits: {},
    unfinished: null,
    capped: cappedOf(p.model, settings().bot.model),
  }
  const none = { round: null, problems: [], worker: null, workerName: null, today: null, page: null, setup }
  if (!home || !existsSync(join(home, 'repos', 'memory', '.git'))) return { state: 'no-memory', ...none }
  let file: Partial<ProgressSettingsFile> = {}
  try { file = JSON.parse(small(join(home, ...SETTINGS_FILE.split('/'))) ?? '{}') } catch { /* shown as unknown */ }
  const worker = file.subagent === null ? 'inherit' : file.subagent?.type === 'general-purpose' ? file.subagent.model : file.subagent?.type ?? null
  const workerName = file.subagent?.type === 'general-purpose' && typeof file.subagent.model === 'string' ? nameOf(file.subagent.model, knownModels()) : null
  const today = file.today ? { rounds: file.today.rounds, left: file.today.left } : null
  if (file.question && Number.isInteger(file.question.round)) setup.question = { round: file.question.round, expired: file.question.expired === true }
  if (file.unfinished && Number.isInteger(file.unfinished.round)) setup.unfinished = { round: file.unfinished.round, committed: file.unfinished.committed === true }
  // The bot writes cursor.json: only folder names and hex commits are taken.
  try {
    const repos = (JSON.parse(small(join(home, 'repos', 'memory', 'notes', 'progress', 'cursor.json')) ?? '{}') as { repos?: Record<string, { commit?: unknown }> }).repos ?? {}
    for (const [folder, r] of Object.entries(repos)) if (/^[a-z0-9][a-z0-9-]{0,39}$/.test(folder) && typeof r?.commit === 'string' && /^[0-9a-f]{7,64}$/.test(r.commit)) setup.commits[folder] = r.commit.slice(0, 7)
  } catch { /* none recorded */ }
  const page = pageAddress(small(join(home, 'repos', 'memory', 'notes', 'INDEX.md')))
  const report = reportHead(small(join(home, ...REPORT_FILE.split('/'))))
  if (report === null) return { state: 'no-data', ...none, worker, workerName, today, page }
  return { state: report.built ? 'built' : 'not-built', round: report.round, problems: report.built ? [] : report.problems, worker, workerName, today, page, setup }
}
