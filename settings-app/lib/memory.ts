// ROADMAP 2.2 (ADR-003 "การออกแบบ" 4-6): the director's clone of the team's memory repository,
// where tasks are Issues and workers commit their reports. The app clones it into the workspace in
// use (<home>/repos/memory), sets the clone's credential helper and git identity, and records the
// hash of the .git/config it wrote: the guard runs git push and gh issue there only while that
// file is unchanged (hooks/guard.ts). In safe mode owner/name is a bare repository in the data
// folder (<ROOT>/test-remotes), never GitHub.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, LOCAL_DIR, ROOT, SAFE, memoryRecordFile, readJson, workspaceHomePath, workspaceProfiles, writeGuardPolicy, writeJson } from './store'
import { settings } from './settings/service'
import { childEnv } from './script'
import { devlog } from './devlog'
import { MAX_FILE_BYTES, QUESTIONS_FILE, REPORT_FILE, STATUS_FILE, viewOf, type StatusView } from './progress'
import { gitCause, point, scrub, short } from './git-explain'
import { cloneState } from './memory-git'

export const memoryDir = (home: string) => join(home, 'repos', 'memory')
export function memoryRemote(repo: string): string {
  const [owner, name] = repo.split('/')
  return SAFE ? join(ROOT, 'test-remotes', owner, `${name}.git`) : `https://github.com/${owner}/${name}.git`
}

// The director's fine-grained token (ADR-003 4), entered on this PC with `discord-bot.ps1
// memory-token`. Never sent to the page: the app's own git runs and the bot get it as GH_TOKEN.
export const MEMORY_TOKEN_FILE = join(LOCAL_DIR, 'memory-token')
const TOKEN_SHAPE = /^github_pat_[A-Za-z0-9_]{20,255}$/
function tokenEnv(): { GH_TOKEN?: string } {
  if (SAFE) return {}
  try {
    const t = readFileSync(MEMORY_TOKEN_FILE, 'utf8').trim()
    return TOKEN_SHAPE.test(t) ? { GH_TOKEN: t } : {}
  } catch { return {} }
}
// When the token file was last written, or null when there is none. Its time only, never its content.
function tokenTime(): number | null {
  try { return statSync(MEMORY_TOKEN_FILE).mtimeMs } catch { return null }
}

// git asks this helper for the password of the https remote, and it answers from GH_TOKEN, for
// https://github.com only: a URL the bot can steer (an .lfsconfig it writes) gets nothing (2.2
// security verifier, MEDIUM-2/3). The empty helper set before it drops every helper configured
// elsewhere (Git Credential Manager, gh's github.com helper), so no other GitHub login is used.
export const CREDENTIAL_HELPER = '!f() { test "$1" = get || return 0; p=; h=; while read -r l; do case "$l" in protocol=https) p=1;; host=github.com) h=1;; esac; done; test -n "$p" && test -n "$h" && echo username=x-access-token && echo "password=$GH_TOKEN"; }; f'
// Git LFS off in this clone: a .gitattributes the bot writes would otherwise run git-lfs, which
// edits .git/config (the guard then stops every memory command until the next set up) and talks
// to the URL an .lfsconfig names. The director only commits notes; nothing there needs LFS.
const NO_LFS: [string, string][] = [['filter.lfs.process', ''], ['filter.lfs.clean', ''], ['filter.lfs.smudge', ''], ['filter.lfs.required', 'false']]
// The director's commits are not the owner's: an identity of its own (.invalid never resolves).
const IDENTITY = { name: 'Director', email: 'director@invalid' }

// What GitHub answered the last time the owner pressed "เตรียม repo memory" (the use audit of 2026-11-14,
// finding 6: set-up and "ready" never asked the remote, so an empty repository, an expired token and a
// repository that was removed all showed ready, and every round stopped at its first pull):
//   ok           the branch the clone pulls is there
//   empty        the repository has no commit, or not the branch the clone pulls
//   refused      GitHub would not take the token, or shows no such repository to it
//   unreachable  GitHub could not be asked
// It is the answer of that one moment, kept with its time; `recheck` is said in its place once it is known to
// be old (a new token was saved after a refusal).
export type RemoteState = 'ok' | 'empty' | 'refused' | 'unreachable'
export type RemoteAnswer = { state: RemoteState; at: number; error: string | null }
export type MemoryRecord = { v: 1; repo: string; remote: string; config: string; at: number; asked?: RemoteAnswer }
// tokenAt: when the token file was last written. The bot gets the token when it starts, so one saved after
// the bot's start is not the one the bot holds (the page compares it with the bot's start time).
export type MemoryStatus = { moved?: string | null; repo: string; workspace: string; dir: string; cloned: boolean; ready: boolean; token: boolean | null; safe: boolean; remote: { state: RemoteState | 'recheck'; at: number; error: string | null } | null; tokenAt: number | null }

