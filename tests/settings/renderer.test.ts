// The page generated from the schema (S2, docs/ADR-002): the browser modules in
// settings-app/public/js are plain ES modules with no DOM work at import time, so their
// contract is tested here against the real GET /api/schema body.
import { CONFIG, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { schemaInfo, applyChanges, riskGate, type Applied } from '../../settings-app/lib/settings/service'
import { LEAF, LEAVES } from '../../settings-app/lib/settings/leaves'
import { cutoffText } from '../../settings-app/lib/settings/cutoff'
import { broadRules, broadWhy } from '../../settings-app/lib/rules'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { frag } from '../../settings-app/public/js/core/html.js'
import { badgesOf, groupsOf, leavesOf, widgetOf, WIDGETS } from '../../settings-app/public/js/forms/schema.js'
import { createStore } from '../../settings-app/public/js/forms/store.js'
import { renderField, renderGroup } from '../../settings-app/public/js/forms/render.js'
import { pageOfGroup, saveMessage } from '../../settings-app/public/js/forms/placement.js'
import { NAV, route } from '../../settings-app/public/js/core/state.js'

const info = () => JSON.parse(JSON.stringify(schemaInfo())) // what the page receives
const values = () => ({ values: defaults(), explicit: [], invalid: [], readOnly: false, version: 'v' })
function store(extra: Partial<ReturnType<typeof values>> = {}) {
  const s = createStore()
  s.setSchema(info())
  s.setValues({ ...values(), ...extra })
  return s
}
const field = (s: ReturnType<typeof createStore>, path: string, opts = {}) => frag(renderField(s, s.leaf(path)!, opts))
// A group with a field is placed when the menu has its page and that page's module renders the
// group's card or each of its fields.
const placed = (group: string, paths: string[]) => {
  const page = pageOfGroup(group)
  if (!NAV.some((n: any) => n.id === page)) return false
  const src = readFileSync(join(import.meta.dir, '../../settings-app/public/js/pages', `${page}.js`), 'utf8')
  return src.includes(`renderGroup(store, '${group}'`) || paths.every(p => src.includes(`store.leaf('${p}')`))
}

beforeEach(() => seed({ config: { owners: ['300861432600330240'] }, access: { dmPolicy: 'allowlist', allowFrom: [], groups: {}, pending: {} } }))

describe('every setting in the schema renders', () => {
  test('the page finds exactly the server\'s settings', () => {
    expect(leavesOf(info()).map((l: any) => l.path).sort()).toEqual(LEAVES.map(l => l.path).sort())
  })
  test('each one gets a known widget, the right one for its type', () => {
    const s = store()
    for (const l of s.leaves()) expect(WIDGETS).toContain(widgetOf(l))
    const w = (p: string) => widgetOf(s.leaf(p))
    expect(w('bot.model')).toBe('choice')
    expect(w('bot.effort')).toBe('choice')
    expect(w('delivery.chunkMode')).toBe('seg')
    expect(w('notify.online')).toBe('toggle')
    expect(w('listen.pollSeconds')).toBe('number')
    expect(w('delivery.ackReaction')).toBe('text')
    expect(w('triggers.keywords')).toBe('list')
    expect(w('triggers.custom')).toBe('regex-list')
    expect(w('system.settingsPort')).toBe('locked')
    expect(w('workspace.profiles')).toBe('locked')
  })
  test('each field has its wrapper, input and reset; locked ones are read-only with the reason', () => {
    const s = store()
    for (const l of s.leaves()) {
      const out = field(s, l.path)
      expect(out).toContain(`data-field-wrap="${l.path}"`)
      if (l.meta.locked) {
        expect(out).not.toContain(`data-field="${l.path}"`)
        expect(out).toContain(l.meta.locked)
        expect(out).not.toContain('field-reset')
      } else {
        expect(out).toMatch(new RegExp(`data-(field|path)="${l.path.replace(/\./g, '\\.')}"`))
        expect(out).toContain('data-action="field-reset"')
      }
    }
  })
  test('labels come from x-restart / x-risk and say only what the owner must do or will be asked', () => {
    const s = store()
    expect(field(s, 'bot.model')).toContain('มีผลหลังรีสตาร์ตบอต')
    expect(field(s, 'remote.enabled')).toContain('ต้องยืนยันก่อนบันทึก')
    expect(field(s, 'remote.enabled')).toContain('ที่อยู่สาธารณะเปลี่ยน')
    expect(field(s, 'system.settingsPort')).toContain('ล็อกไว้')
    expect(field(s, 'system.settingsPort')).toContain('แก้ได้เฉพาะบนคอม')
    expect(badgesOf({ restart: 'app', risk: 'low', scope: 'app' }).map(([t]: string[]) => t)).toEqual(['มีผลหลังเปิดแอปใหม่'])
    // A setting that applies at once and asks nothing has no labels at all, and no empty row.
    expect(badgesOf({ restart: 'live', risk: 'low', scope: 'app' })).toEqual([])
    expect(field(s, 'notify.online')).not.toContain('fbadges')
    for (const l of s.leaves()) for (const gone of ['ทั้งแอป', 'ต่อ workspace', 'มีผลทันที', 'เสี่ยงต่ำ', 'เสี่ยงปานกลาง']) expect(badgesOf(l.meta).map(([t]: string[]) => t)).not.toContain(gone)
  })
  test('the fields on the page carry 8 labels', () => {
    const s = store()
    expect(FIELDS.flatMap(p => badgesOf(s.leaf(p)!.meta).map(([t]: string[]) => `${p}: ${t}`))).toEqual([
      'bot.effort: มีผลหลังรีสตาร์ตบอต', 'bot.model: มีผลหลังรีสตาร์ตบอต', 'bot.permissionMode: มีผลหลังรีสตาร์ตบอต',
      'director.memoryRepo: ต้องยืนยันก่อนบันทึก',
      'remote.emails: ที่อยู่สาธารณะเปลี่ยน', 'remote.emails: ต้องยืนยันก่อนบันทึก',
      'remote.enabled: ที่อยู่สาธารณะเปลี่ยน', 'remote.enabled: ต้องยืนยันก่อนบันทึก',
    ])
  })
  test('hiding the labels changes nothing the risk gate asks', () => {
    const a = (path: string, to: unknown): Applied => ({ path, from: undefined, to, leaf: LEAF.get(path)! })
    for (const [path, to] of [['remote.enabled', true], ['remote.emails', ['a@b.co']], ['director.memoryRepo', 'o/r'], ['bot.model', 'fable'], ['logs.auditRetentionDays', 7]] as const) {
      expect(() => riskGate([a(path, to)], { gate: true, local: true })).toThrow()
      expect(() => riskGate([a(path, to)], { gate: true, local: true, confirm: [path] })).not.toThrow()
    }
    // logs.debug on: only from this PC, asked first, whatever the field shows.
    expect(() => riskGate([{ ...a('logs.debug', true), from: false }], { gate: true, local: false, confirm: ['logs.debug'] })).toThrow()
    expect(() => riskGate([{ ...a('logs.debug', true), from: false }], { gate: true, local: true })).toThrow()
    expect(() => riskGate([{ ...a('logs.debug', true), from: false }], { gate: true, local: true, confirm: ['logs.debug'] })).not.toThrow()
    expect(() => riskGate([{ ...a('logs.debug', false), from: true }], { gate: true, local: false })).not.toThrow()
  })
  test('a value from Discord or a file is escaped, never markup', () => {
    const s = store()
    s.set('delivery.ackReaction', '"><script>x</script>')
    const out = field(s, 'delivery.ackReaction')
    expect(out).not.toContain('<script>')
    expect(out).toContain('&lt;script&gt;')
  })
  test('a setting type the page does not know still renders (JSON); a new group has no page until it gets one', () => {
    const i = info()
    i.jsonSchema.properties.future = { type: 'object', properties: { thing: { title: 'สิ่งใหม่', description: 'ทดสอบ', type: 'object', additionalProperties: {}, 'x-scope': 'app', 'x-restart': 'live', 'x-risk': 'low', 'x-group': 'future' } } }
    i.defaults.future = { thing: { a: 1 } }
    const s = createStore()
    s.setSchema(i)
    s.setValues({ ...values(), values: { ...defaults(), future: { thing: { a: 1 } } } })
    expect(widgetOf(s.leaf('future.thing'))).toBe('json')
    expect(field(s, 'future.thing')).toContain('<textarea')
    expect(groupsOf(i, s.leaves()).map((g: any) => g.id)).toContain('future')
    expect(pageOfGroup('future')).toBeUndefined()
    expect(placed('future', [])).toBe(false)
  })
  test('every group with a field has a page in the menu, and that page really shows it', () => {
    const withField = new Map<string, string[]>()
    for (const l of leavesOf(info()) as any[]) if (!l.meta.internal) withField.set(l.group, [...(withField.get(l.group) ?? []), l.path])
    expect(withField.size).toBeGreaterThan(0)
    for (const [group, paths] of withField) expect([group, placed(group, paths)]).toEqual([group, true])
  })
  test('the address of a page that is gone opens the overview', () => {
    const at = (hash: string) => { (globalThis as any).location = { hash }; return route() }
    for (const gone of ['#/system', '#/activity', '#/mcp', '#/account']) expect(at(gone)).toBe('overview')
    expect(at('#/bot')).toBe('bot')
    delete (globalThis as any).location
  })
  test('the menu is exactly the 11 agreed pages, each with its module, and the removed ones are gone', () => {
    const MENU = ['overview', 'bot', 'workspaces', 'usage', 'people', 'channels', 'permissions', 'access', 'logs', 'director', 'workers']
    expect(NAV.map((n: any) => n.id)).toEqual(MENU)
    const pages = join(import.meta.dir, '../../settings-app/public/js/pages')
    for (const id of MENU) expect([id, existsSync(join(pages, `${id}.js`))]).toEqual([id, true])
    for (const id of ['system', 'activity', 'mcp', 'account']) expect([id, existsSync(join(pages, `${id}.js`))]).toEqual([id, false])
    const main = readFileSync(join(pages, '..', 'main.js'), 'utf8')
    expect(main.match(/const PAGES = \{ ([^}]+) \}/)![1].split(', ').sort()).toEqual([...MENU].sort())
  })
  test('a group card holds its fields; a disabled reason shows under the field', () => {
    const s = store()
    const out = frag(renderGroup(s, 'remote', { disabled: { 'remote.emails': 'แก้ตอนนี้ไม่ได้' } }))
    for (const p of ['remote.enabled', 'remote.emails']) expect(out).toContain(`data-field-wrap="${p}"`)
    expect(out).toContain('แก้ตอนนี้ไม่ได้')
    expect(out).toContain('data-disabled=')
  })
  test('a value the file holds that failed validation is shown on its field', () => {
    const s = store({ invalid: [{ path: 'triggers.custom', message: 'regex ไม่ถูกต้อง: ..' }] })
    expect(field(s, 'triggers.custom')).toContain('ค่าในไฟล์ไม่ถูกต้อง')
  })
})

