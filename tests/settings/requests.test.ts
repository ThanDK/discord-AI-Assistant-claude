// What a route checks about a request body before it acts (lib/requests.ts). Until 2026-11-11 these lived in
// server.ts and ran only inside a whole app (docs/ADR-011).
import { ROOT, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROUTE_FIELDS, cleanList, confirmOf, deliveryChanges, need, oneOf, savePermissionsBody } from '../../settings-app/lib/requests'
import { customRules, presetState } from '../../settings-app/lib/store'
import { writeJson } from '../../settings-app/lib/infra/json-file'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { broadWhy, isShellRule } from '../../settings-app/lib/rules'
import { ROUND_RULE_NAMES } from '../../settings-app/lib/contract/round-rules'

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

  // On this PC, with the owner's yes to the question about shell rules: the rules below are about the lists.
  const PC = { local: true, confirm: ['permissions'] }

  test('are written as given, each list on its own', () => {
    savePermissionsBody({ presets: {}, custom: { allow: ['Bash(npm test:*)'], ask: ['Bash(npm publish:*)'], deny: ['Read(./secrets/**)'] } }, PC)
    expect(saved()).toEqual({ allow: ['Bash(npm test:*)'], ask: ['Bash(npm publish:*)'], deny: ['Read(./secrets/**)'] })
    // A list left out is an empty list.
    savePermissionsBody({ presets: {}, custom: { allow: ['Bash(ls:*)'] } }, PC)
    expect(saved()).toEqual({ allow: ['Bash(ls:*)'], ask: [], deny: [] })
    savePermissionsBody({}, PC)
    expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
  })

  test('one rule in two lists is refused with both lists named, and nothing is written', () => {
    savePermissionsBody({ custom: { allow: ['Bash(ls:*)'], ask: [], deny: [] } }, PC)
    const body = { custom: { allow: ['Bash(npm test:*)'], ask: [], deny: [' Bash(npm test:*) '] } }
    expect(status(() => savePermissionsBody(body, PC))).toBe(400)
    expect(message(() => savePermissionsBody(body, PC))).toContain('allow')
    expect(message(() => savePermissionsBody(body, PC))).toContain('deny')
    expect(saved()).toEqual({ allow: ['Bash(ls:*)'], ask: [], deny: [] })
  })

  test('a rule that is not the shape of a rule is refused, in any of the three lists', () => {
    for (const list of ['allow', 'ask', 'deny']) {
      expect(`${list} ${status(() => savePermissionsBody({ custom: { [list]: ['rm -rf /'] } }, PC))}`).toBe(`${list} 400`)
      expect(`${list} ${status(() => savePermissionsBody({ custom: { [list]: 'Bash(ls)' } }, PC))}`).toBe(`${list} 400`)
    }
    expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
  })
})

