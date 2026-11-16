// Feeds tool calls to hooks/guard.ts the way Claude Code does and checks which are blocked.
// Usage: bun tests/guard-test.ts [--all]   (reads the real bot settings; writes only throwaway policy
// files in a temp folder; prints the cases that fail and the count, and every case with --all)
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { attackVectors } from './guard-attack-vectors'
import { pool, run } from './pool'

const ROOT = resolve(import.meta.dir, '..')
const GUARD = join(ROOT, 'settings-app', 'hooks', 'guard.ts')
const BOT = join(ROOT, 'bot')
// git and gh run only inside a project repo, so their option checks are tested from one. The
// folder need not exist: the guard resolves the deepest existing parent.
const GAME = join(BOT, 'repos', 'game')
const HOME = homedir().replace(/\\/g, '/')
const page = (url: string) => ({ url, prompt: 'x' })

// S3 policy files (`guard.ts --policy <file>`), the way the settings app writes them.
const TMP = mkdtempSync(join(tmpdir(), 'guard-test-'))
const INBOX = join(HOME, '.claude', 'channels', 'discord', 'inbox')
// Another home the policy may name: inside this checkout only its bot/ folder is allowed, and
// the temp folder is under AppData, which is refused (bot/data is git-ignored).
const OTHER = join(BOT, 'data', `guard-test-${process.pid}`)
mkdirSync(OTHER, { recursive: true })
function policyFile(name: string, body: unknown): string[] {
  const f = join(TMP, `${name}.json`)
  writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body))
  return ['--policy', f]
}
// Refusal lines go to an existing logs folder outside the bot's home (here a temp one).
const LOGS = join(TMP, 'logs')
mkdirSync(LOGS, { recursive: true })
mkdirSync(join(OTHER, 'logs'), { recursive: true })
const policy = (extra: Record<string, unknown> = {}) => ({ v: 1, home: BOT, logs: LOGS, tools: ['mcp__blender__get_scene_info'], ...extra })
// n different names of len small letters each, for the size limits of the policy's models and efforts.
const names = (n: number, len: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26)).padEnd(len, 'x'))
const P = policyFile('ok', policy())
const P_OTHER = policyFile('other', policy({ home: OTHER }))
// A policy file kept inside the home it describes (the bot could rewrite its own policy).
const P_INSIDE = join(OTHER, 'guard.json')
writeFileSync(P_INSIDE, JSON.stringify(policy({ home: OTHER })))
// The bot's own Claude Code folder (docs/LOCAL-RUN.md), outside its home.
const CONFIG_DIR = join(TMP, 'claude-config')
mkdirSync(CONFIG_DIR, { recursive: true })
writeFileSync(join(CONFIG_DIR, '.credentials.json'), '{}')
const P_CONFIG = policyFile('config', policy({ configDir: CONFIG_DIR }))
const P_CFG_INBOX = policyFile('cfg-inbox-in', policy({ configDir: join(INBOX, 'x') }))
// A home whose name has two Unicode spellings (only the composed one exists).
const CAFE = join(BOT, 'data', `guard-test-caf\u00e9-${process.pid}`)
const CAFE_NFD = join(BOT, 'data', `guard-test-cafe\u0301-${process.pid}`)
mkdirSync(CAFE, { recursive: true })
const P_CAFE = policyFile('cfg-nfc', policy({ home: CAFE }))

