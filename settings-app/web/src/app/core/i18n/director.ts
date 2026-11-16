// The Thai words of the director pages. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).
import { ROUND_RULE_NAMES } from '../../../../../lib/contract/round-rules';

export const DIRECTOR = {
  movedOld: (to: string) => `เตรียม repo memory ใหม่แล้ว · clone ของ repo เดิมย้ายไปไว้ที่ ${to} ไม่ได้ลบ · ถ้า repo ใหม่เป็นแบบส่วนตัว ต้องใส่ token ที่อ่านและเขียน repo นี้ได้ (setup-memory-token.cmd)`,
  toPermissions: 'ไปหน้าสิทธิ์', workersGroup: 'รายชื่อ',
  memoryTitle: 'เตรียม repo memory', ready: (d: string) => `พร้อม: บอตใช้ git และ gh ได้ใน ${d} เท่านั้น`,
  // Set up, with a step still owed: the clone is there, and a round cannot commit and push yet.
  readyPartly: (d: string) => `clone อยู่ที่ ${d} แล้ว แต่รอบยังบันทึกขึ้น GitHub ไม่ได้จนกว่าจะทำข้อที่เหลือด้านล่าง`,
  statusPartly: 'ยังไม่ครบ',
  // What GitHub answered at the last set-up. The app's own sentence for it when there is one; `recheck` is
  // an answer known to be old (a new token was saved after a refusal).
  remote: (state: string, error: string | null, when: string) => `${error ?? (state === 'recheck' ? 'ใส่ token ใหม่แล้ว: กด "เตรียม repo memory" อีกครั้งเพื่อตรวจกับ GitHub' : 'GitHub ยังไม่ให้ใช้ repo memory: กด "เตรียม repo memory" อีกครั้ง')}${when ? ` · ตรวจเมื่อ ${when}` : ''}`,
  stepRules: (names: string) => `ที่หน้าสิทธิ์ เพิ่มกฎถามก่อนหรืออนุญาตที่ยังขาด: ${names}`,
  stepRestart: 'รีสตาร์ตบอตหนึ่งครั้ง บอตได้ token และกฎใหม่ตอนเริ่มเท่านั้น',
  cloned: 'มี clone แล้ว แต่ยังไม่ได้เตรียมกับ repo นี้ หรือ .git/config ของมันเปลี่ยนไป: ด่านตรวจของแอปจึงยังไม่ยอมให้ push หรือสร้าง Issue · กดเตรียมอีกครั้ง', notCloned: 'ยังไม่ได้ clone: ทำตามขั้นตอนด้านล่าง',
  safe: 'โหมดทดสอบ: ใช้ bare repo ในโฟลเดอร์ข้อมูลของสำเนานี้ ไม่ใช่ GitHub', noToken: 'ยังไม่มี token ของ repo memory: ดับเบิลคลิก setup-memory-token.cmd บนคอมที่รันบอต',
  steps: (repo: string) => [`สร้าง repo ${repo} บน GitHub จากแม่แบบในโฟลเดอร์ worker-kit/memory-repo`, 'บนคอมที่รันบอต ดับเบิลคลิก setup-memory-token.cmd เพื่อใส่ token ที่ใช้ได้เฉพาะ repo นี้', 'กด "เตรียม repo memory" ด้านล่าง แอปจะ clone repo ลงในโฟลเดอร์ของ workspace ที่ใช้อยู่', `ที่หน้าสิทธิ์ เพิ่มกฎถามก่อนหรืออนุญาต บอตจึงจะใช้ git และ gh ใน repo นี้ได้: Bash(gh issue:*), ${ROUND_RULE_NAMES.join(', ')}`, 'รีสตาร์ตบอตหนึ่งครั้งเมื่อทำครบแล้ว บอตได้ token และกฎใหม่ตอนเริ่มเท่านั้น'],
  active: 'workspace ที่ใช้อยู่', badDir: 'โฟลเดอร์ไม่ถูกต้อง', setup: 'เตรียม repo memory', readFailed: (e: string) => `อ่านสถานะ repo memory ไม่ได้: ${e}`, done: 'เตรียม repo memory แล้ว', notDone: 'clone แล้ว แต่ยังไม่พร้อม',
  workersTitle: 'ให้ worker เริ่มรับงาน', workersLead: (repo: string) => `งานคือ Issue ใน repo ${repo} ที่มี label worker:<id> · dev ติดตั้ง worker kit จากโฟลเดอร์ worker-kit ของ repo นี้ บัญชี GitHub ของ dev ต้องเป็น collaborator ที่เขียน repo memory ได้ และ label ของแต่ละ worker ต้องสร้างใน repo memory ก่อน (คำสั่งอยู่ใน README ของ repo memory)`,
  workersHead: ['worker', 'GitHub', 'label', 'คำสั่งที่ dev พิมพ์ใน Claude Code'], noWorkers: 'ยังไม่มี worker', noWorkersHint: 'เพิ่มชื่อในการ์ดด้านบนแล้วกดบันทึก คำสั่งสำหรับ dev จะขึ้นที่นี่',
  statusReady: 'พร้อม', statusNot: 'ยังไม่พร้อม',
} as const;

