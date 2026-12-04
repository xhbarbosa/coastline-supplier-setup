import { createContext, useEffect, useReducer, useRef, type ReactNode } from 'react';
import { makeSeed } from './seed';
import { reducer, type Action } from './reducer';
import type { AppState } from './types';

export const STORAGE_KEY = 'flx-onboarding-v1';

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.suppliers) && typeof parsed.now === 'number') return parsed;
    }
  } catch {
    /* corrupted or blocked storage: fall back to seed */
  }
  return makeSeed();
}

export const StoreContext = createContext<{ state: AppState; dispatch: (a: Action) => void } | null>(null);

/** Virtual clock: advances with real time while the tab is open (frozen while closed). */
const CLOCK_TICK_MS = 15_000;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: the demo still works in memory */
    }
  }, [state]);

  const last = useRef(Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      dispatch({ type: 'ADVANCE_CLOCK', ms: n - last.current });
      last.current = n;
    }, CLOCK_TICK_MS);
    return () => clearInterval(t);
  }, []);

  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>;
}
