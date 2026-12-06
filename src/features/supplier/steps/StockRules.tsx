import { CheckCircle2 } from 'lucide-react';
import { Card, Tech } from '../../../components/ui';
import { ProtoNote } from '../../../demo/protoNotes';
import { isResolved } from '../../../lib/rules';
import { feedTable } from '../feed';
import { columnFor } from '../../../lib/mapping/suggest';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const FREQ = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' } as const;

export function StockRules() {
  const { supplier, complete } = useSetup();
  const table = feedTable(supplier);
  const qtyCol = columnFor(supplier.mapping).quantity;
  const skuCol = columnFor(supplier.mapping).sku;

  // text quantities found in the file → how they are read after the fixes
  const rows = table && qtyCol ? table.rows.filter((r) => !/^-?\d+$/.test(r.cells[qtyCol] ?? '')) : [];
  const product = (sku: string) => supplier.products.find((p) => p.sku.toUpperCase() === sku.toUpperCase());
  const textRows = rows
    .map((r) => ({ raw: r.cells[qtyCol!] ?? '', sku: (r.cells[skuCol ?? ''] ?? '').toUpperCase() }))
    .filter((x) => product(x.sku))
    .map((x) => ({ ...x, read: product(x.sku)!.quantity }));
  const negative = supplier.products.length && table && qtyCol
    ? table.rows.filter((r) => /^-\d+$/.test(r.cells[qtyCol] ?? '')).map((r) => ({ raw: r.cells[qtyCol]!, sku: (r.cells[skuCol ?? ''] ?? '').toUpperCase(), read: 0 }))
    : [];
  const all = [...textRows, ...negative];

  const disc = supplier.issues.find((i) => i.code === 'STATUS_DISCONTINUED');
  const discOn = disc ? disc.chosenFixId !== 'active' : true;
  const backorders = supplier.products.filter((p) => p.lifecycle === 'backorder');
  const unresolvedBlocking = supplier.issues.some((i) => i.severity === 'blocking' && !isResolved(i));
  const freq = supplier.connection?.inventoryFrequency ?? 'daily';

  return (
    <StepFrame
      title="Stock rules"
      subtitle="How Coastline reads the stock numbers in your file, every time it arrives. These come from your fixes; nothing to do unless something looks wrong."
      onContinue={() => complete()}
      continueDisabled={unresolvedBlocking}
    >
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold text-slate-900">Quantities that aren't plain numbers</h2>
          <p className="text-sm text-slate-500">The same rule applies to future files.</p>
        </div>
        {all.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-3 text-sm text-slate-600"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> All quantities in your file are whole numbers. Nothing to read differently.</p>
        ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr><th className="px-4 py-2 font-medium">In your file</th><th className="px-3 py-2 font-medium">SKU</th><th className="px-4 py-2 font-medium">Coastline shows</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {all.map((r) => (
              <tr key={r.sku + r.raw}>
                <td className="px-4 py-2 font-mono text-xs">{r.raw ? `"${r.raw}"` : '(blank)'}</td>
                <td className="px-3 py-2 font-mono text-xs text-slate-500">{r.sku}</td>
                <td className="px-4 py-2 font-medium text-slate-800">{r.read}</td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </Card>

      <Card className="divide-y divide-slate-100">
        <Rule on={discOn} title="Discontinued → don't list" text={discOn ? 'Rows marked DISC or discontinued stay off Coastline.' : 'You said the discontinued item is still active, so it stays listed.'} />
        <Rule on title="Backorder with a date → show 0, keep the date" text={backorders.length ? backorders.map((p) => `${p.title}: 0 until ${p.restockDate}`).join(' · ') : 'None right now.'} />
        <Rule on title="Negative stock → 0" text="Nothing oversells." />
        <Rule on title={`Your file updates ${FREQ[freq]}`} text={<>Coastline needs at least {FREQ[supplier.requirements.minUpdateFrequency]}. <ProtoNote><Tech>Get Inventory [Secondary]</Tech></ProtoNote></>} />
      </Card>
    </StepFrame>
  );
}

function Rule({ on, title, text }: { on: boolean; title: string; text: React.ReactNode }) {
  return (
    <div className="flex gap-3 p-4">
      <CheckCircle2 className={on ? 'mt-0.5 h-5 w-5 shrink-0 text-emerald-600' : 'mt-0.5 h-5 w-5 shrink-0 text-slate-300'} />
      <div>
        <p className="font-medium text-slate-900">{title}</p>
        <p className="text-sm text-slate-600">{text}</p>
      </div>
    </div>
  );
}
