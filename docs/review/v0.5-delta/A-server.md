# v0.5 delta audit, area A: server

Scope: `settings-app/server.ts`, `settings-app/lib/{auth,oauth,discord,notices,rules,tunnel,listen,logs}.ts`,
`settings-app/lib/settings/cutoff.ts`, both listeners, the Hono middleware order, `/internal/*`, the risk gate
(428) and field conflicts (409) on every write path, legacy card routes vs `PATCH /api/settings`,
`tests/http-test.ps1`, `tests/shutdown-test.ps1`, `tests/funnel-test.ps1`.
Delta: `fba9d88..HEAD`. HEAD moved during this audit (`e0fce5e` guard/launchers, `7cec3d4` docs); neither touches
the files in this scope except the workspace rule in `store.ts`, which is out of scope. Line numbers are at HEAD `7cec3d4`.

Not reviewed (other workflow): `settings-app/hooks/guard.ts`, `tests/guard-test.ts`, `tests/workspace-vectors.json`, the workspace rule.

Commands run (read-only, temp data only):
- `bun test ./tests/settings/` 263 pass / 0 fail (8 files)
- `scripts\ci\checks.ps1` 6/6 PASS
- `bun` probe of `broadWhy()` / `badBaseUrl()` (see SERVER-2, SERVER-7)
- Not run: `http-test.ps1`, `shutdown-test.ps1`, `funnel-test.ps1` (they need the staging app started/stopped, which this task forbids). Read only.

Summary

| id | severity | one line |
|---|---|---|
| SERVER-1 | medium | The 428 gate follows where a value is stored, not what it does: equal-or-worse changes outside the schema have no server-side confirmation |
| SERVER-2 | medium | `PUT /api/permissions`: presets skip the R-24 broad-rule check and the R-11 "missing field is not a default" rule |
| SERVER-3 | medium | Side effects run after the write and before the admin log: a failing side effect leaves a saved, unlogged change, a 500, and a false 409 on retry |
| SERVER-4 | low | `/internal/shutdown` leaves the listen loop and `/active` route running for 200 ms: a window can re-open after it was suspended (R-5 not airtight) |
| SERVER-5 | low | `PUT /api/funnel` asks "use the renamed address?" only after it already started Funnel; cancelling leaves Funnel public |
| SERVER-6 | low | Legacy setting routes are dead for the page but still diverge from PATCH (normalisation, side effects, `restart:true`), and the HTTP tests exercise them instead of PATCH |
| SERVER-7 | low | The same setting is read raw in some places and schema-validated in others (`remoteAccess`, `oauthBaseUrl`) |
| SERVER-8 | low | `effects`/`willNotify` can promise what does not happen (R-45 on the server side) |
| SERVER-9 | low | Field-conflict (409) detection covers schema leaves only; permissions, hooks, users and channels are blind full replacements, while GAPS says the server side is solved |
| SERVER-10 | low | Tests that pass for a different reason than their name says |
| SERVER-11 | low | Docs and comments that describe code that no longer exists (S2 commits updated no docs) |
| SERVER-12 | low | No type check anywhere: `createSession(…, 'discord-oauth', …)` violates `Session['via']` and nothing catches it |
| SERVER-13 | low | Port resolution differs between server.ts, discord-bot.ps1 and hooks/notify.ts; `publicPort` is still outside the schema |
| SERVER-14 | info | The cut-off check misses changes that end the caller's own session (`security.sessionTtlDays`, `idleTtlHours`) |
| SERVER-15 | info | Small duplications and dead branches |

---

## SERVER-1: the 428 gate follows storage, not impact

