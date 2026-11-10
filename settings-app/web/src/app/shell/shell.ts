import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { NAV, SHELL } from '../core/i18n/text';
import { SaveBar } from '../core/settings/save-bar';
import { AppStore } from '../core/state/app.store';
import { Notify } from '../core/ui/notify';
import { Avatar, Chip, Help, Icon } from '../core/ui/pieces';
import { readTheme, setTheme } from '../core/ui/theme';

// The frame around every page once signed in: menu, who is signed in, the bot's status and the buttons
// that start and stop it.
@Component({
  selector: 'app-shell',
  imports: [Avatar, Chip, Help, Icon, MatButtonModule, RouterLink, RouterLinkActive, RouterOutlet, SaveBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
})
export class Shell implements OnInit, OnDestroy {
  protected readonly app = inject(AppStore);
  private readonly router = inject(Router);
  private readonly notify = inject(Notify);
  protected readonly t = SHELL;
  protected readonly nav = NAV;
  protected readonly navOpen = signal(false);
  protected readonly failed = signal<string | null>(null);
  protected readonly shown = signal(false);
  protected readonly dark = signal(readTheme() === 'dark');

  private readonly url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url), startWith(this.router.url)), { requireSync: true });
  protected readonly page = computed(() => {
    const id = this.url().split(/[/?#]/)[1];
    return NAV.find(n => n.id === id) ?? NAV[0];
  });
  protected readonly s = this.app.state;

  constructor() {
    effect(() => {
      document.title = `${this.page().label} · ${this.s()?.bot?.name ?? SHELL.botFallback}`;
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.app.ready();
      this.shown.set(true);
      this.app.startPolling();
    } catch (e) {
      this.failed.set(e instanceof Error ? e.message : String(e));
    }
  }

  ngOnDestroy(): void {
    this.app.stopPolling();
  }

  protected retry(): void {
    window.location.reload();
  }

  protected toggleTheme(): void {
    this.dark.set(setTheme(this.dark() ? 'light' : 'dark') === 'dark');
  }

  protected badge(id: string): number {
    return id === 'people' ? (this.s()?.pending.length ?? 0) : 0;
  }

  protected async logout(): Promise<void> {
    try {
      await this.app.logout();
      await this.router.navigate(['/login'], { queryParams: { login: 'out' } });
    } catch (e) {
      this.notify.error(e);
    }
  }
}
