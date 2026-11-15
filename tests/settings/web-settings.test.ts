// What the pages do to their data, with no Angular and no browser. A form's logic lives in plain files so
// it can be held to these (settings-app/web/CLAUDE.md).
import { describe, expect, test } from 'bun:test'
import { accountWarning, allChecks, roomChecks, settingsChecks, slashChecks } from '../../settings-app/web/src/app/core/i18n/checks'
import { ago, saveMessage, timeLeft, toolName } from '../../settings-app/web/src/app/core/i18n/text'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'
import { addListItem, addRecord, changeNotes, getAt, leavesOf, optionsOf, rangeText, recordRows, setAt, show, widgetOf } from '../../settings-app/web/src/app/core/settings/schema'
import type { Leaf } from '../../settings-app/web/src/app/core/settings/schema'
import { details, devlogRow } from '../../settings-app/web/src/app/features/log-pages/devlog'
import { baseRole, dmAfterRole, isCustomRole, sortUsers, userBody, validUserId } from '../../settings-app/web/src/app/features/people/people-draft'
import { draftOf, sameDraft, withRule, withoutRule } from '../../settings-app/web/src/app/features/permissions/permission-draft'
import { chartModel, compact, niceTop, usd } from '../../settings-app/web/src/app/features/usage/usage-chart'
import { opView, workspaceRow } from '../../settings-app/web/src/app/features/workspaces/workspace-view'

const SCHEMA = {
  jsonSchema: {
    properties: {
      bot: {
        type: 'object', properties: {
          model: { type: 'string', enum: ['a', 'b'], title: 'โมเดล', 'x-restart': 'bot', 'x-risk': 'high', 'x-options': { a: { label: 'เอ', help: 'ช่วย' }, b: { label: 'บี' } } },
          on: { type: 'boolean', title: 'เปิด' },
          hidden: { type: 'string', title: 'ซ่อน', 'x-internal': true },
          stuck: { type: 'string', title: 'ล็อก', 'x-locked': 'เพราะ' },
        },
      },
      notify: { type: 'object', properties: { names: { type: 'array', items: { type: 'string', minLength: 3 }, maxItems: 2, title: 'ชื่อ' } } },
      plain: { type: 'integer', minimum: 1, maximum: 9, 'x-unit': 'นาที', title: 'เลข' },
      odd: { type: 'object', title: 'แปลก' },
    },
  },
  defaults: { bot: { model: 'a', on: false, hidden: '', stuck: 'x' }, notify: { names: [] }, plain: 5, odd: {} },
  groups: [{ id: 'bot', title: 'บอต' }],
}
const VALUES = () => ({ values: { bot: { model: 'a', on: false, hidden: '', stuck: 'x' }, notify: { names: [] }, plain: 5, odd: {} }, explicit: ['bot.model'], invalid: [], readOnly: false })
function draft() {
  const d = new SettingsDraft()
  d.setSchema(SCHEMA)
  d.setValues(VALUES())
  return d
}

