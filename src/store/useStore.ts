import { useContext } from 'react';
import { StoreContext } from './StoreProvider';

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}

export function useSupplier(id: string | undefined) {
  const { state, dispatch } = useStore();
  return { supplier: state.suppliers.find((s) => s.id === id), state, dispatch };
}
