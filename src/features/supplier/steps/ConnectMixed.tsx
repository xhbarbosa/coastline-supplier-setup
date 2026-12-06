import { CheckCircle2, Send } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Input, SecurityNote, Select, useToast } from '../../../components/ui';
import type { Channel, MixedJob, Party } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const JOBS: { id: MixedJob; title: string; text: string }[] = [
  { id: 'inventory', title: 'Products & stock', text: 'Your catalog, cost and quantities' },
  { id: 'orders', title: 'Orders', text: "How Coastline's orders reach you" },
  { id: 'tracking', title: 'Tracking', text: 'How tracking numbers come back' },
];

const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'shopify', label: 'Shopify' },
  { value: 'file', label: 'File (SFTP or upload)' },
  { value: 'api', label: 'API' },
  { value: 'edi', label: 'EDI' },
  { value: 'email', label: 'Email' },
];

/** What the owner of each job actually does, in plain words. */
const NEXT: Record<MixedJob, Record<Channel, string>> = {
  inventory: {
    shopify: 'Install the Flxpoint app on your Shopify store.',
    file: 'Share a product file on a schedule (SFTP or upload).',
    api: 'Developer pushes inventory to the API.',
    edi: 'EDI team sends an 846 inventory advice.',
    email: 'Email a spreadsheet; someone at Coastline uploads it.',
    webhook: 'Not used for inventory.',
  },
  orders: {
    shopify: 'Orders appear in your Shopify admin.',
    file: 'Pick up an order file from /orders.',
    api: 'Developer polls GET /fulfillment-requests.',
    edi: 'EDI team receives an 850 purchase order.',
    email: 'One email per order to your orders inbox.',
    webhook: 'We POST each order to your URL.',
  },
  tracking: {
    shopify: 'Mark the order fulfilled in Shopify with tracking.',
    file: 'Drop a tracking file in /tracking.',
    api: 'Developer sends POST /shipments.',
    edi: 'EDI team sends an 856 ship notice.',
    email: 'Reply to the order email with the tracking number.',
    webhook: 'Your system sends tracking back through the API.',
  },
};

const DEFAULT = { inventory: 'api', orders: 'email', tracking: 'email' } as const;
const OTHER = '__other__';

