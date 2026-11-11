import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { API, Memory } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { DIRECTOR, PROGRESS } from '../../core/i18n/director';
import { SettingsGroup } from '../../core/settings/settings-group';
import { Notify } from '../../core/ui/notify';
import { Help } from '../../core/ui/pieces';
import { GameReposCard, ProgressRoomsCard, ProgressStateCard } from './progress-cards';

// The director's settings and the memory repository's clone in the workspace in use. The token comes
// first: preparing refuses without it. The restart comes last and only once: the bot gets both the token
// and the new rules when it starts.
@Component({
  selector: 'app-director-page',
  imports: [GameReposCard, Help, MatButtonModule, ProgressRoomsCard, ProgressStateCard, RouterLink, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-settings-group group="director" [title]="t.groupTitle" />
    <section class="card">
      <div class="card-head">
        <h2>{{ t.memoryTitle }}</h2>
        <app-help #h [hidden]="!m()" />
        <span class="grow"></span>
        @if (m(); as m) { <span class="pill" [class]="m.ready ? 'on' : 'mid'">{{ m.ready ? t.statusReady : t.statusNot }}</span> }
      </div>
      @if (m(); as m) {
        <!-- One line says where it stands. The rest waits behind the ? or shows only while there is something to do. -->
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
          <button matButton="filled" type="button" [disabled]="busy()" (click)="setup()">{{ t.setup }}</button>
        </div>
      } @else if (error(); as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
    <app-game-repos-card />
    <app-settings-group group="progress" [title]="p.groupTitle" />
    <app-progress-rooms-card />
    <app-progress-state-card />
  `,
})
export class DirectorPage implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = DIRECTOR;
  protected readonly p = PROGRESS;
  protected readonly m = signal<Memory | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.m.set(await this.api.send('GET', API.memory, Memory));
      this.error.set(null);
    } catch (e) {
      this.m.set(null);
      this.error.set(e instanceof Error ? e.message : String(e));
    }
  }

  protected async setup(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await this.api.send('POST', API.memorySetup, Memory, {});
      this.notify.ok(r.ready ? DIRECTOR.done : DIRECTOR.notDone);
    } catch (e) {
      this.notify.error(e);
    } finally {
      await this.load();
      this.busy.set(false);
    }
  }
}
