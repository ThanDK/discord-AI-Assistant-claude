import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { API, Ok } from '../../../../../lib/contract/app';
import type { AppChannel } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { SHELL } from '../../core/i18n/text';
import { ROOMS } from '../../core/i18n/rooms';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Avatar, Chip, Empty } from '../../core/ui/pieces';

// Who may use one room. It is opened with /on in the room, where people see it, so nothing here opens it.
@Component({
  selector: 'app-room-dialog',
  imports: [Avatar, Chip, Empty, MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title"><app-chip icon="hash" />{{ room.name }}</h2>
    <mat-dialog-content>
      <h3>{{ t.whoLabel }}</h3>
      <mat-button-toggle-group hideSingleSelectionIndicator [value]="everyone() ? 'everyone' : 'some'" [attr.aria-label]="t.whoLabel" (change)="everyone.set($event.value === 'everyone')">
        <mat-button-toggle value="some">{{ t.some }} ({{ t.recommended }})</mat-button-toggle>
        <mat-button-toggle value="everyone">{{ t.everyone }}</mat-button-toggle>
      </mat-button-toggle-group>
      <p class="hint">{{ everyone() ? t.everyoneHelp : t.someHelp }}</p>
      @if (!everyone()) {
        <div class="pick-rows">
          @for (u of users(); track u.id) {
            <div>
              <mat-checkbox [checked]="picked().has(u.id)" (change)="toggle(u.id, $event.checked)">
                <span class="input-row"><app-avatar [url]="u.avatar" [name]="u.name" />{{ u.name || u.id }}</span>
              </mat-checkbox>
            </div>
          } @empty {
            <app-empty [title]="t.noUsers" icon="users" />
          }
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (room.enabled) { <button matButton class="danger" type="button" (click)="remove()">{{ t.removeFromList }}</button><span class="grow"></span> }
      <button matButton type="button" (click)="ref.close()">{{ s.cancel }}</button>
      <button matButton="filled" type="button" (click)="save()">{{ room.enabled ? t.save : t.addRoom }}</button>
    </mat-dialog-actions>
  `,
})
export class RoomDialog {
  protected readonly room = inject<AppChannel>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<RoomDialog>>(MatDialogRef);
  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly dialogs = inject(Dialogs);
  private readonly notify = inject(Notify);
  protected readonly t = ROOMS;
  protected readonly s = SHELL;
  protected readonly users = computed(() => this.app.state()!.users);
  protected readonly everyone = signal(this.room.enabled && !this.room.allowFrom.length);
  protected readonly picked = signal<ReadonlySet<string>>(new Set(this.room.enabled ? this.room.allowFrom : this.app.state()!.owners));

  protected toggle(id: string, on: boolean): void {
    const next = new Set(this.picked());
    if (on) next.add(id);
    else next.delete(id);
    this.picked.set(next);
  }

  protected save(): Promise<void> {
    return this.notify.run('save-room', async () => {
      const everyone = this.everyone();
      const allowFrom = everyone ? [] : [...this.picked()];
      if (!everyone && !allowFrom.length) throw new Error(ROOMS.pickOne);
      if (everyone && !(await this.dialogs.ask({ title: ROOMS.everyoneTitle(this.room.name), text: ROOMS.everyoneText, okLabel: ROOMS.everyoneOk, danger: true }))) return;
      await this.api.send('PUT', API.channel(this.room.id), Ok, { everyone, allowFrom });
      this.ref.close();
      this.notify.ok(ROOMS.saved);
      await this.app.reload();
    });
  }

  protected remove(): Promise<void> {
    return this.notify.run('remove-room', () => removeRoom(this.room.id, this.app, this.api, this.dialogs, this.notify, () => this.ref.close()));
  }
}

// From this dialog and from the list.
export async function removeRoom(id: string, app: AppStore, api: ApiClient, dialogs: Dialogs, notify: Notify, done?: () => void): Promise<void> {
  if (!(await dialogs.ask({ title: ROOMS.removeTitle(app.channelName(id)), text: ROOMS.removeText, okLabel: ROOMS.removeOk, danger: true }))) return;
  await api.send('DELETE', API.channel(id), Ok);
  done?.();
  notify.ok(ROOMS.removed);
  await app.reload();
}
