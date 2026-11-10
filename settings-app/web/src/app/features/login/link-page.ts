import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { AUTH, Ok } from '../../../../../lib/contract/app';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { LOGIN } from '../../core/i18n/login';
import { Chip } from '../../core/ui/pieces';

// A login link opens this page first. The token is only spent when the owner presses the button, so
// Discord's link preview, which fetches but never clicks, can't use it up.
@Component({
  selector: 'app-link-page',
  imports: [Chip, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="login">
      <section class="card login-card">
        <app-chip icon="key" [large]="true" />
        <h1>{{ t.linkTitle }}</h1>
        <p class="lead">{{ t.linkLead }}</p>
        @if (error(); as e) { <div class="notice warn">{{ t.linkRetry(e) }}</div> }
        <button matButton="filled" type="button" [disabled]="busy()" (click)="confirm()">{{ t.linkButton }}</button>
        <p class="hint">{{ t.linkHelp }}</p>
      </section>
    </div>
  `,
})
export class LinkPage implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  protected readonly t = LOGIN;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private token: string | null = null;

  ngOnInit(): void {
    document.title = LOGIN.linkTitle;
    this.token = new URLSearchParams(window.location.search).get('t');
    // Out of the address bar and history.
    history.replaceState(null, '', window.location.pathname);
    if (!this.token) void this.toLogin('expired');
  }

  private toLogin(login: string): Promise<boolean> {
    return this.router.navigate(['/login'], { queryParams: { login } });
  }

  // Only 410 means the link is spent or expired. Any other failure keeps the token for a retry.
  protected async confirm(): Promise<void> {
    this.busy.set(true);
    try {
      await this.api.send('POST', AUTH.link, Ok, { t: this.token });
      window.location.replace(document.baseURI);
    } catch (e) {
      if (e instanceof ApiError && e.status === 410) await this.toLogin('expired');
      else if (e instanceof ApiError && e.status === 429) await this.toLogin('slow');
      else this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }
}