describe('reading the schema', () => {
  const leaves = leavesOf(SCHEMA)
  const leaf = (p: string) => leaves.find(l => l.path === p) as Leaf
  test('sections are walked and every other node is a setting', () => {
    expect(leaves.map(l => l.path)).toEqual(['bot.model', 'bot.on', 'bot.hidden', 'bot.stuck', 'notify.names', 'plain', 'odd'])
  })
  test('each kind gets its widget, and a node nobody knows still renders', () => {
    expect(widgetOf(leaf('bot.model'))).toBe('choice')
    expect(widgetOf(leaf('bot.on'))).toBe('toggle')
    expect(widgetOf(leaf('bot.stuck'))).toBe('locked')
    expect(widgetOf(leaf('notify.names'))).toBe('list')
    expect(widgetOf(leaf('plain'))).toBe('number')
    expect(widgetOf(leaf('odd'))).toBe('json')
  })
  test('choices without help are a row of buttons', () => {
    expect(widgetOf({ node: { enum: ['x', 'y'] }, meta: { title: '', description: '' } })).toBe('seg')
  })
  test('a value reads as the owner would say it', () => {
    expect(show(true)).toBe('เปิด')
    expect(show(undefined)).toBe('(ไม่ได้ตั้ง)')
    expect(show('a', leaf('bot.model'))).toBe('เอ')
    expect(show(5, leaf('plain'))).toBe('5 นาที')
    expect(show([])).toBe('(ว่าง)')
  })
  test('what a change will ask shows only then, and critical only away from this PC', () => {
    expect(changeNotes(leaf('bot.model').meta, true).map(n => n.text)).toEqual(['มีผลหลังรีสตาร์ตบอต', 'ต้องยืนยันก่อนบันทึก'])
    expect(changeNotes({ title: '', description: '', risk: 'critical' }, true)).toEqual([])
    expect(changeNotes({ title: '', description: '', risk: 'critical' }, false).map(n => n.text)).toEqual(['แก้ได้เฉพาะบนคอม'])
  })
  test('a choice carries its label and help, and falls back to its id', () => {
    expect(optionsOf(leaf('bot.model'))).toEqual([{ id: 'a', label: 'เอ', help: 'ช่วย', cost: undefined, risky: false }, { id: 'b', label: 'บี', help: undefined, cost: undefined, risky: false }])
    expect(optionsOf({ node: { enum: ['z'] }, meta: { title: '', description: '' } })[0].label).toBe('z')
    expect(optionsOf({ node: { enum: ['z'] }, meta: { title: '', description: '', options: { z: { risk: 'high' } } } })[0].risky).toBe(true)
  })
  // docs/ADR-019: the round's "as the bot" showed a fixed 3x whatever the bot's model was. An option can take
  // its cost from the value another setting holds now.
  test('a choice can cost what another setting costs now', () => {
    const round = { node: { enum: ['inherit', 'sonnet'] }, meta: { title: '', description: '', options: { inherit: { costFrom: 'bot.model' }, sonnet: { cost: 1 } } } }
    const bot = { meta: { title: '', description: '', options: { haiku: { cost: 0.05 }, fable: { cost: 4 } } } }
    const when = (value: unknown) => optionsOf(round, path => (path === 'bot.model' ? { leaf: bot, value } : undefined)).map(o => o.cost)
    expect(when('fable')).toEqual([4, 1])
    expect(when('haiku')).toEqual([0.05, 1])
    // A value with no cost of its own, or no other setting to ask: no number is shown, never a made-up one.
    expect(when('unknown')).toEqual([undefined, 1])
    expect(optionsOf(round).map(o => o.cost)).toEqual([undefined, 1])
  })
  test('a number states its limits', () => {
    expect(rangeText(1, 9, leaf('plain').meta)).toBe('1–9 นาที')
    expect(rangeText(undefined, undefined, leaf('plain').meta)).toBe('')
    expect(rangeText(1, undefined, { title: '', description: '', tightenOnly: true })).toContain('เข้มขึ้น')
  })
  test('a path never reaches an object\'s own machinery', () => {
    expect(getAt({}, 'constructor')).toBeUndefined()
    expect(getAt({ a: { b: 1 } }, 'a.b')).toBe(1)
    expect(() => setAt({}, '__proto__.x', 1)).toThrow()
    const o = {}
    setAt(o, 'a.b', 2)
    expect(o).toEqual({ a: { b: 2 } })
  })
})

