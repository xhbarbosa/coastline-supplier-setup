import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button, Field, Input, Modal, OwnerChip, Textarea, useToast } from '../../components/ui';
import { nudgeMessage } from '../../lib/nudges';
import { ballWith } from '../../store/selectors';
import type { Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';

export function NudgeModal({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [body, setBody] = useState('');
  const msg = supplier ? nudgeMessage(supplier) : null;
  const to = supplier ? ballWith(supplier) : null;

  useEffect(() => {
    if (msg) setBody(msg.body);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplier?.id]);

  if (!supplier || !msg || !to) return null;

  const send = () => {
    dispatch({ type: 'NUDGE', id: supplier.id, auto: false, message: body });
    toast(`Nudge sent to ${to.name.split(' ')[0]} (simulated)`);
    onClose();
  };

  return (
    <Modal
      open onClose={onClose} title={`Nudge ${supplier.name}`} width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={send}>Send nudge</Button></>}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-sm">
          <span className="w-16 text-slate-500">To</span>
          <OwnerChip party={to} />
          <span className="text-slate-400">{to.email}</span>
        </div>
        <Field label="Subject"><Input value={msg.subject} readOnly /></Field>
        <Field label="Message"><Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <p className="text-xs text-slate-500">The email ends with a button that opens the exact step:</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white">
            Continue where you left off <ArrowRight className="h-3.5 w-3.5" /> {msg.stepTitle}
          </span>
        </div>
      </div>
    </Modal>
  );
}
