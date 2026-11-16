// Owner notices (audit E-5): never a login token, and the way in matches the door that is open.
// Every card has the one format, and every one-time login link stays plain text with no preview.
import { withinDiscordLimits } from './setup'
import { describe, expect, test } from 'bun:test'
import { COLOR, FOOTER, card, loginFrom, loginLinkText, noticeCard, offlineCard, onlineFallbackCard, type CardMessage, type Door, type NoticeKind } from '../../settings-app/lib/notices'
import { dmBody } from '../../settings-app/lib/discord'

const bot = { model: 'sonnet', effort: 'medium', permissionMode: 'manual' }
const doors: Door[] = [
  { url: 'https://pc.tail1.ts.net/', via: 'funnel' },
  { url: 'https://a-b.trycloudflare.com/', via: 'cloudflare' },
  null,
]
const NOW = 1_800_000_000_000
const KINDS: NoticeKind[] = ['online', 'offline', 'paired', 'url']
const everyCard = (): CardMessage[] => [...KINDS.flatMap(k => doors.map(d => noticeCard(k, bot, d, NOW))), offlineCard(NOW), onlineFallbackCard(NOW)]
const text = (m: CardMessage) => JSON.stringify(m.embeds[0].fields ?? [])

describe('what a notice says', () => {
  test('no notice carries a login token or a localhost link', () => {
    for (const m of everyCard()) {
      const all = JSON.stringify(m)
      expect(all).not.toContain('/auth/link')
      expect(all).not.toMatch(/[?&]t=/)
      expect(all).not.toContain('127.0.0.1')
      expect(all).not.toContain('localhost')
    }
  })

  test('the way in matches the open door', () => {
    expect(text(noticeCard('online', bot, doors[0], NOW))).toContain('https://pc.tail1.ts.net/')
    expect(text(noticeCard('online', bot, doors[0], NOW))).toContain('เข้าสู่ระบบด้วย Discord')
    expect(text(noticeCard('paired', bot, doors[1], NOW))).toContain('ขอลิงก์เข้าสู่ระบบทาง DM')
    expect(text(noticeCard('online', bot, null, NOW))).toContain('settings.cmd')
    expect(noticeCard('offline', bot, doors[0], NOW)).toEqual(offlineCard(NOW))
    expect(offlineCard(NOW).content).toBe('🔴 บอตออฟไลน์แล้ว')
    expect(noticeCard('online', bot, null, NOW).embeds[0].description).toBe('sonnet · effort medium · โหมด manual')
    // No effort set (the default since ADR-022 S3: the bot starts without --effort and Claude Code chooses): the card
    // names the model and the mode, and never an empty "effort".
    expect(noticeCard('online', { ...bot, model: 'default', effort: '' }, null, NOW).embeds[0].description).toBe('default · โหมด manual')
  })
})

describe('one format for every card', () => {
  test('colour, a short title, the time and a footer from the fixed list, and no one is pinged', () => {
    const colours = Object.values(COLOR)
    const footers = Object.values(FOOTER)
    for (const m of everyCard()) {
      const e = m.embeds[0]
      expect(m.embeds.length).toBe(1)
      expect(colours).toContain(e.color)
      expect(footers).toContain(e.footer.text)
      expect(e.title.length).toBeLessThanOrEqual(60)
      expect(e.timestamp).toBe(new Date(NOW).toISOString())
      expect(m.allowed_mentions).toEqual({ parse: [] })
      withinDiscordLimits(m)
    }
  })

  test('the line of text says the gist and holds no URL: the address stays inside the card', () => {
    for (const m of everyCard()) {
      expect(m.content.length).toBeLessThanOrEqual(60)
      expect(m.content).not.toMatch(/https?:|<http|\.net|\.com/)
      expect(m.content).not.toContain('\n')
    }
  })

  test('each kind of notice has its own footer: the DM cleanup knows them by it', () => {
    expect(new Set(Object.values(FOOTER)).size).toBe(Object.keys(FOOTER).length)
    expect(noticeCard('online', bot, null, NOW).embeds[0].footer.text).toBe(FOOTER.online)
    expect(onlineFallbackCard(NOW).embeds[0].footer.text).toBe(FOOTER.online)
    expect(noticeCard('offline', bot, null, NOW).embeds[0].footer.text).toBe(FOOTER.offline)
    expect(noticeCard('url', bot, doors[0], NOW).embeds[0].footer.text).toBe(FOOTER.url)
    expect(noticeCard('paired', bot, doors[0], NOW).embeds[0].footer.text).toBe(FOOTER.paired)
  })

  test('nothing in a card is left out by accident: an empty description or list is not sent at all', () => {
    const e = card({ content: 'x', title: 'y', description: '', fields: [], color: 'info', footer: 'command', now: NOW }).embeds[0]
    expect('description' in e).toBe(false)
    expect('fields' in e).toBe(false)
  })
})

describe('what goes out to Discord in a DM', () => {
  const link = 'https://a-b.trycloudflare.com/auth/link?t=abc'

  test('a one-time login link: plain text, <...>, no preview (flags 4), no embed', () => {
    const body: any = dmBody(loginLinkText(loginFrom(false, '203.0.113.7'), 15, link))
    expect(body.flags).toBe(4)
    expect(body.content).toContain(`<${link}>`)
    expect(body.embeds).toBeUndefined()
    expect(body.allowed_mentions).toEqual({ parse: [] })
  })

  test('a card: flags 4 would hide its embed, so it goes without', () => {
    for (const m of everyCard()) {
      const body: any = dmBody(m)
      expect(body.flags).toBeUndefined()
      expect(body.embeds.length).toBe(1)
    }
  })
})
