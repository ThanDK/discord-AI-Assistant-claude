// C1 (ROADMAP 1.5): the usage report. Synthetic session files and audit lines only (never real
// logs): one answer per message id, subagent answers apart, local days, API-equivalent cost,
// models without a price, incremental reading, a format the parser cannot read, no message text
// in the result, old turns trimmed and reports at the same time. Runs on the throwaway data folder
// of setup.ts (safe mode).
import './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { appendFileSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, seed } from './setup'
import { WORKSPACES_ROOT } from '../../settings-app/lib/store'
import { createWorkspace } from '../../settings-app/lib/workspaces'
import { projectDirOf } from '../../settings-app/lib/transcripts'
import { MAX_DAYS, costOf, dayOf, resetUsageCache, usageReport, type Turn } from '../../settings-app/lib/usage'
import { priceOf } from '../../settings-app/lib/sources/anthropic-prices/prices'
import { CLAUDE_MODELS } from '../claude-models-fixture'

const OWNER = '100000000000000001'
const SECRET = 'TOP-SECRET-DISCORD-TEXT'
const NOW = new Date(2026, 10, 4, 18, 0, 0) // 4 Nov 2026, 18:00 local
// Local noon of a day relative to NOW, as Claude Code writes it (ISO, UTC).
const at = (daysAgo: number, hour = 12) => new Date(2026, 10, 4 - daysAgo, hour, 0, 0).toISOString()

