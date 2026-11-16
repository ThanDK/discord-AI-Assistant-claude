# DevOps: อัตโนมัติ ปลอดภัย ฟรี และไม่ hard-code

เริ่มใช้ 2026-11-04 จากผล audit F-14 (ไม่มี CI), F-12 (ไม่รู้ว่าเครื่องมือตกรุ่น) และ F-13 (lock ของ Graphify)

## ภาพรวม

| ทำอะไร | ไฟล์ | รันที่ไหน / เมื่อไร | ค่าใช้จ่าย |
|---|---|---|---|
| เวอร์ชันเครื่องมือทั้งหมด **แหล่งเดียว** | `toolchain.json` | ทุกอย่างด้านล่างอ่านจากไฟล์นี้ | — |
| ชุดตรวจที่ปลอดภัย: ตัวตรวจชนิดข้อมูล, ESLint, guard test, build หน้าเว็บ, ตัวตรวจหน้าจอ, เทสต์การกดใช้งาน (สี่อย่างแรกในรายการนี้และสองอย่างหลังเพิ่มเมื่อ 2026-11-11, [ADR-010](ADR-010-test-coverage-and-ci.md)), unit test ของ settings พร้อมด่านความครอบคลุม, เทสต์ hook ของ Claude Code (รวม `hook-failure.test.ts` ที่ใช้ `claude` ตัวจริงกับ API จำลอง ไม่กินโควตา และข้ามถ้าไม่มี `claude` เช่นบน CI), zip ย้ายเครื่องที่ถูกดัดแปลงส่งให้ตัวนำเข้าจริงบนเครื่องจำลอง (`tests/bundle-attack-test.ps1`), build ทุก entry point, parse ทุก `.ps1`, launcher `.cmd` ทุกตัวเรียก PowerShell ด้วย path เต็ม (R-21), parse ทุก `.json` (+ ใน CI: `bun install --frozen-lockfile` ของแอป ของหน้าเว็บ และของเครื่องมือที่ root พร้อมเบราว์เซอร์ของ Playwright) | `scripts/ci/checks.ps1` | CI (Windows, PowerShell 5.1) **และ** hook `pre-push` บนคอมนี้ ใช้สคริปต์เดียวกัน | ฟรี |
| สแกนช่องโหว่ (OSV) ของทุก lockfile + สแกนความลับ (gitleaks) ทั้งประวัติ git | `scripts/ci/scan.ts` | CI (Linux) เมื่อ push ขึ้น `main`, เปิด PR เข้า `main`, กดรันเอง (workflow_dispatch) และ **ทุกสัปดาห์** (จันทร์ 03:17 UTC) · push ขึ้น branch อื่น (เช่น `claude/ankidun-v0.5`) **ไม่ถูกสแกน** และ hook `pre-push` ไม่มี gitleaks (ดู `docs/GAPS.md`) · รันมือได้ด้วย `bun scripts/ci/scan.ts` | ฟรี |
| CI | `.github/workflows/ci.yml` | GitHub Actions หลัง push ขึ้น `main` หรือ `develop` หรือเปิด PR เข้า `main` (ตั้งแต่ 2026-11-15, [ADR-016](ADR-016-test-speed.md): รันทุกด่านทุกครั้ง · PR ที่มาจาก `develop` ของ repo นี้เองไม่รันซ้ำ) | ใช้นาทีฟรีของแผน Free (ดูด้านล่าง) |
| อัปเดต dependency และ action อัตโนมัติ (เป็น PR ให้รีวิว) | `.github/dependabot.yml` | GitHub ทุกสัปดาห์ รอ 14 วันหลังออกรุ่น ส่วน security update ไม่ต้องรอ | ฟรี |
| ตรวจ push ก่อนออกจากเครื่อง | `.githooks/pre-push` | ทุก `git push` บนคอมนี้ **หลัง owner เปิดเองหนึ่งครั้ง**: `git config core.hooksPath .githooks` (Claude ตั้งให้ไม่ได้ เพราะ auto mode ถือว่าเป็นการติดตั้งสิ่งที่รันอัตโนมัติ) | — |
| เครื่องมือบนคอมต่ำกว่าขั้นต่ำด้านความปลอดภัยหรือไม่ และ `bun` ใน PATH เป็น `bun.exe` จริงหรือไม่ (wrapper ของ npm ทำให้แอปเปิดไม่ขึ้น) | `scripts/check-toolchain.ps1` | รันมือ (แนะนำเดือนละครั้งและหลังมี advisory) · ขั้นต่ำของ `claude` บังคับตอนเปิดบอตด้วย (`discord-bot.ps1 guard-check`) เพราะ `onFailure` ของ hook ต้องใช้รุ่นนั้น | — |

