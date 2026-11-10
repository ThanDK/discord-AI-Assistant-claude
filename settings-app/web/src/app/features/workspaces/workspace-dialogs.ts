import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import * as z from 'zod';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { API, ClaudeMd, ClaudeMdSaved, Preflight } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { SHELL } from '../../core/i18n/text';
import { WORKSPACES } from '../../core/i18n/workspaces';
import { Notify } from '../../core/ui/notify';
import { Chip } from '../../core/ui/pieces';

export type MdData = { id: string; label: string; md: z.output<typeof ClaudeMd> };

// The bot's standing instructions in one workspace. One inside the repo is read-only: it changes by commit.
@Component({
  selector: 'app-md-dialog',
  imports: [Chip, MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title"><app-chip icon="edit" />{{ t.mdTitle(d.label) }}</h2>
    <mat-dialog-content>
      @if (d.md.editable) { <p class="hint">{{ t.mdHelp((d.md.max ?? 0) / 1024) }}</p> } @else { <div class="notice">{{ t.mdReadonly }}</div> }
      <textarea class="plain-input mono" rows="18" aria-label="CLAUDE.md" [value]="text()" [attr.maxlength]="d.md.max" [readOnly]="!d.md.editable" (input)="text.set($any($event.target).value)"></textarea>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close()">{{ s.close }}</button>
      @if (d.md.editable) { <button matButton="filled" type="button" (click)="save()">{{ t.save }}</button> }
    </mat-dialog-actions>
  `,
})
export class MdDialog {
  protected readonly d = inject<MdData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<MdDialog>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = WORKSPACES;
  protected readonly s = SHELL;
  protected readonly text = signal(this.d.md.text);

  protected save(): Promise<void> {
    return this.notify.run('save-md', async () => {
      await this.api.send('PUT', API.claudeMd(this.d.id), ClaudeMdSaved, { text: this.text(), from: this.d.md.hash });
      this.notify.ok(WORKSPACES.mdSaved);
      this.ref.close();
    });
  }
}

export type PreflightData = { label: string; result: z.output<typeof Preflight> };

@Component({
  selector: 'app-preflight-dialog',
  imports: [Chip, MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title"><app-chip [icon]="d.result.ready ? 'check' : 'alert'" [kind]="d.result.ready ? 'ok' : 'danger'" />{{ t.preflightTitle(d.label) }}</h2>
    <mat-dialog-content>
      <div class="notice" [class]="d.result.ready ? 'ok' : 'danger'">{{ d.result.ready ? t.ready : t.notReady }}</div>
      @for (c of d.result.checks; track c.text) {
        <div class="row">
          <span class="badge" [class]="c.ok === true ? 'dev' : c.ok === false ? 'danger' : ''">{{ c.ok === true ? t.checkOk : c.ok === false ? t.checkBad : t.checkInfo }}</span>
          <div class="main-text">{{ c.text }}</div>
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button matButton mat-dialog-close type="button">{{ s.close }}</button></mat-dialog-actions>
  `,
})
export class PreflightDialog {
  protected readonly d = inject<PreflightData>(MAT_DIALOG_DATA);
  protected readonly t = WORKSPACES;
  protected readonly s = SHELL;
}
