// ROADMAP 2.3: the director's admin pages. The Claude account answer keeps only its allowlisted
// fields; the worker list is a setting with its own widget and page. Runs on the throwaway data
// folder of setup.ts (safe mode).
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, seed } from './setup'
import { accountFrom } from '../../settings-app/lib/account'
import { applyChanges, schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { Director } from '../../settings-app/lib/settings/schema'
import { NAV } from '../../settings-app/web/src/app/core/i18n/text'
import { SettingsDraft } from '../../settings-app/web/src/app/core/settings/draft'
import { PAGE_OF_GROUP, recordRows, widgetOf } from '../../settings-app/web/src/app/core/settings/schema'

const OWNER = '100000000000000001'
const SECRET = 'TOP-SECRET-VALUE-123'

beforeEach(() => {
  seed({ config: { $schemaVersion: 5, owners: [OWNER], workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' } })
  writeFileSync(join(ROOT, 'bot', 'CLAUDE.md'), '# c\n')
})

describe('Claude account (read-only, ADR-003 #5)', () => {
  test('only the allowlisted fields leave, never the e-mail or the organization as Claude Code gives them', () => {
    const a = accountFrom({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'max', email: 'owner@example.com', orgName: SECRET, orgId: SECRET }, 1)
    expect(a).toEqual({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscription: true, account: '', org: '', checkedAt: 1 })
    expect(JSON.stringify(a)).not.toContain('example.com')
    expect(JSON.stringify(a)).not.toContain(SECRET)
  })
  // ADR-019 A1: the script masks them; the app keeps only that shape.
  test('the masked account and organization pass; a full address in either is dropped', () => {
    const base = { installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai' }
    expect(accountFrom({ ...base, account: 'k***h@example.com', org: "k***h@example.com's Organization" })).toMatchObject({ account: 'k***h@example.com', org: "k***h@example.com's Organization" })
    expect(accountFrom({ ...base, account: 'a***@example.com', org: 'Team A' })).toMatchObject({ account: 'a***@example.com', org: 'Team A' })
    const leaked = accountFrom({ ...base, account: 'kenneth@example.com', org: "kenneth@example.com's Organization" })
    expect(leaked).toMatchObject({ account: '', org: '' })
    expect(JSON.stringify(leaked)).not.toContain('kenneth')
    // Not one plain line of at most 60 characters, or not signed in: nothing.
    expect(accountFrom({ ...base, org: 'a\nb' }).org).toBe('')
    expect(accountFrom({ ...base, org: 'x'.repeat(61) }).org).toBe('')
    expect(accountFrom({ ...base, loggedIn: false, account: 'k***h@example.com', org: 'Team' })).toMatchObject({ account: '', org: '' })
  })
  test('the subscription is claude.ai only: an API key is not', () => {
    expect(accountFrom({ installed: true, readable: true, loggedIn: true, authMethod: 'api_key' }).subscription).toBe(false)
    expect(accountFrom({ installed: true, readable: true, loggedIn: false, authMethod: 'claude.ai' }).subscription).toBe(false)
  })
  test('nothing is claimed for a missing or unreadable CLI', () => {
    expect(accountFrom({ installed: false, readable: true, loggedIn: true, authMethod: 'claude.ai' })).toMatchObject({ installed: false, readable: false, loggedIn: false, authMethod: '', subscription: false })
    expect(accountFrom({ installed: true, readable: false, loggedIn: true, authMethod: 'claude.ai' })).toMatchObject({ readable: false, loggedIn: false, subscription: false })
    expect(accountFrom(null)).toMatchObject({ installed: false, subscription: false })
  })
  test('a value that is not one short word is dropped, not shown', () => {
    const a = accountFrom({ installed: true, readable: true, loggedIn: true, authMethod: '<b>claude.ai</b>', subscriptionType: 'max plan', apiProvider: 'x'.repeat(41) })
    expect(a).toMatchObject({ authMethod: '', apiProvider: '', subscription: false })
    // ADR-021: no plan from `claude auth status` (it named an Ultra account "max"): the field is not kept at all.
    expect(a).not.toHaveProperty('subscriptionType')
  })
})

describe('Workers (setting director.workers, ADR-003 §7)', () => {
  test('ids are a-z 0-9 -, a name is required, the GitHub account is optional and checked', () => {
    const ok = Director.safeParse({ progress: {}, workers: { a: { label: 'Dev A', github: 'dev-a' }, b2: { label: 'Dev B' } } })
    expect(ok.success).toBe(true)
    for (const workers of [{ A: { label: 'x' } }, { 'a b': { label: 'x' } }, { ['a'.repeat(33)]: { label: 'x' } }, { a: { label: '' } }, { a: { label: 'x', github: '-bad' } }, { a: { label: 'x', github: 'a--b' } }]) {
      expect(Director.safeParse({ progress: {}, workers }).success).toBe(false)
    }
    expect(defaults().director.workers).toEqual({})
  })
  test('saved through the normal settings path, with a Thai message on a bad id', () => {
    const opts = { checkFrom: true, gate: true, local: true }
    const a = { a: { label: 'Dev A', github: 'dev-a' } }
    expect(applyChanges([{ path: 'director.workers', from: {}, to: a }], opts).map(x => x.path)).toEqual(['director.workers'])
    expect(() => applyChanges([{ path: 'director.workers', from: a, to: { A: { label: 'x' } } }], opts)).toThrow(/a-z/)
  })
  test('the records widget: one row per worker, and its own page', () => {
    const d = new SettingsDraft()
    d.setSchema(JSON.parse(JSON.stringify(schemaInfo())))
    d.setValues({ values: { ...defaults(), director: { ...defaults().director, workers: { a: { label: 'Dev <A>', github: 'dev-a' } } } }, explicit: [], invalid: [], readOnly: false, version: 'v' })
    const leaf = d.leaf('director.workers')!
    expect(leaf.group).toBe('workers')
    expect(widgetOf(leaf)).toBe('records')
    expect(recordRows(d.value('director.workers'))).toEqual([['a', { label: 'Dev <A>', github: 'dev-a' }]])
    expect(PAGE_OF_GROUP['workers']).toBe('workers')
    expect(PAGE_OF_GROUP['director']).toBe('director')
    for (const id of ['director', 'workers']) expect(NAV.some(n => n.id === id)).toBe(true)
  })
})
