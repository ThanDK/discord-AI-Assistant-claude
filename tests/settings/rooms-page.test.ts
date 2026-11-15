// The rooms page and what the overview says about rooms and the connection for commands. The page keeps
// who may use a room and can close one; it never opens one: that is /on in the room.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { roomChecks, slashChecks, type Check } from '../../settings-app/web/src/app/core/i18n/checks'
import { NAV, timeLeft } from '../../settings-app/web/src/app/core/i18n/text'
import { ROOMS } from '../../settings-app/web/src/app/core/i18n/rooms'
import { listedRooms, otherRooms, roomRow } from '../../settings-app/web/src/app/features/channels/room-view'

const MIN = 60_000
const NOW = 1_800_000_000_000
const OWNER = '100000000000000001'
const room = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `room-${id}`, category: 'งาน', type: 0, missing: false, enabled: false, allowFrom: [], openUntil: null, openBy: null, draining: false, ...o }) as never
const ready = { gateway: { state: 'ready', reason: null, since: NOW - 5 * MIN, identifies: 1, ceiling: 100 }, commands: { registered: true, error: null } }
const said = (c: Check) => `${c.text} ${c.more ?? ''}`
const nameOf = (id: string) => (id === OWNER ? 'เจ้าของ' : id)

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
  const texts = (s: unknown, now = NOW) => slashChecks(s as never, now)

  test('connected and registered: nothing to say', () => expect(texts(ready)).toEqual([]))

  test('reconnecting for a moment is not worth saying; staying down is, with what still works', () => {
    const at = (ago: number) => ({ ...ready, gateway: { ...ready.gateway, state: 'connecting', since: NOW - ago } })
    expect(texts(at(MIN - 1))).toEqual([])
    const [w, ...rest] = texts(at(MIN + 1))
    expect(rest).toEqual([])
    expect(w.kind).toBe('warn')
    expect(said(w)).toContain('การเชื่อมต่อคำสั่งล่ม')
    expect(said(w)).toContain('ปิดตอนนี้')
    expect(said(w)).toContain('ปิดเองเมื่อครบเวลา')
  })

  test('stopped at the ceiling: danger, with the reason', () => {
    const [w] = texts({ ...ready, gateway: { ...ready.gateway, state: 'stopped', reason: 'เชื่อมต่อใหม่ครบเพดาน 100 ครั้งใน 24 ชั่วโมงแล้ว' } })
    expect(w.kind).toBe('danger')
    expect(said(w)).toContain('ครบเพดาน')
  })

  test('commands not registered: warned, with why', () => {
    const [w, ...rest] = texts({ ...ready, commands: { registered: false, error: 'ยังไม่มี clientId ของแอปใน Discord' } })
    expect(rest).toEqual([])
    expect(w.kind).toBe('warn')
    expect(said(w)).toContain('ยังไม่ถูกลงทะเบียน')
    expect(said(w)).toContain('clientId')
  })

  test('registering right after connecting is not a problem', () => {
    expect(texts({ ...ready, commands: { registered: null, error: null } })).toEqual([])
  })

  test('no token, safe mode, and a state nobody knows: each said, never read as fine', () => {
    const state = (s: string) => ({ gateway: { state: s, reason: null, since: NOW, identifies: 0, ceiling: 100 }, commands: { registered: null, error: null } })
    expect(said(texts(state('no-token'))[0])).toContain('setup-token.cmd')
    expect(texts(state('safe'))[0].kind).toBe('info')
    expect(said(texts(state('safe'))[0])).toContain('โหมดทดสอบ')
    expect(texts(state('something-new'))[0].kind).toBe('warn')
    expect(texts(undefined)[0].kind).toBe('warn')
  })
})

