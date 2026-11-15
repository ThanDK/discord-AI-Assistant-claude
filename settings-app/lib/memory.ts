// ROADMAP 2.2 (ADR-003 "การออกแบบ" 4-6): the director's clone of the team's memory repository,
// where tasks are Issues and workers commit their reports. The app clones it into the workspace in
// use (<home>/repos/memory), sets the clone's credential helper and git identity, and records the
// hash of the .git/config it wrote: the guard runs git push and gh issue there only while that
// file is unchanged (hooks/guard.ts). In safe mode owner/name is a bare repository in the data
// folder (<ROOT>/test-remotes), never GitHub.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, LOCAL_DIR, ROOT, SAFE, memoryRecordFile, readJson, workspaceHomePath, workspaceProfiles, writeGuardPolicy, writeJson } from './store'
import { settings } from './settings/service'
import { childEnv } from './script'
import { devlog } from './devlog'
import { MAX_FILE_BYTES, QUESTIONS_FILE, REPORT_FILE, STATUS_FILE, viewOf, type StatusView } from './progress'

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

export type MemoryRecord = { v: 1; repo: string; remote: string; config: string; at: number }
export type MemoryStatus = { repo: string; workspace: string; dir: string; cloned: boolean; ready: boolean; token: boolean | null; safe: boolean }

const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
// A local test remote may come back with other slashes or case; a GitHub URL must match exactly.
const sameRemote = (a: string, b: string) => (SAFE ? a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase() : a === b)

async function git(what: string, args: string[], cwd?: string): Promise<string> {
  const proc = Bun.spawn(['git', ...args], {
    cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0', ...tokenEnv() },
  })
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill() }, settings().system.scriptTimeoutSec * 1000)
  try { await proc.exited } finally { clearTimeout(timer) }
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  if (timedOut) throw new HttpError(504, `git ${what} ใช้เวลานานเกินไป`)
  if (proc.exitCode !== 0) throw new HttpError(502, `git ${what} ไม่สำเร็จ: ${(err || out).trim().slice(0, 300)}`)
  return out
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
  return { repo, workspace: id, dir, cloned, ready, token: SAFE ? null : !!tokenEnv().GH_TOKEN, safe: SAFE }
}

// Clones the repository the setting names into the workspace in use, or checks an existing clone
// is that repository; then writes the clone's credential helper and identity, records the hash of
// its .git/config and rewrites the guard policy with it. Never removes or overwrites a folder.
let busy = false
export async function setupMemory(): Promise<MemoryStatus> {
  if (busy) throw new HttpError(409, 'กำลังเตรียม repo memory อยู่ รอให้เสร็จก่อน')
  busy = true
  try {
    const repo = settings().director.memoryRepo
    const { id, home } = inUse()
    if (!home) throw new HttpError(409, `workspace ${id} ไม่อยู่ในรายการหรือโฟลเดอร์ไม่ถูกต้อง`)
    if (!SAFE && !tokenEnv().GH_TOKEN) throw new HttpError(409, 'ยังไม่มี token ของ repo memory: ดับเบิลคลิก setup-memory-token.cmd บนคอมที่รันบอต')
    const dir = memoryDir(home)
    const remote = memoryRemote(repo)
    if (!existsSync(dir)) {
      await git('clone', ['-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`, ...NO_LFS.flatMap(([k, v]) => ['-c', `${k}=${v}`]), 'clone', '--no-hardlinks', '--', remote, dir])
    } else {
      const g = join(dir, '.git')
      const st = existsSync(g) ? lstatSync(g) : null
      if (!st || st.isSymbolicLink() || !st.isDirectory()) throw new HttpError(409, `${dir} มีอยู่แล้วแต่ไม่ใช่ clone ของ repo: ย้ายหรือลบเองก่อน`)
      const origin = (await git('config', ['config', '--local', '--get', 'remote.origin.url'], dir)).trim()
      if (!sameRemote(origin, remote)) throw new HttpError(409, `${dir} เป็น clone ของ ${origin} ไม่ใช่ ${repo}: ย้ายหรือลบเองก่อน`)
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
    const rec: MemoryRecord = { v: 1, repo, remote, config: sha256(join(dir, '.git', 'config')), at: Date.now() }
    writeJson(memoryRecordFile(id), rec)
    writeGuardPolicy(id, home)
    devlog.info('memory.setup', { workspace: id, repo })
    return memoryStatus()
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
