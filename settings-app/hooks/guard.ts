// PreToolUse hook (every tool): hard limits on what the bot can touch. Discord content can
// carry prompt injection, and the plugin sends its Allow button to everyone on the DM
// allowlist, so these limits must hold even when the model is fooled or someone clicks Allow.
//   files  - read only inside the bot folder and the attachment inbox; write only inside the
//            bot folder, never config (.claude/, CLAUDE.md anywhere, roles.json, .git/)
//   shell  - Bash only, and only commands matching the Bash rules the owner set in the settings
//            app, one plain command (no quotes, operators, sub-expressions or variables);
//            git and gh only inside bot/repos/<project>; git only with the subcommands and
//            options listed in GIT_OPTIONS, gh only with the subcommands in GH_READ, never on
//            another repository or the browser; git add/commit/push and the gh Issue commands
//            that write only in the memory repository's clone (ROADMAP 2.2)
//   reply  - no login links, keys or tokens in the text; attachments only from bot/ or inbox
//   web    - WebFetch only to public http(s) hosts, never this PC, the LAN or the tailnet
//   other  - only the tools listed here (R-8): a new built-in, a renamed one or an MCP tool the
//            owner has not allowed for this workspace is refused, whatever its arguments
// Exit code 2 blocks the call and shows stderr to Claude. Any unexpected error blocks too.
// Deliberately imports nothing from the app: a broken edit elsewhere must not crash the guard
// into a non-2 exit, which Claude Code would treat as "allow".
// With `--policy <file>` (S3, ROADMAP 1.2) the settings app names the folder the bot works in,
// the log folder and the MCP tools allowed for that workspace; a policy that is named but
// missing or wrong blocks every tool. Without it (a bot started before S3)
// the guard reads bot.config.json next to its own folder, as before.
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { isIP } from 'node:net'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const CODE_ROOT = resolve(import.meta.dir, '..', '..')
const STATE_DIR = process.env.DISCORD_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'discord')
const POLICY_AT = process.argv.indexOf('--policy')
let toolName = ''
let logDir = join(CODE_ROOT, 'logs')

function block(reason: string): never {
  // Refusals are the prompt-injection signal the owner needs, so they go to the audit log too
  // (except under tests/guard-test.ts, which sets GUARD_NO_LOG so it doesn't fill the real log).
  if (!process.env.GUARD_NO_LOG) try {
    const ts = new Date().toISOString()
    appendFileSync(join(logDir, `audit-${ts.slice(0, 10)}.jsonl`), JSON.stringify({ ts, tool: toolName, input: `BLOCKED: ${reason}`.slice(0, 500), blocked: true }) + '\n')
  } catch {}
  process.stderr.write(`Blocked by guard hook: ${reason}. Settings are changed only through the owner's settings app.\n`)
  process.exit(2)
}

const readJsonFile = (file: string): any => JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
const slash = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

// Real path of the deepest existing ancestor plus the rest, so junctions and 8.3 names in
// any parent resolve to where the file really is.
function realOf(abs: string): string {
  let head = abs
  let tail = ''
  for (;;) {
    try { return join(realpathSync.native(head), tail) } catch {}
    const parent = dirname(head)
    if (parent === head) return abs
    tail = tail ? join(basename(head), tail) : basename(head)
    head = parent
  }
}

function canonical(raw: string, cwd: string): string {
  const p = String(raw).replace(/^~(?=[\\/]|$)/, homedir())
  if (/^[\\/]{2}/.test(p)) block('UNC and device paths are not allowed')
  if (/^[a-z]:(?![\\/])/i.test(p)) block('drive-relative paths are not allowed')
  const abs = resolve(cwd, p)
  // Win32 drops trailing dots/spaces, and ~1 short names or :streams are other spellings of a file.
  for (const part of abs.slice(3).split(/[\\/]/)) {
    if (/[. ]$/.test(part) || /~\d/.test(part) || part.includes(':')) block(`ambiguous Windows path: ${raw}`)
  }
  return slash(realOf(abs))
}

// The bot's folder: exactly "bot" or one plain folder inside it. Any other folder of the repo
// (settings-app, docs, .git...) would make the app's own code the bot's writable root.
// Same rule as validWorkspaceDir() in lib/store.ts and Test-WorkspaceDir in discord-bot.ps1
// (the guard imports nothing from the app); tests/workspace-vectors.json holds all three to it.
const validWorkspaceDir = (d: unknown): d is string =>
  typeof d === 'string' && d.length <= 100 && /^bot(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)?$/.test(d)