// ANKIDUN's decision (ADR-002, 2026-11-05): a field is on the page only when an owner decides it
// in normal use. Changing this list is a deliberate decision, not a side effect of a new setting.
const FIELDS = [
  'access.dmPolicy', 'bot.autoStartBot', 'bot.effort', 'bot.model', 'bot.permissionMode', 'bot.resumePolicy',
  'director.memoryRepo', 'director.workers', 'logs.debug', 'notify.offline', 'notify.online', 'notify.url',
  'remote.emails', 'remote.enabled', 'triggers.bang', 'triggers.keywords', 'triggers.slash',
]

describe('which settings have a field on the page', () => {
  const internal = LEAVES.filter(l => l.meta.internal)
  test('exactly the 17 agreed settings', () => {
    expect(LEAVES.filter(l => !l.meta.internal).map(l => l.path).sort()).toEqual(FIELDS)
    expect(internal.length).toBe(34)
  })
  test('the group cards show those and nothing else', () => {
    const s = store()
    expect(s.groups().flatMap((g: any) => s.leavesIn(g.id).map((l: any) => l.path)).sort()).toEqual(FIELDS)
    expect(frag(renderGroup(s, 'remote'))).not.toContain('remote.oauthBaseUrl')
    for (const g of ['security', 'system', 'listen', 'delivery', 'workspace']) expect(frag(renderGroup(s, g))).toBe('')
  })
  test('the page store still knows every internal setting: value, default and invalid notice', () => {
    const s = store({ invalid: [{ path: 'listen.pollSeconds', message: 'ผิด' }] })
    expect(s.leaves().length).toBe(LEAVES.length)
    for (const l of internal) expect(s.leaf(l.path)?.meta.internal).toBe(true)
    expect(s.value('security.sessionTtlDays')).toBe(7)
    expect(s.defaultOf('listen.pollSeconds')).toBe(3)
    expect(s.invalidOf('listen.pollSeconds')).toBe('ผิด')
  })
  test('an internal setting keeps its default, validation and API', () => {
    expect(defaults().system.statusCacheSec).toBe(8)
    expect(LEAF.get('listen.pollSeconds')!.schema.safeParse(1).success).toBe(false)
    expect(applyChanges([{ path: 'listen.pollSeconds', to: 9 }], { checkFrom: false, gate: true, local: true }).map(a => a.path)).toEqual(['listen.pollSeconds'])
    expect(JSON.parse(readFileSync(CONFIG, 'utf8')).listen.pollSeconds).toBe(9)
  })
  test('the model, effort and approval mode apply to the whole app (discord-bot.ps1 reads one value)', () => {
    for (const l of LEAVES.filter(x => x.path.startsWith('bot.'))) expect([l.path, l.meta.scope]).toEqual([l.path, 'app'])
  })
})

