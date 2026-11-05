# Claude tooling: inventory and shortlist (2026-11-05)

ยังไม่ได้ติดตั้งหรือตั้งค่าอะไร ไฟล์นี้เป็นผลตรวจและข้อเสนอเท่านั้น
owner แจ้ง 2026-11-05 ว่า HANDOFF/ROADMAP ไม่ใช่สถานะล่าสุด จึงไม่ใช้เป็นหลักฐานในไฟล์นี้

## ของที่มีในเครื่อง (ตรวจจริง)

| รายการ | ผล |
|---|---|
| Claude Code | 2.1.302 (npm latest = 2.1.318) |
| มีใน PATH | git 2.55.0.5, node 26.13.0, bun 1.4.4, python 3.12.10, winget, VS Code, tailscale, cloudflared |
| ไม่มีใน PATH | gh, rg, jq, fd, ast-grep, uv, ccusage, typescript-language-server |
| Graphify | graphifyy 0.9.93 ใน `%USERPROFILE%\.venvs\graphify` ไม่อยู่ใน PATH · กราฟอยู่เฉพาะ checkout หลัก (build 2026-11-04 13:52) worktree ไม่มี |
| hook ของ Claude ระดับผู้ใช้/โปรเจกต์ (root) | ไม่มี · มีแค่ `bot/.claude/settings.json` ของบอต |
| Git hook | `.githooks/pre-push` |
| Skill โปรเจกต์ | coordinator-working-style, pre-release-audit, project-handoff |
| Plugin ที่ติดตั้ง | discord (scope project ที่ `bot/`) เท่านั้น + plugin ที่ sync จาก claude.ai |
| MCP | Claude Docs, Gmail, Mintlify เชื่อมต่อแล้ว · ที่เหลือรอ auth ทั้งหมด (Slack, Notion, Linear, Atlassian, monday, ClickUp, Datadog, Mintlify Admin) |

ขนาดเอกสารเริ่ม session: `docs/HANDOFF.md` 76,354 ไบต์ (ราว 30,500 token ตามที่ Read รายงาน)

## ข้อเท็จจริงจากเอกสารทางการ

- SessionStart เพิ่ม plain stdout หรือ `hookSpecificOutput.additionalContext` เข้า context · matcher: `startup`, `resume`, `clear`, `compact`, `fork` · เพดาน 10,000 ตัวอักษร เกินแล้วเหลือ preview 2,000 ตัวอักษร (hooks)
- `.claude/settings.json` อ่านจาก primary working directory เท่านั้น ดังนั้นบอตที่เริ่มจาก `bot/` ไม่โหลดไฟล์ที่ root (settings)
- `settings.local.json` ที่ย้ายไป root ของ repo เมื่อเริ่มจากโฟลเดอร์ย่อย **ไม่เกิดบน Windows** (settings)
- MCP tool search เปิดเป็นค่าเริ่มต้น ควบคุมด้วย `ENABLE_TOOL_SEARCH` (mcp)
- เอกสาร costs แนะนำ: ใช้ CLI (`gh`) แทน MCP เมื่อได้, code intelligence plugin สำหรับภาษาที่มี type, hook กรอง output, ย้าย workflow จาก CLAUDE.md ไป skill
- `claude plugin install --scope project` เขียน `enabledPlugins` ลง `.claude/settings.json` · commit แล้วเปิดให้เพื่อนร่วมทีม แต่ไม่ได้ดาวน์โหลดให้ (discover-plugins)
- `graphify claude install` เขียน CLAUDE.md + PreToolUse hook (จาก `graphify --help`): **ห้ามรันที่ root**

## หลักฐานการใช้งาน (ดึงตรงจากต้นทาง 2026-11-05)

ยอด official = `unique_installs` จาก branch `stats` ของ `anthropics/claude-plugins-official` เป็นยอดสะสม ไม่ใช่ผู้ใช้ที่ active และไฟล์ไม่ระบุวันที่

