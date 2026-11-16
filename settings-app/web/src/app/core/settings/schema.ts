// Reads the settings schema (GET /api/schema) into a flat list of settings, each with its JSON Schema
// node and metadata, and picks the widget for each. No Angular: tests/settings/web-settings.test.ts runs it.
import { FIELD_TEXT } from '../i18n/text';

export type Option = { label?: string; help?: string; cost?: number; costFrom?: string; rank?: number; risk?: string; confirm?: string };
export type LeafMeta = {
  title: string; description: string; group?: string; restart?: string; risk?: string; store?: string; at?: string; unit?: string;
  widget?: string; options?: Record<string, Option>; locked?: string; internal?: boolean; tightenOnly?: boolean;
  // ADR-021: choices that are Claude Code's own (live), and those that fit another setting's value (each model's levels).
  live?: string; optionsBy?: { path: string; values: Record<string, string[]> };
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

// The choices of a setting, as the page shows them.
// "other": another setting and its value now, for an option whose cost is that of the value another setting
// holds (costFrom: the round's "as the bot" costs what the bot's model costs), and for choices that fit its value
// (optionsBy: the effort levels the chosen model takes, ADR-021).
// "current": the value now. One that is not among the choices (a model Claude Code no longer lists, a level the
// chosen model does not take) is shown as its own choice, said as such, so the field never shows blank.
export type OtherSetting = (path: string) => { leaf: Pick<Leaf, 'meta'>; value: unknown } | undefined;
export type Choice = { id: string; label: string; help?: string; cost?: number; risky: boolean; missing?: boolean };
export const optionsOf = (leaf: Pick<Leaf, 'node' | 'meta'>, other?: OtherSetting, current?: unknown): Choice[] => {
  const by = leaf.meta.optionsBy;
  const fits = by ? by.values?.[String(other?.(by.path)?.value)] : undefined;
  const ids = (leaf.node.enum ?? []).filter(id => !fits || fits.includes(id));
  const out: Choice[] = ids.map(id => {
    const o = leaf.meta.options?.[id] ?? {};
    const from = o.costFrom ? other?.(o.costFrom) : undefined;
    const cost = from ? from.leaf.meta.options?.[String(from.value)]?.cost : o.cost;
    return { id, label: o.label ?? id, help: o.help, cost, risky: o.risk === 'high' || o.risk === 'critical' };
  });
  if (leaf.meta.live && typeof current === 'string' && current && !ids.includes(current)) {
    const o = leaf.meta.options?.[current];
    out.push({ id: current, label: o?.label ?? current, help: (leaf.node.enum ?? []).length ? FIELD_TEXT.notOffered : FIELD_TEXT.noList, risky: false, missing: true });
  }
  return out;
};
// True when another setting's value leaves this one nothing to choose (a model with no effort levels).
export const noChoice = (leaf: Pick<Leaf, 'meta'>, other?: OtherSetting): boolean => {
  const by = leaf.meta.optionsBy;
  const fits = by ? by.values?.[String(other?.(by.path)?.value)] : undefined;
  return !!fits && fits.length === 0;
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

export const costLabel = (c: number) => (c >= 1 ? `${c}×` : `1/${Math.round(1 / c)}×`);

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
