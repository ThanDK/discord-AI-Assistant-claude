// ROADMAP 2.3: the director's admin pages. The Claude account answer keeps only its allowlisted
// fields; the activity page reads each workspace's newest session; the MCP catalog shows server
// names and transport, never commands, arguments or environment; the worker list is a setting
// with its own widget and page. Runs on the throwaway data folder of setup.ts (safe mode).
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, seed } from './setup'
import { WORKSPACES_ROOT, guardPolicyFile } from '../../settings-app/lib/store'
import { createWorkspace } from '../../settings-app/lib/workspaces'
import { projectDirOf } from '../../settings-app/lib/transcripts'
import { accountFrom } from '../../settings-app/lib/account'
import { directorActivity } from '../../settings-app/lib/activity'
import { mcpCatalog } from '../../settings-app/lib/mcp'
import { applyChanges, schemaInfo } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'
import { Director } from '../../settings-app/lib/settings/schema'
import { frag } from '../../settings-app/public/js/core/html.js'
import { widgetOf } from '../../settings-app/public/js/forms/schema.js'
import { createStore } from '../../settings-app/public/js/forms/store.js'
import { renderField } from '../../settings-app/public/js/forms/render.js'
import { pageOfGroup } from '../../settings-app/public/js/forms/placement.js'
import { NAV } from '../../settings-app/public/js/core/state.js'

const OWNER = '100000000000000001'
const SECRET = 'TOP-SECRET-VALUE-123'

