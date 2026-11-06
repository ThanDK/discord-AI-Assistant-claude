// The Thai words of the moved pages. The role page's are in th.ts.

export const FIELD_TEXT = {
  badgeLocked: 'ล็อกไว้', badgeBot: 'มีผลหลังรีสตาร์ตบอต', badgeApp: 'มีผลหลังเปิดแอปใหม่', badgeTunnel: 'ที่อยู่สาธารณะเปลี่ยน',
  badgeHigh: 'ต้องยืนยันก่อนบันทึก', badgeCritical: 'แก้ได้เฉพาะบนคอม',
  notSet: '(ไม่ได้ตั้ง)', on: 'เปิด', off: 'ปิด', empty: '(ว่าง)',
  unsaved: 'ยังไม่บันทึก', discardOne: 'ยกเลิกการแก้', reset: (v: string) => `คืนค่าเริ่มต้น (${v})`,
  badFile: (m: string) => `ค่าในไฟล์ไม่ถูกต้อง แอปใช้ค่าเริ่มต้นแทน: ${m}`,
  meanwhile: (v: string) => `มีคนบันทึกค่านี้เป็น ${v} ระหว่างที่แก้อยู่ ตอนบันทึกจะให้เลือกว่าจะใช้ค่าไหน`,
  readOnly: 'ไฟล์ตั้งค่ามาจากแอปเวอร์ชันใหม่กว่า จึงแสดงอย่างเดียว',
  locked: (why: string) => `ล็อกไว้: ${why}`,
  quota: (c: string) => `โควตา ~${c}`, needsConfirm: 'ต้องยืนยัน',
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
  safe: 'โหมดทดสอบ: แอปตัวนี้ไม่ส่งอะไรเข้า Discord ไม่เปิด/ปิดบอต และไม่เปิด tunnel',
  needsRestart: 'มีการตั้งค่าที่จะมีผลหลังรีสตาร์ตบอต', restartNow: 'รีสตาร์ตเลย',
  start: 'เปิดบอต', restart: 'รีสตาร์ต', stop: 'ปิดบอต', theme: 'สลับโหมดสี', logout: 'ออกจากระบบ', menu: 'เมนู',
  stopTitle: 'ปิดบอต?', stopText: 'บอตจะออฟไลน์ใน Discord จนกว่าจะกดเปิดอีกครั้ง',
  doing: { start: 'กำลังเปิดบอต…', stop: 'กำลังปิดบอต…', restart: 'กำลังรีสตาร์ตบอต…' },
  stopped: 'ปิดบอตแล้ว', started: 'สั่งเปิดบอตแล้ว รอเชื่อม Discord สักครู่',
  door: (m: { local: boolean; door?: string }) => (m.local ? 'บนคอมที่รันบอต' : m.door === 'funnel' ? 'ผ่าน Funnel' : 'ผ่าน Cloudflare'),
  loadFailed: (m: string) => `โหลดข้อมูลไม่สำเร็จ: ${m}`, retry: 'ลองใหม่', loading: 'กำลังโหลด…', copyOk: 'คัดลอกแล้ว', copyFail: 'คัดลอกไม่ได้ ให้เลือกข้อความแล้วคัดลอกเอง',
  confirm: 'ยืนยัน', cancel: 'ยกเลิก', close: 'ปิด', copy: 'คัดลอก', open: 'เปิด',
  refresh: 'รีเฟรช', oldPages: 'หน้าเดิม', help: 'คำอธิบาย',
} as const;

export const LOGIN = {
  title: 'แอปตั้งค่าบอต', lead: 'สำหรับ owner ของบอตเท่านั้น', discord: 'เข้าสู่ระบบด้วย Discord',
  discordHelp: 'Discord ยืนยันว่าเป็นบัญชีของคุณ แอปตรวจแค่ว่าเป็น owner หรือไม่',
  dmTitle: 'หรือขอลิงก์เข้าสู่ระบบทาง DM', who: 'ชื่อผู้ใช้ Discord หรือ User ID', send: 'ส่งลิงก์ไปที่ DM',
  dmHelp: 'บอตจะส่งลิงก์ไปที่ DM ของคุณใน Discord · ใช้ได้ครั้งเดียว ภายในเวลาที่ตั้งไว้ (ค่าเริ่มต้น 15 นาที)',
  sent: 'ถ้าบัญชีนี้เป็น owner บอตจะส่งลิงก์ไปที่ DM ภายในไม่กี่วินาที เปิด Discord แล้วกดลิงก์นั้นได้เลย',
  sentHelp: 'ไม่ได้รับ DM? ตรวจว่าพิมพ์ชื่อถูก และเปิด Direct Messages จากสมาชิกเซิร์ฟเวอร์ไว้ใน Privacy Settings',
  reasons: {
    expired: 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่ได้ด้านล่าง', slow: 'เข้าบ่อยเกินไป รอสักครู่แล้วลองใหม่',
    key: 'key ของคอมนี้ถูกเปลี่ยนแล้ว เปิดแอปใหม่ผ่าน settings.cmd หรือเข้าสู่ระบบด้วย Discord', out: 'ออกจากระบบแล้ว',
    denied: 'บัญชี Discord นี้ไม่ใช่ owner ของบอต ให้ owner คนอื่นตั้งบทบาทของคุณเป็น Owner ที่หน้า "ผู้ใช้" ก่อน',
    failed: 'เข้าสู่ระบบด้วย Discord ไม่สำเร็จ ลองใหม่อีกครั้ง หรือขอลิงก์ทาง DM ด้านล่าง',
  } as Record<string, string>,
  linkTitle: 'ยืนยันการเข้าสู่ระบบ', linkLead: 'กดปุ่มด้านล่างเพื่อเข้าแอปตั้งค่าบอตบนอุปกรณ์นี้', linkButton: 'เข้าสู่ระบบ',
  linkHelp: 'ถ้าคุณไม่ได้ขอเข้าสู่ระบบ ปิดหน้านี้ได้เลย ลิงก์จะหมดอายุเอง', linkRetry: (e: string) => `${e} · ลิงก์ยังใช้ได้ กดอีกครั้งเพื่อลองใหม่`,
} as const;

