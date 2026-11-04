# v0.5 delta review B: settings

Scope: `settings-app/lib/settings/**`, `settings-app/lib/store.ts` (except `validWorkspaceDir`), every constant that moved into the schema, migration safety on the real v5 file, concurrent writers, `tests/settings/*.test.ts`.
Base: audit snapshot `fba9d88` → HEAD `bf4a968` plus the uncommitted working tree.
Not reviewed (another workflow owns them): `hooks/guard.ts`, `tests/guard-test.ts`, `tests/workspace-vectors.json`, `tests/settings/workspace.test.ts`, the workspace folder rule.

How it was checked: `git diff fba9d88 HEAD`, Graphify `explain` for callers, ranged reads, and probe scripts that load the real modules against a throwaway `SETTINGS_ROOT`/`DISCORD_STATE_DIR` with `SETTINGS_SAFE=1`. The probes live in the session scratchpad (`probe/probe1.ts` to `probe5.ts`) and never touch the real files. For the real `bot.config.json` I printed only key paths and types, never values. Nothing was started, stopped or sent.

Suites as measured: `bun test ./tests/settings/` 263 pass / 0 fail. `scripts\ci\checks.ps1` 6/6 PASS (guard 126/126 inside it).

Summary

| id | sev | one line |
|---|---|---|
| SETTINGS-1 | medium | Two read paths for the same keys: the page shows the schema-repaired value, while the plugin, tunnel and server use the raw file value |
| SETTINGS-2 | medium | Hand-edited `triggers.keywords`/`custom` of the wrong type crash the app at start (`applyTriggers` at top level) |
| SETTINGS-3 | medium | An invalid stored value can't be repaired: reset and "save the default" do nothing, and other saves "succeed" while the file stays invalid |
| SETTINGS-4 | medium | The cross-field repair drops the whole `security` section, which loosens tighten-only limits (session TTL, rate limits) to their maximums |
| SETTINGS-5 | medium | An out-of-range `logs.auditRetentionDays` falls back to 90, and the prune deletes audit files the owner wanted kept, with no undo |
| SETTINGS-6 | low | A config from a newer app crashes the app at start (`migrateChannelModes` → `writeConfig` 409) instead of opening it read-only |
| SETTINGS-7 | low | With an unparseable config, every `settings()` call blocks the event loop about 160 ms and logs an error, because the failure isn't remembered |
| SETTINGS-8 | low | Legacy `readConfig()`→`writeConfig()` writers write the `notify`/`triggers` defaults into the file, so "unset = follows the default" breaks |
| SETTINGS-9 | low | The notify hook now pulls zod and the settings service in through `store.ts`/`discord.ts`, so its "app is down" fallback needs `node_modules` |
| SETTINGS-10 | low | Leftovers of the gate/R-11 edits: dead `gate:false` option with false comments, unreachable `?? null` reset branches, unused legacy routes without the `from` check |
| SETTINGS-11 | low | Labels and docs don't match behaviour: a hard-coded "6/hr", a "per workspace" scope badge on global keys, a delete warning when retention goes up, outdated VERSIONS/PROGRESS |
| SETTINGS-12 | low | Lowering `security.sessionTtlDays` ends the caller's own session (and every owner's) with no cut-off confirmation |
| SETTINGS-13 | info | Migration edge cases: v5 overwrites an existing `current` profile, and a low inferred version makes v3 overwrite existing triggers |
| SETTINGS-14 | low | Tests pass while SETTINGS-1..7 exist. Some tests check less than their names say, or lock in the faulty behaviour |

---

## SETTINGS-1: two read paths for the same keys (page and runtime disagree)

