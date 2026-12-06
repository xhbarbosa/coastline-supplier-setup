import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FastForward, RotateCcw } from 'lucide-react';
import { useStore } from '../store/useStore';
import { DAY, fmtClock } from '../lib/time';
import { runAutoNudges } from '../lib/nudges';
import { useToast } from '../components/ui';
import { setProtoNotes, useProtoNotes } from './protoNotes';
import { useSession } from '../features/auth/session';

const DEMO_SUPPLIERS = [
  { id: 'saltmarsh', label: 'Saltmarsh (Jenna)' },
  { id: 'ridgeline', label: 'Ridgeline (Marcus)' },
  { id: 'summit', label: 'Summit (Priya)' },
];

/**
 * Demo controls: deliberately not styled like product UI.
 * Shown to the signed-in reseller (also on a supplier page they opened), never to a real invited supplier.
 */
export function DemoBar() {
  const session = useSession();
  const { mode } = useStore();
  if (mode.kind === 'supplier' && !session) return null;
  return <DemoBarInner />;
}

function DemoBarInner() {
  const { state, dispatch, mode } = useStore();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const notes = useProtoNotes();
  const views = mode.kind === 'retailer'
    ? [
        { value: '/coastline', label: 'Coastline (Dana)' },
        ...DEMO_SUPPLIERS.flatMap((d) => {
          const s = state.suppliers.find((x) => x.id === d.id);
          return s?.inviteToken ? [{ value: `/invite/${s.inviteToken}`, label: d.label }] : [];
        }),
      ]
    : [
        { value: '/coastline', label: 'Coastline (Dana)' },
        { value: loc.pathname.split('/').slice(0, 3).join('/'), label: `${state.suppliers[0]?.name ?? 'Supplier'} (setup)` },
      ];
  const current = views.find((v) => (v.value === '/coastline' ? loc.pathname.startsWith('/coastline') : loc.pathname.startsWith(v.value)))?.value ?? '';

  const tick = (n: number) => {
    const count = (st: typeof state) => st.suppliers.reduce((k, s) => k + s.nudges.length, 0);
    const sent = count(runAutoNudges({ ...state, now: state.now + n * DAY })) - count(state);
    dispatch({ type: 'TICK_DAYS', n });
    toast(`Skipped ahead ${n} day${n > 1 ? 's' : ''}. ${sent ? `${sent} automatic nudge${sent > 1 ? 's' : ''} sent.` : 'No one needed a nudge.'}`, 'info');
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[80] flex h-10 items-center gap-3 border-t border-black bg-[#1e1e24] px-3 font-mono text-[12px] text-zinc-300">
      <span className="rounded bg-yellow-400 px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-black">DEMO CONTROLS</span>
      <label className="flex items-center gap-1.5">
        <span className="text-zinc-500">view</span>
        <select
          value={current}
          onChange={(e) => nav(e.target.value)}
          className="h-7 rounded border border-zinc-600 bg-zinc-800 px-1.5 text-zinc-100 focus:outline-none"
        >
          {!current && <option value="">(other)</option>}
          {views.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
        </select>
      </label>
      <span className="h-5 w-px bg-zinc-700" />
      {mode.kind === 'retailer' && <>
      <button onClick={() => tick(1)} className="flex h-7 items-center gap-1 rounded border border-zinc-600 px-2 hover:bg-zinc-700"><FastForward className="h-3 w-3" /> +1 day</button>
      <button onClick={() => tick(2)} className="flex h-7 items-center gap-1 rounded border border-zinc-600 px-2 hover:bg-zinc-700"><FastForward className="h-3 w-3" /> +2 days</button>
      <span className="h-5 w-px bg-zinc-700" />
      {confirming ? (
        <span className="flex items-center gap-1.5">
          <span className="text-yellow-300">Reset everything to the seed state?</span>
          <button onClick={() => { dispatch({ type: 'RESET' }); setConfirming(false); nav('/coastline'); toast('Demo reset', 'info'); }} className="h-7 rounded bg-red-600 px-2 text-white hover:bg-red-500">Reset</button>
          <button onClick={() => setConfirming(false)} className="h-7 rounded border border-zinc-600 px-2 hover:bg-zinc-700">Cancel</button>
        </span>
      ) : (
        <button onClick={() => setConfirming(true)} className="flex h-7 items-center gap-1 rounded border border-zinc-600 px-2 hover:bg-zinc-700"><RotateCcw className="h-3 w-3" /> Reset demo</button>
      )}
      </>}
      <span className="h-5 w-px bg-zinc-700" />
      <label className="flex cursor-pointer items-center gap-1.5" title="Flxpoint job names, assumptions and where AI would sit in production">
        <input type="checkbox" checked={notes} onChange={(e) => setProtoNotes(e.target.checked)} className="accent-yellow-400" />
        prototype notes
      </label>
      <span className="ml-auto text-zinc-400">🕘 {fmtClock(state.now)} ET</span>
    </div>
  );
}
