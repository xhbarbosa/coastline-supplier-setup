import clsx from 'clsx';
import { Check, ChevronDown, FileWarning } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AiBadge, AssumptionTag, Badge, Button, Callout, Card, ConfidenceDot, EmptyState, ProductPreviewCard, Select, Tech,
} from '../../../components/ui';
import { ProtoNote } from '../../../demo/protoNotes';
import { AUTO_CONFIDENCE, FIELD, FLX_FIELDS } from '../../../data/flxFields';
import { buildProducts } from '../../../lib/rules';
import { mappingSummary } from '../../../lib/mapping/suggest';
import type { FieldMapping, FlxField, Product } from '../../../store/types';
import { feedTable, recompute } from '../feed';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

/** 3 representative products: a variant, one with a problem, one out of stock / backorder. */
export function pickFilePreview(ps: Product[], focus?: string): Product[] {
  const listed = ps.filter((p) => !p.excluded || p.excluded.reason === 'Needs a cost');
  const a = listed.find((p) => p.parentSku && p.quantity > 0);
  const b = listed.find((p) => p.cost != null && p.msrp != null && p.cost > p.msrp) ?? listed.find((p) => p.cost == null);
  const c = listed.find((p) => p.lifecycle === 'backorder') ?? listed.find((p) => p.quantity === 0);
  const picks = [...new Set([a, b, c].filter(Boolean) as Product[])];
  for (const p of listed) {
    if (picks.length >= 3) break;
    if (!picks.includes(p)) picks.push(p);
  }
  if (focus) {
    const f = ps.find((p) => p.sku.toUpperCase() === focus.toUpperCase());
    if (f && !picks.includes(f)) return [f, ...picks].slice(0, 3);
  }
  return picks;
}

