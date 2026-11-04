// Security invariants. They are not settings: the page lists them read-only with the reason, so
// an owner can see what the app will never let anyone loosen (ADR-002, "ค่าที่ต้อง hard-code ตลอด").
import { PERMISSION_MODES } from './bot'

export type LockedEntry = { key: string; title: string; value: unknown; reason: string }

export const LOCKED: LockedEntry[] = [
  { key: 'permissionModes', title: 'โหมดอนุมัติที่เลือกได้', value: [...PERMISSION_MODES],
    reason: 'ไม่มี bypassPermissions, acceptEdits หรือ plan สำหรับบอตที่รับคำสั่งจาก Discord (ตรวจทั้งในแอปและ discord-bot.ps1)' },
  { key: 'guardHook', title: 'hook guard', value: true,
    reason: 'ด่านเดียวที่ยังกันได้เมื่อโมเดลถูกหลอกหรือมีคนกดอนุญาต: ปิดไม่ได้ ไม่พึ่งไฟล์อื่น และทุกการแก้ต้องผ่าน guard-test' },
  { key: 'lockdown', title: 'ล็อกของ session บอต', value: ['--no-chrome', 'disableClaudeAiConnectors', 'syncClaudeAiPlugins/Skills: false', 'blockReadsOutsideWorkingDirectories', 'deny อ่าน token', 'ไม่มีเครื่องมือ PowerShell'],
    reason: 'ข้อความจาก Discord บังคับบอตได้ บอตจึงไม่ได้เครื่องมือของ owner และอ่านไฟล์นอกโฟลเดอร์ตัวเองไม่ได้' },
  { key: 'secrets', title: 'ข้อมูลลับ', value: 'ใส่ผ่านสคริปต์บนเครื่องเท่านั้น',
    reason: 'token, client secret และ key ไม่ผ่านหน้าเว็บ API หรือแชตเลย (setup-token.cmd, setup-discord-login.cmd)' },
  { key: 'owners', title: 'owner', value: 'อย่างน้อย 1 คน และอยู่ในรายชื่อ DM เสมอ',
    reason: 'ปุ่มอนุมัติส่งถึงรายชื่อ DM เท่านั้น และ allowFrom ที่ว่างแปลว่าทุกคน' },
  { key: 'login', title: 'การ login', value: ['Discord OAuth: identify + PKCE S256', 'cookie HttpOnly + SameSite=Lax (+Secure บน https)', 'Origin + X-Requested-With ทุกการแก้', 'Host allowlist', 'key ใช้ได้เฉพาะจากคอมนี้'],
    reason: 'ระบบความปลอดภัยของแอป: อายุ session และ rate limit ปรับได้แค่ให้เข้มขึ้น' },
  { key: 'bodyLimitKiB', title: 'ขนาดคำขอสูงสุด', value: 64, reason: 'ทุกคำขอของแอปเป็น JSON เล็ก ๆ' },
  { key: 'safeMode', title: 'โหมดทดสอบ (staging)', value: 'ไม่แตะ Discord ไม่คุม process', reason: 'สำเนาทดสอบต้องไม่ส่ง DM ไม่เปิดบอต และไม่เปิด tunnel' },
]