const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
// A local test remote may come back with other slashes or case; a GitHub URL must match exactly.
const sameRemote = (a: string, b: string) => (SAFE ? a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase() : a === b)

type Ran = { code: number; out: string; err: string; timedOut: boolean }
async function run(args: string[], cwd?: string): Promise<Ran> {
  const proc = Bun.spawn(['git', ...args], {
    cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0', ...tokenEnv() },
  })
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill() }, settings().system.scriptTimeoutSec * 1000)
  // The pipes are read while git runs: one that waited for the exit could fill and stall git.
  const out = new Response(proc.stdout).text()
  const err = new Response(proc.stderr).text()
  try { await proc.exited } finally { clearTimeout(timer) }
  return { code: proc.exitCode ?? 1, out: await out, err: await err, timedOut }
}
// What a person is told when GitHub is the reason: said by cause, in words that name what to do. The same
// sorting of git's text as for the game's repositories (lib/git-explain.ts).
const REMOTE_TEXT: Record<Exclude<RemoteState, 'ok'>, string> = {
  empty: 'repo memory บน GitHub ยังไม่มีไฟล์: คัดลอกไฟล์จากโฟลเดอร์ worker-kit/memory-repo ขึ้น repo นี้ก่อน แล้วกด "เตรียม repo memory" อีกครั้ง',
  refused: 'GitHub ไม่รับ token ของ repo memory (หมดอายุ หรือเข้า repo นี้ไม่ได้) หรือไม่มี repo ชื่อนี้: ดับเบิลคลิก setup-memory-token.cmd บนคอมที่รันบอต ใส่ token ใหม่ แล้วกด "เตรียม repo memory" อีกครั้ง',
  unreachable: 'ติดต่อ repo memory บน GitHub ไม่ได้ (เน็ตหลุด หรือ repo ถูกลบหรือเปลี่ยนชื่อ): ลองกด "เตรียม repo memory" อีกครั้ง',
}
// Exported for its test: GitHub's refusal of a token cannot be made on this PC, only its text.
export const remoteOf = (r: Ran): Exclude<RemoteState, 'ok'> => {
  const cause = r.timedOut ? 'network' : gitCause(scrub(r))
  return cause === 'auth' ? 'refused' : cause === 'empty' ? 'empty' : 'unreachable'
}
async function git(what: string, args: string[], cwd?: string): Promise<string> {
  const r = await run(args, cwd)
  if (r.timedOut) throw new HttpError(504, `git ${what} ใช้เวลานานเกินไป`)
  if (r.code !== 0) {
    // A clone is the first time GitHub is asked: its refusal is said as what to do, not as git's own line.
    const cause = what === 'clone' ? gitCause(scrub(r)) : 'other'
    if (cause === 'auth') throw new HttpError(502, REMOTE_TEXT.refused)
    if (cause === 'network') throw new HttpError(502, REMOTE_TEXT.unreachable)
    throw new HttpError(502, `git ${what} ไม่สำเร็จ: ${short(point(scrub(r)), 300)}`)
  }
  return r.out
}
// Asks the remote which branches it has, and nothing else: no fetch and no pull, because a change of
// .git/FETCH_HEAD is how the app knows the bot started a round (lib/progress-files.ts), and a fetch of the
// app's own would start one for nobody. `ok` only when the branch this clone pulls is there: a repository
// whose files were pushed to another branch fails the round's pull the same way an empty one does.
async function askRemote(dir: string): Promise<RemoteAnswer> {
  const at = Date.now()
  const r = await run(['ls-remote', '--heads', 'origin'], dir)
  if (r.timedOut || r.code !== 0) { const state = remoteOf(r); return { state, at, error: `${REMOTE_TEXT[state]}${state === 'unreachable' ? ` · git บอกว่า: ${short(point(scrub(r)), 160)}` : ''}` } }
  const heads = r.out.split('\n').flatMap(l => { const m = /^[0-9a-f]{40,64}\trefs\/heads\/(.+)$/.exec(l.trim()); return m ? [m[1]] : [] })
  let branch = 'main'
  try { branch = /^ref: refs\/heads\/(.+)$/.exec(readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim())?.[1] ?? branch } catch { /* as git names it by default */ }
  if (heads.includes(branch)) return { state: 'ok', at, error: null }
  return { state: 'empty', at, error: heads.length ? `repo memory บน GitHub ไม่มี branch ${branch} (มี: ${heads.slice(0, 5).join(', ')}): ไฟล์ต้องอยู่ใน branch ${branch} ซึ่งเป็น branch ที่บอตดึง แล้วกด "เตรียม repo memory" อีกครั้ง` : REMOTE_TEXT.empty }
}

