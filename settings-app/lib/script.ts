// Runs discord-bot.ps1 subcommands. In safe mode only read-only commands are allowed.
import { HttpError, SAFE, SCRIPT } from './store'
import { settings } from './settings/service'

const SAFE_COMMANDS = new Set(['state', 'tunnel-status', 'funnel-status'])

export async function runScript(command: string, capture = true): Promise<string> {
  if (SAFE && !SAFE_COMMANDS.has(command)) throw new HttpError(409, `โหมดทดสอบ: ไม่รันคำสั่ง ${command}`)
  const proc = Bun.spawn(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, command], {
    stdin: 'ignore',
    // Commands that start long-lived processes (the bot window, the tunnel) must not capture:
    // the child can inherit the pipe and keep the read open for its whole lifetime.
    stdout: capture ? 'pipe' : 'ignore',
    stderr: capture ? 'pipe' : 'ignore',
    env: { ...process.env, DISCORD_BOT_NONINTERACTIVE: '1' },
  })
  // A hung script is killed rather than left running: a late "start" would launch the bot
  // after the owner was already told it failed.
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill() }, settings().system.scriptTimeoutSec * 1000)
  try { await proc.exited } finally { clearTimeout(timer) }
  if (timedOut) throw new HttpError(504, `${command} ใช้เวลานานเกินไป`)
  if (!capture) {
    if (proc.exitCode !== 0) throw new HttpError(500, `คำสั่ง ${command} ไม่สำเร็จ (code ${proc.exitCode}) · ดูสาเหตุด้วย status-bot.cmd หรือ start-bot.cmd บนคอม`)
    return ''
  }
  const [out, err] = await Promise.all([new Response(proc.stdout as ReadableStream).text(), new Response(proc.stderr as ReadableStream).text()])
  if (proc.exitCode !== 0) throw new HttpError(500, (err || out).trim().slice(0, 500))
  return out
}
