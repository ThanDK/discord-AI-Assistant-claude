// The Thai words every page shares: the frame, the menu, the setting fields and the small helpers. Each
// page's own words are in a file of their own here (docs/ADR-006); the role page's are in th.ts.

export const FIELD_TEXT = {
  badgeBot: 'มีผลหลังรีสตาร์ตบอต', badgeApp: 'มีผลหลังเปิดแอปใหม่', badgeTunnel: 'ที่อยู่สาธารณะเปลี่ยน',
  badgeHigh: 'ต้องยืนยันก่อนบันทึก', badgeCritical: 'แก้ได้เฉพาะบนคอม',
  notSet: '(ไม่ได้ตั้ง)', on: 'เปิด', off: 'ปิด', empty: '(ว่าง)',
  unsaved: 'ยังไม่บันทึก', discardOne: 'ยกเลิกการแก้', reset: (v: string) => `คืนค่าเริ่มต้น (${v})`,
  badFile: (m: string) => `ค่าในไฟล์ไม่ถูกต้อง แอปใช้ค่าเริ่มต้นแทน: ${m}`,
  meanwhile: (v: string) => `มีคนบันทึกค่านี้เป็น ${v} ระหว่างที่แก้อยู่ ตอนบันทึกจะให้เลือกว่าจะใช้ค่าไหน`,
  readOnly: 'ไฟล์ตั้งค่ามาจากแอปเวอร์ชันใหม่กว่า จึงแสดงอย่างเดียว',
  locked: (why: string) => `ล็อกไว้: ${why}`,
  needsConfirm: 'ต้องยืนยัน',
  // ADR-021: a stored value Claude Code no longer offers, no list from Claude Code yet (the stored value stays, ADR-022
  // S3), and a model with no effort levels.
  notOffered: 'Claude Code ไม่มีตัวเลือกนี้แล้ว · เลือกใหม่', notOfferedBadge: 'ไม่มีในรายการแล้ว',
  noList: 'ยังไม่ได้รายการจาก Claude Code ค่าที่ตั้งไว้ยังใช้อยู่ · กด "ตรวจใหม่" ที่การ์ดบัญชีในหน้าบอต',
  noLevels: 'รุ่นนี้ปรับระดับความคิดไม่ได้ (Claude Code บอก) · บอตจะเริ่มโดยไม่ส่งระดับความคิด',
  tighten: ' · ปรับได้แค่ให้เข้มขึ้น',
  listAdd: 'พิมพ์แล้วกด เพิ่ม', listFull: (n: number) => `ครบ ${n} รายการแล้ว`, add: 'เพิ่ม', remove: 'ลบ',
  listCount: (n: number, max: number) => `${n}/${max} รายการ`,
  listMin: (n: number) => ` · อย่างน้อย ${n} ตัวอักษร`,
  listDup: 'มีรายการนี้อยู่แล้ว',
  listShort: (title: string, n: number) => `${title}: อย่างน้อย ${n} ตัวอักษร`,
  jsonHint: 'ค่านี้ยังไม่มีช่องกรอกเฉพาะ แก้เป็น JSON ได้', jsonBad: 'JSON ไม่ถูกต้อง',
  noRecords: 'ยังไม่มีรายการ', optional: ' (ไม่บังคับ)',
  recordKeyFirst: (k: string) => `ใส่ ${k} ก่อน`,
  recordKeyBad: (k: string, v: string, why: string) => `${k} "${v}" ใช้ไม่ได้: ${why}`,
  recordKeyHelp: 'ดูรูปแบบที่ยอมในคำอธิบายของช่อง',
  recordDup: (k: string) => `มี ${k} อยู่แล้ว`,
  recordValueBad: (k: string, v: string) => `${k} "${v}" ใช้ไม่ได้`,
  saveCount: (n: number) => `ยังไม่บันทึก ${n} รายการ`, discardAll: 'ยกเลิกทั้งหมด', save: 'บันทึก',
  conflictTitle: 'มีคนแก้ค่าเหล่านี้ไปก่อนแล้ว', conflictLead: 'เลือกว่าจะใช้ค่าไหนในแต่ละช่อง แล้วบันทึกอีกครั้ง',
  useTheirs: (v: string) => `ใช้ค่าล่าสุด: ${v}`, useMine: (v: string) => `ใช้ค่าของฉัน: ${v}`, conflictOk: 'ใช้ตามที่เลือก',
} as const;

