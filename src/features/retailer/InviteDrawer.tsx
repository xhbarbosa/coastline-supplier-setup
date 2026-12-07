import clsx from 'clsx';
import { Check, CheckCircle2, Lock, MailWarning, Plus, Send, Sparkles, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  Button, Checkbox, CopyField, Drawer, Field, Input, Modal, SecurityNote, Textarea, Toggle, Tooltip, useToast,
} from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { FIELD } from '../../data/flxFields';
import { DANA, DEFAULT_REQUIREMENTS } from '../../store/seed';
import type { FlxField, Requirements } from '../../store/types';
import { useStore } from '../../store/useStore';
import { BUSINESS_ITEMS, businessItemsOf } from '../../store/steps';

const FIELD_CHOICES: FlxField[] = ['sku', 'title', 'cost', 'quantity', 'msrp', 'map', 'upc', 'brand', 'weight', 'image'];
/** Always required: without these Coastline can't list or order a product. */
const LOCKED: FlxField[] = ['sku', 'title', 'cost', 'quantity'];

const PLAIN: Partial<Record<FlxField, string>> = {
  sku: 'SKU', title: 'name', cost: 'wholesale cost', quantity: 'stock', msrp: 'retail price', map: 'MAP',
  upc: 'UPC', brand: 'brand', weight: 'weight', image: 'image',
};


const TEMPLATE_NOTE = "We'd love to carry your products. Once this setup is done, your stock, orders and tracking connect to Coastline on their own.";

