// What the people page does to its data. No Angular: tests/settings/web-settings.test.ts runs it.
type Person = { id: string; name?: string | null; owner: boolean; dm: boolean; role: string; commands?: string[] | null; topics: string[] };

export const BASE_ROLES = ['owner', 'dev', 'viewer'] as const;
export type BaseRole = (typeof BASE_ROLES)[number];
export const validUserId = (id: string) => /^\d{17,20}$/.test(id);

export function sortUsers<T extends Person>(users: T[]): T[] {
  return [...users].sort((a, b) => Number(b.owner) - Number(a.owner) || Number(b.dm) - Number(a.dm) || String(a.name).localeCompare(String(b.name)));
}

// This page knows owner, dev and viewer. A role set on the Roles page stays on the server (saveUser), so
// the form shows the plain role beneath it: owner rights for whoever has them, else dev.
export const baseRole = (u: Pick<Person, 'role' | 'owner'>): BaseRole => ((BASE_ROLES as readonly string[]).includes(u.role) ? (u.role as BaseRole) : u.owner ? 'owner' : 'dev');
export const isCustomRole = (role: string) => !(BASE_ROLES as readonly string[]).includes(role);

// PUT /api/users replaces a person's commands and topics. The page does not edit them (they stay in
// roles.json), so what the person has goes back unchanged; an owner's commands are none, as the server
// itself says. An owner always has DM.
export function userBody(prev: Pick<Person, 'commands' | 'topics'> | undefined, role: BaseRole, dm: boolean) {
  return { role, dm: role === 'owner' ? true : dm, commands: role === 'owner' ? null : (prev?.commands ?? null), topics: prev?.topics ?? [] };
}

// The people page's "use the role's commands" (ADR-020 C2): the person as they are, with no list of their own, so the bot reads the role's
// commands. Their role, DM and topics go back unchanged; the server keeps a role set on the Roles page.
export const roleCommandsBody = (u: Pick<Person, 'role' | 'owner' | 'dm' | 'topics'>) => userBody({ commands: null, topics: u.topics }, baseRole(u), u.dm || u.owner);

// Leaving owner: DM was forced on, and DM means approval buttons, so it starts off.
export function dmAfterRole(role: BaseRole, previous: BaseRole, dm: boolean): boolean {
  if (role === 'owner') return true;
  return previous === 'owner' ? false : dm;
}
