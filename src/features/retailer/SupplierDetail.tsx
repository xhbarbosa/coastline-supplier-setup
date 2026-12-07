import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, Ban, CheckCircle2, Circle, ExternalLink, Info, MessageSquareWarning, RotateCcw, Rocket } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { MethodLabel } from '../../components/domain/methodIcon';
import {
  Avatar, Button, Callout, Card, Checkbox, Field, Modal, OwnerChip, ProductPreviewCard, Select, SENDING_MS, SendingScreen, StatusPill, Tech, Textarea, Tooltip, useToast,
} from '../../components/ui';
import { emailNotify, notifyToast } from '../../lib/notify';
import { isResolved } from '../../lib/rules';
import { productStats } from '../../lib/shopify/flow';
import { fmtDate, fmtDateTime } from '../../lib/time';
import { answeredChange, ballWith, changeStepIds, visibleSteps } from '../../store/selectors';
import { businessItemsOf, isPlaceholderMethod, OUTSIDE_FIX, stepMeta } from '../../store/steps';
import type { StepId, Supplier } from '../../store/types';
import { useStore, useSupplier } from '../../store/useStore';
import { describeExtra } from '../supplier/ExtraInfo';
import { pickPreview } from '../supplier/steps/Review';
import { EdiTestingCard, ediTestPassed } from './EdiTesting';
import { Timeline } from './Timeline';

const FREQ = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' } as const;

