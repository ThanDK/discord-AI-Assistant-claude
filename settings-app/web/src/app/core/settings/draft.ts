// `base` is what the server last said is saved; `draft` holds the owner's unsaved edits per path. A save
// sends { path, from, to }, `from` being the saved value the page showed when the edit began. It stays
// with the edit, so a refresh does not move it, and a field someone else changed meanwhile comes back as a
// 409 instead of being overwritten. No Angular: tests/settings/web-settings.test.ts runs it.
import { Group, Leaf, OtherSetting, clone, getAt, groupsOf, leavesOf, same, setAt, visibleOf } from './schema';

type Invalid = { path?: string; message: string };
type Values = { values?: unknown; explicit?: string[]; invalid?: Invalid[]; readOnly?: boolean; version?: string | null };
type Info = { jsonSchema?: unknown; defaults?: unknown; groups?: { id: string; title: string; description?: string }[] };
type Edit = { value: unknown; reset: boolean; from: unknown };
export type Change = { path: string; from: unknown; to: unknown };

export class SettingsDraft {
  private info: Info | null = null;
  private all: Leaf[] = [];
  private byPath = new Map<string, Leaf>();
  private base: unknown = null;
  private explicit = new Set<string>();
  private invalid: Invalid[] = [];
  private edits = new Map<string, Edit>();
  private errors = new Map<string, string>();
  readOnly = false;

  get loaded(): boolean { return !!(this.info && this.base); }
  get hasSchema(): boolean { return !!this.info; }

  setSchema(next: Info): void {
    this.info = next;
    this.all = leavesOf(next);
    this.byPath = new Map(this.all.map(l => [l.path, l]));
  }

  // GET /api/settings or the PATCH answer. Edits that now equal what is saved are dropped; the others
  // keep their `from`, so a value saved meanwhile still answers 409.
  setValues(r: Values): void {
    this.base = clone(r.values);
    this.explicit = new Set(r.explicit ?? []);
    this.invalid = r.invalid ?? [];
    this.readOnly = !!r.readOnly;
    for (const [path, d] of [...this.edits]) if (this.satisfied(path, d)) this.edits.delete(path);
  }

  private satisfied(path: string, d: Edit): boolean {
    return d.reset ? !this.explicit.has(path) && same(getAt(this.base, path), this.defaultOf(path)) : same(d.value, getAt(this.base, path));
  }
  private fromOf(path: string): unknown {
    return this.edits.has(path) ? this.edits.get(path)!.from : clone(getAt(this.base, path));
  }

  leaves(): Leaf[] { return this.all; }
  leaf(path: string): Leaf | undefined { return this.byPath.get(path); }
  groups(): Group[] { return groupsOf(this.info, this.all); }
  // The fields a group's card shows: an internal setting has none.
  leavesIn(group: string): Leaf[] { return this.all.filter(l => l.group === group && !l.meta.internal); }

  saved(path: string): unknown { return getAt(this.base, path); }
  defaultOf(path: string): unknown { return getAt(this.info?.defaults, path); }
  value(path: string): unknown { return this.edits.has(path) ? this.edits.get(path)!.value : getAt(this.base, path); }
  // Another setting and its value in this draft, for a field whose choices or whose showing follow it (schema.ts).
  readonly other: OtherSetting = path => {
    const leaf = this.byPath.get(path);
    return leaf ? { leaf, value: this.value(path) } : undefined;
  };
  isDirty(path: string): boolean { return this.edits.has(path); }
  isDefault(path: string): boolean { return same(this.value(path), this.defaultOf(path)); }
  invalidOf(path: string): string | null { return this.invalid.find(i => i.path === path)?.message ?? null; }
  // A value the file holds that failed validation shows the default, but the file still needs the reset.
  canReset(path: string): boolean { return !this.isDefault(path) || !!this.invalidOf(path); }
  // Someone saved this field after the edit began: the save will answer 409.
  savedMeanwhile(path: string): boolean { return this.edits.has(path) && !same(this.edits.get(path)!.from, getAt(this.base, path)); }
  fileInvalid(): Invalid[] { return this.invalid.filter(i => !i.path || !this.byPath.has(i.path)); }
  errorOf(path: string): string | null { return this.errors.get(path) ?? null; }
  dirtyPaths(): string[] { return [...this.edits.keys()]; }
  // Whether a setting's field shows now (schema.ts visibleOf), and always while it holds a value other than its
  // default, an unsaved change, a refused save or a bad stored value. A value that is used is never hidden: the round's
  // level set before its model became the bot's own still goes into the round's call (the S3+G1 review); and with the
  // field hidden nothing on the page would say why.
  shows(path: string): boolean {
    const leaf = this.byPath.get(path);
    return !!leaf && (visibleOf(leaf, this.other) || !this.isDefault(path) || this.isDirty(path) || !!this.errorOf(path) || !!this.invalidOf(path));
  }

  set(path: string, value: unknown): void {
    const leaf = this.byPath.get(path);
    if (!leaf || leaf.meta.locked || this.readOnly) return;
    this.errors.delete(path);
    if (same(value, getAt(this.base, path))) this.edits.delete(path);
    else this.edits.set(path, { value: clone(value), reset: false, from: this.fromOf(path) });
  }
  // Back to the schema default. Sent as `to: null`, which also removes the key from the file.
  reset(path: string): void {
    const leaf = this.byPath.get(path);
    if (!leaf || leaf.meta.locked || this.readOnly) return;
    this.errors.delete(path);
    const d = this.defaultOf(path);
    if (!this.explicit.has(path) && same(getAt(this.base, path), d)) this.edits.delete(path);
    else this.edits.set(path, { value: clone(d), reset: true, from: this.fromOf(path) });
  }
  discard(path?: string): void {
    if (path) { this.edits.delete(path); this.errors.delete(path); } else { this.edits.clear(); this.errors.clear(); }
  }

  changes(paths: string[] = [...this.edits.keys()]): Change[] {
    return paths.filter(p => this.edits.has(p)).map(path => {
      const d = this.edits.get(path)!;
      return { path, from: d.from, to: d.reset ? null : d.value };
    });
  }

  // A 409: the server's current values become the new base. `keep` holds the paths where the owner keeps
  // their own edit, sent again with the value they were shown as its `from`; the others take the saved value.
  resolveConflicts(conflicts: { path: string; current: unknown }[], keep: ReadonlySet<string> = new Set()): void {
    for (const c of conflicts) {
      setAt(this.base, c.path, clone(c.current));
      const d = this.edits.get(c.path);
      if (!d) continue;
      if (!keep.has(c.path) || (!d.reset && same(d.value, c.current))) this.edits.delete(c.path);
      else d.from = clone(c.current);
    }
  }
  setErrors(issues: { path: string; message: string }[]): void {
    for (const i of issues) if (this.byPath.has(i.path)) this.errors.set(i.path, i.message);
  }
}
