// "Would the guard let this person do that?", answered by the guard itself on the policy in force, so
// an owner can ask on the role page before anyone tries it on Discord. The call is made up here and
// only judged: nothing runs, nothing reaches Discord, and the guard writes no log line for it.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GROUP_IDS, GUARD_GROUPS, type GroupId } from '../../hooks/guard-rules'
import { CHECK_ACTIONS } from '../contract/roles'
import { botDir, guardPolicyFile, snowflake } from '../store'
import { HOOKS_DIR } from '../infra/paths'
import { HttpError } from '../infra/http-error'

export type CheckAction = (typeof CHECK_ACTIONS)[number]
export type RightsAnswer = { allowed: boolean; rule: string | null; group: GroupId | null }

// The tool call each choice stands for, as Claude Code would hand it to the hook.
export function callOf(action: CheckAction, target: string): [string, Record<string, unknown>] {
  switch (action) {
    case 'read': return ['Read', { file_path: target }]
    case 'write': return ['Write', { file_path: target, content: 'x' }]
    case 'attach': return ['mcp__plugin_discord_discord__reply', { chat_id: '1', text: 'x', files: [target] }]
    case 'web': return ['WebFetch', { url: target, prompt: 'x' }]
    case 'shell': return ['Bash', { command: target }]
    case 'tool': return [target, {}]
  }
}

export const groupOfRule = (rule: string | null): GroupId | null =>
  (rule && GROUP_IDS.find(g => (GUARD_GROUPS[g].rules as readonly string[]).includes(rule))) || null

// One call judged by the guard, for one sender. A session file with that person's message is what
// tells the guard who is asking, as on the real bot (hooks/guard.ts sendersOfTurn).
export function judgeCall(policyFile: string, home: string, userId: string, action: CheckAction, target: string): RightsAnswer {
  const dir = mkdtempSync(join(tmpdir(), 'rights-check-'))
  try {
    const session = join(dir, 'session.jsonl')
    const prompt = 'rights-check'
    writeFileSync(session, JSON.stringify({
      type: 'user', promptId: prompt, isMeta: true, origin: { kind: 'channel', server: 'plugin:discord:discord' }, promptSource: 'system', turnOrigin: 'peer',
      turnPosition: { promptIndex: 0, turnIndex: 1 }, message: { role: 'user', content: `<channel source="discord" chat_id="1" message_id="2" user="check" user_id="${userId}" ts="t">check</channel>` },
    }) + '\n')
    const [tool_name, tool_input] = callOf(action, target)
    const p = Bun.spawnSync(['bun', `--config=${join(HOOKS_DIR, 'bunfig.toml')}`, '--no-env-file', join(HOOKS_DIR, 'guard.ts'), '--policy', policyFile], {
      stdin: Buffer.from(JSON.stringify({ tool_name, tool_input, cwd: home, transcript_path: session, prompt_id: prompt })),
      cwd: home, env: { ...process.env, GUARD_NO_LOG: '1', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' }, timeout: 15_000,
    })
    if (p.exitCode !== 0 && p.exitCode !== 2) throw new HttpError(500, 'guard ตอบไม่ได้ ลองใหม่อีกครั้ง')
    const rule = p.exitCode === 2 ? (p.stderr.toString().match(/\[guard rule ([a-z][a-z0-9.-]{0,40})\]/)?.[1] ?? null) : null
    return { allowed: p.exitCode === 0, rule, group: groupOfRule(rule) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function checkRights(userId: unknown, action: unknown, target: unknown): RightsAnswer {
  const id = snowflake(userId, 'User ID')
  if (typeof action !== 'string' || !(CHECK_ACTIONS as readonly string[]).includes(action)) throw new HttpError(400, 'เลือกสิ่งที่จะลอง')
  const what = typeof target === 'string' ? target.trim() : ''
  if (!what || what.length > 1000 || [...what].some(c => c.charCodeAt(0) < 32)) throw new HttpError(400, 'ใส่สิ่งที่จะลอง เช่น path ของไฟล์')
  if (action === 'tool' && !/^[A-Za-z][A-Za-z0-9_:.-]{0,120}$/.test(what)) throw new HttpError(400, 'ชื่อเครื่องมือไม่ถูกต้อง')
  return judgeCall(guardPolicyFile(), botDir(), id, action as CheckAction, what)
}
