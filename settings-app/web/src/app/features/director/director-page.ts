import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { API, Memory } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { DIRECTOR } from '../../core/i18n/director';
import { SettingsGroup } from '../../core/settings/settings-group';
import { Notify } from '../../core/ui/notify';

// The director's settings and the memory repository's clone in the workspace in use. The token comes
// first: preparing refuses without it. The restart comes last and only once: the bot gets both the token
// and the new rules when it starts.
@Component({
  selector: 'app-director-page',
  imports: [MatButtonModule, RouterLink, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-settings-group group="director" />
    <section class="card">
      <div class="card-head"><h2>{{ t.memoryTitle }}</h2></div>
      @if (m(); as m) {
        @if (m.ready) {
          <div class="notice ok">{{ t.ready(m.dir ?? '') }}</div>
        } @else if (m.cloned) {
          <div class="notice warn">{{ t.cloned }}</div>
        } @else {
          <div class="notice">{{ t.notCloned }}</div>
        }
        @if (m.safe) { <div class="notice">{{ t.safe }}</div> }
        @if (m.token === false) { <div class="notice warn">{{ t.noToken }}</div> }
        @if (!m.ready) {
          <ol>
            @for (step of t.steps(m.repo ?? ''); track step) {
              <li>{{ step }}@if ($index === 3) { <a routerLink="/permissions"> ({{ t.toPermissions }})</a> }</li>
            }
          </ol>
        }
        <div class="row">
          <div class="main-text"><div class="title">{{ t.active }}</div><div class="sub mono">{{ m.workspace }} · {{ m.dir || t.badDir }}</div></div>
          <button matButton="filled" type="button" [disabled]="busy()" (click)="setup()">{{ t.setup }}</button>
        </div>
      } @else if (error(); as e) {
        <div class="notice warn">{{ t.readFailed(e) }}</div>
      }
    </section>
  `,
})
export class DirectorPage implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = DIRECTOR;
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
