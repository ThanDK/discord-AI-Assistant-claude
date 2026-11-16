// Cloudflare quick tunnel: a public HTTPS URL for the settings app with no account and no open
// router port. cloudflared runs as its own process (started by `discord-bot.ps1 tunnel-start`,
// which records its pid and log in .local/tunnel.json), so restarting the settings app adopts
// the running tunnel instead of replacing it. The URL then only changes when the tunnel itself
// restarts (reboot, crash, "new address"), and owners are DM'd only when it actually changed.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { remoteEmails } from './store'
import { LOCAL_DIR, SAFE } from './infra/paths'
import { readCache, writeJson } from './infra/json-file'
import { runScript } from './script'
import { devlog } from './infra/devlog'

const STATE_FILE = join(LOCAL_DIR, 'tunnel.json')
const NOTIFIED_FILE = join(LOCAL_DIR, 'tunnel-notified.json')
const CHECK_MS = 20_000
// Not api.trycloudflare.com: cloudflared names that host in its own "failed to request quick
// Tunnel" error, and adopting it would DM owners a login link for Cloudflare's API host.
const URL_RE = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/g
const VERIFY_EVERY = 3 // while on, confirm the tunnel still works every 3rd check (a reused pid looks alive)
// A tunnel that won't come up (PC offline, Cloudflare refusing) is retried less and less often,
// so a free, rate-limited service isn't asked for a new tunnel every minute.
const BACKOFF_MS = [0, 60_000, 120_000, 300_000, 900_000]
let failures = 0
let nextTryAt = 0

export type TunnelState = { status: 'off' | 'starting' | 'on' | 'error'; url: string | null; error: string | null; since: number | null }

let state: TunnelState = { status: 'off', url: null, error: null, since: null }
let wanted = false
let busy = false
let timer: ReturnType<typeof setInterval> | null = null
let checks = 0
// Resolves to whether the owners were told (DM sent, or URL notices switched off on purpose).
let onUrl: (url: string) => Promise<boolean> = async () => true

// Every change of status (or of the public address) is in the devlog; the address itself is
// not written, only that it changed.
function setState(next: TunnelState): void {
  if (next.status !== state.status || next.url !== state.url || next.error !== state.error) {
    const fields = { result: next.status, from: state.status, urlChanged: !!next.url && next.url !== state.url, ...(next.error ? { error: next.error } : {}) }
    if (next.status === 'error') devlog.warn('tunnel.state', fields)
    else devlog.info('tunnel.state', fields)
  }
  state = next
}

export function findCloudflared(): string | null {
  const candidates = [Bun.which('cloudflared'), 'C:/Program Files (x86)/cloudflared/cloudflared.exe', 'C:/Program Files/cloudflared/cloudflared.exe']
  return candidates.find(p => p && existsSync(p)) ?? null
}

export const tunnelState = () => ({ ...state, installed: !!findCloudflared() })
export const publicOrigin = () => (state.status === 'on' && state.url ? state.url : null)
export const publicHost = () => (state.url ? new URL(state.url).host : null)
// Whether a look at the tunnel is under way, as game-repos.ts has syncing(): a test waits for the look to
// end before it reads the state, where it used to wait a fixed quarter of a second and sometimes read too early.
export const lookingAtTunnel = () => busy

const recorded = () => readCache<{ pid?: number; log?: string; mails?: string } | null>(STATE_FILE, null)
// The email gate is fixed when cloudflared starts, so a tunnel started with another list is replaced.
const gateMatches = () => (recorded()?.mails ?? '') === remoteEmails().join(',')

function pidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true } catch { return false }
}

function urlFromLog(): string | null {
  const log = recorded()?.log
  if (!log || !existsSync(log)) return null
  try {
    const all = readFileSync(log, 'utf8').match(URL_RE)
    return all ? all[all.length - 1] : null
  } catch {
    return null
  }
}

async function waitForUrl(ms: number): Promise<string | null> {
  const end = Date.now() + ms
  for (;;) {
    const url = urlFromLog()
    if (url || Date.now() > end) return url
    await Bun.sleep(1000)
  }
}