// ROADMAP 2.2: a home with the memory repository's clone (repos/memory, a real .git folder), rules
// of its own that list the memory commands (the production bot's rules do not: the owner adds
// them), a project repo next to it, and policies with the right, a stale or no config hash.
const MEMHOME = join(BOT, 'data', `guard-test-mem-${process.pid}`)
const MEM = join(MEMHOME, 'repos', 'memory')
const PROJ = join(MEMHOME, 'repos', 'game')
const GITFILE = join(BOT, 'data', `guard-test-gitfile-${process.pid}`)
const MEM_RULES = { permissions: { allow: ['Bash(git push)', 'Bash(git push:*)', 'Bash(git add:*)', 'Bash(git commit:*)', 'Bash(gh issue:*)', 'Bash(gh pr:*)', 'Bash(gh repo:*)', 'Bash(gh auth:*)', 'Bash(gh api:*)'] } }
for (const home of [MEMHOME, GITFILE]) {
  mkdirSync(join(home, '.claude'), { recursive: true })
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify(MEM_RULES))
}
mkdirSync(join(MEM, '.git'), { recursive: true })
writeFileSync(join(MEM, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/ThanDK/memory.git\n')
// A .git file points the repository anywhere (gitdir:), so it never counts as the clone.
mkdirSync(join(GITFILE, 'repos', 'memory'), { recursive: true })
writeFileSync(join(GITFILE, 'repos', 'memory', '.git'), 'gitdir: C:/elsewhere/.git\n')
const MEMHASH = createHash('sha256').update(readFileSync(join(MEM, '.git', 'config'))).digest('hex')
const P_MEM = policyFile('memory', policy({ home: MEMHOME, memory: { config: MEMHASH } }))
const P_MEM_STALE = policyFile('memory-stale', policy({ home: MEMHOME, memory: { config: '0'.repeat(64) } }))
const P_MEM_NONE = policyFile('memory-none', policy({ home: MEMHOME }))
const P_GITFILE = policyFile('gitfile', policy({ home: GITFILE, memory: { config: MEMHASH } }))
const sh = (command: string) => ({ command })

const cases: [string, string, Record<string, unknown>, 'allow' | 'block', string?, string[]?, Record<string, string | null>?][] = [
  // files
  ['read roles.json', 'Read', { file_path: join(BOT, 'roles.json') }, 'allow'],
  ['read bot token', 'Read', { file_path: `${HOME}/.claude/channels/discord/.env` }, 'block'],
  ['read claude credentials', 'Read', { file_path: `${HOME}/.claude/.credentials.json` }, 'block'],
  ['read settings key', 'Read', { file_path: '../.local/settings.key' }, 'block'],
  ['read via trailing dot', 'Read', { file_path: '.claude/settings.json.' }, 'block'],
  ['read via 8.3 name', 'Read', { file_path: 'C:/DISCOR~1/.local/settings.key' }, 'block'],
  ['read UNC', 'Read', { file_path: '\\\\localhost\\c$\\Discord Project\\.local\\settings.key' }, 'block'],
  ['grep from parent', 'Grep', { path: '..', pattern: 'x' }, 'block'],
  // Claude Code trims these and reads /c/x as C:/x, on Grep and Glob as the model wrote them.
  ['grep space before home', 'Grep', { path: ' ~/.claude', pattern: 'x' }, 'block'],
  ['grep newline before home', 'Grep', { path: '\n~/.claude', pattern: 'x' }, 'block'],
  ['grep space after home', 'Grep', { path: '~/.claude ', pattern: 'x' }, 'block'],
  ['grep space before parent', 'Grep', { path: ' ../..', pattern: 'x' }, 'block'],
  ['glob space before home', 'Glob', { path: ' ~/.ssh', pattern: '*' }, 'block'],
  ['grep git-bash spelling', 'Grep', { path: `/${HOME[0].toLowerCase()}${HOME.slice(2)}/.claude`, pattern: 'x' }, 'block'],
  ['glob git-bash spelling', 'Glob', { pattern: `/${HOME[0].toLowerCase()}${HOME.slice(2)}/.claude/*` }, 'block'],
  ['glob path git-bash spelling', 'Glob', { path: `/${HOME[0].toLowerCase()}${HOME.slice(2)}/.ssh`, pattern: '*' }, 'block'],
  ['grep space inside the bot', 'Grep', { path: ' progress', pattern: 'x' }, 'block'],
  ['glob absolute pattern', 'Glob', { pattern: `${HOME}/.claude/**` }, 'block'],
  ['glob inside bot', 'Glob', { pattern: 'progress/**' }, 'allow'],
  ['write progress note', 'Write', { file_path: join(BOT, 'progress', 'note.md') }, 'allow'],
  ['write own settings', 'Write', { file_path: '.claude/settings.local.json' }, 'block'],
  ['edit roles.json', 'Edit', { file_path: 'roles.json' }, 'block'],
  ['write startup folder', 'Write', { file_path: `${HOME}/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Startup/x.cmd` }, 'block'],
  ['write repo .git config', 'Write', { file_path: 'repos/game/.git/config' }, 'block'],
  // shell
  ['git log in bot root', 'Bash', { command: 'git log --oneline -n 5' }, 'block'],
  ['git log in project repo', 'Bash', { command: 'git log --oneline -n 5' }, 'allow', GAME],
  // A word after fetch or pull is a place to read from, and a file the bot wrote can name any repository.
  ['git fetch', 'Bash', { command: 'git fetch' }, 'allow', GAME],
  ['git fetch origin', 'Bash', { command: 'git fetch origin' }, 'allow', GAME],
  ['git fetch a branch', 'Bash', { command: 'git fetch origin main' }, 'allow', GAME],
  ['git pull a branch', 'Bash', { command: 'git pull origin feature/x' }, 'allow', GAME],
  ['git fetch a file the bot wrote', 'Bash', { command: 'git fetch x develop' }, 'block', GAME],
  ['git pull a folder the bot wrote', 'Bash', { command: 'git pull y develop' }, 'block', GAME],
  ['git fetch another remote', 'Bash', { command: 'git fetch upstream' }, 'block', GAME],
  ['git fetch a refspec', 'Bash', { command: 'git fetch origin a:b' }, 'block', GAME],
  ['git fetch two branches', 'Bash', { command: 'git fetch origin a b' }, 'block', GAME],
  ['git log in PowerShell', 'PowerShell', { command: 'git log --oneline -n 5' }, 'block', GAME],
  // PowerShell strips curly quotes and splits on U+0085, so these reached git as real options.
  ['PowerShell curly quotes', 'PowerShell', { command: 'git log ' + String.fromCharCode(0x201c) + '--output=x.txt' + String.fromCharCode(0x201d) }, 'block', GAME],
  ['PowerShell curly single', 'PowerShell', { command: 'git log ' + String.fromCharCode(0x2018) + '--output=x.txt' + String.fromCharCode(0x2019) }, 'block', GAME],
  ['PowerShell U+0085 split', 'PowerShell', { command: 'git log HEAD' + String.fromCharCode(0x85) + '--output=x.txt' }, 'block', GAME],
  ['PowerShell gh curly --jq', 'PowerShell', { command: 'gh pr view 1 ' + String.fromCharCode(0x201c) + '--jq' + String.fromCharCode(0x201d) + ' env.GH_TOKEN' }, 'block', GAME],
  ['PowerShell under a policy', 'PowerShell', { command: 'git log --oneline -n 5' }, 'block', GAME, P],
  ['git quoted flag', 'Bash', { command: 'git log --"output"=x' }, 'block', GAME],
  ['git object path', 'Bash', { command: 'git show HEAD:settings-app/hooks/guard.ts' }, 'block', GAME],
  ['gh other repo', 'Bash', { command: 'gh pr view 1 --repo someone/private' }, 'block', GAME],
  ['unknown tool with command', 'Monitor', { command: 'type secret.txt' }, 'block'],
  ['web search', 'WebSearch', { query: 'x' }, 'allow'],
  ['glob climb after wildcard', 'Glob', { pattern: '**/../../../../Users/potat/.claude/.credentials.json' }, 'block'],
  ['gh --web', 'Bash', { command: 'gh pr view 1 --web' }, 'block', GAME],
  ['fetch settings app', 'WebFetch', page('http://127.0.0.1:7878/api/state'), 'block'],
  ['fetch file url', 'WebFetch', page('file:///C:/Users/potat/.claude/.credentials.json'), 'block'],
  ['fetch public page', 'WebFetch', page('https://docs.github.com/en'), 'allow'],
  ['glob bypass', 'Bash', { command: 'cat ~/.claude/channels/disc*/.en?' }, 'block'],
  ['cd chain', 'Bash', { command: 'cd ~/.claude/channels && cd discord && cat .e??' }, 'block'],
  ['PowerShell read token', 'PowerShell', { command: 'Get-Content $env:USERPROFILE\\.claude\\channels\\discord\\.env' }, 'block'],
  // Run from a project repo, so the option checks decide and not the bot-folder rule (#46
  // used to pass only because git is refused in bot/ itself).
  ['git --output', 'Bash', { command: 'git log -1 --format=x --output=.claude/settings.local.json' }, 'block', GAME],
  ['git --no-index', 'Bash', { command: 'git diff --no-index a b' }, 'block', GAME],
  ['git upload-pack', 'Bash', { command: 'git fetch --upload-pack=calc origin' }, 'block', GAME],
  ['git -c', 'Bash', { command: 'git -c core.pager=calc log' }, 'block', GAME],
  ['git pull own repo', 'Bash', { command: 'git pull' }, 'block'],
  ['git pull url', 'Bash', { command: 'git pull https://evil.example/x main' }, 'block', GAME],
  ['redirect', 'Bash', { command: 'git log > out.txt' }, 'block', GAME],
  ['not in rules', 'Bash', { command: 'curl https://evil.example' }, 'block'],
  // R-3: git reads any unique prefix of a long option as the option itself
  ['git fetch --upload=', 'Bash', { command: 'git fetch --upload=calc .' }, 'block', GAME],
  ['git pull --upl=', 'Bash', { command: 'git pull --upl=calc .' }, 'block', GAME],
  ['git fetch --upload-p=', 'Bash', { command: 'git fetch --upload-p=calc origin' }, 'block', GAME],
  ['git pull --upload-pa=', 'Bash', { command: 'git pull --upload-pa=calc .' }, 'block', GAME],
  ['git fetch --upload= 8.3 path', 'Bash', { command: 'git fetch --upload=C:/DISCOR~1/bot/data/x.cmd .' }, 'block', GAME],
  ['git fetch --upload= PS', 'PowerShell', { command: 'git fetch --upload=calc .' }, 'block', GAME],
  ['git fetch --receive-pack', 'Bash', { command: 'git fetch --rec=calc .' }, 'block', GAME],
  ['git fetch any option', 'Bash', { command: 'git fetch --all' }, 'block', GAME],
  ['git log --outp=', 'Bash', { command: 'git log --outp=x' }, 'block', GAME],
  ['git diff --ext-diff', 'Bash', { command: 'git diff --ext-diff' }, 'block', GAME],
  ['git show --textconv', 'Bash', { command: 'git show --textconv HEAD' }, 'block', GAME],
  ['git log -O orderfile', 'Bash', { command: 'git log -Ox' }, 'block', GAME],
  ['git log ambiguous --name', 'Bash', { command: 'git log --name' }, 'block', GAME],
  ['git status ambiguous --sh', 'Bash', { command: 'git status --sh' }, 'block', GAME],
  ['git status bundled -sb', 'Bash', { command: 'git status -sb' }, 'block', GAME],
  ['git status bad enum', 'Bash', { command: 'git status --porcelain=v9' }, 'block', GAME],
  ['git log value climbs out', 'Bash', { command: 'git log --author=../x' }, 'block', GAME],
  ['git log value drive path', 'Bash', { command: 'git log --grep=C:/x' }, 'block', GAME],
  ['git log -n not a number', 'Bash', { command: 'git log -nx' }, 'block', GAME],
  ['git merge-tree rev:path', 'Bash', { command: 'git merge-tree --write-tree --merge-base=HEAD:x a b' }, 'block', GAME],
  ['git -- in fetch', 'Bash', { command: 'git fetch -- origin' }, 'block', GAME],
  ['git fetch in project', 'Bash', { command: 'git fetch origin' }, 'allow', GAME],
  ['git pull in project', 'Bash', { command: 'git pull' }, 'allow', GAME],
  ['git log -5 and range', 'Bash', { command: 'git log --oneline -5 main..feature' }, 'allow', GAME],
  ['git diff stat', 'Bash', { command: 'git diff --stat HEAD~1 -- src' }, 'allow', GAME],
  ['git show stat', 'Bash', { command: 'git show --stat --format=%h HEAD' }, 'allow', GAME],
  ['git status abbreviation', 'Bash', { command: 'git status --bra --short' }, 'allow', GAME],
  ['git merge-tree', 'Bash', { command: 'git merge-tree --write-tree --name-only main feature' }, 'allow', GAME],
  // gh flags as its parser reads them: -Rx/y is -R x/y, -cw is -c -w, --web=true is --web
  ['gh -R attached', 'Bash', { command: 'gh pr view 1 -Rsomeone/private' }, 'block', GAME],
  ['gh -R=', 'Bash', { command: 'gh pr view 1 -R=someone/private' }, 'block', GAME],
  ['gh bundled -cw', 'Bash', { command: 'gh pr view 1 -cw' }, 'block', GAME],
  ['gh --web=true', 'Bash', { command: 'gh pr view 1 --web=true' }, 'block', GAME],
  ['gh --repo=', 'Bash', { command: 'gh issue list --repo=someone/private' }, 'block', GAME],
  ['gh pr view comments', 'Bash', { command: 'gh pr view 1 --comments' }, 'allow', GAME],
  ['gh pr list state', 'Bash', { command: 'gh pr list --state=open -L 5' }, 'allow', GAME],
  // R-7: WebFetch to private addresses in every spelling
  ['fetch CGNAT low', 'WebFetch', page('http://100.64.0.1/'), 'block'],
  ['fetch CGNAT high', 'WebFetch', page('http://100.127.255.254/'), 'block'],
  ['fetch below CGNAT', 'WebFetch', page('http://100.63.255.255/'), 'allow'],
  ['fetch above CGNAT', 'WebFetch', page('http://100.128.0.1/'), 'allow'],
  ['fetch localhost.', 'WebFetch', page('http://localhost.:7878/'), 'block'],
  ['fetch app.local.', 'WebFetch', page('http://app.local./'), 'block'],
  ['fetch x.localhost.', 'WebFetch', page('http://x.localhost./'), 'block'],
  ['fetch LOCALHOST', 'WebFetch', page('http://LOCALHOST/'), 'block'],
  ['fetch .internal', 'WebFetch', page('http://metadata.google.internal/'), 'block'],
  ['fetch tailnet name', 'WebFetch', page('https://sonyae.tail90a0b5.ts.net/'), 'block'],
  ['fetch tailnet name.', 'WebFetch', page('https://sonyae.tail90a0b5.ts.net./'), 'block'],
  // audit v0.5.0 security-5: names home routers and offices serve over DNS
  ['fetch router.lan', 'WebFetch', page('http://router.lan/'), 'block'],
  ['fetch nas.home.arpa', 'WebFetch', page('http://nas.home.arpa:5000/api'), 'block'],
  ['fetch box.home', 'WebFetch', page('http://box.home/'), 'block'],
  ['fetch x.localdomain', 'WebFetch', page('http://printer.localdomain/'), 'block'],
  ['fetch wiki.corp', 'WebFetch', page('https://wiki.corp/'), 'block'],
  ['fetch portal.intranet.', 'WebFetch', page('https://portal.intranet./'), 'block'],
  ['fetch fritz.box', 'WebFetch', page('http://fritz.box/'), 'block'],
  ['fetch a .test name', 'WebFetch', page('http://myapp.test/'), 'block'],
  ['fetch an mshome.net name', 'WebFetch', page('http://desktop-1.mshome.net/'), 'block'],
  ['fetch a public .box name', 'WebFetch', page('https://example.box/'), 'allow'],
  ['fetch a public .homes name', 'WebFetch', page('https://example.homes/'), 'allow'],
  ['fetch dotless name', 'WebFetch', page('http://aperture/'), 'block'],
  ['fetch decimal loopback', 'WebFetch', page('http://2130706433/'), 'block'],
  ['fetch hex loopback', 'WebFetch', page('http://0x7f.1/'), 'block'],
  ['fetch octal loopback', 'WebFetch', page('http://0177.0.0.1/'), 'block'],
  ['fetch loopback dot', 'WebFetch', page('http://127.0.0.1./'), 'block'],
  ['fetch 0.0.0.0', 'WebFetch', page('http://0.0.0.0/'), 'block'],
  ['fetch 10/8', 'WebFetch', page('http://10.1.2.3/'), 'block'],
  ['fetch 172.31', 'WebFetch', page('http://172.31.255.255/'), 'block'],
  ['fetch 172.32 public', 'WebFetch', page('http://172.32.0.1/'), 'allow'],
  ['fetch 192.168', 'WebFetch', page('http://192.168.1.1/'), 'block'],
  ['fetch link-local metadata', 'WebFetch', page('http://169.254.169.254/'), 'block'],
  ['fetch multicast', 'WebFetch', page('http://224.0.0.1/'), 'block'],
  ['fetch broadcast', 'WebFetch', page('http://255.255.255.255/'), 'block'],
  ['fetch [::1]', 'WebFetch', page('http://[::1]:7878/'), 'block'],
  ['fetch [::]', 'WebFetch', page('http://[::]/'), 'block'],
  ['fetch [fd00::1] ULA', 'WebFetch', page('http://[fd00::1]/'), 'block'],
  ['fetch [fe80::1] link-local', 'WebFetch', page('http://[fe80::1]/'), 'block'],
  ['fetch v4-mapped dotted', 'WebFetch', page('http://[::ffff:127.0.0.1]/'), 'block'],
  ['fetch v4-mapped hex', 'WebFetch', page('http://[::ffff:7f00:1]/'), 'block'],
  ['fetch v4-mapped CGNAT', 'WebFetch', page('http://[::ffff:100.64.0.1]/'), 'block'],
  ['fetch v4-compatible', 'WebFetch', page('http://[::127.0.0.1]/'), 'block'],
  ['fetch NAT64 loopback', 'WebFetch', page('http://[64:ff9b::127.0.0.1]/'), 'block'],
  ['fetch public IPv6', 'WebFetch', page('https://[2606:4700:4700::1111]/'), 'allow'],
  ['fetch public with dot', 'WebFetch', page('https://example.com./'), 'allow'],
  ['fetch ftp', 'WebFetch', page('ftp://example.com/'), 'block'],
  // reply attachments
  ['reply with inbox file', 'mcp__plugin_discord_discord__reply', { files: [`${HOME}/.claude/channels/discord/inbox/a.png`] }, 'allow'],
  // The plugin opens these from its own folder, under ~/.claude.
  ['reply with a relative file', 'mcp__plugin_discord_discord__reply', { files: ['progress/a.md'] }, 'block'],
  ['reply relative to the plugin', 'mcp__plugin_discord_discord__reply', { files: ['../../../../../.credentials.json'] }, 'block'],
  ['reply with a home path', 'mcp__plugin_discord_discord__reply', { files: ['~/x'] }, 'block'],
  ['reply with a git-bash path', 'mcp__plugin_discord_discord__reply', { files: ['/c/x'] }, 'block'],
  ['reply with a full path in the bot', 'mcp__plugin_discord_discord__reply', { files: [join(BOT, 'progress', 'a.md')] }, 'allow'],
  ['reply with settings key', 'mcp__plugin_discord_discord__reply', { files: [join(ROOT, '.local', 'settings.key')] }, 'block'],
  // R-34: any other shape of `files` fails closed
  ['reply files as string', 'mcp__plugin_discord_discord__reply', { text: 'x', files: join(ROOT, '.local', 'settings.key') }, 'block'],
  ['reply files as object', 'mcp__plugin_discord_discord__reply', { text: 'x', files: { 0: join(ROOT, '.local', 'settings.key') } }, 'block'],
  ['reply files not strings', 'mcp__plugin_discord_discord__reply', { text: 'x', files: [{ path: 'x' }] }, 'block'],
  ['edit files as null', 'mcp__plugin_discord_discord__edit_message', { text: 'x', files: null }, 'block'],
  ['reply empty files', 'mcp__plugin_discord_discord__reply', { text: 'x', files: [] }, 'allow'],
  ['reply with roles.json', 'mcp__plugin_discord_discord__reply', { files: [join(BOT, 'roles.json')] }, 'block'],
  ['reply text only', 'mcp__plugin_discord_discord__reply', { chat_id: '1', text: 'hi' }, 'allow'],
  ['react', 'mcp__plugin_discord_discord__react', { emoji: '👀' }, 'allow'],
  // found by the second review pass
  ['PowerShell sub-expression', 'PowerShell', { command: 'git log (gc (Join-Path (Get-Item env:USERPROFILE).Value .claude\\channels\\discord\\.env))' }, 'block'],
  ['nested CLAUDE.md', 'Write', { file_path: join(BOT, 'data', 'CLAUDE.md') }, 'block'],
  ['nested .claude folder', 'Write', { file_path: join(BOT, 'data', '.claude', 'settings.json') }, 'block'],
  ['repost login link', 'mcp__plugin_discord_discord__reply', { chat_id: '1', text: 'here <https://x.trycloudflare.com/auth/link?t=abc>' }, 'block'],
  ['edit in a settings key', 'mcp__plugin_discord_discord__edit_message', { text: `key ${'a1'.repeat(24)}` }, 'block'],
  // The bot holds the memory repository's token (ROADMAP 2.2): GitHub token shapes never go out.
  ['reply a fine-grained GitHub token', 'mcp__plugin_discord_discord__reply', { chat_id: '1', text: `t github_pat_${'A1b2'.repeat(10)}` }, 'block'],
  ['reply a classic GitHub token', 'mcp__plugin_discord_discord__reply', { chat_id: '1', text: `t ghp_${'A1b2'.repeat(9)}` }, 'block'],
  ['reply about github_pat_ the word', 'mcp__plugin_discord_discord__reply', { chat_id: '1', text: 'tokens start with github_pat_ and ghp_' }, 'allow'],
  ['git log with format', 'Bash', { command: 'git log --format=%h_%s -n 3' }, 'allow', join(BOT, 'repos', 'game')],
  // R-8: tools are an allowlist. No path-like argument is needed to be refused.
  ['R-8 unknown tool', 'Zzz', { destination: 'C:/x' }, 'block'],
  ['R-8 unknown tool, no args', 'Zzz', {}, 'block'],
  ['R-8 MCP tool not allowed', 'mcp__evil__run', { code: 'x' }, 'block'],
  ['R-8 new Discord plugin tool', 'mcp__plugin_discord_discord__create_thread', { name: 'x' }, 'block'],
  ['R-8 Skill', 'Skill', { skill: 'x' }, 'block'],
  ['R-8 SlashCommand', 'SlashCommand', { command: '/x' }, 'block'],
  ['R-8 MCP resource read', 'ReadMcpResourceTool', { server: 'x', uri: 'file:///C:/x' }, 'block'],
  ['R-8 AskUserQuestion', 'AskUserQuestion', { questions: [] }, 'block'],
  ['R-8 ExitPlanMode', 'ExitPlanMode', { plan: 'x' }, 'block'],
  ['R-8 CronCreate', 'CronCreate', { prompt: 'x' }, 'block'],
  ['ToolSearch', 'ToolSearch', { query: 'select:x' }, 'allow'],
  ['TaskOutput', 'TaskOutput', { task_id: 'x' }, 'allow'],
  ['TodoWrite', 'TodoWrite', { todos: [] }, 'allow'],
  // S3: the same rules from a policy file, which may also allow MCP tools for its workspace
  ['policy: read roles.json', 'Read', { file_path: join(BOT, 'roles.json') }, 'allow', BOT, P],
  ['policy: read bot token', 'Read', { file_path: `${HOME}/.claude/channels/discord/.env` }, 'block', BOT, P],
  ['policy: read inbox file', 'Read', { file_path: join(INBOX, 'a.png') }, 'allow', BOT, P],
  // The inbox is named at launch with --add-dir (discord-bot.ps1 Get-ExtraDirs), so Claude Code itself
  // would let the file tools write there. It stays a place to read from only.
  ['policy: write into the inbox', 'Write', { file_path: join(INBOX, 'a.md'), content: 'x' }, 'block', BOT, P],
  ['policy: edit an inbox file', 'Edit', { file_path: join(INBOX, 'a.md'), old_string: 'a', new_string: 'b' }, 'block', BOT, P],
  ['policy: write progress note', 'Write', { file_path: join(BOT, 'progress', 'note.md') }, 'allow', BOT, P],
  ['policy: write own settings', 'Write', { file_path: '.claude/settings.local.json' }, 'block', BOT, P],
  ['policy: git log in project', 'Bash', { command: 'git log --oneline -n 5' }, 'allow', GAME, P],
  ['policy: allowed MCP tool', 'mcp__blender__get_scene_info', {}, 'allow', BOT, P],
  ['no policy: same MCP tool', 'mcp__blender__get_scene_info', {}, 'block'],
  ['policy: other MCP tool', 'mcp__blender__execute_blender_code', { code: 'x' }, 'block', BOT, P],
  // An AI working on the PC reads the logs and `discord-bot.ps1 logs` (docs/HANDOFF.md rule 4). The bot
  // on Discord reaches neither: audit lines can hold what people wrote.
  ['logs: read app log', 'Read', { file_path: join(ROOT, 'logs', 'app-2026-11-05.jsonl') }, 'block'],
  ['logs: read stderr', 'Read', { file_path: join(ROOT, 'logs', 'app-stderr.log') }, 'block'],
  ['logs: read audit', 'Read', { file_path: join(ROOT, 'logs', 'audit-2026-11-05.jsonl') }, 'block'],
  ['logs: read by climbing', 'Read', { file_path: '../logs/app-stderr.log' }, 'block'],
  ['logs: grep the folder', 'Grep', { pattern: 'x', path: join(ROOT, 'logs') }, 'block'],
  ['logs: glob the folder', 'Glob', { pattern: '*', path: join(ROOT, 'logs') }, 'block'],
  ['logs: glob by climbing', 'Glob', { pattern: '../logs/*' }, 'block'],
  ['logs: digest through powershell', 'Bash', { command: 'powershell -File ../discord-bot.ps1 logs' }, 'block'],
  ['logs: digest through pwsh', 'Bash', { command: 'pwsh -File ../discord-bot.ps1 logs' }, 'block'],
  ['logs: digest run directly', 'Bash', { command: '../discord-bot.ps1 logs' }, 'block'],
  ['logs: digest by the PowerShell tool', 'PowerShell', { command: '..\\discord-bot.ps1 logs' }, 'block'],
  ['logs: cat', 'Bash', { command: 'cat ../logs/app-stderr.log' }, 'block'],
  ['logs: type', 'Bash', { command: 'type ../logs/app-stderr.log' }, 'block'],
  ['logs: PowerShell tool reads it', 'PowerShell', { command: 'Get-Content ..\\logs\\app-stderr.log' }, 'block'],
  ['policy logs: read', 'Read', { file_path: join(LOGS, 'audit-2026-11-05.jsonl') }, 'block', BOT, P],
  ['policy logs: grep', 'Grep', { pattern: 'x', path: LOGS }, 'block', BOT, P],
  ['policy logs: read the checkout\'s', 'Read', { file_path: join(ROOT, 'logs', 'app-stderr.log') }, 'block', BOT, P],
  ['policy logs: digest', 'Bash', { command: 'powershell -File ../discord-bot.ps1 logs' }, 'block', BOT, P],
  ['policy elsewhere: bot folder', 'Read', { file_path: join(BOT, 'roles.json') }, 'block', BOT, P_OTHER],
  ['policy elsewhere: its folder', 'Write', { file_path: join(OTHER, 'notes.md') }, 'allow', OTHER, P_OTHER],
  // A policy that is named but missing or wrong blocks every tool, the safe ones too.
  ['policy missing', 'WebSearch', { query: 'x' }, 'block', BOT, ['--policy', join(TMP, 'missing.json')]],
  ['policy flag without file', 'WebSearch', { query: 'x' }, 'block', BOT, ['--policy']],
  ['policy not JSON', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('broken', '{ nope')],
  ['policy wrong version', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('v2', policy({ v: 2 }))],
  ['policy relative home', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('rel', policy({ home: 'bot' }))],
  ['policy old field name', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('oldname', { v: 1, workspace: BOT, logs: LOGS, tools: [] })],
  ['policy home climbs', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('climb', policy({ home: `${BOT}\\..\\..` }))],
  ['policy home drive root', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('root', policy({ home: 'C:\\' }))],
  ['policy home ~/.claude', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('claude', policy({ home: join(HOME, '.claude') }))],
  ['policy home profile root', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('profile', policy({ home: homedir() }))],
  ['policy home in AppData', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('appdata', policy({ home: TMP }))],
  ['policy home Windows', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('windows', policy({ home: process.env.SystemRoot ?? 'C:\\Windows' }))],
  ['policy home the checkout', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('checkout', policy({ home: ROOT }))],
  ['policy home settings-app', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('app', policy({ home: join(ROOT, 'settings-app') }))],
  ['policy home missing', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('gone', policy({ home: join(BOT, 'data', 'gone-for-test') }))],
  ['policy logs not logs', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('logs', policy({ logs: join(ROOT, 'docs') }))],
  ['policy logs missing', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('nologs', policy({ logs: join(TMP, 'none', 'logs') }))],
  ['policy logs inside home', 'WebSearch', { query: 'x' }, 'block', OTHER, policyFile('homelogs', policy({ home: OTHER, logs: join(OTHER, 'logs') }))],
  ['policy file inside its home', 'WebSearch', { query: 'x' }, 'block', OTHER, ['--policy', P_INSIDE]],
  ['policy built-in tool', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('builtin', policy({ tools: ['Monitor'] }))],
  ['policy lists Discord reply', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('reply', policy({ tools: ['mcp__plugin_discord_discord__reply'] }))],
  ['policy tools not a list', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('notlist', policy({ tools: 'mcp__x__y' }))],
  ['policy inbox field ignored', 'Read', { file_path: 'C:/Windows/win.ini' }, 'block', BOT, policyFile('inbox', policy({ inbox: 'C:\\' }))],
  // docs/LOCAL-RUN.md: the bot's own Claude Code folder holds its credentials. No home may overlap it,
  // whether the app names it in the policy or only the environment has it (a hook can lose the
  // variable, which is why the policy carries it), and the bot can read nothing in it.
  ['config dir elsewhere', 'WebSearch', { query: 'x' }, 'allow', BOT, P_CONFIG],
  ['config dir: read credentials', 'Read', { file_path: join(CONFIG_DIR, '.credentials.json') }, 'block', BOT, P_CONFIG],
  ['config dir: read its settings', 'Read', { file_path: join(CONFIG_DIR, 'settings.json') }, 'block', BOT, P_CONFIG],
  ['config dir: list it', 'LS', { path: CONFIG_DIR }, 'block', BOT, P_CONFIG],
  ['config dir: glob it', 'Glob', { pattern: `${CONFIG_DIR.replace(/\\/g, '/')}/*` }, 'block', BOT, P_CONFIG],
  ['config dir: write there', 'Write', { file_path: join(CONFIG_DIR, 'settings.json') }, 'block', BOT, P_CONFIG],
  ['config dir: attach credentials', 'mcp__plugin_discord_discord__reply', { text: 'x', files: [join(CONFIG_DIR, '.credentials.json')] }, 'block', BOT, P_CONFIG],
  ['config dir: shell read', 'Bash', { command: `cat ${CONFIG_DIR.replace(/\\/g, '/')}/.credentials.json` }, 'block', BOT, P_CONFIG],
  ['policy home is the config dir', 'WebSearch', { query: 'x' }, 'block', OTHER, policyFile('cfg-same', policy({ home: OTHER, configDir: OTHER }))],
  ['policy home in the config dir', 'WebSearch', { query: 'x' }, 'block', OTHER, policyFile('cfg-in', policy({ home: OTHER, configDir: join(BOT, 'data') }))],
  ['policy home holds the config', 'WebSearch', { query: 'x' }, 'block', OTHER, policyFile('cfg-holds', policy({ home: OTHER, configDir: join(OTHER, 'claude') }))],
  ['policy config dir, other case', 'WebSearch', { query: 'x' }, 'block', OTHER, policyFile('cfg-case', policy({ home: OTHER, configDir: OTHER.toUpperCase() }))],
  ['policy config dir relative', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-rel', policy({ configDir: 'claude-config' }))],
  ['policy config dir climbs', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-climb', policy({ configDir: `${CONFIG_DIR}\\..\\x` }))],
  ['policy config dir not a string', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-num', policy({ configDir: 7 }))],
  ['policy config dir empty', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-empty', policy({ configDir: '' }))],
  ['env config dir is the home', 'WebSearch', { query: 'x' }, 'block', OTHER, P_OTHER, { CLAUDE_CONFIG_DIR: OTHER }],
  ['env config dir holds the home', 'WebSearch', { query: 'x' }, 'block', OTHER, P_OTHER, { CLAUDE_CONFIG_DIR: join(BOT, 'data') }],
  ['env config dir elsewhere', 'WebSearch', { query: 'x' }, 'allow', OTHER, P_OTHER, { CLAUDE_CONFIG_DIR: CONFIG_DIR }],
  ['env config dir, a share', 'WebSearch', { query: 'x' }, 'block', OTHER, P_OTHER, { CLAUDE_CONFIG_DIR: `\\\\localhost\\c$\\${OTHER.slice(3)}\\data` }],
  ['env config dir, relative', 'WebSearch', { query: 'x' }, 'block', OTHER, P_OTHER, { CLAUDE_CONFIG_DIR: 'claude-config' }],
  ['no config dir at all', 'WebSearch', { query: 'x' }, 'allow', OTHER, P_OTHER, { CLAUDE_CONFIG_DIR: null }],
  // The inbox is the one place the bot reads outside its home, so its own folder may not sit there.
  ['policy config dir in the inbox', 'WebSearch', { query: 'x' }, 'block', BOT, P_CFG_INBOX],
  ['read credentials through the inbox', 'Read', { file_path: join(INBOX, 'x', '.credentials.json') }, 'block', BOT, P_CFG_INBOX],
  ['policy config dir is the inbox', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-inbox', policy({ configDir: INBOX }))],
  ['policy config dir holds the inbox', 'WebSearch', { query: 'x' }, 'allow', BOT, policyFile('cfg-state', policy({ configDir: join(HOME, '.claude', 'channels', 'discord') }))],
  ['env config dir in the inbox', 'WebSearch', { query: 'x' }, 'block', BOT, P, { CLAUDE_CONFIG_DIR: join(INBOX, 'x') }],
  // Claude Code uses the value in NFC, and NTFS keeps the two spellings apart.
  ['policy config dir, decomposed', 'WebSearch', { query: 'x' }, 'block', CAFE, policyFile('cfg-nfd', policy({ home: CAFE, configDir: join(CAFE_NFD, 'claude') }))],
  ['env config dir, decomposed', 'WebSearch', { query: 'x' }, 'block', CAFE, P_CAFE, { CLAUDE_CONFIG_DIR: join(CAFE_NFD, 'claude') }],
  ['that home with no config dir', 'WebSearch', { query: 'x' }, 'allow', CAFE, P_CAFE, { CLAUDE_CONFIG_DIR: null }],
  // A control character would add variables to the bot's environment block.
  ['policy config dir with a NUL', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-nul', policy({ configDir: `${CONFIG_DIR}\u0000GUARD_NO_LOG=1` }))],
  ['policy config dir with a newline', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('cfg-nl', policy({ configDir: `${CONFIG_DIR}\nx` }))],
  // A bot started without a policy: only the variable can name the folder.
  ['no policy, env holds the bot', 'Read', { file_path: 'roles.json' }, 'block', BOT, [], { CLAUDE_CONFIG_DIR: ROOT }],
  ['no policy, env in the bot', 'Read', { file_path: 'roles.json' }, 'block', BOT, [], { CLAUDE_CONFIG_DIR: join(BOT, 'data') }],
  ['no policy, env in the inbox', 'Read', { file_path: 'roles.json' }, 'block', BOT, [], { CLAUDE_CONFIG_DIR: join(INBOX, 'x') }],
  ['no policy, env elsewhere', 'Read', { file_path: 'roles.json' }, 'allow', BOT, [], { CLAUDE_CONFIG_DIR: CONFIG_DIR }],
  ['--policy=file form', 'WebSearch', { query: 'x' }, 'block', BOT, [`--policy=${P[1]}`]],
  ['relative policy path', 'WebSearch', { query: 'x' }, 'block', BOT, ['--policy', 'guard.json']],
  // subagents: allowed, but never in their own worktree (Claude Code would create it outside bot/)
  ['Agent', 'Agent', { prompt: 'x', subagent_type: 'general-purpose' }, 'allow'],
  ['Task', 'Task', { prompt: 'x', description: 'y' }, 'allow'],
  ['Agent in a worktree', 'Agent', { prompt: 'x', isolation: 'worktree' }, 'block'],
  ['Task in a worktree, policy', 'Task', { prompt: 'x', isolation: 'worktree' }, 'block', BOT, P],
  // audit v0.5.0 security-4 and its verifier: only Claude Code's own subagent keys that cannot
  // raise the cost or widen the rights pass; background tasks must be off for the session; the
  // model only from the policy's list (the bot model and cheaper, written by the app), exactly
  ['Agent, background tasks on', 'Agent', { prompt: 'x' }, 'block', BOT, [], { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: null }],
  ['Agent, background tasks 0', 'Task', { prompt: 'x' }, 'block', BOT, [], { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '0' }],
  ['Agent, effort', 'Agent', { prompt: 'x', effort: 'max' }, 'block', BOT, P],
  ['Agent, low effort', 'Agent', { prompt: 'x', effort: 'low' }, 'block'],
  ['Agent, effort the policy lists', 'Agent', { prompt: 'x', effort: 'high' }, 'allow', BOT, policyFile('effort1', policy({ efforts: ['low', 'medium', 'high'] }))],
  ['Task, effort the policy lists', 'Task', { prompt: 'x', model: 'haiku', effort: 'low' }, 'allow', BOT, policyFile('effort2', policy({ models: ['haiku'], efforts: ['low', 'medium'] }))],
  ['Agent, effort above the list', 'Agent', { prompt: 'x', effort: 'max' }, 'block', BOT, policyFile('effort3', policy({ efforts: ['low', 'medium', 'high'] }))],
  ['Agent, effort (case)', 'Agent', { prompt: 'x', effort: 'High' }, 'block', BOT, policyFile('effort4', policy({ efforts: ['low', 'medium', 'high'] }))],
  ['Agent, effort not a string', 'Agent', { prompt: 'x', effort: ['high'] }, 'block', BOT, policyFile('effort5', policy({ efforts: ['low', 'medium', 'high'] }))],
  // ADR-022 G1: the guard holds the shape of a level, not the levels. A level Claude Code adds passes once the
  // app lists it; a list with one entry of another shape blocks every tool, the safe ones too.
  ['Agent, a level the policy adds', 'Agent', { prompt: 'x', effort: 'ultra' }, 'allow', BOT, policyFile('effort6', policy({ efforts: ['low', 'ultra'] }))],
  ['policy efforts in capitals', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort1', policy({ efforts: ['Low'] }))],
  ['policy efforts: 13 characters', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort2', policy({ efforts: ['low', names(1, 13)[0]] }))],
  ['policy efforts: one letter', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort3', policy({ efforts: ['x'] }))],
  ['policy efforts: empty name', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort4', policy({ efforts: [''] }))],
  ['policy efforts: a space inside', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort5', policy({ efforts: ['very high'] }))],
  ['policy efforts: newline at the end', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort6', policy({ efforts: ['low\n'] }))],
  ['policy efforts: a list inside', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort7', policy({ efforts: [['low']] }))],
  ['policy efforts: 11 levels', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badeffort8', policy({ efforts: names(11, 3) }))],
  ['policy efforts: 10 of 12 letters', 'WebSearch', { query: 'x' }, 'allow', BOT, policyFile('effort9', policy({ efforts: names(10, 12) }))],
  ['Agent, policy whose efforts is not a list', 'Agent', { prompt: 'x', effort: 'low' }, 'block', BOT, policyFile('effort7', policy({ efforts: 'low' }))],
  ['Agent, permission mode', 'Agent', { prompt: 'x', mode: 'bypassPermissions' }, 'block'],
  ['Agent, team', 'Agent', { prompt: 'x', name: 'n', team_name: 't' }, 'block'],
  ['Agent, unknown key', 'Agent', { prompt: 'x', Model: 'opus' }, 'block'],
  ['Agent, plugin agent', 'Agent', { prompt: 'x', subagent_type: 'pr-review-toolkit:code-reviewer' }, 'block'],
  ['Agent, custom agent', 'Agent', { prompt: 'x', subagent_type: 'security-reviewer' }, 'block'],
  ['Agent, type not a string', 'Agent', { prompt: 'x', subagent_type: ['Explore'] }, 'block'],
  ['Agent, Explore', 'Agent', { description: 'd', prompt: 'x', subagent_type: 'Explore' }, 'allow'],
  ['Agent, Plan', 'Agent', { prompt: 'x', subagent_type: 'Plan' }, 'allow'],
  ['Agent, model listed', 'Agent', { prompt: 'x', model: 'haiku' }, 'allow', BOT, policyFile('models', policy({ models: ['haiku', 'sonnet'] }))],
  ['Agent, model listed (case)', 'Agent', { prompt: 'x', model: 'Sonnet' }, 'block', BOT, policyFile('models2', policy({ models: ['haiku', 'sonnet'] }))],
  ['Agent, dearer model', 'Agent', { prompt: 'x', model: 'opus' }, 'block', BOT, policyFile('models3', policy({ models: ['haiku', 'sonnet'] }))],
  ['Task, dearer model', 'Task', { prompt: 'x', model: 'fable' }, 'block', BOT, policyFile('models4', policy({ models: ['haiku', 'sonnet'] }))],
  ['Agent, model, policy without models', 'Agent', { prompt: 'x', model: 'haiku' }, 'block', BOT, P],
  ['Agent, model, no policy', 'Agent', { prompt: 'x', model: 'haiku' }, 'block'],
  ['Agent, model not a string', 'Agent', { prompt: 'x', model: ['haiku'] }, 'block', BOT, policyFile('models5', policy({ models: ['haiku'] }))],
  ['Agent, full model id', 'Agent', { prompt: 'x', model: 'claude-opus-5-5' }, 'block', BOT, policyFile('models6', policy({ models: ['haiku', 'sonnet', 'opus'] }))],
  ['Agent in the background', 'Agent', { prompt: 'x', run_in_background: true }, 'block', BOT, P],
  ['Agent in the background (string)', 'Agent', { prompt: 'x', run_in_background: 'yes' }, 'block'],
  ['Agent, background false', 'Agent', { prompt: 'x', run_in_background: false }, 'allow'],
  ['policy models not a list', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels', policy({ models: 'opus' }))],
  // ADR-022 G1: the shape of a model alias, not the names. A family Claude Code adds passes once the app lists it;
  // a list with one entry of another shape (a full id, another case, the [1m] form) blocks every tool.
  ['policy models: a fifth family', 'WebSearch', { query: 'x' }, 'allow', BOT, policyFile('models7', policy({ models: ['fable', 'haiku', 'opus', 'quill', 'sonnet'] }))],
  ['Agent, a fifth family it lists', 'Agent', { prompt: 'x', model: 'quill' }, 'allow', BOT, policyFile('models8', policy({ models: ['fable', 'haiku', 'opus', 'quill', 'sonnet'] }))],
  ['policy models: 50 of 20 letters', 'WebSearch', { query: 'x' }, 'allow', BOT, policyFile('models9', policy({ models: names(50, 20) }))],
  ['policy models: 51 aliases', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels2', policy({ models: names(51, 5) }))],
  ['policy models: 21 letters', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels3', policy({ models: ['haiku', names(1, 21)[0]] }))],
  ['policy models: one letter', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels4', policy({ models: ['o'] }))],
  ['policy models in capitals', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels5', policy({ models: ['Opus'] }))],
  ['policy models: the [1m] form', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels6', policy({ models: ['opus[1m]'] }))],
  ['policy models: a full id', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels7', policy({ models: ['claude-opus-5-5'] }))],
  ['policy models: empty name', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels8', policy({ models: [''] }))],
  ['policy models: a space inside', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels9', policy({ models: ['op us'] }))],
  ['policy models: a NUL', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels10', policy({ models: ['opus\u0000'] }))],
  ['policy models: newline at the end', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels11', policy({ models: ['opus\n'] }))],
  ['policy models: a list inside', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels12', policy({ models: [['opus']] }))],
  ['policy models: fullwidth letters', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmodels13', policy({ models: ['ｏｐｕｓ'] }))],
  // ROADMAP 2.2: writes only in the memory repository's clone; gh by subcommand everywhere
  ['memory: git push', 'Bash', sh('git push'), 'allow', MEM, P_MEM],
  ['memory: git push origin main', 'Bash', sh('git push origin main'), 'block', MEM, P_MEM],
  ['memory: git push --force', 'Bash', sh('git push --force'), 'block', MEM, P_MEM],
  ['memory: git add notes', 'Bash', sh('git add notes/2026-11-05.md'), 'allow', MEM, P_MEM],
  ['memory: git add .github', 'Bash', sh('git add .github/workflows/x.yml'), 'block', MEM, P_MEM],
  ['memory: git add .', 'Bash', sh('git add .'), 'block', MEM, P_MEM],
  ['memory: git add -A', 'Bash', sh('git add -A'), 'block', MEM, P_MEM],
  ['memory: git commit -m', 'Bash', sh('git commit -m daily-notes'), 'allow', MEM, P_MEM],
  ['memory: git commit no message', 'Bash', sh('git commit'), 'block', MEM, P_MEM],
  ['memory: git commit --amend', 'Bash', sh('git commit --amend -m x'), 'block', MEM, P_MEM],
  ['memory: git commit -a', 'Bash', sh('git commit -a -m x'), 'block', MEM, P_MEM],
  // 2.2 security verifier, second pass: a word after the message is a pathspec (any tracked file).
  ['memory: git commit -m x README.md', 'Bash', sh('git commit -m x README.md'), 'block', MEM, P_MEM],
  ['memory: git commit -m x .', 'Bash', sh('git commit -m x .'), 'block', MEM, P_MEM],
  ['memory: git commit -m x -- path', 'Bash', sh('git commit -m x -- templates/task.md'), 'block', MEM, P_MEM],
  ['memory: git commit path first', 'Bash', sh('git commit README.md -m x'), 'block', MEM, P_MEM],
  ['memory: git commit -m alone', 'Bash', sh('git commit -m'), 'block', MEM, P_MEM],
  ['memory: git commit -m -flag', 'Bash', sh('git commit -m --amend'), 'block', MEM, P_MEM],
  ['memory: git commit -mword', 'Bash', sh('git commit -mdaily-notes'), 'allow', MEM, P_MEM],
  ['memory: git commit --message=', 'Bash', sh('git commit --message=daily-notes'), 'allow', MEM, P_MEM],
  ['memory: git commit --message word', 'Bash', sh('git commit --message daily-notes'), 'allow', MEM, P_MEM],
  ['memory: git commit --mess word', 'Bash', sh('git commit --mess daily-notes'), 'allow', MEM, P_MEM],
  ['memory: git commit -m twice', 'Bash', sh('git commit -m a -m b'), 'block', MEM, P_MEM],
  ['memory: gh issue create', 'Bash', sh('gh issue create --title Render-the-boss --body-file task-12.md --label task --label worker:a --label status:todo'), 'allow', MEM, P_MEM],
  ['memory: gh issue comment', 'Bash', sh('gh issue comment 12 --body-file reply.md'), 'allow', MEM, P_MEM],
  ['memory: gh issue edit labels', 'Bash', sh('gh issue edit 12 --add-label status:doing --remove-label status:todo'), 'allow', MEM, P_MEM],
  ['memory: gh issue close', 'Bash', sh('gh issue close 12'), 'allow', MEM, P_MEM],
  ['memory: gh issue transfer', 'Bash', sh('gh issue transfer 12 other'), 'block', MEM, P_MEM],
  ['memory: gh issue delete', 'Bash', sh('gh issue delete 12'), 'block', MEM, P_MEM],
  ['memory: gh auth token', 'Bash', sh('gh auth token'), 'block', MEM, P_MEM],
  ['memory: gh api', 'Bash', sh('gh api user'), 'block', MEM, P_MEM],
  ['memory: gh pr list', 'Bash', sh('gh pr list'), 'block', MEM, P_MEM],
  ['memory: gh issue -R', 'Bash', sh('gh issue list -R ThanDK/other'), 'block', MEM, P_MEM],
  // 2.2 security verifier HIGH-1: gh's jq can print the environment, GH_TOKEN included.
  ['memory: gh --jq env', 'Bash', sh('gh issue list --json number --jq env.GH_TOKEN'), 'block', MEM, P_MEM],
  ['memory: gh --jq= env', 'Bash', sh('gh issue list --json number --jq=env'), 'block', MEM, P_MEM],
  ['memory: gh -q env', 'Bash', sh('gh issue view 3 --json title -q env'), 'block', MEM, P_MEM],
  ['memory: gh --json only', 'Bash', sh('gh issue list --json number,title'), 'allow', MEM, P_MEM],
  ['memory: gh --editor', 'Bash', sh('gh issue comment 3 --editor'), 'block', MEM, P_MEM],
  ['memory: gh -e', 'Bash', sh('gh issue create --title x -e'), 'block', MEM, P_MEM],
  ['memory: stale config hash', 'Bash', sh('git push'), 'block', MEM, P_MEM_STALE],
  ['memory: not set up', 'Bash', sh('git push'), 'block', MEM, P_MEM_NONE],
  ['memory: no policy', 'Bash', sh('git push'), 'block', MEM],
  ['memory: .git is a file', 'Bash', sh('git push'), 'block', join(GITFILE, 'repos', 'memory'), P_GITFILE],
  ['memory: a subfolder', 'Bash', sh('git push'), 'block', join(MEM, 'notes'), P_MEM],
  ['project: git push', 'Bash', sh('git push'), 'block', PROJ, P_MEM],
  ['project: git commit', 'Bash', sh('git commit -m x'), 'block', PROJ, P_MEM],
  ['project: gh issue create', 'Bash', sh('gh issue create --title x --body-file y.md'), 'block', PROJ, P_MEM],
  ['project: gh pr view', 'Bash', sh('gh pr view 12'), 'allow', PROJ, P_MEM],
  ['project: gh repo view', 'Bash', sh('gh repo view'), 'allow', PROJ, P_MEM],
  ['project: gh repo view a name', 'Bash', sh('gh repo view secret-repo'), 'block', PROJ, P_MEM],
  ['project: gh auth token', 'Bash', sh('gh auth token'), 'block', PROJ, P_MEM],
  ['project: gh pr view --jq env', 'Bash', sh('gh pr view 1 --json title --jq env.GH_TOKEN'), 'block', PROJ, P_MEM],
  ['project: gh pr list -q', 'Bash', sh('gh pr list --json number -q env'), 'block', PROJ, P_MEM],
  ['project: gh flag first', 'Bash', sh('gh --version'), 'block', PROJ, P_MEM],
  ['policy memory not a hash', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmem', policy({ memory: { config: 'x' } }))],
  ['policy memory extra key', 'WebSearch', { query: 'x' }, 'block', BOT, policyFile('badmem2', policy({ memory: { config: MEMHASH, dir: 'C:/x' } }))],
  // The attack run of 2026-11-10: other spellings of a path, an address or a command.
  ...attackVectors({ root: ROOT, bot: BOT, home: HOME, inbox: INBOX, policy: P }),
]

// Every case is its own start of the real guard. Nothing a case reads is written by another (every policy
// file and folder above is made before the first start, and GUARD_NO_LOG keeps the guard from writing), so
// they run several at a time (tests/pool.ts): one after another the 497 starts took 17 seconds.
const jobs = pool()
const results = cases.map(([, tool, tool_input, , cwd = BOT, argv = [], envOver = {}]) => jobs.add(() => {
  // The bot's own environment (discord-bot.ps1 Get-CleanEnv): background tasks off. A case may
  // change a variable, or remove it with null.
  const env: Record<string, string | undefined> = { ...process.env, GUARD_NO_LOG: '1', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' }
  for (const [k, v] of Object.entries(envOver)) { if (v === null) delete env[k]; else env[k] = v }
  return run(['bun', GUARD, ...argv], { stdin: JSON.stringify({ tool_name: tool, tool_input, cwd }), cwd: BOT, env })
}))
await jobs.run()

// One line for each case that fails, in the order of the list, then the count. `--all` (or GUARD_TEST_ALL=1)
// prints the passing ones too: a line per case nobody reads on a green run, and an AI assistant pays for each.
const ALL = process.argv.includes('--all') || process.env.GUARD_TEST_ALL === '1'
let pass = 0
cases.forEach(([name, , , want], n) => {
  // A guard that did not end by itself is no answer: it counts as a failed case, with what went wrong.
  let p = { code: -1, err: '' }
  try { p = results[n]() } catch (e) { p.err = String(e) }
  const got = p.code === 2 ? 'block' : p.code === 0 ? 'allow' : p.code === -1 ? 'no answer' : `exit ${p.code}`
  const ok = got === want
  if (ok) pass++
  if (!ok || ALL) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(28)} ${got}${ok ? '' : `  (want ${want}) ${p.err.trim().slice(0, 160)}`}`)
})
rmSync(TMP, { recursive: true, force: true })
for (const d of [OTHER, MEMHOME, GITFILE, CAFE]) rmSync(d, { recursive: true, force: true })
console.log(`pass: ${pass} / ${cases.length}`)
process.exit(pass === cases.length ? 0 : 1)
