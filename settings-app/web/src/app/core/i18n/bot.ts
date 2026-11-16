// The Thai words of the bot page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).
import { LOGIN_CMD } from '../../../../../lib/contract/app';
import { CLAUDE_LOGIN } from './claude-login';

export const BOT = {
  autostartFirst: 'เปิด "เปิดแอปตั้งค่าเมื่อล็อกอิน Windows" ที่หน้าการเข้าถึงก่อน',
  groupTitle: 'โมเดลและการอนุมัติ',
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
  // The Claude account the bot runs on (ADR-018 cases 1 to 3, ADR-019 A1 and A2). The switch button is there only
  // on the PC that runs the bot: signing in needs that PC's browser, and a sign-out from a phone would leave the
  // bot signed out with nobody there.
  accountTitle: 'บัญชี Claude ของบอต',
  accountWho: 'บัญชี', accountNone: 'Claude Code ไม่บอก',
  accountLogin: 'วิธี login', accountPlan: 'แพ็กเกจ', accountFolder: 'โฟลเดอร์ Claude Code',
  checkedAt: (time: string) => `ตรวจเมื่อ ${time}`, recheck: 'ตรวจใหม่',
  loginSubscription: 'subscription (claude.ai)',
  loginOther: (m: string) => `${m || '?'}: ไม่ใช่ subscription บอตจะไม่เริ่ม`,
  notLoggedIn: CLAUDE_LOGIN.notLoggedIn,
  notInstalled: 'ไม่พบ Claude Code บนคอมที่รันบอต', unreadable: 'อ่านผลจาก Claude Code ไม่ออก',
  // ADR-021: the plan and the version as Claude Code itself says them at the start of a session, asked apart from
  // the account (about 2 seconds), so these two rows say so while they wait or when there is no answer.
  accountVersion: 'Claude Code',
  infoAsking: 'กำลังถาม Claude Code…',
  infoNone: 'Claude Code ไม่บอก',
  infoProblem: (p: string) => (p === 'timeout' ? 'Claude Code ไม่ตอบภายใน 25 วินาที' : 'ถาม Claude Code ไม่สำเร็จ'),
  infoError: (e: string) => `ถาม Claude Code ไม่ได้: ${e}`,
  versionWords: (v: string) => `รุ่น ${v}`,
  folderShared: 'ใช้ login เดียวกับ Claude Code ของผู้ใช้ Windows บนคอมนี้',
  folderOwn: 'โฟลเดอร์ของบอตเอง',
  accountError: (e: string) => `ตรวจบัญชีไม่ได้: ${e}`,
  switchButton: 'เปลี่ยนบัญชี',
  stopFirst: 'ปิดบอตก่อน',
  // Seen away from the PC: one line, with the file to use there.
  switchAtPc: `เปลี่ยนบัญชีได้เฉพาะที่คอมที่รันบอต (Claude login ผ่านเบราว์เซอร์ของคอมนั้น) · ใช้ ${LOGIN_CMD}`,
  switchAsk: 'เปลี่ยนบัญชี Claude ของบอต?',
  switchText: (account: string) => `บัญชีที่ใช้อยู่${account ? ` (${account})` : ''} จะถูก logout แล้วหน้าต่างหนึ่งจะเปิดขึ้นบนคอมนี้ ให้ทำตามในหน้าต่างนั้นและ login ด้วยบัญชีใหม่ในเบราว์เซอร์`,
  switchShared: 'บอตใช้ login เดียวกับ Claude Code ของผู้ใช้ Windows บนคอมนี้ Claude Code ที่คุณใช้บนคอมนี้จะถูก logout และเปลี่ยนบัญชีตามด้วย',
  switchOk: 'logout แล้วเปิดหน้าต่าง',
  switchOpened: 'เปิดหน้าต่างแล้ว ทำตามในหน้าต่างนั้น แล้วกด "ตรวจใหม่"',
  switchFollow: 'ทำตามในหน้าต่างบนคอม เสร็จแล้วกด "ตรวจใหม่"',
  switchSafe: 'โหมดทดสอบ: ไม่ได้เปิดหน้าต่าง และไม่มีอะไรถูก logout',
  // Behind the ?: what the button does, step by step.
  switchHelp: [
    `ปุ่มเปลี่ยนบัญชีเปิด ${LOGIN_CMD} บนคอมที่รันบอต: logout บัญชีเดิม แล้ว login ใหม่ในเบราว์เซอร์ของคอมนั้น`,
    'ต้องปิดบอตก่อน และกดได้เฉพาะเมื่อเปิดหน้านี้บนคอมที่รันบอต',
    `ทำเองบนคอมก็ได้: ดับเบิลคลิก ${LOGIN_CMD}`,
    'เสร็จแล้วกด "ตรวจใหม่" ดูว่าบัญชีเปลี่ยนแล้ว แล้วจึงเปิดบอต',
  ],
} as const;

// ADR-021: what the plan and version rows of the account card say. `info` is null while Claude Code is still being
// asked; `error` is why the app could not ask at all. Claude Code's own words are shown as they are, and never a
// label from somewhere else in their place.
export function infoRows(info: { installed: boolean; answered: boolean; plan: string; version: string; problem: string } | null, error: string): { plan: string; version: string } {
  const why = error ? BOT.infoError(error) : !info ? BOT.infoAsking : !info.installed ? BOT.notInstalled : !info.answered ? BOT.infoProblem(info.problem) : '';
  if (why || !info) return { plan: why, version: why };
  return { plan: info.plan || BOT.infoNone, version: info.version ? BOT.versionWords(info.version) : BOT.infoNone };
}
