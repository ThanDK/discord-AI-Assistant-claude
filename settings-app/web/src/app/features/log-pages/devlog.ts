// The devlog tab's lines as the page shows them. No Angular: tests/settings/web-settings.test.ts runs it.
import { LOGS } from '../../core/i18n/log-pages';

const LEVEL_CLASS: Record<string, string> = { debug: '', info: 'dev', warn: 'warn', error: 'danger' };
const COMMON = new Set(['time', 'level', 'event', 'actor', 'door', 'ms', 'result']);
export const mb = (n: unknown) => `${(Number(n) / 1048576).toFixed(1)} MB`;

// What is left after the common columns, as `key=value` (objects as JSON).
export function details(row: Record<string, unknown>): string {
  return Object.entries(row).filter(([k]) => !COMMON.has(k)).map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' · ');
}

const text = (v: unknown) => (v === undefined || v === null ? '' : String(v));
export const devlogRow = (x: Record<string, unknown>) => ({
  time: text(x['time']), level: text(x['level']), levelClass: LEVEL_CLASS[text(x['level'])] ?? '', event: text(x['event']), result: text(x['result']),
  actor: LOGS.actors[text(x['actor'])] ?? text(x['actor']), door: LOGS.doors[text(x['door'])] ?? text(x['door']), ms: text(x['ms']), details: details(x),
});
