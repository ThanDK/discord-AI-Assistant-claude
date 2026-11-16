// docs/ADR-021: Claude Code's last answer as the app keeps it: the models as Claude Code itself lists them (the list
// `/model` shows) and what it says of its advisor, from `discord-bot.ps1 claude-info`, in .local/claude-info.json
// so they are there at once after the app restarts. Nothing here is a list of models: the choices are what Claude
// Code said last. A test instance (safe mode) reads a made-up answer that tests/web-fixture.ts writes, never this
// PC's Claude Code. discord-bot.ps1 reads `models` of the same file (Get-KnownModel), nothing else of it.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL_DIR, SAFE } from '../../infra/paths'
import { writeJson } from '../../infra/json-file'
import { advisorsKept, unknownAdvisors, modelsFrom, type AdvisorFacts, type ClaudeModel } from './models'

// Functions, not constants: lib/store.ts loads modules that load this one before its own folders are set.
const infoFile = (): string => join(LOCAL_DIR, 'claude-info.json')
const standInFile = (): string => join(LOCAL_DIR, 'claude-stand-in.json')
// Safe mode only: a made-up answer in place of the script's (tests/web-fixture.ts writes it).
export const standInAnswer = (): string | null => {
  if (!SAFE || !existsSync(standInFile())) return null
  try { return readFileSync(standInFile(), 'utf8') } catch { return null }
}

type Kept = { models: ClaudeModel[]; advisors: AdvisorFacts; at: number; listHash: string; version: string }
let known: Kept | null | undefined
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 12)
const keep = (models: ClaudeModel[], advisors: AdvisorFacts, at: number): Kept => ({ models, advisors, at, listHash: hash(models), version: hash({ models, advisors }) })

// The last list Claude Code gave, or null when it never answered on this PC. Read from the file once it is there:
// while there is none, each ask looks again (a missing file is a cheap read), so a list written by an answer that
// came in meanwhile, or by a test, is seen.
export function knownModels(): ClaudeModel[] | null {
  if (!known) {
    try {
      const f = JSON.parse(readFileSync(infoFile(), 'utf8'))
      const models = modelsFrom(f?.models)
      // A file from before the app kept the advisor says nothing of it: unknown, never "absent".
      if (models.length) known = keep(models, advisorsKept(f?.advisors, models), Number(f?.at) || 0)
    } catch { /* never asked yet */ }
  }
  return known ? known.models : null
}
// What Claude Code said last of its advisor; unknown while it never answered.
export const knownAdvisors = (): AdvisorFacts => (knownModels() ? known!.advisors : unknownAdvisors())
// What changes when Claude Code's answer does, the advisor's included: the settings schema is built again for a
// new one (lib/settings/service.ts).
export const modelsVersion = (): string => (knownModels() ? known!.version : 'none')

// A new answer from Claude Code. An empty list never replaces a good one. True when the list of models is a new
// one (the guard's policies are worked out from it); an answer whose advisor alone changed is kept as well.
// `advisors` left out: what was kept of the advisor stays.
export function rememberModels(models: ClaudeModel[], at: number, advisors?: AdvisorFacts): boolean {
  if (!models.length) return false
  knownModels()
  const next = keep(models, advisors ?? known?.advisors ?? unknownAdvisors(), at)
  const newList = known?.listHash !== next.listHash
  if (known && known.version === next.version) { known.at = at; return false }
  known = next
  writeJson(infoFile(), { at, models, advisors: next.advisors })
  return newList
}

// For a test: forget what was read, so the next ask reads the file again.
export function forgetModels(): void { known = undefined }