export function ConnectMixed() {
  const { supplier, viewer, dispatch, complete, now } = useSetup();
  const toast = useToast();
  const mixed = supplier.connection?.mixed;
  const [channels, setChannels] = useState<Record<MixedJob, Channel>>({
    inventory: mixed?.inventory ?? DEFAULT.inventory, orders: mixed?.orders ?? DEFAULT.orders, tracking: mixed?.tracking ?? DEFAULT.tracking,
  });
  const me: Party = { ...viewer, kind: viewer.kind === 'retailer' ? 'supplier' : viewer.kind };
  const people = uniq([me, supplier.primary, ...Object.values(supplier.contacts).filter(Boolean) as Party[], ...supplier.teammates]);
  const [owners, setOwners] = useState<Record<MixedJob, Party>>({
    inventory: mixed?.owners?.inventory ?? me, orders: mixed?.owners?.orders ?? me, tracking: mixed?.owners?.tracking ?? me,
  });
  const [other, setOther] = useState<Partial<Record<MixedJob, { name: string; email: string }>>>({});
  const [sentAt, setSentAt] = useState(mixed?.sentAt);

  const resolved = (j: MixedJob): Party | null => {
    const o = other[j];
    if (!o) return owners[j];
    return o.name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email.trim()) ? { name: o.name.trim(), email: o.email.trim(), kind: 'teammate' } : null;
  };
  const finalOwners = JOBS.map((j) => resolved(j.id));
  const allSet = finalOwners.every(Boolean);
  const others = uniq((finalOwners.filter(Boolean) as Party[]).filter((p) => p.email !== me.email));
  const peopleCount = uniq(finalOwners.filter(Boolean) as Party[]).length;

  const persist = (extra: { sentAt?: number } = {}) => {
    const o = Object.fromEntries(JOBS.map((j, i) => [j.id, finalOwners[i]!])) as Record<MixedJob, Party>;
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({
        connection: { ...s.connection!, method: 'mixed', mixed: { ...channels, owners: o, sentAt: extra.sentAt ?? s.connection?.mixed?.sentAt } },
        teammates: uniq([...s.teammates, ...others.map((p) => ({ ...p, kind: 'teammate' as const }))]),
      }),
      event: extra.sentAt
        ? { who: viewer.name, text: `Sent ${others.length === 1 ? 'a task' : 'tasks'} to ${others.map((p) => p.name).join(' and ')}: ${JOBS.filter((_, i) => finalOwners[i]!.email !== me.email).map((j) => `${j.title} by ${CHANNELS.find((c) => c.value === channels[j.id])!.label.split(' ')[0]}`).join(', ')}` }
        : undefined,
    });
  };

  const send = () => {
    const at = now;
    persist({ sentAt: at });
    setSentAt(at);
    toast(`Sent to ${others.map((p) => p.name.split(' ')[0]).join(' and ')} (simulated email)`);
  };

  return (
    <StepFrame
      title="Set up a mix"
      subtitle="Pick how each part works, and who on your team handles it. Each person only gets their part."
      onContinue={() => { persist(); complete(`Chose a mix: ${JOBS.map((j) => `${j.title} by ${CHANNELS.find((c) => c.value === channels[j.id])!.label.split(' ')[0]}`).join(', ')}`); }}
      continueDisabled={!allSet}
      continueHint={!allSet ? 'Add a name and email for each new person' : undefined}
    >
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
            <tr><th className="px-4 py-2.5 font-medium">Part</th><th className="px-3 py-2.5 font-medium">How</th><th className="px-4 py-2.5 font-medium">Who handles it</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {JOBS.map((j) => (
              <tr key={j.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{j.title}</p>
                  <p className="text-xs text-slate-500">{j.text}</p>
                </td>
                <td className="w-[16.4286rem] px-3 py-3">
                  <Select className="h-9" value={channels[j.id]} onChange={(e) => setChannels({ ...channels, [j.id]: e.target.value as Channel })}>
                    {CHANNELS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                  <p className="mt-1.5 text-xs text-slate-500">{NEXT[j.id][channels[j.id]]}</p>
                </td>
                <td className="w-[17.8571rem] px-4 py-3">
                  <Select className="h-9" value={other[j.id] ? OTHER : owners[j.id].email}
                    onChange={(e) => {
                      if (e.target.value === OTHER) { setOther({ ...other, [j.id]: { name: '', email: '' } }); return; }
                      const { [j.id]: _, ...rest } = other; void _;
                      setOther(rest);
                      setOwners({ ...owners, [j.id]: people.find((p) => p.email === e.target.value)! });
                    }}>
                    {people.map((p) => <option key={p.email} value={p.email}>{p.email === me.email ? `Me (${p.name.split(' ')[0]})` : `${p.name}${p.title ? ` · ${p.title}` : ''}`}</option>)}
                    <option value={OTHER}>Someone else…</option>
                  </Select>
                  {other[j.id] && (
                    <div className="mt-2 space-y-1.5">
                      <Input className="h-8" placeholder="Name" value={other[j.id]!.name} onChange={(e) => setOther({ ...other, [j.id]: { ...other[j.id]!, name: e.target.value } })} />
                      <Input className="h-8" type="email" placeholder="Email" value={other[j.id]!.email} onChange={(e) => setOther({ ...other, [j.id]: { ...other[j.id]!, email: e.target.value } })} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="flex items-center justify-between gap-4 p-4">
        <div className="text-sm">
          <p className="font-medium text-slate-900">{peopleCount} {peopleCount === 1 ? 'person' : 'people'}, 3 tasks</p>
          <p className="text-slate-600">
            {others.length
              ? `${others.map((p) => p.name.split(' ')[0]).join(' and ')} ${others.length === 1 ? 'gets' : 'get'} a link to just ${others.length === 1 ? 'their part' : 'their parts'}, with the specs for the way you picked.`
              : 'You handle all three. Pick a teammate above to share the work.'}
          </p>
          {sentAt && <p className="mt-1 inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Sent. They can start now.</p>}
        </div>
        <Button className="shrink-0" disabled={!allSet || !others.length} onClick={send}><Send className="h-4 w-4" /> Send each task to its owner</Button>
      </Card>

      <SecurityNote why="A link that opens the whole setup could let a teammate change things they don't own. Scoped links keep each person to their part.">
        Each link opens only that person's part and expires in 7 days.
      </SecurityNote>
    </StepFrame>
  );
}

function uniq(ps: Party[]): Party[] {
  const seen = new Set<string>();
  return ps.filter((p) => (seen.has(p.email) ? false : (seen.add(p.email), true)));
}
