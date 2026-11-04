// Print the last N messages of the bot's DM with a user; login tokens and keys are redacted.
// Usage: bun dm-peek.ts <userId> [limit]
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const [userId, limitArg] = process.argv.slice(2)
const token = readFileSync(join(homedir(), '.claude', 'channels', 'discord', '.env'), 'utf8').match(/^DISCORD_BOT_TOKEN=(.+)$/m)![1].trim()
const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (setup-check, 1.0)' }
async function api(path: string, init?: RequestInit) {
  const r = await fetch(`https://discord.com/api/v10${path}`, { headers, ...init })
  const body = await r.json()
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${JSON.stringify(body).slice(0, 200)}`)
  return body
}
const dm = await api('/users/@me/channels', { method: 'POST', body: JSON.stringify({ recipient_id: userId }) })
const msgs: any[] = await api(`/channels/${dm.id}/messages?limit=${Number(limitArg ?? 5)}`)
console.log(`DM ${dm.id}: ${msgs.length} message(s)`)
for (const m of msgs.reverse()) {
  let text = String(m.content).replace(/#k=[0-9a-f]+/g, '#k=[redacted]')
  text = text.replace(/([?&]t=)[\w-]+/g, '$1[redacted]')
  const meta = m.author.bot ? ` [flags=${m.flags ?? 0}${(m.flags ?? 0) & 4 ? ' embeds-suppressed' : ''}, embeds=${m.embeds?.length ?? 0}]` : ''
  console.log(`${m.timestamp.slice(11, 19)} ${m.author.bot ? 'BOT ' : 'USER'} ${text.replace(/\s+/g, ' ').slice(0, 300)}${meta}`)
}
