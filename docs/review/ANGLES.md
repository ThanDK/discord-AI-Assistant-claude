# มุมมองที่ใช้ตรวจโค้ด (สำหรับรันซ้ำ)

รันผ่าน skill `code-review` (`max --max-findings all .`) หรือสั่ง subagent แยกตามมุมด้านล่าง
ทุกตัวต้อง **อ่านอย่างเดียว**: ห้ามแก้ไฟล์ ห้ามรันแอป ห้ามเรียกเครือข่าย และห้ามเปิด `.local/`, `logs/`, `~/.claude/channels/discord/.env`

## บริบทที่ส่งให้ทุกตัว

- **โปรเจกต์:**
  - แผงควบคุม + สคริปต์ของบอต Claude Code (plugin `discord@claude-plugins-official` v0.0.4) บน Windows 11
  - เข้าจาก internet ผ่าน Cloudflare Quick Tunnel
  - login ด้วยลิงก์ใช้ครั้งเดียวทาง DM
- **เป้าหมาย:** บั๊กน้อยที่สุด ช่องโหว่น้อยที่สุด และไม่มีทางที่ของฟรีจะกลายเป็นเสียเงิน (โควตา Claude, DM spam)
- **ปัญหาที่รู้แล้ว:**
  - ปุ่ม Allow ส่งถึงทุกคนใน `allowFrom`
  - `reply files` ไม่ถูกตรวจ
  - กฎ git ยอมให้ใช้ `--output` และ `--upload-pack`
  - ข้อความใน `app.js` บอกว่าปุ่มอนุมัติส่งถึง "DM owner" ซึ่งไม่ตรงความจริง
- **ผลลัพธ์ที่ต้องการ:** JSON array ไม่เกิน 8 ข้อ ข้อละ `{file, line, summary, failure_scenario, category}`

## มุมมอง

| มุม | ไฟล์ที่เน้น | หาอะไร |
|---|---|---|
| A1 line scan backend | `settings-app/server.ts`, `lib/*.ts`, `hooks/*.ts` | เงื่อนไขกลับด้าน, null, ลืม await, falsy-zero, race ตอนแก้ JSON, validation, unhandled rejection, path บน Windows |
| A2 line scan frontend | `public/app.js`, `index.html`, `app.css` | XSS, state หลัง reload, double submit, toggle ไม่ตรงกับค่าที่บันทึก, 401/409/429, ข้อความที่สัญญาเกินจริง |
| A3 line scan PowerShell | `discord-bot.ps1`, `*.cmd`, `tests/*.ps1` | กับดัก PS 5.1, ฆ่า process ผิดตัว, บอตซ้อนสองตัว, token รั่ว, quoting, เทสต์ที่แตะ production |
| B invariant auditor | ทั้งระบบ | ไล่ invariant ด้านความปลอดภัยทุกข้อแล้วหาทางเลี่ยง (route ข้าม owner check, SAFE รั่ว, รูปแบบ tool ที่ guard ไม่ครอบ) |
| C cross-file contracts | `app.js`↔`server.ts`, `server`↔`ps1`, `store`↔plugin `access.json`, hooks↔server, `tunnel.ts`↔`ps1` | ชื่อ field ไม่ตรง, รูป JSON, write ไม่ atomic ขณะ plugin อ่าน |
| D language pitfalls | ทั้งระบบ | JS/TS/PS 5.1/browser pitfalls, Map โตไม่จำกัด, BOM, compare secret แบบ timing |
| E wrappers | `script.ts`, `discord.ts`, `store.ts` read/write, `auth.ts`, `listen.ts`, `tunnel.ts`, `html```, `notify.ts` | wrapper ส่งต่อผิด, ไม่ส่ง error ต่อ, timeout ไม่ฆ่า process |
| Reuse | ทั้งระบบ | โค้ดซ้ำ (อ่าน token 4 ที่, sendDM หลายชุด, helper ของเทสต์) และสิ่งที่ Bun หรือไลบรารีมีให้แล้ว |
| Simplification | ทั้งระบบ | แหล่งความจริงซ้ำซ้อน (owners อยู่ 3 ที่), dead code |
| Efficiency + cost | ทั้งระบบ + plugin | อะไรทำให้กินโควตา Claude เกินจำเป็น, polling, sync I/O ต่อ request |
| Altitude | ทั้งระบบ | แก้ที่ปลายเหตุ (guard แบบหา substring, เช็ก UA, ตรวจ CF header) แทนกลไกสำเร็จรูป |
| Conventions | `CLAUDE.md` ที่เกี่ยวข้อง | ละเมิดกฎใน `CLAUDE.md` แบบอ้างข้อความได้ตรงตัว |

## หลังได้ผล

1. ตัดข้อที่ซ้ำกัน
2. verify ข้อละ 1 ตัวตรวจ: ผลเป็น CONFIRMED / PLAUSIBLE / REFUTED
3. sweep: ให้ตัวตรวจใหม่หาข้อที่ยังไม่อยู่ในรายการ
4. รายงานด้วย `ReportFindings` ไม่เกิน 32 ข้อ
