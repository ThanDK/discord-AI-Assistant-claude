// Workspace profiles (HANDOFF §6D, ADR-002 §4). Migration v5 records today's bot folder as the
// profile `coordinator`. Both entries are read-only in the settings form: workspaces are created
// on the Workspace page (W1) and switched there through lib/botctl.ts (W2), which stops the bot,
// flips `activeWorkspace`, regenerates the files and starts it again; a plain write would skip all
// of that. `activeWorkspace` decides the folder in use (store.ts workspaceProfiles), the legacy
// `workspace` key only when it names no valid workspace.
import { z } from 'zod'
import { m } from '../meta'

export const WORKSPACE_ID = /^[a-z0-9][a-z0-9-]{0,31}$/

export const Profile = z.looseObject({
  label: z.string().max(40),
  template: z.enum(['coordinator', 'blank', 'blender']).optional(),
  home: z.string().min(1).max(260),
})

export const Workspace = z.object({
  profiles: z.record(z.string().regex(WORKSPACE_ID), Profile).default({}).meta(m({
    title: 'Workspace ทั้งหมด', description: 'แต่ละ workspace = โฟลเดอร์ของบอต + ค่าของตัวเอง',
    scope: 'app', restart: 'bot', risk: 'high', store: 'config', at: 'workspaces', internal: true, since: '0.5.0',
    locked: 'สร้างและแก้ที่หน้า Workspace',
  })),
  active: z.string().regex(WORKSPACE_ID).default('coordinator').meta(m({
    title: 'Workspace ที่ใช้อยู่', description: 'session หลักของบอตทำงานใน workspace นี้',
    scope: 'app', restart: 'bot', risk: 'high', store: 'config', at: 'activeWorkspace', internal: true, since: '0.5.0',
    locked: 'สลับที่หน้า Workspace (หยุดบอต → สร้างไฟล์ → เริ่มใหม่ ย้อนกลับเองถ้าไม่สำเร็จ)',
  })),
})
