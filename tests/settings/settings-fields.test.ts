// The settings the pages are built from, against the real GET /api/schema body (docs/ADR-002): which have a
// field, what the page's draft does with them, and the server rules the pages rely on. How the pieces of a
// page behave on made-up data is in web-settings.test.ts, and what the real app sends in web-contract.test.ts.
import { CONFIG, seed } from './setup'
import { liveOptions } from '../../settings-app/lib/settings/live-options'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { schemaInfo, applyChanges, riskGate, type Applied } from '../../settings-app/lib/settings/service'
import { LEAF, LEAVES, defaults } from '../../settings-app/lib/settings/leaves'
import { cutoffText } from '../../settings-app/lib/settings/cutoff'
import { broadRules, broadWhy } from '../../settings-app/lib/rules'
import { NAV, saveMessage } from '../../settings-app/web/src/app/core/i18n/text'
import { PEOPLE } from '../../settings-app/web/src/app/core/i18n/people'
import { GROUP_TEXT } from '../../settings-app/web/src/app/core/i18n/roles'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'
import { PAGE_OF_GROUP, leavesOf, widgetOf } from '../../settings-app/web/src/app/core/settings/schema'
import { userBody } from '../../settings-app/web/src/app/features/people/people-draft'

const info = () => JSON.parse(JSON.stringify(schemaInfo())) // what the page receives
const values = () => ({ values: defaults(), explicit: [] as string[], invalid: [] as { path: string; message: string }[], readOnly: false, version: 'v' })
function draft(extra: Partial<ReturnType<typeof values>> = {}) {
  const d = new SettingsDraft()
  d.setSchema(info())
  d.setValues({ ...values(), ...extra })
  return d
}

beforeEach(() => seed({ config: { owners: ['300861432600330240'] }, access: { dmPolicy: 'allowlist', allowFrom: [], groups: {}, pending: {} } }))

