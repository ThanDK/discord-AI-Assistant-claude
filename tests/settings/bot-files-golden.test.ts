// The files the bot reads that stage S3+G1 can change, byte for byte (docs/ADR-022-root-cause-restructure.md,
// stage S3+G1 and "ที่ owner ตัดสินแล้ว" item 5): guard.json (lib/store.ts writeGuardPolicy), the bot's
// .claude/settings.json (writeBotSettings), the round's .claude/progress-settings.json and agent file
// (lib/progress-files.ts writeSettingsFiles), bot.config.json as the app writes it, and what `discord-bot.ps1
// launch-args` would start. The golden (golden/bot-files.json) was made from the code at 63a8fcc, before any S3
// change. Only the test's own temp folder is replaced by a placeholder; every other byte is compared.
//
// Only the cases marked with one of the owner's decisions below may ever change, and each only as its decision
// says: a decision-1 case must be the case that names the default instead (a missing key reads as its default), a
// decision-3 case may only lose its efforts, an S3-rule case only its last levels. Any other case that changes is a
// change to what the bot reads, which S3 promised not to make. After a change made a marked case differ,
// `GOLDEN_WRITE=1 bun test tests/settings/bot-files-golden.test.ts` writes the new golden; it refuses while any other
// case differs, but for a whole row the golden does not hold yet (a case added to the test). The case shaped like the
// real PC never changes.
// First, before any app module: lib/infra/paths.ts fixes its folders when it is first imported (./setup.ts).
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CONFIG, LOCAL, ROOT, TMP, seed, seedModels } from './setup'
import { tempDir } from './temp'
import { CLAUDE_MODELS, infoFileText } from '../claude-models-fixture'
import { RUN_LIMIT_MS, pool, run } from '../pool'
import { botSettingsFile, guardPolicyFile, readBotSettings, readConfig, writeBotSettings, writeConfig, writeGuardPolicy } from '../../settings-app/lib/store'
import { forgetModels } from '../../settings-app/lib/sources/claude-code/info'
import { AGENT_FILE, SETTINGS_FILE, writeSettingsFiles } from '../../settings-app/lib/progress-files'
import { applyChanges } from '../../settings-app/lib/settings/service'
import { defaults } from '../../settings-app/lib/settings/leaves'

const REPO = resolve(import.meta.dir, '..', '..')
const GOLDEN = join(import.meta.dir, 'golden', 'bot-files.json')
const WRITE = process.env.GOLDEN_WRITE === '1'

// The owner's decisions of 2026-11-16 (ADR-022, "ที่ owner ตัดสินแล้ว" item 5, answered "ใช่ทั้ง 4 ข้อ"): the
// only reasons a case here may change.
const DECISION_1 = 'decision 1: a config with no model, effort or round model key takes the new defaults (bot.model default, no effort sent, round inherit)'
const DECISION_3 = 'decision 3: with no list from Claude Code, guard.json names no efforts (no guessing)'
// The owner's decision of 2026-11-16 (ADR-022 "ที่ owner ตัดสินแล้ว" item 6, accepted after S3): a bot effort that no
// model of Claude Code's list takes ('ultra' here) adds no level to guard.json. The code before S3 counted it as
// 'medium', a level written by hand, against the rule of no fixed values.
const S3_UNLISTED_LEVEL = 'owner decision of 2026-11-16: a bot effort Claude Code lists for no model adds no level (no "medium" guess)'
const strip = (text: string) => { const { efforts: _efforts, ...rest } = JSON.parse(text) as Record<string, unknown>; return JSON.stringify(rest) }
const effortsOf = (text: string): string[] => (JSON.parse(text) as { efforts?: string[] }).efforts ?? []
// What decision 3 lets change, and nothing more: the same guard.json without its efforts.
function onlyEffortsGone(was: string | undefined, now: string): boolean {
  if (was === undefined) return true
  return !Object.hasOwn(JSON.parse(now), 'efforts') && strip(was) === strip(now)
}
// What the S3 rule lets change, and nothing more: the same guard.json naming fewer levels, the first ones of the old.
function onlyEffortsFewer(was: string | undefined, now: string): boolean {
  if (was === undefined) return true
  const before = effortsOf(was)
  const after = effortsOf(now)
  return strip(was) === strip(now) && after.length < before.length && after.every((l, i) => before[i] === l)
}

