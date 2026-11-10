// Settings app for the Discord coordinator bot.
//   On this PC:  http://127.0.0.1:<port>, signed in with the key in .local/settings.key (settings.cmd).
//   Anywhere:    Tailscale Funnel (https://<pc>.<tailnet>.ts.net -> the public listener), Login with
//                Discord only; or, if turned on, a Cloudflare quick tunnel where owners can also ask
//                for a one-time link in their Discord DM.
import { join } from 'node:path'
import { Hono } from 'hono'
import { z } from 'zod'
import { secureHeaders } from 'hono/secure-headers'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import {
  APP_DIR, COMMANDS, HttpError, PRESETS, autostartEnabled, customRules, ensureLockdown,
  lockdownState, presetState, readAccess, readBotSettings, readConfig, readRoles,
  savePermissions, snowflake, snowflakes, syncOwners, validateRules, writeAccess, writeConfig, writeRoles,
  SAFE, SNOWFLAKE, LOCAL_DIR, LOG_DIR, restrictDirToOwner, writeGuardPolicy,
  readCache, syncHooks, writeJson, remoteEmails, RESTART_FILE, markRestartNeeded, saveNotifyFor,
  workspaceProfiles, CONFIG_FILE, ACCESS_FILE, rolesFile, botSettingsFile, CODE_ROOT, RELEASE, quietActive,
} from './lib/store'
import { runMigrations } from './lib/settings/migrations'
import { createWorkspace, listWorkspaces, preflight, readClaudeMd, removeWorkspace, renameWorkspace, writeClaudeMd } from './lib/workspaces'
import { botctlStatus, manual, recoverJournal, requestMove, requestSwitch, resolveInterrupted } from './lib/botctl'
import { usageReport } from './lib/usage'
import { memoryStatus, reconcileMemory, setupMemory } from './lib/memory'
import { claudeAccount } from './lib/account'
import { cutoffText } from './lib/settings/cutoff'
import { broadRules } from './lib/rules'
import { applyChanges, readSettings, restartsOf, schemaInfo, settings, type Applied, type Change } from './lib/settings/service'
import { registerRoleRoutes } from './lib/roles/routes'
import { refreshAfterRoles } from './lib/roles/service'
import { ROOMS_FILE, closeRoom, drainingRooms, openRooms, removeFromRooms, removeRoom, saveRoomAccess, startRooms, suspendRooms } from './lib/rooms'
import { offCard, slashStatus, startSlash } from './lib/slash'
import * as auth from './lib/auth'
import { botUser, guildChannels, postToChannel, sendDM, userInfo, usersInfo } from './lib/discord'
import { disableTunnel, enableTunnel, publicHost, publicOrigin, rotateTunnel, tunnelState } from './lib/tunnel'
import { runScript, socketWaitSec } from './lib/script'
import { CALLBACK_PATH, TX_COOKIE, finishLogin, oauthReady, oauthStatus, startLogin } from './lib/oauth'
import { adminLog, pruneAuditPerSettings, readAdminLog, readAuditLog } from './lib/logs'
import { loginFrom, loginLinkText, noticeAllowed, noticeCard, noticeRecipients, pairingConfirm, type Door, type NoticeKind } from './lib/notices'
import { clearRemovedDm, startDmSweep } from './lib/system-dm'
import { noteDenied, startPairingWatch, tellApproved } from './lib/pairing'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { routePath } from 'hono/route'
import {
  LEVELS, captureConsole, configureDevlog, debugOn, decideDebug, devlog, devlogStats, installProcessHooks,
  openWindow, previousRun, pruneDevlogPerSettings, readDevlog, setStopReason, type DebugWindow,
} from './lib/devlog'

// The app's own log before anything else (lib/devlog.ts, ROADMAP 1.1): a crash anywhere below,
// even in the migrations, is written down, and so is how the previous run ended.
installProcessHooks()
const previous = previousRun()
captureConsole()
function gitCommit(): string | null {
  // A release copy has no .git: its release.json names the commit it was made from.
  if (RELEASE) return RELEASE.commit.slice(0, 7)
  try {
    const head = readFileSync(join(CODE_ROOT, '.git', 'HEAD'), 'utf8').trim()
    if (!head.startsWith('ref: ')) return head.slice(0, 7)
    const ref = head.slice(5)
    try { return readFileSync(join(CODE_ROOT, '.git', ref), 'utf8').trim().slice(0, 7) } catch {}
    const packed = readFileSync(join(CODE_ROOT, '.git', 'packed-refs'), 'utf8').split('\n').find(l => l.endsWith(` ${ref}`))
    return packed ? packed.slice(0, 7) : null
  } catch { return null }
}
devlog.info('app.start', { pid: process.pid, commit: gitCommit(), release: RELEASE !== null, bun: Bun.version, safe: SAFE, previous: previous.last })
if (previous.last === 'no-stop-event' || previous.last === 'killed' || previous.stderr) devlog.warn('app.previous-run', { ...previous })

// Sessions, the local key and the logs (which quote Discord messages) are owner-only.
restrictDirToOwner(LOCAL_DIR)
restrictDirToOwner(LOG_DIR)
// bot.config.json up to the current layout (backed up to .local/backups first), before anything reads it.
runMigrations()
const settingsBefore = JSON.stringify(readBotSettings())
ensureLockdown()
syncHooks()
syncOwners()
// A switch or move this app was in the middle of when it stopped waits for an owner (never resumed).
recoverJournal()
// A memory clone set up for another repository than the setting now names is no longer trusted.
reconcileMemory()
// The running bot read the old file when it started; it only gets the new hooks/rules on restart.
if (JSON.stringify(readBotSettings()) !== settingsBefore) writeJson(join(LOCAL_DIR, 'restart.json'), { changedAt: Date.now() })

const PORT = Number(process.env.SETTINGS_PORT ?? readConfig().settingsPort ?? 7878)
const LOCAL_HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`]
const LOCAL_ORIGIN = `http://127.0.0.1:${PORT}`
// The pages (settings-app/web, built at deploy, docs/ADR-005). Listed once at start, so only files that
// exist then are served and a request path is never joined onto the folder. Any other path under /app/ is
// a page of the app itself.
const WEB_DIR = join(APP_DIR, 'web', 'dist', 'browser')
const WEB_FILES = new Map<string, string>()
// A strong ETag per file from its content, so a browser can ask whether its copy is still current and get
// a 304 with no body (docs/ADR-006).
const WEB_ETAGS = new Map<string, string>()
if (existsSync(WEB_DIR)) for (const f of new Bun.Glob('**/*').scanSync(WEB_DIR)) {
  const file = join(WEB_DIR, f)
  WEB_FILES.set(`/app/${f.replace(/\\/g, '/')}`, file)
  // Weak: one tag stands for the plain and the compressed answer alike.
  WEB_ETAGS.set(file, `W/"${new Bun.CryptoHasher('sha256').update(readFileSync(file)).digest('hex').slice(0, 32)}"`)
}
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2' }

const MAX_BODY = 64 * 1024 // every request body here is a small JSON object

// Security headers (CSP, HSTS, frame, sniffing) are added to every response by the Hono
// middleware at the bottom of this file.
const redirectTo = (location: string, extra: Record<string, string> = {}) =>
  new Response(null, { status: 302, headers: { Location: location, ...extra } })
const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra } })

// ---------- request context ----------

type Ctx = { req: Request; url: URL; local: boolean; viaPublic: boolean; secure: boolean; ip: string; token: string | null; session: auth.Session | null }

// viaPublic: the request arrived on the public listener (PUBLIC_PORT), which only Tailscale
// Funnel points at. Trust comes from the socket there, not from headers: never local, always
// https at the Funnel edge, and the local key can never be used.
function makeCtx(req: Request, viaPublic = false): Ctx {
  const url = new URL(req.url)
  if (viaPublic) url.protocol = 'https:'
  // Cloudflare stamps every tunneled request; a request without these headers on a local
  // Host really came from this PC, which is the only place the local key is accepted.
  const tunneled = viaPublic || req.headers.has('cf-connecting-ip') || req.headers.has('cf-ray')
  const local = !tunneled && LOCAL_HOSTS.includes(req.headers.get('host') ?? '')
  // Funnel appends the client address to X-Forwarded-For: the last entry is the one it added.
  const funnelIp = viaPublic ? (req.headers.get('x-forwarded-for') ?? '').split(',').pop()?.trim() || 'funnel' : null
  const ip = funnelIp ?? req.headers.get('cf-connecting-ip') ?? (local ? '127.0.0.1' : 'unknown')
  const token = auth.readCookie(req.headers.get('cookie'), 'sid')
  let session = auth.lookupSession(token)
  if (session && !authorized(session, local)) session = null
  return { req, url, local, viaPublic, secure: tunneled, ip, token, session }
}

function authorized(s: auth.Session, local: boolean): boolean {
  if (s.userId === auth.LOCAL_USER) return local
  return readConfig().owners.includes(s.userId)
}

// The stable public address the owner registered as a Discord redirect (e.g. a Tailscale Funnel
// https://<machine>.<tailnet>.ts.net). Quick Tunnel addresses change, so they can't host OAuth.
function oauthBase(): string | null {
  const v = String(readConfig().oauthBaseUrl ?? '')
  try { const u = new URL(v); return u.protocol === 'https:' && u.origin === v ? v : null } catch { return null }
}

function hostAllowed(req: Request): boolean {
  const host = req.headers.get('host') ?? ''
  if (LOCAL_HOSTS.includes(host)) return true
  const ob = oauthBase()
  if (ob && host === new URL(ob).host) return true
  const ph = publicHost()
  return !!ph && host === ph
}

// Mutations need our custom header (cross-site requests can't send it without a CORS
// preflight we never answer) and an Origin that is this app.
function mutationAllowed(ctx: Ctx): boolean {
  if (ctx.req.headers.get('x-requested-with') !== 'settings-app') return false
  const origin = ctx.req.headers.get('origin')
  return !!origin && [LOCAL_ORIGIN, `http://localhost:${PORT}`, publicOrigin(), oauthBase()].includes(origin)
}

