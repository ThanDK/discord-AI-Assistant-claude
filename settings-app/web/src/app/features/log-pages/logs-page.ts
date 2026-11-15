import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { API, AdminRows, AuditRows, Devlog } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { SHELL, ago, fullTime, toolName } from '../../core/i18n/text';
import { LOGS } from '../../core/i18n/log-pages';
import { SettingField } from '../../core/settings/setting-field';
import { Notify } from '../../core/ui/notify';
import { Empty } from '../../core/ui/pieces';
import { devlogRow, mb } from './devlog';

@Component({
  selector: 'app-logs-page',
  imports: [Empty, MatButtonModule, MatButtonToggleModule, SettingField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './logs-page.html',
})
export class LogsPage {
  // From the address: ?tab=admin, for the overview's links.
  readonly tab = input<string | undefined>();

  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = LOGS;
  protected readonly s = SHELL;
  protected readonly ago = ago;
  protected readonly fullTime = fullTime;
  protected readonly toolName = toolName;

  protected readonly active = signal('audit');
  protected readonly level = signal('info');
  protected readonly toolFilter = signal('');
  protected readonly devFilter = signal('');
  protected readonly loading = signal(true);
  protected readonly admin = signal<AdminRows>([]);
  protected readonly audit = signal<AuditRows>([]);
  protected readonly dev = signal<Devlog | null>(null);
  protected readonly devRows = computed(() => (this.dev()?.rows ?? []).map(devlogRow));
  protected readonly fileLine = computed(() => {
    const f = this.dev()?.file ?? {};
    const dropped = f.dropped ? Number(f.dropped).toLocaleString('th-TH') : '';
    return LOGS.file(f.file ?? '-', mb(f.bytes ?? 0), mb(f.maxBytes ?? 0), !!f.capped, dropped, f.writeErrors ?? 0, String(f.retentionDays ?? '?'));
  });
  protected readonly debugLine = computed(() => {
    const d = this.dev()?.debug ?? {};
    return d.on ? LOGS.debugOn(d.until ? fullTime(d.until) : '') : LOGS.debugOff(String(d.hours ?? '?'));
  });
  protected readonly debugOn = computed(() => !!this.dev()?.debug?.on);

  constructor() {
    effect(() => {
      const tab = this.tab();
      untracked(() => {
        if (tab && LOGS.tabs.some(x => x.id === tab)) this.active.set(tab);
        void this.load();
      });
    });
  }

  protected pick(tab: string): void {
    this.active.set(tab);
    void this.load();
  }

  protected pickLevel(level: string): void {
    this.level.set(level);
    void this.load();
  }

  protected filterTool(value: string): void {
    this.toolFilter.set(value.trim());
    void this.load();
  }

  protected filterDev(value: string): void {
    this.devFilter.set(value.trim());
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      const tab = this.active();
      if (tab === 'devlog') this.dev.set(await this.api.send('GET', API.devlog(300, this.level(), this.devFilter()), Devlog));
      else if (tab === 'admin') this.admin.set(await this.api.send('GET', API.logs('admin', 200, this.toolFilter()), AdminRows));
      else this.audit.set(await this.api.send('GET', API.logs('audit', 200, this.toolFilter()), AuditRows));
    } catch (e) {
      this.notify.error(e);
      if (this.active() === 'devlog') this.dev.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  protected chars(n: number | null | undefined): string {
    return LOGS.chars(Number(n ?? 0).toLocaleString('th-TH'));
  }
}