## หลักที่ใช้

1. **ไม่ hard-code:** ทุกค่าอยู่ในที่ที่ระบุไว้ แก้ที่เดียวแล้วมีผลทุกที่
   - เวอร์ชันของ Bun, ตัวสแกน (เวอร์ชัน + URL + SHA-256 ต่อแพลตฟอร์ม), รายชื่อ lockfile และขั้นต่ำของเครื่องมือบนคอม อยู่ใน `toolchain.json`
   - GitHub Actions เป็นข้อยกเว้นเดียว เพราะ `uses:` ต้องเป็นค่าตายตัวใน YAML จึง pin ด้วย **commit SHA เต็ม** พร้อมคอมเมนต์ tag และให้ Dependabot อัปเดต
2. **ใช้ของที่ตรวจสอบได้:** ทุกไฟล์ที่ดาวน์โหลดต้องมี SHA-256 ตรงกับที่ pin ไว้ ถ้าไม่ตรงจะลบทิ้งและไม่รันเด็ดขาด เวอร์ชันที่เลือกต้องออกมาแล้ว ≥ 14 วัน ยกเว้น security fix (กฎข้อ 7)
3. **สิทธิ์น้อยที่สุด:**
   - workflow ได้ `contents: read` เท่านั้น, `persist-credentials: false`, ไม่มี secret ใดใน repo หรือใน Actions
   - ใช้ `pull_request` (ไม่ใช้ `pull_request_target`)
4. **ไม่มีผลข้างเคียง:** CI กับ hook ไม่เปิดแอปจริง ไม่เปิดบอต ไม่ติดต่อ Discord และไม่อ่าน `.local/`, `logs/` หรือ `.env` · ที่เปิดคือแอปจำลอง: แอปตั้งค่าในโหมดทดสอบบนข้อมูลที่แต่งขึ้นในโฟลเดอร์ชั่วคราว (ตัวตรวจหน้าจอ เทสต์การกดใช้งาน และ unit test บางชุด)
   - **ห้ามเพิ่มเข้า CI:** `restart-check.ps1`, `public-test.ps1`, `adopt-test.ps1`, `dm-peek.ts`, `local-api-test.ps1 -Production`
   - **ห้ามใช้ self-hosted runner บนคอมนี้หรือเครื่องของ dev:** โค้ดจาก PR จะได้รันบนเครื่องจริง
5. **ของฟรีต้องฟรีตลอด:** ดูหัวข้อค่าใช้จ่าย

## ค่าใช้จ่าย (GitHub Free, repo private)