describe('the store: one draft, one save', () => {
  test('editing marks the field dirty; editing it back clears it', () => {
    const s = store()
    s.set('listen.pollSeconds', 10)
    expect(s.isDirty('listen.pollSeconds')).toBe(true)
    expect(field(s, 'listen.pollSeconds')).toContain('sfield w-number dirty')
    s.set('listen.pollSeconds', 3)
    expect(s.dirtyCount()).toBe(0)
  })
  test('changes carry from = the value shown and to; reset sends to: null', () => {
    const s = store({ values: { ...defaults(), listen: { ...defaults().listen, pollSeconds: 7 } }, explicit: ['listen.pollSeconds'] })
    s.set('notify.url', false)
    s.reset('listen.pollSeconds')
    expect(s.changes()).toEqual([
      { path: 'notify.url', from: true, to: false },
      { path: 'listen.pollSeconds', from: 7, to: null },
    ])
  })
  test('reset of a value already at its default and not in the file sends nothing', () => {
    const s = store()
    s.reset('listen.pollSeconds')
    expect(s.dirtyCount()).toBe(0)
  })
  test('locked settings and a read-only file ignore edits', () => {
    const s = store()
    s.set('system.settingsPort', 9999)
    expect(s.dirtyCount()).toBe(0)
    const r = store({ readOnly: true })
    r.set('listen.pollSeconds', 10)
    expect(r.dirtyCount()).toBe(0)
  })
  test('409: take the saved value or keep mine with the new from', () => {
    const s = store()
    s.set('listen.pollSeconds', 10)
    s.set('notify.url', false)
    s.resolveConflicts([{ path: 'listen.pollSeconds', current: 20 }, { path: 'notify.url', current: false }], new Set(['listen.pollSeconds']))
    expect(s.changes()).toEqual([{ path: 'listen.pollSeconds', from: 20, to: 10 }])
    s.resolveConflicts([{ path: 'listen.pollSeconds', current: 25 }])
    expect(s.dirtyCount()).toBe(0)
    expect(s.value('listen.pollSeconds')).toBe(25)
  })
  test('a fresh read drops edits that now equal what is saved', () => {
    const s = store()
    s.set('listen.pollSeconds', 10)
    s.setValues({ ...values(), values: { ...defaults(), listen: { ...defaults().listen, pollSeconds: 10 } } })
    expect(s.dirtyCount()).toBe(0)
  })
  test('the store\'s changes are what PATCH /api/settings applies (from-check, reset)', () => {
    writeConfigWith({ owners: ['300861432600330240'], listen: { pollSeconds: 9 } })
    const s = store({ values: { ...defaults(), listen: { ...defaults().listen, pollSeconds: 9 } }, explicit: ['listen.pollSeconds'] })
    s.reset('listen.pollSeconds')
    s.set('notify.offline', false)
    const applied = applyChanges(s.changes(), { checkFrom: true, gate: true, local: true })
    expect(applied.map(a => a.path).sort()).toEqual(['listen.pollSeconds', 'notify.offline'])
    const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'))
    expect(cfg.listen?.pollSeconds).toBeUndefined()
    expect(cfg.notify.offline).toBe(false)
  })
})

