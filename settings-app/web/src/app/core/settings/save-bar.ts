import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { FIELD_TEXT } from '../i18n/text';
import { PAGE_OF_GROUP } from './schema';
import { SettingsSave } from './settings-save';
import { SettingsStore } from './settings.store';

// Unsaved edits from any page, each one link away from its field.
@Component({
  selector: 'app-save-bar',
  imports: [MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      <div class="savebar" role="status">
        <div class="grow">
          <b>{{ t.saveCount(items().length) }}</b>
          <div class="names">
            @for (i of items(); track i.path) { <a [routerLink]="['/', i.page]">{{ i.title }}</a> }
          </div>
        </div>
        <button matButton type="button" (click)="discard()">{{ t.discardAll }}</button>
        <button matButton="filled" type="button" (click)="save.save()">{{ t.save }}</button>
      </div>
    }
  `,
})
export class SaveBar {
  private readonly store = inject(SettingsStore);
  protected readonly save = inject(SettingsSave);
  protected readonly t = FIELD_TEXT;
  protected readonly items = computed(() => this.store.dirtyPaths().map(path => {
    const leaf = this.store.draft.leaf(path);
    return { path, title: leaf?.meta.title ?? path, page: PAGE_OF_GROUP[leaf?.group ?? ''] ?? 'overview' };
  }));

  protected discard(): void {
    this.store.change(d => d.discard());
  }
}