// The cards of /progress-record on the director page.
export const PROGRESS = {
  groupTitle: '/progress-record',
  stateTitle: 'รอบล่าสุด',
  stateHelp: 'แอปสร้างสรุป ฉบับลึก และหน้าเว็บของรอบจากไฟล์ข้อมูลที่บอตเขียน · ถ้าไฟล์ข้อมูลผิดหรือไม่ตรงกัน บอตจะเห็นข้อที่ผิดและแก้ในรอบเดียวกัน · ถ้าแก้ไม่สำเร็จ รอบนั้นถูกบันทึกไว้แต่ตัวเลขไม่ถูกเผยแพร่ บอตแจ้งในห้องว่ายังไม่ผ่านการตรวจ และ /status ไม่แสดงตัวเลขของรอบนั้น',
  state: { 'no-memory': 'ยังไม่ได้เตรียม repo memory', 'no-data': 'ยังไม่เคยบันทึก', built: 'สร้างรายงานแล้ว', 'not-built': 'ยังไม่ผ่านการตรวจ' } as Record<string, string>,
  round: (n: number) => `รอบที่ ${n}`,
  // The built-in subagent by Claude Code's name for the model it ran on (workerName, "Sonnet 5.5"); its alias when the
  // list does not name it.
  worker: (w: string, name?: string | null) => (w === 'inherit' ? 'บอตทำรอบเอง' : w === 'progress-recorder' ? 'ผู้ช่วยย่อยที่จำกัดเครื่องมือ' : `ผู้ช่วยย่อย ${name || w}`),
  workerLabel: 'ใครทำรอบ', todayLabel: 'วันนี้', today: (rounds: number, left: number) => `บันทึกแล้ว ${rounds} รอบ · เหลือ ${left}`,
  pageLabel: 'หน้าเว็บของรอบ', pageHint: 'เปิดได้เฉพาะบัญชี Claude ของบอต จนกว่าจะกด Share ที่หัวหน้าเว็บนั้น', noPage: 'ยังไม่มี (บอตสร้างเมื่อคนสั่งเป็น Admin)',
  readFailed: (e: string) => `อ่านไม่ได้: ${e}`,
  reposTitle: 'เตรียม repo ของเกม',
  reposHelp: 'ใส่ชื่อ repo ในช่องด้านล่างแล้วกดบันทึก จากนั้นกด "เตรียม repo ของเกม" · แอปดึงด้วย token ของแอปเอง แล้วคัดลอกให้บอตเฉพาะเอกสาร asset และข้อมูลเกม ไม่มีโค้ด · ทุกครั้งที่เริ่มรอบแอปดึงของใหม่ให้เอง และนอกรอบดึงตาม "ดึง repo เกมทุกกี่นาที"',
  reposNone: 'ยังไม่มี repo ในรายการ', reposNoneHint: 'ใส่ owner/ชื่อ ในช่องด้านบนแล้วกดบันทึก',
  preparing: 'กำลังเตรียม…', reposAgain: 'ดึงใหม่ตอนนี้',
  // Only the kinds that have a file: "ข้อมูลเกม 0" read as something that went wrong.
  copied: (c: { doc: number; asset: number; data: number }) => [c.doc ? `เอกสาร ${c.doc}` : '', c.asset ? `asset ${c.asset}` : '', c.data ? `ข้อมูลเกม ${c.data}` : ''].filter(Boolean).join(' · ') || 'ยังไม่มีไฟล์ที่คัดลอกให้บอต',
  pulledAt: (t: string) => `ดึงล่าสุด ${t}`,
  skipped: (n: { doc: number; data: number; asset: number }) => {
    const unread = [n.doc ? `เอกสาร ${n.doc}` : '', n.data ? `ข้อมูลเกม ${n.data}` : ''].filter(Boolean).join(' และ ');
    return `ไม่ได้คัดลอก ${n.doc + n.data + n.asset} ไฟล์${unread ? ` · บอตไม่ได้อ่าน${unread}` : ''}`;
  },
  skippedMore: (n: number) => `และอีก ${n} ไฟล์`,
  fileRules: 'ไฟล์ที่บอตอ่านจาก repo เกม',
  readyTitle: 'พร้อมใช้ /progress-record ไหม', readyAll: 'พร้อมแล้ว: สั่ง /progress-record ในห้องที่บอตอยู่ได้เลย',
  readyTodo: (n: number) => `ต้องทำ ${n} ข้อ`, readyWarn: 'ใช้ได้ แต่มีข้อควรรู้',
  readyHelp: 'มาจากสถานะจริงของแอป และขึ้นเฉพาะข้อที่ต้องทำตอนนี้ · ข้อที่บอตทำงานต่อได้แต่ควรรู้ขึ้นเป็นสีเหลือง',
  ready: {
    memory: 'repo memory ยังไม่พร้อม: ทำตามการ์ด "เตรียม repo memory" ด้านล่าง',
    memoryToken: 'ยังไม่มี token ของ repo memory: ดับเบิลคลิก setup-memory-token.cmd บนคอมที่รันบอต',
    // Short, and pointing at the memory card: the whole sentence and what to do are said there, once.
    memoryRemote: (state: string) => ({
      empty: 'repo memory บน GitHub ยังไม่มีไฟล์ที่บอตดึงได้: วิธีแก้อยู่ในการ์ด "เตรียม repo memory"',
      refused: 'GitHub ไม่รับ token ของ repo memory: วิธีแก้อยู่ในการ์ด "เตรียม repo memory"',
      recheck: 'ใส่ token ของ repo memory ใหม่แล้ว: กด "เตรียม repo memory" อีกครั้งเพื่อตรวจกับ GitHub',
    } as Record<string, string>)[state] ?? 'ติดต่อ repo memory บน GitHub ไม่ได้: กด "เตรียม repo memory" อีกครั้ง',
    rulesMissing: (n: number) => `กฎของบอตยังขาด ${n} ข้อ รอบจะอ่านและเขียนครบแล้วหยุดตอนส่งขึ้น GitHub: ทำขั้นที่ 4 ในการ์ด "เตรียม repo memory"`,
    restart: 'บอตเปิดอยู่ตั้งแต่ก่อนใส่ token หรือก่อนแก้กฎ จึงยังไม่ได้ของใหม่: รีสตาร์ตบอตหนึ่งครั้ง',
    roomsFailing: (n: number) => `${n} ห้องที่แจ้งแล้ว อ่านครั้งล่าสุดไม่ได้: เหตุอยู่ใต้ชื่อห้องในการ์ด "ห้องที่อ่านทุกรอบ" · ข้อนี้หายเองเมื่อรอบถัดไปอ่านห้องนั้นได้`,
    preparing: 'กำลังเตรียม repo ของเกม…',
    reposMissing: (names: string) => `ยังไม่ได้ดึง ${names}: กด "เตรียม repo ของเกม"`,
    reposFailing: (names: string) => `ดึง ${names} ไม่ได้: ดูเหตุในการ์ด "เตรียม repo ของเกม" · รอบยังทำได้แต่ใช้รุ่นเก่าหรือไม่มีเกมให้เทียบ`,
    token: 'repo ส่วนตัวต้องมี token: ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต',
    tokenRefused: 'GitHub ไม่รับ token ของ repo เกม (หมดอายุ หรืออ่าน repo นี้ไม่ได้): ดับเบิลคลิก setup-game-token.cmd บนคอมที่รันบอต แล้วใส่ token ใหม่',
    roomsUntold: (n: number) => `${n} ห้องในรายการยังไม่ได้แจ้ง จึงยังไม่ถูกอ่าน: กด "บันทึกรายการห้อง" อีกครั้ง`,
    who: (role: string, groups: string) => `role ${role} มีคำสั่งนี้แต่สั่งไม่ได้จริง เพราะยังไม่ปลด ${groups}`,
    waiting: (round: number) => `รอบที่ ${round} รอคำตอบอยู่: ตอบคำถามของบอตในห้องก่อน รอบใหม่จะยังไม่เริ่ม`,
    expired: (round: number) => `รอบที่ ${round} รอคำตอบเกินเวลาแล้ว: สั่งรอบใหม่ได้ บอตจะปิดรอบนั้นให้`,
    unfinished: (round: number, committed: boolean) => `รอบที่ ${round} ${committed ? 'บันทึกในเครื่องแล้ว' : 'เขียนแล้ว'}แต่ยังไม่ขึ้น GitHub: สั่ง /progress-record อีกครั้ง บอตจะส่งรอบนั้นขึ้นและแจ้งสรุปก่อน ไม่นับเป็นรอบใหม่`,
    noneLeft: 'วันนี้บันทึกครบจำนวนรอบแล้ว: สั่งได้อีกพรุ่งนี้ หรือเพิ่ม "บันทึกได้กี่รอบต่อวัน"',
    toolsIgnored: '"จำกัดเครื่องมือของรอบ" ไม่มีผล เพราะโมเดลที่ใช้บันทึกตั้งเป็น "ตามบอต": บอตทำรอบเองด้วยเครื่องมือทั้งหมดของบอต',
    modelCapped: (asked: string, runs: string) => `โมเดลของรอบตั้งเป็น ${asked} ซึ่งสูงกว่าโมเดลของบอต รอบจึงใช้ ${runs} แทน: เปลี่ยนโมเดลของบอตที่หน้าบอต หรือเลือกโมเดลของรอบที่ไม่สูงกว่า`,
  },
  toRoles: 'ไปหน้า Roles', and: (names: string[]) => names.join(' และ '),
  whoLabel: 'ใครสั่งได้', whoNone: 'ยังไม่มี role ไหน',
  advisorLabel: 'ที่ปรึกษา (advisor)', advisorUntried: 'มีผลทั้งบอตเมื่อเริ่มบอตใหม่ · ยังไม่ได้ลองในรอบ /progress-record',
  readCommit: 'รุ่นของเกมที่รอบล่าสุดอ่าน',
  repoState: { ready: 'พร้อม', missing: 'ยังไม่ได้ดึง', other: 'โฟลเดอร์เป็นของ repo อื่น', 'not-a-clone': 'โฟลเดอร์ไม่ใช่ clone' } as Record<string, string>,
  reposSetup: 'เตรียม repo ของเกม',
  readyMore: (n: number) => `อีก ${n} ข้อ`,
  roomsTitle: 'ห้องที่อ่านทุกรอบ',
  roomsHelp: 'ห้องที่ติ๊กจะถูกอ่านทุกรอบโดยไม่ต้องมีใครสั่ง /on · ห้องข้อความที่เพิ่มใหม่ได้ข้อความแจ้งหนึ่งครั้ง ฟอรัมไม่มีโพสต์แจ้ง เว้นแต่ติ๊กไว้ · ฟอรัมเลือกได้ว่าอ่านทุกโพสต์ ตามแท็ก หรือเฉพาะโพสต์ที่เลือก · รูปในโพสต์ บอตได้แค่ชื่อไฟล์ ยังไม่ได้ดูรูปจริง · ห้องที่ไม่ติ๊กยังอ่านได้แบบเดิม คือสั่ง /progress-record จากห้องนั้น',
  forum: 'ฟอรัม', told: 'แจ้งแล้ว', untold: 'ยังไม่ได้แจ้ง', roomsSave: 'บันทึกรายการห้อง', roomsSaved: 'บันทึกรายการห้องแล้ว',
  roomsError: (e: string) => `ถาม Discord ไม่ได้ตอนนี้: ${e}`, serverUnread: (e: string) => `อ่านห้องของเซิร์ฟเวอร์นี้ไม่ได้ตอนนี้: ${e}`,
  roomsElsewhere: 'ห้องในรายการที่ไม่พบ', roomLost: (id: string) => `ห้อง ${id}`,
  roomStateUnknown: 'อ่านห้องนี้จาก Discord ไม่ได้ตอนนี้ จึงยังไม่รู้ว่าห้องยังอยู่ไหม',
  roomStateGone: 'ไม่พบห้องนี้ในเซิร์ฟเวอร์ที่เลือกไว้: ห้องถูกลบ หรือเซิร์ฟเวอร์ของห้องไม่ได้เลือกแล้ว เอาติ๊กออกแล้วกดบันทึก',
  roomsNone: 'ไม่พบห้อง', roomsNoneHint: 'ต้องตั้ง Bot Token และเลือกเซิร์ฟเวอร์ที่หน้า "ห้อง" ก่อน แอปจึงจะเห็นรายชื่อห้อง',
  noticeFailed: (n: number) => `แจ้งไม่ได้ ${n} ห้อง: เหตุอยู่ใต้ชื่อห้องนั้นในรายการ ห้องนั้นจะยังไม่ถูกอ่าน`,
  // Under a room's name, only when something is wrong with it; `why` is the app's own sentence for the cause.
  // ADR-018 D4, D5, D7: the notice of a room, which posts of a forum, and a room the bot cannot read.
  addRules: 'เพิ่มกฎให้บอต', rulesAdded: 'เพิ่มกฎแล้ว · มีผลเมื่อรีสตาร์ตบอต',
  noticeHere: 'แจ้งในห้องนี้ว่าบอตอ่าน', noticeHereForum: 'ตั้งโพสต์แจ้งในฟอรัมนี้ว่าบอตอ่าน',
  silent: 'ไม่แจ้ง (เลือกเอง)',
  roomUnreadable: 'บอตอ่านห้องนี้ไม่ได้: ให้สิทธิ์เห็นห้องและอ่านประวัติข้อความแก่บอตใน Discord',
  pickPosts: 'เลือกโพสต์ที่อ่าน', closePosts: 'ปิด',
  forumModes: { all: 'ทุกโพสต์', tags: 'ตามแท็ก', posts: 'เลือกเอง' },
  forumNow: (mode: string, n: number) => (mode === 'tags' ? `อ่านตามแท็ก ${n} แท็ก` : mode === 'posts' ? `อ่าน ${n} โพสต์ที่เลือก` : 'อ่านทุกโพสต์ รวมโพสต์ใหม่'),
  forumCount: (n: number, deep: boolean) => `ฟอรัมนี้มี ${n} โพสต์${deep ? ' (มีโพสต์เก่ากว่านี้ที่แอปไม่เห็น)' : ''}`,
  forumReads: (n: number) => `รอบจะอ่าน ${n} โพสต์`,
  forumNoTags: 'ฟอรัมนี้ไม่มีแท็ก: เลือกเป็นโพสต์แทน',
  forumNewPostsWait: 'โพสต์ที่ตั้งใหม่ภายหลังจะยังไม่ถูกอ่าน จนกว่าจะเลือก',
  archived: 'เก็บถาวร', loadingPosts: 'กำลังดึงรายการโพสต์จาก Discord…',
  postsFailed: (e: string) => `ดึงรายการโพสต์ไม่ได้: ${e}`,
  // ADR-020 A5: picking a few posts out of hundreds.
  postsFilter: 'ค้นจากชื่อโพสต์', postsShown: (n: number, all: number) => `แสดง ${n} จาก ${all} โพสต์`, postsNone: 'ไม่มีโพสต์ที่ชื่อตรงกับที่ค้น',
  pickShown: 'เลือกทั้งหมดที่แสดง', pickNone: 'ล้างที่เลือก', lastActive: (when: string) => `ล่าสุด ${when}`,
  // ADR-020 E8: the cards of a long page, one press away on a phone.
  jumpTo: 'ไปที่การ์ด',
  roomRead: (when: string, n: number) => `อ่านล่าสุด ${when} · ${n} ข้อความ`,
  // With the time of the try: an owner who has just put the permission right must be able to tell whether
  // the line is from before or after.
  roomNotice: (why: string, when: string) => `ยังแจ้งไม่ได้ (ลองเมื่อ ${when}): ${why}`,
  roomReadFailed: (why: string, when: string) => `อ่านไม่ได้เมื่อ ${when}: ${why}`,
  roomReadCut: (why: string) => `อ่านครั้งล่าสุดไม่ครบ: ${why}`,
} as const;
