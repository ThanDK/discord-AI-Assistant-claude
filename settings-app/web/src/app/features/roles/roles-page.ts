import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { GroupId } from '../../../../../hooks/guard-rules';
import { isBuilt, recordLacks, type RoleDef } from '../../../../../lib/settings/schema/roles';
import { CHECK_ACTIONS } from '../../../../../lib/contract/roles';
import { GROUP_TEXT, RISK_TEXT, ROLES, RULE_TEXT } from '../../core/i18n/roles';
import { Dialogs } from '../../core/ui/dialogs';
import { Empty, Help, Icon } from '../../core/ui/pieces';
import { blankModes, commandOpen, folderKey, folderRows, foldersFrom, holdersOf, linesOf, rightsOf, rolesFor, toggled, type FolderMode, type FolderRow } from './role-draft';
import { RolesStore } from './roles.store';

type Command = RoleDef['commands'][number];
type Rule = RoleDef['rules'][number];

@Component({
  selector: 'app-roles-page',
  imports: [Empty, Help, Icon, MatButtonModule, MatCheckboxModule, MatProgressBarModule, MatSelectModule, MatSlideToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roles-page.html',
  styleUrl: './roles-page.scss',
})
export class RolesPage implements OnInit {
  protected readonly store = inject(RolesStore);
  private readonly dialogs = inject(Dialogs);
  protected readonly t = ROLES;
  protected readonly groupText = GROUP_TEXT;
  protected readonly riskText = RISK_TEXT;

  protected readonly roleIds = computed(() => Object.keys(this.store.view()?.roles ?? {}));
  protected readonly isAdmin = computed(() => this.store.draft()?.id === 'admin');
  protected readonly isBuiltin = computed(() => {
    const d = this.store.draft();
    return !!d && (this.store.view()?.builtin ?? []).includes(d.id);
  });
  protected readonly strongNames = computed(() => this.store.strong().map(g => GROUP_TEXT[g].label).join(', '));
  // The groups this draft lacks for a round of /progress-record, by the rule the director page uses (ADR-020 C3).
  protected readonly recordNeeds = computed(() => {
    const d = this.store.draft();
    const v = this.store.view();
    const lacks = d && v ? recordLacks(d.def, v.recordToolsLimited) : null;
    return lacks?.length ? lacks.map(g => `"${GROUP_TEXT[g].label}"`).join(', ') : '';
  });
  protected readonly rows = computed(() => {
    const v = this.store.view();
    const p = this.store.people();
    if (!v || !p) return [];
    // A new key redraws the row, so its dropdown shows what is true after a save, a refusal or a cancel.
    const drawn = this.store.peopleDrawn();
    return p.users.map(u => ({ ...u, key: `${u.id}/${drawn}`, role: v.people[u.id] ?? '', opens: this.opens(v.people[u.id]), options: rolesFor(Object.keys(v.roles), u.owner, v.ownerRoles) }));
  });

  // The box that asks the guard: who, what, and with what.
  protected readonly actions = CHECK_ACTIONS;
  protected readonly tryWho = signal('');
  protected readonly tryAction = signal<(typeof CHECK_ACTIONS)[number]>('read');
  protected readonly tryTarget = signal('');
  protected readonly canTry = computed(() => !!this.tryWho() && !!this.tryTarget().trim() && !this.store.busy());

  // The attachment folder's path is long and the same for every role, so it shows only when asked for.
  protected readonly inboxShown = signal(false);

  // Rows the owner added and has not typed a path in yet, for the role being edited. Each keeps what was
  // picked for it, so the order does not matter: pick read or write first, type the path after.
  private readonly blank = signal<{ id: string; modes: FolderMode[] }>({ id: '', modes: [] });
  protected readonly folders = computed(() => {
    const d = this.store.draft();
    if (!d) return [];
    const missing = new Set((this.store.view()?.folders.missing ?? []).map(folderKey));
    const b = this.blank();
    return [
      ...folderRows(d.def).map(r => ({ ...r, missing: missing.has(folderKey(r.path)) })),
      ...(b.id === d.id ? b.modes : []).map(mode => ({ path: '', mode, missing: false })),
    ];
  });

  ngOnInit(): void {
    void this.store.load();
  }

  // What a person's role opens, in a few words.
  private opens(roleId: string | undefined): string {
    const v = this.store.view();
    const def = roleId ? v?.roles[roleId] : undefined;
    if (!v || !def) return '';
    const r = rightsOf(def, v.groups);
    if (r.all) return this.t.rightsAll;
    const parts = [...r.groups.map(g => GROUP_TEXT[g].label), ...(r.folders ? [this.t.rightsFolders(r.folders)] : []), ...(r.tools ? [this.t.rightsTools(r.tools)] : []), ...(r.auto ? [this.t.rightsAuto] : [])];
    return parts.length ? parts.join(' · ') : this.t.rightsNone;
  }

  protected ruleLabel(rule: string): string {
    return (RULE_TEXT as Record<string, string>)[rule] ?? rule;
  }

  protected groupLabel(id: string | null): string {
    return id ? ((GROUP_TEXT as Record<string, { label: string }>)[id]?.label ?? id) : '';
  }

  protected setTry(field: 'who' | 'action' | 'target', e: Event): void {
    const value = this.valueOf(e);
    this.store.checked.set(null);
    if (field === 'who') this.tryWho.set(value);
    else if (field === 'action') this.tryAction.set(value as (typeof CHECK_ACTIONS)[number]);
    else this.tryTarget.set(value);
  }

  protected async runTry(): Promise<void> {
    if (this.canTry()) await this.store.check(this.tryWho(), this.tryAction(), this.tryTarget().trim());
  }

  protected holders(id: string): string {
    return this.t.holders(holdersOf(this.store.view()?.people ?? {}, id));
  }

  protected labelOf(id: string): string {
    return this.store.view()?.roles[id]?.label ?? id;
  }

  protected valueOf(e: Event): string {
    return (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  protected toggleGroup(id: GroupId, on: boolean): void {
    const d = this.store.draft();
    if (d) this.store.change({ groups: toggled(d.def.groups, id, on) });
  }

  protected toggleRule(id: string, on: boolean): void {
    const d = this.store.draft();
    if (d) this.store.change({ rules: toggled(d.def.rules, id as Rule, on) });
  }

  protected toggleCommand(id: string, on: boolean): void {
    const d = this.store.draft();
    if (d) this.store.change({ commands: toggled(d.def.commands, id as Command, on) });
  }

  private setFolders(change: (rows: FolderRow[]) => void): void {
    const d = this.store.draft();
    if (!d) return;
    const rows: FolderRow[] = this.folders().map(r => ({ path: r.path, mode: r.mode }));
    change(rows);
    this.store.change(foldersFrom(rows));
    this.blank.set({ id: d.id, modes: blankModes(rows) });
  }

  protected setFolderPath(i: number, e: Event): void {
    this.setFolders(rows => { rows[i].path = this.valueOf(e).trim(); });
  }

  protected setFolderMode(i: number, e: Event): void {
    this.setFolders(rows => { rows[i].mode = this.valueOf(e) as FolderMode; });
  }

  protected removeFolder(i: number): void {
    this.setFolders(rows => { rows.splice(i, 1); });
  }

  protected addFolder(): void {
    this.setFolders(rows => { rows.push({ path: '', mode: 'read' }); });
  }

  protected setLines(field: 'tools', e: Event): void {
    this.store.change({ [field]: linesOf(this.valueOf(e)) });
  }

  protected hasRule(id: string): boolean {
    return (this.store.draft()?.def.rules as string[] | undefined)?.includes(id) ?? false;
  }

  // ADR-020 C10: a command the bot does not have yet stays on the list, marked, and only the role that holds it may keep it.
  protected built(id: string): boolean {
    return isBuilt(id);
  }

  protected canTick(id: string): boolean {
    return commandOpen(id, this.store.original());
  }

  protected hasCommand(id: string): boolean {
    return (this.store.draft()?.def.commands as string[] | undefined)?.includes(id) ?? false;
  }

  protected async remove(): Promise<void> {
    const d = this.store.draft();
    if (d && (await this.dialogs.ask({ title: this.t.removeConfirm(d.def.label), okLabel: this.t.remove, danger: true }))) await this.store.remove();
  }
}
