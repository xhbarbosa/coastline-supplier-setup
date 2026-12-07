import { DAY } from '../lib/time';
import { deriveShopifyProducts } from '../lib/shopify/flow';
import { makeNudge, runAutoNudges } from '../lib/nudges';
import { DANA, makeSeed } from './seed';
import { OUTSIDE_FIX, stepMeta, visibleStepIds, STEP_ORDER } from './steps';
import { currentStep } from './selectors';
import type {
  AppState, Method, Party, Person, Requirements, StepId, StepState, Supplier, Persona,
} from './types';

export interface InviteDraft {
  company: string; contactName: string; email: string; persona?: Persona;
  requirements: Requirements; note: string;
  /** chosen by the caller so it can email the link right after */
  token?: string;
}

export type Action =
  | { type: 'RESET' }
  /** Replace state (or some suppliers) with what the server has. */
  | { type: 'HYDRATE'; state: AppState }
  | { type: 'MERGE_SUPPLIERS'; suppliers: Supplier[]; now?: number }
  | { type: 'ADVANCE_CLOCK'; to: number }
  | { type: 'TICK_DAYS'; n: number }
  | { type: 'SET_AUTONUDGE'; enabled?: boolean; afterDays?: number }
  | { type: 'SEND_INVITE'; draft: InviteDraft }
  | { type: 'START_STEP'; id: string; stepId: StepId }
  | { type: 'COMPLETE_STEP'; id: string; stepId: StepId; who?: string; text?: string }
  | { type: 'HAND_OFF'; id: string; stepIds: StepId[]; to: Party; note?: string; by: string; shareId: string }
  | { type: 'TAKE_BACK'; id: string; stepId: StepId; by: Party }
  | { type: 'SET_METHOD'; id: string; method: Method; who?: string }
  | { type: 'NUDGE'; id: string; auto: boolean; message?: string; subject?: string; recipients?: Person[] }
  | { type: 'ADD_ACTIVE_MS'; id: string; stepId: StepId; ms: number }
  | { type: 'SUBMIT'; id: string; who?: string; minutes: number }
  | { type: 'APPROVE'; id: string }
  | { type: 'REQUEST_CHANGES'; id: string; stepIds: StepId[]; message: string; outside?: boolean }
  | { type: 'DECLINE'; id: string; message: string }
  | { type: 'REOPEN'; id: string }
  /** Generic supplier update used by step screens (Shopify install, FTP test, fixes, …). */
  | { type: 'UPDATE_SUPPLIER'; id: string; patch: Partial<Supplier> | ((s: Supplier) => Partial<Supplier>); event?: { who: string; text: string }; activity?: boolean };

function mapSupplier(state: AppState, id: string, fn: (s: Supplier) => Supplier): AppState {
  return { ...state, suppliers: state.suppliers.map((s) => (s.id === id ? fn(s) : s)) };
}

function touch(s: Supplier, now: number, who?: string, text?: string): Supplier {
  return {
    ...s,
    lastActivityAt: now,
    timeline: who && text ? [...s.timeline, { at: now, who, text }] : s.timeline,
  };
}

function setStep(s: Supplier, stepId: StepId, fn: (st: StepState) => StepState): Supplier {
  return { ...s, steps: s.steps.map((st) => (st.id === stepId ? fn(st) : st)) };
}

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

const COLORS = ['#B45309', '#4D7C0F', '#1D4ED8', '#0E7490', '#7C3AED', '#BE185D', '#C2410C', '#0F766E'];

