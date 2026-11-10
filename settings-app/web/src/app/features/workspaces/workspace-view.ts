// How a workspace and the switch in progress read on the page. No Angular: tests/settings/web-settings.test.ts runs it.
import type { Botctl, Workspaces } from '../../../../../lib/contract/app';
import { clock } from '../../core/i18n/text';
import { WORKSPACES } from '../../core/i18n/workspaces';

type Workspace = Workspaces['workspaces'][number];
type Op = NonNullable<Botctl['current']>;

const STATE_KIND: Record<string, string> = { running: '', done: 'ok', 'rolled-back': 'warn', failed: 'danger', interrupted: 'warn' };
const RECENT_MS = 30 * 60_000;
const templateLabel = (id: string) => WORKSPACES.templates.find(t => t.id === id)?.label ?? id;

export function workspaceRow(w: Workspace, switchable: boolean | undefined) {
  return {
    ...w,
    line: `${w.path}${w.template ? ` · ${templateLabel(w.template)}` : ''}`,
    problem: !w.valid ? WORKSPACES.invalid : !w.exists ? WORKSPACES.missing : null,
    canSwitch: !!switchable && !w.active && !!w.valid && !!w.exists,
    canMove: !!w.legacy && !!w.valid,
    canRemove: !w.active && !w.legacy,
  };
}

const stepText = (s: string) => {
  const step = (name: string) => WORKSPACES.steps[name] ?? name;
  return s.startsWith('rollback-') ? WORKSPACES.rollback(step(s.slice(9))) : step(s);
};

// The switch or move in progress, or the last one for a while, with its steps. null: nothing to say.
export function opView(ctl: Botctl | null, now = Date.now()) {
  const op: Op | null | undefined = ctl?.current;
  if (!ctl || !op || (op.state !== 'running' && op.state !== 'interrupted' && now - op.updatedAt > RECENT_MS)) return null;
  const k = WORKSPACES.kinds;
  const what = op.kind === 'switch' ? `${k['switch']} ${op.from} → ${op.to}` : `${k[op.kind] ?? op.kind} ${op.to ?? ''}`.trim();
  return {
    kind: STATE_KIND[op.state] ?? '',
    head: `${what}: ${WORKSPACES.states[op.state] ?? op.state} · ${clock(op.updatedAt)}`,
    error: op.error ?? null,
    interrupted: op.state === 'interrupted',
    running: op.state === 'running',
    canContinue: op.kind === 'switch',
    continueLabel: WORKSPACES.goOn(op.to ?? ''),
    backLabel: WORKSPACES.goBack(op.kind === 'switch' ? (op.from ?? '') : ''),
    steps: op.steps.map(s => ({ text: stepText(s.step), ok: !!s.ok, note: s.note ?? null, at: clock(s.at) })),
    limit: ctl.limit ? WORKSPACES.limit(Math.max(0, ctl.limit.max - ctl.limit.used), ctl.limit.max) : '',
  };
}
