import clsx from 'clsx';
import { BellRing, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MethodLabel } from '../../components/domain/methodIcon';
import { Avatar, Badge, Button, Card, Checkbox, OwnerChip, ProgressBar, StatusPill } from '../../components/ui';
import { fmtDate, fmtIdle, relDay } from '../../lib/time';
import {
  ballWith, blockingCount, boardSummary, currentStep, daysIdle, lastNudge, progress, warningCount,
} from '../../store/selectors';
import { stepMeta } from '../../store/steps';
import type { Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';
import { InviteDrawer } from './InviteDrawer';
import { NudgeModal } from './NudgeModal';

export function Board({ inviteOpen = false }: { inviteOpen?: boolean }) {
  const { state, dispatch } = useStore();
  const nav = useNavigate();
  const [nudgeFor, setNudgeFor] = useState<Supplier | null>(null);
  const sum = boardSummary(state);
  const { autoNudge } = state.retailer;

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[2.1429rem] font-semibold leading-tight text-slate-900">Suppliers</h1>
          <p className="mt-1 text-slate-500">Everyone you've invited to connect to Coastline, and who has the ball right now.</p>
        </div>
        <Button onClick={() => nav('/coastline/invite')}><Plus className="h-4 w-4" /> Invite supplier</Button>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <SummaryChip n={sum.waitingOnYou} label="waiting on you" tone="violet" />
        <SummaryChip n={sum.stalled} label="stalled (2+ days idle)" tone="amber" />
        <SummaryChip n={sum.liveThisWeek} label="live this week" tone="emerald" />
      </div>

      <div className="mb-3 flex items-center gap-2 text-sm text-slate-600">
        <Checkbox
          checked={autoNudge.enabled}
          onChange={(v) => dispatch({ type: 'SET_AUTONUDGE', enabled: v })}
          label={<span>Auto-nudge after</span>}
        />
        <input
          type="number" min={1} max={14} value={autoNudge.afterDays}
          onChange={(e) => dispatch({ type: 'SET_AUTONUDGE', afterDays: Math.max(1, Math.min(14, Number(e.target.value) || 1)) })}
          className="h-7 w-12 rounded-md border border-slate-300 bg-white px-1.5 text-center text-sm focus:border-brand-600 focus:outline-none"
          aria-label="Idle days before auto-nudge"
        />
        <span>idle days. We remind whoever has the ball, at most every 2 days.</span>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-3 py-3">Stage</th>
              <th className="px-3 py-3">Progress</th>
              <th className="px-3 py-3">Who has the ball</th>
              <th className="px-3 py-3">Idle</th>
              <th className="px-3 py-3">Issues</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* declined suppliers stay listed (they can be reopened), at the bottom */}
            {[...state.suppliers.filter((s) => s.stage !== 'declined'), ...state.suppliers.filter((s) => s.stage === 'declined')].map((s) => (
              <Row key={s.id} s={s} now={state.now} onOpen={() => nav(`/coastline/suppliers/${s.id}`)} onNudge={() => setNudgeFor(s)} />
            ))}
          </tbody>
        </table>
      </Card>

      <NudgeModal supplier={nudgeFor} onClose={() => setNudgeFor(null)} />
      <InviteDrawer open={inviteOpen} onClose={() => nav('/coastline')} />
    </div>
  );
}

function SummaryChip({ n, label, tone }: { n: number; label: string; tone: 'violet' | 'amber' | 'emerald' }) {
  return (
    <span className={clsx(
      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm',
      n === 0 ? 'border-slate-200 bg-white text-slate-400' :
        tone === 'violet' ? 'border-violet-200 bg-violet-50 text-violet-800' :
          tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800',
    )}>
      <span className="font-semibold">{n}</span> {label}
    </span>
  );
}

function Row({ s, now, onOpen, onNudge }: { s: Supplier; now: number; onOpen: () => void; onNudge: () => void }) {
  const ball = ballWith(s);
  const idle = daysIdle(s, now);
  const pr = progress(s);
  const blocking = blockingCount(s);
  const warnings = warningCount(s);
  const nudge = lastNudge(s);
  const ballIsSupplierSide = ball && ball.kind !== 'retailer';
  const closed = s.stage === 'live' || s.stage === 'declined';
  const idleMatters = ballIsSupplierSide;
  const step = currentStep(s);
  const ballNote = s.stage === 'submitted' ? 'To review and approve'
    : ballIsSupplierSide && step ? `${step.handOff ? `Sent by ${s.primary.name.split(' ')[0]} · ` : 'On: '}${stepMeta(step.id, s.connection?.method).title}`
      : undefined;

  return (
    <tr className={clsx('cursor-pointer hover:bg-slate-50', s.stage === 'declined' && 'opacity-60')} onClick={onOpen}>
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-3">
          <Avatar name={s.name} color={s.color} size={34} square />
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{s.name}</p>
            <MethodLabel method={s.connection?.method} />
          </div>
        </div>
      </td>
      <td className="px-3 py-3.5"><StatusPill stage={s.stage} /></td>
      <td className="w-[9.2857rem] px-3 py-3.5">
        {s.stage === 'live' ? (
          <span className="text-xs text-emerald-700">Live since {fmtDate(s.liveAt ?? now)}</span>
        ) : s.stage === 'declined' ? (
          <span className="text-xs text-slate-500">Declined {fmtDate(s.declined?.at ?? now)}</span>
        ) : (
          <>
            <ProgressBar value={pr.done} total={pr.total} />
            <p className="mt-1 text-xs text-slate-500">{pr.done} of {pr.total}</p>
          </>
        )}
      </td>
      <td className="px-3 py-3.5">
        {ball ? <OwnerChip party={ball} you={ball.kind === 'retailer'} /> : <span className="text-slate-400">–</span>}
        {ballNote && <p className="mt-0.5 max-w-[17.1429rem] truncate pl-8 text-xs text-slate-400">{ballNote}</p>}
      </td>
      <td className="px-3 py-3.5">
        <span className={clsx(
          'whitespace-nowrap text-sm',
          !idleMatters ? 'text-slate-500' : idle >= 5 ? 'font-medium text-red-600' : idle >= 2 ? 'font-medium text-amber-600' : 'text-slate-600',
        )}>
          {closed ? '–' : fmtIdle(idle)}
        </span>
        {nudge && !closed && (
          <p className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-xs text-slate-400">
            <BellRing className="h-3 w-3" /> {nudge.auto ? 'Nudged automatically' : 'Nudged'} · {relDay(nudge.at, now)}
          </p>
        )}
      </td>
      <td className="px-3 py-3.5">
        {s.stage === 'declined' ? <span className="text-slate-400">–</span>
          : blocking > 0 ? <Badge tone="red">{blocking} blocking</Badge>
          : warnings > 0 ? <Badge tone="amber">{warnings} warning{warnings > 1 ? 's' : ''}</Badge>
            : <span className="text-slate-400">–</span>}
      </td>
      <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
        {s.stage === 'submitted' ? (
          <Button size="sm" onClick={onOpen}>Review</Button>
        ) : ballIsSupplierSide ? (
          <Button size="sm" variant="secondary" onClick={onNudge}><BellRing className="h-3.5 w-3.5" /> Nudge</Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={onOpen}>View</Button>
        )}
      </td>
    </tr>
  );
}
