import { createContext, useContext } from 'react';
import type { Party, StepId, StepState, Supplier } from '../../store/types';
import type { Action } from '../../store/reducer';

export interface SetupCtx {
  supplier: Supplier;
  step: StepState;
  viewer: Party;
  now: number;
  dispatch: (a: Action) => void;
  /** mark the current step done (with an optional timeline line) and go to the next visible step */
  complete: (text?: string) => void;
  goTo: (id: StepId) => void;
  goBack: () => void;
  openHandOff: () => void;
  /** minutes of real active time so far (rounded up, min 1) */
  minutesInFlow: number;
  /** set when a teammate opened the link a supplier sent them: they see only these steps */
  teammate?: { shareId: string; steps: StepId[]; from: string };
  /** the invited person after sending to Coastline: steps show what was sent */
  sent?: boolean;
  /** a sent step, read-only until they choose "Edit sent information" */
  locked?: boolean;
  unlock?: () => void;
  /** Coastline asked for changes: the invited person sees only these steps (the reopened ones, then Review) */
  fixing?: StepId[];
}

export const SetupContext = createContext<SetupCtx | null>(null);
export function useSetup() {
  const c = useContext(SetupContext);
  if (!c) throw new Error('useSetup outside SetupShell');
  return c;
}
