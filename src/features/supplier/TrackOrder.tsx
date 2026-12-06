import { CheckCircle2, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Field, Input, Select } from '../../components/ui';
import { useStore } from '../../store/useStore';
import { CoastlineMark } from '../retailer/RetailerShell';

const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'];

/**
 * /invite/<token>/track/<PO>: what the "Add tracking" button in an order email opens.
 * Only the order and a tracking form: no setup steps, no channel choices. This is the screen a supplier
 * would use for every real order, so it carries nothing else.
 */
export function TrackOrder() {
  const { token, po } = useParams();
  const { state, dispatch } = useStore();
  const s = state.suppliers[0];
  const [carrier, setCarrier] = useState('USPS');
  const [other, setOther] = useState('');
  const [number, setNumber] = useState('');

  useEffect(() => { document.title = `Order ${po} · Coastline Living`; }, [po]);
  if (!s) return null;

  const t = s.connection?.testOrder;
  const isTest = po?.startsWith('CL-TEST');
  const done = t?.status === 'passed' && t.tracking;
  const waiting = t?.status === 'sent';
  const order = t?.po === po ? t?.order : undefined;
  const items = order?.lines.reduce((n, l) => n + l.qty, 0);
  const ok = number.trim().length >= 6 && (carrier !== 'Other' || other.trim());

  const save = () => {
    if (!t || !ok) return;
    const c = carrier === 'Other' ? other.trim() : carrier;
    dispatch({
      type: 'UPDATE_SUPPLIER', id: s.id,
      patch: (x) => ({ connection: { ...x.connection!, testOrder: { ...t, status: 'passed', at: Date.now(), tracking: { carrier: c, number: number.trim() } } } }),
      event: { who: s.primary.name, text: `Test order ${po}: tracking added (${c} ${number.trim()}). Orders and tracking work.` },
    });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-3">
          <span className="flex items-center gap-2 font-semibold text-slate-900"><CoastlineMark size={28} /> Coastline Living</span>
          <span className="text-[0.7857rem] text-slate-400">Powered by Flxpoint</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-6 py-8">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-slate-900">Order {po}</h1>
          {isTest && <Badge tone="amber">Test · nothing ships</Badge>}
        </div>

        <Card className="divide-y divide-slate-100">
          {order ? (
            <>
              <div className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3 text-sm text-slate-600">
                <span>{order.date}</span>
                {order.shipMethod && <span>Ship method: {order.shipMethod}</span>}
                <span>{items} item{items === 1 ? '' : 's'}</span>
              </div>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr><th className="px-5 py-2 font-medium">Qty</th><th className="py-2 font-medium">SKU</th><th className="px-5 py-2 font-medium">Product</th></tr>
                </thead>
                <tbody>
                  {order.lines.map((l) => (
                    <tr key={l.sku} className="border-t border-slate-100">
                      <td className="px-5 py-2 tabular-nums">{l.qty}</td>
                      <td className="py-2 font-mono text-xs">{l.sku}</td>
                      <td className="px-5 py-2 text-slate-800">{l.title}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-5 py-3 text-sm">
                <p className="text-xs font-medium text-slate-500">Ship to</p>
                <p className="text-slate-800">{order.shipTo.name}<br />{order.shipTo.address1}<br />{order.shipTo.city}, {order.shipTo.state} {order.shipTo.zip}</p>
              </div>
            </>
          ) : (
            <p className="px-5 py-3 text-sm text-slate-500">The items and address are in the order email.</p>
          )}
        </Card>

        {done ? (
          <Card className="flex gap-3 p-5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <div className="text-sm">
              <p className="font-semibold text-slate-900">Tracking sent to Coastline</p>
              <p className="mt-0.5 text-slate-600">{t.tracking!.carrier} {t.tracking!.number}. Coastline passes it to the shopper.</p>
              {isTest && <Link to={`/invite/${token}/orders`} className="mt-3 inline-block font-medium text-brand-700 hover:underline">Back to your setup →</Link>}
            </div>
          </Card>
        ) : waiting ? (
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Truck className="h-5 w-5 text-brand-600" /> Add tracking</h2>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <Field label="Carrier">
                <Select value={carrier} onChange={(e) => setCarrier(e.target.value)} className="w-32">
                  {CARRIERS.map((c) => <option key={c}>{c}</option>)}
                </Select>
              </Field>
              {carrier === 'Other' && (
                <Field label="Which carrier?"><Input value={other} onChange={(e) => setOther(e.target.value)} className="w-40" /></Field>
              )}
              <Field label="Tracking number" className="min-w-[14rem] flex-1">
                <Input value={number} onChange={(e) => setNumber(e.target.value)} className="font-mono" placeholder="9400 1000 0000 0000 0000 00"
                  onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
              </Field>
            </div>
            <Button className="mt-4" disabled={!ok} onClick={save}>Send tracking to Coastline</Button>
            {isTest && <p className="mt-2 text-xs text-slate-500">It's a test: any number works.</p>}
          </Card>
        ) : (
          <Card className="p-5 text-sm text-slate-600">
            This order isn't waiting for tracking anymore. <Link to={`/invite/${token}/orders`} className="font-medium text-brand-700 hover:underline">Go to your setup</Link>
          </Card>
        )}
      </main>
    </div>
  );
}
