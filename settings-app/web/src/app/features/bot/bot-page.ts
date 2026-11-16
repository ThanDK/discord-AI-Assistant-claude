import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { BOT } from '../../core/i18n/bot';
import { SettingsGroup } from '../../core/settings/settings-group';
import { SettingsStore } from '../../core/settings/settings.store';
import { AppStore } from '../../core/state/app.store';
import { AccountCard } from './account-card';

// The bot's settings and the Claude account it runs on. The persona preview that stood at the end, connected to
// nothing, was removed on 2026-11-16 (docs/ADR-022 stage S3): its boxes and examples are in
// docs/research/bot-persona.md, section 1.1.
@Component({
  selector: 'app-bot-page',
  imports: [SettingsGroup, AccountCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-settings-group group="bot" [title]="t.groupTitle" [closed]="closed()" />
    <app-account-card />
  `,
})
export class BotPage {
  private readonly app = inject(AppStore);
  private readonly settings = inject(SettingsStore);
  protected readonly t = BOT;
  // Starting the bot with Windows needs the app to start with Windows first.
  protected readonly closed = computed(() => {
    this.settings.rev();
    const out: Record<string, string> = {};
    if (!this.app.state()!.autostart && !this.settings.draft.value('bot.autoStartBot')) out['bot.autoStartBot'] = BOT.autostartFirst;
    return out;
  });
}
