// The throwaway folders a test run makes, taken away when the tests that made them end. bun test runs no
// process.on('exit') listener (as jest and vitest do not), so the end is the afterAll of the file bunfig.toml
// preloads (tests/preload.ts; bun's docs, test/lifecycle): after the last file of a plain run, and after every
// file of a run with --parallel or --isolate, where each file has folders of its own. Without it 2,675 folders
// had piled up in TEMP by 2026-11-14: one per run, and bun run mutate makes a run per change it tries.
// No hook here: a file that imports this one must not end the run's folders when its own tests end.
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const made: string[] = []
export const madeTemp = (dir: string) => { made.push(dir) }
// Removes a folder, waiting for the moment Windows lets it go. A program a test started can still be inside
// when the test ends (git starts helpers of its own, and they outlive a git that was ended); Windows then
// refuses the delete (EBUSY). One refusal used to leave the folder in TEMP for good, and in a test's set-up
// it failed every later test of the file. node's rm has maxRetries for this, which bun 1.4.4 does not act on
// (measured: it fails at once), so the wait is here: for the folder to be free, never longer than `waitMs`.
export function remove(dir: string, waitMs = 5000): void {
  const until = Date.now() + waitMs
  for (;;) {
    try {
      rmSync(dir, { recursive: true, force: true })
      return
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? ''
      if (!['EBUSY', 'EPERM', 'ENOTEMPTY'].includes(code) || Date.now() > until) throw e
      Bun.sleepSync(25)
    }
  }
}
export function dropTemps(): void {
  for (const dir of made.splice(0)) {
    try { remove(dir) } catch { /* held for more than five seconds: something is still running in it */ }
  }
}

// A new folder that goes with the rest. `real` spells the path as the disk has it: where the user name is long,
// as on a GitHub runner, TEMP has an 8.3 name (RUNNER~1) and the app refuses a home spelled another way. `under`
// is for a folder that cannot be in TEMP (the guard refuses a home under AppData).
export function tempDir(prefix: string, o: { real?: boolean; under?: string } = {}): string {
  const parent = o.under ?? (o.real ? realpathSync.native(tmpdir()) : tmpdir())
  const dir = mkdtempSync(join(parent, prefix))
  made.push(dir)
  return dir
}

// Folders that cost many program starts to build (a git repository with its remote), built once for a test
// file and copied for each test: a folder copy starts no program, where building one repository takes five
// starts of git at 32 ms each (docs/research/test-speed-2026-11-15.md: 375 git starts in one file's fixture).
// The copy goes back to the very path it was built at, so what the folders say about each other still holds.
export function keptFolders(prefix: string) {
  const store = tempDir(prefix)
  const kept = new Map<string, string[]>()
  return {
    keep(name: string, folders: string[]): void {
      folders.forEach((from, n) => cpSync(from, join(store, String(kept.size), String(n)), { recursive: true }))
      kept.set(name, [String(kept.size), ...folders])
    },
    has: (name: string): boolean => kept.has(name),
    restore(name: string): void {
      const entry = kept.get(name)
      if (!entry) throw new Error(`no kept folders named ${name}`)
      const [slot, ...folders] = entry
      folders.forEach((to, n) => {
        if (existsSync(to)) throw new Error(`${to} is already there`)
        mkdirSync(dirname(to), { recursive: true })
        cpSync(join(store, slot, String(n)), to, { recursive: true })
      })
    },
  }
}
