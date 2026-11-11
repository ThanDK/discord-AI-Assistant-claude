// Login with Discord (lib/oauth.ts), against a stand-in for Discord's three endpoints: nothing here leaves
// this PC. The OAuth steps themselves are oauth4webapi's; what is held here is how this app uses them: one
// use per started login, state and issuer checked before the code is spent, only a Discord user id accepted,
// and the token given back. Before 2026-11-11 no unit test loaded this file (docs/ADR-010).
import { LOCAL, seed } from './setup'
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CALLBACK_PATH, SECRET_FILE, finishLogin, oauthReady, oauthStatus, startLogin } from '../../settings-app/lib/oauth'

const CLIENT = '100000000000000010'
const OWNER = '100000000000000001'
const REDIRECT = `https://door.example${CALLBACK_PATH}`
const realFetch = globalThis.fetch
let day = Date.UTC(2026, 10, 11)
type Seen = { url: string; body: string; auth: string | null }
let seen: Seen[] = []
// What Discord's stand-in answers: the token call, then "who am I".
let me: Response | (() => Response) = () => Response.json({ id: OWNER })
let token: () => Response = () => Response.json({ access_token: 'made-up-access-token', token_type: 'Bearer', scope: 'identify' })

const ready = () => {
  writeFileSync(join(LOCAL, 'discord-app.json'), JSON.stringify({ clientId: CLIENT }))
  writeFileSync(SECRET_FILE, ' made-up-client-secret \n')
}
// The address Discord sends the browser back to, for a login that was started.
const back = (startUrl: string, over: Record<string, string> = {}) => {
  const url = new URL(REDIRECT)
  const sent = new URL(startUrl).searchParams
  for (const [k, v] of Object.entries({ code: 'made-up-code', state: sent.get('state')!, iss: 'https://discord.com', ...over })) url.searchParams.set(k, v)
  return url
}

