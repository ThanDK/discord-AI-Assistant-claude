// What the overview's "สิ่งที่ควรตรวจ" says: one short line for each, and the rest behind the ?. Pure:
// tests/settings/web-settings.test.ts runs it. It lives with the words because it is mostly words; each
// check says what its button does, and the page does it.
import type { AppChannel, AppState, ClaudeAccount, ServerRow } from '../../../../../lib/contract/app';
import type { SettingsDraft } from '../settings/draft';
import type { BotClass } from '../state/bot-status';
import { PAGE_OF_GROUP, valueName } from '../settings/schema';
import { CLAUDE_LOGIN } from './claude-login';
import { clock, timeLeft } from './text';

export type CheckAction =
  | { type: 'bot-start'; label: string }
  | { type: 'route'; to: string; label: string; query?: Record<string, string> }
  | { type: 'dm-policy'; value: string; label: string }
  | { type: 'close-room'; id: string; label: string };
export type Check = { kind: 'ok' | 'info' | 'warn' | 'danger'; text: string; more?: string; action?: CheckAction };

// Reconnecting takes seconds: only a connection that stays down is worth saying.
const CONNECT_GRACE_MS = 60_000;
const COMMANDS = '/on /off /clear /status /help';

// What is down is said along with what still works, and a state this code does not know is said too,
// never read as fine.
export function slashChecks(slash: AppState['slash'], now = Date.now()): Check[] {
  const w: Check[] = [];
  const g = slash?.gateway;
  const still = 'ห้องที่เปิดอยู่ยังปิดเองเมื่อครบเวลา และกด "ปิดตอนนี้" ที่หน้าห้องได้';
  if (g?.state === 'safe') w.push({ kind: 'info', text: 'โหมดทดสอบไม่เชื่อมต่อ Discord', more: `คำสั่ง ${COMMANDS} จึงใช้ไม่ได้ในแอปตัวนี้` });
  else if (g?.state === 'no-token') w.push({ kind: 'warn', text: 'ยังไม่มี token ของบอตบนเครื่องนี้', more: `แอปจึงรับคำสั่ง ${COMMANDS} ไม่ได้ · ใส่ด้วย setup-token.cmd แล้วเปิดแอปใหม่` });
  else if (g?.state === 'stopped') w.push({ kind: 'danger', text: `คำสั่ง ${COMMANDS} ใช้ไม่ได้`, more: `การเชื่อมต่อหยุดอยู่: ${g.reason ?? 'ไม่ทราบสาเหตุ'} · ${still}` });
  else if (g?.state === 'connecting') { if (now - (g.since ?? now) > CONNECT_GRACE_MS) w.push({ kind: 'warn', text: 'การเชื่อมต่อคำสั่งล่ม แอปกำลังต่อใหม่', more: `${COMMANDS} ใช้ไม่ได้ตอนนี้ · ${still}` }); }
  else if (g?.state !== 'ready') w.push({ kind: 'warn', text: 'อ่านสถานะการเชื่อมต่อคำสั่งไม่ได้', more: `ยังไม่รู้ว่า ${COMMANDS} ใช้ได้หรือไม่` });
  if (slash?.commands?.registered === false) w.push({ kind: 'warn', text: 'คำสั่งในห้องยังไม่ถูกลงทะเบียนกับ Discord', more: `${slash.commands.error ?? 'ไม่ทราบสาเหตุ'} · คนในห้องจะยังไม่เห็น ${COMMANDS}` });
  return w;
}

// What is open now and who it reads, and what a /on would open to everyone.
// docs/ADR-019: the servers the bot works in. Nothing is said of the ordinary setup (the servers chosen, the bot
// in each). What is said: no server chosen (no command and no room works anywhere), a chosen server the bot is no
// longer in, and a server the bot was added to that nobody chose (the bot is public: anyone can add it).
export function serverChecks(servers: ServerRow[] | undefined): Check[] {
  const w: Check[] = [];
  if (!servers) return w;
  const go: CheckAction = { type: 'route', to: 'channels', label: 'ไปหน้าห้อง' };
  const chosen = servers.filter(s => s.selected);
  if (!chosen.length) w.push({ kind: 'warn', text: 'ยังไม่ได้เลือกเซิร์ฟเวอร์ที่บอตทำงาน', more: 'บอตไม่รับคำสั่งและเปิดห้องไม่ได้ในเซิร์ฟเวอร์ใดเลย จนกว่าจะเลือกที่หน้าห้อง', action: go });
  for (const s of chosen) if (s.present === false) w.push({ kind: 'warn', text: `บอตไม่อยู่ในเซิร์ฟเวอร์ ${s.name} แล้ว`, more: 'ห้องของเซิร์ฟเวอร์นี้ใช้ไม่ได้: เชิญบอตกลับเข้าไป หรือเอาเซิร์ฟเวอร์ออกที่หน้าห้อง', action: go });
  const others = servers.filter(s => !s.selected && s.present === true);
  if (chosen.length && others.length) w.push({ kind: 'info', text: `บอตอยู่ในอีก ${others.length} เซิร์ฟเวอร์ที่ไม่ได้เลือก`, more: `${others.map(s => s.name).join(', ')} · บอตไม่ทำอะไรที่นั่น ถ้าต้องการใช้ ให้เลือกที่หน้าห้อง`, action: go });
  return w;
}

