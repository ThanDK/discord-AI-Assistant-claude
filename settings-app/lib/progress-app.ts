// What the director page shows of /progress-record: the rooms that can be listed, and where the last
// round stands. Read-only answers put together from lib/progress-files.ts and lib/progress-rooms.ts.
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readBotSettings, readConfig, roleDefs } from './store'
import { settings } from './settings/service'
import { guildRooms, type RoomInfo } from './discord'
import { roomNotes, type ForumChoice, type NoticeFailure, type RoomReading } from './progress-rooms'
import { missingRoundRules } from './contract/round-rules'
import { REPORT_FILE, SETTINGS_FILE, activeHome, workerModel, type ProgressSettingsFile } from './progress-files'
import { reportHead } from './progress'
import type { RoleDef } from './settings/schema/roles'

// Who can run a round, from the same role settings the guard reads (bot/roles.json through the app): the
// command, and the git group, without which `cd repos/memory` and the memory's git are refused for anyone
// but an Admin (PEOPLE row 5: an Owner was refused that way). A round whose tools are limited runs the
// project's own subagent, which also takes the agents group. Labels, as the Roles page shows them.
export function whoCanRecord(defs: Record<string, RoleDef>, toolsLimited: boolean): { order: string[]; missing: { role: string; groups: string[] }[] } {
  const order: string[] = []
  const missing: { role: string; groups: string[] }[] = []
  for (const def of Object.values(defs)) {
    if (!def.commands.includes('*') && !def.commands.includes('/progress-record')) continue
    const lacks = [...(def.groups.includes('git.projects') ? [] : ['git.projects']), ...(toolsLimited && !def.groups.includes('agents') ? ['agents'] : [])]
    if (lacks.length) missing.push({ role: def.label, groups: lacks })
    else order.push(def.label)
  }
  return { order, missing }
}

// notice: why the app could not say its notice there, the last time it tried. reading: what the last reading
// of the room came to. Both only for a listed room; null when there is nothing to say.
// silent: read without a notice, by the owner's choice (ADR-018 D5).
export type ProgressRoomRow = RoomInfo & { listed: boolean; told: boolean; silent: boolean; notice: NoticeFailure | null; reading: RoomReading | null }
// Every room of the server that can be listed, and the listed ones that are no longer there (so they can be unticked),
// with the owner's choices of notice and of forum posts, which the page edits with the list.
export async function progressRooms(): Promise<{ rooms: ProgressRoomRow[]; error: string | null; notify: Record<string, boolean>; forums: Record<string, ForumChoice> }> {
  const { channels: listed, notify, forums } = settings().director.progress
  let all: RoomInfo[] = []
  let error: string | null = null
  try { all = await guildRooms(readConfig().guildId) } catch (e) { error = (e as Error).message }
  const notes = roomNotes()
  const row = (r: RoomInfo, on: boolean): ProgressRoomRow => ({ ...r, listed: on, told: notes.told(r.id), silent: notes.silent(r.id), notice: on && !notes.told(r.id) ? notes.notice(r.id) : null, reading: on && notes.told(r.id) ? notes.reading(r.id) : null })
  const rows: ProgressRoomRow[] = all.map(r => row(r, listed.includes(r.id)))
  for (const id of listed) if (!all.some(r => r.id === id)) rows.push(row({ id, name: id, category: '', kind: 'text' }, true))
  return { rooms: rows, error, notify, forums }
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
// What the round asks for and what it will run on, when the two differ.
export function cappedOf(setting: string, botModel: unknown): { asked: string; runs: string } | null {
  const runs = workerModel(setting, botModel)
  return runs !== null && runs !== setting ? { asked: setting, runs } : null
}
export type ProgressStateAnswer ={ state: 'no-memory' | 'no-data' | 'built' | 'not-built'; round: number | null; problems: string[]; worker: string | null; today: { rounds: number; left: number } | null; page: string | null; setup: ProgressSetup }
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
    who: whoCanRecord(roleDefs(), p.tools.length > 0 && p.model !== 'inherit'),
    advisor: settings().bot.advisor,
    toolsIgnored: p.tools.length > 0 && p.model === 'inherit',
    commits: {},
    unfinished: null,
    capped: cappedOf(p.model, settings().bot.model),
  }
  const none = { round: null, problems: [], worker: null, today: null, page: null, setup }
  if (!home || !existsSync(join(home, 'repos', 'memory', '.git'))) return { state: 'no-memory', ...none }
  let file: Partial<ProgressSettingsFile> = {}
  try { file = JSON.parse(small(join(home, ...SETTINGS_FILE.split('/'))) ?? '{}') } catch { /* shown as unknown */ }
  const worker = file.subagent === null ? 'inherit' : file.subagent?.type === 'general-purpose' ? file.subagent.model : file.subagent?.type ?? null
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
  if (report === null) return { state: 'no-data', ...none, worker, today, page }
  return { state: report.built ? 'built' : 'not-built', round: report.round, problems: report.built ? [] : report.problems, worker, today, page, setup }
}
