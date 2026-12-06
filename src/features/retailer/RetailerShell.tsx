import clsx from 'clsx';
import { LogOut, Package, Settings, ShoppingCart, Users, Waves } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Avatar, Tooltip } from '../../components/ui';
import { useStore } from '../../store/useStore';
import { supabase } from '../../lib/supabase';

export function CoastlineMark({ size = 32 }: { size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white" style={{ width: size, height: size }}>
      <Waves className="h-[60%] w-[60%]" strokeWidth={2.25} />
    </span>
  );
}

const DISABLED = [
  { label: 'Catalog', icon: Package },
  { label: 'Orders', icon: ShoppingCart },
  { label: 'Settings', icon: Settings },
];

export function RetailerShell() {
  useEffect(() => { document.title = 'Suppliers · Coastline Living'; }, []);
  const { state } = useStore();
  const u = state.retailer.user;
  return (
    <div className="flex min-h-[calc(100vh-40px)]">
      <aside className="sticky top-0 flex h-[calc(100vh-40px)] w-[240px] shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <CoastlineMark />
          <div className="leading-tight">
            <p className="font-semibold text-slate-900">Coastline Living</p>
            <p className="text-xs text-slate-400">Supplier console</p>
          </div>
        </div>
        <nav className="flex flex-col gap-0.5 px-3">
          <NavLink
            to="/coastline"
            className={({ isActive }) => clsx('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50')}
          >
            <Users className="h-4 w-4" /> Suppliers
          </NavLink>
          {DISABLED.map(({ label, icon: Icon }) => (
            <Tooltip key={label} text="Not part of this prototype" className="w-full">
              <span className="flex w-full cursor-not-allowed items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300">
                <Icon className="h-4 w-4" /> {label}
              </span>
            </Tooltip>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2.5 border-t border-slate-200 px-5 py-4">
          <Avatar name={u.name} color="#0D9488" size={30} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-medium text-slate-800">{u.name}</p>
            <p className="truncate text-xs text-slate-400">{u.title}</p>
          </div>
          <Tooltip text="Sign out" className="ml-auto">
            <button onClick={() => supabase.auth.signOut()} aria-label="Sign out" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <LogOut className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
        <p className="px-5 pb-3 text-[11px] text-slate-400">Powered by Flxpoint</p>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-8">
        <div className="mx-auto max-w-[1200px]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
