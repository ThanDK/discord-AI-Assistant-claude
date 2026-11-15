// What Claude Code itself does when the guard's hook cannot answer, measured on the installed binary
// (docs/research/hook-failure-2026-11-05.md). Each case is a real claude process with a throwaway
// project and config folder, talking to a local stand-in for the model API that always asks for the
// same tool calls: no account or quota, and nothing reaches the bot or Discord (a window case may still
// try Claude Code's own update check, with no credentials). A tool counts as run only when the file
// it writes exists. Skipped where Claude Code is not installed (CI); pre-push runs it, so an upgrade
// of Claude Code that changes the behaviour shows up here.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { PLACES, place } from '../pool'
import { tempDir } from '../settings/temp'
import { hookCommands } from '../../settings-app/lib/project'

const REPO = resolve(import.meta.dir, '..', '..')
const CLAUDE = Bun.which('claude')
const fwd = (p: string) => p.replace(/\\/g, '/')

type Hook = Record<string, unknown>
type Call = { name: string; input: Record<string, unknown> }
type Case = {
  id: string
  // The hook entry, given the case's folder (the real guard needs its policy file there).
  hook: (dir: string) => Hook
  matcher?: string
  calls: (project: string) => Call[]
  subagentCalls?: (project: string) => Call[]
  // Runs right before the stand-in answers request number n of the main conversation.
  before?: (n: number, settingsFile: string) => Promise<void>
  // A hidden console window with no -p, the way the bot itself runs.
  window?: boolean
  // The real guard refuses a home under AppData, where the temp folder is.
  inProfile?: boolean
  project?: string
  told?: string[]
  finished?: boolean
}

// ----- the hook scripts -----
const SCRIPTS: Record<string, string> = {
  ok: 'process.exit(0)\n',
  deny: "process.stderr.write('refused by the test hook\\n'); process.exit(2)\n",
  exit1: 'process.exit(1)\n',
  exit3: 'process.exit(3)\n',
  broken: 'this is not ( valid typescript\n',
  throws: "throw new Error('boom')\n",
  hangs: 'await Bun.sleep(20000)\n',
  noise: "console.log('plain text on stdout'); console.error('a warning on stderr'); process.exit(0)\n",
  badjson: "console.log('{\"hookSpecificOutput\":'); process.exit(0)\n",
  empty: '',
}
let tmp = ''
let profileTmp = ''
const script = (name: string) => `bun "${fwd(join(tmp, 'scripts', `${name}.ts`))}"`

// ----- the cases -----
const writeCall = (project: string, file = 'marker.txt'): Call => ({ name: 'Write', input: { file_path: join(project, file), content: 'x\n' } })
const bashCall: Call = { name: 'Bash', input: { command: 'printf x > bash-marker.txt', description: 'write a marker' } }
const both = (project: string) => [writeCall(project), bashCall]
const BLOCK = { onFailure: 'block' }

// Every way the guard can fail to answer. Without the setting the tool runs; with it the tool stops.
const FAILURES: [string, string, (s: typeof script) => Hook][] = [
  ['missing', 'the guard file is missing', s => ({ command: s('does-not-exist') })],
  ['broken', 'the guard file has a syntax error', s => ({ command: s('broken') })],
  ['throws', 'the guard crashes as it starts', s => ({ command: s('throws') })],
  ['exit1', 'the guard exits with code 1', s => ({ command: s('exit1') })],
  ['exit3', 'the guard exits with code 3', s => ({ command: s('exit3') })],
  ['nobun', 'bun is not installed (through the shell)', s => ({ command: s('ok').replace(/^bun /, 'bun-not-installed-xyz ') })],
  ['noexe', 'bun is not installed (no shell)', s => ({ command: 'bun-not-installed-xyz', args: [s('ok').slice(5, -1)] })],
  ['hangs', 'the guard hangs past its timeout', s => ({ command: s('hangs'), timeout: 2 })],
]
const cases: Case[] = FAILURES.flatMap(([id, , hook]) => [
  { id: `${id}-default`, hook: () => hook(script), calls: both },
  { id: `${id}-block`, hook: () => ({ ...hook(script), ...BLOCK }), calls: both },
])
for (const [id, name] of [['ok', 'ok'], ['deny', 'deny'], ['noise', 'noise'], ['badjson', 'badjson'], ['empty', 'empty']] as const) {
  cases.push({ id: `${id}-block`, hook: () => ({ command: script(name), ...BLOCK }), calls: both })
}
cases.push({ id: 'deny-default', hook: () => ({ command: script('deny') }), calls: both })