- **Severity:** medium
- **Where:** `settings-app/lib/store.ts:122-126` (`modeDefaults`), `store.ts:181-182` (`remoteEmails`), `store.ts:201-215` (`workspaceProfiles`), `store.ts:253-265` (`triggerPatterns`/`applyTriggers` read `readConfig().triggers`), `settings-app/server.ts:100-104` (`oauthBase()` reads the raw `oauthBaseUrl`), `server.ts:287,314,328,340` (`fullState`), `server.ts:749,947,1007` (`readConfig().remoteAccess`), `settings-app/public/js/forms/render.js:70` (notice text)
- **Problem:** S1 made `settings()` the validated reader of schema keys. In `parseRepaired`, an invalid leaf falls back to its default and is reported. But every consumer that predates S1 still reads `readConfig()`/raw JSON, each with its own partial rule:
  - `triggerPatterns` filters per item and enforces only `>=2` chars and `badPattern`. It does not enforce the schema's max 10 items, max 80 chars or uniqueness.
  - `remoteEmails()` filters per address.
  - `oauthBase()` accepts any https origin, including `*.trycloudflare.com`, which the schema refuses.
  - `remoteAccess` is used truthy.
  - `modeDefaults()` re-parses the whole `listen` section and falls back as a block.
  - `workspaceProfiles()` derives the active profile from `home === workspace` and ignores `activeWorkspace`, which is the schema's `workspace.active`.

  So for one key, the settings form, the overview (`S.config`, `S.remote`, `S.workspaces`), the plugin, the tunnel and `discord-bot.ps1` can each act on a different value. The page notice "ค่าในไฟล์ไม่ถูกต้อง แอปใช้ค่าเริ่มต้นแทน" ("the file's value is invalid, the app uses the default") is false for all of these keys.
- **Scenarios (all run on a temp copy, `probe1.ts`, `probe2.ts`, `probe5.ts`):**
  - `triggers.keywords: ["deploy","x"]`: the form shows `[]`, the plugin gets `["deploy"]`.
  - 40 keywords plus a 500-character custom literal: the form shows 0/0, the plugin gets 41 patterns, the longest 500 characters. That breaks the cost limits R-14/E-2 were meant to hold.
  - `remoteAccess: "yes"`: the form shows Cloudflare off, while `server.ts:1007` starts the tunnel and `/api/status` reports `"yes"`.
  - `oauthBaseUrl: "https://abc-def.trycloudflare.com"`: the form shows empty, but `hostAllowed`/`mutationAllowed`/OAuth all use it.
  - `remoteEmails: ["owner@example.com","bad"]`: the form shows `[]` (the gate looks off), while the tunnel and ps1 use the valid address.
  - `listen: {pollSeconds:1, activeDefault:30, activeMax:60}`: `settings().listen` gives 30/60, but `modeDefaults()` gives 15/120, so new channels don't get the defaults the page shows.
  - `workspace: "bot/x"` with `activeWorkspace: "coordinator"`: `GET /api/settings` says active=coordinator, the Workspace card says `current`.
  - `model: "gpt-5"`: the form shows Sonnet, the overview chip shows `gpt-5`, and ps1 refuses to start the bot (`discord-bot.ps1:356`).
- **Root-cause fix:** make `settings()` the only reader of schema-managed keys inside the app.
  - `applyTriggers()` and `fullState` use `settings().triggers`. That fails closed exactly as the page shows, and the 10×80 limits come with it.
  - `oauthBase()` becomes `settings().remote.oauthBaseUrl || null`.
  - `remote.enabled`, `remote.emails` and `notify` come from `settings()` everywhere.
  - `modeDefaults()` reads `settings().listen`. Move it, with `channelModeOf`/`migrateChannelModes`, into a module that may import `service.ts` to break the cycle that forced the copy.
  - `workspaceProfiles` either uses `activeWorkspace` and flags a mismatch with `workspace`, or `workspace.active` leaves the schema until W2.

  For keys an outside program reads raw (ps1: `legacy`; the plugin: `store:'access'`), the notice must say what really happens instead of "the app uses the default". For example "บอตจะเปิดไม่ได้จนกว่าจะแก้" ("the bot can't start until this is fixed") or "plugin ยังใช้ค่าในไฟล์" ("the plugin still uses the file's value"), chosen from the leaf meta.
- **Evidence:** probe output:
  - `settings().triggers.keywords [] plugin patterns ["deploy"]`
  - `plugin gets 41 patterns, longest 500 | page shows keywords 0 custom 0`
  - `settings().remote.enabled false readConfig().remoteAccess truthy true`
  - `settings().remote.oauthBaseUrl "" raw https://abc-def.trycloudflare.com`
  - `settings().remote.emails [] remoteEmails() ["owner@example.com"]`
  - `settings().listen {"pollSeconds":3,"activeDefault":30,"activeMax":60} modeDefaults() {"mode":"mention","activeDefault":15,"activeMax":120}`
  - `settings().workspace.active coordinator | workspaceProfiles().active current`

  Graphify `explain readConfig` lists 17 callers, including `applyTriggers`, `modeDefaults`, `notifyOwners`, `fullState` and `hooks/notify.ts`.

