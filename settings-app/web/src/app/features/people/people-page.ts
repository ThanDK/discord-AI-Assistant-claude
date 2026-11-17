import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { API, Approved, Ok } from '../../../../../lib/contract/app';
import type { AppUser } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { PEOPLE } from '../../core/i18n/people';
import { SettingsGroup } from '../../core/settings/settings-group';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Avatar, Empty, Help, Icon } from '../../core/ui/pieces';
import { roleCommandsBody, sortUsers } from './people-draft';
import { UserDialog, removeUser } from './user-dialog';

@Component({
  selector: 'app-people-page',
  imports: [Avatar, Empty, Help, Icon, MatButtonModule, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = s();
    @if (state.pending.length) {
      <section class="card">
        <div class="card-head"><h2>{{ t.pendingTitle }}</h2><span class="badge warn">{{ state.pending.length }}</span><app-help #h /></div>
        @if (h.open()) { <p class="help-text">{{ t.pendingLead }}</p> }
        @for (p of state.pending; track p.code) {
          <div class="row">
            <app-avatar [url]="p.avatar" [name]="p.name" />
            <div class="main-text"><div class="title">{{ p.name || t.noName }}</div><div class="sub mono">{{ t.codeLine(p.senderId, p.code, p.ageMin) }}</div></div>
            <div class="btn-row">
              <button matButton class="danger" type="button" (click)="deny(p.code)">{{ t.deny }}</button>
              <button matButton="filled" type="button" (click)="approve(p.code)">{{ t.approve }}</button>
            </div>
          </div>
        }
      </section>
    }
    <section class="card">
      <div class="card-head">
        <h2>{{ t.users }}</h2><span class="badge">{{ users().length }}</span><span class="grow"></span>
        <button matButton="filled" type="button" (click)="open(null)">{{ t.add }}</button>
      </div>
      @for (u of users(); track u.id) {
        <div class="row">
          <app-avatar [url]="u.avatar" [name]="u.name" />
          <div class="main-text">
            <div class="title">{{ u.name || t.noName }} @if (u.id === state.me.id) { <span class="badge">{{ t.you }}</span> }</div>
            <!-- The Discord id is for the rare look-up: it shows on hover, and alone only when there is no handle. -->
            <div class="sub" [title]="u.id">@if (u.username) { {{ t.atHandle(u.username) }} } @else { <span class="mono">{{ u.id }}</span> }</div>
            <!-- ADR-020 C2: a list of the person's own wins over their role, so it shows, with the way back. A phone
                 has no hover: what the labels stand for opens under them. [] is a list too: nothing may be asked. -->
            @if (u.commands || u.topics.length) {
              <details class="sub">
                <summary>@if (u.commands) { <span class="badge warn">{{ t.ownCommands }}</span> } @if (u.topics.length) { <span class="badge">{{ t.topics(u.topics.length) }}</span> }</summary>
                @if (u.commands; as c) {
                  <div class="btn-row"><span class="grow">{{ t.ownCommandsLine(c.length ? c.join(', ') : t.ownNone) }}</span><button matButton="outlined" type="button" (click)="useRole(u)">{{ t.useRole }}</button></div>
                }
                @if (u.topics.length) { <div>{{ t.topicsLine(u.topics.join(', ')) }}</div> }
              </details>
            }
          </div>
          <div class="tags">
            @if (u.unset) { <span class="badge warn">{{ t.unset }}</span> } @else { <span class="badge" [class]="u.role">{{ t.roles[u.role] ?? u.role }}</span> }
            @if (u.dm && !u.owner) { <span class="badge warn">{{ t.canApprove }}</span> }
            @if (!u.dm) { <span class="badge danger">{{ t.dmOff }}</span> }
            @if (u.channels.length) { <span class="badge">{{ t.rooms(u.channels.length) }}</span> }
          </div>
          <div class="actions">
            <button type="button" class="icon-action" [title]="t.edit" [attr.aria-label]="t.edit + ' ' + (u.name || u.id)" (click)="open(u)"><app-icon name="edit" /></button>
            <button type="button" class="icon-action danger" [title]="t.remove" [attr.aria-label]="t.remove + ' ' + (u.name || u.id)" (click)="remove(u)"><app-icon name="trash" /></button>
          </div>
        </div>
      } @empty {
        <app-empty [title]="t.none" [hint]="t.noneHint" />
      }
    </section>
    <app-settings-group group="access" />
  `,
})
export class PeoplePage {
  // From the address: ?edit=<id>, for the overview's buttons.
  readonly edit = input<string | undefined>();

  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly dialogs = inject(Dialogs);
  private readonly notify = inject(Notify);
  private readonly router = inject(Router);
  protected readonly t = PEOPLE;
  protected readonly s = computed(() => this.app.state()!);
  protected readonly users = computed(() => sortUsers(this.s().users));

  constructor() {
    effect(() => {
      const id = this.edit();
      if (!id) return;
      untracked(() => {
        const u = this.s().users.find(x => x.id === id);
        if (u) this.open(u);
        void this.router.navigate([], { queryParams: { edit: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });
    });
  }

  protected open(user: AppUser | null): void {
    this.dialog.open(UserDialog, { data: user, width: 'min(92vw, 520px)' });
  }

  protected remove(u: AppUser): Promise<void> {
    return this.notify.run('remove-user', () => removeUser(u, this.app, this.api, this.dialogs, this.notify));
  }

  // Back to the role's commands, asked first. The save goes through the same route as the person dialog.
  protected useRole(u: AppUser): Promise<void> {
    return this.notify.run('use-role', async () => {
      if (!(await this.dialogs.ask({ title: PEOPLE.useRoleTitle, text: PEOPLE.useRoleText(u.name || u.id, PEOPLE.roles[u.role] ?? u.role), okLabel: PEOPLE.useRole }))) return;
      if (!(await this.api.withConfirm('PUT', API.user(u.id), Ok, roleCommandsBody(u)))) return;
      this.notify.ok(PEOPLE.useRoleDone);
      await this.app.reload();
    });
  }

  // The server writes this text from the real state: who it is, and that the DM allowlist gets the
  // Allow/Deny buttons for the bot's tools when the approval mode asks.
  protected approve(code: string): Promise<void> {
    return this.notify.run('approve', async () => {
      const s = this.s();
      const c = s.pending.find(p => p.code === code)?.confirm ?? PEOPLE.approveFallback(code);
      if (!(await this.dialogs.ask({ title: c.title, text: PEOPLE.approveText(c.text, code), okLabel: PEOPLE.approve, danger: c.danger }))) return;
      // A role that unlocks the guard asks once more, in the server's own words. null: the owner said no.
      const r = await this.api.withConfirm('POST', API.approve(code), Approved, { role: 'viewer' });
      if (!r) return;
      // "Within seconds" only for a bot known to run. While the app is still checking, "when the bot is online" is
      // true either way (core/state/bot-status.ts).
      this.notify.ok(r.owner ? PEOPLE.approvedOwner : s.status.running === true ? PEOPLE.approvedOn : PEOPLE.approvedOff);
      await this.app.reload();
    });
  }

  protected deny(code: string): Promise<void> {
    return this.notify.run('deny', async () => {
      await this.api.send('POST', API.deny(code), Ok, {});
      this.notify.ok(PEOPLE.denied);
      await this.app.reload();
    });
  }
}
