# v0.5 delta audit, angle C: settings app front end

Scope: `settings-app/public/**` (index.html, app.js, js/core, js/forms, js/pages, app.css) at HEAD `bbb0a69`. The front end has not changed since `bf4a968` (S2 page). `server.ts` and `lib/settings/*` are read only where the page depends on them. Not reviewed, as the task required: `hooks/guard.ts`, `tests/guard-test.ts`, `tests/workspace-vectors.json` and the workspace rule.

Method: `git diff fba9d88 HEAD -- settings-app/public`, a full read of every module in `public/js`, graphify (`explain saveSettings`, `loadSettings`, `reload()`), and two scratch bun tests that use temp data only (through `tests/settings/setup.ts`) to reproduce the store and schema behaviour. Runs: `bun test ./tests/settings/` passed 263/263. `scripts\ci\checks.ps1` passed 6/6. `bun build settings-app/public/app.js --target browser` bundled all 22 modules.

Severity counts: 2 medium, 11 low, 5 info.

---

## FRONTEND-1 (medium): any refresh of the settings store moves the base under open edits, so another owner's change is overwritten without a 409

- **Where:** `settings-app/public/js/forms/store.js:35-43` (`setValues`), `:86-89` (`changes()` sends `from: getAt(base, path)`); callers `public/js/main.js:155-160` (poll → `loadSettings()`) and `public/js/forms/save.js:131` (PATCH answer).
- **Problem:** The store comment (`store.js:3-5`), HANDOFF §6.0 item 1 and the S2 commit (GAPS UI #2) all say `from` is "the value the page showed", so a field someone else changed comes back as a 409. In the code, `from` is read from the current `base` when the save is sent. `setValues()` replaces `base` and keeps every draft that differs from the new value. The 15 s poll calls `loadSettings()` as soon as `stateVersion` changes, which is exactly when another owner saves. The draft is therefore rebased quietly, and the next save sends the other owner's value as `from`. The server's `checkFrom` passes and their change is lost. Saving one field, or using a quick fix (`saveNow`), rebases every other draft in the same way.
- **Scenario:** Owners A and B both have the page open. A edits `listen.pollSeconds` (shows 3 → types 10) and does not save. B saves 20. Within 15 s A's tab polls, sees the new stateVersion and reloads settings. A then presses บันทึก and the PATCH carries `{from: 20, to: 10}`. There is no 409 and no conflict dialog, and B's 20 is gone. The 409 only fires if A saves inside the poll window, or while A's tab was hidden (no poll).
- **Root-cause fix:** Store `from` with the draft when it is first created (`draft.set(path, { value, reset, from: getAt(base, path) })`). `changes()` sends `d.from`. `setValues()` keeps `d.from`; it can also mark the field "มีคนแก้ค่านี้แล้ว" at once when the new saved value differs from `d.from`. `resolveConflicts()` sets `d.from = c.current` for kept edits. Add a store test: edit, then `setValues` with a different saved value, then `changes()` still carries the old `from`, and `applyChanges(..., {checkFrom:true})` throws 409.
- **Evidence:** Scratch test (temp root) output: `shown 3 changes after poll [{"path":"listen.pollSeconds","from":20,"to":10}]` and `status of A save null saved now 10`. Existing tests pass for a narrower reason. `renderer.test.ts:142-151` drives `resolveConflicts` in isolation, and `:152-157` only checks that a refresh drops edits equal to the saved value. No test covers a refresh that moves `from`.

## FRONTEND-2 (medium): edits on the hand-written cards (permission presets, custom rules, hooks) are not in the store; any reload or poll re-render discards them without a warning

- **Where:** `public/js/pages/permissions.js:27, 33-34, 54-84` (state lives only in the DOM: `insertAdjacentHTML`, seg radios, hook checkboxes); `public/js/core/state.js:30-34` (`reload()` → full `renderShell`); `public/js/main.js:66-76` (deferred re-render), `:160`.
- **Problem:** S2 claims "one save bar for every unsaved edit … and the beforeunload warning (GAPS UI #1, #2)" (`save.js:1-2`, commit `bf4a968`). That holds only for generated fields. On the สิทธิ์ page, unsaved rule additions, preset choices and hook switches have no save-bar entry and no `beforeunload`. Every action ends in `reload()`, which rebuilds the page from `app.S`. So the two save buttons on the same page wipe each other's unsaved work, which is GAPS UI #1 again. The R-50 guard only defers a poll render while focus is in a text input. A checkbox, a seg or the DOM list does not count. The deferred render runs on `focusout`, and the usual way to leave the rule input is to click "บันทึกสิทธิ์".
- **Scenario:** (a) The owner adds `Bash(npm test:*)` to อนุญาต, turns a hook off, and clicks "บันทึก hooks". `reload()` re-renders and the added rule disappears without a word. (b) Within 15 s of the owner's own save (see FRONTEND-3), a poll finds a new stateVersion while the owner is typing a rule. The render is deferred, and the owner clicks "บันทึกสิทธิ์". `focusout` triggers `renderShell` before the click completes. The rebuilt card no longer has the added rule, so the save sends the old list ("บันทึกแล้ว ไม่มีกฎที่เปลี่ยน"). Depending on the browser, the click on the replaced button may be lost altogether (PLAUSIBLE). (c) Leaving the page from the sidebar loses the edits with no prompt.
- **Root-cause fix:** Give these cards a draft model the shell knows about. Either move permissions and hooks into the schema/projector as S3 plans, or add a small local-draft registry that `renderSaveBar` and `beforeunload` include. `reload()` and `renderWhenIdle()` must then not rebuild a card that holds unsaved local edits; they can re-apply the draft after render, or treat a dirty card like a focused input.
- **Evidence:** `permissions.js:60` adds rules to the DOM only. `:74` and `:83` call `reload()`. `state.js:30-34` re-renders the whole `#app`. `main.js:71` (typing check) does not match checkbox or radio. graphify `explain reload()` lists 26 callers, including both permissions save actions.

## FRONTEND-3 (low): the poll's stateVersion is never set at load, so the first change after opening the page is missed, and the owner's own writes trigger a full re-render

- **Where:** `public/js/main.js:147-163`; `settings-app/server.ts:280-349` (`GET /api/state` has no `stateVersion`); `server.ts:749` (only `/api/status` carries it).
- **Problem:** `lastVersion` starts as `null`. The first poll (15 s after boot) only records the version, and `reload()` never updates it. Changes made between the page load and the first poll are never shown. Every write the owner makes through a hand-written card (users, channels, hooks…) changes the stamp without moving `lastVersion`. The next poll then re-reads everything and re-renders, which feeds FRONTEND-2.
- **Scenario:** The owner opens the app, and a pairing request arrives 5 s later (`access.json` pending). At 15 s the poll stores the version that already includes it, so no reload happens. The ผู้ใช้ badge and the overview warning stay hidden until some unrelated file changes or the owner reloads.
- **Root-cause fix:** Return `stateVersion` from `GET /api/state` (and from the PATCH answer). Set `lastVersion` inside `reload()` and `loadSettings()`, and compare on every poll, the first included.
- **Evidence:** `grep stateVersion` matches only `server.ts:354,749` and `main.js:148,155,156,163`.

## FRONTEND-4 (low): `reload()` refreshes `app.S` but not the settings store, so a hand-written action that writes a setting leaves its field stale

- **Where:** `public/js/core/state.js:30-34`; `public/js/forms/save.js:13-20` (`loadSettings`); `public/js/pages/access.js:119-126, 95-99`; `server.ts:920-928`.
- **Problem:** There are three snapshots (`app.S`, the store, `lastVersion`) and three refresh paths. `PUT /api/funnel` can save `remote.oauthBaseUrl` (the Funnel address) through `saveLegacy`. The page then runs `reload()` only. `mount()` sees Funnel on, locks the field and re-renders it with the old store value.
- **Scenario:** The owner turns Funnel on while the saved address is empty. The server saves `https://pc.tailnet.ts.net`. For up to 15 s the locked field "ที่อยู่สำหรับ Login with Discord" shows the old value, next to the reason "ที่อยู่นี้คือที่อยู่ของ Funnel แอปตั้งให้เอง".
- **Root-cause fix:** Use one `refresh()` (state + settings + stateVersion) for boot, the poll and every action, so no caller can refresh one snapshot and forget the others.
- **Evidence:** graphify `explain loadSettings`: the only callers are `boot()` and `pollStatus()`. `state.js:30-34` calls only `GET /api/state`.

## FRONTEND-5 (low): partial regression of R-44: the restart banner is drawn once and never updated by the poll, so "รีสตาร์ตเลย" can stay on a stopped bot

- **Where:** `public/js/main.js:55` (banner, only in `renderShell`), `:164-171` (the poll swaps the pill and buttons and re-renders only on overview/access); `server.ts:749` (`/api/status` has no `needsRestart`); `public/js/pages/bot.js:41-42` (client override `app.S.needsRestart = false`).
- **Problem:** The R-44 fix ("use `S.needsRestart` only") holds at render time. The poll never refreshes `needsRestart` or the banner, and on most pages it never re-renders it.
- **Scenario:** On the บอต page, after a model change, the banner shows "รีสตาร์ตเลย". The bot then stops (crash, or its window closed). The poll turns the pill to ออฟไลน์ and the top button to เปิดบอต, but the banner remains. Clicking it sends `POST /api/bot/restart` to a stopped bot, which is the D-8 case: it starts the bot and DMs the owners. After an external `restart-bot.cmd`, the banner also stays on overview, because `S.needsRestart` stays true.
- **Root-cause fix:** Send `needsRestart` in `/api/status`. Render the banner in a `[data-restart-banner]` slot that `pollStatus` refreshes like the pill. Drop the client override in `bot.js`.
- **Evidence:** The code lines above. `pollStatus` updates only `[data-status-pill]`, `[data-bot-actions]` and `[data-bot-actions-card]`. `discord-bot.ps1:670`: `'restart' { Stop-Bot; Start-Sleep -Seconds 2; Start-Bot }`.

## FRONTEND-6 (low): the `workspace` group is assigned to the บอต page, which never renders it; the placement test passes without checking this

- **Where:** `public/js/forms/placement.js:7` (`workspace: 'bot'`); `public/js/pages/bot.js:32` (renders only `renderGroup(store, 'bot')` plus a hand-written card from `S.workspaces`); `tests/settings/renderer.test.ts:91-96`; `docs/HANDOFF.md:239`.
- **Problem:** `placement.js` promises that "a new setting always has a place", and HANDOFF says a new setting is one schema entry. A new, non-locked leaf added to the `workspace` group would appear on no page. The test only checks that `pageOfGroup(g)` is one of the page ids. It never checks that the page renders the group.
- **Scenario:** W1 adds `workspace.switchMode` (not locked). It renders nowhere and cannot be edited.
- **Root-cause fix:** Have each page render `groupsOnPage(<page>, store.groups())` in addition to its own cards, or drop the `workspace` mapping so it falls to ระบบ. Change the test to render each page with a stub `app.S` and assert `data-group="<id>"` for every group assigned to it.
- **Evidence:** Scratch test: `PAGE_OF_GROUP bot: ["bot","workspace"]`, while the bot page renders groups `["bot"]`.

## FRONTEND-7 (low): the R-12 lock on `remote.oauthBaseUrl` exists only in the page, has a race, and a disabled field hides the discard button for an edit already staged

- **Where:** `public/js/pages/access.js:27-28, 42, 51, 80-82, 95-99`; `public/js/forms/render.js:72` (no foot when disabled); `settings-app/lib/settings/cutoff.ts:86-88` (cut-off only for the Funnel door).
- **Problem:** The lock depends on a module variable that only `mount()` fills, after a PowerShell `funnel-status` run. On first render, and whenever `/api/funnel` fails (`funnel = null`), the field is editable even if Funnel is serving. The server checks only the session that came in through Funnel. Changing the address from this PC or from Cloudflare cuts off every Funnel session (the public listener answers only the saved host). The only warning is the generic high-risk confirm. If a draft was typed before the lock, the field turns disabled with no "ยกเลิกการแก้" button, yet the save bar still lists the draft and will send it.
- **Scenario:** The owner opens การเข้าถึง on the PC, and tailscale is slow, so `/api/funnel` errors. The owner edits the address, saves and confirms the generic text. Every owner who uses the Funnel door now gets 421.
- **Root-cause fix:** Make the server own the rule. While the last funnel-status says ours && public, the cut-off check should treat any change of `remote.oauthBaseUrl`, from any door, as one that ends Funnel sessions. On the page, start the field disabled until the Funnel state is known, and drop the field's draft (or keep its discard button) when it becomes disabled.
- **Evidence:** The code lines above. `cutoffText` checks `door.viaPublic` only.

## FRONTEND-8 (low): `oauthBaseUrl` lost its trailing-slash cleanup when editing moved from `PUT /api/oauth` to `PATCH /api/settings`

- **Where:** `server.ts:896` (old route: `.trim().replace(/\/+$/, '')`); `settings-app/lib/settings/schema/remote.ts:36-39` (schema only trims).
- **Problem:** The page now edits the field through PATCH. The schema rejects any value whose `origin !== v`, so pasting the address as browsers and Tailscale show it (with `/`) now fails, where the old card accepted it.
- **Scenario:** The owner pastes `https://pc.tail1.ts.net/` and saves. The answer is 400 "ต้องเป็น https://ชื่อโฮสต์ อย่างเดียว (ไม่มี path)".
- **Root-cause fix:** Normalize in the schema (a transform that strips trailing `/`), so both routes and the migrations agree.
- **Evidence:** Scratch test: `applyChanges([{path:'remote.oauthBaseUrl', from:'', to:'https://pc.tail1.ts.net/'}], …)` returned 400 with that message.

## FRONTEND-9 (low): a failed or cancelled quick fix leaves a staged edit in the save bar; on a read-only file it reports success while doing nothing

- **Where:** `public/js/forms/save.js:160-163` (`saveNow`), `:127` (`if (!changes.length) return true`); `public/js/forms/store.js` `set()` ignores edits when `readOnly` or locked; `public/js/pages/overview.js:113`.
- **Problem:** `saveNow` writes into the shared draft and then saves. If the save throws (network, 400) or is cancelled (409 dialog), the draft remains. From then on it shows in the save bar on every page and arms `beforeunload`, although the owner only clicked a one-shot "เปลี่ยนเลย". When `store.set` refused the value, `saveSettings` gets no changes and returns `true`, and the button does nothing visible.
- **Scenario:** The owner clicks "เปลี่ยนเลย" on overview with the PC offline. A danger toast appears, and then "ยังไม่บันทึก 1 รายการ: นโยบาย DM" follows them across pages.
- **Root-cause fix:** In `saveNow`, remember the previous draft of the path, restore it when the save returns `false` or throws, and return `false` with a toast when `store.set` did not create a draft.
- **Evidence:** The code lines above.

## FRONTEND-10 (low): the overview warning for invalid values in the file always links to ระบบ

- **Where:** `public/js/pages/overview.js:57-58`.
- **Problem:** The "ดู" button is `href="#/system"`, but invalid values are shown under their own fields, mostly on other pages (`triggers.custom` on ห้อง, `remote.*` on การเข้าถึง). The ระบบ page shows only `fileInvalid()` entries.
- **Scenario:** A hand-edited bad regex in `triggers.custom` produces the warning. "ดู" opens ระบบ, which does not show it.
- **Root-cause fix:** Link to `#/${pageOfGroup(bad[0].group)}`, or list one link per page.
- **Evidence:** `placement.js` assigns `triggers` to channels. `system.js` renders `fileInvalid()` only.

## FRONTEND-11 (low): badges show fixed schema intent, not what a save will do: "ต้องยืนยัน" on downgrades (D-14), none on effort, and "ต่อ workspace" on values that are not per-workspace

- **Where:** `public/js/forms/render.js:19` (choice badge from `o.risk` alone); `settings-app/lib/settings/service.ts:190-195` (server skips the confirm when the rank does not rise); `public/js/forms/schema.js:74, 93` (`SCOPE_LABEL`); `lib/settings/schema/bot.ts` (`scope: 'workspace'` on model, effort, permissionMode and sessionName); `public/js/pages/bot.js:22` ("(ยังไม่ใช้)" per profile).
- **Problem:** While Fable is saved, Opus still shows "ต้องยืนยัน" although choosing it is a downgrade that the server no longer confirms. The `bot.effort` seg shows no badge although xhigh and max do ask. The badge "ต่อ workspace" on model and effort says per-workspace, while the Workspace card (R-53) says the per-profile model and effort are not used.
- **Scenario:** The owner reads the badges as what the bot does and is told two contradicting things on one page.
- **Root-cause fix:** Compute the confirm badge from the saved value's rank the way `riskGate` does, and render it for seg options too. Hide or rename the `workspace` scope badge until W2 makes the scope real.
- **Evidence:** The code lines above.

## FRONTEND-12 (low): the pairing confirm says "บทบาท viewer" even when the approval will make the person the first owner (R-4 wording)

- **Where:** `settings-app/lib/notices.ts:18-29`; `server.ts:436-440` (no owners → the approved sender becomes owner); `public/js/pages/people.js:86-90`.
- **Problem:** The R-4 confirm is written from real state, except the owner count. With `owners: []` (first run, local-key session from settings.cmd), approving grants owner: app access from anywhere, removing others, approval buttons. The dialog promises viewer. Only the toast afterwards says owner.
- **Scenario:** First run on the PC: the owner signs in with the key and approves the first pairing request. The person becomes owner.
- **Root-cause fix:** Pass the owner count to `pairingConfirm` and say "จะเป็น owner คนแรก (เข้าแอปนี้ได้จากทุกที่)", or never promote implicitly and use the explicit "ตั้งเป็น owner" flow.
- **Evidence:** Scratch test: `pairingConfirm(...)` text contains "(บทบาท viewer)" whatever the owner count, because the function has no input for it.

## FRONTEND-13 (low): toast announcements, toasts covering the save bar, and the phone padding that drops the safe-area inset (R-51/R-52 follow-ups)

- **Where:** `settings-app/public/index.html:15` (`aria-live="polite"` removed from `#toasts` in `bf4a968`); `public/js/core/ui.js:7-15`; `app.css:266, 304` (toasts) vs `app.css:339` (save bar); `app.css:295` vs `:82`.
- **Problem:**
  1. Each toast is now a new element that already has its text when it gets `role=status|alert`. Assistive technology reliably announces only live regions that already exist (role=alert is the usual exception), so polite toasts such as "บันทึกแล้ว" may go unannounced. PLAUSIBLE: by reading, not tested with a screen reader.
  2. Toasts and the sticky save bar are both pinned to the bottom. On phones the toast spans the full width over the save bar for 3.5–6.5 s, right after a save. Clicks pass through, but the bar is covered.
  3. The ≤900px `.content { padding: 16px 12px 56px }` overrides the safe-area bottom padding that S2 added.
- **Root-cause fix:** Keep one persistent polite region (and one assertive region) and append toast text into them. Lift `.toasts` above the bar while it is visible (e.g. `body:has(#savebar:not([hidden])) .toasts`). Add `env(safe-area-inset-bottom)` to the mobile `.content` rule.
- **Evidence:** The diff `fba9d88..HEAD` of index.html and app.css.

## FRONTEND-14 (low): logout, an expired session and a key rotation drop unsaved edits without asking, and `beforeunload` then fires on the login page

- **Where:** `public/js/login.js:19-23` (`showLogin`: `app.S = null`, the store is untouched), `:101-104` (`logout`); `public/js/pages/access.js:129, 145`; `public/js/forms/save.js:95-99`.
- **Problem:** Clicking ออกจากระบบ (or revoking the current device, or rotating the key) gives no warning when the store holds drafts. The drafts stay in memory but cannot be saved. When the owner then clicks "เข้าสู่ระบบด้วย Discord", the browser asks "Leave site?" about edits that are already unreachable.
- **Root-cause fix:** Confirm logout, revoke-current and rotate-key when `store.dirtyCount() > 0`. When `showLogin` runs, either tell the owner N edits were not saved and discard them, or keep them for after login.
- **Evidence:** The code lines above.

## FRONTEND-15 (info): the JSON fallback widget replaces invalid typed text with the old value

- **Where:** `public/js/forms/save.js:84` (`setErrors` then `rerenderField`); `public/js/forms/render.js:43`.
- **Problem:** On `change` with invalid JSON, the field is re-rendered from `store.value`, so the owner's text is replaced while the error shows. No current leaf uses this widget (scratch run: no `json` or untyped leaf), so this only affects a future setting type.
- **Root-cause fix:** Show the error without re-rendering the textarea (as `refreshChrome` does), or keep the raw text in the draft.
- **Evidence:** The code lines above and the scratch widget listing.

## FRONTEND-16 (low): the docs still describe the page before S2, and the S2 commit claims GAPS UI #1/#2 are done

- **Where:** `docs/HANDOFF.md:213-225` ("ถัดไปทันที … S2"), `:276`; `docs/PROGRESS.md:20` (S2 "ถัดไป"); `docs/VERSIONS.md:64` ("หน้าเว็บยังใช้การ์ดเดิม (S2)"); `docs/GAPS.md:19, :65`; commit `bf4a968` and `save.js:1-2` ("GAPS UI #1, #2").
- **Problem:** None of these docs changed after `5daba5d`, so they say the page still uses the old cards and endpoints. The code comment and the commit say both GAPS UI items are fixed, but #1 still holds for the hand-written cards (FRONTEND-2) and #2 is ineffective (FRONTEND-1).
- **Root-cause fix:** Record S2 in VERSIONS, PROGRESS and HANDOFF. In GAPS, mark UI #1 fixed for generated settings only, and keep #2 open until FRONTEND-1 is fixed.
- **Evidence:** `git log -- docs/HANDOFF.md docs/PROGRESS.md docs/VERSIONS.md docs/GAPS.md` ends at `5daba5d`.

## FRONTEND-17 (info): dead code left by the move from app.js

- **Where:** `server.ts:787-794` (PUT config), `:804-808` (dm-policy), `:850-856` (triggers, delivery), `:884-900` (remote, oauth), `:932-945` (remote-emails, notify); `public/js/core/ui.js:103` (`export { esc, raw }`, never imported); `public/js/forms/render.js:43` (`data-json` attribute never read); `public/js/core/api.js:41-42` (comment says `withConfirm` also serves PATCH, but `save.js` has its own loop).
- **Problem:** The page calls none of the legacy settings routes any more. A grep of every `api(...)` call in `public/js` shows only PATCH for settings. Only `tests/*.ps1` use them, yet each one must keep matching the gate and cut-off rules of PATCH.
- **Root-cause fix:** Move `local-api-test`, `staging-test`, `funnel-test` and `http-test` to `PATCH /api/settings` and delete the routes (HANDOFF:224 plans this). Remove the unused exports and attribute.
- **Evidence:** The grep of endpoints in `public/js`, and the grep of the legacy routes across `tests/`.

## FRONTEND-18 (info): the Funnel button checks only the client secret; the server also needs the client ID

- **Where:** `public/js/pages/access.js:93` (`disabled` when `!O.secretSet`), `:34` (notice uses `secretSet` only); `server.ts:911` and `lib/oauth.ts:33` (`oauthReady` = clientId && secret).
- **Problem:** With a secret but no client ID, the button is enabled. The server then answers 400 "ตั้ง Client Secret ก่อน", which names the wrong missing piece. The card's own pill already checks both (`access.js:32`).
- **Root-cause fix:** Gate on `O.clientId && O.secretSet` and name what is missing.
- **Evidence:** The code lines above.

---

## Checked and fine

- **XSS:** every `innerHTML`, `outerHTML` and `insertAdjacentHTML` sink goes through `frag(html``)`, which escapes all interpolated values and attributes (`core/html.js`). Toasts use `textContent`. Selectors use `CSS.escape`. `icon()` names and classes are constants. Avatar and tunnel URLs are escaped, and CSP `script-src 'self'` with a limited `img-src` stays. `renderer.test.ts:72-78` checks the escaping for real.
- **Renderer vs `GET /api/schema`:** `leavesOf` finds exactly the server's `LEAVES`, nested `security.rateLimits` included. Every leaf maps to a known widget. The current schema has no untyped or JSON leaves, and every number leaf is an integer with min/max (so the `exclusiveMinimum + 1` shortcut is never wrong today). `x-*` metadata, `defaults`, `groups` and `locked` match what the page reads.
- **428 loop in `saveSettings`:** confirmations accumulate, the server's Thai titles and texts are shown, the loop is capped at 5 rounds, and 400 `issues` land under their fields.
- **The 409 dialog in isolation:** keep mine or take theirs works, and cancel keeps the edits.
- **Funnel flows (D-12/D-13):** the enable confirm names `f.url`. A rename 409 shows the server's title "ใช้ที่อยู่ Funnel ใหม่?". Turning Funnel off from the Funnel door gets the server's 409. `rotate-url` shows one dialog and sends `confirmCutoff` only for the Cloudflare door, which matches `!local && !viaPublic` on the server.
- **Pairing and users (R-4/D-1/D-2):** approve sends `role: 'viewer'`. The confirm is written by the server with ID, @username and approval mode, and is marked danger unless dontAsk. New users start with DM off. Leaving the owner role turns DM off.
- **37 UI text corrections (D-frontend table):** #1–#36 are present, in the schema texts (`schema/access.ts`, `bot.ts`, `notify.ts`, `remote.ts`) or in the pages (`people.js`, `channels.js`, `access.js`, `login.js`, `overview.js`, `permissions.js`). Toasts now come from server effects (`saveMessage`, `posted`, `willNotify`). #37 ("มีผลหลังรีสตาร์ต" on permissions) is kept, as the table said, and is still UNVERIFIED in `docs/research/settings-catalogue.md:115`.
- **R-49:** network, 421 and non-JSON errors map to Thai text. `confirm-link` drops the token only on 410 and treats 429 as "slow".
- **R-46/R-47/R-53/D-7:** the guard shows its real state, the notify-hook warning uses `notifyEffective`, an invalid workspace shows as danger, and the simulator returns `both` when a trigger also matches.
- **Save bar and beforeunload for generated fields:** drafts survive hash navigation and re-renders. Discard, reset (`to: null`) and the dirty marker refresh without stealing focus.
- **Mobile:** `dvh`, 16px inputs at ≤900px, the closed nav is `visibility:hidden` (out of the tab order), the save bar wraps, and the dirty-field negative margin (13px) fits inside the 16px card padding.
- **Module graph and serving:** `index.html` loads `/app.js` as a module, `server.ts:58` serves `js/**/*.js` from a glob taken at start, and the browser build bundles all 22 modules. CI builds the `app.js` entry, so import and export errors fail in CI.
- **Tests:** `bun test ./tests/settings/` passed 263 tests, and `scripts\ci\checks.ps1` passed 6/6.
