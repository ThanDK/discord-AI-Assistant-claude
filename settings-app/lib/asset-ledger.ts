// The asset ledger as the app keeps it for itself (docs/ADR-015 decision 4): every asset file of each game
// repository, with git's fingerprint and the commits it first came in and last changed in.
//
// It is kept beside the app's clones, outside the bot's folder. The copy in the memory repository
// (notes/assets/ledger.json) is what people and the bot read, written from this one at every preparation;
// the bot can write there, so nothing the app decides is read back from it. The use audit of 2026-11-14
// found three faults in keeping the only copy in the memory: a repository that could not be read once lost
// its history (findings 1, 10, 24), an asset over a million bytes made the file unreadable to its own writer
// (8), and "done means the file exists" was checked against a file the bot could rewrite.
//
// Read leniently, entry by entry: one entry that is not the shape is left out, and the rest stand. A file
// that cannot be read at all is never taken for an empty ledger without a word (devlog).
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { writeJson } from './infra/json-file'
import { devlog } from './infra/devlog'
import { CLONES_DIR } from './game-repos'
import { LEDGER_FOLDER, LEDGER_PATH_MAX, LedgerEntry, LedgerRepo, type Ledger } from './progress'

export const LEDGER_OWN = join(CLONES_DIR, 'ledger.json')
const MAX_BYTES = 64 * 1024 * 1024

// What of a ledger still reads: each repository by its header, each file by its own entry.
export function salvage(raw: unknown): { ledger: Ledger; dropped: number } {
  const ledger: Ledger = { v: 1, repos: {} }
  let dropped = 0
  const repos = raw && typeof raw === 'object' ? (raw as { repos?: unknown }).repos : null
  if (!repos || typeof repos !== 'object') return { ledger, dropped }
  for (const [folder, r] of Object.entries(repos as Record<string, unknown>)) {
    const head = LedgerRepo.safeParse({ ...(r && typeof r === 'object' ? r : {}), files: {} })
    if (!LEDGER_FOLDER.test(folder) || !head.success) { dropped++; continue }
    const files: Ledger['repos'][string]['files'] = {}
    const given = (r as { files?: unknown }).files
    for (const [path, e] of Object.entries(given && typeof given === 'object' ? given as Record<string, unknown> : {})) {
      const entry = LedgerEntry.safeParse(e)
      if (path.length < 1 || path.length > LEDGER_PATH_MAX || !entry.success) { dropped++; continue }
      files[path] = entry.data
    }
    ledger.repos[folder] = { ...head.data, files }
  }
  return { ledger, dropped }
}

// The app's own ledger. `state` says whether there was one: 'none' before the first preparation on this
// PC, 'damaged' when the file is there and not JSON or too large (its entries could not be saved).
export function readLedgerState(): { ledger: Ledger; state: 'ok' | 'none' | 'damaged' } {
  if (!existsSync(LEDGER_OWN)) return { ledger: { v: 1, repos: {} }, state: 'none' }
  try {
    if (statSync(LEDGER_OWN).size > MAX_BYTES) throw new Error('over the size limit')
    const { ledger, dropped } = salvage(JSON.parse(readFileSync(LEDGER_OWN, 'utf8')))
    if (dropped) devlog.warn('asset-ledger', { result: 'entries left out', dropped })
    return { ledger, state: 'ok' }
  } catch (e) {
    devlog.warn('asset-ledger', { result: 'not readable', error: (e as Error).message })
    return { ledger: { v: 1, repos: {} }, state: 'damaged' }
  }
}
export const readLedger = (): Ledger => readLedgerState().ledger

export function writeLedger(ledger: Ledger): void {
  writeJson(LEDGER_OWN, ledger)
}

// For a PC that has no ledger of its own yet (a bot moved to another machine): the memory's copy seeds
// the history, once. Lenient like the rest: it was written by the app, and the bot can write there.
export function seedFrom(text: string | null): Ledger {
  try { return text ? salvage(JSON.parse(text)).ledger : { v: 1, repos: {} } } catch { return { v: 1, repos: {} } }
}