// ADR-020 C9: the guard hands every shell rule of "allow" and "ask" to every person, whatever their role
// (hooks/guard.ts, parked). So the one writer of these lists is where a rule that reaches everyone is gated.
describe('a rule that reaches every role', () => {
  const FILE = join(ROOT, 'bot', '.claude', 'settings.json')
  const saved = () => customRules(JSON.parse(readFileSync(FILE, 'utf8')).permissions)
  const start = (custom: { allow?: string[]; ask?: string[]; deny?: string[] }) => {
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } })
    writeJson(FILE, { permissions: { allow: custom.allow ?? [], ask: custom.ask ?? [], deny: custom.deny ?? [] } })
  }
  const body = (custom: { allow?: string[]; ask?: string[]; deny?: string[] }, extra: Record<string, unknown> = {}) =>
    ({ presets: {}, custom: { allow: custom.allow ?? [], ask: custom.ask ?? [], deny: custom.deny ?? [] }, ...extra })
  const asked = (fn: () => unknown) => { try { fn() } catch (e) { return (e as HttpError).extra?.confirm as { path: string; title: string; text: string }[] } return null }
  const PHONE = { local: false, confirm: ['permissions'] }

  test('a broad rule added from anywhere but this PC: refused even with a yes, named, and nothing written', () => {
    for (const list of ['allow', 'ask'] as const) {
      start({})
      const b = body({ [list]: ['Bash(npm:*)'] })
      expect(`${list} ${status(() => savePermissionsBody(b, PHONE))}`).toBe(`${list} 403`)
      expect(status(() => savePermissionsBody(b, { local: false }))).toBe(403)
      const said = message(() => savePermissionsBody(b, PHONE))
      expect(said).toContain('Bash(npm:*)')
      expect(said).toContain('รันอะไรก็ได้')
      expect(said).toContain('คอมที่รันบอต')
      expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
    }
    // Any broad rule, not only a shell one: Write with no limit reaches every role through "ask" too.
    start({})
    expect(status(() => savePermissionsBody(body({ allow: ['Write'] }), PHONE))).toBe(403)
  })

  test('a broad rule on this PC asks first, says it is for every role, and then saves', () => {
    start({})
    const b = body({ allow: ['Bash(npm:*)'] })
    expect(status(() => savePermissionsBody(b, { local: true }))).toBe(428)
    const q = asked(() => savePermissionsBody(b, { local: true }))!
    expect(q.map(c => c.path)).toEqual(['permissions'])
    expect(q[0].title + q[0].text).toContain('Bash(npm:*)')
    expect(q[0].text).toContain('ทุก role')
    expect(saved().allow).toEqual([])
    savePermissionsBody(b, { local: true, confirm: ['permissions'] })
    expect(saved().allow).toEqual(['Bash(npm:*)'])
  })

  test('a plain shell rule asks first, from anywhere, with one question for all the new rules', () => {
    for (const local of [true, false]) {
      start({})
      const b = body({ allow: ['Bash(npm test:*)'], ask: ['PowerShell(Get-Date)'] })
      expect(status(() => savePermissionsBody(b, { local }))).toBe(428)
      const q = asked(() => savePermissionsBody(b, { local }))!
      expect(q.length).toBe(1)
      expect(q[0].text).toContain('Bash(npm test:*)')
      expect(q[0].text).toContain('PowerShell(Get-Date)')
      expect(q[0].text).toContain('ทุก role')
      expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
      savePermissionsBody(b, { local, confirm: ['permissions'] })
      expect(saved()).toEqual({ allow: ['Bash(npm test:*)'], ask: ['PowerShell(Get-Date)'], deny: [] })
    }
  })

  test('a broad rule and a plain one together, on this PC: one question that names both', () => {
    start({})
    const q = asked(() => savePermissionsBody(body({ allow: ['Bash(npm:*)', 'Bash(npm test:*)'] }), { local: true }))!
    expect(q.length).toBe(1)
    expect(q[0].title + q[0].text).toContain('Bash(npm:*)')
    expect(q[0].text).toContain('Bash(npm test:*)')
  })

  test('a rule that is not a shell rule and not broad is saved without a question, from anywhere', () => {
    start({})
    savePermissionsBody(body({ allow: ['Read(./docs/**)', 'WebFetch(domain:github.com)'], ask: ['Edit(./notes/**)'] }), { local: false })
    expect(saved()).toEqual({ allow: ['Read(./docs/**)', 'WebFetch(domain:github.com)'], ask: ['Edit(./notes/**)'], deny: [] })
  })

  test('removing rules, or moving one to "deny", never asks and is never refused, from anywhere', () => {
    start({ allow: ['Bash(npm:*)', 'Bash(ls:*)'], ask: ['Bash(git push:*)'] })
    savePermissionsBody(body({ allow: ['Bash(ls:*)'], deny: ['Bash(git push:*)'] }), { local: false })
    expect(saved()).toEqual({ allow: ['Bash(ls:*)'], ask: [], deny: ['Bash(git push:*)'] })
    savePermissionsBody(body({}), { local: false })
    expect(saved()).toEqual({ allow: [], ask: [], deny: [] })
  })

  test('saving the rules that are already there never asks, broad ones included, from anywhere', () => {
    const rules = { allow: ['Bash(npm:*)', 'Bash(ls:*)'], ask: ['PowerShell(Get-Date)'], deny: ['Bash(rm:*)'] }
    start(rules)
    savePermissionsBody(body(rules), { local: false })
    expect(saved()).toEqual(rules)
    // A rule of another kind added beside them: still no question about the old ones.
    savePermissionsBody(body({ ...rules, allow: [...rules.allow, 'Read(./docs/**)'] }), { local: false })
    expect(saved().allow).toEqual([...rules.allow, 'Read(./docs/**)'])
  })

  test('a plain shell rule moved between "allow" and "ask" reached every role before: no question', () => {
    start({ ask: ['Bash(npm test:*)'] })
    savePermissionsBody(body({ allow: ['Bash(npm test:*)'] }), { local: false })
    expect(saved()).toEqual({ allow: ['Bash(npm test:*)'], ask: [], deny: [] })
  })

  test('a broad rule moved from "ask" to "allow" no longer waits for a press: PC only, as an added one', () => {
    start({ ask: ['Bash(npm:*)'] })
    expect(status(() => savePermissionsBody(body({ allow: ['Bash(npm:*)'] }), PHONE))).toBe(403)
    expect(saved()).toEqual({ allow: [], ask: ['Bash(npm:*)'], deny: [] })
  })

  test('a broad rule moved from "allow" to "ask" only tightens: no question, from anywhere', () => {
    start({ allow: ['Bash(npm:*)'] })
    savePermissionsBody(body({ ask: ['Bash(npm:*)'] }), { local: false })
    expect(saved()).toEqual({ allow: [], ask: ['Bash(npm:*)'], deny: [] })
  })

  test('another writer confirms under its own path: its yes counts, and a broad rule is still PC only', () => {
    start({})
    const own = { local: false, confirm: ['progress.rules'], path: 'progress.rules' }
    savePermissionsBody(body({ allow: ['Bash(git add:*)'] }), own)
    expect(saved().allow).toEqual(['Bash(git add:*)'])
    // The question it would have asked is its own path, not the permissions page's.
    start({})
    expect(asked(() => savePermissionsBody(body({ allow: ['Bash(git add:*)'] }), { local: true, path: 'progress.rules' }))!.map(c => c.path)).toEqual(['progress.rules'])
    // The permissions page's yes is not a yes for it.
    expect(status(() => savePermissionsBody(body({ allow: ['Bash(git add:*)'] }), { local: true, confirm: ['permissions'], path: 'progress.rules' }))).toBe(428)
    expect(status(() => savePermissionsBody(body({ allow: ['Bash(npm:*)'] }), own))).toBe(403)
  })

  test('the rules a round adds are narrow: the round button keeps working from a phone', () => {
    for (const rule of ROUND_RULE_NAMES) expect(`${rule} ${broadWhy(rule)}`).toBe(`${rule} null`)
  })

  test('a shell rule is told by its tool, not by a word inside it', () => {
    expect(['Bash', 'Bash(ls:*)', ' PowerShell(Get-Date) ', 'PowerShell'].map(isShellRule)).toEqual([true, true, true, true])
    expect(['BashOutput', 'Read(./Bash/**)', 'WebFetch(domain:bash.org)', 'mcp__bash__run', 'bash(ls)'].map(isShellRule)).toEqual([false, false, false, false, false])
  })
})