type Line = Record<string, unknown>
const answer = (id: string, ts: string, o: { model?: string; input?: number; output?: number; read?: number; write?: number; write1h?: number; side?: boolean; session?: string; cwd?: string } = {}): Line => ({
  type: 'assistant', timestamp: ts, sessionId: o.session ?? 'sess-1', isSidechain: o.side ?? false, cwd: o.cwd ?? 'x',
  message: {
    id, model: o.model ?? 'claude-sonnet-5-5', content: [{ type: 'text', text: SECRET }],
    usage: { input_tokens: o.input ?? 100, output_tokens: o.output ?? 50, cache_read_input_tokens: o.read ?? 0, cache_creation_input_tokens: (o.write ?? 0) + (o.write1h ?? 0), cache_creation: { ephemeral_5m_input_tokens: o.write ?? 0, ephemeral_1h_input_tokens: o.write1h ?? 0 } },
  },
})
const user = (ts: string): Line => ({ type: 'user', timestamp: ts, message: { role: 'user', content: SECRET } })
function sessionFile(home: string, name: string, lines: Line[]): string {
  const dir = projectDirOf(home)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, name)
  writeFileSync(file, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
  return file
}
function auditFile(day: string, rows: Line[]): void {
  mkdirSync(join(ROOT, 'logs'), { recursive: true })
  writeFileSync(join(ROOT, 'logs', `audit-${day}.jsonl`), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
}

beforeEach(() => {
  seed({ config: { $schemaVersion: 5, owners: [OWNER], workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' } })
  writeFileSync(join(ROOT, 'bot', 'CLAUDE.md'), '# c\n')
  resetUsageCache()
})

describe('cost (API-equivalent estimate)', () => {
  const turn = (o: Partial<Turn>): Turn => ({ day: '2026-11-04', model: 'claude-sonnet-5-5', subagent: false, session: 's', input: 0, output: 0, cacheRead: 0, write5m: 0, write1h: 0, ...o })
  test('list prices with the cache write multipliers', () => {
    // Sonnet: 1000 in x $2 + 2000 5-minute writes x $2.50 + 3000 1-hour writes x $4 + 10000 reads x $0.10 + 500 out x $10
    expect(costOf(turn({ input: 1000, write5m: 2000, write1h: 3000, cacheRead: 10_000, output: 500 }))).toBeCloseTo((2000 + 5000 + 12_000 + 1000 + 5000) / 1e6, 10)
    // Fable 5.2 has a price of its own, lower than 5.1's: until 2026-11-15 every one of its answers showed as $0.
    expect(costOf(turn({ model: 'claude-fable-5-2', input: 1_000_000 }))).toBeCloseTo(8, 10)
    expect(costOf(turn({ model: 'claude-fable-5-1', input: 1_000_000 }))).toBeCloseTo(10, 10)
    expect(costOf(turn({ model: 'claude-opus-5-5', output: 1_000_000 }))).toBeCloseTo(20, 10)
  })
  test('Haiku: a prompt over 100K tokens is billed at the higher pair', () => {
    expect(costOf(turn({ model: 'claude-haiku-5-5', input: 100_000, output: 1000 }))).toBeCloseTo((100_000 * 0.1 + 1000 * 0.5) / 1e6, 10)
    expect(costOf(turn({ model: 'claude-haiku-5-5', input: 100_001, output: 1000 }))).toBeCloseTo((100_001 * 0.5 + 1000 * 2.5) / 1e6, 10)
    // Its cache reads too: the prompt counts what was read from the cache.
    expect(costOf(turn({ model: 'claude-haiku-5-5', cacheRead: 200_000 }))).toBeCloseTo(200_000 * 0.05 / 1e6, 10)
    expect(costOf(turn({ model: 'claude-haiku-5-5', cacheRead: 50_000 }))).toBeCloseTo(50_000 * 0.01 / 1e6, 10)
  })
  // docs/ADR-019 H1, ADR-022 S3: a new version of a family is priced as the model Claude Code's alias of that family
  // means today, and said to be an estimate (no table of the newest model per family any more). On Claude Code's
  // list of 2026-11-16 (tests/claude-models-fixture.ts) "fable" is Fable 5.1 ($10, where the old table said 5.2's $8)
  // and "sonnet" Sonnet 5.5 ($2).
  test('a version the table does not name is priced as what its family\'s alias means today, as an estimate', () => {
    expect(costOf(turn({ model: 'claude-fable-5-3', input: 1_000_000 }))).toBeCloseTo(10, 10)
    // Sonnet 4.6 is in the table since 2026-11-16 ($3); a version it does not name is priced as "sonnet" today.
    expect(costOf(turn({ model: 'claude-sonnet-4-6', input: 1_000_000 }))).toBeCloseTo(3, 10)
    expect(costOf(turn({ model: 'claude-sonnet-4-9', input: 1_000_000 }))).toBeCloseTo(2, 10)
    expect(priceOf('claude-fable-5-3', CLAUDE_MODELS)).toMatchObject({ estimated: true })
    expect(priceOf('claude-fable-5-2', CLAUDE_MODELS)).toMatchObject({ estimated: false })
    expect(priceOf('claude-fable-5-2', null)).toMatchObject({ estimated: false })
  })
  test('a model with no alias of its family in Claude Code\'s list, or no list, is not priced: never a guess', () => {
    expect(priceOf('gpt-9', CLAUDE_MODELS)).toBeNull()
    expect(costOf(turn({ model: 'some-other-model', input: 5 }))).toBeNull()
    expect(priceOf('claude-mythos-5-2', CLAUDE_MODELS)).toBeNull()
    expect(priceOf('claude-fable-5-3', null)).toBeNull()
    expect(costOf(turn({ model: 'claude-fable-5-3', input: 5 }), null)).toBeNull()
    // An alias that means a model the table does not know either.
    expect(priceOf('claude-opus-9', [{ value: 'opus', resolved: 'claude-opus-9-1' }])).toBeNull()
  })
  test('days are local calendar days', () => {
    expect(dayOf(new Date(2026, 10, 4, 0, 30).toISOString())).toBe('2026-11-04')
    expect(dayOf(new Date(2026, 10, 3, 23, 30).toISOString())).toBe('2026-11-03')
    expect(dayOf('not a date')).toBeNull()
    expect(dayOf(42)).toBeNull()
  })
})

describe('the report', () => {
  test('one answer per message id; subagent answers apart; days, sessions, workspaces, models', async () => {
    const home = join(ROOT, 'bot')
    // Claude Code writes a line per content block, each repeating the usage of the same response.
    sessionFile(home, 'aaaaaaaa-0000-4000-8000-000000000001.jsonl', [
      user(at(0)), answer('msg_1', at(0)), answer('msg_1', at(0)), answer('msg_1', at(0)),
      answer('msg_2', at(0), { side: true, model: 'claude-haiku-5-5' }),
      answer('msg_3', at(1), { session: 'sess-2' }),
      answer('msg_4', at(20)), // outside a 14-day window
      answer('msg_5', at(0), { model: '<synthetic>' }), // Claude Code's own placeholder, not a model call
      answer('msg_6', at(0), { model: 'claude-opus-5-5[1m]' }),
    ])
    const r = await usageReport(14, NOW)
    expect(r.days).toBe(14)
    expect(r.from).toBe('2026-10-22')
    expect(r.to).toBe('2026-11-04')
    expect(r.perDay).toHaveLength(14)
    expect(r.totals.turns).toBe(3) // msg_1, msg_3, msg_6
    expect(r.totals.subagentTurns).toBe(1)
    expect(r.totals.sessions).toBe(2)
    const today = r.perDay.at(-1)!
    expect(today).toMatchObject({ day: '2026-11-04', turns: 2, subagentTurns: 1 })
    expect(r.perDay.at(-2)).toMatchObject({ day: '2026-11-03', turns: 1 })
    expect(r.byWorkspace).toEqual([expect.objectContaining({ id: 'coordinator', label: 'Coordinator', turns: 3, subagentTurns: 1 })])
    expect(r.byModel.map(m => m.model).sort()).toEqual(['claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5'])
    // Each id with Claude Code's own name for it: "Opus 5.5" (the alias opus), never "Default (recommended)".
    expect(Object.fromEntries(r.byModel.map(m => [m.model, m.name]))).toEqual({ 'claude-haiku-5-5': 'Haiku 5.5', 'claude-opus-5-5': 'Opus 5.5', 'claude-sonnet-5-5': 'Sonnet 5.5' })
    // 2 Sonnet answers (100 in, 50 out), 1 Opus, 1 Haiku.
    const expected = 2 * (100 * 2 + 50 * 10) + (100 * 4 + 50 * 20) + (100 * 0.1 + 50 * 0.5)
    expect(r.totals.usd).toBeCloseTo(expected / 1e6, 6)
    // Read from the file: msg_1 (once), msg_2, msg_3, msg_4 (outside the window), msg_6.
    expect(r.parser).toMatchObject({ ok: true, files: 1, turns: 5, bad: 0, unreadable: 0 })
    // Counts only: no message text ever leaves the report.
    expect(JSON.stringify(r)).not.toContain(SECRET)
  })

  test('every listed workspace counts, each under its own name', async () => {
    createWorkspace({ id: 'art', label: 'Art room', template: 'blank' })
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000002.jsonl', [answer('m1', at(0))])
    sessionFile(join(WORKSPACES_ROOT, 'art'), 'aaaaaaaa-0000-4000-8000-000000000003.jsonl', [answer('m2', at(0)), answer('m3', at(2))])
    const r = await usageReport(7, NOW)
    expect(r.byWorkspace.map(w => [w.id, w.label, w.turns])).toEqual([['art', 'Art room', 2], ['coordinator', 'Coordinator', 1]])
  })

  test('a model of no known family is counted and flagged, with no money', async () => {
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000004.jsonl', [answer('m1', at(0), { model: 'some-other-model' })])
    const r = await usageReport(7, NOW)
    expect(r.totals).toMatchObject({ turns: 1, unpriced: 1, estimated: 0, usd: 0 })
    expect(r.byModel[0]).toMatchObject({ model: 'some-other-model', name: 'some-other-model', priced: false })
  })
  // docs/ADR-019 H1: Fable 5.2 answers showed as $0 while the table knew only 5.1 (the audit of 2026-11-15, B1).
  test('a version the table does not name yet counts money, and is said to be an estimate', async () => {
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000014.jsonl', [answer('m1', at(0), { model: 'claude-fable-5-3' }), answer('m2', at(0), { model: 'claude-fable-5-2' })])
    const r = await usageReport(7, NOW)
    expect(r.totals).toMatchObject({ turns: 2, unpriced: 0, estimated: 1 })
    expect(r.totals.usd).toBeGreaterThan(0)
    expect(r.byModel.map(m => [m.model, m.priced]).sort()).toEqual([['claude-fable-5-2', true], ['claude-fable-5-3', true]])
  })

  test('reads only what was added since the last report; a rewritten file is read again', async () => {
    const file = sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000005.jsonl', [answer('m1', at(0))])
    expect((await usageReport(7, NOW)).totals.turns).toBe(1)
    // A line still being written (no newline yet) waits for the next read.
    appendFileSync(file, JSON.stringify(answer('m2', at(0))) + '\n' + JSON.stringify(answer('m3', at(0))).slice(0, 40))
    expect((await usageReport(7, NOW)).totals.turns).toBe(2)
    appendFileSync(file, JSON.stringify(answer('m3', at(0))).slice(40) + '\n')
    expect((await usageReport(7, NOW)).totals.turns).toBe(3)
    writeFileSync(file, JSON.stringify(answer('n1', at(0))) + '\n')
    expect((await usageReport(7, NOW)).totals.turns).toBe(1)
  })

  test('a file the parser cannot read is reported, not guessed', async () => {
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000006.jsonl', Array.from({ length: 25 }, (_, i) => ({ kind: 'something-new', i, ts: at(0) })))
    const r = await usageReport(7, NOW)
    expect(r.parser).toMatchObject({ ok: false, unreadable: 1, files: 1 })
    expect(r.totals.turns).toBe(0)
  })

  // The real bot, 2026-11-10: a session that hit a limit before the model answered holds only Claude Code's
  // own placeholder answers. Nothing in it is a model call, and nothing in it was misread.
  test('a session with only placeholder answers was read, and warns of nothing', async () => {
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000007.jsonl', [
      ...Array.from({ length: 30 }, (_, i) => ({ type: 'attachment', i, timestamp: at(0) })),
      answer('p1', at(0), { model: '<synthetic>' }), answer('p2', at(0), { model: '<synthetic>' }),
    ])
    const r = await usageReport(7, NOW)
    expect(r.parser).toMatchObject({ ok: true, unreadable: 0, files: 1, bad: 0 })
    expect(r.totals.turns).toBe(0)
  })

  test('tool calls and blocked calls per day from the audit log; the hook test run is left out', async () => {
    auditFile('2026-11-04', [
      { ts: at(0), session: 's', tool: 'Read', input: '{}', resultChars: 1 },
      { ts: at(0), session: 's', tool: 'Read', input: '{}', resultChars: 1 },
      { ts: at(0), session: 's', tool: 'Bash', input: '{}', resultChars: 1 },
      { ts: at(0), tool: 'Bash', input: 'BLOCKED: x', blocked: true },
      { ts: at(0), session: 'test', tool: 'Write', input: '{}', resultChars: 1 },
    ])
    auditFile('2026-09-01', [{ ts: new Date(2026, 8, 1, 12).toISOString(), session: 's', tool: 'Old', input: '{}', resultChars: 1 }])
    const r = await usageReport(7, NOW)
    expect(r.perDay.at(-1)).toMatchObject({ tools: 3, blocked: 1 })
    expect(r.topTools).toEqual([{ tool: 'Read', calls: 2 }, { tool: 'Bash', calls: 1 }])
  })

  test('the window: 1 to 90 days, 14 when not a number', async () => {
    expect((await usageReport(0, NOW)).days).toBe(1)
    expect((await usageReport(500, NOW)).days).toBe(MAX_DAYS)
    expect((await usageReport('x', NOW)).days).toBe(14)
    expect((await usageReport(null, NOW)).days).toBe(14)
    expect((await usageReport(7, NOW)).perDay.map(d => d.day)).toEqual(['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'])
  })

  test('a long session keeps only the turns a report can still show (MAX_DAYS)', async () => {
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000007.jsonl', [answer('old', at(MAX_DAYS + 5)), answer('new', at(0))])
    const r = await usageReport(7, NOW)
    expect(r.totals.turns).toBe(1)
    expect(r.parser.turns).toBe(1)
  })

  test('two reports at the same time, with different windows, each see every file they cover', async () => {
    // An older session only the 30-day report covers, and one from today.
    const old = sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000008.jsonl', [answer('o1', at(20))])
    utimesSync(old, new Date(at(20)), new Date(at(20)))
    sessionFile(join(ROOT, 'bot'), 'aaaaaaaa-0000-4000-8000-000000000009.jsonl', [answer('n1', at(0))])
    const [week, month] = await Promise.all([usageReport(7, NOW), usageReport(30, NOW)])
    expect(week.totals.turns).toBe(1)
    expect(month.totals.turns).toBe(2)
  })
})
