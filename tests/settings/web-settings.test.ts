// What the pages do to their data, with no Angular and no browser. A form's logic lives in plain files so
// it can be held to these (settings-app/web/CLAUDE.md).
import { describe, expect, test } from 'bun:test'
import { accountWarning, allChecks, roomChecks, settingsChecks, slashChecks } from '../../settings-app/web/src/app/core/i18n/checks'
import { botClassOf, isChecking, wordAsRunning } from '../../settings-app/web/src/app/core/state/bot-status'
import { FIELD_TEXT, ago, saveMessage, timeLeft, toolName } from '../../settings-app/web/src/app/core/i18n/text'
import { TH } from '../../settings-app/web/src/app/core/i18n/th'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'
import { addListItem, addRecord, changeNotes, getAt, leavesOf, optionsOf, rangeText, recordRows, setAt, show, valueName, visibleOf, widgetOf } from '../../settings-app/web/src/app/core/settings/schema'
import type { Leaf, LeafMeta, Option, OtherSetting } from '../../settings-app/web/src/app/core/settings/schema'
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
    expect(optionsOf(leaf('bot.model'))).toEqual([{ id: 'a', label: 'เอ', help: 'ช่วย', risky: false }, { id: 'b', label: 'บี', help: undefined, risky: false }])
    expect(optionsOf({ node: { enum: ['z'] }, meta: { title: '', description: '' } })[0].label).toBe('z')
    expect(optionsOf({ node: { enum: ['z'] }, meta: { title: '', description: '', options: { z: { risk: 'high' } } } })[0].risky).toBe(true)
  })
  // ADR-022 S3 (decision 4 of 2026-11-16): the quota badge is gone; a choice's one line (its help) says what it costs,
  // written by the app from Claude Code's list. No number of the page's own is left on a choice.
  test('a choice carries no cost of the page\'s own', () => {
    const options = optionsOf({ node: { enum: ['x'] }, meta: { title: '', description: '', options: { x: { label: 'X', help: 'บรรทัดเดียว', cost: 2 } } } })
    expect(options).toEqual([{ id: 'x', label: 'X', help: 'บรรทัดเดียว', risky: false }])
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

// ADR-021, ADR-022 S3: the choices of the five fields come from Claude Code's answer, as the schema sends them. Made-up
// names here: the real schema is read in overview-checks.test.ts.
describe('choices from Claude Code', () => {
  const meta = (m: Partial<LeafMeta> = {}): LeafMeta => ({ title: '', description: '', ...m })
  const otherOf = (values: Record<string, unknown>, leaves: Record<string, Pick<Leaf, 'meta'>> = {}): OtherSetting =>
    path => (Object.hasOwn(values, path) ? { leaf: leaves[path] ?? { meta: meta() }, value: values[path] } : undefined)

  // The round's model next to the bot's: one dearer than the bot's is offered and cannot be picked, with the reason.
  const round = {
    node: { enum: ['inherit', 'cheap', 'same', 'dear'] },
    meta: meta({
      live: { kind: 'model', use: 'helper' }, options: { inherit: { label: 'ตามบอต' } },
      allowedBy: { path: 'bot.model', rows: { top: { allowed: ['inherit', 'cheap', 'same', 'dear'], reason: 'ไม่ใช้' }, mid: { allowed: ['inherit', 'cheap', 'same'], reason: 'แพงกว่าโมเดลของบอต (Mid)' } }, otherwise: { allowed: ['inherit', 'cheap'], reason: 'ไม่รู้ราคา' } },
    }),
  }
  const blocked = (bot: unknown, current?: string) => optionsOf(round, otherOf({ 'bot.model': bot }), current).map(o => [o.id, o.blocked ?? ''])
  test('a choice not allowed next to the bot\'s model now is offered, cannot be picked, and says why', () => {
    expect(blocked('mid')).toEqual([['inherit', ''], ['cheap', ''], ['same', ''], ['dear', 'แพงกว่าโมเดลของบอต (Mid)']])
    expect(blocked('top').every(([, why]) => !why)).toBe(true)
    // A bot model no row names (not in Claude Code's list), and a page with no other setting to ask: `otherwise`.
    expect(blocked('elsewhere')).toEqual([['inherit', ''], ['cheap', ''], ['same', 'ไม่รู้ราคา'], ['dear', 'ไม่รู้ราคา']])
    expect(optionsOf(round).map(o => o.blocked ?? '')).toEqual(['', '', 'ไม่รู้ราคา', 'ไม่รู้ราคา'])
    // A name every object has is no row: "constructor" is a name a model may have.
    expect(blocked('constructor')).toEqual(blocked('elsewhere'))
  })
  test('a choice that may never be picked says a reason of its own (a subagent model of no known price)', () => {
    const own = { ...round, meta: { ...round.meta, allowedBy: { ...round.meta.allowedBy!, rows: { mid: { allowed: ['inherit', 'cheap'], reason: 'แพงกว่าโมเดลของบอต (Mid)', reasons: { same: 'ยังไม่รู้ราคา' } } } } } }
    expect(optionsOf(own, otherOf({ 'bot.model': 'mid' })).map(o => [o.id, o.blocked ?? ''])).toEqual([['inherit', ''], ['cheap', ''], ['same', 'ยังไม่รู้ราคา'], ['dear', 'แพงกว่าโมเดลของบอต (Mid)']])
    // A name every object has is no reason of its own.
    const proto = { ...own, node: { enum: ['inherit', 'constructor'] } }
    expect(optionsOf(proto, otherOf({ 'bot.model': 'mid' })).map(o => o.blocked ?? '')).toEqual(['', 'แพงกว่าโมเดลของบอต (Mid)'])
  })
  test('a stored value that may not be picked now still shows as chosen, once, with the reason', () => {
    const shown = optionsOf(round, otherOf({ 'bot.model': 'mid' }), 'dear')
    expect(shown.map(o => o.id)).toEqual(['inherit', 'cheap', 'same', 'dear'])
    expect(shown.find(o => o.id === 'dear')).toMatchObject({ blocked: 'แพงกว่าโมเดลของบอต (Mid)' })
    expect(shown.some(o => o.missing)).toBe(false)
  })

  // A stored value no choice holds: Claude Code's list does not have it ("gone": choose again), or there is no list
  // to look in ("unlisted": the value stays, nobody asked). Without a list the enums hold only the app's own values.
  test('a stored value outside the choices: gone from Claude Code\'s list, or no list to look in', () => {
    const effort = (values: Record<string, string[]>) => ({ node: { enum: ['', 'low', 'high'] }, meta: meta({ live: { kind: 'effort', of: 'bot.model' }, options: { '': { label: 'Claude Code เลือก', help: 'h' } }, optionsBy: { path: 'bot.model', values } }) })
    const listed = optionsOf(effort({ m: ['', 'low'] }), otherOf({ 'bot.model': 'm' }), 'high').at(-1)
    expect(listed).toMatchObject({ id: 'high', missing: 'gone', help: FIELD_TEXT.notOffered })
    const none = optionsOf({ node: { enum: [''] }, meta: effort({}).meta }, otherOf({ 'bot.model': 'm' }), 'medium').at(-1)
    expect(none).toMatchObject({ id: 'medium', missing: 'unlisted', help: FIELD_TEXT.noList })
    // A model setting: its choices name the model each means while there is a list.
    const model = (options: Record<string, Option>) => ({ node: { enum: Object.keys(options) }, meta: meta({ live: { kind: 'model', use: 'all' }, options }) })
    expect(optionsOf(model({ x: { label: 'X', means: 'claude-x-1' } }), undefined, 'gone-one').at(-1)).toMatchObject({ missing: 'gone', help: FIELD_TEXT.notOffered })
    expect(optionsOf(model({}), undefined, 'kept-one').at(-1)).toMatchObject({ missing: 'unlisted', help: FIELD_TEXT.noList })
    // The advisor with a note (Claude Code has no /advisor, or was not asked): the note says why, the value stays.
    const advisor = { node: { enum: ['off'] }, meta: meta({ live: { kind: 'model', use: 'advisor' }, options: { off: { label: 'ปิด' } }, note: 'ยังไม่ได้รายชื่อ · ค่าเดิมยังอยู่' }) }
    const kept = optionsOf(advisor, undefined, 'stored').at(-1)
    expect(kept).toMatchObject({ id: 'stored', label: 'stored', missing: 'unlisted' })
    expect(kept?.help).toBeUndefined()
    // The app's own value is never "missing".
    expect(optionsOf(advisor, undefined, 'off').map(o => o.id)).toEqual(['off'])
  })

  // The round's effort: Claude Code gives a subagent on the bot's own model the bot's level, so the field shows only
  // while the round names another model, by the model each value means ("default" and "opus" can be one model).
  test('the round\'s effort shows only while the round\'s model is another model than the bot\'s', () => {
    const bot = { meta: meta({ options: { def: { label: 'Default', means: 'claude-big-1' }, big: { label: 'Big', means: 'claude-big-1' }, small: { label: 'Small', means: 'claude-small-1' } } }) }
    const roundModel = { meta: meta({ options: { inherit: { label: 'ตามบอต' }, big: { label: 'Big', means: 'claude-big-1' }, small: { label: 'Small', means: 'claude-small-1' } } }) }
    const effort = { meta: meta({ visibleWhen: { path: 'director.progress.model', differsFrom: 'bot.model' } }) }
    const shows = (round: string, botValue: string) => visibleOf(effort, otherOf({ 'director.progress.model': round, 'bot.model': botValue }, { 'director.progress.model': roundModel, 'bot.model': bot }))
    expect(shows('inherit', 'big')).toBe(false)
    expect(shows('big', 'big')).toBe(false)
    expect(shows('big', 'def')).toBe(false)
    expect(shows('small', 'def')).toBe(true)
    // A bot value the list does not hold names itself: a full id is that model.
    expect(shows('big', 'claude-big-1')).toBe(false)
    expect(shows('small', 'claude-big-1')).toBe(true)
    // A round value the list does not hold names no model the page knows.
    expect(shows('gone', 'big')).toBe(false)
    expect(visibleOf({ meta: meta() })).toBe(true)
  })
  test('a hidden field still shows while it holds a change or a refused save', () => {
    const schema = {
      jsonSchema: { properties: { bot: { type: 'object', properties: { model: { type: 'string', enum: ['big', 'small'], 'x-options': { big: { means: 'claude-big-1' }, small: { means: 'claude-small-1' } } } } },
        round: { type: 'object', properties: { model: { type: 'string', enum: ['inherit', 'small'], 'x-options': { inherit: {}, small: { means: 'claude-small-1' } } }, effort: { type: 'string', enum: ['inherit', 'low'], 'x-visibleWhen': { path: 'round.model', differsFrom: 'bot.model' } } } } } },
      defaults: { bot: { model: 'big' }, round: { model: 'inherit', effort: 'inherit' } },
    }
    const d = new SettingsDraft()
    d.setSchema(schema)
    d.setValues({ values: { bot: { model: 'big' }, round: { model: 'inherit', effort: 'inherit' } } })
    expect(d.shows('round.effort')).toBe(false)
    expect(d.shows('round.model')).toBe(true)
    d.set('round.model', 'small')
    expect(d.shows('round.effort')).toBe(true)
    d.set('round.effort', 'low')
    d.set('round.model', 'inherit')
    expect(d.shows('round.effort')).toBe(true)
    d.discard('round.effort')
    expect(d.shows('round.effort')).toBe(false)
    d.setErrors([{ path: 'round.effort', message: 'ผิด' }])
    expect(d.shows('round.effort')).toBe(true)
    d.discard('round.effort')
    expect(d.shows('round.effort')).toBe(false)
    // A bad value in the file: the field says so (the overview's check sends the owner to it).
    d.setValues({ values: { bot: { model: 'big' }, round: { model: 'inherit', effort: 'inherit' } }, invalid: [{ path: 'round.effort', message: 'ผิด' }] })
    expect(d.shows('round.effort')).toBe(true)
    expect(d.shows('no.such')).toBe(false)
  })
  // A value set is used (the round's call names a level set even on the bot's own model): the page never hides it.
  test('a field with a value other than its default shows, wherever the other setting points', () => {
    const schema = {
      jsonSchema: { properties: { bot: { type: 'object', properties: { model: { type: 'string', enum: ['big'], 'x-options': { big: { means: 'claude-big-1' } } } } },
        round: { type: 'object', properties: { model: { type: 'string', enum: ['inherit', 'big'], 'x-options': { inherit: {}, big: { means: 'claude-big-1' } } }, effort: { type: 'string', enum: ['inherit', 'low'], 'x-visibleWhen': { path: 'round.model', differsFrom: 'bot.model' } } } } } },
      defaults: { bot: { model: 'big' }, round: { model: 'inherit', effort: 'inherit' } },
    }
    const d = new SettingsDraft()
    d.setSchema(schema)
    for (const model of ['inherit', 'big']) {
      d.setValues({ values: { bot: { model: 'big' }, round: { model, effort: 'low' } } })
      expect(`${model} ${d.shows('round.effort')}`).toBe(`${model} true`)
    }
    // Set back to its default: shown while that change is unsaved, hidden once it is saved.
    d.set('round.effort', 'inherit')
    expect(d.shows('round.effort')).toBe(true)
    d.setValues({ values: { bot: { model: 'big' }, round: { model: 'big', effort: 'inherit' } } })
    expect(d.shows('round.effort')).toBe(false)
  })

  // The overview's badges and checks name a value as its field does: Claude Code's name, a level's Thai word, the app's
  // own words; the value itself where no list names it, and nothing for '' before the schema has come.
  test('a value by the name its field gives it', () => {
    const effort = { meta: meta({ options: { '': { label: 'Claude Code เลือก' }, low: { label: 'ต่ำ' } } }) }
    expect(valueName(effort, '')).toBe('Claude Code เลือก')
    expect(valueName(effort, 'low')).toBe('ต่ำ')
    expect(valueName(effort, 'brand-new')).toBe('brand-new')
    expect(valueName(undefined, 'raw-model')).toBe('raw-model')
    expect(valueName(undefined, '')).toBe('')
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
  // A freshly started app has no answer from the bot's script yet (server.ts botStateNow): the overview then says
  // nothing of the bot, never that it is off or has not reached Discord.
  test('while the app is still checking the bot, nothing is said of it', () => {
    expect(allChecks(state({ status: { checking: true } }), botClassOf({ checking: true }), null, null, NOW)).toEqual([])
    expect(allChecks(state(), 'checking', null, null, NOW)).toEqual([])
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

// The one rule every page reads the bot's status by (core/state/bot-status.ts). The app says checking until its
// first answer from the script, and then running is there. A page that adds running to a real status (the look
// and flow tests do) has a bot that runs, so a status that says running is never read as checking.
describe('whether the bot runs, as the pages read it', () => {
  test('checking only while the status says checking and nothing of running', () => {
    expect(isChecking({ checking: true })).toBe(true)
    expect(isChecking({ checking: true, running: true })).toBe(false)
    expect(isChecking({ checking: true, running: false })).toBe(false)
    expect(isChecking({ running: false })).toBe(false)
    expect(isChecking({})).toBe(false)
    expect(isChecking(null)).toBe(false)
  })
  test('the frame\'s four states, and a status with running read as before', () => {
    expect(botClassOf({ checking: true })).toBe('checking')
    expect(botClassOf({ checking: true, running: true, serverUp: true })).toBe('on')
    expect(botClassOf({ checking: true, running: true })).toBe('mid')
    expect(botClassOf({ running: true, serverUp: true })).toBe('on')
    expect(botClassOf({ running: true })).toBe('mid')
    expect(botClassOf({ running: false })).toBe('off')
    // The script failed (server.ts answers running: false with the error), or no state at all: off, as before.
    expect(botClassOf({})).toBe('off')
    expect(botClassOf(null)).toBe('off')
  })
  // A save made in the seconds before the first answer: "restart the bot", never "when the bot next starts",
  // which reads as if it were off.
  test('a save made while the app is still checking is worded for a running bot', () => {
    expect(wordAsRunning({ checking: true })).toBe(true)
    expect(wordAsRunning({ running: true })).toBe(true)
    expect(wordAsRunning({ checking: true, running: false })).toBe(false)
    expect(wordAsRunning({ running: false })).toBe(false)
    expect(wordAsRunning(null)).toBe(false)
    expect(saveMessage({ applied: [{ path: 'x' }], restart: ['bot'] }, { running: wordAsRunning({ checking: true }) })).toContain('รีสตาร์ตบอต')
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

// core/i18n/th.ts: the words of the API client and its confirm dialog. The flow check sees them in a browser; the
// coverage gate wants a unit test to load the file too (scripts/ci/lcov.ts hasCode, 2026-11-16).
describe('the API client\'s words', () => {
  test('a status the app answers with has words of its own; any other names its code', () => {
    const known = [0, 401, 404, 413, 421, 429, 500, 502].map(code => TH.errors.status(code))
    expect(new Set(known).size).toBe(known.length)
    for (const [i, code] of [0, 401, 404, 413, 421, 429, 500, 502].entries()) expect(known[i]).not.toContain(String(code))
    expect(TH.errors.status(503)).toContain('503')
    expect(TH.errors.status(503)).not.toBe(TH.errors.status(504))
  })
  test('the confirm dialog names what is confirmed, before its own title', () => {
    expect(TH.confirm.titleOf('X')).toBe(`X: ${TH.confirm.title}`)
    expect(TH.confirm.ok).not.toBe(TH.confirm.cancel)
  })
})