// ADR-020 C1: two owners saving the same lists. The page sends what it loaded; the second save is refused.
describe('two owners saving the rules', () => {
  const FILE = join(ROOT, 'bot', '.claude', 'settings.json')
  const saved = () => customRules(JSON.parse(readFileSync(FILE, 'utf8')).permissions)
  const PC = { local: true, confirm: ['permissions'] }
  const presets = () => presetState(JSON.parse(readFileSync(FILE, 'utf8')).permissions)
  beforeEach(() => {
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } })
    writeJson(FILE, { permissions: { allow: ['Read(./a/**)'], ask: [], deny: [] } })
  })

  test('what the page loaded is still what is saved: the save goes through', () => {
    const from = { presets: presets(), custom: saved() }
    savePermissionsBody({ presets: {}, custom: { allow: ['Read(./a/**)', 'Read(./b/**)'], ask: [], deny: [] }, from }, PC)
    expect(saved().allow).toEqual(['Read(./a/**)', 'Read(./b/**)'])
  })

  test('another owner saved in between: 409 with the sentence, and their rule is kept', () => {
    const from = { presets: presets(), custom: saved() }
    // The first owner adds a rule.
    savePermissionsBody({ presets: {}, custom: { allow: ['Read(./a/**)', 'Read(./first/**)'], ask: [], deny: [] }, from }, PC)
    // The second still holds the page as it was.
    const second = { presets: {}, custom: { allow: ['Read(./a/**)', 'Read(./second/**)'], ask: [], deny: [] }, from }
    expect(status(() => savePermissionsBody(second, PC))).toBe(409)
    expect(message(() => savePermissionsBody(second, PC))).toContain('โหลดค่าล่าสุด')
    expect(saved().allow).toEqual(['Read(./a/**)', 'Read(./first/**)'])
  })

  test('a preset changed by the other owner counts too', () => {
    const from = { presets: presets(), custom: saved() }
    savePermissionsBody({ presets: { gh: 'deny' }, custom: saved(), from }, PC)
    expect(status(() => savePermissionsBody({ presets: {}, custom: saved(), from }, PC))).toBe(409)
  })

  test('the order of the presets\' keys is no difference', () => {
    const p = presets()
    const from = { presets: Object.fromEntries(Object.entries(p).reverse()), custom: saved() }
    savePermissionsBody({ presets: {}, custom: { allow: [], ask: [], deny: [] }, from }, PC)
    expect(saved().allow).toEqual([])
  })

  test('a page opened before this check sends no "from": still saved, as before', () => {
    savePermissionsBody({ presets: {}, custom: { allow: ['Read(./c/**)'], ask: [], deny: [] } }, PC)
    expect(saved().allow).toEqual(['Read(./c/**)'])
  })

  test('the 409 comes before the question: nobody is asked to confirm a save that would be refused', () => {
    const from = { presets: presets(), custom: { allow: [], ask: [], deny: [] } }
    expect(status(() => savePermissionsBody({ presets: {}, custom: { allow: ['Bash(npm:*)'], ask: [], deny: [] }, from }, { local: false }))).toBe(409)
  })
})

