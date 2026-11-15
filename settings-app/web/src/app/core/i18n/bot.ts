// The Thai words of the bot page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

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
  // The Claude account the bot runs on (ADR-018 cases 1 to 3). There is no button that signs out: a sign-in needs a
  // browser on the PC that runs the bot, and a sign-out from a phone would leave the bot signed out with nobody there.
  accountTitle: 'บัญชี Claude ของบอต',
  accountLogin: 'วิธี login', accountPlan: 'แพ็กเกจ', accountFolder: 'โฟลเดอร์ Claude Code',
  loginSubscription: 'subscription (claude.ai)',
  loginOther: (m: string) => `${m || '?'}: ไม่ใช่ subscription บอตจะไม่เริ่ม`,
  notLoggedIn: 'ยังไม่ได้ login',
  notInstalled: 'ไม่พบ Claude Code บนคอมที่รันบอต', unreadable: 'อ่านผลจาก Claude Code ไม่ออก',
  // The label `claude auth status` prints. The plan page of the Claude app may name the same plan differently (on
  // 2026-11-15 this one said max where the app said Ultra), so it is shown as Claude Code's label, not as the plan.
  planWords: (p: string) => (p ? `${p} (ป้ายที่ Claude Code บอก หน้าโควตาของแอป Claude อาจเรียกต่างกัน)` : 'Claude Code ไม่บอก'),
  folderShared: 'ใช้ login เดียวกับ Claude Code ของผู้ใช้ Windows บนคอมนี้',
  folderOwn: 'โฟลเดอร์ของบอตเอง',
  accountError: (e: string) => `ตรวจบัญชีไม่ได้: ${e}`,
  switchTitle: 'เปลี่ยนบัญชี',
  switchSteps: ['ปิดบอต (ปุ่มปิดบอตด้านบน)', 'ที่คอมที่รันบอต ดับเบิลคลิก setup-claude-login.cmd แล้ว login ด้วยบัญชีใหม่ในเบราว์เซอร์ที่เปิดขึ้น', 'เปิดบอต แล้วดูว่าการ์ดนี้แสดงบัญชีใหม่'],
  switchShared: 'บอตใช้ login เดียวกับ Claude Code บนคอมนี้ เปลี่ยนบัญชีของบอตแล้ว Claude Code ที่คุณใช้บนคอมนี้ก็เปลี่ยนตามด้วย',
  switchPhone: 'เปลี่ยนจากมือถือไม่ได้: การ login ต้องเปิดเบราว์เซอร์บนคอมที่รันบอต',
} as const;