- **นาทีฟรีรายเดือน (ตาม audit F-14):** Linux ≈ 2,000 นาที หรือ Windows ≈ 1,200 นาที (Windows กินโควตาเร็วกว่า)
- **ผลรวมหลังเพิ่ม `develop` (2026-11-15, [ADR-016](ADR-016-test-speed.md)):** วงเงินคือ 12 ดอลลาร์ต่อเดือน · push ที่มีโค้ด: งาน Windows ไม่เกิน 8 นาที 0.08 ดอลลาร์ กับงานสแกนบน Linux ไม่เกิน 2 นาที 0.012 ดอลลาร์ รวมราว 0.09 จึงมีที่สำหรับราว 130 push ต่อเดือน ไม่ว่า push นั้นมีโค้ดหรือมีแต่เอกสาร · **ยังไม่ได้ยืนยัน:** เวลาจริงของงาน Windows ชุดใหม่บน GitHub (ยังไม่เคยรัน) และว่าบัญชีไม่ได้ตั้งให้จ่ายเกินวงเงินฟรี: owner ดูที่หน้า Billing ของ GitHub
- **ชุดตรวจรันด่านพร้อมกัน (2026-11-15):** `scripts/ci/checks.ps1` รัน 14 ด่านเป็นสามช่วง (16 ด่านตั้งแต่ 2026-11-16: เพิ่ม arch และ knip ของ [ADR-022](ADR-022-root-cause-restructure.md)) บนเครื่องผู้สร้างใช้ราว 115 วินาที (เดิม 268) · hook ตอน push ส่ง commit ต้นทางและปลายทางให้สคริปต์ ถ้าที่ต่างกันมีแต่เอกสาร (`scripts/ci/docs-only.ts`) จะรันเฉพาะด่านที่เอกสารทำพังได้ · **ทางลัดนี้มีเฉพาะ hook บนเครื่อง:** CI บน GitHub รันทุกด่านทุกครั้ง เพราะที่นั่นต้นทางคือ push ก่อนหน้าไม่ว่าจะผ่านหรือไม่ push ที่มีแต่เอกสารหลัง push ของโค้ดที่ล้มจะขึ้นเขียวทั้งที่โค้ดยังล้มอยู่
- **วัดจริงต่อ push (2026-11-11, สี่รอบบน GitHub ที่อ่านเวลาไว้):** งาน Windows 5:17, 7:49, 5:28 และ 6:38 นาที (รอบ 7:49 มีแถววัดแบบยาวของ `measure.ps1` ที่ถูกเอาออกหลังจากนั้น) · งาน Linux (สแกน) 10 ถึง 16 วินาที · เดือนละ 60 push จึงใช้ราว 360 นาทีของ Windows · ตัวเลขโควตาด้านบนมาจาก audit F-14 ยังไม่ได้เทียบกับหน้า Billing ของ GitHub · ประมาณการเดิมก่อนวัด: Windows ~3 นาที + Linux ~1 นาที
- **ถ้าไม่ผูกบัตร:** ใช้ครบโควตาแล้ว Actions **หยุดเอง** ไม่คิดเงิน **ให้คงไว้แบบนี้** หรือตั้ง budget ของ Actions = $0 แบบ stop usage
- **artifact:** ไม่อัปโหลดเลย จึงไม่กินพื้นที่

## สิ่งที่ owner ต้องตั้งเองบน GitHub (Claude ทำแทนไม่ได้)

1. **Billing:** ตรวจว่าไม่มีบัตรผูกกับบัญชี หรือมี budget ของ Actions = $0 แบบ stop usage
2. **Repo → Settings → Code security**
   - เปิด Dependency graph
   - เปิด Dependabot alerts
   - เปิด Dependabot security updates
   - ทั้ง 3 อย่างฟรีสำหรับ private repo
   - secret scanning/push protection ของ GitHub บน private repo ต้องใช้แผนเสียเงิน จึงใช้ gitleaks แทน
3. **Repo → Settings → Actions → General**
   - Actions permissions: เลือก "Allow select actions" แล้วอนุญาตเฉพาะ `actions/checkout@*` และ `oven-sh/setup-bun@*`
   - Workflow permissions: **Read repository contents**
4. ~~push ครั้งแรก~~ push แล้ว (CI ขึ้น GitHub ตั้งแต่ `f92a7bf`, 2026-11-04) · ~~ดูแท็บ Actions ว่าทั้งสอง job เขียว~~ ดูแล้วด้วย `gh run list --branch main`: ทั้งสอง job เขียวที่ `267586d` (2026-11-11)

## วิธีอัปเดตเวอร์ชัน

| อะไร | วิธี |
|---|---|
| hono / zod / oauth4webapi, GitHub Actions | Dependabot เปิด PR ให้ → CI ต้องเขียว → owner รีวิวแล้ว merge (ห้าม auto-merge) |
| เครื่องมือ dev ที่ root (`package.json`) | Dependabot เปิด PR ให้เหมือนกัน และ **ตั้งแต่ 2026-11-11 CI ติดตั้งชุดนี้และรัน `tsc`, ESLint และ Playwright** CI เขียวจึงทดสอบเครื่องมือชุดนี้ด้วย (ก่อนหน้านั้น CI ไม่ได้ติดตั้งชุดนี้ ต้องดูเองว่าเครื่องมือรับรุ่นใหม่ได้) · PR #3 (TypeScript 7.0.2) ปิดแล้ว 2026-11-05 เพราะ `typescript-eslint` 8.72.0 รับเฉพาะ `<6.1.0` |
| ตัวสแกน (osv-scanner, gitleaks) | แก้ `version` และ `sha256` ใน `toolchain.json` โดยเอาค่าจากไฟล์ checksum ของ release นั้น แล้วรัน `bun scripts/ci/scan.ts` |
| Bun | แก้ `bun` และ `local.bun.min` ใน `toolchain.json` |
| เครื่องมือบนคอม (git, claude, tailscale, cloudflared) | ถ้ามี advisory ใหม่ ให้ขึ้น `local.<tool>.min` และเขียนเหตุผลใน `why` แล้ว `scripts\check-toolchain.ps1` จะแจ้ง FAIL จนกว่าจะอัปเดต |
| lock ของ Graphify | สร้างใหม่ใน venv (`pip freeze`), บันทึกแบบ **ไม่มี BOM** (แก้แล้ว 2026-11-04) และต่อไปควรมี `--hash` (audit R-62) |

