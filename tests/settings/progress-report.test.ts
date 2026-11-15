// What a round says, built by code from the data files (lib/progress-report.ts). The expected text of
// the summary is typed here by hand from the locked format (docs/HANDOFF-progress-record.md 10.1),
// for the example status.json that the bot's steps carry, so the format is held from outside the code.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SUMMARY_MAX, builtMark, builtRound, criteriaDelta, deepText, pageHtml, readData, summaryText, type Data } from '../../settings-app/lib/progress-report'

const STEPS = readFileSync(join(resolve(import.meta.dir, '..', '..'), 'bot', '.claude', 'progress-record.md'), 'utf8').replace(/\r\n/g, '\n')
const example = (kind: string) => new RegExp('```json ' + kind + '\\n([\\s\\S]*?)\\n```').exec(STEPS)![1]
const LINK = 'https://github.com/ThanDK/memory/blob/main/notes/progress/STATUS.md'

// The steps' own examples, with a round before this one so that a difference can be shown.
const HISTORY = JSON.stringify({ v: 1, rounds: [
  { round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: { monster: 0 } },
  { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 1 } },
] })
function data(change: (s: any) => void = () => {}, o: { history?: string | null; assets?: string | null; stages?: string | null; cursor?: string | null } = {}): Data {
  const s = JSON.parse(example('status'))
  change(s)
  const r = readData({ status: JSON.stringify(s), history: o.history === undefined ? HISTORY : o.history, assets: o.assets === undefined ? example('assets') : o.assets, stages: o.stages === undefined ? example('stages') : o.stages, cursor: o.cursor === undefined ? example('cursor') : o.cursor })
  if ('problems' in r) throw new Error(r.problems.join(' | '))
  return r.data
}
const heads = (text: string) => [...text.matchAll(/^\*\*([^*\n]+)\*\*/gm)].map(m => m[1].replace(/:$/, '').replace(/ รอบที่ \d+$/, '').trim())
const HEADS = ['บันทึกความคืบหน้า', 'ตอนนี้เกมอยู่ขั้น', 'ของที่มีแล้ว', 'ที่เปลี่ยนจากรอบก่อน', 'ใครทำอะไรอยู่', 'ที่ขัดกัน ต้องมีคนตัดสิน', 'ที่เสี่ยงหรือติดอยู่', 'คำแนะนำ', 'อ่านไม่ครบ', 'ถัดไป']

