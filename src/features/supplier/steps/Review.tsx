import { useState, type ReactNode } from 'react';
import { CheckCircle2, Clock, PartyPopper, Pencil, Send } from 'lucide-react';
import { Button, Card, Checkbox, ProductPreviewCard } from '../../../components/ui';
import { LOCATIONS } from '../../../data/saltmarshShopify';
import { productStats } from '../../../lib/shopify/flow';
import { isFileMethod, isPlaceholderMethod, METHOD_LABEL } from '../../../store/steps';
import type { Product, StepId } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { pickFilePreview } from './Mapping';
import { StepFrame } from '../StepFrame';

const CHANNEL_LABEL = { shopify: 'In your Shopify admin', email: 'By email', file: 'As a file in your folder', api: 'Through the API', edi: 'By EDI' } as const;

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
  const { supplier, viewer, dispatch, goTo, minutesInFlow } = useSetup();
  const [ok, setOk] = useState(false);
  const m = supplier.connection?.method;
  const conn = supplier.connection;
  const submitted = supplier.stage === 'submitted' || supplier.stage === 'live';

  if (submitted) {
    return (
      <div className="mx-auto max-w-[620px] py-10 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><PartyPopper className="h-7 w-7" /></span>
        <h1 className="mt-5 text-[30px] font-semibold text-slate-900">{supplier.stage === 'live' ? "You're live!" : 'Sent!'}</h1>
        <p className="mt-3 text-[15px] text-slate-600">
          {supplier.stage === 'live'
            ? 'Coastline approved your setup. Products start syncing on the next scheduled run.'
            : "Dana will review it, usually within a day. We'll email you when you're live. Nothing else needed from you."}
        </p>
        <Card className="mx-auto mt-8 inline-block px-8 py-5">
          <p className="text-sm text-slate-500">Your time in this setup</p>
          <p className="text-4xl font-semibold text-brand-700">{supplier.minutesInFlow ?? minutesInFlow} min</p>
        </Card>
      </div>
    );
  }

  const stats = productStats(supplier.products);
  const loc = LOCATIONS.find((l) => l.id === conn?.shopify?.locationId)?.name;
  const rules = [
    supplier.policies?.minPrice === 'msrp' && (supplier.mapping.some((x) => x.target === 'map') ? 'MAP from your file' : 'MAP = suggested retail'),
    supplier.policies?.blockedMarketplaces.length && `not on ${supplier.policies.blockedMarketplaces.join(', ')}`,
    supplier.policies?.otherRule,
  ].filter(Boolean).join(' · ') || 'No rules';
  const placeholder = isPlaceholderMethod(m);

  const send = () => {
    dispatch({ type: 'SUBMIT', id: supplier.id, who: viewer.name, minutes: minutesInFlow });
  };

  return (
    <StepFrame
      title="Review & submit"
      subtitle={placeholder ? "Send to Coastline: we'll finish this with your team." : 'Check everything once. Coastline reviews it and turns you on.'}
      onContinue={send}
      continueLabel={<><Send className="h-4 w-4" /> Send to Coastline Living</>}
      continueDisabled={!ok}
      continueHint={!ok ? 'Tick "I confirm" to send' : undefined}
      hideHandOff
    >
      <p className="-mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-800" title="Measured only while you were active on this page.">
        <Clock className="h-3.5 w-3.5" /> {minutesInFlow} min of your time so far
      </p>

      <div className="space-y-3">
        <Summary title="Connect" step="connect" onEdit={goTo}>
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
          <Summary title="Products & prices" step={m === 'shopify' ? 'price' : isFileMethod(m) ? 'mapping' : 'connect'} onEdit={goTo}>
            <Line label="Products">{supplier.seedSummary ? `${supplier.seedSummary.products} products` : <>
              {stats.listed} of {stats.total} will be on Coastline
              {(stats.madeToOrder || stats.bundles) ? ` (incl. ${[stats.madeToOrder && `${stats.madeToOrder} made to order`, stats.bundles && `${stats.bundles} gift sets`].filter(Boolean).join(', ')})` : ''}
              {stats.excluded ? <span className="block text-slate-500">{stats.excluded} left out for now: {excludedWhy(supplier.products)}</span> : null}
            </>}</Line>
            {supplier.priceList && <Line label="Your price">Wholesale from your price list ({supplier.priceList.matched} of {supplier.priceList.total} lines matched{supplier.priceList.inherited ? `, ${supplier.priceList.inherited} priced like similar items` : ''})</Line>}
            {isFileMethod(m) && supplier.mapping.length > 0 && <Line label="Columns">{supplier.mapping.filter((x) => x.target !== 'ignore').length} of {supplier.mapping.length} matched · {supplier.issues.filter((i) => i.severity === 'blocking').length} issues fixed by you, {supplier.issues.filter((i) => i.severity === 'auto').length} automatically</Line>}
            {supplier.shopifyFlow?.priceSource === 'discount' && <Line label="Your price">{supplier.shopifyFlow.discountPct}% off your Shopify price</Line>}
          </Summary>
        )}

        {!placeholder && (
          <Summary title="Orders & tracking" step="orders" onEdit={goTo}>
            <Line label="Orders">{conn?.orders ? CHANNEL_LABEL[conn.orders] : '–'}{conn?.ordersEmail ? ` (${conn.ordersEmail})` : ''}</Line>
            <Line label="Test order">{conn?.testOrder?.status === 'passed' ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Passed</span> : 'Not run'}</Line>
          </Summary>
        )}

        {!placeholder && (
          <Summary title="Shipping & rules" step="shipping" onEdit={goTo}>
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

      <Checkbox checked={ok} onChange={setOk} label="I confirm this is correct" />
    </StepFrame>
  );
}

/** "8 × needs the shopper's text for the label, 1 × discontinued" */
function excludedWhy(products: Product[]) {
  const counts = new Map<string, number>();
  for (const p of products) if (p.excluded) counts.set(p.excluded.reason, (counts.get(p.excluded.reason) ?? 0) + 1);
  return [...counts].map(([r, n]) => (counts.size > 1 ? `${n} ${r.toLowerCase()}` : r.toLowerCase())).join(', ');
}

function Summary({ title, step, onEdit, children }: { title: string; step: StepId; onEdit: (s: StepId) => void; children: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <button type="button" onClick={() => onEdit(step)} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800"><Pencil className="h-3.5 w-3.5" /> Edit</button>
      </div>
      <dl className="space-y-1 text-sm">{children}</dl>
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
