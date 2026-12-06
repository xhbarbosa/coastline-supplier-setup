import clsx from 'clsx';
import {
  AlertOctagon, AlertTriangle, Check, CheckCircle2, ChevronDown, FileWarning, Lightbulb, Pencil, Sparkles, Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AiBadge, Button, Card, EmptyState, Input, Select, Tech, Tooltip } from '../../../components/ui';
import { ProtoNote } from '../../../demo/protoNotes';
import { FIELD, FLX_FIELDS } from '../../../data/flxFields';
import { fmtMoney, parseMoney, parseQty, parseWeight } from '../../../lib/csv/normalize';
import { isResolved } from '../../../lib/rules';
import { toFeedRows, type FeedRow } from '../../../lib/rules/context';
import type { CellEdits, EditableCol, FieldMapping, FlxField, Issue, Product } from '../../../store/types';
import { ExtraInfoRows, missingExtra } from '../ExtraInfo';
import { feedTable, recompute } from '../feed';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

/** 3 representative products: a variant, one with a problem, one out of stock / backorder (used by Review). */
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

/** Which spreadsheet column each finding is about. */
type Col = 'sku' | 'title' | 'cost' | 'msrp' | 'map' | 'quantity' | 'upc' | 'listing';
const COL_OF: Record<string, Col> = {
  QTY_PLUS: 'quantity', QTY_TEXT_INSTOCK: 'quantity', QTY_MISSING: 'quantity', QTY_NEGATIVE: 'quantity', STATUS_BACKORDER: 'listing',
  COST_ABOVE_MSRP: 'cost', COST_MISSING: 'cost', UPC_SCI_NOTATION: 'upc', OPTIONAL_MISSING: 'upc',
  DUPLICATE_SKU: 'sku', SKU_CASE: 'sku', PARENT_MISSING: 'title', WHITESPACE: 'title', STATUS_DISCONTINUED: 'listing',
};
/** Findings the supplier can settle by typing the value in the table. */
const EDIT_COL: Record<string, EditableCol> = {
  QTY_PLUS: 'quantity', QTY_TEXT_INSTOCK: 'quantity', QTY_MISSING: 'quantity', QTY_NEGATIVE: 'quantity',
  COST_ABOVE_MSRP: 'cost', COST_MISSING: 'cost',
};

type Tone = 'red' | 'amber' | 'sky' | 'green' | undefined;
function toneOf(i: Issue): Tone {
  if (i.severity === 'blocking') return isResolved(i) ? 'green' : 'red';
  if (i.severity === 'warning') return i.chosenFixId === 'edited' ? 'green' : 'amber';
  return i.chosenFixId === 'undo' ? undefined : 'sky';
}
const RANK: Record<NonNullable<Tone>, number> = { red: 4, amber: 3, green: 2, sky: 1 };
const worst = (ts: Tone[]) => ts.reduce<Tone>((a, t) => (t && (!a || RANK[t] > RANK[a]) ? t : a), undefined);
const CELL_BG: Record<NonNullable<Tone>, string> = {
  red: 'bg-red-50 ring-1 ring-inset ring-red-200', amber: 'bg-amber-50', sky: 'bg-sky-50/60', green: 'bg-emerald-50',
};

/**
 * Review your products (file path): one screen for what used to be three steps.
 * Columns to confirm, decisions, every product as a spreadsheet, and the rules applied to every future file.
 */
