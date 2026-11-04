// Ways in from the internet: the Cloudflare quick tunnel (with its email gate) and the stable
// address Login with Discord redirects to (Tailscale Funnel).
import { z } from 'zod'
import { m } from '../meta'

// Addresses for Cloudflare's email-PIN gate (`cloudflared --allowed-mail`). Kept to a plain
// pattern because discord-bot.ps1 passes them on an unquoted command line. Both sides lowercase
// before comparing, so the list the tunnel was started with always compares equal to this one.
export const EMAIL_RE = /^(\*|[a-z0-9._%+-]+)@[a-z0-9.-]+\.[a-z]{2,}$/

// '' = not set. Otherwise exactly an https origin (no path): Discord compares redirect URIs
// exactly, and quick tunnel addresses change on every start, so they can never be registered.
export function badBaseUrl(v: string): string | null {
  if (!v) return null
  let u: URL
  try { u = new URL(v) } catch { return 'ที่อยู่ไม่ถูกต้อง' }
  if (u.protocol !== 'https:' || u.origin !== v) return 'ต้องเป็น https://ชื่อโฮสต์ อย่างเดียว (ไม่มี path) เช่น https://my-pc.tail1234.ts.net'
  if (/\.trycloudflare\.com$/i.test(u.hostname)) return 'ที่อยู่ Quick Tunnel เปลี่ยนทุกครั้ง ใช้เป็น redirect ของ Discord ไม่ได้'
  return null
}

export const Remote = z.object({
  enabled: z.boolean().default(false).meta(m({
    title: 'เข้าถึงจากทุกที่ (Cloudflare)', description: 'เปิด Cloudflare quick tunnel ให้เข้าแอปจากนอกบ้านได้ · เปิดครั้งแรกได้ที่อยู่ใหม่และ DM ถึง owner',
    scope: 'app', restart: 'tunnel', risk: 'high', store: 'config', at: 'remoteAccess', legacy: true, since: '0.2.0',
    confirm: 'การเปลี่ยนนี้เปิดหรือปิดทางเข้าจากอินเทอร์เน็ต (ถ้าใช้งานผ่านทางนั้นอยู่จะหลุด) ยืนยันหรือไม่',
  })),
  emails: z.array(z.string().trim().toLowerCase().regex(EMAIL_RE, { error: 'อีเมลไม่ถูกต้อง' }))
    .max(10, { error: 'ใส่อีเมลได้ไม่เกิน 10 รายการ' })
    .refine(list => new Set(list).size === list.length, { error: 'มีอีเมลซ้ำกัน' })
    .default([]).meta(m({
      title: 'ด่านอีเมลของ Cloudflare', description: 'ต้องยืนยันรหัสจากอีเมลเหล่านี้ก่อนถึงหน้า login · เปลี่ยนแล้ว tunnel เริ่มใหม่และได้ที่อยู่ใหม่ (DM ถึง owner)',
      scope: 'app', restart: 'tunnel', risk: 'high', store: 'config', at: 'remoteEmails', widget: 'list', since: '0.4.0',
      confirm: 'ที่อยู่สาธารณะจะเปลี่ยน และถ้าพิมพ์อีเมลผิดจะเข้าจากข้างนอกไม่ได้จนกว่าจะแก้บนคอม ยืนยันหรือไม่',
    })),
  oauthBaseUrl: z.string().trim().superRefine((v, ctx) => {
    const why = badBaseUrl(v)
    if (why) ctx.addIssue({ code: 'custom', message: why })
  }).default('').meta(m({
    title: 'ที่อยู่สำหรับ Login with Discord', description: 'https ที่ลงทะเบียนเป็น redirect ใน Discord Developer Portal (เปิด Funnel แล้วแอปตั้งให้เอง) · เว้นว่าง = ใช้ได้เฉพาะบนคอมนี้',
    scope: 'app', restart: 'live', risk: 'high', store: 'config', at: 'oauthBaseUrl', emptyUnset: true, since: '0.5.0',
    confirm: 'ที่อยู่นี้คือทางเข้าจากอินเทอร์เน็ตของ Login with Discord ยืนยันหรือไม่',
  })),
})
