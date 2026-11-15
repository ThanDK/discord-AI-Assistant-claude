import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { API, ClaudeAccount } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { BOT } from '../../core/i18n/bot';

// The Claude account the bot runs on, always in view (ADR-018 cases 1 to 3): how it is signed in, the plan as
// Claude Code names it, and whether the bot shares this PC user's Claude Code login. Switching is done at the
// PC, with setup-claude-login.cmd: this card only says how, and never signs anything out.
@Component({
  selector: 'app-account-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head"><b>{{ t.accountTitle }}</b></div>
      @if (account(); as a) {
        <div class="row"><div class="main-text"><div class="title">{{ t.accountLogin }}</div></div>
          <span>{{ a.installed === false ? t.notInstalled : a.readable === false ? t.unreadable : !a.loggedIn ? t.notLoggedIn : a.subscription ? t.loginSubscription : t.loginOther(a.authMethod ?? '') }}</span></div>
        <div class="row"><div class="main-text"><div class="title">{{ t.accountPlan }}</div></div>
          <span>{{ t.planWords(a.subscriptionType ?? '') }}</span></div>
        <div class="row"><div class="main-text"><div class="title">{{ t.accountFolder }}</div></div>
          <span>{{ a.folder === 'own' ? t.folderOwn : t.folderShared }}</span></div>
      } @else if (error()) {
        <div class="notice warn">{{ t.accountError(error()) }}</div>
      }
      <details>
        <summary>{{ t.switchTitle }}</summary>
        <ol class="steps">
          @for (s of t.switchSteps; track s) { <li>{{ s }}</li> }
        </ol>
        @if (account()?.folder !== 'own') { <div class="notice warn">{{ t.switchShared }}</div> }
        <p class="hint">{{ t.switchPhone }}</p>
      </details>
    </section>
  `,
})
export class AccountCard implements OnInit {
  private readonly api = inject(ApiClient);
  protected readonly t = BOT;
  protected readonly account = signal<ClaudeAccount | null>(null);
  protected readonly error = signal('');

  ngOnInit(): void {
    // The check starts PowerShell and the CLI (about a second); the page does not wait for it.
    void this.api.send('GET', API.claudeAccount, ClaudeAccount).then(a => this.account.set(a), e => this.error.set(e instanceof Error ? e.message : String(e)));
  }
}