## เครื่องมือของ Claude Code (ตั้งตามวิธีทางการของแต่ละตัว, 2026-11-05)

| เครื่องมือ | ตั้งไว้ที่ | ใช้ |
|---|---|---|
| ESLint + typescript-eslint | `eslint.config.mjs`, devDependency ที่ root | `bun run lint` และ hook หลังแก้ไฟล์ |
| TypeScript | `tsconfig.json` | `bun run typecheck` |
| knip | `knip.json` | `bun run knip` รายงานอย่างเดียว ตรวจทีละตัวก่อนลบ |
| ccusage | devDependency | `bun run usage` · ดูสัดส่วนการใช้ด้วย `/usage` ก่อน |
| ด่านความครอบคลุม | `scripts/ci/coverage.ts` + `tests/coverage.json` | อยู่ใน `checks.ps1` ขั้น unit test ([ADR-010](ADR-010-test-coverage-and-ci.md)): ไฟล์โค้ดที่ไม่มีเทสต์เปิดถึง หรือไฟล์ที่บรรทัดที่ถูกทดสอบลดต่ำกว่าเกณฑ์ของมัน ทำให้ล้ม · เกณฑ์ขยับขึ้นได้อย่างเดียว · ไฟล์ที่ทดสอบด้วยทางอื่นต้องลงชื่อพร้อมเหตุผลใน `testedAnotherWay` |
| ตัวแกล้งทำโค้ดให้ผิด | `scripts/mutate.ts` + `tests/mutations/*.json` | `bun run mutate` (หรือ `bun run mutate auth`): ทำโค้ดให้ผิดทีละจุดแล้วรันเทสต์ ทุกจุดต้องทำให้เทสต์ล้ม · รันด้วยมือหลังเขียนหรือแก้เทสต์ ไม่อยู่ใน `checks.ps1` เพราะใช้เวลาหนึ่งรอบเทสต์ต่อหนึ่งจุด · ขึ้น STALE เมื่อข้อความในรายการไม่ตรงกับโค้ดแล้ว |
| ตัววัดเวลา CI | `scripts/ci/measure.ps1` | วัดว่าการเรียก `discord-bot.ps1` หนึ่งครั้งใช้เวลาตรงไหน ทั้งแบบเรียกตรงและแบบที่แอปเรียก · เป็นขั้นหนึ่งของ CI ที่ทำให้รอบล้มไม่ได้ · `-Before` วัดแบบก่อนแก้ (ไม่ส่ง `PSModuleAnalysisCachePath`) |
| เทสต์การกดใช้งาน | `tests/flow/` (Playwright) | `bun run flow`: เบราว์เซอร์จริงใช้หน้าของแอปจำลองแบบที่คนใช้ แล้วอ่านผลกลับจากแอป · อยู่ใน `checks.ps1` · `bun run mutate pages-*` build หน้าเว็บที่ถูกทำให้ผิดแล้วรันชุดนี้ |
| ตัวตรวจชนิดข้อมูล และ ESLint | `tsconfig.json`, `eslint.config.mjs` | เป็นด่านใน `checks.ps1` ตั้งแต่ 2026-11-11 · CI ติดตั้งเครื่องมือที่ root และเบราว์เซอร์ของ Playwright ด้วย `checks.ps1 -Install` |
| ตัวแทน PowerShell ในเทสต์ | `tests/settings/stand-in.ts` · ตัวโปรแกรมและการ build ครั้งเดียวต่อเครื่อง: `tests/settings/stand-in-build.ts` | โปรแกรมชื่อ `powershell.exe` ที่ตอบตามที่เทสต์สั่ง วางไว้หน้า PATH ของกระบวนการเทสต์ · ใช้ทดสอบสิ่งที่แอปทำรอบการเรียกสคริปต์ (ตัวแปรที่ส่ง, สคริปต์ล้ม, สคริปต์ค้าง, อุโมงค์, บอตจำลอง) โดยไม่รันสคริปต์จริง |
| Playwright (`@playwright/test` 1.64.1) | devDependency ที่ root · `tests/look/` | `bun run look` ตัวตรวจหน้าจอ ([ADR-009](ADR-009-look-check-and-styles.md)): เปิดทุกหน้าของแอปจำลองสามขนาดจอ (375, 900, 1280 px) ราว 17 วินาที อยู่ใน `checks.ps1` และรันบน CI แล้ว · ติดตั้งเบราว์เซอร์ของมันครั้งแรกต่อเครื่อง: `node node_modules/@playwright/test/cli.js install --only-shell chromium` (277 MB นอก repo) · เครื่องที่ยังไม่ติดตั้งขึ้น SKIP และตั้งแต่ 2026-11-16 ทำให้ชุดตก เว้นแต่ใส่ `-AllowSkip` · CI ติดตั้งให้เองด้วย `checks.ps1 -Install` |
| PSScriptAnalyzer | `Install-Module` ต่อผู้ใช้ | hook หลังแก้ `.ps1` |
| Graphify | hook ทางการ `graphify hook-guard` ใน `.claude/settings.json` | `graphify query`, `explain`, `path` · อัปเดตด้วย `graphify update .` |
| typescript-lsp, context7 | plugin scope project ใน `.claude/settings.json` | tool `LSP` และ MCP ของ context7 |
| gh | winget | `gh auth login` |

