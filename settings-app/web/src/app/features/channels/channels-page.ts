import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { API, RoomClosed } from '../../../../../lib/contract/app';
import type { AppChannel } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { slashChecks } from '../../core/i18n/checks';
import { ROOMS, clock, timeLeft } from '../../core/i18n/text';
import { SettingsStore } from '../../core/settings/settings.store';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Help, Icon } from '../../core/ui/pieces';
import { RoomDialog, removeRoom } from './room-dialog';

@Component({
  selector: 'app-channels-page',
  imports: [Help, Icon, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (s().channelError; as e) { <div class="notice danger">{{ t.readFailed(e) }}</div> }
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
            <div class="title">{{ r.c.missing ? r.c.id : '#' + r.c.name }}</div>
            <div class="sub">{{ t.who(r.who) }}</div>
            <div class="sub">{{ r.state }}</div>
          </div>
          <div class="tags">
            @if (r.open) { <span class="badge dev">{{ r.left }}</span> } @else { <span class="badge">{{ r.c.draining ? t.closing : t.closed }}</span> }
            @if (!r.c.allowFrom.length) { <span class="badge warn">{{ t.all }}</span> }
          </div>
          <div class="btn-row">
            @if (r.open) { <button matButton="filled" type="button" (click)="close(r.c.id)">{{ t.closeNow }}</button> }
            @if (r.c.missing) {
              <button matButton class="danger" type="button" (click)="remove(r.c.id)">{{ t.remove }}</button>
            } @else {
              <button type="button" class="icon-action" [title]="t.edit" [attr.aria-label]="t.edit + ' ' + r.c.name" (click)="open(r.c)"><app-icon name="edit" /></button>
            }
          </div>
        </div>
      } @empty {
        <div class="empty">{{ t.none }}</div>
      }
    </section>

    <section class="card">
      <details [open]="!listed().length">
        <summary><b>{{ t.othersTitle }}</b> <span class="badge">{{ otherCount() }}</span></summary>
        @for (g of others(); track g.category) {
          <h3>{{ g.category }}</h3>
          @for (c of g.rooms; track c.id) {
            <div class="row">
              <div class="main-text"><div class="title">#{{ c.name }}</div></div>
              <button matButton="outlined" type="button" (click)="open(c)">{{ t.addRoom }}</button>
            </div>
          }
        }
        @if (!s().channels.length && !s().channelError) { <div class="empty">{{ t.noRooms }}</div> }
      </details>
    </section>

    <section class="card">
      <details>
        <summary><b>{{ t.commandsTitle }}</b></summary>
        <p class="hint">{{ t.commandsLead }}</p>
        @for (c of commands(); track c.name) {
          <div class="row"><b class="mono">{{ c.name }}</b><span class="main-text hint">{{ c.what }}</span></div>
        }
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
  protected readonly listed = computed(() => {
    const now = this.app.now();
    return this.s().channels.filter(c => c.enabled).map(c => {
      const open = !!c.openUntil && c.openUntil > now;
      return {
        c, open,
        who: c.allowFrom.length ? c.allowFrom.map(id => this.app.nameOf(id)).join(', ') : ROOMS.everyone,
        left: open ? timeLeft(c.openUntil!, now) : '',
        state: c.missing ? ROOMS.gone : open ? ROOMS.openState(clock(c.openUntil!), c.openBy ? this.app.nameOf(c.openBy) : '') : c.draining ? ROOMS.draining : ROOMS.closedState,
      };
    });
  });
  protected readonly otherCount = computed(() => this.s().channels.filter(c => !c.enabled).length);
  protected readonly others = computed(() => {
    const groups = new Map<string, AppChannel[]>();
    for (const c of this.s().channels.filter(x => !x.enabled)) {
      const key = c.category || ROOMS.noCategory;
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    return [...groups].map(([category, rooms]) => ({ category, rooms }));
  });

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