export const OVERVIEW = {
  dmPeople: 'คุยกับบอตทาง DM ได้', owners: 'Owner', openRooms: 'ห้องที่เปิดอยู่', pairing: 'คำขอจับคู่', botStatus: 'สถานะบอต',
  since: (t: string) => `เปิดเมื่อ ${t}`, notStarted: 'ยังไม่ได้เปิด', effort: (e: string) => `effort ${e}`,
  modes: { manual: 'ถามก่อนทุกครั้ง', dontAsk: 'ทำเฉพาะที่อนุญาต', auto: 'ให้ AI ตัดสินเอง' } as Record<string, string>,
  checks: 'สิ่งที่ควรตรวจ', alsoKnow: (n: number) => `เรื่องที่ควรรู้อีก ${n} ข้อ`, allGood: 'ทุกอย่างเรียบร้อย ไม่มีอะไรต้องแก้', recentAdmin: 'การแก้ไขล่าสุด', recentAudit: 'บอตใช้เครื่องมือล่าสุด', all: 'ดูทั้งหมด',
  noAdmin: 'ยังไม่มีการแก้ไข', noAudit: 'บอตยังไม่ได้ใช้เครื่องมือ',
} as const;

export const BOT = {
  autostartFirst: 'เปิด "เปิดแอปตั้งค่าเมื่อล็อกอิน Windows" ที่หน้าการเข้าถึงก่อน',
  personaTitle: 'ตัวตนและบุคลิกของบอต', preview: 'พรีวิว', previewNote: 'พรีวิวเท่านั้น · ยังไม่ได้เชื่อมกับบอต Discord จริง · ค่าในส่วนนี้ไม่ถูกบันทึกและไม่มีผลกับบอต',
  shared: 'ตั้งค่ากลาง (owner · มีผลกับทุกคน)', mine: 'ของฉัน (คนที่ login · มีผลเฉพาะตัวเอง)', rules: 'กฎความปลอดภัย (อ่านอย่างเดียว)',
  sharedBoxes: [
    { label: 'ชื่อบอต', example: 'ตัวอย่าง: ผู้ช่วยทีมเกม', rows: 0 }, { label: 'บทบาท', example: 'ตัวอย่าง: ผู้ประสานงานของทีมพัฒนาเกมสองคน', rows: 0 },
    { label: 'บุคลิก', example: 'ตัวอย่าง: ร่าเริง ตรงไปตรงมา บอกตรง ๆ เมื่อไม่แน่ใจ', rows: 0 }, { label: 'สไตล์การพูด', example: 'ตัวอย่าง: ประโยคสั้น ภาษาไทยเป็นกันเอง ใช้ศัพท์เทคนิคเท่าที่จำเป็น', rows: 0 },
    { label: 'ตัวอย่างบทสนทนา', example: 'ตัวอย่าง:\n{{user}}: งานวันนี้เหลืออะไร\nบอต: เหลือสองอย่าง อยากเริ่มจากอันไหนก่อน', rows: 4 },
    { label: 'ข้อความตอนเปิดห้อง', example: 'ตัวอย่าง: สวัสดีทุกคน วันนี้ให้ช่วยอะไรดี', rows: 0 },
  ],
  mineBoxes: [
    { label: 'ให้บอตเรียกฉันว่า', example: 'ตัวอย่าง: พี่เอ', rows: 0 }, { label: 'สรรพนามและระดับภาษา', example: 'ตัวอย่าง: เรียกแทนตัวว่าเรา ภาษากันเอง', rows: 0 },
    { label: 'เกี่ยวกับฉัน', example: 'ตัวอย่าง: ดูแลงานฝั่งโปรแกรม ชอบคำอธิบายแบบเล่าเรื่องมากกว่าตาราง', rows: 2 }, { label: 'ความยาวคำตอบที่ชอบ', example: 'ตัวอย่าง: สั้น ๆ ตอบตรงประเด็นก่อน', rows: 0 },
  ],
  sharedHints: ['ข้อความส่วนนี้จะถูกส่งไปกับบอตทุกรอบ ยิ่งยาวยิ่งใช้โควตา', 'ตอนทำจริงอาจใช้ตัวแปร {{user}} แทนชื่อที่แต่ละคนอยากให้เรียก', 'วันนี้แก้คำสั่งประจำของบอตได้จริงที่หน้า Workspace ปุ่ม CLAUDE.md'],
  mineKey: 'คุณ login ด้วย key บนเครื่องนี้ ระบบจึงยังไม่รู้ว่าเป็น Discord คนไหน · ตอนทำจริงต้องมีตัวเลือกว่าจะตั้งให้ใคร',
  mineFor: (name: string) => `ตั้งค่าของ: ${name}`,
  mineHint: 'ตอนนี้มีเฉพาะ owner ที่ login ได้ · คนบทบาท dev และ viewer ต้องมีวิธีอื่น ซึ่งยังไม่ได้ออกแบบ',
  rulesHint: 'กฎความปลอดภัยและการตรวจของระบบชนะการตั้งค่าด้านบนเสมอ',
} as const;

export const USAGE = {
  title: 'การใช้งานของบอต', ranges: [{ days: 7, label: '7 วัน' }, { days: 14, label: '14 วัน' }, { days: 30, label: '30 วัน' }, { days: 90, label: '90 วัน' }],
  note: (src: string) => `นับจากไฟล์ของบอตเอง: บันทึกรอบการทำงานของ Claude Code ในโฟลเดอร์ของแต่ละ workspace และ audit log · เงินเป็นค่าประมาณเทียบราคา Claude API (${src}) บอตใช้ subscription Max จึงไม่ได้จ่ายตามนี้ และแอปมองไม่เห็นโควตาที่เหลือ`,
  parser: (n: number) => `อ่านไฟล์บันทึกรอบการทำงานของบอตไม่ออก ${n} ไฟล์ (รูปแบบไฟล์ของ Claude Code อาจเปลี่ยน) ตัวเลขด้านล่างอาจขาด`,
  unpriced: (n: string) => `มี ${n} คำตอบจากโมเดลที่ไม่มีในตารางราคา: นับ token แต่ไม่คิดเงิน`,
  none: (d: number) => `ยังไม่มีการใช้งานในช่วง ${d} วันนี้`, failed: 'อ่านข้อมูลการใช้งานไม่ได้',
  replies: 'คำตอบของบอต', plusSub: (n: string) => `+ subagent ${n}`, sessions: 'รอบการทำงาน', tokens: 'token รวม',
  tokenParts: (a: string, b: string, c: string) => `ส่ง ${a} · อ่าน cache ${b} · ตอบ ${c}`, cost: 'ค่าประมาณเทียบ API', range: (a: string, b: string) => `${a} ถึง ${b}`,
  perDayChart: 'ค่าประมาณต่อวัน (USD)', daily: 'รายวัน',
  cacheHelp: 'อ่าน cache: ส่วนของบทสนทนาที่ Claude จำไว้แล้วและนำมาใช้ซ้ำ ถูกกว่าส่งใหม่มาก · เขียน cache: ส่วนที่ส่งไปใหม่แล้วให้ Claude จำไว้ใช้รอบถัดไป แพงกว่าส่งปกติ',
  dailyHead: ['วันที่', 'คำตอบ', 'subagent', 'ส่งเข้า', 'อ่าน cache', 'เขียน cache', 'ตอบ', 'ค่าประมาณ', 'เครื่องมือ', 'ถูกกัน'],
  byWorkspace: 'ตาม workspace', byModel: 'ตามโมเดล', modelHead: 'โมเดล', head: (first: string) => [first, 'คำตอบ', 'token', 'ค่าประมาณ'], noPrice: 'ไม่มีราคา',
  topTools: 'เครื่องมือที่ใช้บ่อย', toolHead: ['เครื่องมือ', 'ครั้ง'],
  chartLabel: (n: number, max: string) => `ค่าประมาณต่อวัน ${n} วัน สูงสุด ${max} ดูตัวเลขทั้งหมดในตารางด้านล่าง`,
  tip: (day: string, usd: string, turns: string, sub: string, tokens: string) => `${day}: ${usd} · ตอบ ${turns} ครั้ง${sub ? ` (+ subagent ${sub})` : ''} · token ${tokens}`,
} as const;