function inUse(): { id: string; home: string | null } {
  const { active, profiles } = workspaceProfiles()
  const p = profiles[active]
  return { id: active, home: p?.valid ? workspaceHomePath(p.home) : null }
}

// /status (docs/HANDOFF-progress-record.md 10.3): what the bot last recorded, from the clone of the
// workspace in use. Two files on this PC and nothing else, so a slash command can answer in time. A
// link, a folder or a file over the limit is not read: the bot can write in its own clone.
function textOf(file: string): string | null | 'too-big' {
  try {
    const st = lstatSync(file)
    if (!st.isFile()) return null
    if (st.size > MAX_FILE_BYTES) return 'too-big'
    return readFileSync(file, 'utf8')
  } catch { return null }
}
// `home`: the bot's folder the clone is in, where the app's report of the round is (.claude/progress-report.md).
// Only an Admin can write there (the guard), so what it says of a round is the app's own word.
export function progressFiles(dir: string, home?: string): StatusView {
  // A report over the size limit comes back as the words 'too-big', which is no report: the round is then shown as before.
  const report = home ? textOf(join(home, ...REPORT_FILE.split('/'))) : null
  return viewOf(textOf(join(dir, ...STATUS_FILE.split('/'))), textOf(join(dir, ...QUESTIONS_FILE.split('/'))), report)
}
export function progressView(): StatusView {
  const m = memoryStatus()
  const { home } = inUse()
  return m.cloned ? progressFiles(m.dir, home ?? undefined) : { state: 'no-memory' }
}

export function memoryStatus(): MemoryStatus {
  const repo = settings().director.memoryRepo
  const { id, home } = inUse()
  const dir = home ? memoryDir(home) : ''
  const config = join(dir, '.git', 'config')
  const cloned = !!home && existsSync(config)
  const rec = readJson<Partial<MemoryRecord> | null>(memoryRecordFile(id), null)
  const ready = cloned && rec?.repo === repo && rec?.config === sha256(config)
  const tokenAt = tokenTime()
  return { repo, workspace: id, dir, cloned, ready, token: SAFE ? null : !!tokenEnv().GH_TOKEN, safe: SAFE, remote: ready ? remoteNow(rec?.asked, tokenAt) : null, tokenAt }
}
// The kept answer, as it can still be trusted. A refusal from before the token file was last written is of
// the token before: said as "ask again", not as a refusal of the new one.
const STATES: readonly string[] = ['ok', 'empty', 'refused', 'unreachable']
function remoteNow(asked: unknown, tokenAt: number | null): MemoryStatus['remote'] {
  const a = asked as Partial<RemoteAnswer> | null | undefined
  if (!a || typeof a.at !== 'number' || !STATES.includes(String(a.state))) return null
  const stale = a.state === 'refused' && tokenAt !== null && tokenAt > a.at
  return { state: stale ? 'recheck' : a.state!, at: a.at, error: stale ? null : typeof a.error === 'string' ? a.error.slice(0, 500) : null }
}

// Clones the repository the setting names into the workspace in use, or checks an existing clone
// is that repository; then writes the clone's credential helper and identity, records the hash of
// its .git/config and rewrites the guard policy with it. Never removes or overwrites a folder.
let busy = false
// Where the clone of a memory repository the owner no longer names is put, outside every bot folder.
export const PREVIOUS_DIR = join(ROOT, 'memory-previous')
// ADR-018 D6: the owner named another memory repository. The clone of the old one was left for the owner to move
// or delete by hand; now the app moves it out of the bot's folder, never deletes it, and only when nothing of it
// would be lost: no round written and not on GitHub, nothing committed and not pushed (lib/memory-git.ts).
export function setAside(dir: string, origin: string, now = Date.now()): string {
  const st = cloneState(dir)
  if (!st || st.dirty.length || st.unpushed === null || st.unpushed.length) {
    const left = st ? st.dirty.length + (st.unpushed?.length ?? 0) : 0
    throw new HttpError(409, `clone ของ ${origin} ยังมีงานที่ไม่ได้ขึ้น GitHub${left ? ` (${left} รายการ)` : ''} หรืออ่านสถานะไม่ได้: สั่ง /progress-record ให้รอบที่ค้างจบก่อน หรือย้ายโฟลเดอร์ ${dir} เอง แล้วกดเตรียมอีกครั้ง`)
  }
  const name = (origin.split(/[/\\:]/).filter(Boolean).at(-1) ?? 'memory').replace(/\.git$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 60) || 'memory'
  const to = join(PREVIOUS_DIR, `${name}-${now}`)
  mkdirSync(PREVIOUS_DIR, { recursive: true })
  renameSync(dir, to)
  devlog.info('memory.setAside', { result: 'moved' })
  return to
}

