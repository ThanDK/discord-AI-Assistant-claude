// How every page reads the bot's status: the one rule, in plain code with no Angular in it, so
// tests/settings/web-settings.test.ts holds it. The app answers a page at once (docs/ADR-006), and until the
// script has answered once since the app started, that answer says checking and nothing of running
// (server.ts botStateNow). The pages then never say the bot is off, and offer no start, stop or restart.
import type { AppState } from '../../../../../lib/contract/app';

export type BotStatus = Pick<AppState['status'], 'running' | 'serverUp' | 'checking'> | null | undefined;
export type BotClass = 'on' | 'mid' | 'off' | 'checking';

// A status that says running, either way, is that: the look and flow tests add running to a real status that
// may still say checking, and a bot that runs is never read as unknown.
export const isChecking = (st: BotStatus): boolean => st?.checking === true && typeof st.running !== 'boolean';

export function botClassOf(st: BotStatus): BotClass {
  if (isChecking(st)) return 'checking';
  return st?.running && st.serverUp ? 'on' : st?.running ? 'mid' : 'off';
}

// The words after a save that differ by whether the bot runs: while the app is still checking they are a running
// bot's ("restart it for this to apply"), which ask nothing wrong of a bot that runs, and never "when the bot
// next starts", which reads as if it were off.
export const wordAsRunning = (st: BotStatus): boolean => st?.running === true || isChecking(st);