export function roomChecks(channels: AppChannel[], now = Date.now()): Check[] {
  const w: Check[] = [];
  for (const c of channels) {
    if (!c.enabled) continue;
    const close: CheckAction = { type: 'close-room', id: c.id, label: 'ปิดตอนนี้' };
    const open = !!c.openUntil && c.openUntil > now;
    const left = open ? `${timeLeft(c.openUntil!, now)} (ถึง ${clock(c.openUntil!)})` : '';
    if (left && !c.allowFrom.length) w.push({ kind: 'danger', text: `#${c.name} เปิดให้ทุกคนอยู่ ${left}`, more: 'ทุกข้อความของทุกคนในห้องไปถึง Claude บนคอมคุณและกินโควตา', action: close });
    else if (left) w.push({ kind: 'info', text: `#${c.name} เปิดอยู่ ${left}`, more: 'บอตอ่านทุกข้อความของคนที่ได้รับอนุญาต', action: close });
    if (c.missing) w.push({ kind: 'warn', text: `ห้อง ${c.id} ไม่มีในเซิร์ฟเวอร์แล้ว`, more: 'แต่ยังอยู่ในรายการ', action: { type: 'route', to: 'channels', label: 'ไปดู' } });
    else if (!left && !c.allowFrom.length) w.push({ kind: 'warn', text: `#${c.name} ตั้งให้ทุกคนในห้องใช้บอตได้`, more: 'เมื่อเปิดด้วย /on ทุกข้อความของทุกคนจะไปถึง Claude บนคอมคุณ', action: { type: 'route', to: 'channels', label: 'แก้ไข', query: { edit: c.id } } });
  }
  return w;
}

// null only when the account is known to be fine. A check that could not be made is said as such.
export function accountWarning(a: ClaudeAccount | null, error?: string): Check | null {
  const unknown = 'ยังไม่รู้ว่าบอตจะเริ่มได้หรือไม่';
  if (!a) return { kind: 'warn', text: 'ตรวจบัญชี Claude ของบอตไม่ได้', more: `${error || 'ไม่ทราบสาเหตุ'} · ${unknown}` };
  if (!a.installed) return { kind: 'warn', text: 'ไม่พบ Claude Code บนเครื่องนี้', more: 'บอตเริ่มไม่ได้จนกว่าจะติดตั้ง' };
  if (!a.readable) return { kind: 'warn', text: 'อ่านผลจาก claude auth status ไม่ออก', more: `Claude Code อาจเก่าหรือใหม่กว่าที่แอปรู้จัก · ${unknown}` };
  if (!a.loggedIn) return { kind: 'warn', text: `Claude Code ${CLAUDE_LOGIN.notLoggedIn}`, more: CLAUDE_LOGIN.howToLogin };
  if (!a.subscription) return { kind: 'danger', text: `บัญชี Claude ใช้วิธี ${a.authMethod || '?'} ไม่ใช่ subscription`, more: 'บอตจะไม่เริ่ม เพราะแบบอื่นคิดเงินต่อ token' };
  return null;
}

const FILE: Record<string, string> = { config: 'bot.config.json', access: 'access.json ของ plugin' };
const filesOf = (list: ReturnType<SettingsDraft['leaves']>) => [...new Set(list.map(l => FILE[l.meta.store ?? ''] ?? FILE['config']))].join(' หรือ ');
const named = (list: ReturnType<SettingsDraft['leaves']>) => list.map(l => `${l.meta.title} (${l.meta.at ?? l.path})`).join(', ');
// Set by the app itself: differing from the default says nothing to review.
const SET_BY_APP = new Set(['remote.oauthBaseUrl']);
// Edited on a card of their own (the rooms card of the director page), not by a field: shown on the web all the same.
const ON_A_CARD = new Set(['director.progress.channels', 'director.progress.notify', 'director.progress.forums']);