const baseUrl = (ctx?: Ctx) => (ctx?.local ? LOCAL_ORIGIN : publicOrigin() ?? LOCAL_ORIGIN)
const actorOf = (ctx: Ctx) => ctx.session!.userId
// Which way in this request used, for the page's cut-off wording (audit D-12).
const doorOf = (ctx: Ctx) => (ctx.local ? 'local' : ctx.viaPublic ? 'funnel' : 'cloudflare')
// devlog for every login outcome (always written): info when it worked, warn otherwise.
function authEvent(ctx: Ctx, event: string, how: string, result: string, extra: Record<string, unknown> = {}): void {
  const fields = { actor: ctx.session?.userId, door: doorOf(ctx), result, how, ip: ctx.ip, ...extra }
  if (result === 'ok') devlog.info(event, fields)
  else devlog.warn(event, fields)
}
// Per-IP and per-owner limits (security.rateLimits; tighten-only). Login windows are 10 minutes.
const limits = () => settings().security.rateLimits
const TEN_MIN = 600_000

// ---------- owner notifications by DM ----------

// Where an owner can open the app from outside, for a notice: the Funnel address only while
// tailscale really serves it for this app, otherwise the Cloudflare tunnel, otherwise none.
async function publicDoor(): Promise<Door> {
  const base = oauthBase()
  if (base && oauthReady()) {
    const st = await runScript('funnel-status').then(JSON.parse).catch(() => null)
    if (st?.public && st.ours && st.url === base) return { url: `${base}/`, via: 'funnel' }
  }
  const tunnel = publicOrigin()
  return tunnel ? { url: `${tunnel}/`, via: 'cloudflare' } : null
}

// `door` is passed for 'url' (the new tunnel address); the others look it up.
async function notifyOwners(kind: NoticeKind, only?: string, door?: Door, detail?: string): Promise<number> {
  const cfg = readConfig()
  if (!noticeAllowed(kind, cfg.notify)) return 0
  // A bot stuck in a restart loop must not DM owners on every start.
  if ((kind === 'online' || kind === 'offline') && !only && !auth.allow(`notify-${kind}`, limits().notifyPerHour, 3600_000)) return 0
  const message = noticeCard(kind, cfg, kind === 'offline' ? null : door !== undefined ? door : await publicDoor(), Date.now(), detail)
  let sent = 0
  // Each owner's own switches (lib/notices.ts): asked here, for every notice that goes to all of them.
  for (const id of only ? [only] : noticeRecipients(kind, cfg.owners, cfg.notify, cfg.notifyFor)) {
    try { await sendDM(id, message); sent++ } catch (e) { console.error(`notify ${kind} -> ${id}: ${(e as Error).message}`) }
  }
  return sent
}

// True when owners were told (or chose not to be): only then is the URL recorded as notified.
async function onTunnelUrl(url: string): Promise<boolean> {
  console.log(`public url ${url}`)
  if (!noticeAllowed('url', readConfig().notify)) return true
  if (!auth.allow('notify-url', limits().notifyUrlPerHour, 3600_000)) return false
  return (await notifyOwners('url', undefined, { url: `${url}/`, via: 'cloudflare' })) > 0
}

// ---------- bot process control (delegates to discord-bot.ps1 through lib/script) ----------

// The script scans every process through WMI, and each open tab polls status, so one answer
// is shared for a few seconds.
let stateCache: { at: number; value: Promise<any> } | null = null
function botState(fresh = false): Promise<any> {
  if (fresh || !stateCache || Date.now() - stateCache.at > settings().system.statusCacheSec * 1000) {
    stateCache = { at: Date.now(), value: runScript('state').then(JSON.parse).catch(e => ({ running: false, error: (e as Error).message })) }
  }
  return stateCache.value
}

// A page that opens takes the last answer at once and the fresh one comes in the background: the script
// takes about 0.7 s, and the page asks /api/status as soon as it has opened. /api/status, start and stop
// still wait for a fresh answer (docs/ADR-006).
function botStateNow(): Promise<any> {
  const last = stateCache?.value
  const next = botState()
  return last && next !== last ? last : next
}

// For /on, which has 3 seconds to answer: the pid the script recorded when it started the bot says
// yes at once. Otherwise the script's own check gets 2 seconds; no answer in time is not read as
// either way (null), and then no room opens.
async function botRunningNow(): Promise<boolean | null> {
  try {
    const pid = Number(readFileSync(join(LOCAL_DIR, 'bot.pid'), 'utf8').trim())
    if (pid > 0) { process.kill(pid, 0); return true }
  } catch {}
  const st = await Promise.race([botState(), Bun.sleep(2000).then(() => null)])
  return !st || st.error ? null : st.running === true
}

// The change time lib/store.ts keeps (markRestartNeeded), compared with the bot's start time.
function needsRestart(status: any): boolean {
  const changedAt = readCache<{ changedAt?: number }>(RESTART_FILE, {}).changedAt ?? 0
  const since = Date.parse(status?.since ?? '')
  return !!status?.running && changedAt > (Number.isNaN(since) ? 0 : since)
}

// ---------- settings (lib/settings: one schema, docs/ADR-002) ----------

// Audit log retention (logs.auditRetentionDays): at start, once a day, and when it changes.
// Skipped (with a warning) when the stored value is invalid or the read degraded (SETTINGS-5).
function pruneAudit(): void {
  const t0 = performance.now()
  const { removed, skipped } = pruneAuditPerSettings(readSettings())
  if (removed.length) adminLog('system', 'ลบ audit log ที่เก่ากว่าอายุเก็บ', removed.join(', '))
  devlog[removed.length || skipped ? 'info' : 'debug']('audit.prune', { ms: Math.round(performance.now() - t0), result: skipped ? 'skipped' : 'ok', removed: removed.length, ...(skipped ? { skipped } : {}) })
}

// ---------- the app's own log (lib/devlog.ts, ROADMAP 1.1) ----------

// Retention (logs.devlogRetentionDays) the same way as the audit log's: never on a repaired value.
function pruneDevlog(): void {
  const { removed, skipped } = pruneDevlogPerSettings(readSettings())
  if (removed.length || skipped) devlog.info('devlog.prune', { result: skipped ? 'skipped' : 'ok', removed: removed.length, ...(skipped ? { skipped } : {}) })
}

// Debug mode = logs.debug on AND a window opened by turning it on (kept in .local/devlog.json, so
// a restart does not lengthen it). When the window ends, or the setting is on with no window (the
// file was edited by hand), the app turns the setting back off itself. Checked every 30 s; the
// logger also stops writing debug lines the moment the window ends, timer or not.
const DEBUG_FILE = join(LOCAL_DIR, 'devlog.json')
let offFailed = false // the setting could not be written back off: say so once, not every 30 s
function syncDebug(why: 'start' | 'change' | 'tick', actor = 'system'): void {
  const s = settings().logs
  if (why === 'change') offFailed = false
  configureDevlog({ maxBytes: s.devlogMaxMb * 1024 * 1024, retentionDays: s.devlogRetentionDays })
  let win = readCache<DebugWindow | null>(DEBUG_FILE, null)
  const now = Date.now()
  if (why === 'change' && s.debug && !(win && decideDebug(true, win, now).on)) {
    win = openWindow(s.debugHours, now)
    writeJson(DEBUG_FILE, win)
    devlog.info('devlog.debug', { actor, result: 'on', until: new Date(win.until).toISOString(), hours: s.debugHours })
  }
  if (why === 'change' && !s.debug && win) {
    writeJson(DEBUG_FILE, null)
    devlog.info('devlog.debug', { actor, result: 'off', reason: 'owner' })
  }
  const d = decideDebug(s.debug, win, now)
  configureDevlog({ debugUntil: d.until })
  if (!d.turnOff || offFailed) return
  const reason = win ? 'expired' : 'no window (set outside the page)'
  devlog.info('devlog.debug', { actor: 'system', result: 'off', reason })
  // Inside the try: this runs at startup and from a bare timer, where a throw would end the app
  // (audit v0.5.0 contracts-3).
  try {
    writeJson(DEBUG_FILE, null)
    applyChanges([{ path: 'logs.debug', to: false }], { checkFrom: false, gate: false, local: true, actor: 'system' })
    adminLog('system', 'ปิดโหมด debug ของแอปเอง', reason === 'expired' ? 'ครบเวลาที่ตั้งไว้' : 'เปิดโดยไม่ผ่านหน้าเว็บ')
  } catch (e) {
    // Debug is already off in memory; only the files still say on (e.g. an invalid value elsewhere
    // in "logs", or .local/devlog.json not writable).
    offFailed = true
    devlog.warn('devlog.debug', { result: 'setting not written', error: (e as Error).message })
  }
}

// What a saved setting set in motion, so the page says what really happens (audit R-45, D-9):
// tunnel = 'starting' | 'stopped' | 'rotating' | null, and whether owners get the new address by DM.
type Effects = { tunnel: 'starting' | 'stopped' | 'rotating' | null; willNotify: boolean }
const willNotifyUrl = () => !SAFE && settings().notify.url