describe('the list and records widgets', () => {
  const list = leavesOf(SCHEMA).find(l => l.path === 'notify.names') as Leaf
  test('a list refuses a blank, a repeat and a word too short', () => {
    expect(addListItem(list, [], '   ')).toBeNull()
    expect(addListItem(list, ['abc'], ' abc ')).toEqual({ duplicate: true })
    expect(addListItem(list, [], 'ab')).toEqual({ error: expect.stringContaining('อย่างน้อย 3') })
    expect(addListItem(list, ['abc'], 'def')).toEqual({ value: ['abc', 'def'] })
  })
  const records = {
    path: 'w', group: 'w', meta: { title: 'w', description: '' },
    node: { propertyNames: { title: 'รหัส', pattern: '^[a-z]+$' }, additionalProperties: { required: ['label'], properties: { label: { title: 'ชื่อ' }, github: { title: 'GitHub', pattern: '^[a-z]+$' } } } },
  } as Leaf
  test('a record needs a good key and its required fields', () => {
    expect(addRecord(records, {}, '', {})).toEqual({ error: expect.stringContaining('รหัส') })
    expect(addRecord(records, {}, 'A1', { label: 'x' })).toEqual({ error: expect.stringContaining('ใช้ไม่ได้') })
    expect(addRecord(records, { a: {} }, 'a', { label: 'x' })).toEqual({ error: expect.stringContaining('อยู่แล้ว') })
    expect(addRecord(records, {}, 'a', {})).toEqual({ error: expect.stringContaining('ชื่อ') })
    expect(addRecord(records, {}, 'a', { label: 'x', github: 'BAD!' })).toEqual({ error: expect.stringContaining('ใช้ไม่ได้') })
  })
  test('a good record joins the others, without blank fields', () => {
    expect(addRecord(records, { b: { label: 'y' } }, ' a ', { label: ' x ', github: '' })).toEqual({ value: { b: { label: 'y' }, a: { label: 'x' } } })
  })
  test('rows only come from a plain object', () => {
    expect(recordRows(null)).toEqual([])
    expect(recordRows([1])).toEqual([])
    expect(recordRows({ a: { x: 1 } })).toEqual([['a', { x: 1 }]])
  })
})

describe('the edits a page holds', () => {
  test('an edit keeps the value it began from, and going back removes it', () => {
    const d = draft()
    d.set('bot.model', 'b')
    expect(d.isDirty('bot.model')).toBe(true)
    expect(d.changes()).toEqual([{ path: 'bot.model', from: 'a', to: 'b' }])
    d.set('bot.model', 'a')
    expect(d.dirtyPaths()).toEqual([])
  })
  test('a reset is sent as null, so the key leaves the file', () => {
    const d = draft()
    d.setValues({ ...VALUES(), values: { ...VALUES().values, plain: 7 }, explicit: ['plain'] })
    d.reset('plain')
    expect(d.value('plain')).toBe(5)
    expect(d.changes()).toEqual([{ path: 'plain', from: 7, to: null }])
  })
  test('a locked field and a read-only file take no edits', () => {
    const d = draft()
    d.set('bot.stuck', 'y')
    expect(d.dirtyPaths()).toEqual([])
    d.setValues({ ...VALUES(), readOnly: true })
    d.set('plain', 6)
    expect(d.dirtyPaths()).toEqual([])
  })
  test('a value someone saved meanwhile is noticed, and the edit still says where it began', () => {
    const d = draft()
    d.set('bot.model', 'b')
    d.setValues({ ...VALUES(), values: { ...VALUES().values, plain: 8 } })
    expect(d.savedMeanwhile('bot.model')).toBe(false)
    d.setValues({ ...VALUES(), values: { ...VALUES().values, bot: { ...VALUES().values.bot, model: 'c' } } })
    expect(d.savedMeanwhile('bot.model')).toBe(true)
    expect(d.changes()[0].from).toBe('a')
  })
  test('an edit that now equals what is saved goes away', () => {
    const d = draft()
    d.set('bot.model', 'b')
    d.setValues({ ...VALUES(), values: { ...VALUES().values, bot: { ...VALUES().values.bot, model: 'b' } } })
    expect(d.dirtyPaths()).toEqual([])
  })
  test('in a conflict the owner keeps their edit or takes the saved value', () => {
    const d = draft()
    d.set('bot.model', 'b')
    d.set('plain', 6)
    d.resolveConflicts([{ path: 'bot.model', current: 'c' }, { path: 'plain', current: 7 }], new Set(['bot.model']))
    expect(d.changes()).toEqual([{ path: 'bot.model', from: 'c', to: 'b' }])
    expect(d.value('plain')).toBe(7)
  })
  test('the error of a save sits under its field until the field changes', () => {
    const d = draft()
    d.setErrors([{ path: 'plain', message: 'ผิด' }, { path: 'nowhere', message: 'ไม่มี' }])
    expect(d.errorOf('plain')).toBe('ผิด')
    d.set('plain', 6)
    expect(d.errorOf('plain')).toBeNull()
  })
  test('a field\'s card shows no internal setting, but the checks still see it', () => {
    const d = draft()
    expect(d.leavesIn('bot').map(l => l.path)).toEqual(['bot.model', 'bot.on', 'bot.stuck'])
    expect(d.leaves().map(l => l.path)).toContain('bot.hidden')
  })
  test('a value in the file that failed can still be reset', () => {
    const d = draft()
    expect(d.canReset('plain')).toBe(false)
    d.setValues({ ...VALUES(), invalid: [{ path: 'plain', message: 'เสีย' }] })
    expect(d.canReset('plain')).toBe(true)
    expect(d.invalidOf('plain')).toBe('เสีย')
  })
})

