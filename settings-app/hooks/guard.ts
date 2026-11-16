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
// Roles (docs/ADR-005-roles-and-angular-web.md): the policy may say what each Discord id unlocks.
// deny() can never be unlocked, block() can. A refusal passes only for a rule every sender of this
// turn holds, and the call's other checks still run. guard-rules.ts is imported for its type only.
import { createHash } from 'node:crypto'
import { appendFileSync, closeSync, existsSync, fstatSync, lstatSync, openSync, readdirSync, readFileSync, readSync, realpathSync, writeSync } from 'node:fs'
import { isIP } from 'node:net'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import type { RuleId } from './guard-rules'

const CODE_ROOT = resolve(import.meta.dir, '..', '..')
const STATE_DIR = process.env.DISCORD_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'discord')
const POLICY_AT = process.argv.indexOf('--policy')
let toolName = ''
let logDir = join(CODE_ROOT, 'logs')
// What the senders of this turn may unlock (grantFor), and the rules this call actually used.
type Grant = { rules: Set<string>; tools: string[]; read: string[]; write: string[]; auto: boolean; who: string }
const NO_GRANT: Grant = { rules: new Set(), tools: [], read: [], write: [], auto: false, who: '' }
let grant = NO_GRANT
const usedRules = new Set<string>()

function deny(reason: string): never {
  // Refusals are the prompt-injection signal the owner needs, so they go to the audit log too
  // (except under tests/guard-test.ts, which sets GUARD_NO_LOG so it doesn't fill the real log).
  if (!process.env.GUARD_NO_LOG) try {
    const ts = new Date().toISOString()
    appendFileSync(join(logDir, `audit-${ts.slice(0, 10)}.jsonl`), JSON.stringify({ ts, tool: toolName, input: `BLOCKED: ${reason}`.slice(0, 500), blocked: true }) + '\n')
  } catch {}
  process.stderr.write(`Blocked by guard hook: ${reason}. Settings are changed only through the owner's settings app.\n`)
  process.exit(2)
}

