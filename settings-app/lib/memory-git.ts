// What the app asks git about the bot's clone of the memory repository, read-only (the use audit of
// 2026-11-14, findings 20 and 21):
//
//   pulled      a file as the round's pull brought it (FETCH_HEAD), which the bot's own commit does not move:
//               the rows of history.json a round may not rewrite are compared with it
//   state       which files under notes/ are written and not committed, and which commits are not on GitHub:
//               from these the app tells a round that was written and never committed, pushed or announced
//
// The bot can write in this clone, so git runs here as it does in the app's own clones (quiet() of
// lib/sources/git/options.ts: no hook, no fsmonitor, no LFS filter), with no token, never above the clone's
// own folder, and with --no-optional-locks: a plain `git status` takes the index lock, and the bot's own
// `git add` in the same second would fail on it. Nothing is fetched, written or staged. Asked on events, never
// every second, and never of a folder that is no repository (the tests' clones are a bare `.git` folder): no
// program starts.
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { childEnv } from './script'
import { devlog } from './infra/devlog'
import { NO_HOOKS, quiet } from './sources/git/options'

const LIMIT_MS = 10_000
// A file the app compares is a few kilobytes; one far over that is not read back from git.
const MAX_BYTES = 8 * 1024 * 1024

type Ran = { code: number; out: string }
function git(clone: string, args: string[]): Ran {
  mkdirSync(NO_HOOKS, { recursive: true })
  const p = Bun.spawnSync(['git', '--no-optional-locks', ...quiet(), ...args], {
    cwd: clone, stdin: 'ignore', stdout: 'pipe', stderr: 'ignore', timeout: LIMIT_MS, maxBuffer: MAX_BYTES,
    env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0', GIT_CEILING_DIRECTORIES: dirname(clone) },
  })
  return { code: p.exitCode ?? 1, out: p.stdout.toString() }
}
const isRepo = (clone: string) => { try { return statSync(join(clone, '.git', 'objects')).isDirectory() } catch { return false } }

// `known: false`: it cannot be told (no pull yet, not a repository, git failed), so nothing is compared.
// `known: true, text: null`: the pulled version has no such file.
export type Pulled = { known: false } | { known: true; text: string | null }
export function pulledFile(clone: string, rel: string): Pulled {
  if (!isRepo(clone) || !existsSync(join(clone, '.git', 'FETCH_HEAD'))) return { known: false }
  if (!/^[\w./-]+$/.test(rel) || rel.split('/').includes('..')) return { known: false }
  try {
    if (git(clone, ['rev-parse', '--verify', '-q', 'FETCH_HEAD^{commit}']).code !== 0) return { known: false }
    // The tree first: a commit that is there and holds no such file is an answer, not a failure.
    const listed = git(clone, ['ls-tree', '-z', '--name-only', 'FETCH_HEAD', '--', rel])
    if (listed.code !== 0) return { known: false }
    if (!listed.out.split('\0').includes(rel)) return { known: true, text: null }
    const blob = git(clone, ['cat-file', 'blob', `FETCH_HEAD:${rel}`])
    return blob.code === 0 ? { known: true, text: blob.out } : { known: false }
  } catch (e) {
    devlog.warn('memory-git', { result: 'pulled not read', error: (e as Error).message })
    return { known: false }
  }
}

// dirty: the paths under notes/ that differ from the last commit, untracked ones included, in the form
// `git add` takes. unpushed: the subjects of the commits GitHub does not have, as far as the clone knows
// from its last pull or push; null when the branch follows nothing.
export type CloneState = { dirty: string[]; unpushed: string[] | null }
export function cloneState(clone: string): CloneState | null {
  if (!isRepo(clone)) return null
  try {
    const st = git(clone, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all', '--', 'notes'])
    if (st.code !== 0) return null
    const dirty: string[] = []
    let ahead: number | null = null
    const parts = st.out.split('\0')
    for (let i = 0; i < parts.length; i++) {
      const rec = parts[i]
      const ab = /^# branch\.ab \+(\d+) -\d+$/.exec(rec)
      if (ab) ahead = Number(ab[1])
      // "1 <XY> ... <path>", "u <XY> ... <path>" and "? <path>"; a rename ("2 ...") is followed by the old path.
      const path = rec.startsWith('? ') ? rec.slice(2) : /^1 (?:\S+ ){7}(.+)$/s.exec(rec)?.[1] ?? /^u (?:\S+ ){9}(.+)$/s.exec(rec)?.[1] ?? /^2 (?:\S+ ){8}(.+)$/s.exec(rec)?.[1] ?? null
      if (rec.startsWith('2 ')) i++
      if (path) dirty.push(path)
    }
    let unpushed: string[] | null = null
    if (ahead === 0) unpushed = []
    else if (ahead !== null) {
      const log = git(clone, ['log', '--no-color', '-n', '50', '--format=%s', '@{upstream}..HEAD'])
      unpushed = log.code === 0 ? log.out.split('\n').map(l => l.trim()).filter(Boolean) : null
    }
    return { dirty, unpushed }
  } catch (e) {
    devlog.warn('memory-git', { result: 'state not read', error: (e as Error).message })
    return null
  }
}

export type MemoryGit = { pulled: typeof pulledFile; state: typeof cloneState }
export const memoryGit: MemoryGit = { pulled: pulledFile, state: cloneState }

// A round that was written and is not on GitHub: its status.json is not committed, or its commit was never
// pushed. `paths`: every written file under notes/ that no commit holds yet, in the one form the guard takes
// after `git add`. `committed`: the round's own file is in a commit, which only waits to be pushed.
// Null when there is none, when a round waits for an answer (its questions are committed apart), or when git
// could not say. Keyed on the round's own file and its own commit: the asset ledger the app stages between
// rounds, and a report the app built again, are written and not committed too, and are no round.
export type Unfinished = { round: number; paths: string[]; committed: boolean }
const STATUS = 'notes/progress/status.json'
const ADDABLE = /^notes\/[\w./-]+$/
export function unfinishedOf(round: number | null, waiting: boolean, state: CloneState | null): Unfinished | null {
  if (round === null || waiting || !state) return null
  const written = state.dirty.includes(STATUS)
  const name = `progress-${String(round).padStart(4, '0')}`
  const waits = (state.unpushed ?? []).some(s => s === name || s === `${name}-page`)
  if (!written && !waits) return null
  return { round, paths: state.dirty.filter(p => ADDABLE.test(p) && !p.split('/').includes('..')).sort(), committed: !written }
}