// The message after saving, from what the server says happened: no restart promise for a stopped bot,
// no DM promise when none will be sent.
export function saveMessage(r: { applied?: { path: string }[]; restart?: string[]; effects?: { tunnel?: string | null; willNotify?: boolean } }, o: { running?: boolean; remoteEnabled?: boolean } = {}): string {
  const applied = r.applied ?? [];
  if (!applied.length) return 'ไม่มีค่าที่เปลี่ยน';
  const restart = r.restart ?? [];
  const fx = r.effects ?? {};
  const parts = ['บันทึกแล้ว'];
  const dm = fx.willNotify ? ' · ลิงก์จะส่งทาง DM' : '';
  if (fx.tunnel === 'starting') parts.push(`กำลังเปิดทางเข้า Cloudflare${dm}`);
  else if (fx.tunnel === 'stopped') parts.push('ปิดทางเข้า Cloudflare แล้ว');
  else if (fx.tunnel === 'rotating') parts.push(`กำลังสร้างที่อยู่ Cloudflare ใหม่${dm}`);
  else if (applied.some(a => a.path === 'remote.emails') && !o.remoteEnabled) parts.push('ด่านอีเมลจะใช้เมื่อเปิด "เข้าถึงจากทุกที่"');
  if (restart.includes('bot')) parts.push(o.running ? 'รีสตาร์ตบอตเพื่อให้มีผล' : 'มีผลเมื่อเปิดบอตครั้งถัดไป');
  if (restart.includes('app')) parts.push('มีผลเมื่อเปิดแอปตั้งค่าใหม่');
  if (restart.length && restart.every(x => x === 'live')) parts.push('มีผลทันที');
  return parts.join(' · ');
}

export function ago(ts: number | string | null | undefined, now = Date.now()): string {
  if (ts === null || ts === undefined) return '';
  const t = typeof ts === 'number' ? ts : Date.parse(ts);
  const s = Math.round((now - t) / 1000);
  if (s < 45) return 'เมื่อสักครู่';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ชม.ที่แล้ว`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} วันที่แล้ว`;
  return new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}
export const toolName = (t: unknown) => String(t).replace(/^mcp__plugin_discord_discord__/, 'discord · ');
export const fullTime = (ts: number | string) => new Date(ts).toLocaleString('th-TH');
export const clock = (ms: number) => new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
// How long a room stays open, for a person: never "0 minutes" while it is still open.
export function timeLeft(until: number, now = Date.now()): string {
  const ms = until - now;
  if (ms < 60_000) return 'เหลือไม่ถึง 1 นาที';
  const m = Math.ceil(ms / 60_000);
  return m < 60 ? `เหลือ ${m} นาที` : `เหลือ ${Math.floor(m / 60)} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}`;
}
export function device(ua = ''): string {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'อุปกรณ์อื่น';
  const br = /Discord/i.test(ua) ? 'แอป Discord' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'เบราว์เซอร์';
  return `${br} · ${os}`;
}

export const NAV: { id: string; label: string; section?: string; icon: string; short: string; lead: string }[] = [
  { id: 'overview', label: 'ภาพรวม', icon: 'home', short: 'สถานะของบอตและสิ่งที่ควรตรวจ', lead: 'ดูสถานะของบอตและสิ่งที่ควรตรวจในที่เดียว มาหน้านี้ก่อนเมื่อสงสัยว่าบอตทำงานปกติหรือไม่' },
  { id: 'bot', label: 'บอต', icon: 'bot', short: 'โมเดล ระดับความคิด และการขออนุญาต', lead: 'เลือกโมเดล ระดับความคิด และวิธีขออนุญาตของบอต มาแก้เมื่ออยากให้บอตคิดดีขึ้น ประหยัดโควตาขึ้น หรือถามก่อนทำต่างจากเดิม' },
  { id: 'workspaces', label: 'Workspace', icon: 'folder', short: 'โฟลเดอร์ที่บอตใช้ทำงาน', lead: 'Workspace คือโฟลเดอร์ที่บอตใช้ทำงาน แต่ละโฟลเดอร์มีคำสั่งประจำและสิทธิ์ของตัวเอง มาหน้านี้เมื่อจะเริ่มงานเรื่องใหม่หรือสลับบอตไปทำงานอีกเรื่อง' },
  { id: 'usage', label: 'การใช้งาน', icon: 'clock', short: 'บอตใช้ token ไปเท่าไร', lead: 'ดูว่าบอตตอบกี่ครั้งและใช้ token ไปเท่าไรในแต่ละวัน มาดูเมื่ออยากรู้ว่าโควตาหมดไปกับอะไร' },
  { id: 'people', label: 'ผู้ใช้', icon: 'users', short: 'ใครคุยกับบอตได้', lead: 'กำหนดว่าใครคุยกับบอตได้และมีบทบาทอะไร มาหน้านี้เมื่อเพิ่มคน เปลี่ยนบทบาท หรือมีคำขอจับคู่รออยู่ · การปลดการ์ดตั้งที่หน้า Roles' },
  { id: 'roles', label: 'Roles', icon: 'badge', short: 'แต่ละคนสั่งบอตได้แค่ไหน', lead: 'กำหนดว่าแต่ละคนสั่งบอตได้แค่ไหน การ์ดเช็ก Discord id ของคนสั่งทุกครั้ง · คนที่ไม่มี role ที่ปลด การ์ดจะล็อกครบ' },
  { id: 'channels', label: 'ห้อง', icon: 'hash', short: 'ห้องที่บอตใช้ได้', lead: 'ดูว่าบอตใช้ห้องไหนได้ ใครใช้ได้ และห้องไหนเปิดอยู่ · เปิดหรือปิดห้องด้วยคำสั่ง /on และ /off ในห้องนั้น มาหน้านี้เมื่อเพิ่มห้อง เปลี่ยนคน หรือต้องปิดห้องที่ยังเปิดอยู่' },
  { id: 'permissions', label: 'สิทธิ์', icon: 'shield', short: 'สิ่งที่บอตทำบนคอมได้', lead: 'กำหนดว่าบอตทำอะไรบนคอมได้เอง อะไรต้องถามก่อน และอะไรห้ามทำ มาแก้เมื่อบอตติดสิทธิ์จนทำงานไม่ได้ หรืออยากให้เข้มขึ้น' },
  { id: 'access', label: 'การเข้าถึง', icon: 'globe', short: 'ทางเข้าแอปและอุปกรณ์ที่เข้าอยู่', lead: 'ตั้งทางเข้าแอปจากนอกบ้าน การแจ้งเตือนทาง DM และดูอุปกรณ์ที่เข้าสู่ระบบอยู่ มาแก้เมื่อจะใช้แอปจากข้างนอก หรือเห็นอุปกรณ์ที่ไม่รู้จัก' },
  { id: 'logs', label: 'บันทึก', icon: 'list', short: 'ย้อนดูว่าเกิดอะไรขึ้น', lead: 'ดูย้อนหลังว่าเกิดอะไรขึ้น · บอตใช้เครื่องมือ: บอตทำอะไรบนคอม ใช้ตอนตรวจงานของบอต · การแก้ไขในแอป: ใครแก้ค่าอะไร ใช้ตอนหาว่าค่าเปลี่ยนเพราะใคร · devlog ของแอป: การทำงานของแอปเอง ใช้ตอนแอปดับหรือทำงานผิด' },
  { id: 'director', label: 'ตั้งค่า director', section: 'Director', icon: 'message', short: 'repo กลางที่เก็บคิวงาน', lead: 'Director คือบอตตัวหลักที่แจกงานให้ worker ส่วน repo memory คือ repo บน GitHub ที่เก็บคิวงานและรายงานของทุกคน ตั้งครั้งเดียวตอนเริ่มใช้ หรือเมื่อเปลี่ยน repo' },
  { id: 'workers', label: 'Workers', icon: 'device', short: 'คนที่รับงานจาก director', lead: 'Worker คือคนที่รับงานจาก director ผ่าน Issue ใน repo memory แล้วทำบนเครื่องตัวเอง มาเพิ่มชื่อเมื่อมีคนใหม่มารับงาน' },
];