export function settingsChecks(draft: SettingsDraft): Check[] {
  const w: Check[] = [];
  const fileBad = draft.fileInvalid();
  if (fileBad.length) w.push({ kind: 'danger', text: 'อ่านไฟล์ตั้งค่าบางส่วนไม่ได้', more: fileBad.map(i => i.message).join(' · ') });
  const bad = draft.leaves().filter(l => draft.invalidOf(l.path));
  const badField = bad.filter(l => !l.meta.internal);
  const badInternal = bad.filter(l => l.meta.internal);
  if (badField.length) w.push({ kind: 'warn', text: `ค่าในไฟล์ตั้งค่าไม่ถูกต้อง ${badField.length} ค่า`, more: `แอปใช้ค่าเริ่มต้นแทน: ${badField.map(l => l.meta.title).join(', ')}`, action: { type: 'route', to: PAGE_OF_GROUP[badField[0].group] ?? 'overview', label: 'ดู' } });
  if (badInternal.length) w.push({ kind: 'warn', text: `ค่าในไฟล์ตั้งค่าไม่ถูกต้อง ${badInternal.length} ค่า`, more: `แอปใช้ค่าเริ่มต้นแทน: ${named(badInternal)} · แก้ได้ใน ${filesOf(badInternal)} บนคอม` });
  // A value someone set before the field left the page, or by hand, still applies: say so. A locked one
  // is the app's own record, and roles have their own page.
  const changed = draft.leaves().filter(l => l.meta.internal && !l.meta.locked && !SET_BY_APP.has(l.path) && !ON_A_CARD.has(l.path) && l.group !== 'roles' && !draft.invalidOf(l.path) && !draft.isDefault(l.path));
  if (changed.length) w.push({ kind: 'info', text: `มี ${changed.length} ค่าที่ไม่แสดงบนเว็บ ตั้งต่างจากค่าเริ่มต้น: ${changed.slice(0, 3).map(l => l.meta.title).join(', ')}${changed.length > 3 ? ' …' : ''}`, more: `ยังมีผลอยู่: ${named(changed)} · แก้ได้ใน ${filesOf(changed)} บนคอม` });
  return w;
}

// ADR-021: what the bot's model and effort cost, from the choices the schema has from Claude Code (lib/settings/
// live-options.ts): a model at twice the cost of Sonnet or more, or of a price the app does not know, with an effort
// that asks first. A model Claude Code no longer lists is said too: the bot would start and fail at the first message.
export function modelChecks(S: Pick<AppState, 'config'>, draft: SettingsDraft | null): Check[] {
  const w: Check[] = [];
  const model = draft?.leaf('bot.model');
  const effort = draft?.leaf('bot.effort');
  if (!model || !draft?.loaded) return w;
  const listed = model.node.enum ?? [];
  // The names are those of the overview's badges (schema.ts valueName): Claude Code's for the model, the level's Thai word.
  const modelName = valueName(model, S.config.model);
  if (listed.length && !listed.includes(S.config.model)) w.push({ kind: 'danger', text: `โมเดลที่ตั้งไว้ (${modelName}) ไม่อยู่ในรายการของ Claude Code แล้ว`, more: 'บอตจะเปิดได้แต่ตอบข้อความไม่ได้ · เลือกโมเดลใหม่ที่หน้าบอต', action: { type: 'route', to: 'bot', label: 'เลือกใหม่' } });
  const m = model.meta.options?.[S.config.model];
  const e = effort?.meta.options?.[S.config.effort];
  const dear = !!m && (m.cost === undefined || m.cost >= 2);
  if (dear && e && (e.risk === 'high' || e.risk === 'critical')) w.push({ kind: 'warn', text: `บอตใช้ ${modelName} ระดับ ${valueName(effort, S.config.effort)}`, more: 'ค่านี้กินโควตามากที่สุด', action: { type: 'route', to: 'bot', label: 'เปลี่ยน' } });
  return w;
}
const ORDER: Record<Check['kind'], number> = { danger: 0, warn: 1, ok: 2, info: 3 };

