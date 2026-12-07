import clsx from 'clsx';
import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Tooltip } from '../../components/ui';
import { useStore } from '../../store/useStore';
import { supabase } from '../../lib/supabase';

/** Coastline Living's mark: two waves in the brand color (deep sea on the supplier side). */
export function CoastlineMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className="shrink-0 text-brand-600" aria-hidden>
      <path d="M4 13c4-4 8-4 12 0s8 4 12 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 20c4-4 8-4 12 0s8 4 12 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** "Powered by Flxpoint", set in Flxpoint's own type and blue. */
export function PoweredBy({ className }: { className?: string }) {
  return (
    <span className={clsx('text-[0.7857rem] text-slate-500', className)}>
      Powered by <span className="font-display font-semibold tracking-[0.06em] text-[#3D5DE0]">FLXPOINT</span>
    </span>
  );
}

const DISABLED = [{ label: 'Catalog' }, { label: 'Orders' }, { label: 'Settings' }];

export function RetailerShell() {
  useEffect(() => { document.title = 'Suppliers · Coastline Living'; }, []);
  const { state } = useStore();
  const u = state.retailer.user;
  return (
    <div className="flex min-h-screen bg-white">
      <aside className="sticky top-0 flex h-screen w-[15rem] shrink-0 flex-col border-r border-slate-200 bg-slate-50 px-3 py-6">
        <div className="px-3">
          <p className="font-display text-[1.15rem] font-semibold leading-tight tracking-[-0.01em] text-slate-900">Coastline Living</p>
          <p className="text-[0.8571rem] text-slate-500">Supplier console</p>
        </div>
        <nav className="mt-8 flex flex-col gap-0.5">
          <NavLink
            to="/coastline"
            className={({ isActive }) => clsx('rounded-md px-3 py-2 text-sm', isActive ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white')}
          >
            Suppliers
          </NavLink>
          {DISABLED.map(({ label }) => (
            <Tooltip key={label} text="Not part of this prototype" className="w-full">
              <span className="w-full cursor-not-allowed rounded-md px-3 py-2 text-sm text-slate-400">{label}</span>
            </Tooltip>
          ))}
        </nav>
        <div className="mt-auto px-3">
          <p className="truncate text-sm font-medium text-slate-900">{u.name}</p>
          <p className="truncate text-[0.8571rem] text-slate-500">
            {u.title} · <button onClick={() => supabase.auth.signOut()} className="hover:text-slate-900 hover:underline">Sign out</button>
          </p>
        </div>
        <div className="mt-5 border-t border-slate-200 px-3 pt-4"><PoweredBy /></div>
      </aside>
      <main className="min-w-0 flex-1 px-12 py-10">
        <div className="mx-auto max-w-[85.7143rem]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
