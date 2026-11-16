// The Thai words for the effort levels Claude Code names today (ADR-021 point 2a): a translation, not a list of
// choices. The choices are the levels Claude Code says each model takes (lib/settings/live-options.ts); a level it
// adds later shows under its own name and asks first. The one file of the app that writes the levels' names
// (docs/ADR-022 stage S3, tests/arch/baseline.literals.json effort-sets).
const EFFORT_WORDS: Readonly<Record<string, { label: string; help: string }>> = {
  low: { label: 'ต่ำ', help: 'งานสั้นและง่าย เช่น ตอบคำถามทั่วไป ประหยัดโควตาที่สุด' },
  medium: { label: 'กลาง', help: 'งานทั่วไป เช่น สรุปเรื่อง แก้โค้ดเล็ก ๆ' },
  high: { label: 'สูง', help: 'งานที่ต้องคิดหลายขั้น เช่น หาสาเหตุบั๊ก วางแผนงาน' },
  xhigh: { label: 'สูงมาก', help: 'งานยากที่พลาดไม่ได้ เช่น ออกแบบระบบ กินโควตามาก' },
  max: { label: 'สูงสุด', help: 'งานที่ยากที่สุดเท่านั้น ไม่ควรเปิดทิ้งไว้ กินโควตามากที่สุด' },
}

// A level's words, or undefined for one Claude Code added after these were written.
export const effortWords = (level: string): { label: string; help: string } | undefined => (Object.hasOwn(EFFORT_WORDS, level) ? EFFORT_WORDS[level] : undefined)
