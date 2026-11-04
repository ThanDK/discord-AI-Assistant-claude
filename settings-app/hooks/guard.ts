// PreToolUse hook: stop the bot from reading secrets or editing its own configuration.
// Discord content can carry prompt injection, so these limits must not depend on the model.
// Exit code 2 blocks the tool call and shows stderr to Claude.
import { homedir } from 'node:os'
import { resolve } from 'node:path'

const input = JSON.parse(await Bun.stdin.text())
const tool: string = input.tool_name ?? ''
const args = input.tool_input ?? {}
const cwd: string = input.cwd ?? process.cwd()

const norm = (p: string) => resolve(cwd, p.replace(/^~(?=[\\/]|$)/, homedir())).replace(/\\/g, '/').toLowerCase()

const channelState = norm(`${homedir()}/.claude/channels/discord`)
const projectRoot = norm(resolve(import.meta.dir, '..', '..'))

// Never readable: the bot token and the settings key.
const isSecret = (p: string) =>
  (p.startsWith(channelState + '/') && !p.startsWith(channelState + '/inbox/')) ||
  p === channelState ||
  p.startsWith(projectRoot + '/.local')

// Readable, but only the owner (via the settings app) may change them.
const isConfig = (p: string) =>
  isSecret(p) ||
  /\/\.claude\/settings(\.local)?\.json$/.test(p) ||
  /\/\.mcp\.json$/.test(p) ||
  p === projectRoot + '/bot.config.json' ||
  p === projectRoot + '/discord-bot.ps1' ||
  p.startsWith(projectRoot + '/settings-app') ||
  p === projectRoot + '/bot/roles.json' ||
  p === projectRoot + '/bot/claude.md'

function block(reason: string): never {
  process.stderr.write(`Blocked by guard hook: ${reason}. Settings are changed only through the owner's local settings app.\n`)
  process.exit(2)
}

const pathArg: string | undefined = args.file_path ?? args.notebook_path ?? args.path
switch (tool) {
  case 'Read':
  case 'Grep':
  case 'Glob':
    if (pathArg && isSecret(norm(pathArg))) block('this path holds credentials')
    break
  case 'Edit':
  case 'Write':
  case 'MultiEdit':
  case 'NotebookEdit':
    if (pathArg && isConfig(norm(pathArg))) block('this is a protected configuration file')
    break
  case 'Bash': {
    const cmd = String(args.command ?? '').toLowerCase().replace(/\\/g, '/')
    const secrets = ['discord_bot_token', 'channels/discord', 'settings.key', '/.local', '.env']
    const configs = ['access.json', 'roles.json', 'bot.config.json', 'settings.json', '.mcp.json', 'discord-bot.ps1', 'settings-app', 'claude.md']
    const hit = [...secrets, ...configs].find(s => cmd.includes(s))
    if (hit) block(`shell commands may not touch "${hit}"`)
    break
  }
}
process.exit(0)
