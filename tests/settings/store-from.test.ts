import { CONFIG, seed } from './setup'
// The page's draft keeps, with each unsaved edit, the value the page showed when the edit began
// (v0.5-delta FRONTEND-1). A refresh (the poll after another owner saves, or the PATCH answer of a save of
// other fields) must not move that `from`, or the next save quietly overwrites the other owner's change
// instead of answering 409. Runs the real server service against the real draft.
// Also SETTINGS-3, page side: a value the file holds that failed validation can be reset.
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { schemaInfo, applyChanges, readSettings } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'

const OWNER = '300861432600330240'
const info = () => JSON.parse(JSON.stringify(schemaInfo())) // what the page receives
const page = () => { const d = new SettingsDraft(); d.setSchema(info()); d.setValues(readSettings()); return d }
const save = (changes: unknown[]) => applyChanges(changes as any, { checkFrom: true, gate: true, local: true })
const status = (fn: () => unknown) => { try { fn(); return null } catch (e) { return (e as any).status ?? 'threw' } }
const onDisk = () => JSON.parse(readFileSync(CONFIG, 'utf8'))
const POLL = 'listen.defaultMinutes'
const shown = defaults().listen.defaultMinutes

beforeEach(() => seed({ config: { owners: [OWNER] }, access: { dmPolicy: 'allowlist', allowFrom: [], groups: {}, pending: {} } }))

describe('an unsaved edit keeps the value it was made against (FRONTEND-1)', () => {
  test('another owner saves, the page refreshes, and my save answers 409 instead of overwriting', () => {
    const a = page() // owner A
    a.set(POLL, 10)
    save([{ path: POLL, from: shown, to: 20 }]) // owner B saves first
    a.setValues(readSettings()) // A's poll sees the new stateVersion and reloads
    expect(a.saved(POLL)).toBe(20)
    expect(a.value(POLL)).toBe(10)
    expect(a.changes()).toEqual([{ path: POLL, from: shown, to: 10 }])
    expect(status(() => save(a.changes()))).toBe(409)
    expect(onDisk().listen.defaultMinutes).toBe(20)
  })

  test('the 409 lists what is saved now; keeping my edit sends that as the new from', () => {
    const a = page()
    a.set(POLL, 10)
    save([{ path: POLL, from: shown, to: 20 }])
    a.setValues(readSettings())
    let conflicts: any[] = []
    try { save(a.changes()) } catch (e) { conflicts = (e as any).extra?.conflicts ?? [] }
    expect(conflicts).toEqual([{ path: POLL, current: 20 }])
    a.resolveConflicts(conflicts, new Set([POLL]))
    expect(a.changes()).toEqual([{ path: POLL, from: 20, to: 10 }])
    expect(status(() => save(a.changes()))).toBeNull()
    expect(onDisk().listen.defaultMinutes).toBe(10)
  })

  test('saving one field does not rebase the other edits', () => {
    const a = page()
    a.set(POLL, 10)
    a.set('notify.offline', false)
    save([{ path: POLL, from: shown, to: 20 }]) // B
    // A saves only notify.offline (a quick fix or a subset): the PATCH answer refreshes the draft.
    const [only] = a.changes(['notify.offline'])
    save([only])
    a.discard('notify.offline')
    a.setValues(readSettings())
    expect(a.changes()).toEqual([{ path: POLL, from: shown, to: 10 }])
    expect(status(() => save(a.changes()))).toBe(409)
  })

  test('editing the same field again keeps the first from', () => {
    const a = page()
    a.set(POLL, 10)
    a.setValues({ ...readSettings(), values: { ...defaults(), listen: { ...defaults().listen, defaultMinutes: 20 } } })
    a.set(POLL, 12)
    expect(a.changes()).toEqual([{ path: POLL, from: shown, to: 12 }])
  })

  test('a reset keeps its from too, and is dropped once the key is gone from the file', () => {
    seed({ config: { owners: [OWNER], listen: { defaultMinutes: 7 } }, access: { dmPolicy: 'allowlist', allowFrom: [], groups: {}, pending: {} } })
    const a = page()
    a.reset(POLL)
    save([{ path: POLL, from: 7, to: 9 }]) // B
    a.setValues(readSettings())
    expect(a.changes()).toEqual([{ path: POLL, from: 7, to: null }])
    expect(status(() => save(a.changes()))).toBe(409)
    save([{ path: POLL, from: 9, to: null }]) // B resets it as well
    a.setValues(readSettings())
    expect(a.dirtyPaths()).toEqual([])
  })

  test('the field says when the saved value changed under the edit', () => {
    const a = page()
    a.set(POLL, 10)
    expect(a.savedMeanwhile(POLL)).toBe(false)
    save([{ path: POLL, from: shown, to: 20 }])
    a.setValues(readSettings())
    expect(a.savedMeanwhile(POLL)).toBe(true)
    a.resolveConflicts([{ path: POLL, current: 20 }], new Set([POLL]))
    expect(a.savedMeanwhile(POLL)).toBe(false)
  })
})

describe('a stored value that failed validation can be reset (SETTINGS-3, page side)', () => {
  test('the reset shows even though the value shown is the default', () => {
    seed({ config: { owners: [OWNER], model: 'gpt 5!' }, access: { dmPolicy: 'allowlist', allowFrom: [], groups: {}, pending: {} } })
    const d = page()
    expect(d.invalidOf('bot.model')).toBeTruthy()
    expect(d.value('bot.model')).toBe(defaults().bot.model)
    expect(d.canReset('bot.model')).toBe(true)
    d.reset('bot.model')
    expect(d.changes()).toEqual([{ path: 'bot.model', from: defaults().bot.model, to: null }])
  })
  test('a valid value at its default still hides it', () => {
    expect(page().canReset('bot.model')).toBe(false)
  })
})