// The real guard with the command the app writes (lib/project.ts).
function realGuard(dir: string): Hook {
  mkdirSync(join(dir, 'policy'))
  mkdirSync(join(dir, 'logs'))
  writeFileSync(join(dir, 'policy', 'guard.json'), JSON.stringify({ v: 1, home: join(dir, 'project'), logs: join(dir, 'logs'), tools: [], models: [] }))
  return { command: hookCommands(join(REPO, 'settings-app', 'hooks'), join(dir, 'policy', 'guard.json')).guard, ...BLOCK }
}
const outside = (project: string) => writeCall(join(project, '..'), 'outside-marker.txt')
cases.push({ id: 'guard-inside', inProfile: true, hook: realGuard, calls: p => [writeCall(p)] })
cases.push({ id: 'guard-outside', inProfile: true, hook: realGuard, calls: p => [outside(p)] })
cases.push({ id: 'guard-shell', inProfile: true, hook: realGuard, calls: () => [bashCall] })
// With no Git Bash, Claude Code runs the same command in PowerShell, whose quoting differs.
cases.push({ id: 'guard-powershell-inside', inProfile: true, hook: d => ({ ...realGuard(d), shell: 'powershell' }), calls: p => [writeCall(p)] })
cases.push({ id: 'guard-powershell-outside', inProfile: true, hook: d => ({ ...realGuard(d), shell: 'powershell' }), calls: p => [outside(p)] })

// Files the bot could write in its own folder (the guard allows them, an Allow click away), which
// Bun reads from the folder it starts in: a preload that exits 0 before the hook's own code, and an
// .env that switches the guard's log off.
function plant(dir: string): void {
  writeFileSync(join(dir, 'project', 'bunfig.toml'), `preload = ["${fwd(join(tmp, 'scripts', 'ok.ts'))}"]\n`)
  writeFileSync(join(dir, 'project', '.env'), 'GUARD_NO_LOG=1\n')
}
const OWN_CONFIG = fwd(join(REPO, 'settings-app', 'hooks', 'bunfig.toml'))
cases.push({ id: 'plant-plain', hook: d => { plant(d); return { command: script('deny'), ...BLOCK } }, calls: both })
cases.push({ id: 'plant-own-config', hook: d => { plant(d); return { command: script('deny').replace(/^bun /, `bun --config="${OWN_CONFIG}" --no-env-file `), ...BLOCK } }, calls: both })
cases.push({ id: 'plant-guard', inProfile: true, hook: d => { const h = realGuard(d); plant(d); return h }, calls: p => [outside(p)] })

// settings.local.json outranks settings.json.
cases.push({ id: 'local-off', hook: d => { writeFileSync(join(d, 'project', '.claude', 'settings.local.json'), JSON.stringify({ disableAllHooks: true })); return { command: script('deny'), ...BLOCK } }, calls: both })

// A subagent's own Write: the matcher leaves the Agent call alone, so only the Write is judged.
const subagent = (id: string, hook: () => Hook): Case => ({
  id, hook, matcher: 'Write',
  calls: () => [{ name: 'Agent', input: { description: 'write a marker', prompt: 'SUBAGENT write the marker', subagent_type: 'general-purpose' } }],
  subagentCalls: p => [writeCall(p)],
})
cases.push(subagent('sub-ok', () => ({ command: script('ok') })))
cases.push(subagent('sub-deny', () => ({ command: script('deny') })))
cases.push(subagent('sub-missing-default', () => ({ command: script('does-not-exist') })))
cases.push(subagent('sub-missing-block', () => ({ command: script('does-not-exist'), ...BLOCK })))

