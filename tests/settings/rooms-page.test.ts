// The rooms page and what the overview says about rooms and the connection for commands. The page
// keeps who may use a room and can close one; it never opens one: that is /on in the room.
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { frag } from '../../settings-app/public/js/core/html.js'
import { timeLeft } from '../../settings-app/public/js/core/ui.js'
import { NAV, app } from '../../settings-app/public/js/core/state.js'
import { settingsStore } from '../../settings-app/public/js/forms/store.js'
import { roomChecks, slashChecks } from '../../settings-app/public/js/pages/overview-checks.js'
import { render } from '../../settings-app/public/js/pages/channels.js'

const MIN = 60_000
const NOW = 1_800_000_000_000
const OWNER = '100000000000000001'
const room = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `room-${id}`, category: 'งาน', type: 0, missing: false, enabled: false, allowFrom: [], openUntil: null, openBy: null, draining: false, ...o })
const ready = { gateway: { state: 'ready', reason: null, since: NOW - 5 * MIN, identifies: 1, ceiling: 100 }, commands: { registered: true, error: null } }

beforeAll(() => {
  settingsStore.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
  settingsStore.setValues({ values: defaults(), explicit: [], invalid: [], readOnly: false, version: 'v' })
})

function page(channels: unknown[], slash: unknown = ready) {
  app.S = { channels, slash, users: [{ id: OWNER, name: 'เจ้าของ' }], pending: [], owners: [OWNER], channelError: null, dmPolicy: 'allowlist' }
  return frag(render())
}

describe('time left', () => {
  test('in words a person reads, never zero while still open', () => {
    expect(timeLeft(NOW + 30_000, NOW)).toBe('เหลือไม่ถึง 1 นาที')
    expect(timeLeft(NOW + 60_000, NOW)).toBe('เหลือ 1 นาที')
    expect(timeLeft(NOW + 59 * MIN, NOW)).toBe('เหลือ 59 นาที')
    expect(timeLeft(NOW + 60 * MIN, NOW)).toBe('เหลือ 1 ชม.')
    expect(timeLeft(NOW + 125 * MIN, NOW)).toBe('เหลือ 2 ชม. 5 นาที')
    expect(timeLeft(NOW + 59 * MIN + 1000, NOW)).toBe('เหลือ 1 ชม.')
  })
})

describe('the connection for commands', () => {
  const texts = (s: unknown, now = NOW) => slashChecks(s, now)

  test('connected and registered: nothing to say', () => expect(texts(ready)).toEqual([]))

  test('reconnecting for a moment is not worth saying; staying down is, with what still works', () => {
    const at = (ago: number) => ({ ...ready, gateway: { ...ready.gateway, state: 'connecting', since: NOW - ago } })
    expect(texts(at(MIN - 1))).toEqual([])
    const [w, ...rest] = texts(at(MIN + 1))
    expect(rest).toEqual([])
    expect(w[0]).toBe('warn')
    expect(w[1]).toContain('การเชื่อมต่อคำสั่งล่ม')
    expect(w[1]).toContain('ปิดตอนนี้')
    expect(w[1]).toContain('ปิดเองเมื่อครบเวลา')
  })

  test('stopped at the ceiling: danger, with the reason', () => {
    const [w] = texts({ ...ready, gateway: { ...ready.gateway, state: 'stopped', reason: 'เชื่อมต่อใหม่ครบเพดาน 100 ครั้งใน 24 ชั่วโมงแล้ว' } })
    expect(w[0]).toBe('danger')
    expect(w[1]).toContain('ครบเพดาน')
  })

  test('commands not registered: warned, with why', () => {
    const [w, ...rest] = texts({ ...ready, commands: { registered: false, error: 'ยังไม่มี clientId ของแอปใน Discord' } })
    expect(rest).toEqual([])
    expect(w[0]).toBe('warn')
    expect(w[1]).toContain('ยังไม่ถูกลงทะเบียน')
    expect(w[1]).toContain('clientId')
  })

  test('registering right after connecting is not a problem', () => {
    expect(texts({ ...ready, commands: { registered: null, error: null } })).toEqual([])
  })

  test('no token, safe mode, and a state nobody knows: each said, never read as fine', () => {
    const state = (s: string) => ({ gateway: { state: s, reason: null, since: NOW, identifies: 0, ceiling: 100 }, commands: { registered: null, error: null } })
    expect(texts(state('no-token'))[0][1]).toContain('setup-token.cmd')
    expect(texts(state('safe'))[0][0]).toBe('info')
    expect(texts(state('safe'))[0][1]).toContain('โหมดทดสอบ')
    expect(texts(state('something-new'))[0][0]).toBe('warn')
    expect(texts(undefined)[0][0]).toBe('warn')
  })
})

