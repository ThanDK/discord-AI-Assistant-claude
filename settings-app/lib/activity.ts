// ROADMAP 2.3: the "Director activity" page, read-only. For each listed workspace, the newest
// Claude Code session of its folder (lib/transcripts.ts): when it last wrote and how large its
// context was at its last answer. The page adds today's counts (GET /api/usage?days=1) and the
// latest tool calls (GET /api/logs) itself. Stage 3 extends the page with the director's commands.
import { basename } from 'node:path'
import { workspaceHomePath, workspaceProfiles } from './store'
import { lastTurn, latestTranscript } from './transcripts'

export type WorkspaceActivity = {
  id: string
  label: string
  active: boolean
  session: { id: string; lastWrite: number; contextTokens: number | null } | null
}

export function directorActivity(): WorkspaceActivity[] {
  const { active, profiles } = workspaceProfiles()
  return Object.entries(profiles).map(([id, p]) => {
    const t = p.valid ? latestTranscript(workspaceHomePath(p.home)) : null
    return {
      id, label: p.label, active: id === active,
      session: t ? { id: basename(t.path, '.jsonl'), lastWrite: Math.round(t.mtimeMs), contextTokens: lastTurn(t.path)?.contextTokens ?? null } : null,
    }
  })
}