| เครื่องมือ | official (อันดับ/324) | GitHub stars | ดาวน์โหลด/เดือน | ผล OSV | เวอร์ชันล่าสุดที่อายุ ≥14 วัน |
|---|---|---|---|---|---|
| Graphify (`graphifyy`) | - | 142,432 | PyPI 1,630,115 | 1 MODERATE แก้แล้วใน 0.9.70 | 0.9.93 (ที่ใช้อยู่) |
| typescript-lsp | #13 · 231,259 | - | server 7,102,370 | 0 | server 6.0.2 |
| context7 | #4 · 442,818 | 64,201 | 2,841,131 | 0 | plugin ต่อ hosted remote |
| gh | - | 46,873 | - | ไม่ได้ตรวจ | winget 2.103.3 (ยังไม่ตรวจวันออก) |
| ccusage | - | 19,331 | 894,401 | 0 | 20.0.40 |
| ast-grep | - | 16,446 | 8,014,260 | 0 | 0.51.0 |
| superpowers | #2 · 1,137,172 | 312,432 | - | ไม่ได้ตรวจ | - |
| playwright | #7 · 361,001 | 39,184 | 27,086,757 | 1 HIGH แก้แล้วใน 0.0.40 | 0.0.83 |
| github MCP | #8 · 346,390 | 34,231 | - | ไม่ได้ตรวจ | - |
| claude-mem | - | 112,823 | 94,255 | 1 LOW แก้แล้วใน 12.0.0 | - |
| serena-agent | - | 31,098 | PyPI 147,731 | 1 HIGH แก้แล้วใน 1.5.2 (2 รายการ id ของเรื่องเดียวกัน) | - |

ช่อง "ไม่ได้ตรวจ" = ยังไม่ได้ query OSV ต้องตรวจก่อนติดตั้ง

## ข้อเสนอ

ทำ: SessionStart hook · ผูก Graphify กับ hook · gh · typescript-lsp + server 6.0.2 · ccusage 20.0.40 · context7 (ตรวจเงื่อนไขฟรีก่อน)
เลื่อน: ast-grep (ทำเมื่อ LSP ไม่พอ)
ไม่ทำตอนนี้: superpowers (เน้น subagent ขัดกับงบ token), claude-mem และ remember (ซ้ำ auto memory, เสี่ยงเก็บ output ลับ), serena (ซ้ำ LSP), playwright (มี browser ในแอปแล้ว), github MCP (ใช้ gh)

## เครื่องมือด้านโค้ด (2026-11-05)

สภาพ repo: `.ts` 48, `.js` 24, `.ps1` 15 ไฟล์ · ไม่พบ config ของ linter/formatter หรือ tsconfig (ค้นลึก 2 ชั้นจาก root) · grep `scripts/ci/checks.ps1` ไม่พบ tsc, linter หรือ PSScriptAnalyzer · PSScriptAnalyzer ไม่ได้ติดตั้ง

| เครื่องมือ | ดาวน์โหลด | GitHub stars | OSV | เวอร์ชันล่าสุดที่อายุ ≥14 วัน |
|---|---|---|---|---|
| eslint | npm 629,846,729/เดือน | 27,604 | 0 | 10.13.0 |
| typescript-eslint | npm 354,388,623/เดือน | ไม่ได้ข้อมูล | 0 | 8.72.0 |
| prettier | npm 551,789,140/เดือน | 52,402 | 0 | 3.9.10 |
| oxlint | npm 119,164,856/เดือน | 23,323 (repo oxc) | 0 | 1.89.0 |
| @biomejs/biome | npm 75,209,666/เดือน | 26,050 | 0 | 2.6.2 |
| knip | npm 79,381,113/เดือน | 12,603 | 0 | 6.42.1 |
| dependency-cruiser | npm 23,203,409/เดือน | ไม่ได้ข้อมูล | 0 | 18.7.0 |
| semgrep | PyPI 17,837,688/เดือน | ไม่ได้ข้อมูล | 0 | ไม่ได้ตรวจ |
| @stryker-mutator/core | npm 16,003,134/เดือน | ไม่ได้ข้อมูล | 0 | 10.0.0 |
| jscpd | npm 14,115,214/เดือน | 6,499 | 0 | 5.4.2 |
| PSScriptAnalyzer | PowerShell Gallery 13,672,377 สะสม | ไม่ได้ข้อมูล | ไม่ได้ตรวจ | ไม่ได้ตรวจ (ล่าสุด 1.25.0) |
| @colbymchenry/codegraph | npm 503,343/เดือน | 76,578 | 0 | 1.6.2 |
| @zilliz/claude-context-mcp | npm 2,307/เดือน | 12,669 | 0 | 0.1.15 |