describe('what the overview says', () => {
  const NOW = 1_000_000_000
  const room = (over: object) => ({ id: '1', name: 'r', enabled: true, allowFrom: ['u'], ...over }) as never
  const state = (over: object = {}) => ({
    me: {}, status: {}, pending: [], dmPolicy: 'allowlist', users: [], channels: [], owners: ['a', 'b'], lockdown: { x: true }, permissions: { broad: [] },
    config: { permissionMode: 'manual', model: 'sonnet', effort: 'medium' }, remote: { enabled: false }, workspaces: { active: 'c', profiles: { c: { valid: true } } }, slash: { gateway: { state: 'ready' } }, ...over,
  }) as never
  test('a connection state nobody knows is said, never read as fine', () => {
    expect(slashChecks(null)[0].kind).toBe('warn')
    expect(slashChecks({ gateway: { state: 'ready' } })).toEqual([])
    expect(slashChecks({ gateway: { state: 'stopped', reason: 'x' } })[0].kind).toBe('danger')
    expect(slashChecks({ gateway: { state: 'ready' }, commands: { registered: null } })).toEqual([])
    expect(slashChecks({ gateway: { state: 'ready' }, commands: { registered: false } })).toHaveLength(1)
  })
  test('a short drop of the connection says nothing', () => {
    expect(slashChecks({ gateway: { state: 'connecting', since: NOW - 1000 } }, NOW)).toEqual([])
    expect(slashChecks({ gateway: { state: 'connecting', since: NOW - 120_000 } }, NOW)).toHaveLength(1)
  })
  test('a room open to everyone is the loudest, and each open room can be closed', () => {
    const [open] = roomChecks([room({ openUntil: NOW + 600_000, allowFrom: [] })], NOW)
    expect(open.kind).toBe('danger')
    expect(open.action).toEqual({ type: 'close-room', id: '1', label: 'ปิดตอนนี้' })
    expect(roomChecks([room({ openUntil: NOW + 600_000 })], NOW)[0].kind).toBe('info')
    expect(roomChecks([room({ allowFrom: [] })], NOW)[0].kind).toBe('warn')
    expect(roomChecks([room({ missing: true })], NOW)[0].text).toContain('ไม่มีในเซิร์ฟเวอร์')
    expect(roomChecks([room({ enabled: false, allowFrom: [] })], NOW)).toEqual([])
  })
  test('an account that could not be checked is said as such', () => {
    expect(accountWarning(null, 'เสีย')?.more).toContain('เสีย')
    expect(accountWarning({ installed: false })?.kind).toBe('warn')
    expect(accountWarning({ installed: true, readable: true, loggedIn: true, subscription: false })?.kind).toBe('danger')
    expect(accountWarning({ installed: true, readable: true, loggedIn: true, subscription: true })).toBeNull()
  })
  test('what needs doing comes first, in the order written', () => {
    const list = allChecks(state({ owners: ['a'], pending: [{}] }), 'off', null, null, NOW)
    expect(list.map(c => c.kind)).toEqual(['danger', 'warn', 'info'])
    expect(list[0].action).toEqual({ type: 'bot-start', label: 'เปิดบอต' })
  })
  test('nothing to say on a healthy bot', () => {
    expect(allChecks(state(), 'on', null, null, NOW)).toEqual([])
  })
  test('someone who is no owner with DM can press Allow, unless the mode never asks', () => {
    const users = [{ id: '9', dm: true, owner: false }]
    expect(allChecks(state({ users }), 'on', null, null, NOW)[0].kind).toBe('danger')
    expect(allChecks(state({ users, config: { permissionMode: 'dontAsk', model: 'sonnet', effort: 'medium' } }), 'on', null, null, NOW)).toEqual([])
  })
  test('an internal setting that was changed is said, but a role is not', () => {
    const d = new SettingsDraft()
    d.setSchema({ jsonSchema: { properties: { a: { type: 'string', 'x-internal': true, title: 'เอ' }, roles: { type: 'object', 'x-internal': true, 'x-scope': 'x', title: 'บท', 'x-group': 'roles' } } }, defaults: { a: '', roles: {} }, groups: [] })
    d.setValues({ values: { a: 'x', roles: { y: 1 } } })
    const checks = settingsChecks(d)
    expect(checks).toHaveLength(1)
    expect(checks[0].more).toContain('เอ')
  })
})

