// The throwaway folders a test run makes, taken away once the whole run ends. bun test runs no
// process.on('exit') listener (as jest and vitest do not), so the end of a run is the afterAll of the
// file bunfig.toml preloads (tests/preload.ts; bun's docs, test/lifecycle). Without it 2,675 folders had
// piled up in TEMP by 2026-11-14: one per run, and bun run mutate makes a run per change it tries.
// No hook here: a file that imports this one must not end the run's folders when its own tests end.
import { rmSync } from 'node:fs'

const made: string[] = []
export const madeTemp = (dir: string) => { made.push(dir) }
export function dropTemps(): void {
  for (const dir of made.splice(0)) {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* a file still open: the system's own cleaning takes it */ }
  }
}
