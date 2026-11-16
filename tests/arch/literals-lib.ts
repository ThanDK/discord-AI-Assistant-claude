// The arch-literals gate (docs/review/architecture-2026-11-16/PLAN.md section 5, rule R2): a value that belongs to
// an outside owner (Claude Code's model names and effort levels, Discord's channel-type numbers, the Discord
// plugin's tool prefix, the bot's command ids) should be written only in the one file that owns it. This file finds
// those values in the app's code with the TypeScript compiler, so a comment never counts, only code does.
// literals.test.ts holds what it finds to baseline.literals.json.
//
// It keeps no list of the values themselves, which would be one more copy to drift. The model names and effort
// levels come from tests/claude-models-fixture.ts (what Claude Code listed), and the command ids from the files that
// hold them today (ROLE_COMMANDS in lib/settings/schema/roles.ts, the slash commands in lib/slash.ts). The risk
// scale, which shares three words with the effort levels, comes from lib/settings/meta.ts. Those files are read
// as text and never imported: lib/slash.ts loads lib/store.ts, which sets up real folders when it is imported.
import ts from 'typescript'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CLAUDE_MODELS } from '../claude-models-fixture'

export const RULES = ['model-names', 'effort-sets', 'discord-channel-types', 'discord-plugin-prefix', 'command-ids'] as const
export type Rule = (typeof RULES)[number]
export type Hit = { rule: Rule; file: string; line: number; col: number; text: string; why: string }
export type RuleBaseline = { owners: string[]; counts: Record<string, number> }
type Facts = {
  ids: Set<string> // full model ids Claude Code listed ("claude-opus-5-5")
  aliases: Set<string> // the values that are not a full id ("opus", "default")
  families: Set<string> // the family word of each id ("opus" from "claude-opus-5-5")
  efforts: Set<string> // every effort level any model takes
  riskOnly: Set<string> // risk words that are not effort levels ("critical")
  effortOnly: Set<string> // effort levels that are not risk words ("xhigh", "max")
  commands: Set<string> // "/help", "/progress-record", ...
}

// Fable's note on the plan: a model Claude Code adds tomorrow is not in the fixture yet, so a string shaped like a
// model id counts too, not only the ids the fixture knows.
const MODEL_SHAPE = /^claude-[a-z]+-\d[\w.-]*$/
// The start of every tool name of the Discord plugin (hooks/guard.ts SAFE_TOOLS).
const PLUGIN_PREFIX = 'mcp__plugin_discord'
// The app's own code. Tests are left out: they hold these values on purpose, to check the app against them.
const SCOPE_DIRS = ['settings-app/lib', 'settings-app/routes', 'settings-app/cli', 'settings-app/hooks', 'settings-app/web/src/app']
const SCOPE_FILES = ['settings-app/server.ts']
// Where the facts are read from today. S7a moves the command list into commands/: loadFacts then fails and says so,
// rather than finding no command and counting zero.
const SOURCES = { roles: 'settings-app/lib/settings/schema/roles.ts', slash: 'settings-app/lib/slash.ts', meta: 'settings-app/lib/settings/meta.ts' }

const COMPARE = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken])
const MEMBERSHIP = new Set(['includes', 'has', 'indexOf'])

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const unwrap = (e: ts.Expression): ts.Expression => {
  while (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e) || ts.isTypeAssertionExpression(e) || ts.isNonNullExpression(e)) e = e.expression
  return e
}
const keyText = (name: ts.PropertyName | undefined): string | undefined =>
  name && (ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)) ? name.text : undefined

// Every `const NAME = ...` of a file, by name: what a channel-type constant or a fact's list was set to.
function constsOf(sf: ts.SourceFile): Map<string, ts.Expression[]> {
  const out = new Map<string, ts.Expression[]>()
  const walk = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isVariableDeclarationList(n.parent) && n.parent.flags & ts.NodeFlags.Const)
      out.set(n.name.text, [...(out.get(n.name.text) ?? []), unwrap(n.initializer)])
    ts.forEachChild(n, walk)
  }
  walk(sf)
  return out
}

function readSource(root: string, rel: string): ts.SourceFile {
  const path = join(root, rel)
  if (!existsSync(path)) throw new Error(`arch-literals reads its facts from ${rel}, which is gone. Point SOURCES in tests/arch/literals-lib.ts at the file that holds them now.`)
  return parse(rel, readFileSync(path, 'utf8'))
}
function listIn(root: string, rel: string, name: string): ts.ArrayLiteralExpression {
  const init = constsOf(readSource(root, rel)).get(name)?.[0]
  if (!init || !ts.isArrayLiteralExpression(init)) throw new Error(`arch-literals could not find the list ${name} in ${rel}. If it moved, point SOURCES in tests/arch/literals-lib.ts at its new file.`)
  return init
}
const stringsIn = (a: ts.ArrayLiteralExpression) => a.elements.filter(ts.isStringLiteralLike).map(e => e.text)

