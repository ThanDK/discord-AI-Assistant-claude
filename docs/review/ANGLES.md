# มุมมองที่ใช้ตรวจโค้ด (สำหรับรันซ้ำ)

ใช้ครั้งเดียวต่อเวอร์ชันตอน audit ก่อน release (ROADMAP 1.6) ผ่าน skill `pre-release-audit` เท่านั้น: `/code-review high --max-findings all .` + workflow `pre-release-audit` ที่รวม 12 มุมด้านล่างเหลือ 4 lens (finder 4 + verifier 4 = 8 agent) · ระหว่างทำ feature ไม่รัน review หลาย agent: เขียนเทสต์ของ feature แล้วรันชุดอัตโนมัติเดิมครั้งเดียวก่อน commit/deploy · ห้ามใช้ระดับ `max` เอง · `/code-review ultra` owner สั่งเอง (กฎ owner 2026-11-04)
ทุกตัวต้อง **อ่านอย่างเดียว**: ห้ามแก้ไฟล์ ห้ามรันแอป ห้ามเรียกเครือข่าย และห้ามเปิด `.local/`, `logs/`, `~/.claude/channels/discord/.env`

## บริบทที่ส่งให้ทุกตัว

- **โปรเจกต์:**
  - แผงควบคุม + สคริปต์ของบอต Claude Code (plugin `discord@claude-plugins-official` v0.0.4) บน Windows 11
  - เข้าจาก internet ผ่าน Tailscale Funnel (listener แยก 7879) ด้วย Login with Discord (OAuth2 + PKCE) เท่านั้น · Cloudflare Quick Tunnel ปิดอยู่ (`remoteAccess: false`)
  - บนคอมนี้ใช้ key หรือลิงก์ใช้ครั้งเดียวทาง DM ได้
- **เป้าหมาย:** บั๊กน้อยที่สุด ช่องโหว่น้อยที่สุด และไม่มีทางที่ของฟรีจะกลายเป็นเสียเงิน (โควตา Claude, DM spam)
- **ปัญหาที่รู้แล้ว:**
  - ปุ่ม Allow ส่งถึงทุกคนใน `allowFrom` (plugin #6535, ลดผลด้วย R-4)
  - ข้อที่ยกไปอยู่ใน REPORT ล่าสุด (`docs/review/v0.5-audit/`, `docs/review/v0.5-delta/`) และ `docs/GAPS.md`
  - ข้อเดิมที่เคยอยู่ตรงนี้แก้แล้ว: `reply files` ถูกตรวจ (R-34), option ของ git เป็น allowlist และ `--output`/`--upload-pack` ถูกปฏิเสธ (v0.4.0, R-3), ข้อความปุ่มอนุมัติ (v0.4.0)
- **ผลลัพธ์ที่ต้องการ:** JSON array ไม่เกิน 8 ข้อ ข้อละ `{file, line, summary, failure_scenario, category}`

## มุมมอง

| มุม | ไฟล์ที่เน้น | หาอะไร |
|---|---|---|
| A1 line scan backend | `settings-app/server.ts`, `lib/*.ts`, `lib/settings/**`, `hooks/*.ts` | เงื่อนไขกลับด้าน, null, ลืม await, falsy-zero, race ตอนแก้ JSON, validation, unhandled rejection, path บน Windows |
| A2 line scan frontend | `public/js/**` (ES modules ตั้งแต่ S2, `app.js` เหลือแค่ entry), `index.html`, `app.css` | XSS, state หลัง reload, double submit, toggle ไม่ตรงกับค่าที่บันทึก, 401/409/429, ข้อความที่สัญญาเกินจริง |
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
2. verify เป็นชุด: ตัวตรวจ 1 ตัวต่อ lens (ไม่ใช่ 1 ตัวต่อข้อ) ผลเป็น CONFIRMED / PLAUSIBLE / REFUTED
3. ไม่มี sweep รอบเพิ่ม: ห้ามเพิ่ม lens หรือ agent นอก preset โดยไม่ถาม owner
4. เขียนรายงานที่ `docs/review/<version>-audit/REPORT.md` ตามขั้นตอนใน skill `pre-release-audit`
