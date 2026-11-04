# ANGLE A: HTTP server, authentication and trust model (v0.5)

Reviewer: deep security review, read-only. Sources come from the frozen snapshot of commit `fba9d88`
at `scratchpad/audit-head/`. Apart from CRLF it is byte-identical to `git show HEAD:` for `server.ts`,
`lib/{auth,oauth,discord,tunnel,store}.ts` and `public/index.html`. `file:line` cites the snapshot.
Graphify (the snapshot graph and the repo graph, both built from `fba9d88`) traced
`handle → makeCtx → authorized`, `handle → handleAuth → startLogin/finishLogin/sendDM` and
`handle → handleInternal → notifyOwners` before the manual pass.

**Evidence used, all without side effects:**
- Live, read-only: only `127.0.0.1:7878` and `127.0.0.1:7879` are listening (pid 21708). Nothing listens on `[::1]`.
- Live, read-only: `tailscale serve status --json` shows one handler, `sonyae.tail90a0b5.ts.net:443 → http://127.0.0.1:7879`, with `AllowFunnel` true.
- Live, read-only: no `cloudflared.exe` is running and `bot.config.json` has `remoteAccess:false`.
- tailscaled v1.104.5 source (`ipn/ipnlocal/serve.go`) settles how X-Forwarded-For is set.
- oauth4webapi 3.8.8 `build/index.js:2073-2121` settles the iss and state checks.
- A throwaway Bun 1.4.4 server on a random port (`scratchpad/probe/probe.ts`) tested Host, cookie, XFF and body-limit parsing.

The running app (pid 21708, started 10:49:28) is probably commit `1403354` (the Hono P2 migration, committed 10:49:16), not the snapshot. I did not probe it. Each finding says whether it carries over to `1403354`.

## Summary

| ID | Sev | State | Title |
|----|-----|-------|-------|
| A-1 | medium | CONFIRMED | Anyone on the internet can lock owners out of Discord login over Funnel (global 200-transaction cap) |
| A-2 | medium | CONFIRMED | An unparseable or aborted JSON body becomes `{}` and is applied: audit hook off, deny rules wiped, Funnel host cleared |
| A-3 | low | CONFIRMED (design) | Local listener 7878 infers trust from headers and still accepts the Funnel host |
| A-4 | low | CONFIRMED | Rate-limit keys are per IPv6 address (/128), the bucket map has no cap, and fallback buckets are shared |
| A-5 | low | PLAUSIBLE | `[::1]:7878` can be squatted, and sessions are not bound to the door they were created on |
| A-6 | low | CONFIRMED | `/auth/dm` response timing reveals whether a name is an owner |
| A-7 | low | CONFIRMED | No Fetch-Metadata check and no CORP/COOP; GETs with side effects can be driven cross-site |
| A-8 | low | CONFIRMED | `/internal/notify` accepts the full admin key, which the bot-side hook reads from disk |
| A-9 | info | CONFIRMED | Owners removed outside the app keep dormant sessions that come back if the ID is re-added |
| A-10 | info | CONFIRMED | Session cookie hygiene: no `__Host-` prefix, first duplicate wins, old session not ended on re-login |
| A-11 | info | CONFIRMED | XFF logic is right but its comment is wrong, and a missing or invalid value is not rejected |
| A-12 | info | CONFIRMED | `HttpError(503)` carries an absolute path and a JSON parse fragment, and is returned verbatim |
| A-13 | info | design | A remote session can widen the attack surface (reopen Cloudflare, change credentials) without step-up |

No critical or high findings. Answers to the brief's questions are at the end, followed by "Checked and fine".

---

## A-1 (medium, CONFIRMED): internet lock-out of Discord login over Funnel

**Where:**
- `settings-app/lib/oauth.ts:26`: `MAX_PENDING = 200`.
- `oauth.ts:39-44`: one global `pending` map, with 10-minute entries.
- `settings-app/server.ts:506`: per-IP limit of 20 per 10 minutes.
- `server.ts:513-515`: the 429 is turned into `/?login=failed`.

