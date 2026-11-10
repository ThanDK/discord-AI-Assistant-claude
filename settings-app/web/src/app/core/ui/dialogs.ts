import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { SHELL } from '../i18n/text';
import { Chip } from './pieces';

export type AskData = {
  title: string; text?: string; notes?: string[]; okLabel?: string; danger?: boolean; cancelLabel?: string;
  // A box the owner may tick, its answer returned by askMore().
  check?: { label: string; on?: boolean };
  // A line to type, its answer returned by askMore().
  field?: { label: string; value: string; max?: number };
};
export type AskAnswer = { checked: boolean; value: string };

// One dialog for every "are you sure", with an optional box to tick or a line to type. Forms of their own
// (a user, a room) are their own components.
@Component({
  selector: 'app-ask-dialog',
  imports: [Chip, MatButtonModule, MatCheckboxModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title"><app-chip [icon]="d.danger ? 'alert' : 'help'" [kind]="d.danger ? 'danger' : ''" />{{ d.title }}</h2>
    <mat-dialog-content>
      @if (d.text) { <p>{{ d.text }}</p> }
      @for (note of d.notes ?? []; track note) { <p class="hint">{{ note }}</p> }
      @if (d.field; as f) {
        <label class="stack-label">{{ f.label }}
          <input class="plain-input wide" [value]="value()" [attr.maxlength]="f.max" (input)="value.set($any($event.target).value)" (keydown.enter)="ok()" />
        </label>
      }
      @if (d.check; as c) { <mat-checkbox [checked]="checked()" (change)="checked.set($event.checked)">{{ c.label }}</mat-checkbox> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close()">{{ d.cancelLabel ?? t.cancel }}</button>
      <button matButton="filled" type="button" [class.danger]="d.danger" (click)="ok()">{{ d.okLabel ?? t.confirm }}</button>
    </mat-dialog-actions>
  `,
})
export class AskDialog {
  protected readonly d = inject<AskData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<AskDialog, AskAnswer>>(MatDialogRef);
  protected readonly t = SHELL;
  protected readonly checked = signal(!!this.d.check?.on);
  protected readonly value = signal(this.d.field?.value ?? '');

  protected ok(): void {
    this.ref.close({ checked: this.checked(), value: this.value() });
  }
}

@Injectable({ providedIn: 'root' })
export class Dialogs {
  private readonly dialog = inject(MatDialog);

  async ask(data: AskData): Promise<boolean> {
    return !!(await this.askMore(data));
  }

  // null: the owner cancelled.
  async askMore(data: AskData): Promise<AskAnswer | null> {
    const answer = await firstValueFrom(this.dialog.open<AskDialog, AskData, AskAnswer>(AskDialog, { data, width: 'min(92vw, 520px)' }).afterClosed());
    return answer ?? null;
  }
}
