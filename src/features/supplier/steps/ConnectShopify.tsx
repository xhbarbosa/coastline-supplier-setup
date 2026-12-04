import { useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Send, ShieldCheck, Store } from 'lucide-react';
import {
  Badge, Button, Callout, Card, Field, Input, Modal, RadioCards, SecurityNote, Tech,
} from '../../../components/ui';
import { LOCATIONS, SALTMARSH_CATALOG, type LocationId } from '../../../data/saltmarshShopify';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const PERMISSIONS = [
  { title: 'Read products & inventory', why: 'so Coastline always shows your real stock' },
  { title: 'Read and write orders', why: 'so Coastline orders arrive in your Shopify admin' },
  { title: 'Read fulfillments', why: 'so tracking comes back when you mark an order fulfilled' },
];

export function ConnectShopify() {
  const { supplier, viewer, now, dispatch, complete, openHandOff } = useSetup();
  const shop = supplier.connection?.shopify;
  const [url, setUrl] = useState(shop?.storeUrl ?? 'saltmarsh-candle-co.myshopify.com');
  const [consent, setConsent] = useState(false);
  const [installing, setInstalling] = useState(false);
  const installed = !!shop?.installedAt;
  const location = shop?.locationId as LocationId | undefined;
  const urlOk = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(url.trim().replace(/^https?:\/\//, '').replace(/\/$/, ''));
  const theo = supplier.teammates[0];

  const patchShop = (p: Record<string, unknown>, event?: string) =>
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({ connection: { ...s.connection!, shopify: { storeUrl: url.trim(), ...(s.connection?.shopify ?? {}), ...p } } }),
      event: event ? { who: viewer.name, text: event } : undefined,
    });

  const stockAt = (id: LocationId) => SALTMARSH_CATALOG.reduce((a, v) => a + v.inventory[id], 0);
  // pre-pick the location holding most of the stock; the supplier only changes it if it's wrong
  const best = [...LOCATIONS].sort((a, b) => stockAt(b.id) - stockAt(a.id))[0]!;

  const install = () => {
    setInstalling(true);
    setTimeout(() => {
      setInstalling(false);
      setConsent(false);
      patchShop({ storeUrl: url.trim(), installedAt: now, variantCount: SALTMARSH_CATALOG.length, locationId: location ?? best.id }, 'Connected the Shopify store (Flxpoint app installed)');
    }, 1500);
  };

  const withStock = (id: LocationId) => SALTMARSH_CATALOG.filter((v) => v.inventory[id] > 0).length;

  return (
    <StepFrame
      title="Connect your store"
      subtitle="Install the Flxpoint app in your Shopify store. It takes about a minute, and nobody has to copy keys."
      onContinue={() => complete(`Chose the "${LOCATIONS.find((l) => l.id === location)?.name}" location for stock`)}
      continueDisabled={!installed || !location}
      continueHint={!installed ? 'Install the app first' : !location ? 'Pick a location' : undefined}
      hideHandOff={!!theo}
    >
      <section className="space-y-3">
        <StepNumber n={1} title="Your store address" done={installed} />
        <Field
          error={url && !urlOk ? <>Use your .myshopify.com address. Find it in Shopify → Settings → Domains.</> : undefined}
          hint="Your .myshopify.com address, even if shoppers use your own domain."
        >
          <Input value={url} onChange={(e) => setUrl(e.target.value)} invalid={!!url && !urlOk} disabled={installed} />
        </Field>
      </section>

      <section className="space-y-3">
        <StepNumber n={2} title="Install the Flxpoint app" done={installed} />
        {installed ? (
          <Callout tone="success" title="App installed">
            Connected to <b>{shop?.storeUrl}</b>. <span className="text-slate-500">We found {shop?.variantCount ?? SALTMARSH_CATALOG.length} products.</span>
          </Callout>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={!urlOk} onClick={() => setConsent(true)}><Store className="h-4 w-4" /> Install the Flxpoint app</Button>
            {theo && (
              <button type="button" onClick={openHandOff} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand-700">
                <Send className="h-3.5 w-3.5" /> {theo.name.split(' ')[0]} runs the website? Send this step to {theo.name.split(' ')[0]}
              </button>
            )}
          </div>
        )}
        <SecurityNote why="In the old process the store's access key was emailed. Anyone who can read that email could change your store. With the app, Shopify asks you directly and never shows a key.">
          No keys to copy or email. The connection goes straight from Shopify to Flxpoint, and you can remove it anytime in Shopify → Apps.
        </SecurityNote>
        {!installed && (
          <details className="group text-sm text-slate-500">
            <summary className="cursor-pointer list-none font-medium hover:text-slate-700">Already use Flxpoint with another retailer? <span className="text-slate-400 group-open:hidden">▸</span></summary>
            <p className="mt-1.5 text-slate-600">
              Don't install it again, that would disconnect the other retailer.{' '}
              <button type="button" className="font-medium text-brand-700 underline" onClick={() => {}}>Use my existing connection</button>
            </p>
          </details>
        )}
      </section>

      <section className="space-y-3">
        <StepNumber n={3} title="Which location's stock should Coastline see?" done={!!location} />
        <p className="-mt-1 text-sm text-slate-500">Flxpoint reads stock and sends orders for one Shopify location. <Tech>Shopify Location</Tech></p>
        <RadioCards<LocationId>
          options={LOCATIONS.map((l) => ({
            value: l.id, icon: <MapPin className="h-4 w-4" />, title: l.name,
            subtitle: `${stockAt(l.id)} units in stock across ${withStock(l.id)} products`,
            disabled: !installed,
          }))}
          value={location}
          onChange={(id) => patchShop({ locationId: id })}
        />
        {installed && location && (
          <p className="flex items-center gap-1.5 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {location === best.id ? `We picked ${best.name}, where most of your stock is. ` : ''}Next we'll check that each product can sync.
          </p>
        )}
      </section>

      <Modal
        open={consent} onClose={() => !installing && setConsent(false)} width={480}
        label={<Badge tone="amber">Simulated Shopify screen</Badge>}
        title="Install Flxpoint?"
        footer={<>
          <Button variant="ghost" disabled={installing} onClick={() => setConsent(false)}>Cancel</Button>
          <Button onClick={install} loading={installing} className="!bg-slate-900 hover:!bg-slate-800">{installing ? 'Installing…' : 'Install'}</Button>
        </>}
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold text-white">FLX</span>
            <div>
              <p className="font-medium text-slate-900">Flxpoint</p>
              <p className="text-xs text-slate-500">will be installed on {url}</p>
            </div>
          </div>
          <div>
            <p className="mb-2 font-medium text-slate-800">This app will be able to:</p>
            <ul className="space-y-2">
              {PERMISSIONS.map((p) => (
                <li key={p.title} className="flex gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <span><span className="text-slate-800">{p.title}</span> <span className="text-slate-500">· {p.why}</span></span>
                </li>
              ))}
            </ul>
          </div>
          {installing && <p className="flex items-center gap-2 text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Connecting your store…</p>}
        </div>
      </Modal>
    </StepFrame>
  );
}

export function StepNumber({ n, title, done }: { n: number; title: string; done?: boolean }) {
  return (
    <h2 className="flex items-center gap-2.5 font-semibold text-slate-900">
      <span className={done ? 'flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white' : 'flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-xs text-slate-700'}>
        {done ? <CheckCircle2 className="h-4 w-4" /> : n}
      </span>
      {title}
    </h2>
  );
}
