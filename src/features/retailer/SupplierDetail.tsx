import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { MethodLabel } from '../../components/domain/methodIcon';
import { Avatar, Card, OwnerChip, StatusPill } from '../../components/ui';
import { fmtDateTime } from '../../lib/time';
import { ballWith } from '../../store/selectors';
import { useSupplier } from '../../store/useStore';

/** Phase 4 adds connection summary, product preview, approve / request changes (SDD §8.4 R3). */
export function SupplierDetail() {
  const { id } = useParams();
  const { supplier: s } = useSupplier(id);
  if (!s) return <Navigate to="/coastline" replace />;
  const ball = ballWith(s);
  return (
    <div>
      <Link to="/coastline" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Suppliers
      </Link>
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={s.name} color={s.color} size={48} square />
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-semibold text-slate-900">{s.name}</h1>
            <StatusPill stage={s.stage} />
          </div>
          <div className="mt-1 flex items-center gap-4 text-sm text-slate-500">
            <MethodLabel method={s.connection?.method} />
            {ball && <span className="flex items-center gap-1.5">Ball with <OwnerChip party={ball} you={ball.kind === 'retailer'} /></span>}
            {s.minutesInFlow != null && <span>Time in flow: {s.minutesInFlow} min</span>}
          </div>
        </div>
      </div>
      <Card className="p-5">
        <h2 className="mb-3 font-semibold text-slate-900">Timeline</h2>
        <ol className="space-y-3">
          {[...s.timeline].reverse().map((e, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="w-28 shrink-0 text-slate-400">{fmtDateTime(e.at)}</span>
              <span><span className="font-medium text-slate-800">{e.who}</span> <span className="text-slate-600">{e.text}</span></span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
