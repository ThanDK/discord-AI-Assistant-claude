// The game's repositories, for /progress-record to compare with what was said and to count assets
// (docs/ADR-015-game-repo-for-progress.md, the creator 2026-11-14: "repo game เราจะอ่านแค่ .doc" and
// "อ่านได้พวก assests"). The app clones each one the setting names into <ROOT>/game-clones/<folder>,
// outside every bot folder, and pulls it; the bot never sees the clone. What the bot may read (documents,
// assets, game data, never code) is copied out of it by lib/game-prepare.ts.
//
// The clone is the app's alone, but the app's git carries a token, so before every git run it asks of the
// clone's config what the guard asks of a project repository: nothing in it but what a plain clone writes
// (review of 2026-11-11, finding 3). The token, the empty hooks folder and "no LFS" ride on each git
// command as -c options, which git does not store. The token is the app's alone (.local/game-token,
// `discord-bot.ps1 game-token`).
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, LOCAL_DIR, ROOT, SAFE, readJson, workspaceProfiles, writeJson } from './store'
import { settings } from './settings/service'
import { repoFolder } from './settings/schema/director'
import { childEnv } from './script'
import { devlog } from './devlog'
import { CREDENTIAL_HELPER } from './memory'
import { headOf } from './git-head'
import { gitCause, point, scrub, short } from './git-explain'

export const GAME_TOKEN_FILE = join(LOCAL_DIR, 'game-token')
// Outside every bot folder: the guard lets no one but an Admin read there (docs/ADR-015 decision 1).
export const CLONES_DIR = join(ROOT, 'game-clones')
export const cloneDirOf = (folder: string) => join(CLONES_DIR, folder)
const STATE_FILE = join(CLONES_DIR, 'state.json')
const TOKEN_SHAPE = /^github_pat_[A-Za-z0-9_]{20,255}$/
function token(): string | null {
  if (SAFE) return null
  try {
    const t = readFileSync(GAME_TOKEN_FILE, 'utf8').trim()
    return TOKEN_SHAPE.test(t) ? t : null
  } catch { return null }
}

export const gameRemote = (repo: string) => {
  const [owner, name] = repo.split('/')
  return SAFE ? join(ROOT, 'test-remotes', owner, `${name}.git`) : `https://github.com/${owner}/${name}.git`
}
// GitHub names are not case-sensitive: a setting typed in other letters is the same repository (audit D10).
const sameRemote = (a: string, b: string) => (SAFE ? a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase() : a.toLowerCase().replace(/\.git$/, '') === b.toLowerCase().replace(/\.git$/, ''))

// An empty folder outside every clone, as the hooks path of the app's own git runs: a hook the
// repository carries is never run by the app.
export const NO_HOOKS = join(LOCAL_DIR, 'no-hooks')
// Exported for the app's read-only look at the memory clone (lib/memory-git.ts): the same options there.
export const quiet = () => [
  '-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`,
  '-c', `core.hooksPath=${NO_HOOKS.replace(/\\/g, '/')}`, '-c', 'core.fsmonitor=false',
  '-c', 'filter.lfs.process=', '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.required=false',
  '-c', 'core.quotePath=false', '-c', 'diff.external=', '-c', 'log.showSignature=false',
  // The work tree holds the commit's own bytes: a Windows git set to turn line ends into CRLF would make
  // every text file differ from the commit the ledger and the summary name.
  '-c', 'core.autocrlf=false',
  // A transfer that has stopped moving ends by itself, long before the limit of a clone or a pull: under
  // 1,000 bytes a second for two minutes (git's own http.lowSpeedLimit and http.lowSpeedTime).
  '-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=120',
]