export const LOGS = {
  tabs: [{ id: 'audit', label: 'บอตใช้เครื่องมือ' }, { id: 'admin', label: 'การแก้ไขในแอป' }, { id: 'devlog', label: 'devlog ของแอป' }],
  levels: [{ id: 'debug', label: 'ทุกระดับ' }, { id: 'info', label: 'info ขึ้นไป' }, { id: 'warn', label: 'warn ขึ้นไป' }, { id: 'error', label: 'error' }],
  about: 'เกี่ยวกับ devlog', filterTool: 'กรองชื่อเครื่องมือ', filterDev: 'กรอง เช่น auth, /api/settings', none: 'ยังไม่มีบันทึก', noneDev: 'ไม่มีบรรทัดที่ตรงกับตัวกรอง', failedDev: 'อ่าน devlog ไม่ได้',
  headAdmin: ['เวลา', 'โดย', 'การกระทำ', 'รายละเอียด'], headAudit: ['เวลา', 'เครื่องมือ', 'ข้อมูลที่ส่งเข้า', 'ผลลัพธ์'], headDev: ['เวลา', 'ระดับ', 'เหตุการณ์', 'ผล', 'โดย / ทางเข้า', 'ms', 'รายละเอียด'],
  chars: (n: string) => `${n} ตัวอักษร`,
  debugOn: (t: string) => `โหมด debug เปิดอยู่ ถึง ${t} แล้วปิดเอง · บันทึกทุก request, การเรียก Discord และสคริปต์ (ไม่บันทึก token, cookie, key หรือข้อความ Discord)`,
  debugOff: (h: string) => `โหมด debug ปิดอยู่: บันทึกเฉพาะ info, warn, error (เริ่ม/หยุด, แอปล้ม, ผล login, การแก้ค่า) · เปิดได้ด้วยสวิตช์ด้านบน บนคอมที่รันบอตเท่านั้น ปิดเองหลัง ${h} ชั่วโมง`,
  file: (name: string, used: string, max: string, capped: boolean, dropped: string, errors: number, keep: string) => `ไฟล์วันนี้ ${name}: ${used} จาก ${max} ต่อวัน${capped ? ' · เต็มแล้ว (หยุดบันทึก debug/info ของวันนี้)' : ''}${dropped ? ` · ทิ้งไป ${dropped} บรรทัด` : ''}${errors ? ` · เขียนไม่สำเร็จ ${errors} ครั้ง` : ''} · เก็บ ${keep} วัน`,
  actors: { local: 'บนคอมนี้', system: 'ระบบ' } as Record<string, string>,
  doors: { local: 'คอมนี้', funnel: 'Funnel', cloudflare: 'Cloudflare', 'local port': 'พอร์ตบนคอม' } as Record<string, string>,
} as const;

