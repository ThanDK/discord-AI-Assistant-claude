import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { PROGRESS } from '../../core/i18n/director';
import { SettingsGroup } from '../../core/settings/settings-group';
import { SettingsStore } from '../../core/settings/settings.store';
import { DirectorStore } from './director.store';
import { GameReposCard, MemoryCard, ProgressReadyCard, ProgressRoomsCard, ProgressStateCard } from './progress-cards';

// What a game repository's files the bot reads: set once and rarely changed, so folded away, and opened by
// itself when one of them is changed or refused.
const FILE_RULES = ['director.progress.docFiles', 'director.progress.assetFiles', 'director.progress.dataFiles'];

// The director's settings for /progress-record, in the order they are set up: whether a round will work now,
// the memory repository, the game's repositories, how a round runs, the rooms it reads, and the last round.
// One store holds what the cards show (Fable's audit of 2026-11-14), so they never disagree.
@Component({
  selector: 'app-director-page',
  imports: [GameReposCard, MemoryCard, ProgressReadyCard, ProgressRoomsCard, ProgressStateCard, SettingsGroup],
  providers: [DirectorStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-progress-ready-card />
    <app-memory-card />
    <app-game-repos-card />
    <app-settings-group group="progress" [title]="p.groupTitle" [skip]="rules" />
    <!-- The bot's own advisor, the same setting as on the Bot page: Claude Code sets it for the whole bot only,
         so it is shown here as what it is, with its own words behind the ?. -->
    <section class="card">
      <div class="card-head"><h2>{{ p.advisorLabel }}</h2></div>
      <app-settings-group group="bot" [only]="['bot.advisor']" [bare]="true" />
      <div class="hint">{{ p.advisorUntried }}</div>
    </section>
    <section class="card">
      <details [open]="rulesOpen()">
        <summary><b>{{ p.fileRules }}</b></summary>
        <app-settings-group group="progress" [only]="rules" [bare]="true" />
      </details>
    </section>
    <app-progress-rooms-card />
    <app-progress-state-card />
  `,
})
export class DirectorPage implements OnInit {
  private readonly store = inject(DirectorStore);
  private readonly settings = inject(SettingsStore);
  protected readonly p = PROGRESS;
  protected readonly rules = FILE_RULES;
  protected readonly rulesOpen = computed(() => {
    this.settings.rev();
    return FILE_RULES.some(path => this.settings.dirtyPaths().includes(path) || !!this.settings.draft.errorOf(path));
  });

  ngOnInit(): void {
    void this.store.load();
  }
}