## SETTINGS-2: a wrong-typed trigger value in the file stops the app from starting

- **Severity:** medium
- **Where:** `store.ts:164` (`triggers: { ...d.triggers, ...(raw.triggers ?? {}) }`, no type check), `store.ts:253-256` (`t.keywords.map`, `t.custom.filter`), `server.ts:44` (`applyTriggers()` at module top level, no try), `server.ts:314` (`GET /api/state`)
- **Problem:** `readConfig()` merges the raw `triggers` object over the defaults without checking types. `triggerPatterns` then calls `.map`/`.filter` on whatever is there. A string or `null` throws a TypeError at the top level of `server.ts`, so the settings app (and with it remote access and the bot controls) does not start. Every `GET /api/state` would also 500. The S1/R-14 note in `store.ts:251-252` and VERSIONS.md:78 ("hand-typed values that break the rules are not sent to the plugin") cover bad patterns, but not wrong types. This existed before S1 too (the old code did `t.keywords.map(escapeRe)`), so the R-14 change claimed to cover hand-written values without closing it.
- **Scenario:** the owner hand-edits `"keywords": "นาย"` (a string instead of a list) or `"keywords": null`, then restarts. The app exits at start.
- **Root-cause fix:** same as SETTINGS-1. Build the plugin's patterns from `settings().triggers`, which is schema-validated: a wrong type becomes the default `[]` and is reported. `readConfig()` should not hand typed-looking `triggers`/`notify` objects to callers at all.
- **Evidence:** `probe1.ts`:
  - `applyTriggers with keywords as string THROWS t.keywords.map is not a function`
  - `applyTriggers with keywords null THROWS null is not an object (evaluating 't.keywords.map')`

  `server.ts:38-46` run unguarded at import.

## SETTINGS-3: an invalid stored value can't be repaired, and saves can be silently invisible

- **Severity:** medium
- **Where:** `settings-app/lib/settings/service.ts:150-164` (`next` is built from the repaired `cur.input`, and the no-op filter compares repaired `from` with `to`), `public/js/forms/render.js:70-74` (reset hidden when `isDefault`)
- **Problem:**
  1. `applied` drops every change whose parsed `to` equals `getAt(cur.values, path)`. For a key whose stored value is invalid, `cur.values` already holds the default. So `{to: null}` or `{to: <default>}` is filtered out as "no change", nothing is written, and the bad value stays in the file forever. The page hides the reset button because the shown value equals the default.
  2. Validation runs on the repaired document, not on what will be on disk. A save into a section that the cross-field repair dropped passes validation and is written. But the file stays invalid, so the next read drops the section again: the API answers `applied: [3→5]` and returns `pollSeconds: 3`.
- **Scenarios:**
  - `model: "gpt-5"` in the file: the page shows Sonnet with a notice, and ps1 refuses to start the bot. The owner clicks Sonnet: "ไม่มีค่าที่เปลี่ยน" ("nothing changed"). `PATCH {to:null}` returns `[]` too, and the file still says `gpt-5`.
  - `listen: {pollSeconds:10, activeMax:10}`: the owner saves pollSeconds 5. It is written, the toast says saved, and the field snaps back to 3.
- **Root-cause fix:** in `applyChanges`:
  - Compute the no-op test against the raw stored value (`getAt(fresh[store], at)`), and treat a path in `cur.invalid` or an explicit key with `to:null` as changed.
  - Validate the document the write will produce: rebuild `inputOf` from `fresh` with the changes applied. Refuse with 400 when the section it touches would still be invalid, and list the stored invalid fields so the owner fixes them in the same save.

  On the page, show the reset button when `invalidOf(path)` is set.
