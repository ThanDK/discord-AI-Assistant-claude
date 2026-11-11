import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { API, Usage } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { SHELL, toolName } from '../../core/i18n/text';
import { USAGE } from '../../core/i18n/usage';
import { Notify } from '../../core/ui/notify';
import { Empty, Help } from '../../core/ui/pieces';
import { chartModel, compact, dayLabel, n0, tokensOf, usd } from './usage-chart';

// What the bot used, per day, counted from the bot's own files (lib/usage.ts). Money is an estimate at
// Claude API list prices: the bot runs on the Max subscription, whose quota use the app cannot see.
@Component({
  selector: 'app-usage-page',
  imports: [Empty, Help, MatButtonToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './usage-page.html',
  styleUrl: './usage-page.scss',
})
export class UsagePage implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = USAGE;
  protected readonly s = SHELL;
  protected readonly n0 = n0;
  protected readonly compact = compact;
  protected readonly usd = usd;
  protected readonly tokensOf = tokensOf;
  protected readonly dayLabel = dayLabel;
  protected readonly toolName = toolName;

  protected readonly days = signal(14);
  protected readonly loading = signal(true);
  protected readonly u = signal<Usage | null>(null);
  protected readonly chart = computed(() => {
    const u = this.u();
    return u?.perDay.length ? chartModel(u.perDay) : null;
  });
  // The day whose numbers are read out above the chart: the one last pointed at or tapped, else the newest
  // day on which the bot did anything (the real bot is quiet most days, and "today: nothing" says little).
  // A day, not a place in the list, so another range keeps it when it still holds that day.
  protected readonly picked = signal<string | null>(null);
  protected readonly shown = computed(() => {
    const bars = this.chart()?.bars ?? [];
    return bars.find(b => b.day === this.picked()) ?? [...bars].reverse().find(b => b.height > 0) ?? bars.at(-1) ?? null;
  });
  protected readonly newestFirst = computed(() => [...(this.u()?.perDay ?? [])].reverse());
  protected readonly hasAny = computed(() => {
    const t = this.u()?.totals;
    return !!t && !!(t.turns || t.subagentTurns);
  });

  ngOnInit(): void {
    void this.load();
  }

  protected pick(days: number): void {
    this.days.set(days);
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.u.set(await this.api.send('GET', API.usage(this.days()), Usage));
    } catch (e) {
      this.u.set(null);
      this.notify.error(e);
    } finally {
      this.loading.set(false);
    }
  }
}
