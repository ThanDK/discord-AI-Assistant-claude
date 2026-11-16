// ADR-022 S3: the one adapter for Claude Code's facts (settings-app/lib/sources/claude-code/). What it reads of an
// answer, what it keeps, and the questions the rest of the app asks of the list, each on Claude Code's answer of
// 2026-11-16 (tests/claude-models-fixture.ts) and on made-up lists that break a careless rule. No list of models is
// written here: every expected name comes from the fixture.
// First, before any app module: lib/infra/paths.ts fixes its folders when it is first imported (./setup.ts).
import './setup'
import { afterEach, describe, expect, test } from 'bun:test'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL, seedModels } from './setup'
import { ADVISOR_COMMAND, CLAUDE_MODELS, KEPT_ADVISORS } from '../claude-models-fixture'
import { DEFAULT_MODEL, advisorsFrom, advisorsKept, costUnit, helperAliases, levelUnion, levelsOf, nameOf, type ClaudeModel } from '../../settings-app/lib/sources/claude-code/models'
import { forgetModels, knownAdvisors, knownModels, modelsVersion, rememberModels } from '../../settings-app/lib/sources/claude-code/info'

const LIST = (): ClaudeModel[] => structuredClone(CLAUDE_MODELS)
const byValue = (v: string) => CLAUDE_MODELS.find(m => m.value === v)!
const INFO = () => join(LOCAL, 'claude-info.json')
afterEach(() => { forgetModels(); seedModels() })

describe('the advisor, from the answer', () => {
  test('the hint as measured: its models that Claude Code lists, in its order, and never "off"', () => {
    expect(advisorsFrom({ command: true, hint: ADVISOR_COMMAND.argumentHint }, LIST())).toEqual(KEPT_ADVISORS)
  })
  test('a model of the hint the list does not hold is left out; spaces around a name are not part of it', () => {
    expect(advisorsFrom({ command: true, hint: ' [ fable | claude-made-up-9 |opus|off|fable] ' }, LIST())).toEqual({ state: 'known', names: ['fable', 'opus'] })
    // A full id the list holds is one of its models.
    expect(advisorsFrom({ command: true, hint: '[claude-fable-5-2|off]' }, LIST())).toEqual({ state: 'known', names: ['claude-fable-5-2'] })
    // At most ten.
    expect(advisorsFrom({ command: true, hint: `[${CLAUDE_MODELS.map(m => m.value).join('|')}]` }, LIST()).names).toEqual(CLAUDE_MODELS.slice(0, 10).map(m => m.value))
    // The docs' own placeholder names no model: known, and only the app's "off" is left.
    expect(advisorsFrom({ command: true, hint: '[model|off]' }, LIST())).toEqual({ state: 'known', names: [] })
  })
  test('no /advisor among the commands: absent', () => {
    expect(advisorsFrom({ command: false, hint: '' }, LIST())).toEqual({ state: 'absent', names: [] })
  })
  test('never asked, no list of commands, or a hint that is not a bracketed list: unknown', () => {
    for (const raw of [undefined, null, 'advisor', {}, { command: true }, { command: true, hint: 42 }, { command: true, hint: '' }, { command: true, hint: 'fable|opus' }, { command: true, hint: '[fable|[opus]' }, { command: 'yes', hint: '[opus]' }]) {
      expect(`${JSON.stringify(raw)} ${JSON.stringify(advisorsFrom(raw, LIST()))}`).toBe(`${JSON.stringify(raw)} {"state":"unknown","names":[]}`)
    }
  })
  test('what was kept is checked again against the list kept with it', () => {
    expect(advisorsKept(KEPT_ADVISORS, LIST())).toEqual(KEPT_ADVISORS)
    expect(advisorsKept({ state: 'known', names: ['fable', 'gpt 5!', 'claude-made-up-9', 'opus', 'opus'] }, LIST())).toEqual({ state: 'known', names: ['fable', 'opus'] })
    expect(advisorsKept({ state: 'absent', names: ['opus'] }, LIST())).toEqual({ state: 'absent', names: [] })
    for (const raw of [undefined, null, { state: 'known' }, { state: 'off', names: ['opus'] }]) expect(advisorsKept(raw, LIST())).toEqual({ state: 'unknown', names: [] })
  })
})