// A first clone of a game with its art can take minutes on a home line, and so can the pull after someone
// pushed a few hundred megabytes of art in one go. A pull had the limit of the bot's control script (60
// seconds by default), which is a setting for something else: the app then said "failed" while the git it
// had started went on in the clone behind it (the use audit of 2026-11-14, finding 13).
export const CLONE_LIMIT_MS = 20 * 60_000
export const PULL_LIMIT_MS = CLONE_LIMIT_MS
type Ran = { code: number; out: string; err: string; timedOut?: boolean }
// Ends a git the app started, and everything it started in turn. On Windows `git` is a small launcher that
// starts the real one, and git starts helpers of its own (a shell, git-remote-https): ending only the
// process the app holds left the rest running in the clone, with the app already saying it had failed.
function endTree(proc: { pid: number; kill: () => void }): void {
  if (process.platform === 'win32') {
    try { Bun.spawnSync([join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'), '/T', '/F', '/PID', String(proc.pid)], { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore', timeout: 10_000 }) } catch { /* ended below */ }
  }
  try { proc.kill() } catch { /* gone already */ }
}
// Exported for its test: the limit, and what is left running after it.
export async function git(what: string, args: string[], cwd: string | undefined, limitMs: number): Promise<Ran> {
  mkdirSync(NO_HOOKS, { recursive: true })
  const t = token()
  const proc = Bun.spawn(['git', ...quiet(), ...args], {
    cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1', ...(t ? { GH_TOKEN: t } : {}) },
  })
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; endTree(proc) }, limitMs)
  // The pipes are read while git runs: one that waited for the exit could fill and stall git (a tree of
  // thousands of files prints more than a pipe holds).
  const out = new Response(proc.stdout).text()
  const err = new Response(proc.stderr).text()
  try { await proc.exited } finally { clearTimeout(timer) }
  if (timedOut) return { code: 124, out: '', err: `git ${what} ใช้เวลานานเกินไป`, timedOut: true }
  return { code: proc.exitCode ?? 1, out: await out, err: await err }
}

// `note`: something the owner should know that is no fault (instruction files found in the repository).
// `cause`: why the last clone or pull failed, as a word the page can act on (lib/git-explain.ts, and
// 'timeout'); null when it did not fail. A token that is there and that GitHub refuses is 'auth': the page
// then says to enter a new one, which "is a token file there" alone could never say.
export type GameRepo = { repo: string; folder: string; dir: string; state: 'ready' | 'missing' | 'other' | 'not-a-clone'; commit: string | null; at: number | null; error: string | null; cause: string | null; note: string | null }
export type GameRepos = { workspace: string; token: boolean | null; safe: boolean; repos: GameRepo[] }

// What the last clone or pull of each folder came to. Kept in a file so that a failure is still said after
// the app restarts (audit D11).
type Last = { at: number; error: string | null; cause?: string | null; note: string | null }
const lastOf = (): Record<string, Last> => {
  const raw = readJson<Record<string, unknown>>(STATE_FILE, {})
  const out: Record<string, Last> = {}
  for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    const x = v as Partial<Last> | null
    if (/^[a-z0-9][a-z0-9-]{0,39}$/.test(k) && x && typeof x.at === 'number') out[k] = { at: x.at, error: typeof x.error === 'string' ? x.error.slice(0, 300) : null, cause: typeof x.cause === 'string' && /^[a-z]{1,20}$/.test(x.cause) ? x.cause : null, note: typeof x.note === 'string' ? x.note.slice(0, 300) : null }
  }
  return out
}
function remember(folder: string, last: Last): void {
  try { writeJson(STATE_FILE, { ...lastOf(), [folder]: last }) } catch (e) { devlog.warn('game-repo.state', { result: 'not written', error: (e as Error).message }) }
}