describe('what the overview says about rooms', () => {
  const list = (channels: never[]) => roomChecks(channels, NOW)

  test('a closed room with a list of people, or one not on the list: nothing to say', () => {
    expect(list([room('1', { enabled: true, allowFrom: [OWNER] }), room('2')])).toEqual([])
  })

  test('an open room: shown with its time and the button that closes it', () => {
    const [w, ...rest] = list([room('1', { enabled: true, allowFrom: [OWNER], openUntil: NOW + 45 * MIN })])
    expect(rest).toEqual([])
    expect(w.kind).toBe('info')
    expect(w.text).toContain('room-1')
    expect(w.text).toContain('เหลือ 45 นาที')
    expect(w.action).toMatchObject({ type: 'close-room', id: '1' })
  })

  test('open to everyone: danger', () => {
    const [w, ...rest] = list([room('1', { enabled: true, openUntil: NOW + MIN })])
    expect(rest).toEqual([])
    expect(w.kind).toBe('danger')
    expect(w.text).toContain('ทุกคน')
    expect(w.action?.type).toBe('close-room')
  })

  test('set for everyone but closed: a warning, with no button that closes', () => {
    const [w] = list([room('1', { enabled: true })])
    expect(w.kind).toBe('warn')
    expect(w.action).toMatchObject({ type: 'route', to: 'channels', query: { edit: '1' } })
  })

  test('a time that has passed is not open', () => {
    expect(list([room('1', { enabled: true, allowFrom: [OWNER], openUntil: NOW - 1 })])).toEqual([])
  })

  test('a room gone from Discord: said, with the way to the page that takes it off', () => {
    const [w] = list([room('1', { enabled: true, allowFrom: [OWNER], missing: true })])
    expect(w.kind).toBe('warn')
    expect(w.action).toMatchObject({ type: 'route', to: 'channels' })
  })
})

describe('the rooms page', () => {
  const row = (o: Record<string, unknown>) => roomRow(room('1', { enabled: true, ...o }), NOW, nameOf)

  test('an open room: who, time left and who opened it', () => {
    const r = row({ allowFrom: [OWNER], openUntil: NOW + 60 * MIN, openBy: OWNER })
    expect(r.open).toBe(true)
    expect(ROOMS.who(r.who)).toBe('ใช้ได้: เจ้าของ')
    expect(r.left).toBe('เหลือ 1 ชม.')
    expect(r.state).toContain('เปิดโดย เจ้าของ')
  })

  test('a closed room says how it opens', () => {
    const r = row({ allowFrom: [OWNER] })
    expect(r.open).toBe(false)
    expect(r.left).toBe('')
    expect(r.state).toBe('สั่ง /on ในห้องเพื่อเปิด')
  })

  test('a room that has just closed says a job in progress can still answer', () => {
    const r = row({ allowFrom: [OWNER], draining: true })
    expect(r.open).toBe(false)
    expect(r.state).toContain('งานที่ค้าง')
    expect(ROOMS.closing).toBe('กำลังปิด')
  })

  test('a time that has passed shows as closed', () => {
    expect(row({ allowFrom: [OWNER], openUntil: NOW - 1 }).open).toBe(false)
  })

  test('a room open to everyone says so', () => {
    expect(ROOMS.who(row({ openUntil: NOW + 60 * MIN }).who)).toBe('ใช้ได้: ทุกคนในห้อง')
  })

  test('a room not on the list can be added, not opened', () => {
    const channels = [room('2')]
    expect(listedRooms(channels, NOW, nameOf)).toEqual([])
    expect(otherRooms(channels)).toEqual([{ category: 'งาน', rooms: channels }])
    expect(otherRooms([room('3', { category: null })])[0].category).toBe(ROOMS.noCategory)
    expect(ROOMS.addRoom).toBe('เพิ่มห้องนี้')
    expect(ROOMS.none).toContain('ยังไม่มีห้องในรายการ')
  })

  test('a room gone from Discord says so', () => {
    expect(row({ allowFrom: [OWNER], missing: true }).state).toContain('ไม่มีใน Discord แล้ว')
  })

  test('the card explains all four commands, with the default time from the settings', () => {
    const commands = ROOMS.commands(45)
    // And /progress-record, typed as a message: people looked for it in Discord's menu (ADR-018 case 13).
    expect(commands.map(c => c.name)).toEqual(['/on', '/off', '/clear', '/status', '/help', '/progress-record'])
    expect(commands.at(-1)!.what).toContain('ไม่ได้อยู่ในเมนูคำสั่ง')
    const out = [...commands.map(c => c.what), ...ROOMS.commandsNotes].join(' ')
    expect(out).toContain('ปกติ 45 นาที')
    expect(out).toContain('1-480')
    expect(out).toContain('ไม่แตะข้อความที่ pin')
    expect(out).toContain('บอตไม่ลืม')
    expect(out).toContain('@mention ก็เรียกไม่ได้')
  })

  test('the lead says how rooms open', () => {
    expect(NAV.find(n => n.id === 'channels')!.lead).toContain('/on')
  })
})