describe('the summary for Discord', () => {
  test('the example round, word for word in the locked format', () => {
    expect(summaryText(data(), LINK)).toBe([
      '**บันทึกความคืบหน้า รอบที่ 12** · 10 พ.ย. 2026',
      'อ่านตั้งแต่ 8 พ.ย. ถึงตอนนี้ · 3 ห้อง · 142 ข้อความ · อ่านครบ 2 จาก 3 ห้อง',
      '',
      '**ตอนนี้เกมอยู่ขั้น:** ต้นแบบเล่นได้ (ขั้น 2 จาก 2)',
      'ผ่านเกณฑ์ของขั้นนี้ 1 จาก 2 ข้อ (+1) · ที่ยังขาด: มีด่านเล่นได้ 3 ด่าน',
      '',
      '**ของที่มีแล้ว**',
      '• Monster: เสร็จ 1 ตัว (+1) · กำลังทำ 1 · วางแผนไว้อีก 1',
      '',
      '**ที่เปลี่ยนจากรอบก่อน**',
      '• ระบบต่อสู้เล่นได้ครบหนึ่งรอบแล้ว (A) → ผ่านเกณฑ์ข้อแรกของขั้นนี้',
      '',
      '**ใครทำอะไรอยู่**',
      '• A: ด่านที่ 3 · ติด: รอตัดสินเรื่องธาตุ',
      '',
      '**ที่ขัดกัน ต้องมีคนตัดสิน**',
      '• จำนวนธาตุของ monster: 3 ธาตุ / 4 ธาตุ → monster ที่ทำไปแล้ว 14 ตัวอาจต้องแก้ค่า',
      '',
      '**ที่เสี่ยงหรือติดอยู่**',
      '• ด่าน 2 ยังไม่มีบอส ขั้นนี้จึงยังปิดไม่ได้',
      '',
      '**คำแนะนำ**',
      '• เพิ่มธาตุกลางโปรเจกต์: ตัดสินก่อนทำ monster ชุดถัดไป เพราะแก้ทีหลังแพงกว่า (ที่มาอยู่ในฉบับลึก)',
      '',
      '**อ่านไม่ครบ**',
      '• ห้อง ค: ปิดอยู่',
      '',
      '**ถัดไป**',
      '• ทุกคน: ตัดสินเรื่องจำนวนธาตุ',
      '',
      `ฉบับลึก (ทุกข้อพร้อมที่มา และส่วนของ coder): ${LINK}`,
    ].join('\n'))
  })

  test('a round with nothing in it still has every heading, each saying ไม่มี', () => {
    const text = summaryText(data(s => { for (const k of ['assets', 'changes', 'people', 'conflicts', 'risks', 'advice', 'unread', 'next']) s[k] = []; s.stage = null }), LINK)
    expect(heads(text)).toEqual(HEADS)
    expect(text.match(/^ไม่มี$/gm)?.length).toBe(8)
    expect(text).toContain('**ตอนนี้เกมอยู่ขั้น:** ยังไม่ได้ตกลงรายการขั้นของเกม')
    expect(text).toContain('อ่านครบ 3 จาก 3 ห้อง')
  })

  test('a first round has no round before it: every difference says so, and it read from the start', () => {
    const text = summaryText(data(s => { s.round = 1; s.read.from = null; s.assets[0].delta = null }, { history: JSON.stringify({ v: 1, rounds: [{ round: 1, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 14 } }] }), cursor: null }), LINK)
    expect(text).toContain('อ่านตั้งแต่ ต้น ถึงตอนนี้')
    expect(text).toContain('ผ่านเกณฑ์ของขั้นนี้ 1 จาก 2 ข้อ (รอบแรก)')
    expect(text).toContain('เสร็จ 1 ตัว (รอบแรก)')
  })

  test('the difference in criteria: against the round before in the same stage only', () => {
    expect(criteriaDelta(data())).toBe(1)
    expect(criteriaDelta(data(() => {}, { history: JSON.stringify({ v: 1, rounds: [{ round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 1 }, criteriaDone: 4, assets: {} }, { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: {} }] }) }))).toBe(null)
    expect(criteriaDelta(data(s => { s.stage.criteria[0].done = false }))).toBe(0)
    expect(summaryText(data(s => { s.stage.criteria[0].done = false }), LINK)).toContain('0 จาก 2 ข้อ (เท่าเดิม)')
    expect(summaryText(data(s => { s.assets[0].delta = -2 }), LINK)).toContain('เสร็จ 1 ตัว (-2)')
  })

  test('more than five under a heading: five, then how many more', () => {
    const text = summaryText(data(s => { s.next = Array.from({ length: 8 }, (_, i) => ({ who: 'A', text: `งานที่ ${i + 1}` })) }), LINK)
    expect(text).toContain('• A: งานที่ 5\nและอีก 3 ข้อในรายละเอียด')
    expect(text).not.toContain('งานที่ 6')
  })

  test('one Discord message however much the round holds, with every heading still there', () => {
    const long = 'ก'.repeat(390)
    const text = summaryText(data(s => {
      s.changes = Array.from({ length: 30 }, () => ({ text: long, who: 'ชื่อ'.repeat(15), effect: long, sources: [] }))
      s.people = Array.from({ length: 30 }, (_, i) => ({ who: `คน${i}`, doing: long, finished: [], blocked: long, next: null }))
      s.risks = Array.from({ length: 30 }, () => ({ text: long, sources: [] }))
      s.next = Array.from({ length: 30 }, () => ({ who: 'ทุกคน', text: long }))
      s.conflicts = Array.from({ length: 30 }, () => ({ text: long, sides: [{ says: long, sources: [] }, { says: long, sources: [] }], effect: long, options: [] }))
      s.unread = Array.from({ length: 30 }, (_, i) => ({ room: `ห้อง ${i}`, why: long }))
      s.stage.criteria = Array.from({ length: 40 }, () => ({ text: long, done: false, sources: [] }))
    }), LINK)
    expect(text.length).toBeLessThanOrEqual(SUMMARY_MAX)
    expect(heads(text)).toEqual(HEADS)
    expect(text.endsWith(LINK)).toBe(true)
  })

  test('the worst a round can hold (a stage of fifty criteria, conflicts of ten sides, every name at its longest) is still one message', () => {
    const long = 'ข'.repeat(400)
    const name = 'น'.repeat(80)
    const text = summaryText(data(s => {
      s.stage.name = name
      s.stage.criteria = Array.from({ length: 50 }, () => ({ text: long, done: false, sources: [] }))
      s.assets = Array.from({ length: 50 }, (_, i) => ({ kind: `k${i}`, label: name, unit: name, done: 999_999, wip: 999_999, planned: 999_999, delta: -999_999 }))
      s.changes = Array.from({ length: 200 }, () => ({ text: long, who: name, effect: long, sources: [] }))
      s.people = Array.from({ length: 50 }, () => ({ who: name, doing: long, finished: [], blocked: long, next: long }))
      s.conflicts = Array.from({ length: 50 }, () => ({ text: long, sides: Array.from({ length: 10 }, () => ({ says: long, sources: [] })), effect: long, options: [] }))
      s.risks = Array.from({ length: 200 }, () => ({ text: long, sources: [] }))
      s.advice = Array.from({ length: 3 }, () => ({ problem: long, text: long, why: long, alternatives: [], url: 'https://example.com/a' }))
      s.unread = Array.from({ length: 50 }, () => ({ room: name, why: long }))
      s.next = Array.from({ length: 50 }, () => ({ who: name, text: long }))
    }, { assets: null }), LINK)
    expect(text.length).toBeLessThanOrEqual(SUMMARY_MAX)
    expect(heads(text)).toEqual(HEADS)
    expect(text.endsWith(`ฉบับลึก (ทุกข้อพร้อมที่มา และส่วนของ coder): ${LINK}`)).toBe(true)
  })
  test('a kind of asset named like something every object has (constructor) is counted from the round\'s own row only', () => {
    const history = JSON.stringify({ v: 1, rounds: [{ round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: {} }, { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { constructor: 2 } }] })
    const d = data(s => { s.assets = [{ kind: 'constructor', label: 'ของ', unit: 'ชิ้น', done: 2, wip: 0, planned: 0, delta: 2 }] }, { history, assets: JSON.stringify({ v: 1, kinds: [{ id: 'constructor', label: 'ของ', unit: 'ชิ้น' }], items: [] }) })
    const deep = deepText(d, { repo: 'ThanDK/memory' })
    expect(deep).toContain('ตามรอบ: 0 → 2')
    expect(deep).toContain('| 11 | 8 พ.ย. 2026 | 2 | 0 | 0 |')
    expect(deep).not.toContain('function')
    const html = pageHtml(d, { repo: 'ThanDK/memory' })
    expect(html).not.toContain('function')
    expect(html).toContain('<td>0</td>')
  })
  test('text from a file cannot ping, open a link or bring markdown of its own', () => {
    const text = summaryText(data(s => { s.changes[0].text = '@everyone ดู https://evil.example/x **หนา** <@100000000000000001> [ลิงก์](https://evil.example)'; s.people[0].who = '@here' }), LINK)
    expect(text).not.toContain('@everyone')
    expect(text).not.toContain('@here')
    expect(text).not.toContain('<@100000000000000001>')
    expect(text.match(/https:\/\//g)).toEqual(['https://'])
    expect(text).not.toContain('**หนา**')
  })
})

