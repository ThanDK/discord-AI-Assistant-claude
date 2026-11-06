// The permissions form's data. No Angular: tests/settings/web-settings.test.ts runs it. The server decides
// what is too broad and asks through a 428: nothing here judges a rule.
export type ListId = 'allow' | 'ask' | 'deny';
export type PermissionDraft = { presets: Record<string, string>; custom: Record<ListId, string[]> };
type Saved = { presets: Record<string, { mode: string }>; custom: Record<ListId, string[]> };

export const draftOf = (p: Saved): PermissionDraft => ({
  presets: Object.fromEntries(Object.entries(p.presets).map(([k, v]) => [k, v.mode])),
  custom: { allow: [...p.custom.allow], ask: [...p.custom.ask], deny: [...p.custom.deny] },
});

export const sameDraft = (a: PermissionDraft, b: PermissionDraft) => JSON.stringify(a) === JSON.stringify(b);

// The draft with one more rule, or null when it is empty or already there.
export function withRule(d: PermissionDraft, list: ListId, raw: string): PermissionDraft | null {
  const rule = raw.trim();
  if (!rule || d.custom[list].includes(rule)) return null;
  return { ...d, custom: { ...d.custom, [list]: [...d.custom[list], rule] } };
}

export const withoutRule = (d: PermissionDraft, list: ListId, rule: string): PermissionDraft => ({
  ...d, custom: { ...d.custom, [list]: d.custom[list].filter(r => r !== rule) },
});
