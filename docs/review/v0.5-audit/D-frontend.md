# ANGLE D — Settings web app front end (v0.5 audit)

Reviewer: deep review, read-only. Sources are the frozen snapshot of commit `fba9d88` at
`scratchpad/audit-head/` (the coordinator asked for it because `server.ts` is being rewritten in
the live tree). `public/app.js`, `index.html` and `app.css` in the snapshot are byte-identical to
the live tree apart from CRLF (`diff --strip-trailing-cr`). **Every `file:line` cites the snapshot**
(`settings-app/server.ts` there is 840 lines, not the live 884).

Method: Graphify symbol map of `app.js` (PAGES / MOUNTS / ACTIONS / CHANGES and the route each one
calls), then a full ranged read of `app.js`, `index.html`, `app.css`, the `fullState` builder and every
route the UI calls in `server.ts`, plus `lib/store.ts`, `lib/listen.ts`, `lib/script.ts`,
`lib/tunnel.ts`, `hooks/notify.ts`, `bot/CLAUDE.md` and the funnel/stop parts of `discord-bot.ps1`.
Plugin behaviour comes from `docs/research/settings-catalogue.md` (A2–A4). Model prices come from
the `claude-api` skill price table (cached 2026-10-06). Nothing was run, no app or API was touched,
nothing was sent to Discord.

Not re-reported (known, still present): GAPS UI-1 (unsaved cards lost on save), GAPS UI-2 (two owners,
no ETag), the "online" DM link that points at Cloudflare (HANDOFF §4), and the dmPolicy `disabled`
wording (GAPS security-2 / catalogue B5.9). The `disabled` wording is still in the text table at
the end because the brief asks for every wrong text.

## Summary