beforeEach(() => {
  seed({ config: { $schemaVersion: 5, owners: [OWNER], workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' } })
  writeFileSync(join(ROOT, 'bot', 'CLAUDE.md'), '# c\n')
})

describe('Claude account (read-only, ADR-003 #5)', () => {
  test('only the allowlisted fields leave, never the e-mail or the organization', () => {
    const a = accountFrom({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'max', email: 'owner@example.com', orgName: SECRET, orgId: SECRET }, 1)
    expect(a).toEqual({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'max', subscription: true, checkedAt: 1 })
    expect(JSON.stringify(a)).not.toContain('example.com')
    expect(JSON.stringify(a)).not.toContain(SECRET)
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
    expect(a).toMatchObject({ authMethod: '', subscriptionType: '', apiProvider: '', subscription: false })
  })
})

describe('Director activity (read-only)', () => {
  const line = (o: Record<string, unknown>) => JSON.stringify(o)
  test('each workspace: its newest session, when it last wrote and its context at the last answer', () => {
    createWorkspace({ id: 'art', label: 'Art room', template: 'blank' })
    const dir = projectDirOf(join(ROOT, 'bot'))
    mkdirSync(dir, { recursive: true })
    const old = join(dir, 'aaaaaaaa-0000-4000-8000-000000000001.jsonl')
    const recent = join(dir, 'aaaaaaaa-0000-4000-8000-000000000002.jsonl')
    writeFileSync(old, line({ type: 'assistant', message: { usage: { input_tokens: 1 } } }) + '\n')
    writeFileSync(recent, [
      line({ type: 'user', message: { content: SECRET } }),
      line({ type: 'assistant', cwd: join(ROOT, 'bot'), message: { content: [{ type: 'text', text: SECRET }], usage: { input_tokens: 10, cache_read_input_tokens: 2000, cache_creation_input_tokens: 300, output_tokens: 5 } } }),
    ].join('\n') + '\n')
    utimesSync(old, new Date(2026, 0, 1), new Date(2026, 0, 1))
    const list = directorActivity()
    expect(list.map(w => w.id).sort()).toEqual(['art', 'coordinator'])
    const c = list.find(w => w.id === 'coordinator')!
    expect(c.active).toBe(true)
    expect(c.session?.id).toBe('aaaaaaaa-0000-4000-8000-000000000002')
    expect(c.session?.contextTokens).toBe(2310)
    expect(typeof c.session?.lastWrite).toBe('number')
    expect(list.find(w => w.id === 'art')).toMatchObject({ active: false, session: null })
    // Counts only: no message text reaches the page.
    expect(JSON.stringify(list)).not.toContain(SECRET)
  })
})

describe('MCP catalog (read-only)', () => {
  test('server names and transport only, never the command, arguments or environment', () => {
    writeFileSync(join(ROOT, 'bot', '.mcp.json'), JSON.stringify({ mcpServers: {
      blender: { command: 'uvx', args: ['blender-mcp', '--token', SECRET], env: { API_KEY: SECRET } },
      docs: { type: 'http', url: `https://example.com/mcp?key=${SECRET}`, headers: { Authorization: SECRET } },
      odd: { type: 'websocket' },
    } }))
    mkdirSync(join(ROOT, '.local', 'workspaces', 'coordinator'), { recursive: true })
    writeFileSync(guardPolicyFile('coordinator'), JSON.stringify({ home: join(ROOT, 'bot'), tools: ['mcp__blender__get_scene', 7] }))
    const [c] = mcpCatalog()
    expect(c).toMatchObject({ id: 'coordinator', label: 'Coordinator', active: true })
    expect(c.servers).toEqual([{ name: 'blender', transport: 'stdio' }, { name: 'docs', transport: 'http' }, { name: 'odd', transport: 'unknown' }])
    expect(c.allowedTools).toEqual(['mcp__blender__get_scene'])
    expect(JSON.stringify(c)).not.toContain(SECRET)
  })
  test('no .mcp.json: no servers; a broken one: a message, not a crash', () => {
    expect(mcpCatalog()[0]).toMatchObject({ servers: [], allowedTools: [] })
    writeFileSync(join(ROOT, 'bot', '.mcp.json'), '{ not json')
    expect(mcpCatalog()[0].error).toBeTruthy()
  })
  test('a workspace whose folder is not valid is listed with the reason', () => {
    createWorkspace({ id: 'art', label: 'Art room', template: 'blank' })
    seed({ config: { $schemaVersion: 5, owners: [OWNER], workspaces: { coordinator: { label: 'Coordinator', home: 'bot' }, bad: { label: 'Bad', home: 'C:\\Windows' } }, activeWorkspace: 'coordinator' } })
    const bad = mcpCatalog().find(w => w.id === 'bad')!
    expect(bad.error).toBeTruthy()
    expect(bad.servers).toEqual([])
    expect(WORKSPACES_ROOT).toBeTruthy()
  })
})

describe('Workers (setting director.workers, ADR-003 §7)', () => {
  test('ids are a-z 0-9 -, a name is required, the GitHub account is optional and checked', () => {
    const ok = Director.safeParse({ workers: { a: { label: 'Dev A', github: 'dev-a' }, b2: { label: 'Dev B' } } })
    expect(ok.success).toBe(true)
    for (const workers of [{ A: { label: 'x' } }, { 'a b': { label: 'x' } }, { ['a'.repeat(33)]: { label: 'x' } }, { a: { label: '' } }, { a: { label: 'x', github: '-bad' } }, { a: { label: 'x', github: 'a--b' } }]) {
      expect(Director.safeParse({ workers }).success).toBe(false)
    }
    expect(defaults().director.workers).toEqual({})
  })
  test('saved through the normal settings path, with a Thai message on a bad id', () => {
    const opts = { checkFrom: true, gate: true, local: true }
    const a = { a: { label: 'Dev A', github: 'dev-a' } }
    expect(applyChanges([{ path: 'director.workers', from: {}, to: a }], opts).map(x => x.path)).toEqual(['director.workers'])
    expect(() => applyChanges([{ path: 'director.workers', from: a, to: { A: { label: 'x' } } }], opts)).toThrow(/a-z/)
  })
  test('the records widget: one row per worker, an add row, and its own page', () => {
    const info = JSON.parse(JSON.stringify(schemaInfo()))
    const s = createStore()
    s.setSchema(info)
    s.setValues({ values: { ...defaults(), director: { ...defaults().director, workers: { a: { label: 'Dev <A>', github: 'dev-a' } } } }, explicit: [], invalid: [], readOnly: false, version: 'v' })
    const leaf = s.leaf('director.workers')!
    expect(leaf.group).toBe('workers')
    expect(widgetOf(leaf)).toBe('records')
    const out = frag(renderField(s, leaf))
    expect(out).toContain('data-action="records-remove"')
    expect(out).toContain('data-key="a"')
    expect(out).toContain('Dev &lt;A&gt;')
    expect(out).toContain('data-record-key')
    expect(out).toContain('data-record-prop="label"')
    expect(out).toContain('data-record-prop="github"')
    expect(pageOfGroup('workers')).toBe('workers')
    expect(pageOfGroup('director')).toBe('director')
    for (const id of ['activity', 'director', 'workers', 'mcp', 'account']) expect(NAV.some((n: any) => n.id === id)).toBe(true)
  })
})
