// The game's repositories, for /progress-record to compare with what was said and to count assets
// (docs/HANDOFF-progress-settings.md, the creator 2026-11-11: "how would the bot know our game's
// GitHub if there is nowhere to set it"). The app clones each one the setting names into
// <home>/repos/<name> of the workspace in use and pulls it when a round starts; the bot only reads.
//
// Unlike the memory clone (lib/memory.ts), nothing is written into the clone's .git/config: the guard
// closes a project repository whose config holds more than a plain clone's (hooks/guard.ts
// repoRunsItsOwn), and a credential helper or a hooks path would be exactly that. So the token, the
// empty hooks folder and "no LFS" ride on each git command of the app as -c options, which git does
// not store. The token is the app's alone (.local/game-token, `discord-bot.ps1 game-token`): the bot
// never gets it, because it never fetches here.
import { existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs'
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
  '-c', 'filter.lfs.process=', '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.required=false',]

async function git(what: string, args: string[], cwd?: string): Promise<{ code: number; out: string; err: string }> {
  mkdirSync(NO_HOOKS, { recursive: true })
  const t = token()
  const proc = Bun.spawn(['git', ...quiet(), ...args], {
    cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    env: { ...childEnv(), GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1', ...(t ? { GH_TOKEN: t } : {}) },
  })
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill() }, Math.max(60, settings().system.scriptTimeoutSec) * 1000)
  try { await proc.exited } finally { clearTimeout(timer) }
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  if (timedOut) return { code: 124, out, err: `git ${what} ใช้เวลานานเกินไป` }
  return { code: proc.exitCode ?? 1, out, err }
}

export type GameRepo = { repo: string; folder: string; dir: string; state: 'ready' | 'missing' | 'other' | 'not-a-clone'; commit: string | null; at: number | null; error: string | null }
export type GameRepos = { workspace: string; token: boolean | null; safe: boolean; repos: GameRepo[] }

function inUse(): { id: string; home: string | null } {
  const { active, profiles } = workspaceProfiles()
  const p = profiles[active]
  return { id: active, home: p?.valid ? workspaceHomePath(p.home) : null }
}

// What the last pull of each clone said, kept while the app runs: the page shows it.
const last = new Map<string, { at: number; error: string | null }>()

function originOf(dir: string): string | null {
  // Read from the file, not through git: git would obey whatever that config says.
  try {
    const text = readFileSync(join(dir, '.git', 'config'), 'utf8')
    const m = /\[remote "origin"\][^[]*?^\s*url\s*=\s*(.+?)\s*$/ms.exec(text)
    // git writes a Windows path with each backslash doubled, and may quote the value.
    return m ? m[1].replace(/^"(.*)"$/, '$1').replace(/\\\\/g, '\\') : null
  } catch { return null }
}
function stateOf(repo: string, home: string): GameRepo {
  const folder = repoFolder(repo)
  const dir = join(home, 'repos', folder)
  const base = { repo, folder, dir, commit: null, at: last.get(dir)?.at ?? null, error: last.get(dir)?.error ?? null }
  if (!existsSync(dir)) return { ...base, state: 'missing' }
  let g: ReturnType<typeof lstatSync>
  try { g = lstatSync(join(dir, '.git')) } catch { return { ...base, state: 'not-a-clone' } }
  if (g.isSymbolicLink() || !g.isDirectory()) return { ...base, state: 'not-a-clone' }
  const origin = originOf(dir)
  if (!origin || !sameRemote(origin, gameRemote(repo))) return { ...base, state: 'other' }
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

let busy = false
// Clones every repository the setting names that is not there yet, and pulls the ones that are.
// Never removes or overwrites a folder: one that is there and is not that repository is reported.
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
        last.set(s.dir, { at: Date.now(), error: s.state === 'other' ? `${s.dir} เป็น clone ของ repo อื่น: ย้ายหรือลบเองก่อน` : `${s.dir} มีอยู่แล้วแต่ไม่ใช่ clone ของ repo: ย้ายหรือลบเองก่อน` })
        continue
      }
      // Clone on the owner's click only: a round never brings a new repository into the bot's folder.
      if (s.state === 'missing' && why !== 'setup') continue
      const r = s.state === 'missing'
        ? await git('clone', ['clone', '--no-hardlinks', '--', gameRemote(repo), s.dir])
        // Fast-forward only: the bot has no way to write here, so anything else means someone changed the clone by hand.
        : await git('pull', ['pull', '--ff-only', '--no-rebase'], s.dir)
      last.set(s.dir, { at: Date.now(), error: r.code === 0 ? null : hint(reason(r)) })
      devlog[r.code === 0 ? 'info' : 'warn']('game-repo.sync', { repo, why, result: r.code === 0 ? (s.state === 'missing' ? 'cloned' : 'pulled') : 'failed' })
    }
    return gameRepos()
  } finally {
    busy = false
  }
}