- **Evidence:** `probe1.ts`:
  - `shown model sonnet invalid ["bot.model"]`, `PATCH to:null => []`, `PATCH to:sonnet => []`, `file model after both: gpt-5`

  `probe5.ts`:
  - `applied [["listen.pollSeconds",3,5]]`, `file listen {"pollSeconds":5,"activeMax":10}`, `shown after "successful" save {"pollSeconds":3,...} invalid ["listen.pollSeconds","listen.activeMax"]`

## SETTINGS-4: the cross-field repair loosens tighten-only security limits

- **Severity:** medium
- **Where:** `service.ts:51-59` (section drop), `settings-app/lib/settings/schema/security.ts:32-34` (`idleTtlHours <= sessionTtlDays*24`), `tests/settings/service.test.ts:48-53` (locks in the behaviour)
- **Problem:** when a cross-field rule points at a leaf that is still on its default, `parseRepaired` deletes every explicit leaf whose path starts with the section prefix. In `security` that includes all of `rateLimits.*`. Hand-setting only `sessionTtlDays: 1` (the default idle of 72 h exceeds 24 h) therefore makes the app run with a 7-day session, and with every rate limit the owner lowered back at its maximum. The notices also land on the wrong fields: the rule's text appears under "ลอง key ของเครื่อง ต่อ IP" ("local key attempts per IP"). An unrelated type error in `idleTtlHours` cascades the same way. The schema promises tighten-only ("can make them stricter but never looser"), and the repair breaks that in the security group.
- **Scenario:** the owner edits the file to `security: {sessionTtlDays: 1, rateLimits: {dmPerIp: 1, keyPerIp: 2}}`. The effective values become 7 days, 72 h, dmPerIp 5 and keyPerIp 20.
- **Root-cause fix:** don't express "idle cannot exceed the session" as a rule that invalidates input. Apply it at use: `idle = min(idleTtlHours, sessionTtlDays*24)` in `lib/auth.ts`, and drop the `superRefine`. More generally, a repair must never drop leaves the rule doesn't name, and for `tightenOnly` leaves it must pick the stricter value, not the default. The listen rule can stay at use as well: `activeDefault = min(activeDefault, activeMax)`.
- **Evidence:** `probe1.ts` P2: `security now {"sessionTtlDays":7,...,"rateLimits":{...,"keyPerIp":20,"dmPerIp":5,...}} invalid [{"path":"security.sessionTtlDays",...},{"path":"security.rateLimits.keyPerIp","message":"เวลาออกจากระบบเมื่อไม่ได้ใช้ต้องไม่เกินอายุ session สูงสุด"},...]`. `probe2.ts` Q8: an `idleTtlHours: "x"` type error also reverted `sessionTtlDays` 1 → 7.

## SETTINGS-5: an invalid audit retention value deletes audit logs

- **Severity:** medium
- **Where:** `server.ts:195-199` (`pruneAudit` uses `settings().logs.auditRetentionDays`), `server.ts:1009-1010` (at start and daily), `service.ts:36-64,85-86` (invalid → default; failed read with no cache → `defaults()`), `settings-app/lib/settings/schema/logs.ts:10-11` (0 or 7-365)
- **Problem:** the one destructive consumer of a setting gets the repaired value. An owner who writes a longer retention than the schema allows (`730`, or `"365"` as a string) gets the default of 90. The next start (or the daily timer) then deletes every `audit-*.jsonl` older than 90 days, with no undo. The same happens whenever `parseRepaired` gives up ("ใช้ค่าเริ่มต้นทั้งหมด", "all defaults in use"), or when `load()` fails with no cache.
- **Scenario:** `logs: {auditRetentionDays: 730}`, with an audit file from 200 days ago. After the restart the file is gone. The page only shows an "invalid value" notice afterwards.
- **Root-cause fix:** destructive actions must not run on repaired values. `pruneAudit` skips (and logs) when `readSettings().invalid` names `logs.auditRetentionDays` or the read was degraded: add a `degraded` flag to `Read` for the all-defaults and no-cache paths.
- **Evidence:** `probe2.ts` Q2: `owner wrote 730, settings() gives 90 invalid ["logs.auditRetentionDays"]` → `pruneAuditLogs(settings value) removed ["audit-2026-04-18.jsonl"]` (temp `logs/`).

## SETTINGS-6: a config from a newer app crashes the app at start

