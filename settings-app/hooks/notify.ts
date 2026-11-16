// SessionStart hook and `discord-bot.ps1 stop`: tell the owners the bot is online/offline.
// Usage: bun notify.ts online|offline
// The settings app does the sending so each owner gets their own one-time login link; if the
// app is down, owners still get a plain notice. stdout of a SessionStart hook lands in
// Claude's context, so nothing secret is ever printed.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { quietActive, readConfig } from '../lib/store'
import { LOCAL_DIR } from '../lib/infra/paths'
import { sendDM } from '../lib/discord'
import { noticeAllowed, noticeRecipients, offlineCard, onlineFallbackCard } from '../lib/notices'

const mode = process.argv[2] === 'offline' ? 'offline' : 'online'
const config = readConfig()
// The owner's on/off switches in the settings app apply to this path too, and so does the quiet
// window of a workspace switch (lib/botctl.ts): checked here too, for when the app is down.
if (!noticeAllowed(mode, config.notify) || quietActive()) process.exit(0)

const keyFile = join(LOCAL_DIR, 'settings.key')
const key = existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : ''

try {
  const r = await fetch(`http://127.0.0.1:${config.settingsPort ?? 7878}/internal/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-settings-key': key },
    body: JSON.stringify({ mode }),
    signal: AbortSignal.timeout(25_000),
  })
  if (mode === 'online' && r.ok) console.log('The settings app notified the bot owners by Discord DM.')
  // The app answered (even with an error): it owns the sending, so no second DM from here.
  process.exit(0)
} catch (e) {
  // A slow app is still sending its DMs: a fallback now would DM every owner twice.
  if ((e as Error).name === 'TimeoutError') process.exit(0)
}

// Fallback only when the settings app isn't reachable at all. No link in it.
const message = mode === 'online' ? onlineFallbackCard(Date.now()) : offlineCard(Date.now())
// Each owner's own switches apply on this path too.
for (const id of noticeRecipients(mode, config.owners, config.notify, config.notifyFor)) {
  await sendDM(id, message).catch(e => process.stderr.write(`notify ${id}: ${(e as Error).message}\n`))
}
process.exit(0)
