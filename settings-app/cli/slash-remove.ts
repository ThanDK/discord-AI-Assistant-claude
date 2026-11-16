// discord-bot.ps1 slash-remove: takes the bot's slash commands off the Discord application, for after
// a local test on a shared bot (docs/LOCAL-RUN.md): a PC still on older code cannot answer them.
import { discordClientId } from '../lib/store'
import { SAFE } from '../lib/infra/paths'
import { botToken, discord } from '../lib/discord'
import { removeCommands } from '../lib/slash'

if (SAFE) { console.error('slash-remove: refused in safe mode (SETTINGS_SAFE=1): it never reaches Discord'); process.exit(1) }
if (!botToken()) { console.error('slash-remove: no bot token on this PC (setup-token.cmd)'); process.exit(1) }
const clientId = discordClientId()
if (!clientId) { console.error('slash-remove: no client id on this PC: run discord-bot.ps1 check first'); process.exit(1) }
try {
  const left = await removeCommands(discord, clientId)
  if (left) { console.error(`slash-remove: Discord still lists ${left} command(s)`); process.exit(1) }
  console.log('The slash commands are gone from the application.')
} catch (e) {
  console.error(`slash-remove: ${(e as Error).message}`)
  process.exit(1)
}
