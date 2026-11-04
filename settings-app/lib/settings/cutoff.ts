// Which saved change would cut off the connection the request itself came through (audit R-12,
// D-3, D-12). One place decides it for the new PATCH and the old endpoints alike, so the page
// never has to guess, and a Funnel user is no longer told a Cloudflare change will cut them off.
// Pure: the caller passes the door and the current settings.
import type { Settings } from './schema'

// local = this PC (no forwarded headers) · viaPublic = the Funnel listener · neither = Cloudflare.
export type Door = { local: boolean; viaPublic: boolean; origin: string }
type Change = { path: string; to: unknown }

const originOf = (v: unknown) => { try { return new URL(String(v)).origin } catch { return '' } }

export function cutoffText(door: Door, cur: Settings, a: Change): string | null {
  const viaCloudflare = !door.local && !door.viaPublic
  if (a.path === 'remote.enabled' && a.to === false && viaCloudflare) {
    return 'คุณกำลังเข้าผ่าน Cloudflare ถ้าปิดจะหลุดทันที'
  }
  if (a.path === 'remote.emails' && cur.remote.enabled && viaCloudflare) {
    return 'คุณกำลังเข้าผ่าน Cloudflare: ที่อยู่จะเปลี่ยนและหน้านี้จะหลุด ต้องยืนยันรหัสจากอีเมลก่อนเข้าใหม่ ถ้าพิมพ์อีเมลผิดจะเข้าทาง Cloudflare ไม่ได้จนกว่าจะแก้บนคอมหรือทาง Funnel'
  }
  // The Funnel listener answers only the saved address: any other value ends this session.
  if (a.path === 'remote.oauthBaseUrl' && door.viaPublic && originOf(a.to) !== door.origin) {
    return 'คุณกำลังเข้าทาง Funnel ด้วยที่อยู่นี้ ถ้าเปลี่ยนหรือลบ หน้านี้จะหลุดทันทีและเข้าจากข้างนอกไม่ได้จนกว่าจะแก้บนคอม'
  }
  return null
}
