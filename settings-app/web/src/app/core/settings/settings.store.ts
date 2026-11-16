import { Injectable, computed, inject, signal } from '@angular/core';
import { API, SchemaInfo, SettingsValues } from '../../../../../lib/contract/app';
import { ApiClient } from '../api/api-client';
import { SettingsDraft } from './draft';

// SettingsDraft holds the data and knows nothing of Angular. This tells the pages when it changed: every
// change bumps `rev`, and whatever reads the draft inside a computed() reads `rev` too.
@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly api = inject(ApiClient);
  readonly draft = new SettingsDraft();
  readonly rev = signal(0);
  readonly loaded = computed(() => this.rev() >= 0 && this.draft.loaded);
  readonly dirtyPaths = computed(() => {
    this.rev();
    return this.draft.dirtyPaths();
  });

  constructor() {
    window.addEventListener('beforeunload', e => {
      if (this.draft.dirtyPaths().length) e.preventDefault();
    });
  }

  async load(): Promise<void> {
    const [info, values] = await Promise.all([this.draft.hasSchema ? null : this.api.send('GET', API.schema, SchemaInfo), this.api.send('GET', API.settings, SettingsValues)]);
    if (info) this.draft.setSchema(info);
    this.draft.setValues(values);
    this.touch();
  }

  // ADR-021: the schema again, after Claude Code was asked afresh: its list of models may have changed, and the
  // choices of the bot's model come from it. An unchanged schema costs a 304 (its ETag).
  async reloadSchema(): Promise<void> {
    this.draft.setSchema(await this.api.send('GET', API.schema, SchemaInfo));
    this.touch();
  }

  // Changes the draft and tells the pages.
  change(work: (d: SettingsDraft) => void): void {
    work(this.draft);
    this.touch();
  }

  touch(): void {
    this.rev.update(n => n + 1);
  }
}
