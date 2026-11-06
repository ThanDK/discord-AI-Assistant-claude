import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TH } from './core/i18n/th';

// The frame around every page. Pages not yet moved here are still on the old site, one link away.
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, MatToolbarModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-toolbar>
      <span class="title">{{ t.appTitle }}</span>
      <a mat-button routerLink="/roles">{{ t.roles.title }}</a>
      <span class="grow"></span>
      <a mat-button href="/">{{ t.oldPages }}</a>
    </mat-toolbar>
    <main><router-outlet /></main>
  `,
  styles: `
    .title { margin-right: var(--app-gap); }
    .grow { flex: 1; }
    main { max-width: 1200px; margin: 0 auto; padding: var(--app-gap); }
  `,
})
export class AppComponent {
  protected readonly t = TH;
}