// ---------- the cases ----------

const MISSING = '(missing)'
const EMPTY = "''"
const of = (label: string): string | undefined => (label === MISSING ? undefined : label === EMPTY ? '' : label)
const LISTS = ['list', 'no list'] as const
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']
const BOT_MODELS = [...CLAUDE_MODELS.map(m => m.value), 'claude-made-up-9', MISSING, EMPTY]
// '' is "Claude Code เลือก": it adds no level to guard.json (the owner's decision of 2026-11-16; the code before S3
// counted it as 'medium'). Its cells hold that, not the bytes of 63a8fcc.
const BOT_EFFORTS = [...LEVELS, MISSING, EMPTY, 'ultra']
const ROUND_EFFORTS = ['inherit', ...LEVELS]
const ROUND_MODELS = ['inherit', 'haiku', 'sonnet', 'opus', 'fable', MISSING]
const ADVISORS = ['off', 'sonnet', 'opus', 'fable', 'opus 5!', MISSING]
// The PC this bot runs on, as its settings page showed it on 2026-11-16. Its files must stay byte-equal for ever.
const REAL_PC = { model: 'opus', effort: 'medium', advisor: 'fable', roundModel: 'fable', roundEffort: 'medium' }
// What a missing key reads as (decision 1), from the schema's own defaults: the label of the case that names it.
const DEFAULTS = defaults()
const labelOf = (value: string) => (value === '' ? EMPTY : value)
const DEFAULT_LABEL: Record<string, string> = { model: labelOf(DEFAULTS.bot.model), bot: labelOf(DEFAULTS.bot.model), effort: labelOf(DEFAULTS.bot.effort), round: labelOf(DEFAULTS.director.progress.model) }
// The case a decision-1 case must equal: the same key, each missing value named as its default. Of the keys that can
// be missing, `model` and `bot` are the bot's model, `effort` the bot's level (guard.json) and `round` the round's
// model (the round files); the round's level is never missing.
const defaultKey = (key: string[]): string[] => key.map(part => {
  const at = part.indexOf(' ')
  const name = part.slice(0, at)
  return part.slice(at + 1) === MISSING && Object.hasOwn(DEFAULT_LABEL, name) ? `${name} ${DEFAULT_LABEL[name]}` : part
})

type Shape = { model?: string; effort?: string; advisor?: string; roundModel?: string; roundEffort?: string; tools?: string[] }
function configOf(o: Shape): Record<string, unknown> {
  const c: Record<string, unknown> = { $schemaVersion: 6, workspace: 'bot' }
  if (o.model !== undefined) c.model = o.model
  if (o.effort !== undefined) c.effort = o.effort
  c.permissionMode = 'manual'
  c.sessionName = 'discord-coordinator'
  if (o.advisor !== undefined) c.bot = { advisor: o.advisor }
  const progress: Record<string, unknown> = {}
  if (o.roundModel !== undefined) progress.model = o.roundModel
  if (o.roundEffort !== undefined) progress.effort = o.roundEffort
  if (o.tools !== undefined) progress.tools = o.tools
  if (Object.keys(progress).length) c.director = { progress }
  return c
}
// Each write gets a modification time of its own: the settings service reads the file again only when its time or
// size changed (lib/settings/service.ts load), and "haiku" and "fable" are the same size.
let stamp = Date.parse('2001-01-01T00:00:00Z')
function putConfig(c: Record<string, unknown>): void {
  writeFileSync(CONFIG, JSON.stringify(c, null, 2))
  const t = new Date((stamp += 1000))
  utimesSync(CONFIG, t, t)
}
function useList(on: boolean): void {
  forgetModels()
  if (on) seedModels()
  else rmSync(join(LOCAL, 'claude-info.json'), { force: true })
}
const textOf = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '(no file)')