// A refusal a role can unlock. When it is unlocked the caller carries on, so the call's other checks
// still run: the code after a block() must be safe to reach.
function block(rule: RuleId, reason: string): void {
  if (grant.rules.has(rule)) { usedRules.add(rule); return }
  deny(`${reason} [guard rule ${rule}]`)
}
// Refusals on the shell path. shell.any skips that whole path (the Bash case below), so reaching one
// means the rule is not held, and the parsing code after it may rely on stopping here.
function refuseShell(reason: string): never {
  deny(`${reason} [guard rule shell.any]`)
}
// Every pass that needed a role goes in the audit log, next to the refusals.
function noteUnlocked(): void {
  if (process.env.GUARD_NO_LOG) return
  try {
    const ts = new Date().toISOString()
    appendFileSync(join(logDir, `audit-${ts.slice(0, 10)}.jsonl`), JSON.stringify({ ts, tool: toolName, input: `UNLOCKED: ${[...usedRules].join(', ')} (${grant.who})`.slice(0, 500), unlocked: true }) + '\n')
  } catch { /* no log line is no reason to stop the tool */ }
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

// What Claude Code does to a path before using it. Grep and Glob reach this hook with the path as the
// model wrote it, and the tool then reads ~/x as the home folder and /c/x as C:/x (measured, ADR-005): a
// check on any other spelling is a check on another file. The tool also trims the path and bash does not,
// so spaces at either end can mean two folders. Nobody needs them, so they are refused and not read either way.
function expandPath(raw: unknown): string {
  const text = String(raw)
  if (text !== text.trim()) deny(`a path with spaces at either end is not allowed: ${JSON.stringify(text)}`)
  const p = text.replace(/^~(?=[\\/]|$)/, homedir())
  return /^\/[a-z](\/|$)/i.test(p) ? `${p[1]}:/${p.slice(3)}` : p
}

// A spelling that can mean two files is refused for everyone, Admin included. The plain spelling always
// works for whoever may open the file, and the deny rules on secret names do not see these (measured:
// .env::$DATA passes them).
function canonical(raw: string, cwd: string): string {
  const p = expandPath(raw)
  if (/^[\\/]{2}/.test(p)) deny('UNC and device paths are not allowed')
  if (/^[a-z]:(?![\\/])/i.test(p)) deny('drive-relative paths are not allowed')
  const abs = resolve(cwd, p)
  // Win32 drops trailing dots/spaces, and ~1 short names or :streams are other spellings of a file.
  for (const part of abs.slice(3).split(/[\\/]/)) {
    if (/[. ]$/.test(part) || /~\d/.test(part) || part.includes(':')) deny(`ambiguous Windows path: ${raw}`)
  }
  return slash(realOf(abs))
}

// A folder word of a shell command. plainWords lets a ~ through only inside quotes, where bash keeps it as
// a ~, so that word is not the folder canonical() would check. null: not a folder this path can vouch for.
const shellFolder = (word: string, cwd: string): string | null => (word.startsWith('~') ? null : canonical(word, cwd))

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
// What git.projects and gh.projects add in bot/repos/<project> (checkProjectCommand). Each lists the
// only options that pass, compared as whole words: no force push, no remote but origin, no push to the
// default branch, no pr merge, no gh api or auth, no --body-file (it reads any local file).
const PROJECT_GIT_WRITE: Record<string, readonly string[]> = {
  add: ['-A', '--all', '-u', '--update', '--'],
  commit: ['-m'],
  push: ['-u', '--set-upstream'],
  switch: ['-c', '--create'],
  branch: ['--list', '-a', '--all', '--show-current', '-v'],
}
const DEFAULT_BRANCH = /^(main|master|head)$/i
// Other spellings of a branch: refs/heads/main and heads/main are main to git.
const REF_PREFIX = /^(refs|heads|tags|remotes|origin)\//i
// What a clone and everyday git write to a repository's config, by section. Anything else can name a
// program or a file in the work tree, where the bot can write (hooksPath, an include, fsmonitor, sshCommand,
// a filter, a pager), and git obeys it on read commands too. A list of bad keys is never complete.
const PLAIN_GIT_CONFIG: Record<string, RegExp> = {
  core: /^(repositoryformatversion|filemode|bare|logallrefupdates|symlinks|ignorecase|precomposeunicode|longpaths|autocrlf|eol)$/,
  remote: /^(url|pushurl|fetch|prune|tagopt|gh-resolved)$/,
  branch: /^(remote|merge|rebase|pushremote|description|(vscode|github|gh)-[a-z0-9-]*)$/,
  user: /^(name|email)$/,
  pull: /^(rebase|ff)$/,
  push: /^(default|autosetupremote)$/,
  fetch: /^prune$/,
}
const SAFE_REF = /^(?!-)(?!.*\.\.)[A-Za-z0-9._/-]+$/
const GH_PROJECT = new Set(['pr list', 'pr view', 'pr diff', 'pr checks', 'pr status', 'pr create', 'pr comment', 'pr edit',
  'issue list', 'issue view', 'issue status', 'issue create', 'issue comment', 'issue edit', 'issue close', 'issue reopen', 'repo view'])
// No --search: gh does not escape it, so a closing bracket in it reaches other repositories (verifier,
// measured on GitHub's public API).
const GH_TEXT = new Set(['--title', '--body'])
const GH_NAME = new Set(['--label', '--milestone', '--reason', '--add-label', '--remove-label'])
const GH_VALUE = new Set(['--base', '--head', '--assignee', '--reviewer', '--state', '--limit', '--json', '--add-assignee', '--remove-assignee', '--add-reviewer', '--remove-reviewer'])
const GH_VALUE_WORD = /^(?!-)(?!.*\.\.)[A-Za-z0-9._,/-]+$/
const GH_FLAG = new Set(['--draft', '--fill', '--comments'])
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

// Files that hold a secret by their name, wherever they are. Only asked about outside the bot folder.
const SECRET_FILE = /(^|\/)(\.env(\.[^/]*)?|\.git-credentials|[._]netrc|\.npmrc|\.pypirc|id_(rsa|dsa|ecdsa|ed25519)|[^/]*\.(pem|pfx|p12|key)|\.claude\.json(\.[^/]*)?)$/
// Files something else runs or obeys later, so writing one is running a program.
const RUNS_LATER = /(^|\/)(\.gitconfig|\.bashrc|\.bash_profile|\.profile|\.zshrc)$/
// Tools that run whatever they are given, so only shell.any reaches them, never a tool name in a role.
const SHELL_LIKE = new Set(['PowerShell', 'Monitor', 'Workflow', 'RunWorkflow', 'RemoteTrigger', 'REPL', 'CronCreate'])
const fullPath = (v: unknown): v is string => typeof v === 'string' && /^[a-z]:[\\/]/i.test(v) && !/(^|[\\/])\.\.([\\/]|$)/.test(v) && !/[\x00-\x1f]/.test(v)
// A role's folder, by the rule the app saves it with (lib/settings/schema/roles.ts): a folder below a
// drive, spelled one way only. "C:/." is the whole drive, and Windows drops a trailing dot or space
// from a name, so "C:/Windows." is C:/Windows. A colon past the drive names a stream, and one of those
// ("C:/:$I30:$INDEX_ALLOCATION") is the drive's own folder.
const roleFolder = (v: unknown): v is string => fullPath(v) && /^[a-z]:[\\/][^\\/]/i.test(v) && !/(^|[\\/])\.([\\/]|$)/.test(v) && !/[. ]([\\/]|$)/.test(v) && !v.slice(2).includes(':')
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

// What one person may unlock, worked out by the settings app (lib/roles). A field of any other shape
// means nobody unlocks anything: the guard stays as it is without roles.
type Person = { role: string; rules: string[]; tools: string[]; read: string[]; write: string[]; auto: boolean }
const stringList = (v: unknown, max: number): v is string[] => Array.isArray(v) && v.length <= max && v.every(s => typeof s === 'string')
function readPeople(v: unknown): Record<string, Person> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const all = Object.entries(v) as [string, any][]
  if (all.length > 500) return null
  for (const [id, p] of all) {
    if (!/^\d{17,20}$/.test(id) || !p || typeof p.role !== 'string' || !stringList(p.rules, 200) || !stringList(p.tools, 200)
      || !stringList(p.read, 50) || !stringList(p.write, 50) || typeof p.auto !== 'boolean' || ![...p.read, ...p.write].every(roleFolder)) return null
  }
  return v as Record<string, Person>
}

