import clsx from 'clsx';
import { AlertCircle, CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { progress, visibleSteps } from '../../store/selectors';
import { GROUPS, stepMeta } from '../../store/steps';
import type { Party, StepId, Supplier } from '../../store/types';

export function Checklist({ supplier, activeId, viewer, onSelect, only, onlyFor }: {
  supplier: Supplier; activeId?: StepId; viewer: Party; onSelect: (id: StepId) => void;
  /** a teammate's view: just the steps they were sent, in setup order */
  only?: StepId[];
  /** "changes": only the steps Coastline reopened, plus Review & submit */
  onlyFor?: 'teammate' | 'changes';
}) {
  const method = supplier.connection?.method;
  if (only) return <TeammateList supplier={supplier} only={only} activeId={activeId} onSelect={onSelect} changes={onlyFor === 'changes'} />;
  const steps = visibleSteps(supplier);
  const firstOpen = steps.findIndex((s) => s.status !== 'done' && !s.handOff);
  const reachable = (i: number) => firstOpen === -1 || i <= firstOpen || steps[i]!.status !== 'todo' || supplier.stage === 'submitted' || supplier.stage === 'live';
  const pr = progress(supplier);
  const sent = supplier.stage === 'submitted' || supplier.stage === 'live';

  return (
    <nav className="space-y-4" aria-label="Setup steps">
      {sent ? (
        <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> {supplier.stage === 'live' ? 'Live on Coastline' : 'Sent to Coastline'}
        </p>
      ) : (
        <div>
          <p className="text-sm text-slate-600">
            {pr.done < pr.total ? <><span className="font-semibold text-slate-900">{pr.done} of {pr.total}</span> steps done</> : <span className="font-semibold text-slate-900">All steps done</span>}
          </p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.round((pr.done / Math.max(1, pr.total)) * 100)}%` }} />
          </div>
        </div>
      )}
      {GROUPS.map((g) => {
        const inGroup = steps.filter((s) => s.group === g.id);
        // a group label only when it holds more than one step, so "Orders & tracking" isn't said twice
        const labelled = inGroup.length !== 1;
        return (
          <div key={g.id}>
            {labelled && <p className="mb-1 px-2 text-[0.8rem] font-medium text-slate-500">{g.title}</p>}
            {inGroup.length === 0 ? (
              <p className="px-2 text-[0.8rem] text-slate-400">{g.id === 'products' ? 'Depends on how you connect' : 'Handled with your team'}</p>
            ) : (
              <ul className="space-y-0.5">
                {inGroup.map((s) => {
                  const idx = steps.indexOf(s);
                  const can = reachable(idx);
                  const active = s.id === activeId;
                  const meta = stepMeta(s.id, method);
                  const handedToOther = !!s.handOff && s.owner.email !== viewer.email;
                  return (
                    <li key={s.id}>
                      <button
                        type="button" disabled={!can} onClick={() => onSelect(s.id)}
                        className={clsx(
                          'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[0.9rem] leading-snug transition-colors',
                          active ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-200' : can ? 'text-slate-700 hover:bg-white' : 'cursor-default text-slate-400',
                        )}
                      >
                        <StatusIcon status={s.status} active={active} />
                        <span className="min-w-0 flex-1">
                          {meta.title}
                          {s.handOff && (
                            <span className="block text-[0.8rem] font-normal text-slate-500">
                              {s.status === 'done' ? `Done by ${s.owner.name.split(' ')[0]}` : handedToOther ? `With ${s.owner.name.split(' ')[0]}` : `Sent to ${s.owner.name.split(' ')[0]}`}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function TeammateList({ supplier, only, activeId, onSelect, changes }: {
  supplier: Supplier; only: StepId[]; activeId?: StepId; onSelect: (id: StepId) => void; changes?: boolean;
}) {
  const method = supplier.connection?.method;
  const steps = only.map((id) => supplier.steps.find((s) => s.id === id)!).filter(Boolean);
  const left = steps.filter((s) => s.status !== 'done').length;
  return (
    <nav className="space-y-3.5" aria-label="Your steps">
      <div className="text-sm text-slate-600">
        {left > 0 ? <>{steps.length - left} of {steps.length} done</> : changes ? <>All done</> : <>All sent back</>}
      </div>
      <div>
        <p className="mb-1 px-2 text-[0.8rem] font-medium text-slate-500">{changes ? 'Coastline asked to change' : 'Sent to you'}</p>
        <ul className="space-y-0.5">
          {steps.map((s) => {
            const active = s.id === activeId;
            return (
              <li key={s.id}>
                <button type="button" onClick={() => onSelect(s.id)}
                  className={clsx('flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[0.9rem] leading-snug transition-colors',
                    active ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-200' : 'text-slate-700 hover:bg-white')}>
                  <StatusIcon status={s.status} active={active} />
                  <span className="min-w-0 flex-1">{stepMeta(s.id, method).title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-xs leading-relaxed text-slate-400">
        {changes ? 'Everything else stays as you sent it.' : <>The rest of the setup stays with {(steps[0]?.handOff?.by ?? supplier.primary.name).split(' ')[0]}.</>}
      </p>
    </nav>
  );
}

function StatusIcon({ status, active }: { status: string; active: boolean }) {
  const cls = 'mt-[0.1rem] h-4 w-4 shrink-0';
  if (status === 'done') return <CheckCircle2 className={clsx(cls, 'text-emerald-700')} />;
  if (status === 'needs_changes') return <AlertCircle className={clsx(cls, 'text-amber-600')} />;
  if (active || status === 'in_progress') return <CircleDot className={clsx(cls, 'text-brand-600')} />;
  return <Circle className={clsx(cls, 'text-slate-300')} />;
}
