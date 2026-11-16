// Reads the settings schema (GET /api/schema) into a flat list of settings, each with its JSON Schema
// node and metadata, and picks the widget for each. No Angular: tests/settings/web-settings.test.ts runs it.
import { FIELD_TEXT } from '../i18n/text';

// cost: what a model costs next to the unit model (the overview's check of a dear model); means: the full id a model
// value means today by Claude Code's list ("opus" and "default" can both mean one model).
export type Option = { label?: string; help?: string; cost?: number; rank?: number; risk?: string; confirm?: string; means?: string };
// The choices that may be picked while another setting holds a value, and why the others may not.
// reasons: a reason of a choice's own, for one that may never be picked (a subagent model the app cannot price).
type Allowed = { allowed: string[]; reason: string; reasons?: Record<string, string> };
export type LeafMeta = {
  title: string; description: string; group?: string; restart?: string; risk?: string; store?: string; at?: string; unit?: string;
  widget?: string; options?: Record<string, Option>; locked?: string; internal?: boolean; tightenOnly?: boolean;
  // ADR-021, ADR-022 S3: a setting whose choices are Claude Code's own: a model (the bot's own, a command's subagent,
  // the advisor) or the effort paired with the model setting at `of`. optionsBy: the choices that fit another
  // setting's value (each model's levels). allowedBy: those that may be picked next to another setting's value (the
  // round's models next to the bot's), the others offered and not to be picked. note: why there is nothing to choose
  // but the app's own values. visibleWhen: shown only while the two settings name different models, or while it holds
  // a value other than its default (draft.ts shows).
  live?: { kind: 'model'; use: 'all' | 'helper' | 'advisor' } | { kind: 'effort'; of: string };
  optionsBy?: { path: string; values: Record<string, string[]> };
  allowedBy?: { path: string; rows: Record<string, Allowed>; otherwise: Allowed };
  note?: string;
  visibleWhen?: { path: string; differsFrom: string };
};
export type JsonNode = {
  title?: string; description?: string; type?: string; enum?: string[]; minimum?: number; maximum?: number; exclusiveMinimum?: number; exclusiveMaximum?: number;
  minLength?: number; maxLength?: number; maxItems?: number; pattern?: string; items?: JsonNode; properties?: Record<string, JsonNode>; required?: string[];
  additionalProperties?: JsonNode; propertyNames?: JsonNode; [extra: string]: unknown;
};
export type Leaf = { path: string; node: JsonNode; meta: LeafMeta; group: string };
export type Group = { id: string; title: string; description: string };

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype']);
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';

export function getAt(obj: unknown, path: string): unknown {
  let cur = obj;
  for (const k of path.split('.')) {
    if (!isObject(cur) || BAD_KEY.has(k) || !Object.hasOwn(cur, k)) return undefined;
    cur = cur[k];
  }
  return cur;
}
export function setAt(obj: unknown, path: string, value: unknown): void {
  const keys = path.split('.');
  let cur = obj as Record<string, unknown>;
  keys.forEach((k, i) => {
    if (BAD_KEY.has(k)) throw new Error(`bad key in ${path}`);
    if (i === keys.length - 1) { cur[k] = value; return; }
    if (!isObject(cur[k]) || Array.isArray(cur[k])) cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  });
}

function metaOf(node: JsonNode | undefined, path: string): LeafMeta {
  const meta: Record<string, unknown> = { title: node?.title ?? path, description: node?.description ?? '' };
  for (const [k, v] of Object.entries(node ?? {})) if (k.startsWith('x-')) meta[k.slice(2)] = v;
  return meta as LeafMeta;
}

// A section is a plain object with properties and no metadata; anything else is a setting. A node the
// page doesn't know still becomes a leaf, so a new schema entry always renders.
export function leavesOf(info: { jsonSchema?: unknown } | null): Leaf[] {
  const out: Leaf[] = [];
  const walk = (node: JsonNode | undefined, prefix: string[]) => {
    for (const [k, child] of Object.entries(node?.properties ?? {})) {
      const path = [...prefix, k];
      if (child && typeof child === 'object' && !('x-scope' in child) && child.type === 'object' && child.properties) { walk(child, path); continue; }
      const p = path.join('.');
      const meta = metaOf(child, p);
      out.push({ path: p, node: child ?? {}, meta, group: meta.group ?? path[0] });
    }
  };
  walk(info?.jsonSchema as JsonNode | undefined, []);
  return out;
}

