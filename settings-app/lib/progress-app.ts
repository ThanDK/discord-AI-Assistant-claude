// What the director page shows of /progress-record: the rooms that can be listed, and where the last
// round stands. Read-only answers put together from lib/progress-files.ts and lib/progress-rooms.ts.
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readConfig } from './store'
import { settings } from './settings/service'
import { guildRooms, type RoomInfo } from './discord'
import { isNotified } from './progress-rooms'
import { REPORT_FILE, SETTINGS_FILE, activeHome, type ProgressSettingsFile } from './progress-files'

export type ProgressRoomRow = RoomInfo & { listed: boolean; told: boolean }
// Every room of the server that can be listed, and the listed ones that are no longer there (so they can be unticked).
export async function progressRooms(): Promise<{ rooms: ProgressRoomRow[]; error: string | null }> {
  const listed = settings().director.progress.channels
  let all: RoomInfo[] = []
  let error: string | null = null
  try { all = await guildRooms(readConfig().guildId) } catch (e) { error = (e as Error).message }
  const rows: ProgressRoomRow[] = all.map(r => ({ ...r, listed: listed.includes(r.id), told: isNotified(r.id) }))
  for (const id of listed) if (!all.some(r => r.id === id)) rows.push({ id, name: id, category: '', kind: 'text', listed: true, told: isNotified(id) })
  return { rooms: rows, error }
}

const small = (file: string): string | null => {
  try { const st = lstatSync(file); return st.isFile() && st.size < 200_000 ? readFileSync(file, 'utf8') : null } catch { return null }
}
// The address of the page as the bot noted it in notes/INDEX.md. Only an address on claude.ai of that
// exact shape is taken: the file is the bot's, and what it holds came from Discord.
export const pageAddress = (index: string | null) => /https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9-]{8,80}(?![A-Za-z0-9-])/.exec(index ?? '')?.[0] ?? null

export type ProgressStateAnswer = { state: 'no-memory' | 'no-data' | 'built' | 'not-built'; round: number | null; problems: string[]; worker: string | null; today: { rounds: number; left: number } | null; page: string | null }
export function progressState(): ProgressStateAnswer {
  const home = activeHome()
  const none = { round: null, problems: [], worker: null, today: null, page: null }
  if (!home || !existsSync(join(home, 'repos', 'memory', '.git'))) return { state: 'no-memory', ...none }
  let file: Partial<ProgressSettingsFile> = {}
  try { file = JSON.parse(small(join(home, ...SETTINGS_FILE.split('/'))) ?? '{}') } catch { /* shown as unknown */ }
  const worker = file.subagent === null ? 'inherit' : file.subagent?.type === 'general-purpose' ? file.subagent.model : file.subagent?.type ?? null
  const today = file.today ? { rounds: file.today.rounds, left: file.today.left } : null
  const page = pageAddress(small(join(home, 'repos', 'memory', 'notes', 'INDEX.md')))
  const report = small(join(home, ...REPORT_FILE.split('/')))
  if (report === null) return { state: 'no-data', ...none, worker, today, page }
  const round = /^round: (\d+)$/m.exec(report)
  const built = /^state: built$/m.test(report)
  const problems = built ? [] : report.split('\n---')[0].split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2))
  return { state: built ? 'built' : 'not-built', round: round ? Number(round[1]) : null, problems, worker, today, page }
}
