import clsx from 'clsx';
import { CheckCircle2, ClipboardCheck, Lock, Mail, MailWarning, Package, Plug, Ruler, Send, Sparkles, Truck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  Button, CopyField, Drawer, Field, Input, Modal, SecurityNote, Select, Tabs, Textarea, Toggle, useToast,
} from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { FIELD } from '../../data/flxFields';
import { DANA, DEFAULT_REQUIREMENTS } from '../../store/seed';
import type { FlxField, Persona, Requirements } from '../../store/types';
import { useStore } from '../../store/useStore';

const FIELD_CHOICES: FlxField[] = ['sku', 'title', 'cost', 'quantity', 'msrp', 'map', 'upc', 'brand', 'weight', 'image'];
/** Always required: without these Coastline can't list or order a product. */
const LOCKED: FlxField[] = ['sku', 'title', 'cost', 'quantity'];

const PLAIN: Partial<Record<FlxField, string>> = {
  sku: 'SKU', title: 'name', cost: 'wholesale cost', quantity: 'stock', msrp: 'retail price', map: 'MAP',
  upc: 'UPC', brand: 'brand', weight: 'weight', image: 'image',
};

const FREQ_LABEL = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' } as const;

const PERSONAS: { value: Persona; label: string; handy: string }[] = [
  { value: 'small_brand', label: 'Small brand (spreadsheets, maybe Shopify)', handy: 'Your Shopify login (if you use Shopify) and your wholesale price list.' },
  { value: 'mid_distributor', label: 'Distributor with an IT person (files, FTP or API)', handy: 'Your product file or server details. You can send any step to your IT person.' },
  { value: 'large_distributor', label: 'Large distributor (EDI team)', handy: 'Your EDI contact. We give them exact specs and a test file check.' },
];

const TEMPLATE_NOTE = "We'd love to carry your products. This short setup replaces our usual email back-and-forth: once it's done, stock, orders and tracking flow on their own.";

interface Draft {
  company: string; contactName: string; email: string; persona?: Persona;
  requirements: Requirements; note: string;
}
const EMPTY: Draft = { company: '', contactName: '', email: '', persona: undefined, requirements: DEFAULT_REQUIREMENTS, note: '' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SendResult { sent: boolean; reason?: 'email_not_configured' | 'send_failed' | 'error'; to: string; link: string; first: string; company: string }

/** Ask the server to email the supplier their link. Never throws: falls back to showing the link. */
async function emailInvite(token: string): Promise<Omit<SendResult, 'first' | 'company'> & { error?: string }> {
  const link = `${window.location.origin}/invite/${token}`;
  try {
    const { data } = await supabase.auth.getSession();
    const r = await fetch('/api/invite', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify({ token }),
    });
    const body = (await r.json().catch(() => ({}))) as { sent?: boolean; reason?: SendResult['reason']; to?: string; link?: string; error?: string };
    return { sent: !!body.sent, reason: body.sent ? undefined : body.reason ?? 'error', to: body.to ?? '', link: body.link ?? link, error: body.error };
  } catch {
    return { sent: false, reason: 'error', to: '', link };
  }
}