- **Severity:** low
- **Where:** `server.ts:38-39`, `store.ts:296-302` (`migrateChannelModes` → `writeConfig`), `store.ts:172-177`, `meta.ts:6-8` ("it is read, never written"), VERSIONS.md:53 ("read-only for every writer")
- **Problem:** `runMigrations()` handles a newer file correctly: it logs and leaves it alone. The next start-up step, `migrateChannelModes()`, writes the config whenever a group in `access.json` has no channel mode. `assertConfigWritable` then throws `HttpError(409)` at module top level, and the app exits. The read-only mode exists for exactly this case (running an older checkout against a newer file), and it gets a crash instead.
- **Scenario:** after a future v6 wrote the file, the owner runs this version (for example `git checkout v0.5.0`, as VERSIONS.md suggests), and the plugin's `/discord:access` has added a group. The settings app won't start.
- **Root-cause fix:** start-up writers honour the read-only state. `migrateChannelModes` (and any later start-up writer) checks `Number(raw.$schemaVersion) > SCHEMA_VERSION` and skips with a log line, or the start-up sequence runs the config writers only when `runMigrations().newer` is false. Add a test that runs the start-up steps on a v6 fixture.
- **Evidence:** `probe2.ts` Q1: `runMigrations => {"from":6,"steps":[],"newer":true}`, then `migrateChannelModes THROWS 409 bot.config.json มาจากแอปเวอร์ชันใหม่กว่า ...`

## SETTINGS-7: a broken config file stalls the event loop on every settings() call

- **Severity:** low
- **Where:** `service.ts:75-88` (on error: return the old cache but keep the old stamp), `store.ts:42-52` (`readJson` retries with `Atomics.wait` 50+100 ms), `lib/auth.ts:12-14,69` (two `settings()` calls for each session check), `lib/listen.ts:173`
- **Problem:** when `bot.config.json` doesn't parse, each `settings()` call sees a new stamp, re-reads, blocks about 150 ms in `readJson`'s retries, logs `settings: ...` and returns the old values. The failure isn't remembered by stamp, so every request (2 calls for each session checked), the 3 s listen poll and every timer pay it again. Before S1 these constants were in memory. Only the `readConfig()` paths paid this cost.
- **Scenario:** a trailing comma typed by hand. The app stalls for seconds per request, and the log fills with one line per call.
- **Root-cause fix:** in `load()`, on error store `cache = { stamp, read: cache?.read ?? fallback }` so an unchanged broken file costs one stat. Log once per stamp. Reads for the cache should not use the blocking retry: keep the retry for writers.
- **Evidence:** `probe3.ts`: `10 settings() calls with a broken file took 1599 ms`, with one error line per call.

## SETTINGS-8: legacy writers write defaults into the file

- **Severity:** low
- **Where:** `store.ts:154-168` (`readConfig` returns `triggers`/`notify` merged with the defaults), `store.ts:177`, callers `server.ts:364-370,391-394,420,437-438,469-471`, `store.ts:296-302`
- **Problem:** `saveChannel`, `saveUser`, `deleteUser`, `approvePairing`, `forgetChannel` and `migrateChannelModes` all do `readConfig()` → mutate → `writeConfig()`. That persists the merged view, so every `triggers.*` and `notify.*` key becomes explicit. That breaks the service contract that `to:null` removes a key "so a later default change applies" (`service.test.ts:71`), and the page's "explicit" state flips without any settings edit.
- **Scenario:** a config without `notify`. The owner saves a channel, and `notify.online/offline/url` plus `triggers.*` are now written into the file.
- **Root-cause fix:** writers update the raw file. Add an `updateConfig(mutate)` that reads the raw JSON, applies only the caller's change and writes it (with `assertConfigWritable`), and route the legacy writers through it. `readConfig()` stays a read-only view.
- **Evidence:** `probe1.ts` P6: explicit before `[]`, after `writeConfig(readConfig())` `["triggers.slash","triggers.bang","triggers.keywords","triggers.custom","notify.online","notify.offline","notify.url"]`.

## SETTINGS-9: the notify hook now depends on zod and the settings service