describe('the answer as the app keeps it', () => {
  test('the seeded file: the models and the advisor', () => {
    expect(knownModels()?.map(m => m.value)).toEqual(CLAUDE_MODELS.map(m => m.value))
    expect(knownAdvisors()).toEqual(KEPT_ADVISORS)
  })
  test('a file from before the app kept the advisor: unknown, never absent', () => {
    writeFileSync(INFO(), JSON.stringify({ at: 1, models: CLAUDE_MODELS }))
    forgetModels()
    expect(knownAdvisors()).toEqual({ state: 'unknown', names: [] })
    rmSync(INFO(), { force: true })
    forgetModels()
    expect(knownModels()).toBeNull()
    expect(knownAdvisors()).toEqual({ state: 'unknown', names: [] })
  })
  test('a new list is new (the guard is worked out from it); an answer whose advisor alone changed is kept too', () => {
    const before = modelsVersion()
    expect(rememberModels(LIST(), 2, { state: 'absent', names: [] })).toBe(false)
    expect(knownAdvisors()).toEqual({ state: 'absent', names: [] })
    expect(JSON.parse(readFileSync(INFO(), 'utf8')).advisors).toEqual({ state: 'absent', names: [] })
    // The page's choices are built again for it.
    expect(modelsVersion()).not.toBe(before)
    expect(rememberModels(LIST().slice(1), 3, { state: 'absent', names: [] })).toBe(true)
    // Left out: what was kept of the advisor stays.
    expect(rememberModels(LIST(), 4)).toBe(true)
    expect(knownAdvisors()).toEqual({ state: 'absent', names: [] })
    forgetModels()
    expect(knownAdvisors()).toEqual({ state: 'absent', names: [] })
  })
  test('an empty list never replaces a good one, its advisor neither', () => {
    expect(rememberModels([], 5, { state: 'absent', names: [] })).toBe(false)
    forgetModels()
    expect(knownModels()?.length).toBe(CLAUDE_MODELS.length)
    expect(knownAdvisors()).toEqual(KEPT_ADVISORS)
  })
})

describe('the questions asked of a list', () => {
  test('the subagent\'s names: the family aliases, in Claude Code\'s order; not "default", not a full id', () => {
    const aliases = helperAliases(LIST()).map(m => m.value)
    expect(aliases).toEqual(CLAUDE_MODELS.filter(m => m.resolved.startsWith(`claude-${m.value}-`)).map(m => m.value))
    expect(aliases).not.toContain(DEFAULT_MODEL)
    for (const a of aliases) expect(byValue(a).resolved).not.toBe(a)
    expect(helperAliases(null)).toEqual([])
    // A value that is not one lower-case word is no family alias, whatever it resolves to.
    expect(helperAliases([{ value: 'Opus', resolved: 'claude-Opus-5', name: 'x', about: '', effort: false, levels: [] }, { value: 'opus[1m]', resolved: 'claude-opus[1m]-5', name: 'x', about: '', effort: false, levels: [] }])).toEqual([])
  })
  test('a model\'s levels, and none for one that takes none', () => {
    expect(levelsOf(byValue('claude-opus-4-6'))).toEqual(byValue('claude-opus-4-6').levels)
    expect(levelsOf(byValue('claude-haiku-4-5-20251001'))).toEqual([])
    expect(levelsOf({ ...byValue('opus'), effort: false })).toEqual([])
    expect(levelsOf(undefined)).toEqual([])
  })
  test('every level of the list, lowest first, each model\'s own order kept', () => {
    const all = byValue('opus').levels
    expect(levelUnion(LIST())).toEqual(all)
    // Opus 4.6 lacks the fourth level: listed first, the level still lands between the third and the fifth.
    const lacking = byValue('claude-opus-4-6')
    expect(levelUnion([lacking, ...LIST()])).toEqual(all)
    // A level a model has before every other goes first; one after every other, last.
    expect(levelUnion([lacking, { ...lacking, value: 'x', levels: ['turbo', ...lacking.levels, 'ultra'] }])).toEqual(['turbo', ...lacking.levels, 'ultra'])
    expect(levelUnion([{ ...lacking, levels: ['low', 'high'] }, { ...lacking, value: 'x', levels: ['medium', 'high'] }])).toEqual(['low', 'medium', 'high'])
    expect(levelUnion(null)).toEqual([])
  })
  test('the name of a model id: Claude Code\'s own, by the family alias where "default" means the same model', () => {
    const opus = byValue('opus')
    expect(byValue(DEFAULT_MODEL).resolved).toBe(opus.resolved)
    expect(nameOf(opus.resolved, LIST())).toBe(opus.name)
    expect(nameOf('claude-fable-5-2', LIST())).toBe(byValue('claude-fable-5-2').name)
    expect(nameOf(byValue('fable').resolved, LIST())).toBe(byValue('fable').name)
    expect(nameOf('claude-made-up-9', LIST())).toBe('claude-made-up-9')
    expect(nameOf(opus.resolved, null)).toBe(opus.resolved)
  })
  // The owner's unit (ADR-021 point 2a) and its name in full (decision 4 of 2026-11-16: "Sonnet 5.5", not "Sonnet").
  test('the unit of cost: what Claude Code\'s sonnet means today, by its full name', () => {
    const sonnet = byValue('sonnet')
    expect(costUnit(LIST())).toEqual({ id: sonnet.resolved, name: sonnet.name })
    expect(costUnit(LIST().filter(m => m.value !== sonnet.value))).toBeUndefined()
    expect(costUnit(null)).toBeUndefined()
  })
  test('"default" is a value Claude Code lists', () => {
    expect(CLAUDE_MODELS.some(m => m.value === DEFAULT_MODEL)).toBe(true)
  })
})