// What a saved setting sets in motion; the service itself only validates and writes files.
async function afterChange(applied: Applied[], actor = 'system'): Promise<Effects> {
  const changed = (path: string) => applied.some(a => a.path === path || a.path.startsWith(path + '.'))
  const fx: Effects = { tunnel: null, willNotify: false }
  if (restartsOf(applied).includes('bot')) markRestartNeeded()
  // The guard reads the allowed subagent models from the policy on every call: live.
  if (changed('bot.model') || changed('bot.claudeConfigDir')) writeGuardPolicy()
  if (changed('roles.defs')) refreshAfterRoles()
  if (changed('director.memoryRepo')) reconcileMemory()
  if (changed('logs.auditRetentionDays')) pruneAudit()
  if (['logs.debug', 'logs.debugHours', 'logs.devlogMaxMb', 'logs.devlogRetentionDays'].some(changed)) syncDebug('change', actor)
  if (changed('logs.devlogRetentionDays')) pruneDevlog()
  if (changed('remote.enabled')) {
    if (settings().remote.enabled) { enableTunnel(onTunnelUrl); fx.tunnel = 'starting'; fx.willNotify = willNotifyUrl() }
    else { await disableTunnel(); fx.tunnel = 'stopped' }
  } else if (changed('remote.emails') && settings().remote.enabled && !SAFE) {
    // The gate is set when cloudflared starts: the running tunnel is replaced with one that has it.
    void rotateTunnel().catch(e => console.error(`email gate: ${(e as Error).message}`))
    fx.tunnel = 'rotating'
    fx.willNotify = willNotifyUrl()
  }
  return fx
}

// The door a request came through, for the cut-off check (lib/settings/cutoff.ts).
const cutoffOf = (ctx: Ctx) => (a: Applied) => cutoffText({ local: ctx.local, viaPublic: ctx.viaPublic, origin: ctx.url.origin }, settings(), a)
const confirmOf = (body: any): string[] => (Array.isArray(body?.confirm) ? body.confirm.filter((p: unknown) => typeof p === 'string') : [])

// The old per-card endpoints save through the same schema and the same gate as PATCH (audit
// R-12, R-48): high-risk values and changes that cut off the caller answer 428 until the request
// lists their paths in `confirm`. Only `from` is not checked (these bodies never carried it).
async function saveLegacy(ctx: Ctx, changes: Change[], confirm: string[]): Promise<{ applied: Applied[]; effects: Effects }> {
  const applied = applyChanges(changes, { checkFrom: false, gate: true, local: ctx.local, confirm, cutoff: cutoffOf(ctx), actor: ctx.session?.userId })
  return { applied, effects: await afterChange(applied, ctx.session?.userId) }
}

// ---------- validation helpers ----------

const ROLES = ['owner', 'dev', 'viewer']

function oneOf<T extends string>(v: unknown, list: readonly T[], what: string): T {
  if (!list.includes(v as T)) throw new HttpError(400, `${what} ไม่ถูกต้อง`)
  return v as T
}

// ---------- state ----------

async function fullState(ctx: Ctx) {
  const cfg = readConfig()
  const a = readAccess()
  const roles = readRoles()
  const settings = readBotSettings()
  const pending = Object.entries(a.pending).filter(([, p]) => p.expiresAt > Date.now())
  const rooms = cfg.roomAccess
  const userIds = [...new Set([...a.allowFrom, ...cfg.owners, ...Object.keys(roles.users), ...Object.values(rooms).flatMap(r => r.allowFrom)])]
  const sessions = auth.listSessions()
  const me = ctx.session!.userId
  // Asked at the same time: each may wait on Discord, and the bot's state on PowerShell (docs/ADR-006).
  const [infos, { channels, channelError }, [status, bot]] = await Promise.all([
    usersInfo([...userIds, ...pending.map(([, p]) => p.senderId), ...sessions.map(s => s.userId).filter(id => id !== auth.LOCAL_USER), ...(me !== auth.LOCAL_USER ? [me] : [])]),
    guildChannels(cfg.guildId).then(list => ({ channels: list, channelError: null as string | null }), e => ({ channels: [] as Awaited<ReturnType<typeof guildChannels>>, channelError: (e as Error).message as string | null })),
    Promise.all([botStateNow(), botUser()]),
  ])
  const known = new Set(channels.map(c => c.id))
  const open = openRooms()
  const draining = drainingRooms()
  const groupRow = (id: string) => ({
    enabled: Object.hasOwn(rooms, id),
    allowFrom: Object.hasOwn(rooms, id) ? rooms[id].allowFrom : [],
    openUntil: open[id]?.until ?? null,
    openBy: open[id]?.by ?? null,
    draining: !!draining[id],
  })

  return {
    me: me === auth.LOCAL_USER
      ? { id: me, name: 'เจ้าของเครื่อง (บนคอมนี้)', avatar: null, local: true, door: doorOf(ctx) }
      : { id: me, name: infos[me]?.name ?? me, avatar: infos[me]?.avatar ?? null, local: ctx.local, door: doorOf(ctx) },
    bot,
    status,
    needsRestart: needsRestart(status),
    config: { model: cfg.model, effort: cfg.effort, permissionMode: cfg.permissionMode, sessionName: cfg.sessionName, autoStartBot: cfg.autoStartBot, remoteAccess: cfg.remoteAccess, guildId: cfg.guildId },
    owners: cfg.owners,
    notifyFor: cfg.notifyFor,
    dmPolicy: a.dmPolicy,
    users: userIds.map(id => {
      const owner = cfg.owners.includes(id)
      const r = roles.users[id]
      return {
        id,
        name: infos[id]?.name ?? null,
        username: infos[id]?.username ?? null,
        avatar: infos[id]?.avatar ?? null,
        owner,
        dm: a.allowFrom.includes(id),
        role: owner ? 'owner' : r?.role ?? 'dev',
        // Not in roles.json (e.g. paired with the plugin's own /discord:access): the bot takes no action for them.
        unset: !owner && !r,
        commands: owner ? null : r?.commands ?? null,
        topics: r?.topics ?? [],
        channels: Object.entries(rooms).filter(([, r]) => r.allowFrom.includes(id)).map(([cid]) => cid),
      }
    }),
    pending: pending.map(([code, p]) => ({ code, senderId: p.senderId, name: infos[p.senderId]?.name ?? null, avatar: infos[p.senderId]?.avatar ?? null, ageMin: Math.round((Date.now() - p.createdAt) / 60000), confirm: pairingConfirm({ senderId: p.senderId, name: infos[p.senderId]?.name ?? null, username: infos[p.senderId]?.username ?? null }, cfg.permissionMode) })),
    channels: [
      ...channels.map(c => ({ ...c, missing: false, ...groupRow(c.id) })),
      ...Object.keys(rooms).filter(id => !known.has(id)).map(id => ({ id, name: id, category: '', type: 0, missing: true, ...groupRow(id) })),
    ],
    channelError,
    slash: slashStatus(),
    delivery: {
      ackReaction: a.ackReaction ?? '',
      replyToMode: a.replyToMode ?? 'first',
      textChunkLimit: a.textChunkLimit ?? 2000,
      chunkMode: a.chunkMode ?? 'length',
    },
    permissions: {
      presets: Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, { label: p.label, rules: p.rules, mode: presetState(settings.permissions ?? {})[k] }])),
      custom: customRules(settings.permissions ?? {}),
      broad: broadRules(customRules(settings.permissions ?? {})),
    },
    lockdown: lockdownState(),
    remote: { enabled: cfg.remoteAccess, emails: remoteEmails(cfg), ...tunnelState() },
    oauth: {
      ...oauthStatus(),
      baseUrl: oauthBase(),
      // Exactly what the owner registers under OAuth2 → Redirects in the Discord Developer Portal.
      redirectUris: [`http://localhost:${PORT}${CALLBACK_PATH}`, ...(oauthBase() ? [oauthBase() + CALLBACK_PATH] : [])],
      publicPort: PUBLIC_PORT,
      publicError,
    },
    notify: cfg.notify,
    workspaces: workspaceProfiles(cfg), // switched on the Workspace page (lib/botctl.ts)
    safe: SAFE,
    autostart: autostartEnabled(),
    sessions: sessions
      .sort((x, y) => y.lastSeen - x.lastSeen)
      .map(s => ({ id: s.id, userId: s.userId, name: s.userId === auth.LOCAL_USER ? 'บนคอมนี้ (key)' : infos[s.userId]?.name ?? s.userId, via: s.via, ip: s.ip, ua: s.ua, created: s.created, lastSeen: s.lastSeen, current: s.id === ctx.session!.id })),
  }
}

// Changes on disk the page should reload for (pairing requests, another owner's save, the
// plugin's own writes): one cheap stamp of the files the state is built from (audit R-50, D-16).
function stateVersion(): string {
  const stamp = (f: string) => { try { const s = statSync(f); return `${s.mtimeMs}:${s.size}` } catch { return '-' } }
  return [CONFIG_FILE, ACCESS_FILE, rolesFile(), botSettingsFile(), RESTART_FILE, ROOMS_FILE].map(stamp).join('|')
}

// ---------- mutations ----------

function saveUser(id: string, body: any): void {
  snowflake(id, 'User ID')
  const role = oneOf(body.role, ROLES, 'บทบาท')
  const cfg = readConfig()
  const wasOwner = cfg.owners.includes(id)
  if (role === 'owner' && !wasOwner) cfg.owners.push(id)
  if (role !== 'owner' && wasOwner) {
    if (cfg.owners.length === 1) throw new HttpError(400, 'ต้องมี owner อย่างน้อย 1 คน เพิ่ม owner คนอื่นก่อน')
    cfg.owners = cfg.owners.filter(o => o !== id)
  }
  writeConfig(cfg)

  const a = readAccess()
  // Owners always stay on the DM allowlist: permission prompts are relayed only there.
  const dm = role === 'owner' ? true : body.dm === true // explicit only: the DM allowlist also gets the Allow buttons (audit R-4)
  if (dm && !a.allowFrom.includes(id)) a.allowFrom.push(id)
  if (!dm) a.allowFrom = a.allowFrom.filter(x => x !== id)
  writeAccess(a)

  const r = readRoles()
  const commands = role === 'owner' || body.commands == null ? null
    : (Array.isArray(body.commands) ? body.commands : []).filter((c: string) => COMMANDS.includes(c))
  const topics = (Array.isArray(body.topics) ? body.topics : []).map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 20)
  // A role set on the Roles page stays: this page only knows owner, dev and viewer. Losing owner rights
  // takes it away.
  const held = r.users[id]?.role
  const keep = held !== undefined && !ROLES.includes(held) && !(wasOwner && role !== 'owner')
  r.users[id] = { role: keep ? held : role, commands, topics }
  writeRoles(r)
  if (wasOwner && role !== 'owner') auth.revokeUser(id)
}

