// What ticking a room does to the list being edited (no Angular here: tests/settings/ runs it).
// The server decides what may be saved; this only keeps the page's own set.
export function toggled(picked: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(picked);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}
