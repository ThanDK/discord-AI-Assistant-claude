// The game's repositories, for /progress-record to compare with what was said and to count assets
// (docs/ADR-013-progress-settings.md, the creator 2026-11-11: "how would the bot know our game's
// GitHub if there is nowhere to set it"). The app clones each one the setting names into
// <home>/repos/<name> of the workspace in use and pulls it when a round starts; the bot only reads.
//
// Unlike the memory clone (lib/memory.ts), nothing is written into the clone's .git/config: the guard
// closes a project repository whose config holds more than a plain clone's (hooks/guard.ts
// repoRunsItsOwn), and a credential helper or a hooks path would be exactly that. So the token, the
// empty hooks folder and "no LFS" ride on each git command of the app as -c options, which git does
// not store. The token is the app's alone (.local/game-token, `discord-bot.ps1 game-token`): the bot
// never gets it, because it never fetches here.
//
// The app holds that token while it runs git in a folder that sits in the bot's reach. So before every
// pull it asks of the clone's config what the guard asks before it lets the bot run git there: nothing
// in it but what a plain clone writes (review of 2026-11-11, finding 3).
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, LOCAL_DIR, ROOT, SAFE, workspaceHomePath, workspaceProfiles } from './store'
import { settings } from './settings/service'
import { repoFolder } from './settings/schema/director'
import { childEnv } from './script'
import { devlog } from './devlog'
import { CREDENTIAL_HELPER } from './memory'
import { headOf } from './git-head'

export const GAME_TOKEN_FILE = join(LOCAL_DIR, 'game-token')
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
const sameRemote = (a: string, b: string) => (SAFE ? a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase() : a === b)

// An empty folder outside every clone, as the hooks path of the app's own git runs: a hook the
// repository carries is never run by the app.
const NO_HOOKS = join(LOCAL_DIR, 'no-hooks')
const quiet = () => [
  '-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`,
  '-c', `core.hooksPath=${NO_HOOKS.replace(/\\/g, '/')}`, '-c', 'core.fsmonitor=false',
  '-c', 'filter.lfs.process=', '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.required=false',
]

// A pull is small; a first clone of a game with its art can take minutes on a home line.
export const CLONE_LIMIT_MS = 20 * 60_000
async function git(what: string, args: string[], cwd: string | undefined, limitMs: number): Promise<{ code: number; out: string; err: string }> {
  mkdirSync(NO_HOOKS, { recursive: true })
  const t = token()
  const proc = Bun.spawn(['git', ...quiet(), ...args], {
    cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1', ...(t ? { GH_TOKEN: t } : {}) },
  })
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill() }, limitMs)
  try { await proc.exited } finally { clearTimeout(timer) }
  // After a kill the pipes are not read: a child of git that outlived it could hold them open for ever.
  if (timedOut) return { code: 124, out: '', err: `git ${what} ใช้เวลานานเกินไป` }
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  return { code: proc.exitCode ?? 1, out, err }
}

// `note`: something the owner should know that is no fault (instruction files found in the repository).
export type GameRepo = { repo: string; folder: string; dir: string; state: 'ready' | 'missing' | 'other' | 'not-a-clone'; commit: string | null; at: number | null; error: string | null; note: string | null }
export type GameRepos = { workspace: string; token: boolean | null; safe: boolean; repos: GameRepo[] }

function inUse(): { id: string; home: string | null } {
  const { active, profiles } = workspaceProfiles()
  const p = profiles[active]
  return { id: active, home: p?.valid ? workspaceHomePath(p.home) : null }
}

// What the last clone or pull of each folder came to, kept while the app runs: the page shows it.
const last = new Map<string, { at: number; error: string | null; note: string | null }>()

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
function stateOf(repo: string, home: string): GameRepo {
  const folder = repoFolder(repo)
  const dir = join(home, 'repos', folder)
  const seen = last.get(dir)
  const base = { repo, folder, dir, commit: null, at: seen?.at ?? null, error: seen?.error ?? null, note: seen?.note ?? null }
  if (!existsSync(dir)) return { ...base, state: 'missing' }
  let g: ReturnType<typeof lstatSync>
  try { g = lstatSync(join(dir, '.git')) } catch { return { ...base, state: 'not-a-clone' } }
  if (g.isSymbolicLink() || !g.isDirectory()) return { ...base, state: 'not-a-clone' }
  const origin = originOf(dir)
  if (!origin || !sameRemote(origin, gameRemote(repo))) return { ...base, state: 'other' }
  const odd = oddConfig(dir)
  if (odd) return { ...base, state: 'other', error: `.git/config ของ clone นี้${odd}: แอปจึงไม่ดึงของใหม่ (ลบโฟลเดอร์แล้วกดเตรียมใหม่ ถ้าไม่ได้ตั้งใจ)` }
  return { ...base, state: 'ready', commit: headOf(dir) }
}

export function gameRepos(): GameRepos {
  const { id, home } = inUse()
  return { workspace: id, token: SAFE ? null : token() !== null, safe: SAFE, repos: home ? settings().director.gameRepos.map(r => stateOf(r, home)) : [] }
}

