# Usage data for the C1 dashboard (2026-11-04)

What `settings-app/lib/usage.ts` (ROADMAP 1.5) reads, and where its numbers come from.

## Claude API list prices (for the "API-equivalent" estimate only)

Source: Anthropic's `claude-api` skill bundled with Claude Code 2.1.317 on the dev PC, price table cached 2026-10-06 (its SKILL.md "Current Models" and `shared/prompt-caching.md` "Economics"). Not fetched live; check again before relying on the numbers.

| Bot alias | Model id | Input $/MTok | Output $/MTok | Cache read $/MTok |
|---|---|---|---|---|
| fable | `claude-fable-5-1` | 10.00 | 50.00 | 0.25 |
| opus | `claude-opus-5-5` | 4.00 | 20.00 | 0.20 |
| sonnet | `claude-sonnet-5-5` | 2.00 | 10.00 | 0.20 |
| haiku | `claude-haiku-5-5` | 0.10 (prompts up to 100K tokens; 0.50 above) | 0.50 (2.50 above) | not listed: 0.1x input (0.01) assumed |

- Cache writes cost 1.25x the input price for the 5-minute cache and 2x for the 1-hour cache.
- The relative cost hints in `settings-app/lib/settings/schema/bot.ts` (sonnet 1, haiku 0.05, opus 2, fable 5) match the input prices.
- The bot runs on the owners' Max subscription. These numbers estimate what the same tokens would cost on the API; the app cannot see how much subscription quota they used.

## Claude Code session files (internal format, checked on the dev PC)

Checked on 2026-11-04 against this PC's own Claude Code files, reading keys and counts only (never message text):

- Location: `%USERPROFILE%\.claude\projects\<folder>\<session id>.jsonl`, where `<folder>` is the session's working folder with every character other than A-Z, a-z and 0-9 replaced by `-` (for example `C:\Program Files\...` becomes `C--Program-Files-...`). A safe-mode test instance uses `<data copy>\claude-projects` instead.
- One JSON object per line. Assistant lines carry `type: "assistant"`, `isSidechain` (subagents), `cwd`, `sessionId`, `timestamp` (ISO), `message.id`, `message.model` and `message.usage` (`input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, and `cache_creation.ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens`).
- **Claude Code writes one line per content block** (thinking, text, tool use) of an API response, and every one repeats the response's usage. In a sample tail, 269 assistant lines with usage were 105 distinct `message.id` values, the repeats always identical. Usage is therefore counted once per `message.id`.
- The context size of an answer is input + cache read + cache write tokens (used by the W2 resume policy, `lib/transcripts.ts`).

Because the format is internal, the report includes a parser check: a session file with 20 or more lines from which no answer could be read is counted as unreadable, and the page shows a warning instead of silently showing low numbers.

## Audit log

`logs/audit-<UTC date>.jsonl`: one line per tool call from the audit hook (`ts`, `session`, `tool`, ...), plus the guard's blocked calls (`blocked: true`). Lines of the hook test run (`session: "test"`) are left out, as on the log page.
