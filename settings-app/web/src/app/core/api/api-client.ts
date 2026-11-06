import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { z } from 'zod';
import { API_PREFIX } from '../../../../../lib/contract/app';
import { ConfirmItems } from '../../../../../lib/contract/roles';
import { TH } from '../i18n/th';
import { Dialogs } from '../ui/dialogs';
import { ConfirmDialog } from './confirm-dialog';

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly data: unknown) {
    super(message);
  }
}

type Method = 'GET' | 'PUT' | 'POST' | 'PATCH' | 'DELETE';

// The one door to the server (tests/settings/web-rules.test.ts fails a build that calls it elsewhere):
// the header the server asks for, Thai errors, and every answer checked against the shared contract, so
// a page never works from data that is not what it thinks it is.
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(MatDialog);
  private readonly dialogs = inject(Dialogs);
  private readonly router = inject(Router);

  async send<S extends z.ZodType>(method: Method, url: string, schema: S, body?: unknown): Promise<z.output<S>> {
    let answer: unknown;
    try {
      answer = await firstValueFrom(this.http.request(method, url, { body, headers: { 'x-requested-with': 'settings-app' } }));
    } catch (e) {
      throw this.toError(e, url);
    }
    const parsed = schema.safeParse(answer ?? {});
    if (!parsed.success) {
      // For whoever opens the console: what the contract expected. The owner gets the sentence.
      console.error('answer does not match the contract', url, parsed.error.issues);
      throw new ApiError(502, TH.errors.badAnswer, parsed.error.issues);
    }
    return parsed.data;
  }

  // The items a 428 answer asks the owner to confirm, or null when it is some other error.
  confirmItems(e: unknown): z.output<typeof ConfirmItems>['confirm'] | null {
    if (!(e instanceof ApiError) || e.status !== 428) return null;
    const asked = ConfirmItems.safeParse(e.data);
    return asked.success ? asked.data.confirm : null;
  }

  // The dialog for those items. Its words are the server's.
  askConfirm(items: z.output<typeof ConfirmItems>['confirm']): Promise<boolean> {
    return firstValueFrom(this.dialog.open(ConfirmDialog, { data: items }).afterClosed()).then(ok => !!ok);
  }

  // A change the server wants confirmed first answers 428 with the Thai text to show. It goes again
  // with those paths in `confirm`. null: the owner said no.
  async withConfirm<S extends z.ZodType>(method: Method, url: string, schema: S, body: Record<string, unknown> = {}): Promise<z.output<S> | null> {
    try {
      return await this.send(method, url, schema, body);
    } catch (e) {
      const items = this.confirmItems(e);
      if (!items) throw e;
      if (!(await this.askConfirm(items))) return null;
      return this.send(method, url, schema, { ...body, confirm: items.map(c => c.path) });
    }
  }

  // Actions that cut off the connection in use answer 409 needsConfirm: rotate the Cloudflare address,
  // turn Funnel off or switch it to a renamed machine. The server's own title is used, so a rename is
  // never shown as "turn Funnel off". null: the owner said no.
  async withCutoffConfirm<S extends z.ZodType>(method: Method, url: string, schema: S, body: Record<string, unknown>, fallbackTitle: string, okLabel: string): Promise<z.output<S> | null> {
    try {
      return await this.send(method, url, schema, body);
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as { needsConfirm?: unknown; title?: unknown } | null) : null;
      if (!data?.needsConfirm) throw e;
      const title = typeof data.title === 'string' ? data.title : fallbackTitle;
      if (!(await this.dialogs.ask({ title, text: (e as ApiError).message, okLabel, danger: true }))) return null;
      return this.send(method, url, schema, { ...body, confirmCutoff: true });
    }
  }

  private toError(e: unknown, url: string): ApiError {
    if (!(e instanceof HttpErrorResponse)) return new ApiError(0, TH.errors.status(0), null);
    // The session ended. A wrong key or link at /auth also answers 401, and that page says so itself.
    if (e.status === 401 && url.startsWith(API_PREFIX)) void this.router.navigateByUrl('/login');
    const data = e.error as { error?: unknown } | null;
    return new ApiError(e.status, typeof data?.error === 'string' ? data.error : TH.errors.status(e.status), data);
  }
}
