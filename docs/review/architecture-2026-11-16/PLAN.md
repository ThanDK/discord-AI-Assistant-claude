# Restructure plan: one central service, one adapter per outside owner, gates that make the work end

**Basis.** The 10 principles, the 6 surveys, and a few read-only checks of my own (each is marked "checked"). I ran nothing except greps, reads and wc.

## 1. Root cause

1. **No adapter between the app and its outside owners.** Nothing stands between the app and its two outside owners, Claude Code and Discord. Their facts are typed by hand into the schema, the contract, store.ts, the script and the pages:
   - effort levels: schema/bot.ts:9, project.ts:29, director.ts:61-67
   - advisors: contract/models.ts:79
   - channel types: discord.ts:140, progress-rooms.ts:179

   Each fact has two to five keepers (Ports and Adapters with an anti-corruption layer; DRY, Pragmatic Programmer tip 15).
2. **Dependencies point outward.**
   - store.ts (723 lines, 42 run-time importers) is both the file layer and the guard-policy and lockdown domain. It also builds its paths when it is imported (store.ts:24-47).
   - So it cannot use the validated settings and reads the raw file instead (store.ts:255-286, 539, 580).
   - That creates a second config reader and the three import cycles (Dependency Rule; SRP; ADP; Parse, don't validate; Composition Root).
3. **The core names its features, and nothing checks it.**
   - The shared core names its features instead of letting them register.
   - Its only "central service" is a switch on setting-path strings (server.ts:331-345) that must match by hand what store.ts reads.
   - No automatic check holds any of this.

   So a fix in one copy leaves the other copies behind, and the loop never ends (Open-Closed Principle; architecture fitness functions).

## 2. Target architecture

**Layers, inner to outer:** infra → sources → settings → domain → commands → delivery → entry.
Beside them sit:
- **contract**, a leaf: API shapes and ids, plus a read-only re-export of the guard's ids
- **web**, the Angular pages
- the frozen **guard**
- **discord-bot.ps1**

**Rules.** Each rule becomes a gate in section 5.

| Rule | Principle and source |
|---|---|
| R1. Imports point inward only. contract imports only zod. | Dependency Rule, blog.cleancoder.com/2012/08/13 |
| R2. Each outside owner has exactly one folder, sources/&lt;owner&gt;/, and only that folder holds the owner's names and values. sources/ imports only infra. | Ports and adapters, alistair.cockburn.us/hexagonal-architecture; anti-corruption layer, learn.microsoft.com |
| R3. Only settings/gate.ts reads or writes these files: bot.config.json, the plain keys of access.json, roles.json, guard.json, and the bot's .claude/settings*.json. | Parse, don't validate (lexi-lambda.github.io) |
| R4. Nothing below commands/ imports commands/&lt;x&gt;, and commands never import each other. The core offers registries instead. | Open-Closed, blog.cleancoder.com/2014/05/12 |
| R5. No run-time import cycles. | Acyclic Dependencies Principle |
| R6. No file I/O and no environment reads at import time. The entry files (server.ts, cli/*.ts, hooks/notify.ts, hooks/audit.ts) build the paths, the gate and the ports. They also register the domain's derived-file writers into the gate. That dependency is inverted, so settings/ never imports domain/. | Composition Root, blog.ploeh.dk 2011 |
| R7. web/ imports only lib/contract/** and lib/commands/*/contract.ts. One root service in web core/ gets model, effort, advisor, server and room choices from /api/schema. | angular.dev/style-guide and the DI guide |
| R8. hooks/guard.ts imports only node: modules and the type from ./guard-rules. The app's copies of guard rules live only in domain/guard-contract.ts, held to the guard by vector tests. | DRY plus fitness functions |
| R9. Rules shared with discord-bot.ps1 live in one JSON file that both sides load, as lib/child-env.json already is (discord-bot.ps1:210). | DRY |

**Modules (where the code is now → where it goes).**

- **infra/**
  - paths, json-file and windows ← store.ts:24-152 and :723. json-file gets an async retry in place of the Atomics.wait at store.ts:82.
  - devlog ← devlog.ts
  - run-script ← script.ts
- **sources/claude-code/**
  - info (models, effort levels, advisors, plan) ← claude-models.ts, account.ts:67-142
  - sessions ← usage.ts:91-112, transcripts.ts
  - settings-file ← store.ts:514-654
  - agents ← progress-files.ts:161-182
  - permission-rules ← rules.ts:24, round-rules.ts:22-29
- **sources/discord/** (api, model, directory, messages, gateway) ← discord.ts, discord-perms.ts, gateway.ts, slash.ts:138-176 and 344-365, system-dm.ts:126-149, progress-rooms.ts:216-337, oauth.ts:68-74.
- **sources/discord-plugin/** ← store.ts:384-404 and 489, rooms.ts:55-98, pairing.ts:76-95, system-dm.ts:45-51.
- **sources/** (the other outside owners)
  - git and github ← memory.ts:19-85, game-repos.ts:23-153 and 294-354, memory-git.ts, git-head.ts, git-explain.ts
  - anthropic-prices ← contract/models.ts:19-59, usage.ts:33
  - bot-script ← the 17 call sites of runScript
  - cloudflared and tailscale ← tunnel.ts, routes/remote.ts:42-73
  - formats ← office-text.ts, image-size.ts
- **settings/**
  - gate ← service.ts plus store.ts:163-298 and 433-459
  - schema: core sections only
  - live ← live-options.ts
  - migrations, with each step frozen
  - derived ← server.ts:331-345
- **domain/**
  - guard-policy, pure ← project.ts, store.ts:494-560 and 642-655
  - guard-contract ← contract/models.ts:9, schema/bot.ts:9, schema/roles.ts:44, game-repos.ts:119-131
  - permissions ← store.ts:498-701, requests.ts:43-100
  - people and roles ← people.ts, roles/*, store.ts:441-485
  - workspaces, switch and bot-process ← store.ts:300-357, workspaces.ts, botctl.ts, server.ts:234-261
  - rooms, servers, notices, cost, confirm-gate and auth
  - health-checks ← web i18n/checks.ts:120-145
  - the services memory-repo and game-mirror
- **commands/**: registry, index (the one list of commands), on, off, clear, help, status and progress-record.
- **delivery/**
  - http ← server.ts:540-718
  - routes/&lt;subject&gt; ← routes/*.ts, roles/routes.ts
  - views/state ← server.ts:375-477
  - discord/{interactions, cards, owner-notices, dm-sweep, pairing-watch}
  - errors ← store.ts:77
- **web/**: core/edit (one ResourceEditor), core/pages (one page registry), core/i18n (words only), features/commands/progress-record.

**Decisions.**
- GUARD_MODELS lives in domain/guard-contract. It is the frozen guard's rule, not a fact from Claude Code, and the pages never need it.
- The workspaces↔botctl cycle ends by moving preflight to domain/switch, and by replacing syncActiveSteps with the botFiles each command declares in the registry.

## 3. Rewrite vs move

| Rewrite | Why moving is not enough |
|---|---|
| settings/gate | The raw normaliser and the schema repair disagree (store.ts:255-276; roleDefs throws away all roles on one error, :410). Raw writes skip validation, the conflict check, the risk gate and the devlog (:286). The schema has no owners, guildIds, roomAccess, notifyFor or clientId. |
| settings/live and the model field | An if-chain keyed by path (live-options.ts:49-85) ignores meta.live (schema/bot.ts:38,42). The advisors list is dropped (account.ts:104-115). |
| settings/derived | server.ts:331-345 must match by hand what store.ts:539 and :580 read. |
| domain/guard-policy | One write reads the config about nine times (store.ts:539). |
| A store for Claude Code's facts, with a change event | A read writes the guard policies (account.ts:140), and the script reads the file back (discord-bot.ps1:486-490, 1063). |
| commands registry and the slash split | The command list exists in five copies (slash.ts:40-58, 211-216, 237; i18n/rooms.ts:11-18; checks.ts:19), plus schema/roles.ts:9-21. |
| progress round, persisted | Round state lives in module memory and is lost on restart (progress-hooks.ts:68; progress-announce.ts:92-94). |
| progress protocol and reading | cursor.json is read four ways, and each format's writer and parser sit in different files (progress-rooms.ts:566-586; progress.ts:256-263). |
| sources/git runner | Four runners with different hardening (memory.ts:73-85; game-repos.ts:78-94, 310-320; memory-git.ts:25-32). |
| sources/discord | Callers build Discord paths and read `any`. The caches never invalidate (discord.ts:93-173). The gateway limits are typed by hand (gateway.ts:22) although :164 already reads session_start_limit. |
| bot-process and bot-script | The .cmd launchers bypass the journal and the lock (discord-bot.ps1:1194, 1945-1967). There are 17 untyped script calls, and powershell.exe is found by name (script.ts:63). |
| server.ts split | 815 lines with about ten concerns; rules are built inside fullState (:375-477). |
| people, roles and auth | roles.json has three writers (people.ts:55-105; roles/service.ts:124; store.ts:484). One new guard group resets every custom role (schema/roles.ts:87, 99-102). auth.ts does I/O at import (auth.ts:28-38). |
| notifyFor and the preflight lockdown check | notifyFor bypasses the gate (store.ts:195-225). The preflight check has drifted from lockdownState (workspaces.ts:239 vs store.ts:606, 651). |
| pages | Seven separate save paths (permissions-page.ts:79-191, roles.store.ts:108-154, servers-card.ts:59-115, progress-cards.ts:332-433, user-dialog.ts:120-137, room-dialog.ts:71-82, workspaces-page.ts:72-158). Domain rules live in pages (checks.ts:120-145, director-ready.ts:54-96, people-draft.ts:14-31). |
| test base | The test root is fixed at import (setup.ts:1-3; store.ts:33). Tests depend on run order (pages.flow.ts:63-105, 354-429; pages.look.ts:213-216; web-contract.test.ts:67-77; ADR-021:60). |

**Move only** (imports change, logic does not):
- the infra pieces and devlog
- office-text, image-size, git-explain, git-head, asset-ledger and game-files
- the progress.ts shapes and the progress-report.ts checks and renderers
- discord-perms, cutoff, meta, leaves and the prices
- the GitHub name rules
- the permission presets and lockdown (store.ts:498-701), and syncOwners
- roles compile, check and folders, and rules.ts
- the rooms state machine, the DM sweep and the pairing watch
- the contract shapes
- the routes, split by subject

## 4. The command registry and the shared model field

```ts
interface Command {
  id; kind: 'slash'|'message'; slash?: SlashDef   // registered JSON stays byte-identical (slash.ts:344 hash)
  settings?: Section                              // added to the schema root
  needs?(s): { groups; botRules; folders }
  botFiles?(s, home): FileSpec[]                  // steps file, settings file, agent file
  onStart?; onChange?: { paths; run }; tick?: { everyMs; run }
  routes?(api); readiness?(s); busy?(home); help?
}
```

These parts loop over the registry instead of naming a command:
- the schema root
- the role enum, with `lacks(role, cmd.needs)` replacing recordLacks
- slash registration, /help and canUse
- the guard-policy shares
- the server's start, tick and change wiring
- the routes
- the workspace files and the preflight
- the stop/restart question, which replaces requests.ts:102-106
- the route that adds missing rules, which replaces routes/access.ts:100-118
- GET /api/commands, which the pages read

**The model field.** No document defines "all / helper / advisor", so this is my definition, built from ADR-021:49-56 and 64-65. A setting declares `meta.live = { kind: 'model', use }`. settings/live builds its choices from sources/claude-code/info and checks every save against them.
- **`all`** is the bot's own model (bot.model). It offers every model Claude Code lists, with Claude Code's names and order. A paired effort field offers only the levels of the chosen model.
- **`helper`** is a command's subagent (director.progress.model).
  - It offers Claude Code's list filtered to the names the guard accepts (domain/guard-contract), plus 'inherit'.
  - One function, `subagentChoice(setting, botModel, list) → {allowed, runsOn, capped}`, replaces progress-files.ts:119-126, progress-app.ts:88-94 and the subagent part of store.ts:539.
  - The guard-policy builder collects the efforts of every helper field in every command, which replaces project.ts:30.
- **`advisor`** offers Claude Code's /advisor list plus 'off' (discord-bot.ps1:469-473, working copy).

No command and no page writes a model name.

**/progress-record becomes one folder**, commands/progress-record/:
- index
- settings ← director.ts:26-141
- contract ← contract/app.ts:213-281 and round-rules.ts
- protocol (writer/parser pairs with round-trip tests) and check
- render ← progress-report.ts
- round (rewritten)
- reading ← progress-rooms.ts
- readiness ← progress-app.ts and director-ready.ts
- routes ← routes/workspaces.ts:73-111
- bot/steps.md

/status becomes commands/status. The memory repo stays a domain service, because worker tasks share it (director.ts:1-4).

**Adding a new command** takes a new folder, one line in commands/index.ts and one line in the web page registry. Those two lines are registration lists, not logic. The arch-literals gate fails if the command's id appears anywhere else.

## 5. CI

No new dependency. I decline dependency-cruiser (proposed by the pages survey): knip, ESLint and Bun already cover what it checks, and its latest version is under 14 days old.

| Gate | What it checks | Tool |
|---|---|---|
| arch-graph | R1, R4, R5, R7 and R8 as forbidden edges; cycles (Tarjan); fan-in ceilings | `Bun.Transpiler.scanImports` in tests/arch, run by the settings gate (bun.com/docs/runtime/transpiler) |
| arch-literals | R2: an outside owner's values appear only in its adapter | TypeScript compiler API (already installed) |
| lint (existing gate) | R3 (importNames such as readConfig and CONFIG_FILE); R7; R8 through the config, so the guard file is not touched; no command imports another | `no-restricted-imports` in per-folder blocks of eslint.config.mjs |
| knip (installed, not wired to any gate today) | cycles as errors; unused files and exports, which catches dead copies left after a move; include web/ (knip.json:12 ignores it today) | knip 6.43.0 |
| mirrors | each copy that cannot be removed, against its one authority | vector JSON files run against the real guard, discord-bot.ps1 and the app |
| strict | strict TypeScript per folder, with a shrink-only list (tsconfig.json:9 is strict: false today) | tsc |

**How the loop ends.**
- tests/arch/baseline.json holds one number per rule, for example 3 cycles, 17 readConfig importers and 42 store.ts importers.
- A gate fails when the measured count differs from the baseline in either direction, so every fix must lower the number in the same commit.
- The work is finished when the file is deleted and every rule is absolute.

**How a hand-written list of an outside owner's facts fails.**
- arch-literals keeps no banned list of its own, which would be one more copy. It takes its values from the adapters, the Claude Code fixture, the registry's ids and sources/discord/model.ts.
- It flags these anywhere outside their owner:
  - any model id or alias
  - `mcp__plugin_discord`
  - a command id
  - a channel-type number compared with `.type`
- Effort names are flagged only when two or more appear in one array, union or set of object keys, because 'low', 'medium' and 'high' are also risk words (meta.ts:18).

**Mirrors.** They replace the tests that run regexes over source text (models.test.ts:36-50; guard-roles.test.ts:493-515) and cover:
- effort names. Checked: models.test.ts pins only GUARD_MODELS and the name rules, not EFFORTS against guard.ts:360.
- SECRET_TEXT, which has already drifted (workspaces.ts:22)
- SECRET_FILE against ALWAYS_DENY (store.ts:494)
- the protected folders (folders.ts:14)
- the role-folder rule, which exists in three copies
- the permission presets, run through the real guard
- the plugin's tool names
- the script's rules, through shared/script-contract.json

**Changes to existing gates and tests.**
- A skipped gate fails CI, and fails pre-push unless a flag is passed (checks.ps1:168-169, 237, 265-266, 293).
- Drop the coverage exemption for decorated files (coverage.ts:33, 42).
- The 80 mutation lists (1,060 path-keyed strings, checks.ps1:141-143) move with their code; rename the five whose names do not match their source.
- The fixed route counts (server-routes.test.ts:24) become a route registry read as data.
- The 18 test files that assert exact source text become behaviour tests.
- Each describe in flow and look gets a fresh fixture, and each test gets createGate(root).
- directory.invalidate() replaces moving the clock (discord.test.ts:17-25).
- Typed fixtures are built from defaults() plus SCHEMA_VERSION; about 38 files type $schemaVersion by hand today.
- dm-peek.ts and the production suites move to scripts/ops.

## 6. Stages

Do the work in a separate git worktree. The bot's hooks run from the data folder's checkout (store.ts:70-75), and notify.ts loads lib/store, lib/discord and lib/notices (notify.ts:8-10). Every commit leaves CI green.

Every stage also keeps these unchanged:
- bot.config.json keys are only added, and SCHEMA_VERSION is not raised.
- guard.json bytes stay identical (golden test).
- The registered slash JSON stays identical.
- Nothing fetches in the memory clone.
- The notice words stay the same.
- The path-keyed test files move in the same commit as their code.

| # | Work | Done when (checked by) | Size (files, lines) | Bot / guard |
|---|---|---|---|---|
| S0 | Settle the uncommitted discord-bot.ps1 advisors edit and the bot/.claude/settings.json edit (owner's call). Add every gate from section 5 with its baseline. Isolate the flow, look and web-contract tests. Make SKIP fail. | CI green at the baseline; those suites pass in reverse order; the ADR-021:60 order failure is fixed | ~6 new files, ~500 lines; ~1,260 test lines edited | none |
| S1 | Leaf infra/; git constants moved to sources/git; claude-models depends on infra only; preflight moved to domain/switch | cycles go from 3 to 0, and the cycle rule becomes absolute | ~10, ~500 | none (notify.ts keeps the same import names) |
| S2 | Mirrors and script-contract.json. Fix the drifted copies: SECRET_TEXT, the preflight lockdown check, TOOL_NAME (director.ts:37 vs roles.ts:50), sameRemote, the instruction-file lists, the GitHub '.'/'..' rule | mirrors gate green with no regex over source text | ~15, ~700 | none |
| S3 | Claude Code adapter, facts event, live model field, advisors (script, adapter, contract and tests in one commit), prices, effort written into launch.json | model and effort literals at 0 outside their owners; guard.json bytes equal | ~12, ~1,000 | restart the bot once, through tests/detached.ps1 |
| S4 | The settings gate is the only reader and writer; the schema covers every key; callers move one file at a time; AppState.config is removed | raw readers go from 16 to 0 (notify.ts waits for S5); a lost-update test passes | ~25, ~1,500 | none |
| S5 | Split store.ts into domain/*; the derived-file registry, confirm-gate, auth, and people/roles; notify.ts gets its own composition root (or a shim, see section 8) | store.ts deleted; fan-in baseline met | ~22, ~1,700 | stop the bot while the data checkout is updated |
| S6 | sources/discord and discord-plugin; domain rooms, servers and notices; delivery/discord | Discord literals at 0; registration hash unchanged; the gateway.json path and its write before IDENTIFY unchanged | ~18, ~2,500 | restart the app only |
| S7a | Registry; /on, /off, /clear, /help and /status; slash split | command names appear only in commands/ | ~10, ~900 | restart the app |
| S7b | /progress-record moved into its folder; services memory-repo and game-mirror | progress names and imports outside the folder at 0 | ~25, ~4,900 | deploy between rounds |
| S7c | Round, protocol and reading rewritten as one persisted state machine | a restart mid-round keeps the state (test); round-trip tests pass | ~6, ~1,500 | deploy between rounds |
| S8 | bot-script; bot-process with a lock the script and launchers share; server.ts split; routes per feature | the launchers honour the journal (test); server.ts only wires | ~20, ~2,800 | stop the bot; start it through tests/detached.ps1 |
| S9 | Pages: contract-only imports, ResourceEditor, page registry; the server sends checks, commands and limits; x-page and x-requires meta | the 7 non-contract imports go to 0; the 7 save paths become 1 | ~45 of 83 files; ~4,000 of ~6,700 lines | restart the app |
| S10 | Strict TS everywhere; mutation lists and reads.json regenerated | baseline.json deleted | tests only | none |
| G | **Needs the creator to reopen the guard.** Check model and effort names by shape (guard.ts:359-360, 374-375); per-role shell rules (:584-586); drop the legacy fallback (:487-498); a JSON refusal that check.ts can parse; move guard-rules out of hooks/ (:31) | the GUARD_MODELS and EFFORTS copies deleted | guard.ts, 967 lines | **bot stopped during the edit** (ADR-021:66) |

## 7. Gaps and contradictions

**Read by no survey:**
- lib/logs.ts (83 lines)
- lib/transcripts.ts (69 lines, grep only)
- lib/machine.ts (216, partial)
- cli/machine.ts (212, grep only)
- scripts/machine.ps1, quick.ts, mutate.ts and check-toolchain.ps1
- tests/guard-test.ts (513 lines)
- the bodies of about 70 settings tests, and tests/*.ps1
- web index.html and the style files
- the installed Discord plugin
- ADR-015, ADR-018 and ADR-020

**Contradictions between sources:**
- The principles say web/ imports only lib/contract "as it does today". Checked: it also imports lib/notices (access-page.ts:6), lib/settings (role-draft.ts:3, roles-page.ts:8, roles.store.ts:3) and hooks/guard-rules (i18n/roles.ts:3, roles-page.ts:7).
- readConfig counts are 13, 16 and 18. Checked: 18 files mention it, which is 16 importers plus notify.ts plus store.ts itself.
- 'progress-record' counts are 26 of 71, 28 of 84, 29, and 27 of 76, because the file sets differ. store.ts is given as 723 or 724 lines.
- The access-guard survey treats all of hooks/** as frozen; the brief and the principles freeze only guard.ts.
- GUARD_MODELS gets three different homes in three surveys. Decided in section 2.
- Effort words live on the server (settings-core) or in the pages' i18n (pages survey). Decided: the server sends ids plus Claude Code's own names, and the pages translate the ids they know (ADR-021:50).
- dependency-cruiser is proposed by one survey and declined by the principles. Decided in section 5.

## 8. Risks and decisions for the owner

- **Not run.** No test and no gate was run. That account-script.test.ts:216-260 fails against the working-tree script is inferred from reading only.
- **Not verified:**
  - lost updates between readConfig() and writeConfig()
  - whether the 1 hour at pairing.ts:76 is the plugin's own expiry
  - who owns the "6 per hour" limit (i18n/access.ts:24)
  - whether the data root is this checkout
  - CI's Node version, which toolchain.json does not pin (ci.yml:43)
- **Owner decision: discord-api-types.** It is published by the discord.js team, not by Discord. The default here is a hand-written sources/discord/model.ts that cites Discord's documentation.
- **Owner decision: notify.ts.** If it counts as frozen, a lib/store shim stays as a named, permanent exception in the baseline.
- **Owner decision: two removals.** Remove the persona preview (bot-page.ts:15-43)? Remove the steps file's "app not running" fallback, which hard-codes ThanDK/memory (progress-record.md:142)?
- **Gateway token.** Too many IDENTIFY calls make Discord reset the token, so tests use safe mode only.
- **Roll-back.** The previous release must still read every file contract.
