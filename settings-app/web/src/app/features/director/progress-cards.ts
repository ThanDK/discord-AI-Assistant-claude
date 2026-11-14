import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { RouterLink } from '@angular/router';
import { API, ProgressRooms } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { DIRECTOR, PROGRESS } from '../../core/i18n/director';
import { GROUP_TEXT } from '../../core/i18n/roles';
import { SettingsGroup } from '../../core/settings/settings-group';
import { SettingsStore } from '../../core/settings/settings.store';
import { optionsOf } from '../../core/settings/schema';
import { Notify } from '../../core/ui/notify';
import { Empty, Help } from '../../core/ui/pieces';
import { blocking, type ReadyLine } from './director-ready';
import { DirectorStore } from './director.store';
import { toggled } from './progress-rooms-draft';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const when = (iso: string | number | null | undefined) => {
  if (iso === null || iso === undefined) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
};
const groupNames = (ids: string[]) => PROGRESS.and(ids.map(g => GROUP_TEXT[g as keyof typeof GROUP_TEXT]?.label ?? g));

// Whether a round will work now: only what needs doing is a line, and none means ready. Who can run it and
// the advisor are said every time, since the owner asked about both (2026-11-14).
@Component({
  selector: 'app-progress-ready-card',
  imports: [Help, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <h2>{{ t.readyTitle }}</h2>
        <app-help #h />
        <span class="grow"></span>
        @if (loaded()) { <span class="pill" [class]="stops().length ? 'off' : lines().length ? 'mid' : 'on'">{{ stops().length ? t.readyTodo(stops().length) : lines().length ? t.readyWarn : DIRECTOR.statusReady }}</span> }
      </div>
      @if (h.open()) { <p class="help-text">{{ t.readyHelp }}</p> }
      @if (loaded()) {
        @for (l of lines(); track $index) {
          <div class="notice" [class.warn]="isStop(l)">{{ text(l) }}@if (l.id === 'who') { · <a routerLink="/roles">{{ t.toRoles }}</a> }</div>
        } @empty {
          <p>{{ t.readyAll }}</p>
        }
        <div class="grid cols-3">
          <div><div class="hint">{{ t.whoLabel }}</div><div>{{ who() }}</div></div>
          <div>
            <div class="hint">{{ t.advisorLabel }}</div>
            <div>{{ advisor().label }} · <a routerLink="/bot">{{ t.toBot }}</a></div>
            <div class="hint">{{ advisor().help }}@if (advisor().help) { · }{{ t.advisorUntried }}</div>
          </div>
          @if (store.state()?.today; as d) { <div><div class="hint">{{ t.todayLabel }}</div><div>{{ t.today(d.rounds, d.left) }}</div></div> }
        </div>
      }
    </section>
  `,
})
export class ProgressReadyCard {
  protected readonly store = inject(DirectorStore);
  private readonly settings = inject(SettingsStore);
  protected readonly t = PROGRESS;
  protected readonly DIRECTOR = DIRECTOR;
  protected readonly loaded = computed(() => !!this.store.state() || !!this.store.memory());
  protected readonly lines = this.store.ready;
  protected readonly stops = computed(() => this.lines().filter(blocking));
  protected readonly who = computed(() => this.store.state()?.setup?.who.order.join(', ') || this.t.whoNone);
  // The advisor's words are the setting's own (the schema's option), not a third wording of them.
  protected readonly advisor = computed(() => {
    this.settings.rev();
    const value = this.store.state()?.setup?.advisor ?? 'off';
    const leaf = this.settings.draft.leaf('bot.advisor');
    const o = leaf ? optionsOf(leaf).find(x => x.id === value) : undefined;
    return { label: o?.label ?? value, help: o?.help ?? '' };
  });
  protected isStop(l: ReadyLine): boolean { return blocking(l); }
  protected text(l: ReadyLine): string {
    const r = this.t.ready;
    switch (l.id) {
      case 'memory': return r.memory;
      case 'preparing': return r.preparing;
      case 'repos-missing': return r.reposMissing(l.repos.join(', '));
      case 'repos-failing': return r.reposFailing(l.repos.join(', '));
      case 'token': return r.token;
      case 'rooms-untold': return r.roomsUntold(l.n);
      case 'who': return r.who(l.role, groupNames(l.groups));
      case 'waiting': return l.expired ? r.expired(l.round) : r.waiting(l.round);
      case 'none-left': return r.noneLeft;
      case 'tools-ignored': return r.toolsIgnored;
    }
  }
}

// The memory repository's clone in the workspace in use, with the setting that names it. The steps show
// only until it is ready; then one small button prepares it again.
@Component({
  selector: 'app-memory-card',
  imports: [Help, MatButtonModule, RouterLink, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <h2>{{ t.memoryTitle }}</h2>
        <app-help #h [hidden]="!store.memory()" />
        <span class="grow"></span>
        @if (store.memory(); as m) { <span class="pill" [class]="m.ready ? 'on' : 'mid'">{{ m.ready ? t.statusReady : t.statusNot }}</span> }
      </div>
      <app-settings-group group="director" [only]="['director.memoryRepo']" [bare]="true" />
      @if (store.memory(); as m) {
        @if (h.open()) { <p class="help-text">{{ m.ready ? t.ready(m.dir ?? '') : m.cloned ? t.cloned : t.notCloned }}@if (m.safe) { · {{ t.safe }} }</p> }
        @if (!m.ready && m.cloned) { <div class="notice warn">{{ t.cloned }}</div> }
        @if (m.token === false) { <div class="notice warn">{{ t.noToken }}</div> }
        @if (!m.ready) {
          <ol class="steps">
            @for (step of t.steps(m.repo ?? ''); track step) {
              <li>{{ step }}@if ($index === 3) { <a routerLink="/permissions"> ({{ t.toPermissions }})</a> }</li>
            }
          </ol>
        }
        <div class="card-foot">
          <div class="grow"><div class="hint">{{ t.active }}</div><div class="mono" [title]="m.dir || ''">{{ m.workspace }}@if (!m.dir) { · {{ t.badDir }} }</div></div>
          @if (m.ready) { <button matButton type="button" [disabled]="busy()" (click)="setup()">{{ t.setup }}</button> }
          @else { <button matButton="filled" type="button" [disabled]="busy()" (click)="setup()">{{ t.setup }}</button> }
        </div>
      } @else if (store.errors().memory; as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
  `,
})
export class MemoryCard {
  protected readonly store = inject(DirectorStore);
  private readonly notify = inject(Notify);
  protected readonly t = DIRECTOR;
  protected readonly busy = signal(false);

  protected async setup(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await this.store.setupMemory();
      this.notify.ok(r.ready ? DIRECTOR.done : DIRECTOR.notDone);
    } catch (e) {
      this.notify.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}

// The game's repositories, with the setting that lists them: for each, whether the app could pull it,
// which version the bot reads, and what it copied for the bot and what it left out.
@Component({
  selector: 'app-game-repos-card',
  imports: [Empty, Help, MatButtonModule, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <h2>{{ t.reposTitle }}</h2><app-help #h />
        <span class="grow"></span>
        @if (store.repos()?.preparing) { <span class="pill mid">{{ t.preparing }}</span> }
      </div>
      @if (h.open()) { <p class="help-text">{{ t.reposHelp }}</p> }
      <app-settings-group group="director" [only]="['director.gameRepos']" [bare]="true" />
      <!-- What to do about a missing token is said once, in the readiness card; each repository's own reason stays here. -->
      @if (store.repos(); as g) {
        @for (r of g.repos; track r.repo) {
          <div class="row">
            <div class="grow">
              <div class="mono">{{ r.repo }}</div>
              @if (r.error) { <div class="hint">{{ r.error }}</div> }
              @if (g.prepared?.[r.folder]; as p) {
                <div class="hint mono">{{ r.folder }}@if (p.commit) { · {{ p.commit }} } · {{ t.pulledAt(when(p.at)) }}</div>
                <div class="hint">{{ t.copied(p.counts) }}</div>
                @if (p.skipped.length) {
                  <details><summary class="hint">{{ t.skipped(p.skipped.length) }}</summary>
                    @for (s of p.skipped; track s.path) { <div class="hint"><span class="mono">{{ s.path }}</span> · {{ s.why }}</div> }
                  </details>
                }
              } @else if (r.commit) { <div class="hint mono">{{ r.folder }} · {{ r.commit }}</div> }
              @if (r.note) { <div class="hint">{{ r.note }}</div> }
            </div>
            <span class="pill" [class]="r.state === 'ready' && !r.error ? 'on' : r.state === 'missing' && !r.error ? 'mid' : 'off'">{{ t.repoState[r.state] }}</span>
          </div>
        } @empty {
          <app-empty [title]="t.reposNone" [hint]="t.reposNoneHint" />
        }
        @if (g.repos.length) {
          <div class="card-foot">
            <span class="grow"></span>
            @if (needsWork()) { <button matButton="filled" type="button" [disabled]="busy() || !!g.preparing" (click)="setup()">{{ t.reposSetup }}</button> }
            @else { <button matButton type="button" [disabled]="busy() || !!g.preparing" (click)="setup()">{{ t.reposAgain }}</button> }
          </div>
        }
      } @else if (store.errors().repos; as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
  `,
})
export class GameReposCard {
  protected readonly store = inject(DirectorStore);
  private readonly notify = inject(Notify);
  protected readonly t = PROGRESS;
  protected readonly when = when;
  protected readonly busy = signal(false);
  protected readonly needsWork = computed(() => (this.store.repos()?.repos ?? []).some(r => r.state !== 'ready' || !!r.error));

  protected async setup(): Promise<void> {
    this.busy.set(true);
    try {
      await this.store.prepareRepos();
    } catch (e) {
      this.notify.error(e);
      await this.store.load();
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
  private readonly store = inject(DirectorStore);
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
      await this.store.load();
    } catch (e) {
      this.notify.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}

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
        @if (store.state(); as s) { <span class="pill" [class]="s.state === 'built' ? 'on' : s.state === 'not-built' ? 'off' : 'mid'">{{ t.state[s.state] }}@if (s.round) { · {{ t.round(s.round) }} }</span> }
      </div>
      @if (h.open()) { <p class="help-text">{{ t.stateHelp }}</p> }
      @if (store.state(); as s) {
        @if (s.problems?.length) { <div class="notice warn">@for (p of s.problems; track p) { <div>{{ p }}</div> }</div> }
        <div class="grid cols-3">
          @if (s.worker) { <div><div class="hint">{{ t.workerLabel }}</div><div>{{ t.worker(s.worker) }}</div></div> }
          @if (commits().length) { <div><div class="hint">{{ t.readCommit }}</div>@for (c of commits(); track c) { <div class="mono">{{ c }}</div> }</div> }
          <div>
            <div class="hint">{{ t.pageLabel }}</div>
            @if (s.page) { <div class="mono" [title]="t.pageHint">{{ s.page }}</div> } @else { <div>{{ t.noPage }}</div> }
          </div>
        </div>
      } @else if (store.errors().state; as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
  `,
})
export class ProgressStateCard {
  protected readonly store = inject(DirectorStore);
  protected readonly t = PROGRESS;
  protected readonly commits = computed(() => Object.entries(this.store.state()?.setup?.commits ?? {}).map(([folder, c]) => `${folder} · ${c}`));
}
