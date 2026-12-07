import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Check, CheckCircle2, Eye, Loader2, PartyPopper, Pencil, Send } from 'lucide-react';
import { Button, Card, ProductPreviewCard, ProductThumb } from '../../../components/ui';
import { FIELD } from '../../../data/flxFields';
import { fmtMoney } from '../../../lib/csv/normalize';
import { LOCATIONS } from '../../../data/saltmarshShopify';
import { productStats } from '../../../lib/shopify/flow';
import { isFileMethod, isPlaceholderMethod, METHOD_LABEL } from '../../../store/steps';
import type { Product, StepId } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { pickFilePreview } from './Mapping';
import { describeExtra } from '../ExtraInfo';
import { StepFrame } from '../StepFrame';

const CHANNEL_LABEL = { shopify: 'In your Shopify admin', email: 'By email', file: 'As a file on your SFTP server', api: 'Through the API', edi: 'By EDI', webhook: 'Sent to your system (webhook)' } as const;

export function pickPreview(products: Product[]): Product[] {
  if (products.some((p) => p.sourceRow != null)) return pickFilePreview(products);
  const listed = products.filter((p) => !p.excluded);
  const a = listed.find((p) => p.quantity > 0 && !p.bundleOf?.length && !p.allowBackorders);
  const b = listed.find((p) => p.allowBackorders);
  const c = listed.find((p) => p.bundleOf?.length);
  const picks = [...new Set([a, b, c].filter(Boolean) as Product[])];
  for (const p of listed) {
    if (picks.length >= 3) break;
    if (!picks.includes(p)) picks.push(p);
  }
  return picks;
}