describe('the deep version', () => {
  const PARTS = ['หัวหน้า', 'เกมอยู่ขั้นไหน', 'ของที่มีแล้ว', 'ที่เปลี่ยนรอบนี้', 'ใครทำอะไร', 'ที่ขัดกัน', 'ผลตรวจโค้ดและเอกสาร', 'ที่เสี่ยงหรือติดอยู่', 'คำแนะนำ', 'คำถามและคำตอบของรอบนี้', 'ถัดไป', 'ประวัติ', 'สำหรับ coder']
  test('thirteen parts in the locked order, and its first line names the round it was built from', () => {
    const text = deepText(data(), { repo: 'ThanDK/memory' })
    expect([...text.matchAll(/^## (\d+)\. (.+)$/gm)].map(m => `${m[1]} ${m[2]}`)).toEqual(PARTS.map((p, i) => `${i + 1} ${p}`))
    expect(text.split('\n')[0]).toBe(builtMark(12))
    expect(builtRound(text)).toBe(12)
    expect(builtRound('# สถานะเกม · รอบที่ 12')).toBe(null)
  })
  // The owner, 2026-11-15 (decision 1): the row of a round the app refused is shown as that, and is no point
  // of the trend and no base of a difference.
  test('a refused round in the history: marked in the table, and left out of the trend and of the differences', () => {
    const history = JSON.stringify({ v: 1, rounds: [
      { round: 10, at: '2026-11-06T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 0, assets: { monster: 0 } },
      { round: 11, at: '2026-11-08T09:00:00+07:00', stage: { index: 2 }, criteriaDone: 2, assets: { monster: 7 }, checked: false },
      { round: 12, at: '2026-11-10T14:05:00+07:00', stage: { index: 2 }, criteriaDone: 1, assets: { monster: 1 } },
    ] })
    const d = data(() => {}, { history })
    const text = deepText(d, { repo: 'ThanDK/memory' })
    expect(text).toContain('| 11 (ยังไม่ผ่านการตรวจ) | 8 พ.ย. 2026 | 2 | 2 | 7 |')
    expect(text).toContain('| 10 | 6 พ.ย. 2026 | 2 | 0 | 0 |')
    expect(text).toContain('ตามรอบ: 0 → 1')
    expect(text).not.toContain('→ 7')
    // One criterion reached against none in round 10; against the refused row it would read -1.
    expect(criteriaDelta(d)).toBe(1)
    const html = pageHtml(d, { repo: 'ThanDK/memory' })
    expect(html).toContain('<td>11 <span class="dim">(ยังไม่ผ่านการตรวจ)</span></td>')
    expect((html.match(/<i style="height:/g) ?? []).length).toBe(2)
    // With one round the app took, there is no trend to show.
    const one = deepText(data(() => {}, { history: JSON.stringify({ v: 1, rounds: [JSON.parse(history).rounds[1], JSON.parse(history).rounds[2]] }) }), { repo: 'ThanDK/memory' })
    expect(one).not.toContain('ตามรอบ')
  })
  test('every item carries its source, the stages stand in a row, the items and the history are there', () => {
    const text = deepText(data(), { repo: 'ThanDK/memory' })
    expect(text).toContain('- [x] ต่อสู้ได้ครบหนึ่งรอบ (`repo:game:src/combat.ts`)')
    expect(text).toContain('- [ ] มีด่านเล่นได้ 3 ด่าน')
    expect(text).toContain('วางแนวคิด · **ต้นแบบเล่นได้** ← ตอนนี้ (`answer:300000000000000005`)')
    expect(text).toContain('- **Monster**: เสร็จ 1 ตัว (+1) · กำลังทำ 1 · วางแผนไว้ 1 · ตามรอบ: 0 → 1')
    expect(text).toContain('  - Slime · เสร็จ · พบครั้งแรกรอบที่ 12 (`repo:game:assets/monsters/slime.png`)')
    expect(text).toContain('| 11 | 8 พ.ย. 2026 | 2 | 0 | 0 |')
    expect(text).toContain('| 12 | 10 พ.ย. 2026 | 2 | 1 | 1 |')
    expect(text).toContain('[notes/progress/log/2026-11-10-0012.md](https://github.com/ThanDK/memory/blob/main/notes/progress/log/2026-11-10-0012.md)')
    expect(text).toContain('- repo `game` อ่านถึง commit `0a1b2c3`')
    expect(text).toContain('มาจากการค้นเว็บด้วยคำทั่วไป ไม่ได้มาจากโปรเจกต์')
  })
  test('a part with nothing says ไม่มี, and no part is left out', () => {
    const text = deepText(data(s => { for (const k of ['assets', 'changes', 'people', 'conflicts', 'audit', 'risks', 'advice', 'qa', 'unclear', 'unread', 'next']) s[k] = []; s.stage = null }, { assets: null, stages: null, cursor: null, history: null }), { repo: 'ThanDK/memory' })
    expect([...text.matchAll(/^## \d+\. /gm)].length).toBe(13)
    expect(text.match(/ไม่มี/g)!.length).toBeGreaterThanOrEqual(11)
  })
  test('a stage with no criteria yet, and a round that asked nothing, say ไม่มี on a line of their own', () => {
    const part = (text: string, n: number) => text.split(`## ${n}. `)[1].split('\n## ')[0].split('\n')
    const text = deepText(data(s => { s.stage.criteria = []; s.qa = [] }), { repo: 'ThanDK/memory' })
    expect(part(text, 2)).toContain('ไม่มี')
    expect(part(text, 10)).toContain('ไม่มี')
    // What is still unclear is listed even when nothing was asked.
    expect(part(text, 10).some(l => l.startsWith('- ยังไม่ชัด: '))).toBe(true)
  })
  test('text from a file is no markdown of its own: no heading, link, table cell or HTML', () => {
    const text = deepText(data(s => { s.changes[0].text = '# หัวข้อ [x](https://evil.example) | a | <img src=x onerror=1>\nบรรทัดสอง'; s.changes[0].sources = ['a`b\n# c'] }), { repo: 'ThanDK/memory' })
    const line = text.split('\n').find(l => l.includes('หัวข้อ'))!
    expect(line.startsWith('- \\# หัวข้อ \\[x\\]\\(https://evil.example\\) \\| a \\| \\<img src=x onerror=1\\> บรรทัดสอง')).toBe(true)
    expect(line).toContain('(`a b # c`)')
    expect(text.split('\n').filter(l => l.startsWith('# ')).length).toBe(1)
  })
})

describe('the page', () => {
  test('one file that stands on its own: no script, nothing from another site, both themes, a short title', () => {
    const html = pageHtml(data(), { repo: 'ThanDK/memory' })
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/\son\w+=/i)
    expect(html).not.toMatch(/(src|href)="(?!https:\/\/example\.com\/article")/i)
    expect(html).not.toMatch(/@import|url\(/i)
    expect(html).toContain('<title>ความคืบหน้าของเกม</title>')
    expect(html).toContain('prefers-color-scheme:dark')
    expect(html).toContain(':root[data-theme="dark"]')
    expect(html).toContain('name="viewport"')
    expect(html).toMatch(/body\{[^}]*background:var\(--bg\)/)
    expect(html).toContain('padding:16px')
  })
  test('thirteen parts, the stages in a row with this one marked, ticks, counts by round and every item under its kind', () => {
    const html = pageHtml(data(), { repo: 'ThanDK/memory' })
    expect((html.match(/<section>/g) ?? []).length).toBe(12)
    expect(html).toContain('<h1>ความคืบหน้าของเกม</h1>')
    expect(html).toContain('<span class="stage past">1. วางแนวคิด</span><span class="stage now">2. ต้นแบบเล่นได้</span>')
    expect(html).toContain('<li class="done">ต่อสู้ได้ครบหนึ่งรอบ')
    expect(html).toContain('<b>1</b>')
    expect((html.match(/<i style="height:\d+%"><\/i>/g) ?? []).length).toBe(2)
    expect(html).toContain('<summary>Monster · 3 รายการ</summary>')
    expect(html).toContain('<td>Slime</td><td><span class="pill done">เสร็จ</span></td>')
  })
  test('every value from a file is escaped: a page shared with anyone runs nothing of theirs', () => {
    const bad = '<img src=x onerror=alert(1)><script>x</script>"\'&'
    const html = pageHtml(data(s => {
      s.changes[0].text = bad; s.changes[0].who = bad; s.changes[0].sources = [bad]
      s.people[0].who = bad; s.risks[0].text = bad; s.stage.name = bad; s.assets[0].label = bad
      s.advice[0].url = 'https://example.com/a"><script>alert(1)</script>'
    }), { repo: 'ThanDK/memory' })
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/<img/i)
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;x&lt;/script&gt;&quot;&#39;&amp;')
    expect(html).toContain('href="https://example.com/a&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"')
  })
})

describe('reading the data files', () => {
  test('without status.json there is no round to report', () => {
    expect(readData({ status: null, history: null, assets: null, stages: null, cursor: null })).toEqual({ ok: false, problems: ['ยังไม่มี status.json'] })
  })
  test('a file that is there and wrong is named with its field, and nothing is built from the rest', () => {
    const r = readData({ status: example('status'), history: '{"v":1,"rounds":[{"round":"x"}]}', assets: '{', stages: null, cursor: null })
    expect(r.ok).toBe(false)
    if ('problems' in r) {
      expect(r.problems.some((p: string) => p.startsWith('history.json: rounds.0.round'))).toBe(true)
      expect(r.problems).toContain('assets.json: ไฟล์ไม่ใช่ JSON ที่อ่านได้')
    }
  })
  test('a status.json that is not the shape names the field', () => {
    const s = JSON.parse(example('status'))
    s.round = 0
    const r = readData({ status: JSON.stringify(s), history: null, assets: null, stages: null, cursor: null })
    expect(r.ok).toBe(false)
    if ('problems' in r) expect(r.problems[0].startsWith('status.json: round')).toBe(true)
  })
})
