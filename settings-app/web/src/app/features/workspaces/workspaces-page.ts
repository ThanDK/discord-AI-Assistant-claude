import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { API, Botctl, ClaudeMd, Ok, Preflight, WorkspaceCreated, WorkspaceRemoved, Workspaces } from '../../../../../lib/contract/app';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { WORKSPACES } from '../../core/i18n/workspaces';
import { Dialogs } from '../../core/ui/dialogs';
import { Notify } from '../../core/ui/notify';
import { Empty, Help, Icon } from '../../core/ui/pieces';
import { MdData, MdDialog, PreflightData, PreflightDialog } from './workspace-dialogs';
import { opView, workspaceRow } from './workspace-view';

type Row = ReturnType<typeof workspaceRow>;

// Prepare the folders the bot can work in, each with its own CLAUDE.md, locked settings.json and guard
// policy, and switch the bot to one. The app runs a switch in the background (lib/botctl.ts); this follows it.
@Component({
  selector: 'app-workspaces-page',
  imports: [Empty, Help, Icon, MatButtonModule, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspaces-page.html',
})
export class WorkspacesPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly dialogs = inject(Dialogs);
  private readonly notify = inject(Notify);
  protected readonly t = WORKSPACES;

  protected readonly list = signal<Workspaces | null>(null);
  protected readonly failed = signal(false);
  private readonly ctl = signal<Botctl | null>(null);
  private readonly now = signal(Date.now());
  protected readonly op = computed(() => opView(this.ctl(), this.now()));
  protected readonly busy = computed(() => this.ctl()?.current?.state === 'running' || this.ctl()?.busy === true);
  protected readonly rows = computed(() => {
    const w = this.list();
    return (w?.workspaces ?? []).map(x => workspaceRow(x, w?.switchable));
  });
  protected readonly template = signal('blank');
  private timer: ReturnType<typeof setTimeout> | null = null;
  private gone = false;

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.gone = true;
    if (this.timer) clearTimeout(this.timer);
  }

  // While a switch runs the page follows it, then shows the result.
  private async load(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    const [list, ctl] = await Promise.all([
      this.api.send('GET', API.workspaces, Workspaces).catch(e => {
        this.notify.error(e);
        return null;
      }),
      this.api.send('GET', API.botctl, Botctl).catch(() => null),
    ]);
    if (this.gone) return;
    this.failed.set(!list);
    if (list) this.list.set(list);
    this.ctl.set(ctl);
    this.now.set(Date.now());
    if (this.busy()) this.timer = setTimeout(() => void this.load(), 2_000);
  }

  protected create(id: HTMLInputElement, label: HTMLInputElement): Promise<void> {
    return this.notify.run('create', async () => {
      const name = id.value.trim();
      if (!name) throw new Error(WORKSPACES.needId);
      const r = await this.api.send('POST', API.workspaces, WorkspaceCreated, { id: name, label: label.value.trim(), template: this.template() });
      this.notify.ok(WORKSPACES.created(r.workspace.id));
      id.value = '';
      label.value = '';
      await this.load();
    });
  }

  protected claude(w: Row): Promise<void> {
    return this.notify.run('md', async () => {
      const md = await this.api.send('GET', API.claudeMd(w.id), ClaudeMd);
      this.dialog.open<MdDialog, MdData>(MdDialog, { data: { id: w.id, label: w.label, md }, width: 'min(92vw, 760px)' });
    });
  }

  protected preflight(w: Row): Promise<void> {
    return this.notify.run('preflight', async () => {
      const result = await this.api.send('GET', API.preflight(w.id), Preflight);
      this.dialog.open<PreflightDialog, PreflightData>(PreflightDialog, { data: { label: w.label, result }, width: 'min(92vw, 560px)' });
    });
  }

  protected rename(w: Row): Promise<void> {
    return this.notify.run('rename', async () => {
      const a = await this.dialogs.askMore({ title: WORKSPACES.renameTitle(w.id), field: { label: WORKSPACES.label, value: w.label, max: 40 }, okLabel: WORKSPACES.save });
      if (!a) return;
      await this.api.send('PATCH', API.workspace(w.id), Ok, { label: a.value });
      await this.load();
    });
  }

  protected switchTo(w: Row): Promise<void> {
    return this.notify.run('switch', async () => {
      const a = await this.dialogs.askMore({
        title: WORKSPACES.switchTitle(w.label), text: WORKSPACES.switchText(w.path), notes: w.legacy ? [] : [WORKSPACES.trust],
        check: { label: WORKSPACES.resume }, okLabel: WORKSPACES.switchOk,
      });
      if (!a) return;
      if (await this.activate(w, { resume: a.checked ? 'auto' : 'fresh' })) {
        this.notify.ok(WORKSPACES.switching(w.id));
        await this.load();
      }
    });
  }

  // The bot used a tool a moment ago: it may be in the middle of an answer. False: not started.
  private async activate(w: Row, body: Record<string, unknown>): Promise<boolean> {
    try {
      await this.api.send('POST', API.activate(w.id), Ok, body);
      return true;
    } catch (e) {
      const busy = e instanceof ApiError && e.status === 409 && !!(e.data as { busy?: unknown } | null)?.busy;
      if (!busy || body['force']) throw e;
      if (!(await this.dialogs.ask({ title: WORKSPACES.busyTitle, text: WORKSPACES.busyText((e as ApiError).message), okLabel: WORKSPACES.busyOk, danger: true }))) return false;
      return this.activate(w, { ...body, force: true });
    }
  }

  protected move(w: Row): Promise<void> {
    return this.notify.run('move', async () => {
      if (!(await this.dialogs.ask({ title: WORKSPACES.moveTitle(w.label), text: WORKSPACES.moveText(w.path, this.list()?.root ?? '', w.id), okLabel: WORKSPACES.moveOk }))) return;
      await this.api.send('POST', API.move(w.id), Ok, {});
      this.notify.ok(WORKSPACES.moving(w.id));
      await this.load();
    });
  }

  protected remove(w: Row): Promise<void> {
    return this.notify.run('remove', async () => {
      if (!(await this.dialogs.ask({ title: WORKSPACES.removeTitle(w.label), text: WORKSPACES.removeText(w.path), okLabel: WORKSPACES.remove, danger: true }))) return;
      const r = await this.api.send('DELETE', API.workspace(w.id), WorkspaceRemoved);
      this.notify.ok(WORKSPACES.removed(w.id, r.path ?? w.path));
      await this.load();
    });
  }

  protected resolve(action: string): Promise<void> {
    return this.notify.run('resolve', async () => {
      await this.api.send('POST', API.botctlResolve, Ok, { action });
      this.notify.ok(action === 'dismiss' ? WORKSPACES.dismissed : WORKSPACES.resolving);
      await this.load();
    });
  }
}