function deleteUser(id: string): string[] {
  snowflake(id, 'User ID')
  const cfg = readConfig()
  if (cfg.owners.includes(id)) {
    if (cfg.owners.length === 1) throw new HttpError(400, 'ลบ owner คนสุดท้ายไม่ได้ เพิ่ม owner คนอื่นก่อน')
    cfg.owners = cfg.owners.filter(o => o !== id)
    delete cfg.notifyFor[id]
    writeConfig(cfg)
  }
  const a = readAccess()
  a.allowFrom = a.allowFrom.filter(x => x !== id)
  writeAccess(a)
  const closed = removeFromRooms(id)
  const r = readRoles()
  delete r.users[id]
  writeRoles(r)
  auth.revokeUser(id)
  return closed
}

// Mirrors the plugin's /discord:access pair: allowlist the sender, drop the code, and leave
// approved/<senderId> (contents = DM channel) so the channel server sends "you're in".
function approvePairing(code: string, role: 'viewer' | 'dev'): { senderId: string; chatId: string; owner: boolean; role: string } {
  const a = readAccess()
  // Own keys only: "__proto__" or "constructor" from the URL would otherwise read the prototype
  // and push `undefined` into the DM allowlist.
  const p = Object.hasOwn(a.pending, code) ? a.pending[code] : undefined
  if (!p || p.expiresAt < Date.now()) throw new HttpError(404, 'ไม่พบรหัสนี้ หรือรหัสหมดอายุแล้ว')
  if (!a.allowFrom.includes(p.senderId)) a.allowFrom.push(p.senderId)
  delete a.pending[code]
  writeAccess(a)
  // No file in the plugin's approved/ folder: that makes the plugin say "Paired! Say hi to Claude." in
  // English. The person hears it from the app instead (lib/pairing.ts tellApproved, in the route).
  const cfg = readConfig()
  const owner = cfg.owners.length === 0
  if (owner) { cfg.owners.push(p.senderId); writeConfig(cfg) }
  const r = readRoles()
  if (!r.users[p.senderId]) { r.users[p.senderId] = { role: owner ? 'owner' : role, commands: null, topics: [] }; writeRoles(r) }
  syncOwners()
  return { senderId: p.senderId, chatId: p.chatId, owner, role: owner ? 'owner' : r.users[p.senderId].role }
}

function denyPairing(code: string): void {
  const a = readAccess()
  if (!Object.hasOwn(a.pending, code)) throw new HttpError(404, 'ไม่พบรหัสนี้')
  const who = a.pending[code]?.senderId
  delete a.pending[code]
  writeAccess(a)
  // Refused: that person is not taken as a new request again for a day (lib/pairing.ts).
  if (typeof who === 'string') noteDenied(who)
}

// The page keeps who may use a room. It never opens one: that is /on in the room, where people see it.
function saveChannel(id: string, body: any): void {
  snowflake(id, 'Channel ID')
  const everyone = body.everyone === true
  const allowFrom = everyone ? [] : snowflakes(body.allowFrom ?? [])
  if (!everyone && !allowFrom.length) throw new HttpError(400, 'เลือกคนที่ใช้ห้องนี้ได้อย่างน้อย 1 คน หรือเลือก "ทุกคนในห้อง"')
  saveRoomAccess(id, allowFrom)
}

function deleteChannel(id: string): void {
  removeRoom(snowflake(id, 'Channel ID'))
}

// The old card routes read a missing field as "back to the default" (e.g. {} to /api/funnel would
// turn Funnel off), so each route names the fields its card always sends, and a body without them
// is refused (audit R-11). The values themselves are checked by the schema or the route.
const ROUTE_FIELDS = {
  delivery: { ackReaction: z.string(), textChunkLimit: z.union([z.number(), z.string()]), replyToMode: z.string(), chunkMode: z.string() },
  permissions: { presets: z.record(z.string(), z.unknown()), custom: z.object({ allow: z.array(z.unknown()), ask: z.array(z.unknown()), deny: z.array(z.unknown()) }) },
  oauth: { baseUrl: z.string() },
  enabled: { enabled: z.boolean() },
  emails: { emails: z.array(z.unknown()) },
} satisfies Record<string, z.ZodRawShape>
function need(body: unknown, fields: z.ZodRawShape): void {
  const r = z.looseObject(fields).safeParse(body)
  if (!r.success) throw new HttpError(400, `คำขอไม่ครบหรือผิดชนิด: ${[...new Set(r.error.issues.map(i => i.path.join('.')))].join(', ')}`)
}

// The old cards send whole lists: they are cleaned as the page always cleaned them, and the
// schema decides what is allowed.
const cleanList = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(x => String(x).trim()).filter(Boolean))]
// A field the card leaves out goes back to its default (null), as the card has always meant.
const deliveryChanges = (body: any): Change[] => [
  { path: 'delivery.ackReaction', to: String(body.ackReaction ?? '').trim() },
  { path: 'delivery.replyToMode', to: body.replyToMode ?? null },
  { path: 'delivery.textChunkLimit', to: body.textChunkLimit == null ? null : Number(body.textChunkLimit) },
  { path: 'delivery.chunkMode', to: body.chunkMode ?? null },
]

function savePermissionsBody(body: any): void {
  const custom = {
    allow: validateRules(body.custom?.allow ?? [], 'อนุญาต'),
    ask: validateRules(body.custom?.ask ?? [], 'ถามก่อน'),
    deny: validateRules(body.custom?.deny ?? [], 'ห้าม'),
  }
  const seen = new Map<string, string>()
  for (const [list, rules] of Object.entries(custom)) {
    for (const r of rules) {
      if (seen.has(r)) throw new HttpError(400, `กฎ ${r} อยู่ทั้ง "${seen.get(r)}" และ "${list}"`)
      seen.set(r, list)
    }
  }
  savePermissions(body.presets ?? {}, custom)
}

// ---------- HTTP (Hono) ----------

// No body at all (the page's action buttons send none) is {}. A body that is there but is not a
// JSON object, e.g. bad JSON or an upload cut off on a phone, is refused before any handler runs:
// handlers read a missing field as "back to the default", so {} would reset settings.
async function jsonBody(req: Request): Promise<Record<string, any>> {
  if (!req.body) return {}
  let text: string
  try { text = await req.text() } catch { throw new HttpError(400, 'อ่านคำขอไม่ครบ ลองใหม่อีกครั้ง') }
  if (!text.trim()) return {}
  let v: unknown
  try { v = JSON.parse(text) } catch { throw new HttpError(400, 'คำขอไม่ใช่ JSON ที่ถูกต้อง') }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'คำขอต้องเป็น JSON object')
  return v as Record<string, any>
}

async function handleInternal(ctx: Ctx, body: any): Promise<Response> {
  // Called by hooks/notify.ts on this PC only.
  if (!ctx.local || !auth.checkKey(ctx.req.headers.get('x-settings-key'))) return json({ error: 'forbidden' }, 403)
  // 'paired' is sent only to the newly paired person from the approve route, never from here.
  const kind = oneOf(body.mode, ['online', 'offline'] as const, 'mode')
  // A workspace switch is under way (lib/botctl.ts): its stop and start are not news for owners.
  if (quietActive()) return json({ ok: true, sent: 0, quiet: true })
  return json({ ok: true, sent: await notifyOwners(kind) })
}

// Each listener passes its own `viaPublic` into app.fetch: trust comes from the socket a request
// arrived on, never from anything inside the request.
// `waitFor` sets how long this request's connection may carry nothing (Bun's server.timeout).
type Env = { Bindings: { viaPublic: boolean; waitFor: (seconds: number) => void }; Variables: { ctx: Ctx; body: any } }
const app = new Hono<Env>()

// devlog: every request (but /health, which the scripts poll), first in the chain so a 421 or a
// 413 is seen too. The route pattern only, never the raw URL (a query can hold a one-time token or
// an OAuth code) and never a header or body. debug in general; 5xx always, as error.
app.use('*', async (c, next) => {
  const t0 = performance.now()
  await next()
  if (c.req.path === '/health') return
  const ctx = c.get('ctx') as Ctx | undefined
  const status = c.res.status
  let route = routePath(c, -1)
  const fields: Record<string, unknown> = {
    actor: ctx?.session?.userId, door: ctx ? doorOf(ctx) : c.env.viaPublic ? 'funnel' : 'local port',
    ms: Math.round(performance.now() - t0), result: status, method: c.req.method,
  }
  if (status === 404 && route.endsWith('*')) { route = '(no route)'; fields.path = c.req.path.slice(0, 120) }
  fields.route = route
  if (ctx && !ctx.local) fields.ip = ctx.ip
  if (status >= 500) devlog.error('http.request', fields)
  else devlog.debug('http.request', fields)
})

app.use('*', secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"], imgSrc: ["'self'", 'https://cdn.discordapp.com', 'data:'], styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: ["'self'"], connectSrc: ["'self'"], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
  },
  xFrameOptions: 'DENY',
  // Browsers only honor this over HTTPS (tunnel, Funnel); on http://127.0.0.1 it is ignored.
  strictTransportSecurity: 'max-age=31536000',
}))
// Nothing is stored unless a route says otherwise: only page files and the schema do (docs/ADR-006).
app.use('*', async (c, next) => {
  await next()
  if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store')
})

// Host allowlist before anything else (DNS rebinding). The public listener answers only for the
// registered public host (e.g. <pc>.<tailnet>.ts.net).
app.use('*', async (c, next) => {
  const req = c.req.raw
  const viaPublic = c.env.viaPublic
  const ok = viaPublic ? !!oauthBase() && req.headers.get('host') === new URL(oauthBase()!).host : hostAllowed(req)
  if (!ok) return c.text('bad host', 421)
  c.set('ctx', makeCtx(req, viaPublic))
  await next()
})
// The 64 KiB policy, with or without a Content-Length. Bun's own limit (SERVE_OPTIONS) is set
// above it as a hard ceiling: at the same size, Bun would throw from inside this read on a
// chunked body and the refusal would be logged as an internal error instead of answered.
app.use('*', bodyLimit({ maxSize: MAX_BODY, onError: () => json({ error: 'คำขอใหญ่เกินไป' }, 413) }))

