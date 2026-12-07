import { DAY } from './time';
import { ballWith, currentStep, daysIdle, lastNudge, minutesLeft } from '../store/selectors';
import { stepMeta } from '../store/steps';
import type { AppState, Nudge, Supplier } from '../store/types';

export function nudgeMessage(s: Supplier): { subject: string; body: string; stepTitle: string; link: string; cta: string } {
  const step = currentStep(s);
  const owner = ballWith(s);
  const stepTitle = step ? stepMeta(step.id, s.connection?.method).title : 'your setup';
  const mins = minutesLeft(s);
  const first = owner?.name.split(' ')[0] ?? 'there';
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const link = `${origin}/invite/${s.inviteToken ?? s.id}`;
  const est = step ? stepMeta(step.id, s.connection?.method).est : mins;
  const started = s.steps.some((x) => x.status === 'done');
  const left = `about ${mins} minute${mins === 1 ? '' : 's'}`;
  let middle: string;
  if (s.stage === 'changes_requested' && s.changeRequest) {
    middle = `I asked for one change in your Coastline Living setup, on "${stepTitle}". It should only take a few minutes.`;
  } else if (step?.handOff) {
    middle = `${s.primary.name.split(' ')[0]} sent you one step of ${s.name}'s Coastline Living setup: "${stepTitle}". It takes about ${est} minute${est === 1 ? '' : 's'}, and it's the only thing on your side.`;
  } else if (!started) {
    middle = `Your Coastline Living supplier setup is ready when you are. It takes ${left}, and you can stop and come back any time.`;
  } else {
    middle = `Just a friendly reminder: your Coastline Living supplier setup is waiting on "${stepTitle}". There's ${left} left in total.

Everything you've done so far is saved, so you can pick up right where you left off.`;
  }
  return {
    subject: step?.handOff ? `Quick nudge: one step for ${s.name}'s Coastline setup` : 'Quick nudge: your Coastline Living setup',
    stepTitle,
    link,
    cta: !started && !step?.handOff ? 'Start your setup' : step?.handOff ? `Open this step: ${stepTitle}` : `Continue where you left off: ${stepTitle}`,
    body: `Hi ${first},

${middle}

Thanks!
Dana Ruiz, Coastline Living`,
  };
}

export function makeNudge(s: Supplier, now: number, auto: boolean, message?: string): Nudge | null {
  const to = ballWith(s);
  const step = currentStep(s);
  if (!to || !step) return null;
  const m = nudgeMessage(s);
  return { at: now, auto, to, stepId: step.id, message: message ?? m.body, subject: m.subject, cta: m.cta };
}

/** SDD §5.3: after TICK_DAYS, auto-nudge idle suppliers. */
export function runAutoNudges(state: AppState): AppState {
  const { autoNudge } = state.retailer;
  if (!autoNudge.enabled) return state;
  const now = state.now;
  return {
    ...state,
    suppliers: state.suppliers.map((s) => {
      if (s.stage === 'live' || s.stage === 'submitted' || s.stage === 'declined') return s;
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
