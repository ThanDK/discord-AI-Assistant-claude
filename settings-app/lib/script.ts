// Runs discord-bot.ps1 subcommands. In safe mode only read-only commands are allowed.
import { SAFE, SCRIPT } from './infra/paths'
import { HttpError } from './infra/http-error'
import { settings } from './settings/service'
import CHILD_ENV from './child-env.json'
import { devlog } from './infra/devlog'

// launch-args only reads (W2: what `start` would run), so a safe-mode switch can check it;
// auth-status only reads `claude auth status` (the overview's check of the Claude account); claude-info only reads
// Claude Code's answer to the start of a session, with no prompt, hook or plugin server (ADR-021).
const SAFE_COMMANDS = new Set(['state', 'tunnel-status', 'funnel-status', 'launch-args', 'auth-status', 'claude-info'])
// The only switch a caller may add: `stop -Quiet` (lib/botctl.ts: no offline notice).
const FLAGS = new Set(['-Quiet'])

// discord-bot.ps1 starts the bot, so it gets only the allowlisted variables (child-env.json,
// shared with the script): this app may itself have been started from a shell or a Claude Code
// session whose variables would otherwise reach the bot (audit R-2).
export function childEnv(src: Record<string, string | undefined> = process.env): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of [...CHILD_ENV.windows, ...CHILD_ENV.tools, ...CHILD_ENV.app]) {
    const v = src[name]
    if (v !== undefined) out[name] = v
  }
  const path = src.Path ?? src.PATH
  if (path !== undefined) out.Path = path
  return out
}

// How many seconds a connection may carry nothing while the app works on its answer. Bun closes an idle
// connection after 10 seconds, also when the handler is still waiting for a script, and the page then gets
// a reset in place of the answer or the 504 below. So a signed-in request waits as long as a script may
// run, and a little more for the answer to be written. 255 is Bun's ceiling; over it, 0 switches the
// connection's own limit off for that request, and the script limit below still ends the handler.
export function socketWaitSec(scriptTimeoutSec: number): number {
  const wait = scriptTimeoutSec + 15
  return wait > 255 ? 0 : wait
}

// Every run in the devlog: debug when it worked, warn when it failed or timed out (always written).
// Only the command, exit code and time: the script's output may hold anything.
// limitMs is the owner's setting; a test names a short one to see a hung script ended.
export async function runScript(command: string, capture = true, flags: string[] = [], limitMs = settings().system.scriptTimeoutSec * 1000): Promise<string> {
  const t0 = performance.now()
  const info = { exit: null as number | null }
  const done = (result: string, exit: number | null, error?: string) => {
    const fields = { ms: Math.round(performance.now() - t0), result, command, exit, ...(error ? { error } : {}) }
    if (result === 'ok') devlog.debug('script.run', fields)
    else devlog.warn('script.run', fields)
  }
  try {
    const out = await run(command, capture, info, flags, limitMs)
    done('ok', 0)
    return out
  } catch (e) {
    const status = (e as HttpError).status
    done(status === 504 ? 'timeout' : status === 409 ? 'refused (safe mode)' : 'failed', info.exit, (e as Error).message.slice(0, 300))
    throw e
  }
}

async function run(command: string, capture: boolean, info: { exit: number | null }, flags: string[], limitMs: number): Promise<string> {
  if (SAFE && !SAFE_COMMANDS.has(command)) throw new HttpError(409, `โหมดทดสอบ: ไม่รันคำสั่ง ${command}`)
  if (flags.some(f => !FLAGS.has(f))) throw new HttpError(500, `ไม่รู้จักตัวเลือก ${flags.join(' ')}`)
  const proc = Bun.spawn(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, command, ...flags], {
    stdin: 'ignore',
    // Commands that start long-lived processes (the bot window, the tunnel) must not capture:
    // the child can inherit the pipe and keep the read open for its whole lifetime.
    stdout: capture ? 'pipe' : 'ignore',
    stderr: capture ? 'pipe' : 'ignore',
    env: { ...childEnv(), DISCORD_BOT_NONINTERACTIVE: '1' },
  })
  // A hung script is killed rather than left running: a late "start" would launch the bot
  // after the owner was already told it failed.
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill() }, limitMs)
  try { await proc.exited } finally { clearTimeout(timer) }
  info.exit = proc.exitCode
  if (timedOut) throw new HttpError(504, `${command} ใช้เวลานานเกินไป`)
  if (!capture) {
    if (proc.exitCode !== 0) throw new HttpError(500, `คำสั่ง ${command} ไม่สำเร็จ (code ${proc.exitCode}) · ดูสาเหตุในแท็บบันทึก หรือด้วย discord-bot.ps1 logs หรือ start-bot.cmd บนคอม`)
    return ''
  }
  const [out, err] = await Promise.all([new Response(proc.stdout as ReadableStream).text(), new Response(proc.stderr as ReadableStream).text()])
  if (proc.exitCode !== 0) throw new HttpError(500, (err || out).trim().slice(0, 500))
  return out
}