// The git subcommands the guard can check, each with the only options it lets through. Anything
// else is refused: --upload-pack, --output, --no-index, --ext-diff, --textconv, -O and friends
// run programs, write files or read outside the repo, and a list of bad flags is never complete.
// fetch and pull take no options at all. How an option's value is checked: 'flag' takes none,
// 'num' digits only, 'text' anything that passes the argument checks, 'rev' the same without
// rev:path; a list means one of those words (the value may also be left out).
type Kind = 'flag' | 'num' | 'text' | 'rev' | readonly string[]
const COMMIT_VIEW: Record<string, Kind> = {
  '--oneline': 'flag', '--format': 'text', '--pretty': 'text', '--abbrev-commit': 'flag', '--date': 'text',
  '--decorate': ['short', 'full', 'auto', 'no'], '--no-decorate': 'flag', '--stat': 'flag', '--shortstat': 'flag',
  '--numstat': 'flag', '--name-only': 'flag', '--name-status': 'flag', '--patch': 'flag', '-p': 'flag',
  '--no-patch': 'flag', '-s': 'flag', '--': 'flag',
}
const GIT_OPTIONS: Record<string, Record<string, Kind>> = {
  fetch: {},
  pull: {},
  log: {
    ...COMMIT_VIEW, '-n': 'num', '--max-count': 'num', '--skip': 'num', '--since': 'text', '--after': 'text',
    '--until': 'text', '--before': 'text', '--author': 'text', '--committer': 'text', '--grep': 'text', '--all': 'flag',
    '--graph': 'flag', '--reverse': 'flag', '--merges': 'flag', '--no-merges': 'flag', '--first-parent': 'flag', '--follow': 'flag',
  },
  show: COMMIT_VIEW,
  diff: {
    '--stat': 'flag', '--shortstat': 'flag', '--numstat': 'flag', '--name-only': 'flag', '--name-status': 'flag',
    '--summary': 'flag', '--patch': 'flag', '-p': 'flag', '--cached': 'flag', '--staged': 'flag', '--merge-base': 'flag',
    '--unified': 'num', '-U': 'num', '--ignore-all-space': 'flag', '-w': 'flag', '--ignore-space-change': 'flag', '-b': 'flag',
    '--word-diff': ['plain', 'color', 'porcelain', 'none'], '--no-color': 'flag', '--': 'flag',
  },
  status: {
    '--short': 'flag', '-s': 'flag', '--branch': 'flag', '-b': 'flag', '--porcelain': ['v1', 'v2'], '--long': 'flag',
    '--show-stash': 'flag', '--untracked-files': ['no', 'normal', 'all'], '--ahead-behind': 'flag',
    '--no-ahead-behind': 'flag', '--': 'flag',
  },
  'merge-tree': {
    '--write-tree': 'flag', '--name-only': 'flag', '--messages': 'flag', '--no-messages': 'flag',
    '--allow-unrelated-histories': 'flag', '--merge-base': 'rev', '-z': 'flag', '--quiet': 'flag',
  },
  // In the memory clone only (MEMORY_GIT, checkGit): files under notes/, a message of one word
  // (no quotes reach here), and a push of the current branch to the clone's own remote.
  add: { '--': 'flag' },
  commit: { '-m': 'text', '--message': 'text' },
  push: {},
}
const MEMORY_GIT = new Set(['add', 'commit', 'push'])
// gh subcommands as "<command> <subcommand>". Under repos/: the read commands the coordinator's
// ask rules name. In the memory clone: the Issue commands the director needs (ADR-003). Every other
// gh command is refused everywhere: `gh auth token` prints the token, `gh api` reaches anything the
// token can, `gh issue transfer` moves an Issue out of the repository.
const GH_READ = new Set(['pr list', 'pr view', 'pr diff', 'issue list', 'issue view', 'repo view'])
const GH_MEMORY = new Set(['issue list', 'issue view', 'issue create', 'issue comment', 'issue edit', 'issue close', 'issue reopen'])
// GitHub tokens too (github_pat_ fine-grained, gh?_ classic): the bot holds the memory token.
const SECRET_TEXT = /auth\/link\?t=|\b[0-9a-f]{48}\b|[MNO][A-Za-z0-9_-]{23,28}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,}|DISCORD_BOT_TOKEN|github_pat_[A-Za-z0-9_]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}/i
// Tools that touch nothing on this PC beyond what the plugin and Claude Code already confine.
// The rest of Claude Code's own bookkeeping: loading deferred tool schemas, the task list, and
// reading or stopping a background command the guard has already allowed. Not listed, so refused:
// Skill and SlashCommand (they read instructions from outside the bot folder), MCP resources,
// AskUserQuestion and plan mode (nobody is at the bot's console), Monitor, Cron*, worktrees
// (EnterWorktree, and Task/Agent with `isolation`, which Claude Code itself turns into a
// git worktree outside the bot folder).
const SAFE_TOOLS = new Set(['mcp__plugin_discord_discord__react', 'mcp__plugin_discord_discord__fetch_messages',
  'mcp__plugin_discord_discord__download_attachment', 'WebSearch', 'TodoWrite',
  'ToolSearch', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskUpdate', 'TaskOutput', 'TaskStop', 'BashOutput', 'KillShell', 'KillBash'])

const fullPath = (v: unknown): v is string => typeof v === 'string' && /^[a-z]:[\\/]/i.test(v) && !/(^|[\\/])\.\.([\\/]|$)/.test(v) && !/[\x00-\x1f]/.test(v)
const overlaps = (a: string, b: string) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/')
const inboxDir = () => slash(realOf(join(STATE_DIR, 'inbox')))

// The bot's own Claude Code folder holds its credentials (docs/LOCAL-RUN.md), so what the bot may
// read must not reach it: not its home, and not the attachment inbox, the only other place it reads.
// (The folder may hold the inbox: ~/.claude does, and reading stops at the inbox.) It comes from the
// policy because a hook can lose CLAUDE_CONFIG_DIR from its environment
// (CLAUDE_CODE_SUBPROCESS_ENV_SCRUB); the variable counts as well when it is there. NFC because that
// is the form Claude Code uses it in (read from 2.1.317), and NTFS keeps the two spellings apart. A
// value that is no plain full path counts as in reach: a share can lead back to the home.
function ownFolderInReach(home: string, configDir?: string): boolean {
  const inbox = inboxDir()
  return [configDir, process.env.CLAUDE_CONFIG_DIR].some(d => {
    if (!d) return false
    if (!fullPath(d)) return true
    const own = slash(realOf(d.normalize('NFC')))
    return overlaps(home, own) || own === inbox || own.startsWith(inbox + '/')
  })
}

// models: the subagent models the bot may ask for (the configured bot model and cheaper ones,
// written by the app from bot settings; audit v0.5.0 security-4). Missing = none.
type Policy = { home: string; logs: string; tools: string[]; models: string[]; memory: string | null }
const SUBAGENT_MODELS = /^(haiku|sonnet|opus|fable)$/
const AGENT_KEYS = new Set(['description', 'prompt', 'subagent_type', 'model', 'run_in_background'])
const BUILTIN_AGENTS = new Set(['general-purpose', 'Explore', 'Plan'])
// The policy file is written by the settings app (lib/project.ts guardPolicy); this re-checks
// what a damaged or hand-edited file could get wrong (docs/research/panel-architecture.md "Guard
// policy per workspace"). It never widens what the guard allows beyond the bot's own home: the
// inbox is always the plugin's, and the tools it may add are MCP tools of other servers, which
// only reach the default branch (built-in and Discord tools keep their own checks).
function readPolicy(file: string): Policy {
  if (!fullPath(file)) block(`guard policy ${file} must be a full path`)
  let p: any
  try { p = readJsonFile(file) } catch { block(`guard policy ${file} is missing or not JSON`) }
  if (p?.v !== 1 || !fullPath(p.home) || !fullPath(p.logs) || !Array.isArray(p.tools) || p.tools.length > 200
    || !p.tools.every((t: unknown) => typeof t === 'string' && /^mcp__[A-Za-z0-9_-]{1,120}$/.test(t) && !t.startsWith('mcp__plugin_discord_'))
    || (p.models !== undefined && (!Array.isArray(p.models) || p.models.length > 4 || !p.models.every((m: unknown) => typeof m === 'string' && SUBAGENT_MODELS.test(m))))
    || (p.memory !== undefined && !(p.memory && typeof p.memory === 'object' && Object.keys(p.memory).length === 1 && typeof p.memory.config === 'string' && /^[0-9a-f]{64}$/.test(p.memory.config)))
    || (p.configDir !== undefined && !fullPath(p.configDir))) {
    block(`guard policy ${file} is not valid`)
  }
  // The bot's home may not be, sit inside or contain: a drive root, the profile root, ~/.claude,
  // Windows, Program Files, AppData, the policy's own folder, or this checkout (only its legacy
  // bot/ folder is allowed). Checked on the real path, so a junction can't point it elsewhere.
  const home = slash(realOf(p.home))
  const profile = slash(realOf(homedir()))
  const code = slash(realOf(CODE_ROOT))
  const legacyBot = slash(realOf(join(CODE_ROOT, 'bot')))
  const denied = [join(homedir(), '.claude'), dirname(file), process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.APPDATA, process.env.LOCALAPPDATA]
    .filter((d): d is string => !!d).map(d => slash(realOf(d)))
  if (!existsSync(p.home) || /^[a-z]:$/.test(home) || home === profile || profile.startsWith(home + '/') || denied.some(d => overlaps(home, d))
    || ownFolderInReach(home, p.configDir)
    || (overlaps(home, code) && !(home === legacyBot || home.startsWith(legacyBot + '/')))) {
    block(`guard policy ${file}: the bot's home ${p.home} is not allowed`)
  }
  // Refusals must land where the bot can't rewrite them, and in a folder that exists (an append
  // to a missing one would fail silently).
  const logs = slash(realOf(p.logs))
  if (basename(logs) !== 'logs' || !existsSync(p.logs) || overlaps(logs, home)) block(`guard policy ${file}: logs must be an existing logs folder outside the bot's home`)
  return { home: p.home, logs: p.logs, tools: p.tools, models: p.models ?? [], memory: p.memory?.config ?? null }
}

// ROADMAP 2.2: the memory repository's clone, <home>/repos/memory, is where git add/commit/push
// and the gh Issue commands that write may run. Only while the folder is that clone exactly: a
// real .git folder (not a file pointing elsewhere, not a link) whose config still has the hash the
// app recorded when it set the clone up (lib/memory.ts), so its remote, credential helper and
// hooks are the app's.
function inMemoryClone(cwd: string, bot: string, config: string | null): boolean {
  if (!config || cwd !== bot + '/repos/memory') return false
  try {
    const g = lstatSync(join(cwd, '.git'))
    if (g.isSymbolicLink() || !g.isDirectory()) return false
    return createHash('sha256').update(readFileSync(join(cwd, '.git', 'config'))).digest('hex') === config
  } catch {
    return false
  }
}
// WebFetch may only reach the public web: not this PC, the LAN, the tailnet or file:// (the
// settings app, local services and files would all be one approved fetch away). The WHATWG URL
// parser has already turned decimal, hex, octal and short IPv4 (2130706433, 0x7f.1, 127.1) into
// dotted form and IPv6 into its compressed form, so the address itself is what gets checked.
// A hook sees only the URL: it cannot see what a public name resolves to (DNS rebinding) or
// where a redirect goes. The lasting fix is a WebFetch(domain:...) allowlist in the bot's
// permissions; this check stops literal private addresses and local names.
const V4_PRIVATE = ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10' /* CGNAT: the Tailscale tailnet */, '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16', '224.0.0.0/3' /* multicast, reserved, broadcast */]
const v4Number = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0)
const privateV4 = (ip: string) => V4_PRIVATE.some(range => {
  const [base, bits] = range.split('/')
  const size = 2 ** (32 - Number(bits))
  return Math.floor(v4Number(ip) / size) === Math.floor(v4Number(base) / size)
})
// The 16 bytes of a valid IPv6 address (net.isIP has accepted it already).
function v6Bytes(ip: string): number[] {
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip)
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number)
    ip = ip.slice(0, v4.index) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16)
  }
  const [head, tail] = ip.split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const groups = tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill('0'), ...t]
  return groups.flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255] })
}
function privateV6(ip: string): boolean {
  const b = v6Bytes(ip)
  const zero = (from: number, to: number) => b.slice(from, to).every(x => x === 0)
  const v4 = b.slice(12).join('.')
  if (zero(0, 12)) return true // ::, ::1 and the old IPv4-compatible ::a.b.c.d
  if (zero(0, 10) && b[10] === 0xff && b[11] === 0xff) return privateV4(v4) // IPv4-mapped ::ffff:a.b.c.d
  if (b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && b[0] === 0 && zero(4, 12)) return privateV4(v4) // NAT64 64:ff9b::/96
  // fc00::/7 unique local, fe80::/10 link-local and fec0::/10 site-local, ff00::/8 multicast
  return (b[0] & 0xfe) === 0xfc || (b[0] === 0xfe && (b[1] & 0x80) === 0x80) || b[0] === 0xff
}
function privateHost(hostname: string): boolean {
  // A trailing dot is the DNS root ("localhost." is localhost); IPv6 comes in brackets.
  const h = hostname.toLowerCase().replace(/\.+$/, '').replace(/^\[(.*)\]$/, '$1').replace(/%.*$/, '')
  const kind = isIP(h)
  if (kind === 4) return privateV4(h)
  if (kind === 6) return privateV6(h)
  // localhost, mDNS (.local), cloud and company (.internal) and tailnet (.ts.net) names, the names
  // home routers and offices serve over DNS (.lan, .home.arpa, .home, .localdomain, .corp,
  // .intranet, AVM's fritz.box; audit v0.5.0 security-5 and its verifier), Windows connection
  // sharing (.mshome.net), the reserved .test (hosts-file development names), and names without a
  // dot, which Windows resolves on the LAN (LLMNR/NetBIOS) or through the Tailscale MagicDNS
  // search domain.
  return !h.includes('.') || /(^|\.)(localhost|local|internal|ts\.net|lan|home\.arpa|home|localdomain|corp|intranet|fritz\.box|mshome\.net|test)$/.test(h)
}

