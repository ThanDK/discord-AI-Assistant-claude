import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import * as z from 'zod';
import { API, Lookup, Ok, UserDeleted } from '../../../../../lib/contract/app';
import type { AppUser } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { SHELL } from '../../core/i18n/text';
import { PEOPLE } from '../../core/i18n/people';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Avatar, Chip, Help } from '../../core/ui/pieces';
import { BASE_ROLES, BaseRole, baseRole, dmAfterRole, isCustomRole, userBody, validUserId } from './people-draft';

type Found = z.output<typeof Lookup>;

@Component({
  selector: 'app-user-dialog',
  imports: [Avatar, Chip, Help, MatButtonModule, MatButtonToggleModule, MatDialogModule, MatSlideToggleModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title"><app-chip [icon]="user ? 'edit' : 'plus'" />{{ user ? t.editTitle(user.name || user.id) : t.addTitle }}</h2>
    <mat-dialog-content>
      @if (user; as u) {
        <div class="person-box">
          <app-avatar [url]="u.avatar" [name]="u.name" />
          <div class="grow"><b>{{ u.name || t.noName }}</b><div class="mono hint">{{ u.id }}</div></div>
        </div>
      } @else {
        <label class="stack-label">
          <span class="input-row">{{ t.idLabel }}<app-help #idHelp /></span>
          <span class="input-row">
            <input class="plain-input" type="text" inputmode="numeric" [placeholder]="t.idPlaceholder" [value]="id()" (input)="id.set($any($event.target).value.trim())" (keydown.enter)="lookup()" />
            <button matButton="outlined" type="button" (click)="lookup()">{{ t.lookup }}</button>
          </span>
        </label>
        @if (idHelp.open()) { <p class="help-text">{{ t.idHelp }}</p> }
        @if (found(); as f) {
          <div class="person-box">
            <app-avatar [url]="f.avatar" [name]="f.name" />
            <div class="grow"><b>{{ f.name }}</b><div class="hint">{{ t.atHandle(f.username ?? '') }}</div></div>
            <span class="badge dev">{{ t.found }}</span>
          </div>
        }
        @if (lookupError(); as e) { <div class="notice warn">{{ e }}</div> }
      }

      <h3>{{ t.role }}</h3>
      <mat-button-toggle-group hideSingleSelectionIndicator [value]="role()" [attr.aria-label]="t.role" (change)="setRole($event.value)">
        @for (r of roles; track r) { <mat-button-toggle [value]="r">{{ t.roles[r] }}</mat-button-toggle> }
      </mat-button-toggle-group>
      <p class="hint">{{ t.roleHelp[role()] }}</p>
      @if (customRole(); as c) { <div class="notice">{{ t.customRole(c) }}</div> }

      <div class="field-line sub-head">
        <div class="field-text"><div class="field-head"><span class="field-title">{{ t.dmLabel }}</span><app-help #dmHelp /></div></div>
        <div class="field-control"><mat-slide-toggle [checked]="dm()" [disabled]="role() === 'owner'" [aria-label]="t.dmLabel" (change)="dm.set($event.checked)" /></div>
      </div>
      @if (dmHelp.open()) { <p class="help-text">{{ t.dmHelp }}</p> }
      <!-- The plugin has one list for both (its server.ts sends the buttons to everyone it takes DMs from), so
           the page cannot offer them apart. It says so here, with the way that gives the same result. -->
      @if (role() !== 'owner') {
        @if (dm()) {
          <div class="notice warn"><span class="grow">{{ t.dmOnNote }}</span><a matButton="outlined" routerLink="/channels" (click)="ref.close()">{{ t.toRooms }}</a></div>
        } @else {
          <p class="hint">{{ t.dmOffNote }}</p>
        }
      }
      <p class="hint">{{ t.rolesPage }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (user) { <button matButton class="danger" type="button" (click)="remove()">{{ t.removeUser }}</button><span class="grow"></span> }
      <button matButton type="button" (click)="ref.close()">{{ s.cancel }}</button>
      <button matButton="filled" type="button" (click)="save()">{{ t.save }}</button>
    </mat-dialog-actions>
  `,
})
export class UserDialog {
  protected readonly user = inject<AppUser | null>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<UserDialog, boolean>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly app = inject(AppStore);
  private readonly dialogs = inject(Dialogs);
  private readonly notify = inject(Notify);
  protected readonly t = PEOPLE;
  protected readonly s = SHELL;
  protected readonly roles = BASE_ROLES;

  protected readonly id = signal(this.user?.id ?? '');
  // DM off for someone new: the DM allowlist also gets the Allow buttons.
  protected readonly role = signal<BaseRole>(this.user ? baseRole(this.user) : 'dev');
  protected readonly dm = signal(this.user ? this.user.dm || this.user.owner : false);
  protected readonly found = signal<Found | null>(null);
  protected readonly lookupError = signal<string | null>(null);
  protected readonly customRole = computed(() => (this.user && isCustomRole(this.user.role) ? this.user.role : null));

  protected setRole(role: BaseRole): void {
    this.dm.set(dmAfterRole(role, this.role(), this.dm()));
    this.role.set(role);
  }

  protected async lookup(): Promise<void> {
    this.found.set(null);
    this.lookupError.set(null);
    if (!validUserId(this.id())) {
      this.lookupError.set(PEOPLE.badId);
      return;
    }
    try {
      this.found.set(await this.api.send('GET', API.lookup(this.id()), Lookup));
    } catch (e) {
      this.lookupError.set(e instanceof Error ? e.message : String(e));
    }
  }

  protected save(): Promise<void> {
    return this.notify.run('save-user', async () => {
      const s = this.app.state()!;
      const id = this.id();
      if (!validUserId(id)) throw new Error(PEOPLE.badId);
      const prev = s.users.find(u => u.id === id);
      if (!this.user && prev) throw new Error(PEOPLE.exists);
      const role = this.role();
      const wasOwner = !!prev?.owner;
      if (role === 'owner' && !wasOwner && !(await this.dialogs.ask({ title: PEOPLE.ownerTitle, text: PEOPLE.ownerText, okLabel: PEOPLE.ownerOk }))) return;
      if (id === s.me.id && wasOwner && role !== 'owner' && !(await this.dialogs.ask({ title: PEOPLE.selfTitle, text: PEOPLE.selfText, okLabel: PEOPLE.selfOk, danger: true }))) return;
      // A role that unlocks the guard asks first, in the server's own words. null: the owner said no.
      if (!(await this.api.withConfirm('PUT', API.user(id), Ok, userBody(prev, role, this.dm())))) return;
      this.notify.ok(PEOPLE.saved);
      this.ref.close(true);
      await this.app.reload();
    });
  }

  protected remove(): Promise<void> {
    const u = this.user;
    if (!u) return Promise.resolve();
    return this.notify.run('remove-user', () => removeUser(u, this.app, this.api, this.dialogs, this.notify, () => this.ref.close(true)));
  }
}

// From this dialog and from the list.
export async function removeUser(u: AppUser, app: AppStore, api: ApiClient, dialogs: Dialogs, notify: Notify, done?: () => void): Promise<void> {
  const self = u.id === app.state()!.me.id;
  const rooms = u.channels.map(id => `#${app.channelName(id)}`);
  if (!(await dialogs.ask({ title: PEOPLE.removeTitle, text: PEOPLE.removeText(u.name || u.id, rooms, u.owner, self), okLabel: PEOPLE.removeOk, danger: true }))) return;
  const r = await api.send('DELETE', API.user(u.id), UserDeleted);
  done?.();
  if (r.closedChannels?.length) notify.ok(PEOPLE.closedRooms(r.closedChannels.length));
  notify.ok(PEOPLE.removed);
  await app.reload();
}
