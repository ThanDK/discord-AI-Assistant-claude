// PreToolUse hook (every tool): hard limits on what the bot can touch. Discord content can
// carry prompt injection, and the plugin sends its Allow button to everyone on the DM
// allowlist, so these limits must hold even when the model is fooled or someone clicks Allow.
//   files  - read only inside the bot folder and the attachment inbox; write only inside the
//            bot folder, never config (.claude/, CLAUDE.md anywhere, roles.json, .git/)
//   shell  - only commands matching the Bash/PowerShell rules the owner set in the settings
//            app, one plain command (no quotes, operators, sub-expressions or variables);
//            git and gh only inside bot/repos/<project>, without flags that write files, read
//            outside the repo or run programs
//   reply  - no login links, keys or tokens in the text; attachments only from bot/ or inbox
//   other  - tools not known to be safe that take a command, script or path are refused
// Exit code 2 blocks the call and shows stderr to Claude. Any unexpected error blocks too.
// Deliberately imports nothing from the app: a broken edit elsewhere must not crash the guard
// into a non-2 exit, which Claude Code would treat as "allow".
import { appendFileSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const CODE_ROOT = resolve(import.meta.dir, '..', '..')
const STATE_DIR = process.env.DISCORD_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'discord')
let toolName = ''

function block(reason: string): never {
  // Refusals are the prompt-injection signal the owner needs, so they go to the audit log too
  // (except under tests/guard-test.ts, which sets GUARD_NO_LOG so it doesn't fill the real log).
  if (!process.env.GUARD_NO_LOG) try {
    const ts = new Date().toISOString()
    appendFileSync(join(CODE_ROOT, 'logs', `audit-${ts.slice(0, 10)}.jsonl`), JSON.stringify({ ts, tool: toolName, input: `BLOCKED: ${reason}`.slice(0, 500), blocked: true }) + '\n')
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

// Flags that turn a read-only git command into a file write (--output), a read outside the
// repo (--no-index, --git-dir), or a program run (--upload-pack, --ext-diff, --textconv).
const GIT_FLAGS = /^(--output|--upload-pack|--receive-pack|--exec|--no-index|--ext-diff|--textconv|--git-dir|--work-tree|--config-env|--open-files-in-pager)(=|$)|^-O/
const SECRET_TEXT = /auth\/link\?t=|\b[0-9a-f]{48}\b|[MNO][A-Za-z0-9_-]{23,28}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,}|DISCORD_BOT_TOKEN/i
// Tools that touch nothing on this PC beyond what the plugin and Claude Code already confine.
const SAFE_TOOLS = new Set(['mcp__plugin_discord_discord__react', 'mcp__plugin_discord_discord__fetch_messages',
  'mcp__plugin_discord_discord__download_attachment', 'WebSearch', 'TodoWrite', 'Task', 'Agent'])
// WebFetch may only reach the public web: not this PC, the LAN or file:// (the settings app,
// local services and files would all be one approved fetch away).
const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[.*\])$/i

const input = await Bun.stdin.text().then(t => JSON.parse(t)).catch(() => block('unreadable hook input'))
try {
  const tool: string = (toolName = input.tool_name ?? '')
  const args = input.tool_input ?? {}
  const cwd: string = input.cwd ?? process.cwd()
  if (SAFE_TOOLS.has(tool)) process.exit(0)

  let workspace = 'bot'
  try { workspace = String(readJsonFile(join(CODE_ROOT, 'bot.config.json')).workspace || 'bot') } catch {}
  // Same rule as validWorkspaceDir() in lib/store.ts (the guard imports nothing from the app):
  // a bad value must never move the allowed root, so it blocks everything instead.
  if (workspace.length > 100 || !workspace.split('/').every(s => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s))) block('workspace in bot.config.json is not a plain folder')
  const BOT = slash(realOf(join(CODE_ROOT, workspace)))
  const INBOX = slash(realOf(join(STATE_DIR, 'inbox')))
  const inside = (p: string, dir: string) => p === dir || p.startsWith(dir + '/')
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
    case 'Bash':
    case 'PowerShell': {
      let perms: any = {}
      try { perms = readJsonFile(join(BOT, '.claude', 'settings.json')).permissions ?? {} } catch {}
      checkShell(tool, String(args.command ?? ''), canonical(cwd, cwd), BOT, [...(perms.allow ?? []), ...(perms.ask ?? [])])
      break
    }
    case 'mcp__plugin_discord_discord__reply':
    case 'mcp__plugin_discord_discord__edit_message':
      // The owners' one-time login links sit in DMs the bot can fetch; never let one be reposted.
      if (SECRET_TEXT.test(String(args.text ?? ''))) block('the message contains a login link, key or token')
      for (const f of Array.isArray(args.files) ? args.files : []) {
        const p = canonical(String(f), cwd)
        if (!readable(p) || isConfig(p)) block(`attaching a file from outside the bot folder or inbox: ${f}`)
      }
      break
    case 'WebFetch': {
      let u: URL
      try { u = new URL(String(args.url ?? '')) } catch { block(`not a valid URL: ${args.url}`) }
      if (!/^https?:$/.test(u.protocol) || PRIVATE_HOST.test(u.hostname)) block(`only public http(s) addresses can be fetched: ${args.url}`)
      break
    }
    default:
      // A tool this guard doesn't model (a new built-in, a waiter that runs commands): refuse
      // it if it can run something or touch a path.
      if (['command', 'script', 'code', 'file_path', 'path', 'until'].some(k => k in args)) block(`tool ${tool} is not covered by the guard`)
  }
  process.exit(0)
} catch (e) {
  block(`guard error: ${(e as Error).message}`)
}

