import clsx from 'clsx';
import { AlertCircle, CheckCircle2, Circle, CircleDot, ListChecks } from 'lucide-react';
import { Avatar, Tooltip } from '../../components/ui';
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
  const firstOpen = steps.findIndex((s) => s.status !== 'done');
  const reachable = (i: number) => firstOpen === -1 || i <= firstOpen || steps[i]!.status !== 'todo' || supplier.stage === 'submitted' || supplier.stage === 'live';
  const pr = progress(supplier);
  const sent = supplier.stage === 'submitted' || supplier.stage === 'live';

  return (
    <nav className="space-y-3.5" aria-label="Setup steps">
      {sent ? (
        <div className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> {supplier.stage === 'live' ? 'Live on Coastline' : 'Sent to Coastline'}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-sm text-slate-500">
          <ListChecks className="h-4 w-4" />
          {pr.done < pr.total ? <>{pr.done} of {pr.total} steps done</> : <>All steps done</>}
        </div>
      )}
      {GROUPS.map((g, gi) => {
        const inGroup = steps.filter((s) => s.group === g.id);
        const allDone = inGroup.length > 0 && inGroup.every((s) => s.status === 'done');
        return (
          <div key={g.id}>
            <p className={clsx('mb-1 flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-wide', allDone ? 'text-emerald-700' : 'text-slate-400')}>
              <span className={clsx('flex h-5 w-5 items-center justify-center rounded-full text-[0.7857rem]', allDone ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600')}>{gi + 1}</span>
              {g.title}
            </p>
            {inGroup.length === 0 ? (
              <p className="ml-7 text-xs text-slate-400">{g.id === 'products' ? 'Depends on how you connect' : 'Handled with your team'}</p>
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
                          'flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[0.86rem] transition-colors',
                          active ? 'bg-brand-50 font-medium text-brand-800' : can ? 'text-slate-700 hover:bg-slate-100' : 'cursor-default text-slate-400',
                        )}
                      >
                        <StatusIcon status={s.status} active={active} />
                        <span className="min-w-0 flex-1 truncate">{meta.title}</span>
                        {s.handOff && (
                          <Tooltip text={s.status === 'done' ? `${s.owner.name} did this` : handedToOther ? `${s.owner.name} is working on this` : `Sent to ${s.owner.name}`}>
                            <Avatar name={s.owner.name} size={20} />
                          </Tooltip>
                        )}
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
      <div className="flex items-center gap-1.5 text-sm text-slate-500">
        <ListChecks className="h-4 w-4" />
        {left > 0 ? <>{steps.length - left} of {steps.length} done</> : changes ? <>All done</> : <>All sent back</>}
      </div>
      <div>
        <p className="mb-1 text-[0.7rem] font-semibold uppercase tracking-wide text-slate-400">{changes ? 'Coastline asked to change' : 'Sent to you'}</p>
        <ul className="space-y-0.5">
          {steps.map((s) => {
            const active = s.id === activeId;
            return (
              <li key={s.id}>
                <button type="button" onClick={() => onSelect(s.id)}
                  className={clsx('flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[0.86rem] transition-colors',
                    active ? 'bg-brand-50 font-medium text-brand-800' : 'text-slate-700 hover:bg-slate-100')}>
                  <StatusIcon status={s.status} active={active} />
                  <span className="min-w-0 flex-1 truncate">{stepMeta(s.id, method).title}</span>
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
  if (status === 'done') return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  if (status === 'needs_changes') return <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />;
  if (active || status === 'in_progress') return <CircleDot className="h-4 w-4 shrink-0 text-brand-600" />;
  return <Circle className="h-4 w-4 shrink-0 text-slate-300" />;
}