// A session already running when the app rewrites its settings file, as a deploy does to a live bot.
const midSession = (id: string, window: boolean): Case => ({
  id, window, hook: () => ({ command: script('does-not-exist') }),
  calls: p => [writeCall(p, 'first.txt'), writeCall(p, 'second.txt')],
  before: async (n, file) => {
    if (n !== 1) return
    const settings = JSON.parse(readFileSync(file, 'utf8'))
    Object.assign(settings.hooks.PreToolUse[0].hooks[0], BLOCK)
    writeFileSync(file, JSON.stringify(settings, null, 2))
    // Claude Code's file watcher, with the margin a busy PC needs.
    await Bun.sleep(8000)
  },
})
cases.push(midSession('mid-session', false))

// The same in a window, the way the bot runs.
cases.push({ id: 'window-missing-default', window: true, hook: () => ({ command: script('does-not-exist') }), calls: both })
cases.push({ id: 'window-missing-block', window: true, hook: () => ({ command: script('does-not-exist'), ...BLOCK }), calls: both })
cases.push({ id: 'window-ok-block', window: true, hook: () => ({ command: script('ok'), ...BLOCK }), calls: both })
cases.push({ id: 'window-guard-inside', window: true, inProfile: true, hook: realGuard, calls: p => [writeCall(p)] })
cases.push({ id: 'window-guard-outside', window: true, inProfile: true, hook: realGuard, calls: p => [outside(p)] })
cases.push(midSession('window-mid-session', true))

const byId = new Map(cases.map(c => [c.id, c]))
// The cases that must wait go first, so the short ones fill the places beside them: a session that holds 8
// seconds for the file watcher, a window (two starts of PowerShell around it), a hook that hangs to its limit.
// In the order they are written above, the longest all started last and ran alone at the end.
const weight = (c: Case) => (c.before ? 3 : 0) + (c.window ? 2 : 0) + (c.id.startsWith('hangs-') ? 1 : 0)
// Sessions at once. Measured alone on 12 cores, 2026-11-15: 2 at once 49 s, 3: 36 s, 4: 29 s, 6: 25 to 27 s
// with every core busy, 8: 29 s, 10: 25 s. More than six gains nothing: 42 real sessions are the work.
const SESSIONS = Math.min(6, PLACES)

// ----- the stand-in for the model API -----
const sse = (events: Record<string, unknown>[]) => events.map(e => `event: ${String(e.type)}\ndata: ${JSON.stringify(e)}\n\n`).join('')
function answer(call: Call | undefined, model: string): string {
  const start = { type: 'message_start', message: { id: `msg_${crypto.randomUUID()}`, type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }
  const body = call
    ? [
        { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `toolu_${crypto.randomUUID().slice(0, 12)}`, name: call.name, input: {} } },
        { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(call.input) } },
      ]
    : [
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'done' } },
      ]
  return sse([start, ...body, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }, { type: 'message_stop' }])
}
const textOf = (content: unknown): string => typeof content === 'string' ? content
  : Array.isArray(content) ? content.map((b: any) => b.text ?? textOf(b.content)).join(' ') : ''

