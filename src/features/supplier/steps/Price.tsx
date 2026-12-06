import clsx from 'clsx';
import { Fragment, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, FileSpreadsheet, Percent, ScrollText } from 'lucide-react';
import {
  AiBadge, Button, Callout, Card, ConfidenceDot, FileDrop, Input, ProductPicker, RadioCards, Tech,
} from '../../../components/ui';
import { SALTMARSH_CATALOG, variantLabel, type ShopifyVariant } from '../../../data/saltmarshShopify';
import { loadSample } from '../../../lib/csv/parse';
import { fmtMoney } from '../../../lib/csv/normalize';
import { matchPriceList, type MatchRow } from '../../../lib/pricelist/matchShopify';
import { deriveShopifyProducts, flowOf, listPrices, matchedLineCount, type ShopifyFlow } from '../../../lib/shopify/flow';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const SAMPLE = 'saltmarsh-candle-co_price-list_emailed.csv';

export function Price() {
  const { supplier, viewer, dispatch, complete } = useSetup();
  const flow = flowOf(supplier);
  const [error, setError] = useState<string>();
  const [fileName, setFileName] = useState<string | undefined>(flow.priceList ? SAMPLE : undefined);
  const result = flow.priceList;
  const catalog = SALTMARSH_CATALOG;
  const jar = catalog.find((v) => v.key === 'jar-ssd-08')!;

  const setFlow = (p: Partial<typeof flow>, text?: string) =>
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: (s) => ({ shopifyFlow: { ...s.shopifyFlow, ...p } }), event: text ? { who: viewer.name, text } : undefined });

  const ingest = (text: string, name: string) => {
    try {
      const r = matchPriceList(text, catalog);
      if (!r.totalLines) throw new Error('empty');
      setError(undefined);
      setFileName(name);
      setFlow({ priceSource: 'list', priceList: r, acceptInherited: true, priceSplit: undefined, priceSame: undefined, lineMatches: undefined, priceEdits: undefined, inheritSplit: undefined, inheritSame: undefined }, `Uploaded the price list (${r.matchedLines} of ${r.totalLines} lines matched)`);
    } catch {
      setError("We couldn't read prices from that file. Is it a CSV with product names and a wholesale column?");
    }
  };

  const prices = listPrices(flow);
  const priced = Object.keys(prices).length;
  const ready = flow.priceSource === 'discount' ? flow.discountPct > 0 && flow.discountPct < 100
    : !!result && matchedLineCount(flow) > 0;

  const finish = () => {
    const products = deriveShopifyProducts({ ...supplier, shopifyFlow: flow });
    const base = listPrices({ ...flow, priceEdits: undefined });
    const edited = Object.keys(flow.priceEdits ?? {}).filter((k) => prices[k] !== base[k]).length;
    const pl = result ? { matched: matchedLineCount(flow), total: result.totalLines, inherited: flow.acceptInherited ? result.inherit.reduce((a, i) => a + i.variantKeys.length, 0) : 0, edited } : undefined;
    const policies = result?.policy && !supplier.policies ? { ...result.policy } : supplier.policies;
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: { products, priceList: pl, policies } });
    complete(flow.priceSource === 'discount' ? `Set Coastline's price as ${flow.discountPct}% off retail` : `Confirmed wholesale prices for ${priced} products`);
  };

  return (
    <StepFrame
      title="Your price to Coastline"
      subtitle="Shopify knows what shoppers pay. We need what Coastline pays you."
      onContinue={finish}
      continueDisabled={!ready}
      continueHint={!ready ? 'Upload your list or set a discount' : undefined}
    >
      <Card className="p-5">
        <h2 className="font-semibold text-slate-900">Three prices, one question</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <PriceBox amount={fmtMoney(jar.price).replace('.00', '')} label="Shopify price" text="What shoppers pay you (retail)" />
          <PriceBox amount={fmtMoney(jar.costPerItem).replace('.00', '')} label="Shopify 'cost per item'" text="What it costs you to make. We never share this." muted />
          <PriceBox amount="?" label="Your wholesale price" text="What Coastline pays you. This is what we need." highlight />
        </div>
        <p className="mt-3 text-xs text-slate-500">Example: {variantLabel(jar)}.</p>
      </Card>

      <RadioCards<'list' | 'discount'>
        options={[
          { value: 'list', icon: <FileSpreadsheet className="h-4 w-4" />, title: 'Upload my price list', subtitle: 'Your spreadsheet from Excel or Google Sheets. We match it to your Shopify products.' },
          { value: 'discount', icon: <Percent className="h-4 w-4" />, title: 'A discount off my retail price', subtitle: 'One percentage for everything.' },
        ]}
        value={flow.priceSource}
        onChange={(v) => setFlow({ priceSource: v })}
      />

      {flow.priceSource === 'discount' && (
        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-700">Coastline pays</span>
            <Input type="number" min={1} max={90} className="w-24" value={flow.discountPct}
              onChange={(e) => setFlow({ discountPct: Math.max(0, Math.min(95, Number(e.target.value) || 0)) })} />
            <span className="text-sm text-slate-700">% off my Shopify price</span>
          </div>
          <p className="text-sm text-slate-600">
            Preview: {variantLabel(jar)}: <b>{fmtMoney(jar.price)}</b> → <b className="text-brand-700">{fmtMoney(jar.price * (1 - flow.discountPct / 100))}</b>
          </p>
        </Card>
      )}

      {flow.priceSource === 'list' && (
        <div className="space-y-4">
          {/* once a list is read, the uploader folds away so the result is what you see */}
          {!result && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={() => loadSample(SAMPLE).then((t) => ingest(t, SAMPLE)).catch(() => setError('Could not load the sample.'))}>
                  <ScrollText className="h-4 w-4" /> Use the list you emailed Dana
                </Button>
                <span className="text-sm text-slate-400">or</span>
              </div>
              <FileDrop onFile={(f) => f.text().then((t) => ingest(t, f.name))} hint="In Excel or Google Sheets: File → Download / Save as → CSV. Title rows and notes are fine." />
            </>
          )}
          {error && <Callout tone="error">{error}</Callout>}
          {result && <MatchSummary flow={flow} setFlow={setFlow} fileName={fileName} priced={priced}
            onReplace={() => setFlow({ priceList: undefined })} />}
        </div>
      )}
    </StepFrame>
  );
}

