// A stand-in for PowerShell, for tests of what the app does around a discord-bot.ps1 call (lib/script.ts,
// lib/tunnel.ts, lib/botctl.ts) in this test process. The app starts `powershell.exe` by name, so a program
// of that name earlier on the path is what it runs; the real script, the bot and Discord are never reached.
// What it answers for each command is read from stand-in.json in SETTINGS_ROOT, which the app passes on.
// tests/settings/slow-script.test.ts does the same against a whole running app. The program itself, and why
// it is built once for the PC and outside a test's clock: ./stand-in-build.ts.
import { afterAll, beforeAll } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { ROOT } from './setup'
import { standInBuilt, type Answer } from './stand-in-build'

export type { Answer }

const pathKey = () => Object.keys(process.env).find(k => k.toLowerCase() === 'path') ?? 'Path'

// For a describe whose tests make the app start the script: the stand-in is first on this process's path from
// before its first test until after its last. Call it in the describe, where its hooks belong.
export function useStandIn(): { answers(byCommand: Record<string, Answer>): void; calls(): { command: string; flags: string[]; names: string[] }[] } {
  const at = standInBuilt()
  let pathBefore: string | undefined
  let first = false
  beforeAll(() => {
    pathBefore = process.env[pathKey()]
    process.env[pathKey()] = at() + delimiter + (pathBefore ?? '')
    first = true
  })
  afterAll(() => {
    if (!first) return
    if (pathBefore === undefined) delete process.env[pathKey()]
    else process.env[pathKey()] = pathBefore
  })
  return {
    answers(byCommand) { writeFileSync(join(ROOT, 'stand-in.json'), JSON.stringify(byCommand)) },
    calls() {
      try { return readFileSync(join(ROOT, 'stand-in.calls'), 'utf8').trim().split('\n').filter(Boolean).map((l: string) => JSON.parse(l)) } catch { return [] }
    },
  }
}