function writeConfigWith(c: unknown) { require('node:fs').writeFileSync(CONFIG, JSON.stringify(c)) }

describe('what a save tells the owner (R-44, R-45)', () => {
  const r = (restart: string[], effects = {}) => ({ applied: [{ path: 'bot.model' }], restart, effects })
  test('bot settings: restart only when the bot runs', () => {
    expect(saveMessage(r(['bot']), { running: true })).toContain('รีสตาร์ตบอตเพื่อให้มีผล')
    expect(saveMessage(r(['bot']), { running: false })).toContain('มีผลเมื่อเปิดบอตครั้งถัดไป')
  })
  test('a DM is promised only when the server says one will go', () => {
    expect(saveMessage(r(['tunnel'], { tunnel: 'starting', willNotify: true }))).toContain('ลิงก์จะส่งทาง DM')
    expect(saveMessage(r(['tunnel'], { tunnel: 'starting', willNotify: false }))).not.toContain('DM')
    expect(saveMessage({ applied: [{ path: 'remote.emails' }], restart: ['tunnel'], effects: { tunnel: null } }, { remoteEnabled: false })).toContain('จะใช้เมื่อเปิด')
  })
  test('nothing changed says so', () => expect(saveMessage({ applied: [], restart: [] })).toBe('ไม่มีค่าที่เปลี่ยน'))
})

