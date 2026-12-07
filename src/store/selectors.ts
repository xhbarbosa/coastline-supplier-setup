import { daysBetween } from '../lib/time';
import { DANA } from './seed';
import { stepMeta, visibleStepIds } from './steps';
import type { AppState, Method, Party, Persona, StepState, Supplier } from './types';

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

/** Before a method is picked, estimate with the persona's likely path so the number doesn't jump up later. */
const LIKELY_METHOD: Record<Persona, Method> = { small_brand: 'shopify', mid_distributor: 'ftp_theirs', large_distributor: 'edi' };

export function minutesLeft(s: Supplier): number {
  const m = s.connection?.method ?? (s.persona ? LIKELY_METHOD[s.persona] : 'shopify');
  return visibleStepIds(m)
    .map((id) => s.steps.find((x) => x.id === id))
    .filter((x): x is StepState => !!x && x.status !== 'done')
    .reduce((sum, x) => sum + stepMeta(x.id, m).est, 0);
}

export function lastNudge(s: Supplier) {
  return s.nudges.length ? s.nudges[s.nudges.length - 1] : undefined;
}

export function isBallWithSupplierSide(s: Supplier): boolean {
  const b = ballWith(s);
  return !!b && b.kind !== 'retailer';
}

export function boardSummary(state: AppState) {
  const { suppliers, now } = state;
  const waitingOnYou = suppliers.filter((s) => s.stage === 'submitted').length;
  const stalled = suppliers.filter((s) => isBallWithSupplierSide(s) && daysIdle(s, now) >= 2).length;
  const liveThisWeek = suppliers.filter((s) => s.stage === 'live' && s.liveAt && now - s.liveAt <= 7 * 86_400_000).length;
  return { waitingOnYou, stalled, liveThisWeek };
}

export function findSupplier(state: AppState, id: string | undefined) {
  return state.suppliers.find((s) => s.id === id);
}
