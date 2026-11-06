import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import type { ConfirmItem } from '../../../../../lib/contract/roles';
import { TH } from '../i18n/th';

// What the server asks the owner to confirm. The words are the server's.
@Component({
  selector: 'app-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ items.length === 1 ? t.titleOf(items[0].title) : t.title }}</h2>
    <mat-dialog-content>
      @for (item of items; track item.path) {
        <p><b>{{ item.title }}</b><br />{{ item.text }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton [mat-dialog-close]="false">{{ t.cancel }}</button>
      <button matButton="filled" class="danger" [mat-dialog-close]="true">{{ t.ok }}</button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialog {
  protected readonly t = TH.confirm;
  protected readonly items = inject<ConfirmItem[]>(MAT_DIALOG_DATA);
}
