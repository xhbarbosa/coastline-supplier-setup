import clsx from 'clsx';
import {
  AlertOctagon, AlertTriangle, CheckCircle2, Download, ExternalLink, FileCode2, Send, Sparkles, Wand2,
} from 'lucide-react';
import { useState } from 'react';
import {
  AssumptionTag, Button, Callout, Card, Expandable, FileDrop, SecurityNote,
} from '../../../components/ui';
import { loadSample } from '../../../lib/csv/parse';
import { fix846 } from '../../../lib/edi/fix846';
import { isaIdOf } from '../../../lib/edi/testOrder';
import { validate846, type Validation } from '../../../lib/edi/validate846';
import { fmtX12Date, type Item846 } from '../../../lib/edi/x12';
import type { EdiFinding, Product } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const SAMPLE = 'summit-national_edi-846-sample.edi';
const FLXPECTOR = 'https://www.edihelpcenter.flxpoint.com/flxpector';

const DOCS: { code: string; name: string; dir: 'you' | 'flx' | 'both'; what: string }[] = [
  { code: '846', name: 'Inventory advice', dir: 'you', what: 'Stock (and optionally price) for every SKU' },
  { code: '850', name: 'Purchase order', dir: 'flx', what: "Coastline's orders, in /out" },
  { code: '855', name: 'PO acknowledgment', dir: 'you', what: 'You accept or reject each order' },
  { code: '856', name: 'Ship notice', dir: 'you', what: 'Carrier and tracking number' },
  { code: '810', name: 'Invoice', dir: 'you', what: 'What Coastline owes you' },
  { code: '997', name: 'Functional acknowledgment', dir: 'both', what: 'Receipt for every file' },
];
const DIR = { you: 'You send', flx: 'You receive', both: 'Both ways' } as const;

/** ISO yyyy-mm-dd ↔ X12 yyyymmdd */
const toIso = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d);
const shortDate = (iso: string) => {
  const t = Date.parse(`${iso}T12:00:00Z`);
  return Number.isNaN(t) ? iso : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};

