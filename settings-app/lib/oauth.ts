// Login with Discord: OAuth 2.0 authorization code flow with PKCE (S256), state and iss checks,
// done by oauth4webapi (no hand-written OAuth). Discord proves who the person is; this app only
// compares the Discord user ID with the owner list. The access token is used once to read the
// ID and is then revoked.
import { existsSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import * as oauth from 'oauth4webapi'
import { discordClientId } from './store'
import { LOCAL_DIR } from './infra/paths'
import { HttpError } from './infra/http-error'

// Discord's published metadata (https://discord.com/.well-known/oauth-authorization-server,
// checked 2026-11-04), pinned so a login never depends on fetching it at runtime.
const AS: oauth.AuthorizationServer = {
  issuer: 'https://discord.com',
  authorization_endpoint: 'https://discord.com/api/oauth2/authorize',
  token_endpoint: 'https://discord.com/api/oauth2/token',
  revocation_endpoint: 'https://discord.com/api/oauth2/token/revoke',
  code_challenge_methods_supported: ['S256'],
  authorization_response_iss_parameter_supported: true,
}

export const SECRET_FILE = join(LOCAL_DIR, 'discord-oauth-secret')
export const CALLBACK_PATH = '/auth/discord/callback'
export const TX_COOKIE = 'oauth_tx'
const TX_TTL = 10 * 60_000
const MAX_PENDING = 200

type Tx = { state: string; verifier: string; redirectUri: string; expires: number }
const pending = new Map<string, Tx>()

const clientSecret = () => (existsSync(SECRET_FILE) ? readFileSync(SECRET_FILE, 'utf8').trim() : '')
export const oauthStatus = () => ({ clientId: discordClientId(), secretSet: !!clientSecret() })
export const oauthReady = () => { const s = oauthStatus(); return !!s.clientId && s.secretSet }

// Step 1: remember a fresh state + PKCE verifier for this browser and send it to Discord.
export async function startLogin(redirectUri: string): Promise<{ txId: string; url: string }> {
  if (!oauthReady()) throw new HttpError(409, 'ยังไม่ได้ตั้งค่า Login with Discord (setup-discord-login.cmd บนคอม)')
  const now = Date.now()
  for (const [k, t] of pending) if (t.expires < now) pending.delete(k)
  if (pending.size >= MAX_PENDING) throw new HttpError(429, 'มีการเริ่มเข้าสู่ระบบค้างอยู่มากเกินไป ลองใหม่อีกสักครู่')
  const verifier = oauth.generateRandomCodeVerifier()
  const state = oauth.generateRandomState()
  const txId = randomBytes(24).toString('base64url')
  pending.set(txId, { state, verifier, redirectUri, expires: now + TX_TTL })
  const url = new URL(AS.authorization_endpoint!)
  url.searchParams.set('client_id', discordClientId())
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('scope', 'identify')
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', await oauth.calculatePKCECodeChallenge(verifier))
  url.searchParams.set('code_challenge_method', 'S256')
  return { txId, url: url.href }
}

// Step 2: Discord sent the browser back. The transaction is single use; state and iss are
// checked before the code is exchanged. Returns the Discord user ID.
export async function finishLogin(txId: string | null, callbackUrl: URL): Promise<string> {
  const tx = txId ? pending.get(txId) : undefined
  if (txId) pending.delete(txId)
  if (!tx || tx.expires < Date.now()) throw new HttpError(400, 'การเข้าสู่ระบบหมดเวลาแล้ว เริ่มใหม่อีกครั้ง')
  const client: oauth.Client = { client_id: discordClientId() }
  const auth = oauth.ClientSecretBasic(clientSecret())
  const params = oauth.validateAuthResponse(AS, client, callbackUrl, tx.state)
  const response = await oauth.authorizationCodeGrantRequest(AS, client, auth, params, tx.redirectUri, tx.verifier, { signal: AbortSignal.timeout(15_000) })
  const tokens = await oauth.processAuthorizationCodeResponse(AS, client, response)
  try {
    const me = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(15_000),
    })
    if (!me.ok) throw new HttpError(502, `Discord ตอบกลับ ${me.status}`)
    const id = String(((await me.json()) as { id?: unknown }).id ?? '')
    if (!/^\d{17,20}$/.test(id)) throw new HttpError(502, 'Discord ไม่ได้ส่ง user ID กลับมา')
    return id
  } finally {
    // Only the ID was needed; nothing keeps the token.
    void oauth.revocationRequest(AS, client, auth, tokens.access_token, { signal: AbortSignal.timeout(10_000) }).catch(() => {})
  }
}
