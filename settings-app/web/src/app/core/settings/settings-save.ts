import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatRadioModule } from '@angular/material/radio';
import { firstValueFrom } from 'rxjs';
import { API, Conflicts, Issues, SettingsValues } from '../../../../../lib/contract/app';
import { ApiClient, ApiError } from '../api/api-client';
import { FIELD_TEXT, saveMessage } from '../i18n/text';
import { SHELL } from '../i18n/text';
import { AppStore } from '../state/app.store';
import { wordAsRunning } from '../state/bot-status';
import { Notify } from '../ui/notify';
import { Chip } from '../ui/pieces';
import { show } from './schema';
import { SettingsStore } from './settings.store';

type ConflictRow = { path: string; title: string; theirs: string; mine: string };

// A 409: per field, keep my edit or take the value saved meanwhile.
@Component({
  selector: 'app-conflict-dialog',
  imports: [Chip, MatButtonModule, MatDialogModule, MatRadioModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title"><app-chip icon="users" kind="warn" />{{ t.conflictTitle }}</h2>
    <mat-dialog-content>
      <p>{{ t.conflictLead }}</p>
      @for (row of rows; track row.path) {
        <fieldset class="conflict">
          <legend>{{ row.title }}</legend>
          <mat-radio-group [value]="mine().has(row.path) ? 'mine' : 'theirs'" (change)="pick(row.path, $event.value)">
            <mat-radio-button value="theirs">{{ t.useTheirs(row.theirs) }}</mat-radio-button>
            <mat-radio-button value="mine">{{ t.useMine(row.mine) }}</mat-radio-button>
          </mat-radio-group>
        </fieldset>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton (click)="ref.close()">{{ s.cancel }}</button>
      <button matButton="filled" (click)="ref.close(mine())">{{ t.conflictOk }}</button>
    </mat-dialog-actions>
  `,
})
export class ConflictDialog {
  protected readonly t = FIELD_TEXT;
  protected readonly s = SHELL;
  protected readonly rows = inject<ConflictRow[]>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ConflictDialog, ReadonlySet<string>>>(MatDialogRef);
  protected readonly mine = signal<ReadonlySet<string>>(new Set());

  protected pick(path: string, which: string): void {
    const next = new Set(this.mine());
    if (which === 'mine') next.add(path);
    else next.delete(path);
    this.mine.set(next);
  }
}

// The one way a setting gets saved: the server may ask to confirm (428), say someone else saved first
// (409) or refuse a value (400). What was typed stays in every case.
@Injectable({ providedIn: 'root' })
export class SettingsSave {
  private readonly api = inject(ApiClient);
  private readonly store = inject(SettingsStore);
  private readonly app = inject(AppStore);
  private readonly notify = inject(Notify);
  private readonly dialog = inject(MatDialog);
  private saving = false;

  // The given paths, or every edit. True when saved.
  async save(paths?: string[]): Promise<boolean> {
    if (this.saving) return false;
    this.saving = true;
    try {
      return await this.rounds(paths);
    } catch (e) {
      this.notify.error(e);
      return false;
    } finally {
      this.saving = false;
    }
  }

  // One setting changed and saved at once (the overview's quick fixes), through the same checks.
  async saveNow(path: string, value: unknown): Promise<boolean> {
    this.store.change(d => d.set(path, value));
    return this.save([path]);
  }

  private async rounds(paths?: string[]): Promise<boolean> {
    const d = this.store.draft;
    let confirm: string[] = [];
    for (let round = 0; round < 5; round++) {
      const changes = d.changes(paths);
      if (!changes.length) return true;
      try {
        const r = await this.api.send('PATCH', API.settings, SettingsValues, { changes, confirm });
        this.store.change(() => {
          for (const c of changes) d.discard(c.path);
          d.setValues(r);
        });
        // While the app is still checking the bot, worded for one that runs (core/state/bot-status.ts).
        this.notify.ok(saveMessage(r, { running: wordAsRunning(this.app.state()?.status), remoteEnabled: !!d.saved('remote.enabled') }));
        if (r.effects?.tunnel === 'starting' || r.effects?.tunnel === 'rotating') setTimeout(() => void this.app.reload().catch(() => undefined), 8_000);
        await this.app.reload();
        return true;
      } catch (e) {
        const items = this.api.confirmItems(e);
        if (items) {
          if (!(await this.api.askConfirm(items))) return false;
          confirm = [...new Set([...confirm, ...items.map(c => c.path)])];
          continue;
        }
        const conflicts = e instanceof ApiError && e.status === 409 ? Conflicts.safeParse(e.data) : null;
        if (conflicts?.success) {
          const keep = await this.askConflicts(conflicts.data.conflicts);
          // Cancelled: the edits stay, on top of the new values, so nothing typed is lost.
          this.store.change(() => d.resolveConflicts(conflicts.data.conflicts, keep ?? new Set(conflicts.data.conflicts.map(c => c.path))));
          if (!keep) return false;
          continue;
        }
        const issues = e instanceof ApiError && e.status === 400 ? Issues.safeParse(e.data) : null;
        if (issues?.success) this.store.change(() => d.setErrors(issues.data.issues));
        throw e;
      }
    }
    return false;
  }

  private askConflicts(conflicts: { path: string; current: unknown }[]): Promise<ReadonlySet<string> | undefined> {
    const d = this.store.draft;
    const rows: ConflictRow[] = conflicts.map(c => {
      const leaf = d.leaf(c.path);
      return { path: c.path, title: leaf?.meta.title ?? c.path, theirs: show(c.current, leaf), mine: show(d.value(c.path), leaf) };
    });
    return firstValueFrom(this.dialog.open<ConflictDialog, ConflictRow[], ReadonlySet<string>>(ConflictDialog, { data: rows, width: 'min(92vw, 520px)' }).afterClosed());
  }
}
