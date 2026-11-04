// The worker kit's skill (worker-kit/skills/director-inbox, ROADMAP 2.1, ADR-003 "Design" 2): only
// the dev can start it, and the only commands it may run without the dev's permission prompt are
// the two read-only Issue commands. Anything that changes a label, a file or a repository must keep
// going through the dev's prompt, so a task text aimed at Claude cannot act on its own.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = join(import.meta.dir, '..', '..', 'worker-kit', 'skills', 'director-inbox')
const text = readFileSync(join(DIR, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n')
const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)
const front = (m ? Bun.YAML.parse(m[1]) : null) as Record<string, unknown> | null

// allowed-tools: a comma- or space-separated string or a YAML list (Claude Code skills reference).
// Entries are split on commas only, outside parentheses, because a rule has spaces inside them.
function allowedTools(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String)
  if (typeof v !== 'string') return []
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of v) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

describe('worker kit: director-inbox', () => {
  test('the file has YAML frontmatter and a body', () => {
    expect(front).not.toBeNull()
    expect(m![2].trim().length).toBeGreaterThan(0)
  })

  test('its name matches its folder', () => {
    expect(front!.name).toBe('director-inbox')
  })

  test('only the dev can start it: Claude never loads it by itself', () => {
    expect(front!['disable-model-invocation']).toBe(true)
    expect(front!['user-invocable']).not.toBe(false)
  })

  test('pre-approved without a prompt: the two read-only Issue commands, nothing else', () => {
    const tools = allowedTools(front!['allowed-tools'])
    expect(tools.length).toBeGreaterThan(0)
    for (const t of tools) expect(t).toMatch(/^Bash\(gh issue (list|view):\*\)$/)
  })

  test('the allowed-tools reader splits on commas outside a rule only', () => {
    expect(allowedTools('Bash(gh issue list:*), Bash(gh issue view:*)')).toEqual(['Bash(gh issue list:*)', 'Bash(gh issue view:*)'])
    expect(allowedTools(['Read', 'Bash(git push:*)'])).toEqual(['Read', 'Bash(git push:*)'])
    expect(allowedTools(undefined)).toEqual([])
  })
})