- **Severity:** low
- **Where:** `settings-app/hooks/notify.ts:8-9`, `store.ts:6-10` (new imports of `./settings/leaves` → `./schema` → `zod`), `lib/discord.ts:5` (new import of `./settings/service`)
- **Problem:** at `fba9d88`, `store.ts` and `discord.ts` imported only node built-ins. Now the SessionStart/stop notify hook loads the whole schema, zod (sets the Thai locale) and the settings service, and reads both files through it. The hook's fallback exists for the case where the app is unreachable. One way that happens is a missing or half-installed `settings-app/node_modules` (R-43: `bun install` at boot). In that case the hook can't import `zod`, and neither path sends the DM.
- **Scenario:** after a lockfile change, the boot install fails or races. The app is down, and the bot's "online" notice never arrives.
- **Root-cause fix:** keep the hooks off the schema graph. `discord.ts` takes its timeout as a parameter (default 15 s, which the server passes from `settings()`), and `store.ts` path constants and `readJson` move into a dependency-free module that both `store.ts` and the hooks import.
- **Evidence:** the imports above. Compare `git show fba9d88:settings-app/lib/discord.ts` (imports only `node:fs` and `./store`).

## SETTINGS-10: leftovers of the gate and R-11 edits

- **Severity:** low
- **Where:**
  - `service.ts:119`: `gate` "the old endpoints confirm in the page instead". It is only ever `true` in production (`server.ts:232,781`) and `false` only in tests (`service.test.ts:135-136`, "risk gate off (the old endpoints confirm in the page) still saves").
  - `server.ts:512-518`: "A field the card leaves out goes back to its default (null)". `need(body, ROUTE_FIELDS.delivery)` (R-11) now refuses any body that leaves a field out, so the `?? null` branches are unreachable.
  - `server.ts:786-955`: `PUT config/dm-policy/triggers/delivery/oauth/remote-emails/notify` are no longer called by the page (`public/js` makes no such calls). They run with `checkFrom:false`, so these routes can overwrite another owner's change silently.
- **Problem:** three authors left three contradictory descriptions of one save path. Dead options and branches invite the next edit to rely on behaviour that no longer exists.
- **Root-cause fix:** remove `gate` (always on), its tests and its comments. Remove the `?? null` branches and the comment. Either delete the legacy settings routes (port `tests/*.ps1` to `PATCH /api/settings`) or make them send `from` (`checkFrom:true`).
- **Evidence:** `grep "gate:"` (production only `gate: true`). `grep "api('PUT'\|api('PATCH'" public/js` (only PATCH settings, channels, users, permissions, hooks, funnel, autostart).

## SETTINGS-11: labels and docs don't match behaviour

