import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SHELL } from '../../core/i18n/text';
import { DIRECTOR } from '../../core/i18n/director';
import { recordRows } from '../../core/settings/schema';
import { SettingsGroup } from '../../core/settings/settings-group';
import { SettingsStore } from '../../core/settings/settings.store';
import { Notify } from '../../core/ui/notify';
import { Empty, Help, Icon } from '../../core/ui/pieces';

// The workers who take tasks from the director. The list is the setting director.workers, edited with the
// generic records widget and saved by the save bar. The second card tells each dev how to start, from the
// saved list only.
@Component({
  selector: 'app-workers-page',
  imports: [Empty, Help, Icon, SettingsGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-settings-group group="workers" [title]="t.workersGroup" />
    <section class="card">
      <div class="card-head"><h2>{{ t.workersTitle }}</h2><app-help #h /></div>
      @if (h.open()) { <p class="help-text">{{ t.workersLead(repo()) }}</p> }
      @if (workers().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr>@for (h of t.workersHead; track h) { <th>{{ h }}</th> }</tr></thead>
            <tbody>
              @for (w of workers(); track w.id) {
                <tr>
                  <td>{{ w.label }}</td>
                  <td class="mono">{{ w.github || '—' }}</td>
                  <td class="mono">{{ 'worker:' + w.id }}</td>
                  <td><span class="mono">{{ w.command }}</span> <button type="button" class="icon-action" [title]="s.copy" [attr.aria-label]="s.copy + ' ' + w.label" (click)="notify.copy(w.command)"><app-icon name="copy" /></button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <app-empty [title]="t.noWorkers" [hint]="t.noWorkersHint" />
      }
    </section>
  `,
})
export class WorkersPage {
  private readonly settings = inject(SettingsStore);
  protected readonly notify = inject(Notify);
  protected readonly t = DIRECTOR;
  protected readonly s = SHELL;
  protected readonly repo = computed(() => {
    this.settings.rev();
    return String(this.settings.draft.saved('director.memoryRepo') ?? '');
  });
  protected readonly workers = computed(() => {
    this.settings.rev();
    return recordRows(this.settings.draft.saved('director.workers')).map(([id, w]) => ({
      id, label: String(w['label'] ?? ''), github: String(w['github'] ?? ''), command: `/director-inbox ${id} ${this.repo()}`,
    }));
  });
}