describe('server rules the page relies on', () => {
  const cur = (enabled: boolean) => ({ ...defaults(), remote: { ...defaults().remote, enabled } }) as any
  const cf = { local: false, viaPublic: false, origin: 'https://x.trycloudflare.com' }
  const funnel = { local: false, viaPublic: true, origin: 'https://pc.tail1.ts.net' }
  const local = { local: true, viaPublic: false, origin: 'http://127.0.0.1:7878' }
  test('cut-off: only the door the request came through (R-12, D-3, D-12)', () => {
    expect(cutoffText(cf, cur(true), { path: 'remote.enabled', to: false })).toContain('Cloudflare')
    expect(cutoffText(funnel, cur(true), { path: 'remote.enabled', to: false })).toBeNull()
    expect(cutoffText(local, cur(true), { path: 'remote.enabled', to: false })).toBeNull()
    expect(cutoffText(cf, cur(true), { path: 'remote.emails', to: ['a@b.co'] })).toContain('Cloudflare')
    expect(cutoffText(cf, cur(false), { path: 'remote.emails', to: ['a@b.co'] })).toBeNull()
    expect(cutoffText(funnel, cur(true), { path: 'remote.oauthBaseUrl', to: '' })).toContain('Funnel')
    expect(cutoffText(funnel, cur(true), { path: 'remote.oauthBaseUrl', to: 'https://pc.tail1.ts.net' })).toBeNull()
    expect(cutoffText(local, cur(true), { path: 'remote.oauthBaseUrl', to: '' })).toBeNull()
  })
  test('a cut-off change needs confirmation even when the gate is otherwise off', () => {
    const a: Applied = { path: 'remote.oauthBaseUrl', from: 'https://pc.tail1.ts.net', to: '', leaf: LEAF.get('remote.oauthBaseUrl')! }
    let err: any
    try { riskGate([a], { gate: false, local: false, cutoff: x => cutoffText(funnel, cur(true), x) }) } catch (e) { err = e }
    expect(err?.status).toBe(428)
    expect(err.extra.confirm[0].text).toContain('Funnel')
    expect(() => riskGate([a], { gate: false, local: false, confirm: ['remote.oauthBaseUrl'], cutoff: x => cutoffText(funnel, cur(true), x) })).not.toThrow()
  })
  test('cost confirmation only when the cost goes up (D-14)', () => {
    const m = (from: string, to: string, path = 'bot.model'): Applied => ({ path, from, to, leaf: LEAF.get(path)! })
    expect(() => riskGate([m('sonnet', 'opus')], { gate: true, local: true })).toThrow()
    expect(() => riskGate([m('fable', 'opus')], { gate: true, local: true })).not.toThrow()
    expect(() => riskGate([m('max', 'xhigh', 'bot.effort')], { gate: true, local: true })).not.toThrow()
    expect(() => riskGate([m('high', 'xhigh', 'bot.effort')], { gate: true, local: true })).toThrow()
  })
  test('broad rules: arbitrary code in allow or ask (R-24, D-6)', () => {
    const table: [string, boolean][] = [
      ['Bash(npm test:*)', false], ['Bash(npm:*)', true], ['Bash(npx prettier:*)', true], ['Bash(git status:*)', false],
      ['Bash(git:*)', true], ['Bash(python:*)', true], ['Bash(python -c:*)', true], ['Bash(pip:*)', true], ['Bash(bun:*)', true],
      ['Bash', true], ['Bash(*)', true], ['Edit', true], ['Read(./docs/**)', false], ['WebFetch(domain:github.com)', false],
      ['WebFetch(domain:*)', true], ['mcp__blender__*', true], ['PowerShell(pwsh -c:*)', true], ['Bash(ls:*)', true], ['WebSearch', false],
    ]
    for (const [rule, broad] of table) expect([rule, !!broadWhy(rule)]).toEqual([rule, broad])
    expect(broadRules({ allow: ['Bash(git log:*)'], ask: ['Bash(npm:*)'] })).toEqual([{ rule: 'Bash(npm:*)', list: 'ask', why: expect.any(String) }])
  })
})

