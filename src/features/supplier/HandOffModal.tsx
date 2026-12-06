import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button, Field, Input, Modal, SecurityNote, Select, Textarea, useToast } from '../../components/ui';
import { minutesLeft } from '../../store/selectors';
import { stepMeta } from '../../store/steps';
import type { Party, StepId, Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';

export function HandOffModal({ open, onClose, supplier, stepId, viewer, suggested, title }: {
  open: boolean; onClose: () => void; supplier: Supplier; stepId: StepId; viewer: Party;
  /** preferred teammate (e.g. Theo for the Shopify step) */
  suggested?: string; title?: string;
}) {
  const { dispatch } = useStore();
  const toast = useToast();
  const people = useMemo(() => {
    const all = [...supplier.teammates, ...Object.values(supplier.contacts).filter(Boolean) as Party[]];
    const seen = new Set<string>([viewer.email]);
    return all.filter((p) => (seen.has(p.email) ? false : (seen.add(p.email), true)));
  }, [supplier, viewer.email]);

  const [who, setWho] = useState<string>('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');

  // Reset only when the modal opens. The supplier object is replaced on every
  // save/poll, so depending on `people` here wiped what the user was typing.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      const pick = people.find((p) => p.email === suggested) ?? people[0];
      setWho(pick ? pick.email : 'new');
      setName(''); setEmail(''); setNote('');
    }
    wasOpen.current = open;
  }, [open, people, suggested]);

  const meta = stepMeta(stepId, supplier.connection?.method);
  const target: Party | null = who === 'new'
    ? (name.trim() && /.+@.+\..+/.test(email) ? { name: name.trim(), email: email.trim(), kind: 'teammate' } : null)
    : people.find((p) => p.email === who) ?? null;

  const send = () => {
    if (!target) return;
    dispatch({ type: 'HAND_OFF', id: supplier.id, stepId, to: target, note: note.trim() || undefined, by: viewer.name });
    toast(`Sent "${meta.title}" to ${target.name.split(' ')[0]} (simulated email)`);
    onClose();
  };

  const firstName = target?.name.split(' ')[0] ?? 'your teammate';
  return (
    <Modal
      open={open} onClose={onClose} title={title ?? 'Send this step to a teammate'} width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!target} onClick={send}>Send to {firstName}</Button></>}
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
        <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. You have the server login, could you do this one?" /></Field>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Email preview</p>
          <p className="text-slate-700">
            {viewer.name.split(' ')[0]} asked you to finish one step of {supplier.name.split(' ')[0]}'s Coastline Living setup: <b>{meta.title}</b>. About {Math.max(meta.est, 1)} minutes.
          </p>
          {note.trim() && <p className="mt-2 border-l-2 border-slate-300 pl-3 italic text-slate-600">"{note.trim()}"</p>}
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white">Open this step <ArrowRight className="h-3.5 w-3.5" /></span>
          <p className="mt-2 text-xs text-slate-400">{minutesLeft(supplier)} min left in the whole setup · You stay the owner of everything else.</p>
        </div>
        <SecurityNote why="A forwarded email can't open the rest of the setup, and the link stops working on its own. Nothing like a password travels in the email.">
          This link opens only this step and expires in 7 days.
        </SecurityNote>
      </div>
    </Modal>
  );
}
