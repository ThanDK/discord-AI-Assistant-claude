import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { DIRECTOR, PROGRESS } from '../../core/i18n/director';
import { SettingsGroup } from '../../core/settings/settings-group';
import { SettingsStore } from '../../core/settings/settings.store';
import { DirectorStore } from './director.store';
import { GameReposCard, MemoryCard, ProgressReadyCard, ProgressRoomsCard, ProgressStateCard } from './progress-cards';

// What a game repository's files the bot reads: set once and rarely changed, so folded away, and opened by
// itself when one of them is changed or refused.
const FILE_RULES = ['director.progress.docFiles', 'director.progress.assetFiles', 'director.progress.dataFiles'];

// The cards a person comes back to, each named by its own title (ADR-020 E8: on a phone the page is about six
// screens long, with the rooms card near its end).
const JUMPS = [
  { id: 'director-memory', label: DIRECTOR.memoryTitle },
  { id: 'director-repos', label: PROGRESS.reposTitle },
  { id: 'director-round', label: PROGRESS.groupTitle },
  { id: 'director-rooms', label: PROGRESS.roomsTitle },
  { id: 'director-state', label: PROGRESS.stateTitle },
];

// The director's settings for /progress-record, in the order they are set up: whether a round will work now,
// the memory repository, the game's repositories, how a round runs, the rooms it reads, and the last round.
// One store holds what the cards show (Fable's audit of 2026-11-14), so they never disagree.
@Component({
  selector: 'app-director-page',
  imports: [GameReposCard, MatButtonModule, MemoryCard, ProgressReadyCard, ProgressRoomsCard, ProgressStateCard, SettingsGroup],
  providers: [DirectorStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './director-page.scss',
  template: `
    <!-- Buttons, not links: the app lives under /app/, so a bare #fragment would leave the page. -->
    <nav class="jump-list" [attr.aria-label]="p.jumpTo">
      @for (j of jumps; track j.id) { <button matButton type="button" (click)="jump(j.id)">{{ j.label }}</button> }
    </nav>
    <app-progress-ready-card />
    <app-memory-card id="director-memory" />
    <app-game-repos-card id="director-repos" />
    <app-settings-group id="director-round" group="progress" [title]="p.groupTitle" [skip]="rules" />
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
    <app-progress-rooms-card id="director-rooms" />
    <app-progress-state-card id="director-state" />
  `,
})
export class DirectorPage implements OnInit {
  private readonly store = inject(DirectorStore);
  private readonly settings = inject(SettingsStore);
  private readonly doc = inject(DOCUMENT);
  protected readonly p = PROGRESS;
  protected readonly rules = FILE_RULES;
  protected readonly jumps = JUMPS;
  protected readonly rulesOpen = computed(() => {
    this.settings.rev();
    return FILE_RULES.some(path => this.settings.dirtyPaths().includes(path) || !!this.settings.draft.errorOf(path));
  });

  ngOnInit(): void {
    void this.store.load();
  }

  // The card's head lands under the frame's bar, which stays on top and whose height changes with the width.
  protected jump(id: string): void {
    const card = this.doc.getElementById(id);
    if (!card) return;
    const bar = this.doc.querySelector('.topbar')?.getBoundingClientRect().height ?? 0;
    card.style.scrollMarginTop = `${Math.ceil(bar) + 8}px`;
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