describe('what people read', () => {
  const CODE = /ADR-\d|ROADMAP|GAPS|HANDOFF|Stage \d|เฟส|\bS[1-9]\b|\bW[1-9]\b|\bC[1-9]\b|\bR-\d|\bD-\d|audit v/
  const THAI = /[฀-๿]/
  test('no internal document code in a setting\'s title, description, options or confirmation, a group or a page lead', () => {
    for (const l of LEAVES) {
      const m = l.meta
      const options = Object.values(m.options ?? {}).flatMap(o => [o.label, o.help, o.confirm])
      for (const t of [m.title, m.description, m.confirm, m.locked, ...options]) expect([l.path, CODE.test(t ?? '')]).toEqual([l.path, false])
    }
    for (const g of info().groups) expect([g.id, CODE.test(`${g.title} ${g.description}`)]).toEqual([g.id, false])
    for (const n of NAV as any[]) expect([n.id, CODE.test(n.lead)]).toEqual([n.id, false])
    expect(CODE.test('ดูรายละเอียดที่ ADR-003')).toBe(true) // the check itself works
  })
  test('every page opens with what it does and when to come here', () => {
    for (const n of NAV as any[]) expect([n.id, THAI.test(n.lead ?? '')]).toEqual([n.id, true])
    for (const tab of ['บอตใช้เครื่องมือ', 'การแก้ไขในแอป', 'devlog ของแอป']) expect((NAV as any[]).find(n => n.id === 'logs').lead).toContain(tab)
  })
  test('each thinking level says what it suits', () => {
    for (const o of Object.values(LEAF.get('bot.effort')!.meta.options!)) expect(o.help).toMatch(THAI)
  })
  test('no field or notice points at something that is gone', () => {
    const GONE = /ค่าด้านล่าง|เวลาด้านล่าง|ค่าที่ตั้งไว้|ต้องเปิด hook|หน้าระบบ|หน้า ระบบ/
    for (const l of LEAVES) expect([l.path, GONE.test(`${l.meta.title} ${l.meta.description}`)]).toEqual([l.path, false])
  })
})

