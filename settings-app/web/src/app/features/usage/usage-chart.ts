// The numbers and the bar chart of the usage page, worked out with no Angular (tests/settings/web-settings.test.ts).
import { USAGE } from '../../core/i18n/usage';

type Counts = { input: number; output: number; cacheRead: number; cacheWrite: number };
type Day = Counts & { day: string; usd: number; turns: number; subagentTurns: number };

export const n0 = (v: number) => Math.round(v).toLocaleString('th-TH');
// 1234567 -> 1.2M: token counts are large, and their exact value is in the table.
export const compact = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : n0(v));
// Nothing spent reads as $0, not as four zeros.
export const usd = (v: number) => (v === 0 ? '$0' : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`);
// Axis ticks are round numbers: $0, $0.1, $0.25, $2.
const usdTick = (v: number) => `$${Number(v.toPrecision(3))}`;
export const tokensOf = (b: Counts) => b.input + b.output + b.cacheRead + b.cacheWrite;
export const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

// The top of the scale: the smallest 1, 2, 2.5 or 5 times a power of ten that holds the maximum.
export function niceTop(max: number): number {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= max) ?? 10 * p;
}

// One series (estimated USD per day). Everything is a share of the plot (0 to 100), never a pixel: the page
// draws plain boxes that fit any width, and the words keep their real size on a phone. A wide plot shows
// about 7 date labels and a narrow one about 4; the last day always has its label, and none crowds it.
export function chartModel(perDay: Day[]) {
  const max = Math.max(...perDay.map(d => d.usd), 0);
  const top = niceTop(max);
  const last = perDay.length - 1;
  // A label is left out when it would sit less than a full step from the last one, which ends at the edge.
  const labelled = (every: number) => new Set(perDay.flatMap((_, i) => (i === last || (i % every === 0 && last - i >= every) ? [i] : [])));
  const wide = labelled(Math.ceil(perDay.length / 7));
  const narrow = labelled(Math.ceil(perDay.length / 4));
  return {
    aria: USAGE.chartLabel(perDay.length, usd(max)),
    // From the top line down to the base line.
    ticks: [top, top / 2, 0].map(usdTick),
    bars: perDay.map(d => ({
      day: d.day, height: (d.usd / top) * 100,
      tip: USAGE.tip(dayLabel(d.day), usd(d.usd), n0(d.turns), d.subagentTurns ? n0(d.subagentTurns) : '', compact(tokensOf(d))),
    })),
    // `at` is the middle of the day's column. The last label ends at the plot's right edge instead.
    labels: perDay.flatMap((d, i) => (wide.has(i) || narrow.has(i) ? [{ text: dayLabel(d.day), at: ((i + 0.5) / perDay.length) * 100, end: i === last, wide: wide.has(i), narrow: narrow.has(i) }] : [])),
  };
}