export function groupsOf(info: { groups?: { id: string; title: string; description?: string }[] } | null, leaves: Leaf[]): Group[] {
  const list: Group[] = (info?.groups ?? []).map(g => ({ id: g.id, title: g.title, description: g.description ?? '' }));
  for (const l of leaves) if (!list.some(g => g.id === l.group)) list.push({ id: l.group, title: l.group, description: '' });
  return list;
}

export type Widget = 'locked' | 'toggle' | 'choice' | 'seg' | 'number' | 'text' | 'list' | 'records' | 'json';
const WIDGETS: readonly string[] = ['locked', 'toggle', 'choice', 'seg', 'number', 'text', 'list', 'records', 'json'];
export function widgetOf(leaf: Pick<Leaf, 'node' | 'meta'>): Widget {
  const n = leaf.node ?? {};
  const m = leaf.meta ?? ({} as LeafMeta);
  if (m.locked) return 'locked';
  if (m.widget && WIDGETS.includes(m.widget)) return m.widget as Widget;
  if (n.type === 'boolean') return 'toggle';
  if (Array.isArray(n.enum)) return Object.values(m.options ?? {}).some(o => o?.help) ? 'choice' : 'seg';
  if (n.type === 'integer' || n.type === 'number') return 'number';
  if (n.type === 'string') return 'text';
  if (n.type === 'array' && n.items?.type === 'string') return 'list';
  return 'json';
}

// What the owner has to do or will be asked after changing a field. It shows once the field is changed:
// repeated on every field all the time it says nothing. On this PC a critical setting asks nothing more.
export function changeNotes(meta: LeafMeta, local: boolean): { text: string; kind: string }[] {
  const out: { text: string; kind: string }[] = [];
  if (meta.restart === 'bot') out.push({ text: FIELD_TEXT.badgeBot, kind: 'owner' });
  if (meta.restart === 'app') out.push({ text: FIELD_TEXT.badgeApp, kind: 'owner' });
  if (meta.restart === 'tunnel') out.push({ text: FIELD_TEXT.badgeTunnel, kind: 'warn' });
  if (meta.risk === 'high') out.push({ text: FIELD_TEXT.badgeHigh, kind: 'warn' });
  if (meta.risk === 'critical' && !local) out.push({ text: FIELD_TEXT.badgeCritical, kind: 'danger' });
  return out;
}

// An own entry of a table from the schema, never one every object has: "constructor" is a name a model may have.
const entry = <T>(table: Record<string, T> | undefined, key: unknown): T | undefined =>
  table && Object.hasOwn(table, String(key)) ? table[String(key)] : undefined;

// Whether a live setting's choices hold Claude Code's list: a model's options name the model each value means, an
// effort's table has a row for each model. Without one only the app's own values are offered ('', 'inherit', 'off'),
// and a stored value is not "no longer offered": nobody has asked. A note (the advisor's) then says why.
const hasList = (meta: LeafMeta): boolean =>
  Object.values(meta.options ?? {}).some(o => !!o?.means) || Object.keys(meta.optionsBy?.values ?? {}).length > 0;