app.all('/health', c => c.text('ok'))
// The pages live at /app/. A bookmark, an old shortcut (its #k= stays with the redirect) and a login link
// from a DM all end up there.
app.get('/', c => c.redirect('/app/'))
app.get('/index.html', c => c.redirect('/app/'))
app.get('/auth/link', c => c.redirect(`/app/link${new URL(c.req.url).search}`))
app.get('/app', c => c.redirect('/app/'))
// Compressed: the page files, and the schema, which is the same for everyone. Never an answer that holds
// secrets next to what a visitor can influence: compressing those can leak them through the answer's size.
app.use('/app/*', compress())
app.use('/api/schema', compress())
// What a browser may keep (web.dev/articles/http-cache, docs/ADR-006):
// - a file whose name is a hash of its content: a year, never asked about again.
// - main-*.js and favicon.svg: kept, but checked with the ETag first; unchanged costs a 304 with no body.
//   Angular names main before its last build step rewrites it, so that name does not follow its content.
// - the page itself, served for every page address including the login link and its token: never kept,
//   so a deploy shows at once and the token is not stored.
const VERSIONED_FILE = /^\/app\/(?:(?:chunk|styles)-[A-Za-z0-9_-]{8}\.(?:js|css)|media\/[\w-]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+)$/
const bareTag = (t: string) => t.trim().replace(/^W\//, '')
const sameTag = (header: string | null | undefined, tag: string) => !!header && header.split(',').some(t => bareTag(t) === bareTag(tag))
app.get('/app/*', c => {
  const path = new URL(c.req.url).pathname
  const asked = WEB_FILES.get(path)
  const file = asked ?? (/\.[A-Za-z0-9]+$/.test(path) ? undefined : WEB_FILES.get('/app/index.html'))
  if (!file) return c.text(WEB_FILES.size ? 'not found' : 'the web pages are not built yet: deploy, or run "node node_modules/@angular/cli/bin/ng.js build" in settings-app/web, then restart the app', 404)
  const type = TYPES[file.split('.').pop()!] ?? 'application/octet-stream'
  if (!asked || path === '/app/index.html') return new Response(Bun.file(file), { headers: { 'Content-Type': type } })
  const tag = WEB_ETAGS.get(file)!
  if (VERSIONED_FILE.test(path)) return new Response(Bun.file(file), { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', ETag: tag } })
  const keep = { 'Cache-Control': 'no-cache', ETag: tag }
  if (sameTag(c.req.header('If-None-Match'), tag)) return new Response(null, { status: 304, headers: { ...keep, Vary: 'Accept-Encoding' } })
  return new Response(Bun.file(file), { headers: { ...keep, 'Content-Type': type } })
})

// ---- Login with Discord (OAuth2 + PKCE, lib/oauth.ts) ----
const loginPage = (why: string) => `/app/login?login=${why}`
// Only where the redirect is registered: this PC as http://localhost:<port>, or the stable
// public address. GETs by design (browser redirects); CSRF is covered by state + the tx cookie.
const oauthRedirectBase = (ctx: Ctx) =>
  ctx.local ? `http://localhost:${PORT}` : oauthBase() && ctx.url.origin === oauthBase() ? oauthBase()! : null

// The Funnel door is Discord-only: no DM links there, so the internet can't make the bot DM owners.
app.get('/auth/methods', c => json({ discord: oauthReady() && !!oauthRedirectBase(c.var.ctx), dm: !c.var.ctx.viaPublic }))

app.get('/auth/discord/start', async c => {
  const ctx = c.var.ctx
  const base = oauthRedirectBase(ctx)
  if (!auth.allow(`oauth-ip:${ctx.ip}`, limits().oauthPerIp, TEN_MIN)) { authEvent(ctx, 'auth.login', 'oauth start', 'rate-limited'); return redirectTo(loginPage('slow')) }
  if (!base) { authEvent(ctx, 'auth.login', 'oauth start', 'no redirect for this address'); return redirectTo(loginPage('failed')) }
  // The tx cookie must be set on the same host Discord sends the browser back to.
  if (ctx.local && ctx.req.headers.get('host') !== `localhost:${PORT}`) return redirectTo(`http://localhost:${PORT}/auth/discord/start`)
  try {
    const { txId, url: to } = await startLogin(base + CALLBACK_PATH)
    devlog.debug('auth.login', { door: doorOf(ctx), result: 'sent to Discord', how: 'oauth start' })
    return redirectTo(to, { 'Set-Cookie': `${TX_COOKIE}=${txId}; Path=/auth/discord; HttpOnly; SameSite=Lax; Max-Age=600${base.startsWith('https:') ? '; Secure' : ''}` })
  } catch (e) {
    authEvent(ctx, 'auth.login', 'oauth start', 'error', { error: (e as Error).message })
    console.error(`oauth start: ${(e as Error).message}`)
    return redirectTo(loginPage('failed'))
  }
})

app.get('/auth/discord/callback', async c => {
  const ctx = c.var.ctx
  const base = oauthRedirectBase(ctx)
  const clearTx = `${TX_COOKIE}=; Path=/auth/discord; HttpOnly; SameSite=Lax; Max-Age=0`
  if (!auth.allow(`oauth-ip:${ctx.ip}`, limits().oauthPerIp, TEN_MIN)) { authEvent(ctx, 'auth.login', 'oauth', 'rate-limited'); return redirectTo(loginPage('slow'), { 'Set-Cookie': clearTx }) }
  if (!base) { authEvent(ctx, 'auth.login', 'oauth', 'no redirect for this address'); return redirectTo(loginPage('failed'), { 'Set-Cookie': clearTx }) }
  let userId: string
  try {
    userId = await finishLogin(auth.readCookie(ctx.req.headers.get('cookie'), TX_COOKIE), ctx.url)
  } catch (e) {
    authEvent(ctx, 'auth.login', 'oauth', 'failed', { error: (e as Error).message })
    console.error(`oauth callback: ${(e as Error).message}`)
    return redirectTo(loginPage('failed'), { 'Set-Cookie': clearTx })
  }
  if (!readConfig().owners.includes(userId)) {
    adminLog(userId, 'เข้าสู่ระบบด้วย Discord ไม่สำเร็จ (ไม่ใช่ owner)', `IP ${ctx.ip}`)
    authEvent(ctx, 'auth.login', 'oauth', 'not an owner', { actor: userId })
    return redirectTo(loginPage('denied'), { 'Set-Cookie': clearTx })
  }
  const token = auth.createSession(userId, 'discord-oauth', ctx.ip, ctx.req.headers.get('user-agent') ?? '')
  adminLog(userId, 'เข้าสู่ระบบ', `Discord OAuth · ${ctx.local ? 'บนคอมนี้' : 'ผ่านอินเทอร์เน็ต'} · IP ${ctx.ip}`)
  authEvent(ctx, 'auth.login', 'oauth', 'ok', { actor: userId })
  const headers = new Headers({ Location: '/app/' })
  headers.append('Set-Cookie', auth.sessionCookie(token, base.startsWith('https:')))
  headers.append('Set-Cookie', clearTx)
  return new Response(null, { status: 302, headers })
})

// Every POST under /auth/ (known or not): our CSRF check, then the Funnel door's limits.
app.post('/auth/*', async (c, next) => {
  const ctx = c.var.ctx
  if (!mutationAllowed(ctx)) { authEvent(ctx, 'auth.refused', routePath(c, -1), 'csrf check failed'); return json({ error: 'คำขอไม่ถูกต้อง' }, 403) }
  if (ctx.viaPublic && c.req.path !== '/auth/logout') { authEvent(ctx, 'auth.refused', routePath(c, -1), 'not on the Funnel door'); return json({ error: 'ทางเข้านี้ใช้ได้เฉพาะ "เข้าสู่ระบบด้วย Discord"' }, 403) }
  c.set('body', await jsonBody(c.req.raw))
  await next()
})

// GET /auth/link only serves the page; signing in takes this POST from its button, so link
// scanners and chat previews (which fetch but never click) can't spend the one-time token.
app.post('/auth/link', c => {
  const ctx = c.var.ctx
  if (!auth.allow(`link-ip:${ctx.ip}`, limits().linkPerIp, TEN_MIN)) { authEvent(ctx, 'auth.login', 'dm link', 'rate-limited'); return json({ error: 'ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่' }, 429) }
  if (/bot|crawler|spider|preview|facebookexternalhit|embedly|slack|whatsapp|telegram/i.test(ctx.req.headers.get('user-agent') ?? '')) { authEvent(ctx, 'auth.login', 'dm link', 'link scanner refused'); return json({ error: 'forbidden' }, 403) }
  const userId = auth.consumeLink(String(c.var.body.t ?? ''))
  if (!userId || !readConfig().owners.includes(userId)) { authEvent(ctx, 'auth.login', 'dm link', 'expired or used'); return json({ error: 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว', expired: true }, 410) }
  const token = auth.createSession(userId, 'discord-dm', ctx.ip, ctx.req.headers.get('user-agent') ?? '')
  adminLog(userId, 'เข้าสู่ระบบ', `${ctx.local ? 'บนคอมนี้' : 'ผ่านอินเทอร์เน็ต'} · IP ${ctx.ip}`)
  authEvent(ctx, 'auth.login', 'dm link', 'ok', { actor: userId })
  return json({ ok: true }, 200, { 'Set-Cookie': auth.sessionCookie(token, ctx.secure) })
})

app.post('/auth/key', c => {
  const ctx = c.var.ctx
  if (!ctx.local) { authEvent(ctx, 'auth.login', 'key', 'not on this PC'); return json({ error: 'key ใช้ได้เฉพาะบนคอมที่รันบอต' }, 403) }
  if (!auth.allow(`key-ip:${ctx.ip}`, limits().keyPerIp, TEN_MIN)) { authEvent(ctx, 'auth.login', 'key', 'rate-limited'); return json({ error: 'ลองหลายครั้งเกินไป' }, 429) }
  if (!auth.checkKey(c.var.body.key)) { authEvent(ctx, 'auth.login', 'key', 'wrong key'); return json({ error: 'key ไม่ถูกต้อง เปิดใหม่ด้วย settings.cmd' }, 401) }
  const token = auth.createSession(auth.LOCAL_USER, 'local', ctx.ip, ctx.req.headers.get('user-agent') ?? '')
  authEvent(ctx, 'auth.login', 'key', 'ok', { actor: auth.LOCAL_USER })
  return json({ ok: true }, 200, { 'Set-Cookie': auth.sessionCookie(token, false) })
})

app.post('/auth/dm', async c => {
  const ctx = c.var.ctx
  if (!auth.allow(`dm-ip:${ctx.ip}`, limits().dmPerIp, TEN_MIN)) { authEvent(ctx, 'auth.dm-request', 'dm', 'rate-limited'); return json({ error: 'ขอลิงก์บ่อยเกินไป ลองใหม่อีก 10 นาที' }, 429) }
  const who = String(c.var.body.who ?? '').trim().replace(/^@/, '').toLowerCase()
  if (!who) return json({ error: 'กรอกชื่อผู้ใช้ Discord หรือ User ID' }, 400)
  const owners = readConfig().owners
  const infos = await usersInfo(owners)
  const match = owners.find(id => id === who || infos[id]?.username.toLowerCase() === who || infos[id]?.name.toLowerCase() === who)
  // The devlog keeps what the page hides on purpose (whether the name was an owner's); never the link.
  const sending = !!match && auth.allow(`dm-user:${match}`, limits().dmPerOwner, TEN_MIN)
  authEvent(ctx, 'auth.dm-request', 'dm', sending ? 'ok' : match ? 'owner rate-limited' : 'no owner by that name', match ? { target: match } : {})
  if (match && sending) {
    const link = `${baseUrl(ctx)}/auth/link?t=${auth.mintLink(match)}`
    // Not waited for: the answer below goes out at once either way, so how long it takes says nothing.
    void sendDM(match, loginLinkText(loginFrom(ctx.local, ctx.ip), auth.linkMinutes(), link))
      .catch(e => console.error(`login dm -> ${match}: ${(e as Error).message}`))
  }
  // Same answer either way, so the page can't be used to find out who the owners are.
  return json({ ok: true })
})

app.post('/auth/logout', c => {
  const ctx = c.var.ctx
  auth.endSession(ctx.token)
  devlog.info('auth.logout', { actor: ctx.session?.userId, door: doorOf(ctx), result: ctx.session ? 'ok' : 'no session' })
  return json({ ok: true }, 200, { 'Set-Cookie': auth.clearCookie(ctx.secure) })
})

app.post('/internal/notify', async c => handleInternal(c.var.ctx, await jsonBody(c.req.raw)))

// Called by discord-bot.ps1 settings-stop on this PC before it ends the process: every room closes
// while nothing is running to end it (audit R-5).
app.post('/internal/shutdown', c => {
  const ctx = c.var.ctx
  if (!ctx.local || !auth.checkKey(ctx.req.headers.get('x-settings-key'))) { authEvent(ctx, 'auth.refused', '/internal/shutdown', 'forbidden'); return json({ error: 'forbidden' }, 403) }
  const suspended = suspendRooms()
  setStopReason('shutdown request (discord-bot.ps1 settings-stop)')
  devlog.info('app.stopping', { result: 'shutdown request', suspendedRooms: suspended })
  setTimeout(() => process.exit(0), 200)
  return json({ ok: true, suspended })
})

// ---- /api: owners only ----

// Every /api path (known or not): signed in first, then our CSRF check on anything but GET.
app.use('/api/*', async (c, next) => {
  const ctx = c.var.ctx
  if (!ctx.session) return json({ error: 'กรุณาเข้าสู่ระบบ' }, 401)
  // Signed in: the connection waits as long as a script may run. Bun's 10 seconds would cut a slow
  // `discord-bot.ps1 state` off and the page would see a reset, not the answer (lib/script.ts).
  c.env.waitFor(socketWaitSec(settings().system.scriptTimeoutSec))
  const method = c.req.method
  if (method !== 'GET' && !mutationAllowed(ctx)) { authEvent(ctx, 'auth.refused', routePath(c, -1), 'csrf check failed'); return json({ error: 'คำขอไม่ถูกต้อง' }, 403) }
  c.set('body', method === 'GET' || method === 'DELETE' ? {} : await jsonBody(c.req.raw))
  await next()
})

type ApiReq = { ctx: Ctx; body: any; id: string; actor: string; log: (action: string, detail?: string) => void }
function api(method: 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE', path: string, fn: (r: ApiReq) => Response | Promise<Response>): void {
  app.on(method, `/api/${path}`, c => {
    const ctx = c.var.ctx
    const actor = actorOf(ctx)
    const id = (c.req.param() as Record<string, string>).id ?? ''
    return fn({ ctx, body: c.var.body, id, actor, log: (action, detail) => adminLog(actor, action, detail) })
  })
}

api('GET', 'me', async ({ ctx }) => {
  const me = ctx.session!.userId
  if (me === auth.LOCAL_USER) return json({ id: me, name: 'เจ้าของเครื่อง (บนคอมนี้)', avatar: null, local: true, door: doorOf(ctx) })
  const info = await userInfo(me)
  return json({ id: me, name: info?.name ?? me, avatar: info?.avatar ?? null, local: ctx.local, door: doorOf(ctx) })
})
api('GET', 'state', async ({ ctx }) => json(await fullState(ctx)))
registerRoleRoutes(api, json)
api('GET', 'lookup/:id', async ({ id }) => {
  const info = await userInfo(snowflake(id, 'User ID'))
  return info ? json(info) : json({ error: 'ไม่พบผู้ใช้ Discord ที่มี ID นี้' }, 404)
})
api('GET', 'status', async () => json({ bot: await botState(), remote: { enabled: readConfig().remoteAccess, emails: remoteEmails(), ...tunnelState() }, slash: slashStatus(), stateVersion: stateVersion() }))
api('GET', 'logs', async ({ ctx }) => {
  const q = ctx.url.searchParams
  const limit = Math.min(500, Math.max(1, Number(q.get('limit')) || 100))
  if (q.get('kind') === 'admin') {
    const rows = readAdminLog(limit)
    const infos = await usersInfo(rows.map(r => r.actor).filter(a => /^\d{17,20}$/.test(a)))
    const nameOf = (a: string) => a === auth.LOCAL_USER ? 'บนคอมนี้' : a === 'system' ? 'ระบบ' : infos[a]?.name ?? a
    return json(rows.map(r => ({ ...r, actorName: nameOf(r.actor) })))
  }
  return json(readAuditLog(limit, q.get('tool') ?? undefined))
})
// The devlog tab: newest lines first, filtered by minimum level and text, plus the debug window
// and how full today's file is. Lines are already redacted when written.
api('GET', 'devlog', ({ ctx }) => {
  const q = ctx.url.searchParams
  const level = LEVELS.find(l => l === q.get('level')) ?? 'debug'
  const rows = readDevlog({ limit: Math.min(1000, Math.max(1, Number(q.get('limit')) || 200)), level, q: (q.get('q') ?? '').slice(0, 100) })
  const s = settings().logs
  return json({ debug: { on: debugOn(), until: devlogStats().debugUntil || null, hours: s.debugHours, setting: s.debug }, file: devlogStats(), rows })
})

// ---- settings through the schema (lib/settings, ADR-002) ----
api('GET', 'schema', ({ ctx }) => {
  const info = schemaInfo()
  const keep = { ETag: `W/"${info.hash}"`, 'Cache-Control': 'private, no-cache' }
  if (sameTag(ctx.req.headers.get('if-none-match'), keep.ETag)) return new Response(null, { status: 304, headers: { ...keep, Vary: 'Accept-Encoding' } })
  return json(info, 200, keep)
})
api('GET', 'settings', () => json(readSettings()))
// Body: { changes: [{ path, from, to }], confirm?: [path] }. `from` is the value the page showed:
// a field someone else changed meanwhile answers 409 with its current value instead of being
// overwritten. High-risk values answer 428 with the Thai text to confirm; `to: null` = default.
api('PATCH', 'settings', async ({ ctx, body, log }) => {
  const list: unknown[] = Array.isArray(body.changes) ? body.changes : []
  if (!list.length || list.length > 50) throw new HttpError(400, 'ต้องมีรายการที่จะแก้ 1-50 รายการ')
  const changes: Change[] = list.map(c => {
    if (!c || typeof c !== 'object' || typeof (c as any).path !== 'string' || !Object.hasOwn(c, 'from') || !Object.hasOwn(c, 'to')) {
      throw new HttpError(400, 'แต่ละรายการต้องมี path, from และ to')
    }
    return { path: (c as any).path, from: (c as any).from, to: (c as any).to }
  })
  const confirm = Array.isArray(body.confirm) ? body.confirm.filter((p: unknown) => typeof p === 'string') : []
  const applied = applyChanges(changes, { checkFrom: true, gate: true, local: ctx.local, confirm, cutoff: cutoffOf(ctx), actor: ctx.session?.userId })
  const effects = await afterChange(applied, ctx.session?.userId)
  for (const a of applied) log('แก้ตั้งค่า', `${a.path}: ${JSON.stringify(a.from)} → ${JSON.stringify(a.to)}`)
  return json({ ok: true, applied: applied.map(({ path, from, to }) => ({ path, from, to })), restart: restartsOf(applied), effects, ...readSettings() })
})

api('PUT', 'config', async ({ ctx, body, log }) => {
  const changes: Change[] = (['model', 'effort', 'permissionMode', 'sessionName'] as const)
    .filter(k => body[k] != null).map(k => ({ path: `bot.${k}`, to: body[k] }))
  if (typeof body.autoStartBot === 'boolean') changes.push({ path: 'bot.autoStartBot', to: body.autoStartBot })
  await saveLegacy(ctx, changes, confirmOf(body))
  log('แก้ตั้งค่าบอต', JSON.stringify(body))
  return json({ ok: true, restart: true })
})
// One start/stop/restart at a time, and never during a workspace switch (lib/botctl.ts): two
// overlapping starts both pass the script's "already running?" check and launch two bots on one
// token (double replies, double usage).
api('POST', 'bot/:id', async ({ id, actor, log }) => {
  const action = oneOf(id, ['start', 'stop', 'restart'] as const, 'คำสั่ง')
  await manual(action, actor)
  log({ start: 'เปิดบอต', stop: 'ปิดบอต', restart: 'รีสตาร์ตบอต' }[action])
  return json({ ok: true, bot: await botState(true) })
})

api('PUT', 'dm-policy', async ({ ctx, body, log }) => {
  await saveLegacy(ctx, [{ path: 'access.dmPolicy', to: body.dmPolicy }], confirmOf(body))
  log('เปลี่ยนนโยบาย DM', settings().access.dmPolicy)
  return json({ ok: true })
})
// One owner's own notice switches. Any owner may set them, for themself or for another owner: the
// owners are equals here, and the admin log says who did it.
api('PUT', 'notify/:id', ({ id, body, log }) => {
  const notifyFor = saveNotifyFor(id, body)
  log('ตั้งการแจ้งเตือนรายคน', `${id}: ปิด ${Object.keys(notifyFor[id] ?? {}).join(', ') || 'ไม่มี'}`)
  return json({ ok: true, notifyFor })
})
api('PUT', 'users/:id', ({ id, body, log }) => {
  saveUser(id, body)
  log('บันทึกผู้ใช้', `${id} → ${body.role}${body.dm === false ? ' (ไม่ให้ DM)' : ''}`)
  return json({ ok: true })
})
api('DELETE', 'users/:id', ({ id, actor, log }) => {
  const closed = deleteUser(id)
  void clearRemovedDm(id)
  log('ลบผู้ใช้', id + (closed.length ? ` · ปิดห้องที่ไม่เหลือใคร: ${closed.join(', ')}` : ''))
  return json({ ok: true, closedChannels: closed, signedOut: id === actor })
})
api('POST', 'pairing/:id/approve', ({ id, body, log }) => {
  const { chatId, ...r } = approvePairing(id, oneOf(body.role ?? 'viewer', ['viewer', 'dev'] as const, 'บทบาท'))
  log('อนุมัติการจับคู่', `${r.senderId} → ${r.role} (ได้ปุ่มอนุมัติเครื่องมือ)`)
  if (SNOWFLAKE.test(chatId)) void tellApproved(chatId)
  if (r.owner) void notifyOwners('paired', r.senderId).catch(e => console.error(`notify paired: ${(e as Error).message}`))
  return json({ ok: true, ...r, approver: true })
})
api('POST', 'pairing/:id/deny', ({ id, log }) => { denyPairing(id); log('ปฏิเสธการจับคู่', id); return json({ ok: true }) })

api('PUT', 'channels/:id', ({ id, body, log }) => {
  saveChannel(id, body)
  log('บันทึกห้อง', `${id} · ${body.everyone ? 'ทุกคน' : `${(body.allowFrom ?? []).length} คน`}`)
  return json({ ok: true })
})
api('DELETE', 'channels/:id', ({ id, log }) => { deleteChannel(id); log('เอาห้องออกจากรายการ', id); return json({ ok: true }) })
// "ปิดตอนนี้" on the page: when the connection for commands is down, /off cannot arrive.
api('DELETE', 'channels/:id/open', async ({ id, log }) => {
  if (!closeRoom(snowflake(id, 'Channel ID'), 'page')) throw new HttpError(404, 'ห้องนี้ปิดอยู่แล้ว')
  log('ปิดบอตในห้อง (จากแอป)', id)
  const posted = await postToChannel(id, offCard(Date.now())).then(() => !SAFE, () => false)
  return json({ ok: true, posted })
})
api('PUT', 'delivery', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.delivery); await saveLegacy(ctx, deliveryChanges(body), confirmOf(body)); log('แก้การส่งข้อความ'); return json({ ok: true }) })

// The bot reads its settings.json at start: a restart is asked for only when the file really changed (audit R-44).
function botSettingsChanged(write: () => void): boolean {
  const before = JSON.stringify(readBotSettings())
  write()
  const changed = JSON.stringify(readBotSettings()) !== before
  if (changed) markRestartNeeded()
  return changed
}
api('PUT', 'permissions', ({ body, log }) => { need(body, ROUTE_FIELDS.permissions)
  // A newly added rule that amounts to arbitrary code (allow or ask) is confirmed first (audit R-24).
  const saved = customRules(readBotSettings().permissions ?? {})
  const added = broadRules({ allow: body.custom?.allow, ask: body.custom?.ask }).filter(b => !saved[b.list].includes(b.rule))
  if (added.length && !confirmOf(body).includes('permissions')) {
    const text = `${added.map(b => `${b.rule} (${b.list === 'allow' ? 'อนุญาต' : 'ถามก่อน'}): ${b.why}`).join(' · ')} · ใครที่สั่งบอตได้หรือกดปุ่มอนุมัติได้ก็ใช้สิทธิ์นี้ได้`
    return json({ error: 'กฎกว้างมาก ต้องยืนยันก่อนบันทึก', confirm: [{ path: 'permissions', title: 'กฎกว้างมาก', text }] }, 428)
  }
  const restart = botSettingsChanged(() => savePermissionsBody(body))
  log('แก้สิทธิ์เครื่องมือ')
  return json({ ok: true, restart })
})

api('PUT', 'remote', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.enabled);
  const enabled = body.enabled === true
  // Unchanged still re-runs the tunnel switch, as before: "on" again retries a tunnel that failed.
  const { applied, effects } = await saveLegacy(ctx, [{ path: 'remote.enabled', to: enabled }], confirmOf(body))
  if (!applied.length) {
    if (enabled) enableTunnel(onTunnelUrl)
    else await disableTunnel()
  }
  log(enabled ? 'เปิดการเข้าถึงจากทุกที่' : 'ปิดการเข้าถึงจากทุกที่')
  return json({ ok: true, remote: tunnelState(), effects })
})
api('PUT', 'oauth', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.oauth);
  const v = String(body.baseUrl ?? '').trim().replace(/\/+$/, '')
  await saveLegacy(ctx, [{ path: 'remote.oauthBaseUrl', to: v }], confirmOf(body))
  log('ตั้งที่อยู่สำหรับ Login with Discord', v || 'ลบ')
  return json({ ok: true, baseUrl: oauthBase() })
})
// Output that isn't JSON (a tailscale error, a PowerShell warning) is shown, not turned into a bare 500.
async function funnelStatus(): Promise<any> {
  const out = await runScript('funnel-status')
  try { return JSON.parse(out) } catch { throw new HttpError(502, `อ่านสถานะ Funnel ไม่ได้: ${out.trim().slice(0, 200)}`) }
}
api('GET', 'funnel', async () => json(await funnelStatus()))
api('PUT', 'funnel', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.enabled);
  // Tailscale Funnel = the stable https://<pc>.<tailnet>.ts.net door to the public listener.
  // Only opened once Login with Discord works, because that door offers nothing else.
  const enabled = body.enabled === true
  if (enabled && !oauthReady()) throw new HttpError(400, 'ตั้ง Client Secret ก่อน (ดับเบิลคลิก setup-discord-login.cmd บนคอม)')
  if (!enabled && ctx.viaPublic && body.confirmCutoff !== true) return json({ error: 'คุณกำลังเข้าผ่าน Funnel อยู่ ปิดแล้วหน้านี้จะหลุดทันที', needsConfirm: true, title: 'ปิด Tailscale Funnel?' }, 409)
  await runScript(enabled ? 'funnel-start' : 'funnel-stop')
  const st = await funnelStatus()
  // tailscale must really be in the state asked for: "ok" on a no-op would leave the owner wrong
  // about what the internet can reach.
  if (st.public !== enabled || (enabled && !st.ours)) {
    devlog.warn('funnel.state', { actor: ctx.session?.userId, door: doorOf(ctx), result: 'not as asked', asked: enabled ? 'on' : 'off', public: st.public, ours: st.ours })
    throw new HttpError(502, `Funnel ไม่ได้${enabled ? 'เปิด' : 'ปิด'}ตามที่สั่ง (public=${st.public}, proxy=${st.proxy ?? '-'})`, { funnel: st })
  }
  if (enabled && st.url && st.url !== oauthBase()) {
    // A renamed machine or tailnet: the public listener answers only the saved address, and
    // Discord redirects only to the registered one, so the owner confirms and re-registers.
    if (oauthBase() && body.confirmCutoff !== true) {
      return json({ error: `ชื่อเครื่องใน Tailscale เปลี่ยนเป็น ${st.url} (เดิม ${oauthBase()}) · ยืนยันเพื่อใช้ที่อยู่ใหม่ แล้วเพิ่ม ${st.url}${CALLBACK_PATH} เป็น Redirect ใน Discord Developer Portal`, needsConfirm: true, title: 'ใช้ที่อยู่ Funnel ใหม่?', funnel: st }, 409)
    }
    // Confirmed above (rename) or nothing was saved yet: this is the only value the listener can serve.
    await saveLegacy(ctx, [{ path: 'remote.oauthBaseUrl', to: st.url }], ['remote.oauthBaseUrl'])
  }
  log(enabled ? 'เปิด Tailscale Funnel' : 'ปิด Tailscale Funnel', st.url ?? '')
  devlog.info('funnel.state', { actor: ctx.session?.userId, door: doorOf(ctx), result: enabled ? 'on' : 'off' })
  return json({ ok: true, funnel: st, baseUrl: oauthBase() })
})
api('PUT', 'remote-emails', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.emails);
  const list = cleanList((Array.isArray(body.emails) ? body.emails : []).map((e: unknown) => String(e).toLowerCase()))
  const cfg = readConfig()
  if (list.join(',') === remoteEmails(cfg).join(',')) return json({ ok: true, emails: list, rotated: false, willNotify: false }) // unchanged: keep the tunnel
  const { effects } = await saveLegacy(ctx, [{ path: 'remote.emails', to: list }], confirmOf(body)) // a running tunnel restarts with the gate (afterChange)
  log('ตั้งด่านอีเมลของ Cloudflare', list.join(', ') || 'ปิด')
  return json({ ok: true, emails: list, rotated: effects.tunnel === 'rotating', willNotify: effects.willNotify })
})
api('PUT', 'notify', async ({ ctx, body, log }) => {
  await saveLegacy(ctx, (['online', 'offline', 'url'] as const).filter(k => typeof body[k] === 'boolean').map(k => ({ path: `notify.${k}`, to: body[k] })), confirmOf(body))
  const notify = readConfig().notify
  log('แก้การแจ้งเตือนทาง DM', JSON.stringify(notify))
  return json({ ok: true, notify })
})
api('POST', 'remote/rotate', ({ ctx, body, log }) => {
  if (!readConfig().remoteAccess) throw new HttpError(400, 'ยังไม่ได้เปิดการเข้าถึงจากทุกที่')
  // Only a session that came in through Cloudflare loses its connection (audit D-12).
  if (!ctx.local && !ctx.viaPublic && body.confirmCutoff !== true) return json({ error: 'คุณกำลังเข้าผ่าน Cloudflare: ที่อยู่นี้จะใช้ไม่ได้ทันที', needsConfirm: true, title: 'ขอที่อยู่ใหม่?' }, 409)
  if (SAFE) throw new HttpError(409, 'โหมดทดสอบ: ไม่เปลี่ยน tunnel')
  // Fire and forget: when this request came through the tunnel, its connection ends with it.
  void rotateTunnel().catch(e => console.error(`rotate: ${(e as Error).message}`))
  log('เปลี่ยนที่อยู่สาธารณะใหม่')
  return json({ ok: true, willNotify: willNotifyUrl() })
})
api('PUT', 'autostart', async ({ body, log }) => { need(body, ROUTE_FIELDS.enabled);
  await runScript(body.enabled === true ? 'autostart-on' : 'autostart-off')
  log(body.enabled === true ? 'เปิดการเริ่มอัตโนมัติ' : 'ปิดการเริ่มอัตโนมัติ')
  return json({ ok: true, autostart: body.enabled === true })
})

