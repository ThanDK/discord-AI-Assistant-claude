// A stand-in for PowerShell, for tests of what the app does around a discord-bot.ps1 call (lib/script.ts,
// lib/tunnel.ts, lib/botctl.ts) in this test process. The app starts `powershell.exe` by name, so a program
// of that name earlier on the path is what it runs; the real script, the bot and Discord are never reached.
// What it answers for each command is read from stand-in.json in SETTINGS_ROOT, which the app passes on.
// tests/settings/slow-script.test.ts does the same against a whole running app.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { tempDir } from './temp'
import { ROOT } from './setup'

// What one command answers: text on stdout and stderr, the exit code, a wait before answering, and a file
// to write when it ends by itself (so a test can tell a program that was killed from one that finished).
export type Answer = { out?: string; err?: string; exit?: number; waitMs?: number; mark?: string }

const SOURCE = `
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const at = process.argv.indexOf('-File')
const [command, ...flags] = process.argv.slice(at + 2)
const root = process.env.SETTINGS_ROOT ?? ''
let answers = {}
try { answers = JSON.parse(readFileSync(join(root, 'stand-in.json'), 'utf8')) } catch {}
appendFileSync(join(root, 'stand-in.calls'), JSON.stringify({ command, flags, names: Object.keys(process.env).sort() }) + '\\n')
const a = answers[command] ?? { err: 'stand-in: no answer for ' + command, exit: 1 }
if (a.waitMs) await Bun.sleep(a.waitMs)
if (a.out) process.stdout.write(a.out)
if (a.err) process.stderr.write(a.err)
if (a.mark) writeFileSync(a.mark, 'ended by itself')
process.exit(a.exit ?? 0)
`

let dir: string | null = null
let pathBefore: string | undefined
const pathKey = () => Object.keys(process.env).find(k => k.toLowerCase() === 'path') ?? 'Path'

// Builds the stand-in once and puts it first on this process's path. Call restore() in afterAll.
export function standIn(): { answers(byCommand: Record<string, Answer>): void; calls(): { command: string; flags: string[]; names: string[] }[]; restore(): void } {
  if (!dir) {
    dir = tempDir('stand-in-')
    writeFileSync(join(dir, 'stand-in.ts'), SOURCE)
    const built = Bun.spawnSync(['bun', 'build', '--compile', join(dir, 'stand-in.ts'), '--outfile', join(dir, 'powershell.exe')], { cwd: dir, stdout: 'ignore', stderr: 'pipe' })
    if (built.exitCode !== 0) throw new Error(`the stand-in did not build: ${built.stderr.toString().slice(0, 300)}`)
    pathBefore = process.env[pathKey()]
    process.env[pathKey()] = dir + delimiter + (pathBefore ?? '')
  }
  return {
    answers(byCommand) { writeFileSync(join(ROOT, 'stand-in.json'), JSON.stringify(byCommand)) },
    calls() {
      try { return readFileSync(join(ROOT, 'stand-in.calls'), 'utf8').trim().split('\n').filter(Boolean).map((l: string) => JSON.parse(l)) } catch { return [] }
    },
    restore() {
      if (!dir) return
      process.env[pathKey()] = pathBefore
      // A stand-in a test left answering still holds the folder: the run's own clean-up waits for it (./temp.ts).
      try { rmSync(dir, { recursive: true, force: true }) } catch { /* removed at the end of the run */ }
      dir = null
    },
  }
}