// What a clone and everyday git write to a repository's config, by section: the guard's own list
// (hooks/guard.ts PLAIN_GIT_CONFIG), which the app cannot import from a program. Anything else can
// name a program or another place to fetch from. tests/settings/game-repos.test.ts holds the two lists
// to the same answers on the same configs.
const PLAIN: Record<string, RegExp> = {
  core: /^(repositoryformatversion|filemode|bare|logallrefupdates|symlinks|ignorecase|precomposeunicode|longpaths|autocrlf|eol)$/,
  remote: /^(url|pushurl|fetch|prune|tagopt|gh-resolved)$/,
  branch: /^(remote|merge|rebase|pushremote|description|(vscode|github|gh)-[a-z0-9-]*)$/,
  user: /^(name|email)$/,
  pull: /^(rebase|ff)$/,
  push: /^(default|autosetupremote)$/,
  fetch: /^prune$/,
}
// Why the app does not run git on this clone, or null. Stricter than the guard in two places, because
// the app's git carries a token: the one remote is origin, and every branch follows origin.
export function oddConfig(dir: string): string | null {
  let text: string
  try { text = readFileSync(join(dir, '.git', 'config'), 'utf8') } catch { return 'อ่าน .git/config ไม่ได้' }
  let section = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line[0] === '#' || line[0] === ';') continue
    const head = /^\[([a-z0-9-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\]$/i.exec(line)
    if (head) {
      section = head[1].toLowerCase()
      if (section === 'remote' && head[2] !== 'origin') return `มี remote อื่นนอกจาก origin`
      continue
    }
    const key = /^[a-z][a-z0-9-]*(?=\s*(=|$))/i.exec(line)?.[0].toLowerCase()
    // The name only: a value can hold a secret, and this text is shown on the page.
    if (!key || !Object.hasOwn(PLAIN, section) || !PLAIN[section].test(key)) return `ตั้งค่า ${section || '?'}.${key ?? '?'} ซึ่ง clone ธรรมดาไม่มี`
    if (section === 'branch' && (key === 'remote' || key === 'pushremote') && !/=\s*"?origin"?\s*$/.test(line)) return 'มี branch ที่ตามที่อื่นนอกจาก origin'
  }
  return null
}

function originOf(dir: string): string | null {
  // Read from the file, not through git: git would obey whatever that config says.
  try {
    const text = readFileSync(join(dir, '.git', 'config'), 'utf8')
    // The first address: a remote other than origin is refused by oddConfig, so every address here is origin's.
    const all = [...text.matchAll(/^\s*url\s*=\s*(.+?)\s*$/gm)]
    // git writes a Windows path with each backslash doubled, and may quote the value.
    return all.length ? all[0][1].replace(/^"(.*)"$/, '$1').replace(/\\\\/g, '\\') : null
  } catch { return null }
}
function stateOf(repo: string, last: Record<string, Last> = lastOf()): GameRepo {
  const folder = repoFolder(repo)
  const dir = cloneDirOf(folder)
  const seen = last[folder]
  const base = { repo, folder, dir, commit: null, at: seen?.at ?? null, error: seen?.error ?? null, cause: seen?.cause ?? null, note: seen?.note ?? null }
  if (!existsSync(dir)) return { ...base, state: 'missing' }
  let g: ReturnType<typeof lstatSync>
  try { g = lstatSync(join(dir, '.git')) } catch { return { ...base, state: 'not-a-clone' } }
  if (g.isSymbolicLink() || !g.isDirectory()) return { ...base, state: 'not-a-clone' }
  const origin = originOf(dir)
  if (!origin || !sameRemote(origin, gameRemote(repo))) return { ...base, state: 'other' }
  const odd = oddConfig(dir)
  if (odd) return { ...base, state: 'other', error: `.git/config ของ clone นี้${odd}: แอปจึงไม่ดึงของใหม่ (ลบโฟลเดอร์ ${dir} แล้วกดเตรียมใหม่ ถ้าไม่ได้ตั้งใจ)` }
  return { ...base, state: 'ready', commit: headOf(dir) }
}

export function gameRepos(): GameRepos {
  const { active } = workspaceProfiles()
  const last = lastOf()
  return { workspace: active, token: SAFE ? null : token() !== null, safe: SAFE, repos: settings().director.gameRepos.map(r => stateOf(r, last)) }
}