// What git said, short, with nothing that could be a credential in it.
const reason = (r: { err: string; out: string }) => (r.err || r.out).replace(/https:\/\/[^@\s/]+@/g, 'https://').replace(/github_pat_\w+/g, '***').replace(/\s+/g, ' ').trim().slice(0, 240)
function hint(text: string): string {
  if (/could not read Username|Authentication failed|Repository not found|terminal prompts disabled|403/i.test(text)) {
    return 'GitHub ไม่ให้อ่าน repo นี้: ถ้าเป็น repo ส่วนตัว ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต แล้วใส่ token ที่อ่าน repo นี้ได้'
  }
  return text
}

// Files Claude Code would load as instructions once the bot reads a file beside them (docs: memory,
// "files in subdirectories load on demand"): CLAUDE.md, CLAUDE.local.md, AGENTS.md and a .claude
// folder. A game repository made with Claude Code has them. The bot's settings.json tells Claude Code
// to skip those under repos/ (lib/store.ts applyLockdown), which holds from the bot's next start; this
// only counts them, so the page can say so. A look with limits: a huge tree is not walked to its end.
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
        if (name === '.claude') { found++; continue }
        walk(join(folder, e.name), depth + 1)
      } else if (name === 'claude.md' || name === 'claude.local.md' || name === 'agents.md') found++
    }
  }
  walk(dir, 0)
  return found
}
const noteOf = (dir: string): string | null => {
  const n = instructionFiles(dir)
  return n ? `repo นี้มีไฟล์คำสั่งของ Claude ${n} จุด (CLAUDE.md, AGENTS.md หรือโฟลเดอร์ .claude): บอตถูกตั้งให้ไม่โหลดเป็นคำสั่ง มีผลตั้งแต่บอตเริ่มครั้งถัดไป` : null
}

// A first clone lands in a folder of its own beside the real one and is moved there only when git
// ended well: a clone that was cut short would otherwise look like a clone for ever (finding 4). The
// name holds a dot, which the folder of a repository never does (repoFolder).
const cloningDir = (dir: string) => `${dir}.cloning-${process.pid}`
function clearLeftovers(home: string, folder: string): void {
  try {
    for (const e of readdirSync(join(home, 'repos'), { withFileTypes: true })) {
      if (e.isDirectory() && e.name.startsWith(`${folder}.cloning-`)) rmSync(join(home, 'repos', e.name), { recursive: true, force: true })
    }
  } catch { /* no repos folder yet */ }
}

let busy = false
// Clones every repository the setting names that is not there yet, and pulls the ones that are.
// Never removes or overwrites a folder it did not make: one that is there and is not that repository
// is reported.
export async function syncGameRepos(why: 'setup' | 'round'): Promise<GameRepos> {
  if (busy) {
    if (why === 'setup') throw new HttpError(409, 'กำลังเตรียม repo ของเกมอยู่ รอให้เสร็จก่อน')
    return gameRepos()
  }
  busy = true
  try {
    const { id, home } = inUse()
    if (!home) throw new HttpError(409, `workspace ${id} ไม่อยู่ในรายการหรือโฟลเดอร์ไม่ถูกต้อง`)
    for (const repo of settings().director.gameRepos) {
      const s = stateOf(repo, home)
      if (s.state === 'other' || s.state === 'not-a-clone') {
        // The config's own reason is said by stateOf every time it is asked; these two are said here.
        if (!oddOf(s)) last.set(s.dir, { at: Date.now(), note: null, error: s.state === 'other' ? `${s.dir} เป็น clone ของ repo อื่น: ย้ายหรือลบเองก่อน` : `${s.dir} มีอยู่แล้วแต่ไม่ใช่ clone ของ repo: ย้ายหรือลบเองก่อน` })
        continue
      }
      // Clone on the owner's click only: a round never brings a new repository into the bot's folder.
      if (s.state === 'missing' && why !== 'setup') continue
      let r: { code: number; out: string; err: string }
      if (s.state === 'missing') {
        clearLeftovers(home, s.folder)
        const tmp = cloningDir(s.dir)
        r = await git('clone', ['clone', '--no-hardlinks', '--', gameRemote(repo), tmp], undefined, CLONE_LIMIT_MS)
        if (r.code === 0) {
          try { renameSync(tmp, s.dir) } catch (e) { r = { code: 1, out: '', err: `ย้ายโฟลเดอร์ที่ clone เสร็จแล้วไม่ได้: ${(e as Error).message}` } }
        }
        // git clears its own folder when it fails; one that was killed (the limit) cannot.
        if (r.code !== 0) rmSync(tmp, { recursive: true, force: true })
      } else {
        // Fast-forward only: it never rewrites what is in the clone, so work someone left there stays.
        r = await git('pull', ['pull', '--ff-only', '--no-rebase'], s.dir, Math.max(60, settings().system.scriptTimeoutSec) * 1000)
      }
      last.set(s.dir, { at: Date.now(), error: r.code === 0 ? null : hint(reason(r)), note: r.code === 0 ? noteOf(s.dir) : null })
      devlog[r.code === 0 ? 'info' : 'warn']('game-repo.sync', { repo, why, result: r.code === 0 ? (s.state === 'missing' ? 'cloned' : 'pulled') : 'failed' })
    }
    return gameRepos()
  } finally {
    busy = false
  }
}
const oddOf = (s: GameRepo) => s.state === 'other' && !!s.error?.startsWith('.git/config ของ clone นี้')
