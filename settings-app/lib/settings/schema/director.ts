// The director's side of ADR-003 (ROADMAP 2.2): the GitHub repository that holds the workers'
// task queue (Issues) and their reports. lib/memory.ts clones it into the workspace's
// repos/memory; the guard lets git push and gh issue run only in that clone. ROADMAP 2.3 adds the
// list of workers (ADR-003 §7), shown on its own page (group `workers`).
import { z } from 'zod'
import { m } from '../meta'
import { DEFAULT_RULES, RULE_PATTERN } from '../../game-files'
import { MODELS, MODEL_COST, costWords } from '../../contract/models'
import { EFFORTS } from './bot'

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

// ---------- /progress-record (docs/HANDOFF-progress-settings.md) ----------

// The model a round of /progress-record runs on. `inherit`: the bot does the round itself, as it did
// before this setting. Any other: the bot hands the reading and writing to a subagent on that model.
// The guard lets a subagent use the bot's model or a cheaper one (lib/project.ts): a model dearer than the
// bot's runs as the bot's, and the director page says so (setup.capped, ADR-018 case 5).
export const PROGRESS_MODELS = ['inherit', ...MODELS] as const
// A Discord id of a room. A forum's posts are read through the forum's own id.
const ROOM_ID = /^\d{17,20}$/
// A tool as Claude Code names it in a subagent's `tools`: a built-in (Read, WebSearch) or an MCP
// tool or server (mcp__server__tool, mcp__server__*).
export const TOOL_NAME = /^(?:[A-Z][A-Za-z]{1,39}|mcp__[A-Za-z0-9_-]{1,120}(?:__\*)?)$/
// The folder under repos/ a game repository is cloned into: its name, as the keys of cursor.json
// allow (lib/progress.ts). `memory` is the director's own clone and stays that.
export const repoFolder = (repo: string) => (repo.split('/')[1] ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const unique = (list: string[]) => new Set(list).size === list.length

export const Progress = z.object({
  model: z.enum(PROGRESS_MODELS).default('sonnet').meta(m({
    title: 'โมเดลที่ใช้บันทึก', description: 'โมเดลของรอบ /progress-record เท่านั้น ไม่เปลี่ยนโมเดลของบอตตอนคุยปกติ · ถ้าตั้งสูงกว่าโมเดลของบอต แอปจะใช้โมเดลของบอตแทน',
    group: 'progress', scope: 'app', restart: 'live', risk: 'medium', store: 'config', since: '0.7.0',
    options: {
      inherit: { label: 'ตามบอต', help: 'บอตทำรอบเองด้วยโมเดลของบอต (แบบเดิม) · ใช้เมื่อรอบที่ส่งให้ผู้ช่วยย่อยมีปัญหา · กินโควตาตามโมเดลของบอต', costFrom: 'bot.model' },
      haiku: { label: 'Haiku', help: `ประหยัดที่สุด · ${costWords('haiku')} · เหมาะกับโปรเจกต์เล็ก อาจถามมากขึ้น`, cost: MODEL_COST.haiku },
      sonnet: { label: 'Sonnet', help: 'สมดุล (แนะนำ)', cost: MODEL_COST.sonnet },
      opus: { label: 'Opus', help: `ละเอียดกว่า · กินโควตา${costWords('opus')}`, cost: MODEL_COST.opus, risk: 'high', confirm: `ทุกรอบของ /progress-record จะใช้โมเดลนี้ ซึ่งกินโควตา${costWords('opus')} ยืนยันหรือไม่` },
      fable: { label: 'Fable', help: `ละเอียดที่สุด · กินโควตา${costWords('fable')} · ใช้ได้เมื่อบอตใช้ Fable ด้วย`, cost: MODEL_COST.fable, risk: 'high', confirm: `ทุกรอบของ /progress-record จะใช้ Fable ซึ่งกินโควตา${costWords('fable')} และใช้โควตารายสัปดาห์ของ Fable · ใช้ได้จริงเมื่อโมเดลของบอตเป็น Fable ด้วย ยืนยันหรือไม่` },
    },
  })),
  // Claude Code gives a subagent the session's effort only when it runs on the session's own model
  // (docs, sub-agents "Choose an effort level", read 2026-11-14), so a worker on another model needs its own.
  effort: z.enum(['inherit', ...EFFORTS]).default('inherit').meta(m({
    title: 'ระดับความคิดของรอบ', description: 'ให้ผู้ช่วยย่อยของรอบคิดละเอียดแค่ไหน · "ตามปกติ" = ถ้าใช้โมเดลเดียวกับบอตจะได้ระดับของบอต ถ้าคนละโมเดลจะได้ค่าตั้งต้นของโมเดลนั้น · ไม่มีผลเมื่อโมเดลที่ใช้บันทึกเป็น "ตามบอต"',
    group: 'progress', scope: 'app', restart: 'live', risk: 'medium', store: 'config', since: '0.7.0',
    options: {
      inherit: { label: 'ตามปกติ', help: 'ไม่ระบุระดับให้ผู้ช่วยย่อย (แนะนำ)', rank: 0 },
      low: { label: 'ต่ำ', help: 'เร็วและประหยัด อาจพลาดรายละเอียด', rank: 1 },
      medium: { label: 'กลาง', help: 'งานทั่วไป', rank: 2 },
      high: { label: 'สูง', help: 'ตรวจเทียบละเอียดขึ้น กินโควตามากขึ้น', rank: 3 },
      xhigh: { label: 'สูงมาก', help: 'กินโควตามาก', rank: 4, risk: 'high', confirm: 'ทุกรอบของ /progress-record จะคิดที่ระดับนี้ ซึ่งกินโควตามากกว่าระดับกลางหลายเท่า ยืนยันหรือไม่' },
      max: { label: 'สูงสุด', help: 'กินโควตามากที่สุด ไม่ควรเปิดทิ้งไว้', rank: 5, risk: 'high', confirm: 'ทุกรอบของ /progress-record จะคิดที่ระดับสูงสุด ซึ่งกินโควตามากที่สุด ยืนยันหรือไม่' },
    },
  })),
  waitHours: z.number().int().min(1, { error: 'อย่างน้อย 1 ชั่วโมง' }).max(168, { error: 'ไม่เกิน 168 ชั่วโมง (7 วัน)' }).default(24).meta(m({
    title: 'รอคำตอบนานแค่ไหน', description: 'คำถามของบอตที่ไม่มีคนตอบ เมื่อเกินเวลานี้และมีคนสั่งรอบใหม่ บอตจะบันทึกข้อนั้นเป็น "ยังไม่ชัด" แล้วทำรอบต่อ',
    group: 'progress', scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'ชั่วโมง', since: '0.7.0',
  })),
  roundsPerDay: z.number().int().min(1, { error: 'อย่างน้อย 1 รอบ' }).max(50, { error: 'ไม่เกิน 50 รอบ' }).default(5).meta(m({
    title: 'บันทึกได้กี่รอบต่อวัน', description: 'เกินจำนวนนี้ บอตจะไม่เริ่มรอบใหม่จนถึงวันถัดไป · ใช้คุมโควตา',
    group: 'progress', scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'รอบ', since: '0.7.0',
  })),
  // Chosen on the director page's own card (names instead of ids), saved through the same API.
  channels: z.array(z.string().regex(ROOM_ID, { error: 'id ของห้องเป็นตัวเลข 17 ถึง 20 หลัก' }))
    .max(20, { error: 'เลือกได้ไม่เกิน 20 ห้อง' }).refine(unique, { error: 'มีห้องซ้ำกัน' })
    .default([]).meta(m({
      title: 'ห้องที่อ่านทุกรอบ', description: 'ห้องข้อความและห้องแบบฟอรัมที่แอปอ่านให้บอตตอนเริ่มรอบ โดยไม่ต้องมีใครสั่ง /on ในห้องนั้น',
      group: 'progress', scope: 'app', restart: 'live', risk: 'high', store: 'config', internal: true, since: '0.7.0',
      confirm: 'ข้อความของทุกคนในห้องที่เลือกจะถูกส่งให้ Claude ทุกรอบของ /progress-record · ห้องข้อความที่เพิ่มใหม่ได้ข้อความแจ้งหนึ่งข้อความ ส่วนฟอรัมไม่มีโพสต์แจ้ง เว้นแต่เปิด "แจ้งในห้องนี้" ไว้ · ระหว่างรอบ คนที่คุยกับบอตได้อาจถามถึงข้อความเหล่านี้ได้ ยืนยันหรือไม่',
    })),
  // Whether a listed room is told that the bot reads it (ADR-018 D5). Not named here: a text room is told with
  // one message, a forum gets no post (in a forum the notice is a new post of its own). A room not told by
  // choice is read all the same; one whose notice failed is not, until it can be told.
  notify: z.record(z.string().regex(ROOM_ID), z.boolean()).default({}).meta(m({
    title: 'แจ้งในห้องที่อ่าน', description: 'ห้องข้อความได้ข้อความแจ้งหนึ่งข้อความเมื่อเพิ่มเข้ารายการ ฟอรัมไม่มีโพสต์แจ้ง เว้นแต่เปิดไว้ทีละห้อง',
    // Turning a notice on posts in a room people read, a new post in a forum: asked first, even for a room
    // already listed (rule 1; the owner's complaint about share-zone, 2026-11-15).
    group: 'progress', scope: 'app', restart: 'live', risk: 'high', store: 'config', internal: true, since: '0.7.0',
    confirm: 'ห้องที่เปิด "แจ้ง" จะได้ข้อความแจ้งทันทีที่บันทึก ในฟอรัมคือโพสต์ใหม่หนึ่งโพสต์ที่ทุกคนในห้องเห็น ยืนยันหรือไม่',
  })),
  // Which posts of a listed forum are read (ADR-018 D4): every post (the default, a new post included), the posts
  // that carry one of `tags`, or only the posts in `posts` (a new post waits until someone picks it).
  forums: z.record(z.string().regex(ROOM_ID), z.object({
    mode: z.enum(['all', 'tags', 'posts']),
    tags: z.array(z.string().regex(ROOM_ID)).max(20).default([]),
    posts: z.array(z.string().regex(ROOM_ID)).max(500).default([]),
  })).default({}).meta(m({
    title: 'โพสต์ของฟอรัมที่อ่าน', description: 'ต่อฟอรัม: ทุกโพสต์ (รวมโพสต์ใหม่), เฉพาะโพสต์ที่มีแท็กที่เลือก หรือเฉพาะโพสต์ที่เลือก (โพสต์ใหม่ไม่รวม)',
    group: 'progress', scope: 'app', restart: 'live', risk: 'medium', store: 'config', internal: true, since: '0.7.0',
  })),
  // What the bot may read of a game repository (docs/ADR-015): never code, never another AI's instructions
  // (lib/game-files.ts decides). Patterns from the repository's root, like git's.
  docFiles: z.array(z.string().regex(RULE_PATTERN, { error: 'ใช้ได้เฉพาะตัวอักษร ตัวเลข - _ . / * และช่องว่าง ไม่ขึ้นต้นด้วย / และไม่มี ..' }))
    .max(20, { error: 'ใส่ได้ไม่เกิน 20 รายการ' }).refine(unique, { error: 'มีรายการซ้ำกัน' })
    .default([...DEFAULT_RULES.docs]).meta(m({
      title: 'เอกสารของเกมที่บอตอ่าน', description: 'แบบชื่อไฟล์จากรากของ repo เกม เช่น docs/** หรือ *.md · นับเฉพาะ .md .txt .pdf .docx .pptx (ไฟล์ Word และ PowerPoint แอปแปลงเป็นข้อความให้)',
      group: 'progress', scope: 'app', restart: 'live', risk: 'medium', store: 'config', widget: 'list', since: '0.7.0',
    })),
  assetFiles: z.array(z.string().regex(RULE_PATTERN, { error: 'ใช้ได้เฉพาะตัวอักษร ตัวเลข - _ . / * และช่องว่าง ไม่ขึ้นต้นด้วย / และไม่มี ..' }))
    .max(20, { error: 'ใส่ได้ไม่เกิน 20 รายการ' }).refine(unique, { error: 'มีรายการซ้ำกัน' })
    .default([...DEFAULT_RULES.assets]).meta(m({
      title: 'asset ของเกมที่บอตอ่าน', description: 'แบบชื่อไฟล์จากรากของ repo เกม เช่น assets/** · นับเฉพาะไฟล์รูป เสียง โมเดล และฟอนต์ · ไฟล์ของเอนจิน (.import .meta .uid) ไม่นับ',
      group: 'progress', scope: 'app', restart: 'live', risk: 'medium', store: 'config', widget: 'list', since: '0.7.0',
    })),
  dataFiles: z.array(z.string().regex(RULE_PATTERN, { error: 'ใช้ได้เฉพาะตัวอักษร ตัวเลข - _ . / * และช่องว่าง ไม่ขึ้นต้นด้วย / และไม่มี ..' }))
    .max(20, { error: 'ใส่ได้ไม่เกิน 20 รายการ' }).refine(unique, { error: 'มีรายการซ้ำกัน' })
    .default([...DEFAULT_RULES.data]).meta(m({
      title: 'ข้อมูลเกมที่บอตอ่าน', description: 'แบบชื่อไฟล์ของข้อมูลเกม เช่น data/** (รายการการ์ด ศัตรู อาวุธ) · นับเฉพาะ .json และ .csv · ว่าง = ไม่อ่าน',
      group: 'progress', scope: 'app', restart: 'live', risk: 'medium', store: 'config', widget: 'list', since: '0.7.0',
    })),
  assetViews: z.number().int().min(0, { error: 'ต้องไม่ติดลบ' }).max(100, { error: 'ไม่เกิน 100 ชิ้น' }).default(20).meta(m({
    title: 'เปิดดูรูปได้กี่ชิ้นต่อรอบ', description: 'บอตเปิดดูเฉพาะ asset ที่เพิ่มหรือแก้ตั้งแต่รอบก่อน ไม่เกินจำนวนนี้ · ที่เกินยังถูกนับจากทะเบียน แค่ไม่ได้เปิดดู · รูปหนึ่งรูปกินโควตาราว 1,000 ถึง 1,600 token',
    group: 'progress', scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'ชิ้น', since: '0.7.0',
  })),
  pullMinutes: z.number().int().min(0, { error: 'ต้องไม่ติดลบ' }).max(1440, { error: 'ไม่เกิน 1440 นาที (1 วัน)' }).default(15).meta(m({
    title: 'ดึง repo เกมทุกกี่นาที', description: 'นอกรอบ แอปดึง repo เกมตามเวลานี้ เพื่อให้สิ่งที่บอตอ่านไม่เก่า · ระหว่างรอบที่ยังไม่จบ แอปไม่ดึง · 0 = ดึงเฉพาะตอนเริ่มรอบ',
    group: 'progress', scope: 'app', restart: 'live', risk: 'low', store: 'config', unit: 'นาที', since: '0.7.0',
  })),
  tools: z.array(z.string().regex(TOOL_NAME, { error: 'ชื่อเครื่องมือต้องเป็นแบบ Read, WebSearch หรือ mcp__ชื่อserver__*' }))
    .max(40, { error: 'ใส่ได้ไม่เกิน 40 รายการ' }).refine(unique, { error: 'มีชื่อซ้ำกัน' })
    .default([]).meta(m({
      title: 'จำกัดเครื่องมือของรอบ', description: 'ว่าง = ใช้เครื่องมือเท่าที่บอตมี · ใส่รายการ = รอบใช้ได้เฉพาะเครื่องมือในรายการ (เช่น Read, Write, Edit, Glob, Grep, Bash, WebSearch, mcp__plugin_discord_discord__*) · คนสั่งต้องมีหมวด "Subagent พิเศษ" ใน role และต้องเริ่มบอตใหม่',
      group: 'progress', scope: 'app', restart: 'bot', risk: 'high', store: 'config', widget: 'list', since: '0.7.0',
      confirm: 'รอบของ /progress-record จะใช้ได้เฉพาะเครื่องมือในรายการ ถ้าขาดเครื่องมือที่รอบต้องใช้ รอบจะหยุดกลางทาง · คนสั่งที่ไม่ใช่ Admin ต้องมีหมวด "Subagent พิเศษ" ยืนยันหรือไม่',
    })),
})

export const Director = z.object({
  memoryRepo: z.string().regex(GITHUB_REPO, { error: 'ใส่เป็น owner/ชื่อ repo เช่น ThanDK/memory' }).default('ThanDK/memory').meta(m({
    title: 'repo memory ของ director', description: 'repo บน GitHub ที่เป็นคิวงานของ worker (Issues) และที่เก็บรายงาน (owner/ชื่อ) · เปลี่ยนแล้วต้องกด "เตรียม repo memory" ใหม่ บอตจึงจะใช้ git และ gh ในนั้นได้',
    scope: 'app', restart: 'live', risk: 'high', store: 'config', since: '0.5.6',
    confirm: 'บอตจะสร้าง Issue และ push ไปที่ repo นี้ ยืนยันหรือไม่',
  })),
  gameRepos: z.array(z.string().regex(GITHUB_REPO, { error: 'ใส่เป็น owner/ชื่อ repo เช่น NEJGameStudio/prototype-game' }))
    .max(5, { error: 'ใส่ได้ไม่เกิน 5 repo' })
    .refine(unique, { error: 'มี repo ซ้ำกัน' })
    .refine(list => list.every(r => /^[a-z0-9][a-z0-9-]{0,39}$/.test(repoFolder(r)) && repoFolder(r) !== 'memory'), { error: 'ชื่อ repo ต้องมีตัวอักษรหรือตัวเลข และห้ามชื่อ memory' })
    .refine(list => unique(list.map(repoFolder)), { error: 'มี repo สองตัวที่ชื่อโฟลเดอร์ซ้ำกัน' })
    .default([]).meta(m({
      title: 'repo ของเกม', description: 'repo บน GitHub ที่ /progress-record ใช้เทียบกับที่คุยกันและนับ asset (owner/ชื่อ) · แอปเป็นคนดึงด้วย token ของแอป แล้วคัดลอกให้บอตเฉพาะเอกสาร asset และข้อมูลเกม ไม่มีโค้ด · เพิ่มแล้วกด "เตรียม repo ของเกม"',
      scope: 'app', restart: 'live', risk: 'high', store: 'config', widget: 'list', since: '0.7.0',
      confirm: 'เอกสาร asset และข้อมูลเกมของ repo นี้จะถูกคัดลอกไว้ในโฟลเดอร์ของบอต และคนที่คุยกับบอตได้อาจถามถึงได้ (โค้ดไม่ถูกคัดลอก) ยืนยันหรือไม่',
    })),
  progress: Progress,
  workers: z.record(
    z.string().regex(WORKER_ID).meta({ title: 'id', description: WORKER_ID_TEXT }),
    Worker,
    { error: iss => (iss.code === 'invalid_key' ? WORKER_ID_TEXT : undefined) },
  ).default({}).meta(m({
    title: 'Worker ทั้งหมด', description: 'คนที่รับงานจาก director · งานของ worker คือ Issue ใน repo memory ที่มี label worker:<id> · แอปยังไม่ใช้รายชื่อนี้สั่งงานเอง',
    group: 'workers', scope: 'app', restart: 'live', risk: 'low', store: 'config', widget: 'records', since: '0.5.6',
  })),
})