export function InviteDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch, flush } = useStore();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult>();
  const toast = useToast();
  const [d, setD] = useState<Draft>(EMPTY);
  const [tab, setTab] = useState<'email' | 'welcome'>('email');
  const [touched, setTouched] = useState(false);

  const req = d.requirements;
  const setReq = (patch: Partial<Requirements>) => setD((x) => ({ ...x, requirements: { ...x.requirements, ...patch } }));
  const emailOk = EMAIL_RE.test(d.email.trim());
  const valid = d.company.trim() && d.contactName.trim() && emailOk;

  const close = () => { setD(EMPTY); setTouched(false); setTab('email'); onClose(); };
  const send = async () => {
    setTouched(true);
    if (!valid || sending) return;
    setSending(true);
    const token = crypto.randomUUID();
    const company = d.company.trim();
    const first = d.contactName.trim().split(' ')[0]!;
    dispatch({ type: 'SEND_INVITE', draft: { ...d, token, company, contactName: d.contactName.trim(), email: d.email.trim(), note: d.note.trim() || TEMPLATE_NOTE } });
    try {
      await flush(); // the server reads the supplier from the database
    } catch {
      setSending(false);
      toast("We couldn't save the invite. Check your connection and try again.", 'info');
      return;
    }
    const r = await emailInvite(token);
    const id = (await supabase.from('suppliers').select('id').eq('invite_token', token).maybeSingle()).data?.id as string | undefined;
    if (id) {
      dispatch({
        type: 'UPDATE_SUPPLIER', id, patch: {}, activity: false,
        event: { who: 'System', text: r.sent ? `Invite emailed to ${r.to}` : 'Invite created (link shared by hand, email not sent)' },
      });
    }
    setSending(false);
    close();
    setResult({ ...r, to: r.to || d.email.trim(), first, company });
  };
  const useTemplate = () => setD((x) => ({ ...x, requirements: DEFAULT_REQUIREMENTS, note: TEMPLATE_NOTE }));
  const toggleField = (f: FlxField) => {
    if (LOCKED.includes(f)) return;
    setReq({ requiredFields: req.requiredFields.includes(f) ? req.requiredFields.filter((x) => x !== f) : [...req.requiredFields, f] });
  };

  return (
    <>
    <SentModal result={result} onClose={() => setResult(undefined)} />
    <Drawer
      open={open} onClose={close} width={1080}
      title="Invite a supplier"
      footer={
        <>
          {touched && !valid && <span className="mr-auto self-center text-sm text-red-600">Add the company, a contact name and a valid email.</span>}
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button onClick={send} loading={sending}>{!sending && <Send className="h-4 w-4" />} Send invite</Button>
        </>
      }
    >
      <div className="grid min-h-full grid-cols-[1fr_440px]">
        {/* form */}
        <div className="space-y-7 border-r border-slate-200 p-6">
          <Section title="Who are you inviting?">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Supplier company" className="col-span-2" error={touched && !d.company.trim() ? 'Required' : undefined}>
                <Input value={d.company} onChange={(e) => setD({ ...d, company: e.target.value })} placeholder="e.g. Driftwood Home Goods" invalid={touched && !d.company.trim()} />
              </Field>
              <Field label="Contact name" error={touched && !d.contactName.trim() ? 'Required' : undefined}>
                <Input value={d.contactName} onChange={(e) => setD({ ...d, contactName: e.target.value })} placeholder="e.g. Sam Rivera" invalid={touched && !d.contactName.trim()} />
              </Field>
              <Field label="Email" error={touched && !emailOk ? 'Enter a valid email' : undefined}>
                <Input type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} placeholder="sam@driftwood-example.com" invalid={touched && !emailOk} />
              </Field>
              <Field label="What kind of supplier? (optional)" hint="Only changes the tips we show them." className="col-span-2">
                <Select value={d.persona ?? ''} onChange={(e) => setD({ ...d, persona: (e.target.value || undefined) as Persona | undefined })}>
                  <option value="">Not sure</option>
                  {PERSONAS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </Select>
              </Field>
            </div>
          </Section>

          <Section
            title="What Coastline needs"
            hint="The setup checks these for you, so the supplier gets answers without waiting on you."
            action={<Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={useTemplate}><Sparkles className="h-3.5 w-3.5" /> Use my usual template</Button>}
          >
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Required product info</p>
              <div className="flex flex-wrap gap-2">
                {FIELD_CHOICES.map((f) => {
                  const on = req.requiredFields.includes(f);
                  const locked = LOCKED.includes(f);
                  return (
                    <button key={f} type="button" onClick={() => toggleField(f)} disabled={locked}
                      title={locked ? 'Always required' : FIELD[f].help}
                      className={clsx('inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm',
                        on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50',
                        locked && 'cursor-default')}>
                      {locked && <Lock className="h-3 w-3" />}{FIELD[f].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Stock updates at least">
                <Select value={req.minUpdateFrequency} onChange={(e) => setReq({ minUpdateFrequency: e.target.value as Requirements['minUpdateFrequency'] })}>
                  <option value="hourly">Every hour</option>
                  <option value="every4h">Every 4 hours</option>
                  <option value="daily">Once a day</option>
                </Select>
              </Field>
              <Field label="Ships within (handling time)">
                <Select value={req.maxHandlingDays} onChange={(e) => setReq({ maxHandlingDays: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} business day{n > 1 ? 's' : ''}</option>)}
                </Select>
              </Field>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 p-4">
              <Toggle checked={req.trackingRequired} onChange={(v) => setReq({ trackingRequired: v })} label="Tracking number required on every order" />
              <Toggle checked={req.mapPolicyRequired} onChange={(v) => setReq({ mapPolicyRequired: v })} label={<>Ask for selling rules <span className="text-slate-400">(MAP, marketplaces)</span></>} />
              <div className="flex flex-wrap items-center gap-3">
                <Toggle checked={req.madeToOrder.allowed} onChange={(v) => setReq({ madeToOrder: { ...req.madeToOrder, allowed: v } })} label="Made-to-order products allowed" />
                {req.madeToOrder.allowed && (
                  <span className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-600">
                    up to
                    <input type="number" min={1} max={30} value={req.madeToOrder.maxLeadDays} aria-label="Maximum lead days"
                      onChange={(e) => setReq({ madeToOrder: { ...req.madeToOrder, maxLeadDays: Math.max(1, Math.min(30, Number(e.target.value) || 1)) } })}
                      className="h-8 w-14 rounded-md border border-slate-300 bg-white px-1.5 text-center text-sm focus:border-brand-600 focus:outline-none" />
                    days lead time
                  </span>
                )}
              </div>
              <Toggle checked={req.businessDocs} onChange={(v) => setReq({ businessDocs: v })} label={<>Business documents <span className="text-slate-400">(payment terms, W-9, returns policy)</span></>} />
            </div>
          </Section>

          <Section title="Personal note">
            <Textarea rows={3} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder={TEMPLATE_NOTE} />
            <p className="text-xs text-slate-500">Leave it empty to use the text shown in grey.</p>
          </Section>

          <SecurityNote why="A guessable or shared link could let someone else connect a store or see your requirements. Each link is tied to one supplier and stops working after 14 days; you can resend it any time.">
            The invite link is unique to this supplier and expires in 14 days.
          </SecurityNote>
        </div>

        {/* live preview */}
        <div className="bg-slate-50 p-6">
          <div className="sticky top-0 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">What they receive</p>
              <Tabs value={tab} onChange={setTab} tabs={[{ value: 'email', label: 'Email' }, { value: 'welcome', label: 'Welcome page' }]} />
            </div>
            {tab === 'email' ? <EmailPreview d={d} /> : <WelcomePreview d={d} />}
          </div>
        </div>
      </div>
    </Drawer>
    </>
  );
}

function SentModal({ result: r, onClose }: { result?: SendResult; onClose: () => void }) {
  if (!r) return null;
  return (
    <Modal
      open onClose={onClose} width={540}
      title={r.sent ? `Invite sent to ${r.first}` : 'Invite created, but the email did not go out'}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="space-y-4 text-sm text-slate-600">
        {r.sent ? (
          <p className="flex gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <span>We emailed <b className="text-slate-800">{r.to}</b> a private link to {r.company}'s setup. You'll see their progress on the board as they go.</span>
          </p>
        ) : (
          <p className="flex gap-2.5">
            <MailWarning className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <span>
              {r.reason === 'email_not_configured'
                ? 'Email sending is not set up on this demo yet.'
                : "The email service didn't accept the message."}{' '}
              {r.company} is on the board; send {r.first} this link yourself.
            </span>
          </p>
        )}
        <CopyField label={`${r.company}'s setup link`} value={r.link} />
        <p className="text-xs text-slate-500">The link opens {r.company}'s setup directly, with no account needed. Keep it private: anyone with it can fill in their setup.</p>
      </div>
    </Modal>
  );
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          {hint && <p className="text-sm text-slate-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Plain-language list of what Coastline asks for, shared by both previews. */
function needs(r: Requirements): string[] {
  return [
    `Your products with ${r.requiredFields.map((f) => PLAIN[f] ?? FIELD[f].label).join(', ')}`,
    `Stock updated at least ${FREQ_LABEL[r.minUpdateFrequency]}`,
    `Orders shipped within ${r.maxHandlingDays} business day${r.maxHandlingDays > 1 ? 's' : ''}${r.trackingRequired ? ', with tracking' : ''}`,
    r.madeToOrder.allowed && `Made-to-order items are fine (up to ${r.madeToOrder.maxLeadDays} days)`,
    r.mapPolicyRequired && 'Any rules on where or how low your products can be sold',
    r.businessDocs && 'Payment terms, a W-9 and your returns policy',
  ].filter(Boolean) as string[];
}

function EmailPreview({ d }: { d: Draft }) {
  const first = d.contactName.trim().split(' ')[0] || 'there';
  const company = d.company.trim() || 'your company';
  const handy = PERSONAS.find((p) => p.value === d.persona)?.handy;
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
      <div className="space-y-1 border-b border-slate-100 px-4 py-3 text-xs text-slate-500">
        <p><span className="inline-block w-14">From</span><span className="text-slate-700">{DANA.name} at Coastline Living</span></p>
        <p><span className="inline-block w-14">To</span><span className="text-slate-700">{d.email.trim() || 'contact@supplier.com'}</span></p>
        <p><span className="inline-block w-14">Subject</span><span className="font-medium text-slate-800">Let's connect {company} to Coastline Living</span></p>
      </div>
      <div className="space-y-3 px-4 py-4 text-slate-700">
        <p>Hi {first},</p>
        <p className="whitespace-pre-line">{d.note.trim() || TEMPLATE_NOTE}</p>
        <div>
          <p className="font-medium text-slate-900">What we'll ask for</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-600">
            {needs(d.requirements).map((n) => <li key={n}>{n}</li>)}
          </ul>
        </div>
        {handy && <p className="text-slate-600"><span className="font-medium text-slate-900">Have handy:</span> {handy}</p>}
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 font-medium text-white">Start your setup</span>
        <p className="text-xs text-slate-500">About 15 minutes. You can stop and come back; we save as you go. No passwords by email, ever.</p>
        <p>Thanks!<br />{DANA.name}, {DANA.title}</p>
      </div>
      <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">Coastline Living Supplier Setup · Powered by Flxpoint</p>
    </div>
  );
}

const GROUPS = [
  { icon: Plug, title: 'Connect' }, { icon: Package, title: 'Products & prices' },
  { icon: Truck, title: 'Orders & tracking' }, { icon: Ruler, title: 'Shipping & rules' }, { icon: ClipboardCheck, title: 'Review' },
];

function WelcomePreview({ d }: { d: Draft }) {
  const first = d.contactName.trim().split(' ')[0] || 'there';
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <span className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-600 text-white"><Mail className="h-3.5 w-3.5" /></span>
          Coastline Living <span className="font-normal text-slate-400">Supplier Setup</span>
        </span>
        <span className="text-[11px] text-slate-400">Powered by Flxpoint</span>
      </div>
      <div className="space-y-3 px-4 py-4">
        <p className="text-base font-semibold text-slate-900">Hi {first}, Coastline Living wants to sell your products.</p>
        <p className="rounded-lg bg-slate-50 p-3 italic text-slate-600">"{d.note.trim() || TEMPLATE_NOTE}"</p>
        <ol className="grid grid-cols-2 gap-2">
          {GROUPS.map(({ icon: Icon, title }, i) => (
            <li key={title} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-slate-700">
              <Icon className="h-3.5 w-3.5 text-brand-700" /> {i + 1}. {title}
            </li>
          ))}
        </ol>
        <div className="rounded-lg border border-slate-200 p-3">
          <p className="mb-1 font-medium text-slate-900">Coastline's requirements, checked as you go</p>
          <ul className="list-disc space-y-0.5 pl-5 text-slate-600">
            {needs(d.requirements).map((n) => <li key={n}>{n}</li>)}
          </ul>
        </div>
        <p className="text-xs text-slate-500">About 15 minutes · You can leave and come back</p>
      </div>
    </div>
  );
}