| ID | Sev | State | Title |
|----|-----|-------|-------|
| D-1 | HIGH | CONFIRMED | Approving a pairing quietly makes the person a tool-approver (and a `dev`); the confirm says only "can DM" |
| D-2 | MEDIUM | CONFIRMED | New users default to DM on, so they get approval buttons; the server also treats a missing `dm` as true |
| D-3 | MEDIUM | CONFIRMED | Saving or clearing "ที่อยู่ถาวร" from a Funnel session locks you out (421 on everything) without a cut-off confirm |
| D-4 | MEDIUM | CONFIRMED | Role, command and topic texts read like enforced limits, but they are AI-checked rules, and the commands they name don't exist yet |
| D-5 | MEDIUM | CONFIRMED | "เฉพาะคนที่เลือก: คนอื่นพิมพ์อะไร บอตก็ไม่รับ" leaves out that `fetch_messages` reads everyone's messages, and that threads are included |
| D-6 | MEDIUM | CONFIRMED | The "rule too broad" warning ignores the `ask` list and interpreter/package-manager prefixes, though the guard allows allow+ask |
| D-7 | LOW | CONFIRMED | The simulator says the app handles `/active`, but the plugin wakes Claude too when a trigger matches; the comment says it runs "before the gate" (false) |
| D-8 | LOW | CONFIRMED | The client-side `needsRestart` flag repeats server state: wrong banner, and "รีสตาร์ตเลย" on a stopped bot starts it and DMs owners |
| D-9 | LOW | CONFIRMED | Toasts and confirms promise URL rotations, DMs and channel posts that may not happen |
| D-10 | LOW | CONFIRMED | The Hooks card shows the guard as ON even when it is missing (`h.on \|\| k==='guard'`); its "turn off guard" confirm is dead code |
| D-11 | LOW | CONFIRMED | The DM-notify switches don't reflect the `notify` hook, the 6/h limit, or that a crash sends no offline DM |
| D-12 | LOW | CONFIRMED | Cut-off confirms are keyed on `!ctx.local`, so Funnel users get false "you'll be cut off" prompts (and two dialogs on rotate) |
| D-13 | LOW | CONFIRMED | Turning Funnel on while `oauthBaseUrl` holds another host leaves Funnel answering 421; the confirm names the wrong URL |
| D-14 | LOW | CONFIRMED | The cost confirm fires on downgrades (fable→opus, max→xhigh); "Haiku ~1/20" holds only up to 100K context |
| D-15 | LOW | CONFIRMED | Network and non-JSON errors show raw English or "(421)"; confirm-link turns every failure into "expired" and drops a still-valid token |
| D-16 | LOW | CONFIRMED | Only status/remote are polled: new pairing requests never appear without reload; poll or theme re-render wipes typed inputs |
| D-17 | LOW | CONFIRMED | `input[type=url]` (#oauth-base) is unstyled; mobile issues: iOS zoom on 14px inputs, `100vh` dialogs, the hidden nav is still focusable |
| D-18 | LOW | CONFIRMED | Accessibility basics: unnamed radiogroups, inputs labelled only by placeholder, dialogs without a name, error toasts not assertive |
| D-19 | LOW | CONFIRMED | Workspace card: an invalid `workspace` shows as the active row while the bot can't start; per-profile model/effort look applied |
| D-20 | LOW | CONFIRMED (by reading) | Server aside: `approve`/`deny` with code `__proto__` passes the existence check and writes `null` into `allowFrom` |
| D-21 | INFO | — | CSP hardening: `style-src 'unsafe-inline'`, no `object-src 'none'`, no Trusted Types |

Counts: **HIGH 1 · MEDIUM 5 · LOW 14 · INFO 1**. No XSS found (see "Checked and fine").

---

## D-1 — HIGH — CONFIRMED — Approving a pairing grants approval rights without saying so

- **Where:** `app.js:883` (confirm text), `app.js:527-529` (pending row, `data-name`), `server.ts:371-386` (`approvePairing`: allowlists the person, `role: 'dev'` at :384)
- **What:** Pairing puts the sender into `access.json allowFrom`. The plugin sends its Allow/Deny permission buttons to **everyone** in `allowFrom` (catalogue A2 `allowFrom`, A3; issue #6535). So "approve" means "this person can approve the bot's tool calls on the owner's PC" (in `manual`/`auto` mode), and also gives them the `dev` role. The confirm says only `ให้ X (รหัส …) คุยกับบอตทาง DM ได้`. It also shows only the display name (`p.name || p.senderId`). Display names are not unique, and the requester chooses theirs.
- **Scenario:** The DM policy is `pairing` in production today (HANDOFF §4). A server member sets their display name to "Pond", DMs the bot, and the owner, expecting Pond, approves "Pond (รหัส 3fa9c2)". The code check doesn't help, because the hint asks the owner to compare against "the bot's reply in that person's chat", which the owner can't see. From then on, every permission prompt also reaches the stranger, and one click lets the bot use tools (bounded by the guard). The danger warning only appears afterwards, on the overview page.
- **Root-cause fix:** Treat approval as the consent point for approver rights.
  1. The confirm text says it plainly, built from server facts: `permissionMode`, the default role, and that buttons go to everyone with DM.
  2. Show `senderId` and `@username` next to the display name, in the dialog as well as the row.
  3. Rewrite the pending hint so the requester tells the owner the code out of band.
  4. Let the owner choose the role at approval time, defaulting to `viewer`.
  5. When `permissionMode !== 'dontAsk'`, use a `danger` confirm.
- **Test idea:** Extract `confirmText(pending, state)` into a pure function and unit-test that it contains the approver sentence and the ID. Add a local-api test that approve returns the role it assigned.

## D-2 — MEDIUM — CONFIRMED — New users default to DM (approver) on

- **Where:** `app.js:697` (`{ role: 'dev', dm: true, … }`), `app.js:709`, `server.ts:321` (`body.dm !== false`)
- **What:** In the "เพิ่มผู้ใช้" modal the DM switch starts ON, so saving a teammate as `dev` makes them an approver by default. The hint right under it warns "เปิดให้เฉพาะคนที่ไว้ใจเท่า owner", and the role-change handler (`app.js:1135-1136`) already turns DM off when leaving `owner` for exactly this reason. The new-user default contradicts both. The server also treats any client that omits `dm` as granting it.
- **Scenario:** The owner adds a dev only so they can use one channel. They don't touch the DM switch, and the dev now receives Allow buttons.
- **Root-cause fix:** Make `dm: false` the default for non-owners in both places: `app.js:697`, and `server.ts:321` → `role === 'owner' || body.dm === true`.
- **Test idea:** A local-api test: `PUT users/:id {role:'dev'}` without `dm` leaves the user out of `allowFrom`.

## D-3 — MEDIUM — CONFIRMED — Saving "ที่อยู่ถาวร" from Funnel cuts off the current session

- **Where:** `app.js:612-613`, `app.js:1046-1050`; `server.ts:709-722` (no `needsConfirm`), `server.ts:798-799` (the public listener answers only `Host === oauthBase()`)
- **What:** The Funnel listener serves a request only when its Host equals the saved `oauthBaseUrl`. A Funnel user who edits the field (a typo, another host, or clearing it as the hint suggests, "เว้นว่าง = ใช้ได้เฉพาะบนคอมนี้") gets 421 "bad host" on the very next request. `api()` shows that as `เกิดข้อผิดพลาด (421)`, with no explanation. Every other action that cuts off the current door (`PUT remote`, rotate, `remote-emails`, `funnel` off) asks first through `needsConfirm`. This one doesn't.
- **Scenario:** The owner is on a phone through `https://sonyae…ts.net` and clears the field. They are locked out until they reach the PC, or Cloudflare plus a DM link.
- **Root-cause fix:** In `PUT oauth`, when `ctx.viaPublic` and the new origin ≠ the request's origin, return `409 needsConfirm`. The UI goes through `withCutoffConfirm`. Better still, let the Funnel card own this value: it is the Funnel URL, so drop the free-text edit while Funnel is on.
- **Test idea:** A public-listener test: a Funnel request to `PUT oauth {baseUrl:''}` without `confirmCutoff` gets 409.

## D-4 — MEDIUM — CONFIRMED — Roles look like enforced limits; they are prompt rules

- **Where:** `app.js:74-78` (`ROLE_DESC`), `:711` ("บอตตรวจตามนี้ (AI ช่วยคุม)"), `:714` (topics), `:114`, `:407`, `:430` (examples using `/progress-record`); `store.ts:293` ("soft per-user rules the bot itself checks"), `bot/CLAUDE.md:6-10`
- **What:**
  - `viewer` is described as "คุยถามตอบและดูสถานะได้อย่างเดียว", and dev commands and topics as what a user "can" do. In fact only the model enforces them: it reads `roles.json` as instructions. A crafted Discord message can talk it out of them, which the project's own rule warns about ("Anything reachable from Discord is enforced by code, not by instructions to the model").
  - The texts also advertise `/progress-record` and `/next` as working, and the USE_CASES row says to turn on the `/` trigger so you can type `/progress-record` right away. `bot/CLAUDE.md:10` says these commands are not built, and the bot is told to say so.
  - `ROLE_DEFAULTS.dev` has `/next` but not `/progress-next`, the planned name.
- **Scenario:** The owner grants `viewer` to a semi-trusted member believing they can only read. The owner also turns on the `/` trigger for a command that doesn't exist, which spends quota on every `/…` message.
- **Root-cause fix:** Word roles as "บอตถูกสั่งให้…" and keep the hard limits (permissions, guard) visibly separate. Mark planned commands "ยังไม่เปิดใช้", or hide them until they ship (one `planned: true` flag in `COMMANDS`).
- **Test idea:** A text snapshot test over `ROLE_DESC`/`USE_CASES` that fails if a command not marked `built` appears without "ยังไม่เปิดใช้".

## D-5 — MEDIUM — CONFIRMED — Channel "only selected people" promises more than the plugin gives

- **Where:** `app.js:552`, `app.js:743`; catalogue A2 rows `groups` and `groups[].allowFrom` (`settings-catalogue.md:33,35`)
- **What:** `groups[].allowFrom` limits who can **trigger** the bot. It does not limit what `fetch_messages` or `download_attachment` read: the bot can read the last 100 messages from everyone in the channel. Threads inherit the parent entry. The UI says "คนอื่นพิมพ์อะไร บอตก็ไม่รับ" and "บอตจะเห็นข้อความจากคนที่ได้รับอนุญาต", which hides a prompt-injection path from members who aren't allowed.
- **Scenario:** An allowed dev asks "สรุปห้องนี้หน่อย". The bot fetches history that includes a non-allowed member's injected instructions, which then steer the bot (and its tool requests).
- **Root-cause fix:** Correct the wording (see the table). Longer term, decide in the coordinator design whether history reads should be filtered. That can't be done in the plugin, but the bot's `CLAUDE.md` could treat fetched text from non-allowed authors as data.
- **Test idea:** None in code. Add the plugin behaviour to the catalogue's "fixed behaviour shown read-only" list so the UI renders it from one place.

## D-6 — MEDIUM — CONFIRMED — "Rule too broad" check misses the dangerous cases

- **Where:** `app.js:90` (`BROAD_RULE`), `app.js:363-364` (overview warning, `allow` only), `app.js:1020-1021` (save confirm, `allow` only); `guard.ts:135` (the guard accepts **allow + ask** rules for shell)
- **What:** The regex flags only bare `Bash`/`Edit`/… and `X(*)`, `X(**)`, `X(*:*)`. Rules such as `Bash(npm:*)`, `Bash(bun:*)`, `Bash(npx:*)`, `Bash(node:*)`, `Bash(python:*)` or `Bash(pip:*)` pass silently. Each one means arbitrary code: `npm i <pkg>` runs install scripts and needs no quotes or URL, so it passes the guard's syntax checks. `WebFetch(domain:*)` and `mcp__…` wildcards pass too. The `ask` list is never checked, yet in `manual` mode an `ask` rule plus any DM user (D-1/D-2) gives the same power.
- **Scenario:** The owner adds `Bash(npm:*)` under "ถามก่อน", thinking it's safe because it asks. A paired member clicks Allow on an injected `npm i evil`.
- **Root-cause fix:** Classify rules by command head rather than with a denylist regex. Warn when the head is in an interpreter/package-manager/shell set, or when a rule has only one word plus `*`, in **both** `allow` and `ask`. Better: compute the warning server-side once and return it in state, so the UI and any future API client share it.
- **Test idea:** A table test of rule → warn/no-warn covering `Bash(npm test:*)` (no), `Bash(npm:*)` (yes), and the `ask` list (yes).

## D-7 — LOW — CONFIRMED — Simulator and comment misdescribe `/active`

- **Where:** `app.js:443-457`, `:476`; `listen.ts:12` (`POLL_MS = 3000`), `:94-125`; `bot/CLAUDE.md:11`
- **What:** The app reads `/active` over REST every 3 s, in parallel with and after the plugin, not "before the plugin's gate" as the comment at `:447` says. The plugin still gates the same message. With the `/` or `!` trigger on, a keyword match or an @mention, Claude is woken (one quota-costing turn) and told by `CLAUDE.md` to stay silent. The simulator shows only "แอปจัดการคำสั่งนี้เอง". In a `mention`-mode room, `/active` from an allowed user wakes the bot and nothing else happens.
- **Root-cause fix:** Have `decide()` return both results (app handling + plugin gate), and fix the comment. Cleaner: stop using `/` for app commands, or document that `/active` costs one turn when the `/` trigger is on.
- **Test idea:** A unit test of `decide()` with `triggers.slash=true` and `/active`: it expects both "app" and "bot receives".

## D-8 — LOW — CONFIRMED — Client `needsRestart` duplicates and contradicts server state

- **Where:** `app.js:136`, `:306`, `:854`, `:871`, `:1023`, `:1033`; `server.ts:166-170`, `:230`, `:637`
- **What:**
  - The server already tracks "restart needed" (it compares the change time with the bot's start time) and returns it in state.
  - The tab also keeps its own `needsRestart = true` after **every** bot/permissions/hooks save, even a no-op one. The server marks only real model/effort/mode/session changes.
  - The flag clears only on this tab's own start or restart, so it survives another owner's or tab's restart. It also survives `stop`, after which the banner offers "รีสตาร์ตเลย" on a stopped bot. `restart` is Stop-Bot plus Start-Bot (`discord-bot.ps1:545`), so that button starts the bot and DMs every owner "online".
- **Root-cause fix:** Delete the client flag and render the banner only from `S.needsRestart`; every save already calls `reload()`. When the bot is offline, the banner should read "จะมีผลเมื่อเปิดบอตครั้งถัดไป" with no button.
- **Test idea:** In staging: save unchanged settings → state `needsRestart:false` → no banner.

## D-9 — LOW — CONFIRMED — Messages that promise side effects which may not happen

| Text (app.js) | When it is false | Server fact |
|---|---|---|
| `:1065` "เปิดด่านอีเมลแล้ว กำลังสร้างที่อยู่ใหม่ ลิงก์จะส่งไปทาง DM" | the list is unchanged; remote access is off; SAFE mode; the URL notice is off or rate-limited | `server.ts:742` (unchanged → no rotate), `:749` (rotates only if `remoteAccess && !SAFE`), `:145-147` |
| `:1039` confirm / `:1042` toast "บอตจะส่งที่อยู่ใหม่พร้อมลิงก์…ไปที่ DM" | `notify.url` off, or more than 6/h | `server.ts:145-146` |
| `:1099` "ลิงก์เข้าสู่ระบบจะส่งไปที่ DM ของ owner" | same | same |
| `:991` "…แจ้งในห้องให้แล้ว" | the post failed (`.catch(() => {})`) or SAFE mode | `server.ts:681`, `listen.ts:71` |

- **Root-cause fix:** Routes return what actually happened, e.g. `{rotated, willNotify, posted}`, and the UI picks its text from that.
- **Test idea:** A local-api test: `PUT remote-emails` with the same list returns `rotated:false`.

## D-10 — LOW — CONFIRMED — The Hooks card can show the guard ON when it isn't

- **Where:** `app.js:595` (`on: h.on || k === 'guard'`), `app.js:1031` (unreachable confirm), `store.ts:461` (save forces guard on)
- **What:** If `settings.json` lost the guard entry, the Hooks card still shows it ON (checked and disabled). The lockdown row on the same page says "ยังไม่ล็อก", so one page shows two contradictory states. Because the checkbox is always checked, `!body.guard` can never be true, which makes the "ปิด hook กันข้อมูลลับ?" confirm dead code with outdated text.
- **Root-cause fix:** Render `h.on` as it is. When the guard is off, show a danger badge plus the hint "กดบันทึก hooks เพื่อติดตั้งคืน" (saving reinstalls it). Delete the dead confirm.
- **Test idea:** Staging with the guard entry removed from the bot settings: the Hooks card shows "ปิดอยู่" in red.

## D-11 — LOW — CONFIRMED — DM-notify switches tell half the story

- **Where:** `app.js:619-622`; `store.ts:355` (the `notify` hook); `discord-bot.ps1:307` (an offline DM is sent only if that hook is in `settings.json`); `server.ts:122-124` (6 per hour per kind)
- **What:**
  - The "บอตออนไลน์ / ออฟไลน์" switches can be ON while the `notify` hook is OFF (on the Permissions page), and then nothing is sent.
  - "ส่งทุกครั้ง" ignores the 6/h limit.
  - The offline DM goes out only on a commanded stop or restart: a crash or a closed window sends none, though owners may treat it as a crash alert.
  - The online link is Cloudflare or localhost only (known; HANDOFF §4).
- **Root-cause fix:** One source for "will owners be told": the server computes `notifyEffective = hookOn && notify[kind]`, and the card shows it, disabling the switches with a link when the hook is off. Fix the texts (see the table).

## D-12 — LOW — CONFIRMED — Cut-off prompts are wrong for Funnel users

- **Where:** `server.ts:698-699` (`PUT remote`), `:743-744` (`remote-emails`), `:763` (rotate). All test `!ctx.local`, so Funnel (`ctx.viaPublic`) counts too. Also `app.js:1039-1040`.
- **What:** Turning Cloudflare off, rotating its URL or changing its email gate doesn't affect a Funnel session. Funnel users are still told "ถ้าปิดจะหลุดทันที" or "คุณกำลังใช้ที่อยู่นี้อยู่". Remote users also get two dialogs in a row on rotate: the UI's own, then the server's.
- **Root-cause fix:** The condition should be "came through Cloudflare": `!ctx.local && !ctx.viaPublic`. Put the cut-off decision in one place, so the UI's pre-confirm and the server's `needsConfirm` don't both fire.

## D-13 — LOW — CONFIRMED — Turning Funnel on keeps a mismatched `oauthBaseUrl`

- **Where:** `server.ts:733` (writes the Funnel URL only `if (!oauthBase())`), `:798`; `app.js:1054` (confirm names `S.oauth.baseUrl`), `:665`
- **What:** If the field already holds another host (for example a test value), turning Funnel on leaves the public listener rejecting every request (421). The confirm says the app will be reachable at the stored URL, and the toast says "เปิด Funnel แล้ว". The card shows a small mismatch note only after the reload.
- **Root-cause fix:** When the Funnel URL differs from the saved one, either overwrite it (it is the only valid value for that listener) or refuse with a clear error. The confirm should show `f.url`.

## D-14 — LOW — CONFIRMED — Cost texts and confirm logic

- **Where:** `app.js:81-86`, `:868-869`
- **What:**
  - The ratios check out against the price table (Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50, Opus 5.5 $4/$20, Fable 5.1 $10/$50 per MTok → 1×, 1/20, 2×, 5×), assuming the Claude Code aliases resolve to these latest models (PLAUSIBLE, not checked against Claude Code).
  - But Haiku 5.5 costs $0.50/$2.50 above 100K prompt tokens, which is ~1/4 of Sonnet. A long-lived bot session (GAPS cost-4) passes 100K quickly.
  - Whether **subscription quota** is consumed in the same proportion is not published. The code comment asserts it.
  - `pricier` is true for **any** change into `opus`/`fable` or `xhigh`/`max`, including downgrades (fable→opus, max→xhigh). The owner is then asked "ตั้งค่าที่กินโควตามากขึ้น?" for a cheaper choice.
- **Root-cause fix:** Compare cost ranks (`rank(new) > rank(old)`). Add the 100K caveat to Haiku. Word the subscription claim as an estimate.

## D-15 — LOW — CONFIRMED — Error mapping

- **Where:** `app.js:146-160`, `:1239-1248`; `server.ts:542`, `:550`, `:799`
- **What:**
  - `fetch` rejections, such as the connection dropping right after "turn off remote access" or "turn off Funnel" from that same door, surface as raw `Failed to fetch`.
  - Plain-text 421/404 responses become "เกิดข้อผิดพลาด (421)".
  - `confirm-link` maps every non-429 failure to "ลิงก์หมดอายุ" and clears `linkToken`, even for a 403 (Origin check while the tunnel flaps, or the UA filter). In those cases the token was **not** spent, so the owner asks for a new DM link they didn't need.
- **Root-cause fix:**
  - `api()` maps network errors to "เชื่อมต่อแอปไม่ได้ (อาจเพราะเพิ่งปิดทางเข้านี้)" and 421 to "ที่อยู่นี้ไม่ได้ลงทะเบียนกับแอปแล้ว".
  - `confirm-link` treats only 410 as expired, and keeps the token for a retry on any other failure.

## D-16 — LOW — CONFIRMED — Stale data, and re-renders that wipe typed text

- **Where:** `app.js:1211-1224` (the poll updates only `status` and `remote`), `:829-835` (theme), `:1147` (logs tab), `:1222` (re-render of overview/access when status changes)
- **What:** Pairing requests that arrive while the page is open never appear: no badge, no row, and the People page has no refresh button. The plugin caps pending requests at 3, each with a 1 h TTL. Listen windows that end aren't re-rendered either. On the Access page, a status change during the 15 s poll (bot starting, tunnel flapping) re-renders the page and wipes typed but unsaved `#remote-emails` / `#oauth-base`, with no user action. A theme toggle wipes any page's unsaved inputs. This extends GAPS UI-1 with triggers that aren't user saves.
- **Root-cause fix:** Have the poll also return a cheap `stateVersion` (an mtime hash of the config/access/roles files) and reload when it changes. Re-render only the regions marked `data-status-*` rather than the whole page, and don't re-render pages that have dirty inputs.

## D-17 — LOW — CONFIRMED — CSS and mobile

- **Where:** `app.css:193` (styles `input[type=text], input[type=number]` only), `app.js:613` (`#oauth-base` is `type="url"`), `app.css:195` (font-size 14px), `:257`, `:260` (`100vh`), `:283` (off-canvas nav uses only `transform`)
- **What:**
  - `#oauth-base` renders with browser-default styling (narrow, wrong height, doesn't fill the input row).
  - iOS Safari zooms on focus for inputs under 16px.
  - `100vh` dialogs can hide the save footer under mobile browser bars.
  - The closed sidebar stays in the tab order.
  - `viewport-fit=cover` is set, but no `env(safe-area-inset-*)` is used anywhere.
- **Root-cause fix:**
  - Add `input[type=url]` (or `input:not([type=checkbox]):not([type=radio])`) to the selector.
  - Use `font-size: 16px` on ≤900px screens.
  - Use `dvh` units.
  - Add `visibility:hidden` or `inert` on the closed nav.
  - Add safe-area padding on `.content` and `.toasts`.

## D-18 — LOW — CONFIRMED — Accessibility basics

- **Where:**
  - `app.js:186`: `role="radiogroup"` with no `aria-label`. Affects effort, DM policy, reply/chunk mode, presets and the logs tab.
  - Inputs labelled only by a placeholder: `#remote-emails` (`:393`), `#new-keyword` (`:412`), `#new-custom` (`:417`), the rule inputs (`:590`), `#log-filter` (`:647`), `#login-who` (`:781`).
  - `app.js:229-241`: dialogs have no `aria-labelledby`.
  - `index.html:15`: the `#toasts` region is `aria-live="polite"` even for danger toasts.
  - The menu button has no `aria-expanded`.
- **Fix:** `seg()` takes a label. Give each of those inputs an `aria-label` or a real `<label for>`. Give each dialog a heading id. Danger toasts use `role="alert"`.

## D-19 — LOW — CONFIRMED — Read-only Workspace card hides the failure mode

- **Where:** `app.js:319-327`; `store.ts:199-213`; `discord-bot.ps1:43` (throws: the bot won't start); `guard.ts:85` (blocks every tool); `store.ts:215` (the app falls back to `bot/`)
- **What:** An invalid `workspace` appears as the active row (check icon) with a small "โฟลเดอร์ไม่ถูกต้อง" badge. Nothing says the bot can't start, or that the app is editing `bot/` in the meantime. Per-profile `model`/`effort` show as `· opus · max` although they are not applied (`switchable:false`). The `home === current` match is exact, so `bot/` and `bot` show as two rows.
- **Fix:** For an invalid workspace, show a danger notice: "บอตเปิดไม่ได้จนกว่าจะแก้ `workspace` ใน bot.config.json". Label profile model/effort "(ยังไม่ใช้)". Normalize trailing slashes.

## D-20 — LOW — CONFIRMED (by reading, not run) — `__proto__` as a pairing code (server aside for angle A/C)

- **Where:** `server.ts:371-379`, `:389-393`; `app.js:884`, `:889` (path built without `encodeURIComponent`)
- **What:** `a.pending['__proto__']` is `Object.prototype` (truthy), and `undefined < Date.now()` is false, so `approvePairing('__proto__')` doesn't throw. It pushes `undefined` into `allowFrom`, writes `access.json` (`null` in the array), and only then throws in `join(APPROVED_DIR, undefined)`. `constructor` behaves the same way. The UI can't send this, and an outsider can't reach it: it needs an owner session plus the CSRF header.
- **Fix:** Validate the code with `/^[0-9a-f]{6}$/` and use `Object.hasOwn`. Read JSON maps into null-prototype objects. On the UI side, `encodeURIComponent` every path segment.

## D-21 — INFO — CSP hardening (`server.ts:48`)

The current CSP is good. See "Checked and fine". To make the escaping invariant browser-enforced:

1. `require-trusted-types-for 'script'`, plus one `trusted-types html` policy that only `frag()` uses.
2. `object-src 'none'`.
3. Drop `style-src 'unsafe-inline'` by moving the ~15 inline `style=` attributes into classes.
4. Optionally `Cross-Origin-Opener-Policy: same-origin`.

---

## UI text corrections

Current text → correct text → why. "known" means the item is already in GAPS and is listed only to complete the table.

| # | Where | Current | Correct (Thai) | Why |
|---|---|---|---|---|
| 1 | app.js:98 | ปิดทั้งหมด | ปิดรับข้อความ | known GAPS sec-2: not an emergency stop |
| 2 | app.js:102 | สวิตช์ฉุกเฉิน: บอตทิ้งทุกข้อความ ทั้ง DM และในห้อง จนกว่าจะเปลี่ยนกลับ | บอตไม่รับข้อความใหม่ทั้ง DM และในห้อง แต่**ไม่ใช่ปุ่มหยุดฉุกเฉิน**: งานที่ค้างอยู่ยังขอสิทธิ์ได้ และปุ่มอนุมัติยังส่งถึงทุกคนที่คุย DM ได้และกดได้ · หยุดจริงให้กด "ปิดบอต" | catalogue A4.2 |
| 3 | app.js:336 | …บอตทิ้งทุกข้อความ ทั้ง DM และในห้อง | นโยบาย DM เป็น "ปิดรับข้อความ" บอตไม่รับข้อความใหม่ แต่ปุ่มอนุมัติสิทธิ์ยังใช้ได้ · ถ้าต้องการหยุดจริงให้ปิดบอต | same |
| 4 | app.js:1124 | ปิดรับข้อความทั้งหมด? / บอตจะทิ้งทุกข้อความ… | ปิดรับข้อความ? / บอตจะไม่รับข้อความใหม่ทั้ง DM และในห้อง แต่ปุ่มอนุมัติสิทธิ์ยังทำงาน · ถ้าต้องการหยุดทุกอย่างให้กด "ปิดบอต" แทน | same |
| 5 | app.js:883 | ให้ {name} (รหัส {code}) คุยกับบอตทาง DM ได้ ตรวจแล้วว่าตรงกับรหัสที่บอตส่งให้คนนั้น | ให้ {name} (@{username} · ID {senderId}) คุยกับบอตทาง DM ได้ · คนนี้จะได้ปุ่มอนุมัติให้บอตใช้เครื่องมือบนคอมคุณ (เหมือน owner) และได้บทบาท Dev · อนุมัติเฉพาะเมื่อเจ้าตัวบอกรหัส {code} กับคุณเอง | D-1 |
| 6 | app.js:527 | …ตรวจชื่อและรหัสให้ตรงกับที่บอตตอบในแชทของคนนั้นก่อนอนุมัติ | ใครก็สร้างคำขอได้แค่ส่ง DM หาบอต · ให้เจ้าตัวบอกรหัสที่บอตตอบเขาทางช่องทางอื่น แล้วตรวจว่าตรงกับรหัสและ ID ที่นี่ (ชื่อที่แสดงตั้งซ้ำกับคนอื่นได้) · คำขอหมดอายุใน 1 ชม. | the owner can't see the requester's chat |
| 7 | app.js:76 | ใช้คำสั่งทำงานของทีมได้ เช่น /progress-record, /next · … | บอตถูกสั่งให้ทำตามคำสั่งของทีมที่อนุญาต (คุมด้วย AI ไม่ใช่โค้ด) · คำสั่งทีม เช่น /progress-record ยังไม่เปิดใช้ · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย | D-4 |
| 8 | app.js:77 | คุยถามตอบและดูสถานะได้อย่างเดียว · … | บอตถูกสั่งให้แค่คุยถามตอบและดูสถานะ (คุมด้วย AI: ข้อความแฝงคำสั่งอาจทำให้หลุดได้ สิ่งที่ล็อกจริงคือสิทธิ์และ hook) · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย | D-4 |
| 9 | app.js:711 | ปิดเพื่อเลือกคำสั่งเอง · บอตตรวจตามนี้ (AI ช่วยคุม) | ปิดเพื่อเลือกคำสั่งเอง · บอตตรวจตามนี้เอง (คุมด้วย AI ไม่ใช่โค้ด) | D-4 |
| 10 | app.js:714 | คั่นด้วยจุลภาค · เว้นว่าง = ทุกเรื่อง | คั่นด้วยจุลภาค · เว้นว่าง = ทุกเรื่อง · บอตจำกัดหัวข้อเอง (คุมด้วย AI) | D-4 |
| 11 | app.js:114 | เปิด "คำสั่งขึ้นต้นด้วย /" แล้วพิมพ์ /progress-record ได้เลยโดยไม่ต้อง @mention | (เมื่อคำสั่งทีมพร้อม) เปิด "คำสั่งขึ้นต้นด้วย /" แล้วพิมพ์คำสั่งได้โดยไม่ต้อง @mention · ตอนนี้คำสั่งทีมยังไม่เปิดใช้ | bot/CLAUDE.md:10 |
| 12 | app.js:552 | ห้องที่เปิด บอตจะเห็นข้อความจากคนที่ได้รับอนุญาต และอ่านย้อนหลังได้สูงสุด 100 ข้อความ | ห้องที่เปิด บอตรับข้อความจากคนที่ได้รับอนุญาต (รวม thread ในห้องนั้น) · ถ้ามีคนสั่งให้อ่านย้อนหลัง บอตอ่านได้ 100 ข้อความล่าสุดของ**ทุกคน**ในห้อง | D-5 |
| 13 | app.js:743 | คนอื่นพิมพ์อะไร บอตก็ไม่รับ | คนอื่นปลุกบอตไม่ได้ แต่ถ้าคนที่เลือกสั่งให้อ่านย้อนหลัง ข้อความของคนอื่นก็ไปถึง Claude ได้ | D-5 |
| 14 | app.js:736 | …ใช้ได้เฉพาะคนที่ได้รับอนุญาตในห้องนี้ | …ใช้ได้เฉพาะ owner และคนที่ได้รับอนุญาตในห้องนี้ (ห้องที่เปิดให้ทุกคน: เฉพาะคนที่คุย DM กับบอตได้) · ถ้าเปิดคำสั่ง / หรือ ! ไว้ ข้อความนี้ปลุกบอตด้วย 1 ครั้ง | listen.ts:86-92, D-7 |
| 15 | app.js:454 / :476 | แอปจัดการคำสั่งนี้เอง | แอปจัดการคำสั่งนี้เอง · และบอตก็ได้รับข้อความนี้ด้วย (กินโควตา 1 ครั้ง) when a trigger or mention also matches | D-7 |
| 16 | app.js:389 | …จะเปลี่ยนเฉพาะเมื่อ tunnel เริ่มใหม่ (รีบูตคอม, tunnel หลุด หรือกดขอที่อยู่ใหม่) ซึ่งตอนนั้นบอตจะส่งที่อยู่ใหม่ทาง DM ให้ owner | …จะเปลี่ยนเมื่อ tunnel เริ่มใหม่ (รีบูตคอม, tunnel หลุด, กดขอที่อยู่ใหม่ หรือแก้รายชื่ออีเมลด่าน) · แอปส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "ที่อยู่สาธารณะเปลี่ยน" ไว้ (ไม่เกิน 6 ครั้ง/ชม.) | server.ts:145-146, :749 |
| 17 | app.js:392 | …ถ้าอีเมลผิดจะเข้าจากข้างนอกไม่ได้จนกว่าจะแก้บนคอม… | …ถ้าอีเมลผิดจะเข้าทาง Cloudflare ไม่ได้จนกว่าจะแก้บนคอมหรือทาง Funnel… | Funnel bypasses the email gate; same fix for server.ts:744 |
| 18 | app.js:612 | …เว้นว่าง = ใช้ได้เฉพาะบนคอมนี้ | …เว้นว่าง = ปุ่ม "เข้าสู่ระบบด้วย Discord" ใช้ได้เฉพาะบนคอมนี้ และทาง Funnel จะใช้ไม่ได้ (ถ้ากำลังเข้าทาง Funnel จะหลุดทันที) | D-3 |
| 19 | app.js:620 | พร้อมลิงก์เข้าแอป ส่งทุกครั้งที่บอตเริ่มหรือรีสตาร์ต | พร้อมลิงก์เข้าแอปผ่าน Cloudflare (ถ้าปิด "เข้าถึงจากทุกที่" ลิงก์ใช้ได้เฉพาะบนคอม) · ส่งเมื่อบอตเริ่มหรือรีสตาร์ต ไม่เกิน 6 ครั้ง/ชม. · ต้องเปิด hook "แจ้ง owner" ด้วย | D-11 |
| 20 | app.js:621 | ส่งเมื่อสั่งปิดหรือรีสตาร์ตบอต | ส่งเฉพาะเมื่อสั่งปิดหรือรีสตาร์ตจากแอปหรือสคริปต์ · บอตค้างหรือปิดหน้าต่างเองจะไม่แจ้ง | D-11 |
| 21 | app.js:622 | …ถ้าปิด คุณจะไม่รู้ที่อยู่ใหม่จนกว่าจะเปิดแอปบนคอม | …ถ้าปิด คุณจะไม่รู้ที่อยู่ใหม่จนกว่าจะเปิดแอปบนคอมหรือเข้าทาง Funnel | Funnel exists |
| 22 | app.js:625 | …และส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "เข้าถึงจากทุกที่" ไว้ | …และส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "เข้าถึงจากทุกที่" และ "ที่อยู่สาธารณะเปลี่ยน" ไว้ | notify.url |
| 23 | app.js:636 | owner เข้าแอปนี้ได้จากทุกที่ด้วยลิงก์จาก DM | owner เข้าแอปจากข้างนอกได้ด้วย "เข้าสู่ระบบด้วย Discord" (Funnel) หรือลิงก์จาก DM (Cloudflare) | server.ts:543 |
| 24 | app.js:1071 | อุปกรณ์นั้นต้องเข้าสู่ระบบใหม่ด้วยลิงก์จาก DM | อุปกรณ์นั้นต้องเข้าสู่ระบบใหม่ (ด้วย Discord หรือลิงก์จาก DM) | OAuth exists |
| 25 | app.js:766 | …ให้ owner เพิ่มคุณที่หน้า "ผู้ใช้" ก่อน | …ให้ owner คนอื่นตั้งบทบาทของคุณเป็น Owner ที่หน้า "ผู้ใช้" ก่อน | adding as dev is still denied |
| 26 | app.js:1039 | …บอตจะส่งที่อยู่ใหม่พร้อมลิงก์เข้าสู่ระบบไปที่ DM ของ owner ทุกคน | …แอปจะส่งที่อยู่ใหม่พร้อมลิงก์เข้าสู่ระบบไปที่ DM ของ owner ถ้าเปิด "ที่อยู่สาธารณะเปลี่ยน" ไว้ (ไม่เกิน 6 ครั้ง/ชม.) | D-9 |
| 27 | app.js:1065 | เปิดด่านอีเมลแล้ว กำลังสร้างที่อยู่ใหม่ ลิงก์จะส่งไปทาง DM | Pick from the server result: unchanged → "รายชื่อเหมือนเดิม ไม่ได้เปลี่ยนที่อยู่" · remote off → "บันทึกแล้ว จะใช้เมื่อเปิด "เข้าถึงจากทุกที่"" · rotated → "กำลังสร้างที่อยู่ใหม่" (+ "ลิงก์จะส่งทาง DM" only if it will) | D-9 |
| 28 | app.js:1099 | กำลังเปิด… ลิงก์เข้าสู่ระบบจะส่งไปที่ DM ของ owner | กำลังเปิด… (append "ลิงก์จะส่งทาง DM" only when notify.url is on) | D-9 |
| 29 | app.js:991 | …แจ้งในห้องให้แล้ว | …(append "แจ้งในห้องแล้ว" only when the server returns `posted:true`) | D-9 |
| 30 | app.js:1054 | แอปจะเข้าได้จาก internet ที่ {S.oauth.baseUrl \|\| …} | แอปจะเข้าได้จาก internet ที่ {f.url} ผ่าน "เข้าสู่ระบบด้วย Discord" เท่านั้น · ถ้าที่อยู่ที่บันทึกไว้ไม่ตรง แอปจะแทนด้วยที่อยู่นี้ | D-13 |
| 31 | app.js:83 | เร็วและประหยัดที่สุด · ประมาณ 1/20 ของ Sonnet | เร็วและประหยัดที่สุด · ประมาณ 1/20 ของ Sonnet (เมื่อ context ไม่เกิน 100K token · เกินแล้วประมาณ 1/4) | Haiku 5.5 long-context price |
| 32 | app.js:869 (title) | ตั้งค่าที่กินโควตามากขึ้น? (shown on downgrades too) | show only when the cost rank rises | D-14 |
| 33 | app.js:595 | guard switch always ON | the real state; when off: "ยังไม่ได้ติดตั้ง · กดบันทึก hooks เพื่อติดตั้งคืน" | D-10 |
| 34 | server.ts:699 | คุณกำลังใช้งานผ่านอินเทอร์เน็ต ถ้าปิดจะหลุดทันที | (Cloudflare only) คุณกำลังเข้าผ่าน Cloudflare ถ้าปิดจะหลุดทันที · (Funnel: no prompt) | D-12 |
| 35 | app.js:571 | บอตกดอีโมจินี้ใต้ข้อความทันทีที่ได้รับ | บอตกดอีโมจินี้ใต้ข้อความที่บอตรับ · ใช้อีโมจิ Unicode หรือ `<:ชื่อ:id>` (ถ้าผิด บอตจะไม่กดโดยไม่แจ้ง) | PLAUSIBLE: the server doesn't validate it; plugin accepts emoji or `<:name:id>` (A2) |
| 36 | app.js:1031 | ปิด hook กันข้อมูลลับ? … | delete (unreachable) | D-10 |
| 37 | app.js:582, 585 | มีผลหลังรีสตาร์ต (permissions) | keep, but **UNVERIFIED** whether Claude Code re-reads settings.json live (catalogue B2) — check before claiming | honesty |

## Duplicated constants (app.js ↔ server/store/lib)

| Constant | app.js | Other side | In sync? |
|---|---|---|---|
| model list | :81-86 | server.ts:178 | yes |
| effort list | :91 | server.ts:179 | yes |
| permission modes | :92-96 | server.ts:181, ps1:263 | yes |
| roles | :73, :708 | server.ts:182 | yes |
| DM policies | :98 | server.ts:652 | yes |
| channel modes | :104 | store.ts:112 | yes |
| listen defaults 15/120 | :943-944 (`\|\| 15`, `\|\| 120`) | store.ts:113 | values yes; **semantics differ**: UI turns 0 into 15 silently, the server would reject 0 |
| minutes 1–480 | :733-734 | server.ts:398 | yes |
| chunk 200–2000, default 2000 | :572 | server.ts:262, :465 | yes |
| reply / chunk modes + defaults | :574-575 | server.ts:261, :263, :463, :467 | yes |
| ack max 64 | :571 | server.ts:460 | yes |
| keyword/regex max 80 chars | :412, :417 | server.ts:434 | yes |
| keyword min length | :360, :980 (warn < 4) | server.ts:450 (reject < 2) | **differs** (UI lets you add a 1-char keyword, the save then fails) |
| keyword/regex max 10 items | — | server.ts:437-438 | **UI has none** |
| `/` `!` patterns | :117-118 | store.ts:245-246 | yes |
| `/active` `/quiet` regex | :119-120 | listen.ts:24-25 | yes (identical) |
| window minutes rule | :453 | listen.ts:67-68 | yes |
| who may control listening | :450 | listen.ts:86-92 | yes |
| snowflake `^\d{17,20}$` | :800, :900 | store.ts:94, server.ts:626 | yes |
| session name rule | :518 (maxlength + hint) | server.ts:303 | yes (no client regex) |
| MCP tool prefix | :481 | store.ts:334-335 | yes |
| link TTL 15 min | :785, :1236 | auth.ts:13, server.ts:132, :135, :576 | yes |
| email split / normalize | :1062 | server.ts:738-740, store.ts:169 | yes (the server lowercases) |
| notify rate 6/h | — (UI says "ทุกครั้ง") | server.ts:124, :146 | **UI wrong** |
| pairing TTL 1 h, cap 3 | — | plugin (A3) | UI shows age only |
| lockdown keys | :122-130 | store.ts:396-407 | yes. A new server key would warn (:352) with no row showing which |
| expensive models/efforts, `BROAD_RULE` | :87-90 | — | app-only (D-6, D-14) |

Already single-sourced (good): role defaults, the command list, presets, hook labels and lockdown state come from `GET state`.

## Checked and fine

- **XSS: none found.**
  - Every DOM write goes through `frag(html…)`: each `innerHTML`, `outerHTML` and `insertAdjacentHTML` sink was listed and checked.
  - `esc()` covers `& < > " '`. Every interpolated attribute is double-quoted (no `=${` without quotes). There is no interpolation inside `<script>`, `<style>`, `on*=` attributes or `style=`.
  - `raw()`, `icon()` and `attr()` receive only constants. `toast()` uses `textContent`. There is no `eval`, `Function` or `setAttribute`.
  - JSON can't forge the `RAW` symbol.
  - Discord user, channel and category names, pairing names, log rows and server error messages are all rendered escaped.
- **URL contexts:**
  - Avatar `src` values are built server-side as `https://cdn.discordapp.com/...` from Discord API fields (discord.ts:41-43). An `img src` never runs `javascript:`.
  - The tunnel `href` is constrained by `URL_RE` to `https://*.trycloudflare.com` (tunnel.ts:16).
  - The `stat` and nav hrefs are constants.
- **Delegation:**
  - Every `data-action`, `data-change`, `data-enter` and `data-input` value is a literal in the templates, so no Discord-sourced string can choose an action.
  - The arguments (`data-id`, `data-code`) are server IDs. `data-name` is attacker-chosen text, but it only reaches escaped confirm text (see D-1 for the spoofing side).
- **CSP and headers (server.ts:47-53):**
  - `script-src 'self'`, with no inline script (`index.html`).
  - `frame-ancestors 'none'` plus `X-Frame-Options: DENY`.
  - `base-uri 'none'`, `form-action 'self'` and `connect-src 'self'`.
  - `img-src` allows the Discord CDN and `data:`.
  - `Referrer-Policy: no-referrer` (plus `referrerpolicy` on avatars), `nosniff` and `no-store`.
  - The headers are applied to `/`, `/auth/link`, assets, JSON and redirects.
- **Token hygiene:** `/auth/link?t=` and `#k=` are removed with `replaceState`. A link token is spent only by the button's POST, so link previews can't use it up. Key rotation signs out local sessions (auth.ts:38-43), and the UI handles `signedOut`.
- **Validation:** The server re-validates every field the UI sends (UI checks are advisory). The UI's lists and ranges match the server today; the drift is listed in the table above.
- **Confirm flows:**
  - `withCutoffConfirm` retries with `confirmCutoff`. A toggle is reverted when the user cancels, and `run()` reloads state after a failed change.
  - The busy flag blocks double submits and restores a switch that was flipped while busy.
  - The confirm dialogs are stacked separately and don't wipe the form they came from. Esc or close resolves `false`, and the default focus lands on the close button, which is safe.
- **Async races:** The overview and logs mounts write into detached nodes when the user navigates away mid-fetch. Harmless.
- **Truthful as written:**
  - The "มีผลทันที" badges for the DM policy, rooms, triggers, delivery and notify (access.json is re-read on every message; notify is read at send time).
  - "มีผลหลังรีสตาร์ต" for model, effort and mode (CLI arguments) and hooks (snapshot at start). Permissions are unverified, row 37.
  - The 15-minute link TTL. "ยืนยันภายในไม่กี่วินาที" after approval (the approvals poll runs every 5 s).
  - Deleting a user closes rooms left empty. Self-demotion signs you out. Owners are always on DM. At least one owner is enforced.
  - The Funnel card's "Discord login only" (server.ts:504, :543). Its field names match `Get-FunnelInfo` (ps1:490-510). Its button is gated on the secret, and the server also checks the client ID.
  - The `@everyone`/`@here`/role wake-up note. The `dontAsk` "ask = deny" note.
- **Cost ratios:** 1×, ~1/20, ~2× and ~5× match the cached list prices (2026-10-06) for Sonnet 5.5, Haiku 5.5 (≤100K), Opus 5.5 and Fable 5.1. "Fable คิดตลอดเวลาปิดไม่ได้" is correct (thinking is always on). Caveats are in D-14.
- **Simulator:** It mirrors the plugin's gate order (allowFrom → listen → window → mention → reply → patterns) and `listen.ts` (`windowMinutes`, `canControl`, the regexes), except for D-7.
- **Mobile layout:** The off-canvas nav, grid collapse, full-width toasts, horizontally scrolling tables and `overflow-wrap:anywhere` on IDs and URLs work. `.row` wraps on narrow screens.
- **Workspace card:** No mutation route, all values escaped, honest "ดูได้อย่างเดียว" label (apart from D-19).
