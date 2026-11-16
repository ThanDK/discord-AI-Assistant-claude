// The arch-literals gate (docs/ADR-022-root-cause-restructure.md; docs/review/architecture-2026-11-16/PLAN.md
// section 5, rule R2): a value of an outside owner (Claude Code, Discord, the Discord plugin, the bot's commands) is
// written only in the file that owns it. Today's counts are in baseline.literals.json. The test fails when one
// differs in either direction, so a fix lowers the number in the same commit and the work ends when all are 0.
// Run: bun test ./tests/arch/literals.test.ts
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FIRST_OWNERS, RULES, difference, loadFacts, refusals, scanSource, scanTree, withFirstEntries, type Hit, type Rule, type RuleBaseline } from './literals-lib'

const ROOT = resolve(import.meta.dir, '..', '..')
const BASELINE_FILE = 'tests/arch/baseline.literals.json'
const baseline: { rules: Partial<Record<Rule, RuleBaseline>> } = JSON.parse(readFileSync(join(ROOT, BASELINE_FILE), 'utf8'))
// Read and scanned once for the whole file, at load: about 150 files, well under a second.
const facts = loadFacts(ROOT)
const hits = scanTree(ROOT, facts)
const ofRule = (rule: Rule) => hits.filter(h => h.rule === rule)

describe("arch-literals: an outside owner's values only in its owner (R2)", () => {
  test('the baseline holds every rule and nothing else', () => {
    expect(Object.keys(baseline.rules).sort()).toEqual([...RULES].sort())
  })

  for (const rule of RULES) {
    test(rule, () => {
      const message = difference(rule, ofRule(rule), baseline.rules[rule], BASELINE_FILE)
      if (message) throw new Error(message)
    })
  }

  // An owner that moved takes its values with it, so the new file must be named the owner; a counted file that is
  // gone shows above as a count gone down.
  test('every owner the baseline names is still there, none is also counted, and no count is 0', () => {
    const problems: string[] = []
    for (const [rule, b] of Object.entries(baseline.rules)) {
      if (!b) continue
      for (const f of b.owners) {
        if (!existsSync(join(ROOT, f))) problems.push(`${rule}: the owner ${f} is gone; name the file that holds the values now`)
        if (Object.hasOwn(b.counts, f)) problems.push(`${rule}: ${f} is an owner and also counted`)
      }
      for (const [f, n] of Object.entries(b.counts)) if (!Number.isInteger(n) || n < 1) problems.push(`${rule}: ${f} has ${n}; delete an entry at 0`)
    }
    expect(problems).toEqual([])
  })
})

