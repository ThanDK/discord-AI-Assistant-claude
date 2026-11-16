// ADR-022 G1: the guard takes the shape of a subagent's model alias and effort level, not a list of names
// (hooks/guard.ts MODEL_ALIAS, EFFORT_LEVEL, MAX_MODELS, MAX_EFFORTS). The app keeps the same shapes
// (lib/contract/guard-shapes.ts) and drops what fails them before it writes guard.json (lib/project.ts guardPolicy),
// because one entry of another shape makes the guard stop every tool. This holds the app's copy to the real guard,
// value by value, both ways, and runs the guard on a policy the app wrote from names it had to drop. Then it runs
// the guard on guard.json as the app's own writer makes it (lib/store.ts writeGuardPolicy) from settings made of
// Claude Code's list, beside the call the round's own file asks for (lib/progress-files.ts writeSettingsFiles):
// this replaced the tests that read the guard's list of names out of its source text.
// First, before any app module: lib/infra/paths.ts fixes its folders when it is first imported (./setup.ts).
import './setup'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CONFIG, LOCAL, ROOT as APP_ROOT, seed } from './setup'
import { tempDir } from './temp'
import { RUN_LIMIT_MS, pool, run } from '../pool'
import { MAX_SUBAGENT_ALIASES, MAX_SUBAGENT_LEVELS, SUBAGENT_ALIAS, SUBAGENT_LEVEL } from '../../settings-app/lib/contract/guard-shapes'
import { EFFORT_NAME, helperAliases, levelUnion, levelsOf, type ClaudeModel } from '../../settings-app/lib/sources/claude-code/models'
import { forgetModels } from '../../settings-app/lib/sources/claude-code/info'
import { inputPrice } from '../../settings-app/lib/sources/anthropic-prices/prices'
import { guardPolicy, subagentChoice, subagentEfforts, type GuardPolicy } from '../../settings-app/lib/project'
import { guardPolicyFile, writeGuardPolicy } from '../../settings-app/lib/store'
import { SETTINGS_FILE, writeSettingsFiles } from '../../settings-app/lib/progress-files'
import { CLAUDE_MODELS, infoFileText, type FixtureModel } from '../claude-models-fixture'

const ROOT = resolve(import.meta.dir, '..', '..')
const GUARD = join(ROOT, 'settings-app', 'hooks', 'guard.ts')
// A home of its own under bot/data (git-ignored), as tests/settings/guard-roles.test.ts has: the guard refuses a
// home in a temp folder. Nothing is in it: the call asked touches no file.
const BOT = join(ROOT, 'bot', 'data', `guard-shapes-${process.pid}`)
mkdirSync(BOT, { recursive: true })
const TMP = tempDir('guard-shapes-')
const LOGS = join(TMP, 'logs')
mkdirSync(LOGS, { recursive: true })
afterAll(() => {
  rmSync(TMP, { recursive: true, force: true })
  rmSync(BOT, { recursive: true, force: true })
})

