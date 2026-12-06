import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, ExternalLink, FolderOpen, Mail, Play, Send, ShoppingBag, Truck, Webhook } from 'lucide-react';
import {
  AssumptionTag, Badge, Button, Callout, Card, Field, Input, RadioCards, Select, Stepper, Tech,
} from '../../../components/ui';
import { ProtoNote, useProtoNotes } from '../../../demo/protoNotes';
import type { Channel, Connection } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const TRACKING = 'USPS 9400 1000 0000 0000 0000 00';
const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'];

type TestState = NonNullable<Connection['testOrder']>;

export function Orders() {
  const { supplier, viewer, now, dispatch, complete } = useSetup();
  const conn = supplier.connection!;
  const m = conn.method;
  const isShopify = m === 'shopify';
  const hasFolder = m === 'ftp_theirs' || m === 'ftp_hosted';
  // email first for everyone; Shopify stores get orders straight in Shopify, which beats email for them
  const channels: Channel[] = isShopify ? ['shopify', 'email', 'webhook'] : ['email', ...(hasFolder ? ['file' as Channel] : []), 'webhook'];
  const [channel, setChannel] = useState<Channel>(conn.orders && channels.includes(conn.orders) ? conn.orders : channels[0]!);
  const [email, setEmail] = useState(conn.ordersEmail ?? supplier.contacts.orders?.email ?? supplier.primary.email);
  const [url, setUrl] = useState(conn.ordersWebhook ?? '');
  const notes = useProtoNotes();
  const [params, setParams] = useSearchParams();

  const t: TestState = conn.testOrder?.channel === channel || (!conn.testOrder?.channel && conn.orders === channel) ? conn.testOrder ?? { status: 'idle' } : { status: 'idle' };
  const passed = t.status === 'passed';

  // simulated run (Shopify, folder): the steps tick by
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);
  // real run (email, webhook)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fallbackLink, setFallbackLink] = useState<string>();
  const [hook, setHook] = useState<{ status?: number; ms?: number; snippet?: string; payload?: unknown }>();

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const urlOk = /^https:\/\/[^\s]+\.[^\s]+/.test(url.trim());
  const ready = channel === 'email' ? emailOk : channel === 'webhook' ? urlOk : true;

  const setTest = (testOrder: TestState, extra: Partial<Connection> = {}, text?: string) =>
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({ connection: { ...s.connection!, ...extra, testOrder } }),
      event: text ? { who: viewer.name, text } : undefined,
    });

  const pick = (c: Channel) => {
    setChannel(c);
    setStage(0); setError(undefined); setHook(undefined); setFallbackLink(undefined);
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: (s) => ({ connection: { ...s.connection!, testOrder: { status: 'idle' } } }), activity: false });
  };

  const saveChoice = (c: Channel): Partial<Connection> => ({
    orders: c, tracking: c === 'webhook' ? 'api' : c,
    ordersEmail: c === 'email' ? email.trim() : undefined,
    ordersWebhook: c === 'webhook' ? url.trim() : undefined,
  });

  const runSimulated = () => {
    setRunning(true); setStage(0);
    let i = 0;
    timer.current = setInterval(() => {
      i += 1; setStage(i);
      if (i >= 4) {
        clearInterval(timer.current); setRunning(false);
        setTest({ status: 'passed', at: now, channel }, saveChoice(channel),
          `Test order passed (${channel === 'shopify' ? 'orders into Shopify, tracking from fulfillments' : 'order and tracking files'})`);
      }
    }, 1100);
  };

  const runReal = async () => {
    setBusy(true); setError(undefined); setHook(undefined); setFallbackLink(undefined);
    try {
      const r = await fetch('/api/test-order', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: supplier.inviteToken, channel, to: channel === 'email' ? email.trim() : url.trim() }),
      });
      const j = await r.json() as { sent?: boolean; reason?: string; po?: string; trackingLink?: string; delivered?: boolean; status?: number; ms?: number; snippet?: string; error?: string; payload?: unknown };
      if (channel === 'email') {
        if (j.error) { setError(j.error); return; }
        if (!j.sent && j.reason === 'send_failed') { setError("We couldn't send the email. Check the address and try again."); return; }
        if (!j.sent) setFallbackLink(j.trackingLink);
        setTest({ status: 'sent', at: Date.now(), channel, po: j.po, to: email.trim() }, saveChoice('email'),
          j.sent ? `Test order ${j.po} emailed to ${email.trim()}` : undefined);
      } else {
        setHook({ status: j.status, ms: j.ms, snippet: j.snippet, payload: j.payload });
        if (j.delivered) {
          setTest({ status: 'passed', at: Date.now(), channel, po: j.po, to: url.trim(), webhook: { status: j.status!, ms: j.ms! } }, saveChoice('webhook'),
            `Test order ${j.po} delivered to ${new URL(url.trim()).host} (HTTP ${j.status})`);
        } else {
          setError(j.error ?? `Your URL answered HTTP ${j.status}. It needs to answer with a 2xx status (like 200) to confirm it got the order.`);
        }
      }
    } catch {
      setError('Something went wrong sending the test. Try again.');
    } finally {
      setBusy(false);
    }
  };

  // opened from the "Add tracking" button in the test email
  const fromEmail = params.get('test');
  const awaitingTracking = conn.testOrder?.status === 'sent' ? conn.testOrder : undefined;
  const addTracking = (carrier: string, number: string) => {
    const prev = conn.testOrder!;
    setTest({ ...prev, status: 'passed', at: Date.now(), tracking: { carrier, number } }, {},
      `Test order ${prev.po}: tracking added (${carrier} ${number}). Orders and tracking work.`);
    if (fromEmail) { params.delete('test'); setParams(params, { replace: true }); }
  };

  const steps = [
    'Order #CL-TEST-1001 created at Coastline',
    channel === 'shopify' ? 'Arrived in your Shopify, tagged "Coastline"' : 'Order file dropped in /orders on your server',
    channel === 'shopify' ? `Fulfilled with ${TRACKING}` : `Tracking file read from /tracking: ${TRACKING}`,
    'Tracking received by Coastline ✓',
  ];

  return (
    <StepFrame
      title="Orders & tracking"
      subtitle="Choose how Coastline's orders reach you and how tracking comes back. Then send yourself a test order."
      onContinue={() => complete()}
      continueDisabled={!passed}
      continueHint={!passed ? (t.status === 'sent' ? 'Add tracking from the test email to continue' : 'Run the test order to continue') : undefined}
    >
      {awaitingTracking && fromEmail && (
        <TrackingForm po={awaitingTracking.po ?? fromEmail} onSave={addTracking} highlight />
      )}

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">How should Coastline's orders reach you?</h2>
        <RadioCards<Channel>
          value={channel} onChange={pick}
          options={[
            ...(isShopify ? [{ value: 'shopify' as Channel, icon: <ShoppingBag className="h-4 w-4" />, title: 'In my Shopify admin', recommended: true, tech: notes ? 'Send Fulfillment Requests' : undefined, subtitle: 'They show up like your own website orders, tagged Coastline. Nothing new to learn.' }] : []),
            { value: 'email' as Channel, icon: <Mail className="h-4 w-4" />, title: 'By email', recommended: !isShopify, subtitle: 'One email per order. You add tracking with a button in the email.' },
            ...(hasFolder ? [{ value: 'file' as Channel, icon: <FolderOpen className="h-4 w-4" />, title: 'As a file on my SFTP server', tech: 'CSV in /orders', subtitle: 'Same server as your stock file. Your system picks up an order file and drops a tracking file back.' }] : []),
            { value: 'webhook' as Channel, icon: <Webhook className="h-4 w-4" />, title: 'Sent to my system (webhook)', tech: notes ? 'HTTPS POST · JSON' : 'For your developers', subtitle: 'We POST each order as JSON to a URL your system listens on.' },
          ]}
        />
        {channel === 'email' && (
          <Field label="Send orders to" error={email && !emailOk ? 'Enter a valid email' : undefined} hint="Use a shared inbox your team watches, like orders@.">
            <Input value={email} onChange={(e) => setEmail(e.target.value)} className="max-w-sm" type="email" />
          </Field>
        )}
        {channel === 'webhook' && (
          <Field label="Your webhook URL" error={url && !urlOk ? 'Enter a full https:// URL' : undefined}
            hint={<>Must start with https:// and answer with a 2xx status. No endpoint yet? A free test URL from <a href="https://webhook.site" target="_blank" rel="noreferrer" className="underline">webhook.site</a> works.</>}>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} className="max-w-lg font-mono text-sm" placeholder="https://your-system.com/coastline/orders" />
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
            <p className="text-xs text-slate-400">From Coastline Living Orders · To {email || 'you'}</p>
            <p className="mt-1 font-semibold text-slate-900">New Coastline order CL-58213: 3 items</p>
            <p className="mt-2 text-slate-600">PO, items with your SKUs, ship-to address and ship method.</p>
            <span className="mt-3 inline-block rounded-md bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white">Add tracking</span>
            <span className="ml-2 text-xs text-slate-500">← one click when it ships</span>
          </Card>
        )}
        {channel === 'file' && (
          <Card className="overflow-x-auto p-4">
            <p className="mb-2 text-xs text-slate-400">/orders/coastline_orders_20261204.csv · <AssumptionTag note="Flxpoint provides the exact order file template per account. This is an example.">example template</AssumptionTag></p>
            <pre className="font-mono text-xs leading-relaxed text-slate-700">{ORDER_CSV}</pre>
          </Card>
        )}
        {channel === 'webhook' && (
          <Card className="overflow-x-auto p-4">
            <p className="mb-2 text-xs text-slate-400">POST your URL · content-type: application/json · <AssumptionTag note="Flxpoint's documented API flow has the source pull orders (fulfillment requests). A push to the supplier's URL is our assumption of how this option would work.">assumed format</AssumptionTag></p>
            <pre className="font-mono text-xs leading-relaxed text-slate-700">{JSON.stringify(SAMPLE_PAYLOAD, null, 2)}</pre>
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
        {channel === 'email' && <Callout tone="info">Click <b>Add tracking</b> in the order email, pick the carrier and paste the number. No reply to write, nothing to format.</Callout>}
        {channel === 'file' && (
          <Callout tone="info">
            Drop a tracking file in <code className="rounded bg-white px-1">/tracking</code>. <ProtoNote><Tech>Get Shipments</Tech></ProtoNote>
            <pre className="mt-2 font-mono text-xs text-slate-600">PO Number,SKU,Qty,Carrier,Tracking Number,Ship Date</pre>
            <span className="text-xs text-slate-500"><AssumptionTag note="Flxpoint provides the exact tracking template per account.">Example layout</AssumptionTag></span>
          </Callout>
        )}
        {channel === 'webhook' && (
          <Callout tone="info">
            Your system sends tracking back through the Flxpoint API, with the PO number from the webhook. <ProtoNote><Tech>POST /shipments</Tech></ProtoNote>
            <a className="ml-1 inline-flex items-center gap-1 font-medium underline" href="https://www.apihelpcenter.flxpoint.com/docs/guides/integrating-as-a-source" target="_blank" rel="noreferrer">API guide <ExternalLink className="h-3 w-3" /></a>
          </Callout>
        )}
      </section>

      {/* ---------- the test ---------- */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Send a test order</h2>
            <p className="text-sm text-slate-500">
              {channel === 'email' && <>A real test email goes to <b className="text-slate-700">{email || 'your inbox'}</b>. Nothing ships.</>}
              {channel === 'webhook' && <>We really POST a test order to your URL and show what it answered.</>}
              {channel === 'shopify' && <>Simulated in this demo: an order appears in Shopify and comes back fulfilled.</>}
              {channel === 'file' && <>Simulated in this demo (no real server): we show the file we'd drop and read back.</>}
            </p>
          </div>
          {(channel === 'email' || channel === 'webhook') ? (
            <Button onClick={runReal} loading={busy} disabled={!ready || busy} variant={t.status !== 'idle' ? 'secondary' : 'primary'}>
              {!busy && <Send className="h-4 w-4" />} {t.status !== 'idle' ? 'Send again' : 'Send a test order'}
            </Button>
          ) : (
            <Button onClick={runSimulated} loading={running} disabled={running} variant={passed ? 'secondary' : 'primary'}>
              {!running && <Play className="h-4 w-4" />} {passed ? 'Run again' : 'Run the test'}
            </Button>
          )}
        </div>

        {error && <Callout tone="error" title="The test didn't go through">{error}</Callout>}

        {/* email: sent, waiting for tracking */}
        {channel === 'email' && t.status === 'sent' && (
          <div className="space-y-3">
            <Stepper steps={[`Order ${t.po} created at Coastline`, fallbackLink ? `Not emailed (email is not set up on this server)` : `Emailed to ${t.to}`, 'Waiting for tracking: click "Add tracking" in the email', 'Tracking received by Coastline']} current={2} done={false} />
            {fallbackLink ? (
              <Callout tone="warn" title="Email isn't configured on this server">
                The order wasn't emailed. This is the page its <b>Add tracking</b> button opens: <a className="font-medium underline" href={fallbackLink}>open it</a>.
              </Callout>
            ) : (
              <p className="text-sm text-slate-600">Check {t.to} (and spam). This page updates on its own once you add tracking. Can't find it? <button type="button" className="font-medium text-brand-700 underline" onClick={() => setParams({ test: t.po ?? '' })}>Add tracking here instead</button></p>
            )}
          </div>
        )}

        {/* webhook: what the URL answered */}
        {channel === 'webhook' && hook?.status != null && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700">
            <p>→ POST {url.trim()}</p>
            <p className={hook.status >= 200 && hook.status < 300 ? 'text-emerald-700' : 'text-red-700'}>← HTTP {hook.status} in {hook.ms} ms</p>
            {hook.snippet && <p className="mt-1 truncate text-slate-500">{hook.snippet}</p>}
          </div>
        )}

        {/* simulated */}
        {(channel === 'shopify' || channel === 'file') && (running || passed) && <Stepper steps={steps} current={stage} done={passed && !running} />}
        {channel === 'file' && (
          <a className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline" download="coastline_test_order.csv"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(ORDER_CSV + '\n')}`}>
            <Download className="h-4 w-4" /> Download the test order file
          </a>
        )}

        {passed && !running && (
          <Callout tone="success" title="Test passed. Orders and tracking work.">
            {t.tracking && <>Tracking {t.tracking.carrier} {t.tracking.number} came back for {t.po}.</>}
            {t.webhook && <>Your URL answered HTTP {t.webhook.status} in {t.webhook.ms} ms.</>}
          </Callout>
        )}
      </Card>
    </StepFrame>
  );
}

function TrackingForm({ po, onSave, highlight }: { po: string; onSave: (carrier: string, number: string) => void; highlight?: boolean }) {
  const [carrier, setCarrier] = useState('USPS');
  const [other, setOther] = useState('');
  const [number, setNumber] = useState('');
  const ok = number.trim().length >= 6 && (carrier !== 'Other' || other.trim());
  return (
    <Card className={highlight ? 'border-brand-300 p-5 ring-4 ring-brand-50' : 'p-5'}>
      <div className="flex items-center gap-2">
        <Truck className="h-5 w-5 text-brand-600" />
        <h2 className="font-semibold text-slate-900">Add tracking for {po}</h2>
        <Badge tone="amber">Test order</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-500">This is what you'll do for every real order: pick the carrier, paste the number. Any number works for the test.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="Carrier">
          <Select value={carrier} onChange={(e) => setCarrier(e.target.value)} className="w-32">
            {CARRIERS.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        {carrier === 'Other' && (
          <Field label="Which carrier?"><Input value={other} onChange={(e) => setOther(e.target.value)} className="w-40" /></Field>
        )}
        <Field label="Tracking number">
          <Input value={number} onChange={(e) => setNumber(e.target.value)} className="w-72 font-mono" placeholder="9400 1000 0000 0000 0000 00" />
        </Field>
        <Button disabled={!ok} onClick={() => onSave(carrier === 'Other' ? other.trim() : carrier, number.trim())}>Send tracking to Coastline</Button>
      </div>
    </Card>
  );
}

const ORDER_CSV = `PO Number,Order Date,SKU,Qty,Ship Name,Address 1,City,State,Zip,Ship Method
CL-58213,2026-12-04,RD-10021,2,R. Alvarez,14 Harbor St,Mystic,CT,06355,Ground`;

const SAMPLE_PAYLOAD = {
  event: 'order.created',
  order: {
    po_number: 'CL-58213', order_date: '2026-12-04', ship_method: 'Ground',
    ship_to: { name: 'R. Alvarez', address1: '14 Harbor St', city: 'Mystic', state: 'CT', postal_code: '06355', country: 'US' },
    items: [{ sku: 'RD-10021', quantity: 2 }],
  },
};
