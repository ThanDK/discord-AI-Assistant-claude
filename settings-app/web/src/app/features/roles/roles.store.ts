import { Injectable, computed, inject, signal } from '@angular/core';
import { API_PATHS, PeopleState, RightsCheck, RolesView } from '../../../../../lib/contract/roles';
import type { RoleDef } from '../../../../../lib/settings/schema/roles';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { AppStore } from '../../core/state/app.store';
import { Draft, blankRole, copyOf, problemsOf, sameRole, strongGroups, withoutPlanned } from './role-draft';

// One place that holds the page's state, so what is shown, what is being edited and what the server
// last said can never disagree. A failed save keeps what the owner typed.
@Injectable({ providedIn: 'root' })
export class RolesStore {
  private readonly api = inject(ApiClient);
  private readonly app = inject(AppStore);

  readonly view = signal<RolesView | null>(null);
  // The people the app already holds and keeps fresh: no second /api/state on every visit (docs/ADR-006).
  readonly people = computed<PeopleState | null>(() => {
    const s = this.app.state();
    return s ? { me: { local: s.me.local }, users: s.users.map(u => ({ id: u.id, name: u.name ?? null, username: u.username ?? null, owner: u.owner })) } : null;
  });
  readonly draft = signal<Draft | null>(null);
  readonly busy = signal(true);
  readonly error = signal<string | null>(null);
  readonly conflict = signal(false);
  readonly savedAt = signal(0);
  readonly peopleDrawn = signal(0);
  readonly checked = signal<RightsCheck | null>(null);

  // The role as saved: what may still be ticked of the commands the bot does not have yet (commandOpen).
  readonly original = computed<RoleDef | null>(() => {
    const d = this.draft();
    const v = this.view();
    return d && v && !d.isNew && Object.hasOwn(v.roles, d.id) ? v.roles[d.id] : null;
  });
  readonly dirty = computed(() => {
    const d = this.draft();
    if (!d) return false;
    const o = this.original();
    return !o || !sameRole(o, d.def);
  });
  readonly problems = computed(() => {
    const d = this.draft();
    const v = this.view();
    return d && v ? problemsOf(d, Object.keys(v.roles)) : [];
  });
  readonly strong = computed(() => {
    const d = this.draft();
    const v = this.view();
    return d && v ? strongGroups(d.def, v.groups) : [];
  });

  async load(): Promise<void> {
    await this.run(async () => {
      const view = await this.api.send('GET', API_PATHS.roles, RolesView);
      this.view.set(view);
      this.conflict.set(false);
      const d = this.draft();
      // What the owner is editing stays; what no longer exists goes.
      if (d && !d.isNew && !Object.hasOwn(view.roles, d.id)) this.draft.set(null);
    });
  }

  select(id: string): void {
    const v = this.view();
    if (!v || !Object.hasOwn(v.roles, id)) return;
    this.error.set(null);
    this.conflict.set(false);
    this.draft.set({ id, isNew: false, def: copyOf(v.roles[id]) });
  }

  // A new role that starts as this one.
  copy(label: string): void {
    const d = this.draft();
    if (!d) return;
    this.error.set(null);
    this.conflict.set(false);
    this.draft.set({ id: '', isNew: true, def: withoutPlanned({ ...copyOf(d.def), label }) });
  }

  // Asks the guard what it would say to this person. The answer is for the saved roles, not the draft.
  async check(userId: string, action: string, target: string): Promise<void> {
    this.checked.set(null);
    await this.run(async () => {
      this.checked.set(await this.api.send('POST', API_PATHS.rolesCheck, RightsCheck, { userId, action, target }));
    });
  }

  startNew(): void {
    this.error.set(null);
    this.conflict.set(false);
    this.draft.set({ id: '', isNew: true, def: blankRole() });
  }

  setId(id: string): void {
    this.draft.update(d => (d ? { ...d, id } : d));
  }

  change(patch: Partial<RoleDef>): void {
    this.draft.update(d => (d ? { ...d, def: { ...d.def, ...patch } } : d));
  }

  revert(): void {
    const d = this.draft();
    if (d?.isNew) this.draft.set(null);
    else if (d) this.select(d.id);
  }

  async save(): Promise<void> {
    const d = this.draft();
    if (!d || this.problems().length) return;
    await this.run(async () => {
      const view = await this.api.withConfirm('PUT', API_PATHS.role(d.id), RolesView, { role: d.def, from: this.original() ?? undefined });
      if (!view) return;
      this.view.set(view);
      this.draft.set({ id: d.id, isNew: false, def: copyOf(view.roles[d.id]) });
      this.savedAt.set(Date.now());
    });
  }

  async remove(): Promise<void> {
    const d = this.draft();
    if (!d || d.isNew) return;
    await this.run(async () => {
      this.view.set(await this.api.send('DELETE', API_PATHS.role(d.id), RolesView));
      this.draft.set(null);
    });
  }

  async assign(userId: string, role: string): Promise<void> {
    const from = this.view()?.people[userId];
    await this.run(async () => {
      const view = await this.api.withConfirm('PUT', API_PATHS.personRole(userId), RolesView, { role, from });
      if (view) {
        this.view.set(view);
        this.savedAt.set(Date.now());
      }
    });
    // The dropdown already shows what was picked. Saved, refused or cancelled, it is drawn again from
    // what is true (found in the browser: a cancelled Admin stayed on screen).
    this.peopleDrawn.update(n => n + 1);
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await work();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
      this.conflict.set(e instanceof ApiError && e.status === 409);
    } finally {
      this.busy.set(false);
    }
  }
}
