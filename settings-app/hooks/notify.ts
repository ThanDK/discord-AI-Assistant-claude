// SessionStart hook and `discord-bot.ps1 stop`: tell the owners the bot is online/offline.
// Usage: bun notify.ts online|offline
// The settings app does the sending so each owner gets their own one-time login link; if the
// app is down, owners still get a plain notice. stdout of a SessionStart hook lands in
// Claude's context, so nothing secret is ever printed.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'

const ROOT = resolve(import.meta.dir, '..', '..')
const mode = process.argv[2] === 'offline' ? 'offline' : 'online'

function read(file: string): string | null {
  try { return readFileSync(file, 'utf8').replace(/^﻿/, '') } catch { return null }
}

const config = JSON.parse(read(join(ROOT, 'bot.config.json')) ?? '{}')
const port = config.settingsPort ?? 7878
const key = read(join(ROOT, '.local', 'settings.key'))?.trim() ?? ''

try {
  const r = await fetch(`http://127.0.0.1:${port}/internal/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-settings-key': key },
    body: JSON.stringify({ mode }),
    signal: AbortSignal.timeout(15_000),
  })
  if (r.ok) {
    if (mode === 'online') console.log('The settings app notified the bot owners by Discord DM.')
    process.exit(0)
  }
} catch {}

// Fallback: settings app not running. Plain notice, no link.
try {
  const stateDir = process.env.DISCORD_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'discord')
  const token = read(join(stateDir, '.env'))?.match(/^DISCORD_BOT_TOKEN=(.+)$/m)?.[1].trim()
  const owners: string[] = Array.isArray(config.owners) ? config.owners : config.ownerId ? [config.ownerId] : []
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (claude-code-settings, 2.0)' }
  const text = mode === 'online' ? '🟢 บอตออนไลน์แล้ว (แอปตั้งค่าไม่ได้เปิดอยู่ ดับเบิลคลิก settings.cmd บนคอมเพื่อเปิด)' : '🔴 บอตออฟไลน์แล้ว'
  for (const id of token ? owners : []) {
    const dm: any = await (await fetch('https://discord.com/api/v10/users/@me/channels', { method: 'POST', headers, body: JSON.stringify({ recipient_id: id }) })).json()
    await fetch(`https://discord.com/api/v10/channels/${dm.id}/messages`, { method: 'POST', headers, body: JSON.stringify({ content: text }) })
  }
} catch (e) {
  process.stderr.write(`notify: ${(e as Error).message}\n`)
}
process.exit(0)
