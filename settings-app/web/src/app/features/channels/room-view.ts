// What the rooms page says about each room, with no Angular: tests/settings/rooms-page.test.ts runs it.
import type { AppChannel } from '../../../../../lib/contract/app';
import { clock, timeLeft } from '../../core/i18n/text';
import { ROOMS } from '../../core/i18n/rooms';

export function roomRow(c: AppChannel, now: number, nameOf: (id: string) => string) {
  const open = !!c.openUntil && c.openUntil > now;
  return {
    c, open,
    who: c.allowFrom.length ? c.allowFrom.map(nameOf).join(', ') : ROOMS.everyone,
    left: open ? timeLeft(c.openUntil!, now) : '',
    state: c.missing ? ROOMS.gone : open ? ROOMS.openState(clock(c.openUntil!), c.openBy ? nameOf(c.openBy) : '') : c.draining ? ROOMS.draining : ROOMS.closedState,
  };
}

export const listedRooms = (channels: AppChannel[], now: number, nameOf: (id: string) => string) =>
  channels.filter(c => c.enabled).map(c => roomRow(c, now, nameOf));

// The rooms not on the list, by their category in Discord.
export function otherRooms(channels: AppChannel[]): { category: string; rooms: AppChannel[] }[] {
  const groups = new Map<string, AppChannel[]>();
  for (const c of channels.filter(x => !x.enabled)) {
    const key = c.category || ROOMS.noCategory;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups].map(([category, rooms]) => ({ category, rooms }));
}
