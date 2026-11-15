// The Thai words of the login and link pages. A page's own words live in their own file, so changing one does not
// change the file every page loads (docs/ADR-006).

export const LOGIN = {
  title: 'แอปตั้งค่าบอต', lead: 'สำหรับ owner ของบอตเท่านั้น', discord: 'เข้าสู่ระบบด้วย Discord',
  discordHelp: 'Discord ยืนยันว่าเป็นบัญชีของคุณ แอปตรวจแค่ว่าเป็น owner หรือไม่',
  dmTitle: 'หรือขอลิงก์เข้าสู่ระบบทาง DM', who: 'ชื่อผู้ใช้ Discord หรือ User ID', send: 'ส่งลิงก์ไปที่ DM',
  // docs/ADR-020 D4: through the public door with Login with Discord not set for that address, the page showed no way in and no word of why.
  noWay: 'จากที่อยู่นี้เข้าสู่ระบบไม่ได้ตอนนี้: Login with Discord ยังไม่ได้ตั้งไว้สำหรับที่อยู่นี้ · ใช้ลิงก์เข้าสู่ระบบที่บอตส่งให้ใน DM หรือเปิดแอปนี้บนคอมที่รันบอต',
  dmHelp: 'บอตจะส่งลิงก์ไปที่ DM ของคุณใน Discord · ใช้ได้ครั้งเดียว ภายในเวลาที่ตั้งไว้ (ค่าเริ่มต้น 15 นาที)',
  sent: 'ถ้าบัญชีนี้เป็น owner บอตจะส่งลิงก์ไปที่ DM ภายในไม่กี่วินาที เปิด Discord แล้วกดลิงก์นั้นได้เลย',
  sentHelp: 'ไม่ได้รับ DM? ตรวจว่าพิมพ์ชื่อถูก และเปิด Direct Messages จากสมาชิกเซิร์ฟเวอร์ไว้ใน Privacy Settings',
  reasons: {
    expired: 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่ได้ด้านล่าง', slow: 'เข้าบ่อยเกินไป รอสักครู่แล้วลองใหม่',
    key: 'key ของคอมนี้ถูกเปลี่ยนแล้ว เปิดแอปใหม่ผ่าน settings.cmd หรือเข้าสู่ระบบด้วย Discord', out: 'ออกจากระบบแล้ว',
    denied: 'บัญชี Discord นี้ไม่ใช่ owner ของบอต ให้ owner คนอื่นตั้งบทบาทของคุณเป็น Owner ที่หน้า "ผู้ใช้" ก่อน',
    failed: 'เข้าสู่ระบบด้วย Discord ไม่สำเร็จ ลองใหม่อีกครั้ง หรือขอลิงก์ทาง DM ด้านล่าง',
  } as Record<string, string>,
  linkTitle: 'ยืนยันการเข้าสู่ระบบ', linkLead: 'กดปุ่มด้านล่างเพื่อเข้าแอปตั้งค่าบอตบนอุปกรณ์นี้', linkButton: 'เข้าสู่ระบบ',
  linkHelp: 'ถ้าคุณไม่ได้ขอเข้าสู่ระบบ ปิดหน้านี้ได้เลย ลิงก์จะหมดอายุเอง', linkRetry: (e: string) => `${e} · ลิงก์ยังใช้ได้ กดอีกครั้งเพื่อลองใหม่`,
} as const;