**What's wrong:** each `GET /auth/discord/start` stores one transaction for 10 minutes in a map shared by every client. Once the map holds 200, every new start fails, including the owners'. The only per-client limit is 20 per IP per 10 minutes, so 10 source addresses fill the map.

tailscaled passes the real client address (see A-11), so 10 IPv6 addresses from one /64, or 10 cheap IPv4 VMs, are enough. The request needs no cookie, no Origin and no Discord account, only `Host: sonyae.tail90a0b5.ts.net`.

**Failure scenario:** with Cloudflare now off, Funnel is the only way to sign in from outside the PC. An attacker scripts 200 starts every 10 minutes, about 0.33 requests per second. Every owner who tries to sign in from a phone gets `login=failed`, a reason that is wrong, for as long as the script runs. Existing sessions and the local key keep working.

**Root-cause fix:** make the transaction stateless instead of capping a server-side map.
- Put `{state, code_verifier, exp}` in the `oauth_tx` cookie. It is already HttpOnly, `Path=/auth/discord`, `Max-Age=600`, and Secure on https.
- Derive `redirect_uri` from the door (`base + CALLBACK_PATH`) at callback time instead of storing it.
- This is the pattern the oauth4webapi examples and the Arctic/Lucia guides use. The verifier never leaves the client's own origin, and PKCE plus state still bind the code to this browser.
- If integrity of the cookie is wanted, seal it with AES-GCM and a key in `.local/`.
- Then delete `pending` and `MAX_PENDING`, and key the per-IP limit by /64 (A-4).
- Carries over to `1403354`: `oauth.ts` is unchanged.

**Test:** in `tests/http-test.ps1` against staging's public listener (a local test may forge XFF on that port):
1. Send 220 `GET /auth/discord/start` requests with 11 different `X-Forwarded-For` values (20 each).
2. Send one more from a 12th address.
3. Expect a 302 to `https://discord.com/api/oauth2/authorize`, not `/?login=failed`.

## A-2 (medium, CONFIRMED): bad JSON becomes `{}` and resets security settings

**Where:**
- `server.ts:603`: `await req.json().catch(() => ({}))` for every `/api` mutation.
- `server.ts:544`: the same for `/auth`.
- Consumers:
  - `server.ts:694` calls `saveHooks({})`, and `store.ts:459-473` then keeps only `guard`.
  - `server.ts:693` calls `savePermissionsBody({})`, and `store.ts:437-449` empties custom allow/ask/deny and resets presets to defaults.
  - `server.ts:690` (`saveTriggers`, :430-437) clears keywords and custom regexes.
  - `server.ts:691` resets delivery.
  - `server.ts:709-720` (`PUT oauth`) deletes `oauthBaseUrl`.

**What's wrong:** the server can't tell "the body was not valid JSON, or the upload was cut off" from "the owner sent an empty object". Most handlers treat a missing field as "reset to default", so a parse failure turns into a write that weakens settings.

**Failure scenarios:**
- A flaky mobile connection drops a `PUT /api/permissions` upload over Funnel. Bun's body read rejects, the body becomes `{}`, and the owner's custom `deny` rules and preset choices are silently replaced by defaults. The client never sees a response.
- The same with `PUT /api/hooks` removes the audit and notify hooks: no forensic log from the next bot restart on.
- `PUT /api/oauth` with `{}` clears `oauthBaseUrl`. The Funnel listener then answers 421 to everything (`server.ts:798`), cutting off an owner who is on Funnel. That route has no `needsConfirm` step, unlike `PUT remote` and `PUT funnel`.

CSRF protection makes this unreachable for an attacker, so this is fail-open robustness, not a remote exploit.

**Root-cause fix:**
- Parse once, and on a parse error return 400 before any handler runs.
- Validate each route with a schema: zod is already pinned; use `@hono/zod-validator` or Hono's `validator('json')` in the rework.
- Make PUT bodies complete objects whose required fields have no `?? default`.
- **Carries over to `1403354` unchanged** (`server.ts:588`, `:638`, `:648` still `.catch(() => ({}))`). Fix it there before S1.