// The temp folder in each spelling a file holds it: as it is, in JSON (backslashes doubled), in JSON inside JSON
// (launch-args' settingsJson), and with forward slashes. Longest first.
function placeholder(text: string, dir: string, name: string): string {
  const once = JSON.stringify(dir).slice(1, -1)
  const twice = JSON.stringify(once).slice(1, -1)
  for (const spelling of [twice, once, dir, dir.replace(/\\/g, '/')]) text = text.split(spelling).join(name)
  return text
}
const local = (text: string) => placeholder(text, TMP, '<TEMP>')

// A case: its place in the golden (`key`, its last part laid out along one line) and the owner's decision that
// lets it change, if any.
// `twin`: for a decision-1 case whose key has no missing part to name (a whole file), the key of the case it must equal.
type Case = { group: string; key: string[]; decision?: string; twin?: string[]; text: string }
const cases: Case[] = []
const add = (group: string, key: string[], text: string, decision?: string, twin?: string[]) => { cases.push({ group, key, text, ...(decision ? { decision } : {}), ...(twin ? { twin } : {}) }) }

// bot.config.json as the app writes it: the real PC after its owner saves another setting of the round's section
// (a stored round model dearer than the bot's must not stop that save), and the store's own writer.
function savedReal(): string {
  seed({ config: configOf(REAL_PC) })
  putConfig(configOf(REAL_PC))
  applyChanges([{ path: 'director.progress.waitHours', to: 12 }], { checkFrom: false, gate: true, local: true, actor: 'test' })
  return readFileSync(CONFIG, 'utf8')
}
function storeWritten(o: Shape): string {
  putConfig(configOf(o))
  writeConfig(readConfig())
  return readFileSync(CONFIG, 'utf8')
}
const REAL_CONFIG = savedReal()
const NO_KEYS_CONFIG = storeWritten({})
const ALL_KEYS_CONFIG = storeWritten({ model: 'opus', effort: 'high', advisor: 'opus', roundModel: 'sonnet', roundEffort: 'low', tools: ['Read'] })
const NAMED_DEFAULTS_CONFIG = storeWritten({ model: DEFAULTS.bot.model, effort: DEFAULTS.bot.effort })

// ---------- launch-args, really run (safe mode, a throwaway data folder: nothing is started) ----------