// Who this turn is for. The hook input names no sender, but it names the turn (prompt_id) and the
// session file, where Claude Code has filed the message that started the turn before it calls the
// model; a subagent gets its parent's file and prompt_id (measured, ADR-005 "R0"). A turn that no
// Discord message started (a timer, the bot's own console) has no sender, so it cannot inherit the
// rights of whoever spoke last. Every user_id in a message counts, not just the first: someone who
// types a fake tag, or has quotes in their name, still has their real id in there, and the rights
// are what all the ids share (grantFor), so a forgery can only lower them. Tool results and what the
// model wrote never count.
const DISCORD_SERVER = 'plugin:discord:discord'
// The id the plugin puts in the tag that opens the message. Without it the format is not what this code
// knows, and an id typed in the message must not be taken for it.
const OPENING_TAG_ID = /^\s*<channel\b[^>]*?\buser_id="\d{17,20}"/
const TRANSCRIPT_MAX = 64 * 1024 * 1024
const isDiscordEntry = (e: any) => e?.type === 'user' && e.origin?.kind === 'channel' && e.origin?.server === DISCORD_SERVER
function textOf(e: any): string {
  const c = e.type === 'attachment' ? JSON.stringify(e.attachment ?? '') : e.message?.content
  return typeof c === 'string' ? c : Array.isArray(c) ? c.map((b: any) => (typeof b?.text === 'string' ? b.text : '')).join('\n') : ''
}
const senderIds = (text: string) => [...text.matchAll(/user_id=\\?"(\d{17,20})\\?"/g)].map(m => m[1])
function tailOf(file: string, bytes: number): { text: string; whole: boolean } {
  const fd = openSync(file, 'r')
  try {
    const size = fstatSync(fd).size
    const start = Math.max(0, size - bytes)
    const buf = Buffer.alloc(size - start)
    const got = readSync(fd, buf, 0, buf.length, start)
    return { text: buf.toString('utf8', 0, got), whole: start === 0 }
  } finally { closeSync(fd) }
}
function sendersOfTurn(file: unknown, promptId: unknown): string[] {
  if (!fullPath(file) || !file.toLowerCase().endsWith('.jsonl') || typeof promptId !== 'string' || !promptId) return []
  try {
    for (let bytes = 1 << 20; bytes <= TRANSCRIPT_MAX; bytes *= 4) {
      const { text, whole } = tailOf(file, bytes)
      const lines = text.split('\n')
      if (!whole) lines.shift() // it starts in the middle of a line
      const entries = lines.map(l => { try { return JSON.parse(l) } catch { return null } })
      const first = entries.findIndex(e => e?.type === 'user' && e.promptId === promptId)
      // Settled only when the window also shows an earlier turn, or is the whole file. Every tool result
      // carries the prompt id too, so in a short window the first match can be one of those, or a later
      // message, and the message that started the turn is further back.
      if (!whole && !(first > 0 && entries.slice(0, first).some(e => e?.type === 'user'))) continue
      if (first < 0 || !isDiscordEntry(entries[first])) return []
      // Messages delivered together may sit just before it, back to the last thing the model said.
      let from = first
      while (from > 0 && entries[from - 1]?.type !== 'assistant') from--
      const ids = new Set<string>()
      for (let i = from; i < entries.length; i++) {
        const e = entries[i]
        const discord = isDiscordEntry(e)
        if (!discord && !(e?.type === 'attachment' && e.attachment?.type === 'queued_command')) continue
        const text = textOf(e)
        const found = senderIds(text)
        // Someone spoke and this code cannot tell who: nobody's rights can stand for that.
        if (!found.length || (discord && !OPENING_TAG_ID.test(text))) return []
        for (const id of found) ids.add(id)
      }
      return [...ids]
    }
  } catch { /* a file that cannot be read has no sender */ }
  return []
}
// The rights of a turn: what every sender holds. Anyone without an entry means none at all.
// Where a role's folders really are. One that turns out to be a whole drive (a junction to C:\, or a
// name Windows reads as the drive itself) opens nothing: a role lists folders, and the way to a whole
// drive is the rule read.outside, which the owner gives knowingly.
const realFolders = (list: string[]) => list.map(d => slash(realOf(d))).filter(d => /^[a-z]:\/[^/]/.test(d))
function grantFor(ids: string[], people: Record<string, Person>): Grant {
  if (!ids.length) return NO_GRANT
  const found = ids.map(id => (Object.hasOwn(people, id) ? people[id] : null))
  if (found.some(p => !p)) return NO_GRANT
  const shared = (pick: (p: Person) => string[]) => pick(found[0]!).filter(x => found.every(p => pick(p!).includes(x)))
  return {
    rules: new Set(shared(p => p.rules)), tools: shared(p => p.tools),
    read: realFolders(shared(p => p.read)), write: realFolders(shared(p => p.write)),
    auto: found.every(p => p!.auto), who: found.map(p => p!.role).join('+'),
  }
}