// The choices of a setting, as the page shows them.
// "other": another setting and its value now, for the choices that fit its value (optionsBy: the effort levels the
// chosen model takes, ADR-021) and those that may be picked next to it (allowedBy: a round model dearer than the
// bot's is offered, cannot be picked, and says why).
// "current": the value now. One that is not among the choices (a model Claude Code no longer lists, a level the
// chosen model does not take) is shown as its own choice, said as such, so the field never shows blank: "gone" when
// Claude Code's list does not have it, "unlisted" when there is no list to look in (the stored value stays). A
// current value that may not be picked now still shows as chosen: only a new pick is checked (ADR-022 S3).
export type OtherSetting = (path: string) => { leaf: Pick<Leaf, 'meta'>; value: unknown } | undefined;
// The choices that may be picked while the setting at allowedBy.path holds its value now: that value's row, or
// `otherwise` for a value no row names. Undefined when any choice may be picked.
const allowedNow = (meta: LeafMeta, other?: OtherSetting): Allowed | undefined => {
  const by = meta.allowedBy;
  return by ? (entry(by.rows, other?.(by.path)?.value) ?? by.otherwise) : undefined;
};
export type Choice = { id: string; label: string; help?: string; risky: boolean; blocked?: string; missing?: 'gone' | 'unlisted' };
export const optionsOf = (leaf: Pick<Leaf, 'node' | 'meta'>, other?: OtherSetting, current?: unknown): Choice[] => {
  const by = leaf.meta.optionsBy;
  const fits = by ? entry(by.values, other?.(by.path)?.value) : undefined;
  const ids = (leaf.node.enum ?? []).filter(id => !fits || fits.includes(id));
  const may = allowedNow(leaf.meta, other);
  const out: Choice[] = ids.map(id => {
    const o = entry(leaf.meta.options, id) ?? {};
    return { id, label: o.label ?? id, help: o.help, risky: o.risk === 'high' || o.risk === 'critical', ...(may && !may.allowed.includes(id) ? { blocked: entry(may.reasons, id) ?? may.reason } : {}) };
  });
  if (leaf.meta.live && typeof current === 'string' && current && !ids.includes(current)) {
    const o = entry(leaf.meta.options, current);
    const listed = hasList(leaf.meta);
    out.push({ id: current, label: o?.label ?? current, help: listed ? FIELD_TEXT.notOffered : leaf.meta.note ? undefined : FIELD_TEXT.noList, risky: false, missing: listed ? 'gone' : 'unlisted' });
  }
  return out;
};
// True when another setting's value leaves this one nothing to choose (a model with no effort levels).
export const noChoice = (leaf: Pick<Leaf, 'meta'>, other?: OtherSetting): boolean => {
  const by = leaf.meta.optionsBy;
  const fits = by ? entry(by.values, other?.(by.path)?.value) : undefined;
  return !!fits && fits.length === 0;
};
// Whether a field shows now. One with visibleWhen (the round's effort) shows only while the setting at `path` names
// a model other than the one the setting at `differsFrom` names, by each option's `means`: a value with none (the
// round's "inherit") names no model, and a value the list does not hold names itself. Only the default is ever
// hidden: the page shows a field while it holds another value (draft.ts shows), as that value is used.
export const visibleOf = (leaf: Pick<Leaf, 'meta'>, other?: OtherSetting): boolean => {
  const when = leaf.meta.visibleWhen;
  if (!when) return true;
  const mine = other?.(when.path);
  const means = mine ? entry(mine.leaf.meta.options, mine.value)?.means : undefined;
  if (!means) return false;
  const theirs = other?.(when.differsFrom);
  return !theirs || means !== (entry(theirs.leaf.meta.options, theirs.value)?.means ?? String(theirs.value));
};

// A number's limits with its unit, or nothing when it has none.
export function rangeText(min: number | undefined, max: number | undefined, meta: LeafMeta): string {
  if (min === undefined && max === undefined) return '';
  return `${min ?? '…'}–${max ?? '…'}${meta.unit ? ` ${meta.unit}` : ''}${meta.tightenOnly ? FIELD_TEXT.tighten : ''}`;
}

// Short text for a value in dialogs and read-only fields.
export function show(v: unknown, leaf?: Pick<Leaf, 'meta'>): string {
  if (v === undefined || v === null) return FIELD_TEXT.notSet;
  if (typeof v === 'boolean') return v ? FIELD_TEXT.on : FIELD_TEXT.off;
  const opt = leaf?.meta?.options?.[String(v)];
  if (opt?.label) return opt.label;
  if (Array.isArray(v)) return v.length ? v.join(', ') : FIELD_TEXT.empty;
  if (typeof v === 'object') return Object.keys(v).length ? JSON.stringify(v) : FIELD_TEXT.empty;
  if (v === '') return FIELD_TEXT.empty;
  return `${v}${leaf?.meta?.unit ? ` ${leaf.meta.unit}` : ''}`;
}

