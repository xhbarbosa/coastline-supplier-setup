import { createContext, useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { makeSeed } from './seed';
import { reducer, type Action } from './reducer';
import type { AppState, Supplier } from './types';
import { supabase } from '../lib/supabase';

/**
 * State lives in Supabase so an invite link works on any device:
 * - retailer mode: the signed-in retailer's workspace + suppliers (row-level security: own rows only)
 * - supplier mode: one supplier, read and saved through the invite token (no login)
 * The reducer stays the single source of truth in the browser; this provider loads it,
 * saves what changed (debounced) and polls for the other side's changes.
 */
export type StoreMode = { kind: 'retailer'; userId: string } | { kind: 'supplier'; token: string };

interface StoreCtx {
  state: AppState;
  dispatch: (a: Action) => void;
  mode: StoreMode;
  /** Save pending changes now (e.g. before emailing an invite that the server reads). */
  flush: () => Promise<void>;
}
export const StoreContext = createContext<StoreCtx | null>(null);

/** Virtual clock: advances with real time while the tab is open. */
const CLOCK_TICK_MS = 15_000;
const SAVE_DEBOUNCE_MS = 700;
const POLL_MS = 4_000;

interface WorkspaceData { now: number; retailer: AppState['retailer']; order?: string[] }

type Loaded = { state: AppState; refs: Map<string, Supplier>; since: string };

// ---------- loading ----------

const retailerLoads = new Map<string, Promise<Loaded>>();

function loadRetailer(userId: string): Promise<Loaded> {
  // cached so React StrictMode's double effect can't seed twice
  let p = retailerLoads.get(userId);
  if (!p) {
    p = (async () => {
      const ws = await supabase.from('workspaces').select('data').maybeSingle();
      if (ws.error) throw ws.error;
      if (!ws.data) {
        const seed = makeSeed();
        await saveWorkspace(seed);
        const up = await supabase.from('suppliers').upsert(seed.suppliers.map(toRow), { onConflict: 'owner,id' });
        if (up.error) throw up.error;
        return { state: seed, refs: new Map(seed.suppliers.map((s) => [s.id, s])), since: '1970-01-01T00:00:00Z' };
      }
      const rows = await supabase.from('suppliers').select('data, updated_at');
      if (rows.error) throw rows.error;
      const w = ws.data.data as WorkspaceData;
      const list = (rows.data ?? []).map((r) => r.data as Supplier);
      const order = w.order ?? [];
      list.sort((a, b) => rank(order, a.id) - rank(order, b.id) || b.invitedAt - a.invitedAt);
      const since = (rows.data ?? []).reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '1970-01-01T00:00:00Z');
      return { state: { now: Math.max(w.now, Date.now()), retailer: w.retailer, suppliers: list }, refs: new Map(list.map((s) => [s.id, s])), since };
    })();
    retailerLoads.set(userId, p);
    // only shared while in flight; a later visit reloads fresh data
    p.finally(() => retailerLoads.delete(userId)).catch(() => undefined);
  }
  return p;
}
const rank = (order: string[], id: string) => { const i = order.indexOf(id); return i === -1 ? -1 : i; };

async function loadSupplier(token: string): Promise<Loaded | null> {
  const { data, error } = await supabase.rpc('get_invite', { p_token: token });
  if (error) throw error;
  if (!data) return null;
  const r = data as { supplier: Supplier; updatedAt: string; workspace: WorkspaceData | null };
  const fallback = makeSeed();
  return {
    state: { now: Math.max(r.workspace?.now ?? fallback.now, Date.now()), retailer: r.workspace?.retailer ?? fallback.retailer, suppliers: [r.supplier] },
    refs: new Map([[r.supplier.id, r.supplier]]),
    since: r.updatedAt,
  };
}

// ---------- saving ----------

const toRow = (s: Supplier) => ({ id: s.id, invite_token: s.inviteToken!, data: s });

async function saveWorkspace(st: AppState) {
  const data: WorkspaceData = { now: st.now, retailer: st.retailer, order: st.suppliers.map((s) => s.id) };
  const { error } = await supabase.from('workspaces').upsert({ data }, { onConflict: 'owner' });
  if (error) throw error;
}

// ---------- provider ----------

