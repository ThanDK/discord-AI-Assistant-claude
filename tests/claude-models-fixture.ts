// What Claude Code listed on this PC on 2026-11-16 (Claude Code 2.1.302, `discord-bot.ps1 claude-info`), in the
// shape the app keeps (lib/sources/claude-code/models.ts). The tests and the made-up preview use it in place of this PC's
// Claude Code, which a test never asks. No app module is imported here, so tests/settings/setup.ts can use it
// before the app's folders are fixed.
export type FixtureModel = { value: string; resolved: string; name: string; about: string; effort: boolean; levels: string[] }

const ALL = ['low', 'medium', 'high', 'xhigh', 'max']
export const CLAUDE_MODELS: FixtureModel[] = [
  { value: 'default', resolved: 'claude-opus-5-5', name: 'Default (recommended)', about: 'Opus 5.5 · Best for everyday, complex tasks', effort: true, levels: ALL },
  { value: 'opus', resolved: 'claude-opus-5-5', name: 'Opus 5.5', about: 'For complex work and everyday tasks', effort: true, levels: ALL },
  { value: 'claude-fable-5-2', resolved: 'claude-fable-5-2', name: 'Fable 5.2', about: 'For your toughest challenges', effort: true, levels: ALL },
  { value: 'sonnet', resolved: 'claude-sonnet-5-5', name: 'Sonnet 5.5', about: 'Most efficient for simpler tasks', effort: true, levels: ALL },
  { value: 'haiku', resolved: 'claude-haiku-5-5', name: 'Haiku 5.5', about: 'Fastest for quick answers', effort: true, levels: ALL },
  { value: 'fable', resolved: 'claude-fable-5-1', name: 'Fable 5.1', about: 'Most capable for your hardest and longest-running tasks', effort: true, levels: ALL },
  { value: 'claude-haiku-4-5-20251001', resolved: 'claude-haiku-4-5-20251001', name: 'Haiku 4.5', about: 'Fastest for quick answers', effort: false, levels: [] },
  { value: 'claude-sonnet-5', resolved: 'claude-sonnet-5', name: 'Sonnet 5', about: 'Efficient for routine tasks', effort: true, levels: ALL },
  { value: 'claude-opus-5', resolved: 'claude-opus-5', name: 'Opus 5', about: 'Best for everyday, complex tasks', effort: true, levels: ALL },
  { value: 'claude-fable-5', resolved: 'claude-fable-5', name: 'Fable 5', about: 'Most capable for your hardest and longest-running tasks', effort: true, levels: ALL },
  { value: 'claude-opus-4-8', resolved: 'claude-opus-4-8', name: 'Opus 4.8', about: 'Best for everyday, complex tasks', effort: true, levels: ALL },
  { value: 'claude-opus-4-7', resolved: 'claude-opus-4-7', name: 'Opus 4.7', about: 'Best for everyday, complex tasks', effort: true, levels: ALL },
  { value: 'claude-opus-4-6', resolved: 'claude-opus-4-6', name: 'Opus 4.6', about: 'Best for everyday, complex tasks', effort: true, levels: ['low', 'medium', 'high', 'max'] },
  { value: 'claude-sonnet-4-6', resolved: 'claude-sonnet-4-6', name: 'Sonnet 4.6', about: 'Efficient for routine tasks', effort: true, levels: ['low', 'medium', 'high', 'max'] },
]

// The /advisor entry of the same answer's `commands` (the Agent SDK's SlashCommand), as Claude Code 2.1.302 gave it
// on 2026-11-16 through the worktree's `discord-bot.ps1 claude-info` (docs/ADR-022, "ที่ owner ตัดสินแล้ว" item 5),
// and what the app keeps of it: the models of its hint that the list above holds ("off" is the app's own switch).
export const ADVISOR_COMMAND = { name: 'advisor', description: 'Let Claude consult a stronger model at key moments', argumentHint: '[fable|opus|sonnet|off]' }
export const KEPT_ADVISORS = { state: 'known' as const, names: ['fable', 'opus', 'sonnet'] }

// The file the app keeps the list in (lib/sources/claude-code/info.ts), and the safe-mode stand-in for the script's
// answer (its claude-stand-in.json), as text.
export const infoFileText = (models: FixtureModel[] = CLAUDE_MODELS) => JSON.stringify({ at: 1, models, advisors: KEPT_ADVISORS })
export const standInText = (models: FixtureModel[] = CLAUDE_MODELS) =>
  JSON.stringify({ installed: true, answered: true, plan: 'Claude Ultra', version: '2.1.302', problem: '', models, advisor: { command: true, hint: ADVISOR_COMMAND.argumentHint } })