interface Draft {
  company: string; contactName: string; email: string;
  requirements: Requirements; note: string;
}
const EMPTY: Draft = { company: '', contactName: '', email: '', requirements: DEFAULT_REQUIREMENTS, note: '' };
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
  const [touched, setTouched] = useState(false);
  const [adding, setAdding] = useState<string>();

  const req = d.requirements;
  const setReq = (patch: Partial<Requirements>) => setD((x) => ({ ...x, requirements: { ...x.requirements, ...patch } }));
  const emailOk = EMAIL_RE.test(d.email.trim());
  const valid = d.company.trim() && d.contactName.trim() && emailOk;

  const close = () => { setD(EMPTY); setTouched(false); setAdding(undefined); onClose(); };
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
  const custom = req.customFields ?? [];
  const addCustom = () => {
    const name = (adding ?? '').trim().replace(/\s+/g, ' ');
    const taken = [...custom, ...FIELD_CHOICES.map((f) => FIELD[f].label)].some((x) => x.toLowerCase() === name.toLowerCase());
    if (name && !taken) setReq({ customFields: [...custom, name] });
    setAdding(undefined);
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
            </div>
          </Section>

          <Section
            title="What Coastline needs"
            hint="The setup checks these for you, so the supplier gets answers without waiting on you."
            action={
              <Tooltip text="Fills in your usual requirements and note. You can change this template in Settings.">
                <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={useTemplate}><Sparkles className="h-3.5 w-3.5" /> Use my usual template</Button>
              </Tooltip>
            }
          >
            <div>
              <p className="text-sm font-medium text-slate-700">Required product info</p>
              <p className="mb-2 text-xs text-slate-500">The setup won't let them finish without these.</p>
              <div className="flex flex-col items-start gap-0.5">
                {FIELD_CHOICES.map((f) => {
                  const on = req.requiredFields.includes(f);
                  const locked = LOCKED.includes(f);
                  return (
                    <button key={f} type="button" onClick={() => toggleField(f)} disabled={locked} aria-pressed={on}
                      title={locked ? 'Always required: without it Coastline cannot list or order the product' : FIELD[f].help}
                      className={clsx('inline-flex items-center gap-2.5 py-1 text-left text-sm', on ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900', locked && 'cursor-default')}>
                      <Box on={on} muted={locked} />
                      {FIELD[f].label}
                      {locked && <span className="text-xs text-slate-400">Always required</span>}
                    </button>
                  );
                })}
                {custom.map((name) => (
                  <span key={name} className="inline-flex items-center gap-2.5 py-1 text-sm text-slate-900">
                    <Box on /> {name}
                    <span className="text-xs text-slate-400">Added by you</span>
                    <button type="button" aria-label={`Remove ${name}`} onClick={() => setReq({ customFields: custom.filter((x) => x !== name) })}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>
                  </span>
                ))}
                {adding === undefined ? (
                  <button type="button" onClick={() => setAdding('')}
                    className="mt-1 inline-flex items-center gap-1.5 py-1 text-sm font-medium text-brand-600 hover:text-brand-700">
                    <Plus className="h-3.5 w-3.5" /> Add other info
                  </button>
                ) : (
                  <span className="flex items-center gap-2">
                    <Input autoFocus value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="e.g. Country of origin" className="h-8 w-56"
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } if (e.key === 'Escape') setAdding(undefined); }} />
                    <Button size="sm" onClick={addCustom} disabled={!adding.trim()}>Add</Button>
                    <Button size="sm" variant="ghost" onClick={() => setAdding(undefined)}>Cancel</Button>
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 p-4">
              <Toggle checked={req.trackingRequired} onChange={(v) => setReq({ trackingRequired: v })} label="Tracking number required on every order" />
              <Toggle checked={req.mapPolicyRequired} onChange={(v) => setReq({ mapPolicyRequired: v })} label={<>Ask for selling rules <span className="text-slate-400">(MAP, marketplaces)</span></>} />
              <div className="flex flex-wrap items-center gap-3">
                <Toggle checked={req.madeToOrder.allowed} onChange={(v) => setReq({ madeToOrder: { ...req.madeToOrder, allowed: v } })}
                  label={<>Accept made-to-order products <span className="text-slate-400">(made only after an order comes in, so their stock shows 0)</span></>} />
                {req.madeToOrder.allowed && (
                  <span className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-600">
                    up to
                    <input type="number" min={1} max={30} value={req.madeToOrder.maxLeadDays} aria-label="Maximum lead days"
                      onChange={(e) => setReq({ madeToOrder: { ...req.madeToOrder, maxLeadDays: Math.max(1, Math.min(30, Number(e.target.value) || 1)) } })}
                      className="h-8 w-14 rounded-md border border-slate-300 bg-white px-1.5 text-center text-sm focus:border-brand-600 focus:outline-none" />
                    days to make and ship
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Toggle checked={req.businessDocs} onChange={(v) => setReq({ businessDocs: v, businessItems: v ? businessItemsOf({ ...req, businessDocs: true }) : req.businessItems })}
                  label={<>Business documents {!req.businessDocs && <span className="text-slate-400">(payment terms, W-9, returns policy)</span>}</>} />
                {req.businessDocs && BUSINESS_ITEMS.map((b) => {
                  const items = businessItemsOf(req);
                  return (
                    <Checkbox key={b.id} label={b.label} checked={items.includes(b.id)}
                      onChange={(c) => {
                        const next = c ? [...items, b.id] : items.filter((x) => x !== b.id);
                        setReq({ businessItems: next, businessDocs: next.length > 0 });
                      }} />
                  );
                })}
              </div>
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
              <p className="text-sm font-medium text-slate-500">The email they get</p>
            </div>
            <EmailPreview d={d} />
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
    `Your products with ${[...r.requiredFields.map((f) => PLAIN[f] ?? FIELD[f].label), ...(r.customFields ?? []).map((c) => c.toLowerCase())].join(', ')}`,
    'How you want to receive orders and send tracking back',
    r.trackingRequired && 'A tracking number for every order',
    r.madeToOrder.allowed && `Made-to-order items are fine (up to ${r.madeToOrder.maxLeadDays} days to make and ship)`,
    r.mapPolicyRequired && 'Any rules on where or how low your products can be sold',
    businessItemsOf(r).length > 0 && sentence(BUSINESS_ITEMS.filter((b) => businessItemsOf(r).includes(b.id)).map((b) => b.plain)),
  ].filter(Boolean) as string[];
}

function EmailPreview({ d }: { d: Draft }) {
  const first = d.contactName.trim().split(' ')[0] || 'there';
  const company = d.company.trim() || 'your company';
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white text-sm">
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
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A4C] px-4 py-2 font-medium text-white">Start your setup</span>
        <p className="text-xs text-slate-500">You can stop and come back; we save as you go. No passwords by email, ever.</p>
        <p>Thanks!<br />{DANA.name}, {DANA.title}</p>
      </div>
      <p className="border-t border-slate-100 px-4 py-2 text-[0.7857rem] text-slate-400">Coastline Living Supplier Setup · Powered by Flxpoint</p>
    </div>
  );
}

/** "a", "a and b", "a, b and c", first letter capitalized */
function sentence(xs: string[]): string {
  const t = xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** A checkbox look for the field list (the row itself is the button). */
function Box({ on, muted }: { on?: boolean; muted?: boolean }) {
  return (
    <span className={clsx('flex h-4 w-4 shrink-0 items-center justify-center rounded-[0.2rem] border',
      on ? (muted ? 'border-slate-400 bg-slate-400 text-white' : 'border-brand-600 bg-brand-600 text-white') : 'border-slate-400 bg-white')}>
      {on && <Check className="h-3 w-3" strokeWidth={3} />}
    </span>
  );
}