describe('words made from what happened', () => {
  test('a save promises only what will happen', () => {
    expect(saveMessage({ applied: [] })).toBe('ไม่มีค่าที่เปลี่ยน')
    expect(saveMessage({ applied: [{ path: 'x' }], restart: ['bot'] }, { running: true })).toContain('รีสตาร์ตบอต')
    expect(saveMessage({ applied: [{ path: 'x' }], restart: ['bot'] }, { running: false })).toContain('เปิดบอตครั้งถัดไป')
    expect(saveMessage({ applied: [{ path: 'x' }], restart: ['live'] })).toContain('มีผลทันที')
    expect(saveMessage({ applied: [{ path: 'x' }], effects: { tunnel: 'starting', willNotify: true } })).toContain('DM')
    expect(saveMessage({ applied: [{ path: 'x' }], effects: { tunnel: 'starting', willNotify: false } })).not.toContain('DM')
  })
  test('a room is never down to 0 minutes while it is open', () => {
    expect(timeLeft(30_000, 0)).toBe('เหลือไม่ถึง 1 นาที')
    expect(timeLeft(90_000, 0)).toBe('เหลือ 2 นาที')
    expect(timeLeft(3_660_000, 0)).toBe('เหลือ 1 ชม. 1 นาที')
  })
  test('times and tool names read plainly', () => {
    expect(ago(0, 10_000)).toBe('เมื่อสักครู่')
    expect(ago(0, 600_000)).toBe('10 นาทีที่แล้ว')
    expect(toolName('mcp__plugin_discord_discord__reply')).toBe('discord · reply')
    expect(toolName('Read')).toBe('Read')
  })
})

