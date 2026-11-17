import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { RouterLink } from '@angular/router';
import { API, ProgressRooms, RulesAdded, wantsNotice, type Memory } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { DIRECTOR, PROGRESS } from '../../core/i18n/director';
import { GROUP_TEXT } from '../../core/i18n/roles';
import { SHELL } from '../../core/i18n/text';
import { SettingsGroup } from '../../core/settings/settings-group';
import { Notify } from '../../core/ui/notify';
import { Empty, Help } from '../../core/ui/pieces';
import { blocking, countSkipped, type Left, type ReadyLine, type Skip } from './director-ready';
import { DirectorStore } from './director.store';
import { roomGroups, toggled, type ForumChoice } from './progress-rooms-draft';
import { ForumPicker } from './forum-picker';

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
  imports: [Help, MatButtonModule, NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <h2>{{ t.readyTitle }}</h2>
        <app-help #h />
        <span class="grow"></span>
        <!-- No verdict while the app is still checking the bot: a restart it may owe changes both the count and "ready". -->
        @if (loaded() && !store.checking()) { <span class="pill" [class]="stops().length ? 'off' : lines().length ? 'mid' : 'on'">{{ stops().length ? t.readyTodo(stops().length) : lines().length ? t.readyWarn : DIRECTOR.statusReady }}</span> }
      </div>
      @if (h.open()) { <p class="help-text">{{ t.readyHelp }}</p> }
      @if (loaded()) {
        <!-- One line of the card. On a phone the card was most of four screens before the rooms could be reached
             (the audit of 2026-11-15, E8): there the first line shows and the others fold under "N more". -->
        <ng-template #reason let-l>
            <div class="notice" [class.warn]="isStop(l)">{{ text(l) }}@if (l.id === 'who') { · <a routerLink="/roles">{{ t.toRoles }}</a> }@if (l.id === 'rules-missing') { <button matButton type="button" [disabled]="adding()" (click)="addRules()">{{ t.addRules }}</button> · <a routerLink="/permissions">{{ DIRECTOR.toPermissions }}</a> }</div>
        </ng-template>
        @if (lines().length) {
          <ng-container [ngTemplateOutlet]="reason" [ngTemplateOutletContext]="{ $implicit: lines()[0] }" />
          @if (lines().length > 1) {
            <details class="more-reasons" [open]="!narrow">
              <summary>{{ t.readyMore(lines().length - 1) }}</summary>
              @for (l of lines().slice(1); track $index) { <ng-container [ngTemplateOutlet]="reason" [ngTemplateOutletContext]="{ $implicit: l }" /> }
            </details>
          }
        } @else if (store.checking()) {
          <p class="hint">{{ loading }}</p>
        } @else {
          <p>{{ t.readyAll }}</p>
        }
        <div class="grid cols-3">
          <div><div class="hint">{{ t.whoLabel }}</div><div>{{ who() }}</div></div>
          @if (store.state()?.today; as d) { <div><div class="hint">{{ t.todayLabel }}</div><div>{{ t.today(d.rounds, d.left) }}</div></div> }
        </div>
      }
    </section>
  `,
})
export class ProgressReadyCard {
  // A phone's width, as the styles take it (src/styles: 760px): there the lines after the first start folded.
  protected readonly narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches;
  protected readonly store = inject(DirectorStore);
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly adding = signal(false);

  // The rules a round needs, in one press with a confirmation (ADR-018 case 14).
  protected async addRules(): Promise<void> {
    this.adding.set(true);
    try {
      const r = await this.api.withConfirm('POST', API.progressRules, RulesAdded, {});
      if (!r) return;
      this.notify.ok(PROGRESS.rulesAdded);
      await this.store.load();
    } catch (e) {
      this.notify.error(e);
    } finally {
      this.adding.set(false);
    }
  }
  protected readonly t = PROGRESS;
  protected readonly DIRECTOR = DIRECTOR;
  protected readonly loading = SHELL.loading;
  protected readonly loaded = computed(() => !!this.store.state() || !!this.store.memory());
  protected readonly lines = this.store.ready;
  protected readonly stops = computed(() => this.lines().filter(blocking));
  protected readonly who = computed(() => this.store.state()?.setup?.who.order.join(', ') || this.t.whoNone);
  protected isStop(l: ReadyLine): boolean { return blocking(l); }
  protected text(l: ReadyLine): string {
    const r = this.t.ready;
    switch (l.id) {
      case 'memory': return r.memory;
      case 'memory-token': return r.memoryToken;
      case 'memory-remote': return r.memoryRemote(l.state);
      case 'rules-missing': return r.rulesMissing(l.rules.length);
      case 'restart': return r.restart;
      case 'rooms-failing': return r.roomsFailing(l.n);
      case 'preparing': return r.preparing;
      case 'repos-missing': return r.reposMissing(l.repos.join(', '));
      case 'repos-failing': return r.reposFailing(l.repos.join(', '));
      case 'token': return l.refused ? r.tokenRefused : r.token;
      case 'rooms-untold': return r.roomsUntold(l.n);
      case 'who': return r.who(l.role, groupNames(l.groups));
      case 'waiting': return l.expired ? r.expired(l.round) : r.waiting(l.round);
      case 'unfinished': return r.unfinished(l.round, l.committed);
      case 'none-left': return r.noneLeft;
      case 'tools-ignored': return r.toolsIgnored;
      case 'model-capped': return r.modelCapped(l.asked, l.runs);
    }
  }
}

// The memory repository's clone in the workspace in use, with the setting that names it. All five steps show
// until the clone is set up; after that, the ones that are still to do (the rules of step 4, the restart of
// step 5) stay, each under its own number, with what GitHub answered at the last set-up. The pill says ready
// only when none is left: it is drawn from the same lines as the readiness card (director-ready.ts
// memoryNeeds; the use audit of 2026-11-14, finding 2: the two last steps went away when step 3 succeeded).
@Component({
  selector: 'app-memory-card',
  imports: [Help, MatButtonModule, RouterLink, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <h2>{{ t.memoryTitle }}</h2>
        <app-help #h [hidden]="!store.memory() || unknown()" />
        <span class="grow"></span>
        @if (store.memory(); as m) { @if (!unknown()) { <span class="pill" [class]="done(m) ? 'on' : 'mid'">{{ done(m) ? t.statusReady : m.ready ? t.statusPartly : t.statusNot }}</span> } }
      </div>
      <app-settings-group group="director" [only]="['director.memoryRepo']" [bare]="true" />
      @if (store.memory(); as m) {
        @if (h.open() && !unknown()) { <p class="help-text">{{ done(m) ? t.ready(m.dir ?? '') : m.ready ? t.readyPartly(m.dir ?? '') : m.cloned ? t.cloned : t.notCloned }}@if (m.safe) { · {{ t.safe }} }</p> }
        @if (!m.ready && m.cloned) { <div class="notice warn">{{ t.cloned }}</div> }
        @if (m.token === false) { <div class="notice warn">{{ t.noToken }}</div> }
        @if (remote(); as r) { <div class="notice warn">{{ t.remote(r.state, r.error, when(r.at)) }}</div> }
        @if (steps(m); as list) {
          @if (list.length) {
            <ol class="steps">
              @for (step of list; track step.n) {
                <li [value]="step.n">{{ step.text }}@if (step.n === 4) { <a routerLink="/permissions"> ({{ t.toPermissions }})</a> }</li>
              }
            </ol>
          }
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
  protected readonly when = when;
  protected readonly busy = signal(false);
  // What GitHub said of the repository at the last set-up, when it was not "fine".
  protected readonly remote = computed(() => { const l = this.store.memoryNeeds().find(x => x.id === 'memory-remote'); return l?.id === 'memory-remote' ? l : null; });

  // Ready only with nothing left to do: the clone set up, and no line of the readiness card about the memory.
  protected done(m: Memory): boolean { return !!m.ready && !this.store.memoryNeeds().length; }
  // "Ready" is the one verdict of this card the bot can change: while the app is still checking it, a restart it
  // may owe (step 5) is not known. The pill and the help's sentence then wait, and never say "not complete" either.
  // "Not ready" and "not complete" stand whatever the bot does, and show at once.
  protected readonly unknown = computed(() => { const m = this.store.memory(); return !!m && this.store.checking() && this.done(m); });
  // The steps still to do, each with its own number: all five until the clone is set up, then the two that
  // set-up cannot do (the rules, the restart), each only while it is owed.
  protected steps(m: Memory): { n: number; text: string }[] {
    if (!m.ready) return DIRECTOR.steps(m.repo ?? '').map((text, i) => ({ n: i + 1, text }));
    const out: { n: number; text: string }[] = [];
    for (const l of this.store.memoryNeeds()) {
      if (l.id === 'rules-missing') out.push({ n: 4, text: DIRECTOR.stepRules(l.rules.join(', ')) });
      if (l.id === 'restart') out.push({ n: 5, text: DIRECTOR.stepRestart });
    }
    return out;
  }

  protected async setup(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await this.store.setupMemory();
      // What GitHub answered is the result of the press: a repository that is empty or refuses the token is
      // said here, not "prepared".
      if (r.ready && r.remote && r.remote.state !== 'ok') this.notify.error(new Error(DIRECTOR.remote(r.remote.state, r.remote.error ?? null, when(r.remote.at))));
      // Another repository was named: the clone of the old one was moved, not deleted (ADR-018 D6).
      else if (r.moved) this.notify.ok(DIRECTOR.movedOld(r.moved));
      else this.notify.ok(r.ready ? DIRECTOR.done : DIRECTOR.notDone);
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
                  <details><summary class="hint">{{ t.skipped(p.left ?? counted(p.skipped)) }}</summary>
                    @for (s of p.skipped; track s.path) { <div class="hint"><span class="mono">{{ s.path }}</span> · {{ s.why }}</div> }
                    @if (total(p) > p.skipped.length) { <div class="hint">{{ t.skippedMore(total(p) - p.skipped.length) }}</div> }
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
  // How many files the copy left out: the app's own count, by kind. The list beside it is only the first of them.
  protected counted(list: Skip[]): Left { return countSkipped(list); }
  protected total(p: { left?: Left; skipped: Skip[] }): number { const n = p.left ?? countSkipped(p.skipped); return n.doc + n.data + n.asset; }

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

// The rooms the app reads for every round, picked by name. Under a picked room: whether it is told (ADR-018 D5),
// and for a forum which of its posts are read (D4). A room the bot cannot read says so (D7).
@Component({
  selector: 'app-progress-rooms-card',
  imports: [Empty, ForumPicker, Help, MatButtonModule, MatCheckboxModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head"><h2>{{ t.roomsTitle }}</h2><app-help #h /></div>
      @if (h.open()) { <p class="help-text">{{ t.roomsHelp }}</p> }
      @if (rooms(); as list) {
        <!-- Discord could not be asked: said above the list, so listed rooms are not left as bare numbers with no reason (audit A2). -->
        @if (list.length && error(); as e) { <div class="notice warn">{{ t.roomsError(e) }}</div> }
        @if (list.length) {
          @for (g of groups(); track g.id) {
          @if (g.title) { <h3>{{ g.title }}</h3> }
          @if (g.error; as e) { <div class="notice warn">{{ t.serverUnread(e) }}</div> }
          <div class="pick-rows">
            @for (r of g.rooms; track r.id) {
              <div>
                <mat-checkbox [checked]="picked().has(r.id)" (change)="toggle(r.id)">
                  @if (lost(r)) { {{ t.roomLost(r.id) }} } @else { {{ r.category ? r.category + ' / ' : '' }}{{ r.name }}@if (r.kind === 'forum') { · {{ t.forum }} }@if (r.listed) { · {{ r.silent ? t.silent : r.told ? t.told : t.untold }} }@if (r.reading; as rd) { @if (!rd.error) { · {{ t.roomRead(when(rd.at), rd.messages) }} } } }
                </mat-checkbox>
                <!-- Only what is wrong with a room has a line of its own: why it could not be told, or read. -->
                @if (lost(r)) { <div class="hint" data-reason>{{ r.state === 'unknown' ? t.roomStateUnknown : t.roomStateGone }}</div> }
                @if (r.readable === false) { <div class="hint" data-reason>{{ t.roomUnreadable }}</div> }
                @if (picked().has(r.id) && !lost(r)) {
                  <div class="hint">
                    <mat-checkbox [checked]="tells(r)" (change)="setNotice(r.id, $event.checked)">{{ r.kind === 'forum' ? t.noticeHereForum : t.noticeHere }}</mat-checkbox>
                    @if (r.kind === 'forum') {
                      · {{ t.forumNow(forums()[r.id]?.mode ?? 'all', forumSize(r.id)) }}
                      <button matButton type="button" (click)="toggleOpen(r.id)">{{ open().has(r.id) ? t.closePosts : t.pickPosts }}</button>
                    }
                  </div>
                  @if (r.kind === 'forum' && open().has(r.id)) {
                    <div class="hint"><app-forum-picker [forum]="r.id" [choice]="forums()[r.id]" (changed)="setForum(r.id, $event)" /></div>
                  }
                }
                @if (r.notice; as n) { <div class="hint" data-reason>{{ t.roomNotice(n.error, when(n.at)) }}</div> }
                @if (r.reading; as rd) { @if (rd.error; as e) { <div class="hint" data-reason>{{ t.roomReadFailed(e, when(rd.at)) }}</div> } }
                @if (!r.reading?.error && r.reading?.cut; as c) { <div class="hint" data-reason>{{ t.roomReadCut(c) }}</div> }
              </div>
            }
          </div>
          }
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
  protected readonly when = when;
  protected readonly rooms = signal<ProgressRooms['rooms'] | null>(null);
  private readonly servers = signal<NonNullable<ProgressRooms['servers']>>([]);
  // The rooms by their server (docs/ADR-019): a heading only with more than one server, and a line when a
  // server's rooms could not be read. Listed rooms no chosen server shows come last.
  protected readonly groups = computed(() => roomGroups(this.rooms() ?? [], this.servers(), PROGRESS.roomsElsewhere));
  protected readonly error = signal<string | null>(null);
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  // The owner's choices as edited here, saved with the list: a notice or not, and which posts of each forum.
  protected readonly notices = signal<Record<string, boolean>>({});
  protected readonly forums = signal<Record<string, ForumChoice>>({});
  // The forums whose posts are open for choosing.
  protected readonly open = signal<ReadonlySet<string>>(new Set());
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  // A listed room that no chosen server shows: its name is not known, and nothing can be chosen for it.
  protected lost(r: ProgressRooms['rooms'][number]): boolean {
    return r.state === 'unknown' || r.state === 'gone';
  }

  private take(r: ProgressRooms): void {
    this.rooms.set(r.rooms);
    this.servers.set(r.servers ?? []);
    this.error.set(r.error ?? null);
    this.picked.set(new Set(r.rooms.filter(x => x.listed).map(x => x.id)));
    this.notices.set({ ...(r.notify ?? {}) });
    this.forums.set({ ...(r.forums ?? {}) });
    this.dirty.set(false);
  }

  protected tells(r: ProgressRooms['rooms'][number]): boolean {
    return wantsNotice(this.notices()[r.id], r.kind === 'forum');
  }

  protected setNotice(id: string, on: boolean): void {
    this.notices.set({ ...this.notices(), [id]: on });
    this.dirty.set(true);
  }

  protected toggleOpen(id: string): void {
    this.open.set(toggled(this.open(), id));
  }

  protected setForum(id: string, c: ForumChoice): void {
    this.forums.set({ ...this.forums(), [id]: c });
    this.dirty.set(true);
  }

  // What the line under a forum counts: its chosen tags or posts.
  protected forumSize(id: string): number {
    const c = this.forums()[id];
    return c?.mode === 'tags' ? c.tags.length : c?.mode === 'posts' ? c.posts.length : 0;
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
      // Only the choices of rooms still in the list go: a room taken out leaves its choices behind.
      const keep = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([id]) => this.picked().has(id)));
      const r = await this.api.withConfirm('PUT', API.progressRooms, ProgressRooms, { channels: [...this.picked()], notify: keep(this.notices()), forums: keep(this.forums()) });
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
          @if (s.worker) { <div><div class="hint">{{ t.workerLabel }}</div><div data-worker>{{ t.worker(s.worker, s.workerName) }}</div></div> }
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