**Test:**
1. Send `PUT /api/hooks` and `PUT /api/permissions` with valid X-Requested-With and Origin and the body `{`. Expect 400, and `bot/.claude/settings.json` byte-identical before and after.
2. Send `PUT /api/permissions` with `{}`. Expect 400 (fields missing), not a reset.

## A-3 (low, CONFIRMED design): local listener 7878 trusts headers and accepts the Funnel host

**Where:**
- `server.ts:74-75`: `local = !(cf-connecting-ip || cf-ray) && Host ∈ LOCAL_HOSTS`.
- `server.ts:100-101`: `hostAllowed` for 7878 also accepts the `oauthBaseUrl` host.
- `server.ts:78`: such requests get `ip = 'unknown'`.
- `discord-bot.ps1:441`: cloudflared targets the same `127.0.0.1:7878` as the local UI.

**What's wrong:** P3 moved Funnel to its own socket so trust "comes from the socket" (`server.ts:66-68`). 7878 still mixes two trust levels, the owner's local browser and the (now off) Cloudflare tunnel, and tells them apart by the presence of `cf-*` headers. Today this holds: Cloudflare's edge always adds `Cf-Ray` and `Cf-Connecting-Ip`, and cloudflared forwards the public Host.

Any other proxy pointed at 7878 that adds no `cf-*` headers becomes a third, untyped door. Examples: `tailscale serve`/`funnel` on 8443 or 10000 by hand (`Start-Funnel` only guards 443, ps1:516), VS Code or Dev Tunnels port forwarding, ngrok, `ssh -R`. On that door:
- requests are never Secure (`secure: tunneled`);
- the whole internet shares one rate-limit bucket, `unknown`;
- DM-link login and `POST /auth/dm` are open, so the internet can make the bot DM owners, which is exactly what the Funnel door was built to prevent;
- the Funnel Host is accepted on 7878 for no current reason, since nothing legitimate sends it there after P3;
- a Host-rewriting proxy (ngrok `--host-header=rewrite`) even yields `local=true`. The 192-bit key still stands between that and admin access, so this is not a takeover.

**Root-cause fix:** apply the Funnel pattern to Cloudflare too.
- Give cloudflared its own loopback listener (e.g. `PORT+2`, `viaTunnel`).
- Make 7878 strictly local: allow only `LOCAL_HOSTS`, and reject any request carrying `cf-*`, `x-forwarded-*`, `forwarded` or `tailscale-*` headers.
- Remove the `oauthBase()` host from 7878's allowlist.
- Then `local` is a property of the socket, and no header check is needed.
- Carries over to `1403354` (`server.ts:71-72`, `:94-96`).

**Test:**
1. On the staging local port, send `Host: <oauthBase host>`. Expect 421.
2. Send `Host: 127.0.0.1:<port>` with `X-Forwarded-For: 1.2.3.4` to `/auth/key`. Expect 403 or 421.
3. After the split, a request to the tunnel port with a local Host must never be `local` (`GET /api/me` with a key session gives 401).

## A-4 (low, CONFIRMED): rate-limit keys per IPv6 address, map uncapped, shared fallbacks

**Where:**
- `server.ts:77-78`: the key is the full address string, or `'funnel'` / `'unknown'`.
- `settings-app/lib/auth.ts:148-163`: `buckets` is swept only for keys idle over an hour, with no size cap.

**What's wrong:**
- An IPv6 client owns at least a /64, so every per-IP limit (`oauth-ip`, and `link-ip`/`dm-ip` on the Cloudflare door) gives one host 2^64 fresh buckets. That is what makes A-1 cheap.
- Each new address adds a map entry that lives up to an hour, so memory grows with request rate times one hour.
- The fallbacks `'funnel'` (7879 without XFF) and `'unknown'` (7878 with neither local Host nor CF) put every such client into one shared bucket. One client can exhaust it for all. Today only local processes produce these (see A-11), but A-3's misconfigured doors would.

**Root-cause fix:**
- Normalise the key to /64 for IPv6 (or /56, the `ipv6Subnet` default in express-rate-limit v8) and the full address for IPv4.
- Bound the map with an LRU (`lru-cache`, pinned and audited).
- On a door that must carry an address, an absent or unparseable one is a 400, not a shared bucket.
- Carries over to `1403354` (`server.ts:74-75`).

