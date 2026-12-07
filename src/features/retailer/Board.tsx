import clsx from 'clsx';
import { BellRing, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MethodLabel } from '../../components/domain/methodIcon';
import { Button, Checkbox, OwnerChip, StatusPill } from '../../components/ui';
import { fmtDate, fmtIdle, relDay } from '../../lib/time';
import {
  answeredChange, ballWith, blockingCount, currentStep, daysIdle, isBallWithSupplierSide, lastNudge, warningCount,
} from '../../store/selectors';
import { OUTSIDE_FIX, stepMeta } from '../../store/steps';
import type { Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';
import { InviteDrawer } from './InviteDrawer';
import { NudgeModal } from './NudgeModal';

type Tab = 'setup' | 'live' | 'declined';
type Filter = 'all' | 'review' | 'supplier' | 'stalled';
const STALLED_DAYS = 2;

export function Board({ inviteOpen = false }: { inviteOpen?: boolean }) {
  const { state, dispatch } = useStore();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [nudgeFor, setNudgeFor] = useState<Supplier | null>(null);
  const { autoNudge } = state.retailer;
  const { suppliers, now } = state;

  const inSetup = suppliers.filter((s) => s.stage !== 'live' && s.stage !== 'declined');
  const live = suppliers.filter((s) => s.stage === 'live').sort((a, b) => (b.liveAt ?? 0) - (a.liveAt ?? 0));
  const declined = suppliers.filter((s) => s.stage === 'declined');
  const groups: Record<Filter, Supplier[]> = {
    all: inSetup,
    review: inSetup.filter((s) => s.stage === 'submitted'),
    supplier: inSetup.filter((s) => isBallWithSupplierSide(s)),
    stalled: inSetup.filter((s) => isBallWithSupplierSide(s) && daysIdle(s, now) >= STALLED_DAYS),
  };

  const tab: Tab = params.get('tab') === 'live' ? 'live' : params.get('tab') === 'declined' && declined.length ? 'declined' : 'setup';
  const filter = (['review', 'supplier', 'stalled'] as const).find((f) => f === params.get('filter')) ?? 'all';
  const go = (t: Tab, f: Filter = 'all') => setParams(t === 'setup' && f === 'all' ? {} : t === 'setup' ? { filter: f } : { tab: t }, { replace: true });
  const open = (s: Supplier) => nav(`/coastline/suppliers/${s.id}`);
  // waiting on you first, then whoever has been idle longest
  const rows = [...groups[filter]].sort((a, b) => Number(b.stage === 'submitted') - Number(a.stage === 'submitted') || daysIdle(b, now) - daysIdle(a, now));

  return (
    <div>
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[2.4rem] font-semibold leading-tight text-slate-900">Suppliers</h1>
          <p className="mt-1.5 text-slate-500">Who you invited, and who has the ball right now.</p>
        </div>
        <Button onClick={() => nav('/coastline/invite')}><Plus className="h-4 w-4" /> Invite supplier</Button>
      </div>

      <div className="mb-5 flex gap-8 border-b border-slate-200" role="tablist">
        <TabButton active={tab === 'setup'} onClick={() => go('setup')} n={inSetup.length}>In setup</TabButton>
        <TabButton active={tab === 'live'} onClick={() => go('live')} n={live.length}>Live</TabButton>
        {declined.length > 0 && <TabButton active={tab === 'declined'} onClick={() => go('declined')} n={declined.length}>Declined</TabButton>}
      </div>

      {tab === 'setup' && (<>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            <FilterChip active={filter === 'all'} onClick={() => go('setup', 'all')} n={groups.all.length}>All</FilterChip>
            <FilterChip active={filter === 'review'} onClick={() => go('setup', 'review')} n={groups.review.length}>To review</FilterChip>
            <FilterChip active={filter === 'supplier'} onClick={() => go('setup', 'supplier')} n={groups.supplier.length}>Waiting on the supplier</FilterChip>
            <FilterChip active={filter === 'stalled'} onClick={() => go('setup', 'stalled')} n={groups.stalled.length}>Idle {STALLED_DAYS}+ days</FilterChip>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Checkbox
              checked={autoNudge.enabled}
              onChange={(v) => dispatch({ type: 'SET_AUTONUDGE', enabled: v })}
              label={<span>Send a reminder automatically after</span>}
            />
            <input
              type="number" min={1} max={14} value={autoNudge.afterDays}
              onChange={(e) => dispatch({ type: 'SET_AUTONUDGE', afterDays: Math.max(1, Math.min(14, Number(e.target.value) || 1)) })}
              className="h-7 w-12 rounded-md border border-slate-300 bg-white px-1.5 text-center text-sm focus:border-brand-600 focus:outline-none"
              aria-label="Idle days before an automatic reminder"
            />
            <span>idle days</span>
          </div>
        </div>
        <div>
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-[0.8571rem] font-medium text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Supplier</th>
                <th className="py-2.5 pr-4 font-medium">Stage</th>
                <th className="py-2.5 pr-4 font-medium">Who has the ball</th>
                <th className="py-2.5 pr-4 font-medium">Idle</th>
                <th className="py-2.5 pr-4 font-medium">Issues</th>
                <th className="py-2.5"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 border-b border-slate-200">
              {rows.map((s) => <Row key={s.id} s={s} now={now} onOpen={() => open(s)} onNudge={() => setNudgeFor(s)} />)}
              {!rows.length && <Empty>{filter === 'all' ? 'Nobody in setup. Invite a supplier to start.' : filter === 'review' ? 'Nothing to review right now.' : filter === 'stalled' ? 'Nobody has been idle for 2 days or more.' : 'No supplier has the ball right now.'}</Empty>}
            </tbody>
          </table>
        </div>
      </>)}

      {tab === 'live' && (
        <div>
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-[0.8571rem] font-medium text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Supplier</th>
                <th className="py-2.5 pr-4 font-medium">Live since</th>
                <th className="py-2.5 pr-4 font-medium">Main contact</th>
                <th className="py-2.5 pr-4 font-medium">Issues</th>
                <th className="py-2.5"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 border-b border-slate-200">
              {live.map((s) => (
                <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => open(s)}>
                  <td className="py-5 pr-4 align-top"><SupplierCell s={s} /></td>
                  <td className="py-5 pr-4 align-top text-slate-700">{fmtDate(s.liveAt ?? now)}</td>
                  <td className="py-5 pr-4 align-top"><OwnerChip party={s.primary} /></td>
                  <td className="py-5 pr-4 align-top"><Issues s={s} /></td>
                  <td className="py-5 text-right align-top"><Button size="sm" variant="secondary" onClick={() => open(s)}>View</Button></td>
                </tr>
              ))}
              {!live.length && <Empty>No supplier is live yet.</Empty>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'declined' && (
        <div>
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-[0.8571rem] font-medium text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Supplier</th>
                <th className="py-2.5 pr-4 font-medium">Declined on</th>
                <th className="py-2.5"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 border-b border-slate-200">
              {declined.map((s) => (
                <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => open(s)}>
                  <td className="py-5 pr-4 align-top"><SupplierCell s={s} /></td>
                  <td className="py-5 pr-4 align-top text-slate-700">{fmtDate(s.declined?.at ?? now)}</td>
                  <td className="py-5 text-right align-top"><Button size="sm" variant="secondary" onClick={() => open(s)}>View</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <NudgeModal supplier={nudgeFor} onClose={() => setNudgeFor(null)} />
      <InviteDrawer open={inviteOpen} onClose={() => nav('/coastline')} />
    </div>
  );
}

function TabButton({ active, onClick, n, children }: { active: boolean; onClick: () => void; n: number; children: ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick}
      className={clsx('-mb-px flex items-center gap-1.5 border-b-2 pb-3 text-[0.95rem] font-medium transition-colors',
        active ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800')}>
      {children}
      <span className="font-normal tabular-nums text-slate-400">{n}</span>
    </button>
  );
}

function FilterChip({ active, onClick, n, children }: { active: boolean; onClick: () => void; n: number; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={clsx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors',
        active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100')}>
      {children}
      <span className={clsx('tabular-nums', active ? 'text-slate-300' : 'text-slate-400')}>{n}</span>
    </button>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-500">{children}</td></tr>;
}

function SupplierCell({ s }: { s: Supplier }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[1.0714rem] font-semibold text-slate-900">{s.name}</p>
      <MethodLabel method={s.connection?.method} plain />
    </div>
  );
}

function Issues({ s }: { s: Supplier }) {
  const blocking = blockingCount(s);
  const warnings = warningCount(s);
  return blocking > 0 ? <span className="whitespace-nowrap font-medium text-red-700">{blocking} blocking</span>
    : warnings > 0 ? <span className="whitespace-nowrap text-amber-700">{warnings} warning{warnings > 1 ? 's' : ''}</span>
      : <span className="text-slate-400">None</span>;
}

function Row({ s, now, onOpen, onNudge }: { s: Supplier; now: number; onOpen: () => void; onNudge: () => void }) {
  const ball = ballWith(s);
  const idle = daysIdle(s, now);
  const nudge = lastNudge(s);
  const ballIsSupplierSide = ball && ball.kind !== 'retailer';
    const idleMatters = ballIsSupplierSide;
  const step = currentStep(s);
  const answered = answeredChange(s);
  const ballNote = s.stage === 'submitted' && s.outsideFix ? `${OUTSIDE_FIX[s.connection?.method ?? 'api']?.board ?? 'Asked for a fix'} · ${relDay(s.outsideFix.at, now)}`
    : answered ? 'Made your changes · review again'
    : s.stage === 'submitted' ? 'To review and approve'
    : ballIsSupplierSide && step ? `${step.handOff ? `Sent by ${s.primary.name.split(' ')[0]} · ` : 'On '}${stepMeta(step.id, s.connection?.method).title}`
      : undefined;

  return (
    <tr className="cursor-pointer transition-colors hover:bg-slate-50" onClick={onOpen}>
      <td className="py-5 pr-4 align-top"><SupplierCell s={s} /></td>
      <td className="py-5 pr-4 align-top"><StatusPill stage={s.stage} /></td>
      <td className="py-5 pr-4 align-top">
        {ball ? <OwnerChip party={ball} you={ball.kind === 'retailer'} /> : <span className="text-slate-400">–</span>}
        {ballNote && <p className="mt-0.5 max-w-[20rem] truncate text-[0.8571rem] text-slate-500">{ballNote}</p>}
      </td>
      <td className="py-5 pr-4 align-top">
        <span className={clsx(
          'whitespace-nowrap text-sm',
          !idleMatters ? 'text-slate-500' : idle >= 5 ? 'font-semibold text-red-700' : idle >= 2 ? 'font-medium text-amber-700' : 'text-slate-600',
        )}>
          {fmtIdle(idle)}
        </span>
        {nudge && (
          <p className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-xs text-slate-400">
            <BellRing className="h-3 w-3" /> {nudge.auto ? 'Reminded automatically' : 'Reminded'} · {relDay(nudge.at, now)}
          </p>
        )}
      </td>
      <td className="py-5 pr-4 align-top">
        <Issues s={s} />
      </td>
      <td className="py-5 text-right align-top" onClick={(e) => e.stopPropagation()}>
        {s.stage === 'submitted' ? (
          <Button size="sm" onClick={onOpen}>Review</Button>
        ) : ballIsSupplierSide ? (
          <Button size="sm" variant="secondary" className="!border-brand-200 !bg-brand-50 !text-brand-700 hover:!border-brand-300 hover:!bg-brand-100" onClick={onNudge}><BellRing className="h-3.5 w-3.5" /> Send a reminder</Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={onOpen}>View</Button>
        )}
      </td>
    </tr>
  );
}