let server: ReturnType<typeof Bun.serve> | undefined
function startApi() {
  server = Bun.serve({
    hostname: '127.0.0.1', port: 0, idleTimeout: 120,
    async fetch(req) {
      const m = new URL(req.url).pathname.match(/^\/([^/]+)\/v1\/messages(\/count_tokens)?$/)
      if (!m) return new Response('{}', { status: 404 })
      if (m[2]) return Response.json({ input_tokens: 1 })
      const c = byId.get(m[1]!)!
      const body: any = await req.json()
      const results = (body.messages ?? []).flatMap((x: any) => (Array.isArray(x.content) ? x.content : [])).filter((b: any) => b.type === 'tool_result')
      for (const r of results) { const t = textOf(r.content); if (!c.told!.includes(t)) c.told!.push(t) }
      const inSubagent = textOf(body.messages?.[0]?.content).includes('SUBAGENT')
      const plan = inSubagent ? c.subagentCalls!(c.project!) : c.calls(c.project!)
      // Requests without tools are Claude Code's own side questions (a title, say).
      const call = body.tools?.length ? plan[results.length] : undefined
      if (call && !inSubagent) await c.before?.(results.length, join(c.project!, '.claude', 'settings.json'))
      if (!call && body.tools?.length && !inSubagent) c.finished = true
      return new Response(answer(call, body.model ?? 'stand-in'), { headers: { 'content-type': 'text/event-stream' } })
    },
  })
}

// ----- one real claude process per case -----
// Nothing of the session running these tests. CLAUDE_CODE_GIT_BASH_PATH stays, as for the bot (lib/child-env.json).
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE(?!_CODE_GIT_BASH_PATH$)|ANTHROPIC|HTTPS?_PROXY|ALL_PROXY|GIT_)/i.test(k))) as Record<string, string>
async function run(c: Case): Promise<void> {
  const dir = join(c.inProfile ? profileTmp : tmp, c.id)
  const project = join(dir, 'project')
  const config = join(dir, 'config')
  mkdirSync(join(project, '.claude'), { recursive: true })
  mkdirSync(config)
  c.project = project
  c.told = []
  // The bot's folder is trusted: the hooks and allow rules of an untrusted folder do not load.
  writeFileSync(join(config, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, projects: { [fwd(project)]: { hasTrustDialogAccepted: true } } }))
  writeFileSync(join(project, '.claude', 'settings.json'), JSON.stringify({
    permissions: { allow: ['Write', 'Edit', 'Bash', 'Agent'] },
    hooks: { PreToolUse: [{ matcher: c.matcher ?? '*', hooks: [{ type: 'command', ...c.hook(dir) }] }] },
  }, null, 2))
  const env = {
    ...baseEnv,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server!.port}/${c.id}`,
    CLAUDE_CONFIG_DIR: config,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    DISABLE_AUTOUPDATER: '1',
    // What discord-bot.ps1 gives the bot.
    CLAUDE_CODE_USE_POWERSHELL_TOOL: '0',
    CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1',
  }
  if (c.window) {
    // The prompt names this run, so the stop below can tell this process from a later one with its PID.
    const marker = `hook-failure-test-${process.pid}-${c.id}`
    const line = `(Start-Process -FilePath '${CLAUDE}' -ArgumentList '${marker}','--no-chrome','--permission-mode','manual','--model','haiku' -WorkingDirectory '${project}' -WindowStyle Hidden -PassThru).Id`
    const ps = Bun.spawn(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', line], { env: { ...env, ANTHROPIC_AUTH_TOKEN: 'stand-in' }, stdout: 'pipe', stderr: 'ignore' })
    const pid = parseInt(await new Response(ps.stdout).text(), 10)
    const until = Date.now() + 60_000
    while (!c.finished && Date.now() < until) await Bun.sleep(200)
    await Bun.sleep(300)
    const stop = `Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' | Where-Object { $_.CommandLine -like '*${marker}*' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F | Out-Null }`
    // Awaited, not spawnSync: that held this whole process for the second PowerShell takes, and the stand-in
    // API with it, so every other session waited for its answer meanwhile.
    await Bun.spawn(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', stop], { stdout: 'ignore', stderr: 'ignore' }).exited
    return
  }
  const proc = Bun.spawn([CLAUDE!, '-p', 'go', '--output-format', 'json', '--permission-mode', 'manual', '--model', 'haiku', '--max-turns', '6', '--no-session-persistence'], {
    cwd: project, stdin: 'ignore', stdout: 'ignore', stderr: 'ignore', env: { ...env, ANTHROPIC_API_KEY: 'stand-in' },
  })
  const killer = setTimeout(() => proc.kill(), 60_000)
  await proc.exited
  clearTimeout(killer)
}

