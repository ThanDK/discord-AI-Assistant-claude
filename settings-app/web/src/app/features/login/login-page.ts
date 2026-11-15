import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { AUTH, AuthMethods, Ok } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { LOGIN } from '../../core/i18n/login';
import { Chip } from '../../core/ui/pieces';

// "Login with Discord" when this address is registered for it. The DM link stays as the fallback until
// OAuth is set up everywhere, and the Funnel door is Discord-only.
@Component({
  selector: 'app-login-page',
  imports: [Chip, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="login">
      <section class="card login-card">
        <app-chip icon="bot" [large]="true" />
        <h1>{{ t.title }}</h1>
        <p class="lead">{{ t.lead }}</p>
        @if (message(); as text) { <div class="notice" [class.warn]="login() !== 'out'">{{ text }}</div> }
        <!-- Neither way is offered here (the public door, with Login with Discord not set for this address): said, with what to do. -->
        @if (!discord() && !dm()) { <div class="notice warn">{{ t.noWay }}</div> }
        @if (discord()) {
          <a matButton="filled" [href]="start">{{ t.discord }}</a>
          <p class="hint">{{ t.discordHelp }}</p>
        }
        @if (dm()) {
          <details [open]="!discord()">
            <summary>{{ t.dmTitle }}</summary>
            <form class="input-row" (submit)="send($event, who.value)">
              <input #who class="plain-input" type="text" required autocomplete="username" autocapitalize="off" spellcheck="false" [placeholder]="t.who" [attr.aria-label]="t.who" />
              <button matButton="outlined" type="submit" [disabled]="busy()">{{ t.send }}</button>
            </form>
            <div aria-live="polite">
              @if (sent()) {
                <div class="notice ok">{{ t.sent }}</div>
                <div class="notice">{{ t.sentHelp }}</div>
              }
              @if (error(); as e) { <div class="notice danger">{{ e }}</div> }
            </div>
            <p class="hint">{{ t.dmHelp }}</p>
          </details>
        }
      </section>
    </div>
  `,
})
export class LoginPage implements OnInit {
  // From the address: ?login=denied|failed|slow|out|expired|key.
  readonly login = input<string | undefined>();

  private readonly api = inject(ApiClient);
  protected readonly t = LOGIN;
  protected readonly start = AUTH.discordStart;
  protected readonly discord = signal(false);
  protected readonly dm = signal(true);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected message(): string | undefined {
    const reason = this.login();
    return reason && Object.hasOwn(LOGIN.reasons, reason) ? LOGIN.reasons[reason] : undefined;
  }

  ngOnInit(): void {
    document.title = LOGIN.title;
    void this.api.send('GET', AUTH.methods, AuthMethods).then(m => {
      this.discord.set(!!m.discord);
      this.dm.set(m.dm !== false);
    }, () => undefined);
  }

  protected async send(e: Event, who: string): Promise<void> {
    e.preventDefault();
    this.busy.set(true);
    this.error.set(null);
    this.sent.set(false);
    try {
      await this.api.send('POST', AUTH.dm, Ok, { who: who.trim() });
      this.sent.set(true);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
    } finally {
      this.busy.set(false);
    }
  }
}
