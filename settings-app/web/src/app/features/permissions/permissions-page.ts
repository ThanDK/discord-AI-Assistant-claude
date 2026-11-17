import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { API, PermissionsSaved } from '../../../../../lib/contract/app';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { PERMISSIONS } from '../../core/i18n/permissions';
import { AppStore } from '../../core/state/app.store';
import { wordAsRunning } from '../../core/state/bot-status';
import { Notify } from '../../core/ui/notify';
import { Help, Icon } from '../../core/ui/pieces';
import { ListId, PermissionDraft, draftOf, sameDraft, withRule, withoutRule } from './permission-draft';

@Component({
  selector: 'app-permissions-page',
  imports: [Help, Icon, MatButtonModule, MatButtonToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = s();
    <section class="card">
      <div class="card-head"><h2>{{ t.presets }}</h2><app-help #h1 /></div>
      @if (h1.open()) { <p class="help-text">{{ t.presetsLead(askHint()) }} · {{ t.afterRestart }}</p> }
      @if (draft(); as d) {
        @for (p of presets(); track p.id) {
          <div class="row">
            <div class="main-text">
              <div class="field-head"><span class="title">{{ p.label }}</span><app-help #h /></div>
              @if (h.open()) { <div class="sub mono">{{ p.rules }}</div> }
            </div>
            <mat-button-toggle-group hideSingleSelectionIndicator [value]="d.presets[p.id]" [aria-label]="p.label" (change)="setPreset(p.id, $event.value)">
              @for (l of t.lists; track l.id) { <mat-button-toggle [value]="l.id">{{ l.label }}</mat-button-toggle> }
            </mat-button-toggle-group>
          </div>
        }
      }
    </section>

    <section class="card">
      <div class="card-head"><h2>{{ t.custom }}</h2><app-help #h2 /></div>
      @if (h2.open()) { <p class="help-text">{{ t.customLead }} · {{ t.everyRole }} · {{ t.afterRestart }}</p> }
      @if (draft(); as d) {
        <div class="grid cols-3">
          @for (l of t.lists; track l.id) {
            <div>
              <h3>{{ l.label }}</h3>
              @for (r of d.custom[l.id]; track r) {
                <div class="list-item">
                  <span class="mono grow">{{ r }}</span>
                  @if (isBroad(l.id, r)) { <span class="badge danger">{{ t.tooBroad }}</span> }
                  <button type="button" class="icon-action" [attr.aria-label]="r" (click)="removeRule(l.id, r)"><app-icon name="x" /></button>
                </div>
              }
              <div class="input-row">
                <input #box class="plain-input" type="text" autocomplete="off" spellcheck="false" [placeholder]="t.addRule" [attr.aria-label]="t.addRule + ' ' + l.label" (keydown.enter)="addRule(l.id, box)" />
                <button matButton="outlined" type="button" [attr.aria-label]="t.addRule + ' ' + l.label" (click)="addRule(l.id, box)">{{ t.add }}</button>
              </div>
            </div>
          }
        </div>
      }
    </section>

    <section class="card">
      <details [open]="notLocked().length > 0">
        <summary>
          <b>{{ t.lockTitle }}</b>
          @if (notLocked().length) { <span class="badge danger">{{ t.lockMissing(notLocked().length) }}</span> } @else { <span class="badge dev">{{ t.lockAll(t.lockItems.length) }}</span> }
        </summary>
        <p class="hint">{{ t.lockLead }}</p>
        @for (item of t.lockItems; track item.id) {
          <div class="row">
            <div class="main-text">{{ item.label }}</div>
            @if (state.lockdown[item.id]) { <span class="badge dev">{{ t.locked }}</span> } @else { <span class="badge danger">{{ t.notLocked }}</span> }
          </div>
        }
      </details>
    </section>

    <!-- The same bar as every other page: it shows once something here differs from what is saved. -->
    <!-- Another owner saved first (409): the bar says so where the owner just pressed, and offers the latest. -->
    @if (dirty()) {
      <div class="savebar sticky" role="status">
        @if (conflict(); as said) {
          <b class="grow">{{ said }}</b>
          <button matButton="filled" type="button" (click)="loadLatest()">{{ t.reload }}</button>
        } @else {
          <b class="grow">{{ t.unsaved }}</b>
          <button matButton type="button" (click)="discard()">{{ t.discard }}</button>
          <button matButton="filled" type="button" (click)="save()">{{ t.save }}</button>
        }
      </div>
    }
  `,
})
export class PermissionsPage {
  private readonly app = inject(AppStore);
  private readonly api = inject(ApiClient);
  private readonly notify = inject(Notify);
  protected readonly t = PERMISSIONS;
  protected readonly s = computed(() => this.app.state()!);
  protected readonly draft = signal<PermissionDraft | null>(null);
  private seen: PermissionDraft | null = null;
  // What the draft was started from, sent as `from` (ADR-020 C1). Not `seen`: that follows every reload of the
  // state, also under edits kept here, and would then hide a save another owner made meanwhile.
  private base: PermissionDraft | null = null;
  // The server's sentence when another owner saved first, or null.
  protected readonly conflict = signal<string | null>(null);
  // What the server has, to tell whether this page holds an edit of its own.
  private readonly saved = computed(() => draftOf(this.s().permissions));
  protected readonly dirty = computed(() => {
    const d = this.draft();
    return !!d && !sameDraft(d, this.saved());
  });

  protected readonly presets = computed(() => Object.entries(this.s().permissions.presets).map(([id, p]) => ({ id, label: p.label, rules: p.rules.join('   ') })));
  protected readonly notLocked = computed(() => PERMISSIONS.lockItems.filter(i => !this.s().lockdown[i.id]));
  protected readonly askHint = computed(() => (this.s().config.permissionMode === 'dontAsk' ? PERMISSIONS.askDontAsk : PERMISSIONS.askManual));
  private readonly broad = computed(() => new Set((this.s().permissions.broad ?? []).map(b => `${b.list}:${b.rule}`)));

  constructor() {
    // What another owner saved shows here, unless this page has edits of its own: those stay.
    effect(() => {
      const saved = draftOf(this.s().permissions);
      // Untracked: this effect sets the draft, so depending on it would run it for ever.
      untracked(() => {
        const current = this.draft();
        if (!current || !this.seen || sameDraft(current, this.seen)) {
          this.draft.set(saved);
          this.base = saved;
          this.conflict.set(null);
        }
        this.seen = saved;
      });
    });
  }

  protected isBroad(list: string, rule: string): boolean {
    return this.broad().has(`${list}:${rule}`);
  }

  protected setPreset(id: string, mode: string): void {
    this.draft.update(d => (d ? { ...d, presets: { ...d.presets, [id]: mode } } : d));
  }

  protected addRule(list: ListId, box: HTMLInputElement): void {
    const d = this.draft();
    if (!d || !box.value.trim()) return;
    const next = withRule(d, list, box.value);
    if (!next) {
      this.notify.ok(PERMISSIONS.duplicate);
      return;
    }
    this.draft.set(next);
    box.value = '';
    box.focus();
  }

  protected removeRule(list: ListId, rule: string): void {
    this.draft.update(d => (d ? withoutRule(d, list, rule) : d));
  }

  protected discard(): void {
    this.draft.set(this.saved());
    this.base = this.saved();
  }

  // The rules as they are now, this page's own edits dropped: the owner makes them again on what the other saved.
  protected loadLatest(): Promise<void> {
    return this.notify.run('load-permissions', async () => {
      await this.app.reload();
      this.conflict.set(null);
      this.discard();
      this.seen = this.saved();
    });
  }

  protected save(): Promise<void> {
    return this.notify.run('save-permissions', async () => {
      const d = this.draft();
      if (!d) return;
      const r = await this.api.withConfirm('PUT', API.permissions, PermissionsSaved, { presets: d.presets, custom: d.custom, from: this.base ?? undefined })
        .catch((e: unknown) => {
          if (!(e instanceof ApiError) || e.status !== 409) throw e;
          this.conflict.set(e.message);
          return null;
        });
      if (!r) return;
      // While the app is still checking the bot, worded for one that runs (core/state/bot-status.ts).
      this.notify.ok(!r.restart ? PERMISSIONS.noChange : wordAsRunning(this.s().status) ? PERMISSIONS.savedOn : PERMISSIONS.savedOff);
      this.seen = null;
      this.draft.set(null);
      await this.app.reload();
    });
  }
}
