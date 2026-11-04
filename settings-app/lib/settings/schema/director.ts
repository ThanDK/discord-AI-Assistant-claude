// The director's side of ADR-003 (ROADMAP 2.2): the GitHub repository that holds the workers'
// task queue (Issues) and their reports. lib/memory.ts clones it into the workspace's
// repos/memory; the guard lets git push and gh issue run only in that clone. ROADMAP 2.3 adds the
// list of workers (ADR-003 §7), shown on its own page (group `workers`).
import { z } from 'zod'
import { m } from '../meta'

// An owner or user name as GitHub allows it: up to 39 letters, digits and single hyphens, not
// starting or ending with a hyphen.
const GITHUB_NAME = '[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}'
export const GITHUB_LOGIN = new RegExp(`^${GITHUB_NAME}$`)
// owner/name, the name being letters, digits, '.', '_' and '-' and not '.' or '..'.
export const GITHUB_REPO = new RegExp(`^${GITHUB_NAME}\\/(?!\\.\\.?$)[A-Za-z0-9._-]{1,100}$`)
// The id in the label worker:<id> (ADR-003 design §1), like a workspace id.
export const WORKER_ID = /^[a-z0-9][a-z0-9-]{0,31}$/
const WORKER_ID_TEXT = 'id ของ worker ใช้ได้เฉพาะ a-z, 0-9 และ - (ขึ้นต้นด้วยตัวอักษรหรือตัวเลข ไม่เกิน 32 ตัว)'

export const Worker = z.object({
  label: z.string().min(1, { error: 'ใส่ชื่อ worker' }).max(40).meta({ title: 'ชื่อ' }),
  github: z.string().regex(GITHUB_LOGIN, { error: 'บัญชี GitHub ใช้ได้เฉพาะตัวอักษร ตัวเลข และ - ตัวเดียวคั่น (ไม่เกิน 39 ตัว)' }).optional().meta({ title: 'บัญชี GitHub' }),
})

export const Director = z.object({
  memoryRepo: z.string().regex(GITHUB_REPO, { error: 'ใส่เป็น owner/ชื่อ repo เช่น ThanDK/memory' }).default('ThanDK/memory').meta(m({
    title: 'repo memory ของ director', description: 'repo บน GitHub ที่เป็นคิวงานของ worker (Issues) และที่เก็บรายงาน (owner/ชื่อ) · เปลี่ยนแล้วต้องกด "เตรียม repo memory" ใหม่ บอตจึงจะใช้ git และ gh ในนั้นได้',
    scope: 'app', restart: 'live', risk: 'high', store: 'config', since: '0.6.0',
    confirm: 'บอตจะสร้าง Issue และ push ไปที่ repo นี้ ยืนยันหรือไม่',
  })),
  workers: z.record(
    z.string().regex(WORKER_ID).meta({ title: 'id', description: WORKER_ID_TEXT }),
    Worker,
    { error: iss => (iss.code === 'invalid_key' ? WORKER_ID_TEXT : undefined) },
  ).default({}).meta(m({
    title: 'Worker ทั้งหมด', description: 'คนที่รับงานจาก director · งานของ worker คือ Issue ใน repo memory ที่มี label worker:<id> · แอปยังไม่ใช้รายชื่อนี้สั่งงานเอง (Stage 3)',
    group: 'workers', scope: 'app', restart: 'live', risk: 'low', store: 'config', widget: 'records', since: '0.6.0',
  })),
})
