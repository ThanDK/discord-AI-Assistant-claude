// PostToolUse hook: append one JSON line per tool call to logs/audit-YYYY-MM-DD.jsonl.
// Logs a truncated input summary and the result size only, never full content.
import { appendFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const LOG_DIR = join(resolve(import.meta.dir, '..', '..'), 'logs')
// Discord bot tokens and GitHub tokens (the bot holds the memory repository's token, ROADMAP 2.2).
const TOKEN_LIKE = /[MNO][A-Za-z\d_-]{23,28}\.[\w-]{6,7}\.[\w-]{27,}|github_pat_\w{20,}|\bgh[pousr]_[A-Za-z\d]{30,}/g

try {
  const input = JSON.parse(await Bun.stdin.text())
  const now = new Date()
  const line = {
    ts: now.toISOString(),
    session: input.session_id,
    tool: input.tool_name,
    input: JSON.stringify(input.tool_input ?? {}).replace(TOKEN_LIKE, '[token]').slice(0, 300),
    resultChars: JSON.stringify(input.tool_response ?? '').length,
  }
  mkdirSync(LOG_DIR, { recursive: true })
  appendFileSync(join(LOG_DIR, `audit-${now.toISOString().slice(0, 10)}.jsonl`), JSON.stringify(line) + '\n')
} catch {}
process.exit(0)
