// What the rooms page says about each room and each server, with no Angular: tests/settings/rooms-page.test.ts runs it.
import type { AppChannel, ServerRow } from '../../../../../lib/contract/app';
import { clock, timeLeft } from '../../core/i18n/text';
import { ROOMS } from '../../core/i18n/rooms';

// The name of a room's server, when saying it helps: with more than one server chosen. '' otherwise.
export type ServerName = (guild: string | undefined) => string;
export const serverNames = (servers: ServerRow[] | undefined): ServerName => {
  const chosen = (servers ?? []).filter(s => s.selected);
  return guild => (chosen.length > 1 ? chosen.find(s => s.id === guild)?.name ?? '' : '');
};
const nameOfServer = (servers: ServerRow[] | undefined, guild: string | undefined) => (servers ?? []).find(s => s.id === guild)?.name ?? '';

// A listed room Discord's lists do not show (docs/ADR-019): deleted only when its server was read and the room is
// not there. With Discord unreachable every room once showed as deleted, with a delete button (audit D1).
export function roomRow(c: AppChannel, now: number, nameOf: (id: string) => string, servers?: ServerRow[]) {
  const open = !!c.openUntil && c.openUntil > now;
  const state = c.state ?? (c.missing ? 'gone' : 'ok');
  const server = nameOfServer(servers, c.guild);
  const lost = state === 'gone' ? ROOMS.gone : state === 'unknown' ? ROOMS.unknown : state === 'unselected' ? ROOMS.unselected(server) : state === 'left' ? ROOMS.left(server) : '';
  return {
    c, open,
    // The name is not known for a room Discord does not show: its id is all the file holds.
    title: state === 'ok' ? `#${c.name}` : state === 'gone' ? ROOMS.goneTitle : ROOMS.lostTitle,
    kind: c.kind === 'forum' ? ROOMS.kindForum : c.kind === 'voice' ? ROOMS.kindVoice : '',
    server: state === 'ok' ? serverNames(servers)(c.guild) : '',
    unreadable: state === 'ok' && c.readable === false,
    // Nothing is known of an unread room, so it cannot be removed as if it were deleted, nor edited by a name
    // nobody can see. A room that is deleted, or whose server is no longer the bot's, can only be removed.
    editable: state === 'ok',
    removable: state === 'gone' || state === 'unselected' || state === 'left',
    who: c.allowFrom.length ? c.allowFrom.map(nameOf).join(', ') : ROOMS.everyone,
    left: open ? timeLeft(c.openUntil!, now) : '',
    state: lost || (open ? ROOMS.openState(clock(c.openUntil!), c.openBy ? nameOf(c.openBy) : '') : c.draining ? ROOMS.draining : ROOMS.closedState),
  };
}

export const listedRooms = (channels: AppChannel[], now: number, nameOf: (id: string) => string, servers?: ServerRow[]) =>
  channels.filter(c => c.enabled).map(c => roomRow(c, now, nameOf, servers));

// The rooms not on the list, by their server (when more than one is chosen) and their category in Discord.
export function otherRooms(channels: AppChannel[], servers?: ServerRow[]): { category: string; rooms: AppChannel[] }[] {
  const server = serverNames(servers);
  const groups = new Map<string, AppChannel[]>();
  for (const c of channels.filter(x => !x.enabled)) {
    const category = c.category || ROOMS.noCategory;
    const key = server(c.guild) ? `${server(c.guild)} · ${category}` : category;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups].map(([category, rooms]) => ({ category, rooms }));
}

// What is wrong with a server, in one line; '' when nothing is.
export function serverNote(s: ServerRow, picked: boolean): string {
  if (s.present === false) return ROOMS.serverLeft;
  if (picked && s.error) return ROOMS.serverUnread(s.error);
  return picked ? '' : ROOMS.serverNotChosen;
}

// The servers card opens by itself when there is something to do there: not exactly one server, one that is not
// chosen, or one with something wrong. With the one server of an ordinary setup it stays folded.
export const serversNeedLook = (servers: ServerRow[] | undefined): boolean => {
  const list = servers ?? [];
  return list.length !== 1 || list.some(s => !s.selected || s.present === false || !!s.error);
};

export const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size === b.size && [...a].every(x => b.has(x));
