import { useEffect, useState } from 'react';
import { ArrowRight, Plus, X } from 'lucide-react';
import { Button, Field, Input, Modal, Textarea, useToast } from '../../components/ui';
import { nudgeMessage } from '../../lib/nudges';
import { emailNotify, notifyToast } from '../../lib/notify';
import { ballWith } from '../../store/selectors';
import type { Person, Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** one email goes to at most this many people */
const MAX_RECIPIENTS = 5;

interface Row { name: string; email: string }

/** people on the supplier's side Coastline already knows, to add in one click */
function knownPeople(s: Supplier): Person[] {
  const all: Person[] = [s.primary, ...s.teammates, ...Object.values(s.contacts), ...s.steps.map((x) => x.owner)]
    .filter((p): p is NonNullable<typeof p> => !!p && (!('kind' in p) || p.kind !== 'retailer'));
  const seen = new Set<string>();
  return all.filter((p) => {
    const k = p.email.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  }).map((p) => ({ name: p.name, email: p.email }));
}

const firstName = (r: Row) => r.name.trim().split(' ')[0] || '';
function greeting(rows: Row[]) {
  const names = rows.map(firstName).filter(Boolean);
  if (!names.length) return 'Hi there,';
  return `Hi ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`},`;
}

export function NudgeModal({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const { dispatch, flush } = useStore();
  const toast = useToast();
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const msg = supplier ? nudgeMessage(supplier) : null;
  const to = supplier ? ballWith(supplier) : null;

  useEffect(() => {
    if (!msg || !to) return;
    setBody(msg.body);
    setSubject(msg.subject);
    setRows([{ name: to.name, email: to.email }]);
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplier?.id]);

  if (!supplier || !msg || !to) return null;

  // keep "Hi Zed," in step with the people it goes to, as long as Dana hasn't rewritten that line
  const setPeople = (next: Row[]) => {
    const [line, ...rest] = body.split('\n');
    if (line !== undefined && line === greeting(rows)) setBody([greeting(next), ...rest].join('\n'));
    setRows(next);
  };
  const update = (i: number, patch: Partial<Row>) => setPeople(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => setPeople(rows.filter((_, j) => j !== i));
  const add = (p: Row) => setPeople([...rows, p]);

  const chosen = rows.filter((r) => r.email.trim() || r.name.trim());
  const bad = chosen.filter((r) => !EMAIL_RE.test(r.email.trim()));
  const inList = new Set(rows.map((r) => r.email.trim().toLowerCase()));
  const suggestions = knownPeople(supplier).filter((p) => !inList.has(p.email.trim().toLowerCase()));
  const full = rows.length >= MAX_RECIPIENTS;
  const valid = chosen.length > 0 && bad.length === 0 && body.trim() && subject.trim();

  const send = async () => {
    setTouched(true);
    if (sending || !valid) return;
    setSending(true);
    const recipients: Person[] = chosen.map((r) => ({ name: r.name.trim(), email: r.email.trim() }));
    dispatch({ type: 'NUDGE', id: supplier.id, auto: false, message: body, subject: subject.trim(), recipients });
    try {
      await flush(); // the server reads the nudge from the database
    } catch {
      setSending(false);
      toast("We couldn't save the nudge. Check your connection and try again.", 'info');
      return;
    }
    const r = await emailNotify(supplier.inviteToken, 'nudge');
    setSending(false);
    const who = recipients.length === 1 ? (firstName(recipients[0] as Row) || recipients[0]!.email) : `${recipients.length} people`;
    toast(notifyToast({ ...r, to: recipients.length === 1 ? r.to : undefined }, who, 'Nudge'), r.sent ? undefined : 'info');
    onClose();
  };

  return (
    <Modal
      open onClose={onClose} title={`Nudge ${supplier.name}`} width={600}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={send} loading={sending} disabled={touched && !valid}>Send nudge</Button></>}
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">To</p>
          <div className="space-y-2">
            {rows.map((r, i) => {
              const badEmail = touched && (r.email.trim() || r.name.trim()) && !EMAIL_RE.test(r.email.trim());
              return (
                <div key={i} className="flex items-center gap-2">
                  <div className="w-[38%] shrink-0">
                    <Input className="h-9" placeholder="Name" aria-label="Recipient name" value={r.name} onChange={(e) => update(i, { name: e.target.value })} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Input className="h-9" type="email" placeholder="name@company.com" aria-label="Recipient email" invalid={!!badEmail}
                      value={r.email} onChange={(e) => update(i, { email: e.target.value })} />
                  </div>
                  <button type="button" onClick={() => remove(i)} disabled={rows.length === 1}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:invisible" aria-label="Remove recipient">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
          {touched && chosen.length === 0 && <p className="mt-1 text-xs text-red-600">Add at least one person.</p>}
          {touched && bad.length > 0 && <p className="mt-1 text-xs text-red-600">Check the email address{bad.length > 1 ? 'es' : ''} in red.</p>}
          {!full && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {suggestions.map((p) => (
                <button key={p.email} type="button" onClick={() => add({ name: p.name, email: p.email })}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs text-slate-600 hover:border-slate-300 hover:bg-slate-50">
                  <Plus className="h-3 w-3" /> {p.name} <span className="text-slate-400">{p.email}</span>
                </button>
              ))}
              <button type="button" onClick={() => add({ name: '', email: '' })}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
                <Plus className="h-3 w-3" /> Someone else
              </button>
            </div>
          )}
          <p className="mt-1.5 text-xs text-slate-500">
            {to.name.split(' ')[0]} has the ball. Everyone gets the same email{full ? ` (up to ${MAX_RECIPIENTS} people)` : ''}.
          </p>
        </div>
        <Field label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} invalid={touched && !subject.trim()} /></Field>
        <Field label="Message"><Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <p className="text-xs text-slate-500">The email ends with a button that opens the exact step:</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white">
            {msg.cta} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </Modal>
  );
}
