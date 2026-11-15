// Whose devices are signed in besides the person looking, with no Angular: tests/settings/ runs it.
// The names of the other people with a session, each once, in the order of the list.
export function othersSignedIn(sessions: readonly { userId?: string; name: string; current?: boolean }[], me: string): string[] {
  return [...new Set(sessions.filter(s => !s.current && s.userId !== undefined && s.userId !== me).map(s => s.name))];
}