describe('what the overview says about rooms', () => {
  const list = (channels: unknown[]) => roomChecks(channels, NOW).map(([kind, text, action]: [string, string, unknown]) => ({ kind, text, action: frag(action) }))

  test('a closed room with a list of people, or one not on the list: nothing to say', () => {
    expect(list([room('1', { enabled: true, allowFrom: [OWNER] }), room('2')])).toEqual([])
  })

  test('an open room: shown with its time and the button that closes it', () => {
    const [w, ...rest] = list([room('1', { enabled: true, allowFrom: [OWNER], openUntil: NOW + 45 * MIN })])
    expect(rest).toEqual([])
    expect(w.kind).toBe('info')
    expect(w.text).toContain('room-1')
    expect(w.text).toContain('เหลือ 45 นาที')
    expect(w.action).toContain('data-action="close-room"')
    expect(w.action).toContain('data-id="1"')
  })

  test('open to everyone: danger', () => {
    const [w, ...rest] = list([room('1', { enabled: true, openUntil: NOW + MIN })])
    expect(rest).toEqual([])
    expect(w.kind).toBe('danger')
    expect(w.text).toContain('ทุกคน')
    expect(w.action).toContain('close-room')
  })

  test('set for everyone but closed: a warning, with no button that closes', () => {
    const [w] = list([room('1', { enabled: true })])
    expect(w.kind).toBe('warn')
    expect(w.action).toContain('edit-channel')
    expect(w.action).not.toContain('close-room')
  })

  test('a time that has passed is not open', () => {
    expect(list([room('1', { enabled: true, allowFrom: [OWNER], openUntil: NOW - 1 })])).toEqual([])
  })

  test('a room gone from Discord: said, with the button to take it off', () => {
    const [w] = list([room('1', { enabled: true, allowFrom: [OWNER], missing: true })])
    expect(w.kind).toBe('warn')
    expect(w.action).toContain('delete-channel')
  })
})