export const PEOPLE = {
  pendingTitle: 'คำขอจับคู่รออนุมัติ', noName: 'ไม่พบชื่อ',
  pendingLead: 'ใครก็สร้างคำขอได้แค่ส่ง DM หาบอต · ให้เจ้าตัวบอกรหัสที่บอตตอบเขาทางช่องทางอื่น แล้วตรวจว่าตรงกับรหัสและ ID ที่นี่ (ชื่อที่แสดงตั้งซ้ำกับคนอื่นได้) · คำขอหมดอายุใน 1 ชม.',
  codeLine: (id: string, code: string, age: number) => `${id} · รหัส ${code} · ${age} นาทีที่แล้ว`, deny: 'ปฏิเสธ', approve: 'อนุมัติ',
  users: 'ผู้ใช้', add: 'เพิ่มผู้ใช้', you: 'คุณ', unset: 'ยังไม่ตั้งบทบาท', canApprove: 'กดอนุมัติได้', dmOn: 'DM ได้', dmOff: 'ปิด DM', rooms: (n: number) => `${n} ห้อง`, topics: (n: number) => `${n} หัวข้อ`,
  edit: 'แก้ไข', remove: 'ลบ', none: 'ยังไม่มีผู้ใช้ กด "เพิ่มผู้ใช้" หรือให้คนนั้น DM หาบอตเพื่อขอจับคู่',
  addTitle: 'เพิ่มผู้ใช้', editTitle: (n: string) => `แก้ไข ${n}`, idLabel: 'Discord User ID', idPlaceholder: 'ตัวเลข 17-20 หลัก', lookup: 'ตรวจ', found: 'พบผู้ใช้',
  idHelp: 'เปิด Developer Mode ใน Discord (User Settings → Advanced) แล้วคลิกขวาที่ชื่อ → Copy User ID',
  role: 'บทบาท', roles: { owner: 'Owner', dev: 'Dev', viewer: 'Viewer' } as Record<string, string>,
  roleHelp: {
    owner: 'เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง ได้ปุ่มอนุมัติคำสั่งของบอตใน DM',
    dev: 'บอตถูกสั่งให้ทำตามคำสั่งของทีมที่อนุญาต (คุมด้วย AI ไม่ใช่โค้ด) · คำสั่งทีม เช่น /progress-record ยังไม่เปิดใช้ · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
    viewer: 'บอตถูกสั่งให้แค่คุยถามตอบและดูสถานะ (คุมด้วย AI: ข้อความแฝงคำสั่งอาจทำให้หลุดได้ สิ่งที่ล็อกจริงคือสิทธิ์และด่านตรวจของแอป) · ถ้าเปิด DM จะได้ปุ่มอนุมัติคำสั่งของบอตด้วย',
  } as Record<string, string>,
  rolesPage: 'สิทธิ์ที่ปลดการ์ดตั้งที่หน้า Roles',
  dmLabel: 'คุยกับบอตทาง DM ได้', dmHelp: 'ได้ปุ่มอนุมัติคำสั่งของบอตด้วย (กดให้บอตใช้เครื่องมือบนคอมคุณได้) · เปิดให้เฉพาะคนที่ไว้ใจเท่า owner · owner เปิดไว้เสมอ',
  removeUser: 'ลบผู้ใช้', save: 'บันทึก', customRole: (r: string) => `คนนี้มี role ${r} ที่ตั้งจากหน้า Roles · บันทึกที่นี่ไม่เปลี่ยน role นั้น เว้นแต่จะเอาสิทธิ์ owner ออก`, saved: 'บันทึกแล้ว', badId: 'User ID ต้องเป็นตัวเลข 17-20 หลัก', exists: 'มีผู้ใช้นี้อยู่แล้ว กดแก้ไขจากรายชื่อแทน',
  ownerTitle: 'ตั้งเป็น owner?', ownerText: 'owner เข้าแอปนี้ได้จากทุกที่และแก้ได้ทุกอย่าง รวมถึงถอด owner คนอื่น ตั้งเฉพาะบัญชีที่ไว้ใจเต็มที่', ownerOk: 'ตั้งเป็น owner',
  selfTitle: 'ถอดสิทธิ์ owner ของตัวเอง?', selfText: 'คุณจะออกจากระบบทันทีและเข้าแอปนี้ไม่ได้อีก จนกว่า owner คนอื่นจะตั้งคืนให้', selfOk: 'ถอดสิทธิ์',
  removeTitle: 'ลบผู้ใช้?', removeOk: 'ลบ', removed: 'ลบผู้ใช้แล้ว',
  removeText: (who: string, rooms: string[], owner: boolean, self: boolean) => `ลบ ${who} ออกจากรายชื่อ DM${rooms.length ? ` และห้อง ${rooms.join(', ')}` : ''}${owner ? ' รวมถึงสิทธิ์ owner' : ''} · ห้องที่ไม่เหลือใครจะถูกเอาออกจากรายการ${self ? ' · คุณจะออกจากระบบทันที' : ''}`,
  closedRooms: (n: number) => `เอาห้องที่ไม่เหลือใครออกจากรายการแล้ว ${n} ห้อง`,
  approveFallback: (code: string) => ({ title: 'อนุมัติการจับคู่?', text: `รหัส ${code}: คนนี้จะได้ปุ่มอนุมัติเครื่องมือเหมือน owner`, danger: true }),
  approveText: (text: string, code: string) => `${text} · รหัส ${code}`,
  approvedOwner: 'อนุมัติแล้ว และตั้งเป็น owner คนแรก', approvedOn: 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันให้คนนั้นภายในไม่กี่วินาที', approvedOff: 'อนุมัติแล้ว บอตจะส่งข้อความยืนยันเมื่อบอตออนไลน์', denied: 'ปฏิเสธแล้ว',
  atHandle: (u: string) => `@${u}`,
} as const;

export const ROOMS = {
  listTitle: 'ห้องที่ใช้บอตได้', listLead: 'ห้องในรายการนี้เปิดได้ด้วยคำสั่ง /on ในห้องนั้น แต่เปิดจากหน้านี้ไม่ได้ เพราะคนในห้องควรเห็นว่าบอตกำลังอ่าน · ตอนห้องปิด บอตไม่เห็นข้อความในห้องนั้น · ระหว่างเปิด บอตรับข้อความจากคนที่ใช้ได้ (รวม thread ในห้องนั้น) และถ้ามีคนสั่งให้อ่านย้อนหลัง บอตอ่านได้ 100 ข้อความล่าสุดของทุกคนในห้อง',
  none: 'ยังไม่มีห้องในรายการ เพิ่มจากรายชื่อห้องด้านล่าง', everyone: 'ทุกคนในห้อง', who: (w: string) => `ใช้ได้: ${w}`, all: 'ทุกคน',
  openState: (until: string, by: string) => `เปิดอยู่ถึง ${until}${by ? ` · เปิดโดย ${by}` : ''}`,
  draining: 'เพิ่งปิด: บอตส่งงานที่ค้างอยู่ได้อีกไม่นาน', closedState: 'สั่ง /on ในห้องเพื่อเปิด',
  gone: 'ห้องนี้ไม่มีใน Discord แล้ว', closing: 'กำลังปิด', closed: 'ปิดอยู่', closeNow: 'ปิดตอนนี้', remove: 'ลบ', edit: 'แก้ไข',
  commandsTitle: 'คำสั่งในห้อง', commandsLead: 'พิมพ์ / ในห้องของ Discord แล้วเลือกคำสั่งของบอตจากรายการ',
  commands: (minutes: unknown) => [
    { name: '/on', what: `เปิดให้บอตอ่านทุกข้อความในห้องนี้โดยไม่ต้องเรียก และปิดเองเมื่อครบเวลา · ปกติ ${minutes} นาที หรือเลือก minutes เองได้ 1-480 นาที · คนในห้องเห็นข้อความว่าบอตเปิดอยู่ และบอตบอกอีกครั้งเมื่อหมดเวลา` },
    { name: '/off', what: 'ปิดบอตในห้องนี้ทันที · งานที่บอตทำค้างอยู่ยังตอบกลับได้อีกไม่เกิน 10 นาที แต่ไม่มีใครเรียกบอตได้แล้ว' },
    { name: '/clear', what: 'ลบข้อความของบอตใน 20 ข้อความล่าสุดของห้อง โดยนับข้อความของทุกคนรวมกัน · owner เลือก all เพื่อลบทั้ง 20 ข้อความได้ · ไม่แตะข้อความที่ pin และบอตไม่ลืมสิ่งที่คุยไว้ · ใน DM ลบได้เฉพาะข้อความของบอต' },
    { name: '/help', what: 'ดูว่าแต่ละคำสั่งทำอะไร คุณใช้คำสั่งไหนได้บ้าง และห้องนี้เปิดอยู่หรือไม่ · ทุกคนเรียกได้ทั้งในห้องและใน DM และเห็นคำตอบคนเดียว' },
  ],
  commandsNotes: ['/on /off และ /clear สั่งได้เฉพาะ owner และคนที่ใช้ห้องนั้นได้ · ห้องที่ตั้งให้ทุกคนใช้ได้: เฉพาะ owner และคนที่คุย DM กับบอตได้ · คนอื่นจะเห็นคำตอบคนเดียวว่าไม่มีสิทธิ์', 'ตอนห้องปิด บอตไม่เห็นข้อความในห้องนั้นเลย @mention ก็เรียกไม่ได้ · ถ้าบอตปิดอยู่ /on จะบอกว่าเปิดไม่ได้และห้องจะไม่เปิด · ถ้าปิดแอปตั้งค่า ทุกห้องจะปิด และห้องที่ยังไม่หมดเวลาจะเปิดกลับเองเมื่อแอปกลับมา'],
  othersTitle: 'เพิ่มห้องอื่นในเซิร์ฟเวอร์', noCategory: 'ไม่มีหมวด', addRoom: 'เพิ่มห้องนี้', noRooms: 'ไม่พบห้องข้อความในเซิร์ฟเวอร์', readFailed: (e: string) => `อ่านรายชื่อห้องไม่สำเร็จ: ${e}`,
  whoLabel: 'ใครใช้ห้องนี้ได้', some: 'เฉพาะคนที่เลือก', recommended: 'แนะนำ',
  someHelp: 'ระหว่างห้องเปิด บอตอ่านเฉพาะข้อความของคนเหล่านี้กับ owner และคนเหล่านี้สั่ง /on /off /clear ได้ · แต่ถ้าสั่งให้อ่านย้อนหลัง ข้อความของคนอื่นก็ไปถึง Claude ได้',
  everyoneHelp: 'ระหว่างห้องเปิด ข้อความของทุกคนจะไปถึง Claude บนคอมคุณ · สั่ง /on /off /clear ได้เฉพาะ owner และคนที่คุย DM กับบอตได้',
  noUsers: 'ยังไม่มีผู้ใช้ เพิ่มที่หน้า "ผู้ใช้" ก่อน', pickOne: 'เลือกอย่างน้อย 1 คน หรือเลือก "ทุกคนในห้อง"', save: 'บันทึก', removeFromList: 'เอาออกจากรายการ',
  everyoneTitle: (n: string) => `ให้ทุกคนใน #${n} ใช้บอตได้?`, everyoneText: 'เมื่อเปิดห้องด้วย /on ทุกข้อความของทุกคนในห้องนี้จะไปถึง Claude บนคอมคุณโดยไม่ต้องเรียก รวมถึงคนที่อาจแฝงคำสั่งมา และจะกินโควตามาก', everyoneOk: 'ให้ทุกคนใช้ได้',
  saved: 'บันทึกห้องแล้ว มีผลทันที', removeTitle: (n: string) => `เอา #${n} ออกจากรายการ?`, removeText: 'ถ้าห้องเปิดอยู่จะปิดทันที และสั่ง /on ในห้องนี้ไม่ได้จนกว่าจะเพิ่มกลับ', removeOk: 'เอาออก', removed: 'เอาห้องออกจากรายการแล้ว',
  closedNow: (posted: boolean) => `ปิดห้องแล้ว${posted ? ' · แจ้งในห้องแล้ว' : ''}`,
} as const;

