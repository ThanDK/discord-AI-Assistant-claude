import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { API, GameRepos, Memory, ProgressState } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { AppStore } from '../../core/state/app.store';
import { memoryNeeds, readyLines, type BotNow } from './director-ready';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// The director page's one store (Fable's audit of 2026-11-14): the readiness card and the cards below it read
// the same answers, so the list at the top never says "not ready" of a card that already says ready. Loaded
// together, and again after anything the page does. While the app prepares the game repositories it asks
// again every two seconds, and stops when that is done or the page is left.
@Injectable()
export class DirectorStore {
  private readonly api = inject(ApiClient);
  private readonly app = inject(AppStore);
  readonly memory = signal<Memory | null>(null);
  readonly repos = signal<GameRepos | null>(null);
  readonly state = signal<ProgressState | null>(null);
  readonly errors = signal<{ memory?: string; repos?: string; state?: string }>({});
  // The bot as the frame of every page has it: running, since when, and whether a restart is owed.
  private readonly bot = computed<BotNow>(() => { const s = this.app.state(); return s ? { running: s.status.running, since: s.status.since, needsRestart: s.needsRestart } : null; });
  // The app's first answer from the bot's script is on its way (core/state/bot-status.ts): the lines below cannot
  // say yet whether a restart is owed, so the cards say "ready" only once it has come.
  readonly checking = computed(() => this.app.botClass() === 'checking');
  readonly ready = computed(() => readyLines(this.memory(), this.repos(), this.state(), this.bot()));
  // What the memory card is drawn from: the very lines the readiness card shows for it.
  readonly memoryNeeds = computed(() => memoryNeeds(this.memory(), this.state(), this.bot()));
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWatching());
  }

  async load(): Promise<void> {
    const [m, g, s] = await Promise.allSettled([
      this.api.send('GET', API.memory, Memory),
      this.api.send('GET', API.gameRepos, GameRepos),
      this.api.send('GET', API.progressState, ProgressState),
    ]);
    this.memory.set(m.status === 'fulfilled' ? m.value : null);
    this.repos.set(g.status === 'fulfilled' ? g.value : null);
    this.state.set(s.status === 'fulfilled' ? s.value : null);
    this.errors.set({
      ...(m.status === 'rejected' ? { memory: message(m.reason) } : {}),
      ...(g.status === 'rejected' ? { repos: message(g.reason) } : {}),
      ...(s.status === 'rejected' ? { state: message(s.reason) } : {}),
    });
    if (this.repos()?.preparing) this.watch();
    else this.stopWatching();
  }

  // The click starts the work and the app answers at once (202): the card says it is preparing and asks
  // again until it is done. Another preparation already running is a 409, said by the caller.
  async prepareRepos(): Promise<void> {
    this.repos.set(await this.api.send('POST', API.gameReposSetup, GameRepos, {}));
    this.watch();
  }

  async setupMemory(): Promise<Memory> {
    const r = await this.api.send('POST', API.memorySetup, Memory, {});
    await this.load();
    return r;
  }

  private watch(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.poll(); }, 2000);
  }
  private stopWatching(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
  private async poll(): Promise<void> {
    try {
      const g = await this.api.send('GET', API.gameRepos, GameRepos);
      this.repos.set(g);
      if (!g.preparing) { this.stopWatching(); await this.load(); }
    } catch (e) {
      this.stopWatching();
      this.errors.set({ ...this.errors(), repos: message(e) });
    }
  }
}