// Rules Claude Code accepts: Bash(git log:*), Bash(git log *), Bash(npm test). Rules come from
// the owner's own permission settings (allow + ask), so the guard never allows more than the
// settings app shows, and a click on Allow can't widen them.
function ruleWords(rules: string[], tool: string): string[][] {
  const out: string[][] = []
  for (const r of rules) {
    const m = /^(Bash|PowerShell)\((.+?)(:\*| \*)?\)$/.exec(r)
    if (m && (m[1] === tool || m[1] === 'Bash')) out.push([...m[2].trim().split(/\s+/), ...(m[3] ? ['*'] : [])])
  }
  return out
}

function checkShell(tool: string, cmd: string, cwd: string, bot: string, rules: string[]): void {
  // No quoting, escaping or grouping at all: bash and PowerShell would turn `--"output"`,
  // `--outp\ut` or `(gc file)` into something else than the words checked below.
  if (/[;&|<>`\r\n(){}$"'\\]/.test(cmd)) block('quotes, backslashes, operators, sub-expressions and variables are not allowed: run one plain command')
  const w = cmd.trim().split(/\s+/).filter(Boolean)
  if (!w.length) block('empty command')
  const ok = ruleWords(rules, tool).some(rule => {
    const prefix = rule[rule.length - 1] === '*' ? rule.slice(0, -1) : rule
    const exact = prefix.length === rule.length
    if (exact ? w.length !== prefix.length : w.length < prefix.length) return false
    return prefix.every((part, i) => part === w[i])
  })
  if (!ok) block('this shell command is not in the allowed rules of the settings app')
  for (const a of w.slice(1)) {
    if (/^[a-z]:/i.test(a) || /^[\/~]/.test(a) || /(^|\/)\.\.(\/|$)/.test(a)) block(`paths outside the current folder are not allowed: ${a}`)
    if (/[*?[\]]/.test(a)) block(`wildcards are not allowed: ${a}`)
    if (/::|^[a-z]+:\/\/|@/i.test(a)) block(`URLs and remote addresses are not allowed: ${a}`)
  }
  if (w[0] === 'git' || w[0] === 'gh') {
    // The coordinator's own folder sits inside the control-panel repo: git there would show
    // the panel's code and uncommitted changes, and gh would act with the owner's GitHub login.
    if (!cwd.startsWith(bot + '/repos/')) block(`${w[0]} only runs inside bot/repos/<project>`)
  }
  if (w[0] === 'git') {
    // Options before the subcommand (-c core.pager=..., -C <dir>) reconfigure git itself.
    if (w[1]?.startsWith('-')) block('git options before the subcommand are not allowed')
    const bad = w.find(a => GIT_FLAGS.test(a))
    if (bad) block(`git option not allowed: ${bad}`)
    // rev:path addresses files by object name (e.g. HEAD:../x); remote URLs are blocked above.
    const objPath = w.slice(2).find(a => !a.startsWith('-') && a.includes(':'))
    if (objPath) block(`git object paths are not allowed: ${objPath}`)
  }
  if (w[0] === 'gh') {
    // OWNER/REPO arguments or -R would reach any repository the owner's GitHub account can see.
    // --web/-w would open the owner's logged-in browser.
    const bad = w.slice(1).find(a => a === '-R' || a.startsWith('--repo') || a === '--web' || a === '-w' || (!a.startsWith('-') && a.includes('/')))
    if (bad) block(`gh can only act on the repository of the current folder: ${bad}`)
  }
}