export const PERMISSIONS = {
  presets: 'ชุดสิทธิ์สำเร็จรูป', afterRestart: 'มีผลหลังรีสตาร์ต', lists: [{ id: 'allow', label: 'อนุญาต', help: 'ทำได้ทันทีโดยไม่ถาม' }, { id: 'ask', label: 'ถามก่อน', help: '' }, { id: 'deny', label: 'ห้าม', help: 'ปฏิเสธเสมอ' }],
  askManual: 'ส่งปุ่มอนุมัติไปที่ DM ของทุกคนที่คุย DM ได้ (กดครั้งเดียว = ทำได้เหมือน "อนุญาต")', askDontAsk: 'โหมด "ทำเฉพาะที่อนุญาต" อยู่: กฎนี้ถูกปฏิเสธเหมือน "ห้าม"',
  presetsLead: (ask: string) => `อนุญาต: บอตทำได้ทันทีโดยไม่ถาม · ถามก่อน: ${ask} · ห้าม: บอตทำไม่ได้เลย`, rules: 'ดูกฎที่ใช้',
  custom: 'กฎเพิ่มเติม', customLead: 'รูปแบบเดียวกับ permission ของ Claude Code เช่น Bash(npm test:*) · Read(./docs/**) · WebFetch(domain:github.com) · กฎ "ห้าม" ชนะทุกกฎ · กฎที่ให้รันโค้ดอะไรก็ได้ (เช่น Bash(npm:*)) แอปจะถามก่อนบันทึก',
  addRule: 'เพิ่มกฎ', add: 'เพิ่ม', duplicate: 'มีรายการนี้อยู่แล้ว', tooBroad: 'กว้างเกินไป', save: 'บันทึกสิทธิ์',
  lockTitle: 'การล็อกความปลอดภัย', lockBadge: 'ล็อกถาวร', lockLead: 'บอตรับข้อความจาก Discord จึงถูกล็อกเหล่านี้ไว้เสมอ แอปใส่ค่าซ้ำทุกครั้งที่บันทึก แก้จากหน้านี้ไม่ได้โดยตั้งใจ', locked: 'ล็อกแล้ว', notLocked: 'ยังไม่ล็อก', lockAll: (n: number) => `ล็อกครบ ${n} ข้อ`, lockMissing: (n: number) => `ยังไม่ล็อก ${n} ข้อ`,
  lockItems: [
    { id: 'chromeBlocked', label: 'บอตเข้าถึง Chrome ที่คุณล็อกอินบัญชีไว้ไม่ได้' }, { id: 'connectorsBlocked', label: 'ไม่มี connector จาก claude.ai (เช่น Claude Docs)' },
    { id: 'syncedPluginsBlocked', label: 'ไม่มีปลั๊กอินที่ sync จาก claude.ai (Gmail, Calendar, Slack, Notion …)' }, { id: 'syncedSkillsBlocked', label: 'ไม่มี skills ที่ sync จาก claude.ai' },
    { id: 'readsConfined', label: 'อ่านไฟล์ได้เฉพาะในโฟลเดอร์ของบอตและไฟล์แนบจาก Discord ยกเว้นคนที่มี role ซึ่งเปิดการอ่านไว้' }, { id: 'tokenDenied', label: 'อ่านไฟล์ Bot Token และไฟล์ลับอื่นไม่ได้' },
    { id: 'guardHook', label: 'ด่านตรวจของแอปตรวจทุกเครื่องมือ: ไม่ออกนอกโฟลเดอร์บอต ไม่แก้ตั้งค่าตัวเอง shell ทำได้เฉพาะตามกฎ ถ้าด่านตรวจรันไม่ได้ เครื่องมือทุกตัวจะหยุด' }, { id: 'hooksOn', label: 'ปิดด่านตรวจจากไฟล์ตั้งค่าของผู้ใช้ไม่ได้' },
  ],
  savedOn: 'บันทึกสิทธิ์แล้ว รีสตาร์ตบอตเพื่อให้มีผล', savedOff: 'บันทึกสิทธิ์แล้ว มีผลเมื่อเปิดบอตครั้งถัดไป', noChange: 'บันทึกแล้ว ไม่มีกฎที่เปลี่ยน',
} as const;