let files = 0
const policyFile = (body: unknown) => {
  const f = join(TMP, `${++files}-policy.json`)
  writeFileSync(f, JSON.stringify(body))
  return f
}
const base = { v: 1, home: BOT, logs: LOGS, tools: [] }
// One real start of the guard, on a call any valid policy lets through (WebSearch touches nothing on this PC):
// allowed while the guard takes the policy, refused when it finds the policy invalid.
// The pool runs after the writer's cases below are declared: beforeAll(jobs.run) is further down.
const jobs = pool()
const ask = (policy: unknown, tool = 'WebSearch', input: Record<string, unknown> = { query: 'x' }) => {
  const file = policyFile(policy)
  return jobs.add(async () => {
    const p = await run(['bun', GUARD, '--policy', file], { stdin: JSON.stringify({ tool_name: tool, tool_input: input, cwd: BOT }), cwd: BOT, env: { ...process.env, GUARD_NO_LOG: '1', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' } })
    return p.code === 0 ? 'allow' : p.code === 2 ? 'block' : `exit ${p.code}`
  })
}

// Names of each kind: what Claude Code says today, what it may say later, and what no alias or level is.
const ALIASES = ['opus', 'sonnet', 'haiku', 'fable', 'quill', 'ab', 'a'.repeat(20), 'a'.repeat(21), 'o', 'Opus', 'opus[1m]', 'claude-opus-5-5', 'default1', 'op us', 'opus\n', 'opus\u0000', 'ｏｐｕｓ', '']
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max', 'turbo', 'ab', 'a'.repeat(12), 'a'.repeat(13), 'x', 'Max', 'very high', 'low\n', '']
const names = (n: number, len: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26)).padEnd(len, 'x'))

const aliasRuns = ALIASES.map(a => ({ a, r: ask({ ...base, models: [a] }) }))
const levelRuns = LEVELS.map(l => ({ l, r: ask({ ...base, models: [], efforts: [l] }) }))
const limitRuns = {
  models: ask({ ...base, models: names(MAX_SUBAGENT_ALIASES, 5) }),
  modelsOver: ask({ ...base, models: names(MAX_SUBAGENT_ALIASES + 1, 5) }),
  levels: ask({ ...base, models: [], efforts: names(MAX_SUBAGENT_LEVELS, 5) }),
  levelsOver: ask({ ...base, models: [], efforts: names(MAX_SUBAGENT_LEVELS + 1, 5) }),
  // Not a name at all: the app's lists hold strings only, and the guard must not read a list as its text.
  modelInList: ask({ ...base, models: [['opus']] }),
  levelInList: ask({ ...base, models: [], efforts: [['low']] }),
}

// What the app writes when it has to drop names: a list from Claude Code whose models hold odd levels and a level
// past the guard's limit of ten, and names handed in that are no alias. The guard must take the policy written.
const ODD: ClaudeModel[] = [...structuredClone(CLAUDE_MODELS), { value: 'opus', resolved: 'claude-opus-5-5', name: 'twice', about: '', effort: true, levels: [] },
  { value: 'claude-made-up-9', resolved: 'claude-made-up-9', name: 'Made Up 9', about: '', effort: true, levels: ['max', ...names(8, 6), 'a'.repeat(12)] }]
const written = guardPolicy(BOT, LOGS, [], [...subagentChoice('inherit', 'fable', ODD).allowed, 'Opus', 'claude-opus-5-5', 'o', 'opus[1m]', 'a'.repeat(21)], undefined, '', {}, subagentEfforts('a'.repeat(12), names(8, 6)[4], ODD))
const writtenRun = ask(written)
const writtenAgent = ask(written, 'Agent', { prompt: 'x', model: 'haiku', effort: 'medium' })

// ---------- guard.json as the app's own writer makes it ----------

// The settings of each case are made of a list from Claude Code: every model of it for the bot, with no level and
// with its highest; the round done by the bot ('inherit') or by each helper alias, at its lowest and highest level.
// Then with no list at all, and with a list whose models take more levels than the guard holds (a made-up model:
// low and max, and eight new ones after max: thirteen in all).
const ODD_LIST: FixtureModel[] = [...CLAUDE_MODELS, { value: 'claude-made-up-9', resolved: 'claude-made-up-9', name: 'Made Up 9', about: '', effort: true, levels: ['low', 'max', ...names(8, 6)] }]
// A later answer of Claude Code that lists one level fewer for every model, while the round keeps the level stored
// before (the S3+G1 review, finding 1: the round's file named it and guard.json did not, so the guard refused the
// round's own call and every round ended).
const FEWER_LIST: FixtureModel[] = CLAUDE_MODELS.map(m => ({ ...m, levels: m.levels.filter(l => l !== 'xhigh') }))
const KEPT_LEVEL: Setting = { model: 'opus', effort: 'medium', roundModel: 'sonnet', roundEffort: 'xhigh' }
type Setting = { model?: string; effort?: string; roundModel?: string; roundEffort?: string }
const settingsFrom = (list: FixtureModel[]): Setting[] => {
  const helpers = helperAliases(list)
  const out: Setting[] = []
  for (const m of list) {
    const own = levelsOf(m)
    for (const effort of [...new Set(['', ...own.slice(-1)])]) {
      out.push({ model: m.value, effort, roundModel: 'inherit', roundEffort: 'inherit' }, { model: m.value, effort, roundModel: 'inherit', roundEffort: levelUnion(list).at(-1) })
      for (const h of helpers) for (const roundEffort of [...new Set(['inherit', ...levelsOf(h).slice(0, 1), ...levelsOf(h).slice(-1)])]) out.push({ model: m.value, effort, roundModel: h.value, roundEffort })
    }
  }
  return out
}
// The PC this bot runs on (ADR-022, S3: its files never change), a new PC (no key: the defaults), and the rest.
const REAL_PC: Setting = { model: 'opus', effort: 'medium', roundModel: 'fable', roundEffort: 'medium' }
const CASES: { list: 'list' | 'no list' | 'odd list' | 'fewer levels'; models: FixtureModel[] | null; settings: Setting[] }[] = [
  // A level no model of the list takes ('ultra'), stored for the round: a hand edit, or a level Claude Code dropped.
  { list: 'list', models: CLAUDE_MODELS, settings: [REAL_PC, {}, { ...KEPT_LEVEL, roundEffort: 'ultra' }, ...settingsFrom(CLAUDE_MODELS)] },
  { list: 'fewer levels', models: FEWER_LIST, settings: [KEPT_LEVEL, { ...REAL_PC, roundEffort: 'xhigh' }, { ...KEPT_LEVEL, effort: 'max', roundEffort: 'high' }] },
  { list: 'no list', models: null, settings: [REAL_PC, {}, { model: 'default', effort: 'high', roundModel: 'sonnet', roundEffort: 'medium' }, { model: 'opus', effort: '', roundModel: 'inherit', roundEffort: 'max' }] },
  { list: 'odd list', models: ODD_LIST, settings: ['', 'max', names(8, 6)[4], names(8, 6)[7]].flatMap(effort => [{ model: 'claude-made-up-9', effort, roundModel: 'inherit', roundEffort: 'inherit' }, { model: 'claude-made-up-9', effort, roundModel: 'haiku', roundEffort: 'high' }, { model: 'fable', effort, roundModel: 'fable', roundEffort: 'max' }]) },
]
const labelOf = (list: string, s: Setting) => `${list} | bot ${s.model ?? '(no key)'} ${s.effort === '' ? "''" : s.effort ?? '(no key)'} | round ${s.roundModel ?? '(no key)'} ${s.roundEffort ?? '(no key)'}`

let stamp = Date.parse('2001-01-01T00:00:00Z')
function putConfig(s: Setting): void {
  const progress = { tools: [], ...(s.roundModel === undefined ? {} : { model: s.roundModel }), ...(s.roundEffort === undefined ? {} : { effort: s.roundEffort }) }
  writeFileSync(CONFIG, JSON.stringify({ $schemaVersion: 6, workspace: 'bot', ...(s.model === undefined ? {} : { model: s.model }), ...(s.effort === undefined ? {} : { effort: s.effort }), permissionMode: 'manual', sessionName: 'discord-coordinator', director: { progress } }, null, 2))
  // The settings service reads the file again only when its time or size changed (lib/settings/service.ts).
  const t = new Date((stamp += 1000))
  utimesSync(CONFIG, t, t)
}
function useList(models: FixtureModel[] | null): void {
  forgetModels()
  if (models) writeFileSync(join(LOCAL, 'claude-info.json'), infoFileText(models))
  else rmSync(join(LOCAL, 'claude-info.json'), { force: true })
}

type Subagent = { type: string; model?: string; effort?: string } | null
type Written = { label: string; list: string; models: FixtureModel[] | null; setting: Setting; text: string; policy: GuardPolicy; subagent: Subagent }
const writes: Written[] = []
// One run of the guard per distinct policy file and call, each asked once: many settings write the same file.
type Asked = { label: string; call: string; want: string; got: () => string }
const asked = new Map<string, Asked>()
let texts = 0
const textFiles = new Map<string, string>()
function askWritten(w: Written, tool: string, input: Record<string, unknown>, want: string): void {
  const key = `${w.text}\u0000${tool} ${JSON.stringify(input)}`
  if (asked.has(key)) return
  let file = textFiles.get(w.text)
  if (!file) {
    file = join(TMP, `written-${++texts}.json`)
    writeFileSync(file, w.text)
    textFiles.set(w.text, file)
  }
  const policyAt = file
  const got = jobs.add(async () => {
    const p = await run(['bun', GUARD, '--policy', policyAt], { stdin: JSON.stringify({ tool_name: tool, tool_input: input, cwd: BOT }), cwd: BOT, env: { ...process.env, GUARD_NO_LOG: '1', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' } })
    const rule = /\[guard rule ([\w.-]+)\]/.exec(p.err)?.[1]
    return p.code === 0 ? 'allow' : p.code === 2 ? (rule ? `block ${rule}` : `refused: ${p.err.trim().slice(0, 120)}`) : `exit ${p.code}`
  })
  asked.set(key, { label: w.label, call: `${tool} ${JSON.stringify(input)}`, want, got })
}

// Writes every case with the app's own writers, keeps each file's text, and declares the guard's runs on them.
beforeAll(() => {
  const home = join(APP_ROOT, 'bot')
  const noGit = { state: () => null, pulled: () => ({ known: false as const }) }
  seed({ config: { $schemaVersion: 6, workspace: 'bot' } })
  mkdirSync(join(home, '.claude'), { recursive: true })
  try {
    for (const c of CASES) {
      useList(c.models)
      for (const setting of c.settings) {
        putConfig(setting)
        // The guard refuses a home in a temp folder: the bot's home is the one of this file, as the app passes one.
        writeGuardPolicy(undefined, BOT)
        const text = readFileSync(guardPolicyFile(), 'utf8')
        writeSettingsFiles(home, Date.parse('2026-11-16T05:00:00Z'), noGit)
        const subagent = (JSON.parse(readFileSync(join(home, ...SETTINGS_FILE.split('/')), 'utf8')) as { subagent: Subagent }).subagent
        writes.push({ label: labelOf(c.list, setting), list: c.list, models: c.models, setting, text, policy: JSON.parse(text) as GuardPolicy, subagent })
      }
    }
  } finally {
    useList(CLAUDE_MODELS)
  }
  for (const w of writes) {
    // The policy as a whole: refused, it would stop every tool of the bot.
    askWritten(w, 'WebSearch', { query: 'x' }, 'allow')
    // Every name it lists, and the call the round's own file asks for.
    for (const model of w.policy.models) askWritten(w, 'Agent', { prompt: 'x', subagent_type: 'general-purpose', model }, 'allow')
    for (const effort of w.policy.efforts ?? []) askWritten(w, 'Agent', { prompt: 'x', subagent_type: 'general-purpose', effort }, 'allow')
    if (w.subagent?.type === 'general-purpose') askWritten(w, 'Agent', { prompt: 'x', subagent_type: 'general-purpose', model: w.subagent.model, ...(w.subagent.effort ? { effort: w.subagent.effort } : {}) }, 'allow')
    // What it does not list: each other helper of Claude Code's list, and the next level up, under the cost rule.
    for (const h of helperAliases(w.models ?? CLAUDE_MODELS)) if (!w.policy.models.includes(h.value)) askWritten(w, 'Agent', { prompt: 'x', subagent_type: 'general-purpose', model: h.value }, 'block agents.model')
    const next = levelUnion(w.models ?? CLAUDE_MODELS).find(l => !(w.policy.efforts ?? []).includes(l))
    if (next) askWritten(w, 'Agent', { prompt: 'x', subagent_type: 'general-purpose', effort: next }, 'block agents.model')
  }
}, RUN_LIMIT_MS)
beforeAll(jobs.run, RUN_LIMIT_MS)

describe('the app\'s shapes are the guard\'s', () => {
  test('a model alias: the app keeps it exactly when the guard takes it', () => {
    for (const { a, r } of aliasRuns) expect(`${JSON.stringify(a)} ${r()}`).toBe(`${JSON.stringify(a)} ${SUBAGENT_ALIAS.test(a) ? 'allow' : 'block'}`)
  })
  test('an effort level: the app keeps it exactly when the guard takes it, and it is the shape of the bot\'s own level', () => {
    for (const { l, r } of levelRuns) expect(`${JSON.stringify(l)} ${r()}`).toBe(`${JSON.stringify(l)} ${SUBAGENT_LEVEL.test(l) ? 'allow' : 'block'}`)
    expect(SUBAGENT_LEVEL.source).toBe(EFFORT_NAME.source)
  })
  test('the limits: the app\'s most is the guard\'s most', () => {
    expect([limitRuns.models(), limitRuns.modelsOver(), limitRuns.levels(), limitRuns.levelsOver()]).toEqual(['allow', 'block', 'allow', 'block'])
  })
  test('a list where a name should be: the guard refuses the policy, as the app writes strings only', () => {
    expect([limitRuns.modelInList(), limitRuns.levelInList()]).toEqual(['block', 'block'])
  })
})

describe('guard.json as the app writes it, run through the real guard', () => {
  test('every case was written, and the round asks for a helper in some of them', () => {
    expect(writes.length).toBe(CASES.reduce((n, c) => n + c.settings.length, 0))
    expect(writes.filter(w => w.subagent?.type === 'general-purpose' && w.subagent.effort).length).toBeGreaterThan(50)
  })
  test('the guard takes every policy, lets through each name it lists and the call the round\'s file asks for, and refuses the rest under the cost rule', () => {
    const wrong = [...asked.values()].filter(a => a.got() !== a.want).map(a => `${a.label} | ${a.call}: ${a.got()}, not ${a.want}`)
    expect(wrong).toEqual([])
  })
  test('the app\'s side: helper aliases of the list in the guard\'s shape, never dearer than the bot\'s model; the levels Claude Code orders, lowest first, ten at most', () => {
    const wrong: string[] = []
    for (const w of writes) {
      const list = w.models ?? []
      const priceOf = (v: unknown) => { const m = list.find(x => x.value === v); return m ? inputPrice(m.resolved || m.value) : undefined }
      const helpers = helperAliases(list).map(m => m.value)
      const cheapest = Math.min(...helpers.map(h => priceOf(h) ?? Infinity))
      const limit = priceOf(w.setting.model ?? 'default') ?? cheapest
      for (const m of w.policy.models) {
        if (!helpers.includes(m) || !SUBAGENT_ALIAS.test(m)) wrong.push(`${w.label}: ${m} is no helper alias of the list`)
        if (!((priceOf(m) ?? Infinity) <= limit)) wrong.push(`${w.label}: ${m} is dearer than the bot's model`)
      }
      if (w.policy.models.length > MAX_SUBAGENT_ALIASES) wrong.push(`${w.label}: more than ${MAX_SUBAGENT_ALIASES} models`)
      const efforts = w.policy.efforts ?? []
      if (efforts.length > MAX_SUBAGENT_LEVELS || efforts.join() !== levelUnion(list).slice(0, efforts.length).join()) wrong.push(`${w.label}: efforts ${efforts.join(',')}`)
      if (Object.hasOwn(w.policy, 'efforts') && !efforts.length) wrong.push(`${w.label}: an empty efforts list (left out when none)`)
      if (w.subagent?.type === 'general-purpose' && !w.policy.models.includes(w.subagent.model ?? '')) wrong.push(`${w.label}: the round runs on ${w.subagent.model}, which guard.json does not list`)
    }
    expect(wrong).toEqual([])
  })
  test('the PC this bot runs on and a new PC', () => {
    const of = (list: string, s: Setting) => writes.find(w => w.label === labelOf(list, s))!
    const shown = (w: Written) => ({ models: w.policy.models, efforts: w.policy.efforts ?? null, subagent: w.subagent })
    // The round's fable is dearer than the bot's opus: the round runs on the alias of the bot's own model.
    expect(shown(of('list', REAL_PC))).toEqual({ models: ['haiku', 'opus', 'sonnet'], efforts: ['low', 'medium'], subagent: { type: 'general-purpose', model: 'opus', effort: 'medium' } })
    // The defaults (the owner's decision 1): Claude Code's "default" (Opus 5.5 on the list), no level, the bot does the round.
    expect(shown(of('list', {}))).toEqual({ models: ['haiku', 'opus', 'sonnet'], efforts: null, subagent: null })
    // No list: no helper and no level is let through on a guess, and the bot does the round itself.
    expect(shown(of('no list', REAL_PC))).toEqual({ models: [], efforts: null, subagent: null })
  })
  test('a round level Claude Code no longer lists: the round names none, so the guard lets its call through', () => {
    const of = (list: string, s: Setting) => writes.find(w => w.label === labelOf(list, s))!
    const shown = (w: Written) => ({ efforts: w.policy.efforts ?? null, subagent: w.subagent })
    expect(shown(of('fewer levels', KEPT_LEVEL))).toEqual({ efforts: ['low', 'medium'], subagent: { type: 'general-purpose', model: 'sonnet' } })
    expect(shown(of('fewer levels', { ...REAL_PC, roundEffort: 'xhigh' }))).toEqual({ efforts: ['low', 'medium'], subagent: { type: 'general-purpose', model: 'opus' } })
    expect(shown(of('list', { ...KEPT_LEVEL, roundEffort: 'ultra' }))).toEqual({ efforts: ['low', 'medium'], subagent: { type: 'general-purpose', model: 'sonnet' } })
    // A level the list still holds is named, and guard.json holds it.
    expect(shown(of('fewer levels', { ...KEPT_LEVEL, effort: 'max', roundEffort: 'high' }))).toEqual({ efforts: ['low', 'medium', 'high', 'max'], subagent: { type: 'general-purpose', model: 'sonnet', effort: 'high' } })
  })
  test('more levels than the guard holds: the first ten, and a bot level past them adds none', () => {
    const odd = (effort: string) => writes.find(w => w.label === labelOf('odd list', { model: 'claude-made-up-9', effort, roundModel: 'inherit', roundEffort: 'inherit' }))!
    expect(levelUnion(ODD_LIST).length).toBe(13)
    expect(odd(names(8, 6)[4]).policy.efforts).toEqual(levelUnion(ODD_LIST).slice(0, MAX_SUBAGENT_LEVELS))
    expect(odd(names(8, 6)[7]).policy.efforts).toBeUndefined()
    // A bot model the price table does not know lets only the cheapest helper through.
    expect(odd('').policy.models).toEqual(['haiku'])
  })
})

describe('a policy the app writes from names it must drop', () => {
  test('only aliases and levels the guard takes, the levels lowest first and no more than ten', () => {
    expect(written.models).toEqual(['fable', 'haiku', 'opus', 'sonnet'])
    expect(written.efforts?.length).toBe(MAX_SUBAGENT_LEVELS)
    expect(written.efforts?.slice(0, 5)).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    for (const l of written.efforts ?? []) expect(SUBAGENT_LEVEL.test(l)).toBe(true)
  })
  test('the real guard takes it, and lets a call it lists through', () => {
    expect(writtenRun()).toBe('allow')
    expect(writtenAgent()).toBe('allow')
  })
})
