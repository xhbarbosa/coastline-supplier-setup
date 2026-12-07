import clsx from 'clsx';
import { CheckCircle2, PartyPopper, Pencil, Send, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Callout, SENDING_MS, SendingScreen } from '../../components/ui';
import { changeStepIds, visibleSteps } from '../../store/selectors';
import { stepMeta } from '../../store/steps';
import type { Party, StepId } from '../../store/types';
import { useStore } from '../../store/useStore';
import { CoastlineMark, PoweredBy } from '../retailer/RetailerShell';
import { Checklist } from './Checklist';
import { HandOffModal } from './HandOffModal';
import { SetupContext, type SetupCtx } from './SetupContext';
import { StepScreen } from './steps';

const ACTIVE_TICK_MS = 5_000;
const IDLE_AFTER_MS = 60_000;

/**
 * The supplier's setup. Two ways in:
 * - /invite/<token>/<step>: the person invited, who sees every step;
 * - /invite/<token>/t/<shareId>/<step>: a teammate they sent some steps to, who sees only those.
 */
export function SetupShell() {
  const { token, stepId, shareId } = useParams();
  const { state, dispatch } = useStore();
  const nav = useNavigate();
  const [handOffOpen, setHandOffOpen] = useState(false);
  // after sending to Coastline, the invited person sees each step read-only until they choose to edit it
  const [editing, setEditing] = useState<StepId>();
  // a short "Sending…" moment before the last send (a teammate's, or changes after sending to Coastline)
  const [sendingTitle, setSendingTitle] = useState<string>();
  const justSent = !!(useLocation().state as { justSent?: boolean } | null)?.justSent;
  // supplier mode holds exactly one supplier: the one this invite link belongs to
  const supplier = state.suppliers[0];

  const steps = supplier ? visibleSteps(supplier) : [];
  const shared = shareId ? steps.filter((s) => s.handOff?.shareId === shareId) : undefined;
  const handOff = shared?.[0]?.handOff;
  const viewer: Party | undefined = !supplier ? undefined : handOff ? handOff.to : supplier.primary;
  const step = steps.find((s) => s.id === stepId && (!shared || shared.includes(s)));
  const base = shareId ? `/invite/${token}/t/${shareId}` : `/invite/${token}`;

  // mark the step started
  useEffect(() => {
    if (supplier && step && step.status === 'todo') dispatch({ type: 'START_STEP', id: supplier.id, stepId: step.id });
  }, [supplier?.id, step?.id, step?.status, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.title = 'Supplier Setup · Coastline Living'; }, []);

  // each step starts at the top of the page, and locked again
  useEffect(() => { window.scrollTo(0, 0); setEditing(undefined); }, [stepId]);

  // SDD §5.4: measure real active time (tab visible + input in the last 60 s)
  const lastInput = useRef(Date.now());
  useEffect(() => {
    const mark = () => { lastInput.current = Date.now(); };
    const evts = ['mousemove', 'keydown', 'mousedown', 'scroll', 'wheel'] as const;
    evts.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    return () => evts.forEach((e) => window.removeEventListener(e, mark));
  }, []);
  const submitted = supplier?.stage === 'submitted' || supplier?.stage === 'live';
  useEffect(() => {
    if (!supplier || !step || submitted) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastInput.current < IDLE_AFTER_MS) {
        dispatch({ type: 'ADD_ACTIVE_MS', id: supplier.id, stepId: step.id, ms: ACTIVE_TICK_MS });
      }
    }, ACTIVE_TICK_MS);
    return () => clearInterval(t);
  }, [supplier?.id, step?.id, submitted, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback((id: StepId) => nav(`${base}/${id}`), [nav, base]);

  if (!supplier || !viewer) return null;

  // ---------- a teammate's link ----------
  if (shareId) {
    if (!shared?.length || !handOff) {
      return <LinkMessage title="This link isn't active anymore">The steps it opened were taken back. Ask {supplier.primary.name.split(' ')[0]} to send them again if you still need to help.</LinkMessage>;
    }
    if (handOff.expiresAt < state.now) {
      return <LinkMessage title="This link has expired">Links sent to a teammate work for 7 days. Ask {(handOff.by ?? supplier.primary.name).split(' ')[0]} to send it again.</LinkMessage>;
    }
    // the teammate does their steps and is done: once all are back, the link only says thanks
    const open = shared.find((s) => s.status !== 'done');
    if (!open && stepId) return <Navigate to={base} replace />;
    if (open && (!stepId || !step)) return <Navigate to={`${base}/${open.id}`} replace />;
  } else if (!step) {
    return <Navigate to={`/invite/${token}`} replace />;
  }

  // Coastline asked for changes: like a teammate's link, only the reopened steps (then Review) are open
  const reopened = !shareId && supplier.stage === 'changes_requested' && supplier.changeRequest
    ? changeStepIds(supplier.changeRequest) : undefined;
  // plus any step a fix sent back to work (a new file means "Review your products" again)
  const fixing = reopened
    ? [...steps.filter((s) => s.id !== 'review' && (reopened.includes(s.id) || s.status !== 'done')).map((s) => s.id), 'review' as StepId]
    : undefined;
  if (fixing && step && !fixing.includes(step.id)) {
    const open = fixing.find((id) => steps.find((s) => s.id === id)?.status !== 'done') ?? 'review';
    return <Navigate to={`${base}/${open}`} replace />;
  }
  // a step further on than the first unfinished one (typed in the address bar) goes back to that one,
  // the same rule the step list uses, so Review can't be reached before the steps it summarises
  if (!shareId && !fixing && !submitted && step) {
    // a step sent to a teammate doesn't hold the supplier back
    const firstOpen = steps.findIndex((s) => s.status !== 'done' && !s.handOff);
    const idx = steps.indexOf(step);
    if (firstOpen !== -1 && idx > firstOpen && step.status === 'todo') return <Navigate to={`${base}/${steps[firstOpen]!.id}`} replace />;
  }

  const delegator = (handOff?.by ?? supplier.primary.name).split(' ')[0]!;
  const teammate = shared ? { shareId: shareId!, steps: shared.map((s) => s.id), from: delegator } : undefined;
  const activeMs = supplier.steps.reduce((a, s) => a + s.activeMs, 0);
  const minutesInFlow = supplier.minutesInFlow ?? Math.max(1, Math.ceil(activeMs / 60_000));

  const header = (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-slate-50/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[100rem] items-center gap-3 px-8">
        <CoastlineMark size={26} />
        <p className="font-display text-[1.3rem] font-medium leading-none tracking-[-0.01em] text-brand-600">Coastline Living</p>
        <span className="ml-1 border-l border-slate-200 pl-3 text-sm text-slate-500">Supplier setup</span>
        <div className="ml-auto flex items-center gap-6 text-sm">
          <span className="hidden text-slate-500 md:inline">Saved as you go</span>
          <span className="hidden text-slate-800 sm:inline">{viewer.name.split(' ')[0]} · {supplier.name}</span>
          <PoweredBy />
        </div>
      </div>
    </header>
  );
  // the welcome page lists the parts itself, so the step list on the left would only repeat it
  const bare = step?.id === 'welcome' && !teammate;
  const layout = (main: ReactNode) => (
    <div className="min-h-screen bg-slate-50">
      {header}
      <div className="mx-auto flex max-w-[100rem] gap-12 px-8 py-10">
        {!bare && (
          <aside className="w-[15rem] shrink-0">
            <div className="sticky top-[7rem]">
              <Checklist supplier={supplier} activeId={step?.id} viewer={viewer} onSelect={goTo} only={teammate?.steps ?? fixing} onlyFor={fixing ? 'changes' : 'teammate'} />
            </div>
          </aside>
        )}
        <main className="min-w-0 flex-1">{main}</main>
      </div>
    </div>
  );

  // a teammate who sent everything back lands here
  if (!step) {
    const titles = shared!.map((s) => stepMeta(s.id, supplier.connection?.method).title);
    return layout(
      <div className={clsx('max-w-[45.7143rem] pt-6', justSent && 'reveal-pop')}>
        <PartyPopper className="h-8 w-8 text-emerald-700" />
        <h1 className="mt-4 text-[2.2rem] leading-tight text-brand-600">Thanks, {viewer.name.split(' ')[0]}. That's everything {delegator} needed from you.</h1>
        <p className="mt-2 text-slate-600">We let {delegator} know that <b>{titles.join(', ')}</b> {titles.length > 1 ? 'are' : 'is'} done. They'll take the rest of the setup from here. You can close this page.</p>
      </div>,
    );
  }

  const idx = steps.indexOf(step);
  const meta = stepMeta(step.id, supplier.connection?.method);
  // the invited person, after sending to Coastline: every step is "what you sent" until they edit it
  const sent = submitted && !teammate;
  const locked = sent && step.id !== 'review' && editing !== step.id;

  const ctx: SetupCtx = {
    supplier, step, viewer, now: state.now, dispatch, minutesInFlow,
    goTo,
    goBack: () => {
      const list = shared?.map((s) => s.id) ?? fixing ?? steps.map((s) => s.id);
      const prev = list[list.indexOf(step.id) - 1];
      if (prev) goTo(prev);
    },
    complete: (text) => {
      const done = () => dispatch({ type: 'COMPLETE_STEP', id: supplier.id, stepId: step.id, who: viewer.name, text });
      // the last send gets a short "Sending…" moment, then the result rises in
      const sendThen = (title: string, finish: () => void) => {
        window.scrollTo({ top: 0 });
        setSendingTitle(title);
        setTimeout(() => { finish(); setSendingTitle(undefined); }, SENDING_MS);
      };
      if (shared) {
        const after = shared.slice(shared.indexOf(step) + 1).find((s) => s.status !== 'done')
          ?? shared.find((s) => s !== step && s.status !== 'done');
        if (after) { done(); goTo(after.id); return; }
        sendThen(`Sending to ${delegator}…`, () => {
          done();
          dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: {}, event: { who: viewer.name, text: `Sent "${meta.title}" back to ${delegator}` } });
          nav(base, { state: { justSent: true } });
        });
        return;
      }
      if (sent) {
        sendThen('Sending your changes to Coastline Living…', () => {
          done();
          dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: {}, event: { who: viewer.name, text: `Changed "${meta.title}" after sending it to Coastline` } });
          nav(`${base}/review`, { state: { justSent: true } });
        });
        return;
      }
      done();
      if (fixing) {
        const rest = fixing.slice(fixing.indexOf(step.id) + 1);
        goTo(rest.find((id) => id !== 'review' && supplier.steps.find((s) => s.id === id)?.status !== 'done') ?? 'review');
        return;
      }
      // the method step can change the visible list, so recompute from the method chosen
      const next = steps[idx + 1];
      if (next) goTo(next.id);
    },
    openHandOff: () => setHandOffOpen(true),
    teammate,
    sent,
    locked,
    unlock: () => setEditing(step.id),
    fixing,
  };

  const changeReq = supplier.changeRequest && changeStepIds(supplier.changeRequest).includes(step.id) && step.status === 'needs_changes' ? supplier.changeRequest : undefined;
  // the person invited, looking at a step they sent to someone (TAKE_BACK clears handOff)
  const sentToSomeone = !teammate && step.handOff;

  if (sendingTitle) return layout(<SendingScreen title={sendingTitle} />);

  return (
    <SetupContext.Provider value={ctx}>
      {layout(<>
        {locked && (
          <div className="mb-6 flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span><b>Sent to Coastline Living.</b> This is what you sent. To change it, use <b>Edit sent information</b> below.</span>
          </div>
        )}
        {sent && !locked && step.id !== 'review' && (
          <div className="mb-6 flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <Pencil className="h-4 w-4 shrink-0" />
            <span><b>Editing, not sent yet.</b> Coastline still has your earlier version until you click <b>Send changes to Coastline</b>.</span>
          </div>
        )}
        {changeReq && (
          <Callout tone="warn" className="mb-6" title="Coastline asked for a change here">
            "{changeReq.message}" <span className="text-slate-500">· Dana Ruiz</span>
          </Callout>
        )}
        {sentToSomeone && !sent && (
          <div className="mb-6 flex items-center gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm">
            <Send className="h-4 w-4 shrink-0 text-amber-700" />
            <span className="flex-1 text-slate-700">
              {step.status === 'done'
                ? <><b>{step.owner.name.split(' ')[0]}</b> did this step. You can look it over or change it.</>
                : <>You sent this to <b>{step.owner.name.split(' ')[0]}</b>. You can still look, or take it back.</>}
            </span>
            {step.status !== 'done' && (
              <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'TAKE_BACK', id: supplier.id, stepId: step.id, by: supplier.primary })}>
                <UserCheck className="h-3.5 w-3.5" /> Take it back
              </Button>
            )}
          </div>
        )}
        {teammate && (
          <div className="mb-6 flex items-start gap-3 rounded-lg bg-brand-50 px-4 py-3 text-sm">
            <Send className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
            <div className="text-slate-700">
              <p><b>{delegator}</b> sent you {teammate.steps.length === 1 ? 'just this step' : `${teammate.steps.length} steps of the setup`}. The rest stays with them.</p>
              {handOff?.note && <p className="mt-1 italic text-slate-600">"{handOff.note}"</p>}
            </div>
          </div>
        )}
        {!teammate && step.status === 'done' && !submitted && step.id !== 'welcome' && !sentToSomeone && (
          <p className="mb-4 inline-flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Done. You can review or change it.</p>
        )}
        <StepScreen id={step.id} />
      </>)}
      <HandOffModal
        open={handOffOpen} onClose={() => setHandOffOpen(false)}
        supplier={supplier} stepId={step.id} viewer={viewer}
        suggested={step.id === 'connect' ? supplier.teammates[0]?.email : undefined}
      />
    </SetupContext.Provider>
  );
}

export function LinkMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-8">
      <div className="max-w-md text-center">
        <div className="flex justify-center"><CoastlineMark size={32} /></div>
        <h1 className="mt-4 text-[1.8rem] leading-tight text-brand-600">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{children}</p>
      </div>
    </div>
  );
}
