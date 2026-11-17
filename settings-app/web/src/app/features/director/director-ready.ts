// What still stands between the owner and a round of /progress-record, from what the app already knows:
// the memory clone, the game repositories, and the round's own state (lib/progress-app.ts). Only what needs
// doing now is a line (the owner, 2026-11-06: too much text on the screen); none at all means a round will run.
// Plain code with no Angular in it: tests/settings/director-ready.test.ts holds it.
import type { GameRepos, Memory, ProgressState } from '../../../../../lib/contract/app';

export type ReadyLine =
  | { id: 'memory' }
  // The four below are of a memory that is set up, and are the same conditions the memory card is drawn from
  // (memoryNeeds), so the card never says "ready" under a line that says it is not.
  | { id: 'memory-token' }
  // What GitHub answered the last time the owner pressed set up: empty, refused, unreachable, or recheck.
  | { id: 'memory-remote'; state: string; error: string | null; at: number }
  | { id: 'rules-missing'; rules: string[] }
  | { id: 'restart' }
  | { id: 'preparing' }
  | { id: 'repos-missing'; repos: string[] }
  | { id: 'repos-failing'; repos: string[] }
  // refused: a token is there, and GitHub would not take it for one of the repositories (expired, or no access).
  | { id: 'token'; refused: boolean }
  | { id: 'rooms-untold'; n: number }
  | { id: 'rooms-failing'; n: number }
  | { id: 'who'; role: string; groups: string[] }
  | { id: 'waiting'; round: number; expired: boolean }
  | { id: 'unfinished'; round: number; committed: boolean }
  | { id: 'none-left' }
  | { id: 'tools-ignored' }
  // The round's model is dearer than the bot's, so the round runs on `runs` (ADR-018 case 5). Not a stop.
  | { id: 'model-capped'; asked: string; runs: string };

// The bot as the app last saw it: whether it runs and since when, and whether a setting was saved that it
// takes only when it starts (the app's one sign for that, also shown in the frame of every page). While the app
// is still checking (core/state/bot-status.ts) running is absent, and no line then claims anything of the bot.
export type BotNow = { running?: boolean; since?: number | string | null; needsRestart?: boolean } | null;

// What a memory that is set up still needs before a round can commit and push: the last two steps of its
// card, and what GitHub said of it. The first version showed "ready" as soon as the clone was made, and the
// steps that tell the owner to add the rules and restart the bot went away with it (the use audit of
// 2026-11-14, findings 2 and 6). Nothing while it is not set up: the card's own steps say all of it then.
export function memoryNeeds(m: Memory | null, s: ProgressState | null, bot: BotNow = null): ReadyLine[] {
  if (!m?.ready) return [];
  const out: ReadyLine[] = [];
  if (m.token === false) out.push({ id: 'memory-token' });
  if (m.remote && m.remote.state !== 'ok') out.push({ id: 'memory-remote', state: m.remote.state, error: m.remote.error ?? null, at: m.remote.at });
  const rules = s?.setup?.rules ?? [];
  if (rules.length) out.push({ id: 'rules-missing', rules });
  // The bot takes its token and its rules when it starts: one that runs since before the token was saved, or
  // since before a rule was changed, has neither.
  const since = typeof bot?.since === 'string' ? Date.parse(bot.since) : bot?.since ?? NaN;
  const tokenLater = typeof m.tokenAt === 'number' && Number.isFinite(since) && since < m.tokenAt;
  if (bot?.running && (bot.needsRestart || tokenLater)) out.push({ id: 'restart' });
  return out;
}

export function readyLines(m: Memory | null, g: GameRepos | null, s: ProgressState | null, bot: BotNow = null): ReadyLine[] {
  const out: ReadyLine[] = [];
  if (m && !m.ready) out.push({ id: 'memory' });
  out.push(...memoryNeeds(m, s, bot));
  if (g) {
    if (g.preparing) out.push({ id: 'preparing' });
    else {
      const missing = g.repos.filter(r => r.state === 'missing' && !r.error).map(r => r.repo);
      const failing = g.repos.filter(r => r.state !== 'missing' && (r.state !== 'ready' || !!r.error) || (r.state === 'missing' && !!r.error)).map(r => r.repo);
      if (missing.length) out.push({ id: 'repos-missing', repos: missing });
      if (failing.length) out.push({ id: 'repos-failing', repos: failing });
      // A public repository needs no token: said only while one is not there or failed. A token that is there
      // and that GitHub refused is said too: "is there a token file" alone showed nothing for an expired one
      // (the use audit of 2026-11-14, finding 14).
      const refused = g.repos.some(r => !!r.error && r.cause === 'auth');
      if (g.token === false ? missing.length || failing.length : refused) out.push({ id: 'token', refused: g.token !== false });
    }
  }
  const setup = s?.setup;
  if (setup) {
    if (setup.rooms.untold) out.push({ id: 'rooms-untold', n: setup.rooms.untold });
    if (setup.rooms.failing) out.push({ id: 'rooms-failing', n: setup.rooms.failing });
    for (const w of setup.who.missing) out.push({ id: 'who', role: w.role, groups: w.groups });
    if (setup.question) out.push({ id: 'waiting', round: setup.question.round, expired: setup.question.expired });
    if (setup.unfinished) out.push({ id: 'unfinished', round: setup.unfinished.round, committed: setup.unfinished.committed });
    if (setup.toolsIgnored) out.push({ id: 'tools-ignored' });
    if (setup.capped) out.push({ id: 'model-capped', asked: setup.capped.asked, runs: setup.capped.runs });
  }
  if (s?.today && s.today.left <= 0) out.push({ id: 'none-left' });
  return out;
}

// How many files a copy of a game repository left out, by kind. The app says it (`left`); an answer of an
// app from before that has only the list, which is cut at fifty, and then the list is counted.
export type Skip = { kind?: string };
export type Left = { doc: number; data: number; asset: number };
export const countSkipped = (list: Skip[]): Left => ({ doc: list.filter(s => s.kind === 'doc').length, data: list.filter(s => s.kind === 'data').length, asset: list.filter(s => s.kind !== 'doc' && s.kind !== 'data').length });

// Lines that stop a round, as against those that only say something works less well than it could. A round
// that is written and not on GitHub stops a new one: the next order only finishes it. A memory with no token,
// no rule for the commit, a bot that has not taken them, or a remote that will refuse the pull stops it too.
const STOPS: readonly ReadyLine['id'][] = ['memory', 'memory-token', 'memory-remote', 'rules-missing', 'restart', 'none-left', 'waiting', 'unfinished'];
export const blocking = (l: ReadyLine): boolean => STOPS.includes(l.id);