const input = await Bun.stdin.text().then(t => JSON.parse(t)).catch(() => block('unreadable hook input'))
try {
  const tool: string = (toolName = input.tool_name ?? '')
  const args = input.tool_input ?? {}
  const cwd: string = input.cwd ?? process.cwd()
  // Only the exact `--policy <full path>` form: anything else that names a policy (--policy=x)
  // must not quietly fall back to the legacy rules.
  if (process.argv.slice(2).some(a => a.startsWith('--policy') && a !== '--policy')) block('use --policy <file>')
  const policy = POLICY_AT > 0 ? readPolicy(process.argv[POLICY_AT + 1] ?? '') : null
  if (policy) logDir = policy.logs
  if (SAFE_TOOLS.has(tool)) process.exit(0)

  const inside = (p: string, dir: string) => p === dir || p.startsWith(dir + '/')
  const INBOX = inboxDir()
  let BOT: string
  if (policy) {
    BOT = slash(realOf(policy.home))
  } else {
    let config: any = {}
    try { config = readJsonFile(join(CODE_ROOT, 'bot.config.json')) } catch {}
    // No key means the default folder. A value that is there must pass the rule: a bad one must
    // never move the allowed root, so it blocks everything instead.
    const workspace: unknown = config?.workspace ?? 'bot'
    if (!validWorkspaceDir(workspace)) block('workspace in bot.config.json must be bot or bot/<folder>')
    BOT = slash(realOf(join(CODE_ROOT, workspace)))
    // The spelling is checked above; a junction inside bot/ could still lead anywhere.
    if (!inside(BOT, slash(realOf(join(CODE_ROOT, 'bot'))))) block('the workspace folder leads outside bot/')
    if (ownFolderInReach(BOT)) block('the bot can reach its own Claude Code folder')
  }
  // Below the bot folder only (the inbox itself lives under ~/.claude). CLAUDE.md anywhere,
  // because Claude Code loads nested ones as instructions.
  const isConfig = (p: string) => {
    const rel = inside(p, BOT) ? p.slice(BOT.length) : ''
    return p === BOT + '/roles.json' || /\/claude(\.local)?\.md$/.test(rel) || /\/\.claude(\/|$)/.test(rel) ||
      rel.endsWith('/.mcp.json') || /\/\.git(\/|$)/.test(rel)
  }
  const readable = (p: string) => inside(p, BOT) || inside(p, INBOX)
  const writable = (p: string) => inside(p, BOT) && !isConfig(p)
  const checkRead = (raw: unknown) => {
    if (raw == null || raw === '') return
    if (!readable(canonical(String(raw), cwd))) block(`reading outside the bot folder: ${raw}`)
  }
  // The fixed part of a glob pattern ("../../x/**" -> "../../x") must stay inside too.
  const globBase = (pattern: string) => {
    // "**/../../x" hides the climb after a wildcard, where the fixed prefix check can't see it.
    if (/(^|[\\/])\.\.([\\/]|$)/.test(pattern)) block(`patterns that climb out of the folder are not allowed: ${pattern}`)
    return pattern.split(/[*?[{]/)[0].replace(/[^\\/]*$/, '') || '.'
  }

  switch (tool) {
    case 'Read':
    case 'NotebookRead':
    case 'LS':
      checkRead(args.file_path ?? args.notebook_path ?? args.path)
      break
    case 'Grep':
      checkRead(args.path)
      if (args.glob) checkRead(resolve(cwd, args.path ?? '.', globBase(String(args.glob))))
      break
    case 'Glob':
      checkRead(args.path)
      if (args.pattern) checkRead(resolve(cwd, args.path ?? '.', globBase(String(args.pattern))))
      break
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
    case 'NotebookEdit': {
      const target = args.file_path ?? args.notebook_path
      if (!target || !writable(canonical(String(target), cwd))) block(`writing outside the bot folder or into its config: ${target}`)
      break
    }
    // Bash only. The bot runs with the PowerShell tool off (discord-bot.ps1), and checkShell reads a
    // command the way bash does: PowerShell also takes curly quotes as quotes and splits on U+0085,
    // so the words checked here would not be the words that run. It falls to the refusal below.
    case 'Bash': {
      let perms: any = {}
      try { perms = readJsonFile(join(BOT, '.claude', 'settings.json')).permissions ?? {} } catch {}
      checkShell(String(args.command ?? ''), canonical(cwd, cwd), BOT, [...(perms.allow ?? []), ...(perms.ask ?? [])], policy?.memory ?? null)
      break
    }
    case 'mcp__plugin_discord_discord__reply':
    case 'mcp__plugin_discord_discord__edit_message':
      // The owners' one-time login links sit in DMs the bot can fetch; never let one be reposted.
      if (SECRET_TEXT.test(String(args.text ?? ''))) block('the message contains a login link, key or token')
      // A `files` of any other shape (a string, an object) would skip the checks below.
      if ('files' in args && !(Array.isArray(args.files) && args.files.every((f: unknown) => typeof f === 'string'))) block('files must be a list of file paths')
      for (const f of args.files ?? []) {
        const p = canonical(String(f), cwd)
        if (!readable(p) || isConfig(p)) block(`attaching a file from outside the bot folder or inbox: ${f}`)
      }
      break
    case 'WebFetch': {
      let u: URL
      try { u = new URL(String(args.url ?? '')) } catch { block(`not a valid URL: ${args.url}`) }
      if (!/^https?:$/.test(u.protocol) || privateHost(u.hostname)) block(`only public http(s) addresses can be fetched: ${args.url}`)
      break
    }
    case 'Task':
    case 'Agent':
      // A subagent is a second session on the shared Max quota, and its input can ask for a dearer
      // model or effort, another permission mode (`mode`), a team, the background, or a git
      // worktree outside the bot folder (`isolation`). Only the keys below pass (Claude Code's
      // AgentInput, sdk-tools.d.ts 2.1.310; audit v0.5.0 security-4 and its verifier, 2026-11-05).
      for (const k of Object.keys(args)) if (!AGENT_KEYS.has(k)) block(`subagent option ${k} is not allowed`)
      // Claude Code runs subagents in the background by default, and in a terminal session always,
      // unless background tasks are off. discord-bot.ps1 starts the bot with
      // CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1 and this hook runs with the session's environment,
      // so a session started any other way gets no subagents.
      if (process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS !== '1') block('subagents need the bot started with background tasks off (discord-bot.ps1 start)')
      if (args.run_in_background !== undefined && args.run_in_background !== false) block('background subagents are not allowed')
      // A built-in agent only: a plugin's or the user's own definition sets its own model, effort
      // and background. (Whether a subagent's own tool calls reach this hook is checked on the real
      // bot, R-36.)
      if (args.subagent_type !== undefined && !(typeof args.subagent_type === 'string' && BUILTIN_AGENTS.has(args.subagent_type))) {
        block(`subagent type ${String(args.subagent_type)} is not allowed (built-in agents only: ${[...BUILTIN_AGENTS].join(', ')})`)
      }
      // The model: the bot's own or a cheaper one, as the app lists them in the policy. Without
      // `model`, general-purpose runs on the session's model (Claude Code docs, sub-agents).
      if (args.model !== undefined && !(typeof args.model === 'string' && (policy?.models ?? []).includes(args.model))) {
        block(`subagent model ${String(args.model)} is not allowed here (allowed: ${(policy?.models ?? []).join(', ') || 'the bot model only'})`)
      }
      break
    default:
      // R-8: an allowlist, not a list of dangerous argument names. A tool this guard doesn't
      // model (a new built-in, a waiter that runs commands, an MCP server added later) is refused,
      // unless the workspace policy lists it (MCP tools of other servers only, readPolicy).
      if (!policy?.tools.includes(tool)) block(`tool ${tool} is not covered by the guard`)
  }
  process.exit(0)
} catch (e) {
  block(`guard error: ${(e as Error).message}`)
}

// Rules Claude Code accepts: Bash(git log:*), Bash(git log *), Bash(npm test). Rules come from
// the owner's own permission settings (allow + ask), so the guard never allows more than the
// settings app shows, and a click on Allow can't widen them.
function ruleWords(rules: string[]): string[][] {
  const out: string[][] = []
  for (const r of rules) {
    const m = /^Bash\((.+?)(:\*| \*)?\)$/.exec(r)
    if (m) out.push([...m[1].trim().split(/\s+/), ...(m[2] ? ['*'] : [])])
  }
  return out
}

function checkShell(cmd: string, cwd: string, bot: string, rules: string[], memory: string | null): void {
  // No quoting, escaping or grouping at all: the shell would turn `--"output"`,
  // `--outp\ut` or `(gc file)` into something else than the words checked below.
  if (/[;&|<>`\r\n(){}$"'\\]/.test(cmd)) block('quotes, backslashes, operators, sub-expressions and variables are not allowed: run one plain command')
  const w = cmd.trim().split(/\s+/).filter(Boolean)
  if (!w.length) block('empty command')
  const ok = ruleWords(rules).some(rule => {
    const prefix = rule[rule.length - 1] === '*' ? rule.slice(0, -1) : rule
    const exact = prefix.length === rule.length
    if (exact ? w.length !== prefix.length : w.length < prefix.length) return false
    return prefix.every((part, i) => part === w[i])
  })
  if (!ok) block('this shell command is not in the allowed rules of the settings app')
  for (const a of w.slice(1)) {
    checkArg(a)
    // In "--name=value" the value is an argument too (--upload-pack=C:/x/evil.cmd).
    const eq = a.startsWith('-') ? a.indexOf('=') : -1
    if (eq > 0) checkArg(a.slice(eq + 1))
  }
  if (w[0] === 'git' || w[0] === 'gh') {
    // The coordinator's own folder sits inside the control-panel repo: git there would show
    // the panel's code and uncommitted changes, and gh would act with the owner's GitHub login.
    if (!cwd.startsWith(bot + '/repos/')) block(`${w[0]} only runs inside bot/repos/<project>`)
  }
  const inMemory = inMemoryClone(cwd, bot, memory)
  if (w[0] === 'git') checkGit(w.slice(1), inMemory)
  if (w[0] === 'gh') checkGh(w.slice(1), inMemory)
}

function checkArg(a: string): void {
  if (/^[a-z]:/i.test(a) || /^[\/~]/.test(a) || /(^|\/)\.\.(\/|$)/.test(a)) block(`paths outside the current folder are not allowed: ${a}`)
  if (/[*?[\]]/.test(a)) block(`wildcards are not allowed: ${a}`)
  if (/::|^[a-z]+:\/\/|@/i.test(a)) block(`URLs and remote addresses are not allowed: ${a}`)
}

function checkGit(args: string[], inMemory: boolean): void {
  const sub = args[0] ?? ''
  // Options before the subcommand (-c core.pager=..., -C <dir>) reconfigure git itself.
  if (sub.startsWith('-')) block('git options before the subcommand are not allowed')
  if (!Object.hasOwn(GIT_OPTIONS, sub)) block(`git ${sub} is not a subcommand the guard can check`)
  if (MEMORY_GIT.has(sub)) {
    if (!inMemory) block(`git ${sub} only runs in the memory repository's clone (repos/memory, set up in the settings app)`)
    if (sub === 'push' && args.length > 1) block('git push takes nothing: it pushes the current branch to the memory repository')
    if (sub === 'commit') {
      // Exactly -m <one word>: a word after it is a pathspec, which commits the current content
      // of any tracked file, outside notes/ (2.2 security verifier, second pass).
      const rest = args.slice(1)
      const only = 'git commit takes only -m <one word>: it commits what git add staged under notes/'
      if (!rest.length || !rest[0].startsWith('-')) block(only)
      const [name, value] = gitOption(sub, GIT_OPTIONS.commit, rest[0])
      const message = value ?? rest[1]
      if ((name !== '-m' && name !== '--message') || rest.length !== (value === undefined ? 2 : 1) || !message || message.startsWith('-')) block(only)
    }
    if (sub === 'add') for (const a of args.slice(1)) if (a !== '--' && !a.startsWith('notes/')) block(`git add only takes files under notes/: ${a}`)
  }
  const opts = GIT_OPTIONS[sub]
  for (const a of args.slice(1)) {
    if (!a.startsWith('-')) {
      // rev:path addresses files by object name (e.g. HEAD:../x); remote URLs are blocked above.
      if (a.includes(':')) block(`git object paths are not allowed: ${a}`)
      continue
    }
    const [name, value] = gitOption(sub, opts, a)
    const kind = opts[name]
    if (value === undefined) continue
    if (kind === 'flag') block(`git option ${name} takes no value (one short option per word): ${a}`)
    if (kind === 'num' ? !/^\d+$/.test(value) : Array.isArray(kind) ? !kind.includes(value) : kind === 'rev' && value.includes(':')) block(`git option value not allowed: ${a}`)
    checkArg(value)
  }
}

// The option a word means to git, and its value. git accepts any unique prefix of a long
// option ("--upload=" is "--upload-pack=" to fetch and pull), so a word that is not an exact
// name counts as the one allowed option it starts; none or several is refused. This reads a
// word the way git does because every listed option is a real option of its subcommand and no
// other real option is a prefix of a listed one: an abbreviation of a listed option that git
// could also read as an unlisted one is a prefix of both, which git rejects as ambiguous.
// (git 2.55 log, show and diff accept no abbreviations at all; status and merge-tree do.)
function gitOption(sub: string, opts: Record<string, Kind>, a: string): [string, string | undefined] {
  if (a === '--') {
    if (!Object.hasOwn(opts, '--')) block(`git ${sub} takes no "--"`)
    return ['--', undefined]
  }
  if (/^-\d+$/.test(a) && Object.hasOwn(opts, '-n')) return ['-n', a.slice(1)] // git log -5 = -n 5
  if (!a.startsWith('--')) {
    const name = a.slice(0, 2)
    if (!Object.hasOwn(opts, name)) block(`git ${sub} option not allowed: ${a}`)
    return [name, a.length > 2 ? a.slice(2) : undefined]
  }
  const eq = a.indexOf('=')
  let name = eq < 0 ? a : a.slice(0, eq)
  if (!/^--[a-z0-9][a-z0-9-]*$/.test(name)) block(`git ${sub} option not allowed: ${a}`)
  if (!Object.hasOwn(opts, name)) {
    const hits = Object.keys(opts).filter(o => o.startsWith(name))
    if (hits.length !== 1) block(hits.length ? `ambiguous git option ${a} (could be ${hits.join(', ')})` : `git ${sub} option not allowed: ${a}`)
    name = hits[0]
  }
  return [name, eq < 0 ? undefined : a.slice(eq + 1)]
}

function checkGh(args: string[], inMemory: boolean): void {
  const cmd = args.slice(0, 2).join(' ')
  const allowed = inMemory ? GH_MEMORY : GH_READ
  if (args.length < 2 || args[0].startsWith('-') || args[1].startsWith('-') || !allowed.has(cmd)) {
    block(`gh ${cmd} is not allowed ${inMemory ? 'in the memory clone' : 'here'} (allowed: ${[...allowed].join(', ')})`)
  }
  // A bare name after `gh repo view` means <the login's own account>/<name> (audit v0.5.0 security-3).
  if (cmd === 'repo view' && args.slice(2).some(a => !a.startsWith('-'))) block('gh repo view only shows the repository of the current folder')
  // OWNER/REPO arguments or -R would reach any repository the owner's GitHub account can see.
  // --web/-w would open the owner's logged-in browser.
  const refuse = (a: string) => block(`gh can only act on the repository of the current folder: ${a}`)
  for (const a of args) {
    if (!a.startsWith('-')) {
      if (a.includes('/')) refuse(a)
      continue
    }
    // gh's flag parser reads "-Rowner/repo" as -R owner/repo and "-cw" as -c -w, and takes
    // "--web=true" for --web, so a short flag must stand alone and a long one is its name.
    if (!a.startsWith('--') && a.length > 2) block(`gh short options must stand alone: ${a}`)
    const eq = a.indexOf('=')
    const name = eq < 0 ? a : a.slice(0, eq)
    if (name === '-R' || name.startsWith('--repo') || name === '-w' || name === '--web') refuse(a)
    if (eq >= 0 && a.slice(eq + 1).includes('/')) refuse(a)
    // A jq program reads the environment (--jq env.GH_TOKEN prints the memory token; 2.2 security
    // verifier, HIGH-1), and --editor starts another program.
    if (name === '-q' || name === '--jq' || name === '-e' || name === '--editor') block(`gh ${name} is not allowed: a --jq program can read the environment and --editor starts another program`)
  }
}
