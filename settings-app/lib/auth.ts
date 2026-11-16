// Sessions, one-time Discord DM login links, the local key, and rate limits.
// Only hashes of session tokens are written to disk, so a leaked file can't be replayed.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL_DIR } from './infra/paths'
import { readCache, restrictToOwner, writeJson } from './infra/json-file'
import { settings } from './settings/service'

const KEY_FILE = join(LOCAL_DIR, 'settings.key')
const SESSIONS_FILE = join(LOCAL_DIR, 'sessions.json')
// Lifetimes come from settings (security.*, tighten-only: today's values are the maximum).
// A session nobody has used for idleMs ends even before sessionMs. Idle never exceeds the
// session lifetime: that limit is applied here, where it is used, whatever the file holds.
export function lifetimes(): { sessionMs: number; idleMs: number } {
  const s = settings().security
  const sessionMs = s.sessionTtlDays * 86_400_000
  return { sessionMs, idleMs: Math.min(s.idleTtlHours * 3_600_000, sessionMs) }
}
const sessionTtl = () => lifetimes().sessionMs
const idleTtl = () => lifetimes().idleMs
export const linkMinutes = () => settings().security.loginLinkMinutes
export const LOCAL_USER = 'local'

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

// ---------- local key (settings.cmd on this PC only) ----------

let key = loadKey()
function loadKey(): string {
  if (existsSync(KEY_FILE)) return readFileSync(KEY_FILE, 'utf8').trim()
  return writeKey()
}
function writeKey(): string {
  mkdirSync(LOCAL_DIR, { recursive: true })
  const k = randomBytes(24).toString('hex')
  writeFileSync(KEY_FILE, k)
  restrictToOwner(KEY_FILE)
  return k
}
export function checkKey(given: string | null | undefined): boolean {
  if (!given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(key)
  return a.length === b.length && timingSafeEqual(a, b)
}
export function rotateKey(): void {
  key = writeKey()
  // Sessions opened with the old key go with it.
  for (const [h, s] of Object.entries(sessions)) if (s.userId === LOCAL_USER) delete sessions[h]
  persist()
}

// ---------- sessions ----------

export type Session = {
  id: string
  userId: string
  via: 'local' | 'discord-dm' | 'discord-oauth'
  created: number
  expires: number
  lastSeen: number
  ip: string
  ua: string
}

const sessions: Record<string, Session> = readCache(SESSIONS_FILE, {})
let lastPersist = 0
function persist(): void {
  const fresh = !existsSync(SESSIONS_FILE)
  writeJson(SESSIONS_FILE, sessions)
  if (fresh) restrictToOwner(SESSIONS_FILE)
  lastPersist = Date.now()
}
// `created` is checked too, so a shorter lifetime also ends sessions made before the change.
const expired = (s: Session, now = Date.now()) => s.expires < now || now - s.created > sessionTtl() || now - s.lastSeen > idleTtl()

function prune(): void {
  for (const [h, s] of Object.entries(sessions)) if (expired(s)) delete sessions[h]
}

export function createSession(userId: string, via: Session['via'], ip: string, ua: string): string {
  prune()
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  sessions[sha(token)] = { id: randomBytes(6).toString('hex'), userId, via, created: now, expires: now + sessionTtl(), lastSeen: now, ip, ua: ua.slice(0, 200) }
  persist()
  return token
}

export function readCookie(header: string | null, name: string): string | null {
  // Bun's parser never throws on malformed escapes (decodeURIComponent did, outside any try).
  return new Bun.CookieMap(header ?? '').get(name)
}

export function lookupSession(token: string | null): Session | null {
  if (!token) return null
  const key = sha(token)
  const s = sessions[key]
  if (!s) return null
  if (expired(s)) {
    delete sessions[key]
    persist()
    return null
  }
  s.lastSeen = Date.now()
  if (Date.now() - lastPersist > 5 * 60_000) persist()
  return s
}

export function endSession(token: string | null): void {
  if (!token) return
  delete sessions[sha(token)]
  persist()
}

export const listSessions = () => Object.values(sessions).filter(s => !expired(s))

export function revokeById(id: string): boolean {
  const entry = Object.entries(sessions).find(([, s]) => s.id === id)
  if (!entry) return false
  delete sessions[entry[0]]
  persist()
  return true
}

export function revokeUser(userId: string): void {
  for (const [h, s] of Object.entries(sessions)) if (s.userId === userId) delete sessions[h]
  persist()
}

export function revokeAllExcept(keepId: string): number {
  let n = 0
  for (const [h, s] of Object.entries(sessions)) if (s.id !== keepId) { delete sessions[h]; n++ }
  persist()
  return n
}

// ---------- one-time login links (sent only to an owner's Discord DM) ----------

const links = new Map<string, { userId: string; expires: number }>()
export function mintLink(userId: string): string {
  for (const [h, l] of links) if (l.expires < Date.now()) links.delete(h)
  const token = randomBytes(32).toString('base64url')
  links.set(sha(token), { userId, expires: Date.now() + linkMinutes() * 60_000 })
  return token
}
export function consumeLink(token: string | null): string | null {
  if (!token) return null
  const h = sha(token)
  const l = links.get(h)
  links.delete(h)
  return l && l.expires > Date.now() ? l.userId : null
}

// ---------- rate limiting ----------

const buckets = new Map<string, number[]>()
const BUCKET_TTL = 3_600_000 // longer than any window passed to allow()
let lastSweep = 0
export function allow(bucket: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  // Keys are per client IP and anyone can make new ones through the tunnel, so old ones go.
  if (now - lastSweep > 60_000) {
    lastSweep = now
    for (const [k, hits] of buckets) if (!hits.length || now - hits[hits.length - 1] > BUCKET_TTL) buckets.delete(k)
  }
  const hits = (buckets.get(bucket) ?? []).filter(t => now - t < windowMs)
  if (hits.length >= max) { buckets.set(bucket, hits); return false }
  hits.push(now)
  buckets.set(bucket, hits)
  return true
}

export function sessionCookie(token: string, secure: boolean, maxAgeSec = sessionTtl() / 1000): string {
  // Lax, not Strict: the login link is opened from the Discord app (a cross-site
  // navigation), and Strict would drop the cookie on the first page after it.
  return `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeSec)}${secure ? '; Secure' : ''}`
}
export const clearCookie = (secure: boolean) => sessionCookie('', secure, 0)
