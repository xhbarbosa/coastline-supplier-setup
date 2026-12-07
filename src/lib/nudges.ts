import { DAY } from './time';
import { ballWith, changeStepIds, currentStep, daysIdle, lastNudge } from '../store/selectors';
import { stepMeta } from '../store/steps';
import type { AppState, Nudge, Person, Supplier } from '../store/types';

export function nudgeMessage(s: Supplier): { subject: string; body: string; stepTitle: string; link: string; cta: string } {
  const step = currentStep(s);
  const owner = ballWith(s);
  const stepTitle = step ? stepMeta(step.id, s.connection?.method).title : 'your setup';
  const first = owner?.name.split(' ')[0] ?? 'there';
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const link = `${origin}/invite/${s.inviteToken ?? s.id}`;
  const started = s.steps.some((x) => x.status === 'done');
  let middle: string;
  if (s.stage === 'changes_requested' && s.changeRequest) {
    const ids = changeStepIds(s.changeRequest);
    const titles = ids.map((id) => `"${stepMeta(id, s.connection?.method).title}"`);
    middle = ids.length === 1
      ? `I asked for one change in your Coastline Living setup, on ${titles[0]}.`
      : `I asked for changes in your Coastline Living setup, on ${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}.`;
  } else if (step?.handOff) {
    middle = `${s.primary.name.split(' ')[0]} sent you one step of ${s.name}'s Coastline Living setup: "${stepTitle}". It's the only thing on your side.`;
  } else if (!started) {
    middle = `Your Coastline Living supplier setup is ready when you are. You can stop and come back any time.`;
  } else {
    middle = `Just a friendly reminder: your Coastline Living supplier setup is waiting on "${stepTitle}".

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

export function makeNudge(s: Supplier, now: number, auto: boolean, message?: string, opts?: { subject?: string; recipients?: Person[] }): Nudge | null {
  const to = ballWith(s);
  const step = currentStep(s);
  if (!to || !step) return null;
  const m = nudgeMessage(s);
  return { at: now, auto, to, recipients: opts?.recipients, stepId: step.id, message: message ?? m.body, subject: opts?.subject || m.subject, cta: m.cta };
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
