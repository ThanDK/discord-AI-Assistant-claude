// docs/ADR-021: the models as Claude Code itself lists them (the list `/model` shows), from
// `discord-bot.ps1 claude-info`. Nothing here is a list of models: the bot page's choices are what Claude Code
// said last, kept in a file so they are there at once after the app restarts. A test instance (safe mode) reads
// a made-up answer that tests/web-fixture.ts writes, never this PC's Claude Code.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LOCAL_DIR, SAFE } from './infra/paths'
import { writeJson } from './infra/json-file'

export type ClaudeModel = {
  value: string // what --model takes: an alias ("opus"), "default", or a full id ("claude-fable-5-2")
  resolved: string // the model it means today ("claude-opus-5-5"), or '' when Claude Code did not say
  name: string // Claude Code's own name for it ("Opus 5.5")
  about: string // Claude Code's own line about it
  effort: boolean // it takes an effort level
  levels: string[] // the levels it takes, lowest first, as Claude Code orders them
}

import { EFFORT_NAME, MODEL_NAME } from './contract/models'
export { EFFORT_NAME, MODEL_NAME }

// One plain line, cut to `max`, with no control character; dropped when it holds an address.
// The two Unicode line separators are built from their numbers: written out, a tool turned them into the characters.
const BREAKS = new RegExp('[\\x00-\\x1f\\x7f-\\x9f' + String.fromCharCode(0x2028, 0x2029) + ']', 'g')
const line = (v: unknown, max: number) => { if (typeof v !== 'string') return ''; const t = v.replace(BREAKS, ' ').trim().slice(0, max); return /[^\s@]+@[^\s@]+/.test(t) ? '' : t }

// What is kept of the script's answer: each field again by the script's own rules, at most 50 models of 10 levels.
export function modelsFrom(raw: unknown): ClaudeModel[] {
  if (!Array.isArray(raw)) return []
  const out: ClaudeModel[] = []
  for (const x of raw.slice(0, 50)) {
    const value = typeof x?.value === 'string' && MODEL_NAME.test(x.value) ? x.value : ''
    if (!value || out.some(m => m.value === value)) continue
    const levels: string[] = Array.isArray(x?.levels) ? [...new Set<string>(x.levels.filter((l: unknown): l is string => typeof l === 'string' && EFFORT_NAME.test(l)))].slice(0, 10) : []
    out.push({
      value,
      resolved: typeof x?.resolved === 'string' && MODEL_NAME.test(x.resolved) ? x.resolved : '',
      name: line(x?.name, 60) || value,
      about: line(x?.about, 200),
      effort: x?.effort === true && levels.length > 0,
      levels: x?.effort === true ? levels : [],
    })
  }
  return out
}

// Functions, not constants: lib/store.ts loads lib/project.ts, which loads this file, before its own folders are set.
export const infoFile = (): string => join(LOCAL_DIR, 'claude-info.json')
export const standInFile = (): string => join(LOCAL_DIR, 'claude-stand-in.json')
// Safe mode only: a made-up answer in place of the script's (tests/web-fixture.ts writes it).
export const standInAnswer = (): string | null => {
  if (!SAFE || !existsSync(standInFile())) return null
  try { return readFileSync(standInFile(), 'utf8') } catch { return null }
}

let known: { models: ClaudeModel[]; at: number; version: string } | null | undefined
const versionOf = (models: ClaudeModel[]) => createHash('sha256').update(JSON.stringify(models)).digest('hex').slice(0, 12)

// The last list Claude Code gave, or null when it never answered on this PC. Read from the file once it is there:
// while there is none, each ask looks again (a missing file is a cheap read), so a list written by an answer that
// came in meanwhile, or by a test, is seen.
export function knownModels(): ClaudeModel[] | null {
  if (!known) {
    try {
      const f = JSON.parse(readFileSync(infoFile(), 'utf8'))
      const models = modelsFrom(f?.models)
      if (models.length) known = { models, at: Number(f?.at) || 0, version: versionOf(models) }
    } catch { /* never asked yet */ }
  }
  return known ? known.models : null
}
// What changes when the list does: the settings schema is built again for a new one (lib/settings/service.ts).
export const modelsVersion = (): string => (knownModels() ? known!.version : 'none')

// A new answer from Claude Code. An empty list never replaces a good one. True when the list is a new one.
export function rememberModels(models: ClaudeModel[], at: number): boolean {
  if (!models.length) return false
  const version = versionOf(models)
  if (known && known.version === version) { known.at = at; return false }
  known = { models, at, version }
  writeJson(infoFile(), { at, models })
  return true
}

// For a test: forget what was read, so the next ask reads the file again.
export function forgetModels(): void { known = undefined }

// The model a value means today, by Claude Code's list.
export const modelOf = (value: unknown): ClaudeModel | undefined => (typeof value === 'string' ? knownModels()?.find(m => m.value === value) : undefined)
