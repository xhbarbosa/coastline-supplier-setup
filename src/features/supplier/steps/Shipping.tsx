import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import {
  AiBadge, Callout, Card, Checkbox, Field, Input, SecurityNote, Select, Textarea,
} from '../../../components/ui';
import type { Business, Policies, Shipping as Ship } from '../../../store/types';
import { isFileMethod } from '../../../store/steps';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function Shipping() {
  const { supplier, viewer, dispatch, complete } = useSetup();
  const req = supplier.requirements;

  // products that ship in their own box, pre-filled from the notes
  const separateDefault = useMemo(() => {
    const titles = supplier.products.filter((p) => p.shipsSeparately && !p.excluded).map((p) => p.title.split(' · ')[0]!);
    return [...new Set(titles)];
  }, [supplier.products]);

  const saved = supplier.shipping?.carriers ?? [];
  const customCarrier = saved.find((c) => !CARRIERS.includes(c));
  const [carriers, setCarriers] = useState<string[]>(customCarrier ? [...saved.filter((c) => c !== customCarrier), 'Other'] : saved);
  const [otherCarrier, setOtherCarrier] = useState(customCarrier ?? '');
  const [days, setDays] = useState<string[]>(supplier.shipping?.shipDays ?? []);
  const [handling, setHandling] = useState(supplier.shipping?.handlingDays ?? 2);
  // every product you sent, as "Name · Color · Size", to pick from
  const productLabels = useMemo(() => [...new Set(supplier.products.filter((p) => !p.excluded)
    .map((p) => [p.title, ...Object.values(p.options)].filter(Boolean).join(' · ')))], [supplier.products]);
  const [separate, setSeparate] = useState<string[]>(supplier.shipping?.separateSkus ?? separateDefault);

  const found = supplier.policies?.rawNote;
  const [noBelow, setNoBelow] = useState(supplier.policies ? supplier.policies.minPrice === 'msrp' : false);
  const [noAmazon, setNoAmazon] = useState(supplier.policies?.blockedMarketplaces.includes('Amazon') ?? false);
  const [other, setOther] = useState(!!supplier.policies?.otherRule);
  const [otherText, setOtherText] = useState(supplier.policies?.otherRule ?? '');
  const [noRules, setNoRules] = useState(false);

  const [biz, setBiz] = useState<Business>(supplier.business ?? { paymentTerms: 'net30' });

  // a file with its own MAP column keeps those values; the checkbox only records the rule
  const fileMap = isFileMethod(supplier.connection?.method) || supplier.mapping.some((m) => m.target === 'map');

  const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const anyRule = noBelow || noAmazon || (other && otherText.trim());
  const rulesAnswered = !req.mapPolicyRequired || anyRule || noRules;
  const otherMissing = carriers.includes('Other') && !otherCarrier.trim();
  const valid = carriers.length > 0 && !otherMissing && days.length > 0 && rulesAnswered;
  const finalCarriers = carriers.map((c) => (c === 'Other' ? otherCarrier.trim() : c));

  const translation = [
    noBelow && (fileMap ? 'MAP enforced, using the MAP column in your file' : 'MAP = suggested retail on all products'),
    noAmazon && 'Amazon excluded',
    other && otherText.trim() && `Other: "${otherText.trim()}"`,
  ].filter(Boolean).join(' · ');

  const save = () => {
    const shipping: Ship = { carriers: finalCarriers, shipDays: days, handlingDays: handling, separateSkus: separate };
    const policies: Policies = {
      minPrice: noBelow ? 'msrp' : 'none',
      blockedMarketplaces: noAmazon ? ['Amazon'] : [],
      rawNote: found, otherRule: other ? otherText.trim() || undefined : undefined,
    };
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({
        shipping, policies,
        business: req.businessDocs ? biz : s.business,
        products: fileMap ? s.products : s.products.map((p) => ({ ...p, map: noBelow ? p.msrp : undefined })),
      }),
    });
    complete(`Set shipping (${finalCarriers.join(', ')}, ships ${days.join('/')}, ${handling}-day handling)${translation ? ` and selling rules (${translation})` : ''}`);
    void viewer;
  };

  return (
    <StepFrame
      title="Shipping & selling rules"
      subtitle="How you ship Coastline's orders, and any rules about where or how low your products can be sold."
      onContinue={save}
      continueDisabled={!valid}
      continueHint={!valid ? (carriers.length === 0 ? 'Pick at least one carrier' : otherMissing ? 'Name the other carrier' : days.length === 0 ? 'Pick your ship days' : 'Answer the selling rules question') : undefined}
    >
      <Card className="space-y-6 p-5">
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Carriers you use <span className="font-normal text-slate-400">· pick all that apply</span></p>
          <div className="flex flex-wrap gap-2">
            {CARRIERS.map((c) => <Chip key={c} on={carriers.includes(c)} onClick={() => setCarriers((x) => toggle(x, c))}>{c}</Chip>)}
            {carriers.includes('Other') && (
              <div className="w-52">
                <Input autoFocus className="h-8" placeholder="Which carrier? e.g. OnTrac" value={otherCarrier}
                  invalid={otherMissing} onChange={(e) => setOtherCarrier(e.target.value)} />
              </div>
            )}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Days you ship <span className="font-normal text-slate-400">· pick all that apply</span></p>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => <Chip key={d} on={days.includes(d)} onClick={() => setDays((x) => toggle(x, d))}>{d}</Chip>)}
          </div>
        </div>
        <div className="max-w-xs">
          <Field label="Handling time" hint={`From order to shipped. Coastline needs ${req.maxHandlingDays} business days or less.`}>
            <Select value={handling} onChange={(e) => setHandling(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} business day{n > 1 ? 's' : ''}</option>)}
            </Select>
          </Field>
          {handling > req.maxHandlingDays && (
            <Callout tone="warn" className="mt-2">That's longer than Coastline's {req.maxHandlingDays} days. Dana will see this and may ask about it.</Callout>
          )}
          {days.length > 0 && days.length < 3 && handling <= req.maxHandlingDays && (
            <p className="mt-2 text-xs text-slate-500">Shipping {days.length} day{days.length > 1 ? 's' : ''} a week still fits a {handling}-day handling time.</p>
          )}
        </div>
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
            Items that ship in their own box {separateDefault.length > 0 && <AiBadge label="Found in your price list" />}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {separate.map((x) => (
              <span key={x} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-sm text-slate-700">
                {x}<button onClick={() => setSeparate((s) => s.filter((y) => y !== x))} className="rounded-full p-0.5 hover:bg-slate-200" aria-label={`Remove ${x}`}><X className="h-3 w-3" /></button>
              </span>
            ))}
            <ProductPicker
              options={productLabels.filter((l) => !separate.includes(l))}
              onPick={(l) => setSeparate((s) => [...s, l])}
            />
          </div>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div>
          <h2 className="font-semibold text-slate-900">Any rules on where or how low your products can be sold?</h2>
          {found && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <AiBadge label="Found in your price list" /> <span className="italic">"{found}"</span>
            </p>
          )}
        </div>
        <div className="space-y-2.5">
          <Checkbox checked={noBelow} onChange={(v) => { setNoBelow(v); setNoRules(false); }} label="Don't advertise below my suggested retail price" />
          <Checkbox checked={noAmazon} onChange={(v) => { setNoAmazon(v); setNoRules(false); }} label="Don't sell on Amazon" />
          <Checkbox checked={other} onChange={(v) => { setOther(v); setNoRules(false); }} label="Other rule" />
          {other && <Input className="ml-6 max-w-md" placeholder="e.g. No sales to other retailers' marketplaces" value={otherText} onChange={(e) => setOtherText(e.target.value)} />}
          <Checkbox checked={noRules} onChange={(v) => { setNoRules(v); if (v) { setNoBelow(false); setNoAmazon(false); setOther(false); } }} label="No rules" />
        </div>
        {translation && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            For Coastline this means: <b>{translation}</b>.
            <span className="mt-0.5 block text-xs text-slate-500">MAP = Minimum Advertised Price: the lowest price a retailer may show.</span>
          </p>
        )}
      </Card>

      {req.businessDocs && (
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold text-slate-900">Business details</h2>
          <div className="grid max-w-lg gap-4 md:grid-cols-2">
            <Field label="Payment terms">
              <Select value={biz.paymentTerms} onChange={(e) => setBiz({ ...biz, paymentTerms: e.target.value as Business['paymentTerms'] })}>
                <option value="net30">Net 30</option><option value="net15">Net 15</option><option value="prepaid">Prepaid</option>
              </Select>
            </Field>
            <Field label="W-9 tax form">
              <label className="flex h-10 cursor-pointer items-center rounded-lg border border-dashed border-slate-300 px-3 text-sm text-slate-600 hover:bg-slate-50">
                {biz.w9FileName ?? 'Choose a PDF…'}
                <input type="file" accept=".pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setBiz({ ...biz, w9Uploaded: true, w9FileName: f.name }); }} />
              </label>
            </Field>
          </div>
          <Field label="Returns policy"><Textarea rows={2} value={biz.returnsPolicy ?? ''} onChange={(e) => setBiz({ ...biz, returnsPolicy: e.target.value })} /></Field>
          <SecurityNote why="A W-9 carries a tax ID. Emailing it leaves copies in several inboxes.">
            Tax forms contain your EIN/SSN. In production this is stored encrypted and visible only to Coastline's billing team.
          </SecurityNote>
        </Card>
      )}
    </StepFrame>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={clsx('inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors',
        on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')}>
      {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Plus className="h-3.5 w-3.5 text-slate-400" />}
      {children}
    </button>
  );
}

/** Type to filter your products; click (or Enter) to add. Opens with the full list on focus. */
function ProductPicker({ options, onPick }: { options: string[]; onPick: (label: string) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const shown = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));
  const pick = (l: string) => { onPick(l); setQ(''); };
  return (
    <div className="relative">
      <div className="relative">
        <Plus className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input className="h-8 w-64 pl-7" placeholder={options.length ? 'Add a product…' : 'No products loaded yet'} value={q}
          disabled={!options.length}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && shown[0]) { e.preventDefault(); pick(shown[0]); } if (e.key === 'Escape') setOpen(false); }} />
      </div>
      {open && (
        <ul className="absolute left-0 top-full z-30 mt-1 max-h-64 w-80 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {shown.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No product matches "{q}"</li>}
          {shown.map((o) => (
            <li key={o}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                className="block w-full px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-brand-50">{o}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
