import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FIELD_TEXT } from '../i18n/text';
import { Help } from '../ui/pieces';
import { SettingField } from './setting-field';
import { SettingsStore } from './settings.store';

// One card of settings, the fields of a group in the schema's order. A page may narrow it (`only`, `skip`)
// and give it its own words and reasons a field is closed right now (`closed`). With `bare` it is only the
// fields, for a card that already has its own head.
@Component({
  selector: 'app-settings-group',
  imports: [Help, SettingField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (bare()) {
      <div class="fields">
        @for (p of paths(); track p) { <app-setting-field [path]="p" [why]="closed()[p]" /> }
      </div>
    } @else if (paths().length) {
      <section class="card">
        <div class="card-head">
          <h2>{{ heading() }}</h2>
          <app-help #h [hidden]="!lead()" />
        </div>
        @if (h.open()) { <p class="help-text">{{ lead() }}</p> }
        @if (readOnly()) { <div class="notice warn">{{ t.readOnly }}</div> }
        <div class="fields">
          @for (p of paths(); track p) { <app-setting-field [path]="p" [why]="closed()[p]" /> }
        </div>
      </section>
    }
  `,
})
export class SettingsGroup {
  readonly group = input.required<string>();
  readonly only = input<string[] | undefined>();
  readonly skip = input<string[]>([]);
  readonly closed = input<Record<string, string>>({});
  readonly title = input<string | undefined>();
  readonly description = input<string | undefined>();
  readonly bare = input(false);

  private readonly store = inject(SettingsStore);
  protected readonly t = FIELD_TEXT;
  private readonly info = computed(() => {
    this.store.rev();
    return this.store.draft.groups().find(g => g.id === this.group());
  });
  protected readonly heading = computed(() => this.title() ?? this.info()?.title ?? this.group());
  protected readonly lead = computed(() => this.description() ?? this.info()?.description ?? '');
  protected readonly readOnly = computed(() => {
    this.store.rev();
    return this.store.draft.readOnly;
  });
  protected readonly paths = computed(() => {
    this.store.rev();
    const only = this.only();
    const d = this.store.draft;
    return d.leavesIn(this.group()).map(l => l.path).filter(p => (!only || only.includes(p)) && !this.skip().includes(p) && d.shows(p));
  });
}
