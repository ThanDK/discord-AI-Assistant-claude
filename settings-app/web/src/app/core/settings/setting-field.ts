import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatOptionModule } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FIELD_TEXT } from '../i18n/text';
import { AppStore } from '../state/app.store';
import { Notify } from '../ui/notify';
import { Help, Icon, LiveValue } from '../ui/pieces';
import { addListItem, addRecord, changeNotes, costLabel, noChoice, optionsOf, rangeText, recordColumns, recordKeyTitle, recordRows, show, widgetOf } from './schema';
import { SettingsStore } from './settings.store';

// One setting, drawn from its schema, with its name and control on one line. What it can do or will ask
// shows when it matters: the explanation behind the ?, the restart note once it is changed, the reset once
// it differs from the default. Nothing here knows any particular setting, so a new entry in the schema
// renders by itself.
@Component({
  selector: 'app-setting-field',
  imports: [Help, Icon, LiveValue, MatButtonModule, MatButtonToggleModule, MatOptionModule, MatSelectModule, MatSlideToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './setting-field.html',
})
export class SettingField {
  readonly path = input.required<string>();
  // A Thai reason this field cannot be edited right now, shown under it.
  readonly why = input<string | undefined>();

  private readonly store = inject(SettingsStore);
  private readonly app = inject(AppStore);
  private readonly notify = inject(Notify);
  protected readonly t = FIELD_TEXT;
  protected readonly costLabel = costLabel;

  protected readonly v = computed(() => {
    this.store.rev();
    const d = this.store.draft;
    const path = this.path();
    const leaf = d.leaf(path);
    if (!leaf) return null;
    const value = d.value(path);
    const kind = widgetOf(leaf);
    const n = leaf.node;
    const items = Array.isArray(value) ? (value as string[]) : [];
    const min = n.minimum ?? (n.exclusiveMinimum !== undefined ? n.exclusiveMinimum + 1 : undefined);
    const max = n.maximum ?? (n.exclusiveMaximum !== undefined ? n.exclusiveMaximum - 1 : undefined);
    const other = (p: string) => { const l = d.leaf(p); return l ? { leaf: l, value: d.value(p) } : undefined; };
    const options = optionsOf(leaf, other, value);
    return {
      leaf, kind, value, n, m: leaf.meta, id: `f-${path.replace(/[^A-Za-z0-9_-]/g, '-')}`,
      text: kind === 'json' ? JSON.stringify(value ?? null, null, 2) : value === undefined || value === null ? '' : String(value),
      dirty: d.isDirty(path), canReset: d.canReset(path), disabled: !!this.why() || d.readOnly,
      error: d.errorOf(path), bad: d.invalidOf(path), meanwhile: d.savedMeanwhile(path), saved: show(d.saved(path), leaf),
      defaultText: show(d.defaultOf(path), leaf), shown: show(value, leaf), notes: changeNotes(leaf.meta, !!this.app.state()?.me.local),
      options, picked: options.find(o => o.id === value), none: noChoice(leaf, other), min, max, range: rangeText(min, max, leaf.meta),
      helpText: [leaf.meta.description, kind === 'number' ? rangeText(min, max, leaf.meta) : '', kind === 'locked' ? FIELD_TEXT.locked(leaf.meta.locked ?? '') : ''].filter(Boolean).join(' · '),
      items, full: n.maxItems !== undefined && items.length >= n.maxItems,
      rows: kind === 'records' ? recordRows(value) : [], columns: kind === 'records' ? recordColumns(leaf) : [], keyTitle: recordKeyTitle(leaf),
    };
  });

  private update(path: string, value: unknown): void {
    this.store.change(d => d.set(path, value));
  }

  protected set(value: unknown): void {
    this.update(this.path(), value);
  }

  protected typed(e: Event): void {
    this.set((e.target as HTMLInputElement).value);
  }

  protected typedNumber(e: Event): void {
    const raw = (e.target as HTMLInputElement).value;
    this.set(raw === '' ? '' : Number(raw));
  }

  // While typing an unfinished JSON is nothing to complain about; leaving the box with one is.
  protected typedJson(e: Event, committed: boolean): void {
    const path = this.path();
    try {
      this.set(JSON.parse((e.target as HTMLTextAreaElement).value));
    } catch {
      if (committed) this.store.change(d => d.setErrors([{ path, message: FIELD_TEXT.jsonBad }]));
    }
  }

  protected reset(): void {
    this.store.change(d => d.reset(this.path()));
  }

  protected discard(): void {
    this.store.change(d => d.discard(this.path()));
  }

  protected addItem(box: HTMLInputElement): void {
    const v = this.v();
    if (!v) return;
    const r = addListItem(v.leaf, v.value, box.value);
    if (!r) return;
    if ('duplicate' in r) this.notify.ok(FIELD_TEXT.listDup);
    else if ('error' in r) this.notify.danger(r.error);
    else {
      this.set(r.value);
      box.value = '';
      box.focus();
    }
  }

  protected removeItem(index: number): void {
    const v = this.v();
    if (v) this.set(v.items.filter((_, i) => i !== index));
  }

  protected addRow(keyBox: HTMLInputElement, row: HTMLElement): void {
    const v = this.v();
    if (!v) return;
    const boxes = [...row.querySelectorAll<HTMLInputElement>('input[data-prop]')];
    const r = addRecord(v.leaf, v.value, keyBox.value, Object.fromEntries(boxes.map(b => [b.dataset['prop'] ?? '', b.value])));
    if ('error' in r) this.notify.danger(r.error);
    else if ('value' in r) {
      this.set(r.value);
      keyBox.value = '';
      for (const b of boxes) b.value = '';
      keyBox.focus();
    }
  }

  protected removeRow(key: string): void {
    const v = this.v();
    if (v) this.set(Object.fromEntries(v.rows.filter(([k]) => k !== key)));
  }

  protected cell(row: Record<string, unknown>, name: string): unknown {
    return row?.[name] ?? '—';
  }
}