export const ACCESS = {
  remoteTitle: 'เข้าถึงจากทุกที่ (Cloudflare)', notClosed: 'ยังปิดไม่สำเร็จ', off: 'ปิดอยู่', works: 'ใช้งานได้', opening: 'กำลังเปิด…', problem: 'มีปัญหา',
  remoteLead: 'ผ่าน Cloudflare Tunnel (HTTPS) ไม่ต้องเปิดพอร์ตเราเตอร์ เข้าสู่ระบบด้วยลิงก์ใช้ครั้งเดียวจาก DM Discord', remoteLeadShort: ' · เปิด/ปิดได้ที่หน้า', accessLink: 'การเข้าถึง',
  openFailed: 'เปิดไม่สำเร็จ', noCloudflared: 'ยังไม่ได้ติดตั้ง cloudflared (winget install Cloudflare.cloudflared)', stable: 'ที่อยู่นี้คงเดิมแม้แอปตั้งค่ารีสตาร์ต · Quick Tunnel ฟรีและไม่ต้องมีบัญชี แต่ Cloudflare ไม่รับประกันว่าจะใช้ได้ตลอด', newUrl: 'ขอที่อยู่ใหม่',
  loginTitle: 'เข้าสู่ระบบด้วย Discord', ready: 'พร้อมใช้', notReady: 'ยังไม่ได้ตั้งค่า',
  loginLead: 'ปุ่ม "เข้าสู่ระบบด้วย Discord" ใช้ OAuth2 ของ Discord (PKCE) แทนการพิมพ์ชื่อแล้วรอลิงก์ทาง DM · ต้องลงทะเบียนที่อยู่ด้านล่างใน Discord Developer Portal → แอป → OAuth2 → Redirects ให้ตรงทุกตัวอักษร',
  secretOk: 'ตั้ง Client Secret แล้ว (เก็บในเครื่องนี้ ไม่ขึ้น git)', secretMissing: 'ยังไม่มี Client Secret: ดับเบิลคลิก setup-discord-login.cmd บนคอมที่รันบอต แล้ววาง Client Secret จาก Developer Portal → OAuth2',
  redirects: 'Redirect ที่ต้องลงทะเบียน', funnelTitle: 'Tailscale Funnel (ที่อยู่ถาวรฟรี)', publicError: (e: string) => `ทางเข้าสาธารณะเปิดไม่ได้: ${e}`, checking: 'กำลังตรวจ Tailscale…',
  funnelError: (e: string) => `อ่านสถานะ Tailscale ไม่ได้: ${e}`, noTailscale: 'ยังไม่ได้ติดตั้ง Tailscale บนคอมนี้ (winget install Tailscale.Tailscale)', tailscaleDown: (b: string) => `Tailscale ยังไม่เชื่อมต่อ (${b}) · ลงชื่อเข้าใช้จากไอคอน Tailscale ที่ taskbar`,
  port443: (dns: string, proxy: string) => `พอร์ต 443 ของ ${dns} ใช้กับ ${proxy} อยู่แล้ว แอปจะไม่แก้ทับ`, funnelOn: 'เปิดอยู่ · เข้าจากข้างนอกได้ด้วย "เข้าสู่ระบบด้วย Discord" เท่านั้น', funnelOff: 'ปิดอยู่', mismatch: (u: string) => ` · ที่อยู่ที่บันทึกไว้ (${u}) ไม่ตรงกับเครื่องนี้`,
  closeFunnel: 'ปิด Funnel', openFunnel: 'เปิด Funnel', secretFirst: 'ตั้ง Client Secret ก่อน',
  notifyLead: 'สวิตช์ชุดนี้มีผลกับ owner ทุกคน ยังปิดเฉพาะบางคนไม่ได้ · ปิดแล้วจะไม่ส่งข้อความนั้นเลย · ลิงก์เข้าสู่ระบบที่กดขอเองส่งเสมอ',
  autostartTitle: 'เริ่มอัตโนมัติเมื่อเปิดคอม', autostart: 'เปิดแอปตั้งค่าเมื่อล็อกอิน Windows', autostartHelp: 'ถ้าคอมรีสตาร์ต แอปจะกลับมาเอง และส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "เข้าถึงจากทุกที่" และ "แจ้งเมื่อที่อยู่สาธารณะเปลี่ยน" ไว้ · เปิดบอตพร้อมกันได้ที่หน้าบอต', autostartOn: 'แอปจะเปิดเองเมื่อล็อกอิน Windows', autostartOff: 'ปิดการเริ่มอัตโนมัติแล้ว',
  devices: 'อุปกรณ์ที่เข้าสู่ระบบ', revokeOthers: 'ออกจากทุกอุปกรณ์อื่น', thisDevice: 'อุปกรณ์นี้', onPc: 'บนคอมที่รันบอต', ip: (i: string) => `IP ${i}`, lastUsed: (t: string) => `ใช้ล่าสุด ${t}`, signOut: 'ออกจากระบบ', revoke: 'ถอนสิทธิ์',
  keyTitle: 'key ของคอมนี้', keyLead: 'ใช้ตอนเปิดแอปด้วย settings.cmd บนคอมที่รันบอตเท่านั้น ใช้ผ่านอินเทอร์เน็ตไม่ได้ ถ้าเปลี่ยน key ต้องเปิดแอปบนคอมใหม่ผ่าน settings.cmd', changeKey: 'เปลี่ยน key',
  rotateTitle: 'ขอที่อยู่ใหม่?', rotateText: (cloudflare: boolean, notify: boolean) => `ที่อยู่ปัจจุบันจะใช้ไม่ได้ทันที${cloudflare ? ' และหน้านี้จะหลุด เพราะคุณกำลังเข้าผ่าน Cloudflare' : ''}${notify ? ' · แอปจะส่งที่อยู่ใหม่ไปที่ DM ของ owner โดยไม่มีลิงก์เข้าสู่ระบบในข้อความ (ไม่เกิน 6 ครั้ง/ชม.)' : ' · การแจ้งที่อยู่ใหม่ทาง DM ปิดอยู่ ดูที่อยู่ใหม่ได้ในแอปบนคอมหรือทาง Funnel'}`,
  rotating: (dm: boolean) => `กำลังสร้างที่อยู่ใหม่${dm ? ' · ที่อยู่ใหม่จะส่งทาง DM' : ''}`,
  funnelTitleOn: 'เปิด Tailscale Funnel?', funnelText: (u: string) => `แอปจะเข้าได้จาก internet ที่ ${u || 'ที่อยู่ ts.net ของเครื่องนี้'} ผ่าน "เข้าสู่ระบบด้วย Discord" เท่านั้น · ถ้าที่อยู่ที่บันทึกไว้ไม่ตรง แอปจะถามก่อนแทนด้วยที่อยู่นี้ · อย่าลืมเพิ่ม redirect ของที่อยู่นี้ใน Discord Developer Portal`, funnelOkOn: 'เปิด',
  funnelCutOn: 'ใช้ที่อยู่ Funnel ใหม่?', funnelCutOff: 'ปิด Tailscale Funnel?', funnelDoneOn: 'เปิด Funnel แล้ว', funnelDoneOff: 'ปิด Funnel แล้ว', goOn: 'ทำต่อ',
  revokeTitle: 'ถอนสิทธิ์อุปกรณ์นี้?', revokeText: 'อุปกรณ์นั้นต้องเข้าสู่ระบบใหม่ (ด้วย Discord หรือลิงก์จาก DM)', revoked: 'ถอนสิทธิ์แล้ว',
  othersTitle: 'ออกจากทุกอุปกรณ์อื่น?', othersText: 'ทุกอุปกรณ์ยกเว้นเครื่องนี้ต้องเข้าสู่ระบบใหม่', othersOk: 'ออกจากระบบทั้งหมด', othersDone: (n: unknown) => `ออกจากระบบแล้ว ${n} อุปกรณ์`,
  keyTitleAsk: 'เปลี่ยน key ของคอมนี้?', keyText: 'key เดิมจะใช้ไม่ได้ทันที ครั้งหน้าที่เปิดแอปบนคอมให้ใช้ settings.cmd', keyDone: 'เปลี่ยน key แล้ว',
} as const;