export function Mapping() {
  const { supplier, viewer, dispatch, complete, goTo } = useSetup();
  const table = useMemo(() => feedTable(supplier), [supplier.fileSource]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mapping, setMapping] = useState<FieldMapping[]>(supplier.mapping);
  const [showAll, setShowAll] = useState(false);

  const preview = useMemo(() => (table ? buildProducts(table, mapping, supplier.requirements, supplier.issues) : []), [table, mapping, supplier.requirements, supplier.issues]);

  if (!table || !mapping.length) {
    return (
      <StepFrame title="Match your columns" continueDisabled>
        <EmptyState icon={<FileWarning className="h-8 w-8" />} title="No sample file yet">
          Load a sample in the connect step and we'll suggest how to read each column.
          <div className="mt-3"><Button size="sm" onClick={() => goTo('connect')}>Go to Connect your file</Button></div>
        </EmptyState>
      </StepFrame>
    );
  }

  const sum = mappingSummary(mapping);
  const pending = mapping.filter((m) => !m.confirmed);
  const ordered = [...mapping].sort((a, b) => Number(a.confidence >= AUTO_CONFIDENCE) - Number(b.confidence >= AUTO_CONFIDENCE));
  const mapped = new Set(mapping.filter((m) => m.target !== 'ignore').map((m) => m.target));
  const missingRequired = supplier.requirements.requiredFields.filter((f) => !mapped.has(f));
  // only the columns that need a human are shown by default; the confident ones fold away
  const needsLook = (m: FieldMapping) => m.confidence < AUTO_CONFIDENCE || !m.confirmed;
  const autoCount = mapping.filter((m) => !needsLook(m)).length;
  const rows = showAll || missingRequired.length ? ordered : ordered.filter(needsLook);

  const setTarget = (column: string, target: FlxField | 'ignore') =>
    setMapping((ms) => ms.map((m) => (m.column === column ? { ...m, target, confirmed: true } : target !== 'ignore' && m.target === target ? { ...m, target: 'ignore' } : m)));
  const confirm = (column: string) => setMapping((ms) => ms.map((m) => (m.column === column ? { ...m, confirmed: true } : m)));

  const save = () => {
    const r = recompute(supplier, mapping, supplier.issues);
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: { ...r, changeRequest: supplier.changeRequest?.stepId === 'mapping' ? undefined : supplier.changeRequest } });
    complete(`Matched ${mapping.filter((m) => m.target !== 'ignore').length} columns to Flxpoint fields`);
    void viewer;
  };

  return (
    <StepFrame
      title="Match your columns"
      subtitle="We read your file and suggested where each column goes. Only check the ones we weren't sure about."
      onContinue={save}
      continueDisabled={pending.length > 0}
      continueHint={pending.length ? `${pending.length} left to check` : undefined}
      aside={
        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Live preview · as Coastline sees it</p>
          {pickFilePreview(preview).map((p) => <ProductPreviewCard key={p.sku} p={p} audience="supplier" compact highlight={p.cost != null && p.msrp != null && p.cost > p.msrp ? 'problem' : undefined} />)}
          <p className="text-xs text-slate-500">Problems like the red one are fixed in the next step.</p>
        </div>
      }
    >
      <Callout tone={pending.length ? 'warn' : 'success'} title={`${sum.auto} of ${sum.total} matched automatically${sum.check ? `, check ${sum.check === 1 ? 'this one' : `these ${sum.check}`}` : ''}.`}>
        {pending.length ? 'Pick a field or choose "Don\'t import" for each highlighted column.' : 'All columns checked.'}
      </Callout>

      {missingRequired.length > 0 && (
        <Callout tone="error" title="Coastline needs a column for this">
          {missingRequired.map((f) => FIELD[f].label).join(', ')}: map one of your columns to {missingRequired.length > 1 ? 'them' : 'it'}.
        </Callout>
      )}

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5 font-medium">Your column</th>
              <th className="px-3 py-2.5 font-medium">Sample values</th>
              <th className="px-3 py-2.5 font-medium"><span className="flex items-center gap-2">Goes to <AiBadge /></span></th>
              <th className="w-10 px-3 py-2.5"><span className="sr-only">Confidence</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((m) => {
              const def = m.target !== 'ignore' ? FIELD[m.target] : undefined;
              const low = m.confidence < AUTO_CONFIDENCE;
              return (
                <tr key={m.column} className={clsx(!m.confirmed && 'bg-amber-50/70')}>
                  <td className="px-4 py-2.5 align-top">
                    <p className="font-medium text-slate-900">{m.column}</p>
                    {!m.confirmed && <Badge tone="amber" className="mt-1">Check this</Badge>}
                  </td>
                  <td className="max-w-[180px] px-3 py-2.5 align-top">
                    <div className="space-y-0.5">
                      {m.sample.map((v, i) => <p key={i} className="truncate font-mono text-xs text-slate-500">{v}</p>)}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="flex items-center gap-2">
                      <Select className="h-9" value={m.target} onChange={(e) => setTarget(m.column, e.target.value as FlxField | 'ignore')}>
                        {FLX_FIELDS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                        <option value="ignore">Don't import</option>
                      </Select>
                      {!m.confirmed && <Button size="sm" variant="secondary" onClick={() => confirm(m.column)}><Check className="h-3.5 w-3.5" /> OK</Button>}
                    </div>
                    {def && (
                      <p className="mt-1 text-xs text-slate-400" title={def.help}>
                        <ProtoNote>{def.assumption ? <AssumptionTag note={def.assumption}>{def.flx}</AssumptionTag> : def.flx} · <Tech>{def.job}</Tech></ProtoNote>
                        {low && def.help && <span className="block text-slate-500">{def.help}</span>}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 align-top"><ConfidenceDot value={m.confirmed && low ? 0.95 : m.confidence} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!missingRequired.length && autoCount > 0 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-brand-700">
            <ChevronDown className={clsx('h-4 w-4 transition-transform', showAll && 'rotate-180')} />
            {showAll ? 'Hide the columns we matched automatically' : `Show the ${autoCount} columns we matched automatically`}
          </button>
        )}
      </Card>
    </StepFrame>
  );
}