const jobs = pool()
const ps = ['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass']
const launch = (configText: string, list: boolean) => jobs.add(async () => {
  const root = tempDir('golden-launch-', { real: true })
  for (const d of ['bot', '.local', 'state']) mkdirSync(join(root, d), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), configText)
  if (list) writeFileSync(join(root, '.local', 'claude-info.json'), infoFileText())
  const r = await run([...ps, '-File', join(REPO, 'discord-bot.ps1'), 'launch-args'], { env: { ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state') }, limitMs: 60_000 })
  return placeholder(`exit ${r.code}\n${r.out}${r.code === 0 ? '' : r.err}`, root, '<ROOT>')
})
const hand = (o: Shape) => JSON.stringify(configOf(o), null, 2)
const NAMED_DEFAULTS = 'a file naming the default model and level'
const LAUNCHES: { name: string; ran: () => string; decision?: string; twin?: string }[] = [
  { name: 'the store wrote a config with no model or effort key', ran: launch(NO_KEYS_CONFIG, true), decision: DECISION_1, twin: NAMED_DEFAULTS },
  { name: NAMED_DEFAULTS, ran: launch(hand({ model: DEFAULTS.bot.model, effort: DEFAULTS.bot.effort }), true) },
  { name: 'the store wrote a config with every key', ran: launch(ALL_KEYS_CONFIG, true) },
  { name: 'a file with no model or effort key', ran: launch(hand({}), true) },
  { name: "opus, effort ''", ran: launch(hand({ model: 'opus', effort: '' }), true) },
  { name: 'default, high', ran: launch(hand({ model: 'default', effort: 'high' }), true) },
  { name: 'a model with no levels, high', ran: launch(hand({ model: 'claude-haiku-4-5-20251001', effort: 'high' }), true) },
  { name: 'a full id, xhigh', ran: launch(hand({ model: 'claude-fable-5-2', effort: 'xhigh' }), true) },
  { name: 'no list: opus, max', ran: launch(hand({ model: 'opus', effort: 'max' }), false) },
]
const realLaunch = launch(REAL_CONFIG, true)
beforeAll(jobs.run, RUN_LIMIT_MS)

// ---------- the files written in this process ----------

const NOW = Date.parse('2026-11-16T05:00:00Z')
const noGit = { state: () => null, pulled: () => ({ known: false as const }) }
const HOME = () => join(ROOT, 'bot')

function guardJson(): string {
  writeGuardPolicy()
  return local(readFileSync(guardPolicyFile(), 'utf8'))
}
function botSettings(held: boolean): string {
  rmSync(botSettingsFile(), { force: true })
  if (held) {
    mkdirSync(join(HOME(), '.claude'), { recursive: true })
    writeFileSync(botSettingsFile(), JSON.stringify({ advisorModel: 'opus', env: { CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1', KEEP: '1' }, outputStyle: 'Explanatory' }, null, 2))
  }
  writeBotSettings(readBotSettings())
  return local(readFileSync(botSettingsFile(), 'utf8'))
}
function roundFiles(): [string, string] {
  rmSync(join(HOME(), '.claude'), { recursive: true, force: true })
  mkdirSync(join(HOME(), '.claude'), { recursive: true })
  writeSettingsFiles(HOME(), NOW, noGit)
  return [local(textOf(join(HOME(), ...SETTINGS_FILE.split('/')))), local(textOf(join(HOME(), ...AGENT_FILE.split('/'))))]
}

function measure(): void {
  // progress-settings.json holds the local time and day: the same bytes on every PC.
  const tz = process.env.TZ
  process.env.TZ = 'UTC'
  try {
    seed({ config: configOf({}) })

    for (const list of LISTS) {
      useList(list === 'list')
      for (const model of BOT_MODELS) for (const effort of BOT_EFFORTS) for (const round of ROUND_EFFORTS) {
        putConfig(configOf({ model: of(model), effort: of(effort), roundEffort: round }))
        const decision = model === MISSING || effort === MISSING ? DECISION_1 : list === 'no list' ? DECISION_3 : effort === 'ultra' ? S3_UNLISTED_LEVEL : undefined
        add('guard.json', [list, `model ${model}`, `effort ${effort}`, `round ${round}`], guardJson(), decision)
      }
    }

    for (const list of LISTS) {
      useList(list === 'list')
      for (const held of [false, true]) for (const advisor of ADVISORS) {
        putConfig(configOf({ model: 'opus', effort: 'medium', advisor: of(advisor) }))
        add('.claude/settings.json', [list, held ? 'it held an advisor and the off switch' : 'no file before', `advisor ${advisor}`], botSettings(held))
      }
    }

    for (const list of LISTS) {
      useList(list === 'list')
      for (const bot of ['opus', 'sonnet', 'claude-fable-5-2']) for (const roundModel of ROUND_MODELS) for (const tools of [[], ['Read', 'Grep']]) for (const roundEffort of ROUND_EFFORTS) {
        putConfig(configOf({ model: bot, effort: 'medium', roundModel: of(roundModel), roundEffort, tools }))
        const [settingsFile, agentFile] = roundFiles()
        const key = [list, `bot ${bot}`, `round ${roundModel}`, tools.length ? `tools ${tools.join(' ')}` : 'no tools', `effort ${roundEffort}`]
        const decision = roundModel === MISSING ? DECISION_1 : undefined
        add(SETTINGS_FILE, key, settingsFile, decision)
        add(AGENT_FILE, key, agentFile, decision)
      }
    }

    add('bot.config.json', ['the store wrote a config with no model, effort or round key', 'text'], local(NO_KEYS_CONFIG), DECISION_1, ['the store wrote a config naming the default model and level', 'text'])
    add('bot.config.json', ['the store wrote a config naming the default model and level', 'text'], local(NAMED_DEFAULTS_CONFIG))
    add('bot.config.json', ['the store wrote a config with every key', 'text'], local(ALL_KEYS_CONFIG))

    // The real PC, last: its config as its owner's save of another round setting left it, and every file from it.
    useList(true)
    putConfig(JSON.parse(REAL_CONFIG))
    add('real PC', ['bot.config.json', 'text'], local(REAL_CONFIG))
    add('real PC', ['guard.json', 'text'], guardJson())
    add('real PC', ['.claude/settings.json', 'text'], botSettings(false))
    const [settingsFile, agentFile] = roundFiles()
    add('real PC', [SETTINGS_FILE, 'text'], settingsFile)
    add('real PC', [AGENT_FILE, 'text'], agentFile)
  } finally {
    if (tz === undefined) delete process.env.TZ
    else process.env.TZ = tz
  }
  for (const l of LAUNCHES) add('launch-args', [l.name, 'text'], l.ran(), l.decision, l.twin ? [l.twin, 'text'] : undefined)
  add('real PC', ['launch-args', 'text'], realLaunch())
}

// ---------- the golden ----------

type Golden = { '//': string[]; texts: Record<string, string>; cases: Record<string, string> }
const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12)
const rowOf = (c: Case) => [c.group, ...c.key.slice(0, -1)].join(' | ')
// Rows of hashes, one per value of a case's last part, in the order the cases were made.
function rowsOf(list: Case[]): Record<string, string> {
  const rows: Record<string, string[]> = {}
  for (const c of list) (rows[rowOf(c)] ??= []).push(hashOf(c.text))
  return Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.join(' ')]))
}
function goldenOf(list: Case[]): Golden {
  const texts: Record<string, string> = {}
  for (const c of list) texts[hashOf(c.text)] = c.text
  return {
    '//': [
      'Written by tests/settings/bot-files-golden.test.ts (GOLDEN_WRITE=1), first from the code at 63a8fcc. Read the test before changing anything here.',
      'cases: one row per case but its last part, which runs along the row: guard.json and the round files by director.progress.effort (inherit low medium high xhigh max); the others have one text per row.',
      'Each value is the first 12 hex digits of the sha256 of the file text; texts holds each text, <TEMP> and <ROOT> standing for the test\'s temp folder.',
    ],
    texts: Object.fromEntries(Object.entries(texts).sort(([a], [b]) => (a < b ? -1 : 1))),
    cases: rowsOf(list),
  }
}
const readGolden = (): Golden | null => (existsSync(GOLDEN) ? JSON.parse(readFileSync(GOLDEN, 'utf8')) : null)
// The cases whose text is not the golden's, each as its row and place, with the owner's decision if it has one.
type Difference = { case: Case; row: string; key: string; decision?: string; was?: string; now: string }
function differences(golden: Golden | null, list: Case[]): Difference[] {
  const out: Difference[] = []
  const place = new Map<string, number>()
  for (const c of list) {
    const row = rowOf(c)
    const i = place.get(row) ?? 0
    place.set(row, i + 1)
    const was = golden?.cases[row]?.split(' ')[i]
    if (was !== hashOf(c.text)) out.push({ case: c, row, key: `${row} | ${c.key[c.key.length - 1]}`, ...(c.decision ? { decision: c.decision } : {}), ...(was ? { was: golden?.texts[was] } : {}), now: c.text })
  }
  return out
}

// A decision-1 case and the case it must equal (the same file with the default named), or undefined when there is none.
function twinOf(c: Case): Case | undefined {
  const key = (c.twin ?? defaultKey(c.key)).join(' | ')
  return key === c.key.join(' | ') ? undefined : cases.find(x => x.group === c.group && x.key.join(' | ') === key)
}
// bot.config.json is compared as the JSON it holds: the store adds a missing key after the file's own ones.
const same = (c: Case, other: Case) => (c.group === 'bot.config.json' ? Bun.deepEquals(JSON.parse(c.text), JSON.parse(other.text)) : c.text === other.text)
const asDefault = (c: Case) => { const twin = twinOf(c); return !!twin && same(c, twin) }
// What write mode takes: a whole row the golden does not hold yet, or a change its decision allows, as it allows it.
function allowed(golden: Golden | null, d: Difference): boolean {
  if (golden && !Object.hasOwn(golden.cases, d.row)) return true
  if (d.decision === DECISION_1) return asDefault(d.case)
  if (d.decision === DECISION_3) return onlyEffortsGone(d.was, d.now)
  if (d.decision === S3_UNLISTED_LEVEL) return onlyEffortsFewer(d.was, d.now)
  return false
}

beforeAll(() => {
  measure()
  if (!WRITE) return
  const golden = readGolden()
  const unmarked = differences(golden, cases).filter(d => !allowed(golden, d))
  if (unmarked.length && golden) throw new Error(`GOLDEN_WRITE refused: ${unmarked.length} case(s) changed that no owner decision allows, first: ${unmarked[0].key}`)
  mkdirSync(join(import.meta.dir, 'golden'), { recursive: true })
  writeFileSync(GOLDEN, JSON.stringify(goldenOf(cases), null, 2) + '\n')
}, RUN_LIMIT_MS)

describe('the files the bot reads, byte for byte', () => {
  test('the golden is whole: every text is the one its hash names, and every case has one', () => {
    const golden = readGolden()
    expect(golden).not.toBeNull()
    for (const [h, text] of Object.entries(golden!.texts)) expect(`${h} ${hashOf(text)}`).toBe(`${h} ${h}`)
    for (const row of Object.values(golden!.cases)) for (const h of row.split(' ')) expect(Object.hasOwn(golden!.texts, h)).toBe(true)
    expect(Object.keys(golden!.cases).sort()).toEqual(Object.keys(rowsOf(cases)).sort())
    // As many cells in each row as the test makes: a case the test stopped making would go unseen otherwise.
    const cells = (rows: Record<string, string>) => Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.split(' ').length]))
    expect(cells(golden!.cases)).toEqual(cells(rowsOf(cases)))
  })
  test('decision 1: a file with no model, level or round model key gives what the file naming its default gives', () => {
    const marked = cases.filter(c => c.decision === DECISION_1)
    expect(marked.length).toBeGreaterThan(300)
    expect(marked.filter(c => !asDefault(c)).map(c => `${rowOf(c)} | ${c.key.at(-1)}`)).toEqual([])
  })
  test('no absolute path is left but the placeholders', () => {
    for (const c of cases) expect(`${rowOf(c)} ${/[A-Za-z]:[\\/]/.test(c.text)}`).toBe(`${rowOf(c)} false`)
  })
  test('the real PC: every file exactly as it was, for ever', () => {
    expect(differences(readGolden(), cases.filter(c => c.group === 'real PC'))).toEqual([])
  })
  for (const group of ['guard.json', '.claude/settings.json', SETTINGS_FILE, AGENT_FILE, 'bot.config.json', 'launch-args']) {
    test(`${group}: only what an owner decision changed`, () => {
      const changed = differences(readGolden(), cases.filter(c => c.group === group))
      expect(changed.map(d => `${d.key}${d.decision ? ` (${d.decision})` : ''}`)).toEqual([])
    })
  }
})