describe('the usage chart', () => {
  const day = (d: string, money: number) => ({ day: d, usd: money, turns: 1, subagentTurns: 0, input: 1, output: 1, cacheRead: 0, cacheWrite: 0 })
  test('the scale ends on a round number that holds the maximum', () => {
    expect(niceTop(0)).toBe(1)
    expect(niceTop(0.3)).toBeCloseTo(0.5)
    expect(niceTop(2.2)).toBe(2.5)
    expect(niceTop(7)).toBe(10)
  })
  test('large numbers shorten, and small money keeps its digits', () => {
    expect(compact(1_234_567)).toBe('1.2M')
    expect(compact(12_345)).toBe('12K')
    expect(usd(0.1234)).toBe('$0.1234')
    expect(usd(12.3)).toBe('$12.30')
    expect(usd(0)).toBe('$0')
  })
  test('a day with no spending has no bar, and the last day always has its label', () => {
    const days = Array.from({ length: 30 }, (_, i) => day(`2026-10-${String(i + 1).padStart(2, '0')}`, i === 4 ? 0 : 1))
    const c = chartModel(days)
    expect(c.bars[4].height).toBe(0)
    expect(c.bars[5].height).toBe(100)
    expect(c.labels.filter(l => l.wide).length).toBeLessThanOrEqual(8)
    expect(c.labels.filter(l => l.narrow).length).toBeLessThanOrEqual(5)
    expect(c.labels.at(-1)).toMatchObject({ end: true, wide: true, narrow: true })
  })
  // The page draws boxes in per cent of the plot, so it fits a phone without shrinking its words.
  test('everything is a share of the plot, and a label never sits beside the last one', () => {
    for (const n of [7, 14, 30, 90]) {
      const c = chartModel(Array.from({ length: n }, (_, i) => day(`d${i}`, i + 1)))
      expect(c.ticks.length).toBe(3)
      expect(c.bars.every(b => b.height >= 0 && b.height <= 100)).toBe(true)
      expect(c.labels.every(l => l.at > 0 && l.at < 100)).toBe(true)
      for (const size of ['wide', 'narrow'] as const) {
        const shown = c.labels.filter(l => l[size])
        const gap = 100 / (size === 'wide' ? 7 : 4)
        expect(shown.at(-1)!.at - shown.at(-2)!.at).toBeGreaterThanOrEqual(gap - 0.001)
      }
    }
  })
})

describe('the devlog lines', () => {
  test('details leave out what has its own column', () => {
    expect(details({ time: 't', level: 'info', event: 'e', a: 1, b: 'x', c: { d: 2 } })).toBe('a=1 · b=x · c={"d":2}')
  })
  test('a line reads in the owner\'s words, and an unknown word stays as it is', () => {
    const r = devlogRow({ time: 't', level: 'warn', event: 'e', actor: 'local', door: 'funnel', ms: 5 })
    expect(r).toMatchObject({ levelClass: 'warn', actor: 'บนคอมนี้', door: 'Funnel', ms: '5' })
    expect(devlogRow({ actor: '123', level: 'odd' })).toMatchObject({ actor: '123', levelClass: '' })
  })
})

describe('the people page', () => {
  const u = (over: object) => ({ id: '1', name: 'x', owner: false, dm: false, role: 'dev', topics: [], ...over })
  test('owners first, then who has DM, then by name', () => {
    expect(sortUsers([u({ name: 'b' }), u({ name: 'a' }), u({ name: 'z', dm: true }), u({ name: 'y', owner: true })]).map(x => x.name)).toEqual(['y', 'z', 'a', 'b'])
  })
  test('a role set on the Roles page shows the plain role beneath it', () => {
    expect(baseRole({ role: 'viewer', owner: false })).toBe('viewer')
    expect(baseRole({ role: 'admin', owner: true })).toBe('owner')
    expect(baseRole({ role: 'custom', owner: false })).toBe('dev')
    expect(isCustomRole('admin')).toBe(true)
    expect(isCustomRole('dev')).toBe(false)
  })
  test('what the person has goes back unchanged, and an owner always has DM', () => {
    expect(userBody({ commands: ['chat'], topics: ['t'] }, 'dev', false)).toEqual({ role: 'dev', dm: false, commands: ['chat'], topics: ['t'] })
    expect(userBody({ commands: ['chat'], topics: [] }, 'owner', false)).toEqual({ role: 'owner', dm: true, commands: null, topics: [] })
    expect(userBody(undefined, 'viewer', true)).toEqual({ role: 'viewer', dm: true, commands: null, topics: [] })
  })
  test('leaving owner turns DM off, because DM means approval buttons', () => {
    expect(dmAfterRole('dev', 'owner', true)).toBe(false)
    expect(dmAfterRole('owner', 'dev', false)).toBe(true)
    expect(dmAfterRole('viewer', 'dev', true)).toBe(true)
  })
  test('a user id is digits of the right length', () => {
    expect(validUserId('1'.repeat(18))).toBe(true)
    expect(validUserId('123')).toBe(false)
    expect(validUserId(`${'1'.repeat(18)}x`)).toBe(false)
  })
})