**Test:** a unit test of the key function. `2001:db8:1:2::1` and `2001:db8:1:2:ffff::9` give the same key, `2001:db8:1:3::1` a different one, and IPv4 is unchanged. Then 25 starts from 25 addresses in one /64 hit the limit at the 21st.

## A-5 (low, PLAUSIBLE): `[::1]:7878` can be squatted; sessions aren't bound to their door

**Where:**
- `server.ts:817`: `hostname: '127.0.0.1'` only. Live check: nothing is bound on `[::1]:7878`.
- `server.ts:502` and `:509`: the local OAuth flow forces `http://localhost:7878`.
- `server.ts:85-88`: `authorized()` checks only the owner list, not where the session was created.
- `server.ts:830-832`: if 7879 can't be bound, the app just records `publicError`.
- `discord-bot.ps1:507`: `ours` compares only the Funnel target URL.

**What's wrong:** browsers resolve `localhost` to `::1` as well as `127.0.0.1` and use `::1` when it answers. Any local process, under any Windows user and without admin, can bind `[::1]:7878`.

After the owner signs in with Discord on this PC, the `sid` cookie for host `localhost` is sent to that squatter. Discord sessions are valid on every door, so the stolen token works from the internet over Funnel for up to 7 days.

The same family: a process that takes `127.0.0.1:7879` before the app starts receives all Funnel traffic for the real `*.ts.net` name. `funnel-start` still reports the door as ours. Without the client secret it can't redeem Discord codes, but it can phish.

**Root-cause fix:**
- RFC 8252 §8.3 recommends the loopback IP literal over `localhost`. Register `http://127.0.0.1:7878/auth/discord/callback` if Discord accepts it; otherwise also listen on `[::1]:7878` (a second `Bun.serve`) so the name can't be split.
- Store the door on the session (`door: 'local' | 'tunnel' | 'funnel'`) and accept a session only on the listener type that created it, or at least never accept a 7878-created session on 7879.
- Make a failed 7879 bind block `funnel-start`, and have `Get-FunnelInfo` check that the port owner is the settings app's PID.

**Test:**
1. After start, `Get-NetTCPConnection -LocalPort 7878` lists both `127.0.0.1` and `::1` owned by the app's PID.
2. A session created on staging's local port returns 401 on staging's public port.

## A-6 (low, CONFIRMED): `/auth/dm` timing shows whether a name is an owner

**Where:** `server.ts:573-577`, with the promise at `:579`: "Same answer either way, so the page can't be used to find out who the owners are".

**What's wrong:** when `who` matches an owner and the per-owner limit allows it, the handler awaits two Discord REST calls (open the DM channel, send the message) before answering. A non-match returns at once, since `usersInfo` is cached for 10 minutes. The latency difference, several hundred milliseconds, is an owner-enumeration oracle.

Reachable today only locally, and on the Cloudflare door behind the email OTP; Funnel returns 403 (`:543`). Carries over to `1403354` (`server.ts:625`).

**Fix:** answer first. Use `void sendDM(...).catch(log)`, or a small queue, so no per-match work sits on the response path.

**Test:** with `sendDM` stubbed to sleep 500 ms, `POST /auth/dm` for an owner's name and for a random name both answer in under 100 ms.

## A-7 (low, CONFIRMED): no Fetch-Metadata check, no CORP/COOP; side-effect GETs cross-site

**Where:** `server.ts:47-55` has no `Cross-Origin-Resource-Policy` or `Cross-Origin-Opener-Policy`, and nothing checks `Sec-Fetch-*`. Side-effect GETs:
- `server.ts:723-724`: `GET /api/funnel` spawns PowerShell and `tailscale` every time, uncached.
- `:616`: `GET /api/state` makes Discord REST lookups.
- `:505-512`: `GET /auth/discord/start` overwrites `oauth_tx`.

**What's wrong:** SameSite=Lax still sends `sid` on top-level cross-site GET navigations. And for `http://localhost`, every other localhost port is same-site, so a page served by any local dev server sends the cookie on no-cors subresource requests too (it can't read the reply).

