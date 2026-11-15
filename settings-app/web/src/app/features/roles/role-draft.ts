// What the role form does to its data, with no Angular in it, so tests/settings/role-draft.test.ts can
// run it directly. The server still checks everything: this is for telling the owner early.
import { ROLE_ID, isBuilt, type RoleDef } from '../../../../../lib/settings/schema/roles';

export type Draft = { id: string; isNew: boolean; def: RoleDef };
type GroupInfo = { id: RoleDef['groups'][number]; risk: string; rules: string[] };

export const blankRole = (): RoleDef => ({ label: '', commands: ['chat'], groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask' });

export const copyOf = <T>(value: T): T => structuredClone(value);

// A command the bot does not have yet can be ticked only where the saved role already holds it, so a role keeps
// what it has and nothing new that does nothing is added (ADR-020 C10; the server refuses it too).
export const commandOpen = (command: string, saved: Pick<RoleDef, 'commands'> | null): boolean =>
  isBuilt(command) || (saved?.commands as readonly string[] | undefined)?.includes(command) === true;
// A copy is a new role: what the bot does not have yet would be refused on its first save.
export const withoutPlanned = (def: RoleDef): RoleDef => ({ ...def, commands: def.commands.filter(isBuilt) });

export const sameRole = (a: RoleDef, b: RoleDef) => JSON.stringify(a) === JSON.stringify(b);

export function toggled<T>(list: readonly T[], item: T, on: boolean): T[] {
  const rest = list.filter(x => x !== item);
  return on ? [...rest, item] : rest;
}

// One entry per line, blank lines dropped, each once.
export const linesOf = (text: string): string[] => [...new Set(text.split(/\r?\n/).map(l => l.trim()).filter(Boolean))];

// A role keeps two lists, folders it may read and folders it may write. The page shows one row per
// folder with what the role may do there, which is how an owner thinks of it.
export type FolderMode = 'read' | 'write' | 'both';
export type FolderRow = { path: string; mode: FolderMode };
export const folderKey = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

export function folderRows(def: Pick<RoleDef, 'read' | 'write'>): FolderRow[] {
  const reads = new Set(def.read.map(folderKey));
  const writes = new Set(def.write.map(folderKey));
  return [
    ...def.read.map((path): FolderRow => ({ path, mode: writes.has(folderKey(path)) ? 'both' : 'read' })),
    ...def.write.filter(path => !reads.has(folderKey(path))).map((path): FolderRow => ({ path, mode: 'write' })),
  ];
}

// Back to the two lists. A row with no path yet is not a folder.
export function foldersFrom(rows: readonly FolderRow[]): Pick<RoleDef, 'read' | 'write'> {
  const filled = rows.map(r => ({ path: r.path.trim(), mode: r.mode })).filter(r => r.path);
  const once = (list: string[]) => [...new Set(list)];
  return { read: once(filled.filter(r => r.mode !== 'write').map(r => r.path)), write: once(filled.filter(r => r.mode !== 'read').map(r => r.path)) };
}

// The rows with no path yet, by what was picked for each. The page keeps these beside the draft, so a
// row's read-or-write choice holds while its path is still being typed.
export const blankModes = (rows: readonly FolderRow[]): FolderMode[] => rows.filter(r => !r.path.trim()).map(r => r.mode);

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

// What a role opens, for one line beside a person: the groups it holds whole, and how many folders
// and named tools it lists.
export function rightsOf(def: RoleDef, groups: readonly GroupInfo[]): { all: boolean; groups: GroupInfo['id'][]; folders: number; tools: number; auto: boolean } {
  const held = groups.filter(g => def.groups.includes(g.id) || g.rules.every(r => (def.rules as string[]).includes(r))).map(g => g.id);
  return { all: groups.length > 0 && held.length === groups.length, groups: held, folders: folderRows(def).length, tools: def.tools.length, auto: def.approval === 'auto' };
}

export const holdersOf = (people: Record<string, string>, roleId: string) => Object.values(people).filter(r => r === roleId).length;

// An owner may only hold these roles; everyone else may hold any role but Owner, which the people page
// sets along with what comes with it.
export function rolesFor(all: readonly string[], owner: boolean, ownerRoles: readonly string[]): string[] {
  return owner ? all.filter(r => ownerRoles.includes(r)) : all.filter(r => r !== 'owner');
}