- **Severity:** low
- **Where:**
  - `settings-app/lib/settings/schema/notify.ts:7,11,15` and `remote.ts:24`: "ไม่เกิน 6 ครั้ง/ชม." ("at most 6 per hour") is hard-coded, but `security.rateLimits.notifyPerHour`/`notifyUrlPerHour` are now settings (they can be 1-6). Same in `public/js/pages/access.js:111`.
  - `settings-app/lib/settings/schema/bot.ts:19,29,38,47`: `scope: 'workspace'`, shown as the badge "ต่อ workspace" ("per workspace"), but the values are single global top-level keys (profiles' model/effort are "(ยังไม่ใช้)", "not used yet").
  - `logs.ts:13-14`: risk `high` always asks, with "ไฟล์ ... จะถูกลบทันที" ("files will be deleted immediately"), even when retention goes up or to 0, which deletes nothing.
  - `security.ts:19-21`: lowering `loginLinkMinutes` doesn't shorten links already sent (`auth.ts:138` sets the expiry at creation), unlike the session TTL note.
  - VERSIONS.md:54: invalid values fall back "ทีละค่า" ("one value at a time"), but the cross-field repair drops whole sections (SETTINGS-4).
  - VERSIONS.md:53: "อ่านอย่างเดียวทุกทางที่เขียน" ("read-only on every write path"), see SETTINGS-6.
  - VERSIONS.md:56: the legacy endpoints "ไม่ถามยืนยันซ้ำ" ("don't ask for confirmation again"), but S2 now gates them.
  - VERSIONS.md:58: "ค่าเริ่มต้นแหล่งเดียว" ("one source for defaults"): true for defaults, not for validation (SETTINGS-1).
  - PROGRESS.md:20: S2 is "ถัดไป" ("next") although `28f3de5` and `bf4a968` are committed.
- **Problem:** the owner decides from these texts. Several now describe the previous author's design.
- **Root-cause fix:**
  - Have `/api/schema` fill numbers that come from other settings, or word the descriptions as "ตามค่า rate limit ในหน้าระบบ" ("per the rate limit on the System page").
  - Set the `bot.*` scope to `app` until W2 ships per-workspace values.
  - Give `auditRetentionDays` a rank so it confirms only when retention decreases.
  - Fix the four VERSIONS lines and the PROGRESS row in the S2 docs commit.
- **Evidence:** the lines listed. `auth.ts:138` `expires: Date.now() + linkMinutes() * 60_000`.

## SETTINGS-12: lowering the session lifetime cuts off the caller without a cut-off confirmation

- **Severity:** low
- **Where:** `lib/auth.ts:69` (`now - s.created > sessionTtl()`, applies to existing sessions), `settings-app/lib/settings/cutoff.ts:13-26` (handles only `remote.*`), `security.ts:11-14` (risk `medium`, no confirm)
- **Problem:** S1 made a lower `sessionTtlDays` end existing sessions too. An owner whose session is older than the new value is logged out by their own save, and so is every other owner, with no confirmation. `cutoff.ts` claims to decide "which saved change would cut off the connection the request itself came through", but it knows nothing about session age.
- **Scenario:** an owner logged in 3 days ago through Cloudflare sets 2 days. The request succeeds, the next poll returns 401, and they have to request a DM link again.
- **Root-cause fix:** pass the session's `created` in `Door`, and return a cut-off text from `cutoffText` when `security.sessionTtlDays` drops below its age. Or make the setting `high` with a confirmation that says every session older than N days ends now.
- **Evidence:** code read: `auth.ts:69`, `cutoff.ts`, the risk in `security.ts:13`.

## SETTINGS-13: migration edge cases that can lose an owner's data

- **Severity:** info. The real file is already v5, so this only matters for other installs.
- **Where:** `settings-app/lib/settings/migrations.ts:66-70`, `migrations.ts:46-49`, `migrations.ts:23-29`
- **Problem:**
  1. When `workspaces.coordinator` exists with another home, v5 picks the id `current` and assigns it without checking, overwriting a hand-written `current` profile.
  2. v3 replaces `triggers` unconditionally. If the version is inferred low (no integer `$schemaVersion` and a non-array `owners`), the v1→v5 chain runs over a newer file, and v3 wipes the owner's keywords and slash flag. It then copies `mentionPatterns` (which already include escaped keywords) into `custom`. A backup is written first, so nothing is unrecoverable.
- **Root-cause fix:** pick an unused id (`current`, `current-2`, ...). In v3, keep `raw.triggers` when it is an object. In `inferVersion`, don't infer v1 when keys from later layouts (`triggers`, `channelModes`, `workspaces`) are present.
- **Evidence:** `probe2.ts` Q3: `{"coordinator":{"label":"C","home":"bot/a"},"current":{"label":"Coordinator",...,"home":"bot"}}` (the `Mine` profile is gone). Q4: `from 1 triggers {"slash":false,"bang":false,"keywords":[],...}`.

## SETTINGS-14: tests that pass while the bugs above exist

- **Severity:** low
- **Where:** `tests/settings/*.test.ts`
- **Problem:**
  - `service.test.ts:48-53` locks in the section drop (SETTINGS-4) as intended behaviour.
  - `service.test.ts:135-136` tests a dead production path under a false title.
  - `migrations.test.ts:81-88` ("every fixture ends as a valid v5 document for the schema") parses only `Root.shape.workspace`. The full documents are valid today (`probe4.ts`), but the test wouldn't notice if they weren't.
  - `schema.test.ts:138-141` checks bad patterns, but not wrong types or the 10/80 limits on the plugin path.
  - No test covers:
    - resetting or saving the default over an invalid stored value (SETTINGS-3)
    - a save into a section that stays invalid
    - an invalid `auditRetentionDays` before pruning
    - the start-up steps on a newer file
    - a broken file's cost
    - page versus plugin values for one key (SETTINGS-1)
- **Root-cause fix:** add these as service-level tests on the temp copy (the probes in this review are ready-made fixtures). Change the `listen` section-drop test to assert the at-use clamp from SETTINGS-4. Make the migration test parse the full document through `readSettings()` and assert `invalid` is empty.
- **Evidence:** `bun test ./tests/settings/` 263/263 pass with all of the above reproducible.

---

## Checked and fine

- **Every constant that moved into the schema is read from `settings()` at use, with the old default** (compared with `git show fba9d88`):
  - session 7 d, idle 72 h, DM link 15 min: `auth.ts:12-15,69,79,138`
  - 7 rate limits, 20/30/20/5/3/6/6: `server.ts:127,149,162,611,628,662,674,682,688`
  - status cache 8 s: `server.ts:172`
  - script timeout 60 s: `script.ts:35`
  - Discord timeout 15 s, user cache 10 min, channel cache 60 s: `discord.ts:26,52,71`
  - `/active` poll 3 s: `listen.ts:173`

  No leftover `SESSION_TTL`/`IDLE_TTL`/`LINK_TTL`/`POLL_MS`/`TIMEOUT_MS`/`MODE_DEFAULTS` anywhere. The "defaults are exactly the values the app used before" test holds.
- `CONFIG_DEFAULTS` (derived from `legacy` leaves) equals the old object. The ps1 fixed lists for model/effort/permissionMode/sessionName (`discord-bot.ps1:353-358`) equal the schema enums and the `SESSION_NAME` regex. `EMAIL_RE` has one TS source, and ps1 uses the identical pattern (`discord-bot.ps1:558`).
- **Restart labels against the real consumers:**
  - `bot.*` → `markRestartNeeded`
  - `autoStartBot` is read by ps1 `boot` (`discord-bot.ps1:680`)
  - `access.*`/`delivery.*`: the plugin re-reads `access.json` per message (plugin 0.0.4 `server.ts:191-192`, not static mode)
  - `triggers` → `applyTriggers` in `afterChange`
  - `remote.enabled`/`emails` → tunnel start/stop/rotate with effects
  - `oauthBaseUrl` is read live by `hostAllowed`
  - `settingsPort` is locked

  The page's restart messages follow `restart` + `effects` (R-44/R-45).
- **Risk gate:**
  - legacy routes now use `gate:true` (R-48/E-15 fixed)
  - downgrades skip the option's confirmation (D-14)
  - `critical` is local-only even with the gate off
  - a cut-off needs confirmation whatever the risk
  - cut-off texts fire only for the door used (R-12, `renderer.test.ts` cases)
- **Real v5 file:** I read key paths and types only. `$schemaVersion` 5 (integer), `workspaces.coordinator.{label,home,template}`, `activeWorkspace`, all 16 legacy keys present, and no `listen/security/system/logs` sections, so defaults apply. `runMigrations` returns before reading any other file.
- **Migration fixtures:** v1-v4 all reach a v5 document with no invalid leaf (`probe4.ts`), with a backup before the write. A newer file isn't written by the runner. Idempotent. Unknown keys are kept. R-15/E-4 is fixed in both places through `savedListenWindows()`.
- **Concurrent writers:**
  - App-internal writers are synchronous: `applyChanges` has no `await` between read and write. So two owners in the one app process can't interleave a write.
  - `PATCH` has a per-field `from` check (409).
  - `applyChanges` re-reads both files just before writing and writes only the touched stores.
  - `writeJson` uses a unique temp name (the plugin uses `access.json.tmp`) with a rename retry.
  - The remaining app↔plugin read-modify-write window is the known R-17 and hasn't regressed.
- Dotted paths refuse `__proto__`/`constructor`/`prototype` (`leaves.ts:28-49`, tested). `setAt` replaces non-object parents instead of writing through them.
- `assertConfigWritable` guards `writeConfig` and `applyChanges` (both reads), and `runMigrations` writes only when the file isn't newer. SETTINGS-6 is the one start-up exception.
- `schemaInfo()` is cached for the life of the process. `x-*` metadata survives `z.toJSONSchema` (tested). The Thai zod locale is set once in `service.ts`.
- Suites: `bun test ./tests/settings/` 263/263, `scripts\ci\checks.ps1` 6/6 (guard 126/126).