// A setting's value by the name the pages give it outside its field (the overview's badges and checks): Claude Code's
// name for a model, a level's Thai word, the app's own words (for '', "Claude Code chooses"); the value itself when no
// choice names it (no list from Claude Code, or a value it does not list). Before the schema has come, the value as it
// is: '' then says nothing, not show()'s word for an empty value.
export const valueName = (leaf: Pick<Leaf, 'meta'> | undefined, v: unknown): string => (leaf || typeof v !== 'string' ? show(v, leaf) : v);

// The page that shows each group with a field. tests/settings/web-settings.test.ts fails until a new
// group with a field has a line here.
export const PAGE_OF_GROUP: Record<string, string> = { bot: 'bot', access: 'people', remote: 'access', notify: 'access', devlog: 'logs', director: 'director', progress: 'director', workers: 'workers' };

// What the list and records widgets accept, the same checks as the schema's patterns, so a typo shows at
// once. The server validates the whole value again on save. Each returns the new value or a Thai error.
export type Added<T> = { value: T } | { error: string } | { duplicate: true };

export function addListItem(leaf: Leaf, current: unknown, raw: string): Added<string[]> | null {
  const v = raw.trim();
  if (!v) return null;
  const list = Array.isArray(current) ? (current as string[]) : [];
  if (list.includes(v)) return { duplicate: true };
  const min = leaf.node.items?.minLength;
  if (min && v.length < min) return { error: FIELD_TEXT.listShort(leaf.meta.title, min) };
  return { value: [...list, v] };
}

export type RecordColumn = { name: string; title: string; maxLength?: number; optional: boolean };
export const recordColumns = (leaf: Leaf): RecordColumn[] => {
  const item = leaf.node.additionalProperties ?? {};
  return Object.entries(item.properties ?? {}).map(([name, p]) => ({ name, title: p.title ?? name, maxLength: p.maxLength, optional: !(item.required ?? []).includes(name) }));
};
export const recordKeyTitle = (leaf: Leaf) => leaf.node.propertyNames?.title ?? 'id';
export const recordRows = (value: unknown): [string, Record<string, unknown>][] =>
  Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, Record<string, unknown>>) : {});

export function addRecord(leaf: Leaf, current: unknown, rawKey: string, inputs: Record<string, string>): Added<Record<string, unknown>> {
  const keyNode = leaf.node.propertyNames ?? {};
  const item = leaf.node.additionalProperties ?? {};
  const keyTitle = recordKeyTitle(leaf);
  const key = rawKey.trim();
  if (!key) return { error: FIELD_TEXT.recordKeyFirst(keyTitle) };
  if (keyNode.pattern && !new RegExp(keyNode.pattern).test(key)) return { error: FIELD_TEXT.recordKeyBad(keyTitle, key, keyNode.description ?? FIELD_TEXT.recordKeyHelp) };
  const rows = Object.fromEntries(recordRows(current));
  if (Object.hasOwn(rows, key)) return { error: FIELD_TEXT.recordDup(key) };
  const entry: Record<string, string> = {};
  for (const [name, raw] of Object.entries(inputs)) {
    const p = item.properties?.[name] ?? {};
    const v = raw.trim();
    if (!v) continue;
    if (p.pattern && !new RegExp(p.pattern).test(v)) return { error: FIELD_TEXT.recordValueBad(p.title ?? name, v) };
    entry[name] = v;
  }
  const missing = (item.required ?? []).find(n => !entry[n]);
  if (missing) return { error: FIELD_TEXT.recordKeyFirst(item.properties?.[missing]?.title ?? missing) };
  return { value: { ...rows, [key]: entry } };
}
