// The role page's "try a right" box (settings-app/lib/roles/check.ts): the answer comes from the real
// guard, run here on a policy of this test's own. The bot's home sits under bot/data, as in
// guard-roles.test.ts: the guard refuses a home in a temp folder.
import './setup'
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { GROUP_IDS, GUARD_GROUPS, RULE_IDS } from '../../settings-app/hooks/guard-rules'
import { CHECK_ACTIONS } from '../../settings-app/lib/contract/roles'
import { callOf, checkRights, groupOfRule, judgeCall } from '../../settings-app/lib/roles/check'
import { HttpError } from '../../settings-app/lib/store'

const ROOT = resolve(import.meta.dir, '..', '..')
const BOT = join(ROOT, 'bot', 'data', `rights-check-${process.pid}`)
const TMP = mkdtempSync(join(tmpdir(), 'rights-check-test-'))
const LOGS = join(TMP, 'logs')
mkdirSync(BOT, { recursive: true })
mkdirSync(LOGS, { recursive: true })
afterAll(() => {
  rmSync(BOT, { recursive: true, force: true })
  rmSync(TMP, { recursive: true, force: true })
})

const ADMIN = '100000000000000011'
const FOLDER = '100000000000000012'
const NOBODY = '100000000000000013'
const OUT_DIR = 'C:/rights-check-outside'
const person = (role: string, over: Record<string, unknown> = {}) => ({ role, rules: [], tools: [], read: [], write: [], auto: false, ...over })
const POLICY = join(TMP, 'policy.json')
writeFileSync(POLICY, JSON.stringify({ v: 1, home: BOT, logs: LOGS, tools: [], models: ['sonnet'], people: {
  [ADMIN]: person('admin', { rules: [...RULE_IDS] }),
  [FOLDER]: person('folder', { read: [OUT_DIR] }),
} }))
const ask = (who: string, action: (typeof CHECK_ACTIONS)[number], target: string) => judgeCall(POLICY, BOT, who, action, target)
const fails = (fn: () => unknown): HttpError => { try { fn() } catch (e) { return e as HttpError } throw new Error('expected an error') }

describe('what the guard says to one person', () => {
  test('someone with no role reads outside the bot folder: refused, and the answer names the rule and its group', () => {
    expect(ask(NOBODY, 'read', `${OUT_DIR}/a.txt`)).toEqual({ allowed: false, rule: 'read.outside', group: 'files.read' })
  })
  test('the same person inside the bot folder passes', () => {
    expect(ask(NOBODY, 'read', join(BOT, 'notes.md'))).toEqual({ allowed: true, rule: null, group: null })
  })
  test('a folder in the role opens that folder for reading, and nothing else', () => {
    expect(ask(FOLDER, 'read', `${OUT_DIR}/a.txt`).allowed).toBe(true)
    expect(ask(FOLDER, 'write', `${OUT_DIR}/a.txt`)).toEqual({ allowed: false, rule: 'write.outside', group: 'files.write' })
    expect(ask(FOLDER, 'read', 'C:/rights-check-elsewhere/a.txt').rule).toBe('read.outside')
  })
  test('Admin passes what the others do not', () => {
    expect(ask(ADMIN, 'read', `${OUT_DIR}/a.txt`).allowed).toBe(true)
    expect(ask(ADMIN, 'shell', 'rm -rf x').allowed).toBe(true)
  })
  test('a command, a private address and an unknown tool each name their own rule', () => {
    expect(ask(NOBODY, 'shell', 'rm -rf x')).toEqual({ allowed: false, rule: 'shell.any', group: 'shell.any' })
    expect(ask(NOBODY, 'web', 'http://127.0.0.1:7878/')).toEqual({ allowed: false, rule: 'web.private', group: 'web.private' })
    expect(ask(NOBODY, 'tool', 'SomeNewTool')).toEqual({ allowed: false, rule: 'tools.unknown', group: 'tools.other' })
  })
  test('a refusal no role can unlock has no rule', () => {
    expect(ask(ADMIN, 'attach', 'notes.md')).toEqual({ allowed: false, rule: null, group: null })
  })
  test('asking writes no log line', () => expect(readdirSync(LOGS)).toEqual([]))
})

describe('the request', () => {
  test('every choice on the page stands for a tool call', () => {
    for (const a of CHECK_ACTIONS) expect(typeof callOf(a, 'x')[0]).toBe('string')
  })
  test('every rule belongs to a group, and a name that is no rule to none', () => {
    for (const g of GROUP_IDS) for (const r of GUARD_GROUPS[g].rules) expect(groupOfRule(r)).toBe(g)
    expect(groupOfRule('no.such.rule')).toBeNull()
    expect(groupOfRule(null)).toBeNull()
  })
  test('what is not a person, a choice or a target is refused before the guard runs', () => {
    expect(fails(() => checkRights('me', 'read', 'C:/x')).status).toBe(400)
    expect(fails(() => checkRights(NOBODY, 'delete', 'C:/x')).status).toBe(400)
    expect(fails(() => checkRights(NOBODY, 'read', '  ')).status).toBe(400)
    expect(fails(() => checkRights(NOBODY, 'read', 'a\nb')).status).toBe(400)
    expect(fails(() => checkRights(NOBODY, 'read', 'x'.repeat(1001))).status).toBe(400)
    expect(fails(() => checkRights(NOBODY, 'tool', 'not a tool name')).status).toBe(400)
  })
})
