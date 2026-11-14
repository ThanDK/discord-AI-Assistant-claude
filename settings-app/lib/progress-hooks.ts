// When the app reads for /progress-record (docs/ADR-015 decision 3). The only sign that a round starts
// is the bot pulling the memory (step 2 of its steps): the app then pulls the game repositories, makes
// the copy and the summary the round reads, and reads the listed rooms. While that round runs (until its
// report is built, or 45 minutes with nothing built) and while it waits for an answer, nothing is pulled or
// read again: a round reads one version of each repository and one reading of the rooms. Outside rounds
// the game repositories are pulled on a timer, so the copy a round finds is never far behind.
//
// Kept out of server.ts so that a test can drive it (audit of 2026-11-14: the wiring had no test).
import { settings } from './settings/service'
import { commitRead, dropRoomsFile, readRooms, waiting } from './progress-rooms'
import { writeSettingsFiles, type TickHooks } from './progress-files'
import { prepareGame } from './game-prepare'

// A round that pulled and recorded nothing for this long is taken as stopped.
export const ROUND_MS = 45 * 60_000

export type HookDeps = {
  prepare: (home: string, why: 'round' | 'timer') => Promise<unknown>
  readRooms: (home: string) => Promise<unknown>
  commitRead: (home: string) => void
  dropRoomsFile: (home: string, olderThan?: number) => void
  writeSettings: (home: string) => void
  waiting: (home: string) => boolean
  pullMinutes: () => number
  now: () => number
}
const DEFAULTS: HookDeps = {
  prepare: (home, why) => prepareGame(home, why),
  readRooms, commitRead, dropRoomsFile,
  writeSettings: home => { writeSettingsFiles(home) },
  waiting,
  pullMinutes: () => settings().director.progress.pullMinutes,
  now: Date.now,
}

// By workspace home: when the running round started (the pull), until its report is built.
const started = new Map<string, number>()
export const roundRunning = (home: string, now: number) => { const t = started.get(home); return t !== undefined && now - t < ROUND_MS }
export const resetRounds = () => started.clear()

export function progressHooks(over: Partial<HookDeps> = {}): TickHooks {
  const d = { ...DEFAULTS, ...over }
  // The settings file names the commit of each clone, so it is written again once the pull is done
  // (audit D2): the round reads it after the summary, never a commit from before the pull.
  const prepare = (home: string, why: 'round' | 'timer') => { void d.prepare(home, why).catch(() => {}).finally(() => { try { d.writeSettings(home) } catch { /* the minute's rewrite tries again */ } }) }
  return {
    onPull: home => {
      // An answer turn, a push that is retried, or someone's own pull while a round runs: the round keeps
      // what it read.
      if (d.waiting(home) || roundRunning(home, d.now())) return
      started.set(home, d.now())
      prepare(home, 'round')
      void d.readRooms(home)
    },
    onBuilt: home => {
      started.delete(home)
      d.commitRead(home)
      d.dropRoomsFile(home)
    },
    onMinute: (home, now) => {
      d.dropRoomsFile(home, now)
      const every = d.pullMinutes()
      if (every > 0 && Math.floor(now / 60_000) % every === 0 && !d.waiting(home) && !roundRunning(home, now)) prepare(home, 'timer')
    },
  }
}
