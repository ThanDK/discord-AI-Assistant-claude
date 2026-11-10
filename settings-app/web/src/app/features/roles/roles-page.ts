import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatListModule } from '@angular/material/list';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { GroupId } from '../../../../../hooks/guard-rules';
import type { RoleDef } from '../../../../../lib/settings/schema/roles';
import { GROUP_TEXT, RISK_TEXT, ROLES } from '../../core/i18n/roles';
import { Dialogs } from '../../core/ui/dialogs';
import { Help, Icon } from '../../core/ui/pieces';
import { folderKey, folderRows, foldersFrom, holdersOf, linesOf, rolesFor, toggled, type FolderMode, type FolderRow } from './role-draft';
import { RolesStore } from './roles.store';

type Command = RoleDef['commands'][number];
type Rule = RoleDef['rules'][number];

@Component({
  selector: 'app-roles-page',
  imports: [Help, Icon, MatButtonModule, MatCardModule, MatCheckboxModule, MatExpansionModule, MatListModule, MatProgressBarModule, MatSelectModule, MatSlideToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roles-page.html',
  styleUrl: './roles-page.css',
})
export class RolesPage implements OnInit {
  protected readonly store = inject(RolesStore);
  private readonly dialogs = inject(Dialogs);
  protected readonly t = ROLES;
  protected readonly groupText = GROUP_TEXT;
  protected readonly riskText = RISK_TEXT;

  protected readonly roleIds = computed(() => Object.keys(this.store.view()?.roles ?? {}));
  protected readonly isAdmin = computed(() => this.store.draft()?.id === 'admin');
  protected readonly isOwner = computed(() => this.store.draft()?.id === 'owner');
  protected readonly isBuiltin = computed(() => {
    const d = this.store.draft();
    return !!d && (this.store.view()?.builtin ?? []).includes(d.id);
  });
  protected readonly strongNames = computed(() => this.store.strong().map(g => GROUP_TEXT[g].label).join(', '));
  protected readonly rows = computed(() => {
    const v = this.store.view();
    const p = this.store.people();
    if (!v || !p) return [];
    // A new key redraws the row, so its dropdown shows what is true after a save, a refusal or a cancel.
    const drawn = this.store.peopleDrawn();
    return p.users.map(u => ({ ...u, key: `${u.id}/${drawn}`, role: v.people[u.id] ?? '', options: rolesFor(Object.keys(v.roles), u.owner, v.ownerRoles) }));
  });

  // Rows the owner added and has not typed a path in yet, for the role being edited.
  private readonly blank = signal<{ id: string; n: number }>({ id: '', n: 0 });
  protected readonly folders = computed(() => {
    const d = this.store.draft();
    if (!d) return [];
    const missing = new Set((this.store.view()?.folders.missing ?? []).map(folderKey));
    const b = this.blank();
    return [
      ...folderRows(d.def).map(r => ({ ...r, missing: missing.has(folderKey(r.path)) })),
      ...Array.from({ length: b.id === d.id ? b.n : 0 }, () => ({ path: '', mode: 'read' as FolderMode, missing: false })),
    ];
  });

  ngOnInit(): void {
    void this.store.load();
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
    this.blank.set({ id: d.id, n: rows.filter(r => !r.path.trim()).length });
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

  protected hasCommand(id: string): boolean {
    return (this.store.draft()?.def.commands as string[] | undefined)?.includes(id) ?? false;
  }

  protected async remove(): Promise<void> {
    const d = this.store.draft();
    if (d && (await this.dialogs.ask({ title: this.t.removeConfirm(d.def.label), okLabel: this.t.remove, danger: true }))) await this.store.remove();
  }
}
