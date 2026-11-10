// The HTTP face of the role service: read the request, call lib/roles/service.ts, log what changed.
// No rule lives here.
import { checkRights } from './check'
import { assignRole, deleteRole, rolesView, saveRole, type RoleOptions } from './service'

type Req = { ctx: { local: boolean }; body: any; id: string; actor: string; log: (action: string, detail?: string) => void }
type Register = (method: 'GET' | 'PUT' | 'POST' | 'DELETE', path: string, fn: (r: Req) => Response) => void
type Json = (data: unknown, status?: number) => Response

const optionsOf = ({ ctx, body, actor }: Req): RoleOptions => ({
  local: ctx.local, actor,
  confirm: Array.isArray(body?.confirm) ? body.confirm.filter((p: unknown) => typeof p === 'string') : [],
})

export function registerRoleRoutes(api: Register, json: Json): void {
  api('GET', 'roles', () => json(rolesView()))
  // Read only: asks the guard, changes nothing, so it is not in the admin log.
  api('POST', 'roles/check', req => json(checkRights(req.body?.userId, req.body?.action, req.body?.target)))
  api('PUT', 'roles/:id', req => {
    const view = saveRole(req.id, req.body?.role, req.body?.from, optionsOf(req))
    req.log('แก้ role', `${req.id}: ${JSON.stringify(req.body?.role)}`)
    return json(view)
  })
  api('DELETE', 'roles/:id', req => {
    const view = deleteRole(req.id, optionsOf(req))
    req.log('ลบ role', req.id)
    return json(view)
  })
  api('PUT', 'roles/people/:id', req => {
    const view = assignRole(req.id, req.body?.role, req.body?.from, optionsOf(req))
    req.log('ตั้ง role', `${req.id}: ${JSON.stringify(req.body?.from ?? null)} → ${JSON.stringify(req.body?.role)}`)
    return json(view)
  })
}