export function SupplierDetail() {
  const { id } = useParams();
  const { supplier: s } = useSupplier(id);
  const { dispatch, flush } = useStore();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [approving, setApproving] = useState(false);
  // going live: the page empties to "Going live…", then comes back live with the news on top
  const [phase, setPhase] = useState<'idle' | 'going' | 'live'>('idle');
  const [liveNote, setLiveNote] = useState('');
  const [declining, setDeclining] = useState(false);
  if (!s) return <Navigate to="/coastline" replace />;

  const ball = ballWith(s);
  const submitted = s.stage === 'submitted';
  const answered = answeredChange(s);
  const declined = s.stage === 'declined';
  const isEdi = s.connection?.method === 'edi';
  const blockedByEdi = isEdi && !ediTestPassed(s);
  const first = s.primary.name.split(' ')[0]!;
  const approve = async () => {
    if (approving) return;
    setApproving(true);
    window.scrollTo({ top: 0 });
    setPhase('going');
    const started = Date.now();
    const pause = () => new Promise((ok) => setTimeout(ok, Math.max(0, SENDING_MS - (Date.now() - started))));
    dispatch({ type: 'APPROVE', id: s.id });
    const live = isEdi ? 'Flxpoint now sends them real orders (850) by EDI.' : 'Products start syncing on the next scheduled run.';
    try {
      await flush(); // the server reads the supplier from the database
    } catch {
      await pause();
      setApproving(false);
      setPhase('live');
      setLiveNote(live);
      toast("We couldn't save it yet, so no email went out. Check your connection.", 'info');
      return;
    }
    const r = await emailNotify(s.inviteToken, 'live');
    await pause();
    setApproving(false);
    setPhase('live');
    setLiveNote(`${live} ${r.sent ? `We emailed ${first}${r.to ? ` (${r.to})` : ''} with what happens next.`
      : r.reason === 'email_not_configured' ? `Email isn't set up on this server, so ${first} wasn't emailed.`
        : `The email to ${first} didn't go out.`}`);
  };

  if (phase === 'going') {
    return <div className="pb-10"><SendingScreen title={`Going live with ${s.name}…`} sub={`Turning on the sync and letting ${first} know.`} /></div>;
  }
  const justLive = phase === 'live' && s.stage === 'live';

  return (
    <div className="pb-10">
      <Link to="/coastline" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Suppliers
      </Link>

      <div className={clsx('mb-6 flex flex-wrap items-start justify-between gap-4', justLive && 'reveal-pop')}>
        <div className="flex items-center gap-4">
          <Avatar name={s.name} color={s.color} size={48} square />
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-[1.7143rem] font-semibold text-slate-900">{s.name}</h1>
              <StatusPill stage={s.stage} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
              <MethodLabel method={s.connection?.method} />
              {ball && <span className="flex items-center gap-1.5">Ball with <OwnerChip party={ball} you={ball.kind === 'retailer'} /></span>}
              {s.minutesInFlow != null && <span>Supplier time in flow: <b className="font-semibold text-slate-700">{s.minutesInFlow} min</b></span>}
              {s.stage === 'live' && s.liveAt && <span className="text-emerald-700">Live since {fmtDate(s.liveAt)}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!declined && s.stage !== 'live' && (
            <Button variant="secondary" className="!border-red-200 !text-red-700 hover:!border-red-300 hover:!bg-red-50" onClick={() => setDeclining(true)}><Ban className="h-4 w-4" /> Decline</Button>
          )}
          {s.stage === 'live' && (
            // a live supplier is a running Flxpoint source: stopping it happens in Flxpoint, not in this setup app
            <Tooltip side="bottom" text={`${s.name} is live: their stock syncs to Coastline and orders go to them. To stop working with them, disconnect this source in your Flxpoint account. This app only handles suppliers until they go live.`}>
              <span tabIndex={0} className="inline-flex cursor-help items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-100">
                <Ban className="h-4 w-4" /> Decline in Flxpoint <Info className="h-3.5 w-3.5" />
              </span>
            </Tooltip>
          )}
          <a href={`/invite/${s.inviteToken}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-400 hover:text-slate-700" title="Demo shortcut: see what the supplier sees">
            <ExternalLink className="h-3.5 w-3.5" /> Open their setup (demo)
          </a>
          {submitted && (
            <>
              <Button variant="secondary" className="!border-amber-300 !bg-amber-50 !text-amber-800 hover:!border-amber-400 hover:!bg-amber-100" onClick={() => setAsking(true)}><MessageSquareWarning className="h-4 w-4" /> Request changes</Button>
              <Button onClick={approve} loading={approving} disabled={blockedByEdi} title={blockedByEdi ? 'Pass the EDI test below first' : undefined}><Rocket className="h-4 w-4" /> Approve &amp; go live</Button>
            </>
          )}
        </div>
      </div>

      <div className={clsx(justLive && 'reveal-rise')}>
      {justLive && (
        <div className="mb-5 flex items-center gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Rocket className="h-5 w-5" /></span>
          <div>
            <p className="text-lg font-semibold text-emerald-900">{s.name} is live</p>
            <p className="text-sm text-emerald-900">{liveNote}</p>
          </div>
        </div>
      )}
      {declined && s.declined && (
        <Callout tone="error" className="mb-5" title={`You declined ${s.name} on ${fmtDate(s.declined.at)}.`}>
          <p>Their setup link is closed and they get no more nudges. Nothing was deleted, so you can reopen it.</p>
          <p className="mt-2 whitespace-pre-line border-l-2 border-slate-300 pl-3 text-slate-600">{s.declined.message}</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => { dispatch({ type: 'REOPEN', id: s.id }); toast(`${s.name}'s setup is open again.`); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reopen setup
          </Button>
        </Callout>
      )}
      {submitted && s.outsideFix && (
        <Callout tone="warn" className="mb-5" title={`You asked ${s.primary.name.split(' ')[0]} for a fix in their ${s.connection?.method === 'api' ? 'API integration' : 'Shopify store'}.`}>
          "{s.outsideFix.message}" · {fmtDateTime(s.outsideFix.at)}. {OUTSIDE_FIX[s.connection?.method ?? 'api']?.detail}
        </Callout>
      )}
      {answered && !s.outsideFix && (
        <Callout tone="success" className="mb-5" title={`${(answered.who ?? s.primary.name).split(' ')[0]} made the changes you asked for and sent the setup back.`}>
          <span className="block">Sent back {fmtDateTime(answered.answeredAt)}. {answered.titles.length === 1 ? 'Reopened step' : 'Reopened steps'}: <b>{answered.titles.join(', ')}</b>.</span>
          {answered.message && <span className="mt-1 block text-slate-600">Your note was: "{answered.message}"</span>}
          <span className="mt-1 block">Check those parts below, then approve, or ask for changes again.</span>
        </Callout>
      )}
      {submitted && !answered && !s.outsideFix && (
        <Callout tone="info" className="mb-5" title={`${s.primary.name.split(' ')[0]} sent this for review${s.minutesInFlow != null ? ` after ${s.minutesInFlow} minute${s.minutesInFlow === 1 ? '' : 's'} in the setup` : ''}.`}>
          {isEdi
            ? 'Check the 846 result and products, then run the EDI test below. Approve once every answer checks out, or send back one or more steps with a note.'
            : "Check what's connected and the sample products. Approve to start syncing, or send back one or more steps with a note."}
        </Callout>
      )}
      {s.stage === 'changes_requested' && s.changeRequest && (
        <Callout tone="warn" className="mb-5" title={`You asked for ${changeStepIds(s.changeRequest).length === 1 ? 'a change on' : 'changes on'} ${changeStepIds(s.changeRequest).map((id) => `"${stepMeta(id, s.connection?.method).title}"`).join(', ')}`}>
          "{s.changeRequest.message}" · {fmtDateTime(s.changeRequest.at)}. Only {changeStepIds(s.changeRequest).length === 1 ? 'that step' : 'those steps'} reopened; the rest stays done.
        </Callout>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-5">
          {isEdi && (submitted || s.stage === 'live') && <EdiTestingCard s={s} />}
          <Connected s={s} />
          <ProductsSection s={s} />
          <ShippingSection s={s} />
          <Warnings s={s} />
        </div>
        <Card className="h-fit p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Timeline</h2>
          <Timeline events={s.timeline} />
        </Card>
      </div>
      </div>

      {asking && <RequestChanges s={s} onClose={() => setAsking(false)} />}
      {declining && <DeclineModal s={s} onClose={() => setDeclining(false)} />}
    </div>
  );
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}

/** One row per Flxpoint job, in plain words first (SDD §8.4 R3). */
function Connected({ s }: { s: Supplier }) {
  const m = s.connection?.method;
  const c = s.connection;
  const stepDone = (id: StepId) => s.steps.find((x) => x.id === id)?.status === 'done';
  const freq = c?.inventoryFrequency ? FREQ[c.inventoryFrequency] : FREQ.daily;
  const testOk = c?.testOrder?.status === 'passed';

  if (isPlaceholderMethod(m) || !m) {
    return (
      <Section title="What's connected">
        <p className="text-sm text-slate-600">
          {!m ? 'Nothing yet. The supplier hasn\'t chosen how to connect.'
            : m === 'edi' && s.edi?.lastResult && s.edi.lastResult.status !== 'rejected'
              ? `${s.name} connects by EDI over SFTP: stock by 846, orders by 850, answers by 997, 855, 856 (tracking) and 810.`
              : `${s.name} chose to connect by ${m === 'api' ? 'API' : m === 'edi' ? 'EDI' : 'a mix of methods'}. Their team gets exact specs; jobs appear here once they test.`}
          {m === 'mixed' && c?.mixed && (
            <span className="mt-3 block space-y-1.5">
              {([['inventory', 'Products & stock'], ['orders', 'Orders'], ['tracking', 'Tracking']] as const).map(([k, label]) => (
                <span key={k} className="flex items-center gap-3">
                  <span className="w-36 font-medium text-slate-800">{label}</span>
                  <span className="w-20 uppercase text-xs tracking-wide text-slate-500">{c.mixed![k]}</span>
                  {c.mixed!.owners?.[k] && <OwnerChip party={c.mixed!.owners[k]!} />}
                </span>
              ))}
            </span>
          )}
          {m === 'edi' && s.edi?.lastResult && (
            <span className={clsx('mt-2 block font-medium', s.edi.lastResult.status === 'rejected' ? 'text-red-700' : 'text-emerald-700')}>
              Last 846 check: Flxpoint would import {s.edi.lastResult.importedItems} of {s.edi.lastResult.totalItems} items
              {s.edi.lastResult.status === 'accepted_with_warnings' ? ` (${s.edi.lastResult.findings.filter((f) => f.level === 'warning').length} warnings)` : ''}.
            </span>
          )}
        </p>
      </Section>
    );
  }

  const source = m === 'shopify' ? `from ${c?.shopify?.storeUrl ?? 'their Shopify store'}`
    : m === 'ftp_theirs' ? `from their SFTP${c?.ftp?.pattern ? ` (${c.ftp.pattern})` : ''}`
      : m === 'ftp_hosted' ? 'from the Flxpoint-hosted folder' : 'from uploaded spreadsheets';
  const ordersWay = c?.orders === 'shopify' ? 'into their Shopify admin' : c?.orders === 'email' ? `by email${c.ordersEmail ? ` to ${c.ordersEmail}` : ''}` : c?.orders === 'file' ? 'as a file in /orders' : c?.orders === 'webhook' ? `to their system by webhook${c.ordersWebhook ? ` (${new URL(c.ordersWebhook).host})` : ''}` : 'not chosen yet';
  const trackWay = c?.tracking === 'shopify' || c?.orders === 'shopify' ? 'from Shopify fulfillments' : c?.tracking === 'email' || c?.orders === 'email' ? 'from the Add tracking button in each order email' : c?.tracking === 'file' || c?.orders === 'file' ? 'from tracking files in /tracking' : c?.orders === 'webhook' ? 'through the Flxpoint API' : 'not chosen yet';

  const rows = [
    { label: 'Products & stock', job: 'Get Inventory [Primary]', how: source, ok: stepDone('connect') },
    { label: 'Price & stock updates', job: 'Get Inventory [Secondary]', how: freq, ok: stepDone('connect') },
    { label: 'Orders out', job: 'Send Fulfillment Requests', how: ordersWay, ok: stepDone('orders') },
    { label: 'Tracking back', job: 'Get Shipments', how: trackWay, ok: stepDone('orders') && testOk },
  ];
  return (
    <Section title="What's connected" aside={testOk ? <span className="text-xs text-emerald-700">Test order passed {c?.testOrder?.at ? fmtDate(c.testOrder.at) : ''}</span> : undefined}>
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3 py-2.5 text-sm">
            {r.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" />}
            <span className="w-44 shrink-0 font-medium text-slate-800">{r.label}</span>
            <Tech className="w-52 shrink-0">{r.job}</Tech>
            <span className={clsx('min-w-0 truncate', r.ok ? 'text-slate-600' : 'text-slate-400')}>{r.how}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ProductsSection({ s }: { s: Supplier }) {
  if (!s.products.length && !s.seedSummary) return null;
  const st = productStats(s.products);
  const line = s.seedSummary
    ? `${s.seedSummary.products} products`
    : [`${st.total} products`, `${st.listed} listed`, st.madeToOrder && `${st.madeToOrder} made to order`, st.bundles && `${st.bundles} bundles`, st.excluded && `${st.excluded} left out`].filter(Boolean).join(' · ');
  const preview = pickPreview(s.products);
  return (
    <Section title="How products will look on Coastline" aside={<span className="text-sm text-slate-500">{line}</span>}>
      {preview.length ? (
        <div className="grid gap-3 md:grid-cols-3">
          {preview.map((p) => <ProductPreviewCard key={p.sku} p={p} compact />)}
        </div>
      ) : <p className="text-sm text-slate-500">No sample products yet.</p>}
      {s.products.some((p) => p.excluded) && (
        <p className="mt-3 text-xs text-slate-500">
          Left out: {Object.entries(s.products.filter((p) => p.excluded).reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.excluded!.reason]: (acc[p.excluded!.reason] ?? 0) + 1 }), {}))
            .map(([r, n]) => `${n} · ${r.toLowerCase()}`).join(', ')}
        </p>
      )}
      {(s.requirements.customFields?.length ?? 0) > 0 && (
        <dl className="mt-3 space-y-1.5 text-sm">
          {s.requirements.customFields!.map((f) => <Row key={f} label={f}>{describeExtra(s.extraInfo?.[f])}</Row>)}
        </dl>
      )}
    </Section>
  );
}

function ShippingSection({ s }: { s: Supplier }) {
  if (!s.shipping && !s.policies) return null;
  const rules = [
    s.policies?.minPrice === 'msrp' && (s.mapping.some((x) => x.target === 'map') ? 'MAP from their file' : 'MAP = suggested retail'),
    s.policies?.blockedMarketplaces.length && `Not on ${s.policies.blockedMarketplaces.join(', ')}`,
    s.policies?.otherRule,
  ].filter(Boolean).join(' · ') || 'No selling rules';
  return (
    <Section title="Shipping & rules">
      <dl className="space-y-1.5 text-sm">
        {s.shipping && <Row label="Shipping">{s.shipping.carriers.join(', ')} · ships {s.shipping.shipDays.join(', ')} · {s.shipping.handlingDays}-day handling</Row>}
        {s.shipping?.separateSkus.length ? <Row label="Own box">{s.shipping.separateSkus.join(', ')}</Row> : null}
        <Row label="Selling rules">{rules}</Row>
        {s.policies?.rawNote && <Row label="Their words">"{s.policies.rawNote}"</Row>}
        {s.business && businessItemsOf(s.requirements).length > 0 && (
          <Row label="Business">{[
            businessItemsOf(s.requirements).includes('terms') && s.business.paymentTerms?.toUpperCase().replace('NET', 'Net ').replace('PREPAID', 'Prepaid'),
            businessItemsOf(s.requirements).includes('w9') && (s.business.w9Uploaded ? 'W-9 on file' : 'W-9 missing'),
            businessItemsOf(s.requirements).includes('returns') && (s.business.returnsPolicy ? 'returns policy added' : 'no returns policy'),
          ].filter(Boolean).join(' · ') || '–'}</Row>
        )}
      </dl>
    </Section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-slate-500">{label}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}

function Warnings({ s }: { s: Supplier }) {
  const open = [
    ...s.issues.filter((i) => i.severity === 'warning' && !isResolved(i)).map((i) => i.title),
    ...(s.issues.length ? [] : s.seedSummary?.warnings ?? []),
  ];
  const blocking = s.issues.filter((i) => i.severity === 'blocking' && !isResolved(i)).length;
  if (!open.length && !blocking) return null;
  return (
    <Section title="Open warnings" aside={<span className="text-xs text-slate-500">They don't stop going live</span>}>
      {blocking > 0 && <Callout tone="error" className="mb-3" title={`${blocking} blocking issue${blocking > 1 ? 's' : ''} still open on their side`} />}
      <ul className="space-y-1.5 text-sm">
        {open.map((w) => (
          <li key={w} className="flex items-start gap-2 text-slate-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> {w}</li>
        ))}
      </ul>
    </Section>
  );
}

function RequestChanges({ s, onClose }: { s: Supplier; onClose: () => void }) {
  const { dispatch, flush } = useStore();
  const [sending, setSending] = useState(false);
  const toast = useToast();
  // fixes outside the setup (a Shopify store, an API integration) reopen nothing: the steps that only read them
  // ("Check your products", "Set up the API") aren't offered, the fix is asked by email instead
  const method = s.connection?.method;
  const outsideFix = method ? OUTSIDE_FIX[method] : undefined;
  const steps = visibleSteps(s).filter((x) => !['welcome', 'method', 'review'].includes(x.id)
    && !(method === 'shopify' && x.id === 'skuCheck') && !(method === 'api' && x.id === 'connect'));
  const [picked, setPicked] = useState<StepId[]>([]);
  const [outside, setOutside] = useState(false);
  const [msg, setMsg] = useState('');
  const title = (id: StepId) => stepMeta(id, s.connection?.method).title;
  // keep the setup's order, whatever order they were ticked in
  const chosen = steps.map((x) => x.id).filter((id) => picked.includes(id));
  const owners = [...new Map(chosen.map((id) => s.steps.find((x) => x.id === id)?.owner ?? s.primary).map((p) => [p.email, p])).values()];
  const names = owners.map((p) => p.name.split(' ')[0]!);
  const toWho = names.length ? names.join(' and ') : s.primary.name.split(' ')[0]!;
  const outsideOnly = outside && !chosen.length;
  const ready = (chosen.length > 0 || outside) && !!msg.trim();
  const toggle = (id: StepId, on: boolean) => setPicked((xs) => (on ? [...xs, id] : xs.filter((x) => x !== id)));
  const send = async () => {
    if (sending || !ready) return;
    setSending(true);
    dispatch({ type: 'REQUEST_CHANGES', id: s.id, stepIds: chosen, message: msg.trim(), outside: outside });
    try {
      await flush(); // the server reads the request from the database
    } catch {
      setSending(false);
      toast("We couldn't save the request. Check your connection and try again.", 'info');
      return;
    }
    const r = await emailNotify(s.inviteToken, outsideOnly ? 'outside_fix' : 'changes');
    setSending(false);
    if (outsideOnly) {
      toast(`${notifyToast(r, toWho, 'Fix request')} Nothing reopened.`, r.sent ? undefined : 'info');
      onClose();
      return;
    }
    const reopens = chosen.length === 1 ? `Only "${title(chosen[0]!)}" reopens.` : `Only those ${chosen.length} steps reopen.`;
    toast(`${notifyToast({ ...r, to: owners.length === 1 ? r.to : undefined }, toWho, 'Change request')} ${reopens}`, r.sent ? undefined : 'info');
    onClose();
  };
  return (
    <Modal
      open onClose={onClose} title="Request changes" width={540}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={send} loading={sending} disabled={!ready}>Send to {toWho}</Button></>}
    >
      <div className="space-y-4">
        <div>
          {outsideFix && (
            <label className={clsx('mb-4 flex cursor-pointer gap-3 rounded-lg border p-3', outside ? 'border-brand-600 bg-brand-50' : 'border-slate-200')}>
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={outside} onChange={(e) => setOutside(e.target.checked)} />
              <span>
                <span className="block text-sm font-medium text-slate-800">{outsideFix.option}</span>
                <span className="block text-xs text-slate-500">{outsideFix.caption}</span>
              </span>
            </label>
          )}
          {steps.length > 0 && (<>
            <p className="text-sm font-medium text-slate-700">{outsideFix ? 'Steps in the setup' : 'Which steps?'}</p>
            <p className="mb-2 text-xs text-slate-500">Only the steps you tick reopen. Everything else stays done.</p>
            <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
              {steps.map((x) => (
                <Checkbox key={x.id} checked={picked.includes(x.id)} onChange={(v) => toggle(x.id, v)} label={<span className="text-sm text-slate-800">{title(x.id)}</span>} />
              ))}
            </div>
          </>)}
        </div>
        <Field label="What should change?">
          <Textarea rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. We need orders shipped within 2 business days. Can you check your handling time?" />
        </Field>
        <p className="text-xs text-slate-500">
          {outsideOnly
            ? <>{s.primary.name} gets one email with your note and no link: nothing to reopen. The setup stays with you; approve once it has synced.</>
            : chosen.length
            ? <>{owners.map((p) => p.name).join(' and ')} {owners.length > 1 ? 'get' : 'gets'} one email with your note on top and a button that opens {chosen.length === 1 ? 'this step' : 'the first of these steps'}.</>
            : outsideFix ? (steps.length ? `Tick "${outsideFix.option}", a step, or both.` : `Tick "${outsideFix.option}".`) : 'Tick at least one step.'}
        </p>
      </div>
    </Modal>
  );
}

function declineMessage(s: Supplier) {
  const first = s.primary.name.trim().split(' ')[0] || 'there';
  return `Hi ${first},

Thank you for the time you put into the Coastline Living supplier setup. We've decided not to move forward with ${s.name} for now, so I've closed the setup link.

If anything changes on our side, I'll reach out.

Dana Ruiz, Coastline Living`;
}

function DeclineModal({ s, onClose }: { s: Supplier; onClose: () => void }) {
  const { dispatch, flush } = useStore();
  const toast = useToast();
  const [msg, setMsg] = useState(() => declineMessage(s));
  const [tell, setTell] = useState(true);
  const [sending, setSending] = useState(false);
  const first = s.primary.name.split(' ')[0]!;
  const send = async () => {
    if (sending) return;
    setSending(true);
    dispatch({ type: 'DECLINE', id: s.id, message: msg.trim() });
    if (!tell) {
      setSending(false);
      toast(`${s.name} declined. Their setup link is closed.`);
      onClose();
      return;
    }
    try {
      await flush();
    } catch {
      setSending(false);
      toast("We couldn't save this. Check your connection and try again.", 'info');
      return;
    }
    const r = await emailNotify(s.inviteToken, 'decline');
    setSending(false);
    toast(`${s.name} declined. ${notifyToast(r, first, 'Message')}`, r.sent ? undefined : 'info');
    onClose();
  };
  return (
    <Modal
      open onClose={onClose} title={`Decline ${s.name}?`} width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={send} loading={sending} disabled={tell && !msg.trim()}>Decline supplier</Button></>}
    >
      <div className="space-y-4 text-sm">
        <p className="text-slate-600">
          Their setup link stops working and they get no more nudges. Nothing is deleted: you can reopen the setup from this page later.
        </p>
        <Checkbox checked={tell} onChange={setTell} label={<span>Email {first} ({s.primary.email})</span>} />
        {tell && (
          <Field label="Message">
            <Textarea rows={9} value={msg} onChange={(e) => setMsg(e.target.value)} />
          </Field>
        )}
      </div>
    </Modal>
  );
}
