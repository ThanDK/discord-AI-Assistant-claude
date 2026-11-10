import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router } from '@angular/router';
import { API, Funnel, KeyRotated, NotifyForAnswer, Ok, Revoked } from '../../../../../lib/contract/app';
import { PERSONAL_KINDS, type PersonalKind } from '../../../../../lib/notices';
import { ApiClient } from '../../core/api/api-client';
import { SHELL, ago, device } from '../../core/i18n/text';
import { ACCESS } from '../../core/i18n/access';
import { SettingsGroup } from '../../core/settings/settings-group';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Help, Icon } from '../../core/ui/pieces';
import { RemoteCard } from './remote-card';

@Component({
  selector: 'app-access-page',
  imports: [Help, Icon, MatButtonModule, MatSlideToggleModule, RemoteCard, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './access-page.html',
  styles: [`
    .notify-table { display: grid; grid-template-columns: minmax(120px, 1fr) repeat(4, minmax(64px, auto)); align-items: center; gap: 6px 12px; margin-top: var(--app-gap-small); }
    .notify-table .head { font-size: 12.5px; color: var(--app-muted); text-align: center; }
    .notify-table .cell { display: flex; justify-content: center; }
    .notify-table .who { min-width: 0; overflow-wrap: anywhere; }
  `],
})
export class AccessPage implements OnInit {
  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly dialogs = inject(Dialogs);
  private readonly router = inject(Router);
  protected readonly notify = inject(Notify);
  protected readonly t = ACCESS;
  protected readonly c = SHELL;
  protected readonly s = computed(() => this.app.state()!);
  protected readonly funnel = signal<Funnel | null>(null);
  protected readonly funnelError = signal<string | null>(null);
  protected readonly autostartBusy = signal(false);
  // Each owner's own notice switches: a row per owner, a switch per kind of notice.
  protected readonly kinds = PERSONAL_KINDS;
  protected readonly personalBusy = signal(false);
  protected readonly ownerRows = computed(() => {
    const s = this.s();
    const names = new Map<string, string>((s.users ?? []).map((u: { id: string; name?: string | null }) => [u.id, u.name ?? u.id]));
    const off = s.notifyFor ?? {};
    return s.owners.map(id => ({ id, name: names.get(id) ?? id, on: Object.fromEntries(PERSONAL_KINDS.map(k => [k, off[id]?.[k] !== false])) as Record<PersonalKind, boolean> }));
  });
  protected readonly ready = computed(() => {
    const o = this.s().oauth;
    return !!(o.clientId && o.secretSet);
  });
  protected readonly funnelOpen = computed(() => {
    const f = this.funnel();
    return !!(f?.ours && f.public);
  });
  protected readonly sessions = computed(() => this.s().sessions.map(s => ({
    ...s, line: `${device(s.ua ?? '')} · ${s.via === 'local' ? ACCESS.onPc : ACCESS.ip(s.ip ?? '')} · ${ACCESS.lastUsed(s.lastSeen ? ago(s.lastSeen) : '')}`,
  })));

  ngOnInit(): void {
    void this.loadFunnel();
  }

  private async loadFunnel(): Promise<void> {
    try {
      this.funnel.set(await this.api.send('GET', API.funnel, Funnel));
    } catch (e) {
      this.funnelError.set(e instanceof Error ? e.message : String(e));
    }
  }

  protected setFunnel(enabled: boolean): Promise<void> {
    return this.notify.run('funnel', async () => {
      if (enabled && !(await this.dialogs.ask({ title: ACCESS.funnelTitleOn, text: ACCESS.funnelText(this.funnel()?.url ?? ''), okLabel: ACCESS.funnelOkOn }))) return;
      const r = await this.api.withCutoffConfirm('PUT', API.funnel, Ok, { enabled }, enabled ? ACCESS.funnelCutOn : ACCESS.funnelCutOff, ACCESS.goOn);
      if (!r) return;
      this.notify.ok(enabled ? ACCESS.funnelDoneOn : ACCESS.funnelDoneOff);
      await this.app.reload();
      await this.loadFunnel();
    });
  }

  protected setPersonal(id: string, kind: PersonalKind, e: MatSlideToggleChange): Promise<void> {
    return this.notify.run('notify-for', async () => {
      this.personalBusy.set(true);
      try {
        const r = await this.api.send('PUT', API.notifyFor(id), NotifyForAnswer, { [kind]: e.checked });
        this.app.state.update(s => (s ? { ...s, notifyFor: r.notifyFor } : s));
        this.notify.ok(ACCESS.personalSaved);
      } catch (err) {
        // A failed switch shows what the server really has, not what was clicked.
        e.source.checked = !e.checked;
        throw err;
      } finally {
        this.personalBusy.set(false);
      }
    });
  }

  protected setAutostart(e: MatSlideToggleChange): Promise<void> {
    return this.notify.run('autostart', async () => {
      this.autostartBusy.set(true);
      try {
        await this.api.send('PUT', API.autostart, Ok, { enabled: e.checked });
        this.notify.ok(e.checked ? ACCESS.autostartOn : ACCESS.autostartOff);
        await this.app.reload();
      } catch (err) {
        // A failed switch shows what the server really has, not what was clicked. The binding alone
        // would not: its value did not change.
        e.source.checked = !e.checked;
        throw err;
      } finally {
        this.autostartBusy.set(false);
      }
    });
  }

  protected revoke(id: string, current: boolean | undefined): Promise<void> {
    return this.notify.run('revoke', async () => {
      if (current) {
        await this.app.logout();
        await this.router.navigate(['/login'], { queryParams: { login: 'out' } });
        return;
      }
      if (!(await this.dialogs.ask({ title: ACCESS.revokeTitle, text: ACCESS.revokeText, okLabel: ACCESS.revoke, danger: true }))) return;
      await this.api.send('DELETE', API.session(id), Revoked);
      this.notify.ok(ACCESS.revoked);
      await this.app.reload();
    });
  }

  protected revokeOthers(): Promise<void> {
    return this.notify.run('revoke-others', async () => {
      if (!(await this.dialogs.ask({ title: ACCESS.othersTitle, text: ACCESS.othersText, okLabel: ACCESS.othersOk, danger: true }))) return;
      const r = await this.api.send('DELETE', API.sessions, Revoked);
      this.notify.ok(ACCESS.othersDone(r.revoked));
      await this.app.reload();
    });
  }

  protected rotateKey(): Promise<void> {
    return this.notify.run('rotate-key', async () => {
      if (!(await this.dialogs.ask({ title: ACCESS.keyTitleAsk, text: ACCESS.keyText, okLabel: ACCESS.changeKey }))) return;
      const r = await this.api.send('POST', API.keyRotate, KeyRotated, {});
      if (r.signedOut) {
        this.app.stopPolling();
        this.app.state.set(null);
        await this.router.navigate(['/login'], { queryParams: { login: 'key' } });
        return;
      }
      this.notify.ok(ACCESS.keyDone);
    });
  }
}
