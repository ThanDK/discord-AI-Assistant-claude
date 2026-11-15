// What ticking a room does to the list being edited (no Angular here: tests/settings/ runs it).
// The server decides what may be saved; this only keeps the page's own set.
export function toggled(picked: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(picked);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

// Which posts of a forum are read (ADR-018 D4). What is not chosen yet reads every post.
export type ForumChoice = { mode: 'all' | 'tags' | 'posts'; tags: string[]; posts: string[] };
export const EVERY_POST: ForumChoice = { mode: 'all', tags: [], posts: [] };
export const withMode = (c: ForumChoice | undefined, mode: ForumChoice['mode']): ForumChoice => ({ ...(c ?? EVERY_POST), mode });
// One tag or one post more or less, in the choice's own order.
export const flip = (list: readonly string[], id: string): string[] => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
export const withTag = (c: ForumChoice | undefined, id: string): ForumChoice => ({ ...(c ?? EVERY_POST), mode: 'tags', tags: flip((c ?? EVERY_POST).tags, id) });
export const withPost = (c: ForumChoice | undefined, id: string): ForumChoice => ({ ...(c ?? EVERY_POST), mode: 'posts', posts: flip((c ?? EVERY_POST).posts, id) });
// A forum of 300 posts picked by hand (ADR-020 A5). The posts whose title holds every word typed, in any case;
// nothing typed shows them all.
export function postsMatching<P extends { name: string }>(posts: readonly P[], query: string): P[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? posts.filter(p => words.every(w => p.name.toLocaleLowerCase().includes(w))) : [...posts];
}
// Every post shown ticked as well. A post the filter hides keeps what it had, ticked or not.
export const withPosts = (c: ForumChoice | undefined, ids: readonly string[]): ForumChoice => {
  const was = (c ?? EVERY_POST).posts;
  return { ...(c ?? EVERY_POST), mode: 'posts', posts: [...was, ...ids.filter(id => !was.includes(id))] };
};
// None ticked, shown or not: the count above the list says how many there were.
export const noPosts = (c: ForumChoice | undefined): ForumChoice => ({ ...(c ?? EVERY_POST), mode: 'posts', posts: [] });
// How many of `posts` a choice reads: what the page says under the forum.
export function readCount(c: ForumChoice | undefined, posts: readonly { id: string; tags: readonly string[] }[]): number {
  if (!c || c.mode === 'all') return posts.length;
  if (c.mode === 'tags') return posts.filter(p => p.tags.some(t => c.tags.includes(t))).length;
  return posts.filter(p => c.posts.includes(p.id)).length;
}

// The rooms by their server (docs/ADR-019). `title` is the server's name only when more than one server is
// chosen: with one, a heading says nothing. A listed room that no chosen server shows has no server of its own
// and goes into a last group named `elsewhere`. A server with no room to show and no error is left out.
export type RoomGroup<R> = { id: string; title: string; error: string | null; rooms: R[] };
export function roomGroups<R extends { guild?: string }>(rooms: readonly R[], servers: readonly { id: string; name: string; error?: string | null }[], elsewhere: string): RoomGroup<R>[] {
  const out: RoomGroup<R>[] = servers
    .map(s => ({ id: s.id, title: servers.length > 1 ? s.name : '', error: s.error ?? null, rooms: rooms.filter(r => r.guild === s.id) }))
    .filter(g => g.rooms.length || g.error);
  const rest = rooms.filter(r => !servers.some(s => s.id === r.guild));
  if (rest.length) out.push({ id: '', title: out.length ? elsewhere : '', error: null, rooms: rest });
  return out;
}