**Hook และกฎใน `.claude/settings.json`** (ตามเอกสาร Anthropic: กฎ `deny` กำหนดสิ่งที่แตะไม่ได้ ส่วน hook กำหนดสิ่งที่ต้องเกิด)

| จังหวะ | ทำอะไร |
|---|---|
| `permissions.deny` | กันอ่าน `.local` ทุกที่และไฟล์ token, กันแก้ `CLAUDE.md` ที่ root · ไม่ครอบคลุม script ที่เปิดไฟล์เอง ถ้าต้องกันระดับระบบให้ใช้ sandbox |
| `SessionStart` | ส่งสถานะ git เข้า session เตือนให้ตรวจเองเมื่อเครื่องมือไม่ได้ผล และพิมพ์กฎประจำ repo จาก `.claude/hooks/session-start.txt` ซึ่งสั่งให้เรียก skill ด้วยชื่อ ([ADR-012](ADR-012-skills-and-docs-for-agents.md)) · hook ตัวเดียวกันรันหลังการย่อ context ด้วย |
| `SessionStart` แบบ `async` | `prepare-session.mjs`: `bun install --frozen-lockfile` เมื่อยังไม่มี `node_modules` แล้ว `graphify update .` |
| `PreToolUse` ที่ `Bash\|Grep` | `graphify hook-guard search` เตือนให้ถามกราฟก่อน |
| `PreToolUse` ที่ `Read\|Glob` | `graphify hook-guard read --strict` บล็อกการอ่านไฟล์ครั้งแรก เว้นแต่เพิ่งถามกราฟ |
| `PostToolUse` ที่ `.ts .js .mjs .ps1` | `check-edited-file.mjs`: ESLint หรือ PSScriptAnalyzer แจ้ง error เมื่อผลเปลี่ยน · ใช้ `work-root.mjs` หาโฟลเดอร์ที่ไฟล์อยู่จริง เพราะ session ใน worktree ของแอปตั้ง `CLAUDE_PROJECT_DIR` เป็นโฟลเดอร์หลัก |

**ตั้งครั้งแรกต่อเครื่อง**

```powershell
python -m venv "$env:USERPROFILE\.venvs\graphify"; & "$env:USERPROFILE\.venvs\graphify\Scripts\pip.exe" install -r docs\graphify-requirements.lock.txt
[Environment]::SetEnvironmentVariable('Path', [Environment]::GetEnvironmentVariable('Path','User') + ";$env:USERPROFILE\.venvs\graphify\Scripts", 'User')
npm install -g typescript-language-server@6.0.2 typescript@6.0.3
Install-Module PSScriptAnalyzer -RequiredVersion 1.25.0 -Scope CurrentUser
```