api('DELETE', 'sessions/:id', ({ ctx, id, log }) => {
  if (!auth.revokeById(id)) throw new HttpError(404, 'ไม่พบการเข้าสู่ระบบนี้')
  log('ออกจากระบบอุปกรณ์อื่น', id)
  return json({ ok: true, signedOut: id === ctx.session!.id })
})
api('DELETE', 'sessions', ({ ctx, log }) => {
  const n = auth.revokeAllExcept(ctx.session!.id)
  log('ออกจากระบบทุกอุปกรณ์อื่น', `${n} session`)
  return json({ ok: true, revoked: n })
})
api('POST', 'key/rotate', ({ ctx, log }) => {
  auth.rotateKey()
  log('เปลี่ยน key ของเครื่อง')
  return json({ ok: true, signedOut: ctx.session!.userId === auth.LOCAL_USER })
})

// ---- workspaces (W1, ROADMAP 1.3): prepare folders the bot can be switched to ----
api('GET', 'workspaces', () => json(listWorkspaces()))
api('POST', 'workspaces', ({ body, log }) => {
  need(body, { id: z.string(), template: z.string() })
  const w = createWorkspace(body)
  log('สร้าง workspace', `${w.id} (${w.template}) ${w.path}`)
  return json({ ok: true, workspace: w })
})
api('PATCH', 'workspaces/:id', ({ id, body, log }) => {
  need(body, { label: z.string() })
  renameWorkspace(id, body.label)
  log('เปลี่ยนชื่อ workspace', `${id} → ${String(body.label).trim().slice(0, 40)}`)
  return json({ ok: true })
})
api('DELETE', 'workspaces/:id', ({ id, log }) => {
  const r = removeWorkspace(id)
  log('เอา workspace ออกจากรายการ', `${id} (โฟลเดอร์ ${r.path} ยังอยู่)`)
  return json({ ok: true, ...r })
})
api('GET', 'workspaces/:id/claude-md', ({ id }) => json(readClaudeMd(id)))
api('PUT', 'workspaces/:id/claude-md', ({ id, body, log }) => {
  need(body, { text: z.string(), from: z.string() })
  const r = writeClaudeMd(id, body.text, body.from)
  log('แก้ CLAUDE.md ของ workspace', id)
  return json({ ok: true, ...r })
})
api('GET', 'workspaces/:id/preflight', ({ id }) => json(preflight(id)))