"ไม่ได้ข้อมูล" = ชน rate limit ของ GitHub API แบบไม่ login · ยอด npm รวม CI และบอต จึงไม่เท่ากับจำนวนคน

เสนอ: typescript-lsp + tsconfig, Biome, PSScriptAnalyzer, knip · ไว้ทีหลัง: jscpd, dependency-cruiser, semgrep, Stryker · ไม่ใช้: codegraph (ซ้ำ Graphify), claude-context (ยอดใช้ต่ำ), repomix

## การวัด token (ccusage 20.0.40 `--offline`, 2026-11-05)

| วัน | total | cache read | output |
|---|---|---|---|
| 2026-10-29 | 1,405,040 | 86.5% | 2.2% |
| 2026-10-30 | 39,924,505 | 97.5% | 0.8% |
| 2026-11-03 | 39,239,658 | 98.5% | 0.5% |
| 2026-11-04 | 111,720 | 63.9% | 0.5% |
| 2026-11-05 | 3,865,330 | 86.3% | 2.2% |

- ยอดเป็นของทั้งเครื่อง แยกโปรเจกต์ไม่ได้: `ccusage session --json` อ่านไม่ได้ และ `~/.claude/projects/C--Discord-Project` ไม่มี transcript เหลือ ประวัติของโปรเจกต์นี้จึงวัดย้อนหลังไม่ได้
- session นี้: context สูงสุด 291,912 token · agent อ่านเอกสาร 5 หน้าใช้ 114,070 token ส่วน `curl` ไฟล์ `.md` แล้ว grep ส่งกลับแค่บรรทัดที่ตรง
- `docs/HANDOFF.md` ถูก Read จำกัดไว้ 25,000 token จากทั้งหมด 30,531 token

เครื่องมือที่ติดตั้งแล้ว (นอก repo): `%USERPROFILE%\.venvs\node-tools` (มี lockfile, `--ignore-scripts`) และ `%USERPROFILE%\.venvs\ps-modules` (ลายเซ็น Microsoft ถูกต้อง) · ทดลองจริงแล้วเฉพาะ ccusage
`npm audit`: moderate 9 รายการ มาจากต้นเหตุเดียว `minimatch` 10.2.6 (GHSA-g3hv-75wg-m249) · npm แนะนำลดรุ่น eslint/typescript-eslint จึงยังไม่ทำ · ต้องตัดสินใจก่อนใช้ ESLint

## ติดตั้งจริงแล้ว (2026-11-05, owner สั่ง · ตัด Prettier ออก)

| ของ | ที่อยู่ | รุ่น |
|---|---|---|
| ESLint, typescript-eslint, knip, ccusage, TypeScript | `%USERPROFILE%\.venvs\node-tools` (lockfile, `--ignore-scripts`) | 10.13.0, 8.72.0, 6.42.1, 20.0.40, 6.0.3 |
| PSScriptAnalyzer | `%USERPROFILE%\.venvs\ps-modules` | 1.25.0 |
| typescript-language-server + typescript | npm global | 6.0.2, 6.0.3 |
| gh | winget (2.102.1 อายุ ≥14 วัน รวม security fix ของ 2.102.0) · **owner ต้องรัน `gh auth login`** | 2.102.1 |
| plugin typescript-lsp, context7 | scope local จาก checkout หลัก | ตาม marketplace |
| Router hook | `%USERPROFILE%\.claude\hooks\discord-project-router.mjs` ผูกจาก `.claude/settings.local.json` | - |

**ไม่ถูก push:** `.claude/settings.local.json` และ `.worktreeinclude` อยู่ใน `.git/info/exclude`

**กับดักที่เจอ**
- guard.ts `default:` บล็อกเฉพาะ tool ที่มี arg ชื่อ `command|script|code|file_path|path|until` ดังนั้น plugin ระดับ user จะเข้าถึงบอตได้ (เกี่ยวกับ R-8) · แก้โดยใช้ scope local ซึ่งบน Windows ผูกกับโฟลเดอร์ที่เริ่ม session: จาก `bot/` plugin ใหม่ขึ้น disabled · อย่าย้าย plugin ขึ้น scope user
- execution policy เริ่มต้นเป็น Restricted จึงโหลด PSScriptAnalyzer ไม่ได้ ต้องใช้ `-ExecutionPolicy RemoteSigned` ใน process ลูก (ไฟล์มีลายเซ็น Microsoft)
- `npm audit`: moderate 9 รายการ จาก `minimatch` 10.2.6 ตัวเดียว ยอมรับไว้ก่อนเพราะใช้เฉพาะ glob ใน config ของเราเอง

