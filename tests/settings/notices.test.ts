// Owner notices (audit E-5): never a login token, and the way in matches the door that is open.
import './setup'
import { expect, test } from 'bun:test'
import { noticeText, type Door, type NoticeKind } from '../../settings-app/lib/notices'

const bot = { model: 'sonnet', effort: 'medium', permissionMode: 'manual' }
const doors: Door[] = [
  { url: 'https://pc.tail1.ts.net/', via: 'funnel' },
  { url: 'https://a-b.trycloudflare.com/', via: 'cloudflare' },
  null,
]

test('no notice carries a login token or a localhost link', () => {
  for (const kind of ['online', 'offline', 'paired', 'url'] as NoticeKind[]) {
    for (const door of doors) {
      const t = noticeText(kind, bot, door)
      expect(t).not.toContain('/auth/link')
      expect(t).not.toMatch(/[?&]t=/)
      expect(t).not.toContain('127.0.0.1')
      expect(t).not.toContain('localhost')
    }
  }
})

test('the way in matches the open door', () => {
  expect(noticeText('online', bot, doors[0])).toContain('<https://pc.tail1.ts.net/>')
  expect(noticeText('online', bot, doors[0])).toContain('เข้าสู่ระบบด้วย Discord')
  expect(noticeText('paired', bot, doors[1])).toContain('ขอลิงก์เข้าสู่ระบบทาง DM')
  expect(noticeText('online', bot, null)).toContain('settings.cmd')
  expect(noticeText('offline', bot, doors[0])).toBe('🔴 บอตออฟไลน์แล้ว')
  expect(noticeText('online', bot, null)).toContain('sonnet · effort medium · โหมด manual')
})
