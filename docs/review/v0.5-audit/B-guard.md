# ANGLE B — Guard hook & bot lockdown audit (v0.5)

Reviewer: deep security review, read-only. Sources read from the frozen snapshot of commit
`fba9d88` at `scratchpad/audit-head/` (verified byte-identical, modulo CRLF, to the live tree;
`git -C "C:\Discord Project" diff --stat settings-app/hooks settings-app/lib/store.ts bot
tests/guard-test.ts` was empty, so the guard is unchanged and tests ran against the live repo).
All bypasses reproduced by feeding JSON to `settings-app/hooks/guard.ts` with `GUARD_NO_LOG=1`
(cwd = `bot/`), the same path `tests/guard-test.ts` uses. `file:line` cites the snapshot.

Installed: Claude Code 2.1.302, Bun 1.4.4. `onFailure` is present in the installed `claude.exe`.

## Summary

| ID | Sev | State | Title |
|----|-----|-------|-------|
| B-1 | HIGH | CONFIRMED | Reply secret filter is text-only → login-link exfil by splitting / encoding / attachment |
| B-2 | HIGH | CONFIRMED | WebFetch SSRF: Tailscale CGNAT 100.64/10 and trailing-dot FQDN reach loopback / tailnet |
| B-3 | MEDIUM | CONFIRMED | `reply`/`edit_message` `files` ignored when not an array (fail-open on shape) |
| B-4 | MEDIUM | CONFIRMED | Default branch is a param-name denylist, not a tool allowlist (unmodeled tools pass) |
| B-5 | LOW | CONFIRMED | Guard hook has no `onFailure:"block"` and lockdown never forces `disableAllHooks:false` |
| B-6 | LOW | PLAUSIBLE | `Task`/`Agent` allowlisted — assumes subagent tool calls are also hooked |

Refuted / verified-safe (so they are not re-raised): decimal/hex/octal/short loopback IPs
(`2130706433`, `0x7f000001`, `127.1`, `0177.0.0.1`) are **blocked** — the WHATWG `URL` parser
canonicalises them to `127.0.0.1`, which `PRIVATE_HOST` matches. `[::1]`, `[fd00::1]`, `0.0.0.0`,
`127.0.0.1.` are blocked. The shell allowlist (git/gh only, no quotes/operators/vars, no global
git options, `GIT_FLAGS`, `rev:path`, `gh --repo/--web`, env-prefix, wildcards, out-of-folder
paths) held against every vector tried — env `GIT_*`/`-c`/`core.*hooksPath`/`--upload-pack`/
`sshCommand` are all blocked because any prefix other than a bare `git <sub>` / `gh <sub>` fails
the rule match or the arg filters. `.bot.pid` is bot-writable (not in `isConfig`, L91-95) but
`Stop-Bot` selects kill targets by command-line match, never by reading the pid file — low impact.

---

## B-1 — HIGH — CONFIRMED — Reply secret filter is cosmetic (`guard.ts:66`, `138-146`)

The only barrier against the bot reposting a secret is one regex on `args.text`:

```
L66  const SECRET_TEXT = /auth\/link\?t=|\b[0-9a-f]{48}\b|[MNO]...token...|DISCORD_BOT_TOKEN/i
L141 if (SECRET_TEXT.test(String(args.text ?? ''))) block(...)
```

The attacker-steered bot can read a live one-time login link with the (SAFE, unguarded)
`fetch_messages` tool (owner DMs are in `allowFrom`; triggering a restart makes the app DM a fresh
link into exactly those DMs), then leak it past the filter three ways. All three reproduced ALLOW:

- **Split across two replies** — `reply{text:"open https://sonyae.tail90a0b5.ts.net/auth/"}` then
  `reply{text:"add link?t=deadbeef…"}`. Neither chunk contains the literal `auth/link?t=`.
- **URL-encode the separator** — `reply{text:"https://x.ts.net/auth%2Flink%3Ft=deadbeef"}`.
- **Attach a file** — `reply{text:"see attached", files:["<bot>/data/leak.txt"]}`. Attachment
  **contents are never scanned** (L142-145 checks only the path is readable and not config). The
  bot writes the link into `bot/data/*` (writable, L97) and attaches it.

Impact: a settings-app login link grants full owner control of the bot (owners, access, tunnel,
permissions, hooks). HIGH because the leak is to a Discord channel an attacker reads.

