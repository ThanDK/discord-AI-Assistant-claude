// Where Claude Code keeps the sessions of a folder, and what the newest one says (W2 resume; the
// usage page reads the same files later). Observed on this PC with Claude Code 2.x on 2026-11-04,
// not a documented interface: ~/.claude/projects/<the folder's full path with every character
// other than A-Z, a-z and 0-9 replaced by "-">/<session id>.jsonl, one JSON object per line; each
// assistant line carries the folder it ran in (`cwd`) and `message.usage`. Anything that does not
// match reads as unknown, and an unknown session is never resumed. A test instance (safe mode)
// keeps its own folder inside its data copy, like WORKSPACES_ROOT; a bot with a Claude Code folder of
// its own (docs/LOCAL-RUN.md) keeps them there; discord-bot.ps1 ($ProjectsDir, Test-ResumePath)
// repeats the folder rule.
import { closeSync, fstatSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { botConfigDir } from './store'
import { ROOT, SAFE } from './infra/paths'

export const projectsDirFor = (o: { safe: boolean; root: string; configDir: string; home: string }) =>
  (o.safe ? join(o.root, 'claude-projects') : join(o.configDir || join(o.home, '.claude'), 'projects'))
export const projectsDir = () => projectsDirFor({ safe: SAFE, root: ROOT, configDir: botConfigDir(), home: homedir() })
export const SESSION_FILE = /^[A-Za-z0-9-]{1,80}\.jsonl$/
export const projectDirOf = (folder: string) => join(projectsDir(), resolve(folder).replace(/[^A-Za-z0-9]/g, '-'))

export type Transcript = { path: string; mtimeMs: number; size: number }

// The most recently written session file of a folder, or null.
export function latestTranscript(folder: string): Transcript | null {
  const dir = projectDirOf(folder)
  let names: string[]
  try { names = readdirSync(dir) } catch { return null }
  let best: Transcript | null = null
  for (const name of names) {
    if (!SESSION_FILE.test(name)) continue
    try {
      const st = statSync(join(dir, name))
      if (st.isFile() && (!best || st.mtimeMs > best.mtimeMs)) best = { path: join(dir, name), mtimeMs: st.mtimeMs, size: st.size }
    } catch { /* removed meanwhile */ }
  }
  return best
}

// The session's last main-thread answer: its context size (input + cache read + cache write
// tokens) and the folder it ran in. Only the end of the file is read.
export function lastTurn(file: string, tailBytes = 1 << 20): { contextTokens: number; cwd: string } | null {
  let text: string
  let fd = -1
  try {
    fd = openSync(file, 'r')
    const size = fstatSync(fd).size
    const start = Math.max(0, size - tailBytes)
    const buf = Buffer.alloc(size - start)
    readSync(fd, buf, 0, buf.length, start)
    text = buf.toString('utf8')
    // The first line of a tail is usually cut in the middle.
    if (start > 0) text = text.slice(text.indexOf('\n') + 1)
  } catch {
    return null
  } finally {
    if (fd >= 0) closeSync(fd)
  }
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"usage"')) continue
    let o: any
    try { o = JSON.parse(lines[i]) } catch { continue }
    const u = o?.message?.usage
    if (o?.type !== 'assistant' || o.isSidechain === true || !u || typeof u !== 'object' || typeof o.cwd !== 'string') continue
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
    return { contextTokens: n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens), cwd: o.cwd }
  }
  return null
}