- An attacker page can make the owner's browser spawn processes on the PC repeatedly.
- It can make the app call Discord repeatedly.
- It can break an in-flight Discord login by restarting it.

Without CORP, the JSON responses can be pulled into another site's process (an XS-Leak or Spectre gadget).

**Root-cause fix:**
- Apply the Fetch Metadata resource-isolation policy: reject `Sec-Fetch-Site: cross-site` and `same-site` on `/api/*` and `/auth/*`, except top-level `navigate`/`document` requests to `/auth/discord/*` and `/auth/link`.
- Add `Cross-Origin-Resource-Policy: same-origin` and `Cross-Origin-Opener-Policy: same-origin`.
- Carry-over: in `1403354`, Hono `secureHeaders()` adds CORP and COOP by default (check that they weren't overridden). The Fetch-Metadata check is still missing.

**Test:** `GET /api/state` with a valid cookie and `Sec-Fetch-Site: cross-site` gives 403. A navigation to `/auth/discord/callback` with `Sec-Fetch-Site: cross-site`, `Sec-Fetch-Mode: navigate` is still accepted.

## A-8 (low, CONFIRMED): `/internal/notify` uses the full admin key

**Where:**
- `server.ts:592`: `checkKey(x-settings-key)`.
- `settings-app/hooks/notify.ts:16-22`: reads `.local/settings.key` inside the bot's SessionStart hook.
- `server.ts:558-563`: the same key opens a full `LOCAL_USER` admin session.

**What's wrong:** a credential that only needs to say "the bot came online" is the panel's root credential, and it is read by code running in the bot's process tree. The guard stops the model from reading `.local/` today. But any future guard gap, or a hook that leaks its environment, turns "send a notification" into "full admin": change permissions or `permissionMode`, open doors, rotate the key and lock the owner out.

**Fix:**
- Least privilege: generate a separate `.local/notify.key` that only `/internal/notify` accepts.
- `/auth/key` must reject it, and `/internal/notify` must reject the admin key.
- Better: drop HTTP for this and have notify.ts write a one-line event file in `.local/` that the app watches.

**Test:** both rejections hold (`401` / `403`). `restart-check.ps1` still sees the online notification.

## A-9 (info, CONFIRMED): removed owners keep dormant, revivable sessions

**Where:**
- `server.ts:80-81` and `auth.ts:96`: `lookupSession` updates `lastSeen` before `authorized()` rejects.
- `server.ts:332`, `:358`: `revokeUser` is called only on the in-app paths.

**What's right:** every request re-checks `owners` (`authorized`), and so do one-time links (`:552`) and the OAuth callback (`:529`). Removing an owner in the app (role change or delete) revokes their sessions at once.

**What's wrong:** if `owners` changes any other way (hand edit, restore of `bot.config.json`, a future import), the old sessions stay in `sessions.json`. They also stay in the sessions list. The first rejected request also refreshes `lastSeen` (`showLogin()` then stops the polling, app.js:757-759), and if the ID is re-added within 7 days the old browser is silently signed back in.

**Today's case (667670291333382145):** count-only checks show the ID is in neither `owners` nor `bot/roles.json`. That matches `DELETE /api/users/:id` (a role change would have left a dev or viewer entry; a hand edit plus `syncOwners` would have left `role: dev`). So `revokeUser` ran, and that account's sessions were deleted. `sessions.json` was not read (`.local/` is off limits). Even if a session remained, it is rejected on every request.

**Fix:**
- At startup and after any write of `owners`, revoke sessions whose `userId` is neither `LOCAL_USER` nor an owner.
- Check authorization before touching `lastSeen`.

**Test:** create a session for a staging owner, remove the owner by editing the staging config, restart staging. The session is gone from `GET /api/state` and from `sessions.json`.

## A-10 (info, CONFIRMED): session cookie hygiene

**Where:** `auth.ts:165-169`; probe result: `Cookie: sid=FIRST; sid=SECOND` gives `FIRST` in Bun's `CookieMap`; `server.ts:533`, `:553`.

**What's wrong:**
- `sid` has no `__Host-` prefix, so a sibling origin can toss a `sid` cookie with a longer Path (e.g. `Path=/api`). Browsers send that one first, Bun takes the first, and the owner gets 401s. Siblings here are another `*.tail90a0b5.ts.net` machine in the tailnet (same-site if `ts.net` is on the Public Suffix List, not verified) or any other `localhost` port.
- Signing in again doesn't end the session the browser already had, which stays orphaned until it expires.

**Fix:** use `__Host-sid` on https doors (Secure, `Path=/`, no Domain), and `endSession(ctx.token)` when issuing a new one.

**Test:** the cookie name on Funnel responses is `__Host-sid`, and after a second login the first token is gone from the sessions list.

## A-11 (info, CONFIRMED): XFF logic right, comment wrong, bad value not rejected

**Where:** `server.ts:76-77`.

**Evidence:** tailscaled v1.104.5 `addProxyForwardedHeaders` calls `r.Out.Header.Set("X-Forwarded-For", c.SrcAddr.Addr().String())`. Go's ReverseProxy with `Rewrite` also strips inbound `X-Forwarded-*`. For Funnel, `SrcAddr` comes from the ingress node's `Tailscale-Ingress-Src`, which is the real client address.

So the header is a single tailscaled-written value. Taking the last entry is correct, but the comment "Funnel appends" is wrong. tailscaled also sets `r.Out.Host = r.In.Host`, so the Host check on 7879 sees the client's Host, and it adds `Tailscale-Funnel-Request: ?1` while stripping client-sent identity headers.

**What's wrong:** a value that isn't one valid IP can only come from a local process forging requests to 7879. It should be rejected, not folded into the shared `'funnel'` bucket.

**Fix:** require `net.isIP(xff) !== 0` with no comma, otherwise 400, and correct the comment.

**Test:** on staging's public port, `X-Forwarded-For: a, b` and a missing XFF both give 400.

## A-12 (info, CONFIRMED): `HttpError(503)` leaks a path and a parse fragment

**Where:** `settings-app/lib/store.ts:41`, `server.ts:810-812`.

**What's wrong:** `readJson` puts the absolute file path and JSC's parse message (which quotes the offending token) into an `HttpError`. `handle` returns every `HttpError` message verbatim. Pre-auth this is mostly masked, because the first `readConfig()` (`:798`) runs outside the `try` and so reaches Bun's generic `error` handler. But a file that becomes unreadable mid-request would hand a path and a content fragment to an unauthenticated client.

**Fix:** log the detail and return a generic message unless `ctx.session` is set.

## A-13 (info, design): remote session widens the surface without step-up

A Funnel session (7 days absolute, 3 days idle) can do all of these with no re-authentication:
- re-enable the Cloudflare door (`PUT remote`, `:696-707`);
- change `oauthBaseUrl` (`:709-722`);
- rotate the key;
- rewrite the bot's permissions.

A stolen cookie can therefore open a second door. Suggestion for the owner: require a recent login (for example a session under 10 minutes old, or a fresh Discord OAuth round-trip) for door and credential changes from non-local doors, or allow them only locally. This is the owner's decision.

---

## Answers to the brief

- **`local=true` or a key session from outside?** No, with the current deployment.
  - 7878 is loopback-only and no proxy targets it (cloudflared is off; Funnel goes to 7879).
  - Bun builds `req.url` from Host and ignores an absolute-form request target.
  - A duplicate Host is comma-joined and fails the allowlist.
  - The Cloudflare edge always adds `Cf-Ray` and `Cf-Connecting-Ip`.
  - The weakness is structural (A-3): trust on 7878 comes from headers, not from the socket.
- **Funnel to DM link, key, notify, or a mutation without a session?**
  - All POST `/auth/*` except logout return 403 (`:543`), so DM-link, key login and `/auth/dm` are closed.
  - `/internal/notify` returns 403 because `local` is false.
  - `/api/*` returns 401 without a session.
  - The only unauthenticated state changes are the pending-transaction map (A-1), rate-limit buckets (A-4), and admin-log lines for non-owner Discord logins (`:530`).
- **A local process on 7879:**
  - It can forge XFF, and so any IP in the logs and the sessions list. That bypasses per-IP limits and fills the map (A-1).
  - It can never get `local`.
  - A local `LOCAL_USER` cookie is rejected there (`authorized` with `local=false`).
- **Tailscale XFF:** tailscaled sets it (overwrites), it does not append (A-11).
- **Owner change:** handled per request, and revoked on the in-app paths. The out-of-band gap is A-9.

## Checked and fine (don't redo)

- **Listeners:**
  - both bound to `127.0.0.1` (live);
  - `development:false`, with a generic `error` handler;
  - Bun 1.4.4 returns 413 for bodies over 64 KB, both with Content-Length and chunked (probe);
  - so `1403354`'s `bodyLimit` comment, "covers chunked bodies", describes a gap that doesn't exist (harmless).
- **Host allowlist:**
  - checked before `makeCtx` on both listeners;
  - DNS-rebinding Hosts carry `:port` and never match;
  - missing or malformed Host gets 421 before `new URL`;
  - `%2e%2e` paths are normalised (probe).
- **Static files:** a fixed map; `path in STATIC` can't hit prototype keys because a pathname always starts with `/`. No traversal.
- **Redirects:** every `Location` is a constant or Discord's authorize URL. No open redirect.
- **OAuth (oauth4webapi 3.8.8):**
  - PKCE S256, 32-byte state, `iss` required and exact (`build/index.js:2085-2095`), exact state compare;
  - `redirect_uri` stored per transaction and reused exactly; the transaction is single-use (deleted before validation) with a 10-minute TTL;
  - the tx cookie is `Path=/auth/discord`, HttpOnly, Lax, Secure on https; login CSRF is blocked by the cookie binding;
  - metadata is pinned (no discovery, no SSRF); 15 s timeouts; scope `identify`; the ID is regex-checked; the access token is revoked;
  - the refresh token is discarded, not stored (whether Discord cascades the revocation was not verified);
  - an `error=` callback fails cleanly; one issuer, so no mix-up attack.
- **Sessions:**
  - 256-bit tokens, SHA-256 at rest (enough for high-entropy tokens), looked up by hash (no timing leak);
  - idle (3 days) and absolute (7 days) expiry enforced server-side;
  - HttpOnly, Lax, Secure on https doors; a new token on every login (no fixation);
  - logout, revoke-by-id and revoke-others work; "revoke others" covers all users, matching the UI text (app.js:1077);
  - key rotation drops local sessions; `LOCAL_USER` is valid only on a local request;
  - a corrupt `sessions.json` gives an empty store (fails closed).
- **CSRF:**
  - every non-GET `/api` and every POST `/auth` needs `X-Requested-With: settings-app` plus an allowlisted Origin;
  - HEAD and OPTIONS on `/api` get 403; `Origin: null` and a null `publicOrigin()` can't match.
  - The allowlist isn't per-listener (Origin of door A accepted on door B). Harmless, because cookies are host-scoped. Hono `csrf()` with a per-door origin would be cleaner.
- **Timing-safe:** `checkKey` uses `timingSafeEqual`; links and sessions are looked up by hash.
- **Pre-auth errors:** `usersInfo` swallows failures, `sendDM` is caught, `req.json` is caught. No detail leaks, apart from the race in A-12.
- **Headers:** CSP `script-src 'self'` (no inline script), `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'self'`, plus XFO DENY, nosniff, `no-referrer`, `no-store` and HSTS on every response. `object-src` falls back to `default-src 'self'`. `style-src 'unsafe-inline'` is needed by the inline `style=` attributes and is low risk with escaped `html```.
- **DM-link token in the DM channel the bot can read:**
  - consuming it needs a POST (`/auth/link` GET only serves the page);
  - the guard blocks `reply`/`edit` that carry login links;
  - WebFetch is limited to public sites.
  - Not exploitable today. HANDOFF §4 already tracks moving online DMs to the Funnel URL without a token.
- **Pairing:** `approvePairing('__proto__')` in the snapshot (`:373`) would push `undefined` into `allowFrom`. It needs an owner, and `1403354` already fixes it (`Object.hasOwn`, `:372`, `:390`).