**ผลตรวจจริงของ hook (2026-11-05):** router 28/28 ด้วย payload จำลอง · session จริงแบบ headless: SessionStart + UserPromptSubmit ทำงาน (`~/.claude/hooks/router.log`) · worktree ใหม่ได้ `settings.local.json` จาก `.worktreeinclude` · PostToolUse/PreToolUse ยังไม่เคยทำงานใน session จริง

**แก้ข้อมูลเดิม:** marketplace บอกว่า context7 ใช้แบบไม่ login ได้ แต่ endpoint ตอบ 401 และ `claude mcp list` ขึ้น Needs authentication · ต้องให้ owner ยืนยันตัวตน และยังไม่ได้ตรวจเงื่อนไขค่าใช้จ่าย · LSP โผล่ใน tool list แล้ว แต่ยังไม่เคยเรียกจริง

## ลอง hook กับโค้ดจริงใน worktree นี้ (2026-11-05)

ใน session จริงยืนยันแล้ว: PreToolUse ปฏิเสธ 3 แบบ (Read ไฟล์ใหญ่, `.local`, `CLAUDE.md` ที่ root) · PostToolUse รายงาน `.ts`/`.ps1`, เงียบเมื่อผลเดิม, แจ้งเมื่อหาย · LSP `documentSymbol`, `workspaceSymbol`, `findReferences` ใช้ได้ · Graphify `explain` ใช้ได้

แก้แล้ว: ปิด `no-explicit-any` (88/94 error) · config ของ knip ระบุ entry · ลบหมวด Discord ออกจาก router · ข้าม background notification · แนบคำแนะนำครั้งเดียวต่อ session (รีเซ็ตตอน SessionStart) · รายงานผลตรวจเฉพาะเมื่อเปลี่ยน · ใช้กราฟของ folder นี้ก่อนและสร้างเองใน background เมื่อไม่มี/เก่า (เฉพาะ worktree) · router ทน input ที่อ่านไม่ได้

สิ่งที่พบในโค้ด (รายงานอย่างเดียว ยังไม่แก้):
- `tsc` (ไม่ strict) 4 error: `settings-app/server.ts:745`, `settings-app/lib/store.ts:177`, `settings-app/lib/settings/migrations.ts:56`, `tests/settings/devlog.test.ts`
- ESLint 6 error: `lib/auth.ts:6,66`, `lib/listen.ts:16`, `lib/settings/migrations.ts:39`, `lib/store.ts:157`, `tests/settings/renderer.test.ts:171`
- PSScriptAnalyzer 0 error, 60 warning · ควรดู: `discord-bot.ps1:551` (กำหนดค่าให้ automatic variable), `launcher-test.ps1:31` (Invoke-Expression)
- knip: unused exports 25, unused types 6 · มองไม่เห็น `tests/` ที่ root ต้องตรวจทีละตัวก่อนลบ

