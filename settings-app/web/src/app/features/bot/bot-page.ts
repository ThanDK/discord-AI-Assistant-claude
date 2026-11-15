import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { BOT } from '../../core/i18n/bot';
import { SettingsGroup } from '../../core/settings/settings-group';
import { SettingsStore } from '../../core/settings/settings.store';
import { AppStore } from '../../core/state/app.store';
import { AccountCard } from './account-card';

// The persona part is a preview of who the bot could be (docs/ADR-004, docs/research/bot-persona.md). It
// is connected to nothing: every box is disabled, and it has no field, action or stored value. Building it
// for real is the creator's (ROADMAP).
@Component({
  selector: 'app-bot-page',
  imports: [SettingsGroup, AccountCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-settings-group group="bot" [title]="t.groupTitle" [closed]="closed()" />
    <app-account-card />
    <section class="card">
      <details>
        <summary><b>{{ t.personaTitle }}</b> <span class="badge warn">{{ t.preview }}</span></summary>
        <div class="notice warn">{{ t.previewNote }}</div>
        <h3>{{ t.shared }}</h3>
        @for (b of t.sharedBoxes; track b.label) {
          <label class="stack-label">{{ b.label }}
            @if (b.rows) { <textarea class="plain-input" disabled [rows]="b.rows" [placeholder]="b.example"></textarea> }
            @else { <input class="plain-input" type="text" disabled [placeholder]="b.example" /> }
          </label>
        }
        @for (h of t.sharedHints; track h) { <p class="hint">{{ h }}</p> }
        <h3>{{ t.mine }}</h3>
        <p class="hint">{{ keyLogin() ? t.mineKey : t.mineFor(name()) }}</p>
        @for (b of t.mineBoxes; track b.label) {
          <label class="stack-label">{{ b.label }}
            @if (b.rows) { <textarea class="plain-input" disabled [rows]="b.rows" [placeholder]="b.example"></textarea> }
            @else { <input class="plain-input" type="text" disabled [placeholder]="b.example" /> }
          </label>
        }
        <p class="hint">{{ t.mineHint }}</p>
        <h3>{{ t.rules }}</h3>
        <p class="hint">{{ t.rulesHint }}</p>
      </details>
    </section>
  `,
})
export class BotPage {
  private readonly app = inject(AppStore);
  private readonly settings = inject(SettingsStore);
  protected readonly t = BOT;
  // The key on this PC is nobody's Discord account. A Discord login from this PC has its own id.
  protected readonly keyLogin = computed(() => this.app.state()!.me.id === 'local');
  protected readonly name = computed(() => this.app.state()!.me.name);
  // Starting the bot with Windows needs the app to start with Windows first.
  protected readonly closed = computed(() => {
    this.settings.rev();
    const out: Record<string, string> = {};
    if (!this.app.state()!.autostart && !this.settings.draft.value('bot.autoStartBot')) out['bot.autoStartBot'] = BOT.autostartFirst;
    return out;
  });
}
