import { Injectable, computed, inject, signal } from '@angular/core';
import { API, AUTH, AppState, Ok, StatusAnswer } from '../../../../../lib/contract/app';
import { ApiClient, ApiError } from '../api/api-client';
import { SHELL } from '../i18n/text';
import { SettingsStore } from '../settings/settings.store';
import { Dialogs } from '../ui/dialogs';
import { Notify } from '../ui/notify';
import { pendingKey } from './address';
import { botClassOf, type BotClass } from './bot-status';

export type BotCommand = 'start' | 'stop' | 'restart';

// What every page reads: the last GET /api/state, kept fresh by a poll. A file changing on disk (a
// pairing request, another owner's save) changes stateVersion, and then everything is read again.
@Injectable({ providedIn: 'root' })
export class AppStore {
  private readonly api = inject(ApiClient);
  private readonly settings = inject(SettingsStore);
  private readonly notify = inject(Notify);
  private readonly dialogs = inject(Dialogs);

  readonly state = signal<AppState | null>(null);
  // Read this for anything that counts down: it moves with the poll.
  readonly now = signal(Date.now());
  // 'checking' until the app has had its first answer from the bot's script (core/state/bot-status.ts): the
  // poll right after the frame opens brings it.
  readonly botClass = computed<BotClass>(() => botClassOf(this.state()?.status));
  readonly botText = computed(() => ({ on: SHELL.online, mid: SHELL.starting, off: SHELL.offline, checking: SHELL.checking })[this.botClass()]);

  private timer: ReturnType<typeof setInterval> | null = null;
  // A tab opened or left in the background polls nothing, so it asks again when it is looked at.
  private readonly onVisible = () => {
    if (!document.hidden) void this.poll();
  };
  private version: string | null = null;

  async signInFromAddress(): Promise<void> {
    const key = pendingKey();
    if (key) await this.api.send('POST', AUTH.key, Ok, { key }).catch(e => this.notify.error(e));
  }

  private opening: Promise<unknown> | null = null;

  // Opening the app is one round trip (docs/ADR-006): the state says who is signed in, a 401 meaning nobody,
  // and the settings load beside it. Over Funnel each request costs about 0.25 s, and it used to be three in
  // a row: /api/me, then the settings, then the state. Any other error opens the frame, which shows it.
  async open(): Promise<boolean> {
    await this.signInFromAddress();
    const state = this.reload();
    this.opening = Promise.all([state, this.settings.load()]);
    this.opening.catch(() => undefined);
    try {
      await state;
      return true;
    } catch (e) {
      return !(e instanceof ApiError && e.status === 401);
    }
  }

  // What the frame waits for before it shows anything: the state and the settings, or the error that
  // stopped them.
  async ready(): Promise<void> {
    const opening = this.opening ?? Promise.all([this.reload(), this.settings.load()]);
    this.opening = null;
    await opening;
  }

  async reload(): Promise<void> {
    this.state.set(await this.api.send('GET', API.state, AppState));
  }

  startPolling(): void {
    this.stopPolling();
    this.timer = setInterval(() => void this.poll(), 15_000);
    document.addEventListener('visibilitychange', this.onVisible);
    // The state brought the bot's last known status; ask for a fresh one now (docs/ADR-006).
    void this.poll();
  }

  stopPolling(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  async poll(): Promise<void> {
    if (!this.state() || document.hidden) return;
    this.now.set(Date.now());
    try {
      const r = await this.api.send('GET', API.status, StatusAnswer);
      const next = r.stateVersion ?? null;
      if (this.version && next && next !== this.version) {
        this.version = next;
        await this.reload();
        await this.settings.load().catch(() => undefined);
        return;
      }
      this.version = next ?? this.version;
      // needsRestart comes with the status it was worked out from: a page that opened while the app was still
      // checking had none, and its restart button would otherwise wait for the next full reload.
      this.state.update(s => (s ? { ...s, status: r.bot, needsRestart: r.needsRestart ?? s.needsRestart, remote: { ...s.remote, ...r.remote }, slash: r.slash } : s));
    } catch {
      // The next poll tries again, and a real problem shows on the next thing the owner does. A page still
      // checking stays so until then: the poll every 15 s and the one when a hidden tab is looked at again.
    }
  }

  // Start and restart need a few seconds to reach Discord, so the poll looks again sooner.
  async bot(cmd: BotCommand): Promise<void> {
    if (cmd === 'stop' && !(await this.dialogs.ask({ title: SHELL.stopTitle, text: SHELL.stopText, okLabel: SHELL.stop, danger: true }))) return;
    // A restart takes the bot away for a moment and ends whatever it is doing: asked first, like a stop.
    if (cmd === 'restart' && !(await this.dialogs.ask({ title: SHELL.restartTitle, text: SHELL.restartText, okLabel: SHELL.restart }))) return;
    this.notify.ok(SHELL.doing[cmd]);
    try {
      // The server says when a /progress-record round is under way, and the owner is asked once more.
      const r = await this.api.withCutoffConfirm('POST', API.bot(cmd), StatusAnswer.pick({ bot: true }), {}, SHELL.roundTitle, SHELL[cmd === 'stop' ? 'stop' : 'restart']);
      if (!r) return;
      this.state.update(s => (s ? { ...s, status: r.bot, needsRestart: false } : s));
      this.notify.ok(cmd === 'stop' ? SHELL.stopped : SHELL.started);
      if (cmd !== 'stop') {
        setTimeout(() => void this.poll(), 9_000);
        setTimeout(() => void this.poll(), 18_000);
      }
    } catch (e) {
      this.notify.error(e);
    }
  }

  async logout(): Promise<void> {
    await this.api.send('POST', AUTH.logout, Ok, {});
    this.stopPolling();
    this.state.set(null);
  }

  nameOf(id: string): string {
    const s = this.state();
    return s?.users.find(u => u.id === id)?.name || s?.pending.find(p => p.senderId === id)?.name || id;
  }

  channelName(id: string): string {
    return this.state()?.channels.find(c => c.id === id)?.name ?? id;
  }
}