// Why a clone or a pull failed, and what the page says of it: the cause first, from the whole of what git
// printed, and only then the words. A cause the app knows what to do about gets the instruction; any other
// is git's own text, short, with nothing that could be a credential in it.
export function explain(r: Ran, o: { what?: string; limitMs?: number; dir?: string } = {}): { cause: string; text: string } {
  if (r.timedOut) return { cause: 'timeout', text: `git ${o.what ?? ''} ใช้เวลาเกิน ${Math.round((o.limitMs ?? 0) / 60_000)} นาที แอปจึงหยุดไว้ · การดึงครั้งถัดไปจะลองใหม่เอง · ถ้าเป็นทุกครั้ง ลบโฟลเดอร์ ${o.dir ?? 'clone'} แล้วกด "เตรียม repo ของเกม" ใหม่`.replace(/\s+/g, ' ') }
  const full = scrub(r)
  const cause = gitCause(full)
  if (cause === 'auth') return { cause, text: 'GitHub ไม่ให้อ่าน repo นี้: ถ้าเป็น repo ส่วนตัว ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต แล้วใส่ token ที่อ่าน repo นี้ได้' }
  if (cause === 'history') return { cause, text: 'ประวัติบน GitHub ถูกเขียนใหม่ หรือ clone ของแอปมีของที่ไม่ได้มาจาก GitHub: แอปจึงไม่ดึงทับ · ลบโฟลเดอร์ clone แล้วกด "เตรียม repo ของเกม" ใหม่' }
  if (cause === 'locked') return { cause, text: 'git ครั้งก่อนถูกหยุดกลางคันและทิ้งไฟล์ล็อกไว้ใน clone: ลบโฟลเดอร์ clone แล้วกด "เตรียม repo ของเกม" ใหม่' }
  return { cause, text: short(point(full)) }
}

