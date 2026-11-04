// Workspace profiles (HANDOFF §6D, ADR-002 §4). Migration v5 records today's bot folder as the
// profile `coordinator`; switching and editing arrive in W1/W2, so both are read-only here.
// The legacy `workspace` key stays the folder the bot, the guard and discord-bot.ps1 really use.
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
    scope: 'app', restart: 'bot', risk: 'high', store: 'config', at: 'workspaces', since: '0.5.0',
    locked: 'สร้างและแก้ได้ในเฟส W1',
  })),
  active: z.string().regex(WORKSPACE_ID).default('coordinator').meta(m({
    title: 'Workspace ที่ใช้อยู่', description: 'session หลักของบอตทำงานใน workspace นี้',
    scope: 'app', restart: 'bot', risk: 'high', store: 'config', at: 'activeWorkspace', since: '0.5.0',
    locked: 'สลับได้ในเฟส W2 (หยุดบอต → สร้างไฟล์ → เริ่มใหม่)',
  })),
})