export async function setupMemory(): Promise<MemoryStatus> {
  if (busy) throw new HttpError(409, 'กำลังเตรียม repo memory อยู่ รอให้เสร็จก่อน')
  busy = true
  let moved: string | null = null
  try {
    const repo = settings().director.memoryRepo
    const { id, home } = inUse()
    if (!home) throw new HttpError(409, `workspace ${id} ไม่อยู่ในรายการหรือโฟลเดอร์ไม่ถูกต้อง`)
    if (!SAFE && !tokenEnv().GH_TOKEN) throw new HttpError(409, 'ยังไม่มี token ของ repo memory: ดับเบิลคลิก setup-memory-token.cmd บนคอมที่รันบอต')
    const dir = memoryDir(home)
    const remote = memoryRemote(repo)
    if (existsSync(dir)) {
      const g = join(dir, '.git')
      const st = existsSync(g) ? lstatSync(g) : null
      if (!st || st.isSymbolicLink() || !st.isDirectory()) throw new HttpError(409, `${dir} มีอยู่แล้วแต่ไม่ใช่ clone ของ repo: ย้ายหรือลบเองก่อน`)
      const origin = (await git('config', ['config', '--local', '--get', 'remote.origin.url'], dir)).trim()
      if (!sameRemote(origin, remote)) moved = setAside(dir, origin)
    }
    if (!existsSync(dir)) {
      try {
        await git('clone', ['-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`, ...NO_LFS.flatMap(([k, v]) => ['-c', `${k}=${v}`]), 'clone', '--no-hardlinks', '--', remote, dir])
      } catch (e) {
        // The new repository could not be cloned (a token made for the old one only, a name typed wrong). The
        // clone that was just moved aside goes back where it was, so a failed press changes nothing; before
        // 2026-11-15 it stayed moved and the answer said only that GitHub refused (the audit, A1).
        if (!moved) throw e
        const why = (e as Error).message
        const status = e instanceof HttpError ? e.status : 502
        try {
          rmSync(dir, { recursive: true, force: true })
          renameSync(moved, dir)
        } catch {
          throw new HttpError(status, `${why} · clone ของ repo เดิมถูกย้ายไปที่ ${moved} และย้ายกลับไม่ได้: ย้ายโฟลเดอร์นั้นกลับมาที่ ${dir} เอง`)
        }
        devlog.warn('memory.setAside', { result: 'moved back' })
        throw new HttpError(status, `${why} · clone ของ repo เดิมยังอยู่ที่เดิม ไม่มีอะไรเปลี่ยน`)
      }
    }
    await git('config', ['config', '--local', '--replace-all', 'credential.helper', ''], dir)
    await git('config', ['config', '--local', '--add', 'credential.helper', CREDENTIAL_HELPER], dir)
    for (const [k, v] of NO_LFS) await git('config', ['config', '--local', k, v], dir)
    // No git hook runs in the clone: hooks an earlier git-lfs left in .git/hooks would still call
    // the URL a bot-written .lfsconfig names and edit .git/config (2.2 security verifier, second
    // pass). The folder is empty and inside .git, where the guard lets the bot write nothing.
    const noHooks = join(dir, '.git', 'no-hooks')
    mkdirSync(noHooks, { recursive: true })
    await git('config', ['config', '--local', 'core.hooksPath', noHooks.replace(/\\/g, '/')], dir)
    await git('config', ['config', '--local', 'user.name', IDENTITY.name], dir)
    await git('config', ['config', '--local', 'user.email', IDENTITY.email], dir)
    // Asked once, here, where the owner has just pressed the button and reads the answer. The clone is ready
    // for the guard whatever GitHub says; what GitHub said is kept beside it for the page.
    const asked = await askRemote(dir)
    const rec: MemoryRecord = { v: 1, repo, remote, config: sha256(join(dir, '.git', 'config')), at: Date.now(), asked }
    writeJson(memoryRecordFile(id), rec)
    writeGuardPolicy(id, home)
    devlog[asked.state === 'ok' ? 'info' : 'warn']('memory.setup', { workspace: id, repo, remote: asked.state })
    // `moved`: where the clone of the repository named before went (ADR-018 D6), for the page to say.
    return { ...memoryStatus(), moved }
  } finally {
    busy = false
  }
}

// A record of another repository than the setting names (changed on the page or by hand) is
// dropped and that workspace's guard policy rewritten without it: the bot's git and gh stop in the
// old clone until the new repository is set up.
export function reconcileMemory(): void {
  const repo = settings().director.memoryRepo
  for (const [id, p] of Object.entries(workspaceProfiles().profiles)) {
    const file = memoryRecordFile(id)
    const rec = readJson<Partial<MemoryRecord> | null>(file, null)
    if (!rec || rec.repo === repo) continue
    rmSync(file, { force: true })
    if (p.valid) writeGuardPolicy(id, workspaceHomePath(p.home))
    devlog.warn('memory.forget', { workspace: id, repo: rec.repo })
  }
}
