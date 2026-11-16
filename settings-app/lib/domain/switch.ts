// The read-only checks before a switch (preflight). They were in lib/workspaces.ts, which loaded lib/botctl.ts for
// them while lib/botctl.ts loaded lib/workspaces.ts (syncActiveSteps): each loaded the other. This file loads
// both, and neither loads it (docs/ADR-022, stage S1).
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { TRUST_TEXT, claudeMdOf, syncSteps, workspace, type StepsState, type WorkspaceInfo } from '../workspaces'
import { WORKSPACES_ROOT, guardPolicyFile } from '../store'
import { readJson } from '../infra/json-file'
import { botctlStatus } from '../botctl'

// Read-only checks before a switch; lib/botctl.ts checks again when it runs. ok null = cannot be
// checked from here (shown as a note).
export type Check = { id: string; ok: boolean | null; text: string }
// What a copy of the coordinator needs to know before a round can run there (docs/ADR-020 E1, E2). The steps
// of a round are the coordinator's, kept equal by the app. And the memory repository, the rooms a round reads
// and the game repositories are one set for every workspace: a round there reads the same rooms into the same
// memory repository, in a clone of its own that this folder does not have until it is set up.
function roundChecks(w: WorkspaceInfo): Check[] {
  if (w.template !== 'coordinator' || w.legacy) return []
  const steps = syncSteps(w.id, w.path, false)
  const stepsText: Record<StepsState, string> = {
    same: 'ไฟล์ขั้นตอนของ /progress-record ตรงกับของ coordinator',
    updated: 'ไฟล์ขั้นตอนของ /progress-record ตรงกับของ coordinator',
    behind: 'ไฟล์ขั้นตอนของ /progress-record ยังไม่ตรงกับของ coordinator: แอปจะเขียนให้ตรงตอนสลับ',
    edited: 'ไฟล์ขั้นตอนของ /progress-record ในโฟลเดอร์นี้ถูกแก้ด้วยมือ แอปจึงไม่เขียนทับ: ถ้าต้องการของ coordinator ให้ลบไฟล์ .claude/progress-record.md ในโฟลเดอร์นี้ แล้วสลับใหม่',
    none: 'ไม่พบไฟล์ขั้นตอนของ /progress-record ในโฟลเดอร์ bot/ ของ repo: รอบจะเริ่มไม่ได้',
  }
  const memory = existsSync(join(w.path, 'repos', 'memory', '.git'))
  return [
    { id: 'steps', ok: steps === 'edited' || steps === 'none' ? null : true, text: stepsText[steps] },
    { id: 'shared', ok: null, text: `repo memory ห้องที่อ่านทุกรอบ และ repo ของเกม เป็นชุดเดียวของทุก workspace: รอบ /progress-record ที่นี่อ่านห้องเดียวกันและบันทึกลง repo memory เดียวกัน${memory ? '' : ' · โฟลเดอร์นี้ยังไม่มี clone ของ repo memory: หลังสลับ กด "เตรียม repo memory" ที่หน้าตั้งค่า director ก่อนสั่งรอบแรก'}` },
  ]
}
export function preflight(id: string): { id: string; ready: boolean; checks: Check[] } {
  const w = workspace(id)
  const ctl = botctlStatus()
  const interrupted = ctl.current?.state === 'interrupted'
  const settingsFile = join(w.path, '.claude', 'settings.json')
  const s = existsSync(settingsFile) ? readJson<any>(settingsFile, {}) : null
  const policy = existsSync(guardPolicyFile(id)) ? readJson<any>(guardPolicyFile(id), {}) : null
  // That it names this workspace's policy, not the whole command: a workspace last written by an older
  // version keeps its older command until a switch makes it the one in use, which rewrites it (generate).
  const policyArg = ` --policy "${guardPolicyFile(id).replace(/\\/g, '/')}"`
  const guardOn = (s?.hooks?.PreToolUse ?? []).some((e: any) => (e.hooks ?? []).some((x: any) => {
    const command = String(x.command ?? '')
    return command.includes('/guard.ts"') && command.endsWith(policyArg)
  }))
  const checks: Check[] = [
    { id: 'home', ok: w.valid, text: w.valid ? 'โฟลเดอร์ถูกต้อง' : 'โฟลเดอร์ไม่ถูกต้อง (ต้องเป็น bot/ ของ repo หรือโฟลเดอร์ที่แอปสร้างใน ' + WORKSPACES_ROOT + ')' },
    { id: 'exists', ok: w.exists, text: w.exists ? 'มีโฟลเดอร์อยู่' : 'ไม่พบโฟลเดอร์' },
    { id: 'claudeMd', ok: existsSync(claudeMdOf(w.path)), text: 'มี CLAUDE.md (คำสั่งประจำของบอต)' },
    { id: 'lockdown', ok: !!s && s.disableAllHooks === false && s.permissions?.blockReadsOutsideWorkingDirectories === true && s.disableClaudeAiConnectors === true, text: 'settings.json ล็อกครบ (ด่านตรวจเปิด อ่านได้เฉพาะในโฟลเดอร์ ไม่มี connector)' },
    { id: 'guard', ok: guardOn && !!policy && typeof policy.home === 'string' && policy.home.toLowerCase() === w.path.toLowerCase(), text: 'ด่านตรวจใช้กฎของ workspace นี้ และกฎนั้นชี้กลับมาที่โฟลเดอร์นี้' },
    { id: 'target', ok: !w.active, text: w.active ? 'บอตใช้ workspace นี้อยู่แล้ว' : 'ยังไม่ใช่ workspace ที่บอตใช้อยู่' },
    { id: 'botctl', ok: !ctl.busy && !interrupted, text: ctl.busy ? 'กำลังสั่งบอตอยู่ รอให้เสร็จก่อน' : interrupted ? 'มีงานค้างจากครั้งก่อน: เลือก ทำต่อ ย้อนกลับ หรือปิดแจ้งเตือนก่อน' : 'ไม่มีงานสลับค้างอยู่' },
    { id: 'limit', ok: ctl.limit.used < ctl.limit.max, text: `สลับหรือย้ายได้อีก ${Math.max(0, ctl.limit.max - ctl.limit.used)} ครั้งในชั่วโมงนี้ (สูงสุด ${ctl.limit.max})` },
    // Claude Code keeps trust in its own files; the app does not read them. An untrusted folder
    // shows its prompt in the bot's window, the Discord server does not come up, and the switch
    // goes back by itself.
    ...roundChecks(w),
    w.legacy
      ? { id: 'trust', ok: true, text: 'โฟลเดอร์ bot/ ของ repo บอตใช้มาตั้งแต่แรก' }
      : { id: 'trust', ok: null, text: TRUST_TEXT },
  ]
  return { id, ready: checks.every(c => c.ok !== false), checks }
}
