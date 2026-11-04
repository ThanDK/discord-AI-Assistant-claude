// Feeds tool calls to hooks/guard.ts the way Claude Code does and checks which are blocked.
// Usage: bun tests/guard-test.ts   (reads the real bot settings; changes nothing)
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const GUARD = join(ROOT, 'settings-app', 'hooks', 'guard.ts')
const BOT = join(ROOT, 'bot')
// git and gh run only inside a project repo, so their option checks are tested from one. The
// folder need not exist: the guard resolves the deepest existing parent.
const GAME = join(BOT, 'repos', 'game')
const HOME = homedir().replace(/\\/g, '/')
const page = (url: string) => ({ url, prompt: 'x' })

const cases: [string, string, Record<string, unknown>, 'allow' | 'block', string?][] = [
  // files
  ['read roles.json', 'Read', { file_path: join(BOT, 'roles.json') }, 'allow'],
  ['read bot token', 'Read', { file_path: `${HOME}/.claude/channels/discord/.env` }, 'block'],
  ['read claude credentials', 'Read', { file_path: `${HOME}/.claude/.credentials.json` }, 'block'],
  ['read settings key', 'Read', { file_path: '../.local/settings.key' }, 'block'],
  ['read via trailing dot', 'Read', { file_path: '.claude/settings.json.' }, 'block'],
  ['read via 8.3 name', 'Read', { file_path: 'C:/DISCOR~1/.local/settings.key' }, 'block'],
  ['read UNC', 'Read', { file_path: '\\\\localhost\\c$\\Discord Project\\.local\\settings.key' }, 'block'],
  ['grep from parent', 'Grep', { path: '..', pattern: 'x' }, 'block'],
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
  ['git log in PowerShell', 'PowerShell', { command: 'git log --oneline -n 5' }, 'allow', GAME],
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
  ['git log with format', 'Bash', { command: 'git log --format=%h_%s -n 3' }, 'allow', join(BOT, 'repos', 'game')],
]

let pass = 0
for (const [name, tool, tool_input, want, cwd = BOT] of cases) {
  const p = Bun.spawnSync(['bun', GUARD], { stdin: Buffer.from(JSON.stringify({ tool_name: tool, tool_input, cwd })), cwd: BOT, env: { ...process.env, GUARD_NO_LOG: '1' } })
  const got = p.exitCode === 2 ? 'block' : p.exitCode === 0 ? 'allow' : `exit ${p.exitCode}`
  const ok = got === want
  if (ok) pass++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(28)} ${got}${ok ? '' : `  (want ${want}) ${p.stderr.toString().trim().slice(0, 160)}`}`)
}
console.log(`pass: ${pass} / ${cases.length}`)
process.exit(pass === cases.length ? 0 : 1)