owner ทำครบแล้ว (2026-11-05): `apply-local-setup.mjs` · `gh auth login` บัญชี ThanDK · ยืนยันตัวตน context7 ผ่าน `/mcp` · ตรวจแล้ว: hook ปฏิเสธการอ่าน `.local` ผ่าน shell, `gh repo view` ใช้ได้, context7 ขึ้น Connected จาก folder พัฒนาและไม่อยู่ในรายการจาก `bot/`, session จริงเรียก context7 คืน `/honojs/hono` ได้ · ราคา context7 ([หน้า plans](https://context7.com/plans), 2026-11-05): Free $0, 1,000 API calls/เดือน เฉพาะ repo สาธารณะ เกินแล้วถูกบล็อกและได้โบนัส 20 calls/วัน หน้าไม่ได้ระบุการคิดเงินอัตโนมัติและไม่ได้ระบุเรื่องบัตร · Pro $10/seat/เดือน เกินโควตาคิด $5 ต่อ 1,000 calls · แผนที่ owner ใช้อยู่ยังไม่ได้ตรวจ

## วัดจริง: ปิด hook กับเปิด hook (2026-11-05, Haiku, งานเดียวกัน, รอบละ 1 ครั้ง)

งาน: สรุปโปรเจกต์ + ตอบคำถาม 5 ข้อ (ตรวจแล้วถูก 5/5 ทั้งคู่) · ปิด = `disableAllHooks` + ปิด typescript-lsp, context7

| ตัววัด | ปิด hook | เปิด hook | ต่าง |
|---|---|---|---|
| token รวมทุกประเภท | 409,095 | 479,298 | +70,203 (+17.2%) |
| input + cache write + output | 77,527 | 82,911 | +6.9% |
| context เริ่มต้น | 42,963 | 43,382 | +419 |
| context สูงสุด | 69,860 | 74,642 | +4,782 |
| API calls | 7 | 8 | +1 |
| เรียก Graphify / LSP / context7 | - | 0 / 0 / 0 | ไม่ทำตามคำแนะนำ |

- ข้อสรุป: รอบนี้ hook ไม่ได้ประหยัด token · ค่าใช้จ่ายของ hook เองราว 419 token ต่อ session ส่วนต่างที่เหลือมาจากเส้นทางที่ Claude เลือก (n=1 แยก variance ไม่ได้)
- อ่านทุกไฟล์: 1,437,251 ไบต์ ≈ 470-530k token (ประมาณ: `.md` 2.5 ไบต์/token จาก HANDOFF, โค้ด 3-4 ไบต์/token) เทียบกับที่อ่านจริง 27-31k = น้อยกว่าราว 94% แต่รอบปิด hook ก็ทำได้เท่ากัน จึงไม่ใช่ผลของ hook
- hook ทำงานเองจริง: รอบปิด router.log 0 บรรทัด · รอบเปิด `SessionStart`, `UserPromptSubmit` มีทั้ง log และ `hook_additional_context` ใน transcript · รอบเขียนไฟล์มี `PostToolUse` รายงาน ESLint · ตัวรันทดสอบไม่เคยเรียก router เอง
- ช่องโหว่: `cat`, `sed`, `grep -n ""` ผ่าน Bash อ่านทั้งไฟล์ได้โดยไม่ผ่านกฎไฟล์ใหญ่
- ยังไม่ได้วัด: งานแก้โค้ด, session ยาว, การอ่าน HANDOFF ตาม skill (`Skill` ถูกปิดในการทดสอบ)

## วิธีทางการของ Graphify (2026-11-05, แก้ทิศทาง)

ที่ผ่านมาพลาด: อ่านแค่ `graphify --help` เห็นว่า `claude install` เขียน `CLAUDE.md` แล้วเขียน router เลือกงานและดึงกราฟเอง โดยไม่ได้อ่าน source ทางการ · ตัวทางการคือ `graphify hook-guard search` (matcher `Bash|Grep`) และ `graphify hook-guard read [--strict]` (matcher `Read|Glob`) ใน `graphify/install.py` · ใช้ได้โดยไม่ต้องเขียน `CLAUDE.md`

ผลวัด (Haiku, งานเดิม, ถูกครบทุกรอบ): token รวมทุกประเภท

| ชุด | ปิด hook | hook ที่เขียนเอง | hook ทางการ |
|---|---|---|---|
| สรุปทั้งโปรเจกต์ | 409,095 / 441,919 / 346,299 (เฉลี่ย 399,104) | 381,424 / 597,732 (เฉลี่ย 489,578) | 377,322 / 221,439 (เฉลี่ย 299,380, -25%) |
| ถามจุดเดียว | 88,305 / 88,559 (เฉลี่ย 88,432) | 88,768 / 88,695 (เฉลี่ย 88,732) | 135,385 / 135,472 (เฉลี่ย 135,429, +53%) |

- รอบทางการ: ถามจุดเดียวเรียก Graphify 2/2 แต่เสีย API call เพิ่ม 1 ครั้ง · สรุปทั้งโปรเจกต์เรียก Graphify 0/2, `--strict` บล็อก 1/2 รอบ แล้ว Claude ใช้ทางอื่นต่อ จึงยังสรุปไม่ได้ว่า -25% มาจากกราฟ · ตัวอย่างน้อย
- ตัวที่เขียนเอง (ส่งคำตอบจากกราฟเข้าข้อความ) ไม่ลด token จึงลบออกแล้ว · เหตุที่พบระหว่างทำ: กราฟเก็บ 1 เส้นต่อคู่ผู้เรียก/ผู้ถูกเรียก จึงไม่ใช่รายการจุดเรียกครบ (`runScript` 7 จาก 10)
- เอกสาร Anthropic: hook บังคับได้ ส่วนข้อความแนะนำ Claude ตัดสินใจเอง · ทุกการใช้ tool ส่งบทสนทนาทั้งหมดซ้ำ จึงแพงตามขนาด context · `/usage` คือเครื่องมือทางการดูสัดส่วน · `/clear` ไม่มีค่าใช้จ่าย
- เอกสาร Graphify: ตัวเลข 71.5x เป็น benchmark ของ Graphify กับชุดข้อมูล 52 ไฟล์ เทียบการอ่านไฟล์ดิบ (6 ไฟล์ได้ ~1x) ไม่ใช่การวัดใน session จริงของเรา
- PATH: `CLAUDE_ENV_FILE` ส่งถึงคำสั่ง Bash แต่บน Windows ไม่ถึงคำสั่ง PowerShell ตามเอกสาร

## ชุดสุดท้าย: ย้ายเข้า repo ตามวิธีทางการ (2026-11-05)

owner อนุญาตให้ commit และ push จึงเลิกใช้ของนอก repo ที่บันทึกไว้ด้านบน ชุดที่ใช้จริงอยู่ที่ [DEVOPS.md](../DEVOPS.md) หัวข้อ "เครื่องมือของ Claude Code"

- ลบตัวเลือกคำแนะนำตามงาน (`UserPromptSubmit`) และกฎไฟล์ใหญ่ออก: เอกสาร Anthropic ให้ใช้ hook กับสิ่งที่ต้องเกิดเสมอ ส่วนเรื่องความชอบให้ Claude ตัดสินใจ และผลวัดไม่เห็นประโยชน์
- เก็บไว้เฉพาะ: สถานะจาก git, กันไฟล์ลับและ `CLAUDE.md` ที่ root, ตรวจไฟล์หลังแก้, เรียก `graphify hook-guard`
- session จริงด้วย `--setting-sources project`: `SessionStart`, `PreToolUse:Grep`, `PostToolUse:Write` ทำงานเอง ไม่มี hook error, `graphify update .` สร้างกราฟใหม่ได้เมื่อไม่มีกราฟ
- จากโฟลเดอร์ `bot/`: plugin ทั้งสองขึ้น disabled และไม่มี context7 ใน `claude mcp list`
- ผลตรวจโค้ด (ยังไม่แก้และไม่ได้บังคับใน CI): ESLint 36 error (`no-empty` 19, `no-undef` 8), typecheck 4, knip unused exports 17 และ types 5

**แก้ตามเอกสารอีกรอบ:** เทียบกับเอกสารทีละข้อแล้วพบว่ายังเขียนเองเกิน จึงเปลี่ยนเป็น `permissions.deny`, คำสั่ง `git` และ `echo` ใน `SessionStart`, `"async": true`, `graphify hook-guard` แบบไม่ครอบ และตัวกรอง `if` · รายการล่าสุดอยู่ใน [DEVOPS.md](../DEVOPS.md) · การทดสอบก่อนหน้าที่ขึ้นว่า hook หา `graphify` ไม่เจอ เกิดจากตัวทดสอบตั้งทั้ง `PATH` และ `Path` ซ้อนกัน เมื่อตั้งถูกแล้วไม่มี hook error

## ยังไม่ได้ยืนยัน

- ยังไม่ได้ทดลองเครื่องมือใหม่ในเครื่องนี้ และยังไม่มีตัวเลขประหยัด token ของเราเอง
- typescript-language-server 6.0.2 ทำงานกับ typescript 7.0.2 ได้หรือไม่
- `graphify hook install` ทำงานร่วมกับ `core.hooksPath` ได้หรือไม่ และใช้เวลาเท่าไร
- plugin ทางการอัปเดตเองหรือไม่ ซึ่งอาจขัดกับกฎ pin เวอร์ชัน (พบแค่ในบล็อก)
