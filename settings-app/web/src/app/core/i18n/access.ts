// The Thai words of the access page. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const ACCESS = {
  remoteTitle: 'ทางเข้าผ่าน Cloudflare', notClosed: 'ยังปิดไม่สำเร็จ', off: 'ปิดอยู่', works: 'ใช้งานได้', opening: 'กำลังเปิด…', problem: 'มีปัญหา',
  remoteLead: 'ผ่าน Cloudflare Tunnel (HTTPS) ไม่ต้องเปิดพอร์ตเราเตอร์ เข้าสู่ระบบด้วยลิงก์ใช้ครั้งเดียวจาก DM Discord', accessLink: 'การเข้าถึง',
  openFailed: 'เปิดไม่สำเร็จ', noCloudflared: 'ยังไม่ได้ติดตั้ง cloudflared (winget install Cloudflare.cloudflared)', stable: 'ที่อยู่นี้คงเดิมแม้แอปตั้งค่ารีสตาร์ต · Quick Tunnel ฟรีและไม่ต้องมีบัญชี แต่ Cloudflare ไม่รับประกันว่าจะใช้ได้ตลอด', newUrl: 'ขอที่อยู่ใหม่',
  loginTitle: 'เข้าสู่ระบบด้วย Discord', ready: 'พร้อมใช้', notReady: 'ยังไม่ได้ตั้งค่า',
  loginLead: 'ปุ่ม "เข้าสู่ระบบด้วย Discord" ใช้ OAuth2 ของ Discord (PKCE) แทนการพิมพ์ชื่อแล้วรอลิงก์ทาง DM · ต้องลงทะเบียนที่อยู่ด้านล่างใน Discord Developer Portal → แอป → OAuth2 → Redirects ให้ตรงทุกตัวอักษร',
  secretOk: 'ตั้ง Client Secret แล้ว (เก็บในเครื่องนี้ ไม่ขึ้น git)', secretMissing: 'ยังไม่มี Client Secret: ดับเบิลคลิก setup-discord-login.cmd บนคอมที่รันบอต แล้ววาง Client Secret จาก Developer Portal → OAuth2',
  redirects: 'Redirect ที่ต้องลงทะเบียน', funnelTitle: 'Tailscale Funnel (ที่อยู่ถาวรฟรี)', publicError: (e: string) => `ทางเข้าสาธารณะเปิดไม่ได้: ${e}`, checking: 'กำลังตรวจ Tailscale…',
  funnelError: (e: string) => `อ่านสถานะ Tailscale ไม่ได้: ${e}`, noTailscale: 'ยังไม่ได้ติดตั้ง Tailscale บนคอมนี้ (winget install Tailscale.Tailscale)', tailscaleDown: (b: string) => `Tailscale ยังไม่เชื่อมต่อ (${b}) · ลงชื่อเข้าใช้จากไอคอน Tailscale ที่ taskbar`,
  port443: (dns: string, proxy: string) => `พอร์ต 443 ของ ${dns} ใช้กับ ${proxy} อยู่แล้ว แอปจะไม่แก้ทับ`, funnelOn: 'เปิดอยู่ · เข้าจากข้างนอกได้ด้วย "เข้าสู่ระบบด้วย Discord" เท่านั้น', funnelOff: 'ปิดอยู่', mismatch: (u: string) => ` · ที่อยู่ที่บันทึกไว้ (${u}) ไม่ตรงกับเครื่องนี้`,
  closeFunnel: 'ปิด Funnel', openFunnel: 'เปิด Funnel', secretFirst: 'ตั้ง Client Secret ก่อน',
  notifyLead: 'สวิตช์ชุดนี้มีผลกับ owner ทุกคน · ปิดแล้วจะไม่ส่งข้อความนั้นให้ใครเลย · ถ้าจะปิดเฉพาะบางคนใช้ตารางรายคนด้านล่าง · ลิงก์เข้าสู่ระบบที่กดขอเองส่งเสมอ',
  notifyTitle: 'แจ้งเตือนทาง DM', thisPc: 'แอปบนคอมนี้',
  personal: 'รายคน', personalWho: 'owner',
  personalHelp: 'owner แต่ละคนปิดเรื่องที่ไม่อยากได้เองได้ · สวิตช์รวมด้านบนมาก่อนเสมอ ถ้าปิดไว้จะไม่มีใครได้เรื่องนั้น · ลิงก์เข้าสู่ระบบที่กดขอเองส่งเสมอ',
  personalKinds: { online: 'บอตออนไลน์', offline: 'บอตออฟไลน์', url: 'ที่อยู่ใหม่', request: 'คำขอคุย' },
  personalSaved: 'บันทึกการแจ้งเตือนแล้ว',
  autostart: 'เปิดแอปตั้งค่าเมื่อล็อกอิน Windows', autostartHelp: 'ถ้าคอมรีสตาร์ต แอปจะกลับมาเอง และส่งที่อยู่ใหม่ทาง DM ถ้าเปิด "เข้าถึงจากทุกที่" และ "แจ้งเมื่อที่อยู่สาธารณะเปลี่ยน" ไว้ · เปิดบอตพร้อมกันได้ที่หน้าบอต', autostartOn: 'แอปจะเปิดเองเมื่อล็อกอิน Windows', autostartOff: 'ปิดการเริ่มอัตโนมัติแล้ว',
  devices: 'อุปกรณ์ที่เข้าสู่ระบบ', revokeOthers: 'ออกจากทุกอุปกรณ์อื่น', thisDevice: 'อุปกรณ์นี้', onPc: 'บนคอมที่รันบอต', ip: (i: string) => `IP ${i}`, lastUsed: (t: string) => `ใช้ล่าสุด ${t}`, signOut: 'ออกจากระบบ', revoke: 'ถอนสิทธิ์',
  keyTitle: 'key ของคอมนี้', keyLead: 'ใช้ตอนเปิดแอปด้วย settings.cmd บนคอมที่รันบอตเท่านั้น ใช้ผ่านอินเทอร์เน็ตไม่ได้ ถ้าเปลี่ยน key ต้องเปิดแอปบนคอมใหม่ผ่าน settings.cmd', changeKey: 'เปลี่ยน key',
  rotateTitle: 'ขอที่อยู่ใหม่?', rotateText: (cloudflare: boolean, notify: boolean) => `ที่อยู่ปัจจุบันจะใช้ไม่ได้ทันที${cloudflare ? ' และหน้านี้จะหลุด เพราะคุณกำลังเข้าผ่าน Cloudflare' : ''}${notify ? ' · แอปจะส่งที่อยู่ใหม่ไปที่ DM ของ owner โดยไม่มีลิงก์เข้าสู่ระบบในข้อความ (ไม่เกิน 6 ครั้ง/ชม.)' : ' · การแจ้งที่อยู่ใหม่ทาง DM ปิดอยู่ ดูที่อยู่ใหม่ได้ในแอปบนคอมหรือทาง Funnel'}`,
  rotating: (dm: boolean) => `กำลังสร้างที่อยู่ใหม่${dm ? ' · ที่อยู่ใหม่จะส่งทาง DM' : ''}`,
  funnelTitleOn: 'เปิด Tailscale Funnel?', funnelText: (u: string) => `แอปจะเข้าได้จาก internet ที่ ${u || 'ที่อยู่ ts.net ของเครื่องนี้'} ผ่าน "เข้าสู่ระบบด้วย Discord" เท่านั้น · ถ้าที่อยู่ที่บันทึกไว้ไม่ตรง แอปจะถามก่อนแทนด้วยที่อยู่นี้ · อย่าลืมเพิ่ม redirect ของที่อยู่นี้ใน Discord Developer Portal`, funnelOkOn: 'เปิด',
  funnelCutOn: 'ใช้ที่อยู่ Funnel ใหม่?', funnelCutOff: 'ปิด Tailscale Funnel?', funnelDoneOn: 'เปิด Funnel แล้ว', funnelDoneOff: 'ปิด Funnel แล้ว', goOn: 'ทำต่อ',
  revokeTitle: 'ถอนสิทธิ์อุปกรณ์นี้?', revokeText: 'อุปกรณ์นั้นต้องเข้าสู่ระบบใหม่ (ด้วย Discord หรือลิงก์จาก DM)', revoked: 'ถอนสิทธิ์แล้ว',
  othersTitle: 'ออกจากทุกอุปกรณ์อื่น?', // Whose devices go: this button signs out every session but this one, the other owners' too (docs/ADR-020 D5).
  othersText: (others: string[]) => `ทุกอุปกรณ์ยกเว้นเครื่องนี้ต้องเข้าสู่ระบบใหม่${others.length ? ` · รวมอุปกรณ์ของ ${others.join(', ')} ด้วย: ถ้าต้องการออกเฉพาะอุปกรณ์ของคุณ ให้กดออกทีละเครื่องในรายการ` : ''}`, othersOk: 'ออกจากระบบทั้งหมด', othersDone: (n: unknown) => `ออกจากระบบแล้ว ${n} อุปกรณ์`,
  keyTitleAsk: 'เปลี่ยน key ของคอมนี้?', keyText: 'key เดิมจะใช้ไม่ได้ทันที ครั้งหน้าที่เปิดแอปบนคอมให้ใช้ settings.cmd', keyDone: 'เปลี่ยน key แล้ว',
} as const;
