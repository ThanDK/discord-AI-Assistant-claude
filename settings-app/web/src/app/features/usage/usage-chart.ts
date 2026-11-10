// The numbers and the bar chart of the usage page, worked out with no Angular (tests/settings/web-settings.test.ts).
import { USAGE } from '../../core/i18n/usage';

type Counts = { input: number; output: number; cacheRead: number; cacheWrite: number };
type Day = Counts & { day: string; usd: number; turns: number; subagentTurns: number };

export const n0 = (v: number) => Math.round(v).toLocaleString('th-TH');
// 1234567 -> 1.2M: token counts are large, and their exact value is in the table.
export const compact = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : n0(v));
export const usd = (v: number) => `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`;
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

const W = 720, H = 210, L = 56, R = 8, T = 12, B = 28;

// One series (estimated USD per day): bars rounded only at the data end, 2px apart; each bar's whole
// column is its hover target. About 7 date labels, always the last day, none crowding it.
export function chartModel(perDay: Day[]) {
  const pw = W - L - R, ph = H - T - B;
  const max = Math.max(...perDay.map(d => d.usd), 0);
  const top = niceTop(max);
  const y = (v: number) => T + ph - (v / top) * ph;
  const slot = pw / perDay.length;
  const bw = Math.max(1, slot - 2);
  const every = Math.ceil(perDay.length / 7);
  const last = perDay.length - 1;
  const base = T + ph;
  return {
    viewBox: `0 0 ${W} ${H}`, aria: USAGE.chartLabel(perDay.length, usd(max)), left: L, right: W - R, top: T, plotHeight: ph, slot, labelY: H - 8,
    ticks: [0, top / 2, top].map(t => ({ y: y(t), label: usdTick(t), textY: y(t) + 4 })),
    bars: perDay.map((d, i) => {
      const x = L + i * slot + (slot - bw) / 2;
      const h = (d.usd / top) * ph;
      const r = Math.min(4, bw / 2, h);
      return {
        day: d.day, column: L + i * slot,
        path: h > 0 ? `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + bw - r}Q${x + bw},${base - h} ${x + bw},${base - h + r}V${base}Z` : '',
        tip: USAGE.tip(dayLabel(d.day), usd(d.usd), n0(d.turns), d.subagentTurns ? n0(d.subagentTurns) : '', compact(tokensOf(d))),
      };
    }),
    // The last label ends at the plot's right edge, so it is never cut off.
    labels: perDay.flatMap((d, i) => {
      if (i === last) return [{ x: W - R, anchor: 'end', text: dayLabel(d.day) }];
      return i % every === 0 && last - i >= Math.ceil(every / 2) ? [{ x: L + i * slot + slot / 2, anchor: 'middle', text: dayLabel(d.day) }] : [];
    }),
  };
}
