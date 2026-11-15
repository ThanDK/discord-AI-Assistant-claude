// The bot session: model, effort, approval mode. Stored as bot.config.json's top-level keys,
// which discord-bot.ps1 reads when it starts the bot (and re-checks against its own fixed lists).
import { z } from 'zod'
import { m } from '../meta'
import { ADVISOR_MODELS, MODELS, MODEL_COST, costWords } from '../../contract/models'

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
// bypassPermissions, acceptEdits and plan are never offered for a Discord-facing session.
export const PERMISSION_MODES = ['manual', 'dontAsk', 'auto'] as const
export const SESSION_NAME = /^[A-Za-z0-9._-]{1,40}$/
// A full path that means one folder to everything reading it: nothing a shell or Claude Code would
// expand; no control character (a NUL would add variables to the environment block the bot starts
// with); no folder name ending in a dot or a space (Bun reads those literally, Windows path handling
// drops them); no line separator, surrogate or replacement character, which JavaScript and .NET read
// differently. Not a check of the Unicode form: the two languages' tables differ, so the guard
// compares the NFC form itself (hooks/guard.ts). Get-BotEnv in discord-bot.ps1 repeats this rule, and
// tests/settings/config-dir.test.ts holds the two to the same answers.
// The control characters are the point: a folder name may hold none of them.
// eslint-disable-next-line no-control-regex
export const CLAUDE_CONFIG_DIR = /^(?!.*[. ]([\\/]|$))[A-Za-z]:[\\/][^"%$`!<>|?*:\x00-\x1f\x7f-\x9f\u2028\u2029\ud800-\udfff\ufffd]{0,240}$/

export const ADVISORS = ['off', ...ADVISOR_MODELS] as const
const ADVISOR_CONFIRM = 'ที่ปรึกษาเป็นฟีเจอร์ทดลองของ Claude Code และกินโควตาเพิ่มทุกครั้งที่บอตถาม มีผลกับทุกข้อความ ไม่ใช่เฉพาะ /progress-record ยืนยันหรือไม่'
// Fable as the advisor: on some plans Fable bills to usage credits, and then Claude Code does not attach it
// until someone accepts that once with /model fable (docs: advisor, "Fable advisor and usage credits"). This
// account's plan shows a weekly Fable limit of its own (2026-11-15, ADR-018 D2), so the choice is offered with
// what it costs and what to do if the plan turns out to bill it apart.
const ADVISOR_FABLE_CONFIRM = 'ที่ปรึกษา Fable ใช้โควตารายสัปดาห์ของ Fable ทุกครั้งที่บอตถาม มีผลกับทุกข้อความ · ถ้าแพ็กเกจคิดค่า Fable จาก usage credits แยกต่างหาก Claude Code จะยังไม่ใช้ Fable เป็นที่ปรึกษาจนกว่าจะมีคนยืนยันด้วย /model fable บนคอมที่รันบอต ยืนยันหรือไม่'
const COST_CONFIRM ='ค่านี้กินโควตามากกว่าปกติหลายเท่า ทุกข้อความที่ปลุกบอตจะใช้ค่านี้ ยืนยันหรือไม่'

export const Bot = z.object({
  model: z.enum(MODELS).default('sonnet').meta(m({
    title: 'โมเดล', description: 'โมเดลที่บอตใช้ทำงาน (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'app', restart: 'bot', risk: 'medium', store: 'config', at: 'model', legacy: true, since: '0.1.0',
    options: {
      haiku: { label: 'Haiku', help: `เร็วและประหยัดที่สุด · ${costWords('haiku')} (เมื่อ context ไม่เกิน 100K token · เกินแล้วประมาณ 1/4)`, cost: MODEL_COST.haiku },
      sonnet: { label: 'Sonnet', help: `สมดุลระหว่างความเร็วกับความฉลาด · กินโควตา ${costWords('sonnet')} (แนะนำ)`, cost: MODEL_COST.sonnet },
      opus: { label: 'Opus', help: `ฉลาดกว่า เหมาะกับงานวางแผนและวิเคราะห์ · ${costWords('opus')}`, cost: MODEL_COST.opus, risk: 'high', confirm: COST_CONFIRM },
      fable: { label: 'Fable', help: `รุ่นสูงสุด คิดตลอดเวลาปิดไม่ได้ · ${costWords('fable')} · ใช้โควตารายสัปดาห์ของ Fable`, cost: MODEL_COST.fable, risk: 'high', confirm: COST_CONFIRM },
    },
  })),
  effort: z.enum(EFFORTS).default('medium').meta(m({
    title: 'ระดับความคิด', description: 'ยิ่งสูงยิ่งคิดนานและกินโควตามากขึ้น (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'app', restart: 'bot', risk: 'medium', store: 'config', at: 'effort', legacy: true, since: '0.1.0',
    options: {
      low: { label: 'ต่ำ', help: 'งานสั้นและง่าย เช่น ตอบคำถามทั่วไป ประหยัดโควตาที่สุด', rank: 1 },
      medium: { label: 'กลาง', help: 'งานทั่วไป เช่น สรุปเรื่อง แก้โค้ดเล็ก ๆ (แนะนำ)', rank: 2 },
      high: { label: 'สูง', help: 'งานที่ต้องคิดหลายขั้น เช่น หาสาเหตุบั๊ก วางแผนงาน', rank: 3 },
      xhigh: { label: 'สูงมาก', help: 'งานยากที่พลาดไม่ได้ เช่น ออกแบบระบบ กินโควตามาก', rank: 4, risk: 'high', confirm: COST_CONFIRM },
      max: { label: 'สูงสุด', help: 'งานที่ยากที่สุดเท่านั้น ไม่ควรเปิดทิ้งไว้ กินโควตามากที่สุด', rank: 5, risk: 'high', confirm: COST_CONFIRM },
    },
  })),
  // The advisor tool of Claude Code (code.claude.com/docs/en/advisor, read 2026-11-11): one setting
  // for the whole session, `advisorModel` in the bot's settings.json, read when the bot starts. It
  // cannot be set for one command. Claude Code attaches it only when it ranks at or above the model
  // that calls it. Fable: see ADVISOR_FABLE_CONFIRM above.
  advisor: z.enum(ADVISORS).default('off').meta(m({
    title: 'ที่ปรึกษา (advisor)', description: 'ให้บอตถามโมเดลอีกตัวก่อนตัดสินใจเรื่องยาก · มีผลทั้งบอต ไม่ใช่เฉพาะคำสั่งเดียว (Claude Code ตั้งรายคำสั่งไม่ได้) · เป็นฟีเจอร์ทดลองของ Claude Code และกินโควตาเพิ่ม · ใช้ได้เมื่อที่ปรึกษาไม่ต่ำกว่าโมเดลที่ถาม (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'app', restart: 'bot', risk: 'medium', store: 'config', since: '0.7.0',
    options: {
      off: { label: 'ปิด', help: 'ไม่ใช้ที่ปรึกษา (แนะนำ)', rank: 0 },
      sonnet: { label: 'Sonnet', help: 'ได้ผลเมื่อบอตหรือผู้ช่วยย่อยใช้ Haiku หรือ Sonnet', rank: 1, risk: 'high', confirm: ADVISOR_CONFIRM },
      opus: { label: 'Opus', help: 'ได้ผลเมื่อบอตหรือผู้ช่วยย่อยใช้ Opus หรือต่ำกว่า · กินโควตามากกว่า', rank: 2, risk: 'high', confirm: ADVISOR_CONFIRM },
      fable: { label: 'Fable', help: 'ได้ผลกับทุกโมเดลของบอตและผู้ช่วยย่อย · ใช้โควตารายสัปดาห์ของ Fable', rank: 3, risk: 'high', confirm: ADVISOR_FABLE_CONFIRM },
    },
  })),
  permissionMode: z.enum(PERMISSION_MODES).default('manual').meta(m({
    title: 'โหมดอนุมัติ', description: 'บอตทำอะไรได้เองเมื่อเจอเครื่องมือที่ไม่ได้อนุญาตไว้ (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'app', restart: 'bot', risk: 'medium', store: 'config', at: 'permissionMode', legacy: true, since: '0.1.0',
    options: {
      manual: { label: 'ถามก่อนทุกครั้ง', help: 'ส่งปุ่มอนุญาต/ปฏิเสธไปที่ DM ของทุกคนที่คุยกับบอตทาง DM ได้ · คำสั่ง shell นอกกฎถูกด่านตรวจของแอปกันไว้เสมอ' },
      dontAsk: { label: 'ทำเฉพาะที่อนุญาต', help: 'ไม่ถามเลย อะไรนอกรายการอนุญาตถูกปฏิเสธทันที' },
      auto: { label: 'ให้ AI ตัดสินเอง', help: 'ตัวจัดประเภทของ Claude ตัดสินเองและใช้โควตาเพิ่ม ไม่แนะนำสำหรับบอตที่รับคำสั่งจาก Discord', risk: 'high', confirm: 'โหมดนี้ให้ตัวจัดประเภทตัดสินแทนคน และใช้โควตาเพิ่มทุกครั้งที่ตัดสิน ยืนยันหรือไม่' },
    },
  })),
  sessionName: z.string().regex(SESSION_NAME, { error: 'ชื่อรอบการทำงานใช้ได้เฉพาะ A-Z, 0-9, . _ - (ไม่เกิน 40 ตัว)' }).default('discord-coordinator').meta(m({
    title: 'ชื่อรอบการทำงาน', description: 'ชื่อที่ Claude Code แสดงสำหรับรอบการทำงานของบอต',
    scope: 'app', restart: 'bot', risk: 'low', store: 'config', at: 'sessionName', legacy: true, internal: true, since: '0.1.0',
  })),
  // W2 (ROADMAP 1.4): applies when the app starts the bot (the bot card, a workspace switch).
  // A start from start-bot.cmd or at Windows sign-in is always fresh. Resumed only by the session
  // file's path inside that workspace's own folder (lib/botctl.ts resumeCandidate).
  resumePolicy: z.enum(['fresh', 'auto']).default('fresh').meta(m({
    title: 'ทำต่อจากรอบการทำงานเดิม', description: 'เมื่อแอปเปิดบอตหรือสลับ workspace: เริ่มรอบการทำงานใหม่ หรือทำต่อจากรอบล่าสุดของ workspace นั้น (เฉพาะเมื่อยังใหม่และ context ไม่ใหญ่เกินไป) · การเปิดจาก start-bot.cmd หรือตอนเปิดคอมเริ่มใหม่เสมอ',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', since: '0.5.0',
    // Resuming carries the old context into every message, so turning it on is confirmed first
    // (audit v0.5.0 contracts-4); going back to fresh is a downgrade.
    options: {
      fresh: { label: 'เริ่มใหม่ทุกครั้ง', help: 'เหมือนเดิม: บอตจำบทสนทนาก่อนหน้าไม่ได้ แต่ใช้โควตาต่อข้อความน้อยที่สุด (แนะนำ)', rank: 1 },
      auto: {
        label: 'ทำต่อถ้าเพิ่งใช้', help: 'ทำต่อจากรอบล่าสุดของ workspace นั้นเมื่อยังใหม่และไม่ใหญ่เกิน · context ที่ใหญ่ขึ้นทำให้ทุกข้อความใช้โควตามากขึ้น', rank: 2,
        risk: 'high', confirm: 'ทุกข้อความที่ปลุกบอตจะส่ง context ของรอบเดิมไปด้วยและกินโควตามากขึ้น ยืนยันหรือไม่',
      },
    },
  })),
  resumeMaxAgeHours: z.int().min(1).max(168).default(24).meta(m({
    title: 'ทำต่อได้ถ้ารอบล่าสุดเก่าไม่เกิน', description: 'นับจากครั้งสุดท้ายที่รอบนั้นทำงาน · ใช้เมื่อเลือก "ทำต่อถ้าเพิ่งใช้"',
    scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'ชั่วโมง', internal: true, since: '0.5.0',
  })),
  resumeMaxContextTokens: z.int().min(10_000).max(200_000).default(60_000).meta(m({
    title: 'ทำต่อได้ถ้า context ไม่เกิน', description: 'ขนาด context ของคำตอบล่าสุดในรอบนั้น · ใหญ่กว่านี้เริ่มใหม่ (ทุกข้อความต้องส่ง context ทั้งหมดไปด้วย) · ใช้เมื่อเลือก "ทำต่อถ้าเพิ่งใช้"',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', unit: 'token', internal: true, since: '0.5.0',
  })),
  autoStartBot: z.boolean().default(false).meta(m({
    title: 'เปิดบอตเองเมื่อเปิดคอม', description: 'เมื่อแอปเริ่มพร้อม Windows ให้เปิดบอตด้วย (การเปิดบอตส่ง DM "ออนไลน์" ถึง owner)',
    scope: 'app', restart: 'live', risk: 'medium', store: 'config', at: 'autoStartBot', legacy: true, since: '0.2.0',
  })),
  // docs/LOCAL-RUN.md: for a PC whose ~/.claude belongs to a person. Which folder decides which
  // account, plugins and hooks the bot runs with, so it changes only from this PC.
  claudeConfigDir: z.string().refine(v => !v || CLAUDE_CONFIG_DIR.test(v), { error: 'ต้องเป็น path เต็ม เช่น C:\\Users\\me\\.claude-bot · ห้ามมีอักขระควบคุมและ " % $ ` ! < > | ? * : หลังชื่อไดรฟ์ · ชื่อโฟลเดอร์ห้ามลงท้ายด้วยจุดหรือช่องว่าง' }).default('').meta(m({
    title: 'โฟลเดอร์ Claude Code ของบอต', description: 'ว่าง = ~/.claude ตามเดิม · ถ้ามีค่า บอตและการตรวจบัญชีของบอตใช้โฟลเดอร์นี้แทน โดย Claude Code ของคนที่ใช้เครื่องนี้ไม่เปลี่ยน (มีผลเมื่อเริ่มบอตใหม่)',
    scope: 'app', restart: 'bot', risk: 'critical', store: 'config', emptyUnset: true, internal: true, since: '0.5.0',
    confirm: 'ค่านี้เปลี่ยนบัญชี plugin และ hook ที่บอตใช้ ยืนยันหรือไม่',
  })),
})
