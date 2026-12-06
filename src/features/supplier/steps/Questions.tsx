import { useState, type ReactNode } from 'react';
import { CalendarClock, Gift, Hammer, ListPlus, PenLine } from 'lucide-react';
import clsx from 'clsx';
import { AiBadge, Badge, Card, Checkbox, Expandable, RadioCards, Toggle } from '../../../components/ui';
import { variantLabel } from '../../../data/saltmarshShopify';
import {
  bundleAvailability, catalogQuestions, deriveShopifyProducts, flowOf, type BundlePart,
} from '../../../lib/shopify/flow';
import { useProtoNotes } from '../../../demo/protoNotes';
import { ExtraInfoRows, missingExtra } from '../ExtraInfo';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

export function Questions() {
  const { supplier, dispatch, complete } = useSetup();
  const flow = flowOf(supplier);
  const notes = useProtoNotes();
  const q = catalogQuestions(supplier);
  const maxLead = supplier.requirements.madeToOrder.maxLeadDays;
  const lead = q.leadHint ?? { min: 5, max: 7 };

  const [mtoOn, setMtoOn] = useState(flow.madeToOrder ? flow.madeToOrder.length > 0 : true);
  const [mto, setMto] = useState<Set<string>>(new Set(flow.madeToOrder ?? q.madeToOrder.map((v) => v.key)));
  const [bundles, setBundles] = useState<Record<string, BundlePart[]>>(q.bundleParts);
  const [setsOff, setSetsOff] = useState<Set<string>>(new Set(flow.bundlesOff ?? []));
  const [personal, setPersonal] = useState(flow.personalization);
  const setsOn = q.bundles.length - setsOff.size;

  const byProduct = groupBy(q.madeToOrder, (v) => v.productTitle);
  const extraLeft = missingExtra(supplier).length;
  const leadOk = lead.max <= maxLead && supplier.requirements.madeToOrder.allowed;

  const confirm = () => {
    const shopifyFlow = {
      ...supplier.shopifyFlow,
      madeToOrder: mtoOn ? [...mto] : [],
      leadDays: lead.max,
      bundles,
      bundlesOff: [...setsOff],
      personalization: personal,
      questionsConfirmed: true,
    };
    const products = deriveShopifyProducts({ ...supplier, shopifyFlow });
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: { shopifyFlow, products } });
    const n = mtoOn ? mto.size : 0;
    complete(`Confirmed ${n} made-to-order items, ${setsOn} of ${q.bundles.length} gift sets to sell${personal === 'exclude' ? `, left out ${q.personalized.length} custom-label items for now` : ''}`);
  };

  return (
    <StepFrame
      title="A few questions about your products"
      subtitle="We looked at your Shopify catalog and your price list notes. Each question already has our best guess picked: change only what's wrong, then confirm."
      onContinue={confirm}
      continueLabel="Confirm all"
      continueDisabled={extraLeft > 0}
      continueHint={extraLeft ? `Fill in what Coastline also asked for` : undefined}
    >
      {(supplier.requirements.customFields?.length ?? 0) > 0 && (
        <QCard icon={<ListPlus className="h-4 w-4" />} title="Coastline also asked for this"
          sub="Your Shopify products don't carry it, so tell us once and we add it to every product.">
          <Card className="overflow-hidden"><ExtraInfoRows /></Card>
        </QCard>
      )}
      <QCard icon={<Hammer className="h-4 w-4" />} title={`${q.madeToOrder.length} products show 0 in stock. Can Coastline sell these anyway?`}
        sub={<>They look made to order. Your list says "made to order {lead.min}-{lead.max} days". <AiBadge label="Found in your price list" /></>}>
        <RadioCards<'yes' | 'no'>
          columns={2}
          value={mtoOn ? 'yes' : 'no'}
          onChange={(v) => setMtoOn(v === 'yes')}
          options={[
            { value: 'yes', title: `Yes, ships in ${lead.min}–${lead.max} days`, subtitle: 'Coastline shows them as available with your lead time.', tech: notes ? 'Allow backorders · lead time' : undefined },
            { value: 'no', title: 'No, only sell what I have', subtitle: 'They stay hidden until Shopify shows stock.' },
          ]}
        />
        {mtoOn && (
          <p className={leadOk ? 'text-xs text-emerald-700' : 'text-xs text-amber-700'}>
            {leadOk ? `Coastline allows made-to-order up to ${maxLead} days ✓` : `Coastline allows up to ${maxLead} days. Dana will need to approve longer lead times.`}
          </p>
        )}
        <Expandable summary={`${q.madeToOrder.length} items`}>
          <div className="space-y-3">
            {Object.entries(byProduct).map(([product, vs]) => (
              <div key={product}>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">{product} · {vs.length}</p>
                <div className="grid gap-1 md:grid-cols-2">
                  {vs.map((v) => (
                    <Checkbox key={v.key} disabled={!mtoOn} checked={mtoOn && mto.has(v.key)}
                      onChange={(c) => setMto((s) => { const n = new Set(s); if (c) n.add(v.key); else n.delete(v.key); return n; })}
                      label={<span className="text-slate-700">{Object.values(v.options).join(' / ')}</span>} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Expandable>
      </QCard>

      <QCard icon={<Gift className="h-4 w-4" />} title={`${q.bundles.length} gift sets are bundles of your other products`}
        sub={<>Pick the sets Coastline can sell and check what's inside. A set shows as available when all its parts are in stock. <AiBadge /></>}>
        <div className="space-y-2">
          {q.bundles.map((b) => {
            const parts = bundles[b.key] ?? [];
            const avail = bundleAvailability(parts, q.catalog, q.loc);
            const on = !setsOff.has(b.key);
            return (
              <div key={b.key} className={clsx('rounded-lg border p-3', on ? 'border-slate-200' : 'border-dashed border-slate-200 bg-slate-50')}>
                <div className="flex items-center justify-between gap-3">
                  <p className={clsx('text-sm font-medium', on ? 'text-slate-900' : 'text-slate-400 line-through')}>{variantLabel(b)}</p>
                  <div className="flex items-center gap-3">
                    {on && <Badge tone={avail > 0 ? 'emerald' : 'amber'}>Available now: {avail}</Badge>}
                    <Toggle checked={on} label={<span className="text-xs text-slate-600">{on ? 'Sell on Coastline' : 'Not on Coastline'}</span>}
                      onChange={(v) => setSetsOff((s) => { const n = new Set(s); if (v) n.delete(b.key); else n.add(b.key); return n; })} />
                  </div>
                </div>
                {on && <div className="mt-2 flex flex-wrap gap-2">
                  {parts.map((p, i) => {
                    const comp = q.catalog.find((x) => x.key === p.key)!;
                    return (
                      <span key={p.key} className="inline-flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700 ring-1 ring-slate-200">
                        <input type="number" min={1} max={9} value={p.qty} aria-label="Quantity"
                          onChange={(e) => setBundles((bs) => ({ ...bs, [b.key]: parts.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)) }))}
                          className="w-9 rounded border border-slate-300 bg-white px-1 text-center" />
                        × {variantLabel(comp)} <span className="text-slate-400">({comp.inventory[q.loc]} in stock)</span>
                      </span>
                    );
                  })}
                </div>}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">Available = how many full sets your parts can make right now. It updates with your Shopify stock.</p>
      </QCard>

      {q.personalized.length > 0 && (
        <QCard icon={<PenLine className="h-4 w-4" />} title={`Custom Label Candle needs text from the shopper`}
          sub={<>Your notes say "customer sends text for label", and Coastline's orders can't carry that text yet. <AiBadge label="Found in your price list" /></>}>
          <RadioCards<'exclude' | 'list'>
            value={personal} onChange={setPersonal}
            options={[
              { value: 'exclude', title: 'Leave out for now', subtitle: `${q.personalized.length} items stay off Coastline. We'll ask again when personalized orders are supported.` },
              { value: 'list', title: 'List anyway', subtitle: "You'd contact each shopper for the text after the order arrives." },
            ]}
          />
        </QCard>
      )}

      {q.backIn.map((v) => (
        <QCard key={v.key} icon={<CalendarClock className="h-4 w-4" />} title={`${variantLabel(v)} is back in ${q.hints[v.key]?.restock}`}
          sub="It shows 0 until your Shopify stock changes. Nothing to do.">
          <span />
        </QCard>
      ))}
    </StepFrame>
  );
}

function QCard({ icon, title, sub, children }: { icon: ReactNode; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <Card className="space-y-4 p-5">
      <div className="flex gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">{icon}</span>
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {sub && <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">{sub}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}

function groupBy<T>(xs: T[], key: (x: T) => string): Record<string, T[]> {
  return xs.reduce<Record<string, T[]>>((acc, x) => { (acc[key(x)] ??= []).push(x); return acc; }, {});
}
