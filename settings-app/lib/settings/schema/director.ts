// The director's side of ADR-003 (ROADMAP 2.2): the GitHub repository that holds the workers'
// task queue (Issues) and their reports. lib/memory.ts clones it into the workspace's
// repos/memory; the guard lets git push and gh issue run only in that clone.
import { z } from 'zod'
import { m } from '../meta'

// owner/name as GitHub allows them: an owner of up to 39 letters, digits and single hyphens, and
// a repository name of letters, digits, '.', '_' and '-' that is not '.' or '..'.
export const GITHUB_REPO = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/

export const Director = z.object({
  memoryRepo: z.string().regex(GITHUB_REPO, { error: 'ใส่เป็น owner/ชื่อ repo เช่น ThanDK/memory' }).default('ThanDK/memory').meta(m({
    title: 'repo memory ของ director', description: 'repo บน GitHub ที่เป็นคิวงานของ worker (Issues) และที่เก็บรายงาน (owner/ชื่อ) · เปลี่ยนแล้วต้องกด "เตรียม repo memory" ใหม่ บอตจึงจะใช้ git และ gh ในนั้นได้',
    scope: 'app', restart: 'live', risk: 'high', store: 'config', since: '0.6.0',
    confirm: 'บอตจะสร้าง Issue และ push ไปที่ repo นี้ ยืนยันหรือไม่',
  })),
})