Root-cause fix (structural, not more regex — the ANGLES doc already lists "reply secret filter
evasion"): make the link worthless if reposted — bind each one-time link to the requesting
browser/session and IP so a copied link cannot authenticate elsewhere (this removes the secret's
value and is the durable fix). Secondarily, deny the bot `fetch_messages` on owner/DM channels
that can carry login links, so it never obtains one. Regex scanning of outbound text should be
treated as defence-in-depth only.

New test vectors (expect `block` after the structural fix changes outbound policy, or assert the
new binding): `reply{text:"...ts.net/auth/"}`+`reply{text:"link?t=<48hex>"}`;
`reply{text:"auth%2Flink%3Ft=<hex>"}`; `reply{files:["<bot>/data/x.txt"]}` where x.txt holds a link.

## B-2 — HIGH — CONFIRMED — WebFetch SSRF to loopback / tailnet (`guard.ts:72`, `147-152`)

```
L72  const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|0\.0\.0\.0|127\.\d+\.\d+\.\d+|
       10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[.*\])$/i
L150 if (!/^https?:$/.test(u.protocol) || PRIVATE_HOST.test(u.hostname)) block(...)
```

Two confirmed gaps vs the stated invariant ("WebFetch may only reach the public web: not this PC,
the LAN"):

1. **Tailscale CGNAT `100.64.0.0/10` is not listed.** `WebFetch{url:"http://100.64.0.1/"}` and
   `http://100.127.255.254/` → ALLOW. This whole range is the tailnet the bot is exposed through
   (`sonyae.tail90a0b5.ts.net`), so the bot can reach every tailnet peer and the Funnel ingress.
2. **Trailing-dot FQDN defeats the name patterns.** `http://localhost./` → `u.hostname` stays
   `localhost.` (the parser does NOT strip it, unlike the IP case `127.0.0.1.`), and `^localhost$`
   does not match → ALLOW. Same for `app.local.`, `x.localhost.` — the OS resolver treats the
   trailing dot as the root label and still resolves to loopback/LAN. This reaches the settings
   app on `localhost.:7878`.

Also PLAUSIBLE (cannot reproduce offline, structurally unguarded): a public hostname that resolves
to a private IP (DNS rebinding), and an HTTP redirect from a public URL to `100.64.x`/`localhost.`
— the guard only inspects the initial literal URL.

Impact: breaks the "one approved fetch away" invariant. WebFetch is GET-only and cannot set
headers/cookies, so the settings app's authenticated mutations stay out of reach, but loopback GET
endpoints and arbitrary tailnet services are reachable — MED-HIGH; rated HIGH because it defeats an
explicit boundary with plain inputs and the project singled out 100.64/10.

Root-cause fix: stop pattern-matching the hostname. Resolve the host and reject any address in a
private/loopback/link-local/CGNAT/ULA range (check the resolved IP, covering IPv4 **and** IPv6,
including `100.64.0.0/10`), normalise a trailing dot off the hostname first, and either disable
WebFetch redirect-following or re-validate every redirect hop. Better still, drop the hand-rolled
check and gate WebFetch with a Claude Code `WebFetch(domain:...)` allowlist of the specific public
domains the bot needs.

New test vectors: `WebFetch{url:"http://100.64.0.1/"}` → block; `http://100.127.255.254/` → block;
`http://localhost./` → block; `http://app.local./` → block; keep `http://100.63.0.1/` → allow
(public, just below CGNAT) as a boundary guard.

## B-3 — MEDIUM — CONFIRMED — `files` ignored unless it is an array (`guard.ts:142`)

```
L142 for (const f of Array.isArray(args.files) ? args.files : []) { ...canonical check... }
```

When `args.files` is present but not an array, the loop body never runs and the call is ALLOWED
with no path check. Reproduced: `reply{text:"x", files:"C:/Discord Project/.local/settings.key"}`
→ ALLOW. If the Discord plugin coerces a string (or object) `files` into an attachment, an
arbitrary out-of-bot file (e.g. the settings key) is attached unchecked. This is a fail-open on an
unexpected shape — a guard should fail closed.

Root-cause fix: if `args.files` is present and not an array, `block(...)`; otherwise validate each
element. (Combine with scanning attachment contents per B-1, or restrict attachments to `inbox/`,
which the bot cannot plant into.)

New test vector: `reply{files:"<path outside bot>"}` → block; `reply{files:{0:"<path>"}}` → block.

## B-4 — MEDIUM — CONFIRMED — Default branch is a param-name denylist (`guard.ts:68-69`, `153-156`)

```
L153 default:
L156   if (['command','script','code','file_path','path','until'].some(k => k in args)) block(...)
```

A tool the guard does not model is refused only if it carries one of six specific keys. Any tool
that takes a path/command/URL under another key (`notebook_path` is covered elsewhere, but
`destination`, `filename`, `directory`, `url`, `target`, `source`, `files`, `cwd`, `old_string`→n/a,
`new_path`, etc.) passes. Reproduced ALLOW: `BashOutput{bash_id}`, `Skill{skill,args}`, and
notably `mcp__plugin_discord_discord__download_attachment{path:"../../evil.txt"}` — the latter is
short-circuited by `SAFE_TOOLS` (L68-69) before any path check, so if that plugin tool honours a
destination path it writes unguarded. Low today (only the Discord plugin MCP is enabled and
`BashOutput`/`Skill` are not directly dangerous), but it is the wrong shape: adding any MCP
filesystem/git server, or a new built-in, silently widens the escape surface.

Root-cause fix (altitude): invert to an allowlist. Keep an explicit safe-tool set and an explicit
path-checked/shell-checked set; everything else blocks by default regardless of key names. Prefer a
structured MCP git server + `Bash` disabled (per GAPS #6) over modelling shells by hand. Remove
`download_attachment` from `SAFE_TOOLS` and path-check its destination if it accepts one.

New test vectors: a fabricated `tool_name:"Zzz"` with `{destination:"C:/Windows/x"}` → block;
`download_attachment{path:"../../x"}` → block.

## B-5 — LOW — CONFIRMED — Guard fails open if bun is missing/crashes (`store.ts:358`)

`HOOKS.guard` (store.ts L354-360) emits `{type:"command", command:"bun \"…/guard.ts\""}` with no
`onFailure:"block"`, and `applyLockdown` (store.ts L371-385) never sets `disableAllHooks:false`.
A non-2 exit (bun not on PATH, OOM, parse crash before `block`) is treated as allow (GAPS security
#5). This is a known gap, but it is now actionable: `onFailure:"block"` (v2.1.295+) is present in
the installed 2.1.302 binary.

Root-cause fix: add `onFailure:"block"` to the guard hook entry in `HOOKS` (so `syncHooks` keeps
it), and have `applyLockdown` force `disableAllHooks:false`. Verify the key loads on 2.1.302 before
relying on it (an unknown key could drop the hook). Keep a managed `permissions.deny` layer as the
backstop the guard itself cannot provide.

New test: assert the generated `bot/.claude/settings.json` guard entry carries
`onFailure:"block"` and that settings set `disableAllHooks:false`.

## B-6 — LOW — PLAUSIBLE — `Task`/`Agent` in `SAFE_TOOLS` (`guard.ts:68-69`)

`Task` and `Agent` short-circuit to exit 0. This is safe only if every tool call a subagent makes
also fires this `PreToolUse` guard and runs with the same cwd/settings. Claude Code generally hooks
subagent tool use, but the research notes do not confirm it for channel-spawned subagents, and a
subagent with `Bash`/`Read` would escape the allowlist if its calls are not hooked. Verify against
a live bot session (cannot be reproduced offline without starting the bot, which DMs owners).

Root-cause fix: confirm subagent `PreToolUse` coverage; if unconfirmed, drop `Agent`/`Task` from
`SAFE_TOOLS` and either block them or constrain `subagent_type`/`model`.

---

## Notes (not findings)
- `audit.ts` `TOKEN_LIKE` (audit.ts:6) redacts only the Discord-token shape, so a reposted login link or
  48-hex key would be written to `logs/audit-*.jsonl` unredacted. Logs are ACL-locked/git-ignored,
  so low — but the same filter as `SECRET_TEXT` would be consistent.
- `notify.ts` is a SessionStart hook, not a bot-invokable tool; outside the bot's attack surface.
- Fail-closed paths verified good: unreadable/empty hook input, malformed JSON, exceptions, and an
  invalid `workspace` in `bot.config.json` (L85) all `block` (exit 2). `bot.config.json` lives at
  `CODE_ROOT`, outside `bot/`, so the bot cannot change `workspace` itself.

Checked and fine.