export function loadFacts(root: string): Facts {
  const aliases = new Set(CLAUDE_MODELS.map(m => m.value).filter(v => !MODEL_SHAPE.test(v)))
  const ids = new Set(CLAUDE_MODELS.flatMap(m => [m.value, m.resolved]).filter(v => v && !aliases.has(v)))
  const efforts = new Set(CLAUDE_MODELS.flatMap(m => m.levels))
  const risks = new Set(stringsIn(listIn(root, SOURCES.meta, 'RISKS')))
  const roleCommands = stringsIn(listIn(root, SOURCES.roles, 'ROLE_COMMANDS')).filter(c => c.startsWith('/'))
  // Only each command's own `name`: its options have names too ("minutes", "all").
  const slashNames = listIn(root, SOURCES.slash, 'DEFS').elements.flatMap(e => {
    if (!ts.isObjectLiteralExpression(e)) return []
    const p = e.properties.find(p => ts.isPropertyAssignment(p) && keyText(p.name) === 'name')
    return p && ts.isPropertyAssignment(p) && ts.isStringLiteralLike(p.initializer) ? [`/${p.initializer.text}`] : []
  })
  const families = new Set([...ids].map(id => /^claude-([a-z]+)-/.exec(id)?.[1] ?? '').filter(Boolean))
  const facts: Facts = {
    ids, aliases, families, efforts,
    riskOnly: new Set([...risks].filter(r => !efforts.has(r))),
    effortOnly: new Set([...efforts].filter(e => !risks.has(e))),
    commands: new Set([...roleCommands, ...slashNames]),
  }
  const empty = Object.entries({ ids, aliases, efforts, risks, 'ROLE_COMMANDS': roleCommands, 'DEFS names': slashNames }).filter(([, v]) => !(Array.isArray(v) ? v.length : v.size)).map(([k]) => k)
  if (empty.length) throw new Error(`arch-literals read no ${empty.join(', ')}: a source moved or changed shape, so the gate would count nothing.`)
  return facts
}

const short = (t: string) => JSON.stringify(t.replace(/\s+/g, ' ').slice(0, 70))

