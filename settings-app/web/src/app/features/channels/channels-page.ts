import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { API, RoomClosed } from '../../../../../lib/contract/app';
import type { AppChannel } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { slashChecks } from '../../core/i18n/checks';
import { ROOMS } from '../../core/i18n/rooms';
import { SettingsStore } from '../../core/settings/settings.store';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Empty, Help, Icon } from '../../core/ui/pieces';
import { RoomDialog, removeRoom } from './room-dialog';
import { listedRooms, otherRooms } from './room-view';
import { ServersCard } from './servers-card';

@Component({
  selector: 'app-channels-page',
  styleUrl: './channels-page.scss',
  imports: [Empty, Help, Icon, MatButtonModule, ServersCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (s().channelError; as e) { <div class="notice danger">{{ t.readFailed(e) }}</div> }
    <app-servers-card />
    @for (c of slash(); track c.text) {
      <div class="notice" [class]="c.kind">
        <div class="grow">
          <div class="text-row">{{ c.text }}<app-help #h [hidden]="!c.more" /></div>
          @if (h.open()) { <span class="hint">{{ c.more }}</span> }
        </div>
      </div>
    }

    <section class="card">
      <div class="card-head"><h2>{{ t.listTitle }}</h2><span class="badge">{{ listed().length }}</span><app-help #h /></div>
      @if (h.open()) { <p class="help-text">{{ t.listLead }}</p> }
      @for (r of listed(); track r.c.id) {
        <div class="row">
          <div class="main-text">
            <div class="title" [title]="r.c.id">{{ r.title }}</div>
            <div class="sub">@if (r.server) { {{ r.server }} · }{{ t.who(r.who) }} · {{ r.state }}</div>
          </div>
          <div class="tags">
            @if (r.kind) { <span class="badge">{{ r.kind }}</span> }
            @if (r.unreadable) { <span class="badge warn" [title]="t.unreadableHelp">{{ t.unreadable }}</span> }
            @if (r.open) { <span class="badge dev">{{ r.left }}</span> } @else { <span class="badge">{{ r.c.draining ? t.closing : t.closed }}</span> }
            @if (!r.c.allowFrom.length) { <span class="badge warn">{{ t.all }}</span> }
          </div>
          <div class="btn-row">
            @if (r.open) { <button matButton="filled" type="button" (click)="close(r.c.id)">{{ t.closeNow }}</button> }
            @if (r.removable) { <button matButton class="danger" type="button" (click)="remove(r.c.id)">{{ t.remove }}</button> }
            @if (r.editable) { <button type="button" class="icon-action" [title]="t.edit" [attr.aria-label]="t.edit + ' ' + r.c.name" (click)="open(r.c)"><app-icon name="edit" /></button> }
          </div>
        </div>
      } @empty {
        <app-empty [title]="t.none" [hint]="t.noneHint" />
      }
    </section>

    <section class="card">
      <details [open]="!listed().length && otherCount() > 0">
        <summary><b>{{ t.othersTitle }}</b> <span class="badge">{{ otherCount() }}</span></summary>
        @for (g of others(); track g.category) {
          <h3>{{ g.category }}</h3>
          @for (c of g.rooms; track c.id) {
            <div class="row">
              <div class="main-text"><div class="title">#{{ c.name }}</div></div>
              <div class="tags">
                @if (c.kind === 'forum') { <span class="badge">{{ t.kindForum }}</span> }
                @if (c.kind === 'voice') { <span class="badge">{{ t.kindVoice }}</span> }
                @if (c.readable === false) { <span class="badge warn" [title]="t.unreadableHelp">{{ t.unreadable }}</span> }
              </div>
              <button matButton="outlined" type="button" (click)="open(c)">{{ t.addRoom }}</button>
            </div>
          }
        }
        @if (!s().channels.length && !s().channelError) { <app-empty [title]="t.noRooms" [hint]="t.noRoomsHint" /> }
      </details>
    </section>

    <section class="card">
      <details>
        <summary><b>{{ t.commandsTitle }}</b></summary>
        <p class="hint">{{ t.commandsLead }}</p>
        <dl class="cmd-list">
          @for (c of commands(); track c.name) { <dt class="mono">{{ c.name }}</dt><dd>{{ c.what }}</dd> }
        </dl>
        @for (n of t.commandsNotes; track n) { <p class="hint">{{ n }}</p> }
      </details>
    </section>
  `,
})
export class ChannelsPage {
  // From the address: ?edit=<id>, for the overview's buttons.
  readonly edit = input<string | undefined>();

  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly dialogs = inject(Dialogs);
  private readonly notify = inject(Notify);
  private readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);
  protected readonly t = ROOMS;
  protected readonly s = computed(() => this.app.state()!);
  protected readonly slash = computed(() => slashChecks(this.s().slash, this.app.now()));
  protected readonly commands = computed(() => {
    this.settings.rev();
    return ROOMS.commands(this.settings.draft.value('listen.defaultMinutes'));
  });
  protected readonly listed = computed(() => listedRooms(this.s().channels, this.app.now(), id => this.app.nameOf(id), this.s().servers));
  protected readonly otherCount = computed(() => this.s().channels.filter(c => !c.enabled).length);
  protected readonly others = computed(() => otherRooms(this.s().channels, this.s().servers));

  constructor() {
    effect(() => {
      const id = this.edit();
      if (!id) return;
      untracked(() => {
        const c = this.s().channels.find(x => x.id === id);
        if (c) this.open(c);
        void this.router.navigate([], { queryParams: { edit: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });
    });
  }

  protected open(room: AppChannel): void {
    this.dialog.open(RoomDialog, { data: room, width: 'min(92vw, 560px)' });
  }

  protected remove(id: string): Promise<void> {
    return this.notify.run('remove-room', () => removeRoom(id, this.app, this.api, this.dialogs, this.notify));
  }

  // For when /off cannot arrive: the connection for commands is down, or nobody is in the room.
  protected close(id: string): Promise<void> {
    return this.notify.run('close-room', async () => {
      const r = await this.api.send('DELETE', API.channelOpen(id), RoomClosed);
      this.notify.ok(ROOMS.closedNow(!!r.posted));
      await this.app.reload();
    });
  }
}