// ADR-020 C9, the preset path: the git and gh presets are shell rules. One switched away from "deny" puts them in
// reach of every role, exactly as a rule typed by hand does, so it is asked about the same way.
describe('a preset that leaves "deny"', () => {
  const FILE = join(ROOT, 'bot', '.claude', 'settings.json')
  const GIT = ['Bash(git pull:*)', 'Bash(git fetch:*)', 'Bash(git log:*)', 'Bash(git diff:*)', 'Bash(git status:*)', 'Bash(git show:*)', 'Bash(git merge-tree:*)']
  const start = (lists: { allow?: string[]; ask?: string[]; deny?: string[] }) => {
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'] } })
    writeJson(FILE, { permissions: { allow: lists.allow ?? [], ask: lists.ask ?? [], deny: lists.deny ?? [] } })
  }
  const body = (git: string) => ({ presets: { git, gh: 'ask', web: 'ask', edit: 'allow' }, custom: { allow: [], ask: [], deny: [] } })
  const code = (fn: () => unknown) => { try { fn() } catch (e) { return (e as HttpError).status } return 200 }
  const question = (fn: () => unknown) => { try { fn() } catch (e) { return ((e as HttpError).extra?.confirm as { text: string }[] | undefined)?.[0]?.text ?? '' } return '' }

  test('from "deny" to "allow" or "ask": asked first, with the rules named, then saved', () => {
    for (const to of ['allow', 'ask']) {
      start({ deny: GIT })
      expect(`${to} ${code(() => savePermissionsBody(body(to), { local: false }))}`).toBe(`${to} 428`)
      expect(question(() => savePermissionsBody(body(to), { local: false }))).toContain('Bash(git log:*)')
      expect(code(() => savePermissionsBody(body(to), { local: false, confirm: ['permissions'] }))).toBe(200)
      expect(JSON.parse(readFileSync(FILE, 'utf8')).permissions[to]).toContain('Bash(git log:*)')
    }
  })
  test('a preset that was not on "deny" already reached every role: moving it is not asked about, nor is denying one', () => {
    start({ ask: GIT })
    expect(code(() => savePermissionsBody(body('allow'), { local: false }))).toBe(200)
    start({ allow: GIT })
    expect(code(() => savePermissionsBody(body('ask'), { local: false }))).toBe(200)
    expect(code(() => savePermissionsBody(body('deny'), { local: false }))).toBe(200)
    start({ deny: GIT })
    expect(code(() => savePermissionsBody(body('deny'), { local: false }))).toBe(200)
  })
})
