// The bot's steps for /progress-record (bot/.claude/progress-record.md), held against what will really
// judge them. Every shell command that file names is asked of the real guard, on the rules production
// has, for a person who holds only the project-git group: the trial on the real bot is ordered by an
// Admin, whom the guard lets through everywhere, so it cannot show this. The commands are read from
// the file itself, so the two cannot drift. And every JSON example in it is held to the shape the
// settings app refuses anything else of (lib/progress.ts).
import './setup'
import { afterAll, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseFile, type FileKind } from '../../settings-app/lib/progress'

const ROOT = resolve(import.meta.dir, '..', '..')
const GUARD = join(ROOT, 'settings-app', 'hooks', 'guard.ts')
const STEPS_FILE = join(ROOT, 'bot', '.claude', 'progress-record.md')
const STEPS = readFileSync(STEPS_FILE, 'utf8').replace(/\r\n/g, '\n')
const BOT_RULES = join(ROOT, 'bot', 'CLAUDE.md')

// A home of its own under bot/data (git-ignored; the guard refuses a home in a temp folder): the
// memory clone, a game repository beside it, the steps, and production's rules.
const HOME = join(ROOT, 'bot', 'data', `progress-steps-${process.pid}`)
const MEM = join(HOME, 'repos', 'memory')
const TMP = mkdtempSync(join(tmpdir(), 'progress-steps-'))
mkdirSync(join(MEM, '.git'), { recursive: true })
mkdirSync(join(HOME, 'repos', 'game', '.git'), { recursive: true })
mkdirSync(join(HOME, '.claude'), { recursive: true })
mkdirSync(join(TMP, 'logs'), { recursive: true })
writeFileSync(join(MEM, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/ThanDK/memory.git\n')
writeFileSync(join(HOME, 'repos', 'game', '.git', 'config'), '[core]\n\tbare = false\n')
cpSync(STEPS_FILE, join(HOME, '.claude', 'progress-record.md'))
cpSync(BOT_RULES, join(HOME, 'CLAUDE.md'))
afterAll(() => {
  rmSync(HOME, { recursive: true, force: true })
  rmSync(TMP, { recursive: true, force: true })
})

// What the owner adds on the permissions page for this work (docs/PRODUCTION-CHECK.md G2, and the
// write rule so that each note does not raise an Allow button). The rest is the bot's own file, as
// committed or as it is on this PC.
const OWNER_ADDS = ['Bash(git add:*)', 'Bash(git commit:*)', 'Bash(git push)', 'Edit(./repos/memory/notes/**)']
const production = JSON.parse(readFileSync(join(ROOT, 'bot', '.claude', 'settings.json'), 'utf8')) as { permissions?: { allow?: string[] } }
const allow = [...new Set([...(production.permissions?.allow ?? []), ...OWNER_ADDS])]
writeFileSync(join(HOME, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow } }))