// 'checking' (the app's first answer from the bot's script is on its way) says nothing of the bot: it may well run.
export function allChecks(S: AppState, botClass: BotClass, draft: SettingsDraft | null, account: Check | null | undefined, now = Date.now()): Check[] {
  const w: Check[] = [];
  if (botClass === 'off') w.push({ kind: 'danger', text: 'บอตออฟไลน์อยู่', more: 'ตอนนี้ไม่มีใครคุยกับบอตใน Discord ได้', action: { type: 'bot-start', label: 'เปิดบอต' } });
  if (botClass === 'mid') w.push({ kind: 'warn', text: 'บอตเปิดอยู่แต่ยังไม่เชื่อม Discord', more: 'ถ้าค้างนานกว่า 1 นาที ให้ดูหน้าต่างบอตบนคอม' });
  const W = S.workspaces;
  if (W.profiles[W.active] && !W.profiles[W.active].valid) w.push({ kind: 'danger', text: 'โฟลเดอร์ workspace ที่ตั้งไว้ไม่ถูกต้อง', more: 'บอตเปิดไม่ได้จนกว่าจะแก้ workspace ใน bot.config.json (ระหว่างนี้แอปแก้ไฟล์ใน bot/)', action: { type: 'route', to: 'workspaces', label: 'ดู' } });
  if (S.pending.length) w.push({ kind: 'warn', text: `มีคำขอจับคู่รออนุมัติ ${S.pending.length} รายการ`, action: { type: 'route', to: 'people', label: 'ไปดู' } });
  if (S.dmPolicy === 'pairing') w.push({ kind: 'warn', text: 'นโยบาย DM ยังเปิดรับคำขอจับคู่', more: 'ใครในเซิร์ฟเวอร์ก็ขอรหัสได้ ควรเปลี่ยนเป็น "เฉพาะรายชื่อ" เมื่อเพิ่มคนครบ', action: { type: 'dm-policy', value: 'allowlist', label: 'เปลี่ยนเลย' } });
  if (S.dmPolicy === 'disabled') w.push({ kind: 'danger', text: 'นโยบาย DM ปิดรับข้อความอยู่', more: 'บอตไม่รับข้อความใหม่ แต่ปุ่มอนุมัติสิทธิ์ยังใช้ได้ · ถ้าต้องการหยุดจริงให้ปิดบอต', action: { type: 'dm-policy', value: 'allowlist', label: 'เปิดกลับ' } });
  w.push(...slashChecks(S.slash, now), ...serverChecks(S.servers), ...roomChecks(S.channels, now));
  if (account) w.push(account);
  if (!Object.values(S.lockdown).every(Boolean)) w.push({ kind: 'danger', text: 'การล็อกความปลอดภัยของบอตไม่ครบ', more: 'ให้ปิดแล้วเปิดแอปตั้งค่าใหม่บนคอม (แอปใส่ค่าล็อกให้ตอนเริ่ม) แล้วรีสตาร์ตบอต' });
  if (S.config.permissionMode === 'auto') w.push({ kind: 'warn', text: 'โหมดอนุมัติเป็น "ให้ AI ตัดสินเอง"', more: 'แนะนำ "ถามก่อนทุกครั้ง" สำหรับบอตที่รับคำสั่งจาก Discord', action: { type: 'route', to: 'bot', label: 'เปลี่ยน' } });
  // The plugin sends its Allow/Deny buttons to everyone on the DM allowlist, not only owners.
  const approvers = S.users.filter(u => u.dm && !u.owner);
  if (approvers.length && S.config.permissionMode !== 'dontAsk') w.push({ kind: 'danger', text: `คนที่ไม่ใช่ owner ${approvers.length} คนกดอนุมัติคำสั่งของบอตได้`, more: `${approvers.map(u => u.name || u.id).join(', ')} เปิด DM อยู่ จึงได้ปุ่มอนุมัติด้วย (กดให้บอตใช้เครื่องมือบนคอมคุณได้) · ปิด DM ของคนนั้น หรือใช้โหมด "ทำเฉพาะที่อนุญาต"`, action: { type: 'route', to: 'people', label: 'แก้ไข', query: { edit: approvers[0].id } } });
  for (const u of S.users.filter(u => u.unset)) w.push({ kind: 'warn', text: `${u.name || u.id} ยังไม่มีบทบาท`, more: 'บอตจะไม่ทำตามคำขอของคนนี้ กดบันทึกผู้ใช้ครั้งหนึ่งเพื่อกำหนดบทบาท', action: { type: 'route', to: 'people', label: 'ตั้งบทบาท', query: { edit: u.id } } });
  w.push(...modelChecks(S, draft));
  const broad = S.permissions.broad ?? [];
  if (broad.length) w.push({ kind: 'danger', text: 'มีกฎสิทธิ์ที่กว้างเกินไป', more: `${broad.map(b => `${b.rule} (${b.list === 'allow' ? 'อนุญาต' : 'ถามก่อน'})`).join(', ')} · ใครที่สั่งบอตหรือกดปุ่มอนุมัติได้ก็ใช้สิทธิ์นี้ได้`, action: { type: 'route', to: 'permissions', label: 'ตรวจ' } });
  if (draft?.loaded) w.push(...settingsChecks(draft));
  if (S.owners.length === 1) w.push({ kind: 'info', text: 'มี owner คนเดียว', more: 'ถ้าเข้าบัญชี Discord นี้ไม่ได้ จะเข้าแอปนี้จากภายนอกไม่ได้ แนะนำให้มี owner สำรองอีกคน' });
  if (S.remote.enabled && S.remote.status === 'error') w.push({ kind: 'danger', text: 'เข้าถึงจากทุกที่มีปัญหา', more: S.remote.error ?? 'ไม่ทราบสาเหตุ' });
  // What needs doing first, then what is only worth knowing.
  return w.map((c, i) => ({ c, i })).sort((a, b) => ORDER[a.c.kind] - ORDER[b.c.kind] || a.i - b.i).map(x => x.c);
}
