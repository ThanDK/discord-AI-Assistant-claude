// The guard's shapes for what a subagent call names (hooks/guard.ts MODEL_ALIAS, EFFORT_LEVEL, MAX_MODELS and
// MAX_EFFORTS, ADR-022 G1), as the app keeps them: the guard holds shapes, not names, and the app writes the names
// into guard.json from Claude Code's answer. One name of another shape in guard.json makes the whole policy invalid,
// and the guard then stops every tool of the bot, so the app drops what fails these before it writes the file
// (lib/project.ts guardPolicy) and offers a round no other model (lib/settings/schema/director.ts).
// tests/settings/guard-shapes.test.ts holds these to the real guard. No import: the pages may read this file too.

// A model alias, as Claude Code's Agent tool takes one: "a model alias, not a full model ID or inherit"
// (code.claude.com/docs/en/sub-agents, read 2026-11-16).
export const SUBAGENT_ALIAS = /^[a-z]{2,20}$/
export const MAX_SUBAGENT_ALIASES = 50
// An effort level (lib/sources/claude-code/models.ts EFFORT_NAME is the same rule for the bot's own).
export const SUBAGENT_LEVEL = /^[a-z]{2,12}$/
export const MAX_SUBAGENT_LEVELS = 10
