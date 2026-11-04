// PreToolUse hook (every tool): hard limits on what the bot can touch. Discord content can
// carry prompt injection, and the plugin sends its Allow button to everyone on the DM
// allowlist, so these limits must hold even when the model is fooled or someone clicks Allow.
//   files  - read only inside the bot folder and the attachment inbox; write only inside the
//            bot folder, never its own config or any .git folder
//   shell  - only commands matching the Bash/PowerShell rules the owner set in the settings
//            app, one plain command at a time, and git without flags that write, read
//            outside the repo or run programs; pull/fetch only in bot/repos/
//   reply  - attachments only from the bot folder or inbox
// Exit code 2 blocks the call and shows stderr to Claude. Any unexpected error blocks too.
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { INBOX_DIR, botDir, readBotSettings } from '../lib/store'

function block(reason: string): never {
  process.stderr.write(`Blocked by guard hook: ${reason}. Settings are changed only through the owner's settings app.\n`)
  process.exit(2)
}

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
const GIT_FLAGS = /^(--output|--upload-pack|--receive-pack|--exec|--no-index|--ext-diff|--textconv|--git-dir|--work-tree|--config-env|--open-files-in-pager|-O)(=|$)/

const input = await Bun.stdin.text().then(t => JSON.parse(t)).catch(() => block('unreadable hook input'))
try {
  const tool: string = input.tool_name ?? ''
  const args = input.tool_input ?? {}
  const cwd: string = input.cwd ?? process.cwd()

  const BOT = slash(realOf(botDir()))
  const INBOX = slash(realOf(INBOX_DIR))
  const inside = (p: string, dir: string) => p === dir || p.startsWith(dir + '/')
  const isConfig = (p: string) =>
    inside(p, BOT + '/.claude') || p === BOT + '/roles.json' || p === BOT + '/claude.md' || p === BOT + '/claude.local.md' ||
    p.endsWith('/.mcp.json') || /\/\.git(\/|$)/.test(p)
  const readable = (p: string) => inside(p, BOT) || inside(p, INBOX)
  const writable = (p: string) => inside(p, BOT) && !isConfig(p)

  const checkRead = (raw: unknown) => {
    if (raw == null || raw === '') return
    if (!readable(canonical(String(raw), cwd))) block(`reading outside the bot folder: ${raw}`)
  }
  // The fixed part of a glob pattern ("../../x/**" -> "../../x") must stay inside too.
  const globBase = (pattern: string) => pattern.split(/[*?[{]/)[0].replace(/[^\\/]*$/, '') || '.'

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
    case 'PowerShell':
      checkShell(tool, String(args.command ?? ''), canonical(cwd, cwd), BOT)
      break
    case 'mcp__plugin_discord_discord__reply':
      for (const f of Array.isArray(args.files) ? args.files : []) {
        const p = canonical(String(f), cwd)
        if (!readable(p) || isConfig(p)) block(`attaching a file from outside the bot folder or inbox: ${f}`)
      }
      break
  }
  process.exit(0)
} catch (e) {
  block(`guard error: ${(e as Error).message}`)
}

function words(cmd: string): string[] {
  const out: string[] = []
  for (const m of cmd.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) out.push(m[1] ?? m[2] ?? m[3])
  return out
}

// Shell rules come from the owner's own permission settings (allow + ask), so the guard never
// allows more than the settings app shows, and a click on Allow can't widen them.
function shellRules(tool: string): string[][] {
  const perms = readBotSettings().permissions ?? {}
  const rules: string[] = [...(perms.allow ?? []), ...(perms.ask ?? [])]
  const out: string[][] = []
  for (const r of rules) {
    const m = /^(Bash|PowerShell)\((.+?)(:\*)?\)$/.exec(r)
    if (m && (m[1] === tool || m[1] === 'Bash')) out.push([...words(m[2]), ...(m[3] ? ['*'] : [])])
  }
  return out
}

function checkShell(tool: string, cmd: string, cwd: string, bot: string): void {
  if (/[;&|<>`\r\n]|\$\(|\$\{|\$[A-Za-z_]/.test(cmd)) block('shell operators, redirection and variables are not allowed: run one plain command')
  const w = words(cmd.trim())
  if (!w.length) block('empty command')
  const ok = shellRules(tool).some(rule => {
    const prefix = rule[rule.length - 1] === '*' ? rule.slice(0, -1) : rule
    const exact = prefix.length === rule.length
    if (exact ? w.length !== prefix.length : w.length < prefix.length) return false
    return prefix.every((part, i) => part === w[i])
  })
  if (!ok) block('this shell command is not in the allowed rules of the settings app')
  for (const a of w.slice(1)) {
    if (/^[a-z]:/i.test(a) || /^[\\/~]/.test(a) || /(^|[\\/])\.\.([\\/]|$)/.test(a)) block(`paths outside the current folder are not allowed: ${a}`)
    if (/[*?]/.test(a)) block(`wildcards are not allowed: ${a}`)
    if (/::|^[a-z]+:\/\/|@/i.test(a)) block(`URLs and remote addresses are not allowed: ${a}`)
  }
  if (w[0] === 'git') {
    // Options before the subcommand (-c core.pager=..., -C <dir>) reconfigure git itself.
    if (w[1]?.startsWith('-')) block('git options before the subcommand are not allowed')
    const bad = w.find(a => GIT_FLAGS.test(a))
    if (bad) block(`git option not allowed: ${bad}`)
    if (['pull', 'fetch', 'merge', 'checkout', 'reset', 'clone'].includes(w[1]) && !cwd.startsWith(bot + '/repos/')) {
      block(`git ${w[1]} only runs inside bot/repos/<project>, never in the coordinator's own folder`)
    }
  }
}
