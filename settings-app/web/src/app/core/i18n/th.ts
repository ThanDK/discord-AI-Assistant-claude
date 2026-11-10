// The words every page needs from the API client: error messages and the confirm dialog. The role page's
// words are in roles.ts, and every other page's in its own file here (docs/ADR-006).

const STATUS: Record<number, string> = {
  0: 'เชื่อมต่อแอปไม่ได้ ค่าที่กรอกยังอยู่ ลองใหม่อีกครั้ง',
  401: 'กรุณาเข้าสู่ระบบ',
  404: 'ไม่พบสิ่งที่ขอ',
  413: 'ข้อมูลใหญ่เกินไป',
  421: 'ที่อยู่นี้ไม่ได้ลงทะเบียนกับแอปแล้ว (ที่อยู่สำหรับ Login with Discord เปลี่ยนไป) · เปิดแอปจากที่อยู่ใหม่หรือบนคอม',
  429: 'ส่งบ่อยเกินไป รอสักครู่แล้วลองใหม่',
  500: 'เกิดข้อผิดพลาดภายในแอป',
  502: 'สคริปต์ของแอปตอบผิดรูปแบบ',
};

export const TH = {
  errors: {
    status: (code: number) => STATUS[code] ?? `เกิดข้อผิดพลาด (${code})`,
    badAnswer: 'แอปตอบผิดรูปแบบ อาจเป็นเพราะเปิดหน้าเว็บรุ่นเก่าค้างไว้ ลองโหลดหน้าใหม่',
  },
  confirm: { title: 'ยืนยันก่อนบันทึก', titleOf: (t: string) => `${t}: ยืนยันก่อนบันทึก`, ok: 'ยืนยันและบันทึก', cancel: 'ยกเลิก' },
} as const;