// Every literal of one file that one of the rules counts. `file` is only the name the hits carry.
export function scanSource(file: string, text: string, facts: Facts): Hit[] {
  const sf = parse(file, text)
  const consts = constsOf(sf)
  const hits = new Map<string, Hit>()
  const add = (rule: Rule, node: ts.Node, shown: string, why: string) => {
    const pos = node.getStart(sf)
    const key = `${rule}|${pos}|${shown}`
    if (hits.has(key)) return
    const { line, character } = sf.getLineAndCharacterOfPosition(pos)
    hits.set(key, { rule, file, line: line + 1, col: character + 1, text: short(shown), why })
  }

  // Effort names count as a set: one alone is also a risk word (settings/meta.ts RISKS). A set that names a
  // risk-only word ("critical") and no effort-only one ("xhigh", "max") is the risk scale, not the effort levels.
  const effortSet = (node: ts.Node, names: string[], where: string) => {
    if (names.filter(x => facts.efforts.has(x)).length < 2) return
    if (names.some(x => facts.riskOnly.has(x)) && !names.some(x => facts.effortOnly.has(x))) return
    add('effort-sets', node, names.join(' | '), `effort levels ${where}`)
  }
  // An alias counts in a list, a union type, a set of object keys or a comparison: alone, as in `.default('sonnet')`,
  // it does not (the task's rule). An alias that is no family's name ("default") is also a common word (git's
  // push.default, a schema's `default` key), so it counts only beside another model name in the same set, or
  // compared with something named for a model.
  const isModelName = (t: string) => facts.ids.has(t) || MODEL_SHAPE.test(t) || facts.families.has(t)
  const aliasPlace = (n: ts.Node): string => {
    const p = n.parent
    if (ts.isArrayLiteralExpression(p)) return 'in an array'
    if (ts.isLiteralTypeNode(p) && ts.isUnionTypeNode(p.parent)) return 'in a union type'
    if ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isMethodDeclaration(p)) && p.name === n) return 'as an object key'
    if (ts.isBinaryExpression(p) && COMPARE.has(p.operatorToken.kind)) return 'in a comparison'
    if (ts.isCaseClause(p) && p.expression === n) return 'in a switch case'
    if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && MEMBERSHIP.has(p.expression.name.text) && p.arguments.some(a => a === n)) return 'in a membership test'
    return ''
  }
  const comparedWithModel = (n: ts.Node) => {
    const p = n.parent
    return ts.isBinaryExpression(p) && COMPARE.has(p.operatorToken.kind) && /model/i.test((p.left === n ? p.right : p.left).getText(sf))
  }
  const modelName = (node: ts.Node, t: string, place: string) => {
    if (facts.ids.has(t)) add('model-names', node, t, 'a model id Claude Code lists')
    else if (MODEL_SHAPE.test(t)) add('model-names', node, t, 'shaped like a model id')
    else if (facts.aliases.has(t) && place && (facts.families.has(t) || comparedWithModel(node))) add('model-names', node, t, `a model alias ${place}`)
  }
  // The other half of the rule for "default": in a set that also holds a model name.
  const commonAliases = (members: { node: ts.Node; text: string }[], where: string) => {
    if (!members.some(m => isModelName(m.text))) return
    for (const m of members) if (facts.aliases.has(m.text) && !facts.families.has(m.text)) add('model-names', m.node, m.text, `a model alias ${where}, beside other model names`)
  }
  const command = (node: ts.Node, t: string) => {
    const m = /^\/[a-z][a-z0-9-]*/.exec(t)
    if (m && facts.commands.has(m[0])) add('command-ids', node, t, `the command ${m[0]}`)
  }
  const pluginPrefix = (node: ts.Node, t: string) => { if (t.includes(PLUGIN_PREFIX)) add('discord-plugin-prefix', node, t, 'the Discord plugin tool prefix') }

  // Discord's channel-type numbers: a number compared with or assigned to a `.type`, a case of a switch on one, or
  // a list checked against one. A constant of the same file counts where its number is written (one hop only).
  const isTypeAccess = (e: ts.Expression): boolean => {
    e = unwrap(e)
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'Number' && e.arguments.length === 1) e = unwrap(e.arguments[0])
    return (ts.isPropertyAccessExpression(e) && e.name.text === 'type') || (ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression) && e.argumentExpression.text === 'type')
  }
  const channelNumbers = (e: ts.Expression, why: string, hop = true) => {
    e = unwrap(e)
    if (ts.isNumericLiteral(e)) add('discord-channel-types', e, e.text, why)
    else if (ts.isArrayLiteralExpression(e)) for (const x of e.elements) channelNumbers(x, why, false)
    else if (ts.isNewExpression(e) && e.arguments?.length) channelNumbers(e.arguments[0], why, false)
    else if (ts.isIdentifier(e) && hop) for (const init of consts.get(e.text) ?? []) channelNumbers(init, `${why}, through the constant ${e.text}`, false)
  }

  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n)) {
      modelName(n, n.text, aliasPlace(n))
      pluginPrefix(n, n.text)
      command(n, n.text)
    } else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      pluginPrefix(n, n.text)
      if (ts.isTemplateHead(n)) command(n, n.text)
    } else if (n.kind === ts.SyntaxKind.RegularExpressionLiteral) {
      // A regular expression is code too: its alternatives, such as (haiku|sonnet|opus|fable), are a set.
      const re = (n as ts.RegularExpressionLiteral).text
      pluginPrefix(n, re)
      for (const g of re.matchAll(/\((?:\?:)?([\w-]+(?:\|[\w-]+)+)\)/g)) {
        const names = g[1].split('|')
        for (const name of names) modelName(n, name, 'in a regular expression')
        commonAliases(names.map(text => ({ node: n, text })), 'in a regular expression')
        effortSet(n, names, 'in a regular expression')
      }
    } else if (ts.isArrayLiteralExpression(n)) {
      const members = n.elements.filter(ts.isStringLiteralLike).map(e => ({ node: e, text: e.text }))
      commonAliases(members, 'in an array')
      effortSet(n, members.map(m => m.text), 'in an array')
    } else if (ts.isUnionTypeNode(n)) {
      const members = n.types.flatMap(t => (ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal) ? [{ node: t.literal, text: t.literal.text }] : []))
      commonAliases(members, 'in a union type')
      effortSet(n, members.map(m => m.text), 'in a union type')
    } else if (ts.isObjectLiteralExpression(n) || ts.isTypeLiteralNode(n)) {
      const members: { node: ts.Node; text: string }[] = []
      for (const m of ts.isObjectLiteralExpression(n) ? n.properties : n.members) {
        const name = m.name
        const k = keyText(name)
        if (name === undefined || k === undefined) continue // a spread or a call signature has no key
        members.push({ node: name, text: k })
        // A quoted key is a string literal and is counted where it stands; a bare one is counted here.
        if (ts.isIdentifier(name) && facts.families.has(k) && facts.aliases.has(k)) add('model-names', name, k, 'a model alias as an object key')
      }
      commonAliases(members, 'as an object key')
      effortSet(n, members.map(m => m.text), 'as object keys')
    } else if (ts.isBinaryExpression(n) && (COMPARE.has(n.operatorToken.kind) || n.operatorToken.kind === ts.SyntaxKind.EqualsToken)) {
      if (isTypeAccess(n.left)) channelNumbers(n.right, 'beside .type')
      if (isTypeAccess(n.right)) channelNumbers(n.left, 'beside .type')
    } else if (ts.isSwitchStatement(n) && isTypeAccess(n.expression)) {
      for (const c of n.caseBlock.clauses) if (ts.isCaseClause(c)) channelNumbers(c.expression, 'a case of a switch on .type')
    } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && MEMBERSHIP.has(n.expression.name.text) && n.arguments.length && isTypeAccess(n.arguments[0])) {
      channelNumbers(n.expression.expression, 'a list checked against .type')
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return [...hits.values()].sort((a, b) => a.line - b.line || a.col - b.col)
}

