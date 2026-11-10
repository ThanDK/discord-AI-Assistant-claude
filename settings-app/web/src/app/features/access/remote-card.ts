import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { API, Rotated } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { SHELL } from '../../core/i18n/text';
import { ACCESS } from '../../core/i18n/access';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Help, Icon } from '../../core/ui/pieces';

// The Cloudflare tunnel's live state. The switch itself is the setting remote.enabled.
@Component({
  selector: 'app-remote-card',
  imports: [Help, Icon, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = remote();
    <section class="card">
      <div class="card-head">
        <h2>{{ t.remoteTitle }}</h2>
        <app-help #h />
        <span class="grow"></span>
        <span class="pill" [class]="pill().cls">{{ pill().text }}</span>
        @if (!full()) { <a matButton routerLink="/access">{{ t.accessLink }}</a> }
      </div>
      @if (h.open()) { <p class="help-text">{{ t.remoteLead }}@if (full() && r.enabled) { {{ ' · ' + t.stable }} }</p> }
      @if (r.enabled && r.url; as url) {
        <div class="url-box">
          <span class="mono grow">{{ url }}</span>
          <button type="button" class="icon-action" [title]="s.copy" [attr.aria-label]="s.copy" (click)="notify.copy(url)"><app-icon name="copy" /></button>
          <a class="icon-action" [href]="url" target="_blank" rel="noopener noreferrer" [title]="s.open" [attr.aria-label]="s.open"><app-icon name="external" /></a>
        </div>
      }
      @if (r.enabled && r.status === 'error') { <div class="notice danger">{{ r.error ?? t.openFailed }}</div> }
      @if (!r.installed) { <div class="notice warn">{{ t.noCloudflared }}</div> }
      <ng-content />
      @if (full() && r.enabled) {
        <div class="btn-row"><button matButton="outlined" type="button" (click)="rotate()">{{ t.newUrl }}</button></div>
      }
    </section>
  `,
})
export class RemoteCard {
  readonly full = input(false);

  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly dialogs = inject(Dialogs);
  protected readonly notify = inject(Notify);
  protected readonly t = ACCESS;
  protected readonly s = SHELL;
  protected readonly remote = computed(() => this.app.state()!.remote);
  // Switched off but the tunnel still answers (stopping it failed): say so, never "off".
  protected readonly pill = computed(() => {
    const r = this.remote();
    if (!r.enabled) return r.status === 'on' ? { cls: 'mid', text: ACCESS.notClosed } : { cls: 'off', text: ACCESS.off };
    if (r.status === 'on') return { cls: 'on', text: ACCESS.works };
    return r.status === 'starting' ? { cls: 'mid', text: ACCESS.opening } : { cls: 'off', text: ACCESS.problem };
  });

  // One dialog: the cut-off sentence is added when this session came in through Cloudflare, and the
  // request then carries confirmCutoff.
  protected rotate(): Promise<void> {
    return this.notify.run('rotate', async () => {
      const s = this.app.state()!;
      const cloudflare = s.me.door === 'cloudflare';
      if (!(await this.dialogs.ask({ title: ACCESS.rotateTitle, text: ACCESS.rotateText(cloudflare, !!s.notify.url), okLabel: ACCESS.newUrl, danger: cloudflare }))) return;
      const r = await this.api.withCutoffConfirm('POST', API.remoteRotate, Rotated, { confirmCutoff: cloudflare }, ACCESS.rotateTitle, ACCESS.goOn);
      if (!r) return;
      this.notify.ok(ACCESS.rotating(!!r.willNotify));
      setTimeout(() => void this.app.reload().catch(() => undefined), 7_000);
    });
  }
}
