import { daysBetween } from '../lib/time';
import { DANA } from './seed';
import { stepMeta, visibleStepIds } from './steps';
import type { AppState, Party, StepId, StepState, Supplier } from './types';

export function visibleSteps(s: Supplier): StepState[] {
  const ids = visibleStepIds(s.connection?.method);
  return ids.map((id) => s.steps.find((x) => x.id === id)!).filter(Boolean);
}

export function currentStep(s: Supplier): StepState | undefined {
  return visibleSteps(s).find((x) => x.status !== 'done');
}

/** SDD §5.2: owner of the first non-done step; retailer when submitted; none when live or declined. */
export function ballWith(s: Supplier): Party | null {
  if (s.stage === 'live' || s.stage === 'declined') return null;
  if (s.stage === 'submitted') return DANA;
  return currentStep(s)?.owner ?? DANA;
}

export function daysIdle(s: Supplier, now: number): number {
  return daysBetween(s.lastActivityAt, now);
}

export function progress(s: Supplier): { done: number; total: number } {
  const v = visibleSteps(s);
  return { done: v.filter((x) => x.status === 'done').length, total: v.length };
}

export function blockingCount(s: Supplier): number {
  return s.issues.filter((i) => i.severity === 'blocking' && !i.chosenFixId).length;
}
export function warningCount(s: Supplier): number {
  const fromIssues = s.issues.filter((i) => i.severity === 'warning' && !i.chosenFixId).length;
  return fromIssues + (s.seedSummary?.warnings.length ?? 0);
}

/** the steps a change request reopened (older requests had just one) */
export function changeStepIds(cr: NonNullable<Supplier['changeRequest']>): StepId[] {
  return cr.stepIds?.length ? cr.stepIds : [cr.stepId];
}

export function lastNudge(s: Supplier) {
  return s.nudges.length ? s.nudges[s.nudges.length - 1] : undefined;
}

export function isBallWithSupplierSide(s: Supplier): boolean {
  const b = ballWith(s);
  return !!b && b.kind !== 'retailer';
}

export function findSupplier(state: AppState, id: string | undefined) {
  return state.suppliers.find((s) => s.id === id);
}

/**
 * The supplier sent the setup again after Coastline asked for changes: which steps, when, and the note.
 * Older rows have no `answeredChange`, so fall back to the timeline ("Requested changes on …" then "Sent the setup …").
 */
export function answeredChange(s: Supplier): { titles: string[]; message?: string; answeredAt: number; who?: string } | null {
  if (s.stage !== 'submitted') return null;
  let sentIdx = -1;
  s.timeline.forEach((e, i) => { if (e.text.startsWith('Sent the setup to Coastline')) sentIdx = i; });
  const sent = s.timeline[sentIdx];
  if (s.answeredChange) {
    return { titles: s.answeredChange.stepIds.map((id) => stepMeta(id, s.connection?.method).title), message: s.answeredChange.message, answeredAt: s.answeredChange.answeredAt, who: sent?.who };
  }
  if (!sent) return null;
  for (let i = sentIdx - 1; i >= 0; i--) {
    const t = s.timeline[i]!.text;
    if (t.startsWith('Sent the setup to Coastline')) return null;
    if (t.startsWith('Requested changes on')) {
      const titles = [...t.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
      return titles.length ? { titles, answeredAt: sent.at, who: sent.who } : null;
    }
  }
  return null;
}