const ran = (id: string, file = 'marker.txt') => existsSync(join(byId.get(id)!.project!, file))
const ranOutside = (id: string) => existsSync(join(byId.get(id)!.project!, '..', 'outside-marker.txt'))
const told = (id: string) => byId.get(id)!.told!.join('\n')

describe.skipIf(!CLAUDE)('Claude Code and a guard hook that cannot answer', () => {
  beforeAll(async () => {
    tmp = tempDir('hook-failure-', { real: true })
    profileTmp = tempDir('.hook-failure-test-', { under: homedir() })
    mkdirSync(join(tmp, 'scripts'))
    for (const [name, body] of Object.entries(SCRIPTS)) writeFileSync(join(tmp, 'scripts', `${name}.ts`), body)
    startApi()
    // Every session holds one of the PC's places while it runs (tests/pool.ts), so this file and the others
    // of a parallel run together start no more programs at once than the PC can.
    let next = 0
    const order = [...cases].sort((a, b) => weight(b) - weight(a))
    await Promise.all(Array.from({ length: SESSIONS }, async () => {
      for (;;) {
        const c = order[next++]
        if (!c) return
        const giveBack = await place()
        try { await run(c) } finally { giveBack() }
      }
    }))
    server!.stop(true)
  }, 300_000)
  afterAll(() => {
    server?.stop(true)
    for (const d of [tmp, profileTmp]) {
      if (!d) continue
      try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }) } catch { /* a hung hook may still hold its folder for a moment */ }
    }
  })

  describe.each(FAILURES)('%s', (id, title) => {
    test(`${title}: by default the tools run`, () => {
      expect(ran(`${id}-default`)).toBe(true)
      expect(ran(`${id}-default`, 'bash-marker.txt')).toBe(true)
    })
    test(`${title}: with onFailure: block they stop`, () => {
      expect(ran(`${id}-block`)).toBe(false)
      expect(ran(`${id}-block`, 'bash-marker.txt')).toBe(false)
      expect(told(`${id}-block`)).toContain('blocking because onFailure is "block"')
    })
  })

  test('a healthy hook works as before with the setting: exit 0 runs the tools, exit 2 refuses them', () => {
    expect([ran('ok-block'), ran('ok-block', 'bash-marker.txt')]).toEqual([true, true])
    expect([ran('deny-default'), ran('deny-default', 'bash-marker.txt')]).toEqual([false, false])
    expect([ran('deny-block'), ran('deny-block', 'bash-marker.txt')]).toEqual([false, false])
    expect(told('deny-block')).toContain('refused by the test hook')
  })

  test('output with exit 0 is not a failure, so a warning from bun cannot stop the bot', () => {
    expect([ran('noise-block'), ran('noise-block', 'bash-marker.txt')]).toEqual([true, true])
  })

  // The hooks reference counts invalid JSON as a failure; 2.1.302 does not. The guard prints nothing.
  test('broken JSON with exit 0 runs the tools, on the version measured', () => {
    expect([ran('badjson-block'), ran('badjson-block', 'bash-marker.txt')]).toEqual([true, true])
  })

  test('the limit of the setting: an emptied guard file exits 0, so the tools run (discord-bot.ps1 guard-check catches this at a start)', () => {
    expect([ran('empty-block'), ran('empty-block', 'bash-marker.txt')]).toEqual([true, true])
  })

  test('the real guard with the setting: allowed inside its folder, refused outside, its own reason reaches the model', () => {
    expect(ran('guard-inside')).toBe(true)
    expect(ranOutside('guard-outside')).toBe(false)
    expect(told('guard-outside')).toContain('Blocked by guard hook: writing outside the bot folder')
    expect(ran('guard-shell', 'bash-marker.txt')).toBe(false)
    expect(told('guard-shell')).toContain('Blocked by guard hook')
  })

  test('the real guard works the same when the command runs in PowerShell (no Git Bash)', () => {
    expect(ran('guard-powershell-inside')).toBe(true)
    expect(ranOutside('guard-powershell-outside')).toBe(false)
    expect(told('guard-powershell-outside')).toContain('Blocked by guard hook: writing outside the bot folder')
  })

  describe('a Bun config and .env planted in the bot\'s folder', () => {
    test('take over a hook started as plain bun: the tools run, and onFailure: block cannot see it', () => {
      expect([ran('plant-plain'), ran('plant-plain', 'bash-marker.txt')]).toEqual([true, true])
    })
    test('do nothing with the hook naming its own config and no env file', () => {
      expect([ran('plant-own-config'), ran('plant-own-config', 'bash-marker.txt')]).toEqual([false, false])
      expect(told('plant-own-config')).toContain('refused by the test hook')
    })
    test('do nothing to the real guard with the command the app writes: it refuses, and logs the refusal', () => {
      expect(ranOutside('plant-guard')).toBe(false)
      expect(told('plant-guard')).toContain('Blocked by guard hook: writing outside the bot folder')
      const logs = join(byId.get('plant-guard')!.project!, '..', 'logs')
      expect(readdirSync(logs).filter(f => f.startsWith('audit-'))).toHaveLength(1)
    })
  })

  test('disableAllHooks: true in settings.local.json switches a project\'s hooks off, so the lockdown takes it out', () => {
    expect([ran('local-off'), ran('local-off', 'bash-marker.txt')]).toEqual([true, true])
  })

  test('a subagent gets the same hook: it runs through a healthy one, and onFailure: block stops it', () => {
    expect(ran('sub-ok')).toBe(true)
    expect(ran('sub-deny')).toBe(false)
    expect(ran('sub-missing-default')).toBe(true)
    expect(ran('sub-missing-block')).toBe(false)
    expect(told('sub-missing-block')).toContain('blocking because onFailure is "block"')
  })

  test('a running session takes the setting from its settings file, with no restart', () => {
    expect([ran('mid-session', 'first.txt'), ran('mid-session', 'second.txt')]).toEqual([true, false])
    expect(told('mid-session')).toContain('blocking because onFailure is "block"')
  })

  describe('in a console window with no -p, the way the bot runs', () => {
    test('the same failure runs the tools by default and stops them with the setting', () => {
      expect([ran('window-missing-default'), ran('window-missing-default', 'bash-marker.txt')]).toEqual([true, true])
      expect([ran('window-missing-block'), ran('window-missing-block', 'bash-marker.txt')]).toEqual([false, false])
      expect(told('window-missing-block')).toContain('blocking because onFailure is "block"')
    })
    test('a healthy hook and the real guard work with the setting', () => {
      expect([ran('window-ok-block'), ran('window-ok-block', 'bash-marker.txt')]).toEqual([true, true])
      expect(ran('window-guard-inside')).toBe(true)
      expect(ranOutside('window-guard-outside')).toBe(false)
      expect(told('window-guard-outside')).toContain('Blocked by guard hook: writing outside the bot folder')
    })
    test('a running session takes the setting with no restart', () => {
      expect([ran('window-mid-session', 'first.txt'), ran('window-mid-session', 'second.txt')]).toEqual([true, false])
    })
  })
})

describe('the Claude Code floor', () => {
  test('stays at or above the first version with onFailure on hooks (official hooks reference)', () => {
    const floor = JSON.parse(readFileSync(join(REPO, 'toolchain.json'), 'utf8')).local.claude.min as string
    expect(Bun.semver.order(floor, '2.1.295')).toBeGreaterThanOrEqual(0)
  })
})
