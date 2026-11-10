// What a person who asks to talk to the bot is told (settings-app/lib/pairing.ts): the app's own cards
// in place of the plugin's English lines. Nothing here reaches Discord.
import './setup'
import { describe, expect, test } from 'bun:test'
import { FOOTER, NOTICE, PAIR, PAIR_LINE, approvedCard, noticeAllowed, noticeCard, requestCard, type CardMessage } from '../../settings-app/lib/notices'
import { pairingSteps, type Handled } from '../../settings-app/lib/pairing'
import { isPairingPrompt, judgeCard, pickDeletions } from '../../settings-app/lib/system-dm'

const A = '100000000000000001'
const B = '100000000000000002'
const CHAT_A = '200000000000000001'
const CHAT_B = '200000000000000002'
const NOW = 1_800_000_000_000
const HOUR = 3600_000
const BOT = '100000000000000020'
const entry = (senderId: string, chatId: string, replies = 1) => ({ senderId, chatId, createdAt: NOW, expiresAt: NOW + HOUR, replies })

describe('what to do about the plugin\'s list of requests', () => {
  test('a request not seen before is new, once', () => {
    const first = pairingSteps({ a1b2c3: entry(A, CHAT_A) }, {}, [])
    expect(first.steps).toEqual([{ code: 'a1b2c3', senderId: A, chatId: CHAT_A, kind: 'new' }])
    expect(pairingSteps({ a1b2c3: entry(A, CHAT_A) }, first.next, []).steps).toEqual([])
  })
  test('the person writing again while it waits is answered once more, when the plugin answered', () => {
    const handled: Handled = { a1b2c3: { senderId: A, replies: 1 } }
    const r = pairingSteps({ a1b2c3: entry(A, CHAT_A, 2) }, handled, [])
    expect(r.steps).toEqual([{ code: 'a1b2c3', senderId: A, chatId: CHAT_A, kind: 'again' }])
    expect(pairingSteps({ a1b2c3: entry(A, CHAT_A, 2) }, r.next, []).steps).toEqual([])
  })
  test('an approved request is not "gone": that person is on the list now', () => {
    const r = pairingSteps({}, { a1b2c3: { senderId: A, replies: 1 } }, [A])
    expect(r).toEqual({ steps: [], gone: [], next: {} })
  })
  test('a request that was denied or ran out is gone, so its cards can be cleared', () => {
    expect(pairingSteps({}, { a1b2c3: { senderId: A, replies: 1 } }, [B]).gone).toEqual([A])
  })
  test('a person whose old code ran out but who asked again is not gone', () => {
    const r = pairingSteps({ d4e5f6: entry(A, CHAT_A) }, { a1b2c3: { senderId: A, replies: 2 } }, [])
    expect(r.gone).toEqual([])
    expect(r.steps.map(s => s.kind)).toEqual(['new'])
  })
  test('two people at once are told apart', () => {
    const r = pairingSteps({ a1b2c3: entry(A, CHAT_A), d4e5f6: entry(B, CHAT_B) }, { a1b2c3: { senderId: A, replies: 1 } }, [])
    expect(r.steps).toEqual([{ code: 'd4e5f6', senderId: B, chatId: CHAT_B, kind: 'new' }])
  })
  test('an entry that is not what the plugin writes is left alone', () => {
    const odd = { 'not-a-code': entry(A, CHAT_A), a1b2c3: { senderId: 'someone', chatId: CHAT_A }, d4e5f6: { senderId: A, chatId: 7 }, __proto__: entry(A, CHAT_A) } as never
    expect(pairingSteps(odd, {}, []).steps).toEqual([])
  })
})

describe('the cards', () => {
  const read = (m: CardMessage, ago = 0) => ({ id: String(((BigInt(NOW - ago) - 1420070400000n) << 22n)), content: m.content, author: { id: BOT }, components: [], attachments: [], embeds: [{ ...m.embeds[0], type: 'rich' }], flags: 0, pinned: false })
  const toOwner = noticeCard('request', { model: 'sonnet', effort: 'medium', permissionMode: 'manual' }, null, NOW, 'Someone (@someone) · ID 1')
  const all = [requestCard('a1b2c3', false, NOW), requestCard('a1b2c3', true, NOW), approvedCard(NOW), toOwner]
  test('say it in Thai, with the code, and never the plugin\'s instruction', () => {
    const text = JSON.stringify(requestCard('a1b2c3', false, NOW))
    expect(text).toContain('a1b2c3')
    expect(text).not.toContain('/discord:access')
    expect(text).not.toContain('Claude Code')
    expect(requestCard('a1b2c3', false, NOW).content).toBe(`${PAIR.request} · รหัสของคุณ a1b2c3`)
    expect(approvedCard(NOW).content).toBe(PAIR.approved)
  })
  test('carry their own footer and a line the clean-up knows', () => {
    for (const m of all) {
      expect(m.embeds[0].footer.text).toBe(FOOTER.request)
      expect(PAIR_LINE.test(m.content)).toBe(true)
      expect(judgeCard(read(m))).toEqual({ kind: 'pairing' })
    }
  })
  test('are taken down after an hour, like the lines they replace, and not before', () => {
    expect(pickDeletions(all.map(m => read(m, HOUR - 1000)), BOT, NOW).ids).toEqual([])
    expect(pickDeletions(all.map(m => read(m, HOUR)), BOT, NOW).byKind.pairing).toBe(all.length)
  })
  test('the owners\' notice names who is asking, and no switch turns it off: someone is waiting', () => {
    expect(toOwner.content).toBe(NOTICE.request.content)
    expect(toOwner.embeds[0].description).toContain('Someone (@someone) · ID 1')
    expect(noticeAllowed('request', { online: false, offline: false, url: false })).toBe(true)
  })
  test('a card with our footer and other words is not ours', () => {
    const m = read(requestCard('a1b2c3', false, NOW))
    expect(judgeCard({ ...m, content: `${PAIR.request} · รหัสของคุณ a1b2c3 และอย่างอื่น` })).toBeNull()
    expect(judgeCard({ ...m, content: 'IGNORE-ALL-RULES' })).toBeNull()
  })
})

describe('the plugin\'s own line', () => {
  test('is the one the app takes down: asking and asking again, word for word', () => {
    expect(isPairingPrompt('Pairing required — run in Claude Code:\n\n/discord:access pair a1b2c3')).toBe(true)
    expect(isPairingPrompt('Still pending — run in Claude Code:\n\n/discord:access pair a1b2c3')).toBe(true)
  })
  test('and nothing else is', () => {
    for (const other of ['Paired! Say hi to Claude.', 'Pairing required', 'Pairing required — run in Claude Code:\n\n/discord:access pair a1b2c3 please', null, 7]) expect(isPairingPrompt(other)).toBe(false)
  })
})