// Same check the helper script uses: the recorded pid is a cloudflared serving our port.
// null when the script itself failed: unknown is not "gone", and replacing a tunnel that may be
// fine changes the URL and DMs every owner, so the caller just looks again on the next check.
async function ours(): Promise<boolean | null> {
  try { return JSON.parse(await runScript('tunnel-status')).alive === true } catch { return null }
}

async function adopt(url: string): Promise<void> {
  // Turned off while this tunnel was starting: don't open it after all.
  if (!wanted) { if (!SAFE) await runScript('tunnel-stop').catch(() => {}); setState({ status: 'off', url: null, error: null, since: null }); return }
  setState({ status: 'on', url, error: null, since: state.url === url && state.since ? state.since : Date.now() })
  if (readCache<{ url?: string }>(NOTIFIED_FILE, {}).url === url) return
  // Recorded only once owners were actually told, so a failed or rate-limited DM is retried
  // on the next restart instead of leaving them without the new address.
  if (await onUrl(url).catch(() => false)) writeJson(NOTIFIED_FILE, { url, at: Date.now() })
}

async function startNew(): Promise<void> {
  if (!wanted) return
  if (SAFE) { setState({ status: 'error', url: null, error: 'โหมดทดสอบ: ไม่เปิด tunnel', since: null }); return }
  if (!findCloudflared()) { setState({ status: 'error', url: null, error: 'ยังไม่ได้ติดตั้ง cloudflared (winget install Cloudflare.cloudflared)', since: null }); return }
  setState({ status: 'starting', url: null, error: null, since: Date.now() })
  await runScript('tunnel-start', false) // stops any tunnel of ours first
  const url = await waitForUrl(45_000)
  if (url) { failures = 0; await adopt(url); return }
  failures++
  nextTryAt = Date.now() + BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)]
  setState({ status: 'error', url: null, error: `cloudflared ไม่ได้ที่อยู่ภายใน 45 วินาที จะลองใหม่เองใน ${Math.round((nextTryAt - Date.now()) / 60_000)} นาที`, since: null })
}

// Cheap end-to-end check: the public URL reaches this app. PowerShell only when it doesn't.
async function healthy(url: string): Promise<boolean> {
  try { return (await fetch(`${url}/health`, { signal: AbortSignal.timeout(10_000) })).ok } catch { return false }
}

async function check(): Promise<void> {
  if (!wanted || busy) return
  busy = true
  try {
    const pid = recorded()?.pid
    if (pid && pidAlive(pid) && gateMatches()) {
      if (state.status === 'on' && (++checks % VERIFY_EVERY !== 0 || (state.url && (await healthy(state.url))) || (await ours()) !== false)) return
      // First look at a tunnel left running by an earlier run (or still coming up).
      const mine = await ours()
      if (mine === null) return
      if (mine) {
        const url = await waitForUrl(30_000)
        if (url) { await adopt(url); return }
      }
    } else if (state.status === 'on') {
      console.error('tunnel: cloudflared stopped, starting a new one')
    }
    if (Date.now() < nextTryAt) return
    await startNew()
  } catch (e) {
    setState({ status: 'error', url: null, error: (e as Error).message, since: null })
  } finally {
    busy = false
  }
}

export function enableTunnel(urlCallback: (url: string) => Promise<boolean>): void {
  wanted = true
  onUrl = urlCallback
  timer ??= setInterval(() => void check(), CHECK_MS)
  void check()
}

export async function disableTunnel(): Promise<void> {
  wanted = false
  if (timer) { clearInterval(timer); timer = null }
  // Stop accepting the public host first, even if stopping cloudflared fails below.
  setState({ status: 'off', url: null, error: null, since: null })
  if (!SAFE) await runScript('tunnel-stop')
}

export async function rotateTunnel(): Promise<void> {
  if (busy) throw new Error('กำลังจัดการ tunnel อยู่ ลองใหม่อีกสักครู่')
  busy = true
  failures = 0 // an owner asked for it: try now, whatever the backoff says
  nextTryAt = 0
  try { await startNew() } finally { busy = false }
}
