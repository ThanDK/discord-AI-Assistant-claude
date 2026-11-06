// What the role form does to its data, with no Angular in it, so tests/settings/role-draft.test.ts can
// run it directly. The server still checks everything: this is for telling the owner early.
import { ROLE_ID, type RoleDef } from '../../../../../lib/settings/schema/roles';

export type Draft = { id: string; isNew: boolean; def: RoleDef };
type GroupInfo = { id: RoleDef['groups'][number]; risk: string; rules: string[] };

export const blankRole = (): RoleDef => ({ label: '', commands: ['chat'], groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask' });

export const copyOf = <T>(value: T): T => structuredClone(value);

export const sameRole = (a: RoleDef, b: RoleDef) => JSON.stringify(a) === JSON.stringify(b);

export function toggled<T>(list: readonly T[], item: T, on: boolean): T[] {
  const rest = list.filter(x => x !== item);
  return on ? [...rest, item] : rest;
}

// One entry per line, blank lines dropped, each once.
export const linesOf = (text: string): string[] => [...new Set(text.split(/\r?\n/).map(l => l.trim()).filter(Boolean))];

// What to say before saving. The words live in core/i18n: this only says which.
export type DraftProblem = 'badId' | 'badLabel';
export function problemsOf(draft: Draft, taken: readonly string[]): DraftProblem[] {
  const out: DraftProblem[] = [];
  if (draft.isNew && (!ROLE_ID.test(draft.id) || taken.includes(draft.id))) out.push('badId');
  if (!draft.def.label.trim()) out.push('badLabel');
  return out;
}

// The groups in this draft that are as strong as Admin, whichever way they got in.
export function strongGroups(def: RoleDef, groups: readonly GroupInfo[]): GroupInfo['id'][] {
  return groups
    .filter(g => g.risk === 'critical' && (def.groups.includes(g.id) || g.rules.some(r => (def.rules as string[]).includes(r))))
    .map(g => g.id);
}

export const holdersOf = (people: Record<string, string>, roleId: string) => Object.values(people).filter(r => r === roleId).length;

// An owner may only hold these roles; everyone else may hold any role but Owner, which the people page
// sets along with what comes with it.
export function rolesFor(all: readonly string[], owner: boolean, ownerRoles: readonly string[]): string[] {
  return owner ? all.filter(r => ownerRoles.includes(r)) : all.filter(r => r !== 'owner');
}