describe('every setting in the schema has a form', () => {
  test('the page finds exactly the server\'s settings', () => {
    expect(leavesOf(info()).map(l => l.path).sort()).toEqual(LEAVES.map(l => l.path).sort())
  })
  test('each one gets the right widget for its type', () => {
    const d = draft()
    const w = (p: string) => widgetOf(d.leaf(p)!)
    expect(w('bot.model')).toBe('choice')
    expect(w('bot.effort')).toBe('choice')
    expect(w('delivery.chunkMode')).toBe('seg')
    expect(w('notify.online')).toBe('toggle')
    expect(w('listen.defaultMinutes')).toBe('number')
    expect(w('delivery.ackReaction')).toBe('text')
    expect(w('remote.emails')).toBe('list')
    expect(w('director.workers')).toBe('records')
    expect(w('system.settingsPort')).toBe('locked')
    expect(w('workspace.profiles')).toBe('locked')
  })
  test('what a field shows changes nothing the risk gate asks', () => {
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
  test('a setting type the page does not know still has a form (JSON); a new group has no page until it gets one', () => {
    const i = info()
    i.jsonSchema.properties.future = { type: 'object', properties: { thing: { title: 'สิ่งใหม่', description: 'ทดสอบ', type: 'object', additionalProperties: {}, 'x-scope': 'app', 'x-restart': 'live', 'x-risk': 'low', 'x-group': 'future' } } }
    i.defaults.future = { thing: { a: 1 } }
    const d = new SettingsDraft()
    d.setSchema(i)
    d.setValues({ ...values(), values: { ...defaults(), future: { thing: { a: 1 } } } })
    expect(widgetOf(d.leaf('future.thing')!)).toBe('json')
    expect(d.groups().map(g => g.id)).toContain('future')
    expect(PAGE_OF_GROUP['future']).toBeUndefined()
  })
})

// ANKIDUN's decision (ADR-002, 2026-11-05): a field is on the page only when an owner decides it
// in normal use. Changing this list is a deliberate decision, not a side effect of a new setting.
// ADR-004 took the three fields of how to wake the bot away. ADR-015 (the creator, 2026-11-14) added the five of
// what a round reads of a game repository and how often it is pulled, and on the same day the effort of a
// round's worker (the creator reopened the guard for it: "ทาง ก (แก้ guard)").
const FIELDS = [
  'access.dmPolicy', 'access.requests', 'bot.advisor', 'bot.autoStartBot', 'bot.effort', 'bot.model', 'bot.permissionMode', 'bot.resumePolicy',
  'director.gameRepos', 'director.memoryRepo', 'director.progress.assetFiles', 'director.progress.assetViews', 'director.progress.dataFiles', 'director.progress.docFiles', 'director.progress.effort', 'director.progress.model', 'director.progress.pullMinutes', 'director.progress.roundsPerDay', 'director.progress.tools', 'director.progress.waitHours', 'director.workers', 'logs.debug', 'notify.offline', 'notify.online', 'notify.url',
  'remote.emails', 'remote.enabled',
]

describe('which settings have a field on the page', () => {
  const internal = LEAVES.filter(l => l.meta.internal)
  test('exactly the 27 agreed settings', () => {
    expect(LEAVES.filter(l => !l.meta.internal).map(l => l.path).sort()).toEqual(FIELDS)
    // 36 since 2026-11-15: the notice of each room and the posts of each forum, edited in the rooms card (ADR-018).
    expect(internal.length).toBe(36)
  })
  test('the group cards show those and nothing else', () => {
    const d = draft()
    expect(d.groups().flatMap(g => d.leavesIn(g.id).map(l => l.path)).sort()).toEqual(FIELDS)
    for (const g of ['security', 'system', 'listen', 'delivery', 'workspace']) expect(d.leavesIn(g)).toEqual([])
  })
  test('the draft still knows every internal setting: value, default and invalid notice', () => {
    const d = draft({ invalid: [{ path: 'listen.defaultMinutes', message: 'ผิด' }] })
    expect(d.leaves().length).toBe(LEAVES.length)
    for (const l of internal) expect(d.leaf(l.path)?.meta.internal).toBe(true)
    expect(d.value('security.sessionTtlDays')).toBe(7)
    expect(d.defaultOf('listen.defaultMinutes')).toBe(60)
    expect(d.invalidOf('listen.defaultMinutes')).toBe('ผิด')
  })
  test('an internal setting keeps its default, validation and API', () => {
    expect(defaults().system.statusCacheSec).toBe(8)
    expect(LEAF.get('listen.defaultMinutes')!.schema.safeParse(0).success).toBe(false)
    expect(applyChanges([{ path: 'listen.defaultMinutes', to: 9 }], { checkFrom: false, gate: true, local: true }).map(a => a.path)).toEqual(['listen.defaultMinutes'])
    expect(JSON.parse(readFileSync(CONFIG, 'utf8')).listen.defaultMinutes).toBe(9)
  })
  test('the model, effort and approval mode apply to the whole app (discord-bot.ps1 reads one value)', () => {
    for (const l of LEAVES.filter(x => x.path.startsWith('bot.'))) expect([l.path, l.meta.scope]).toEqual([l.path, 'app'])
  })
})

describe('the draft against the real save', () => {
  test('reset of a value already at its default and not in the file sends nothing', () => {
    const d = draft()
    d.reset('listen.defaultMinutes')
    expect(d.dirtyPaths()).toEqual([])
  })
  test('in a 409, not keeping the edit takes the saved value', () => {
    const d = draft()
    d.set('listen.defaultMinutes', 10)
    d.resolveConflicts([{ path: 'listen.defaultMinutes', current: 25 }])
    expect(d.dirtyPaths()).toEqual([])
    expect(d.value('listen.defaultMinutes')).toBe(25)
  })
  test('the draft\'s changes are what PATCH /api/settings applies (from-check, reset)', () => {
    writeFileSync(CONFIG, JSON.stringify({ owners: ['300861432600330240'], listen: { defaultMinutes: 9 } }))
    const d = draft({ values: { ...defaults(), listen: { ...defaults().listen, defaultMinutes: 9 } }, explicit: ['listen.defaultMinutes'] })
    d.reset('listen.defaultMinutes')
    d.set('notify.offline', false)
    const applied = applyChanges(d.changes() as never, { checkFrom: true, gate: true, local: true })
    expect(applied.map(a => a.path).sort()).toEqual(['listen.defaultMinutes', 'notify.offline'])
    const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'))
    expect(cfg.listen?.defaultMinutes).toBeUndefined()
    expect(cfg.notify.offline).toBe(false)
  })
})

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
    for (const n of NAV) expect([n.id, CODE.test(n.lead)]).toEqual([n.id, false])
    expect(CODE.test('ดูรายละเอียดที่ ADR-003')).toBe(true) // the check itself works
  })
  test('every page says what it does and when to come here', () => {
    for (const n of NAV) expect([n.id, THAI.test(n.lead)]).toEqual([n.id, true])
    for (const tab of ['บอตใช้เครื่องมือ', 'การแก้ไขในแอป', 'devlog ของแอป']) expect(NAV.find(n => n.id === 'logs')!.lead).toContain(tab)
  })
  test('each thinking level says what it suits', () => {
    // ADR-021: the levels are Claude Code's; the words for the ones it names today are the app's (lib/settings/effort-words.ts).
    for (const o of Object.values(liveOptions(LEAF.get('bot.effort')!)!.options)) expect(o.help).toMatch(THAI)
    for (const o of Object.values(liveOptions(LEAF.get('director.progress.effort')!)!.options)) expect(o.help).toMatch(THAI)
  })
  test('no field or notice points at something that is gone', () => {
    const GONE = /ค่าด้านล่าง|เวลาด้านล่าง|ค่าที่ตั้งไว้|ต้องเปิด hook|หน้าระบบ|หน้า ระบบ/
    for (const l of LEAVES) expect([l.path, GONE.test(`${l.meta.title} ${l.meta.description}`)]).toEqual([l.path, false])
  })
})