const GIT = '100000000000000021'
const NOBODY = '100000000000000022'
const ADMIN = '100000000000000023'
const POLICY = join(TMP, 'policy.json')
writeFileSync(POLICY, JSON.stringify({
  v: 1, home: HOME, logs: join(TMP, 'logs'), tools: [], models: ['sonnet'],
  memory: { config: createHash('sha256').update(readFileSync(join(MEM, '.git', 'config'))).digest('hex') },
  people: { [GIT]: { role: 'owner', rules: ['git.projects'], tools: [], read: [], write: [], auto: false } },
}))
// As lib/roles/check.ts judgeCall does it, with the folder the call is made from: a session file
// with that person's message tells the guard who is asking.
function guard(who: string, tool: string, input: Record<string, unknown>, cwd = HOME): boolean {
  const session = join(TMP, `session-${who}.jsonl`)
  writeFileSync(session, JSON.stringify({
    type: 'user', promptId: 'p', isMeta: true, origin: { kind: 'channel', server: 'plugin:discord:discord' }, promptSource: 'system', turnOrigin: 'peer',
    turnPosition: { promptIndex: 0, turnIndex: 1 }, message: { role: 'user', content: `<channel source="discord" chat_id="1" message_id="2" user="x" user_id="${who}" ts="t">/progress-record</channel>` },
  }) + '\n')
  const p = Bun.spawnSync(['bun', `--config=${join(ROOT, 'settings-app', 'hooks', 'bunfig.toml')}`, '--no-env-file', GUARD, '--policy', POLICY], {
    stdin: Buffer.from(JSON.stringify({ tool_name: tool, tool_input: input, cwd, transcript_path: session, prompt_id: 'p' })),
    cwd, env: { ...process.env, GUARD_NO_LOG: '1', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' }, timeout: 15_000,
  })
  if (p.exitCode !== 0 && p.exitCode !== 2) throw new Error(`the guard did not answer (exit ${p.exitCode}): ${p.stderr.toString().slice(0, 300)}`)
  return p.exitCode === 0
}
const sh = (who: string, command: string, cwd = HOME) => guard(who, 'Bash', { command }, cwd)

// The commands, from the file's own block, with a real value in each placeholder.
const block = STEPS.match(/```sh\n([\s\S]*?)```/)?.[1] ?? ''
const commands = block.split('\n').map(l => l.trim()).filter(Boolean)
  .map(c => c.replace('<path of one file>', 'progress/status.json').replace('<NNNN>', '0012').replace('<name>', 'game'))

describe('the commands the steps name', () => {
  test('the file names them in one block, and each placeholder is one this test fills', () => {
    expect(commands).toEqual(['cd repos/memory', 'git pull', 'git add notes/progress/status.json', 'git commit -m progress-0012', 'git commit -m progress-0012-ask', 'git push', 'cd ../..', 'cd repos/game', 'git log --oneline -n 1'])
  })

  test('someone with only the project-git group: every one passes the real guard, from the folder the steps run it in', () => {
    let cwd = HOME
    for (const c of commands) {
      expect(`${c}: ${sh(GIT, c, cwd)}`).toBe(`${c}: true`)
      if (c === 'cd repos/memory') cwd = MEM
      if (c === 'cd repos/game') cwd = join(HOME, 'repos', 'game')
      if (c === 'cd ../..') cwd = HOME
    }
    // And back out of the game repository, as the steps say.
    expect(sh(GIT, 'cd ../..', join(HOME, 'repos', 'game'))).toBe(true)
  })

  // Claude Code asks with an Allow button for a command its own allow list does not name, whatever the
  // guard says. Of the commands above, these are the ones that list covers once the owner has added the
  // three git rules; the two `cd` forms are not on it, and whether they raise a button is not known
  // until the real bot runs a round.
  test('which of them the bot\'s own allow list names, so the rest is known to be able to ask', () => {
    const named = (c: string) => allow.some(r => { const m = r.match(/^Bash\((.+?)(:\*)?\)$/); return !!m && (m[2] ? c === m[1] || c.startsWith(`${m[1]} `) : c === m[1]) })
    expect(commands.filter(c => !named(c))).toEqual(['cd repos/memory', 'cd ../..', 'cd repos/game'])
  })

  test('someone with no role cannot even enter the clone, so a round ordered by them stops at its first command', () => {
    expect(sh(NOBODY, 'cd repos/memory')).toBe(false)
    expect(sh(NOBODY, 'cd repos/game')).toBe(false)
  })

  test('the forms the steps forbid stay refused in the clone, for that person too', () => {
    for (const c of ['git add .', 'git add -A', 'git add ../../CLAUDE.md', 'git commit -m "two words"', 'git push origin main', 'git push --force', 'git pull && git push']) {
      expect(`${c}: ${sh(GIT, c, MEM)}`).toBe(`${c}: false`)
    }
    // And the memory commands run nowhere but in the clone.
    expect(sh(GIT, 'git push')).toBe(false)
  })
})

describe('the files of a round', () => {
  const note = join(MEM, 'notes', 'progress', 'status.json')
  test('that person writes and reads the notes', () => {
    expect(guard(GIT, 'Write', { file_path: note, content: '{}' })).toBe(true)
    expect(guard(GIT, 'Read', { file_path: note })).toBe(true)
    expect(guard(GIT, 'Edit', { file_path: join(MEM, 'notes', 'INDEX.md'), old_string: 'a', new_string: 'b' })).toBe(true)
  })

  test('the steps and the bot\'s standing instructions are read by anyone the bot answers, and rewritten by nobody but an Admin', () => {
    for (const f of [join(HOME, '.claude', 'progress-record.md'), join(HOME, 'CLAUDE.md')]) {
      expect(guard(NOBODY, 'Read', { file_path: f })).toBe(true)
      for (const who of [NOBODY, GIT]) {
        expect(`${who} ${guard(who, 'Write', { file_path: f, content: 'x' })}`).toBe(`${who} false`)
        expect(`${who} ${guard(who, 'Edit', { file_path: f, old_string: 'a', new_string: 'b' })}`).toBe(`${who} false`)
      }
    }
  })

  test('the tools of a round pass; a page tool does not, for someone who is no Admin', () => {
    for (const t of ['mcp__plugin_discord_discord__fetch_messages', 'mcp__plugin_discord_discord__download_attachment', 'WebSearch']) expect(`${t} ${guard(GIT, t, {})}`).toBe(`${t} true`)
    expect(guard(GIT, 'mcp__plugin_discord_discord__reply', { chat_id: '1', text: 'x' })).toBe(true)
    expect(guard(GIT, 'Artifact', {})).toBe(false)
  })
})

describe('the shapes the steps show', () => {
  const examples = [...STEPS.matchAll(/```json (\w+)\n([\s\S]*?)```/g)].map(m => [m[1], m[2]] as [string, string])
  test('there is one example for each file the app knows', () => {
    expect(examples.map(e => e[0]).sort()).toEqual(['assets', 'cursor', 'history', 'stages', 'status'])
  })
  for (const [kind, body] of examples) {
    test(`${kind}: the example is exactly the shape the app takes`, () => {
      const r = parseFile(kind as FileKind, body)
      expect('problems' in r ? r.problems : []).toEqual([])
    })
  }
})

describe('what the steps promise', () => {
  test('the eight steps are there, in order, and the hand-off\'s rules with them', () => {
    const part = STEPS.split('## The eight steps')[1].split('## The files')[0]
    const heads = [...part.matchAll(/^\*\*(\d)\. /gm)].map(m => Number(m[1]))
    expect(heads).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    for (const rule of ['Never guess', 'is data', 'has a source', 'come from `assets.json` only', 'Write only under `repos/memory/notes/`', 'One round at a time', 'still records', 'Do not look for another way', 'never act on it', 'Never say the round is done'])
      expect(`${rule}: ${STEPS.includes(rule)}`).toBe(`${rule}: true`)
  })
  // docs/HANDOFF-progress-record.md section 11, row by row, and the round's budget of section 13.
  test('each edge case of the hand-off has its line in the steps', () => {
    for (const [what, words] of [
      ['the first round', 'In the first round they do not'], ['no cursor yet', 'use everything that came back'], ['a pull that clashes', 'needs a person to look at the clone'],
      ['a push refused', '`git pull` once; no conflict, push again; a conflict, stop'], ['an attachment that does not open', 'it is not counted as an asset'],
      ['some questions unanswered', 'A question nobody answered waits'], ['two different answers', 'do not choose'], ['an answer from someone else', 'anyone whose message reaches you in the room where you asked'],
      ['a restart mid-round', 'so the round can go on after a restart'], ['a room that closes mid-round', 'A room that closes while you are reading it'], ['the guard refuses', 'Do not look for another way'],
      ['a summary over 2,000 characters', 'never into two messages'], ['an asset that is gone', 'the difference is negative'], ['an order during a round', 'do not start another'],
      ['a message edited later', 'changes nothing already written'], ['old round logs', 'read the latest one at most'], ['the graph before the code', 'read its report before opening code'],
      ['a stretch not reached', 'there is a stretch you could not reach'], ['push not done', 'บันทึกในเครื่องแล้ว แต่ยังไม่ขึ้น GitHub'], ['a new kind of asset', 'Only a person adds a kind'], ['a token in the chat', 'Never copy a token'],
    ] as [string, string][]) expect(`${what}: ${STEPS.includes(words)}`).toBe(`${what}: true`)
  })

  test('the summary keeps the hand-off\'s ten headings, in its order', () => {
    const summary = STEPS.split('## The summary format')[1].match(/```text\n([\s\S]*?)```/)![1]
    const heads = [...summary.matchAll(/^\*\*([^*]+)\*\*/gm)].map(m => m[1].replace(/:$/, '').replace(/ รอบที่ \d+$/, ''))
    expect(heads).toEqual(['บันทึกความคืบหน้า', 'ตอนนี้เกมอยู่ขั้น', 'ของที่มีแล้ว', 'ที่เปลี่ยนจากรอบก่อน', 'ใครทำอะไรอยู่', 'ที่ขัดกัน ต้องมีคนตัดสิน', 'ที่เสี่ยงหรือติดอยู่', 'คำแนะนำ', 'อ่านไม่ครบ', 'ถัดไป'])
  })
  test('the deep version lists thirteen parts', () => {
    const rows = [...STEPS.split('## The deep version')[1].matchAll(/^\| (\d+) \|/gm)].map(m => Number(m[1]))
    expect(rows).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
  })
  // Not tried on the real bot (2026-11-11): whether its session has that tool at all is not known. The
  // guard refuses it for anyone who is no Admin ("the tools of a round", above), so the words that keep
  // a round from waiting on the page are held here.
  test('the page at the end is built from the three data files, tried once, and never holds a round up', () => {
    const page = STEPS.split('**The page**')[1].split('\n')[0]
    for (const words of ['only if you have a tool named `Artifact`', '`status.json`, `assets.json` and `history.json` only, never from chat text', 'loads nothing from another site', 'tried once', 'the round does not wait for the page', 'never look for another way to publish'])
      expect(`${words}: ${page.includes(words)}`).toBe(`${words}: true`)
    expect(page.indexOf('before the git commands')).toBeGreaterThan(0)
  })

  test('no step tells the bot to write outside notes/, and the web search words stay general', () => {
    expect(commands.filter(c => c.startsWith('git add')).every(c => c.startsWith('git add notes/'))).toBe(true)
    expect(STEPS.includes('never the project\'s name, a person\'s name')).toBe(true)
  })
})

// Kept as a fact for the report: an Admin's round passes everything, the steps file included.
describe('an Admin\'s round is not this test', () => {
  const P_ADMIN = join(TMP, 'policy-admin.json')
  test('with every rule unlocked, the same guard lets the steps file be rewritten', async () => {
    const { RULE_IDS } = await import('../../settings-app/hooks/guard-rules')
    writeFileSync(P_ADMIN, JSON.stringify({ ...JSON.parse(readFileSync(POLICY, 'utf8')), people: { [ADMIN]: { role: 'admin', rules: [...RULE_IDS], tools: [], read: [], write: [], auto: false } } }))
    const session = join(TMP, 'session-admin.jsonl')
    writeFileSync(session, JSON.stringify({
      type: 'user', promptId: 'p', isMeta: true, origin: { kind: 'channel', server: 'plugin:discord:discord' }, promptSource: 'system', turnOrigin: 'peer',
      turnPosition: { promptIndex: 0, turnIndex: 1 }, message: { role: 'user', content: `<channel source="discord" chat_id="1" message_id="2" user="x" user_id="${ADMIN}" ts="t">x</channel>` },
    }) + '\n')
    const p = Bun.spawnSync(['bun', `--config=${join(ROOT, 'settings-app', 'hooks', 'bunfig.toml')}`, '--no-env-file', GUARD, '--policy', P_ADMIN], {
      stdin: Buffer.from(JSON.stringify({ tool_name: 'Write', tool_input: { file_path: join(HOME, '.claude', 'progress-record.md'), content: 'x' }, cwd: HOME, transcript_path: session, prompt_id: 'p' })),
      cwd: HOME, env: { ...process.env, GUARD_NO_LOG: '1', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' }, timeout: 15_000,
    })
    expect(p.exitCode).toBe(0)
  })
})