describe('dialogs that lost a field keep the values it held', () => {
  const page = (name: string) => readFileSync(join(import.meta.dir, '../../settings-app/public/js/pages', `${name}.js`), 'utf8')

  test('saving a person sends their commands and topics back unchanged (PUT /api/users replaces both)', async () => {
    const { userBody } = await import('../../settings-app/public/js/pages/people.js')
    const prev = { id: '1', role: 'dev', dm: true, commands: ['chat', '/status'], topics: ['docs', 'art'] }
    expect(userBody(prev, 'dev', true)).toEqual({ role: 'dev', dm: true, commands: ['chat', '/status'], topics: ['docs', 'art'] })
    expect(userBody(prev, 'viewer', false)).toEqual({ role: 'viewer', dm: false, commands: ['chat', '/status'], topics: ['docs', 'art'] })
    expect(userBody({ commands: [], topics: [] }, 'dev', false)).toEqual({ role: 'dev', dm: false, commands: [], topics: [] })
    expect(userBody({ commands: null, topics: ['docs'] }, 'dev', false)).toEqual({ role: 'dev', dm: false, commands: null, topics: ['docs'] })
    // The server's own rules: an owner has no command list and is always on the DM list.
    expect(userBody(prev, 'owner', false)).toEqual({ role: 'owner', dm: true, commands: null, topics: ['docs', 'art'] })
    // Someone new starts with the role's defaults.
    expect(userBody(undefined, 'dev', false)).toEqual({ role: 'dev', dm: false, commands: null, topics: [] })
  })

  test('the person dialog reads no field that is gone', () => {
    for (const gone of ['u-cmds', 'u-cmd-default', 'u-topics', 'u-commands-field', 'roleDefaults', 'commandsPlanned']) expect(page('people')).not.toContain(gone)
  })

  test('saving a room sends no listen times, so the server keeps the room\'s own', () => {
    for (const gone of ['c-active-default', 'c-active-max', 'activeDefault, activeMax']) expect(page('channels')).not.toContain(gone)
    expect(page('channels')).toContain('{ everyone, allowFrom, mode }')
    expect(page('channels')).toContain('/active')
  })
})

describe('texts say what is enforced (R-22, D-4, D-7)', () => {
  test('roles are AI-followed instructions, team commands are marked as not built', async () => {
    const { ROLE_DESC } = await import('../../settings-app/public/js/pages/people.js')
    expect(ROLE_DESC.dev).toContain('คุมด้วย AI')
    expect(ROLE_DESC.dev).toContain('ยังไม่เปิดใช้')
    expect(ROLE_DESC.viewer).toContain('คุมด้วย AI')
    expect(LEAF.get('triggers.slash')!.meta.description).toContain('ยังไม่เปิดใช้')
  })
  test('the simulator says the bot is woken too when /active also matches a trigger', async () => {
    const { app } = await import('../../settings-app/public/js/core/state.js')
    const { decide } = await import('../../settings-app/public/js/pages/channels.js')
    const owner = '300861432600330240'
    const c = { id: '1', mode: 'activatable', allowFrom: [owner], activeDefault: 15, activeMax: 120, activeUntil: null }
    app.S = { dmPolicy: 'allowlist', owners: [owner], users: [], triggers: { patterns: ['^\\s*/\\S'] } }
    expect(decide(c, owner, '/active 30', false, false)[0]).toBe('both')
    app.S.triggers.patterns = []
    expect(decide(c, owner, '/active 30', false, false)[0]).toBe('app')
    expect(decide(c, 'stranger', 'hello', true, false)[0]).toBe('no')
  })
})