describe('dialogs that lost a field keep the values it held', () => {
  const people = (name: string) => readFileSync(join(import.meta.dir, '../../settings-app/web/src/app/features/people', name), 'utf8')

  test('saving a person sends their commands and topics back unchanged (PUT /api/users replaces both)', () => {
    const prev = { commands: ['chat', '/status'], topics: ['docs', 'art'] }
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
    for (const gone of ['u-cmds', 'u-cmd-default', 'u-topics', 'u-commands-field', 'roleDefaults', 'commandsPlanned']) expect(people('user-dialog.ts')).not.toContain(gone)
  })
})

describe('texts say what is enforced (R-22, D-4, D-7)', () => {
  // ADR-020 C3: /progress-record is built; what stops a Dev's round is the guard, without the git group. The
  // help said "not enabled yet", left over from a list of planned commands that is gone.
  test('roles are AI-followed instructions, and Dev\'s help names the group /progress-record needs', () => {
    expect(PEOPLE.roleHelp.dev).toContain('คุมด้วย AI')
    expect(PEOPLE.roleHelp.dev).toContain(`/progress-record ต้องมีหมวด "${GROUP_TEXT['git.projects'].label}"`)
    expect(PEOPLE.roleHelp.dev).not.toContain('ยังไม่เปิดใช้')
    expect(PEOPLE.roleHelp.viewer).toContain('คุมด้วย AI')
  })
  // The owner's word rule (2026-11-11): "guard" for the guard; "การ์ด" only for a box on a page.
  test('the people and role words call the guard "guard"', () => {
    const words = (f: string) => readFileSync(join(import.meta.dir, '../../settings-app/web/src/app/core/i18n', f), 'utf8')
    expect(words('people.ts')).not.toContain('การ์ด')
    expect(words('roles.ts')).not.toContain('การ์ด')
    expect(PEOPLE.rolesPage).toContain('guard')
  })
})