// The gate is only as good as what it finds. These feed it small made-up files, never the app's own, and take every
// value from the same facts the gate uses, so nothing here is one more list of models or commands.
describe('the arch-literals scanner', () => {
  const scan = (code: string) => scanSource('x.ts', code, facts).map(h => `${h.rule} ${h.line}`)
  const family = [...facts.aliases].find(a => facts.families.has(a))!
  const common = [...facts.aliases].find(a => !facts.families.has(a))!
  const id = [...facts.ids][0]
  const [e1, e2] = [...facts.efforts].filter(e => !facts.effortOnly.has(e))
  const effortOnly = [...facts.effortOnly][0]
  const riskOnly = [...facts.riskOnly][0]
  const command = [...facts.commands][0]
  const hyphened = [...facts.bareCommands].find(c => c.includes('-'))!
  const [plain1, plain2] = [...facts.bareCommands].filter(c => !c.includes('-'))

  test('the facts were read from their sources', () => {
    expect([family, common, id, e1, e2, effortOnly, riskOnly, command, hyphened, plain1, plain2].every(v => typeof v === 'string' && v.length > 0)).toBe(true)
  })

  test('a comment never counts; the same value in code does', () => {
    expect(scan(`// '${id}' '${command}' mcp__plugin_discord_x c.type === 15 ['${e1}', '${e2}']\n/* m === '${family}' */\nconst a = 1`)).toEqual([])
    expect(scan(`const a = '${id}'`)).toEqual(['model-names 1'])
  })

  test('a model id Claude Code has not listed yet counts by its shape', () => {
    expect(scan(`const a = 'claude-zeta-9-1'`)).toEqual(['model-names 1'])
    expect(scan(`const a = 'claude-info'`)).toEqual([])
  })

  test('an alias counts in a list, a union, object keys, a comparison or a regular expression, not alone', () => {
    expect(scan(`const a = '${family}'; f.x('${family}')`)).toEqual([])
    expect(scan(`const a = ['${family}']`)).toEqual(['model-names 1'])
    expect(scan(`type A = '${family}' | 'x'`)).toEqual(['model-names 1'])
    expect(scan(`const a = { ${family}: 1 }`)).toEqual(['model-names 1'])
    expect(scan(`if (m === '${family}') {}`)).toEqual(['model-names 1'])
    expect(scan(`const r = /^(${family}|x)$/`)).toEqual(['model-names 1'])
  })

  test('an alias that is also a common word counts only beside a model name or compared with a model', () => {
    expect(scan(`const a = { ${common}: 1, b: 2 }; const r = /^(${common}|simple)$/; if (style === '${common}') {}`)).toEqual([])
    expect(scan(`const a = ['${common}', '${family}']`)).toEqual(['model-names 1', 'model-names 1'])
    expect(scan(`if (cfg.model === '${common}') {}`)).toEqual(['model-names 1'])
  })

  test('effort levels count as one set of two or more, never one alone or the risk scale', () => {
    expect(scan(`const a = { risk: '${e1}' }; const b = ['${e1}']`)).toEqual([])
    expect(scan(`const a = ['${e1}', '${e2}', '${riskOnly}']`)).toEqual([])
    expect(scan(`const a = ['${e1}', '${e2}']`)).toEqual(['effort-sets 1'])
    expect(scan(`const a = ['${e1}', '${riskOnly}', '${effortOnly}']`)).toEqual(['effort-sets 1'])
    expect(scan(`type E = '${e1}' | '${e2}'`)).toEqual(['effort-sets 1'])
    expect(scan(`const o = { inherit: 0, ${e1}: 1, ${effortOnly}: 2 }`)).toEqual(['effort-sets 1'])
    expect(scan(`const r = /^(${e1}|${e2})$/`)).toEqual(['effort-sets 1'])
  })

  test('a Discord channel-type number counts beside .type, also through a constant of the same file', () => {
    expect(scan(`if (c.type === 15) {}`)).toEqual(['discord-channel-types 1'])
    expect(scan(`const DM = 1\nif (ch.type !== DM) {}`)).toEqual(['discord-channel-types 1'])
    expect(scan(`const T = [10, 11]\nconst r = T.includes(ch.type)`)).toEqual(['discord-channel-types 1', 'discord-channel-types 1'])
    expect(scan(`switch (ch?.type) { case 0: break }`)).toEqual(['discord-channel-types 1'])
    expect(scan(`const n = 15; if (x.kind === 15 || c.type === 'user') {}`)).toEqual([])
  })

  test('the plugin prefix counts in a string, a template and a regular expression', () => {
    expect(scan('const a = \'mcp__plugin_discord_discord__reply\'; const b = `mcp__plugin_discord_discord__${t}`; const r = /^mcp__plugin_discord_/'))
      .toEqual(['discord-plugin-prefix 1', 'discord-plugin-prefix 1', 'discord-plugin-prefix 1'])
  })

  test('a command id counts at the start of a string only', () => {
    expect(scan(`const a = '${command}'`)).toEqual(['command-ids 1'])
    expect(scan('const e = `' + command + ' ${x}`')).toEqual(['command-ids 1'])
    expect(scan(`const b = '/api${command}'; const c = 'type ${command}'; const d = '${command}er'`)).toEqual([])
  })

  test('a model alias as a default value counts; "default" only where the value is named for a model', () => {
    expect(scan(`const s = z.enum(M).default('${family}')`)).toEqual(['model-defaults 1'])
    expect(scan(`const o = { default: '${family}' }`)).toEqual(['model-defaults 1'])
    expect(scan(`const o = { model: z.string().default('${common}') }`)).toEqual(['model-defaults 1'])
    expect(scan(`const o = { model: { default: '${common}' } }`)).toEqual(['model-defaults 1'])
    expect(scan(`const o = { mode: z.string().default('${common}'), push: { default: '${common}' } }`)).toEqual([])
    expect(scan(`const a = f('${family}'); const b = { value: '${family}' }; const c = z.string().default('x')`)).toEqual([])
  })

  test('a command id without its slash counts with a hyphen anywhere, a plain word only where it is a command', () => {
    expect(scan(`const a = '${hyphened}'`)).toEqual(['command-ids-bare 1'])
    expect(scan(`type A = '${hyphened}' | 'x'`)).toEqual(['command-ids-bare 1'])
    expect(scan(`const a = ['${plain1}', '${plain2}']`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`const s = new Set(['${plain1}', '${hyphened}'])`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`type C = '${plain1}' | '${plain2}'`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`if (i.data.name === '${plain1}') {}`)).toEqual(['command-ids-bare 1'])
    expect(scan(`if ('${plain1}' !== commandName) {}`)).toEqual(['command-ids-bare 1'])
    expect(scan(`switch (cmd.name) { case '${plain1}': break }`)).toEqual(['command-ids-bare 1'])
    expect(scan(`const d = { name: '${plain1}', type: 1 }`)).toEqual(['command-ids-bare 1'])
  })

  test('a plain command word elsewhere is a word, not a command', () => {
    expect(scan([
      `const a = '${plain1}'`,
      `const b = ['${plain1}', 'other']`,
      `type T = '${plain1}' | 'other'`,
      `if (mode === '${plain1}') {}`,
      `switch (state) { case '${plain1}': break }`,
      `const o = { kind: '${plain1}', label: '${plain2}' }`,
      `type N = { name: '${plain1}' }`,
      `const api = { ${plain1}: '/a', ${plain2}: '/b', other: '/c' }`,
    ].join('\n'))).toEqual([])
  })

  // lib/tunnel.ts 'off' | 'starting' | 'on' | 'error' and the pages' 'on' | 'mid' | 'off' are states, not commands:
  // a set with any member that is no command id is not a set of commands, and no list of exceptions is kept.
  test('a set with any member that is no command id is a set of something else; a set of only command ids counts', () => {
    expect(scan(`type S = '${plain2}' | 'starting' | '${plain1}' | 'error'; const a = ['${plain1}', 'mid', '${plain2}']`)).toEqual([])
    expect(scan(`type C = '${plain1}' | '${plain2}' | '${hyphened}'`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`if (['${plain1}', '${plain2}'].includes(x)) {}`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
  })

  // On purpose: with no list of exceptions, a switch typed as exactly /on and /off reads as two commands. Nothing in
  // the app writes one today; a switch is a boolean (docs/TESTING.md, "ที่ตัวนับรู้แต่ยังนับเกิน").
  test("a set of only /on and /off counts as two commands, with or without undefined beside them", () => {
    const [on, off] = ['on', 'off']
    expect(facts.bareCommands.has(on) && facts.bareCommands.has(off)).toBe(true)
    expect(scan(`type S = '${on}' | '${off}' | undefined`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`const a = ['${on}', '${off}']`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`const o = { ${on}: 1, ${off}: 2 }`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
  })

  test('a command as the id: of an object, compared with cmd, or among object keys that are all command ids counts', () => {
    expect(scan(`const c = { id: '${plain1}', run }`)).toEqual(['command-ids-bare 1'])
    expect(scan(`if (cmd === '${plain1}') {}`)).toEqual(['command-ids-bare 1'])
    expect(scan(`const m = { ${plain1}: 1, ${plain2}: 2, '${hyphened}': 3 }`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1', 'command-ids-bare 1'])
    expect(scan(`type M = { ${plain1}: () => void; ${plain2}: () => void }`)).toEqual(['command-ids-bare 1', 'command-ids-bare 1'])
  })

  test('a rule with no entry says how to add it; --add-missing takes the owners of the rule it splits from', () => {
    expect(difference('command-ids-bare', [], undefined, BASELINE_FILE)).toContain('bun tests/arch/literals-lib.ts --add-missing')
    const hit = (rule: Rule, file: string): Hit => ({ rule, file, line: 1, col: 1, text: '"x"', why: 'made up' })
    const hits = [hit('command-ids-bare', 'owner.ts'), hit('command-ids-bare', 'a.ts'), hit('command-ids-bare', 'a.ts'), hit('model-names', 'b.ts')]
    const known = { 'command-ids': { owners: ['owner.ts'], counts: {} }, 'model-names': { owners: [], counts: { 'b.ts': 1 } } }
    const first = withFirstEntries(hits, known)
    expect(FIRST_OWNERS['command-ids-bare']).toBe('command-ids')
    expect(first['command-ids-bare']).toEqual({ owners: ['owner.ts'], counts: { 'a.ts': 2 } })
    expect(first['model-names']).toBe(known['model-names'])
    expect(Object.keys(first)).toEqual([...RULES])
  })

  test('--write takes lower counts only: a rule with no entry, a new file or a higher count is refused', () => {
    const hit = (file: string): Hit => ({ rule: 'model-names', file, line: 1, col: 1, text: '"x"', why: 'made up' })
    const all = (counts: Record<string, number>) => Object.fromEntries(RULES.map(r => [r, { owners: ['own.ts'], counts: r === 'model-names' ? counts : {} }]))
    expect(refusals([hit('a.ts'), hit('own.ts')], all({ 'a.ts': 2 }))).toEqual([])
    expect(refusals([hit('a.ts'), hit('a.ts'), hit('a.ts')], all({ 'a.ts': 2 }))).toEqual(['model-names: a.ts went up'])
    expect(refusals([hit('c.ts')], all({ 'a.ts': 2 }))).toEqual(['model-names: c.ts went up'])
    expect(refusals([], { ...all({}), 'model-defaults': undefined })).toEqual(['model-defaults has no entry'])
  })

  test('a count that goes up or down fails, with file:line of each literal and how to lower the baseline', () => {
    const hit: Hit = { rule: 'model-names', file: 'a.ts', line: 3, col: 5, text: '"x"', why: 'made up' }
    expect(difference('model-names', [hit], { owners: [], counts: { 'a.ts': 1 } })).toBe('')
    expect(difference('model-names', [hit], { owners: ['a.ts'], counts: {} })).toBe('')
    const up = difference('model-names', [hit], { owners: [], counts: {} }, BASELINE_FILE)
    for (const part of ['a.ts: baseline 0, now 1', 'a.ts:3:5', 'Went up', 'never raised']) expect(up).toContain(part)
    expect(up).not.toContain('last resort')
    const down = difference('model-names', [hit], { owners: [], counts: { 'a.ts': 2 } }, BASELINE_FILE)
    for (const part of ['a.ts: baseline 2, now 1', 'a.ts:3:5', 'Went down', BASELINE_FILE]) expect(down).toContain(part)

    // The same on the real scan: a baseline one above or one below what is measured fails and points at the lines.
    let checked = 0
    for (const rule of RULES) {
      const base = baseline.rules[rule]
      const [file, n] = Object.entries(base?.counts ?? {})[0] ?? []
      if (!base || !file || n === undefined) continue
      const first = ofRule(rule).find(h => h.file === file)
      if (!first) continue // that file's count went down to 0 since the baseline: the rule's own test above says so
      for (const doctored of [n + 1, n - 1]) {
        const message = difference(rule, ofRule(rule), { ...base, counts: { ...base.counts, [file]: doctored } })
        expect(message).toContain(`${file}:${first.line}:${first.col}`)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
})