export function Review() {
  const { supplier, viewer, dispatch, goTo: open, minutesInFlow, fixing } = useSetup();
  const [ok, setOk] = useState(false);
  // sending: back to the top, a short "Sending" moment, then the result rises in
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent'>('idle');
  useEffect(() => {
    if (phase !== 'sending') return;
    const t = setTimeout(() => {
      dispatch({ type: 'SUBMIT', id: supplier.id, who: viewer.name, minutes: minutesInFlow });
      setPhase('sent');
    }, 1400);
    return () => clearTimeout(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  // while Coastline's change request is open, only the reopened steps can be opened from here
  const goTo = (id: StepId) => { if (!fixing || fixing.includes(id)) open(id); };
  const canOpen = (id: StepId) => !fixing || fixing.includes(id);
  const m = supplier.connection?.method;
  const conn = supplier.connection;
  const submitted = supplier.stage === 'submitted' || supplier.stage === 'live';

  const stats = productStats(supplier.products);
  const loc = LOCATIONS.find((l) => l.id === conn?.shopify?.locationId)?.name;
  const rules = [
    supplier.policies?.minPrice === 'msrp' && (supplier.mapping.some((x) => x.target === 'map') ? 'MAP from your file' : 'MAP = suggested retail'),
    supplier.policies?.blockedMarketplaces.length && `not on ${supplier.policies.blockedMarketplaces.join(', ')}`,
    supplier.policies?.otherRule,
  ].filter(Boolean).join(' · ') || 'No rules';
  const placeholder = isPlaceholderMethod(m);
  const submittedAt = [...supplier.timeline].reverse().find((e) => e.text.startsWith('Sent the setup to Coastline'))?.at;
  const sentAt = submittedAt ? new Date(submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : undefined;

  const send = () => {
    window.scrollTo({ top: 0 });
    setPhase('sending');
  };
  const reveal = phase === 'sent';

  if (phase === 'sending') {
    return (
      <div className="flex min-h-[28rem] max-w-[62rem] flex-col items-center justify-center text-center">
        <Loader2 className="h-10 w-10 animate-spin text-brand-600" />
        <p className="mt-5 text-[1.5714rem] font-semibold text-slate-900">Sending to Coastline Living…</p>
        <p className="mt-1.5 text-slate-500">This only takes a moment.</p>
      </div>
    );
  }

  return (
    <StepFrame
      title={submitted ? 'What you sent' : 'Review & submit'}
      subtitle={submitted
        ? <>Need to change something? Open a section with <b>View</b>, then <b>Edit sent information</b>. Coastline gets the change when you send it.</>
        : placeholder ? "Send to Coastline: we'll finish this with your team." : 'Check everything once. Coastline reviews it and turns you on.'}
      onContinue={send}
      continueLabel={<><Send className="h-4 w-4" /> Send to Coastline Living</>}
      continueDisabled={!ok}
      continueHint={!ok ? 'Tick "I confirm" to send' : undefined}
      hideHandOff
      hideFooter={submitted}
      header={submitted ? (
        <div className={clsx('flex items-center gap-5', reveal && 'reveal-pop')}>
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><PartyPopper className="h-8 w-8" /></span>
          <div>
            <h1 className="text-[2.1429rem] font-semibold leading-tight text-slate-900">{supplier.stage === 'live' ? "You're live with Coastline Living" : 'Sent to Coastline Living'}</h1>
            <p className="mt-1.5 text-[1.0714rem] text-slate-600">
              {supplier.stage === 'live'
                ? 'Coastline approved your setup. Products sync on the next scheduled run.'
                : supplier.shopifyFix
                  ? <>Sent{sentAt ? ` on ${sentAt}` : ''}. Dana asked for one fix in your Shopify store, below. Once it syncs, she'll review it again and we'll email you when you're live.</>
                  : <>Sent{sentAt ? ` on ${sentAt}` : ''}. Dana will review it, usually within a day, and we'll email you when you're live. Nothing else needed from you.</>}
            </p>
          </div>
        </div>
      ) : undefined}
    >
      <div className={clsx('space-y-8', reveal && 'reveal-stagger')}>
      {supplier.stage === 'submitted' && supplier.shopifyFix && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
          <h2 className="text-lg font-semibold text-amber-900">Coastline asked for one fix in your Shopify store</h2>
          <p className="mt-1 text-sm italic text-amber-900">"{supplier.shopifyFix.message}"</p>
          <p className="mt-1 text-sm text-amber-900">Change it in Shopify. Your store is connected, so it syncs on its own: nothing to redo here.</p>
        </div>
      )}
      {submitted && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-emerald-900"><CheckCircle2 className="h-5 w-5 text-emerald-600" /> What you sent</h2>
          <p className="mt-1 text-sm text-emerald-900">Need to change something? Open a section with <b>View</b>, then <b>Edit sent information</b>. Coastline gets the change when you send it.</p>
        </div>
      )}

      <div className="space-y-3">
        <Summary title="Connect" step="connect" onEdit={goTo} sent={submitted} canOpen={canOpen}>
          <Line label="Connected by">{m ? METHOD_LABEL[m] : '–'}</Line>
          {m === 'mixed' && conn?.mixed && (
            <Line label="Parts">
              {([['inventory', 'Products & stock'], ['orders', 'Orders'], ['tracking', 'Tracking']] as const)
                .map(([k, label]) => `${label} by ${conn.mixed![k] === 'api' || conn.mixed![k] === 'edi' ? conn.mixed![k].toUpperCase() : conn.mixed![k]}${conn.mixed!.owners?.[k] && conn.mixed!.owners[k]!.email !== supplier.primary.email ? ` (${conn.mixed!.owners[k]!.name.split(' ')[0]})` : ''}`)
                .join(' · ')}
            </Line>
          )}
          {conn?.shopify && <Line label="Store">{conn.shopify.storeUrl}{loc ? ` · stock from ${loc}` : ''}</Line>}
          {m === 'ftp_theirs' && conn?.ftp && <Line label="Server">{conn.ftp.host}{conn.ftp.folder} · {conn.ftp.pattern}{conn.ftp.lastTest?.ok ? ' · test passed' : ''}</Line>}
          {m === 'ftp_hosted' && <Line label="Folder">Flxpoint-hosted SFTP folder</Line>}
          {supplier.fileSource && <Line label="Sample">{supplier.fileSource.name}</Line>}
          {isFileMethod(m) && <Line label="Updates">{conn?.inventoryFrequency === 'hourly' ? 'Every hour' : conn?.inventoryFrequency === 'every4h' ? 'Every 4 hours' : 'Once a day'}</Line>}
          {m === 'shopify' && <Line label="SKUs">{supplier.shopifyFlow?.skusFixed ? 'All products have a SKU' : supplier.shopifyFlow?.skipMissingSku ? '3 without a SKU skipped for now' : '–'}</Line>}
        </Summary>

        {!placeholder && (
          <Summary title="Products & prices" step={m === 'shopify' ? 'price' : isFileMethod(m) ? 'mapping' : 'connect'} onEdit={goTo} sent={submitted} canOpen={canOpen}>
            <Line label="Products">{supplier.seedSummary ? `${supplier.seedSummary.products} products` : <>
              {stats.listed} of {stats.total} will be on Coastline
              {(stats.madeToOrder || stats.bundles) ? ` (incl. ${[stats.madeToOrder && `${stats.madeToOrder} made to order`, stats.bundles && `${stats.bundles} gift sets`].filter(Boolean).join(', ')})` : ''}
              {stats.excluded ? <span className="block text-slate-500">{stats.excluded} left out for now: {excludedWhy(supplier.products)}</span> : null}
            </>}</Line>
            {supplier.priceList && <Line label="Your price">Wholesale from your price list ({supplier.priceList.matched} of {supplier.priceList.total} lines matched{supplier.priceList.inherited ? `, ${supplier.priceList.inherited} priced like similar items` : ''}{supplier.priceList.edited ? `, ${supplier.priceList.edited} set by you` : ''})</Line>}
            {isFileMethod(m) && supplier.mapping.length > 0 && (
              <Line label="Columns">
                {supplier.mapping.filter((x) => x.target !== 'ignore').length} of {supplier.mapping.length} matched
                <span className="mt-1.5 grid grid-cols-2 gap-x-6 gap-y-0.5 lg:grid-cols-3">
                  {supplier.mapping.map((x) => (
                    <span key={x.column} className="truncate text-[0.86rem]">
                      <span className="text-slate-500">{x.column}</span> <span className="text-slate-300">→</span> {x.target === 'ignore' ? <span className="text-slate-400">not imported</span> : FIELD[x.target].label.replace(/ \(.*\)$/, '')}
                    </span>
                  ))}
                </span>
              </Line>
            )}
            {(supplier.requirements.customFields ?? []).map((f) => <Line key={f} label={f}>{describeExtra(supplier.extraInfo?.[f])}</Line>)}
            {supplier.shopifyFlow?.priceSource === 'discount' && <Line label="Your price">{supplier.shopifyFlow.discountPct}% off your Shopify price</Line>}
            {!supplier.seedSummary && supplier.products.length > 0 && <ProductTable products={supplier.products} />}
          </Summary>
        )}

        {!placeholder && (
          <Summary title="Orders & tracking" step="orders" onEdit={goTo} sent={submitted} canOpen={canOpen}>
            <Line label="Orders">{conn?.orders ? CHANNEL_LABEL[conn.orders] : '–'}{conn?.ordersEmail ? ` (${conn.ordersEmail})` : conn?.ordersWebhook ? ` (${conn.ordersWebhook})` : ''}</Line>
            <Line label="Test order">{conn?.testOrder?.status === 'passed' ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Passed</span> : 'Not run'}</Line>
          </Summary>
        )}

        {!placeholder && (
          <Summary title="Shipping & rules" step="shipping" onEdit={goTo} sent={submitted} canOpen={canOpen}>
            <Line label="Shipping">{supplier.shipping ? `${supplier.shipping.carriers.join(', ')} · ships ${supplier.shipping.shipDays.join(', ')} · ${supplier.shipping.handlingDays}-day handling` : '–'}</Line>
            {supplier.shipping?.separateSkus.length ? <Line label="Own box">{supplier.shipping.separateSkus.join(', ')}</Line> : null}
            <Line label="Selling rules">{rules}</Line>
          </Summary>
        )}
      </div>

      {supplier.products.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold text-slate-900">How Coastline will see your products</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {pickPreview(supplier.products).map((p) => <ProductPreviewCard key={p.sku} p={p} audience="supplier" compact />)}
          </div>
        </section>
      )}

      </div>

      {!submitted && <label className={clsx('flex cursor-pointer items-center gap-4 rounded-xl border-2 p-5 transition-colors', ok ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-white hover:border-brand-400')}>
        <input type="checkbox" className="sr-only" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 transition-colors', ok ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-400 bg-white')}>
          {ok && <Check className="h-5 w-5" strokeWidth={3} />}
        </span>
        <span>
          <span className="block text-lg font-semibold text-slate-900">I confirm these details are correct</span>
          <span className="block text-sm text-slate-600">Coastline uses them to list your products and send you orders. You can still change things after you send.</span>
        </span>
      </label>}
    </StepFrame>
  );
}

/** "8 × needs the shopper's text for the label, 1 × discontinued" */
function excludedWhy(products: Product[]) {
  const counts = new Map<string, number>();
  for (const p of products) if (p.excluded) counts.set(p.excluded.reason, (counts.get(p.excluded.reason) ?? 0) + 1);
  return [...counts].map(([r, n]) => (counts.size > 1 ? `${n} ${r.toLowerCase()}` : r.toLowerCase())).join(', ');
}

/** Every product, read-only, the way Coastline will import it. */
function ProductTable({ products }: { products: Product[] }) {
  const rows = [...products].sort((a, b) => Number(!!a.excluded) - Number(!!b.excluded));
  return (
    <div className="-mx-4 mt-3 overflow-x-auto border-t border-slate-100">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2 font-medium">Product</th>
            <th className="px-2 py-2 text-right font-medium">Wholesale</th>
            <th className="px-2 py-2 text-right font-medium">Retail</th>
            <th className="px-2 py-2 text-right font-medium">Min. ad price</th>
            <th className="px-2 py-2 text-right font-medium">Stock</th>
            <th className="px-4 py-2 font-medium">On Coastline</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((p) => (
            <tr key={p.sku + (p.sourceRow ?? '')} className={p.excluded ? 'text-slate-400' : 'text-slate-800'}>
              <td className="px-4 py-1.5">
                <span className="flex items-center gap-2.5">
                  <ProductThumb p={p} className="h-9 w-9 shrink-0 overflow-hidden rounded-md [&_span]:hidden" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.title}{Object.values(p.options).length ? <span className="font-normal text-slate-500"> · {Object.values(p.options).join(' · ')}</span> : null}</span>
                    <span className="block font-mono text-xs text-slate-400">{p.sku}</span>
                  </span>
                </span>
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">{fmtMoney(p.cost)}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{fmtMoney(p.msrp)}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{p.map != null ? fmtMoney(p.map) : <span className="text-slate-300">none</span>}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{p.allowBackorders ? 'Made to order' : p.quantity}</td>
              <td className="px-4 py-1.5 text-xs">
                {p.excluded ? `Not listed · ${p.excluded.reason.toLowerCase()}` : p.lifecycle === 'backorder' ? `Listed · back ${p.restockDate}` : p.quantity === 0 && !p.allowBackorders ? 'Listed · out of stock' : <span className="text-emerald-700">Listed</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Summary({ title, step, onEdit, sent, canOpen, children }: { title: string; step: StepId; onEdit: (s: StepId) => void; sent?: boolean; canOpen: (s: StepId) => boolean; children: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        {canOpen(step) && <button type="button" onClick={() => onEdit(step)} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">{sent ? <><Eye className="h-3.5 w-3.5" /> View</> : <><Pencil className="h-3.5 w-3.5" /> Edit</>}</button>}
      </div>
      <dl className="space-y-1.5 text-[0.95rem]">{children}</dl>
    </Card>
  );
}
function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-slate-500">{label}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}