describe('the page closes rooms and never opens one', () => {
  const SRC = resolve(import.meta.dir, '..', '..', 'settings-app')
  const CHANNELS = join(SRC, 'web', 'src', 'app', 'features', 'channels')
  const pageSrc = readFileSync(join(CHANNELS, 'channels-page.ts'), 'utf8')
  const dialogSrc = readFileSync(join(CHANNELS, 'room-dialog.ts'), 'utf8')
  // The server and the files it hands its routes to (docs/ADR-011).
  const server = ['server.ts', ...readdirSync(join(SRC, 'routes')).map(f => join('routes', f))].map(f => readFileSync(join(SRC, f), 'utf8')).join('\n')

  test('"ปิดตอนนี้" shows only on an open room, and calls the route that closes', () => {
    expect(pageSrc).toMatch(/@if \(r\.open\) \{ <button[^>]*\(click\)="close\(r\.c\.id\)">\{\{ t\.closeNow \}\}/)
    expect(pageSrc).toContain("this.api.send('DELETE', API.channelOpen(id)")
    expect(server).toContain("api('DELETE', 'channels/:id/open'")
    expect(server).toMatch(/api\('GET', 'status'.*slash: slashStatus\(\)/)
  })

  test('a room gone from Discord can only be taken off', () => {
    expect(pageSrc).toMatch(/@if \(r\.c\.missing\) \{\s*<button[^>]*\(click\)="remove\(r\.c\.id\)"/)
  })

  test('the connection for commands being down shows here too', () => {
    expect(pageSrc).toContain('slashChecks(this.s().slash')
  })

  test('nothing on the page or the server opens a room from the web', () => {
    for (const src of [pageSrc, dialogSrc]) {
      expect(src).not.toContain("send('POST'")
      expect(src).not.toContain('start-listen')
    }
    expect(server).not.toMatch(/api\('POST', 'channels\//)
    expect(server).not.toContain('openRoom(')
  })

  test('what the old way left behind is gone from the page', () => {
    for (const gone of ['c-mode', 'sim-', 'triggers', 'USE_CASES', '/active', '/quiet', 'ฟังทุกข้อความ']) {
      expect(pageSrc).not.toContain(gone)
      expect(dialogSrc).not.toContain(gone)
    }
  })

  test('saving a room sends who may use it, and nothing else', () => {
    expect(dialogSrc).toContain("this.api.send('PUT', API.channel(this.room.id), Ok, { everyone, allowFrom })")
  })
})

describe('old commands in what people read', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|html)$/.test(n) ? [p] : []
  })
  const PAGES = resolve(import.meta.dir, '..', '..', 'settings-app', 'web', 'src')

  test('no page names /active, /quiet, the listen mode or wake-up words', () => {
    for (const file of walk(PAGES)) {
      const text = readFileSync(file, 'utf8')
      for (const gone of ['/active', '/quiet', 'โหมดฟัง', 'คำเรียกบอต', 'ฟังทุกข้อความ', 'mentionPatterns']) {
        if (text.includes(gone)) throw new Error(`${file} still says ${gone}`)
      }
    }
  })
})
