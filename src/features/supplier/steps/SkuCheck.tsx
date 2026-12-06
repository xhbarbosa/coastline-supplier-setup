import { useState } from 'react';
import { CheckCircle2, ExternalLink, RefreshCw } from 'lucide-react';
import { Button, Callout, Card, useToast } from '../../../components/ui';
import { effectiveSku, SALTMARSH_CATALOG, variantLabel } from '../../../data/saltmarshShopify';
import { flowOf } from '../../../lib/shopify/flow';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

export function SkuCheck() {
  const { supplier, viewer, dispatch, complete } = useSetup();
  const flow = flowOf(supplier);
  const [checking, setChecking] = useState(false);
  const toast = useToast();
  const missing = SALTMARSH_CATALOG.filter((v) => !v.sku);
  const total = SALTMARSH_CATALOG.length;
  const ready = SALTMARSH_CATALOG.filter((v) => effectiveSku(v, flow.skusFixed)).length;
  const allReady = ready === total;

  const setFlow = (p: Partial<typeof flow>, text?: string) =>
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: (s) => ({ shopifyFlow: { ...s.shopifyFlow, ...p } }), event: text ? { who: viewer.name, text } : undefined });

  const recheck = () => {
    setChecking(true);
    setTimeout(() => { setChecking(false); setFlow({ skusFixed: true, skipMissingSku: false }, 'Added the 3 missing SKUs in Shopify (re-checked)'); }, 1200);
  };

  return (
    <StepFrame
      title="Check your products"
      subtitle="Every product needs a SKU (your own product code) so stock and orders line up."
      onContinue={() => complete()}
      continueDisabled={!allReady && !flow.skipMissingSku}
      continueHint={!allReady && !flow.skipMissingSku ? 'Fix or skip the 3 above' : undefined}
    >
      {allReady ? (
        <Callout tone="success" title={`All ${total} ready`}>Every product has a SKU, so all of them can sync.</Callout>
      ) : (
        <Callout tone={flow.skipMissingSku ? 'info' : 'warn'} title={`${ready} of ${total} products are ready. ${missing.length} have no SKU, and Flxpoint can't sync a product without one.`}>
          {flow.skipMissingSku ? 'Skipped for now: these 3 stay off Coastline until they have a SKU. You can add them later.' : 'Add a SKU to each in Shopify, then re-check. It usually takes a minute.'}
        </Callout>
      )}

      <Card className="divide-y divide-slate-100">
        {missing.map((v) => {
          const sku = effectiveSku(v, flow.skusFixed);
          return (
            <div key={v.key} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="text-slate-800">{variantLabel(v)}</span>
              {sku ? <span className="flex items-center gap-1.5 font-mono text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" /> {sku}</span>
                : <span className="text-xs font-medium text-amber-700">No SKU</span>}
            </div>
          );
        })}
      </Card>

      {!allReady && (
        <>
          <div className="rounded-xl bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-slate-900">How to fix it in Shopify</p>
              <Button size="sm" variant="secondary" onClick={() => toast('In the real app this opens the product in your Shopify admin, in a new tab.', 'info')}>
                <ExternalLink className="h-3.5 w-3.5" /> Open it in Shopify
              </Button>
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Open <b>Products</b> and click <b>Holiday Gift Set (2 jars)</b>.</li>
              <li>Click each variant (Classic Duo, Marsh Duo, Driftwood Duo).</li>
              <li>Fill in the <b>SKU</b> field, e.g. SMC-GS2-CLS, and save.</li>
            </ol>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={recheck} loading={checking}><RefreshCw className="h-4 w-4" /> I added them, re-check</Button>
            {!flow.skipMissingSku && (
              <Button variant="ghost" onClick={() => setFlow({ skipMissingSku: true }, 'Skipped 3 products without a SKU for now')}>Skip these 3 for now</Button>
            )}
          </div>
        </>
      )}
    </StepFrame>
  );
}
