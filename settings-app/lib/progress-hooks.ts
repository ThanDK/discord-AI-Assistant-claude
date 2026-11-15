// When the app reads for /progress-record (docs/ADR-015 decision 3). The bot pulling the memory is the
// sign that a round starts (step 2 of its steps): the app then pulls the game repositories, makes the copy
// and the summary the round reads, and reads the listed rooms. A round reads one version of each
// repository and one reading of the rooms; outside rounds the game repositories are pulled on a timer,
// so the copy a round finds is never far behind.
//
// A pull of the memory is not always an order, and a built report is not the end of a round: after it the
// steps still commit and push, and pull once more when a push is refused. The use audit of 2026-11-14
// (findings 3, 4, 9, 23) found the first version, one time per workspace and 45 minutes, wrong three ways:
// an order sent again after a round stopped got no reading, the retry of a push started a "round" for
// nobody, and a round that gave up on its report held the next order. So a round is kept as what is known
// of it:
//   wrote    a data file or the questions changed since its pull: the round is at work
//   builtAt  the app built its report
// and a pull means:
//   waiting for an answer                              the same round; nothing is read
//   no round, or a round that wrote nothing yet        an order (the first, or one sent again): read
//   a round that wrote and is not built, within 45 min the same round at work; nothing is read
//   a built round, a moment ago, its commit not on GitHub, the first such pull     the retry of its push
//   anything else                                      a new order: read
// A commit of a round that wrote and was not built (it gave up after three tries) ends it, and keeps the
// reading its cursor names.
//
// Kept out of server.ts so that a test can drive it (audit of 2026-11-14: the wiring had no test).
import { join } from 'node:path'
import { settings } from './settings/service'
import { commitRead, dropRoomsFile, readRooms, waiting } from './progress-rooms'
import { writeSettingsFiles, type TickHooks } from './progress-files'
import { prepareGame } from './game-prepare'
import { pushedOf } from './git-head'
import { announceDue, commitSeen, pushSeen, reportSeen } from './progress-announce'

// A round that wrote and then recorded nothing for this long is taken as stopped.
export const ROUND_MS = 45 * 60_000
// How long after a build a pull can still be the retry of that round's push.
export const RETRY_MS = 10 * 60_000

export type HookDeps = {
  prepare: (home: string, why: 'round' | 'timer') => Promise<unknown>
  readRooms: (home: string) => Promise<unknown>
  // built: the app accepted the round (lib/progress-rooms.ts commitRead).
  commitRead: (home: string, built?: boolean) => void
  dropRoomsFile: (home: string, olderThan?: number) => void
  writeSettings: (home: string) => void
  waiting: (home: string) => boolean
  // Whether the memory clone's commit is the one GitHub has; null when that cannot be told.
  pushed: (home: string) => boolean | null
  pullMinutes: () => number
  now: () => number
  // The app's own sending of a round's last message, when the bot's never came (lib/progress-announce.ts).
  reportSeen: (home: string, round: number, now: number) => void
  commitSeen: (home: string, now: number) => void
  pushSeen: (home: string, now: number) => void
  announceDue: (home: string, now: number) => Promise<unknown>
}
const DEFAULTS: HookDeps = {
  prepare: (home, why) => prepareGame(home, why),
  readRooms, commitRead, dropRoomsFile,
  writeSettings: home => { writeSettingsFiles(home) },
  waiting,
  pushed: home => pushedOf(join(home, 'repos', 'memory')),
  pullMinutes: () => settings().director.progress.pullMinutes,
  now: Date.now,
  reportSeen, commitSeen, pushSeen: (home, now) => pushSeen(home, now), announceDue: (home, now) => announceDue(home, now),
}

type Round = { startedAt: number; wrote: boolean; builtAt: number | null; retrySeen: boolean }
const rounds = new Map<string, Round>()
// A round at work: the timer does not pull under it.
export const roundRunning = (home: string, now: number) => { const r = rounds.get(home); return !!r && r.builtAt === null && now - r.startedAt < ROUND_MS }
export const resetRounds = () => rounds.clear()

export function progressHooks(over: Partial<HookDeps> = {}): TickHooks {
  const d = { ...DEFAULTS, ...over }
  // The settings file names the commit of each clone, so it is written again once the pull is done
  // (audit D2): the round reads it after the summary, never a commit from before the pull.
  const prepare = (home: string, why: 'round' | 'timer') => { void d.prepare(home, why).catch(() => {}).finally(() => { try { d.writeSettings(home) } catch { /* the minute's rewrite tries again */ } }) }
  return {
    onPull: home => {
      // The pull of an answer turn: the round keeps what it read before it asked.
      if (d.waiting(home)) return
      const now = d.now()
      const r = rounds.get(home)
      if (r) {
        if (r.builtAt === null) {
          // At work: a pull now is not an order (the bot is one session and is in the middle of this round).
          if (r.wrote && now - r.startedAt < ROUND_MS) return
        } else if (!r.retrySeen && now - r.builtAt < RETRY_MS && d.pushed(home) === false) {
          // The steps pull once more when the push of a recorded round is refused. One such pull a round.
          r.retrySeen = true
          return
        }
      }
      rounds.set(home, { startedAt: now, wrote: false, builtAt: null, retrySeen: false })
      prepare(home, 'round')
      void d.readRooms(home)
    },
    onData: home => {
      const r = rounds.get(home)
      if (r && r.builtAt === null) r.wrote = true
    },
    onBuilt: home => {
      const now = d.now()
      rounds.set(home, { startedAt: rounds.get(home)?.startedAt ?? now, wrote: true, builtAt: now, retrySeen: false })
      d.commitRead(home)
      d.dropRoomsFile(home)
    },
    onCommit: home => {
      d.commitSeen(home, d.now())
      // A round that wrote, never got its report built, and committed all the same has gone on without it
      // (the steps, step 7, after three tries). The commit of a question is not that: the round waits.
      // Its files are recorded, the cursor among them, though the app refused them: so the reading that
      // cursor names counts as read, as for a built round, and the rooms file goes (finding 15: recorded,
      // not published). A reading it does not name is dropped and read again, and no other point of a
      // refused cursor is taken.
      const r = rounds.get(home)
      if (r && r.wrote && r.builtAt === null && !d.waiting(home)) {
        rounds.delete(home)
        d.commitRead(home, false)
        d.dropRoomsFile(home)
      }
    },
    onReport: (home, round, now) => { d.reportSeen(home, round, now) },
    onPushed: (home, now) => { d.pushSeen(home, now) },
    onMinute: (home, now) => {
      // Nothing of it may reach the timer as an error (lib/progress-files.ts tick).
      void d.announceDue(home, now).catch(() => {})
      d.dropRoomsFile(home, now)
      const every = d.pullMinutes()
      if (every > 0 && Math.floor(now / 60_000) % every === 0 && !d.waiting(home) && !roundRunning(home, now)) prepare(home, 'timer')
    },
  }
}