function PriceBox({ amount, label, text, muted, highlight }: { amount: string; label: string; text: string; muted?: boolean; highlight?: boolean }) {
  return (
    <div className={clsx('rounded-lg p-3', highlight ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-slate-50')}>
      <p className={clsx('text-2xl font-semibold', highlight ? 'text-brand-700' : muted ? 'text-slate-400' : 'text-slate-900')}>{amount}</p>
      <p className="mt-1 text-sm font-medium text-slate-800">{label}</p>
      <p className="text-xs text-slate-500">{text}</p>
    </div>
  );
}

const find = (k: string) => SALTMARSH_CATALOG.find((v) => v.key === k)!;
const optionsOf = (v: ShopifyVariant) => Object.values(v.options).join(' / ') || v.productTitle;

/** Labels for the "Which product is this?" picker: each product (all its variants) and each variant. */
function pickerOptions(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const byProduct = new Map<string, ShopifyVariant[]>();
  SALTMARSH_CATALOG.forEach((v) => byProduct.set(v.productTitle, [...(byProduct.get(v.productTitle) ?? []), v]));
  for (const [title, vs] of byProduct) {
    if (vs.length > 1) out.set(`${title} (all ${vs.length})`, vs.map((v) => v.key));
    for (const v of vs) out.set(variantLabel(v), [v.key]);
  }
  return out;
}

function MatchSummary({ flow, setFlow, fileName, priced, onReplace }: {
  flow: ShopifyFlow; setFlow: (p: Partial<ShopifyFlow>, text?: string) => void; fileName?: string; priced: number; onReplace: () => void;
}) {
  const r = flow.priceList!;
  const catalog = SALTMARSH_CATALOG;
  const [showAll, setShowAll] = useState(false);
  const picker = useMemo(pickerOptions, []);
  const matched = matchedLineCount(flow);
  // exact matches are folded away; only the lines worth a glance are listed by default
  const unsure = useMemo(() => r.rows.filter((m) => m.confidence !== 'exact'), [r]);
  const lookCount = unsure.length + r.inherit.length;
  const rows = showAll ? r.rows : unsure;

  const setEdit = (k: string, v: number | undefined) => {
    const next = { ...(flow.priceEdits ?? {}) };
    if (v == null || !(v > 0)) delete next[k]; else next[k] = v;
    setFlow({ priceEdits: next });
  };
  const clearEdits = (keys: string[]) => {
    const next = { ...(flow.priceEdits ?? {}) };
    keys.forEach((k) => delete next[k]);
    return next;
  };
  const answer = (m: MatchRow, keys: string[], a: 'same' | 'differ' | undefined) => {
    const ln = m.line.line;
    setFlow({
      priceSame: { ...flow.priceSame, [ln]: a === 'same' },
      priceSplit: { ...flow.priceSplit, [ln]: a === 'differ' },
      priceEdits: a === 'differ' ? flow.priceEdits : clearEdits(keys),
    }, a === 'same' ? `Confirmed one price for every ${m.line.product}` : a === 'differ' ? `Set prices per variant for ${m.line.product}` : undefined);
  };
  const matchByHand = (m: MatchRow, label: string) => {
    const keys = picker.get(label);
    if (!keys) return;
    setFlow({ lineMatches: { ...flow.lineMatches, [m.line.line]: keys } }, `Matched "${m.line.product}" (row ${m.line.line}) to ${label}`);
  };
  const unmatch = (m: MatchRow, keys: string[]) => {
    const ln = m.line.line;
    const lm = { ...flow.lineMatches };
    delete lm[ln];
    setFlow({ lineMatches: lm, priceSplit: { ...flow.priceSplit, [ln]: false }, priceSame: { ...flow.priceSame, [ln]: false }, priceEdits: clearEdits(keys) });
  };

  return (
    <div className="space-y-4">
      <Callout tone="success" title={`${matched} of ${r.totalLines} lines matched → ${priced} of ${catalog.length} products priced`}
        action={<button type="button" onClick={onReplace} className="text-xs font-medium text-slate-500 underline hover:text-slate-800">Use a different file</button>}>
        <ul className="mt-1 space-y-0.5">
          {fileName && <li className="text-slate-500">{fileName}</li>}
          {r.skippedAbove > 0 && <li>Found your columns on row {r.headerRow} and skipped the title rows above.</li>}
          {r.notes.length > 0 && <li>Found {r.notes.length} note{r.notes.length > 1 ? 's' : ''} at the bottom{r.policy ? ', including a selling rule. We filled it in for the shipping step.' : '.'}</li>}
          {r.wholesaleBelowRetail && <li>Wholesale is below suggested retail on every line ✓</li>}
          {r.retailEqualsShopify && <li>Your Shopify prices are retail, so Wholesale is your price to Coastline.</li>}
        </ul>
      </Callout>

      <Card className="overflow-visible">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
          <p className="text-sm font-medium text-slate-800">{showAll ? 'How we matched your list' : `Worth a quick look (${lookCount})`}</p>
          <AiBadge />
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">Your price list</th>
              <th className="px-3 py-2 font-medium">Shopify products</th>
              <th className="px-3 py-2 text-right font-medium">Wholesale</th>
              <th className="px-4 py-2 font-medium"><span className="sr-only">Match</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((m) => {
              const ln = m.line.line;
              const manual = flow.lineMatches?.[ln];
              const keys = manual ?? m.variantKeys;
              const vs = keys.map(find);
              const several = vs.length > 1 && (m.confidence === 'family' || !!manual);
              const split = several && !!flow.priceSplit?.[ln];
              const same = several && !!flow.priceSame?.[ln];
              const settled = m.confidence === 'exact' || same || split || (!!manual && !several);
              return (
                <Fragment key={ln}>
                  <tr className="align-top">
                    <td className="px-4 py-2.5">
                      <p className="text-slate-800">{m.line.product}</p>
                      <p className="text-xs text-slate-400">{[m.line.scent, m.line.size].filter(Boolean).join(' · ') || '–'} <Tech>row {ln}</Tech></p>
                      {several && !split && !same && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-amber-700">Same price for all {vs.length} variants?</span>
                          <Button size="sm" variant="secondary" onClick={() => answer(m, keys, 'same')}>Yes, same price</Button>
                          <Button size="sm" variant="secondary" onClick={() => answer(m, keys, 'differ')}>No, prices differ</Button>
                        </div>
                      )}
                      {same && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Same price for every variant
                          <button type="button" className="text-slate-500 underline" onClick={() => answer(m, keys, undefined)}>Undo</button>
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {vs.length === 0 ? (
                        <div className="space-y-1.5">
                          <span className="text-xs text-red-600">No product with this name in your store.</span>
                          <ProductPicker options={[...picker.keys()]} onPick={(l) => matchByHand(m, l)} placeholder="Which product is this?" />
                        </div>
                      ) : (
                        <>
                          {vs.length === 1 ? <span className="font-mono text-xs">{vs[0]!.sku ?? '(no SKU yet)'}</span>
                            : <span>{vs.length} variants <span className="text-xs text-slate-400">({manual ? vs[0]!.productTitle : m.line.scent || 'all'})</span></span>}
                          {manual && (
                            <p className="text-xs text-slate-400">Matched by you · <button type="button" className="underline hover:text-slate-700" onClick={() => unmatch(m, keys)}>Change</button></p>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-800">{split ? <span className="text-slate-500">per variant ↓</span> : fmtMoney(m.line.wholesale)}</td>
                    <td className="px-4 py-2.5"><ConfidenceDot value={settled ? 0.95 : vs.length ? 0.7 : 0.3} /></td>
                  </tr>
                  {split && (
                    <tr className="bg-slate-50/60">
                      <td colSpan={4} className="px-4 pb-3 pt-1">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs text-slate-500">Change only the ones that differ from {fmtMoney(m.line.wholesale)}.</p>
                          <button type="button" className="text-xs text-slate-500 underline hover:text-slate-800" onClick={() => answer(m, keys, 'same')}>Use one price for all</button>
                        </div>
                        <VariantPrices keys={keys} fallback={m.line.wholesale} edits={flow.priceEdits} onEdit={setEdit} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {r.inherit.map((inh) => {
              const split = !!flow.inheritSplit?.[inh.product];
              const same = !!flow.inheritSame?.[inh.product];
              const n = inh.variantKeys.length;
              const set = (a: 'same' | 'differ' | undefined, text?: string) => setFlow({
                acceptInherited: true,
                inheritSame: { ...flow.inheritSame, [inh.product]: a === 'same' },
                inheritSplit: { ...flow.inheritSplit, [inh.product]: a === 'differ' },
                priceEdits: a === 'differ' ? flow.priceEdits : clearEdits(inh.variantKeys),
              }, text);
              return (
                <Fragment key={`inh-${inh.product}`}>
                  <tr className="align-top">
                    <td className="px-4 py-2.5">
                      <p className="text-slate-800">{inh.product}: {n} scents not on your list</p>
                      <p className="text-xs text-slate-400">{inh.variantKeys.map((k) => find(k).options.Scent).join(', ')}</p>
                      {!split && !same && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-amber-700">Same {fmtMoney(inh.wholesale)} as your other {inh.product.toLowerCase()}s?</span>
                          <Button size="sm" variant="secondary" onClick={() => set('same', `Priced ${n} ${inh.product} scents like the others`)}>Yes, same price</Button>
                          <Button size="sm" variant="secondary" onClick={() => set('differ', `Set prices for ${n} ${inh.product} scents`)}>No, prices differ</Button>
                        </div>
                      )}
                      {same && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Same price as the others
                          <button type="button" className="text-slate-500 underline" onClick={() => set(undefined)}>Undo</button>
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{n} variants <span className="text-xs text-slate-400">(not on your list)</span></td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-800">{split ? <span className="text-slate-500">per variant ↓</span> : fmtMoney(inh.wholesale)}</td>
                    <td className="px-4 py-2.5"><ConfidenceDot value={same || split ? 0.95 : 0.7} /></td>
                  </tr>
                  {split && (
                    <tr className="bg-slate-50/60">
                      <td colSpan={4} className="px-4 pb-3 pt-1">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs text-slate-500">Change only the ones that differ from {fmtMoney(inh.wholesale)}.</p>
                          <button type="button" className="text-xs text-slate-500 underline hover:text-slate-800" onClick={() => set('same')}>Use one price for all</button>
                        </div>
                        <VariantPrices keys={inh.variantKeys} fallback={inh.wholesale} edits={flow.priceEdits} onEdit={setEdit} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        <button type="button" onClick={() => setShowAll((v) => !v)} className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-brand-700">
          <ChevronDown className={clsx('h-4 w-4 transition-transform', showAll && 'rotate-180')} />
          {showAll ? 'Show only the ones worth a look' : `Show all ${r.rows.length} lines (${r.rows.length - unsure.length} matched exactly)`}
        </button>
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
          {priced < catalog.length ? `${catalog.length - priced} products still need a price. ` : ''}
          The "In stock?" column is ignored: stock comes from Shopify.
        </p>
      </Card>
    </div>
  );
}

/** One wholesale input per variant, pre-filled with the line's price. */
function VariantPrices({ keys, fallback, edits, onEdit, className }: {
  keys: string[]; fallback?: number; edits?: Record<string, number>; onEdit: (k: string, v: number | undefined) => void; className?: string;
}) {
  return (
    <div className={clsx('grid gap-x-6 gap-y-1.5 sm:grid-cols-2', className)}>
      {keys.map((k) => {
        const v = find(k);
        const val = edits?.[k];
        const changed = val != null && val !== fallback;
        return (
          <label key={k} className="flex items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate text-slate-700" title={variantLabel(v)}>{optionsOf(v)}</span>
            <span className="relative w-24 shrink-0">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">$</span>
              <Input type="number" min={0} step="0.01" className={clsx('h-8 w-full pl-6 text-right', changed && 'font-medium ring-1 ring-brand-500')}
                defaultValue={val ?? fallback ?? ''} placeholder={fallback != null ? String(fallback) : ''}
                onChange={(e) => onEdit(k, e.target.value === '' ? undefined : Number(e.target.value))} />
            </span>
          </label>
        );
      })}
    </div>
  );
}