export const WORKSPACES = {
  title: 'Workspace', more: 'เพิ่มเติม', createTitle: 'สร้าง workspace ใหม่', createLead: 'แอปสร้างโฟลเดอร์ใหม่เอง (ไม่มีการพิมพ์ path) พร้อม CLAUDE.md, settings.json ที่ล็อกครบ และด่านตรวจของ workspace นั้น · บอตยังทำงานที่เดิมจนกว่าจะสลับ',
  id: 'ชื่อ (a-z, 0-9, -)', idExample: 'เช่น blender', label: 'ชื่อที่แสดง', labelExample: 'เช่น งาน Blender', template: 'แบบเริ่มต้น', create: 'สร้าง',
  templates: [{ id: 'blank', label: 'ว่าง' }, { id: 'coordinator', label: 'สำเนาของ coordinator (คำสั่ง บทบาท และสิทธิ์)' }, { id: 'blender', label: 'งาน Blender (ยังไม่มีเครื่องมือ Blender)' }],
  invalid: 'โฟลเดอร์ไม่ถูกต้อง', missing: 'ไม่พบโฟลเดอร์', active: 'ใช้อยู่', inRepo: 'อยู่ใน repo', preflight: 'ตรวจความพร้อม', rename: 'เปลี่ยนชื่อ', switch: 'สลับไปใช้', moveOut: 'ย้ายออกจาก repo', remove: 'เอาออก',
  lead: (root: string) => `workspace ใหม่อยู่ใน ${root} · ข้อความที่ส่งมาระหว่างสลับ (ราว 15-60 วินาที) บอตจะไม่เห็น`, readFailed: 'อ่านรายการ workspace ไม่ได้',
  kinds: { switch: 'สลับ workspace', move: 'ย้าย workspace ออกจาก repo', start: 'เปิดบอต', stop: 'ปิดบอต', restart: 'รีสตาร์ตบอต' } as Record<string, string>,
  states: { running: 'กำลังทำ', done: 'สำเร็จ', 'rolled-back': 'ไม่สำเร็จ จึงย้อนกลับแล้ว', failed: 'ไม่สำเร็จ และย้อนกลับไม่ได้: ตรวจบนคอม', interrupted: 'ค้างอยู่ (แอปหยุดระหว่างทำ)' } as Record<string, string>,
  steps: { stop: 'หยุดบอต (ไม่แจ้ง owner)', flip: 'เปลี่ยน workspace ที่ใช้', generate: 'สร้างไฟล์ของบอตและตรวจ lockdown', 'guard-check': 'ตรวจว่าด่านตรวจทำงาน', launch: 'เตรียมการเปิด', start: 'เปิดบอต', verify: 'รอ Discord server ของบอตขึ้น', copy: 'คัดลอกโฟลเดอร์', check: 'ตรวจโฟลเดอร์ใหม่', 'remove-copy': 'ลบสำเนาที่คัดลอกไว้' } as Record<string, string>,
  rollback: (s: string) => `ย้อนกลับ: ${s}`, stepsTitle: (n: number) => `ขั้นตอน (${n})`, limit: (left: number, max: number) => `สลับหรือย้ายได้อีก ${left} จาก ${max} ครั้งในชั่วโมงนี้`,
  goOn: (to: string) => `ทำต่อ (ไป ${to})`, goBack: (from: string) => `ย้อนกลับ${from ? ` (ไป ${from})` : ''}`, dismiss: 'ปิดแจ้งเตือน', dismissed: 'ปิดแจ้งเตือนแล้ว', resolving: 'เริ่มแก้งานที่ค้างแล้ว',
  needId: 'ใส่ชื่อ workspace ก่อน', created: (id: string) => `สร้าง workspace ${id} แล้ว`,
  busyTitle: 'บอตอาจกำลังทำงานอยู่', busyText: (m: string) => `${m} · ถ้าสลับตอนนี้ งานที่ทำค้างอยู่จะหยุดกลางคัน`, busyOk: 'สลับทันที',
  switchTitle: (l: string) => `สลับบอตไปใช้ ${l}?`, switchText: (path: string) => `ถ้าบอตเปิดอยู่: แอปจะหยุดบอต (ไม่ส่ง DM แจ้ง owner) เปลี่ยนไปใช้โฟลเดอร์ ${path} สร้างไฟล์ของบอตใหม่ แล้วเปิดบอตอีกครั้ง ถ้าขั้นไหนไม่สำเร็จจะย้อนกลับไปที่เดิมเอง · ถ้าบอตปิดอยู่: เปลี่ยน workspace อย่างเดียว ใช้ครั้งถัดไปที่เปิดบอต`,
  trust: 'ครั้งแรกที่บอตใช้โฟลเดอร์นี้ Claude Code ต้อง trust ก่อน: บนคอม เปิด claude ในโฟลเดอร์นี้หนึ่งครั้งแล้วกดยอมรับ ไม่อย่างนั้นบอตจะไม่ขึ้นและการสลับย้อนกลับเอง', resume: 'ทำต่อจากรอบการทำงานล่าสุดของ workspace นี้ (ถ้ายังใหม่และไม่ใหญ่เกินไป)', switchOk: 'สลับ', switching: (id: string) => `เริ่มสลับไป ${id} แล้ว`,
  moveTitle: (l: string) => `ย้าย ${l} ออกจาก repo?`, moveText: (path: string, root: string, id: string) => `ปิดบอตก่อน · แอปคัดลอกโฟลเดอร์ ${path} ทั้งหมดไปที่ ${root}\\${id} แล้วให้ workspace นี้ใช้โฟลเดอร์ใหม่ (โฟลเดอร์เดิมยังอยู่ ไม่ถูกลบ) · ก่อนเปิดบอตครั้งถัดไป ต้อง trust โฟลเดอร์ใหม่ใน Claude Code บนคอม · หลังย้าย CLAUDE.md ของ workspace นี้แก้ได้ในแอป และไม่ตาม bot/CLAUDE.md ใน git อีก`, moveOk: 'ย้าย', moving: (id: string) => `เริ่มย้าย ${id} แล้ว`,
  mdTitle: (l: string) => `CLAUDE.md · ${l}`, mdHelp: (kb: number) => `คำสั่งประจำของบอตใน workspace นี้ (ไม่เกิน ${kb} KB) · ห้ามใส่ลิงก์เข้าระบบ key หรือ token: บอตอ่านไฟล์นี้และอาจยกไปตอบใน Discord`, mdReadonly: 'CLAUDE.md ของ workspace ใน bot/ อยู่ใน git: แก้ผ่าน commit จึงดูได้อย่างเดียว', mdSaved: 'บันทึก CLAUDE.md แล้ว (มีผลกับบอตเมื่อเริ่มรอบการทำงานใหม่ใน workspace นี้)',
  preflightTitle: (l: string) => `ความพร้อม · ${l}`, ready: 'พร้อมสำหรับการสลับ (ข้อที่มีเครื่องหมาย i แอปตรวจเองไม่ได้)', notReady: 'ยังไม่พร้อม: ดูข้อที่มีเครื่องหมายเตือน',
  renameTitle: (id: string) => `เปลี่ยนชื่อที่แสดง · ${id}`, removeTitle: (l: string) => `เอา ${l} ออกจากรายการ?`, removeText: (path: string) => `โฟลเดอร์ ${path} และไฟล์ข้างในยังอยู่ (ลบเองได้ภายหลัง) · กฎของด่านตรวจของ workspace นี้ถูกลบ`, removed: (id: string, path: string) => `เอา ${id} ออกแล้ว · โฟลเดอร์ยังอยู่ที่ ${path}`,
  save: 'บันทึก', checkOk: 'ผ่าน', checkBad: 'ไม่ผ่าน', checkInfo: 'ตรวจเอง',
} as const;