describe('the rooms page', () => {
  const inAnHour = () => Date.now() + 60 * MIN

  test('an open room: who, time left, who opened it, and "ปิดตอนนี้"', () => {
    const until = inAnHour()
    const out = page([room('1', { enabled: true, allowFrom: [OWNER], openUntil: until, openBy: OWNER })])
    expect(out).toContain('room-1')
    expect(out).toContain('ใช้ได้: เจ้าของ')
    expect(out).toContain('เปิดโดย เจ้าของ')
    expect(out).toContain(`data-until="${until}"`)
    expect(out).toContain('data-action="close-room"')
    expect(out).toContain('ปิดตอนนี้')
  })

  test('a closed room says how it opens, and has no button that closes', () => {
    const out = page([room('1', { enabled: true, allowFrom: [OWNER] })])
    expect(out).toContain('ปิดอยู่')
    expect(out).toContain('สั่ง /on ในห้องเพื่อเปิด')
    expect(out).not.toContain('data-action="close-room"')
    expect(out).not.toContain('data-until')
  })

  test('a room that has just closed says a job in progress can still answer', () => {
    const out = page([room('1', { enabled: true, allowFrom: [OWNER], draining: true })])
    expect(out).toContain('กำลังปิด')
    expect(out).toContain('งานที่ค้าง')
    expect(out).not.toContain('data-action="close-room"')
  })

  test('a time that has passed shows as closed', () => {
    const out = page([room('1', { enabled: true, allowFrom: [OWNER], openUntil: Date.now() - 1 })])
    expect(out).not.toContain('data-action="close-room"')
  })

  test('a room open to everyone says so', () => {
    expect(page([room('1', { enabled: true, openUntil: inAnHour() })])).toContain('ใช้ได้: ทุกคนในห้อง')
  })

  test('a room not on the list can be added, not opened', () => {
    const out = page([room('2')])
    expect(out).toContain('เพิ่มห้องนี้')
    expect(out).toContain('ยังไม่มีห้องในรายการ')
    expect(out).not.toContain('data-action="close-room"')
  })

  test('a room gone from Discord can only be taken off', () => {
    const out = page([room('3', { enabled: true, allowFrom: [OWNER], missing: true })])
    expect(out).toContain('ไม่มีใน Discord แล้ว')
    expect(out).toContain('data-action="delete-channel"')
  })

  test('the card explains all four commands, with the default time from the settings', () => {
    const out = page([])
    for (const name of ['/on', '/off', '/clear', '/help']) expect(out).toContain(`<b class="mono">${name}</b>`)
    expect(out).toContain(`ปกติ ${settingsStore.value('listen.defaultMinutes')} นาที`)
    expect(out).toContain('1-480')
    expect(out).toContain('ไม่แตะข้อความที่ pin')
    expect(out).toContain('บอตไม่ลืม')
    expect(out).toContain('@mention ก็เรียกไม่ได้')
  })

  test('the connection for commands being down shows here too', () => {
    const out = page([], { ...ready, gateway: { ...ready.gateway, state: 'stopped', reason: 'ครบเพดาน' } })
    expect(out).toContain('การเชื่อมต่อคำสั่งหยุดอยู่')
    expect(out).toContain('ครบเพดาน')
  })

  test('the lead says how rooms open, and the page\'s text is escaped', () => {
    expect(NAV.find(n => n.id === 'channels')!.lead).toContain('/on')
    expect(page([room('1', { name: '<b>x</b>', enabled: true, allowFrom: [OWNER] })])).not.toContain('<b>x</b>')
  })
})

describe('the page closes rooms and never opens one', () => {
  const SRC = resolve(import.meta.dir, '..', '..', 'settings-app')
  const pageSrc = readFileSync(join(SRC, 'public', 'js', 'pages', 'channels.js'), 'utf8')
  const server = readFileSync(join(SRC, 'server.ts'), 'utf8')

  test('"ปิดตอนนี้" calls the route that closes, and the status carries the connection', () => {
    expect(pageSrc).toContain("api('DELETE', `/api/channels/${el.dataset.id}/open`)")
    expect(server).toContain("api('DELETE', 'channels/:id/open'")
    expect(server).toMatch(/api\('GET', 'status'.*slash: slashStatus\(\)/)
  })

  test('nothing on the page or the server opens a room from the web', () => {
    expect(pageSrc).not.toContain("api('POST'")
    expect(pageSrc).not.toContain('start-listen')
    expect(server).not.toMatch(/api\('POST', 'channels\//)
    expect(server).not.toContain('openRoom(')
  })

  test('what the old way left behind is gone from the page', () => {
    for (const gone of ['c-mode', 'sim-', 'renderGroup', 'triggers', 'USE_CASES', '/active', '/quiet', 'ฟังทุกข้อความ']) expect(pageSrc).not.toContain(gone)
  })

  test('saving a room sends who may use it, and nothing else', () => {
    expect(pageSrc).toContain("api('PUT', `/api/channels/${el.dataset.id}`, { everyone, allowFrom })")
  })
})

describe('old commands in what people read', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : /\.(js|html)$/.test(n) ? [p] : []
  })
  const PUBLIC = resolve(import.meta.dir, '..', '..', 'settings-app', 'public')

  test('no page names /active, /quiet, the listen mode or wake-up words', () => {
    for (const file of walk(PUBLIC)) {
      const text = readFileSync(file, 'utf8')
      for (const gone of ['/active', '/quiet', 'โหมดฟัง', 'คำเรียกบอต', 'ฟังทุกข้อความ', 'mentionPatterns']) {
        if (text.includes(gone)) throw new Error(`${file} still says ${gone}`)
      }
    }
  })
})