- **Severity:** medium
- **Where:** `settings-app/server.ts:809-813` (users), `:827-831` (channels), `:878-882` (hooks), `:907-931` (funnel), compared with `settings-app/lib/settings/schema/remote.ts:25`, `schema/logs.ts:13`, `settings-app/lib/settings/service.ts:187-205`
- **Problem:** Commit `28f3de5` ("one confirm gate for every settings write") routes every schema leaf through `riskGate` (high = 428 until confirmed). Writes that are not schema leaves have no server-side confirmation at all, even when their impact equals or exceeds a gated leaf:
  - Cloudflare door: `remote.enabled` is `risk: 'high'` → 428. Funnel door (the other internet door): `PUT /api/funnel {enabled:true}` has no server gate. Only the page's own `confirmDialog` asks (`public/js/pages/access.js:119-121`).
  - Audit log: shortening `logs.auditRetentionDays` is `risk: 'high'` → 428. Turning the `audit` hook off (`PUT /api/hooks {audit:false}`) stops audit logging entirely, with no confirmation on either side. The page calls it through `withConfirm` (`permissions.js:80`), but the server never answers 428, so that call does nothing.
  - Cost: `bot.model=fable` / `effort=max` → 428. `PUT /api/channels/:id {mode:'listen'}` makes the bot hear every message in a channel, with no confirmation on either side unless `everyone` is also set (`channels.js:180-188`).
  - Approver rights: `PUT /api/users/:id {dm:true}` puts a person on the DM allowlist, which receives the Allow buttons (R-4), and `{role:'owner'}` makes them an owner. Neither has a server gate. The page asks only for the owner promotion (`people.js:118`).
- **Scenario:** Any client other than this page sends these writes with no confirmation: `local-api-test`, a future botctl or `/` command (HANDOFF §6D), or a page regression. For example, `PUT /api/hooks {"notify":true,"audit":false}` from a Funnel session answers 200, and every later tool use goes unlogged. The design's own rationale (R-48: "cost confirmation is client-side only for the old routes") still applies to these routes.
- **Root-cause fix:** Gate by impact in one place. Add a `gateAction(ctx, confirm, items[])` helper next to `riskGate` that answers the same `428 {confirm:[{path,title,text}]}` contract. Give each non-schema write a synthetic path and a Thai text: `funnel.enabled`, `hooks.audit`, `channels.<id>.mode=listen`/`everyone`, `users.<id>.dm`/`owner`. The page's `withConfirm` then covers all of them, and the client-only dialogs become the server's texts. Alternatively, move those values into the schema (ADR-002 already plans channels/users scopes).
- **Evidence:** Read `server.ts:809-882,907-931`, `service.ts:187-205`, `remote.ts:21-45`, `logs.ts:10-16`, `public/js/core/api.js:54-62`, `pages/permissions.js:66-84`, `pages/channels.js:170-193`, `pages/people.js:115-124`, `pages/access.js:119-125`.

## SERVER-2: `PUT /api/permissions` presets bypass R-24 and R-11

- **Severity:** medium
- **Where:** `settings-app/server.ts:866-877`, `settings-app/server.ts:492` (`ROUTE_FIELDS.permissions`), `settings-app/server.ts:324`, `settings-app/lib/store.ts:361,364,451-463`, `settings-app/lib/rules.ts:1-8`
- **Problem:**
  1. R-24: the broad-rule check runs on `body.custom` only. Preset rules are excluded twice: `customRules()` filters `MANAGED_RULES`, and `broadRules()` is given only `custom`. The `web` preset is `['WebSearch','WebFetch']`, and bare `WebFetch` is exactly what `rules.ts` calls broad (`broadWhy('WebFetch')` → "WebFetch ทุกอย่างโดยไม่จำกัด", probe output below). Switching `web` to `allow` therefore never answers 428. The default `web: 'ask'` already places that rule in `ask`, and `rules.ts`'s header says ask counts ("one click on the Allow button … gives an ask rule the same power as allow"). Even so, `state.permissions.broad` never lists it, so the overview warning is silent.
  2. R-11 residue: `need()` only checks that `presets` is a record. `savePermissions` maps any missing preset key to `PRESET_DEFAULTS` (`presets[k] ?? PRESET_DEFAULTS[k]`). `{presets:{}, custom:{…}}` therefore silently turns a `deny` preset back into its default, and `git` defaults to `allow`. The page builds `presets` from `$('input[name="preset-k"]:checked')?.value`, and a missing radio becomes `undefined`, which `JSON.stringify` drops.
