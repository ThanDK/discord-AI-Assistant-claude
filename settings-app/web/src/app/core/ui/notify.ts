import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SHELL } from '../i18n/text';

// The short message at the bottom of the page. A danger one is read out at once and stays longer.
@Injectable({ providedIn: 'root' })
export class Notify {
  private readonly bar = inject(MatSnackBar);

  ok(message: string): void {
    this.bar.open(message, undefined, { duration: 3500 });
  }

  danger(message: string): void {
    this.bar.open(message, SHELL.close, { duration: 6500, politeness: 'assertive', panelClass: 'toast-danger' });
  }

  // For an error caught anywhere: only an Error says what to tell the owner.
  error(e: unknown): void {
    this.danger(e instanceof Error ? e.message : String(e));
  }

  // A button's work: a second press while the first runs does nothing, and a failure is said.
  private readonly running = new Set<string>();
  async run(key: string, work: () => Promise<unknown>): Promise<void> {
    if (this.running.has(key)) return;
    this.running.add(key);
    try {
      await work();
    } catch (e) {
      this.error(e);
    } finally {
      this.running.delete(key);
    }
  }

  async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.ok(SHELL.copyOk);
    } catch {
      this.ok(SHELL.copyFail);
    }
  }
}