export function ConnectEdi() {
  const { supplier, viewer, dispatch, complete, openHandOff } = useSetup();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [result, setResult] = useState<Validation | null>(null);
  const [fixed, setFixed] = useState<{ text: string; removed: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const restock = supplier.edi?.restockDates ?? {};

  const save = (r: Validation, text: string, dates: Record<string, string>) => {
    const ok = r.status !== 'rejected';
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({
        edi: { ...s.edi, isaId: isaIdOf(r.x12) ?? s.edi?.isaId, lastResult: { status: r.status, importedItems: r.importedItems, totalItems: r.totalItems, findings: r.findings }, restockDates: { ...s.edi?.restockDates, ...dates } },
        products: ok ? r.items.map((i) => toProduct(i, { ...s.edi?.restockDates, ...dates })) : s.products,
      }),
      event: { who: viewer.name, text: `Tested ${text}: Flxpoint would import ${r.importedItems} of ${r.totalItems} items` },
    });
  };

  const check = async (name: string, read: () => Promise<string>) => {
    setBusy(true);
    try {
      const text = await read();
      const r = validate846(text);
      const dates: Record<string, string> = {};
      for (const i of r.items) if (i.restock) dates[i.sku] = toIso(i.restock);
      setFile({ name, text }); setResult(r); setFixed(null);
      save(r, name, dates);
    } finally {
      setBusy(false);
    }
  };

  const fixIt = () => {
    if (!file) return;
    const f = fix846(file.text);
    const r = validate846(f.text);
    const dates = Object.fromEntries(Object.entries(f.restockDates).map(([k, v]) => [k, restock[k] ?? toIso(v)]));
    setFixed({ text: f.text, removed: f.removed });
    setResult(r);
    save(r, 'the corrected file', dates);
  };

  const download = () => {
    if (!fixed) return;
    const url = URL.createObjectURL(new Blob([fixed.text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${supplier.id}-846-corrected.edi`; a.click();
    URL.revokeObjectURL(url);
  };

  const setDate = (sku: string, iso: string) =>
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id, activity: true,
      patch: (s) => {
        const dates = { ...s.edi?.restockDates, [sku]: iso };
        return { edi: { ...s.edi, restockDates: dates }, products: s.products.map((p) => (p.sku === sku ? { ...p, restockDate: iso ? shortDate(iso) : undefined } : p)) };
      },
    });

  const passed = supplier.edi?.lastResult && supplier.edi.lastResult.status !== 'rejected';
  const restockRows = Object.entries(restock);

  return (
    <StepFrame
      title="Set up EDI"
      subtitle="Your EDI team trades standard X12 documents with Flxpoint. Here are the exact specs, and a check for your 846 before anything goes live."
      onContinue={() => complete(passed ? `Checked the 846: ${supplier.edi!.lastResult!.importedItems} of ${supplier.edi!.lastResult!.totalItems} items would import` : 'Shared the EDI specs with the team')}
      continueLabel={passed ? 'Continue' : 'Continue without a test'}
      hideHandOff
    >
      <Card className="flex items-center justify-between gap-4 p-4">
        <div className="text-sm text-slate-700">
          <p className="font-medium text-slate-900">Not the one doing EDI?</p>
          <p>Send this step to your EDI team. They get these specs and the 846 check, and nothing else.</p>
        </div>
        <Button variant="secondary" className="shrink-0" onClick={openHandOff}><Send className="h-4 w-4" /> Send to our EDI team</Button>
      </Card>

      {/* specs */}
      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">The specs</h2>
        <Card className="divide-y divide-slate-100 text-sm">
          <Spec label="Connection">X12 over <b>SFTP only</b> (no AS2, no VAN). Folders: <Code>/in</Code> you → Flxpoint, <Code>/out</Code> Flxpoint → you.</Spec>
          <Spec label="Version"><Code>004010VICS</Code> (plain 004010 is accepted with a warning)</Spec>
          <Spec label="Receiver ID">Qualifier <Code>ZZ</Code>, ID <Code>FLXPOINT</Code>, unless you agree on another one</Spec>
          <Spec label="Delimiters"><Code>*</Code> element, <Code>&gt;</Code> sub-element, <Code>~</Code> segment <AssumptionTag note="This check reads the delimiters from your ISA envelope; we assume Flxpoint does the same.">read from your ISA</AssumptionTag></Spec>
          <Spec label="846 rules">
            <span className="block"><Code>BIA01 = 00</Code>, <Code>BIA02 = MM</Code>, <Code>REF*IA</Code> with your vendor number</span>
            <span className="block">Only <Code>BIA REF LIN PID CTP QTY</Code>. No <Code>CTT</Code>, no <Code>DTM</Code>.</span>
            <span className="block">Each item: <Code>LIN → PID → CTP → QTY</Code>, with <Code>QTY*33*&lt;whole number&gt;*EA</Code></span>
          </Spec>
          <Spec label="How often">Send the 846 whenever your stock changes; once a day at the very least keeps listings accurate</Spec>
        </Card>
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr><th className="px-4 py-2 font-medium">Document</th><th className="px-3 py-2 font-medium">Direction</th><th className="px-4 py-2 font-medium">What it carries</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DOCS.map((d) => (
                <tr key={d.code}>
                  <td className="px-4 py-2"><span className="font-mono font-medium text-slate-900">{d.code}</span> <span className="text-slate-600">{d.name}</span></td>
                  <td className="px-3 py-2"><span className={clsx('rounded-full px-2 py-0.5 text-xs', d.dir === 'you' ? 'bg-brand-50 text-brand-800' : d.dir === 'flx' ? 'bg-sky-50 text-sky-800' : 'bg-slate-100 text-slate-700')}>{DIR[d.dir]}</span></td>
                  <td className="px-4 py-2 text-slate-600">{d.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      {/* test */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Test your 846</h2>
            <p className="text-sm text-slate-500">We check it against Flxpoint's 846 rules in your browser. Nothing is sent.</p>
          </div>
          <a href={FLXPECTOR} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">
            Flxpoint's own validator: Flxpector <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <Callout tone="warn" title="Test files are processed as real data.">A test 846 sent to Flxpoint changes live stock. Check it here first.</Callout>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" loading={busy} onClick={() => check(SAMPLE, () => loadSample(SAMPLE))}><FileCode2 className="h-4 w-4" /> Use Summit's sample file</Button>
          {file && <span className="text-sm text-slate-500">Checked: <span className="font-mono">{fixed ? `${supplier.id}-846-corrected.edi` : file.name}</span></span>}
        </div>
        <FileDrop accept=".edi,.x12,.txt" label="Drop an 846 file here, or click to choose" hint="X12 text, usually .edi or .txt" onFile={(f) => check(f.name, () => f.text())} />

        {result && <Verdict r={result} fixed={!!fixed} onFix={fixIt} onDownload={download} removed={fixed?.removed} />}

        {result && result.findings.length > 0 && <Findings findings={result.findings} />}

        {result && result.status !== 'rejected' && result.items.length > 0 && <ItemsTable items={result.items} />}
      </section>

      {restockRows.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold text-slate-900">Items coming back in stock</h2>
            <p className="text-sm text-slate-500">The 846 can't carry restock dates, so we keep them here. Coastline shows when each item comes back instead of just "sold out".</p>
          </div>
          <Card className="divide-y divide-slate-100">
            {restockRows.map(([sku, iso]) => {
              const title = supplier.products.find((p) => p.sku === sku)?.title ?? result?.items.find((i) => i.sku === sku)?.title;
              return (
                <div key={sku} className="flex items-center gap-4 px-4 py-3 text-sm">
                  <span className="font-mono text-slate-500">{sku}</span>
                  <span className="flex-1 text-slate-800">{title}</span>
                  <span className="text-slate-500">back on</span>
                  <input type="date" value={iso} onChange={(e) => setDate(sku, e.target.value)}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm focus:border-brand-600 focus:outline-none" />
                </div>
              );
            })}
          </Card>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">After this setup</h2>
        <ol className="space-y-2 text-sm text-slate-700">
          <Next n={1}>
            {supplier.edi?.isaId
              ? <>Test orders go to your ISA ID <Code>{supplier.edi.isaId}</Code>, read from your 846 (the ISA ID is the sender ID on every EDI file you send). Wrong one? Tell <a className="font-medium text-brand-700" href="mailto:connect@flxpoint.com">connect@flxpoint.com</a>.</>
              : <>Email <a className="font-medium text-brand-700" href="mailto:connect@flxpoint.com">connect@flxpoint.com</a> your ISA ID, written like <Code>ZZ:12345678</Code> (the sender ID on every EDI file you send).</>}
          </Next>
          <Next n={2}>Coastline sends a test order (850), marked as a test. Answer it the way you'll answer real orders: 997, 855, 856 with tracking, and 810.</Next>
          <Next n={3}>Once every answer checks out, Coastline approves and you both switch to production.</Next>
        </ol>
        <SecurityNote why="Login details in an email can be forwarded, searched and leaked. Inside the setup they're shown once to the person who needs them.">
          Your SFTP login is shown once inside this setup, never sent by email.
        </SecurityNote>
      </section>
    </StepFrame>
  );
}

function toProduct(i: Item846, dates: Record<string, string>): Product {
  const iso = dates[i.sku];
  const qty = /^\d+$/.test(i.qty ?? '') ? Number(i.qty) : 0;
  return {
    sku: i.sku, upc: i.upc, title: i.title ?? i.sku, cost: Number.isFinite(i.cost) ? i.cost : undefined, quantity: qty,
    options: {}, allowBackorders: false, restockDate: qty === 0 && iso ? shortDate(iso) : undefined,
    lifecycle: qty === 0 && iso ? 'backorder' : 'active',
  };
}

function Spec({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 px-4 py-2.5">
      <span className="w-28 shrink-0 text-slate-500">{label}</span>
      <span className="space-y-1 text-slate-800">{children}</span>
    </div>
  );
}

function Next({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

function Verdict({ r, fixed, onFix, onDownload, removed }: { r: Validation; fixed: boolean; onFix: () => void; onDownload: () => void; removed?: string[] }) {
  const rejected = r.status === 'rejected';
  const warnings = r.findings.filter((f) => f.level === 'warning' || f.level === 'item').length;
  const rejects = r.findings.filter((f) => f.level === 'reject').length;
  const canFix = rejected && r.totalItems > 0 && !fixed;
  return (
    <Card className={clsx('p-5', rejected ? 'border-red-200 bg-red-50/60' : 'border-emerald-200 bg-emerald-50/60')}>
      <div className="flex items-start gap-4">
        {rejected ? <AlertOctagon className="h-8 w-8 shrink-0 text-red-600" /> : <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-600" />}
        <div className="flex-1">
          <p className={clsx('text-xl font-semibold', rejected ? 'text-red-900' : 'text-emerald-900')}>
            Flxpoint would import {r.importedItems} of {r.totalItems} item{r.totalItems === 1 ? '' : 's'}.
          </p>
          <p className="mt-1 text-sm text-slate-700">
            {rejected
              ? `${rejects} problem${rejects > 1 ? 's' : ''} reject${rejects > 1 ? '' : 's'} the whole file, so nothing gets in.`
              : `Accepted${warnings ? ` with ${warnings} warning${warnings > 1 ? 's' : ''}` : ''}.${r.items.some((i) => i.qty === '0') ? ` ${r.items.filter((i) => i.qty === '0').map((i) => i.title).join(', ')} at 0.` : ''}`}
          </p>
          {fixed && removed && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
              <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <span>We removed {removed.map((x) => <Code key={x} className="mx-0.5">{x}</Code>)}, set <Code>BIA02 = MM</Code> and recounted <Code>SE01</Code>. Everything else is unchanged.</span>
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {canFix && <Button onClick={onFix}><Sparkles className="h-4 w-4" /> Fix it for me and check again</Button>}
            {fixed && <Button variant={rejected ? 'secondary' : 'primary'} onClick={onDownload}><Download className="h-4 w-4" /> Download corrected file</Button>}
          </div>
          {fixed && <p className="mt-2 text-xs text-slate-500">Tip: have your EDI system send it this way every time, so the fix lives at the source.</p>}
        </div>
      </div>
    </Card>
  );
}

const LEVELS: { level: EdiFinding['level']; title: string; icon: typeof AlertOctagon; color: string }[] = [
  { level: 'reject', title: 'Rejects the file', icon: AlertOctagon, color: 'text-red-600' },
  { level: 'item', title: 'Skips an item', icon: AlertTriangle, color: 'text-orange-600' },
  { level: 'warning', title: 'Warnings', icon: AlertTriangle, color: 'text-amber-600' },
];

function Findings({ findings }: { findings: EdiFinding[] }) {
  const passed = findings.filter((f) => f.level === 'pass');
  return (
    <div className="space-y-3">
      {LEVELS.map(({ level, title, icon: Icon, color }) => {
        const list = findings.filter((f) => f.level === level);
        if (!list.length) return null;
        return (
          <Card key={level} className="p-4">
            <p className="mb-2 text-sm font-semibold text-slate-900">{title} <span className="font-normal text-slate-400">({list.length})</span></p>
            <ul className="space-y-3">
              {list.map((f) => (
                <li key={f.code + f.segment} className="flex gap-3 text-sm">
                  <Icon className={clsx('mt-0.5 h-4 w-4 shrink-0', color)} />
                  <div>
                    <p className="text-slate-800"><Code className="mr-1.5">{f.segment}</Code>{f.message}</p>
                    {f.fix && <p className="mt-0.5 text-xs text-slate-500">Fix: {f.fix}{f.code.startsWith('FLX-') ? ` · Flxpoint code ${f.code}` : ''}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      {passed.length > 0 && (
        <Expandable summary={<span className="text-sm text-slate-600"><CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-600" />{passed.length} checks passed</span>}>
          <ul className="space-y-1.5 text-sm text-slate-600">
            {passed.map((f) => <li key={f.code}><Code className="mr-1.5">{f.segment}</Code>{f.message}</li>)}
          </ul>
        </Expandable>
      )}
    </div>
  );
}

function ItemsTable({ items }: { items: Item846[] }) {
  return (
    <Card className="overflow-hidden">
      <p className="border-b border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900">What Coastline would see</p>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500">
          <tr><th className="px-4 py-2 font-medium">SKU</th><th className="px-3 py-2 font-medium">UPC</th><th className="px-3 py-2 font-medium">Product</th><th className="px-3 py-2 text-right font-medium">Your price</th><th className="px-4 py-2 text-right font-medium">Stock</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((i) => (
            <tr key={i.sku}>
              <td className="px-4 py-2 font-mono text-xs">{i.sku}</td>
              <td className="px-3 py-2 font-mono text-xs text-slate-500">{i.upc}</td>
              <td className="px-3 py-2 text-slate-800">{i.title}</td>
              <td className="px-3 py-2 text-right">{i.cost != null && Number.isFinite(i.cost) ? `$${i.cost.toFixed(2)}` : '–'}</td>
              <td className={clsx('px-4 py-2 text-right', i.qty === '0' ? 'font-medium text-amber-700' : 'text-slate-800')}>
                {i.qty}{i.qty === '0' && i.restock ? <span className="ml-1 text-xs font-normal text-slate-500">(back {fmtX12Date(i.restock)})</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Code({ children, className }: { children: React.ReactNode; className?: string }) {
  return <code className={clsx('rounded bg-slate-100 px-1 py-px font-mono text-[0.8929rem] text-slate-800', className)}>{children}</code>;
}