// The files the gate reads, relative to the repo root with forward slashes. A folder that holds no .ts file fails:
// after a move the gate must be pointed at the new place, not quietly count nothing.
function scopeFiles(root: string): string[] {
  const out: string[] = []
  for (const dir of SCOPE_DIRS) {
    if (!existsSync(join(root, dir))) throw new Error(`arch-literals reads ${dir}, which is gone: point SCOPE_DIRS in tests/arch/literals-lib.ts at where its code went.`)
    const found = [...new Bun.Glob('**/*.ts').scanSync({ cwd: join(root, dir) })]
      .map(f => `${dir}/${f.replaceAll('\\', '/')}`)
      .filter(f => !/\.(test|spec)\.ts$/.test(f) && !f.includes('/node_modules/'))
    if (!found.length) throw new Error(`arch-literals found no .ts file under ${dir}.`)
    out.push(...found)
  }
  for (const f of SCOPE_FILES) {
    if (!existsSync(join(root, f))) throw new Error(`arch-literals reads ${f}, which is gone: update SCOPE_FILES in tests/arch/literals-lib.ts.`)
    out.push(f)
  }
  return out.sort()
}

export const scanTree = (root: string, facts: Facts): Hit[] => scopeFiles(root).flatMap(f => scanSource(f, readFileSync(join(root, f), 'utf8'), facts))

// { file: count } of the hits outside the owners, with the files in order.
function countsOf(hits: Hit[], owners: readonly string[] = []): Record<string, number> {
  const out: Record<string, number> = {}
  for (const h of hits) if (!owners.includes(h.file)) out[h.file] = (out[h.file] ?? 0) + 1
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)))
}

// What differs between one rule's hits and its baseline, as the message a failing test prints; '' when equal.
// Either direction fails: a fix that removes a literal lowers the number in the same commit, so the work can end.
export function difference(rule: Rule, hits: Hit[], base: RuleBaseline, baselineFile = 'tests/arch/baseline.literals.json'): string {
  const now = countsOf(hits, base.owners)
  const files = [...new Set([...Object.keys(now), ...Object.keys(base.counts)])].sort()
  const changed = files.filter(f => (now[f] ?? 0) !== (base.counts[f] ?? 0))
  if (!changed.length) return ''
  const lines = [`${rule}: the count changed in ${changed.length} file(s). Owners, which may hold these values: ${base.owners.join(', ') || 'none yet'}.`]
  for (const f of changed) {
    lines.push(`  ${f}: baseline ${base.counts[f] ?? 0}, now ${now[f] ?? 0}`)
    for (const h of hits) if (h.file === f) lines.push(`    ${h.file}:${h.line}:${h.col}  ${h.text}  (${h.why})`)
  }
  const up = changed.some(f => (now[f] ?? 0) > (base.counts[f] ?? 0))
  const down = changed.some(f => (now[f] ?? 0) < (base.counts[f] ?? 0))
  if (up) lines.push(`Went up: take the value from its owner instead of writing it here. Raising the number in ${baselineFile} is the last resort, with the reason in the commit.`)
  if (down) lines.push(`Went down: good. Lower the number in ${baselineFile} under "${rule}" "counts" in this same commit, and delete the file's entry when it reaches 0.`)
  if (up && down) lines.push(`If a file only moved or was renamed, its literals moved with it: rename its key in ${baselineFile} (or its owner entry) instead.`)
  lines.push(`Measured now for these files: ${JSON.stringify(Object.fromEntries(changed.map(f => [f, now[f] ?? 0])))}`)
  return lines.join('\n')
}
