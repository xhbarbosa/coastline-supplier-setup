import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button, Callout, Checkbox, CopyField, Field, Input, Modal, SecurityNote, Select, Textarea, useToast } from '../../components/ui';
import { visibleSteps } from '../../store/selectors';
import { stepMeta } from '../../store/steps';
import type { Party, StepId, Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';

/** Steps a teammate can be sent: everything but the welcome and the final submit. */
const NOT_SENDABLE: StepId[] = ['welcome', 'review'];

const newShareId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

export function HandOffModal({ open, onClose, supplier, stepId, viewer, suggested, title }: {
  open: boolean; onClose: () => void; supplier: Supplier; stepId: StepId; viewer: Party;
  /** preferred teammate (e.g. Theo for the Shopify step) */
  suggested?: string; title?: string;
}) {
  const { dispatch, flush } = useStore();
  const toast = useToast();
  const people = useMemo(() => {
    const all = [...supplier.teammates, ...Object.values(supplier.contacts).filter(Boolean) as Party[]];
    const seen = new Set<string>([viewer.email]);
    return all.filter((p) => (seen.has(p.email) ? false : (seen.add(p.email), true)));
  }, [supplier, viewer.email]);
  const method = supplier.connection?.method;
  const sendable = visibleSteps(supplier).filter((s) => !NOT_SENDABLE.includes(s.id));

  const [who, setWho] = useState<string>('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<StepId[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  /** email isn't set up (local dev): show the link to pass on by hand */
  const [manual, setManual] = useState<{ link: string; to: string }>();

  // Reset only when the modal opens. The supplier object is replaced on every
  // save/poll, so depending on `people` here wiped what the user was typing.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      const pick = people.find((p) => p.email === suggested) ?? people[0];
      setWho(pick ? pick.email : 'new');
      setName(''); setEmail(''); setNote(''); setError(undefined); setManual(undefined);
      setPicked(NOT_SENDABLE.includes(stepId) ? [] : [stepId]);
    }
    wasOpen.current = open;
  }, [open, people, suggested, stepId]);

  const target: Party | null = who === 'new'
    ? (name.trim() && /.+@.+\..+/.test(email) ? { name: name.trim(), email: email.trim(), kind: 'teammate' } : null)
    : people.find((p) => p.email === who) ?? null;

  // keep the order of the setup, whatever order they were ticked in
  const chosen = sendable.filter((s) => picked.includes(s.id));
  const minutes = Math.max(1, chosen.reduce((a, s) => a + stepMeta(s.id, method).est, 0));
  const titles = chosen.map((s) => stepMeta(s.id, method).title);

  const send = async () => {
    if (!target || !chosen.length) return;
    setBusy(true); setError(undefined);
    const shareId = newShareId();
    dispatch({ type: 'HAND_OFF', id: supplier.id, stepIds: chosen.map((s) => s.id), to: target, note: note.trim() || undefined, by: viewer.name, shareId });
    const first = target.name.split(' ')[0];
    try {
      await flush(); // the server reads who and what from the saved supplier
      const r = await fetch('/api/hand-off', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: supplier.inviteToken, shareId }),
      });
      const j = await r.json() as { sent?: boolean; reason?: string; link?: string; error?: string };
      if (j.sent) {
        toast(`Emailed ${first} at ${target.email}`);
        onClose();
      } else if (j.reason === 'email_not_configured' && j.link) {
        setManual({ link: j.link, to: first });
      } else {
        setError(j.error ?? `We couldn't email ${first}. The steps are assigned to them; try sending again, or take them back.`);
      }
    } catch {
      setError(`We couldn't email ${first}. The steps are assigned to them; try sending again, or take them back.`);
    } finally {
      setBusy(false);
    }
  };

  const firstName = target?.name.split(' ')[0] ?? 'your teammate';

  if (manual) {
    return (
      <Modal open={open} onClose={onClose} title={`Sent to ${manual.to}`} width={560}
        footer={<Button onClick={onClose}>Done</Button>}>
        <div className="space-y-4">
          <Callout tone="info" title="Email isn't set up on this copy of the app">
            Pass this link to {manual.to}. It opens only the steps you picked.
          </Callout>
          <CopyField label={`${manual.to}'s link`} value={manual.link} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open} onClose={onClose} title={title ?? 'Send to a teammate'} width={560}
      footer={<>
        {error && <span className="mr-auto text-sm text-red-600">{error}</span>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!target || !chosen.length || busy} onClick={send}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send to {firstName}
        </Button>
      </>}
    >
      <div className="space-y-4">
        <Field label="Who should do it?">
          <Select value={who} onChange={(e) => setWho(e.target.value)}>
            {people.map((p) => <option key={p.email} value={p.email}>{p.name}{p.title ? ` · ${p.title}` : ''}</option>)}
            <option value="new">Someone else…</option>
          </Select>
        </Field>
        {who === 'new' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Kim" /></Field>
            <Field label="Email"><Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alex@yourcompany.com" /></Field>
          </div>
        )}
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Which steps? <span className="font-normal text-slate-400">· they'll see only these</span></p>
          <div className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
            {sendable.map((s) => (
              <Checkbox key={s.id} checked={picked.includes(s.id)}
                onChange={(v) => setPicked((x) => (v ? [...x, s.id] : x.filter((y) => y !== s.id)))}
                label={<>{stepMeta(s.id, method).title}{s.status === 'done' && <span className="text-slate-400"> · done</span>}</>} />
            ))}
          </div>
        </div>
        <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. You have the server login, could you do this one?" /></Field>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Email preview</p>
          {chosen.length ? (<>
            <p className="text-slate-700">
              {viewer.name.split(' ')[0]} asked you to finish {chosen.length === 1 ? 'one step' : `${chosen.length} steps`} of {supplier.name.split(' ')[0]}'s Coastline Living setup. About {minutes} minutes.
            </p>
            <ul className="mt-1 list-disc pl-5 font-medium text-slate-800">{titles.map((t) => <li key={t}>{t}</li>)}</ul>
          </>) : <p className="text-slate-400">Pick at least one step.</p>}
          {note.trim() && <p className="mt-2 border-l-2 border-slate-300 pl-3 italic text-slate-600">"{note.trim()}"</p>}
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white">Open {chosen.length > 1 ? 'these steps' : 'this step'} <ArrowRight className="h-3.5 w-3.5" /></span>
          <p className="mt-2 text-xs text-slate-400">You stay the owner of everything else.</p>
        </div>
        <SecurityNote why="A forwarded email can't open the rest of the setup, and the link stops working on its own. Nothing like a password travels in the email.">
          This link opens only the steps you picked and expires in 7 days.
        </SecurityNote>
      </div>
    </Modal>
  );
}
