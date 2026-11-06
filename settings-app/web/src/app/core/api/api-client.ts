import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import type { z } from 'zod';
import { ConfirmItems } from '../../../../../lib/contract/roles';
import { TH } from '../i18n/th';
import { ConfirmDialog } from './confirm-dialog';

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly data: unknown) {
    super(message);
  }
}

type Method = 'GET' | 'PUT' | 'DELETE';

// The one door to the server (tests/settings/web-rules.test.ts fails a build that calls it elsewhere):
// the header the server asks for, Thai errors, and every answer checked against the shared contract, so
// a page never works from data that is not what it thinks it is.
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(MatDialog);

  async send<S extends z.ZodType>(method: Method, url: string, schema: S, body?: unknown): Promise<z.output<S>> {
    let answer: unknown;
    try {
      answer = await firstValueFrom(this.http.request(method, url, { body, headers: { 'x-requested-with': 'settings-app' } }));
    } catch (e) {
      throw this.toError(e);
    }
    const parsed = schema.safeParse(answer);
    if (!parsed.success) throw new ApiError(502, TH.errors.badAnswer, parsed.error.issues);
    return parsed.data;
  }

  // A change the server wants confirmed first answers 428 with the Thai text to show. It goes again
  // with those paths in `confirm`. null: the owner said no.
  async withConfirm<S extends z.ZodType>(method: Method, url: string, schema: S, body: Record<string, unknown> = {}): Promise<z.output<S> | null> {
    try {
      return await this.send(method, url, schema, body);
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 428) throw e;
      const asked = ConfirmItems.safeParse(e.data);
      if (!asked.success) throw e;
      const ok = await firstValueFrom(this.dialog.open(ConfirmDialog, { data: asked.data.confirm }).afterClosed());
      if (!ok) return null;
      return this.send(method, url, schema, { ...body, confirm: asked.data.confirm.map(c => c.path) });
    }
  }

  private toError(e: unknown): ApiError {
    if (!(e instanceof HttpErrorResponse)) return new ApiError(0, TH.errors.status(0), null);
    // The session ended: the old site holds the login page until it moves here.
    if (e.status === 401) window.location.assign('/');
    const data = e.error as { error?: unknown } | null;
    return new ApiError(e.status, typeof data?.error === 'string' ? data.error : TH.errors.status(e.status), data);
  }
}