export const SHELL = {
  panel: 'แผงควบคุมของ owner', botFallback: 'บอต', online: 'ออนไลน์', starting: 'กำลังเริ่ม', offline: 'ออฟไลน์',
  // The app has not had its first answer from the bot's script yet (core/state/bot-status.ts).
  checking: 'กำลังตรวจ',
  safe: 'โหมดทดสอบ: แอปตัวนี้ไม่ส่งอะไรเข้า Discord ไม่เปิด/ปิดบอต และไม่เปิด tunnel',
  safeShort: 'โหมดทดสอบ', skip: 'ข้ามไปที่เนื้อหา',
  needsRestart: 'มีการตั้งค่าที่จะมีผลหลังรีสตาร์ตบอต', restartNow: 'รีสตาร์ตเพื่อใช้ค่าใหม่',
  start: 'เปิดบอต', restart: 'รีสตาร์ต', stop: 'ปิดบอต', theme: 'สลับโหมดสี', logout: 'ออกจากระบบ', menu: 'เมนู',
  stopTitle: 'ปิดบอต?', stopText: 'บอตจะออฟไลน์ใน Discord จนกว่าจะกดเปิดอีกครั้ง',
  restartTitle: 'รีสตาร์ตบอต?', restartText: 'บอตจะหยุดแล้วเปิดใหม่ งานที่บอตทำค้างอยู่จะหยุดกลางคัน · owner ที่เปิดการแจ้งเตือนไว้จะได้ DM ว่าบอตออฟไลน์และออนไลน์',
  roundTitle: 'รอบ /progress-record กำลังทำอยู่',
  doing: { start: 'กำลังเปิดบอต…', stop: 'กำลังปิดบอต…', restart: 'กำลังรีสตาร์ตบอต…' },
  stopped: 'ปิดบอตแล้ว', started: 'สั่งเปิดบอตแล้ว รอเชื่อม Discord สักครู่',
  door: (m: { local: boolean; door?: string }) => (m.local ? 'บนคอมที่รันบอต' : m.door === 'funnel' ? 'ผ่าน Funnel' : 'ผ่าน Cloudflare'),
  loadFailed: (m: string) => `โหลดข้อมูลไม่สำเร็จ: ${m}`, retry: 'ลองใหม่', loading: 'กำลังโหลด…', copyOk: 'คัดลอกแล้ว', copyFail: 'คัดลอกไม่ได้ ให้เลือกข้อความแล้วคัดลอกเอง',
  confirm: 'ยืนยัน', cancel: 'ยกเลิก', close: 'ปิด', copy: 'คัดลอก', open: 'เปิด',
  refresh: 'รีเฟรช', help: 'คำอธิบาย',
} as const;
