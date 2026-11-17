import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { API, AccountSwitch, ClaudeAccount, ClaudeInfo } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { BOT, infoRows } from '../../core/i18n/bot';
import { clock } from '../../core/i18n/text';
import { AppStore } from '../../core/state/app.store';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Help } from '../../core/ui/pieces';
import { SettingsStore } from '../../core/settings/settings.store';

// The Claude account the bot runs on, always in view (ADR-018 cases 1 to 3, ADR-019 A1 and A2): which account
// (masked by discord-bot.ps1), how it is signed in, the plan and Claude Code's version as Claude Code itself says
// them (ADR-021, asked apart: about 2 seconds), and whether the bot shares this PC user's Claude Code login. The switch button opens setup-claude-login.cmd in a window on the PC, so it is
// there only when this page is open on that PC; elsewhere one line says where to do it.
@Component({
  selector: 'app-account-card',
  imports: [Help, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head"><b>{{ t.accountTitle }}</b><app-help #h /></div>
      @if (h.open()) { @for (line of t.switchHelp; track line) { <p class="help-text">{{ line }}</p> } }
      @if (account(); as a) {
        <div class="row"><div class="main-text"><div class="title">{{ t.accountWho }}</div></div>
          <span>{{ a.account || t.accountNone }}@if (orgShown(); as o) { {{ ' · ' + o }} }</span></div>
        <div class="row"><div class="main-text"><div class="title">{{ t.accountLogin }}</div></div>
          <span>{{ a.installed === false ? t.notInstalled : a.readable === false ? t.unreadable : !a.loggedIn ? t.notLoggedIn : a.subscription ? t.loginSubscription : t.loginOther(a.authMethod ?? '') }}</span></div>
      }
      <div class="row"><div class="main-text"><div class="title">{{ t.accountPlan }}</div></div>
        <span>{{ infoRows().plan }}</span></div>
      <div class="row"><div class="main-text"><div class="title">{{ t.accountVersion }}</div></div>
        <span>{{ infoRows().version }}</span></div>
      @if (account(); as a) {
        <div class="row"><div class="main-text"><div class="title">{{ t.accountFolder }}</div></div>
          <span>{{ a.folder === 'own' ? t.folderOwn : t.folderShared }}</span></div>
      }
      @if (error()) { <div class="notice warn">{{ t.accountError(error()) }}</div> }
      <div class="btn-row">
        @if (account()?.checkedAt; as at) { <span class="hint">{{ t.checkedAt(time(at)) }}</span> }
        <button matButton type="button" [disabled]="busy()" (click)="load(true)">{{ t.recheck }}</button>
        @if (local()) {
          <button matButton="outlined" type="button" [disabled]="running() || checking() || busy()" (click)="switchAccount()">{{ t.switchButton }}</button>
          @if (running()) { <span class="hint">{{ t.stopFirst }}</span> }
        }
      </div>
      @if (!local()) { <p class="hint">{{ t.switchAtPc }}</p> }
      @if (opened()) { <p class="hint">{{ t.switchFollow }}</p> }
    </section>
  `,
})
export class AccountCard {
  private readonly api = inject(ApiClient);
  private readonly app = inject(AppStore);
  private readonly dialogs = inject(Dialogs);
  private readonly notify = inject(Notify);
  private readonly settings = inject(SettingsStore);
  protected readonly t = BOT;
  protected readonly time = clock;
  protected readonly account = signal<ClaudeAccount | null>(null);
  protected readonly error = signal('');
  protected readonly info = signal<ClaudeInfo | null>(null);
  protected readonly infoError = signal('');
  // What the plan and version rows say: Claude Code's answer, or why there is none yet (core/i18n/bot.ts).
  protected readonly infoRows = computed(() => infoRows(this.info(), this.infoError()));
  protected readonly busy = signal(false);
  // The window was opened: the line saying what to do next stays until the account is checked again.
  protected readonly opened = signal(false);
  // A computed, so the poll that replaces the whole state does not wake the effect below each time.
  protected readonly running = computed(() => this.app.state()?.status?.running === true);
  // The app's first answer from the bot's script is on its way: the bot may run, so the switch waits for it.
  protected readonly checking = computed(() => this.app.botClass() === 'checking');
  protected readonly local = computed(() => this.app.state()?.me.local === true);
  // The organization only when it says more than the account: Claude names a personal one after the e-mail.
  protected readonly orgShown = computed(() => {
    const a = this.account();
    return a?.org && !(a.account && a.org.includes(a.account)) ? a.org : '';
  });
  private loaded = false;
  // null: not known yet. Nothing is recorded while the app is still checking, or the first answer that the bot
  // runs would look like a start and ask Claude Code afresh on every page that opened before it.
  private wasRunning: boolean | null = null;

  constructor() {
    // The first check when the card opens, and a fresh one each time the bot starts: a start may follow a switch
    // made at the PC. Only `running` and `checking` are read here; the rest runs untracked, so the effect never
    // wakes itself.
    effect(() => {
      const running = this.running();
      const known = !this.checking();
      untracked(() => {
        const started = known && running && this.wasRunning === false;
        if (known) this.wasRunning = running;
        if (!this.loaded || started) {
          this.loaded = true;
          void this.load(started);
        }
      });
    });
  }

  // The check starts PowerShell and the CLI (about a second); the page does not wait for it. A failed check
  // clears what was shown, so an account from before a switch is never left on the card.
  protected async load(fresh: boolean): Promise<void> {
    this.busy.set(true);
    // Asked at the same time as the account, and shown on its own when it comes (it takes longer).
    const info = this.loadInfo(fresh);
    try {
      this.account.set(await this.api.send('GET', fresh ? API.claudeAccountFresh : API.claudeAccount, ClaudeAccount));
      this.error.set('');
      if (fresh) this.opened.set(false);
    } catch (e) {
      this.account.set(null);
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      await info;
      this.busy.set(false);
    }
  }

  // A fresh ask clears what was shown, so a plan from before a switch is never left on the card.
  private async loadInfo(fresh: boolean): Promise<void> {
    if (fresh) this.info.set(null);
    this.infoError.set('');
    try {
      const info = await this.api.send('GET', fresh ? API.claudeInfoFresh : API.claudeInfo, ClaudeInfo);
      this.info.set(info);
      // A new answer may be a new list of models: the bot's choices of model are made from it (ADR-021).
      if (fresh && info.answered) void this.settings.reloadSchema().catch(() => {});
    } catch (e) {
      this.info.set(null);
      this.infoError.set(e instanceof Error ? e.message : String(e));
    }
  }

  // Asked first: the account in use is signed out, and with a shared folder so is this Windows user's Claude Code.
  protected switchAccount(): Promise<void> {
    return this.notify.run('claude-account-switch', async () => {
      const a = this.account();
      const notes = a?.folder === 'own' ? [] : [BOT.switchShared];
      if (!(await this.dialogs.ask({ title: BOT.switchAsk, text: BOT.switchText(a?.account ?? ''), notes, okLabel: BOT.switchOk, danger: true }))) return;
      const r = await this.api.send('POST', API.claudeAccountSwitch, AccountSwitch);
      this.opened.set(r.opened);
      this.notify.ok(r.opened ? BOT.switchOpened : BOT.switchSafe);
    });
  }
}