// models: the subagent models the bot may ask for (the configured bot model and cheaper ones,
// written by the app from bot settings; audit v0.5.0 security-4). Missing = none.
// efforts: the effort levels a subagent call may name (the bot's own level and lower ones, or up to the
// one the owner set for a /progress-record round; written by the app, lib/project.ts subagentEfforts).
// Missing = none, as before the creator reopened this on 2026-11-14.
type Policy = { home: string; logs: string; tools: string[]; models: string[]; efforts: string[]; memory: string | null; configDir: string; people: Record<string, Person> | null }
// Shapes, not names (ADR-022 G1): which models and levels exist is Claude Code's to say, and the app
// writes the lists from its answer, so a family Claude Code adds needs no new guard. On an Agent call
// `model` takes a model alias, not a full model id or inherit (code.claude.com/docs/en/sub-agents,
// read 2026-11-16): the shape refuses a full id, and a word of that shape that is no alias is the
// policy list's to refuse. A level has the app's EFFORT_NAME shape (lib/sources/claude-code/models.ts).
// The caps are the guard's own limits. The app keeps the same four (lib/contract/guard-shapes.ts) and
// drops what fails them before it writes guard.json, because one entry of another shape makes the
// whole policy invalid (tests/settings/guard-shapes.test.ts holds the two to each other).
const MODEL_ALIAS = /^[a-z]{2,20}$/
const EFFORT_LEVEL = /^[a-z]{2,12}$/
const MAX_MODELS = 50
const MAX_EFFORTS = 10
// A value of the call as it may appear in a refusal: cut short and JSON-encoded, so a line break or a
// quote in it cannot pass for more of the message.
const shownValue = (v: unknown): string => JSON.stringify((typeof v === 'string' ? v : JSON.stringify(v) ?? String(v)).slice(0, 40))
const AGENT_KEYS = new Set(['description', 'prompt', 'subagent_type', 'model', 'effort', 'run_in_background'])
const BUILTIN_AGENTS = new Set(['general-purpose', 'Explore', 'Plan'])
// The policy file is written by the settings app (lib/project.ts guardPolicy); this re-checks
// what a damaged or hand-edited file could get wrong (docs/research/panel-architecture.md "Guard
// policy per workspace"). It never widens what the guard allows beyond the bot's own home: the
// inbox is always the plugin's, and the tools it may add are MCP tools of other servers, which
// only reach the default branch (built-in and Discord tools keep their own checks).
function readPolicy(file: string): Policy {
  if (!fullPath(file)) deny(`guard policy ${file} must be a full path`)
  let p: any
  try { p = readJsonFile(file) } catch { deny(`guard policy ${file} is missing or not JSON`) }
  if (p?.v !== 1 || !fullPath(p.home) || !fullPath(p.logs) || !Array.isArray(p.tools) || p.tools.length > 200
    || !p.tools.every((t: unknown) => typeof t === 'string' && /^mcp__[A-Za-z0-9_-]{1,120}$/.test(t) && !t.startsWith('mcp__plugin_discord_'))
    || (p.models !== undefined && (!Array.isArray(p.models) || p.models.length > MAX_MODELS || !p.models.every((m: unknown) => typeof m === 'string' && MODEL_ALIAS.test(m))))
    || (p.efforts !== undefined && (!Array.isArray(p.efforts) || p.efforts.length > MAX_EFFORTS || !p.efforts.every((e: unknown) => typeof e === 'string' && EFFORT_LEVEL.test(e))))
    || (p.memory !== undefined && !(p.memory && typeof p.memory === 'object' && Object.keys(p.memory).length === 1 && typeof p.memory.config === 'string' && /^[0-9a-f]{64}$/.test(p.memory.config)))
    || (p.configDir !== undefined && !fullPath(p.configDir))) {
    deny(`guard policy ${file} is not valid`)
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
    deny(`guard policy ${file}: the bot's home ${p.home} is not allowed`)
  }
  // Refusals must land where the bot can't rewrite them, and in a folder that exists (an append
  // to a missing one would fail silently).
  const logs = slash(realOf(p.logs))
  if (basename(logs) !== 'logs' || !existsSync(p.logs) || overlaps(logs, home)) deny(`guard policy ${file}: logs must be an existing logs folder outside the bot's home`)
  return { home: p.home, logs: p.logs, tools: p.tools, models: p.models ?? [], efforts: p.efforts ?? [], memory: p.memory?.config ?? null, configDir: p.configDir ?? '', people: readPeople(p.people) }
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

const input = await Bun.stdin.text().then(t => JSON.parse(t)).catch(() => deny('unreadable hook input'))
try {
  const tool: string = (toolName = input.tool_name ?? '')
  const args = input.tool_input ?? {}
  const cwd: string = input.cwd ?? process.cwd()
  // Only the exact `--policy <full path>` form: anything else that names a policy (--policy=x)
  // must not quietly fall back to the legacy rules.
  if (process.argv.slice(2).some(a => a.startsWith('--policy') && a !== '--policy')) deny('use --policy <file>')
  const policy = POLICY_AT > 0 ? readPolicy(process.argv[POLICY_AT + 1] ?? '') : null
  if (policy) logDir = policy.logs
  if (SAFE_TOOLS.has(tool)) process.exit(0)
  if (policy?.people) grant = grantFor(sendersOfTurn(input.transcript_path, input.prompt_id), policy.people)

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
    if (!validWorkspaceDir(workspace)) deny('workspace in bot.config.json must be bot or bot/<folder>')
    BOT = slash(realOf(join(CODE_ROOT, workspace)))
    // The spelling is checked above; a junction inside bot/ could still lead anywhere.
    if (!inside(BOT, slash(realOf(join(CODE_ROOT, 'bot'))))) deny('the workspace folder leads outside bot/')
    if (ownFolderInReach(BOT)) deny('the bot can reach its own Claude Code folder')
  }
  // Below the bot folder only (the inbox itself lives under ~/.claude). CLAUDE.md anywhere,
  // because Claude Code loads nested ones as instructions.
  const isConfig = (p: string) => {
    const rel = inside(p, BOT) ? p.slice(BOT.length) : ''
    return p === BOT + '/roles.json' || /\/claude(\.local)?\.md$/.test(rel) || /\/\.claude(\/|$)/.test(rel) ||
      rel.endsWith('/.mcp.json') || /\/\.git(\/|$)/.test(rel)
  }
  // Writes only, and in every folder: what a tool loads or runs by itself once a folder is opened or
  // committed in. Claude Code's instructions, skills, commands, plugins and MCP servers (it loads
  // skills, commands and agents from a folder named with --add-dir: measured,
  // docs/research/attachment-inbox-2026-11-10.md) and other assistants read AGENTS.md, git's own files,
  // submodules and the usual hook folders, the workflows GitHub runs on a push, and an editor's tasks. A role that may write in a project folder must not plant these there; in the
  // bot's own folder a husky hook would run on the bot's next commit. The inbox lives under ~/.claude
  // and holds what people sent, so its path is no sign of config. A folder that sits inside a .claude
  // folder (a worktree) is refused too: the rule cannot tell it from that folder's config.
  const PLANTED = /\/(claude(\.local)?\.md|agents\.md|\.mcp\.json|\.gitmodules|[^/]*\.code-workspace)$|\/(\.claude|\.claude-plugin|\.git|\.githooks|\.husky|\.vscode|\.github\/(workflows|actions))(\/|$)/
  const plantsConfig = (p: string) => !inside(p, INBOX) && PLANTED.test(p)
  const readable = (p: string) => inside(p, BOT) || inside(p, INBOX)
  // Past the bot folder a role decides, but these stay behind files.protected: a role that could write
  // them could make itself Admin (the policy, the session file the sender is read from, the guard), and
  // they hold the secrets. Listed folders only: on a shared PC this is no wall around everything else.
  const realAll = (list: unknown[]) => list.filter((d): d is string => typeof d === 'string' && d !== '').map(d => slash(realOf(d)))
  const systemRead = () => realAll([join(homedir(), '.claude'), STATE_DIR, CODE_ROOT,
    join(homedir(), '.ssh'), join(homedir(), '.aws'), join(homedir(), '.gnupg'), join(homedir(), '.config'), join(homedir(), 'AppData'),
    policy?.logs, policy ? dirname(process.argv[POLICY_AT + 1]) : '', policy?.configDir, process.env.CLAUDE_CONFIG_DIR])
  const systemWrite = () => [...systemRead(), ...realAll([join(homedir(), 'DiscordBotReleases'), join(homedir(), 'Documents', 'WindowsPowerShell'), join(homedir(), 'Documents', 'PowerShell')])]
  const writable = (p: string) => inside(p, BOT) && !isConfig(p) && !plantsConfig(p)
  const checkWrite = (target: unknown) => {
    const p = canonical(String(target), cwd)
    if (writable(p)) return
    const why = `writing outside the bot folder or into its config: ${target}`
    if (isConfig(p) || plantsConfig(p) || systemWrite().some(d => inside(p, d)) || SECRET_FILE.test(p) || RUNS_LATER.test(p)) return block('write.protected', why)
    if (grant.write.some(d => inside(p, d))) { usedRules.add('folder'); return }
    block('write.outside', why)
  }
  // A tool reads one of these names and ignores the others, and which one differs per tool, so every
  // name that is there is checked: the guard must never check one path while the tool takes another.
  const named = (...values: unknown[]) => values.filter(v => v != null && v !== '')
  const checkRead = (raw: unknown, folder = false) => {
    if (raw == null || raw === '') return
    const p = canonical(String(raw), cwd)
    if (readable(p)) return
    const why = `reading outside the bot folder: ${raw}`
    // A folder read (Grep, Glob, LS) reaches what the folder holds, so a parent of a protected folder
    // counts as protected too.
    if (systemRead().some(d => inside(p, d) || (folder && d.startsWith(p + '/'))) || SECRET_FILE.test(p)) return block('read.protected', why)
    if (grant.read.some(d => inside(p, d))) { usedRules.add('folder'); return }
    block('read.outside', why)
  }
  // The fixed part of a glob pattern ("../../x/**" -> "../../x") must stay inside too.
  const globBase = (pattern: string) => {
    // "**/../../x" hides the climb after a wildcard, where the fixed prefix check can't see it.
    if (/(^|[\\/])\.\.([\\/]|$)/.test(pattern)) block('read.climb', `patterns that climb out of the folder are not allowed: ${pattern}`)
    return pattern.split(/[*?[{]/)[0].replace(/[^\\/]*$/, '') || '.'
  }

  switch (tool) {
    case 'Read':
    case 'NotebookRead':
    case 'LS':
      for (const target of named(args.file_path, args.notebook_path, args.path)) checkRead(target, tool === 'LS')
      break
    case 'Grep':
      checkRead(args.path, true)
      if (args.glob) checkRead(resolve(cwd, expandPath(args.path ?? '.'), expandPath(globBase(String(args.glob)))), true)
      break
    case 'Glob':
      checkRead(args.path, true)
      if (args.pattern) checkRead(resolve(cwd, expandPath(args.path ?? '.'), expandPath(globBase(String(args.pattern)))), true)
      break
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
    case 'NotebookEdit': {
      const targets = named(args.file_path, args.notebook_path)
      if (!targets.length) deny('writing without a target file')
      for (const target of targets) checkWrite(target)
      break
    }
    // Bash only. The bot runs with the PowerShell tool off (discord-bot.ps1), and checkShell reads a
    // command the way bash does: PowerShell also takes curly quotes as quotes and splits on U+0085,
    // so the words checked here would not be the words that run. It falls to the refusal below.
    case 'Bash': {
      if (grant.rules.has('shell.any')) { usedRules.add('shell.any'); break }
      if (checkProjectCommand(String(args.command ?? ''), canonical(cwd, cwd), BOT)) break
      let perms: any = {}
      try { perms = readJsonFile(join(BOT, '.claude', 'settings.json')).permissions ?? {} } catch {}
      checkShell(String(args.command ?? ''), canonical(cwd, cwd), BOT, [...(perms.allow ?? []), ...(perms.ask ?? [])], policy?.memory ?? null)
      break
    }
    case 'mcp__plugin_discord_discord__reply':
    case 'mcp__plugin_discord_discord__edit_message':
      // The owners' one-time login links sit in DMs the bot can fetch; never let one be reposted.
      if (SECRET_TEXT.test(String(args.text ?? ''))) deny('the message contains a login link, key or token')
      // A `files` of any other shape (a string, an object) would skip the checks below.
      if ('files' in args && !(Array.isArray(args.files) && args.files.every((f: unknown) => typeof f === 'string'))) deny('files must be a list of file paths')
      for (const f of args.files ?? []) {
        // The plugin opens the path as given, from its own folder, so a relative one is not the file
        // checked here (its schema asks for absolute paths).
        if (!/^[a-z]:[\\/]/i.test(String(f))) deny(`attachments need a full path: ${f}`)
        const p = canonical(String(f), cwd)
        const why = `attaching a file from outside the bot folder or inbox: ${f}`
        if (isConfig(p) || (!readable(p) && (systemRead().some(d => inside(p, d)) || SECRET_FILE.test(p)))) block('read.protected', why)
        else if (!readable(p)) block('attach.outside', why)
      }
      break
    case 'WebFetch': {
      let u: URL
      try { u = new URL(String(args.url ?? '')) } catch { deny(`not a valid URL: ${args.url}`) }
      if (!/^https?:$/.test(u.protocol)) deny(`only public http(s) addresses can be fetched: ${args.url}`)
      if (privateHost(u.hostname)) block('web.private', `only public http(s) addresses can be fetched: ${args.url}`)
      break
    }
    case 'Task':
    case 'Agent':
      // A subagent is a second session on the shared Max quota, and its input can ask for a dearer
      // model or effort, another permission mode (`mode`), a team, the background, or a git
      // worktree outside the bot folder (`isolation`). Only the keys below pass (Claude Code's
      // AgentInput, sdk-tools.d.ts 2.1.310; audit v0.5.0 security-4 and its verifier, 2026-11-05).
      for (const k of Object.keys(args)) if (!AGENT_KEYS.has(k)) block(k === 'mode' ? 'agents.mode' : 'agents.option', `subagent option ${k} is not allowed`)
      // Claude Code runs subagents in the background by default, and in a terminal session always,
      // unless background tasks are off. discord-bot.ps1 starts the bot with
      // CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1 and this hook runs with the session's environment,
      // so a session started any other way gets no subagents.
      if (process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS !== '1') block('agents.background', 'subagents need the bot started with background tasks off (discord-bot.ps1 start)')
      if (args.run_in_background !== undefined && args.run_in_background !== false) block('agents.background', 'background subagents are not allowed')
      // A built-in agent only: a plugin's or the user's own definition sets its own model, effort
      // and background. (Whether a subagent's own tool calls reach this hook is checked on the real
      // bot, R-36.)
      if (args.subagent_type !== undefined && !(typeof args.subagent_type === 'string' && BUILTIN_AGENTS.has(args.subagent_type))) {
        block('agents.type', `subagent type ${String(args.subagent_type)} is not allowed (built-in agents only: ${[...BUILTIN_AGENTS].join(', ')})`)
      }
      // The model: the bot's own or a cheaper one, as the app lists them in the policy. Without
      // `model`, general-purpose runs on the session's model (Claude Code docs, sub-agents).
      // A value that is no model alias at all (a full id, another case, not a string) is refused for
      // everyone first, a role that unlocks agents.model included: the Agent tool takes no such value,
      // so the unlock never needs it, and the list below is then only the cost rule.
      if (args.model !== undefined) {
        if (!(typeof args.model === 'string' && MODEL_ALIAS.test(args.model))) deny(`subagent model ${shownValue(args.model)} is not a model alias`)
        if (!(policy?.models ?? []).includes(args.model)) {
          block('agents.model', `subagent model ${String(args.model)} is not allowed here (allowed: ${(policy?.models ?? []).join(', ') || 'the bot model only'})`)
        }
      }
      // The effort: a level the app lists in the policy, and no other. A higher one spends more of the
      // shared quota, as a dearer model does, so it falls under the same rule. The shape first, as above.
      if (args.effort !== undefined) {
        if (!(typeof args.effort === 'string' && EFFORT_LEVEL.test(args.effort))) deny(`subagent effort ${shownValue(args.effort)} is not an effort level`)
        if (!(policy?.efforts ?? []).includes(args.effort)) {
          block('agents.model', `subagent effort ${String(args.effort)} is not allowed here (allowed: ${(policy?.efforts ?? []).join(', ') || 'none: leave it out'})`)
        }
      }
      break
    default:
      // R-8: an allowlist, not a list of dangerous argument names. A tool this guard doesn't
      // model (a new built-in, a waiter that runs commands, an MCP server added later) is refused,
      // unless the workspace policy lists it (MCP tools of other servers only, readPolicy).
      if (policy?.tools.includes(tool)) break
      if (SHELL_LIKE.has(tool)) { block('shell.any', `tool ${tool} is not covered by the guard`); break }
      // A role may name a tool, or every tool of one MCP server (mcp__server__*).
      if (grant.tools.some(t => t === tool || (t.length > 8 && t.startsWith('mcp__') && t.endsWith('__*') && tool.startsWith(t.slice(0, -1))))) { usedRules.add('named tool'); break }
      block('tools.unknown', `tool ${tool} is not covered by the guard`)
  }
  if (usedRules.size) noteUnlocked()
  // A role set to `auto` also skips Claude Code's Allow button. Its deny rules still hold: they run
  // before this hook is called (measured, ADR-005 "R0").
  if (grant.auto) writeSync(1, JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'the sender\'s role allows it without asking' } }))
  process.exit(0)
} catch (e) {
  deny(`guard error: ${(e as Error).message}`)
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
  if (/[;&|<>`\r\n(){}$"'\\]/.test(cmd)) refuseShell('quotes, backslashes, operators, sub-expressions and variables are not allowed: run one plain command')
  const w = cmd.trim().split(/\s+/).filter(Boolean)
  if (!w.length) refuseShell('empty command')
  const ok = ruleWords(rules).some(rule => {
    const prefix = rule[rule.length - 1] === '*' ? rule.slice(0, -1) : rule
    const exact = prefix.length === rule.length
    if (exact ? w.length !== prefix.length : w.length < prefix.length) return false
    return prefix.every((part, i) => part === w[i])
  })
  if (!ok) refuseShell('this shell command is not in the allowed rules of the settings app')
  checkArgs(w.slice(1))
  if (w[0] === 'git' || w[0] === 'gh') {
    // The coordinator's own folder sits inside the control-panel repo: git there would show
    // the panel's code and uncommitted changes, and gh would act with the owner's GitHub login.
    if (!cwd.startsWith(bot + '/repos/')) refuseShell(`${w[0]} only runs inside bot/repos/<project>`)
  }
  const inMemory = inMemoryClone(cwd, bot, memory)
  if (w[0] === 'git') checkGit(w.slice(1), inMemory)
  if (w[0] === 'gh') checkGh(w.slice(1), inMemory)
}

function checkArgs(words: string[]): void {
  for (const a of words) {
    checkArg(a)
    // In "--name=value" the value is an argument too (--upload-pack=C:/x/evil.cmd).
    const eq = a.startsWith('-') ? a.indexOf('=') : -1
    if (eq > 0) checkArg(a.slice(eq + 1))
  }
}

function checkArg(a: string): void {
  if (/^[a-z]:/i.test(a) || /^[\/~]/.test(a) || /(^|\/)\.\.(\/|$)/.test(a)) refuseShell(`paths outside the current folder are not allowed: ${a}`)
  if (/[*?[\]]/.test(a)) refuseShell(`wildcards are not allowed: ${a}`)
  if (/::|^[a-z]+:\/\/|@/i.test(a)) refuseShell(`URLs and remote addresses are not allowed: ${a}`)
}

function checkGit(args: string[], inMemory: boolean): void {
  const sub = args[0] ?? ''
  // Options before the subcommand (-c core.pager=..., -C <dir>) reconfigure git itself.
  if (sub.startsWith('-')) refuseShell('git options before the subcommand are not allowed')
  if (!Object.hasOwn(GIT_OPTIONS, sub)) refuseShell(`git ${sub} is not a subcommand the guard can check`)
  // Any other word after fetch or pull names a place to read from, and a file or folder the bot wrote
  // can point at any repository on this PC.
  if (sub === 'fetch' || sub === 'pull') {
    const [remote, ref, ...more] = args.slice(1)
    if (more.length || (remote !== undefined && remote !== 'origin') || (ref !== undefined && !SAFE_REF.test(ref))) refuseShell(`git ${sub} only takes origin and a branch`)
  }
  if (MEMORY_GIT.has(sub)) {
    if (!inMemory) refuseShell(`git ${sub} only runs in the memory repository's clone (repos/memory, set up in the settings app)`)
    if (sub === 'push' && args.length > 1) refuseShell('git push takes nothing: it pushes the current branch to the memory repository')
    if (sub === 'commit') {
      // Exactly -m <one word>: a word after it is a pathspec, which commits the current content
      // of any tracked file, outside notes/ (2.2 security verifier, second pass).
      const rest = args.slice(1)
      const only = 'git commit takes only -m <one word>: it commits what git add staged under notes/'
      if (!rest.length || !rest[0].startsWith('-')) refuseShell(only)
      const [name, value] = gitOption(sub, GIT_OPTIONS.commit, rest[0])
      const message = value ?? rest[1]
      if ((name !== '-m' && name !== '--message') || rest.length !== (value === undefined ? 2 : 1) || !message || message.startsWith('-')) refuseShell(only)
    }
    if (sub === 'add') for (const a of args.slice(1)) if (a !== '--' && !a.startsWith('notes/')) refuseShell(`git add only takes files under notes/: ${a}`)
  }
  const opts = GIT_OPTIONS[sub]
  for (const a of args.slice(1)) {
    if (!a.startsWith('-')) {
      // rev:path addresses files by object name (e.g. HEAD:../x); remote URLs are blocked above.
      if (a.includes(':')) refuseShell(`git object paths are not allowed: ${a}`)
      continue
    }
    const [name, value] = gitOption(sub, opts, a)
    const kind = opts[name]
    if (value === undefined) continue
    if (kind === 'flag') refuseShell(`git option ${name} takes no value (one short option per word): ${a}`)
    if (kind === 'num' ? !/^\d+$/.test(value) : Array.isArray(kind) ? !kind.includes(value) : kind === 'rev' && value.includes(':')) refuseShell(`git option value not allowed: ${a}`)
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
    if (!Object.hasOwn(opts, '--')) refuseShell(`git ${sub} takes no "--"`)
    return ['--', undefined]
  }
  if (/^-\d+$/.test(a) && Object.hasOwn(opts, '-n')) return ['-n', a.slice(1)] // git log -5 = -n 5
  if (!a.startsWith('--')) {
    const name = a.slice(0, 2)
    if (!Object.hasOwn(opts, name)) refuseShell(`git ${sub} option not allowed: ${a}`)
    return [name, a.length > 2 ? a.slice(2) : undefined]
  }
  const eq = a.indexOf('=')
  let name = eq < 0 ? a : a.slice(0, eq)
  if (!/^--[a-z0-9][a-z0-9-]*$/.test(name)) refuseShell(`git ${sub} option not allowed: ${a}`)
  if (!Object.hasOwn(opts, name)) {
    const hits = Object.keys(opts).filter(o => o.startsWith(name))
    if (hits.length !== 1) refuseShell(hits.length ? `ambiguous git option ${a} (could be ${hits.join(', ')})` : `git ${sub} option not allowed: ${a}`)
    name = hits[0]
  }
  return [name, eq < 0 ? undefined : a.slice(eq + 1)]
}

function checkGh(args: string[], inMemory: boolean): void {
  const cmd = args.slice(0, 2).join(' ')
  const allowed = inMemory ? GH_MEMORY : GH_READ
  if (args.length < 2 || args[0].startsWith('-') || args[1].startsWith('-') || !allowed.has(cmd)) {
    refuseShell(`gh ${cmd} is not allowed ${inMemory ? 'in the memory clone' : 'here'} (allowed: ${[...allowed].join(', ')})`)
  }
  // A bare name after `gh repo view` means <the login's own account>/<name> (audit v0.5.0 security-3).
  if (cmd === 'repo view' && args.slice(2).some(a => !a.startsWith('-'))) refuseShell('gh repo view only shows the repository of the current folder')
  // OWNER/REPO arguments or -R would reach any repository the owner's GitHub account can see.
  // --web/-w would open the owner's logged-in browser.
  const refuse = (a: string) => refuseShell(`gh can only act on the repository of the current folder: ${a}`)
  for (const a of args) {
    if (!a.startsWith('-')) {
      if (a.includes('/')) refuse(a)
      continue
    }
    // gh's flag parser reads "-Rowner/repo" as -R owner/repo and "-cw" as -c -w, and takes
    // "--web=true" for --web, so a short flag must stand alone and a long one is its name.
    if (!a.startsWith('--') && a.length > 2) refuseShell(`gh short options must stand alone: ${a}`)
    const eq = a.indexOf('=')
    const name = eq < 0 ? a : a.slice(0, eq)
    if (name === '-R' || name.startsWith('--repo') || name === '-w' || name === '--web') refuse(a)
    if (eq >= 0 && a.slice(eq + 1).includes('/')) refuse(a)
    // A jq program reads the environment (--jq env.GH_TOKEN prints the memory token; 2.2 security
    // verifier, HIGH-1), and --editor starts another program.
    if (name === '-q' || name === '--jq' || name === '-e' || name === '--editor') refuseShell(`gh ${name} is not allowed: a --jq program can read the environment and --editor starts another program`)
  }
}

// git.projects and gh.projects: rights a role adds, so they pass commands by a list of their own
// instead of unlocking refusals on the shell path, whose checks stay as they are for everyone else.
// A command that does not fit returns false and goes down that path. Not the memory clone: its rules
// (checkGit, checkGh) are stricter on purpose.
function projectRepo(dir: string, bot: string): boolean {
  const name = dir.startsWith(bot + '/repos/') ? dir.slice(bot.length + 7) : ''
  if (!name || name.includes('/') || name === 'memory') return false
  // A real .git folder, which the bot cannot write (isConfig). Without one, git walks up to the control
  // panel's own repository, or reads a folder the bot wrote as a bare repository, and the config of
  // that one can run programs.
  try {
    const g = lstatSync(join(dir, '.git'))
    if (!g.isDirectory() || g.isSymbolicLink()) return false
  } catch {
    return false
  }
  const why = repoRunsItsOwn(dir)
  if (why) deny(`repos/${name} is closed to git.projects and gh.projects: ${why}. Git could run it on any command, and the bot can write the project's files. What to do with this repository is the owner's call`)
  return true
}

// Why git could run something of the project's in this repository, or null. The .git folder is out of
// the bot's reach, but what it says can point into the work tree, which is not: husky's hooksPath, an
// include, a hook that calls a script of the project. git runs hooks on add, status and fetch too, so no
// list of safe commands closes this, and a hook counts whatever it calls.
function repoRunsItsOwn(dir: string): string | null {
  let text: string
  try {
    text = readFileSync(join(dir, '.git', 'config'), 'utf8')
  } catch {
    return '.git/config cannot be read'
  }
  let section = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line[0] === '#' || line[0] === ';') continue
    const head = /^\[([a-z0-9-]+)(\s+"([^"\\]|\\.)*")?\]$/i.exec(line)
    if (head) {
      section = head[1].toLowerCase()
      continue
    }
    // Names only in the message: a value can hold a secret, and the message reaches the model.
    const key = /^[a-z][a-z0-9-]*(?=\s*(=|$))/i.exec(line)?.[0].toLowerCase()
    if (!key || !Object.hasOwn(PLAIN_GIT_CONFIG, section) || !PLAIN_GIT_CONFIG[section].test(key)) return `its .git/config sets ${section}.${key ?? '?'}, which the guard does not know`
    // A remote that is a folder runs git's server side in that folder, under that folder's own config.
    if (section === 'remote' && (key === 'url' || key === 'pushurl') && !/=\s*"?(https:\/\/|ssh:\/\/|git@)/i.test(line)) return 'its .git/config has a remote that is not an https or ssh address'
  }
  try {
    const hook = readdirSync(join(dir, '.git', 'hooks')).find(f => !f.endsWith('.sample'))
    return hook ? `it has a git hook of its own (${hook})` : null
  } catch {
    return null
  }
}