export function StoreProvider({ mode, children }: { mode: StoreMode; children: ReactNode }) {
  const [loaded, setLoaded] = useState<Loaded | null | 'missing'>(null);
  const [error, setError] = useState<string>();
  const key = mode.kind === 'retailer' ? mode.userId : mode.token;

  useEffect(() => {
    let live = true;
    setLoaded(null);
    (mode.kind === 'retailer' ? loadRetailer(mode.userId) : loadSupplier(mode.token))
      .then((l) => { if (live) setLoaded(l ?? 'missing'); })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <FullPage>We couldn't load this page. Please refresh and try again.<br /><span className="text-xs text-slate-400">{error}</span></FullPage>;
  if (loaded === 'missing') return <FullPage><b className="text-slate-800">This setup link isn't valid anymore.</b><br />Ask the person who invited you to send a new one.</FullPage>;
  if (!loaded) return <FullPage><Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" /></FullPage>;
  return <SyncedStore key={key} mode={mode} initial={loaded}>{children}</SyncedStore>;
}

function FullPage({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-8 text-center text-sm leading-relaxed text-slate-500"><div>{children}</div></div>;
}

function SyncedStore({ mode, initial, children }: { mode: StoreMode; initial: Loaded; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial.state);
  const stateRef = useRef(state);
  stateRef.current = state;

  /** last version of each supplier known to match the server */
  const refs = useRef(initial.refs);
  const since = useRef(initial.since);
  const savedWs = useRef({ now: initial.state.now, retailer: initial.state.retailer, order: initial.state.suppliers.map((s) => s.id).join() });
  const saving = useRef<Promise<void> | null>(null);

  const save = useCallback(async () => {
    const st = stateRef.current;
    const changed = st.suppliers.filter((s) => refs.current.get(s.id) !== s);
    if (mode.kind === 'supplier') {
      for (const s of changed) {
        const { data, error } = await supabase.rpc('save_invite', { p_token: mode.token, p_data: s });
        if (error) throw error;
        refs.current.set(s.id, s);
        since.current = data as string;
      }
      return;
    }
    if (changed.length) {
      const { error } = await supabase.from('suppliers').upsert(changed.map(toRow), { onConflict: 'owner,id' });
      if (error) throw error;
      changed.forEach((s) => refs.current.set(s.id, s));
    }
    const gone = [...refs.current.keys()].filter((id) => !st.suppliers.some((s) => s.id === id));
    if (gone.length) {
      const { error } = await supabase.from('suppliers').delete().in('id', gone);
      if (error) throw error;
      gone.forEach((id) => refs.current.delete(id));
    }
    const order = st.suppliers.map((s) => s.id).join();
    const w = savedWs.current;
    // the clock ticks every 15 s; only persist it once a minute (or when days are skipped)
    if (w.retailer !== st.retailer || w.order !== order || Math.abs(st.now - w.now) > 60_000) {
      await saveWorkspace(st);
      savedWs.current = { now: st.now, retailer: st.retailer, order };
    }
  }, [mode]);

  const flush = useCallback(async () => {
    // let a dispatch made just before this call render first, so it is part of the save
    await new Promise((r) => setTimeout(r, 0));
    while (saving.current) await saving.current.catch(() => undefined);
    saving.current = save().finally(() => { saving.current = null; });
    await saving.current;
  }, [save]);

  // debounced save after every change
  useEffect(() => {
    const t = setTimeout(() => { flush().catch((e) => console.warn('Save failed, will retry', e)); }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [state, flush]);

  // save on the way out (leaving the page or switching views)
  useEffect(() => () => { flush().catch(() => undefined); }, [flush]);
  useEffect(() => {
    const out = () => { if (document.visibilityState === 'hidden') flush().catch(() => undefined); };
    document.addEventListener('visibilitychange', out);
    return () => document.removeEventListener('visibilitychange', out);
  }, [flush]);

  // pick up the other side's changes
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        let incoming: Supplier[] = [];
        let now: number | undefined;
        if (mode.kind === 'supplier') {
          const { data } = await supabase.rpc('get_invite', { p_token: mode.token });
          const r = data as { supplier: Supplier; updatedAt: string; workspace: WorkspaceData | null } | null;
          if (!r || r.updatedAt <= since.current) return;
          since.current = r.updatedAt;
          incoming = [r.supplier];
          now = r.workspace?.now;
        } else {
          const { data } = await supabase.from('suppliers').select('data, updated_at').gt('updated_at', since.current);
          if (!data?.length) return;
          since.current = data.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), since.current);
          incoming = data.map((r) => r.data as Supplier);
        }
        // never overwrite something this tab changed and hasn't saved yet
        const cur = stateRef.current.suppliers;
        const fresh = incoming.filter((s) => {
          const mine = cur.find((x) => x.id === s.id);
          return !mine || refs.current.get(s.id) === mine;
        });
        if (!fresh.length) return;
        fresh.forEach((s) => refs.current.set(s.id, s));
        dispatch({ type: 'MERGE_SUPPLIERS', suppliers: fresh, now });
      } catch {
        /* offline for a moment: try again on the next tick */
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [mode]);

  // the app's clock is the real time (it used to be a demo clock that only moved while a tab was open)
  useEffect(() => {
    const t = setInterval(() => dispatch({ type: 'ADVANCE_CLOCK', to: Date.now() }), CLOCK_TICK_MS);
    return () => clearInterval(t);
  }, []);

  return <StoreContext.Provider value={{ state, dispatch, mode, flush }}>{children}</StoreContext.Provider>;
}