export function Mapping() {
  const { supplier, viewer, dispatch, complete, goTo } = useSetup();
  const table = useMemo(() => feedTable(supplier), [supplier.fileSource]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showCols, setShowCols] = useState(false);
  const [focus, setFocus] = useState<string>();
  const [onlyProblems, setOnlyProblems] = useState(false);

  const mapping = supplier.mapping;
  const issues = supplier.issues;
  const edits: CellEdits = supplier.cellEdits ?? {};
  const feedRows = useMemo(() => (table ? toFeedRows(table, mapping) : []), [table, mapping]);

  // re-run the checks once on open, so wording and products follow the current rules for files loaded earlier
  useEffect(() => {
    if (table) dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: recompute(supplier, supplier.mapping, supplier.issues) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!table || !mapping.length) {
    return (
      <StepFrame title="Review your products" continueDisabled>
        <EmptyState icon={<FileWarning className="h-8 w-8" />} title="No sample file yet">
          Load a sample in the connect step and we'll read every row for you.
          <div className="mt-3"><Button size="sm" onClick={() => goTo('connect')}>Go to Connect your file</Button></div>
        </EmptyState>
      </StepFrame>
    );
  }

  // ---------- state changes (all recompute issues + products right away, so the table is always current) ----------
  const save = (nextMapping: FieldMapping[], nextIssues: Issue[], nextEdits: CellEdits, text?: string) =>
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: recompute(supplier, nextMapping, nextIssues, nextEdits),
      event: text ? { who: viewer.name, text } : undefined,
    });

  const setTarget = (column: string, target: FlxField | 'ignore') =>
    save(mapping.map((m) => (m.column === column ? { ...m, target, confirmed: true } : target !== 'ignore' && m.target === target ? { ...m, target: 'ignore' as const } : m)), issues, edits);
  const confirm = (column: string) => save(mapping.map((m) => (m.column === column ? { ...m, confirmed: true } : m)), issues, edits);
  const acceptAll = () => save(mapping.map((m) => ({ ...m, confirmed: true })), issues, edits, 'Accepted the suggested column matches');

  const chooseFix = (i: Issue, fixId: string | undefined, input?: string) => {
    // picking a fix for the whole group replaces values typed for those rows
    const col = EDIT_COL[i.code];
    const nextEdits = col ? clearEdits(edits, i.skus, col) : edits;
    const fix = i.fixes.find((f) => f.id === fixId);
    save(mapping, issues.map((x) => (x.id === i.id ? { ...x, chosenFixId: fixId, input: input ?? x.input } : x)), nextEdits,
      fix ? `Fixed "${i.title}": ${fix.label}` : undefined);
  };
  const setInput = (i: Issue, input: string) => save(mapping, issues.map((x) => (x.id === i.id ? { ...x, input } : x)), edits);

  const editCell = (sku: string, col: EditableCol, value: string) => {
    const v = value.trim().replace(/^\$/, '');
    const ok = v === '' || (col === 'quantity' ? parseQty(v) != null && parseQty(v)! >= 0 : parseMoney(v) != null && parseMoney(v)! >= 0);
    if (!ok) return false;
    const row = { ...(edits[sku] ?? {}) };
    if (v === '') delete row[col]; else row[col] = v;
    const nextEdits = { ...edits, [sku]: row };
    if (!Object.keys(row).length) delete nextEdits[sku];
    // a finding is settled once every row it covers has a typed value
    const nextIssues = issues.map((i) => {
      if (EDIT_COL[i.code] !== col || i.severity === 'auto') return i;
      const all = i.skus.every((s) => nextEdits[s]?.[col] != null);
      if (all) return { ...i, chosenFixId: 'edited' };
      return i.chosenFixId === 'edited' ? { ...i, chosenFixId: undefined } : i;
    });
    save(mapping, nextIssues, nextEdits, v ? `Typed ${col === 'quantity' ? 'stock' : col === 'cost' ? 'wholesale price' : 'retail price'} ${v} for ${sku}` : undefined);
    return true;
  };

  // ---------- derived ----------
  const pending = mapping.filter((m) => !m.confirmed);
  const mapped = new Set(mapping.filter((m) => m.target !== 'ignore').map((m) => m.target));
  const missingRequired = supplier.requirements.requiredFields.filter((f) => !mapped.has(f));
  const extraLeft = missingExtra(supplier).length;
  const blocking = issues.filter((i) => i.severity === 'blocking');
  const unresolved = blocking.filter((i) => !isResolved(i));
  const warnings = issues.filter((i) => i.severity === 'warning');
  const autos = issues.filter((i) => i.severity === 'auto');
  const todo = pending.length + unresolved.length + missingRequired.length + extraLeft;
  const totalTodo = pending.length + blocking.length + missingRequired.length + (supplier.requirements.customFields?.length ?? 0);

  const bySku = new Map<string, Issue[]>();
  issues.forEach((i) => i.skus.forEach((s) => bySku.set(s, [...(bySku.get(s) ?? []), i])));
  const rowTone = (p: Product) => worst((bySku.get(p.sku.toUpperCase()) ?? []).map(toneOf));
  const products = [...supplier.products]
    .filter((p) => !onlyProblems || ['red', 'amber'].includes(rowTone(p) ?? ''))
    // file order, so rows never jump while you type; the toggle narrows to rows to check
    .sort((a, b) => (a.sourceRow ?? 0) - (b.sourceRow ?? 0));
  const problemRows = supplier.products.filter((p) => ['red', 'amber'].includes(rowTone(p) ?? '')).length;

  const jump = (sku: string) => {
    setFocus(sku);
    setOnlyProblems(false);
    requestAnimationFrame(() => document.getElementById(`row-${sku}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const fieldSelect = (m: FieldMapping) => (
    <Select className="h-9 min-w-0 flex-1" value={m.target} onChange={(e) => setTarget(m.column, e.target.value as FlxField | 'ignore')}>
      {FLX_FIELDS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
      <option value="ignore">Don't import this column</option>
    </Select>
  );

  return (
    <StepFrame
      wide
      title="Review your products"
      subtitle={<>We read all {table.rows.length} rows of <b className="text-slate-800">{supplier.fileSource?.name}</b>. Below is every product exactly as Coastline will import it. Settle the red items; everything else already has a safe default you can change.</>}
      onContinue={() => complete(`Matched ${mapping.filter((m) => m.target !== 'ignore').length} columns and reviewed ${supplier.products.length} products (${blocking.length} decisions, ${warnings.length} defaults)`)}
      continueDisabled={todo > 0}
      continueHint={todo ? `${todo} left to settle` : undefined}
    >
      {/* sticky progress: the whole page in one line */}
      <div className="sticky top-[4.5714rem] z-20 -mb-4 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm shadow-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Progress done={!pending.length && !missingRequired.length && !extraLeft} label={pending.length ? `${pending.length} column${pending.length > 1 ? 's' : ''} to confirm` : missingRequired.length ? 'A required column is missing' : extraLeft ? `${extraLeft} more info Coastline asked for` : `${mapping.length} columns matched`} />
          <Progress done={!unresolved.length} label={blocking.length ? `${blocking.length - unresolved.length} of ${blocking.length} decisions made` : 'No decisions needed'} />
          <span className="flex items-center gap-1.5 text-slate-500"><span className="h-2 w-2 rounded-full bg-amber-400" /> {warnings.length} defaults to check</span>
          <span className="flex items-center gap-1.5 text-slate-500"><span className="h-2 w-2 rounded-full bg-sky-400" /> {autos.length} fixed for you</span>
          <span className="ml-auto font-medium text-slate-800">{todo ? `${todo} to go` : <span className="text-emerald-700">All set. You can continue.</span>}</span>
        </div>
        {totalTodo > 0 && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((totalTodo - todo) / totalTodo) * 100}%` }} />
          </div>
        )}
      </div>

      {/* 1. columns */}
      <Section n={1} title="Your columns" done={!pending.length && !missingRequired.length && !extraLeft}
        hint={pending.length ? `We matched ${mapping.length - pending.length} of ${mapping.length} on our own. Confirm ${pending.length > 1 ? 'these' : 'this one'}.` : `All ${mapping.length} matched.`}
        action={pending.length > 0 && <Button size="sm" onClick={acceptAll}><Check className="h-3.5 w-3.5" /> Use our suggestion{pending.length > 1 ? 's' : ''}</Button>}>
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {missingRequired.length > 0 && (
            <p className="flex items-center gap-2 bg-red-50 px-4 py-2.5 text-sm text-red-800">
              <AlertOctagon className="h-4 w-4 shrink-0" /> Coastline needs {missingRequired.map((f) => FIELD[f].label).join(', ')}. Pick which of your columns has {missingRequired.length > 1 ? 'them' : 'it'}.
            </p>
          )}
          <ExtraInfoRows columns={table.headers} />
          {pending.map((m) => {
            const def = m.target !== 'ignore' ? FIELD[m.target] : undefined;
            return (
              <div key={m.column} className="bg-amber-50/40 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-40 shrink-0 text-sm">Your column <b className="text-slate-900">"{m.column}"</b></span>
                  <span className="flex w-56 shrink-0 flex-wrap gap-1">
                    {[...new Set(m.sample.filter(Boolean))].slice(0, 3).map((v, i) => (
                      <span key={i} className="max-w-[11.4286rem] truncate rounded bg-white px-1.5 py-0.5 font-mono text-[0.7857rem] text-slate-600 ring-1 ring-slate-200">{v}</span>
                    ))}
                  </span>
                  <span className="flex items-center gap-1 text-sm text-slate-500">→ <AiBadge label="Suggestion" /></span>
                  <div className="flex min-w-[18.5714rem] flex-1 items-center gap-2">
                    {fieldSelect(m)}
                    <Button size="sm" variant="secondary" onClick={() => confirm(m.column)}><Check className="h-3.5 w-3.5" /> That's right</Button>
                  </div>
                </div>
                {def?.help && <p className="mt-1.5 text-xs text-slate-500">{def.help}</p>}
              </div>
            );
          })}
          <button type="button" onClick={() => setShowCols((v) => !v)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="text-slate-700">{mapping.length - pending.length} columns matched automatically</span>
            <span className="ml-auto flex items-center gap-1 text-slate-500">{showCols ? 'Hide' : 'See all'} <ChevronDown className={clsx('h-4 w-4 transition-transform', showCols && 'rotate-180')} /></span>
          </button>
          {showCols && (
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 px-4 py-3">
              {mapping.filter((m) => m.confirmed).map((m) => {
                const def = m.target !== 'ignore' ? FIELD[m.target] : undefined;
                return (
                  <div key={m.column} className="flex items-center gap-2 text-sm">
                    <span className="w-28 shrink-0 truncate font-medium text-slate-800" title={m.column}>{m.column}</span>
                    <span className="text-slate-400">→</span>
                    {fieldSelect(m)}
                    {def && <ProtoNote><Tech className="hidden xl:inline">{def.flx}</Tech></ProtoNote>}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </Section>

      {/* 2. decisions + defaults */}
      {(blocking.length > 0 || warnings.length > 0) && (
        <Section n={2} title="What we found" done={!unresolved.length}
          hint={<>Each one applies to the rows listed. Prefer to fix row by row? Type the value in the table below. <AiBadge label="Plain-English explanations" className="ml-1" /></>}>
          <div className="space-y-2">
            {blocking.map((i) => <Finding key={i.id} issue={i} onFix={chooseFix} onInput={setInput} onSku={jump} focus={focus} />)}
            {warnings.map((i) => <Finding key={i.id} issue={i} onFix={chooseFix} onInput={setInput} onSku={jump} focus={focus} />)}
          </div>
        </Section>
      )}

      {/* 3. the spreadsheet */}
      <Section n={3} title={`Your ${supplier.products.length} products, as Coastline will import them`}
        hint="Stock, wholesale and retail are editable: click a cell and type. Crossed-out values are what your file said."
        action={
          <div className="flex rounded-md border border-slate-200 p-0.5 text-xs">
            {[false, true].map((v) => (
              <button key={String(v)} type="button" onClick={() => setOnlyProblems(v)}
                className={clsx('rounded px-2.5 py-1 font-medium', onlyProblems === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50')}>
                {v ? `Only rows to check (${problemRows})` : `All (${supplier.products.length})`}
              </button>
            ))}
          </div>
        }>
        <Sheet products={products} feedRows={feedRows} bySku={bySku} edits={edits} focus={focus} onEdit={editCell} />
        <Legend />
      </Section>

      {/* 4. handled for you + rules for future files */}
      <Section n={4} title="Handled for you" hint="Nothing to do. Undo anything that looks wrong.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="divide-y divide-slate-100">
            {autos.map((i) => <AutoFix key={i.id} issue={i} onUndo={(undo) => chooseFix(i, undo ? 'undo' : undefined)} onSku={jump} />)}
          </Card>
          <StockRulesCard />
        </div>
      </Section>
    </StepFrame>
  );
}

function clearEdits(edits: CellEdits, skus: string[], col: EditableCol): CellEdits {
  const next = { ...edits };
  for (const s of skus) {
    if (next[s]?.[col] == null) continue;
    const row = { ...next[s] };
    delete row[col];
    if (Object.keys(row).length) next[s] = row; else delete next[s];
  }
  return next;
}

// ---------- layout bits ----------
function Section({ n, title, hint, action, done, children }: { n: number; title: ReactNode; hint?: ReactNode; action?: ReactNode; done?: boolean; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <span className={clsx('flex h-5 w-5 items-center justify-center rounded-full text-[0.7857rem]', done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600')}>
              {done ? <Check className="h-3 w-3" /> : n}
            </span>
            {title}
          </h2>
          {hint && <p className="mt-0.5 text-sm text-slate-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Progress({ done, label }: { done: boolean; label: string }) {
  return (
    <span className={clsx('flex items-center gap-1.5', done ? 'text-emerald-700' : 'font-medium text-slate-800')}>
      {done ? <CheckCircle2 className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-red-500" />} {label}
    </span>
  );
}

function SkuChips({ skus, onSku, focus }: { skus: string[]; onSku: (s: string) => void; focus?: string }) {
  if (!skus.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {skus.map((sku) => (
        <button key={sku} type="button" onClick={() => onSku(sku)} title="Show this row in the table"
          className={clsx('rounded px-1.5 py-0.5 font-mono text-[0.7857rem] ring-1 ring-inset', focus === sku ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-100')}>
          {sku}
        </button>
      ))}
    </span>
  );
}

// ---------- one finding (decision or default) ----------
function Finding({ issue: i, onFix, onInput, onSku, focus }: {
  issue: Issue; onFix: (i: Issue, fixId: string | undefined, input?: string) => void; onInput: (i: Issue, v: string) => void;
  onSku: (s: string) => void; focus?: string;
}) {
  const tone = toneOf(i);
  const isDecision = i.severity === 'blocking';
  const selected = i.chosenFixId ?? (isDecision ? undefined : i.fixes[0]?.id);
  const chosen = i.fixes.find((f) => f.id === selected);
  const Icon = tone === 'green' ? Check : isDecision ? AlertOctagon : AlertTriangle;
  return (
    <Card id={`issue-${i.id}`} className={clsx('border-l-4 p-3.5', tone === 'red' ? 'border-l-red-500' : tone === 'green' ? 'border-l-emerald-500' : 'border-l-amber-400')}>
      <div className="flex gap-3">
        <Icon className={clsx('mt-0.5 h-4 w-4 shrink-0', tone === 'red' ? 'text-red-600' : tone === 'green' ? 'text-emerald-600' : 'text-amber-500')} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <p className="font-medium text-slate-900">{i.title}</p>
            <span className={clsx('rounded px-1.5 text-[0.7857rem] font-medium', isDecision ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700')}>
              {isDecision ? 'Needs your decision' : 'Default applied'}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">{i.detail}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <SkuChips skus={i.skus} onSku={onSku} focus={focus} />
            <span className="mx-1 hidden h-4 w-px bg-slate-200 sm:block" />
            {i.chosenFixId === 'edited' ? (
              <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700"><Pencil className="h-3.5 w-3.5" /> You typed the values in the table</span>
            ) : i.fixes.map((f) => (
              <button key={f.id} type="button"
                onClick={() => onFix(i, f.id, f.needsInput ? i.input ?? (f.needsInput === 'number' ? '0' : '') : undefined)}
                className={clsx('inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium ring-1 ring-inset transition',
                  selected === f.id ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50')}>
                {selected === f.id && <Check className="h-3 w-3" />} {f.label}
              </button>
            ))}
            {chosen?.needsInput && i.chosenFixId !== 'edited' && (
              <span className="flex items-center gap-1">
                {chosen.needsInput === 'money' && <span className="text-sm text-slate-500">$</span>}
                <Input className="h-7 w-20 text-sm" inputMode="decimal" value={i.input ?? ''} invalid={!isResolved({ ...i, chosenFixId: chosen.id })} onChange={(e) => onInput(i, e.target.value)} />
              </span>
            )}
            {isDecision && i.chosenFixId && i.chosenFixId !== 'edited' && (
              <button type="button" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800" onClick={() => onFix(i, undefined)}>
                <Undo2 className="h-3 w-3" /> Undo
              </button>
            )}
          </div>
          {i.exportTip && <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500"><Lightbulb className="mt-px h-3.5 w-3.5 shrink-0 text-amber-500" /> Next time: {i.exportTip}</p>}
        </div>
      </div>
    </Card>
  );
}

function AutoFix({ issue: i, onUndo, onSku }: { issue: Issue; onUndo: (undo: boolean) => void; onSku: (s: string) => void }) {
  const undone = i.chosenFixId === 'undo';
  const undo = i.fixes.find((f) => f.id === 'undo');
  return (
    <div className="flex gap-2.5 px-3.5 py-2.5 text-sm">
      <Sparkles className={clsx('mt-0.5 h-4 w-4 shrink-0', undone ? 'text-slate-300' : 'text-sky-500')} />
      <div className="min-w-0 flex-1">
        <p className={clsx('font-medium', undone ? 'text-slate-400 line-through' : 'text-slate-800')}>{i.title}</p>
        <p className="text-xs text-slate-500">{undone ? 'Kept as sent.' : i.detail}</p>
        {i.skus.length > 0 && i.skus.length <= 6 && <div className="mt-1"><SkuChips skus={i.skus} onSku={onSku} /></div>}
      </div>
      {undo && (
        <button type="button" className="inline-flex h-6 shrink-0 items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800" onClick={() => onUndo(!undone)}>
          <Undo2 className="h-3 w-3" /> {undone ? 'Redo' : 'Undo'}
        </button>
      )}
    </div>
  );
}

// ---------- the spreadsheet ----------
/** One short phrase per finding, for the "What we found" column. */
function shortNote(i: Issue, raw: FeedRow | undefined, p: Product): string {
  const q = raw?.v.quantity ?? '';
  switch (i.code) {
    case 'QTY_PLUS': return `Stock "${q}" read as ${parseInt(q, 10)}`;
    case 'QTY_TEXT_INSTOCK': return `Stock says "${q}"`;
    case 'QTY_MISSING': return `No stock number${q ? ` ("${q}")` : ''}`;
    case 'QTY_NEGATIVE': return `Negative stock (${q})`;
    case 'COST_ABOVE_MSRP': return 'Wholesale higher than retail';
    case 'COST_MISSING': return 'No wholesale price';
    case 'UPC_SCI_NOTATION': return 'UPC ruined by Excel';
    case 'OPTIONAL_MISSING': return `No ${[!raw?.v.upc && 'UPC', !raw?.v.image && 'image'].filter(Boolean).join(' or ')}`;
    case 'DUPLICATE_SKU': return 'In the file twice; kept the newest';
    case 'SKU_CASE': return 'SKU capitalized';
    case 'PARENT_MISSING': return 'Its product group is missing';
    case 'WHITESPACE': return 'Extra spaces trimmed';
    case 'STATUS_DISCONTINUED': return 'Marked discontinued';
    case 'STATUS_BACKORDER': return `Backorder until ${p.restockDate ?? '?'}`;
    default: return i.title;
  }
}

const NOTE_COLOR: Record<NonNullable<Tone>, string> = { red: 'text-red-700', amber: 'text-amber-700', green: 'text-emerald-700', sky: 'text-sky-700' };

function Sheet({ products, feedRows, bySku, edits, focus, onEdit }: {
  products: Product[]; feedRows: FeedRow[]; bySku: Map<string, Issue[]>; edits: CellEdits; focus?: string;
  onEdit: (sku: string, col: EditableCol, v: string) => boolean;
}) {
  const rawOf = new Map(feedRows.map((r) => [r.line, r]));
  const th = 'px-2.5 py-2 text-left font-medium';
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[70rem] border-collapse text-sm">
        <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
          <tr className="border-b border-slate-200">
            <th className="w-1 p-0" />
            <th className={th}>SKU</th>
            <th className={th}>Product</th>
            <th className={clsx(th, 'text-right')}><HeadHelp label="Wholesale" field="cost" /></th>
            <th className={clsx(th, 'text-right')}><HeadHelp label="Retail" field="msrp" /></th>
            <th className={clsx(th, 'text-right')}><HeadHelp label="Min. ad price" field="map" /></th>
            <th className={clsx(th, 'text-right')}>Stock</th>
            <th className={th}>UPC</th>
            <th className={th}>On Coastline</th>
            <th className={th}>What we found</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => {
            const key = p.sku.toUpperCase();
            const raw = p.sourceRow != null ? rawOf.get(p.sourceRow) : undefined;
            const found = bySku.get(key) ?? [];
            const at = (col: Col) => found.filter((i) => COL_OF[i.code] === col);
            const cellTone = (col: Col) => worst(at(col).map(toneOf));
            const tip = (col: Col) => at(col).map((i) => i.title).join(' · ') || undefined;
            const rowTone = worst(found.map(toneOf));
            const e = edits[key] ?? {};
            const changedMoney = (r: string | undefined, v: number | undefined) => !!r && parseMoney(r) !== v;
            return (
              <tr key={key + (p.sourceRow ?? '')} id={`row-${key}`}
                className={clsx('border-b border-slate-100 align-top transition-colors', focus === key && 'bg-brand-50/60', p.excluded && 'text-slate-400')}>
                <td className={clsx('w-1 p-0', rowTone === 'red' ? 'bg-red-500' : rowTone === 'amber' ? 'bg-amber-400' : rowTone === 'green' ? 'bg-emerald-400' : '')} />
                <Cell tone={cellTone('sku')} tip={tip('sku')} before={raw && (raw.v.sku ?? '').trim() !== p.sku ? raw.v.sku : undefined}>
                  <span className="font-mono text-xs">{p.sku}</span>
                </Cell>
                <Cell tone={cellTone('title')} tip={tip('title')} className="max-w-[15.7143rem]">
                  <span className="line-clamp-2">{p.title}</span>
                  {Object.values(p.options).length > 0 && <span className="block text-xs text-slate-400">{Object.values(p.options).join(' · ')}</span>}
                </Cell>
                <EditCell tone={cellTone('cost')} tip={tip('cost')} money edited={e.cost != null}
                  value={p.cost} before={changedMoney(raw?.v.cost, p.cost) || (!raw?.v.cost && p.cost != null) ? raw?.v.cost || 'blank' : undefined}
                  onCommit={(v) => onEdit(key, 'cost', v)} />
                <EditCell tone={undefined} money edited={e.msrp != null}
                  value={p.msrp} before={changedMoney(raw?.v.msrp, p.msrp) ? raw?.v.msrp : undefined}
                  onCommit={(v) => onEdit(key, 'msrp', v)} />
                <Cell className="text-right tabular-nums" before={raw?.v.map && /^n\/?a$/i.test(raw.v.map) ? raw.v.map : undefined}>
                  {p.map != null ? fmtMoney(p.map) : <span className="text-slate-300">none</span>}
                </Cell>
                <EditCell tone={cellTone('quantity')} tip={tip('quantity')} edited={e.quantity != null}
                  value={p.quantity} before={raw && (raw.v.quantity ?? '') !== String(p.quantity) ? raw.v.quantity || 'blank' : undefined}
                  onCommit={(v) => onEdit(key, 'quantity', v)} />
                <Cell tone={cellTone('upc')} tip={tip('upc')} before={raw?.v.upc && raw.v.upc !== (p.upc ?? '') ? raw.v.upc : undefined}>
                  {p.upc ? <span className="font-mono text-xs">{p.upc}</span> : <span className="text-slate-300">none</span>}
                </Cell>
                <Cell tone={cellTone('listing')} tip={tip('listing')}>
                  <Listing p={p} />
                </Cell>
                <td className="px-2.5 py-2 text-xs">
                  {found.length === 0 ? <span className="text-slate-300">–</span> : (
                    <ul className="space-y-0.5">
                      {[...found].sort((a, b) => RANK[toneOf(b) ?? 'sky'] - RANK[toneOf(a) ?? 'sky']).map((i) => {
                        const t = toneOf(i);
                        return (
                          <li key={i.id}>
                            <button type="button" className={clsx('text-left hover:underline', t ? NOTE_COLOR[t] : 'text-slate-400')}
                              onClick={() => document.getElementById(`issue-${i.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                              {shortNote(i, raw, p)}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function HeadHelp({ label, field }: { label: string; field: FlxField }) {
  return <Tooltip text={FIELD[field].help ?? FIELD[field].label} side="bottom"><span className="cursor-help border-b border-dotted border-slate-400">{label}</span></Tooltip>;
}

function Cell({ tone, tip, before, className, children }: { tone?: Tone; tip?: string; before?: string; className?: string; children: ReactNode }) {
  const body = (
    <>
      {before != null && <span className="block font-mono text-[0.7857rem] text-slate-400 line-through">{before}</span>}
      {children}
    </>
  );
  return (
    <td className={clsx('px-2.5 py-2', tone && CELL_BG[tone], className)}>
      {tip ? <Tooltip text={tip}><span className="block">{body}</span></Tooltip> : body}
    </td>
  );
}

function EditCell({ value, money, before, tone, tip, edited, onCommit }: {
  value: number | undefined; money?: boolean; before?: string; tone?: Tone; tip?: string; edited: boolean; onCommit: (v: string) => boolean;
}) {
  const shown = value == null ? '' : money ? value.toFixed(2) : String(value);
  const [draft, setDraft] = useState<string>();
  const [bad, setBad] = useState(false);
  const commit = () => {
    if (draft == null) return;
    if (draft.trim() === shown) { setDraft(undefined); return; }
    const ok = onCommit(draft);
    setBad(!ok);
    if (ok) setDraft(undefined);
  };
  return (
    <Cell tone={edited ? 'green' : tone} tip={tip} before={edited ? undefined : before} className="text-right">
      <span className="flex items-center justify-end gap-0.5">
        {money && <span className="text-slate-400">$</span>}
        <input
          value={draft ?? shown}
          placeholder={money ? 'add' : '0'}
          inputMode="decimal"
          onChange={(e) => { setDraft(e.target.value); setBad(false); }}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(undefined); setBad(false); } }}
          className={clsx('w-16 rounded border bg-transparent px-1 py-0.5 text-right tabular-nums outline-none transition',
            bad ? 'border-red-400 bg-white' : 'border-transparent hover:border-slate-300 hover:bg-white focus:border-brand-500 focus:bg-white')}
        />
      </span>
      {edited && <span className="block text-[0.7143rem] font-medium text-emerald-700">you typed this</span>}
      {bad && <span className="block text-[0.7143rem] text-red-600">numbers only</span>}
    </Cell>
  );
}

function Listing({ p }: { p: Product }) {
  if (p.excluded) return <span className="text-xs font-medium text-slate-500">Not listed · {p.excluded.reason.toLowerCase()}</span>;
  if (p.lifecycle === 'backorder') return <span className="text-xs text-slate-700">Listed · 0 until {p.restockDate}</span>;
  if (p.quantity === 0) return <span className="text-xs text-slate-700">Listed · out of stock</span>;
  return <span className="text-xs text-emerald-700">Listed</span>;
}

function Legend() {
  const dot = (c: string, t: string) => <span className="flex items-center gap-1.5"><span className={clsx('h-2.5 w-2.5 rounded-sm', c)} /> {t}</span>;
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
      {dot('bg-red-200', 'Needs your decision')}
      {dot('bg-amber-200', 'Default applied, check it')}
      {dot('bg-emerald-200', 'Settled')}
      {dot('bg-sky-200', 'Fixed for you')}
    </div>
  );
}

// ---------- rules that apply to every file from now on ----------
const FREQ = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' } as const;

function StockRulesCard() {
  const { supplier } = useSetup();
  const disc = supplier.issues.find((i) => i.code === 'STATUS_DISCONTINUED');
  const discOn = disc ? disc.chosenFixId !== 'active' : true;
  const freq = supplier.connection?.inventoryFrequency ?? 'daily';
  const rules: [boolean, string, ReactNode][] = [
    [discOn, 'Discontinued → not listed', discOn ? 'Rows marked DISC or discontinued stay off Coastline.' : 'You said the discontinued item is still active.'],
    [true, 'Backorder with a date → 0, keep the date', 'Shoppers see when it is back.'],
    [true, 'Blank, text or negative stock → 0', 'Unless you set a number above. Nothing oversells.'],
    [true, `Your file updates ${FREQ[freq]}`, <>Change it in the connect step. <ProtoNote><Tech>Get Inventory [Secondary]</Tech></ProtoNote></>],
  ];
  return (
    <Card className="p-3.5">
      <p className="text-sm font-medium text-slate-900">Rules for every file you send from now on</p>
      <ul className="mt-2 space-y-2">
        {rules.map(([on, title, text]) => (
          <li key={title} className="flex gap-2 text-sm">
            <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', on ? 'text-emerald-600' : 'text-slate-300')} />
            <span><span className="font-medium text-slate-800">{title}</span> <span className="text-slate-500">· {text}</span></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