export const DIRECTOR = {
  toPermissions: 'ไปหน้าสิทธิ์',
  memoryTitle: 'เตรียม repo memory', ready: (d: string) => `พร้อม: บอตใช้ git และ gh ได้ใน ${d} เท่านั้น`,
  cloned: 'มี clone แล้ว แต่ยังไม่ได้เตรียมกับ repo นี้ หรือ .git/config ของมันเปลี่ยนไป: ด่านตรวจของแอปจึงยังไม่ยอมให้ push หรือสร้าง Issue · กดเตรียมอีกครั้ง', notCloned: 'ยังไม่ได้ clone: ทำตามขั้นตอนด้านล่าง',
  safe: 'โหมดทดสอบ: ใช้ bare repo ในโฟลเดอร์ข้อมูลของสำเนานี้ ไม่ใช่ GitHub', noToken: 'ยังไม่มี token ของ repo memory: ทำขั้นที่ 2 ก่อน',
  steps: (repo: string) => [`สร้าง repo ${repo} บน GitHub จากแม่แบบในโฟลเดอร์ worker-kit/memory-repo`, 'บนคอมที่รันบอต ดับเบิลคลิก setup-memory-token.cmd เพื่อใส่ token ที่ใช้ได้เฉพาะ repo นี้', 'กด "เตรียม repo memory" ด้านล่าง แอปจะ clone repo ลงในโฟลเดอร์ของ workspace ที่ใช้อยู่', 'ที่หน้าสิทธิ์ เพิ่มกฎถามก่อนหรืออนุญาต บอตจึงจะใช้ git และ gh ใน repo นี้ได้: Bash(gh issue:*), Bash(git add:*), Bash(git commit:*), Bash(git push)', 'รีสตาร์ตบอตหนึ่งครั้งเมื่อทำครบแล้ว บอตได้ token และกฎใหม่ตอนเริ่มเท่านั้น'],
  active: 'workspace ที่ใช้อยู่', badDir: 'โฟลเดอร์ไม่ถูกต้อง', setup: 'เตรียม repo memory', readFailed: (e: string) => `อ่านสถานะ repo memory ไม่ได้: ${e}`, done: 'เตรียม repo memory แล้ว', notDone: 'clone แล้ว แต่ยังไม่พร้อม',
  workersTitle: 'ให้ worker เริ่มรับงาน', workersLead: (repo: string) => `งานคือ Issue ใน repo ${repo} ที่มี label worker:<id> · dev ติดตั้ง worker kit จากโฟลเดอร์ worker-kit ของ repo นี้ บัญชี GitHub ของ dev ต้องเป็น collaborator ที่เขียน repo memory ได้ และ label ของแต่ละ worker ต้องสร้างใน repo memory ก่อน (คำสั่งอยู่ใน README ของ repo memory)`,
  workersHead: ['worker', 'GitHub', 'label', 'คำสั่งที่ dev พิมพ์ใน Claude Code'], noWorkers: 'ยังไม่มี worker: เพิ่มในการ์ดด้านบนแล้วกดบันทึก',
} as const;
