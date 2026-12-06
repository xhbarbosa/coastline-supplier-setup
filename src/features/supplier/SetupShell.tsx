import { CheckCircle2, Cloud, PartyPopper, Send, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Button, Callout } from '../../components/ui';
import { DEMO_VIEWER } from '../../store/seed';
import { visibleSteps } from '../../store/selectors';
import { stepMeta } from '../../store/steps';
import type { Party, StepId } from '../../store/types';
import { useStore } from '../../store/useStore';
import { CoastlineMark } from '../retailer/RetailerShell';
import { Checklist } from './Checklist';
import { HandOffModal } from './HandOffModal';
import { SetupContext, type SetupCtx } from './SetupContext';
import { StepScreen } from './steps';

const ACTIVE_TICK_MS = 5_000;
const IDLE_AFTER_MS = 60_000;

export function SetupShell() {
  const { token, stepId } = useParams();
  const { state, dispatch } = useStore();
  const nav = useNavigate();
  const [handOffOpen, setHandOffOpen] = useState(false);
  // the teammate who was sent one step finishes on a "done" screen, not on the next step
  const [handOffDone, setHandOffDone] = useState<StepId>();
  // supplier mode holds exactly one supplier: the one this invite link belongs to
  const supplier = state.suppliers[0];

  const viewer: Party | undefined = useMemo(() => {
    if (!supplier) return undefined;
    const email = DEMO_VIEWER[supplier.id];
    const everyone = [supplier.primary, ...supplier.teammates, ...Object.values(supplier.contacts)].filter(Boolean) as Party[];
    return everyone.find((p) => p.email === email) ?? supplier.primary;
  }, [supplier]);

  const steps = supplier ? visibleSteps(supplier) : [];
  const step = steps.find((s) => s.id === stepId);

  // mark the step started
  useEffect(() => {
    if (supplier && step && step.status === 'todo') dispatch({ type: 'START_STEP', id: supplier.id, stepId: step.id });
  }, [supplier?.id, step?.id, step?.status, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.title = 'Supplier Setup · Coastline Living'; }, []);

  // each step starts at the top of the page
  useEffect(() => { window.scrollTo(0, 0); setHandOffDone(undefined); }, [stepId]);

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

  const goTo = useCallback((id: StepId) => nav(`/invite/${token}/${id}`), [nav, token]);

  if (!supplier || !viewer) return null;
  if (!step) return <Navigate to={`/invite/${token}`} replace />;

  const idx = steps.indexOf(step);
  const activeMs = supplier.steps.reduce((a, s) => a + s.activeMs, 0);
  const minutesInFlow = supplier.minutesInFlow ?? Math.max(1, Math.ceil(activeMs / 60_000));

  const meta = stepMeta(step.id, supplier.connection?.method);
  const handedToOther = step.handOff && step.owner.email !== viewer.email;
  const handedToMe = step.handOff && step.owner.email === viewer.email;
  const delegator = supplier.primary.name.split(' ')[0];

  const ctx: SetupCtx = {
    supplier, step, viewer, now: state.now, dispatch, minutesInFlow,
    goTo,
    goBack: () => { const prev = steps[idx - 1]; if (prev) goTo(prev.id); },
    complete: (text) => {
      dispatch({ type: 'COMPLETE_STEP', id: supplier.id, stepId: step.id, who: viewer.name, text });
      if (handedToMe) {
        dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: {}, event: { who: viewer.name, text: `Finished "${meta.title}" and handed it back to ${delegator}` } });
        setHandOffDone(step.id);
        window.scrollTo(0, 0);
        return;
      }
      // the method step can change the visible list, so recompute from the method chosen
      const next = steps[idx + 1];
      if (next) goTo(next.id);
    },
    openHandOff: () => setHandOffOpen(true),
  };

  const changeReq = supplier.changeRequest?.stepId === step.id && step.status === 'needs_changes' ? supplier.changeRequest : undefined;

  return (
    <SetupContext.Provider value={ctx}>
      <div className="min-h-screen bg-slate-50">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-[100rem] items-center gap-3 px-6">
            <CoastlineMark size={28} />
            <p className="font-semibold text-slate-900">Coastline Living <span className="font-normal text-slate-400">· Supplier Setup</span></p>
            <span className="ml-3 hidden items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500 md:inline-flex">
              <Cloud className="h-3.5 w-3.5" /> Saved · you can leave and come back
            </span>
            <div className="ml-auto flex items-center gap-4">
              <span className="hidden text-xs text-slate-500 lg:inline">Time in this setup: <b className="text-slate-700">{minutesInFlow} min</b></span>
              <span className="flex items-center gap-2 text-sm text-slate-600">
                <Avatar name={viewer.name} size={26} />
                <span className="hidden sm:inline">{viewer.name.split(' ')[0]} · {supplier.name}</span>
              </span>
              <span className="text-xs text-slate-400">Powered by Flxpoint</span>
            </div>
          </div>
        </header>

        <div className="mx-auto flex max-w-[100rem] gap-8 px-6 py-8">
          <aside className="w-[14.5rem] shrink-0">
            <div className="sticky top-[6.2857rem]">
              <Checklist supplier={supplier} activeId={step.id} viewer={viewer} onSelect={goTo} />
            </div>
          </aside>
          <main className="min-w-0 flex-1">
            {submitted && step.id !== 'review' && (
              <Callout tone="success" className="mb-6" title={supplier.stage === 'live' ? `You're live with Coastline Living` : 'Sent to Coastline Living'}>
                {supplier.stage === 'live' ? 'Products sync on the next scheduled run.' : 'Dana will review it, usually within a day. Nothing else needed from you.'}
              </Callout>
            )}
            {changeReq && (
              <Callout tone="warn" className="mb-6" title="Coastline asked for a change here">
                "{changeReq.message}" <span className="text-slate-500">· Dana Ruiz</span>
              </Callout>
            )}
            {handedToOther && (
              <div className="mb-6 flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
                <Avatar name={step.owner.name} size={26} />
                <span className="flex-1 text-slate-700"><b>{step.owner.name.split(' ')[0]}</b> is working on this. You can still look, or take it back.</span>
                <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'TAKE_BACK', id: supplier.id, stepId: step.id, by: viewer })}>
                  <UserCheck className="h-3.5 w-3.5" /> Take it back
                </Button>
              </div>
            )}
            {handedToMe && step.handOff && handOffDone !== step.id && (
              <div className="mb-6 flex items-start gap-3 rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm">
                <Send className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                <div className="text-slate-700">
                  <p><b>{supplier.primary.name.split(' ')[0]}</b> sent you just this step: <b>{meta.title}</b>. About {meta.est} minutes. The rest of the setup stays with them.</p>
                  {step.handOff.note && <p className="mt-1 italic text-slate-600">"{step.handOff.note}"</p>}
                </div>
              </div>
            )}
            {handOffDone === step.id ? (
              <div className="max-w-[45.7143rem] rounded-xl border border-emerald-200 bg-white p-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><PartyPopper className="h-6 w-6" /></span>
                <h1 className="mt-4 text-[1.5714rem] font-semibold text-slate-900">Thanks, {viewer.name.split(' ')[0]}. That's everything {delegator} needed from you.</h1>
                <p className="mt-2 text-slate-600">We let {delegator} know that <b>{meta.title}</b> is done. They'll take the rest of the setup from here. You can close this page.</p>
                <div className="mt-6 flex justify-center">
                  <Button variant="secondary" onClick={() => setHandOffDone(undefined)}>Look over what I did</Button>
                </div>
              </div>
            ) : (<>
            {step.status === 'done' && !submitted && step.id !== 'welcome' && (
              <p className="mb-4 inline-flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Done. You can review or change it.</p>
            )}
            <StepScreen id={step.id} />
            </>)}
          </main>
        </div>
      </div>
      <HandOffModal
        open={handOffOpen} onClose={() => setHandOffOpen(false)}
        supplier={supplier} stepId={step.id} viewer={viewer}
        suggested={step.id === 'connect' ? supplier.teammates[0]?.email : undefined}
      />
    </SetupContext.Provider>
  );
}