- **Scenario:** An owner on Funnel switches "ค้นเว็บและเปิดหน้าเว็บ" to อนุญาต. The save returns 200 with no 428, and the bot can now fetch any URL without a click (the guard's host filter is the only limit left). Separately, an owner who had set git to `deny` saves the card while one radio group failed to render, and git is back to `allow`.
- **Root-cause fix:** Compute broadness on the effective lists that `savePermissions` would write (presets expanded plus custom), diffed against the saved effective lists. Show the same diff in `state.permissions.broad`. Require every `PRESETS` key in `ROUTE_FIELDS.permissions` (`z.object` of `z.enum(['allow','ask','deny'])` per preset), and drop the `?? PRESET_DEFAULTS[k]` fallback in the route path.
- **Evidence:** `bun` probe: `WebFetch => WebFetch ทุกอย่างโดยไม่จำกัด`, `WebSearch => null`, `Bash(git fetch:*) => null`. Read `store.ts:352-364,434-463`, `server.ts:320-325,489-501,866-877`, `rules.ts`, `public/js/pages/permissions.js:66-75`.

## SERVER-3: side effects run before the admin log, after the write

- **Severity:** medium
- **Where:** `settings-app/server.ts:781-784` (PATCH), `:231-234` (`saveLegacy`) and every legacy route that logs after it, `:206-222` (`afterChange`)
- **Problem:** `applyChanges` writes the files first. Then `await afterChange(applied)` runs `disableTunnel()` → `runScript('tunnel-stop')` (throws `HttpError` 500 on a non-zero exit, 504 on `scriptTimeoutSec`), `applyTriggers()` → `readAccess()` (503 on an unreadable access.json) / `writeAccess`, `markRestartNeeded`, and `pruneAudit`. Only after that does the loop write `log('แก้ตั้งค่า', …)`. A throw in any side effect therefore leaves:
  - the change saved on disk but missing from the admin log (the only record of who changed what, e.g. who closed or opened the Cloudflare door);
  - a 500/503/504 answer for a save that happened;
  - a page whose base still holds the old value. A retry sends the old `from` and gets the 409 "someone else changed this" dialog for a change the owner made themself.
- **Scenario:** An owner sets `remote.enabled=false` while WMI is slow, and `tunnel-stop` exceeds `scriptTimeoutSec`. `remoteAccess` is false in the file and the tunnel state is off, but there is no admin-log line, the page shows "ใช้เวลานานเกินไป", and saving again shows a conflict.
- **Root-cause fix:** Log each applied change right after `applyChanges` returns, inside the service or at the start of the route, before any side effect. Run side effects in a `try` that reports failures in the response (`effects.errors[]`) with 200 and `applied`, so the page updates its base. Apply the same order in `saveLegacy` routes.
- **Evidence:** Read `server.ts:206-234,771-785`, `lib/tunnel.ts:139-145`, `lib/script.ts:22-44`, `lib/store.ts:42-54,239-265`, `public/js/forms/save.js:123-145`.

## SERVER-4: shutdown leaves the listen loop running (R-5 not airtight)

- **Severity:** low
- **Where:** `settings-app/server.ts:708-714`, `settings-app/lib/listen.ts:57-73,136-163`
- **Problem:** `/internal/shutdown` calls `suspendWindows()`, which sets `requireMention:true` for each saved window but keeps the windows, and then schedules `process.exit(0)` 200 ms later. During that time nothing stops:
  - the `tick()` loop: every 10th tick `reconcile()` sets `requireMention` back to `false` for every saved window that is not over;
  - a `pollChannel` already awaiting Discord, which can return an `/active` and call `startWindow()` → `false`;
  - an in-flight `POST /api/channels/:id/active`.
  Any of these after the suspend leaves the channel hearing every message with no app running, which is the R-5 failure mode.
- **Scenario:** `settings-stop` lands within 200 ms of a tick where `ticks % 10 === 0` (about 1 in 15 at the default 3 s poll), or while a poll is returning an `/active`. The process exits with `requireMention:false`.
- **Root-cause fix:** In `listen.ts`, add a `stopping` flag set first by `suspendWindows()`. Make `startWindow`, `reconcile`, `setRequireMention(…, false)` and the loop's re-arm no-ops while it is set (or clear the timer), and refuse `/api/channels/:id/active` with 503. Exit right after the synchronous writes instead of after a timer, or after the in-flight tick settles.
- **Evidence:** Read `listen.ts:27-73,136-176`, `server.ts:706-714`. `tests/shutdown-test.ps1` cannot see this race: staging is SAFE and `startListening()` returns at once in SAFE (`listen.ts:166`), so no loop runs there.

## SERVER-5: Funnel rename confirmation comes after Funnel is already on

- **Severity:** low
- **Where:** `settings-app/server.ts:913-925`, `discord-bot.ps1:602-631`
- **Problem:** `PUT /api/funnel {enabled:true}` runs `funnel-start` first and only then compares `st.url` with `oauthBase()` and answers `409 needsConfirm` for a renamed machine. `funnel-status` already reports `url` (from `Self.DNSName`) before Funnel is started, so the question could be asked first. When the owner cancels the dialog (`withCutoffConfirm` returns null, so there is no toast and no reload), tailscale keeps port 443 of the new name public, pointing at the public listener, and the UI does not say so.
- **Scenario:** The machine was renamed, so the owner sees "ใช้ที่อยู่ Funnel ใหม่?" and presses cancel. Funnel stays public. The public listener answers 421 to everything because the saved address does not match, so the exposure is small, but the owner believes nothing changed.
- **Root-cause fix:** Call `funnelStatus()` before `funnel-start`, decide the rename 409 on that `url`, and start Funnel only on the confirmed request. Once SERVER-1 is done, use the same 428 contract instead of a separate 409 `needsConfirm`/`confirmCutoff` protocol.
- **Evidence:** Read `server.ts:907-931` and `discord-bot.ps1:602-642` (`url = "https://$dns"` is built regardless of `public`).

## SERVER-6: legacy setting routes are dead for the page but still diverge from PATCH

- **Severity:** low
- **Where:** `settings-app/server.ts:486-518,787-794,804-808,850-856,884-900,932-945`
- **Problem:** After `bf4a968`, no file under `settings-app/public` calls `PUT /api/config`, `/api/dm-policy`, `/api/triggers`, `/api/delivery`, `/api/remote`, `/api/oauth`, `/api/remote-emails` or `/api/notify`. Only tests do (`local-api-test`, `staging-test`, `http-test`, `funnel-test`, `oauth-test`, `public-test`). These routes keep behaviour the real path (PATCH) does not have:
  - `PUT /api/oauth` strips trailing slashes. PATCH passes the raw value to `badBaseUrl`, which rejects `https://pc.tail1.ts.net/` and `https://PC.tail1.ts.net` (probe), so the generated form refuses input the old card accepted.
  - `PUT /api/remote-emails` dedupes silently, while PATCH answers 400 "มีอีเมลซ้ำกัน".
  - `PUT /api/triggers` re-applies `mentionPatterns` when nothing changed ("saving again repairs"). PATCH with unchanged values does nothing, so the repair is now reachable only through the dead route or an app restart.
  - `PUT /api/remote` re-runs the tunnel switch when unchanged but returns `effects.tunnel:null`.
  - `PUT /api/config` always returns `restart:true`, against R-44.
  The 428 test in `funnel-test.ps1:37` and the R-11 `{}` loop in `http-test.ps1:125-127` exercise these routes, not the path the page uses.
- **Scenario:** An owner pastes `https://my-pc.tail1234.ts.net/` into the generated "ที่อยู่สำหรับ Login with Discord" field and gets an error that the old card never gave. A later change to PATCH semantics is never caught by funnel-test, because it tests `PUT /api/oauth`.
- **Root-cause fix:** Remove the legacy setting routes, plus `ROUTE_FIELDS.{triggers,delivery,oauth,emails}`, `triggerChanges` and `deliveryChanges`, as HANDOFF planned ("endpoint เดิมเลิกใช้ได้เมื่อหน้าเว็บย้ายครบ"), and move the tests to `PATCH /api/settings`. Put the normalisations the owner relies on into the schema (`z.string().trim().transform(stripSlash)` before `badBaseUrl`). If an external client still needs a route, make it a thin wrapper that builds `{path, from: current, to}` and calls the PATCH handler.
- **Evidence:** `grep` of `settings-app/public` for each legacy path: no hits. Callers are only `tests/*.ps1`. `bun` probe of `badBaseUrl`: trailing slash and upper-case host rejected. Read `server.ts:486-518,787-945`.

## SERVER-7: the same setting is read raw in some places and validated in others

- **Severity:** low
- **Where:** raw: `settings-app/server.ts:100-103` (`oauthBase`), `:287,328` (`fullState`), `:749` (`/api/status`), `:947` (rotate), `:1007` (startup). Validated: `:213` (`afterChange`), `lib/settings/cutoff.ts:18`, `lib/settings/schema/remote.ts:13-20`
- **Problem:** `readConfig()` spreads the file unvalidated, while `settings()` repairs invalid values to their defaults and reports them. server.ts uses both for the same keys:
  - `remoteAccess`: a hand-edited `"remoteAccess": "false"` (a string) is truthy, so line 1007 opens the Cloudflare tunnel at start and `/api/status` reports `enabled:"false"`. `settings().remote.enabled` is the default `false` and the page lists the value as invalid. One process holds two answers to "is the internet door open?".
  - `oauthBaseUrl`: `oauthBase()` accepts any https origin. The schema's `badBaseUrl` also refuses `*.trycloudflare.com`. A hand-edited quick-tunnel address passes the Host allowlist (`hostAllowed`, the public listener) and `mutationAllowed`, while the schema says the value is invalid ('').
- **Scenario:** As above: a typo in bot.config.json opens the tunnel while the page shows it as off.
- **Root-cause fix:** Read schema-backed values only through `settings()` in server.ts (`settings().remote.enabled`, `settings().remote.oauthBaseUrl`), and make `oauthBase()` a one-liner over the validated value. Keep `readConfig()` for keys outside the schema (owners, channelModes).
- **Evidence:** Read `store.ts:154-168`, `service.ts:36-91`, `remote.ts:13-45`, and the `server.ts` lines listed.

## SERVER-8: `effects` / `willNotify` can promise what does not happen

- **Severity:** low
- **Where:** `settings-app/server.ts:203,206-222,884-894,946-955`
- **Problem:** R-45 moved the "what really happens" facts to the server, but some are still assumptions:
  - `willNotifyUrl()` is `!SAFE && notify.url`. `onTunnelUrl` also stops at `notifyUrlPerHour` (6/h) and when no owner DM succeeds, and `adopt()` sends nothing when the URL equals the one already notified.
  - `remote.emails` reports `tunnel:'rotating'` even when `rotateTunnel()` throws "กำลังจัดการ tunnel อยู่" (it is only logged). The next `check()` replaces the tunnel later.
  - In SAFE, `remote.enabled=true` reports `'starting'` while `startNew()` sets an error at once.
  - `PUT /api/remote` with an unchanged value starts or stops the tunnel but returns `effects.tunnel:null`.
- **Scenario:** The 7th rotate in an hour: the page says "ลิงก์จะส่งทาง DM", and no DM comes.
- **Root-cause fix:** Have `rotateTunnel`/`enableTunnel` return what they will do: `{ started|busy|safe }`, and `willNotify` computed by the same predicate `onTunnelUrl` uses, including `auth.allow` peek without consuming. Report that instead of recomputing it in server.ts.
- **Evidence:** Read `server.ts:159-164,203-222,884-894,946-955`, `lib/tunnel.ts:78-99,147-153`, `lib/auth.ts:154-166`.

## SERVER-9: 409 field conflicts cover schema leaves only

- **Severity:** low
- **Where:** `settings-app/server.ts:361-387,458-476,520-534,866-882`, `docs/GAPS.md:65`
- **Problem:** `PATCH /api/settings` rejects a field whose value changed since the page loaded it (409 with `conflicts`). Legacy routes pass `checkFrom:false`. Permissions, hooks, users and channels take whole objects or lists and write them blindly: `savePermissions` replaces `allow`/`ask`/`deny`, and `saveChannel` replaces `allowFrom`. GAPS UI #2 says the server side was "แก้แล้วใน S1".
- **Scenario:** Owner A adds `Bash(npm test:*)` while owner B, with the permissions page open from before, removes a different rule and saves. A's rule is gone, with no 409. The `stateVersion` poll does not re-render under a focused input, so B's page keeps the stale list.
- **Root-cause fix:** Send the `stateVersion` (or a per-file stamp) the page loaded with these writes, and answer 409 when the file changed since. Alternatively, express them as `{path, from, to}` changes once they become schema scopes (ADR-002 user/channel scopes). Correct GAPS UI #2.
- **Evidence:** Read the routes listed, `service.ts:145-148`, `docs/GAPS.md:65`.

## SERVER-10: tests that pass for a different reason than their name says

- **Severity:** low
- **Where:** `tests/http-test.ps1:75`, `tests/funnel-test.ps1:37-38`, `tests/shutdown-test.ps1:25-41` with `docs/VERSIONS.md:88`, `settings-app/lib/settings/service.ts:197-201`
- **Problem:**
  - `http-test` "internal notify without the key: 403 (no CSRF header needed)" sends no key and no CSRF header. A CSRF refusal would also be 403, so the test cannot show that `/internal/notify` needs no CSRF header (only `shutdown-test` proves that, for the other route).
  - `funnel-test` "public address without confirmation asks first (428, audit R-12)" is a **local** request. The 428 comes from `oauthBaseUrl`'s `risk:'high'`, not from the Funnel cut-off that R-12 is about. All three cut-off leaves (`remote.enabled`, `remote.emails`, `remote.oauthBaseUrl`) are `risk:'high'`, so in production `cut` never decides a 428. It only adds text. The cut-off-only branch is exercised solely by unit tests with `gate:false`.
  - `VERSIONS.md` R-5 row: "เก็บ window ไว้ เริ่มใหม่แล้วเปิดต่อ" is listed as verified by `shutdown-test 7/7`. The test checks that `listen.json` still holds the window. It cannot check the re-open, because staging is SAFE and `startListening()`/`reconcile()` never run there.
- **Root-cause fix:** Send the right key without `x-requested-with` to `/internal/notify` (SAFE: `sendDM` only logs), expect 200, and add a key-plus-`cf-ray` case that expects 403. Add a public-listener PATCH `remote.oauthBaseUrl` case, or lower one leaf's risk in a unit fixture so the cut-off alone must produce 428 over HTTP. Make the re-open a unit test of `reconcile()`, or correct the VERSIONS row.
- **Evidence:** Read the three test files, `server.ts:557-563,704-714`, `listen.ts:165-170`, `lib/discord.ts` `sendDM` (SAFE logs only).

## SERVER-11: docs and comments that no longer match the code

- **Severity:** low
- **Where:** `docs/HANDOFF.md:216-233,132`, `docs/GAPS.md:65`, `settings-app/hooks/notify.ts:3-4`, `settings-app/public/js/pages/access.js:111` vs `settings-app/lib/notices.ts:34-39`
- **Problem:** Commits `28f3de5` and `bf4a968` changed no docs (`git show --stat`). As a result:
  - HANDOFF §"ทำต่อ" still lists S2 as the next step. It still says E-15 ("endpoint เดิมข้าม risk gate (`gate: false`)"), A-2 part 2 and D-12/D-13 "disappear when S2 …", although `saveLegacy` now uses `gate:true` and the titles are fixed.
  - HANDOFF:132 says server.ts is ~880 lines (1,013 now).
  - GAPS UI #2 says the page still uses the old endpoints until S2.
  - `hooks/notify.ts` says the app sends "each owner … their own one-time login link". E-5 removed every token from notices.
  - The rotate dialog says the new address comes "พร้อมลิงก์เข้าสู่ระบบ" (with a sign-in link). `noticeText('url')` carries the address only.
- **Root-cause fix:** Update HANDOFF/GAPS/VERSIONS for S2 and this audit. Fix the two texts: notify.ts header, and the rotate dialog ("ส่งที่อยู่ใหม่ไปที่ DM" without "ลิงก์เข้าสู่ระบบ").
- **Evidence:** `git show --stat 28f3de5 bf4a968` (no `docs/`), `git log -- docs/HANDOFF.md` (last `5daba5d`), read of the lines listed.

## SERVER-12: no type check, and a cross-file type contract is already broken

- **Severity:** low
- **Where:** `settings-app/server.ts:641`, `settings-app/lib/auth.ts:52,75`, `scripts/ci/checks.ps1:41-45`, `docs/DEVOPS.md:10`
- **Problem:** `auth.createSession(userId, 'discord-oauth', …)`, but `Session['via']` is `'local' | 'discord-dm'`. Bun strips types and `bun build` does not type-check, and there is no `tsconfig`/`tsc` anywhere, so CI ("build every entry point") stays green. This is pre-existing (`fba9d88:server.ts:533`). It matters more now because four sessions edit shared types (`Applied`, `Change`, three different `Door` types). The page labels sessions with `s.via === 'local'` only, so the wrong literal is harmless today.
- **Root-cause fix:** Add `'discord-oauth'` to `Session['via']`. Add a pinned `typescript` dev dependency, a `tsconfig.json` (`strict`, `noEmit`, `types: ["bun-types"]`), and a `tsc --noEmit` step in `checks.ps1`.
- **Evidence:** Read `auth.ts:49-58,75`, `server.ts:641`, `git show fba9d88:settings-app/server.ts` (line 533), `checks.ps1` output (build step only), `settings-app/package.json` (no dev deps).

## SERVER-13: port resolution differs between components; `publicPort` outside the schema

- **Severity:** low
- **Where:** `settings-app/server.ts:48,998`, `discord-bot.ps1:61,599-600`, `settings-app/hooks/notify.ts:20`, `settings-app/lib/child-env.json` (`app`), `tests/staging.ps1:34`
- **Problem:** server.ts takes `SETTINGS_PORT` env first. `discord-bot.ps1` and `hooks/notify.ts` read only `config.settingsPort`, and `child-env.json` passes `SETTINGS_PUBLIC_PORT` but not `SETTINGS_PORT`. On staging (`SETTINGS_PORT=7979`, config copied from production), the script's `$FunnelTarget` is therefore `http://127.0.0.1:7879`, the production public listener. Staging's `GET /api/funnel` reports production's Funnel as `ours`, and `publicDoor()` on staging reasons about production. `publicPort` is still an unvalidated raw key, although ADR-002 cites it as the example of an untyped setting. A hand-set `publicPort` equal to the local port makes the public listener (started first, line 1002) take the port, and the local listener then throws at start.
- **Root-cause fix:** Resolve both ports in one place, e.g. a `ports()` export in `store.ts`. Pass the resolved values to `discord-bot.ps1` explicitly (env `SETTINGS_PORT` in `child-env.json` `app`, read by the script) and to the notify hook. Add `system.publicPort` (locked like `settingsPort`, refine `!== settingsPort`) to the schema.
- **Evidence:** Read the lines listed, `git show fba9d88:discord-bot.ps1` (same behaviour before, so pre-existing; R-2 made the allowlist explicit without it).

## SERVER-14: the cut-off check misses changes that end the caller's own session

- **Severity:** info
- **Where:** `settings-app/lib/settings/cutoff.ts:13-26`, `settings-app/lib/auth.ts:69`, `settings-app/lib/settings/schema/security.ts`
- **Problem:** The module says "One place decides" what cuts the caller off. Lowering `security.sessionTtlDays` below the age of the caller's session, or `idleTtlHours`, ends it on the next request, because `expired()` also checks `created`. These leaves are `medium` and absent from `cutoffText`, so neither 428 nor any warning comes first.
- **Root-cause fix:** Pass `ctx.session` into the door, and add a rule: a new TTL shorter than `now - session.created` cuts this session off.
- **Evidence:** Read `auth.ts:68-73`, `cutoff.ts`, `schema/security.ts:11-22`.

## SERVER-15: small duplications and dead branches

- **Severity:** info
- **Where:** `settings-app/server.ts:46` vs `:180`, `:226` vs `:780`, `:281-283` vs `:738-743`, `:765`, `lib/settings/service.ts:196`
- **Problem:**
  - The `restart.json` path is spelled out at line 46 because `RESTART_FILE` is declared later.
  - `confirmOf()` is re-implemented inline in PATCH.
  - The `me` object is built twice (`fullState` and `GET /api/me`).
  - "Door" means three things: `notices.Door` (url/via), `cutoff.Door` (local/viaPublic/origin) and `doorOf()` strings.
  - `GET /api/schema` sends an `ETag` that the global `Cache-Control: no-store` makes useless.
  - `risk:'critical'` (local-only) exists only on the locked `system.settingsPort`, so the `local` branch of `riskGate` is unreachable in production.
- **Root-cause fix:** Hoist `RESTART_FILE`. Use `confirmOf` in PATCH. One `meOf(ctx, infos)`. Rename the types (`NoticeDoor`, `RequestDoor`). Either honour `If-None-Match` with a cacheable policy for `/api/schema` or drop the ETag. Keep `critical` for the planned MCP settings, and note that it is unused today.
- **Evidence:** Read of the lines listed.

---

## Checked and fine

- **Middleware order** (`server.ts:570-594`): `secureHeaders` → `no-store` → Host allowlist + `makeCtx` → `bodyLimit` → routes. 421s, 404s, `onError` answers and redirects all pass back through the header middlewares (Hono compose catches per level). The `%0A` paths (GHSA-h7mg-cq63-vhpq) are covered by `http-test.ps1:57-62`. The pinned `hono` is 4.13.16 (`package.json`, installed `node_modules/hono/package.json`).
- **`bodyLimit` in 4.13.16** buffers chunked bodies itself and calls `onError` (413 JSON) before any handler, so `jsonBody`'s catch-all 400 cannot mask a 413 (read `node_modules/hono/dist/middleware/body-limit/index.js`). Bun's `maxRequestBodySize` is 2× that, as a ceiling.
- **Two listeners:** `viaPublic` comes only from the `app.fetch` env of the listener (`server.ts:1002,1005`), never from the request. The public listener answers only `Host == new URL(oauthBase()).host`. A local-key session is never authorised there (`authorized()`). Every `/auth/*` POST except logout is refused there (`server.ts:653`). `/auth/methods` hides DM login there.
- **CSRF:** `/api/*` non-GET and every `/auth/*` POST need `x-requested-with: settings-app` plus an Origin from the allowlist. Unknown `/api` paths answer 401/403 before 404. `/internal/*` instead needs `ctx.local` plus the full key (timing-safe `checkKey`). On the Funnel listener `local` is always false, and on Cloudflare `cf-*` headers make it false.
- **`/internal/shutdown`:** local plus key, then `suspendWindows()` (synchronous access.json writes) before the exit timer. `discord-bot.ps1:491-503` calls it at `$SettingsPort` with a 5 s timeout and falls back to `taskkill`.
- **`/internal/notify`:** only `online|offline` (`oneOf`). `paired` is sent only from the approve route. Online/offline are rate-limited per kind (`notifyPerHour`).
- **Notices** never carry a login token (`notices.ts`). `publicDoor()` names Funnel only while tailscale really serves this app at the saved address.
- **`riskGate`:** a downgrade (rank/cost not up) drops the option's own risk only, never the leaf's. Applied changes only (unchanged values are filtered before the gate). `confirm` is per path. `cutoff` uses the request's door (`local`/`viaPublic`/origin with https forced on the public listener).
- **Cut-off rules:** Cloudflare (`!local && !viaPublic`) for `remote.enabled→false` and `remote.emails` while on. Funnel origin compare for `remote.oauthBaseUrl`. `/api/remote/rotate` asks only Cloudflare sessions (D-12). These match the unit tests in `tests/settings/renderer.test.ts:192-208`.
- **PATCH validation:** 1-50 changes; each needs `path`, `from` and `to` (`Object.hasOwn`). Unknown, locked, duplicate and `undefined` values are refused. Validation runs against the whole document. Files are re-read just before writing, and only changed keys are written, to their own file and key. A newer `$schemaVersion` is refused for writing (`assertConfigWritable`, also in `writeConfig`).
- **R-4:** `saveUser` puts a non-owner on the DM allowlist only with `dm === true`. Approve takes `viewer|dev` only (`oneOf`, evaluated before the code lookup, so an unknown role is 400). The pending row carries the server-built confirm text.
- **R-54:** pairing approve and deny use `Object.hasOwn`. `http-test` checks `__proto__`, `constructor` and `toString`.
- **R-11:** `jsonBody` refuses a present-but-not-object body before any handler. `need()` refuses `{}` on the 9 card routes (permissions presets aside, see SERVER-2).
- **R-44:** `PUT /api/permissions` and `/api/hooks` mark a restart only when `settings.json` really changed (`botSettingsChanged`).
- **R-47:** `notifyEffective.online/offline` require the notify hook, matching `discord-bot.ps1:397` (offline sent only when `hooks/notify.ts` is in `settings.json`).
- **R-50:** `stateVersion` stamps config, access, roles, bot settings and restart.json, and is cheap (stat only).
- **Static files:** `public/js/**/*.js` are listed once at start. A request path is never joined onto the folder, and `/auth/link` GET serves the page only (the token is spent by POST).
- **`listen.ts` `/active` handling:** only owners or people allowed in that channel; history is never acted on (first poll sets the cursor). `dmPolicy=disabled` stops it.
- **`logs.ts` `pruneAuditLogs`:** only `audit-YYYY-MM-DD.jsonl` names are touched; 0 keeps everything. `security.*` limits are tighten-only by schema max.
- **`discord.ts`:** SAFE refuses every non-GET Discord call in one place. `sendDM` in SAFE only logs.
- **Unit and CI suites:** `bun test ./tests/settings/` 263/263 and `scripts\ci\checks.ps1` 6/6 at HEAD.
