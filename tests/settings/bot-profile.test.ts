import './setup'
import { afterAll, expect, setSystemTime, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CONFIG, STATE } from './setup'

// The bot's profile on the overview page must follow what the owner sets on Discord: refreshed
// after system.userCacheMin (not cached until the app restarts), with a server profile winning
// over the global one, and the last good value kept when Discord can't be reached.
// Created here, not left to other test files: this file must also pass on its own.
mkdirSync(STATE, { recursive: true })
mkdirSync(dirname(CONFIG), { recursive: true })
writeFileSync(join(STATE, '.env'), 'DISCORD_BOT_TOKEN=test-token\n')
writeFileSync(CONFIG, JSON.stringify({ guildId: '1269292306285203537', owners: [] }))

const BOT = '1567009135143420087'
let me: any = { id: BOT, username: 'claudeai', global_name: 'Mr Nerd', avatar: 'a1' }
let member: any = { nick: null, avatar: null }
let down = false
const realFetch = globalThis.fetch
globalThis.fetch = (async (url: string) => {
  if (down) throw new Error('offline')
  const u = String(url)
  if (u.endsWith('/users/@me')) return new Response(JSON.stringify(me), { status: 200 })
  if (u.includes(`/guilds/1269292306285203537/members/${BOT}`)) return member ? new Response(JSON.stringify(member), { status: 200 }) : new Response('{"message":"Unknown Member"}', { status: 404 })
  return new Response('{}', { status: 404 })
}) as typeof fetch
afterAll(() => { globalThis.fetch = realFetch; setSystemTime() })

const { botUser } = await import('../../settings-app/lib/discord')

test('bot profile: global profile, refreshed after the cache time, server profile wins, last good kept', async () => {
  const t0 = new Date('2026-11-04T08:00:00Z')
  setSystemTime(t0)
  expect(await botUser()).toEqual({ id: BOT, name: 'Mr Nerd', username: 'claudeai', avatar: `https://cdn.discordapp.com/avatars/${BOT}/a1.png?size=96` })

  // Renamed in the Developer Portal: still the cached value inside the cache time...
  me = { ...me, global_name: 'Director', avatar: 'a2' }
  setSystemTime(new Date(t0.getTime() + 5 * 60_000))
  expect((await botUser())!.name).toBe('Mr Nerd')
  // ...and the new one after it (default system.userCacheMin = 10), without an app restart.
  setSystemTime(new Date(t0.getTime() + 11 * 60_000))
  expect(await botUser()).toMatchObject({ name: 'Director', avatar: `https://cdn.discordapp.com/avatars/${BOT}/a2.png?size=96` })

  // A server nickname and server avatar win over the global profile.
  member = { nick: 'Sensei', avatar: 'g1' }
  setSystemTime(new Date(t0.getTime() + 22 * 60_000))
  expect(await botUser()).toMatchObject({ name: 'Sensei', avatar: `https://cdn.discordapp.com/guilds/1269292306285203537/users/${BOT}/avatars/g1.png?size=96` })

  // Bot not visible as a member (404): back to the global profile.
  member = null
  setSystemTime(new Date(t0.getTime() + 33 * 60_000))
  expect((await botUser())!.name).toBe('Director')

  // Discord unreachable: the last good profile stays instead of the card going empty.
  down = true
  setSystemTime(new Date(t0.getTime() + 44 * 60_000))
  expect((await botUser())!.name).toBe('Director')
})