export function reducer(state: AppState, a: Action): AppState {
  const now = state.now;
  switch (a.type) {
    case 'RESET':
      return makeSeed();

    case 'HYDRATE':
      return a.state;

    case 'MERGE_SUPPLIERS': {
      const byId = new Map(a.suppliers.map((x) => [x.id, x]));
      const kept = state.suppliers.map((x) => byId.get(x.id) ?? x);
      const added = a.suppliers.filter((x) => !state.suppliers.some((y) => y.id === x.id));
      return { ...state, now: Math.max(state.now, a.now ?? 0), suppliers: [...added, ...kept] };
    }

    case 'ADVANCE_CLOCK':
      return { ...state, now: Math.max(state.now, a.to) };

    case 'TICK_DAYS':
      return runAutoNudges({ ...state, now: state.now + a.n * DAY });

    case 'SET_AUTONUDGE':
      return {
        ...state,
        retailer: {
          ...state.retailer,
          autoNudge: {
            enabled: a.enabled ?? state.retailer.autoNudge.enabled,
            afterDays: a.afterDays ?? state.retailer.autoNudge.afterDays,
          },
        },
      };

    case 'SEND_INVITE': {
      const d = a.draft;
      const id = d.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.floor(now / 1000).toString(36).slice(-4);
      const primary: Party = { name: d.contactName, email: d.email, kind: 'supplier' };
      const supplier: Supplier = {
        id, inviteToken: d.token ?? crypto.randomUUID(), name: d.company, initials: initialsOf(d.company), color: COLORS[state.suppliers.length % COLORS.length]!,
        persona: d.persona,
        contacts: {}, teammates: [], primary, requirements: d.requirements, inviteNote: d.note,
        stage: 'invited',
        steps: STEP_ORDER.map((sid) => ({ id: sid, group: stepMeta(sid).group, status: 'todo', owner: primary, activeMs: 0 })),
        mapping: [], issues: [], products: [],
        timeline: [{ at: now, who: DANA.name, text: `Invited ${d.company} (${d.contactName})` }],
        lastActivityAt: now, nudges: [], invitedAt: now,
      };
      return { ...state, suppliers: [supplier, ...state.suppliers] };
    }

    case 'START_STEP':
      return mapSupplier(state, a.id, (s) => {
        const st = s.steps.find((x) => x.id === a.stepId);
        if (!st || st.status !== 'todo') return s;
        const next = setStep(s, a.stepId, (x) => ({ ...x, status: 'in_progress' }));
        const wasInvited = s.stage === 'invited';
        return {
          ...touch(next, now, wasInvited ? s.primary.name : undefined, wasInvited ? 'Opened the setup' : undefined),
          stage: wasInvited ? 'in_progress' : s.stage,
        };
      });

    case 'COMPLETE_STEP':
      return mapSupplier(state, a.id, (s) => {
        const next = setStep(s, a.stepId, (x) => ({ ...x, status: 'done' }));
        return {
          ...touch(next, now, a.text ? a.who ?? s.primary.name : undefined, a.text),
          stage: s.stage === 'invited' ? 'in_progress' : s.stage,
        };
      });

    case 'HAND_OFF':
      return mapSupplier(state, a.id, (s) => {
        const to: Party = { ...a.to, kind: 'teammate' };
        let next = s;
        for (const stepId of a.stepIds) {
          // a step sent again is open for them: it counts as done once they send it back
          next = setStep(next, stepId, (x) => ({
            ...x, owner: to, status: x.status === 'done' ? 'in_progress' : x.status, handOff: { to, at: now, expiresAt: now + 7 * DAY, note: a.note, shareId: a.shareId, by: a.by },
          }));
        }
        const teammates = s.teammates.some((t) => t.email === to.email) ? s.teammates : [...s.teammates, to];
        const titles = a.stepIds.map((id) => `"${stepMeta(id, s.connection?.method).title}"`).join(', ');
        return {
          ...touch({ ...next, teammates }, now, a.by, `Sent ${titles} to ${to.name}`),
          stage: s.stage === 'invited' ? 'in_progress' : s.stage,
        };
      });

    case 'TAKE_BACK':
      return mapSupplier(state, a.id, (s) => {
        const next = setStep(s, a.stepId, (x) => ({ ...x, owner: a.by, handOff: undefined }));
        return touch(next, now, a.by.name, `Took back "${stepMeta(a.stepId, s.connection?.method).title}"`);
      });

    case 'SET_METHOD':
      return mapSupplier(state, a.id, (s) => {
        const visible = visibleStepIds(a.method);
        // keep progress on shared steps; reset method-specific ones that are now hidden
        const steps = s.steps.map((st) => (visible.includes(st.id) ? st : { ...st, status: 'todo' as const }));
        return {
          ...touch({ ...s, steps }, now),
          connection: { ...(s.connection ?? {}), method: a.method },
        };
      });

    case 'NUDGE':
      return mapSupplier(state, a.id, (s) => {
        const n = makeNudge(s, now, a.auto, a.message, { subject: a.subject, recipients: a.recipients });
        if (!n) return s;
        return {
          ...s,
          nudges: [...s.nudges, n],
          timeline: [...s.timeline, { at: now, who: a.auto ? 'Coastline (auto)' : DANA.name, text: `Sent a reminder to ${(n.recipients ?? [n.to]).map((r) => r.name || r.email).join(', ')} about "${stepMeta(n.stepId, s.connection?.method).title}"` }],
        };
      });

    case 'ADD_ACTIVE_MS':
      return mapSupplier(state, a.id, (s) => setStep(s, a.stepId, (x) => ({ ...x, activeMs: x.activeMs + a.ms })));

    case 'SUBMIT':
      return mapSupplier(state, a.id, (s) => {
        const next = setStep(s, 'review', (x) => ({ ...x, status: 'done' }));
        const cr = s.stage === 'changes_requested' ? s.changeRequest : undefined;
        const ids = cr ? (cr.stepIds?.length ? cr.stepIds : [cr.stepId]) : [];
        const text = cr
          ? `Sent the setup to Coastline again, with the changes on ${ids.map((id) => `"${stepMeta(id, s.connection?.method).title}"`).join(', ')}`
          : 'Sent the setup to Coastline for review';
        return {
          ...touch(next, now, a.who ?? s.primary.name, text),
          stage: 'submitted', minutesInFlow: a.minutes, changeRequest: undefined, outsideFix: undefined,
          answeredChange: cr ? { stepIds: ids, message: cr.message, at: cr.at, answeredAt: now } : undefined,
        };
      });

    case 'APPROVE':
      return mapSupplier(state, a.id, (s) => ({
        ...s, stage: 'live', liveAt: now, outsideFix: undefined,
        timeline: [...s.timeline, { at: now, who: DANA.name, text: `Approved. ${s.name} is live` }],
      }));

    case 'REQUEST_CHANGES':
      return mapSupplier(state, a.id, (s) => {
        // only something in their Shopify store: nothing reopens, the setup stays with Coastline until it syncs
        if (!a.stepIds.length) {
          if (!a.outside) return s;
          return {
            ...s, lastActivityAt: now, outsideFix: { message: a.message, at: now },
            timeline: [...s.timeline, { at: now, who: DANA.name, text: OUTSIDE_FIX[s.connection?.method ?? 'api']?.timeline ?? 'Asked for a fix on their side (nothing reopened)' }],
          };
        }
        let next = s;
        for (const id of a.stepIds) next = setStep(next, id, (x) => ({ ...x, status: 'needs_changes' }));
        const reviewReset = setStep(next, 'review', (x) => ({ ...x, status: 'todo' }));
        const titles = a.stepIds.map((id) => `"${stepMeta(id, s.connection?.method).title}"`).join(', ');
        return {
          ...reviewReset, stage: 'changes_requested', lastActivityAt: now, answeredChange: undefined,
          changeRequest: { stepId: a.stepIds[0]!, stepIds: a.stepIds, message: a.message, at: now, outside: a.outside || undefined },
          outsideFix: undefined,
          timeline: [...s.timeline, { at: now, who: DANA.name, text: `Requested changes on ${titles}${a.outside ? ', and a fix on their side' : ''}` }],
        };
      });

    case 'DECLINE':
      return mapSupplier(state, a.id, (s) => (s.stage === 'declined' ? s : {
        ...s, stage: 'declined', declined: { at: now, message: a.message, prevStage: s.stage },
        timeline: [...s.timeline, { at: now, who: DANA.name, text: `Declined ${s.name}. Their setup link is closed` }],
      }));

    case 'REOPEN':
      return mapSupplier(state, a.id, (s) => (s.stage !== 'declined' ? s : {
        ...s, stage: s.declined?.prevStage ?? 'in_progress', declined: undefined, lastActivityAt: now,
        timeline: [...s.timeline, { at: now, who: DANA.name, text: 'Reopened the setup. Their link works again' }],
      }));

    case 'UPDATE_SUPPLIER':
      return mapSupplier(state, a.id, (s) => {
        const patch = typeof a.patch === 'function' ? a.patch(s) : a.patch;
        let next: Supplier = { ...s, ...patch };
        // a Shopify supplier's product list is derived from the catalog and their answers: when an earlier step
        // changes them (SKUs fixed, stock location, selling rules), keep the list in step, so a step that wasn't
        // reopened never shows stale products
        if (next.connection?.method === 'shopify' && s.products.length && !('products' in patch)
          && ('shopifyFlow' in patch || 'connection' in patch || 'policies' in patch)) {
          next = { ...next, products: deriveShopifyProducts(next) };
        }
        if (a.activity !== false) next = touch(next, now, a.event?.who, a.event?.text);
        else if (a.event) next = { ...next, timeline: [...next.timeline, { at: now, ...a.event }] };
        return next;
      });
  }
}

export { currentStep };
