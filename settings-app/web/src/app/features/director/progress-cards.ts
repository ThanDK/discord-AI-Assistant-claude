import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { API, GameRepos, ProgressRooms, ProgressState } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { PROGRESS } from '../../core/i18n/director';
import { Notify } from '../../core/ui/notify';
import { Empty, Help } from '../../core/ui/pieces';
import { toggled } from './progress-rooms-draft';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Where the last round stands: the app builds the report from the bot's data files, so it knows.
@Component({
  selector: 'app-progress-state-card',
  imports: [Help],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <h2>{{ t.stateTitle }}</h2>
        <app-help #h />
        <span class="grow"></span>
        @if (s(); as s) { <span class="pill" [class]="s.state === 'built' ? 'on' : s.state === 'not-built' ? 'off' : 'mid'">{{ t.state[s.state] }}@if (s.round) { · {{ t.round(s.round) }} }</span> }
      </div>
      @if (h.open()) { <p class="help-text">{{ t.stateHelp }}</p> }
      @if (s(); as s) {
        @if (s.problems?.length) { <div class="notice warn">@for (p of s.problems; track p) { <div>{{ p }}</div> }</div> }
        <div class="grid cols-3">
          @if (s.worker) { <div><div class="hint">{{ t.workerLabel }}</div><div>{{ t.worker(s.worker) }}</div></div> }
          @if (s.today; as d) { <div><div class="hint">{{ t.todayLabel }}</div><div>{{ t.today(d.rounds, d.left) }}</div></div> }
          <div>
            <div class="hint">{{ t.pageLabel }}</div>
            @if (s.page) { <div class="mono" [title]="t.pageHint">{{ s.page }}</div> } @else { <div>{{ t.noPage }}</div> }
          </div>
        </div>
      } @else if (error(); as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
  `,
})
export class ProgressStateCard implements OnInit {
  private readonly api = inject(ApiClient);
  protected readonly t = PROGRESS;
  protected readonly s = signal<ProgressState | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.s.set(await this.api.send('GET', API.progressState, ProgressState));
    } catch (e) {
      this.error.set(message(e));
    }
  }
}

// The game's repositories in the workspace in use. The list itself is a setting in the card above.
@Component({
  selector: 'app-game-repos-card',
  imports: [Empty, Help, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head"><h2>{{ t.reposTitle }}</h2><app-help #h /></div>
      @if (h.open()) { <p class="help-text">{{ t.reposHelp }}</p> }
      @if (g(); as g) {
        <!-- Only while a repository is not there or failed: a public one needs no token. -->
        @if (g.token === false && needsToken(g)) { <div class="notice">{{ t.noGameToken }}</div> }
        @for (r of g.repos; track r.repo) {
          <div class="row">
            <div class="grow"><div class="mono">{{ r.repo }}</div>@if (r.error) { <div class="hint">{{ r.error }}</div> } @else if (r.commit) { <div class="hint mono">{{ r.folder }} · {{ r.commit }}</div> }@if (r.note) { <div class="hint">{{ r.note }}</div> }</div>
            <span class="pill" [class]="r.state === 'ready' && !r.error ? 'on' : r.state === 'missing' ? 'mid' : 'off'">{{ t.repoState[r.state] }}</span>
          </div>
        } @empty {
          <app-empty [title]="t.reposNone" [hint]="t.reposNoneHint" />
        }
        @if (g.repos.length) {
          <div class="card-foot"><span class="grow"></span><button matButton="filled" type="button" [disabled]="busy()" (click)="setup()">{{ t.reposSetup }}</button></div>
        }
      } @else if (error(); as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
  `,
})
export class GameReposCard implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = PROGRESS;
  protected readonly g = signal<GameRepos | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.g.set(await this.api.send('GET', API.gameRepos, GameRepos));
      this.error.set(null);
    } catch (e) {
      this.error.set(message(e));
    }
  }

  protected needsToken(g: GameRepos): boolean {
    return g.repos.some(r => r.state !== 'ready' || !!r.error);
  }

  protected async setup(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await this.api.send('POST', API.gameReposSetup, GameRepos, {});
      this.g.set(r);
      if (r.repos.every(x => x.state === 'ready' && !x.error)) this.notify.ok(PROGRESS.reposDone);
      else this.notify.error(new Error(PROGRESS.reposFailed));
    } catch (e) {
      this.notify.error(e);
      await this.load();
    } finally {
      this.busy.set(false);
    }
  }
}

// The rooms the app reads for every round, picked by name. A forum is one line: all its posts are read.
@Component({
  selector: 'app-progress-rooms-card',
  imports: [Empty, Help, MatButtonModule, MatCheckboxModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head"><h2>{{ t.roomsTitle }}</h2><app-help #h /></div>
      @if (h.open()) { <p class="help-text">{{ t.roomsHelp }}</p> }
      @if (rooms(); as list) {
        @if (list.length) {
          <div class="pick-rows">
            @for (r of list; track r.id) {
              <div>
                <mat-checkbox [checked]="picked().has(r.id)" (change)="toggle(r.id)">
                  {{ r.category ? r.category + ' / ' : '' }}{{ r.name }}@if (r.kind === 'forum') { · {{ t.forum }} }@if (r.listed) { · {{ r.told ? t.told : t.untold }} }
                </mat-checkbox>
              </div>
            }
          </div>
          <div class="card-foot"><span class="grow"></span><button matButton="filled" type="button" [disabled]="busy() || (!dirty() && !untold(list))" (click)="save()">{{ t.roomsSave }}</button></div>
        } @else {
          <app-empty [title]="t.roomsNone" [hint]="error() || t.roomsNoneHint" />
        }
      }
    </section>
  `,
})
export class ProgressRoomsCard implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = PROGRESS;
  protected readonly rooms = signal<ProgressRooms['rooms'] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  private take(r: ProgressRooms): void {
    this.rooms.set(r.rooms);
    this.error.set(r.error ?? null);
    this.picked.set(new Set(r.rooms.filter(x => x.listed).map(x => x.id)));
    this.dirty.set(false);
  }

  private async load(): Promise<void> {
    try {
      this.take(await this.api.send('GET', API.progressRooms, ProgressRooms));
    } catch (e) {
      this.rooms.set([]);
      this.error.set(message(e));
    }
  }

  // A listed room the app could not tell yet: saving again, with nothing changed, tries once more.
  protected untold(list: ProgressRooms['rooms']): boolean {
    return list.some(r => r.listed && !r.told);
  }

  protected toggle(id: string): void {
    this.picked.set(toggled(this.picked(), id));
    this.dirty.set(true);
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await this.api.withConfirm('PUT', API.progressRooms, ProgressRooms, { channels: [...this.picked()] });
      if (!r) return;
      this.take(r);
      const failed = (r.told ?? []).filter(x => !x.ok).length;
      if (failed) this.notify.error(new Error(PROGRESS.noticeFailed(failed)));
      else this.notify.ok(PROGRESS.roomsSaved);
    } catch (e) {
      this.notify.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}
