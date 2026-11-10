// Roles (docs/ADR-005-roles-and-angular-web.md). A role says what a person may ask the bot for
// (`commands`, which the bot checks itself from bot/roles.json) and which guard rules they unlock
// (the guard enforces those, from the policy lib/roles/compile.ts works out). Who holds which role
// stays in bot/roles.json, where the people page has always kept it. Pure: no file access.
import * as z from 'zod'
import { m } from '../meta'
import { GROUP_IDS, RULE_IDS, SHELL_LIKE_TOOLS } from '../../../hooks/guard-rules'

export const ROLE_COMMANDS = ['chat', '/help', '/status', '/progress-record', '/progress-next', '/next', '/conflicts', '/resolve',
  '/docs', '/diff', '/graph', '/skills', '/approve', '/replan', '/pause', '/resume'] as const

export const ROLE_ID = /^[a-z][a-z0-9-]{0,31}$/
const ROLE_ID_TEXT = 'ชื่อ role ใช้ได้เฉพาะ a-z, 0-9 และ - ขึ้นต้นด้วยตัวอักษร ไม่เกิน 32 ตัว'

// A full Windows path to a folder, with nothing to climb out and not a whole drive, spelled one way
// only: "C:/." is the whole drive, and Windows drops a trailing dot or space from a name. The guard
// (hooks/guard.ts roleFolder) and the bot's launcher (Test-RoleFolder) hold the same rule. The guard
// resolves the real path itself and refuses the protected folders whatever a role lists.
const isFolder = (v: string) => /^[A-Za-z]:[\\/][^\\/]/.test(v) && !/(^|[\\/])\.{1,2}([\\/]|$)/.test(v) && !/[. ]([\\/]|$)/.test(v) && !/["*?<>|]/.test(v) && !v.slice(2).includes(':') && [...v].every(c => c.charCodeAt(0) >= 32)
const Folder = z.string().max(260).refine(isFolder, { error: 'ใส่เป็น path เต็มของโฟลเดอร์ เช่น C:/Games/Project (ไม่ใช่ทั้งไดรฟ์ ห้ามมี . หรือ .. และชื่อโฟลเดอร์ห้ามลงท้ายด้วยจุดหรือช่องว่าง)' })

// Tools that run whatever they are given, and the bot's own Discord tools, are not a tool name a role
// can list: shell.any is the way to the first, and the guard has its own rules for the second.
const NOT_A_ROLE_TOOL = new Set<string>(['Bash', ...SHELL_LIKE_TOOLS])
const ToolName = z.string().regex(/^(mcp__[A-Za-z0-9_-]{1,120}(__\*)?|[A-Z][A-Za-z]{1,40})$/, { error: 'ชื่อเครื่องมือไม่ถูกต้อง' })
  .refine(t => !NOT_A_ROLE_TOOL.has(t) && !t.startsWith('mcp__plugin_discord_'), { error: 'เครื่องมือนี้ตั้งใน role ไม่ได้' })

export const Role = z.strictObject({
  label: z.string().trim().min(1, { error: 'ใส่ชื่อ role' }).max(40),
  commands: z.array(z.enum(['*', ...ROLE_COMMANDS])).max(ROLE_COMMANDS.length + 1),
  groups: z.array(z.enum(GROUP_IDS)).max(GROUP_IDS.length),
  rules: z.array(z.enum(RULE_IDS)).max(RULE_IDS.length),
  tools: z.array(ToolName).max(50),
  read: z.array(Folder).max(50),
  write: z.array(Folder).max(50),
  approval: z.enum(['ask', 'auto']),
})
export type RoleDef = z.output<typeof Role>

const NO_RIGHTS = { rules: [], groups: [], tools: [], read: [], write: [], approval: 'ask' } as const
const role = (label: string, commands: RoleDef['commands'], rights: Partial<RoleDef> = {}): RoleDef => ({ ...structuredClone(NO_RIGHTS) as unknown as RoleDef, label, commands, ...rights })

// `owner` keeps the rights it has always had, so nothing opens by itself on deploy: an owner who wants
// more picks Admin. dev and viewer are what the people page offers until it moves to the new page.
export const BUILTIN_ROLES: Record<string, RoleDef> = {
  admin: role('Admin', ['*'], { groups: [...GROUP_IDS] }),
  owner: role('Owner', ['*']),
  dev: role('Dev', ['chat', '/help', '/status', '/progress-record', '/next', '/conflicts', '/docs', '/diff', '/graph', '/skills']),
  viewer: role('Viewer', ['chat', '/help', '/status', '/docs']),
}
// What an owner may hold: the people page shows them as owner either way.
export const OWNER_ROLES: readonly string[] = ['owner', 'admin']

const holdsRights = (d: RoleDef) => d.groups.length + d.rules.length + d.tools.length + d.read.length + d.write.length > 0 || d.approval === 'auto'

export const Roles = z.object({
  defs: z.record(z.string().regex(ROLE_ID), Role, { error: iss => (iss.code === 'invalid_key' ? ROLE_ID_TEXT : undefined) })
    .default(() => structuredClone(BUILTIN_ROLES))
    .superRefine((defs, ctx) => {
      const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
      for (const id of Object.keys(BUILTIN_ROLES)) if (!Object.hasOwn(defs, id)) issue(`ลบ role ${id} ไม่ได้`)
      if (Object.hasOwn(defs, 'admin') && (!GROUP_IDS.every(g => defs.admin.groups.includes(g)) || !defs.admin.commands.includes('*'))) issue('Admin ต้องปลดทุกหมวดและใช้ได้ทุกคำสั่ง')
      if (Object.hasOwn(defs, 'owner') && (holdsRights(defs.owner) || !defs.owner.commands.includes('*'))) issue('Owner ไม่ปลดการ์ด ถ้าต้องการให้เลือก Admin')
    })
    .meta(m({
      title: 'Role ทั้งหมด', description: 'แต่ละ role ใช้คำสั่งอะไรได้ และปลดการ์ดหมวดไหน · แก้ในหน้า Roles',
      group: 'roles', scope: 'app', restart: 'live', risk: 'critical', store: 'config', internal: true, since: '0.6.0',
      confirm: 'การเปลี่ยน role มีผลทันทีกับทุกคนที่มี role นั้น ยืนยันหรือไม่',
    })),
})

// The stored roles, or the built-in ones when the stored value is broken: a person whose role is gone
// then unlocks nothing, and the page shows the setting as invalid.
export function parseRoleDefs(raw: unknown): Record<string, RoleDef> {
  const r = Roles.shape.defs.safeParse(raw)
  return r.success ? r.data : structuredClone(BUILTIN_ROLES)
}
