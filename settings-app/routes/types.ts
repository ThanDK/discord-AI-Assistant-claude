// The shapes server.ts and the route files share. server.ts builds a Ctx for each request and hands every
// route file the same `api` to declare its routes with (docs/ADR-011).
import type { Session } from '../lib/auth'
import type { Applied, Change } from '../lib/settings/service'

export type Ctx = { req: Request; url: URL; local: boolean; viaPublic: boolean; secure: boolean; ip: string; token: string | null; session: Session | null }

// What a saved setting set in motion, so the page says what really happens (audit R-45, D-9):
// tunnel = 'starting' | 'stopped' | 'rotating' | null, and whether owners get the new address by DM.
export type Effects = { tunnel: 'starting' | 'stopped' | 'rotating' | null; willNotify: boolean }

export type ApiReq = { ctx: Ctx; body: any; id: string; actor: string; log: (action: string, detail?: string) => void }
export type Api = (method: 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE', path: string, fn: (r: ApiReq) => Response | Promise<Response>) => void
export type Json = (data: unknown, status?: number, extra?: Record<string, string>) => Response
export type SaveLegacy = (ctx: Ctx, changes: Change[], confirm: string[]) => Promise<{ applied: Applied[]; effects: Effects }>
