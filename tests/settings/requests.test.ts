// What a route checks about a request body before it acts (lib/requests.ts). Until 2026-11-11 these lived in
// server.ts and ran only inside a whole app (docs/ADR-011).
import { ROOT, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROUTE_FIELDS, cleanList, confirmOf, deliveryChanges, need, oneOf, savePermissionsBody } from '../../settings-app/lib/requests'
import { customRules, writeJson } from '../../settings-app/lib/store'

const status = (fn: () => unknown) => { try { fn() } catch (e) { return (e as { status?: number }).status } return 200 }
const message = (fn: () => unknown) => { try { fn() } catch (e) { return (e as Error).message } return '' }

describe('the fields a card always sends', () => {
  // An empty body to an old card route once meant "back to the default": {} to the Funnel card turned it off.
  test('a body without them is refused, and the answer names what is missing', () => {
    for (const [name, fields] of Object.entries(ROUTE_FIELDS)) expect(`${name} ${status(() => need({}, fields))}`).toBe(`${name} 400`)
    expect(message(() => need({ ackReaction: '👀' }, ROUTE_FIELDS.delivery))).toContain('textChunkLimit')
    expect(message(() => need({ ackReaction: '👀' }, ROUTE_FIELDS.delivery))).not.toContain('ackReaction')
    for (const body of [null, undefined, 'x', 7, []]) expect(status(() => need(body, ROUTE_FIELDS.enabled))).toBe(400)
  })

  test('the right fields pass, with or without others beside them', () => {
    expect(status(() => need({ enabled: false }, ROUTE_FIELDS.enabled))).toBe(200)
    expect(status(() => need({ enabled: true, confirmCutoff: true }, ROUTE_FIELDS.enabled))).toBe(200)
    expect(status(() => need({ ackReaction: '', textChunkLimit: '1500', replyToMode: 'first', chunkMode: 'length' }, ROUTE_FIELDS.delivery))).toBe(200)
    expect(status(() => need({ emails: [] }, ROUTE_FIELDS.emails))).toBe(200)
    expect(status(() => need({ baseUrl: '' }, ROUTE_FIELDS.oauth))).toBe(200)
    expect(status(() => need({ presets: {}, custom: { allow: [], ask: [], deny: [] } }, ROUTE_FIELDS.permissions))).toBe(200)
  })

  test('a field of the wrong kind is refused: "true" is not true, a word is not a list', () => {
    expect(status(() => need({ enabled: 'true' }, ROUTE_FIELDS.enabled))).toBe(400)
    expect(status(() => need({ enabled: 1 }, ROUTE_FIELDS.enabled))).toBe(400)
    expect(status(() => need({ emails: 'a@example.com' }, ROUTE_FIELDS.emails))).toBe(400)
    expect(status(() => need({ presets: {}, custom: { allow: [], ask: [] } }, ROUTE_FIELDS.permissions))).toBe(400)
    expect(status(() => need({ baseUrl: null }, ROUTE_FIELDS.oauth))).toBe(400)
  })
})

describe('small readers', () => {
  test('one of a list, or refused with the name of what was asked', () => {
    expect(oneOf('stop', ['start', 'stop'] as const, 'command')).toBe('stop')
    for (const bad of ['Stop', '', undefined, null, ['stop'], 'explode']) expect(status(() => oneOf(bad, ['start', 'stop'] as const, 'command'))).toBe(400)
    expect(message(() => oneOf('x', ['start'] as const, 'command'))).toContain('command')
  })

  test('the paths a request confirms: text only, and nothing when it is not a list', () => {
    expect(confirmOf({ confirm: ['remote.enabled', 7, null, 'permissions'] })).toEqual(['remote.enabled', 'permissions'])
    for (const body of [{}, { confirm: 'remote.enabled' }, { confirm: true }, null, undefined]) expect(confirmOf(body)).toEqual([])
  })

  test('a list as the old cards send it: trimmed, no blanks, no repeats, and never a crash on something else', () => {
    expect(cleanList([' a@example.com ', 'a@example.com', '', '  ', 'b@example.com', 5])).toEqual(['a@example.com', 'b@example.com', '5'])
    for (const v of [undefined, null, 'a@example.com', { 0: 'x' }]) expect(cleanList(v)).toEqual([])
  })

  test('the message-delivery card: a field it leaves out goes back to its default', () => {
    expect(deliveryChanges({ ackReaction: ' 👀 ', replyToMode: 'all', textChunkLimit: '1500', chunkMode: 'newline' })).toEqual([
      { path: 'delivery.ackReaction', to: '👀' },
      { path: 'delivery.replyToMode', to: 'all' },
      { path: 'delivery.textChunkLimit', to: 1500 },
      { path: 'delivery.chunkMode', to: 'newline' },
    ])
    expect(deliveryChanges({})).toEqual([
      { path: 'delivery.ackReaction', to: '' },
      { path: 'delivery.replyToMode', to: null },
      { path: 'delivery.textChunkLimit', to: null },
      { path: 'delivery.chunkMode', to: null },
    ])
  })
})

describe('the tool rules an owner saves', () => {
  const FILE = join(ROOT, 'bot', '.claude', 'settings.json')
  const saved = () => customRules(JSON.parse(readFileSync(FILE, 'utf8')).permissions)
  beforeEach(() => {
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } })
    writeJson(FILE, { permissions: { allow: [], ask: [], deny: [] } })
  })

  test('are written as given, each list on its own', () => {
    savePermissionsBody({ presets: {}, custom: { allow: ['Bash(npm test:*)'], ask: ['Bash(npm publish:*)'], deny: ['Read(./secrets/**)'] } })
    expect(saved()).toEqual({ allow: ['Bash(npm test:*)'], ask: ['Bash(npm publish:*)'], deny: ['Read(./secrets/**)'] })
    // A list left out is an empty list.
    savePermissionsBody({ presets: {}, custom: { allow: ['Bash(ls:*)'] } })
    expect(saved()).toEqual({ allow: ['Bash(ls:*)'], ask: [], deny: [] })
    savePermissionsBody({})
    expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
  })

  test('one rule in two lists is refused with both lists named, and nothing is written', () => {
    savePermissionsBody({ custom: { allow: ['Bash(ls:*)'], ask: [], deny: [] } })
    const body = { custom: { allow: ['Bash(npm test:*)'], ask: [], deny: [' Bash(npm test:*) '] } }
    expect(status(() => savePermissionsBody(body))).toBe(400)
    expect(message(() => savePermissionsBody(body))).toContain('allow')
    expect(message(() => savePermissionsBody(body))).toContain('deny')
    expect(saved()).toEqual({ allow: ['Bash(ls:*)'], ask: [], deny: [] })
  })

  test('a rule that is not the shape of a rule is refused, in any of the three lists', () => {
    for (const list of ['allow', 'ask', 'deny']) {
      expect(`${list} ${status(() => savePermissionsBody({ custom: { [list]: ['rm -rf /'] } }))}`).toBe(`${list} 400`)
      expect(`${list} ${status(() => savePermissionsBody({ custom: { [list]: 'Bash(ls)' } }))}`).toBe(`${list} 400`)
    }
    expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
  })
})
