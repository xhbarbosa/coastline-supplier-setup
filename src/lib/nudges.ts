import { DAY } from './time';
import { ballWith, currentStep, daysIdle, lastNudge, minutesLeft } from '../store/selectors';
import { stepMeta } from '../store/steps';
import type { AppState, Nudge, Supplier } from '../store/types';

export function nudgeMessage(s: Supplier): { subject: string; body: string; stepTitle: string; link: string } {
  const step = currentStep(s);
  const owner = ballWith(s);
  const stepTitle = step ? stepMeta(step.id, s.connection?.method).title : 'your setup';
  const mins = minutesLeft(s);
  const first = owner?.name.split(' ')[0] ?? 'there';
  const link = `#/setup/${s.id}/${step?.id ?? ''}`;
  return {
    subject: 'Quick nudge: your Coastline Living setup',
    stepTitle,
    link,
    body:
      `Hi ${first},\n\n` +
      `Just a friendly reminder: your Coastline Living supplier setup is waiting on "${stepTitle}". ` +
      `There's about ${mins} minute${mins === 1 ? '' : 's'} left in total.\n\n` +
      `Everything you've done so far is saved, so you can pick up right where you left off.\n\n` +
      `Thanks!\nDana Ruiz, Coastline Living`,
  };
}

export function makeNudge(s: Supplier, now: number, auto: boolean, message?: string): Nudge | null {
  const to = ballWith(s);
  const step = currentStep(s);
  if (!to || !step) return null;
  return { at: now, auto, to, stepId: step.id, message: message ?? nudgeMessage(s).body };
}

/** SDD §5.3: after TICK_DAYS, auto-nudge idle suppliers. */
export function runAutoNudges(state: AppState): AppState {
  const { autoNudge } = state.retailer;
  if (!autoNudge.enabled) return state;
  const now = state.now;
  return {
    ...state,
    suppliers: state.suppliers.map((s) => {
      if (s.stage === 'live' || s.stage === 'submitted') return s;
      const to = ballWith(s);
      if (!to || to.kind === 'retailer') return s;
      if (daysIdle(s, now) < autoNudge.afterDays) return s;
      const last = lastNudge(s);
      if (last && now - last.at <= 2 * DAY) return s;
      const n = makeNudge(s, now, true);
      if (!n) return s;
      return {
        ...s,
        nudges: [...s.nudges, n],
        timeline: [...s.timeline, { at: now, who: 'Coastline (auto)', text: `Sent an automatic nudge to ${to.name} about "${stepMeta(n.stepId, s.connection?.method).title}"` }],
      };
    }),
  };
}