// main and master, and what the clone says the default branch is, which is often neither.
function isDefaultBranch(dir: string, name: string): boolean {
  if (DEFAULT_BRANCH.test(name)) return true
  try {
    return readFileSync(join(dir, '.git', 'refs', 'remotes', 'origin', 'HEAD'), 'utf8').trim().toLowerCase() === `ref: refs/remotes/origin/${name}`.toLowerCase()
  } catch {
    return false
  }
}

// The words of a command the shell would pass on as they are: plain words, and whole double-quoted
// words with nothing inside to expand. Anything else is not one simple command.
function plainWords(cmd: string): string[] | null {
  if (/[\r\n]/.test(cmd)) return null
  const word = /"([^"\\$`!]*)"(?=[ \t]|$)|([A-Za-z0-9_@%+=:,./-]+)(?=[ \t]|$)/y
  const words: string[] = []
  let at = 0
  for (;;) {
    while (cmd[at] === ' ' || cmd[at] === '\t') at++
    if (at >= cmd.length) return words
    word.lastIndex = at
    const m = word.exec(cmd)
    if (!m) return null
    words.push(m[1] ?? m[2])
    at = word.lastIndex
  }
}

function checkProjectCommand(cmd: string, cwd: string, bot: string): boolean {
  const git = grant.rules.has('git.projects')
  const gh = grant.rules.has('gh.projects')
  if (!git && !gh) return false
  // The rule for a Discord message, for what would land on GitHub.
  if (SECRET_TEXT.test(cmd)) return false
  const w = plainWords(cmd)
  if (!w?.length) return false
  let ok = false
  if (w[0] === 'cd' && w.length === 2) {
    // Claude Code keeps the folder between commands, and gh has no -C. Only to a repo or back.
    const to = shellFolder(w[1], cwd)
    ok = !!to && (to === bot || projectRepo(to, bot) || to === bot + '/repos/memory')
  } else if (w[0] === 'git' && git) ok = projectGit(w.slice(1), cwd, bot)
  else if (w[0] === 'gh' && gh) ok = projectGh(w.slice(1), cwd, bot)
  if (ok) usedRules.add(w[0] === 'cd' ? 'cd' : w[0] === 'gh' ? 'gh.projects' : 'git.projects')
  return ok
}

function projectGit(words: string[], cwd: string, bot: string): boolean {
  let args = words
  let dir = cwd
  if (args[0] === '-C') {
    if (args.length < 3) return false
    const to = shellFolder(args[1], cwd)
    if (!to) return false
    dir = to
    args = args.slice(2)
  }
  if (!projectRepo(dir, bot)) return false
  const sub = args[0] ?? ''
  const rest = args.slice(1)
  // What the guard already checks, now also reachable with -C and without an owner's rule.
  if (Object.hasOwn(GIT_OPTIONS, sub) && !MEMORY_GIT.has(sub)) {
    checkArgs(rest)
    checkGit(args, false)
    return true
  }
  if (!Object.hasOwn(PROJECT_GIT_WRITE, sub)) return false
  const opts = PROJECT_GIT_WRITE[sub]
  if (sub === 'commit') return rest.length === 2 && rest[0] === '-m' && rest[1] !== '' && !rest[1].startsWith('-')
  const plain = rest.filter(a => !opts.includes(a))
  if (!plain.every(a => SAFE_REF.test(a))) return false
  if (sub === 'push') {
    const flags = rest.length - plain.length
    return flags <= 1 && plain.length === 2 && plain[0] === 'origin' && !REF_PREFIX.test(plain[1]) && !isDefaultBranch(dir, plain[1])
      && (flags === 0 || !plain.includes(rest[0]))
  }
  if (sub === 'switch') return plain.length === 1 && rest.length <= 2
  if (sub === 'branch') return plain.length === 0
  return rest.length > 0 // add: something to add
}

function projectGh(args: string[], cwd: string, bot: string): boolean {
  if (!projectRepo(cwd, bot)) return false
  const cmd = args.slice(0, 2).join(' ')
  if (args.length < 2 || !GH_PROJECT.has(cmd)) return false
  const rest = args.slice(2)
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]
    if (GH_TEXT.has(a) || GH_VALUE.has(a)) {
      const v = rest[++i]
      if (v === undefined || v.startsWith('-') || (GH_VALUE.has(a) && !GH_VALUE_WORD.test(v))) return false
    } else if (GH_NAME.has(a)) {
      const v = rest[++i]
      if (v === undefined || v.startsWith('-') || /[():]/.test(v)) return false
    } else if (!GH_FLAG.has(a)) {
      // A number or a branch name. No repo view <name> (the login's own account), and create takes none.
      if (cmd === 'repo view' || cmd.endsWith(' create') || !SAFE_REF.test(a)) return false
    }
  }
  return true
}