// Files Claude Code would load as instructions once a model reads a file beside them (docs: memory,
// "files in subdirectories load on demand"): CLAUDE.md, CLAUDE.local.md, AGENTS.md and a .claude
// folder. A game repository made with an AI tool has them. They are never copied to the bot (lib/
// game-files.ts); this only counts them, so the page can say so. A look with limits: a huge tree is not
// walked to its end.
export function instructionFiles(dir: string, limit = 20_000): number {
  let found = 0
  let looked = 0
  const walk = (folder: string, depth: number): void => {
    if (depth > 12 || looked > limit) return
    let entries: import('node:fs').Dirent[]
    try { entries = readdirSync(folder, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (++looked > limit) return
      const name = e.name.toLowerCase()
      if (e.isDirectory()) {
        if (name === '.git' || name === 'node_modules') continue
        if (name === '.claude' || name === '.agents') { found++; continue }
        walk(join(folder, e.name), depth + 1)
      } else if (name === 'claude.md' || name === 'claude.local.md' || name === 'agents.md') found++
    }
  }
  walk(dir, 0)
  return found
}
const noteOf = (dir: string): string | null => {
  const n = instructionFiles(dir)
  return n ? `repo นี้มีไฟล์คำสั่งของ AI ${n} จุด (CLAUDE.md, AGENTS.md, โฟลเดอร์ .claude หรือ .agents): แอปไม่คัดลอกให้บอต` : null
}

// A first clone lands in a folder of its own beside the real one and is moved there only when git
// ended well: a clone that was cut short would otherwise look like a clone for ever (finding 4). The
// name holds a dot, which the folder of a repository never does (repoFolder).
const cloningDir = (dir: string) => `${dir}.cloning-${process.pid}`
function clearLeftovers(): void {
  try {
    for (const e of readdirSync(CLONES_DIR, { withFileTypes: true })) {
      if (e.isDirectory() && /\.cloning-\d+$/.test(e.name)) rmSync(join(CLONES_DIR, e.name), { recursive: true, force: true })
    }
  } catch { /* no clones folder yet */ }
}

let busy = false
export const syncing = () => busy
// Clones every repository the setting names that is not there yet, and pulls the ones that are.
// Never removes or overwrites a folder it did not make: one that is there and is not that repository
// is reported.
export async function syncGameRepos(why: 'setup' | 'round' | 'timer'): Promise<GameRepos> {
  if (busy) {
    if (why === 'setup') throw new HttpError(409, 'กำลังเตรียม repo ของเกมอยู่ รอให้เสร็จก่อน')
    return gameRepos()
  }
  busy = true
  try {
    mkdirSync(CLONES_DIR, { recursive: true })
    if (why === 'setup') clearLeftovers()
    for (const repo of settings().director.gameRepos) {
      const s = stateOf(repo)
      if (s.state === 'other' || s.state === 'not-a-clone') {
        // The config's own reason is said by stateOf every time it is asked; these two are said here.
        if (!oddOf(s)) remember(s.folder, { at: Date.now(), note: null, error: s.state === 'other' ? `${s.dir} เป็น clone ของ repo อื่น: ย้ายหรือลบเองก่อน` : `${s.dir} มีอยู่แล้วแต่ไม่ใช่ clone ของ repo: ย้ายหรือลบเองก่อน` })
        continue
      }
      // Clone on the owner's click only: a round never brings a new repository in.
      if (s.state === 'missing' && why !== 'setup') continue
      let r: Ran
      if (s.state === 'missing') {
        const tmp = cloningDir(s.dir)
        r = await git('clone', ['clone', '--no-hardlinks', '--', gameRemote(repo), tmp], undefined, CLONE_LIMIT_MS)
        if (r.code === 0) {
          try { renameSync(tmp, s.dir) } catch (e) { r = { code: 1, out: '', err: `ย้ายโฟลเดอร์ที่ clone เสร็จแล้วไม่ได้: ${(e as Error).message}` } }
        }
        // git clears its own folder when it fails; one that was killed (the limit) cannot.
        if (r.code !== 0) rmSync(tmp, { recursive: true, force: true })
      } else {
        // Fast-forward only: it never rewrites what is in the clone.
        r = await git('pull', ['pull', '--ff-only', '--no-rebase'], s.dir, PULL_LIMIT_MS)
      }
      const failed = r.code === 0 ? null : explain(r, { what: s.state === 'missing' ? 'clone' : 'pull', limitMs: s.state === 'missing' ? CLONE_LIMIT_MS : PULL_LIMIT_MS, dir: s.dir })
      const error = failed?.text ?? null
      remember(s.folder, { at: Date.now(), error, cause: failed?.cause ?? null, note: r.code === 0 ? noteOf(s.dir) : null })
      devlog[r.code === 0 ? 'info' : 'warn']('game-repo.sync', { repo, why, result: r.code === 0 ? (s.state === 'missing' ? 'cloned' : 'pulled') : 'failed', ...(error ? { reason: error.slice(0, 120) } : {}) })
    }
    return gameRepos()
  } finally {
    busy = false
  }
}
const oddOf = (s: GameRepo) => s.state === 'other' && !!s.error?.startsWith('.git/config ของ clone นี้')

// ---------- what lib/game-prepare.ts asks of a clone that is ready ----------
// Each one is asked only of a clone stateOf found ready (its config plain), with the same options as a
// pull. Their output is the clone's own and is treated as data.

export type TreeEntry = { path: string; sha: string; size: number }
// Every file at HEAD, with git's fingerprint of its content and its size. Links (mode 120000) and
// submodules (160000) are not files of this repository and are left out.
export async function treeOf(dir: string): Promise<TreeEntry[] | null> {
  const r = await git('ls-tree', ['ls-tree', '-r', '-l', '-z', '--full-tree', 'HEAD'], dir, 60_000)
  if (r.code !== 0) return null
  const out: TreeEntry[] = []
  for (const rec of r.out.split('\0')) {
    const m = /^(\d{6}) (\w+) ([0-9a-f]{40,64}) +(\d+|-)\t(.+)$/s.exec(rec)
    if (!m || m[1] === '120000' || m[1] === '160000' || m[2] !== 'blob' || m[4] === '-') continue
    out.push({ path: m[5], sha: m[3], size: Number(m[4]) })
  }
  return out
}
// The bytes of one file as the commit holds them, for a file whose work-tree copy is not (a repository's
// own .gitattributes can still change line ends on checkout). Null when git cannot give it.
export async function blobOf(dir: string, sha: string, max: number): Promise<Uint8Array | null> {
  if (!/^[0-9a-f]{40,64}$/.test(sha)) return null
  mkdirSync(NO_HOOKS, { recursive: true })
  const proc = Bun.spawn(['git', ...quiet(), 'cat-file', 'blob', sha], { cwd: dir, stdin: 'ignore', stdout: 'pipe', stderr: 'ignore', env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0' } })
  const timer = setTimeout(() => proc.kill(), 60_000)
  try {
    const bytes = new Uint8Array(await new Response(proc.stdout).arrayBuffer())
    await proc.exited
    return proc.exitCode === 0 && bytes.length <= max ? bytes : null
  } finally { clearTimeout(timer) }
}
// Stages one file the app wrote into the memory clone (the asset ledger), so that the round's own commit
// takes it with the rest: a round that named every file it wrote left the ledger out (the dry run of
// 2026-11-14). Not in a clone with no commit yet, whose first pull must find nothing staged. Local only:
// nothing is fetched or pushed, and the options are the same as for the game's clones.
export async function stage(dir: string, path: string): Promise<boolean> {
  if ((await git('rev-parse', ['rev-parse', '--verify', '-q', 'HEAD'], dir, 30_000)).code !== 0) return false
  return (await git('add', ['add', '--', path], dir, 30_000)).code === 0
}
// Whether a commit the bot noted (cursor.json, which the bot writes) is one this clone has.
export async function hasCommit(dir: string, sha: string): Promise<boolean> {
  if (!/^[0-9a-f]{7,64}$/.test(sha)) return false
  return (await git('cat-file', ['cat-file', '-e', `${sha}^{commit}`], dir, 30_000)).code === 0
}
export type Change = { status: 'A' | 'M' | 'D'; path: string }
// What changed between a commit and HEAD. Renames are a delete and an add, so each path stands alone.
export async function changesSince(dir: string, base: string): Promise<Change[] | null> {
  const r = await git('diff', ['diff', '--name-status', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', base, 'HEAD', '--'], dir, 60_000)
  if (r.code !== 0) return null
  const parts = r.out.split('\0')
  const out: Change[] = []
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const status = parts[i].charAt(0)
    if (status === 'A' || status === 'M' || status === 'D') out.push({ status, path: parts[i + 1] })
    else if (status === 'T') out.push({ status: 'M', path: parts[i + 1] })
  }
  return out
}
export type Commit = { sha: string; at: string; subject: string }
// The commits since a commit, newest first, or the newest few for a first read.
export async function commitsSince(dir: string, base: string | null, limit = 30): Promise<Commit[] | null> {
  const r = await git('log', ['log', '--no-color', `-n`, String(limit), '--format=%h%x09%cI%x09%s', ...(base ? [`${base}..HEAD`] : ['HEAD'])], dir, 60_000)
  if (r.code !== 0) return null
  return r.out.split('\n').map(l => l.split('\t')).filter(p => p.length >= 3 && /^[0-9a-f]{7,64}$/.test(p[0])).map(p => ({ sha: p[0], at: p[1], subject: p.slice(2).join(' ').slice(0, 200) }))
}
