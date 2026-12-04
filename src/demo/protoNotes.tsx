import { useSyncExternalStore, type ReactNode } from 'react';

/**
 * "Prototype notes": evaluator-facing annotations (Flxpoint job names, assumed field
 * names, where an LLM would sit, demo-only shortcuts). Off by default so the supplier
 * sees a clean product; the demo bar turns them on.
 */
const KEY = 'flx-proto-notes';
const listeners = new Set<() => void>();

function read(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
let current = read();

export function setProtoNotes(on: boolean) {
  current = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useProtoNotes(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
  );
}

/** Renders its children only while prototype notes are on. */
export function ProtoNote({ children }: { children: ReactNode }) {
  return useProtoNotes() ? <>{children}</> : null;
}