// ---- switching (W2, ROADMAP 1.4): lib/botctl.ts runs it in the background; the page polls /api/botctl ----
api('POST', 'workspaces/:id/activate', async ({ id, body, actor, log }) => {
  const op = await requestSwitch(id, body, actor)
  log('สลับ workspace', `${op.from} → ${op.to} (${op.wasRunning ? 'บอตเปิดอยู่' : 'บอตปิดอยู่'}, ${op.resume === 'auto' ? 'ทำต่อถ้าได้' : 'เริ่มใหม่'})`)
  return json({ ok: true, op }, 202)
})
api('POST', 'workspaces/:id/move', async ({ id, actor, log }) => {
  const op = await requestMove(id, actor)
  log('ย้าย workspace ออกจาก repo', id)
  return json({ ok: true, op }, 202)
})
api('GET', 'botctl', () => json(botctlStatus()))

// ---- usage (C1, ROADMAP 1.5): counts per day from the bot's session files and the audit log ----
api('GET', 'usage', async ({ ctx }) => json(await usageReport(ctx.url.searchParams.get('days'))))

// ---- the memory repository (ROADMAP 2.2, ADR-003): the director's clone in the workspace in use ----
api('GET', 'memory', () => json(memoryStatus()))
api('POST', 'memory/setup', async ({ log }) => {
  const s = await setupMemory()
  log('เตรียม repo memory', `${s.repo} → ${s.dir}`)
  return json({ ok: true, ...s })
})

