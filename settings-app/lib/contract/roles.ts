// What the server and the web pages agree on: every path and every answer's shape, in one file that
// both import, so neither side can drift from the other unnoticed. The pages check each answer against
// these schemas when it arrives. Pure: no file access, no web framework.
import * as z from 'zod'
import { GROUP_IDS } from '../../hooks/guard-rules'
import { Role } from '../settings/schema/roles'

export const API_PATHS = {
  state: '/api/state',
  roles: '/api/roles',
  role: (id: string) => `/api/roles/${encodeURIComponent(id)}`,
  personRole: (userId: string) => `/api/roles/people/${encodeURIComponent(userId)}`,
} as const

export const RolesView = z.object({
  roles: z.record(z.string(), Role),
  builtin: z.array(z.string()),
  people: z.record(z.string(), z.string()),
  owners: z.array(z.string()),
  ownerRoles: z.array(z.string()),
  groups: z.array(z.object({ id: z.enum(GROUP_IDS), risk: z.enum(['low', 'medium', 'high', 'critical']), rules: z.array(z.string()) })),
  commands: z.array(z.string()),
  folders: z.object({ inbox: z.string(), missing: z.array(z.string()) }),
})
export type RolesView = z.output<typeof RolesView>

// The part of GET /api/state the role page uses.
export const PeopleState = z.object({
  me: z.object({ local: z.boolean() }),
  users: z.array(z.object({ id: z.string(), name: z.string().nullable(), username: z.string().nullable(), owner: z.boolean() })),
})
export type PeopleState = z.output<typeof PeopleState>

// The answer to a change that needs the owner's word first (428).
export const ConfirmItems = z.object({ confirm: z.array(z.object({ path: z.string(), title: z.string(), text: z.string() })) })
export type ConfirmItem = z.output<typeof ConfirmItems>['confirm'][number]
