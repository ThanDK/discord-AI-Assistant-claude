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
// How many of `posts` a choice reads: what the page says under the forum.
export function readCount(c: ForumChoice | undefined, posts: readonly { id: string; tags: readonly string[] }[]): number {
  if (!c || c.mode === 'all') return posts.length;
  if (c.mode === 'tags') return posts.filter(p => p.tags.some(t => c.tags.includes(t))).length;
  return posts.filter(p => c.posts.includes(p.id)).length;
}