// ---- the Claude account the bot runs on, read-only: the overview warns when it stands in the way ----
api('GET', 'claude-account', async () => json(await claudeAccount()))
api('POST', 'botctl/resolve', async ({ body, actor, log }) => {
  need(body, { action: z.enum(['continue', 'rollback', 'dismiss']) })
  const op = await resolveInterrupted(body.action, actor)
  log('จัดการงานสลับที่ค้าง', String(body.action))
  return json({ ok: true, op }, op ? 202 : 200)
})

// /api and /auth answer in JSON (the page reads `error`); anything else is plain text.
app.notFound(c => (/^\/(api|auth)\//.test(c.req.path) ? json({ error: 'not found' }, 404) : c.text('not found', 404)))
app.onError(e => {
  const status = e instanceof HttpError ? e.status : 500
  if (status === 500) console.error(e)
  return json(e instanceof HttpError ? { ...e.extra, error: e.message } : { error: 'เกิดข้อผิดพลาดภายใน' }, status)
})

const SERVE_OPTIONS = {
  hostname: '127.0.0.1',
  development: false, // never Bun's error page with stack traces and paths
  maxRequestBodySize: MAX_BODY * 2, // hard ceiling; bodyLimit above answers anything over MAX_BODY
  // Only reached if Hono itself failed; app.onError answers every route error.
  error(e: Error) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'เกิดข้อผิดพลาดภายใน' }), { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } })
  },
}
// Public listener for Tailscale Funnel; bound to 127.0.0.1 too, so only tailscaled (or this PC,
// treated as an internet client) can reach it.
const PUBLIC_PORT = Number(process.env.SETTINGS_PUBLIC_PORT ?? readConfig().publicPort ?? PORT + 1)
// The public listener is optional: if its port is taken, the app still runs on this PC and the
// Funnel card shows the error instead of the whole app failing to start.
let publicError: string | null = null
try { Bun.serve({ ...SERVE_OPTIONS, port: PUBLIC_PORT, fetch: (req, srv) => app.fetch(req, { viaPublic: true, waitFor: seconds => srv.timeout(req, seconds) }) }) }
catch (e) { publicError = `พอร์ต ${PUBLIC_PORT}: ${(e as Error).message}`; console.error(`public listener: ${publicError}`) }

const server = Bun.serve({ ...SERVE_OPTIONS, port: PORT, fetch: (req, srv) => app.fetch(req, { viaPublic: false, waitFor: seconds => srv.timeout(req, seconds) }) })

if (readConfig().remoteAccess) enableTunnel(onTunnelUrl)
startRooms()
startSlash({ botRunning: botRunningNow })
startDmSweep()
startPairingWatch(who => notifyOwners('request', undefined, undefined, who))
syncDebug('start')
pruneAudit()
pruneDevlog()
setInterval(() => { pruneAudit(); pruneDevlog() }, 24 * 3600_000)
setInterval(() => syncDebug('tick'), 30_000)
mkdirSync(LOCAL_DIR, { recursive: true })
writeFileSync(join(LOCAL_DIR, 'settings.pid'), String(process.pid))
devlog.info('app.ready', { pid: process.pid, port: server.port, publicPort: PUBLIC_PORT, ...(publicError ? { result: 'public listener failed', error: publicError } : { result: 'ok' }), debug: debugOn() })
console.log(`settings app on http://127.0.0.1:${server.port}`)
