// What still stands between the owner and a round of /progress-record, from what the app already knows:
// the memory clone, the game repositories, and the round's own state (lib/progress-app.ts). Only what needs
// doing now is a line (the owner, 2026-11-06: too much text on the screen); none at all means a round will run.
// Plain code with no Angular in it: tests/settings/director-ready.test.ts holds it.
import type { GameRepos, Memory, ProgressState } from '../../../../../lib/contract/app';

export type ReadyLine =
  | { id: 'memory' }
  | { id: 'preparing' }
  | { id: 'repos-missing'; repos: string[] }
  | { id: 'repos-failing'; repos: string[] }
  // refused: a token is there, and GitHub would not take it for one of the repositories (expired, or no access).
  | { id: 'token'; refused: boolean }
  | { id: 'rooms-untold'; n: number }
  | { id: 'who'; role: string; groups: string[] }
  | { id: 'waiting'; round: number; expired: boolean }
  | { id: 'unfinished'; round: number; committed: boolean }
  | { id: 'none-left' }
  | { id: 'tools-ignored' };

export function readyLines(m: Memory | null, g: GameRepos | null, s: ProgressState | null): ReadyLine[] {
  const out: ReadyLine[] = [];
  if (m && !m.ready) out.push({ id: 'memory' });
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
    for (const w of setup.who.missing) out.push({ id: 'who', role: w.role, groups: w.groups });
    if (setup.question) out.push({ id: 'waiting', round: setup.question.round, expired: setup.question.expired });
    if (setup.unfinished) out.push({ id: 'unfinished', round: setup.unfinished.round, committed: setup.unfinished.committed });
    if (setup.toolsIgnored) out.push({ id: 'tools-ignored' });
  }
  if (s?.today && s.today.left <= 0) out.push({ id: 'none-left' });
  return out;
}

// Lines that stop a round, as against those that only say something works less well than it could.
// How many files a copy of a game repository left out, by kind. The app says it (`left`); an answer of an
// app from before that has only the list, which is cut at fifty, and then the list is counted.
export type Skip = { kind?: string };
export type Left = { doc: number; data: number; asset: number };
export const countSkipped = (list: Skip[]): Left => ({ doc: list.filter(s => s.kind === 'doc').length, data: list.filter(s => s.kind === 'data').length, asset: list.filter(s => s.kind !== 'doc' && s.kind !== 'data').length });

// A round that is written and not on GitHub stops a new one: the next order only finishes it.
export const blocking = (l: ReadyLine): boolean => l.id === 'memory' || l.id === 'none-left' || l.id === 'waiting' || l.id === 'unfinished';
