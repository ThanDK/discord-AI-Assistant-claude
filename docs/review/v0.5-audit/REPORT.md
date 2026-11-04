# v0.5 audit: รายงานรวมที่ยืนยันแล้ว (REPORT)

| | |
|---|---|
| วันที่ | 2026-11-04 |
| commit ที่ผู้ตรวจ 6 คนใช้ | snapshot `fba9d88` (สำเนาอ่านอย่างเดียวใน `audit-head\`) |
| HEAD ที่ใช้ยืนยัน | **`17426bb`** (บน `main`: `1403354` P2 Hono, `05207ac` S1 schema, `dc0ea82` body limit, `17426bb` docs) อ่านด้วย `git show HEAD:<path>` เท่านั้น |
| ไม่ได้นับ | การแก้ที่ยังไม่ commit ใน working tree (`discord-bot.ps1`, `package.json`, `bun.lock`, `server.ts`, `store.ts`, `migrations.ts`, `http-test.ps1`) ซึ่ง session อื่นกำลังทำอยู่ |
| รายงานต้นทาง | `A-server-auth.md`, `B-guard.md`, `C-ps1.md`, `D-frontend.md`, `E-logic-cost.md`, `F-supply-tests.md` (รวม 88 ข้อ: 87 ข้อ + หมายเหตุ install ของ C ซึ่งนับเป็น C-16) |
| หลังรวมข้อซ้ำ | **69 ข้อ: CRITICAL 0 · HIGH 5 · MEDIUM 23 · LOW 35 · INFO 6** (แก้แล้วใน HEAD 1 ข้อ คือ R-54 · แก้บางส่วน 3 ข้อ) |
| ผู้รวบรวม | subagent ตรวจซ้ำ (ระบบไม่ให้ subagent เขียนไฟล์ จึงบันทึกโดย session หลักจากรายงานที่ส่งกลับมาตามตัวอักษร) |

บรรทัดในตารางอ้างอิง HEAD `17426bb` ส่วนไฟล์ที่ไม่เปลี่ยนตั้งแต่ `fba9d88` (`guard.ts`, `app.js`, `oauth.ts`, `tunnel.ts`) เลขบรรทัดตรงกับ snapshot

## วิธียืนยัน (ไม่มีผลข้างเคียง)

- ทุกข้อระดับ HIGH และ MEDIUM อ่านโค้ดซ้ำทั้งใน snapshot และใน HEAD ส่วน LOW/INFO ยกมาจากรายงาน และดูเฉพาะว่าโค้ดยังอยู่ใน HEAD
- **probe guard** ป้อน JSON ให้ `settings-app/hooks/guard.ts` ตัวจริง (`GUARD_NO_LOG=1`, cwd `bot/`) แบบเดียวกับ `tests/guard-test.ts` ทั้งหมด 21 กรณี โดย guard ไม่เปลี่ยนตั้งแต่ `fba9d88`
- **git:** รัน `GIT_TRACE=1 git fetch --upload=true .` ใน repo ว่างใน scratchpad พบว่า git 2.55.0.windows.5 รัน `true` เป็น upload-pack
- **Hono 4.13.13** (ที่ติดตั้งอยู่) ทดสอบในหน่วยความจำ: `GET /api/state%0A` ได้ 404 โดยไม่ผ่าน middleware `'*'` เลย (ไม่มี header, ไม่ตรวจ Host), ส่วน `secureHeaders()` ใส่ CORP/COOP ให้แล้ว
- **regex trigger:** ใช้ตรรกะ `badPattern()` ชุดเดียวกับ HEAD ผลคือ `..`, `.{2}`, `[ก-๙]` และ `((a+))+$` ผ่านการตรวจหมด และ `((a+))+$` ใช้เวลา 276 ms ที่ n=24
- **ข้อมูลสด (ไม่มีความลับ):**
  - `icacls` ของโฟลเดอร์และไฟล์
  - `Get-LocalUser`
  - permissions ใน `bot/.claude/settings.json`: `WebFetch` อยู่ใน ask, `git fetch:*` อยู่ใน allow, ไม่มี `env`
  - key ที่ไม่ลับใน `bot.config.json`: `permissionMode=manual`, `remoteAccess=false`, `$schemaVersion=5` และ PS 5.1 ยัง parse ได้
  - source ของ plugin 0.0.4 (`fetch_messages`, `download_attachment`, `reply`)
- ไม่ได้อ่าน `.local/*`, `logs/*`, `.env` ไม่ได้ติดต่อ Discord และไม่ได้รีสตาร์ตอะไร

### ข้อที่ตัดสินต่างจากผู้ตรวจ

- **F-1 กับข้อสรุปของ B ที่ว่า "shell allowlist held against `--upload-pack`": F ถูก**
  - guard บล็อกเฉพาะการสะกดเต็มเท่านั้น ส่วน `git fetch --upload=calc .`, `git pull --upl=calc .`, `git fetch --upload=C:/DISCOR~1/bot/data/x.cmd .` และแบบเดียวกันผ่าน PowerShell **ALLOW ทั้งหมด** เมื่อ cwd อยู่ใน `bot/repos/game`
  - เทสต์เดิม `guard-test.ts:46` ("git upload-pack") ผ่านเพียงเพราะรันใน `bot/` ซึ่งโดนกฎ cwd บล็อกก่อน จึงไม่เคยทดสอบ `GIT_FLAGS` จริง
- **ส่วนที่ไม่จริง:**
  - B-4 ที่ว่า `download_attachment` อาจเขียนไฟล์ตาม `path`: **ไม่จริง** เพราะ plugin ไม่อ่าน argument path เลย และเขียนลง `INBOX_DIR/<ts>-<id>.<ext>` เสมอ (plugin `server.ts:418-430`) แต่ปัญหาโครงสร้างของ default branch ยังจริง
  - B-3 ที่ว่ากุญแจตั้งค่าจะถูกแนบไปโดยไม่ตรวจ: **ไม่จริงในทางปฏิบัติ** เพราะ plugin วน `for…of` บน string ทีละตัวอักษร แล้ว `statSync` path ยาว 1 ตัวอักษร จึงลดเป็น LOW (guard ยัง fail-open ต่อรูปข้อมูลที่ผิดอยู่)
  - B-1 ที่ว่าผู้โจมตีสั่งรีสตาร์ตให้แอปส่งลิงก์ใหม่ได้: **ไม่จริง** เพราะบอตไม่มีเครื่องมือรีสตาร์ต ส่วนการลอดตัวกรองยืนยันได้
- **ปรับระดับลง:**
  - B-1 จาก HIGH เป็น MEDIUM: token ใช้จากข้างนอกได้เฉพาะเมื่อเปิด Cloudflare เพราะ Funnel ตอบ `/auth/link` เป็น 403 และลิงก์ตอนนี้ชี้ `127.0.0.1`
  - B-2 จาก HIGH เป็น MEDIUM: `WebFetch` อยู่ใน ask จึงต้องมีคนกด Allow และยังไม่ได้ยืนยันว่า WebFetch ของ Claude Code อัปเกรด http เป็น https หรือไม่ ถ้าอัปเกรด เป้า `http://localhost.:7878` จะยิงไม่ติด
  - E-2 จาก HIGH เป็น MEDIUM: ต้องเป็น owner เองที่ใส่ pattern และไม่มีทางให้คนนอกทำได้
  - C-4 จาก MEDIUM เป็น LOW: มีผลเฉพาะคำสั่ง `run` ที่รันเอง และไม่มีไฟล์ `.cmd` ใดเรียกใช้

## ตารางสรุป (หลังรวมข้อซ้ำ)

สถานะใช้ HEAD `17426bb` และ "ยกมา" หมายถึงเป็น LOW/INFO ที่ไม่ได้ตรวจลึกแต่โค้ดเดิมยังอยู่

| รหัส | เดิม | ระดับ | สถานะใน HEAD | ไฟล์:บรรทัด | ปัญหา |
|---|---|---|---|---|---|
| R-1 | C-1 | HIGH | ยืนยัน (ACL วัดสด ไม่ขึ้นกับ commit) | ACL ของ `C:\Discord Project`, `discord-bot.ps1:405` | ทั้ง tree ได้สิทธิ์ `Authenticated Users:(M)` สืบทอดจาก `C:\` และมีบัญชี `CodexSandboxOffline/Online` เปิดอยู่ จึงแก้ `discord-bot.ps1` (รันตอน sign-in), `guard.ts`, `bot.config.json` ได้ |
| R-2 | C-2, E-9 | HIGH | ยืนยัน (ยังอยู่ใน HEAD) | `lib/script.ts:15`, `discord-bot.ps1:275,282,382` | บอตรับ environment ทั้งหมดของผู้เรียก (`CLAUDECODE`, `CLAUDE_CODE_MESSAGING_TOKEN`, `ANTHROPIC_*`, `DISCORD_STATE_DIR`, `CLAUDE_CODE_EFFORT_LEVEL`) โดยไม่มี allowlist |
| R-3 | F-1 (แก้ข้อสรุป B) | HIGH (latent) | ยืนยัน (guard ไม่เปลี่ยน, probe) | `hooks/guard.ts:65,188-206` | git รับ long option แบบย่อ ทำให้ `git fetch --upload=<prog> .` รันโปรแกรมได้โดยไม่ต้องกด Allow (`git fetch:*` อยู่ใน allow) เมื่อบอตทำงานใน `bot/repos/*` |
| R-4 | D-1, D-2 | HIGH | ยืนยัน (ยังอยู่ใน HEAD) | `server.ts:331,381-399`, `app.js:697,883` | อนุมัติ pairing หรือเพิ่มผู้ใช้ใหม่ทำให้ได้ปุ่มอนุมัติเครื่องมือ (`allowFrom`) และ role `dev` โดยไม่บอก ค่าเริ่มต้น DM เปิดทั้งใน UI และ server (`body.dm !== false`) ทั้งที่ dmPolicy ตอนนี้คือ `pairing` |
| R-5 | E-1 | HIGH | ยืนยัน (ยังอยู่ใน HEAD) | `lib/listen.ts:127-136`, `discord-bot.ps1:399-403`, `server.ts:737` | หน้าต่าง `/active` ปิดได้เฉพาะตอนที่แอปยังรัน ถ้า `settings-stop`/crash/start ไม่ขึ้น ห้องจะฟังทุกข้อความไปเรื่อยๆ และ `void notifyOwners('paired')` ไม่มี `.catch` ทำให้ Bun exit ได้ |
| R-6 | E-5, B-1 | MEDIUM | ยืนยัน (ยังอยู่ใน HEAD) | `server.ts:122-143`, `guard.ts:66,141-145` | DM แจ้ง online/paired/url สร้าง token `?t=` ทุกครั้ง (ตอนนี้ชี้ `127.0.0.1`) และตัวกรองข้อความของ guard ลอดได้ด้วยการแบ่งข้อความ, URL-encode หรือแนบไฟล์ |
| R-7 | B-2 | MEDIUM | ยืนยัน (probe) | `guard.ts:72,147-151` | `PRIVATE_HOST` ไม่ครอบ `100.64.0.0/10` (tailnet) และชื่อที่ลงท้ายด้วยจุด (`localhost.`) รวมถึง DNS หรือ redirect ไปช่วงส่วนตัว |
| R-8 | B-4 | MEDIUM | ยืนยัน (ส่วน download_attachment ไม่จริง) | `guard.ts:68-69,153-156` | default branch เป็น denylist ของชื่อ parameter ไม่ใช่ allowlist ของเครื่องมือ ดังนั้นเครื่องมือหรือ MCP ใหม่ (เช่น Blender ใน W2) ผ่านได้ |
| R-9 | F-5 | MEDIUM (latent) | ยืนยัน + เปลี่ยนรูปใน HEAD (`workspaces.*.home` ใหม่ตรวจแค่ความยาว) | `store.ts:189-191`, `guard.ts:85`, `discord-bot.ps1:43`, `schema/workspace.ts:12` | `workspace: "settings-app"` ผ่านกฎทั้ง 3 จุด ทำให้ guard ยอมให้บอตแก้ `guard.ts` และไม่มีเทสต์ "20 กรณี" ใน repo |
| R-10 | A-1 | MEDIUM | ยืนยัน (`oauth.ts` ไม่เปลี่ยน) | `lib/oauth.ts:26,39-44`, `server.ts:536-545` | map `pending` เป็นตัวเดียวทั้งระบบ เพดาน 200 ใช้ 10 IP (หรือ IPv6 /64 เดียว) ก็ล็อกการ login ผ่าน Funnel ของ owner ได้ทุก 10 นาที |
| R-11 | A-2 | MEDIUM | ยืนยัน (route เดิมยังเป็นแบบนี้ ส่วน `PATCH /api/settings` ตรวจ body แล้ว) | `server.ts:579,629,639` → `:445-457,773-774,789-794` | body ที่ parse ไม่ได้หรือถูกตัดกลางทางกลายเป็น `{}` แล้วถูกบันทึก: hooks เหลือแค่ guard, permissions กลับค่าเริ่มต้น, triggers ถูกล้าง, `oauthBaseUrl` ถูกลบ |
| R-12 | D-3, D-12 | MEDIUM | ยืนยัน (`saveLegacy` ใช้ `gate:false`) | `server.ts:197-201,776-794`, `app.js:612,1046-1050` | แก้ "ที่อยู่ถาวร" จาก Funnel แล้วหลุดทันที (421) โดยไม่มีการยืนยัน ส่วนคำเตือนตัดการเชื่อมต่ออื่นใช้ `!ctx.local` จึงเตือนผู้ใช้ Funnel ผิด |
| R-13 | E-8, C-5, D-13, C-8 | MEDIUM | ยืนยัน (ยังอยู่ใน HEAD) | `server.ts:796-808`, `discord-bot.ps1:302-316,499-534` | สั่งปิดบอตหรือ Funnel แล้วรายงานสำเร็จโดยไม่ตรวจผล, `Stop-Funnel` เงียบเมื่อ 443 ไม่ใช่ของเรา, ไม่เทียบชื่อ ts.net กับ `oauthBaseUrl` และตัดสิน "ของเรา" จาก handler `/` อย่างเดียว |
| R-14 | E-2, E-3 | MEDIUM | เปลี่ยนรูปใน HEAD (ย้ายไป `schema/triggers.ts:8-18` ตรรกะเดิม) | `schema/triggers.ts:8-18`, `store.ts:251-257` | การตรวจ regex ลอดได้: `..`/`[ก-๙]` ปลุกบอตแทบทุกข้อความ, `((a+))+$` ทำให้ loop ของ plugin ค้าง และ `applyTriggers` ไม่ตรวจค่าที่แก้ด้วยมือ |
| R-15 | E-4 | MEDIUM | เปลี่ยนรูปใน HEAD (มี 2 จุดแล้ว) | `store.ts:283`, `settings/migrations.ts:99` | อ่าน `listen.json` (ไฟล์ cache) แบบ strict ตอนเริ่ม ถ้าไฟล์เสียแอปจะไม่ขึ้น ซึ่งไปเปิดทางให้ R-5 |
| R-16 | E-7, D-7 | MEDIUM | ยืนยัน (ยังอยู่ใน HEAD) | `store.ts:243-248`, `listen.ts:24-25,141`, `app.js:443-457` | `/active` และ `/quiet` ปลุกบอตด้วย (เสีย 1 turn) เพราะ `SLASH_PATTERN` จับคำสั่งเหล่านี้ด้วย และ simulator กับ comment อธิบายผิด |
| R-17 | E-6, E-14, E-17 | MEDIUM (plausible) | เปลี่ยนรูปบางส่วน (`applyChanges` อ่านใหม่ก่อนเขียน, backup เฉพาะตอน migrate) | `store.ts:61-79`, `server.ts:317-343`, `settings/service.ts:166-176` | ไม่มี fsync, plugin รีเซ็ต access.json ที่เสียโดยไม่มีใครรู้, การเขียนหลายไฟล์ไม่ atomic และซ่อมเฉพาะตอนเริ่ม, retry ถือข้อมูลเก่า |
| R-18 | C-3 | MEDIUM | ยืนยัน (ยังอยู่ใน HEAD) | `discord-bot.ps1:39-43,55,216` | `stop`/`state` ต้อง parse config ให้ได้ก่อน และหา process จาก `channelPlugin` ใน config ถ้า config เสีย ปุ่มหยุดฉุกเฉินจะใช้ไม่ได้ |
| R-19 | C-6, F-10 | MEDIUM | ยืนยัน (ยังอยู่ใน HEAD) | `discord-bot.ps1:189-216,283,399-403`, `tests/staging.ps1:9-17` | ระบุ process ด้วย substring ของ command line หรือ PID โดยไม่ดูเวลาสร้าง: `settings-stop` ฆ่า staging ด้วย และเสี่ยงเมื่อ PID ถูกใช้ซ้ำ |
| R-20 | C-7 | MEDIUM | ยืนยัน (ยังอยู่ใน HEAD) | `lib/script.ts:20` | timeout ฆ่าแค่ `powershell.exe` ส่วน `tailscale funnel` หรือ `claude` ลูกยังรันต่อ อาจเปิด Funnel ภายหลังทั้งที่บอกว่าล้มเหลวไปแล้ว |
| R-21 | C-9 | MEDIUM (HIGH ระหว่างที่ R-1 ยังอยู่) | ยืนยัน | `*.cmd` ทั้ง 7 ไฟล์, `discord-bot.ps1:408` | `.cmd` เรียก `powershell` แบบไม่ระบุ path ทำให้ cmd ค้นโฟลเดอร์ปัจจุบันก่อน `powershell.bat` ที่วางไว้ใน repo จึงรันแทน (และ `setup-token.cmd` ดักจับ token ได้) |
| R-22 | D-4 | MEDIUM | ยืนยัน + เพิ่มจุดใหม่ใน HEAD (`schema/triggers.ts:25`) | `app.js:74-78,114,711-714`, `bot/CLAUDE.md:10` | role/คำสั่ง/หัวข้ออ่านเหมือนข้อจำกัดที่ล็อกจริง แต่เป็นแค่ prompt และ `/progress-record` ที่โฆษณาไว้ยังไม่ได้สร้าง |
| R-23 | D-5 | MEDIUM | ยืนยัน (plugin `fetch_messages` คืนข้อความทุกคน) | `app.js:552,743` | "เฉพาะคนที่เลือก: คนอื่นพิมพ์อะไร บอตก็ไม่รับ" ซ่อนความจริงที่ว่าประวัติห้องและ thread ของทุกคนส่งถึง Claude ได้ |
| R-24 | D-6 | MEDIUM | ยืนยัน | `app.js:90,363-364,1020-1021` | คำเตือน "กฎกว้างเกินไป" ไม่ดูรายการ ask และไม่จับ `Bash(npm:*)`/`bun`/`python`/`pip` ฯลฯ |
| R-25 | F-2 | MEDIUM | ยืนยัน (probe บน 4.13.13) | `settings-app/package.json` | Hono 4.13.13 มีช่องโหว่ RegExpRouter ข้าม middleware `'*'` (GHSA-h7mg-cq63-vhpq ตาม F) และแก้แล้วใน 4.13.16 ส่วน OSV ยังไม่มีข้อมูล |
| R-26 | F-3 | MEDIUM | ยืนยัน | `tests/oauth-test.ps1:38-46`, `lib/oauth.ts` | เทสต์ state/iss/replay ยังผ่านแม้ตัวตรวจหายไป และ SAFE mode ไม่กันการเรียก token endpoint ของ Discord |
| R-27 | F-4 | MEDIUM | ยืนยัน (config) | `known_marketplaces.json`, `bot/.claude/settings.json` (ไม่มี `env`) | plugin ทางการอัปเดตตัวเองใต้บอตโดยไม่มี pin และไม่มีใครรู้ แต่ guard ผูกกับชื่อเครื่องมือและรูปข้อมูลของ 0.0.4 |
| R-28 | F-6 | MEDIUM | ยืนยัน (`git version 2.55.0.windows.5`) | เครื่อง | Git for Windows ตามหลัง security release 2 รุ่น (2.56.0(3)/(4) ตาม F) |
| R-29 | A-3, A-5, A-11 | LOW | ยกมา | `server.ts:68-77,96-104` | 7878 แยกความเชื่อใจด้วย `cf-*` header ไม่ใช่ socket, ยอมรับ host ของ Funnel, `[::1]:7878` ว่างให้ยึดได้, session ไม่ผูกกับประตู และ XFF ที่ผิดไม่ถูกปฏิเสธ |
| R-30 | A-4 | LOW | ยกมา | `server.ts:76-77`, `lib/auth.ts:151-164` | rate-limit ใช้ key ต่อ IPv6 /128, map ไม่มีเพดาน, fallback `funnel`/`unknown` ใช้ bucket ร่วมกัน |
| R-31 | A-6 | LOW | ยกมา | `server.ts:605-621` | `/auth/dm` รอ `sendDM` ก่อนตอบ เวลาตอบจึงบอกได้ว่าชื่อนั้นเป็น owner หรือไม่ |
| R-32 | A-7 | LOW | เปลี่ยนรูปใน HEAD `1403354` (CORP/COOP มีแล้ว) | `server.ts:497-505` | ยังไม่ตรวจ `Sec-Fetch-Site` ทำให้ GET ที่มีผลข้างเคียง (`/api/funnel` spawn PowerShell) ถูกสั่งจากเว็บอื่นได้ |
| R-33 | A-8 | LOW | ยกมา | `server.ts:482-488`, `hooks/notify.ts:16-22` | `/internal/notify` ใช้ admin key ตัวเต็ม ซึ่ง hook ฝั่งบอตอ่านจากดิสก์ |
| R-34 | B-3 | LOW (ลดจาก M) | ยืนยัน guard fail-open | `guard.ts:142` | `files` ที่ไม่ใช่ array ข้ามการตรวจทั้งหมด (plugin ทำให้ใช้โจมตีไม่ได้ในตอนนี้) |
| R-35 | B-5 | LOW | ยืนยัน (ยังอยู่ใน HEAD) | `store.ts:355,368-382` | guard hook ไม่มี `onFailure:"block"` (มี string นี้ใน claude.exe 2.1.302) และ lockdown ไม่บังคับ `disableAllHooks:false` |
| R-36 | B-6 | LOW (plausible) | ยกมา | `guard.ts:68-69` | `Task`/`Agent` อยู่ใน SAFE_TOOLS โดยถือว่าเครื่องมือของ subagent โดน hook ด้วย ซึ่งยังไม่ได้ยืนยัน |
| R-37 | C-4 | LOW (ลดจาก M) | ยืนยัน | `discord-bot.ps1:229-233,276-280` | `run` (foreground) ถือ mutex ตลอดอายุบอต ทำให้ Stop จากแอปใช้ไม่ได้ |
| R-38 | C-10 | LOW | ยกมา | `discord-bot.ps1:31,502-504` | `2>$null` ภายใต้ `Stop` ทำให้ stderr บรรทัดใดก็ตามของ tailscale throw ได้ |
| R-39 | C-11 | LOW | ยกมา | `discord-bot.ps1:238-272,43` | ตรวจค่าหลังจากมีผลข้างเคียงไปแล้ว (auth login) และ `$` ของ .NET ยอมรับ `\n` ท้ายสตริง |
| R-40 | C-12 | LOW | ยกมา | `discord-bot.ps1:100-136,416-425` | เขียน `.env`/client secret ก่อนแล้วค่อยล็อก ACL |
| R-41 | C-13 | LOW | ยกมา | `discord-bot.ps1:392-395` | key ถาวรอยู่ใน URL `#k=` และเชื่อ process ใดก็ได้ที่ตอบ `/health` |
| R-42 | C-14, E-10, E-11, E-12 | LOW | ยกมา (`tunnel.ts` ไม่เปลี่ยน) | `lib/tunnel.ts:78-153`, `discord-bot.ps1:442-470` | วงจรชีวิต tunnel ไม่ single-flight: start ล้มเหลวแล้วไม่ backoff, ไม่สนผล health, rotate หาย, adopt URL ที่ตายแล้ว, cloudflared ค้าง |
| R-43 | C-16 (หมายเหตุของ C) | LOW | ใหม่ใน HEAD `1403354` | `discord-bot.ps1:361-380` | `bun install` อัตโนมัติตอน boot เมื่อ lock เปลี่ยน: แข่งกันได้ 2 ตัว, ไม่ผ่านขั้น audit และ `node_modules` เขียนได้ตาม R-1 |
| R-44 | D-8, E-16 | LOW | ยกมา | `app.js:136,854,1023`, `server.ts:773-774` | ป้าย "ต้องรีสตาร์ต" ขึ้นแม้ไม่มีอะไรเปลี่ยน และปุ่มรีสตาร์ตบนบอตที่ปิดอยู่จะเปิดบอตแล้ว DM owner |
| R-45 | D-9 | LOW | ยกมา | `app.js:991,1039,1065,1099` | toast สัญญาว่าจะ DM/โพสต์/เปลี่ยน URL ทั้งที่อาจไม่เกิดขึ้น |
| R-46 | D-10 | LOW | ยกมา | `app.js:595,1031` | การ์ด Hooks แสดง guard เป็น ON แม้ไม่มี guard อยู่จริง |
| R-47 | D-11 | LOW | ยกมา | `app.js:619-622` | สวิตช์แจ้ง DM ไม่สะท้อน hook `notify`, เพดาน 6/ชม. และกรณี crash |
| R-48 | D-14, E-15 | LOW | เปลี่ยนรูปใน HEAD (`riskGate` มีใน PATCH แต่ legacy ใช้ `gate:false`) | `app.js:868-869`, `server.ts:197-201` | การยืนยันค่าใช้จ่ายอยู่ฝั่ง client เท่านั้นสำหรับ route เดิม และเด้งถามแม้ตอนลดระดับ |
| R-49 | D-15 | LOW | ยกมา | `app.js:146-160,1239-1248` | ข้อความ error ดิบ, 421 ไม่มีคำอธิบาย, confirm-link ทิ้ง token ที่ยังใช้ได้ |
| R-50 | D-16 | LOW | ยกมา | `app.js:1211-1224,829-835` | pairing ใหม่ไม่โผล่จนกว่าจะ reload และการ poll หรือเปลี่ยน theme ล้างช่องที่กำลังพิมพ์ |
| R-51 | D-17 | LOW | ยกมา | `app.css:193-195,257-260,283` | `input[type=url]` ไม่มี style, iOS zoom, `100vh`, nav ที่ซ่อนยัง focus ได้ |
| R-52 | D-18 | LOW | ยกมา | `app.js:186,229-241`, `index.html:15` | a11y: radiogroup และ dialog ไม่มีชื่อ, toast อันตรายไม่ assertive |
| R-53 | D-19 | LOW | ยกมา | `app.js:319-327` | การ์ด Workspace ซ่อนกรณีที่บอตเปิดไม่ได้ และ model/effort ของ profile ดูเหมือนใช้อยู่ |
| R-54 | D-20 (+ส่วนหนึ่งของ E-14) | LOW | **แก้แล้วใน HEAD `1403354`** | `server.ts:385,403` | รหัส pairing `__proto__` ทำให้ `null` เข้า `allowFrom` (ตอนนี้ใช้ `Object.hasOwn` แล้ว) |
| R-55 | E-13 | LOW | ยกมา | `listen.ts:130-135` | tick ปิดหน้าต่างที่ถูกเปิดใหม่ระหว่าง `await` |
| R-56 | E-18 | LOW | ยกมา | `listen.ts:139-153` | poller ยังเปิดหน้าต่างและโพสต์ในห้องขณะบอตปิดอยู่ |
| R-57 | F-7 | LOW | ยกมา | plugin 0.0.4 `bun.lock`, `start` | lock ของ plugin มี advisory 93 รายการ (ส่วนใหญ่โค้ดไม่ถูกเรียกถึง) และ `bun install` ของ plugin ไม่ frozen |
| R-58 | F-8 | LOW | ยกมา | `tests/*.ps1` | ชุดเทสต์ PS จบด้วย exit 0 เสมอ, กรณีที่รู้ว่าล้มแสดงเป็น FAIL, adopt/restart ไม่มีการนับผ่าน/ไม่ผ่าน |
| R-59 | F-9 | LOW | ยืนยัน + พบเพิ่ม | `tests/guard-test.ts:46,68` | guard-test อ่าน `settings.json` ตัวจริงที่เปลี่ยนได้ และกรณี #46 ไม่เคยทดสอบ `GIT_FLAGS` |
| R-60 | F-11 | LOW | ยกมา | `tests/local-api-test.ps1` | `-Production` แก้ Startup shortcut และห้องจริงโดยไม่มี try/finally |
| R-61 | F-12 | LOW | ยกมา | `docs/VERSIONS.md` | ไม่มีตาราง toolchain และ Claude Code ผ่าน WinGet ไม่อัปเดตเอง (2.1.302) |
| R-62 | F-13 | LOW | ยกมา | `docs/graphify-requirements.lock.txt` | lock ไม่มี hash, มี BOM, Python 3.12.10 เก่า |
| R-63 | F-14 | LOW | ยกมา | (ไม่มี `.github/`) | ไม่มี CI ทั้งที่ชุดที่ปลอดภัยรันฟรีได้ |
| R-64 | A-9 | INFO | ยกมา | `lib/auth.ts:89`, `server.ts:80-88` | session ของ owner ที่ถูกลบนอกแอปยังค้างอยู่ และกลับมาใช้ได้ถ้าเพิ่ม ID นั้นคืน |
| R-65 | A-10 | INFO | ยกมา | `lib/auth.ts:168` | `sid` ไม่มี prefix `__Host-` และ login ซ้ำไม่ปิด session เดิม |
| R-66 | A-12 | INFO | ยกมา | `store.ts:46`, `server.ts:858-862` | `HttpError(503)` ส่ง path และข้อความ parse กลับไปทั้งดุ้น |
| R-67 | A-13 | INFO | ยกมา (เรื่องที่ owner ตัดสิน) | `server.ts:776-808` | session ระยะไกลเปิดประตูเพิ่มหรือเปลี่ยน credential ได้โดยไม่ต้องยืนยันตัวตนซ้ำ |
| R-68 | C-15 | INFO | ยกมา | `discord-bot.ps1` หลายจุด | `guildId` ไม่ถูกตรวจ, `Read-Access` ไม่ใช้ UTF-8, `boot` ไม่มี log, key ที่ต่างกันแค่ตัวพิมพ์ทำให้ PS 5.1 พัง |
| R-69 | D-21 | INFO | เปลี่ยนรูปใน `1403354` (COOP มีแล้ว) | `server.ts:497-500` | CSP ยังใช้ `style-src 'unsafe-inline'` และไม่มี Trusted Types/`object-src 'none'` |

## แผนแก้

### กลุ่ม 1: ต้องแก้ก่อนเปิดบอตครั้งถัดไปหรือก่อน deploy ต่อ

เกณฑ์ของกลุ่มนี้คือข้อที่อันตรายได้ทันทีกับค่าที่ใช้อยู่ตอนนี้ (Funnel เปิด, `dmPolicy=pairing`, `permissionMode=manual`) หรือข้อที่ทำให้การรีสตาร์ตหรือ deploy ครั้งถัดไปเสี่ยง และแก้ได้ในขอบเขตเล็ก ทุกข้อทดสอบบน staging ก่อน (ไม่มี DM)

1. **R-2 environment ของบอตต้องมาจาก allowlist**
   - **แก้:** เก็บรายการชื่อตัวแปรไว้ที่เดียว (เช่น `settings-app/lib/child-env.json`) แล้วใช้ทั้ง 2 ภาษา
     - ฝั่ง Bun: `script.ts` สร้าง env จากรายการนี้แทน `...process.env`
     - ฝั่ง ps1: ใช้ `ProcessStartInfo` (`UseShellExecute=$false`) ล้าง `EnvironmentVariables` แล้วใส่เฉพาะตัวพื้นฐานของ Windows, `Path` ที่สร้างใหม่, `CLAUDE_CODE_USE_POWERSHELL_TOOL=0` และ `NoDefaultCurrentDirectoryInExePath=1`
     - เลิก assign `$env:` ใน script ที่ถูกเรียกด้วย `&`
     - หลัง `claude auth status` ต้องเห็นว่าเป็น subscription ถ้าไม่ใช่ให้ปฏิเสธ (ชื่อ field ยังไม่ได้ยืนยัน)
   - **เทสต์:** ให้ launcher รับ exe เป็น parameter แล้วรัน `cmd /c set` แทน `claude` ขณะ parent ตั้ง `CLAUDECODE`, `ANTHROPIC_API_KEY`, `DISCORD_STATE_DIR`, `GUARD_NO_LOG` ไว้ ผลต้องไม่มีตัวใดหลุดไป และ `$env:Path` ของ parent ต้องไม่เปลี่ยน เพิ่ม unit test ของตัวสร้าง env ใน `script.ts`

2. **ชุดแก้ guard (R-3, R-7, R-34)** ไฟล์ `guard.ts` มีผลทันทีโดยไม่ต้องรีสตาร์ตบอต และต้องรีวิวรอบสองตามกฎ
   - **R-3:**
     - เปลี่ยน `GIT_FLAGS` จาก denylist เป็น allowlist ของ option ต่อ subcommand: `fetch`/`pull` ไม่รับ option เลย ส่วน `log`/`diff`/`show` รับเฉพาะชุดที่ใช้จริง
     - ถือว่า `--x[=v]` คือ prefix ของ option จริง และตรวจค่าหลัง `=` ด้วยกฎ path เดียวกับ argument อื่น
     - ใน env ของบอต (ข้อ 1) ตั้ง `GIT_CONFIG_COUNT=2`, `protocol.file.allow=never`, `protocol.ext.allow=never` เพื่อให้ remote แบบ `.`/path ไม่รันโปรแกรมตั้งแต่ระดับ git
   - **R-7:**
     - ตัดจุดท้ายชื่อ host ออก แล้วตรวจ IP ด้วย `net.isIP` คู่กับตารางช่วงที่ห้าม แทนการเทียบชื่อด้วย regex
       - IPv4: 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.168/16
       - IPv6: `::1`, fc00::/7, fe80::/10, IPv4-mapped
     - ระยะยาวเปลี่ยนเป็น allowlist `WebFetch(domain:…)` เพราะ hook มองไม่เห็น DNS rebinding หรือ redirect
   - **R-34:** ถ้ามี `files` แต่ไม่ใช่ array ให้ block
   - **เทสต์ (`guard-test.ts`):**
     - เพิ่มทุก vector ที่ probe ไว้ ซึ่งต้องได้ block: `--upload=`, `--upl=`, `--upload-p=`, ค่าแบบ `C:/DISCOR~1/...`, `100.64.0.1`, `100.127.255.254`, `localhost.`, `app.local.`, `files` เป็น string และเป็น object
     - กรณีขอบที่ต้องได้ allow: `100.63.255.255`
     - ย้ายกรณี #46 ไปรันใน `bot/repos/game` ให้ทดสอบ `GIT_FLAGS` จริง

3. **R-4 การเป็นผู้อนุมัติต้องได้รับความยินยอมชัดเจน**
   - **แก้ที่ server:**
     - `saveUser` ใช้ `dm = role==='owner' || body.dm===true`
     - `approvePairing` รับ `role` (ค่าเริ่มต้น `viewer`) และคืนค่า `role` กับ `approver:true`
     - ข้อความยืนยันสร้างจาก state จริง: `senderId`, `@username`, `permissionMode` และประโยค "จะได้ปุ่มอนุมัติเหมือน owner"
     - ถ้า `permissionMode ≠ dontAsk` ให้ใช้ confirm แบบ danger
   - **แก้ที่ UI:** `app.js:697` ตั้ง `dm:false` และ hint บอกให้เจ้าตัวแจ้งรหัสผ่านช่องทางอื่น
   - **เทสต์:**
     - local-api: `PUT users/:id {role:'dev'}` ที่ไม่มี `dm` ต้องไม่อยู่ใน `allowFrom`
     - approve ต้องคืน role ที่ตั้ง
     - unit test ของ `confirmText()`

4. **R-5 + R-15 การปิดหน้าต่างฟังต้องไม่ขึ้นกับว่าแอปยังรันอยู่**
   - **แก้:**
     - (ก) `POST /internal/shutdown` (local + key) ปิดทุกหน้าต่าง โดยเขียน `access.json` ก่อนแล้วจึง exit ส่วน `Stop-SettingsApp` และ `restart-check.ps1` เรียก endpoint นี้ก่อน แล้วค่อย `taskkill` ถ้าเกินเวลา
     - (ข) ตอนเริ่ม ให้ reconcile + expiry ทำงานก่อนอย่างอื่นใน try แยก ถ้าขั้นอื่นล้ม (migration หรือ config) ให้อยู่ต่อแบบ read-only พร้อม banner แทนการ exit
     - (ค) ใส่ `.catch` ให้ fire-and-forget ทุกจุด (`server.ts:737`)
     - (ง) อ่าน `listen.json` ผ่าน loader เดียวที่ใช้ `readCache` ทั้ง `store.ts:283` และ `migrations.ts:99` ถ้าอ่านไม่ได้ ห้ามอนุมานว่าเป็นโหมด `listen`
   - **เทสต์:**
     - staging พร้อม flag ที่เปิด `startListening` ด้วย discord stub: เปิดหน้าต่าง แล้ว `settings-stop` ต้องได้ `requireMention:true`
     - `listen.json` = `garbage` แล้วแอปต้องขึ้น
     - `migrations.test.ts`: `listen.json` เสียแล้วต้องไม่ throw

5. **R-11 body เสียต้องไม่กลายเป็นการรีเซ็ต**
   - **แก้:** parse ครั้งเดียวใน middleware ถ้า JSON ผิดหรือถูกตัดกลางทางให้ตอบ 400 ก่อนถึง handler ส่วน route เดิมให้ใช้ zod schema ต่อ route ที่มี field บังคับครบ (ตัด `?? default` ของ field บังคับ) ซึ่ง S2 จะยุบ route เดิมเหล่านี้ทิ้งในภายหลัง
   - **เทสต์ (`http-test`):**
     - `PUT /api/hooks` และ `/api/permissions` ด้วย body `{` ต้องได้ 400 และ `bot/.claude/settings.json` ต้องเหมือนเดิมทุก byte
     - body `{}` ต้องได้ 400
     - `PUT /api/oauth {}` ต้องไม่ลบ `oauthBaseUrl`

6. **R-25 Hono 4.13.16**
   - **แก้:**
     - อ่าน advisory และ release notes ของ honojs/hono เองก่อน แล้ว pin `4.13.16` ด้วย `bun install --exact` พร้อมอัปเดต lock (เป็นข้อยกเว้น security ของกฎ 14 วัน)
     - แก้กฎ dependency: ต้องอ่านหน้า Security advisories ของ repo ต้นทางด้วย เพราะ OSV ช้ากว่า
   - **เทสต์:** `http-test` ยิง `GET /api/state%0A` และ `/api%0A/state` ต้องได้ 401/404 ที่มี security header และผ่านการตรวจ Host (บน 4.13.13 จะได้ 404 ไม่มี header)

7. **R-6 ประกาศทาง DM ห้ามมี token**
   - **แก้:**
     - ใช้ pure function `noticeText(kind, {funnelUrl, tunnelUrl})`
       - Funnel พร้อม: ส่ง `https://<ts.net>/` ไม่มี token พร้อมข้อความ "กด เข้าสู่ระบบด้วย Discord"
       - มีแค่ Cloudflare: ส่ง `<tunnel>/` ไม่มี token แล้วให้หน้าเว็บขอลิงก์เองผ่าน `/auth/dm`
       - ไม่มีทั้งคู่: ไม่ส่งลิงก์
     - ลิงก์ token ที่ยังเหลืออยู่ (`/auth/dm`) ผูกกับ browser ที่ขอ (nonce cookie) ทำให้คัดลอกไปใช้ที่อื่นไม่ได้ `SECRET_TEXT` จึงเหลือเป็นแค่ defense-in-depth
     - แก้ comment หัวไฟล์ `server.ts:1-3`
   - **เทสต์:** unit test ของ `noticeText` ทุกกรณีต้องไม่มี `t=`, ใน staging SAFE ให้ log host ของลิงก์ และลิงก์จาก `/auth/dm` ที่ใช้จาก browser อื่นต้องได้ 410

8. **R-21 ใส่ path เต็มของ PowerShell** (แก้คู่กับ R-1 เพราะ owner อาจล็อก ACL ไม่ทันที)
   - **แก้:** ทุก `.cmd` ใช้ `"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"` และ `Set-Autostart` ใช้ `Join-Path $PSHOME 'powershell.exe'`
   - **เทสต์:** ใน `staging-test` grep ว่าไม่มีบรรทัดใดใน `.cmd` ขึ้นต้นด้วย `powershell` แบบไม่มี path

### กลุ่ม 2: รวมเข้าเฟสของ rework (ADR-002)

- **งาน auth/HTTP แยก (ไม่มีเฟสใน ADR, แนะนำให้ทำต่อจาก S1 ก่อน S2)**
  - **R-10:**
    - **แก้:** เปลี่ยน OAuth transaction เป็น stateless คือใส่ `{state, verifier, exp}` ใน `oauth_tx` ที่ seal ด้วย AES-GCM (key อยู่ใน `.local/`) แล้วลบ `pending`/`MAX_PENDING` ทิ้ง
    - **เทสต์:** start 220 ครั้งจาก 11 XFF แล้วครั้งที่ 221 จาก IP ใหม่ต้องได้ 302 ไป Discord
  - **R-30:**
    - **แก้:** ใช้ key ต่อ IPv6 /64, map แบบ LRU และ XFF ที่ผิดตอบ 400
    - **เทสต์:** unit test ของ key function
  - **R-29:**
    - **แก้:** แยก listener ของ cloudflared ออกมา, ให้ 7878 รับเฉพาะ `LOCAL_HOSTS` โดยไม่มี forwarded header, listen `[::1]` ด้วย และเก็บ `door` ไว้ใน session
  - **R-32:** ตรวจ `Sec-Fetch-Site` ของ `/api/*` และ `/auth/*`
  - **R-33:** แยก `notify.key`
  - **เทสต์ของ R-29/R-32/R-33:** เพิ่มใน `http-test`/`funnel-test` ตามที่ A เขียนไว้
  - **R-26:**
    - **แก้:** ใช้ `customFetch` ของ oauth4webapi ที่ throw เมื่ออยู่ใน SAFE
    - **เทสต์:** ต้องเห็นเหตุผลเฉพาะ (state/iss) ใน `staging.err` และเพิ่มกรณีไม่มี `iss`, `error=access_denied`, tx หมดอายุ, rate limit
  - **R-58:**
    - **แก้:** ทุกชุดเทสต์ PS จบด้วย `if ($fails) { exit 1 }` และกรณีที่ต้องใช้ token จริงให้เป็น SKIP

- **S2 (UI จาก schema)**
  - **R-12:**
    - **แก้:** ยุบ route เดิมให้ผ่าน `riskGate` (`gate:true`) แทน `gate:false`, ตัดสินเรื่อง "จะหลุดไหม" ที่ server จุดเดียว (`!ctx.local && !ctx.viaPublic` สำหรับ Cloudflare และเทียบ origin สำหรับ Funnel) และให้การ์ด Funnel เป็นเจ้าของ `oauthBaseUrl`
    - **เทสต์:** ใน public-listener ยิง `PUT oauth {baseUrl:''}` โดยไม่ยืนยันต้องได้ 409/428
  - **R-14:**
    - **แก้:** ใช้ไวยากรณ์ที่จำกัดใน `schema/triggers.ts`: รับเฉพาะ literal, `|`, `^ $ \b \s` และ `?` ตัวเดียว ส่วน regex เต็มรูปแบบใช้ได้เฉพาะบนคอมนี้ วัดอัตราการจับกับ corpus ไทย/อังกฤษ (ปฏิเสธเมื่อเกินราว 5%) และ `applyTriggers` ใช้ validator ตัวเดียวกัน โดยข้ามค่าที่ไม่ผ่านพร้อมแสดง banner
    - **เทสต์:** table test (`..` ต้องถูกปฏิเสธ, `Claude` ต้องผ่าน) และวัดเวลาใน child process ที่เพดาน 2 วินาที
  - **R-22, R-23, R-24:**
    - **แก้:** ข้อความตามตาราง "UI text corrections" ใน `D-frontend.md` (รวม `schema/triggers.ts:25`), เพิ่ม flag `planned` ใน `COMMANDS` และให้ server คำนวณคำเตือนกฎกว้าง (ดูทั้ง allow และ ask, จับ interpreter และ package manager)
    - **เทสต์:** snapshot ของข้อความ และ table test ของกฎ
  - **R-44:**
    - **แก้:** ลบ flag ฝั่ง client ทิ้ง ใช้ `S.needsRestart` อย่างเดียว ส่วน hash ของไฟล์ทำใน S3
  - **R-45 ถึง R-53:**
    - **แก้:**
      - route ตอบสิ่งที่เกิดขึ้นจริง (`{rotated, willNotify, posted}`)
      - ใช้ `notifyEffective` จาก server
      - เปรียบเทียบ rank ของค่าใช้จ่าย
      - map error
      - เพิ่ม `stateVersion` ใน poll
      - แก้ CSS/a11y ตาม D
      - แสดงสถานะ workspace ที่ไม่ถูกต้องเป็น danger

- **S3 (projector + guard `--policy` fail closed)**
  - **R-8:**
    - **แก้:** กลับด้านเป็น allowlist ของเครื่องมือ: SAFE, path-checked และ shell-checked ส่วนที่เหลือ block และต้องเสร็จก่อนเพิ่ม MCP ใดๆ (Blender ใน W2)
    - **เทสต์:** `tool_name:"Zzz"` ที่มี `destination` ต้องได้ block
  - **R-35:**
    - **แก้:** projector เขียน `onFailure:"block"` และ `disableAllHooks:false` (ยืนยันก่อนว่า 2.1.302 โหลด key นี้ได้)
    - **เทสต์:** golden file ของ `settings.json`
  - **R-36:**
    - **แก้:** ตรวจว่า tool call ของ subagent โดน hook ด้วยหรือไม่ ตอนรีสตาร์ตของ S3 ซึ่งต้องถาม owner ก่อน ถ้าไม่โดน ให้เอา `Task`/`Agent` ออกจาก SAFE
  - **R-17:**
    - **แก้:**
      - `writeJson` ทำ write → `fsync` → rename
      - `updateAccess(mutator)` อ่านใหม่และ apply ใหม่ทุกครั้งที่ลอง
      - ใช้ `reconcile()` ตัวเดียวทุก 30 วินาทีและหลังทุก mutation
      - เก็บ `.bak` ล่าสุดที่ดีไว้
      - ตรวจหา `access.json.corrupt-*`
    - **เทสต์:** ใส่ garbage ใน access.json แล้วต้องเห็น banner และ restore ได้
  - **R-59:**
    - **แก้:** guard-test ใช้ fixture tree และเหลือ smoke กับไฟล์จริง 1 กรณี

- **W1 (workspace storage/API)**
  - **R-9:**
    - **แก้:** ใช้ path validator ตัวเดียว (ยอมรับเฉพาะ `bot`, `bot/<seg>` หรือใต้ `workspacesRoot`) อ่าน `tests/workspace-vectors.json` ร่วมกันทั้ง guard, `store.ts`, ps1 และ `Profile.home`
    - **เทสต์:** vector `settings-app`, `settings-app/hooks`, `.git`, `docs`, `tests`, `logs`, `bot/../x`, `bot.` และ `''` ต้องถูกปฏิเสธทั้ง 3 ภาษา
  - **R-53:** แก้คู่กับหน้า Workspaces ใหม่

- **W2 (botctl)**
  - **R-13, R-18, R-19, R-20, R-37 ถึง R-39, R-42, R-43:**
    - **แก้:**
      - ทุก action ต้องตรวจสถานะจริงหลังทำ ทั้ง kill (poll `Get-BotProcesses`) และ Funnel (`public`/`ours`/`url === oauthBase()`) ถ้าไม่ตรงตอบ 502/409 พร้อมค่าจริง
      - 443 นับเป็น "ของเรา" ก็ต่อเมื่อมีแค่ handler `/` และไม่มี TCPForward
      - บันทึกตัวตนตอน launch (`{pid, creationDate, exe}` ใน `.local/bot.json` และใน `settings.pid`)
      - `stop` และ `state` ต้องทำงานได้โดยไม่ต้องใช้ config
      - ใช้ helper `Invoke-Native` (มี timeout, ฆ่าทั้ง tree, แยก stream) แทน `2>$null` ใต้ `Stop`
      - ตรวจค่าก่อนเกิดผลข้างเคียง (`\z`)
      - tunnel เป็น single-flight พร้อม generation counter
      - install ทำผ่านคำสั่ง `deps` แบบ explicit (มี mutex และ audit) ส่วน `boot` แค่ปฏิเสธพร้อม log
    - **เทสต์:**
      - `tests\switch-test.ps1` แบบ dry-run
      - sample ของ `funnel status --json` (ของเรา, ของคนอื่น, `/` + `/x`, TCPForward)
      - process ปลอมสำหรับ stop เมื่อ config เสีย
      - staging ต้องรอด `settings-stop`
      - stub ที่ sleep 120 วินาทีโดนฆ่าทั้ง tree

- **C2 (เพดานโหมดฟัง)**
  - **R-16:**
    - **แก้:** สร้าง `SLASH_PATTERN`/`BANG_PATTERN` จากรายการคำสั่งเดียวกับ `ACTIVE_CMD`/`QUIET_CMD` (ใช้ negative lookahead), ให้ poller target ครอบห้องที่มีหน้าต่างเปิดอยู่ และแก้ simulator ให้คืนผลทั้ง 2 ฝั่ง
    - **เทสต์:** pattern ต้องไม่จับ `/active 30`, `!quiet`, `/เงียบ` แต่ยังจับ `/help`
  - **R-55, R-56:** อ่าน `windows[id]` ใหม่ในทุกรอบ, poll เฉพาะตอนบอตรันอยู่ และตอบ "บอตปิดอยู่" ถ้าไม่ได้รัน

- **H (hardening)**
  - **R-27:** projector เขียน `"env": {"DISABLE_AUTOUPDATER": "1"}` ลง `bot/.claude/settings.json` แอปแสดง `installed_plugins.json` `gitCommitSha` และเตือนเมื่อไม่ใช่ `a7ba5b93…`
  - **R-1 (ส่วนโค้ด):** `tests\acl-check.ps1` ล้มถ้า SID อื่นนอกจาก owner/SYSTEM/Administrators มีสิทธิ์เขียน และ `boot`/`start`/`autostart-on` ปฏิเสธเมื่อเจอ
  - **R-40:** สร้างไฟล์ลับพร้อม ACL สุดท้ายในขั้นเดียว
  - **R-41:** เปลี่ยนเป็น one-time code (`/auth/key-link`) และตรวจว่าเจ้าของพอร์ตคือ bun ของเรา
  - **R-60:** ครอบด้วย try/finally และเอา autostart ออกจาก `-Production`
  - **R-63:** CI ฟรีตาม F-14 (ต้องให้ owner อนุมัติ)

### กลุ่ม 3: owner ต้องทำหรืออนุมัติเอง (ไม่มีข้อไหนที่ Claude ควรทำแทน)

1. **R-1 ล็อก ACL ของ repo (ทำก่อนเปิดบอตครั้งถัดไป)** รันเองใน terminal ของตัวเอง
   - หา SID: `whoami /user`
   - ล็อก repo:
     ```
     icacls "C:\Discord Project" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*<SID ของ potat>:(OI)(CI)F"
     ```
   - ตรวจผลด้วย `icacls "C:\Discord Project\discord-bot.ps1"` ต้องไม่มี `Users` หรือ `Authenticated Users` เหลืออยู่ ทางเลือกอื่นคือย้าย repo ไปไว้ใต้ `%USERPROFILE%`
   - ทำแบบเดียวกันกับ `%USERPROFILE%\.claude\channels\discord` (ตอนนี้ `CodexSandboxUsers` อ่านได้)
   - ตัดสินใจด้วยว่าบัญชี `CodexSandbox*` ต้องเข้าถึงอะไรบ้าง
2. **ตรวจการเปลี่ยน owner** ตามที่ E สังเกต: ตอนนี้ owner คือ `300861432600330240` + `421631328803356672` (ANKIDUN) ส่วน `667670291333382145` หายไป และ model เป็น `opus`
   - ให้ owner อ่าน `logs/admin-2026-11.jsonl` เองเพื่อยืนยันว่าเป็นการกดของตัวเอง
   - ถ้าใช่ ANKIDUN จะได้ DM ลิงก์และ login ผ่าน Funnel ได้
   - **(หมายเหตุ session หลัก:** admin log ยืนยันแล้วว่าเป็นการกดของบัญชี owner `300861432600330240` เอง และ `667670291333382145` เป็นบัญชีทดสอบที่ owner ลบเอง)
3. **บัญชีและเครื่อง**
   - เปิด 2FA ของบัญชี Discord ของ owner ทุกคน (Funnel login อาศัย Discord) และของบัญชี Tailscale
   - ลบเครื่อง `aperture` ออกจาก tailnet ถ้าไม่ใช้ (ข้อนี้มาจากผู้สั่งงาน ไม่ได้อยู่ในรายงาน 6 ฉบับ) เครื่องใน tailnet คือเป้าของ R-7
4. **เพดาน extra usage = 0** ที่ claude.ai → Settings → Usage (GAPS เปิดค้างอยู่) และตรวจว่าไม่มี `ANTHROPIC_API_KEY` ใน User/Machine env เพราะเพดานนี้ไม่ครอบคลุมการคิดเงินผ่าน API key (R-2)
5. **อัปเดตเครื่องมือ**
   - **R-28:** `winget upgrade Git.Git` ไปเป็น 2.56.0.windows.4 แล้วรัน `bun tests/guard-test.ts` กับ `git --version`
   - **R-61:** ตัดสินใจเรื่อง Claude Code (2.1.302 → stable)
6. **อนุมัติการออกแบบ**
   - **R-5:** ตัว supervisor (Task Scheduler restart-on-failure) และนโยบาย "บอตหยุดเมื่อแอปหายไปนาน"
   - **R-27:** ปิด auto-update ของ marketplace (`/plugin` → Marketplaces) หรืออนุมัติ `DISABLE_AUTOUPDATER`
   - **R-67:** ต้องการ step-up (login ใหม่ภายใน 10 นาที) ก่อนเปลี่ยนประตูหรือ credential จากระยะไกลหรือไม่
   - **R-63:** เปิด CI โดยตั้ง budget = $0
7. **ยืนยันบนบอตจริง (ต้องรีสตาร์ต ซึ่งจะส่ง DM):** R-36 (hook ของ subagent) และ R-35 (`onFailure`) ทำตอน S3 และต้องถามก่อน

### กลุ่ม 4: ภายหลังหรือรับความเสี่ยงได้

- **R-31:** ตอบก่อนแล้วค่อยส่ง DM แบบ `void` (ลำดับความสำคัญต่ำเพราะ Funnel ปิด `/auth/dm` อยู่แล้ว)
- **R-64, R-65, R-66:**
  - revoke session ของคนที่ไม่ใช่ owner ตอนเริ่มแอปและหลังเขียน owners
  - ใช้ `__Host-sid` บน https และปิด session เดิมเมื่อ login ใหม่
  - ตอบ 503 แบบทั่วไปเมื่อไม่มี session
- **R-57:** บันทึกจำนวน advisory ของ plugin ต่อเวอร์ชันใน `VERSIONS.md` (ห้าม fork plugin)
- **R-61, R-62:**
  - เพิ่มตาราง toolchain ใน `VERSIONS.md`
  - สร้าง lock ของ Graphify ใหม่ด้วย `--generate-hashes` แบบไม่มี BOM
  - อัปเดต Python ตอน rebuild venv ครั้งถัดไป
- **R-68, R-69:**
  - ตรวจ snowflake
  - ใช้ `-Encoding UTF8`
  - `boot` ใช้ `Start-Transcript`
  - เอา inline style ออก และเพิ่ม `object-src 'none'`
- **R-54:** ปิดแล้ว (คง `Object.hasOwn` ไว้, http-test มีกรณีนี้แล้ว)

## ตรวจแล้วปลอดภัย (รวมจากทุกรายงาน + การยืนยันรอบนี้)

- **HTTP/auth:**
  - listener ทั้งสองผูกกับ `127.0.0.1`
  - ตรวจ Host ก่อนสร้าง ctx (path ที่ปกติ)
  - ไม่มี open redirect และไม่มี path traversal ในไฟล์ static
  - CSRF ใช้ `X-Requested-With` + Origin allowlist
  - `checkKey` เป็น timing-safe
  - session 256-bit เก็บเป็น SHA-256 มี idle/absolute expiry และออก token ใหม่ทุกครั้งที่ login
  - ประตู Funnel ปิด POST `/auth/*` ทุกตัวยกเว้น logout ส่วน `/internal/notify` ต้องเป็น local
  - CSP: `script-src 'self'`, `frame-ancestors 'none'`, `base-uri 'none'`
- **OAuth (oauth4webapi 3.8.8):**
  - PKCE S256 และ state 32 byte
  - `iss` ต้องมีและตรงทุกตัวอักษร (กัน mix-up ตาม RFC 9207)
  - tx ใช้ครั้งเดียวมี TTL และ metadata ถูก pin
  - scope `identify` และ revoke access token
- **guard:**
  - IP loopback ในรูปฐานสิบ/ฐานสิบหก/ฐานแปด/แบบย่อถูกบล็อก (WHATWG `URL` แปลงให้เป็นรูปปกติ) รวมถึง `[::1]`, `0.0.0.0`, `127.0.0.1.`
  - shell ห้าม quote, operator และตัวแปร
  - git ห้าม option ก่อน subcommand, ห้าม `rev:path`, ห้ามการสะกดเต็มของ flag อันตราย
  - gh ห้าม `--repo`/`-R`/`--web`
  - path ห้าม 8.3, จุดท้าย, UNC, ADS และ glob ที่ปีนออก
  - fail closed เมื่อ input ผิด, exception หรือ workspace ผิด
- **ps1:**
  - argument ของบอตผ่านการตรวจทุกตัว ไม่มี `bypassPermissions`/`plan`
  - token รับแบบ `-AsSecureString`, ไม่ถูกพิมพ์ออกมา และ `.env` เป็นของ owner คนเดียว
  - `Save-Config` ใช้ `File.Replace`
  - ตัวตนของ tunnel ต้องตรงทั้ง pid และ command line
  - Funnel ไม่ไปแทน `/` ที่เป็นของคนอื่น
  - JSON contract ของ `state`/`funnel-status` ถูกต้อง
  - หลัง migrate เป็น v5 แล้ว PS 5.1 ยัง parse config ได้ (ตรวจรอบนี้)
- **UI:**
  - ไม่พบ XSS: ทุก sink ผ่าน `frag(html…)` และ `esc()` ครอบ `& < > " '`
  - action delegation เป็นค่าคงที่
  - token ถูกลบจาก URL ด้วย `replaceState` และ token ถูกใช้เฉพาะเมื่อมี POST
  - server ตรวจทุก field ซ้ำ
- **logic:**
  - model/effort/mode ถูกตรวจทั้งใน server และ ps1
  - `requireMention` คำนวณจากค่าอื่น ไม่อ่านกลับ
  - parse `/active` และกฎ `canControl` ถูกต้อง
  - notify มี rate limit
  - เลือกใช้ `readJson`/`readCache` ถูก (ยกเว้น R-15)
  - migration เป็น idempotent
- **ใหม่ใน HEAD (ตรวจรอบนี้):**
  - `PATCH /api/settings` ตรวจ body เข้ม
  - `riskGate`: critical ทำได้เฉพาะบนคอมนี้ ส่วน high ตอบ 428
  - `applyChanges` อ่านไฟล์ใหม่ก่อนเขียน
  - `settings()` ไม่ throw (ถอยไปใช้ cache หรือค่าเริ่มต้น) loop ของ listen จึงไม่ล้มเพราะ config
  - migration backup ไปที่ `.local/backups`
  - CORP/COOP มาจาก `secureHeaders()`
- **supply chain:**
  - oauth4webapi 3.8.8 และ zod 4.6.7 เป็นของทางการ ถูก pin, integrity ตรงกับ registry, มี provenance และ OSV สะอาด
  - Bun 1.4.4 เป็นรุ่นที่แก้ advisory ทั้ง 3 ตัวแล้ว
  - plugin 0.0.4 เป็นสำเนาทางการ (hash ตรงกับ `a7ba5b93…`)
  - venv ของ Graphify สะอาด 57/57
  - cloudflared รันด้วย `--no-autoupdate`
  - staging ถูกแยก (ไม่มี token, SAFE บล็อก non-GET)

## สิ่งที่ยังไม่ได้ยืนยัน

- **R-36:** hook ของ subagent ต้องใช้บอตจริงตรวจ
- **R-7:** WebFetch อัปเกรด http เป็น https หรือไม่ และ DNS rebinding/redirect
- **R-17:** ผลของไฟดับต่อไฟล์ที่ไม่ได้ fsync
- **R-19:** taskkill `/T` ฆ่าผิดตัวเมื่อ PID ถูกใช้ซ้ำหรือไม่
- **R-25:** ข้อความ advisory ของ Hono มาจาก F (ตรวจผ่านเครือข่ายเมื่อ 2026-11-04) ส่วนพฤติกรรมยืนยันซ้ำด้วย probe
- **R-27:** จังหวะ auto-update อ้างอิงจาก docs
- **R-29:** browser เลือก `[::1]` ก่อนหรือไม่
- **R-48:** ราคา Haiku ที่เกิน 100K อ้างอิงจาก D
- **สาเหตุที่ owner เปลี่ยน:** session หลักตรวจ admin log แล้ว (ดูกลุ่ม 3 ข้อ 2)
