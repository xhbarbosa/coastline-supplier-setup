import { useState } from 'react';
import { Database, Receipt, ShoppingCart, Truck } from 'lucide-react';
import { Card, Input, Select } from '../../../components/ui';
import type { ContactRole, Party } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const ROLES: { id: ContactRole; title: string; text: string; icon: typeof Database }[] = [
  { id: 'catalog', title: 'Products & data', text: 'Connecting the store or file, prices', icon: Database },
  { id: 'orders', title: 'Orders', text: 'Receives Coastline orders', icon: ShoppingCart },
  { id: 'shipping', title: 'Shipping', text: 'Packs, ships and adds tracking', icon: Truck },
  { id: 'billing', title: 'Billing', text: 'Invoices and payment terms', icon: Receipt },
];

interface Row { mode: 'me' | 'other'; name: string; email: string }

export function Team() {
  const { supplier, viewer, dispatch, complete } = useSetup();
  const [rows, setRows] = useState<Record<ContactRole, Row>>(() => {
    const init = {} as Record<ContactRole, Row>;
    for (const r of ROLES) {
      const c = supplier.contacts[r.id];
      init[r.id] = c && c.email !== viewer.email ? { mode: 'other', name: c.name, email: c.email } : { mode: 'me', name: '', email: '' };
    }
    return init;
  });
  const set = (id: ContactRole, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));

  const valid = ROLES.every(({ id }) => rows[id].mode === 'me' || (rows[id].name.trim() && /.+@.+\..+/.test(rows[id].email)));
  const others = ROLES.filter(({ id }) => rows[id].mode === 'other');

  const save = () => {
    const contacts: Partial<Record<ContactRole, Party>> = {};
    const added: Party[] = [];
    for (const { id } of ROLES) {
      const r = rows[id];
      if (r.mode === 'me') contacts[id] = { ...viewer };
      else {
        const p: Party = { name: r.name.trim(), email: r.email.trim(), kind: 'teammate' };
        contacts[id] = p;
        if (!added.some((x) => x.email === p.email)) added.push(p);
      }
    }
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({ contacts, teammates: [...s.teammates, ...added.filter((a) => !s.teammates.some((t) => t.email === a.email))] }),
    });
    complete(others.length ? `Added ${others.length} teammate contact${others.length > 1 ? 's' : ''}` : undefined);
  };

  return (
    <StepFrame
      title="Your team (optional)"
      subtitle="Who handles what at your company? Anyone you add only gets the steps you send them."
      onContinue={save}
      continueDisabled={!valid}
      hideHandOff
    >
      <Card className="divide-y divide-slate-100">
        {ROLES.map(({ id, title, text, icon: Icon }) => (
          <div key={id} className="flex flex-wrap items-center gap-4 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Icon className="h-4 w-4" /></span>
            <div className="min-w-[180px] flex-1">
              <p className="font-medium text-slate-900">{title}</p>
              <p className="text-xs text-slate-500">{text}</p>
            </div>
            <Select className="w-40" value={rows[id].mode} onChange={(e) => set(id, { mode: e.target.value as Row['mode'] })} aria-label={`${title} owner`}>
              <option value="me">That's me</option>
              <option value="other">Someone else</option>
            </Select>
            {rows[id].mode === 'other' && (
              <div className="flex w-full gap-2 pl-[52px]">
                <Input placeholder="Name" value={rows[id].name} onChange={(e) => set(id, { name: e.target.value })} />
                <Input placeholder="Email" value={rows[id].email} onChange={(e) => set(id, { email: e.target.value })} />
              </div>
            )}
          </div>
        ))}
      </Card>
      <button type="button" onClick={() => complete()} className="text-sm font-medium text-brand-700 hover:text-brand-800">
        Skip, I'll do it all
      </button>
    </StepFrame>
  );
}
