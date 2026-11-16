// The role page's "try a right" box (settings-app/lib/roles/check.ts): the answer comes from the real
// guard, run here on a policy of this test's own. The bot's home sits under bot/data, as in
// guard-roles.test.ts: the guard refuses a home in a temp folder.
import './setup'
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from './temp'
import { GROUP_IDS, GUARD_GROUPS, RULE_IDS } from '../../settings-app/hooks/guard-rules'
import { CHECK_ACTIONS } from '../../settings-app/lib/contract/roles'
import { callOf, checkRights, groupOfRule, judgeCall } from '../../settings-app/lib/roles/check'
import { compilePeople, rulesOf } from '../../settings-app/lib/roles/compile'
import type { RoleDef } from '../../settings-app/lib/settings/schema/roles'
import { HttpError } from '../../settings-app/lib/infra/http-error'
import { heavy } from '../pool'

// This file starts programs one after another inside its tests: it holds one of the PC's places meanwhile
// (tests/pool.ts), so a parallel run does not start more programs at once than the PC can.
heavy()

const ROOT = resolve(import.meta.dir, '..', '..')
const BOT = join(ROOT, 'bot', 'data', `rights-check-${process.pid}`)
const TMP = tempDir('rights-check-test-')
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

// The role page says, behind its "?", what everyone may do before any role unlocks anything
// (core/i18n/roles.ts baseRights). Each part of that sentence is asked of the real guard here, as a
// person with no role, so the page cannot say more than the guard gives.
describe('what a person may do with nothing unlocked, as the role page says it', () => {
  const INBOX = join(process.env.DISCORD_STATE_DIR!, 'inbox')
  for (const [what, action, target, allowed] of [
    ['reads a file in the bot folder', 'read', join(BOT, 'notes.md'), true],
    ['writes a file in the bot folder', 'write', join(BOT, 'notes.md'), true],
    ['but not the bot\'s standing instructions', 'write', join(BOT, 'CLAUDE.md'), false],
    ['nor its settings', 'write', join(BOT, '.claude', 'settings.json'), false],
    // Where the steps of /progress-record live (bot/.claude/progress-record.md): read by anyone the bot
    // answers, rewritten by nobody who has not unlocked the protected files.
    ['reads the steps of /progress-record', 'read', join(BOT, '.claude', 'progress-record.md'), true],
    ['but does not rewrite them', 'write', join(BOT, '.claude', 'progress-record.md'), false],
    ['reads a Discord attachment', 'read', join(INBOX, 'picture.png'), true],
    ['but does not write there', 'write', join(INBOX, 'picture.png'), false],
    ['reads nothing outside', 'read', `${OUT_DIR}/a.txt`, false],
    ['writes nothing outside', 'write', `${OUT_DIR}/a.txt`, false],
    ['attaches a file of the bot folder to a Discord message', 'attach', join(BOT, 'notes.md'), true],
    ['but not one from outside', 'attach', `${OUT_DIR}/a.txt`, false],
    ['searches the web', 'tool', 'WebSearch', true],
    ['opens a public page', 'web', 'https://example.com/', true],
    ['but not one on this PC', 'web', 'http://127.0.0.1:7878/', false],
    ['reads a Discord room', 'tool', 'mcp__plugin_discord_discord__fetch_messages', true],
    ['runs no command the permissions page does not list', 'shell', 'rm -rf x', false],
    ['uses no tool the guard does not know', 'tool', 'SomeNewTool', false],
  ] as [string, (typeof CHECK_ACTIONS)[number], string, boolean][]) {
    test(what, () => expect(ask(NOBODY, action, target).allowed).toBe(allowed))
  }
})

// The "advanced" part of a role on the page: tool names, and rules ticked one by one. From what the
// page saves (a role, and who holds it), through the same compile step the app uses, to the real guard.
describe('the advanced part of a role, from what the page saves to the real guard', () => {
  const NAMED = '100000000000000014'
  const ONE_RULE = '100000000000000015'
  const def = (over: Partial<RoleDef>): RoleDef => ({ label: 'x', commands: ['chat'], groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask', ...over })
  const defs = { named: def({ tools: ['Skill', 'mcp__github__*'] }), one: def({ rules: ['web.private'] }), model: def({ rules: ['agents.model'] }) }
  const advanced = join(TMP, 'advanced.json')
  writeFileSync(advanced, JSON.stringify({ v: 1, home: BOT, logs: LOGS, tools: [], models: ['sonnet'], people: compilePeople(defs, { [NAMED]: { role: 'named' }, [ONE_RULE]: { role: 'one' } }) }))
  const say = (who: string, action: (typeof CHECK_ACTIONS)[number], target: string) => judgeCall(advanced, BOT, who, action, target)

  test('a tool named in the role passes, by its name or by its server', () => {
    expect(say(NAMED, 'tool', 'Skill').allowed).toBe(true)
    expect(say(NAMED, 'tool', 'mcp__github__create_pr').allowed).toBe(true)
  })
  test('a tool the role does not name stays shut, and so does everything else', () => {
    expect(say(NAMED, 'tool', 'mcp__gitlab__create_mr')).toEqual({ allowed: false, rule: 'tools.unknown', group: 'tools.other' })
    expect(say(NAMED, 'shell', 'echo hi').allowed).toBe(false)
    expect(say(NAMED, 'read', `${OUT_DIR}/a.txt`).rule).toBe('read.outside')
  })
  test('the same tool for someone whose role does not name it is refused', () => {
    expect(say(ONE_RULE, 'tool', 'Skill')).toEqual({ allowed: false, rule: 'tools.unknown', group: 'tools.other' })
    expect(say(NOBODY, 'tool', 'Skill').allowed).toBe(false)
  })
  test('one rule ticked alone opens that rule', () => {
    expect(say(ONE_RULE, 'web', 'http://192.168.1.10/').allowed).toBe(true)
    expect(say(NAMED, 'web', 'http://192.168.1.10/')).toEqual({ allowed: false, rule: 'web.private', group: 'web.private' })
  })
  test('and no other rule: files, commands and other tools stay shut', () => {
    expect(say(ONE_RULE, 'read', `${OUT_DIR}/a.txt`).rule).toBe('read.outside')
    expect(say(ONE_RULE, 'write', `${OUT_DIR}/a.txt`).rule).toBe('write.outside')
    expect(say(ONE_RULE, 'shell', 'echo hi').rule).toBe('shell.any')
  })
  test('a rule ticked alone does not bring the rest of its group', () => {
    expect(rulesOf(defs.model)).toEqual(['agents.model'])
    expect(GUARD_GROUPS.agents.rules.length).toBeGreaterThan(1)
  })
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