beforeEach(() => {
  seed({ config: { $schemaVersion: 6, owners: [OWNER] } })
  // A day later every time: logins a test before left unfinished are over.
  setSystemTime(new Date((day += 86_400_000)))
  seen = []
  me = () => Response.json({ id: OWNER })
  token = () => Response.json({ access_token: 'made-up-access-token', token_type: 'Bearer', scope: 'identify' })
  globalThis.fetch = (async (input: unknown, init: RequestInit = {}) => {
    const req = input instanceof Request ? input : new Request(String(input), init)
    const url = req.url
    seen.push({ url, body: req.method === 'POST' ? await req.clone().text() : '', auth: req.headers.get('authorization') })
    if (url.endsWith('/oauth2/token')) return token()
    if (url.endsWith('/users/@me')) return typeof me === 'function' ? me() : me
    if (url.endsWith('/oauth2/token/revoke')) return new Response(null, { status: 200 })
    return new Response('unexpected call', { status: 500 })
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
  setSystemTime()
})

describe('before a login can start', () => {
  test('it needs both the client id and the secret file', async () => {
    expect(oauthStatus()).toEqual({ clientId: '', secretSet: false })
    expect(oauthReady()).toBe(false)
    await expect(startLogin(REDIRECT)).rejects.toMatchObject({ status: 409 })
    writeFileSync(join(LOCAL, 'discord-app.json'), JSON.stringify({ clientId: CLIENT }))
    expect(oauthReady()).toBe(false)
    writeFileSync(SECRET_FILE, '  \n') // an empty file is no secret
    expect(oauthReady()).toBe(false)
    ready()
    expect(oauthStatus()).toEqual({ clientId: CLIENT, secretSet: true })
    expect(oauthReady()).toBe(true)
  })
})

describe('starting', () => {
  test('the browser is sent to Discord with this app\'s id, a state and a PKCE challenge, asking only who the person is', async () => {
    ready()
    const { txId, url } = await startLogin(REDIRECT)
    const u = new URL(url)
    expect(u.origin + u.pathname).toBe('https://discord.com/api/oauth2/authorize')
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ client_id: CLIENT, response_type: 'code', redirect_uri: REDIRECT, scope: 'identify', code_challenge_method: 'S256' })
    expect(u.searchParams.get('state')!.length).toBeGreaterThanOrEqual(32)
    expect(u.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(txId).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(url).not.toContain('made-up-client-secret')
    expect(seen).toEqual([]) // nothing is asked of Discord yet
  })
  test('every start has its own state, challenge and ticket', async () => {
    ready()
    const a = await startLogin(REDIRECT), b = await startLogin(REDIRECT)
    const p = (x: { url: string }, k: string) => new URL(x.url).searchParams.get(k)
    expect(a.txId).not.toBe(b.txId)
    expect(p(a, 'state')).not.toBe(p(b, 'state'))
    expect(p(a, 'code_challenge')).not.toBe(p(b, 'code_challenge'))
  })
  test('no more than 200 unfinished logins are kept; old ones make room after ten minutes', async () => {
    ready()
    for (let i = 0; i < 200; i++) await startLogin(REDIRECT)
    await expect(startLogin(REDIRECT)).rejects.toMatchObject({ status: 429 })
    setSystemTime(new Date(day + 10 * 60_000 + 1))
    expect((await startLogin(REDIRECT)).txId).toBeTruthy()
  })
})

describe('coming back from Discord', () => {
  test('the person\'s Discord id is returned, the code is exchanged with the secret, and the token is given back', async () => {
    ready()
    const { txId, url } = await startLogin(REDIRECT)
    expect(await finishLogin(txId, back(url))).toBe(OWNER)
    await Bun.sleep(5) // giving the token back is not waited for
    const calls = seen.map(s => new URL(s.url).pathname)
    expect(calls).toEqual(['/api/oauth2/token', '/api/v10/users/@me', '/api/oauth2/token/revoke'])
    const exchange = new URLSearchParams(seen[0].body)
    expect(Object.fromEntries(exchange)).toMatchObject({ grant_type: 'authorization_code', code: 'made-up-code', redirect_uri: REDIRECT })
    expect(exchange.get('code_verifier')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    // The secret goes in the Authorization header (trimmed, and form-encoded as RFC 6749 section 2.3.1 asks),
    // never in the address or the body.
    expect(atob(seen[0].auth!.replace(/^Basic /, '')).split(':').map(decodeURIComponent)).toEqual([CLIENT, 'made-up-client-secret'])
    expect(seen[0].body).not.toContain('made-up-client-secret')
    expect(seen[1].auth).toBe('Bearer made-up-access-token')
    expect(new URLSearchParams(seen[2].body).get('token')).toBe('made-up-access-token')
  })
  test('a ticket works once, and not at all after ten minutes or when it was never given', async () => {
    ready()
    const { txId, url } = await startLogin(REDIRECT)
    await finishLogin(txId, back(url))
    await expect(finishLogin(txId, back(url))).rejects.toMatchObject({ status: 400 })
    await expect(finishLogin(null, back(url))).rejects.toMatchObject({ status: 400 })
    await expect(finishLogin('no-such-ticket', back(url))).rejects.toMatchObject({ status: 400 })
    const late = await startLogin(REDIRECT)
    setSystemTime(new Date(day + 10 * 60_000 + 1))
    await expect(finishLogin(late.txId, back(late.url))).rejects.toMatchObject({ status: 400 })
  })
  test('a wrong state, a wrong issuer, or an error from Discord ends it before the code is spent', async () => {
    ready()
    for (const over of [{ state: 'someone-elses-state' }, { iss: 'https://evil.example' }, { error: 'access_denied', code: '' }]) {
      const { txId, url } = await startLogin(REDIRECT)
      const cb = back(url, over as Record<string, string>)
      if ('error' in over) cb.searchParams.delete('code')
      await expect(finishLogin(txId, cb)).rejects.toThrow()
      // And the ticket is spent by the failed try: it cannot be tried again with a better guess.
      await expect(finishLogin(txId, back(url))).rejects.toMatchObject({ status: 400 })
    }
    expect(seen).toEqual([])
  })
  test('only a Discord user id is accepted from "who am I", and the token is still given back', async () => {
    ready()
    for (const answer of [() => Response.json({ id: 'admin' }), () => Response.json({}), () => Response.json({ id: 12 }), () => new Response('no', { status: 401 })]) {
      me = answer
      seen = []
      const { txId, url } = await startLogin(REDIRECT)
      await expect(finishLogin(txId, back(url))).rejects.toMatchObject({ status: 502 })
      await Bun.sleep(5)
      expect(seen.map(s => new URL(s.url).pathname).at(-1)).toBe('/api/oauth2/token/revoke')
    }
  })
  test('a refused code exchange signs nobody in', async () => {
    ready()
    token = () => Response.json({ error: 'invalid_grant' }, { status: 400 })
    const { txId, url } = await startLogin(REDIRECT)
    await expect(finishLogin(txId, back(url))).rejects.toThrow()
    expect(seen.map(s => new URL(s.url).pathname)).toEqual(['/api/oauth2/token'])
  })
})
