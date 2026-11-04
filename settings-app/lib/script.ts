// Runs discord-bot.ps1 subcommands. In safe mode only read-only commands are allowed.
import { HttpError, SAFE, SCRIPT } from './store'

const SAFE_COMMANDS = new Set(['state', 'tunnel-status'])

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
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new HttpError(504, `${command} ใช้เวลานานเกินไป`)), 60_000))
  await Promise.race([proc.exited, timeout])
  if (!capture) return ''
  const [out, err] = await Promise.all([new Response(proc.stdout as ReadableStream).text(), new Response(proc.stderr as ReadableStream).text()])
  if (proc.exitCode !== 0) throw new HttpError(500, (err || out).trim().slice(0, 500))
  return out
}
