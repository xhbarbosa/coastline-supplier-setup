import clsx from 'clsx';
import { AlertOctagon, AlertTriangle, Check, Lightbulb, Sparkles, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { AiBadge, Button, Card, EmptyState, Input, ProductPreviewCard, Tabs } from '../../../components/ui';
import { isResolved, issueCounts } from '../../../lib/rules';
import type { Issue, Severity } from '../../../store/types';
import { recompute } from '../feed';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';
import { pickFilePreview } from './Mapping';

type Filter = 'blocking' | 'warning' | 'auto';

export function Issues() {
  const { supplier, viewer, dispatch, complete } = useSetup();
  const issues = supplier.issues;
  const c = issueCounts(issues);
  const unresolved = issues.filter((i) => i.severity === 'blocking' && !isResolved(i)).length;
  const [filter, setFilter] = useState<Filter>(unresolved ? 'blocking' : c.warnings ? 'warning' : 'auto');
  const [focus, setFocus] = useState<string>();

  if (!supplier.fileSource) {
    return <StepFrame title="Fix issues" continueDisabled><EmptyState title="No sample file yet">Load a sample in the connect step first.</EmptyState></StepFrame>;
  }

  const update = (id: string, patch: Partial<Issue>, text?: string) => {
    const next = issues.map((i) => (i.id === id ? { ...i, ...patch } : i));
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: recompute(supplier, supplier.mapping, next), event: text ? { who: viewer.name, text } : undefined });
  };

  const shown = issues.filter((i) => i.severity === filter);
  const summary = `${c.needYou} need you · ${c.warnings} warnings · ${c.auto} fixed automatically`;

  return (
    <StepFrame
      title="Fix issues"
      subtitle={<>We checked every row of your file. <b className="text-slate-800">{summary}</b>.</>}
      onContinue={() => complete(`Resolved ${c.blocking} blocking issues and reviewed ${c.warnings} warnings`)}
      continueDisabled={unresolved > 0}
      continueHint={unresolved ? `${unresolved} to go` : undefined}
      aside={
        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Live preview · as Coastline sees it</p>
          {pickFilePreview(supplier.products, focus).map((p) => (
            <ProductPreviewCard key={p.sku} p={p} audience="supplier" compact highlight={(p.cost != null && p.msrp != null && p.cost > p.msrp) || p.cost == null ? 'problem' : undefined} />
          ))}
          <p className="text-xs text-slate-500">Click a SKU on any issue to see it here.</p>
        </div>
      }
    >
      {c.blocking > 0 && (
        // neutral progress, not an alarm: the supplier is working through a short list
        <div className="sticky top-[64px] z-20 -mb-4 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-slate-800">
              {unresolved ? <>{c.blocking - unresolved} of {c.blocking} decisions made</> : <span className="text-emerald-700">All {c.blocking} decisions made. You can continue.</span>}
            </span>
            {unresolved > 0 && <span className="text-slate-500">{unresolved} to go</span>}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((c.blocking - unresolved) / c.blocking) * 100}%` }} />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs<Filter>
          value={filter} onChange={setFilter}
          tabs={[
            { value: 'blocking', label: <>Needs you <Count n={c.blocking} tone="red" /></> },
            { value: 'warning', label: <>Warnings <Count n={c.warnings} tone="amber" /></> },
            { value: 'auto', label: <>Fixed automatically <Count n={c.auto} tone="sky" /></> },
          ]}
        />
        <AiBadge label="Plain-English explanations" />
      </div>

      <div className="space-y-3">
        {shown.length === 0 && <p className="text-sm text-slate-500">Nothing here.</p>}
        {shown.map((i) => <IssueCard key={i.id} issue={i} onUpdate={update} onSku={setFocus} focus={focus} />)}
      </div>
    </StepFrame>
  );
}

function Count({ n, tone }: { n: number; tone: 'red' | 'amber' | 'sky' }) {
  return <span className={clsx('ml-1 rounded-full px-1.5 text-xs', tone === 'red' ? 'bg-red-100 text-red-700' : tone === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700')}>{n}</span>;
}

const SEV: Record<Severity, { icon: typeof AlertOctagon; box: string; color: string }> = {
  blocking: { icon: AlertOctagon, box: 'border-red-200', color: 'text-red-600 bg-red-50' },
  warning: { icon: AlertTriangle, box: 'border-amber-200', color: 'text-amber-600 bg-amber-50' },
  auto: { icon: Sparkles, box: 'border-slate-200', color: 'text-sky-600 bg-sky-50' },
};

export function IssueCard({ issue: i, onUpdate, onSku, focus }: {
  issue: Issue; onUpdate: (id: string, patch: Partial<Issue>, text?: string) => void; onSku: (sku: string) => void; focus?: string;
}) {
  const s = SEV[i.severity];
  const Icon = s.icon;
  const resolved = i.severity === 'auto' ? i.chosenFixId !== 'undo' : isResolved(i);
  const chosen = i.fixes.find((f) => f.id === i.chosenFixId);
  const undone = i.severity === 'auto' && i.chosenFixId === 'undo';

  return (
    <Card className={clsx('p-4', resolved && i.severity !== 'auto' ? 'border-emerald-200' : s.box)}>
      <div className="flex gap-3">
        <span className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', resolved && i.severity !== 'auto' ? 'bg-emerald-50 text-emerald-600' : s.color)}>
          {resolved && i.severity !== 'auto' ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <p className="font-semibold text-slate-900">{i.title}</p>
            <p className="mt-0.5 text-sm text-slate-600">{undone ? 'Kept as sent.' : i.detail}</p>
          </div>
          {i.skus.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {i.skus.map((sku) => (
                <button key={sku} type="button" onClick={() => onSku(sku)}
                  className={clsx('rounded-md px-2 py-0.5 font-mono text-xs ring-1 ring-inset', focus === sku ? 'bg-brand-600 text-white ring-brand-600' : 'bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100')}>
                  {sku}
                </button>
              ))}
            </div>
          )}

          {i.severity === 'auto' ? (
            <div className="flex items-center gap-3 text-sm">
              {undone ? <span className="text-slate-500">Undone</span> : <span className="inline-flex items-center gap-1 text-sky-700"><Check className="h-4 w-4" /> Fixed</span>}
              {i.fixes.some((f) => f.id === 'undo') && (
                <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                  onClick={() => onUpdate(i.id, { chosenFixId: undone ? undefined : 'undo' })}>
                  <Undo2 className="h-3.5 w-3.5" /> {undone ? 'Redo the fix' : i.fixes.find((f) => f.id === 'undo')!.label}
                </button>
              )}
            </div>
          ) : chosen ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700"><Check className="h-4 w-4" /> {chosen.label}</span>
              {chosen.needsInput && (
                <span className="flex items-center gap-1">
                  {chosen.needsInput === 'money' && <span className="text-slate-500">$</span>}
                  <Input className="h-8 w-24" inputMode="decimal" value={i.input ?? ''} invalid={!isResolved(i)} onChange={(e) => onUpdate(i.id, { input: e.target.value }, undefined)} />
                </span>
              )}
              <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800" onClick={() => onUpdate(i.id, { chosenFixId: undefined })}>
                <Undo2 className="h-3.5 w-3.5" /> Undo
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {i.fixes.map((f, idx) => (
                <Button key={f.id} size="sm" variant={idx === 0 ? 'primary' : 'secondary'}
                  onClick={() => onUpdate(i.id, { chosenFixId: f.id, input: f.needsInput ? i.input ?? (f.needsInput === 'number' ? '0' : '') : i.input }, `Fixed "${i.title}": ${f.label}`)}>
                  {f.label}
                </Button>
              ))}
            </div>
          )}

          {i.exportTip && (
            <p className="flex items-start gap-1.5 text-xs text-slate-500"><Lightbulb className="mt-px h-3.5 w-3.5 shrink-0 text-amber-500" /> Next time: {i.exportTip}</p>
          )}
        </div>
      </div>
    </Card>
  );
}