describe('the permissions form', () => {
  const saved = { presets: { git: { mode: 'ask' } }, custom: { allow: ['a'], ask: [], deny: [] } }
  test('a rule joins once, without its spaces', () => {
    const d = draftOf(saved)
    expect(withRule(d, 'allow', ' a ')).toBeNull()
    expect(withRule(d, 'allow', '  ')).toBeNull()
    expect(withRule(d, 'deny', ' b ')?.custom.deny).toEqual(['b'])
  })
  test('the draft is its own copy', () => {
    const d = draftOf(saved)
    d.custom.allow.push('c')
    expect(saved.custom.allow).toEqual(['a'])
  })
  test('edits are noticed, and going back is the same again', () => {
    const d = draftOf(saved)
    const edited = withRule(d, 'ask', 'x')!
    expect(sameDraft(d, edited)).toBe(false)
    expect(sameDraft(d, withoutRule(edited, 'ask', 'x'))).toBe(true)
  })
})

describe('the workspaces page', () => {
  const w = (over: object) => ({ id: 'a', label: 'A', path: 'C:/x', valid: true, exists: true, ...over })
  test('what can be done follows the state of the folder', () => {
    expect(workspaceRow(w({}), true)).toMatchObject({ canSwitch: true, canRemove: true, canMove: false, problem: null })
    expect(workspaceRow(w({ active: true }), true)).toMatchObject({ canSwitch: false, canRemove: false })
    expect(workspaceRow(w({ legacy: true }), true)).toMatchObject({ canMove: true, canRemove: false })
    expect(workspaceRow(w({ exists: false }), true)).toMatchObject({ canSwitch: false, problem: 'ไม่พบโฟลเดอร์' })
    expect(workspaceRow(w({}), false).canSwitch).toBe(false)
    expect(workspaceRow(w({ template: 'blank' }), true).line).toContain('ว่าง')
  })
  const op = (over: object) => ({ kind: 'switch', state: 'done', from: 'a', to: 'b', updatedAt: 1_000_000, steps: [], ...over })
  test('an old result leaves the page, but a stuck one stays', () => {
    expect(opView({ current: op({}) }, 1_000_000 + 40 * 60_000)).toBeNull()
    expect(opView({ current: op({ state: 'interrupted' }) }, 1_000_000 + 40 * 60_000)?.interrupted).toBe(true)
    expect(opView(null)).toBeNull()
    expect(opView({ current: null })).toBeNull()
  })
  test('a step reads in Thai, an unknown one as it is, and a rollback says so', () => {
    const v = opView({ current: op({ steps: [{ step: 'stop', ok: true, at: 1 }, { step: 'rollback-flip', ok: false, at: 2 }, { step: 'new-step', at: 3 }] }) }, 1_000_000)
    expect(v?.steps.map(s => s.text)).toEqual(['หยุดบอต (ไม่แจ้ง owner)', 'ย้อนกลับ: เปลี่ยน workspace ที่ใช้', 'new-step'])
  })
  test('only a switch can go on, and the limit counts down without going below zero', () => {
    expect(opView({ current: op({ kind: 'move', state: 'interrupted' }) }, 1_000_000)?.canContinue).toBe(false)
    expect(opView({ current: op({}), limit: { max: 6, used: 9 } }, 1_000_000)?.limit).toContain('อีก 0 จาก 6')
  })
})
