import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { API, Servers } from '../../../../../lib/contract/app';
import type { ServerRow } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { ROOMS } from '../../core/i18n/rooms';
import { AppStore } from '../../core/state/app.store';
import { Notify } from '../../core/ui/notify';
import { Avatar, Empty, Help } from '../../core/ui/pieces';
import { sameSet, serverNote, serversNeedLook } from './room-view';

// The Discord servers the bot works in (docs/ADR-019): the ones Discord says it is in, ticked or not. Until
// 2026-11-15 the app knew one server, typed by hand into a file, and no page could change it. The list here is
// asked of Discord when the card opens; the rooms below come with the app's state and are read again after a save.
@Component({
  selector: 'app-servers-card',
  imports: [Avatar, Empty, Help, MatButtonModule, MatCheckboxModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <details [open]="needLook()">
        <summary><b>{{ t.serversTitle }}</b> <span class="badge" [class.warn]="!chosenNames()">{{ chosenNames() || t.serversNoneChosen }}</span></summary>
        <div class="text-row"><span class="hint grow">{{ invite() ? t.inviteHint : '' }}</span><app-help #h /></div>
        @if (h.open()) { <p class="help-text">{{ t.serversHelp }}</p> }
        @if (error(); as e) { <div class="notice warn">{{ t.serversError(e) }}</div> }
        <div class="pick-rows">
          @for (s of rows(); track s.id) {
            <div>
              <mat-checkbox [checked]="picked().has(s.id)" [disabled]="busy() || (s.present !== true && !picked().has(s.id))" (change)="toggle(s.id)">
                <span class="input-row"><app-avatar [url]="s.icon" [name]="s.name" />{{ s.name }}</span>
              </mat-checkbox>
              @if (note(s); as n) { <div class="hint" data-server-note>{{ n }}</div> }
            </div>
          } @empty {
            @if (!error()) { <app-empty [title]="t.serversNone" [hint]="t.serversNoneHint" /> }
          }
        </div>
        <div class="card-foot">
          @if (invite(); as url) { <a matButton="outlined" [href]="url" target="_blank" rel="noopener noreferrer">{{ t.invite }}</a> }
          <button matButton type="button" [disabled]="busy()" (click)="load()">{{ t.recheck }}</button>
          <span class="grow"></span>
          <button matButton="filled" type="button" [disabled]="busy() || !dirty()" (click)="save()">{{ t.serversSave }}</button>
        </div>
      </details>
    </section>
  `,
})
export class ServersCard implements OnInit {
  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = ROOMS;
  // What Discord said when this card last asked; until then, what came with the app's state.
  private readonly asked = signal<ServerRow[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly invite = signal<string | null>(null);
  protected readonly busy = signal(false);
  private readonly draft = signal<ReadonlySet<string> | null>(null);
  private readonly fromState = computed(() => this.app.state()?.servers ?? []);
  // Why a server's rooms could not be read comes with the app's state, where the rooms are read.
  protected readonly rows = computed<ServerRow[]>(() => (this.asked() ?? this.fromState()).map(s => ({ ...s, error: this.fromState().find(x => x.id === s.id)?.error ?? null })));
  private readonly saved = computed<ReadonlySet<string>>(() => new Set(this.rows().filter(s => s.selected).map(s => s.id)));
  protected readonly picked = computed(() => this.draft() ?? this.saved());
  protected readonly dirty = computed(() => !sameSet(this.picked(), this.saved()));
  protected readonly needLook = computed(() => serversNeedLook(this.rows()) || !!this.error());
  protected readonly chosenNames = computed(() => this.rows().filter(s => s.selected).map(s => s.name).join(', '));

  ngOnInit(): void {
    void this.load();
  }

  protected note(s: ServerRow): string {
    return serverNote(s, this.picked().has(s.id));
  }

  protected toggle(id: string): void {
    const next = new Set(this.picked());
    if (!next.delete(id)) next.add(id);
    this.draft.set(next);
  }

  private take(r: Servers): void {
    this.asked.set(r.servers);
    this.error.set(r.error ?? null);
    if (r.invite) this.invite.set(r.invite);
    this.draft.set(null);
  }

  protected async load(): Promise<void> {
    this.busy.set(true);
    try {
      this.take(await this.api.send('GET', API.servers, Servers));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected save(): Promise<void> {
    return this.notify.run('save-servers', async () => {
      this.busy.set(true);
      try {
        const r = await this.api.withConfirm('PUT', API.servers, Servers, { servers: [...this.picked()] });
        if (!r) return;
        this.take(r);
        this.notify.ok(ROOMS.serversSaved);
        // The rooms of the chosen servers come with the app's state.
        await this.app.reload();
      } finally {
        this.busy.set(false);
      }
    });
  }
}
