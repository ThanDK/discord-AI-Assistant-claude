import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { API, AdminRows, AuditRows, ClaudeAccount, RoomClosed } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { Check, CheckAction, accountWarning, allChecks } from '../../core/i18n/checks';
import { SHELL, ago, toolName } from '../../core/i18n/text';
import { OVERVIEW } from '../../core/i18n/overview';
import { ROOMS } from '../../core/i18n/rooms';
import { valueName } from '../../core/settings/schema';
import { SettingsSave } from '../../core/settings/settings-save';
import { SettingsStore } from '../../core/settings/settings.store';
import { AppStore } from '../../core/state/app.store';
import { Notify } from '../../core/ui/notify';
import { Avatar, Chip, Empty, Help } from '../../core/ui/pieces';
import { RemoteCard } from '../access/remote-card';

@Component({
  selector: 'app-overview-page',
  imports: [Avatar, Chip, Empty, Help, MatButtonModule, RemoteCard, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './overview-page.html',
})
export class OverviewPage implements OnInit {
  protected readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly notify = inject(Notify);
  private readonly settings = inject(SettingsStore);
  private readonly save = inject(SettingsSave);
  protected readonly t = OVERVIEW;
  protected readonly ago = ago;
  protected readonly toolName = toolName;
  protected readonly botFallback = SHELL.botFallback;
  protected readonly loading = SHELL.loading;

  protected readonly s = computed(() => this.app.state()!);
  // The notice about the Claude account: null is fine, undefined is no answer yet.
  private readonly account = signal<Check | null | undefined>(undefined);
  protected readonly admin = signal<AdminRows | null>(null);
  protected readonly audit = signal<AuditRows | null>(null);

  protected readonly tiles = computed(() => {
    const s = this.s();
    const now = this.app.now();
    return [
      { label: OVERVIEW.dmPeople, value: s.users.filter(u => u.dm).length, to: '/people', icon: 'message', kind: '' },
      { label: OVERVIEW.owners, value: s.owners.length, to: '/people', icon: 'badge', kind: '' },
      { label: OVERVIEW.openRooms, value: s.channels.filter(c => !!c.openUntil && c.openUntil > now).length, to: '/channels', icon: 'hash', kind: '' },
      // A request that waits is the one number that asks for something.
      { label: OVERVIEW.pairing, value: s.pending.length, to: '/people', icon: 'users', kind: s.pending.length ? 'warn' : '' },
    ];
  });
  protected readonly checks = computed(() => {
    this.settings.rev();
    return allChecks(this.s(), this.app.botClass(), this.settings.draft, this.account(), this.app.now());
  });
  // What needs doing stands out; what is only worth knowing folds away.
  protected readonly urgent = computed(() => this.checks().filter(c => c.kind === 'danger' || c.kind === 'warn'));
  protected readonly others = computed(() => this.checks().filter(c => c.kind !== 'danger' && c.kind !== 'warn'));
  // "All good" only once the Claude account check has answered too, and the bot's status is known: while the app
  // is still checking it (core/state/bot-status.ts) no line says the bot is off, and the bot may well be.
  protected readonly answered = computed(() => this.account() !== undefined && this.app.botClass() !== 'checking');
  // The bot's model and effort by the names its fields give them (core/settings/schema.ts valueName): Claude Code's
  // name for the model, the Thai word of the level or of "Claude Code chooses"; the value as it is where no list names it.
  protected readonly named = computed(() => {
    this.settings.rev();
    const c = this.s().config;
    const d = this.settings.draft;
    return { model: valueName(d.leaf('bot.model'), c.model), effort: valueName(d.leaf('bot.effort'), c.effort) };
  });
  protected readonly mode = computed(() => {
    const m = this.s().config.permissionMode;
    return OVERVIEW.modes[m] ?? m;
  });

  ngOnInit(): void {
    // Apart from the logs: the check starts PowerShell and the CLI, so it answers last.
    void this.api.send('GET', API.claudeAccount, ClaudeAccount).then(a => accountWarning(a), e => accountWarning(null, e instanceof Error ? e.message : String(e))).then(w => this.account.set(w));
    void this.api.send('GET', API.logs('admin', 4), AdminRows).catch(() => []).then(r => this.admin.set(r));
    void this.api.send('GET', API.logs('audit', 4), AuditRows).catch(() => []).then(r => this.audit.set(r));
  }

  protected act(a: CheckAction): Promise<void> {
    return this.notify.run('check', async () => {
      if (a.type === 'bot-start') await this.app.bot('start');
      else if (a.type === 'route') await this.router.navigate(['/', a.to], { queryParams: a.query });
      else if (a.type === 'dm-policy') await this.save.saveNow('access.dmPolicy', a.value);
      else {
        const r = await this.api.send('DELETE', API.channelOpen(a.id), RoomClosed);
        this.notify.ok(ROOMS.closedNow(!!r.posted));
        await this.app.reload();
      }
    });
  }
}
