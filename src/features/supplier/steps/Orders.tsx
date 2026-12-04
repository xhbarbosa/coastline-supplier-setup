import { useEffect, useRef, useState } from 'react';
import { FolderOpen, Mail, Play, ShoppingBag } from 'lucide-react';
import {
  AssumptionTag, Badge, Button, Callout, Card, Field, Input, RadioCards, Stepper, Tech,
} from '../../../components/ui';
import { ProtoNote, useProtoNotes } from '../../../demo/protoNotes';
import type { Channel } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const TRACKING = 'USPS 9400 1000 0000 0000 0000 00';

export function Orders() {
  const { supplier, viewer, now, dispatch, complete } = useSetup();
  const conn = supplier.connection!;
  const isShopify = conn.method === 'shopify';
  const channels: Channel[] = isShopify ? ['shopify', 'email'] : ['file', 'email'];
  const [channel, setChannel] = useState<Channel>(conn.orders && channels.includes(conn.orders) ? conn.orders : channels[0]!);
  const [email, setEmail] = useState(conn.ordersEmail ?? supplier.contacts.orders?.email ?? supplier.primary.email);
  const test = conn.testOrder?.status === 'passed' && conn.orders === channel ? 'passed' : undefined;
  const notes = useProtoNotes();
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);

  const emailOk = channel !== 'email' || /.+@.+\..+/.test(email);
  const first = supplier.name.split(' ')[0];

  const pick = (c: Channel) => {
    setChannel(c);
    setStage(0);
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: (s) => ({ connection: { ...s.connection!, testOrder: { status: 'idle' } } }), activity: false });
  };

  const runTest = () => {
    setRunning(true);
    setStage(0);
    let i = 0;
    timer.current = setInterval(() => {
      i += 1;
      setStage(i);
      if (i >= 4) {
        clearInterval(timer.current);
        setRunning(false);
        dispatch({
          type: 'UPDATE_SUPPLIER', id: supplier.id,
          patch: (s) => ({ connection: { ...s.connection!, orders: channel, tracking: channel, ordersEmail: channel === 'email' ? email : undefined, testOrder: { status: 'passed', at: now } } }),
          event: { who: viewer.name, text: `Test order passed (${channel === 'shopify' ? 'orders into Shopify, tracking from fulfillments' : channel === 'email' ? 'orders and tracking by email' : 'order and tracking files'})` },
        });
      }
    }, 1250);
  };

  const steps = [
    'Order #CL-TEST-1001 created at Coastline',
    channel === 'shopify' ? `Arrived in your Shopify, tagged "Coastline"` : channel === 'email' ? `Arrived at ${email}` : 'Order file dropped in /orders',
    channel === 'shopify' ? `Fulfilled with ${TRACKING}` : channel === 'email' ? `Tracking reply received: ${TRACKING}` : `Tracking file read from /tracking: ${TRACKING}`,
    'Tracking received by Coastline ✓',
  ];

  return (
    <StepFrame
      title="Orders & tracking"
      subtitle="Choose how Coastline's orders reach you and how tracking comes back. Then we send a test order."
      onContinue={() => complete()}
      continueDisabled={test !== 'passed'}
      continueHint={test !== 'passed' ? 'Run the test order to continue' : undefined}
    >
      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">How should Coastline's orders reach you?</h2>
        <RadioCards<Channel>
          value={channel} onChange={pick}
          options={[
            ...(isShopify ? [{ value: 'shopify' as Channel, icon: <ShoppingBag className="h-4 w-4" />, title: 'In my Shopify admin', recommended: true, tech: notes ? 'Send Fulfillment Requests' : undefined, subtitle: 'They show up like your own website orders, tagged Coastline.' }] : []),
            ...(!isShopify ? [{ value: 'file' as Channel, icon: <FolderOpen className="h-4 w-4" />, title: 'As a file in my folder', recommended: true, tech: notes ? 'Send Fulfillment Requests · CSV in /orders' : 'CSV in /orders', subtitle: 'Your system picks up an order file, like it drops the stock file.' }] : []),
            { value: 'email' as Channel, icon: <Mail className="h-4 w-4" />, title: 'By email', subtitle: 'One email per order. Simple, but someone has to reply with tracking.' },
          ]}
        />
        {channel === 'email' && (
          <Field label="Send orders to" error={!emailOk ? 'Enter a valid email' : undefined}>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} className="max-w-sm" />
          </Field>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-slate-900">What an order looks like</h2>
          <Badge>Example</Badge>
        </div>
        {channel === 'shopify' && (
          <Card className="p-4 text-sm">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-slate-900">#1047 <span className="font-normal text-slate-400">· Today, 9:14 AM</span></p>
              <div className="flex gap-1.5"><Badge tone="amber">Unfulfilled</Badge><Badge tone="neutral">Coastline</Badge></div>
            </div>
            <div className="mt-3 flex justify-between border-t border-slate-100 pt-3"><span>2 × Classic Jar Candle · Sea Salt & Driftwood / 8 oz</span><span className="font-mono text-xs text-slate-400">SMC-JAR-SSD-08</span></div>
            <p className="mt-2 text-slate-500">Ship to: R. Alvarez, 14 Harbor St, Mystic, CT</p>
          </Card>
        )}
        {channel === 'email' && (
          <Card className="p-4 text-sm">
            <p className="text-xs text-slate-400">From orders@coastline-example.com · To {email}</p>
            <p className="mt-1 font-semibold text-slate-900">New Coastline order CL-58213: 2 items</p>
            <p className="mt-2 text-slate-600">2 × SMC-JAR-SSD-08 Classic Jar Candle, Sea Salt & Driftwood 8 oz<br />Ship to: R. Alvarez, 14 Harbor St, Mystic, CT 06355</p>
            <p className="mt-2 text-slate-500">Reply to this email with the tracking number once it ships.</p>
          </Card>
        )}
        {channel === 'file' && (
          <Card className="overflow-x-auto p-4">
            <p className="mb-2 text-xs text-slate-400">/orders/coastline_orders_20261204.csv · <AssumptionTag note="Flxpoint provides the exact order file template per account. This is an example.">example template</AssumptionTag></p>
            <pre className="font-mono text-xs leading-relaxed text-slate-700">{`PO Number,Order Date,SKU,Qty,Ship Name,Address 1,City,State,Zip,Ship Method
CL-58213,2026-12-04,RD-10021,2,R. Alvarez,14 Harbor St,Mystic,CT,06355,Ground`}</pre>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">How does tracking come back?</h2>
        {channel === 'shopify' && (
          <Callout tone="info">
            Mark the order <b>fulfilled with the tracking number</b> in Shopify. Coastline gets it automatically. <ProtoNote><Tech>Get Shipments</Tech></ProtoNote>
            <br /><span className="text-slate-600">Fulfilled without a number? Nothing comes back, so always add it.</span>
          </Callout>
        )}
        {channel === 'email' && <Callout tone="info">Reply to the order email with the tracking number. We read it and send it to Coastline.</Callout>}
        {channel === 'file' && (
          <Callout tone="info">
            Drop a tracking file in <code className="rounded bg-white px-1">/tracking</code>. <ProtoNote><Tech>Get Shipments</Tech></ProtoNote>
            <pre className="mt-2 font-mono text-xs text-slate-600">PO Number,SKU,Qty,Carrier,Tracking Number,Ship Date</pre>
            <span className="text-xs text-slate-500"><AssumptionTag note="Flxpoint provides the exact tracking template per account.">Example layout</AssumptionTag></span>
          </Callout>
        )}
      </section>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Send a test order</h2>
            <p className="text-sm text-slate-500">A pretend order goes out to {first} and comes back with tracking. Nothing ships.</p>
          </div>
          <Button onClick={runTest} loading={running} disabled={!emailOk || running} variant={test === 'passed' ? 'secondary' : 'primary'}>
            {!running && <Play className="h-4 w-4" />} {test === 'passed' ? 'Run again' : 'Send a test order'}
          </Button>
        </div>
        {(running || test === 'passed') && <Stepper steps={steps} current={stage} done={test === 'passed' && !running} />}
        {test === 'passed' && !running && <Callout tone="success" title="Test passed. Orders and tracking work." />}
      </Card>
    </StepFrame>
  );
}