แล้วเปิดแอปใหม่ให้ PATH มีผล รัน `gh auth login` และยืนยันตัวตน context7 ผ่าน `/mcp` · ถ้าไม่มี `graphify` ใน PATH hook ของมันจะแจ้ง error แบบไม่บล็อกงานทุกครั้ง

**plugin:** `.claude/settings.json` เปิด plugin ให้ แต่แต่ละเครื่องต้องติดตั้งเอง ([เอกสารทางการ](https://code.claude.com/docs/en/discover-plugins)) · รันที่โฟลเดอร์หลักของ repo ไม่ใช่ใน worktree หรือ `bot/`: `claude plugin install typescript-lsp@claude-plugins-official --scope project` และ `claude plugin install context7@claude-plugins-official --scope project` · คำสั่งนี้จัดรูปแบบ `.claude/settings.json` ใหม่ทั้งไฟล์โดยความหมายเท่าเดิม (ตรวจ 2026-11-05) ให้คืนด้วย `git restore -- .claude/settings.json`

**บอตไม่โหลดชุดนี้:** `.claude/settings.json` ถูกอ่านจากโฟลเดอร์ที่เริ่ม session และบอตเริ่มที่โฟลเดอร์ workspace ของมัน (`bot/` หรือใต้ `%USERPROFILE%\DiscordBotWorkspaces`) · ห้ามใช้ plugin scope user เพราะบอตจะโหลดด้วย ส่วน guard ปฏิเสธ tool ที่ไม่รู้จักแล้ว (R-8) ซึ่งเป็นชั้นกันอีกชั้น ไม่ใช่เหตุผลให้เปิด · ห้ามรัน `graphify claude install` เพราะมันเขียน `CLAUDE.md` ซึ่งบอตจะโหลดเป็นคำสั่ง จึงใส่เฉพาะส่วน hook เอง · **ข้อยกเว้นที่พบเมื่อ 2026-11-11:** skill ใน `.claude/skills/` ที่รากของ repo ถูกโหลดให้ session ที่เริ่มจากโฟลเดอร์ย่อยด้วย ([เอกสารทางการ](https://code.claude.com/docs/en/skills): "in every parent directory up to the repository root") บอตที่รันจาก `bot/` จึงเห็นคำอธิบายของ skill เหล่านั้น · guard ของบอตปฏิเสธเครื่องมือ Skill อยู่แล้ว (ADR-012)

**เหตุผลที่ override `minimatch` เป็น 11.0.4:** GHSA-g3hv-75wg-m249 กระทบ 10.2.6 ที่ ESLint ดึงมา รุ่นแก้ทั้งหมดอายุยังไม่ถึง 14 วัน จึงเข้าข้อยกเว้น security fix · ESLint รันผ่านแล้ว · เอาออกได้เมื่อ ESLint ใช้รุ่นที่แก้แล้วเอง

## ข้อจำกัดที่รู้อยู่

- **ชุดเทสต์ที่ต้องเปิดแอป** (staging/oauth/funnel/http/settings-api) ยังไม่อยู่ใน CI
  - สคริปต์เหล่านี้จบด้วย exit 0 เสมอ (audit R-58)
  - `staging.ps1` คัดลอกข้อมูลจริงของเครื่อง
  - ต้องแก้ให้จบด้วย exit 1 เมื่อมีข้อที่ล้ม และใช้ fixture จาก `*.example.json` ก่อน ค่อยเพิ่มเข้า `checks.ps1`
- **guard test อ่านกฎสิทธิ์ตัวจริง** (audit R-59) ถ้า owner แก้กฎ ผลเทสต์อาจเปลี่ยนตาม
- **ไม่มี branch protection:** repo private บนแผน Free ใช้ไม่ได้ hook `pre-push` และการรีวิวของ owner จึงเป็นด่านแทน
- **ผลตรวจเครื่องมือตอนเริ่มใช้ (2026-11-04):** `scripts\check-toolchain.ps1` ขึ้น FAIL ที่ **git 2.55.0.windows.5** (ขั้นต่ำ 2.56.0.windows.4, audit R-28)
  - วิธีแก้: owner รัน `winget upgrade Git.Git`
- **ผลสแกนตอนเริ่มใช้:** ไม่มีช่องโหว่ใน lockfile ทั้ง 2 ไฟล์ (59 package) และไม่มีความลับในประวัติ git
- **ผลสแกน 2026-11-10 (ตอนตรวจใหญ่):** lockfile 4 ไฟล์ รวมของหน้าเว็บ `settings-app/web/bun.lock` ที่ก่อนหน้านี้ไม่อยู่ในรายการสแกน (603 package: 18 + 169 + 360 + 56) ไม่มีช่องโหว่ · gitleaks 174 commit ไม่มีความลับ · Dependabot ดู `/settings-app/web` แล้ว

## เครื่องมือสำรวจโค้ดและประหยัด context (ย้ายมาจาก HANDOFF §8 เดิมตามตัวอักษร, 2026-11-14)

- **Graphify** (MCP `graphify` ใช้ได้เมื่อมี `graphify-out/graph.json` แล้ว)
  ```powershell
  $env:GRAPHIFY_BACKEND='none'; & "$env:USERPROFILE\.venvs\graphify\Scripts\graphify.exe" extract . --code-only
  ```
  - เครื่อง dev ของ ANKIDUN ไม่มี venv ที่ pin 0.9.93 ใช้ `graphify` ระดับ user (`graphifyy` 0.9.97) แทน: `graphify extract . --code-only` · สร้างแล้วเมื่อ 2026-11-05 ที่ `2f53252`
  - ผลอยู่ใน `graphify-out/` (graph.json + รายงาน) ใช้ดูว่าใครเรียกใคร ก่อนเปิดไฟล์ · ไม่อยู่ใน git จึงต้องสร้างแยกทุกเครื่อง
  - รันใหม่หลังแก้โค้ดเยอะ (`graphify update .`)
  - offline, ไม่เรียก LLM, ไม่มีค่าใช้จ่าย · ทำตาม `.gitignore` และอ่าน `.ps1` ได้
  - ห้ามรัน `graphify install`: เขียน `CLAUDE.md` และ hook (§2)
- **codegraph** (`@colbymchenry/codegraph` 1.6.2 ระดับ user, เครื่องมือเสริม ไม่อยู่ใน `toolchain.json`)
  ```powershell
  codegraph init -y .
  ```
  - ผลอยู่ใน `.codegraph/` ไม่อยู่ใน git ต้องสร้างแยกทุกเครื่อง · MCP `codegraph_explore` ต้องส่ง `projectPath` · สร้างแล้วบนเครื่อง dev เมื่อ 2026-11-05
  - ทำตาม `.gitignore` และ sync เองเมื่อไฟล์เปลี่ยน ถ้าสงสัยให้ดู `codegraph status .`
  - **ไม่อ่าน `.ps1`:** `discord-bot.ps1` และ `tests\*.ps1` ต้องใช้ Graphify หรือ Grep
  - ใช้แค่ `init` ห้ามรัน installer ของมัน เพราะเขียน `CLAUDE.md` และ config ของ agent (§2)
  - ตรวจ 2026-11-05: ออกเมื่อ 2026-10-03, repo `colbymchenry/codegraph`, OSV ไม่พบรายการ · ไม่ใช่ของทางการ เครื่องอื่นต้องผ่านกฎ §2 ข้อ 7 ก่อนติดตั้ง
- **Grep ก่อน Read:** เช่น `api('PUT'` ใน `settings-app/routes/` (เส้นทางย้ายออกจาก `server.ts` เมื่อ 2026-11-11), `function ` ใน ps1
- **subagent สำหรับงานอ่านกว้าง**
  - สั่งให้ "เขียนผลลงไฟล์ `docs/research/<ชื่อ>.md`" แทนการส่งกลับมาใน context อย่างเดียว
  - ถ้า context เต็ม ผลยังอยู่
  - ถ้า agent ถูกปฏิเสธ Write ให้บันทึกจากไฟล์ task output หรือ journal ของ workflow ด้วย bun script เล็ก ๆ (§9)
- **อย่าอ่าน log ทั้งไฟล์:** เริ่มจาก `.\discord-bot.ps1 logs` (สรุปคำสั่งเดียว อ่านอย่างเดียว: app ระดับ warn ขึ้นไป, ท้าย stderr, เวลา เครื่องมือ และเหตุผลของสิ่งที่ guard กัน, ท้าย log ของ plugin) · ไฟล์ `logs/app-*` ใช้ `Select-Object -Last N` หรือ API `/api/logs?limit=`
